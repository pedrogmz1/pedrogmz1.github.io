#!/usr/bin/env node
// Radar del viernes, en dos pasos:
//   collect  Lee los feeds RSS de medios de tecnología y fintech y guarda las noticias nuevas en
//            .radar-cache/items.json. Es gratis y no usa IA. La tarea de GitHub lo hace cada día,
//            porque muchos feeds solo traen los artículos de los últimos días.
//   draft    Recoge, y con las noticias de los últimos 14 días pide a Gemini 5 ideas de alianzas.
//            Escribe los borradores en src/content/ideas/es y en/ (estado "published": se publican
//            solo cuando Pedro aprueba el Pull Request que abre la tarea).
//
// Uso:
//   node scripts/radar.mjs collect
//   node scripts/radar.mjs draft                     radar del viernes de esta semana (hora de Madrid)
//   node scripts/radar.mjs draft --date 2026-12-18   radar de otro viernes
//   node scripts/radar.mjs draft --friday-at 8       solo los viernes desde las 8 de Madrid (aunque GitHub se retrase)
//   node scripts/radar.mjs draft --force             aunque esa semana ya tenga ideas
//   node scripts/radar.mjs draft --dry-run --out /tmp/radar   sin clave: ideas de prueba, escribe en --out
//   --summary <archivo>                              escribe ahí el texto del Pull Request
//
// Variables: GEMINI_API_KEY (en GitHub: secret del repositorio). Opcionales: GEMINI_MODEL y EXA_API_KEY
// (si está, el viernes se suman 8 búsquedas en Exa a las noticias de los feeds).

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const IDEAS = 5;
const MIN_IDEAS = 3; // si menos de 3 ideas pasan las comprobaciones, no se abre nada
const DAYS_BACK = 14; // novedades de las dos últimas semanas
const KEEP_DAYS = 21; // cuánto guarda la caché
const MAX_ITEMS = 320; // noticias que ve Gemini como mucho
const POSTERS = ['cobalt', 'navy', 'cream', 'walnut', 'ink'];
const AVOID = ['WeTransact', 'NetSmartz', 'TD SYNNEX']; // nunca en el radar
const UA = 'Mozilla/5.0 (compatible; radar-del-viernes; +https://pedrogmz1.github.io)';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, '.radar-cache/items.json');

// Medios: feeds públicos. "pages": cuántas páginas pedir (solo en los feeds que lo permiten).
const FEEDS = [
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', pages: 4 },
  { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
  { name: 'The Register', url: 'https://www.theregister.com/headlines.atom' },
  { name: 'SiliconANGLE', url: 'https://siliconangle.com/feed/', pages: 3 },
  { name: 'Sifted', url: 'https://sifted.eu/feed' },
  { name: 'Tech.eu', url: 'https://tech.eu/feed/' },
  { name: 'Finextra', url: 'https://www.finextra.com/rss/headlines.aspx' },
  { name: 'The Fintech Times', url: 'https://thefintechtimes.com/feed/' },
  { name: 'PYMNTS', url: 'https://www.pymnts.com/feed/', pages: 3 },
  { name: 'El Referente', url: 'https://www.elreferente.es/feed/', pages: 3 },
  { name: 'El Ecosistema Startup', url: 'https://ecosistemastartup.com/feed/' },
  { name: 'Silicon.es', url: 'https://www.silicon.es/feed', pages: 2 },
  { name: 'Expansión', url: 'https://e00-expansion.uecdn.es/rss/economia-digital.xml' },
  { name: 'Computing.es', url: 'https://www.computing.es/feed/', pages: 2 },
];

// Búsquedas extra en Exa (solo si hay EXA_API_KEY): encuentran medios que no están en la lista de feeds.
const EXA_QUERIES = [
  'AI company strategic partnership announced',
  'acuerdo o alianza de inteligencia artificial entre empresas en España',
  'cloud provider partnership Europe sovereign cloud',
  'nube soberana acuerdo operador España',
  'AI startup raises funding to expand in Europe',
  'fintech partnership with bank launches product United States',
  'fintech española cierra ronda de financiación y expansión',
  'European fintech partnership payments launch',
];

// Solo pasan a Gemini las noticias que hablan de estos temas.
const TOPIC = /\b(ai|a\.i\.|artificial intelligence|inteligencia artificial|ia generativa|llm|model|modelo|agent|agente|cloud|nube|data ?cent(er|re)|centro de datos|sovereign|soberan|fintech|payment|pago|bank|banco|banca|neobank|stablecoin|lending|insurtech|partner|alianza|acuerdo|deal|acquir|adquier|funding|ronda|raises|capta|invest|inversi)/i;

const [command = 'draft'] = process.argv.slice(2).filter((a) => !a.startsWith('--')).slice(0, 1);
const { values: args } = parseArgs({
  allowPositionals: true,
  options: {
    date: { type: 'string' },
    'friday-at': { type: 'string' },
    force: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    out: { type: 'string' },
    summary: { type: 'string' },
  },
});

// ---------- fechas (siempre en hora de Madrid)
const madrid = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), weekday: p.weekday };
};
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isoWeek = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // lunes = 0
  d.setUTCDate(d.getUTCDate() - day + 3); // jueves de esa semana
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
};
const fridayOf = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return addDays(iso, (5 - d.getUTCDay() + 7) % 7); };
const now = madrid();
const date = args.date ?? fridayOf(now.date);
const week = isoWeek(date);

