export const dataBR = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
export const SITE = {
  nome: 'Quem pauta',
  assinatura: 'Fluxos, Ritos e Crivos',
  descricao: 'Quem define a agenda entre Executivo, Legislativo e Judiciário. Canal apartidário, com a fonte de cada informação.',
  // Linha de proposta, sob a assinatura no cabeçalho
  proposta: 'Quem define a agenda entre Executivo, Legislativo e Judiciário.',
  // Link do canal: deixar vazio até o canal estar em uso
  youtube: '',
  dailymotion: '', // canal abandonado em dez/2026: os vídeos ficam hospedados no próprio site
  // ID do player criado no Dailymotion Studio (Players), ex.: x1ab2c. Sem ele, o Dailymotion recusa o vídeo incorporado
  // e o site mostra a capa com link para assistir lá.
  dailymotionPlayer: '',
  // Contato público (Email Routing da Cloudflare encaminha para o e-mail pessoal)
  email: 'contato@quempauta.com.br',
  // O Grande Expediente, boletim semanal no Substack. Vazio = a chamada de assinatura some do site inteiro.
  substack: 'https://quempauta.substack.com/subscribe',
  // Assinatura da coluna Obiter dictum: aparece na home, na linha "Por" de cada coluna e no autor dos dados estruturados
  assinaturaColuna: 'João Garcia de Lima',
  // Nome no bloco Responsável da página Sobre
  responsavel: 'Redação do Quem pauta',
  // Instagram do canal. Vazio = o botão some.
  instagram: 'https://www.instagram.com/quempauta/',
  // Pedido de vista (vídeos): suspenso em dez/2026. Com false, a seção some da home, do menu, do Sobre e das
  // recomendações, e as páginas /vista não são geradas. O código, a coleção do CMS e os arquivos ficam preservados;
  // o .mp4 publicado foi guardado em acervo/pedido-de-vista/ (voltar para public/midia/ ao reativar).
  pedidoDeVista: false,
};

type Video = { dailymotion?: string; youtube?: string; capa?: string; arquivo?: string };
// Link do vídeo na plataforma, ou null se o vídeo ainda não foi publicado
export const playerDe = (v: Video) =>
  v.arquivo ? v.arquivo
  : v.dailymotion ? `https://www.dailymotion.com/video/${v.dailymotion}`
  : v.youtube ? `https://www.youtube.com/watch?v=${v.youtube}`
  : null;
// Endereço para o <iframe>, ou null se não der para incorporar (Dailymotion sem ID de player)
export const embedDe = (v: Video) =>
  v.dailymotion ? (SITE.dailymotionPlayer ? `https://geo.dailymotion.com/player/${SITE.dailymotionPlayer}.html?video=${v.dailymotion}` : null)
  : v.youtube ? `https://www.youtube-nocookie.com/embed/${v.youtube}`
  : null;
export const capaDe = (v: Video) =>
  v.capa ?? (v.dailymotion ? `https://www.dailymotion.com/thumbnail/video/${v.dailymotion}`
  : v.youtube ? `https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg` : '/marca/banner-2560x1440.png');

// Os três Poderes: etiqueta e filtro da Distribuição de avulsos
export const PODERES = [
  { nome: 'Executivo', slug: 'executivo' },
  { nome: 'Legislativo', slug: 'legislativo' },
  { nome: 'Judiciário', slug: 'judiciario' },
] as const;
export const slugDoPoder = (nome?: string) => PODERES.find((p) => p.nome === nome)?.slug;

// Notas verbais (internacional): a região do mundo faz o papel do Poder na etiqueta e no filtro
export const REGIOES = [
  { nome: 'América do Sul', slug: 'america-do-sul' },
  { nome: 'América do Norte e Central', slug: 'america-do-norte-e-central' },
  { nome: 'Europa', slug: 'europa' },
  { nome: 'África', slug: 'africa' },
  { nome: 'Oriente Médio', slug: 'oriente-medio' },
  { nome: 'Ásia e Oceania', slug: 'asia-e-oceania' },
  { nome: 'Multilateral', slug: 'multilateral' }, // ONU, OMC, G20, BRICS e outros foros
] as const;
export const slugDaRegiao = (nome?: string) => REGIOES.find((r) => r.nome === nome)?.slug;

// Stare decisis: tribunais e conselhos cujos informativos de jurisprudência a seção acompanha
export const TRIBUNAIS = [
  { nome: 'STF', slug: 'stf', extenso: 'Supremo Tribunal Federal' },
  { nome: 'STJ', slug: 'stj', extenso: 'Superior Tribunal de Justiça' },
  { nome: 'TCU', slug: 'tcu', extenso: 'Tribunal de Contas da União' },
  { nome: 'CJF', slug: 'cjf', extenso: 'Conselho da Justiça Federal' },
  { nome: 'CNJ', slug: 'cnj', extenso: 'Conselho Nacional de Justiça' },
  { nome: 'CNMP', slug: 'cnmp', extenso: 'Conselho Nacional do Ministério Público' },
] as const;
export const slugDoTribunal = (nome?: string) => TRIBUNAIS.find((t) => t.nome === nome)?.slug;

