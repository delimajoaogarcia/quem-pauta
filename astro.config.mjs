import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
export default defineConfig({
  site: 'https://quempauta.com.br',
  trailingSlash: 'ignore',
  // Sitemap para o Google e o Bing: lista todas as páginas publicadas (rascunhos ficam de fora)
  integrations: [sitemap({ filter: (url) => !/\/(videos|analises)(\/|$)/.test(new URL(url).pathname) })],
  redirects: {
    '/videos': '/vista', '/videos/[...slug]': '/vista/[...slug]',
    '/analises': '/avulsos', '/analises/[...slug]': '/avulsos/[...slug]' },
});