// ---------- 1 · recoger noticias de los feeds
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', textNodeName: '#text', processEntities: true, htmlEntities: true });
const text = (v) => (v == null ? '' : typeof v === 'object' ? text(v['#text'] ?? '') : String(v));
const clean = (html) => text(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const linkOf = (l) => {
  for (const x of arr(l)) {
    if (typeof x === 'string') return x;
    if (x['@_href'] && (!x['@_rel'] || x['@_rel'] === 'alternate')) return x['@_href'];
  }
  return '';
};

async function readFeed(feed) {
  const items = [];
  for (let page = 1; page <= (feed.pages ?? 1); page++) {
    const url = page === 1 ? feed.url : `${feed.url}${feed.url.includes('?') ? '&' : '?'}paged=${page}`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) { console.warn(`  ${feed.name}: HTTP ${res.status} (${url})`); break; }
      const doc = parser.parse(await res.text());
      const entries = [...arr(doc?.rss?.channel?.item), ...arr(doc?.feed?.entry), ...arr(doc?.['rdf:RDF']?.item)];
      if (!entries.length) break;
      for (const e of entries) {
        const link = linkOf(e.link) || text(e.guid);
        const when = new Date(text(e.pubDate || e.published || e.updated || e['dc:date']));
        if (!/^https?:\/\//.test(link) || Number.isNaN(when.getTime())) continue;
        items.push({
          title: clean(e.title),
          url: link.trim(),
          publisher: feed.name,
          date: when.toISOString().slice(0, 10),
          text: clean(e['content:encoded'] || e.description || e.summary || e.content).slice(0, 700),
        });
      }
    } catch (err) {
      console.warn(`  ${feed.name}: ${err.name === 'TimeoutError' ? 'no responde' : err.message}`);
      break;
    }
  }
  return items;
}

async function collect() {
  const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : [];
  const byUrl = new Map(cache.map((i) => [i.url, i]));
  const before = byUrl.size;
  for (const feed of FEEDS) {
    const items = await readFeed(feed);
    for (const i of items) if (!byUrl.has(i.url)) byUrl.set(i.url, i);
    console.log(`  ${feed.name}: ${items.length} artículos`);
  }
  const oldest = addDays(now.date, -KEEP_DAYS);
  const kept = [...byUrl.values()].filter((i) => i.date >= oldest).sort((a, b) => b.date.localeCompare(a.date));
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(kept, null, 1));
  console.log(`Caché: ${kept.length} noticias de los últimos ${KEEP_DAYS} días (${byUrl.size - before} nuevas).`);
  return kept;
}

if (command === 'collect') {
  await collect();
  process.exit(0);
}
if (command !== 'draft') { console.error(`Orden desconocida: ${command}. Usa collect o draft.`); process.exit(1); }

