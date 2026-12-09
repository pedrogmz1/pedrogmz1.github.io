// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages: el repositorio pedrogmz1.github.io se publica en la raíz del dominio,
// así que no hace falta "base". Si algún día usas un dominio propio, cambia "site".
export default defineConfig({
  site: 'https://pedrogmz1.github.io',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
