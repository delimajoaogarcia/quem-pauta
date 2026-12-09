import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://quempauta.com.br',
  trailingSlash: 'ignore',
  redirects: {
    '/videos': '/vista', '/videos/[...slug]': '/vista/[...slug]',
    '/analises': '/avulsos', '/analises/[...slug]': '/avulsos/[...slug]' },
});
