import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE } from '../lib';
export async function GET(context: { site: URL }) {
  const analises = await getCollection('analises', (e) => !e.data.rascunho);
  return rss({
    title: 'Quem pauta: distribuição de avulsos',
    description: SITE.descricao,
    site: context.site,
    items: analises.map((a) => ({ title: a.data.titulo, description: a.data.resumo, pubDate: a.data.data, link: `/avulsos/${a.id}/` })),
  });
}