// Ordem da seção Stare decisis: a edição de número maior aparece sempre acima das anteriores da mesma
// publicação, mesmo que estas tenham sido publicadas no site depois. Cada texto "herda" a data mais
// recente entre ele e as edições anteriores da mesma série; ordena por essa data e, no empate, pelo número.
type Decisao = { data: { tribunal: string; publicacao?: string; edicao?: string; data: Date } };
export function ordenarDecisis<T extends Decisao>(itens: T[]): T[] {
  const serie = (i: T) => `${i.data.tribunal}|${(i.data.publicacao ?? '').trim().toLowerCase()}`;
  const num = (i: T) => Number(String(i.data.edicao ?? '').replace(/\D/g, '')) || 0;
  const efetiva = new Map<T, number>();
  for (const i of itens) {
    const irmas = itens.filter((x) => serie(x) === serie(i) && num(x) <= num(i));
    efetiva.set(i, Math.max(...irmas.map((x) => x.data.data.valueOf())));
  }
  return [...itens].sort((a, b) => efetiva.get(b)! - efetiva.get(a)! || num(b) - num(a));
}

// Iura Novit Curia: ordem decrescente da edição do DOU (e não da publicação no portal).
// Na mesma data, a edição extra vem acima da regular. A data de publicação fica como desempate.
type EdicaoIura = { id?: string; data: { edicao?: string; data: Date } };
export function ordenarIura<T extends EdicaoIura>(itens: T[]): T[] {
  const chave = (item: T) => {
    const edicao = item.data.edicao ?? '';
    const br = edicao.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
    const iso = item.id?.match(/^(\d{4})-(\d{2})-(\d{2})(?:-|$)/);
    const dia = br ? Date.UTC(+br[3], +br[2] - 1, +br[1])
      : iso ? Date.UTC(+iso[1], +iso[2] - 1, +iso[3])
      : Date.UTC(item.data.data.getUTCFullYear(), item.data.data.getUTCMonth(), item.data.data.getUTCDate());
    const extra = /\bextra\b/i.test(edicao) || /\bextra\b/i.test(item.id ?? '') ? 1 : 0;
    const letra = edicao.match(/\bextra\s+([a-z])\b/i)?.[1]?.toUpperCase() ?? '';
    return { dia, extra, letra, publicacao: item.data.data.valueOf() };
  };
  return itens.map(item => ({ item, ...chave(item) })).sort((a, b) =>
    b.dia - a.dia || b.extra - a.extra || b.letra.localeCompare(a.letra) || b.publicacao - a.publicacao
  ).map(({ item }) => item);
}

// Glossário: áreas (filtro da página) e endereço de cada verbete a partir do termo
export const AREAS_GLOSSARIO = ['Legislativo', 'Orçamento', 'Judiciário', 'Executivo', 'Constituição', 'Eleições', 'Ciência política', 'Internacional'] as const;
export const slugDaArea = (a: string) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-');

// Descrição funcional de cada editoria: aparece no menu e nos cabeçalhos de seção da página inicial
export const DESCRICOES: Record<string, string> = {
  '/avulsos': 'A agenda dos Três Poderes',
  '/vista': 'Vídeos explicativos',
  '/obiter-dictum': 'Colunas e ensaios',
  '/notas-verbais': 'Política e instituições pelo mundo',
  '/stare-decisis': 'Informativos de jurisprudência',
  '/iura-novit-curia': 'Atualizações normativas',
  '/glossario': 'Conceitos para entender o poder',
};

/** Explicação em português claro para as seções de nome em latim ou jargão (regra da identidade, 17/12/2026). */
export const EXPLICACOES: Record<string, string> = {
  '/avulsos': 'Avulso é a cópia de uma proposta que o Congresso distribui a quem vai votar. Aqui, são os nossos textos sobre o que entrou na pauta e quem a colocou.',
  '/stare-decisis': 'Em latim, “manter o que foi decidido”. Aqui, o que os tribunais e conselhos decidiram, em linguagem objetiva.',
  '/iura-novit-curia': 'Em latim, “o tribunal conhece o direito”. Aqui, as leis, decretos e demais atos novos do Diário Oficial da União.',
  '/obiter-dictum': 'Em latim, “dito de passagem”: a reflexão que não decide o caso. Aqui, a coluna autoral, de tom reflexivo.',
};

/** Paginação das listas de seção (revisão de 19/12/2026). */
export const POR_PAGINA = 24;
export const paginar = <T,>(itens: T[]) => {
  const paginas = Math.max(1, Math.ceil(itens.length / POR_PAGINA));
  return Array.from({ length: paginas }, (_, i) => ({ pagina: i + 1, paginas, itens: itens.slice(i * POR_PAGINA, (i + 1) * POR_PAGINA) }));
};