// Exa: una vez por radar (8 búsquedas), con las noticias de los últimos 14 días.
async function exaSearch(since, until) {
  if (!process.env.EXA_API_KEY || args['dry-run']) return [];
  const { default: Exa } = await import('exa-js');
  const exa = new Exa(process.env.EXA_API_KEY);
  const found = [];
  for (const query of EXA_QUERIES) {
    try {
      const res = await exa.search(query, {
        category: 'news',
        numResults: 8,
        startPublishedDate: `${since}T00:00:00.000Z`,
        endPublishedDate: `${until}T23:59:59.999Z`,
        contents: { text: { maxCharacters: 700 } },
      });
      for (const r of res.results) {
        if (!r.url || !r.publishedDate) continue;
        found.push({
          title: (r.title || '').trim(),
          url: r.url,
          publisher: new URL(r.url).hostname.replace(/^www\./, ''),
          date: r.publishedDate.slice(0, 10),
          text: (r.text || '').replace(/\s+/g, ' ').trim().slice(0, 700),
        });
      }
    } catch (err) {
      console.warn(`  Exa ("${query}"): ${err.message}`);
    }
  }
  console.log(`  Exa: ${found.length} artículos`);
  return found;
}

// ---------- 2 · ¿toca hacer el radar?
// GitHub puede lanzar la tarea con retraso: vale cualquier hora del viernes desde la indicada.
if (args['friday-at'] && !(now.weekday === 'Fri' && now.hour >= Number(args['friday-at']))) {
  console.log(`En Madrid es ${now.weekday} a las ${now.hour}:00; el radar se hace los viernes desde las ${args['friday-at']}:00.`);
  process.exit(0);
}
const contentDir = args.out ? path.resolve(args.out) : path.join(ROOT, 'src/content/ideas');

function readIdeas() {
  const dir = path.join(ROOT, 'src/content/ideas/es');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    return {
      slug: f.replace(/\.md$/, ''),
      week: (raw.match(/^week:\s*"?([^"\n]+)"?/m) || [])[1],
      urls: [...raw.matchAll(/^\s+url:\s*"([^"]+)"/gm)].map((m) => m[1]),
      raw,
    };
  });
}
const existing = readIdeas();
if (!args.force && !args['dry-run'] && existing.some((i) => i.week === week)) {
  console.log(`La semana ${week} ya tiene ideas. Usa --force para generarla otra vez.`);
  process.exit(0);
}
// Si ya hay una rama radar/<semana>-* en GitHub (un Pull Request sin aprobar), no se repite.
if (!args.force && !args['dry-run']) {
  try {
    const heads = execFileSync('git', ['ls-remote', '--heads', 'origin', `radar/${week}-*`], { cwd: ROOT, encoding: 'utf8' });
    if (heads.trim()) { console.log(`Ya hay un radar de la semana ${week} esperando revisión. No hago otro.`); process.exit(0); }
  } catch { /* sin acceso a GitHub (en local): seguimos */ }
}
const usedUrls = new Set(existing.flatMap((i) => i.urls));
const usedSlugs = new Set(existing.map((i) => i.slug));

// ---------- 3 · pedir a Gemini las ideas
const Lang = z.object({
  title: z.string().describe('Titular claro, 50-90 caracteres: quién hace qué y qué alianza falta. Sin juegos de palabras.'),
  summary: z.string().describe('Qué ha pasado, en 2 o 3 frases, solo con hechos de las fuentes citadas.'),
  why: z.string().describe('Por qué importa y qué empresas podrían aliarse, en 2 o 3 frases. Es razonamiento propio: no lo presentes como un hecho.'),
  partner_roles: z.array(z.string()).describe('Qué aportaría cada socio, en el mismo orden que partners. Una frase corta cada uno.'),
});
const Idea = z.object({
  slug: z.string().describe('Nombre de archivo en minúsculas, palabras en español separadas por guiones, 3-6 palabras.'),
  sector: z.enum(['ia', 'cloud', 'fintech']),
  region: z.enum(['es', 'eu', 'us']).describe('Dónde ocurre la novedad.'),
  source_ids: z.array(z.number().int()).describe('Los id de las fuentes que cuentan esta misma novedad: al menos dos, de medios distintos.'),
  partners: z.array(z.object({ company: z.string() })).describe('Las dos empresas de la alianza posible.'),
  es: Lang.describe('En español de España.'),
  en: Lang.describe('The same idea in British English.'),
});
const Radar = z.object({ ideas: z.array(Idea) });

