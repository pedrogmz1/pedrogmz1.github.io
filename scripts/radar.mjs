#!/usr/bin/env node
// Radar del viernes: busca novedades con Exa, pide a Claude 5 ideas de alianzas y escribe los
// borradores en src/content/ideas/es y en/ (estado "published": se publican solo cuando Pedro
// aprueba el Pull Request que abre la tarea de GitHub Actions).
//
// Uso:
//   node scripts/radar.mjs                     radar del viernes de esta semana (hora de Madrid)
//   node scripts/radar.mjs --date 2026-12-18   radar de otro viernes
//   node scripts/radar.mjs --madrid-hour 8     no hace nada si en Madrid no son las 8 (para el cron)
//   node scripts/radar.mjs --force             aunque esa semana ya tenga ideas
//   node scripts/radar.mjs --dry-run --out /tmp/radar   sin claves: datos de prueba, escribe en --out
//   --summary <archivo>                        escribe ahí el texto del Pull Request
//
// Variables: ANTHROPIC_API_KEY y EXA_API_KEY (en GitHub: secrets del repositorio).

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

const MODEL = 'claude-opus-5-5';
const IDEAS = 5;
const DAYS_BACK = 14; // novedades de las dos últimas semanas
const POSTERS = ['cobalt', 'navy', 'cream', 'walnut', 'ink'];
const AVOID = ['WeTransact', 'NetSmartz', 'TD SYNNEX']; // nunca en el radar
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// Búsquedas: IA, cloud y fintech; España, Europa y EE. UU.; en inglés y en español.
const QUERIES = [
  'AI company strategic partnership announced',
  'acuerdo o alianza de inteligencia artificial entre empresas en España',
  'cloud provider partnership Europe sovereign cloud',
  'nube soberana acuerdo operador España',
  'AI startup raises funding to expand in Europe',
  'fintech partnership with bank launches product United States',
  'fintech española cierra ronda de financiación y expansión',
  'European fintech partnership payments launch',
];

const { values: args } = parseArgs({
  options: {
    date: { type: 'string' },
    'madrid-hour': { type: 'string' },
    force: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    out: { type: 'string' },
    summary: { type: 'string' },
  },
});

// ---------- fechas (siempre en hora de Madrid)
const madrid = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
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
if (args['madrid-hour'] && now.hour !== Number(args['madrid-hour'])) {
  console.log(`En Madrid son las ${now.hour}:00, no las ${args['madrid-hour']}:00. No hago nada.`);
  process.exit(0);
}
const date = args.date ?? fridayOf(now.date);
const week = isoWeek(date);
const contentDir = args.out ? path.resolve(args.out) : path.join(ROOT, 'src/content/ideas');

// ---------- lo que ya hay publicado (para no repetir semana, fuentes ni nombres)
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
const usedUrls = new Set(existing.flatMap((i) => i.urls));
const usedSlugs = new Set(existing.map((i) => i.slug));

// ---------- 1 · buscar con Exa
const publisherOf = (url) => new URL(url).hostname.replace(/^www\./, '');

async function search() {
  if (args['dry-run']) return FAKE_SOURCES;
  const { default: Exa } = await import('exa-js');
  const exa = new Exa(process.env.EXA_API_KEY);
  const since = addDays(date, -DAYS_BACK);
  const seen = new Map();
  for (const q of QUERIES) {
    const res = await exa.search(q, {
      category: 'news',
      numResults: 8,
      startPublishedDate: `${since}T00:00:00.000Z`,
      endPublishedDate: `${date}T23:59:59.999Z`,
      contents: { text: { maxCharacters: 1500 } },
    });
    for (const r of res.results) {
      if (!r.url || !r.publishedDate || usedUrls.has(r.url) || seen.has(r.url)) continue;
      const text = (r.text || '').replace(/\s+/g, ' ').trim();
      if (text.length < 200) continue;
      if (AVOID.some((a) => `${r.title} ${text}`.toLowerCase().includes(a.toLowerCase()))) continue;
      seen.set(r.url, { title: (r.title || '').trim(), url: r.url, publisher: publisherOf(r.url), date: r.publishedDate.slice(0, 10), text });
    }
  }
  return [...seen.values()].map((s, i) => ({ id: i + 1, ...s }));
}

