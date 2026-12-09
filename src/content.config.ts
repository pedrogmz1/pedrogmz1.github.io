// Modelo de datos del contenido. Cada idea y cada artículo es un archivo Markdown
// con su versión en español (es/) y en inglés (en/), con el mismo nombre de archivo.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const sector = z.enum(['ia', 'cloud', 'fintech', 'partnerships']);
const region = z.enum(['es', 'eu', 'us', 'global']);

// Una idea del "Radar del viernes": una novedad reciente + la alianza que sugiere.
const ideas = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/ideas' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(), // lo que dicen las fuentes, 1 o 2 frases
    sector,
    region,
    week: z.string(), // semana ISO, p. ej. "2026-W50"
    order: z.number().int().default(9), // posición en el radar de esa semana
    date: z.coerce.date(), // viernes en que se publica el radar
    why: z.string(), // por qué importa
    partners: z.array(z.object({ company: z.string(), role: z.string(), url: z.string().url().optional() })).min(1),
    sources: z.array(z.object({ title: z.string(), publisher: z.string(), date: z.coerce.date(), url: z.string().url() })).min(2),
    take: z.string().optional(), // la opinión de Pedro, con sus palabras
    status: z.enum(['draft', 'published', 'discarded']).default('draft'),
    poster: z.enum(['cobalt', 'navy', 'cream', 'walnut', 'ink']).default('cream'),
    article: z.string().optional(), // si la idea se convirtió en artículo
  }),
});

// Un artículo del archivo.
const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    dek: z.string(), // entradilla de una frase
    date: z.coerce.date(),
    tags: z.array(sector).min(1),
    idea: z.string().optional(),
    pair: z.string(), // nombre del mismo artículo en el otro idioma
    draft: z.boolean().default(false),
  }),
});

export const collections = { ideas, articles };