const SYSTEM = `Eres el editor del "Radar del viernes" del blog personal de Pedro Garrido sobre alianzas en IA, cloud y fintech.
Cada semana eliges ${IDEAS} novedades recientes de la lista de noticias y, para cada una, propones una alianza posible entre dos empresas.

Reglas:
- Usa solo las noticias de la lista. Cada idea cita al menos dos noticias de medios distintos que cuenten la misma novedad. Si una novedad solo aparece en un medio, no la elijas.
- "summary" contiene solo hechos que dicen esas noticias (quién, qué, cuándo, cifras). Nada inventado.
- "why" es tu razonamiento sobre la alianza: escríbelo como posibilidad ("podría", "tendría sentido"), nunca como algo anunciado.
- Reparte: al menos una idea de IA, una de cloud y una de fintech; al menos una de España y una de Europa si la lista lo permite.
- Prefiere novedades que dejen una alianza clara por hacer, no noticias de última hora ni rumores.
- Nunca incluyas ${AVOID.join(', ')}. No des consejos de inversión.
- Estilo: frases cortas, palabras sencillas, sin guiones largos, sin exclamaciones, sin adjetivos de marketing. El español es el de España.
- Evita repetir las empresas protagonistas de las semanas anteriores si hay otras opciones.
Responde solo con el JSON pedido.`;

function prompt(sources, errors) {
  const example = existing[0]?.raw ?? '';
  const prev = existing.map((i) => i.slug).join(', ') || 'ninguna';
  const list = sources.map((s) => `[${s.id}] ${s.title}\nMedio: ${s.publisher} · ${s.date}\n${s.text}`).join('\n\n');
  return [
    `Radar de la semana ${week} (viernes ${date}). Noticias de los últimos ${DAYS_BACK} días:`,
    list,
    `Ideas de semanas anteriores (no las repitas): ${prev}.`,
    example && `Así se ve una idea ya publicada, como referencia de tono y longitud:\n${example}`,
    errors && `Tu respuesta anterior no pasó estas comprobaciones. Corrígelas:\n- ${errors.join('\n- ')}`,
    `Devuelve exactamente ${IDEAS} ideas.`,
  ].filter(Boolean).join('\n\n');
}

// El esquema JSON de Zod, sin los campos que la API de Gemini no necesita ($schema, límites de enteros).
function schemaFor(zodType) {
  const strip = (o) => {
    if (Array.isArray(o)) return o.map(strip);
    if (!o || typeof o !== 'object') return o;
    return Object.fromEntries(Object.entries(o).filter(([k]) => !['$schema', 'minimum', 'maximum'].includes(k)).map(([k, v]) => [k, strip(v)]));
  };
  return strip(z.toJSONSchema(zodType));
}

async function draft(sources, errors) {
  if (args['dry-run']) return fakeRadar(sources);
  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const res = await ai.models.generateContent({
    model: MODEL,
    contents: prompt(sources, errors),
    config: {
      systemInstruction: SYSTEM,
      responseMimeType: 'application/json',
      responseJsonSchema: schemaFor(Radar),
      maxOutputTokens: 16000,
    },
  });
  const raw = res.text;
  if (!raw) throw new Error(`Gemini no devolvió texto (${res.candidates?.[0]?.finishReason ?? 'sin motivo'}).`);
  const parsed = Radar.safeParse(JSON.parse(raw));
  if (!parsed.success) throw new Error(`La respuesta de Gemini no tenía el formato esperado: ${parsed.error.message}`);
  const u = res.usageMetadata;
  if (u) console.log(`Gemini (${MODEL}): ${u.promptTokenCount} tokens de entrada, ${u.candidatesTokenCount} de salida.`);
  return parsed.data;
}

