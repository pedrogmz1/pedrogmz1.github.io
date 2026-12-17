# Pedro Garrido · blog de alianzas en IA, cloud y fintech

Blog personal en español e inglés. Arriba, el **Radar del viernes**: cinco novedades de las dos últimas
semanas y la alianza entre empresas que sugiere cada una, con al menos dos fuentes. Debajo, el archivo
de artículos con búsqueda y temas.

Web: https://pedrogmz1.github.io

## Cómo está hecho

| Pieza | Qué es |
|---|---|
| [Astro](https://astro.build) | Genera la web como HTML estático (sin servidor), en `/es/` y `/en/` |
| Kit de diseño de la skill `design-taste-frontend` | `public/assets/` (no se edita a mano) |
| `public/css/site.css` | El estilo propio: "Bauhaus nocturno", modo claro y oscuro, pósters, panel lateral |
| `public/js/site.js` | Modo claro/oscuro, panel de las ideas, búsqueda del archivo y reacciones |
| Supabase | Solo guarda las reacciones anónimas (proyecto `pedro-blog`, región París) |
| GitHub Pages | Publica la web en cada cambio de `main` (`.github/workflows/deploy.yml`) |

```
src/content/ideas/es|en/<idea>.md        una idea del radar (frontmatter = modelo de datos)
src/content/articles/es|en/<art>.md      un artículo
src/content.config.ts                    el modelo de datos de ideas y artículos
src/lib/i18n.ts                          los textos fijos de la web en los dos idiomas
src/components/Home.astro                la portada
src/pages/                               las rutas: /es/, /en/, ideas, artículos, privacidad
supabase/migrations/                     tabla y funciones de las reacciones
```

## Modelo de datos

- **Idea** (`src/content/ideas/`): título, resumen de lo que dicen las fuentes, sector (`ia`, `cloud`,
  `fintech`, `partnerships`), región (`es`, `eu`, `us`, `global`), semana ISO, fecha del radar, orden,
  por qué importa, posibles socios (empresa, papel, web), fuentes (título, medio, fecha, enlace; mínimo
  dos), tu opinión (`take`), estado (`draft`, `published`, `discarded`), color del póster y, si la
  conviertes en artículo, su nombre.
- **Artículo** (`src/content/articles/`): título, entradilla, fecha, temas, la idea de la que sale,
  `pair` (el nombre del mismo artículo en el otro idioma) y `draft`.
- **Reacción** (Supabase, tabla `reactions`): ficha (`idea:<nombre>` o `article:<nombre>`), tipo
  (`interest`, `good`, `disagree`), visitante (un identificador aleatorio del navegador) y fecha. La web
  no puede leer la tabla: solo llama a `reaction_counts` y `toggle_reaction`.

Solo se publican las ideas con `status: published` y los artículos sin `draft: true`.

## Trabajar en local

```bash
npm install
npm run dev        # http://localhost:4321/es/
npm run build      # genera dist/
```

## Publicar

Todo lo que entra en `main` se publica solo en unos dos minutos (pestaña Actions de GitHub).
Para escribir o cambiar algo, pídeselo a Claude: edita los archivos de `src/content/` y los sube.

## Claves y variables

- **Supabase (reacciones):** `public/js/config.js` lleva la URL del proyecto y la clave *publishable*.
  Es pública a propósito: solo permite llamar a las dos funciones de las reacciones. Las claves
  secretas nunca van en este repositorio. La contraseña de la base de datos está en el Llavero del Mac
  de Pedro (`supabase-blog-db-password`).
- **Radar automático:** necesita una sola clave, `GEMINI_API_KEY` (gratis en Google AI Studio), como
  *secret* del repositorio (Settings → Secrets and variables → Actions). El modelo es `gemini-3.8-flash`;
  para cambiarlo sin tocar código, crea la variable `GEMINI_MODEL` en Settings → Secrets and variables →
  Actions → Variables. La casilla "Allow GitHub Actions to create and approve pull requests" (Settings →
  Actions → General) ya está marcada.
- **Exa (opcional):** si existe el secret `EXA_API_KEY`, cada viernes el radar suma 8 búsquedas en Exa
  (noticias de los últimos 14 días) a las de los feeds. Sin él, funciona solo con los feeds.

## El radar del viernes

`.github/workflows/radar.yml` se lanza cada día (`scripts/radar.mjs`):

1. **Cada día** lee los feeds RSS de 14 medios (TechCrunch, The Verge, The Register, SiliconANGLE,
   Sifted, Tech.eu, Finextra, The Fintech Times, PYMNTS, El Referente, El Ecosistema Startup,
   Silicon.es, Expansión y Computing.es) y guarda las noticias en la caché de GitHub Actions. Es gratis
   y no usa IA; hace falta porque muchos feeds solo traen los artículos de los últimos días. La lista
   de medios está al principio del script.
2. **Los viernes a las 8:00 de Madrid**, Gemini recibe hasta 320 noticias de los últimos 14 días sobre
   IA, cloud y fintech (sin fuentes ya usadas) y redacta 5 ideas en español e inglés, en JSON con
   esquema. El script comprueba que cada idea cite al menos dos noticias de medios distintos de la
   lista (los enlaces salen de los feeds, nunca del modelo), que haya IA, cloud y fintech y que no haya
   guiones largos. Si algo falla, pide una corrección; las ideas que siguen fallando se descartan, y
   con menos de 3 buenas no se abre nada.
3. Compila la web con las ideas nuevas y abre un Pull Request "Radar NN · 5 ideas para revisar", con
   Pedro como revisor (GitHub le avisa por email).
4. Pedro revisa con Claude: corrige, añade `take`, borra las ideas flojas y aprueba (merge). La web se
   publica sola.

Para lanzarlo a mano: pestaña Actions → "Radar del viernes" → Run workflow (puedes poner otra fecha
o forzarlo aunque la semana ya tenga ideas). En local: `node scripts/radar.mjs collect` lee los feeds;
`node scripts/radar.mjs draft --dry-run --out /tmp/radar` prueba todo sin clave, con ideas de ejemplo.

## El mapa de alianzas

`src/components/AllianceMap.astro` dibuja todas las ideas publicadas: cada empresa es un nodo y cada
idea, una línea discontinua del color de su sector que abre la ficha. Las posiciones se calculan al
compilar (`src/lib/graph.ts`). En el móvil se muestra como lista.

## Pendiente

- La foto de Pedro para "Sobre mí" (`public/img/pedro.jpg`, 4:5); hasta entonces, un póster con sus iniciales.
- Revisar o sustituir los cuatro artículos de ejemplo y añadir tu opinión (`take`) a las ideas de la semana 50.
