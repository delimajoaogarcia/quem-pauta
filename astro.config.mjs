import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://quempauta.com.br',
  trailingSlash: 'ignore',
  redirects: { '/analises': '/avulsos', '/analises/[...slug]': '/avulsos/[...slug]' },
});