// ---------- 4 · comprobar lo que devuelve
function problems(idea, byId) {
  const errs = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+){1,7}$/.test(idea.slug)) errs.push('el slug no es válido');
  if (usedSlugs.has(idea.slug)) errs.push('el slug ya existe');
  const ids = [...new Set(idea.source_ids)];
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length) errs.push(`cita noticias que no están en la lista (${unknown.join(', ')})`);
  const pubs = new Set(ids.filter((id) => byId.has(id)).map((id) => byId.get(id).publisher));
  if (pubs.size < 2) errs.push('necesita al menos dos noticias de medios distintos');
  if (idea.partners.length < 1 || idea.partners.length > 3) errs.push('necesita una a tres empresas en partners');
  for (const l of ['es', 'en']) {
    if (idea[l].partner_roles.length !== idea.partners.length) errs.push(`en "${l}", partner_roles no coincide con partners`);
    if (/[—–]/.test(`${idea[l].title}${idea[l].summary}${idea[l].why}`)) errs.push(`en "${l}" hay guiones largos`);
  }
  if (AVOID.some((a) => JSON.stringify(idea).toLowerCase().includes(a.toLowerCase()))) errs.push('nombra una empresa que no puede salir');
  return errs;
}
function check(radar, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const seen = new Set();
  const good = [];
  const errors = [];
  radar.ideas.forEach((idea, n) => {
    const errs = problems(idea, byId);
    if (seen.has(idea.slug)) errs.push('el slug está repetido');
    seen.add(idea.slug);
    if (errs.length) errors.push(`Idea ${n + 1} (${idea.slug}): ${errs.join('; ')}.`);
    else good.push(idea);
  });
  if (radar.ideas.length !== IDEAS) errors.push(`Hay ${radar.ideas.length} ideas; tienen que ser ${IDEAS}.`);
  for (const s of ['ia', 'cloud', 'fintech']) if (!good.some((i) => i.sector === s)) errors.push(`Falta una idea de ${s}.`);
  return { good: good.slice(0, IDEAS), errors };
}

// ---------- 5 · escribir los archivos
const q = (s) => JSON.stringify(s);
function write(ideas, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const files = [];
  ideas.forEach((idea, n) => {
    const srcs = [...new Set(idea.source_ids)].map((id) => byId.get(id)).filter(Boolean);
    for (const lang of ['es', 'en']) {
      const L = idea[lang];
      const lines = [
        '---',
        `title: ${q(L.title)}`,
        `summary: ${q(L.summary)}`,
        `sector: ${idea.sector}`,
        `region: ${idea.region}`,
        `week: "${week}"`,
        `date: ${date}`,
        `order: ${n + 1}`,
        `why: ${q(L.why)}`,
        'partners:',
        ...idea.partners.flatMap((p, k) => [`  - company: ${q(p.company)}`, `    role: ${q(L.partner_roles[k] ?? '')}`]),
        'sources:',
        ...srcs.flatMap((s) => [`  - title: ${q(s.title)}`, `    publisher: ${q(s.publisher)}`, `    date: ${s.date}`, `    url: ${q(s.url)}`]),
        '# take: "Tu opinión, con tus palabras (opcional)"',
        'status: published',
        `poster: ${POSTERS[n % POSTERS.length]}`,
        '---',
        '',
      ];
      const file = path.join(contentDir, lang, `${idea.slug}.md`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, lines.join('\n'));
      files.push(path.relative(ROOT, file));
    }
  });
  return files;
}