// ---------- 2 · pedir a Claude las 5 ideas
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
Cada semana eliges ${IDEAS} novedades recientes de la lista de fuentes y, para cada una, propones una alianza posible entre dos empresas.

Reglas:
- Usa solo las fuentes de la lista. Cada idea cita al menos dos fuentes de medios distintos que cuenten la misma novedad. Si una novedad solo tiene una fuente, no la elijas.
- "summary" contiene solo hechos que dicen esas fuentes (quién, qué, cuándo, cifras). Nada inventado.
- "why" es tu razonamiento sobre la alianza: escríbelo como posibilidad ("podría", "tendría sentido"), nunca como algo anunciado.
- Reparte: al menos una idea de IA, una de cloud y una de fintech; al menos una de España y una de Europa.
- Prefiere novedades que dejen una alianza clara por hacer, no noticias de última hora ni rumores.
- Nunca incluyas ${AVOID.join(', ')}. No des consejos de inversión.
- Estilo: frases cortas, palabras sencillas, sin guiones largos, sin exclamaciones, sin adjetivos de marketing. El español es el de España.
- Evita repetir las empresas protagonistas de las semanas anteriores si hay otras opciones.`;

function prompt(sources, errors) {
  const example = existing[0]?.raw ?? '';
  const prev = existing.map((i) => i.slug).join(', ') || 'ninguna';
  const list = sources.map((s) => `[${s.id}] ${s.title}\nMedio: ${s.publisher} · ${s.date}\n${s.text}`).join('\n\n');
  return [
    `Radar de la semana ${week} (viernes ${date}). Fuentes de los últimos ${DAYS_BACK} días:`,
    list,
    `Ideas de semanas anteriores (no las repitas): ${prev}.`,
    example && `Así se ve una idea ya publicada, como referencia de tono y longitud:\n${example}`,
    errors && `Tu respuesta anterior no pasó estas comprobaciones. Corrígelas:\n- ${errors.join('\n- ')}`,
    `Devuelve exactamente ${IDEAS} ideas.`,
  ].filter(Boolean).join('\n\n');
}

async function draft(sources, errors) {
  if (args['dry-run']) return FAKE_RADAR;
  const client = new Anthropic();
  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default', // si el modelo declina, la API repite la petición con otro modelo
    output_config: { effort: 'high', format: betaZodOutputFormat(Radar) },
    system: SYSTEM,
    messages: [{ role: 'user', content: prompt(sources, errors) }],
  });
  if (res.stop_reason === 'refusal') throw new Error(`Claude declinó la petición (${res.stop_details?.category ?? 'sin categoría'}).`);
  if (res.stop_reason === 'max_tokens') throw new Error('La respuesta se cortó por longitud.');
  if (!res.parsed_output) throw new Error('La respuesta no tenía el formato esperado.');
  console.log(`Claude: ${res.usage.input_tokens} tokens de entrada, ${res.usage.output_tokens} de salida.`);
  return res.parsed_output;
}

// ---------- 3 · comprobar lo que devuelve
function check(radar, sources) {
  const errors = [];
  const byId = new Map(sources.map((s) => [s.id, s]));
  if (radar.ideas.length !== IDEAS) errors.push(`Hay ${radar.ideas.length} ideas; tienen que ser ${IDEAS}.`);
  const slugs = new Set();
  radar.ideas.forEach((idea, n) => {
    const tag = `Idea ${n + 1} (${idea.slug})`;
    if (!/^[a-z0-9]+(-[a-z0-9]+){1,7}$/.test(idea.slug)) errors.push(`${tag}: el slug no es válido.`);
    if (slugs.has(idea.slug) || usedSlugs.has(idea.slug)) errors.push(`${tag}: el slug ya existe.`);
    slugs.add(idea.slug);
    const ids = [...new Set(idea.source_ids)];
    const unknown = ids.filter((id) => !byId.has(id));
    if (unknown.length) errors.push(`${tag}: cita fuentes que no están en la lista (${unknown.join(', ')}).`);
    const pubs = new Set(ids.filter((id) => byId.has(id)).map((id) => byId.get(id).publisher));
    if (pubs.size < 2) errors.push(`${tag}: necesita al menos dos fuentes de medios distintos.`);
    if (idea.partners.length < 1 || idea.partners.length > 3) errors.push(`${tag}: necesita una a tres empresas en partners.`);
    for (const l of ['es', 'en']) {
      if (idea[l].partner_roles.length !== idea.partners.length) errors.push(`${tag}: en "${l}", partner_roles no coincide con partners.`);
      if (/[—–]/.test(`${idea[l].title}${idea[l].summary}${idea[l].why}`)) errors.push(`${tag}: en "${l}" hay guiones largos.`);
    }
    if (AVOID.some((a) => JSON.stringify(idea).toLowerCase().includes(a.toLowerCase()))) errors.push(`${tag}: nombra una empresa que no puede salir.`);
  });
  for (const s of ['ia', 'cloud', 'fintech']) if (!radar.ideas.some((i) => i.sector === s)) errors.push(`Falta una idea de ${s}.`);
  return errors;
}

// ---------- 4 · escribir los archivos
const q = (s) => JSON.stringify(s);
function write(radar, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const files = [];
  radar.ideas.forEach((idea, n) => {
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

function prBody(radar, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const items = radar.ideas.map((idea, n) => {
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
    `Cinco ideas para el radar de la semana ${week} (viernes ${date}), sacadas de ${sources.length} noticias de los últimos ${DAYS_BACK} días.`,
    '',
    '**Antes de aprobar:** abre las fuentes, corrige lo que haga falta, añade tu opinión en `take` si quieres y borra los dos archivos (es y en) de la idea que no te convenza. Al aprobar (merge), la web se publica sola.',
    '',
    ...items,
    '',
    `Generado por \`scripts/radar.mjs\` con ${MODEL} y Exa.`,
  ].join('\n');
}

