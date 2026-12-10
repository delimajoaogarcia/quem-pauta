export const dataBR = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
export const SITE = {
  nome: 'Quem pauta',
  assinatura: 'Fluxos, Ritos e Crivos',
  descricao: 'Quem define a agenda entre Executivo, Legislativo e Judiciário. Canal apartidário, com a fonte de cada informação.',
  // Link do canal: deixar vazio até o canal estar em uso
  youtube: '',
  dailymotion: 'https://www.dailymotion.com/quempauta',
};

type Video = { dailymotion?: string; youtube?: string; capa?: string };
// Endereço do player para o <iframe>, ou null se o vídeo ainda não foi publicado
export const playerDe = (v: Video) =>
  v.dailymotion ? `https://geo.dailymotion.com/player.html?video=${v.dailymotion}`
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
