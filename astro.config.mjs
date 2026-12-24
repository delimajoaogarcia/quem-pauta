import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readdirSync, readFileSync } from 'node:fs';

// Data de atualização editorial de cada verbete (campo "Atualizado em" no Pages CMS), para o lastmod do sitemap.
// Só a data que a redação informou; verbete sem o campo fica sem lastmod, como hoje.
const verbetesAtualizados = new Map(readdirSync('./src/content/glossario').filter((f) => f.endsWith('.md')).flatMap((f) => {
  const frente = readFileSync(`./src/content/glossario/${f}`, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const data = frente.match(/^atualizado:\s*["']?(\d{4}-\d{2}-\d{2})/m)?.[1];
  return data ? [[`https://quempauta.com.br/glossario/${f.slice(0, -3)}/`, data]] : [];
}));
export default defineConfig({
  site: 'https://quempauta.com.br',
  trailingSlash: 'always',
  // Sitemap para o Google e o Bing: lista todas as páginas publicadas (rascunhos ficam de fora)
  integrations: [sitemap({
    filter: (url) => !/^\/(videos|analises|busca|vista|404)(\/|$)/.test(new URL(url).pathname),
    serialize: (item) => verbetesAtualizados.has(item.url) ? { ...item, lastmod: `${verbetesAtualizados.get(item.url)}T00:00:00-03:00` } : item,
  })],
  // Os endereços antigos das seções (/analises, /videos) são redirecionados com 301 pelo arquivo _redirects,
  // escrito em scripts/seo.mjs. Não use "redirects" aqui: no site estático, ele gera páginas com "noindex".
});