// ---------- datos de prueba para --dry-run (no son noticias reales)
const FAKE_SOURCES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => ({
  id, title: `Noticia de prueba ${id}`, url: `https://medio${id % 5}.example/noticia-${id}`, publisher: `medio${id % 5}.example`, date: addDays(date, -id), text: 'Texto de prueba.',
}));
const fakeLang = (n, l) => ({ title: `${l === 'es' ? 'Idea de prueba' : 'Test idea'} ${n}`, summary: 'Resumen de prueba.', why: 'Razonamiento de prueba.', partner_roles: ['Socio uno', 'Socio dos'] });
const FAKE_RADAR = { ideas: [1, 2, 3, 4, 5].map((n) => ({
  slug: `idea-de-prueba-${n}`, sector: ['ia', 'cloud', 'fintech'][n % 3], region: ['es', 'eu', 'us'][n % 3],
  source_ids: [n, n + 1], partners: [{ company: 'Empresa A' }, { company: 'Empresa B' }], es: fakeLang(n, 'es'), en: fakeLang(n, 'en'),
})) };

// ---------- en marcha
if (!args['dry-run']) {
  for (const k of ['ANTHROPIC_API_KEY', 'EXA_API_KEY']) if (!process.env[k]) { console.error(`Falta la variable ${k}.`); process.exit(1); }
}
console.log(`Radar de la semana ${week} (viernes ${date}).`);
const sources = await search();
console.log(`${sources.length} noticias nuevas de los últimos ${DAYS_BACK} días.`);
if (sources.length < IDEAS * 2) { console.error('Muy pocas noticias para cinco ideas con dos fuentes cada una.'); process.exit(1); }

let radar = await draft(sources);
let errors = check(radar, sources);
if (errors.length) {
  console.log(`Primera respuesta con ${errors.length} problemas; pido una corrección.`);
  radar = await draft(sources, errors);
  errors = check(radar, sources);
}
if (errors.length) { console.error(`El radar no pasa las comprobaciones:\n- ${errors.join('\n- ')}`); process.exit(1); }

const files = write(radar, sources);
console.log(`Escritos ${files.length} archivos:\n${files.join('\n')}`);
if (args.summary) fs.writeFileSync(args.summary, prBody(radar, sources));
// En GitHub Actions, avisa al paso siguiente de que hay ideas nuevas y de qué semana son
if (process.env.GITHUB_OUTPUT && !args['dry-run']) fs.appendFileSync(process.env.GITHUB_OUTPUT, `created=true\nweek=${week}\n`);
