import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://quempauta.com.br',
  trailingSlash: 'always',
  // Sitemap para o Google e o Bing: lista todas as páginas publicadas (rascunhos ficam de fora)
  integrations: [sitemap({
    filter: (url) => !/^\/(videos|analises|busca|vista|404)(\/|$)/.test(new URL(url).pathname),
  })],
  // Os endereços antigos das seções (/analises, /videos) são redirecionados com 301 pelo arquivo _redirects,
  // escrito em scripts/seo.mjs. Não use "redirects" aqui: no site estático, ele gera páginas com "noindex".
});
