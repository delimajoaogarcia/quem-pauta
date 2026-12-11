// Feed RSS de uma seção ou de todo o site
import rss from '@astrojs/rss';
import { SITE } from '../lib';
import { textosPublicados, SECOES, type Colecao } from './secoes';
export async function feed(site: URL, so?: Colecao) {
  const textos = await textosPublicados(so);
  return rss({
    title: so ? `Quem pauta: ${SECOES[so].nome}` : 'Quem pauta',
    description: SITE.descricao,
    site,
    customData: '<language>pt-BR</language>',
    items: textos.map((t) => ({ title: t.titulo, description: t.resumo, pubDate: t.data, link: t.link, categories: [t.chapeu] })),
  });
}
