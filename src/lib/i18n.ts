// Textos fijos de la interfaz en los dos idiomas. El contenido (ideas y artículos)
// vive en src/content/; aquí solo van las palabras de la web.
export type Lang = 'es' | 'en';
export const langs: Lang[] = ['es', 'en'];

export const paths = {
  es: { home: '/es/', ideas: '/es/ideas/', articles: '/es/articulos/', privacy: '/es/privacidad/' },
  en: { home: '/en/', ideas: '/en/ideas/', articles: '/en/articles/', privacy: '/en/privacy/' },
} as const;

export const sectorLabel = {
  es: { ia: 'IA', cloud: 'Cloud', fintech: 'Fintech', partnerships: 'Partnerships' },
  en: { ia: 'AI', cloud: 'Cloud', fintech: 'Fintech', partnerships: 'Partnerships' },
} as const;

export const regionLabel = {
  es: { es: 'España', eu: 'Europa', us: 'EE. UU.', global: 'Global' },
  en: { es: 'Spain', eu: 'Europe', us: 'US', global: 'Global' },
} as const;

export const t = {
  es: {
    skip: 'Saltar al contenido',
    nav: { radar: 'Radar', map: 'Mapa', process: 'Proceso', articles: 'Artículos', about: 'Sobre mí' },
    main: 'Leer el radar',
    other: 'English',
    otherLang: 'en' as Lang,
    modeDark: 'Cambiar a modo oscuro',
    modeLight: 'Cambiar a modo claro',
    menu: 'Menú',
    title: 'Pedro Garrido: blog de alianzas en IA, cloud y fintech',
    description:
      'Cada viernes, cinco novedades de IA, cloud y fintech de las dos últimas semanas y las alianzas entre empresas que sugieren, con sus fuentes.',
    hero: {
      h1: 'Blog de alianzas en IA, cloud y fintech',
      lead: 'Cada viernes reúno cinco novedades de las dos últimas semanas y propongo qué empresas deberían aliarse. Cada idea lleva al menos dos fuentes.',
      second: 'Ver los artículos',
      proof: 'Lo escribe Pedro Garrido, a título personal.',
    },
    radar: {
      h2: 'Cinco alianzas posibles esta semana.',
      muted: 'Abre una para ver los socios y las fuentes.',
      sources: 'fuentes',
      week: 'Semana',
    },
    map: {
      h2: 'Mapa de alianzas posibles.',
      muted: (c: number, e: number) => `${c} empresas, ${e} ideas. Pincha una línea.`,
      note: 'Línea discontinua: alianza posible, no anunciada',
      idea: 'idea',
      ideas: 'ideas',
    },
    process: {
      h2: 'Cómo nace cada idea del radar',
    },
    archive: {
      h2: 'Archivo de artículos, del más reciente al más antiguo',
      lead: 'Lo que escribo cuando una idea del radar da para más.',
      search: 'Buscar en los artículos',
      all: 'Todos',
      empty: 'Ningún artículo coincide con esa búsqueda.',
      count: (n: number) => (n === 1 ? '1 artículo' : `${n} artículos`),
    },
    about: {
      h2: 'Quién escribe este blog',
      p1: 'Soy Pedro Garrido y trabajo en partnerships de tecnología. Aquí escribo a título personal sobre las alianzas que veo venir en IA, cloud y fintech.',
      p2: 'Cada idea del radar parte de una búsqueda automática; la reviso, le añado mi opinión y solo entonces se publica.',
      github: 'Ver mi perfil de GitHub',
    },
    close: {
      h2: 'El radar sale cada viernes',
      lead: 'Cinco ideas nuevas a las 8:00, hora de Madrid, con sus fuentes enlazadas.',
    },
    footer: {
      lede: 'Blog personal sobre alianzas en IA, cloud y fintech.',
      blog: 'Blog',
      about: 'Sobre mí',
      language: 'Idioma',
      privacy: 'Privacidad',
    },
    idea: {
      what: 'Qué ha pasado',
      why: 'Por qué importa',
      partners: 'Posibles socios',
      sources: 'Fuentes',
      take: 'Mi opinión',
      open: 'Abrir la idea en su página',
      close: 'Cerrar',
      back: 'Volver al radar',
      read: 'Leer el artículo',
    },
    react: {
      label: '¿Qué te parece?',
      interest: 'Me interesa',
      disagree: 'Discrepo',
      good: 'Buena alianza',
    },
    article: { back: 'Volver a los artículos', from: 'Sale de la idea' },
    date: 'es-ES',
  },
  en: {
    skip: 'Skip to content',
    nav: { radar: 'Radar', map: 'Map', process: 'Process', articles: 'Articles', about: 'About' },
    main: 'Read the radar',
    other: 'Español',
    otherLang: 'es' as Lang,
    modeDark: 'Switch to dark mode',
    modeLight: 'Switch to light mode',
    menu: 'Menu',
    title: 'Pedro Garrido: a blog on AI, cloud and fintech partnerships',
    description:
      'Every Friday, five AI, cloud and fintech developments from the last two weeks and the company partnerships they suggest, with their sources.',
    hero: {
      h1: 'A blog on AI, cloud and fintech partnerships',
      lead: 'Every Friday I gather five developments from the last two weeks and suggest which companies should team up. Every idea links at least two sources.',
      second: 'See the articles',
      proof: 'Written by Pedro Garrido, in a personal capacity.',
    },
    radar: {
      h2: 'Five possible partnerships this week.',
      muted: 'Open one to see the partners and the sources.',
      sources: 'sources',
      week: 'Week',
    },
    map: {
      h2: 'A map of possible partnerships.',
      muted: (c: number, e: number) => `${c} companies, ${e} ideas. Click a line.`,
      note: 'Dashed line: a possible partnership, not an announced one',
      idea: 'idea',
      ideas: 'ideas',
    },
    process: {
      h2: 'How each radar idea is made',
    },
    archive: {
      h2: 'The article archive, newest first',
      lead: 'What I write when a radar idea deserves more room.',
      search: 'Search the articles',
      all: 'All',
      empty: 'No article matches that search.',
      count: (n: number) => (n === 1 ? '1 article' : `${n} articles`),
    },
    about: {
      h2: 'Who writes this blog',
      p1: 'I am Pedro Garrido and I work in technology partnerships. Here I write in a personal capacity about the partnerships I see coming in AI, cloud and fintech.',
      p2: 'Every radar idea starts as an automatic search; I review it, add my view, and only then is it published.',
      github: 'See my GitHub profile',
    },
    close: {
      h2: 'The radar comes out every Friday',
      lead: 'Five new ideas at 8:00 Madrid time, with their sources linked.',
    },
    footer: {
      lede: 'A personal blog on AI, cloud and fintech partnerships.',
      blog: 'Blog',
      about: 'About',
      language: 'Language',
      privacy: 'Privacy',
    },
    idea: {
      what: 'What happened',
      why: 'Why it matters',
      partners: 'Possible partners',
      sources: 'Sources',
      take: 'My view',
      open: 'Open the idea on its own page',
      close: 'Close',
      back: 'Back to the radar',
      read: 'Read the article',
    },
    react: {
      label: 'What do you think?',
      interest: 'Interested',
      disagree: 'I disagree',
      good: 'Good match',
    },
    article: { back: 'Back to the articles', from: 'Comes from the idea' },
    date: 'en-GB',
  },
};

export function fmtDate(d: Date, lang: Lang, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return d.toLocaleDateString(t[lang].date, { ...opts, timeZone: 'Europe/Madrid' });
}

// "es/mi-idea" -> "mi-idea"
export const slugOf = (id: string) => id.split('/').slice(1).join('/');
