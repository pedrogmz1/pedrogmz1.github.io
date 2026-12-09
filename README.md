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
- **Radar automático (fase 2):** necesitará `ANTHROPIC_API_KEY` y `EXA_API_KEY` como *secrets* del
  repositorio (Settings → Secrets and variables → Actions), que crea Pedro en sus cuentas.

## Pendiente

- Fase 2: la tarea del viernes (GitHub Actions + Exa + Claude) que abre un Pull Request con 5 borradores.
- Fase 2: el mapa de alianzas.
- La foto de Pedro para "Sobre mí" (`public/img/pedro.jpg`, 4:5); hasta entonces, un póster con sus iniciales.
- Revisar o sustituir los cuatro artículos de ejemplo y añadir tu opinión (`take`) a las ideas de la semana 50.