function prBody(ideas, sources, notes) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const items = ideas.map((idea, n) => {
    const srcs = [...new Set(idea.source_ids)].map((id) => byId.get(id)).filter(Boolean);
    return [
      `### ${n + 1}. ${idea.es.title}`,
      `${idea.sector} · ${idea.region} · \`src/content/ideas/es/${idea.slug}.md\``,
      '',
      idea.es.summary,
      '',
      `**Alianza posible:** ${idea.partners.map((p) => p.company).join(' + ')}. ${idea.es.why}`,
      '',
      ...srcs.map((s) => `- [${s.title}](${s.url}) · ${s.publisher} · ${s.date}`),
    ].join('\n');
  });
  return [
    `${ideas.length} ideas para el radar de la semana ${week} (viernes ${date}), sacadas de ${sources.length} noticias de ${FEEDS.length} medios${process.env.EXA_API_KEY ? ' y de Exa' : ''} en los últimos ${DAYS_BACK} días.`,
    '',
    '**Antes de aprobar:** abre las fuentes, corrige lo que haga falta, añade tu opinión en `take` si quieres y borra los dos archivos (es y en) de la idea que no te convenza. Al aprobar (merge), la web se publica sola.',
    notes.length ? `\n**Ideas descartadas por las comprobaciones:**\n- ${notes.join('\n- ')}` : '',
    '',
    ...items,
    '',
    `Generado por \`scripts/radar.mjs\` con ${MODEL} y los feeds RSS de los medios${process.env.EXA_API_KEY ? ' y Exa' : ''}.`,
  ].join('\n');
}

// ---------- datos de prueba para --dry-run (no son noticias reales)
const fakeLang = (n, l) => ({ title: `${l === 'es' ? 'Idea de prueba' : 'Test idea'} ${n}`, summary: 'Resumen de prueba.', why: 'Razonamiento de prueba.', partner_roles: ['Socio uno', 'Socio dos'] });
const fakeRadar = (sources) => ({ ideas: [1, 2, 3, 4, 5].map((n) => {
  const a = sources[n * 7] ?? sources[0];
  const b = sources.find((s) => s.publisher !== a.publisher) ?? sources[1];
  return {
    slug: `idea-de-prueba-${n}`, sector: ['ia', 'cloud', 'fintech'][n % 3], region: ['es', 'eu', 'us'][n % 3],
    source_ids: [a.id, b.id], partners: [{ company: 'Empresa A' }, { company: 'Empresa B' }], es: fakeLang(n, 'es'), en: fakeLang(n, 'en'),
  };
}) });

// ---------- en marcha
if (!args['dry-run'] && !process.env.GEMINI_API_KEY) { console.error('Falta la variable GEMINI_API_KEY.'); process.exit(1); }
console.log(`Radar de la semana ${week} (viernes ${date}).`);
const since = addDays(date, -DAYS_BACK);
const cached = await collect();
const seenUrls = new Set(cached.map((i) => i.url));
const fromExa = (await exaSearch(since, date)).filter((i) => !seenUrls.has(i.url) && seenUrls.add(i.url));
const all = [...cached, ...fromExa].sort((a, b) => b.date.localeCompare(a.date));
const sources = all
  .filter((i) => i.date >= since && i.date <= date && !usedUrls.has(i.url))
  .filter((i) => TOPIC.test(`${i.title} ${i.text}`))
  .filter((i) => !AVOID.some((a) => `${i.title} ${i.text}`.toLowerCase().includes(a.toLowerCase())))
  .slice(0, MAX_ITEMS)
  .map((s, k) => ({ id: k + 1, ...s }));
console.log(`${sources.length} noticias sobre IA, cloud y fintech desde el ${since}.`);
if (sources.length < IDEAS * 2) { console.error('Muy pocas noticias para el radar.'); process.exit(1); }

let radar = await draft(sources);
let { good, errors } = check(radar, sources);
if (errors.length) {
  console.log(`Primera respuesta con ${errors.length} problemas; pido una corrección.`);
  radar = await draft(sources, errors);
  ({ good, errors } = check(radar, sources));
}
if (good.length < MIN_IDEAS) { console.error(`Solo ${good.length} ideas pasan las comprobaciones:\n- ${errors.join('\n- ')}`); process.exit(1); }
if (errors.length) console.log(`Sigo con ${good.length} ideas. Avisos:\n- ${errors.join('\n- ')}`);

const files = write(good, sources);
console.log(`Escritos ${files.length} archivos:\n${files.join('\n')}`);
if (args.summary) fs.writeFileSync(args.summary, prBody(good, sources, errors));
// En GitHub Actions, avisa al paso siguiente de que hay ideas nuevas y de qué semana son
if (process.env.GITHUB_OUTPUT && !args['dry-run']) fs.appendFileSync(process.env.GITHUB_OUTPUT, `created=true\nweek=${week}\nideas=${good.length}\n`);
