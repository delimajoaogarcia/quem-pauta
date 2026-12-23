import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { AREAS_GLOSSARIO } from './lib';

// O painel (Pages CMS) pode gravar campos opcionais vazios como "" ou null: tratamos como ausentes
// O CMS grava a hora de Brasília sem fuso. A data editorial continua sendo
// usada nas listas e em dataBR. Só o instante de publicação vai para JSON-LD e RSS.
const dataHora = z.preprocess((v) => {
  if (typeof v === 'string' && /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(v)) {
    return { editorial: v + 'Z', instante: v + '-03:00' };
  }
  // Datas sem hora e instantes com fuso explícito conservam o valor original.
  return { editorial: v, instante: v };
}, z.object({ editorial: z.coerce.date(), instante: z.coerce.date() }));

// O campo de atualização dessas duas seções contém apenas o dia civil.
const inicioDoDiaBR = (d: Date) => new Date(d.toISOString().slice(0, 10) + 'T00:00:00-03:00');

const vazio = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v === '' || v === null ? undefined : v), t);

const analises = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/analises' }),
  schema: z.object({
    titulo: z.string(),
    destaque: vazio(z.string().optional()), // trecho do título que ganha a linha de pauta
    resumo: z.string(),
    tituloSeo: vazio(z.string().optional()), // título sugerido aos buscadores e exibido na aba; vazio, vale a manchete
    descricaoSeo: vazio(z.string().optional()), // trecho sugerido aos buscadores; vazio, vale o resumo
    imagem: vazio(z.string().optional()), // gravura ou foto documental em /public/imagens; o rascunho sai sem imagem
    descricao_imagem: vazio(z.string().optional()), // texto alternativo, para leitores de tela
    credito_imagem: vazio(z.string().optional()), // ex.: Ilustração: Quem pauta/IA; obrigatório quando há imagem
    editoria: z.string().default('Análise'),
    poder: vazio(z.enum(['Executivo', 'Legislativo', 'Judiciário']).optional()), // Poder central do texto
    data: dataHora, // dia e hora da publicação; define a ordem das listas
    atualizado: vazio(z.coerce.date().optional()),
    nota: vazio(z.string().optional()), // nota de atualização visível ao leitor: o que mudou e quando
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    principal: z.boolean().default(false), // destaque da coluna na capa, só no dia em que foi publicado
    rascunho: z.boolean().default(false),
  // O painel preenche "Atualizado em" com a data do dia: só vale se for depois da publicação
  }).transform((a) => ({
    ...a,
    data: a.data.editorial,
    publicadoEm: a.data.instante,
    atualizado: a.atualizado && a.atualizado > a.data.editorial ? inicioDoDiaBR(a.atualizado) : undefined,
  })),
});

// Notas verbais: textos sobre o que acontece fora do Brasil e chega até ele
const notas = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notas' }),
  schema: z.object({
    titulo: z.string(),
    destaque: vazio(z.string().optional()),
    resumo: z.string(),
    tituloSeo: vazio(z.string().optional()),
    descricaoSeo: vazio(z.string().optional()),
    imagem: vazio(z.string().optional()), // gravura ou foto documental em /public/imagens; o rascunho sai sem imagem
    descricao_imagem: vazio(z.string().optional()), // texto alternativo, para leitores de tela
    credito_imagem: vazio(z.string().optional()), // ex.: Ilustração: Quem pauta/IA; obrigatório quando há imagem
    editoria: z.string().default('Análise'),
    regiao: vazio(z.enum(['América do Sul', 'América do Norte e Central', 'Europa', 'África', 'Oriente Médio', 'Ásia e Oceania', 'Multilateral']).optional()),
    data: dataHora, // dia e hora da publicação; define a ordem das listas
    atualizado: vazio(z.coerce.date().optional()),
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    principal: z.boolean().default(false), // destaque da seção na capa, só no dia em que foi publicado
    rascunho: z.boolean().default(false),
  }).transform((a) => ({
    ...a,
    data: a.data.editorial,
    publicadoEm: a.data.instante,
    atualizado: a.atualizado && a.atualizado > a.data.editorial ? inicioDoDiaBR(a.atualizado) : undefined,
  })),
});

// Stare decisis: informativos de jurisprudência do STF, STJ, TSE, TCU e dos conselhos (CJF, CNJ, CNMP).
// Rascunhos gerados pela automação em automacao/stare-decisis/ e revisados no painel.
const decisis = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/decisis' }),
  schema: z.object({
    titulo: z.string(),
    resumo: z.string(),
    tituloSeo: vazio(z.string().optional()),
    descricaoSeo: vazio(z.string().optional()),
    imagem: vazio(z.string().optional()), // gravura ou foto documental em /public/imagens; o rascunho sai sem imagem
    descricao_imagem: vazio(z.string().optional()), // texto alternativo, para leitores de tela
    credito_imagem: vazio(z.string().optional()), // ex.: Ilustração: Quem pauta/IA; obrigatório quando há imagem
    tribunal: z.enum(['STF', 'STJ', 'TSE', 'TCU', 'CJF', 'CNJ', 'CNMP']), // tribunal ou conselho
    publicacao: vazio(z.string().optional()), // ex.: Informativo STF, Boletim de Jurisprudência
    edicao: vazio(z.coerce.string().optional()), // número da edição
    periodo: vazio(z.string().optional()), // período coberto, como está no informativo
    data: z.coerce.date(),
    atualizado: vazio(z.coerce.date().optional()),
    nota: vazio(z.string().optional()),
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    rascunho: z.boolean().default(false),
  }).transform((a) => {
    const atualizado = a.atualizado && a.atualizado > a.data ? a.atualizado : undefined;
    const orgao = a.tribunal.toLowerCase();
    if (a.rascunho || a.imagem?.startsWith('/imagens/textos/qp-sede-' + orgao + '-'))
      return { ...a, atualizado };
    if (!['stj','stf','cnj','cnmp','tcu'].includes(orgao)) return { ...a, atualizado };
    const vista = orgao === 'stf' ? 'justica' : orgao === 'stj' && Number(a.edicao) % 2 === 1 ? '02' : '01';
    return { ...a, atualizado, imagem: '/imagens/textos/qp-sede-' + orgao + '-' + vista + '.png',
      descricao_imagem: 'Gravura da sede do ' + a.tribunal + ' em Brasília.',
      credito_imagem: 'Ilustração: Quem pauta/IA' };
  }),
});

// Iura Novit Curia: atualização normativa do DOU, Seção 1 (leis, decretos, MPs, atos de agências).
// Um rascunho por dia, gerado pela automação em automacao/iura-novit-curia/ e revisado no painel.
const iura = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/iura' }),
  schema: z.object({
    titulo: z.string(),
    resumo: z.string(),
    tituloSeo: vazio(z.string().optional()),
    descricaoSeo: vazio(z.string().optional()),
    imagem: vazio(z.string().optional()), // gravura ou foto documental em /public/imagens; o rascunho sai sem imagem
    descricao_imagem: vazio(z.string().optional()), // texto alternativo, para leitores de tela
    credito_imagem: vazio(z.string().optional()), // ex.: Ilustração: Quem pauta/IA; obrigatório quando há imagem
    edicao: vazio(z.string().optional()), // ex.: DOU de 10/12/2026, Seção 1
    especies: vazio(z.array(z.string()).default([])), // espécies tratadas por extenso (Lei, Decreto...)
    data: z.coerce.date(),
    atualizado: vazio(z.coerce.date().optional()),
    nota: vazio(z.string().optional()),
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    rascunho: z.boolean().default(false),
  }).transform((a) => ({ ...a, atualizado: a.atualizado && a.atualizado > a.data ? a.atualizado : undefined })),
});

// Obiter dictum: coluna de textos autorais de João Garcia de Lima, de tom reflexivo; sem fontes obrigatórias
const obiter = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/obiter' }),
  schema: z.object({
    titulo: z.string(),
    destaque: vazio(z.string().optional()),
    resumo: z.string(),
    tituloSeo: vazio(z.string().optional()),
    descricaoSeo: vazio(z.string().optional()),
    // Ilustração da coluna: aparece no topo do texto, no quadro da home e na pré-visualização de compartilhamento
    imagem: vazio(z.string().optional()),
    descricao_imagem: vazio(z.string().optional()), // texto alternativo, para leitores de tela
    data: z.coerce.date(),
    atualizado: vazio(z.coerce.date().optional()),
    rascunho: z.boolean().default(false),
  }).transform((a) => ({ ...a, atualizado: a.atualizado && a.atualizado > a.data ? a.atualizado : undefined })),
});

// Glossário: um verbete por arquivo, com endereço próprio em /glossario/nome-do-arquivo
const glossario = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/glossario' }),
  schema: z.object({
    termo: z.string(),
    sigla: vazio(z.string().optional()),
    area: z.enum(AREAS_GLOSSARIO),
    tituloSeo: vazio(z.string().optional()),
    descricaoSeo: vazio(z.string().optional()), // trecho do Google e da prévia; vazio, vale a definição
    definicao: z.string(), // uma ou duas frases; aparece na página, na lista e nos dados estruturados
    relacionados: vazio(z.array(z.string()).default([])), // termos de outros verbetes, como estão no campo termo
    atualizado: vazio(z.coerce.date().optional()), // última revisão editorial; vai para o lastmod do sitemap
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    rascunho: z.boolean().default(false),
  }),
});

const videos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/videos' }),
  schema: z.object({
    titulo: z.string(),
    // aceita o id (x9abcde) ou o link inteiro (dailymotion.com/video/x9abcde, dai.ly/x9abcde)
    dailymotion: z.preprocess((v) => { if (typeof v !== 'string' || !v.trim()) return undefined; const m = v.match(/(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/|[?&]video=)([a-zA-Z0-9]+)/); return m ? m[1] : v.trim(); }, z.string().optional()), // id do vídeo no Dailymotion, ex.: x9abcde (o que vem depois de /video/ no link)
    youtube: z.string().optional(), // alternativa: id do vídeo no YouTube
    arquivo: vazio(z.string().optional()), // vídeo hospedado no próprio site, ex.: /midia/especies-legislativas.mp4 (até 25 MB)
    duracao: vazio(z.string().optional()),
    capa: vazio(z.string().optional()), // imagem em /public/thumbs; se vazio usa a da plataforma
    data: z.coerce.date(),
    resumo: vazio(z.string().optional()),
  }),
});


export const collections = { analises, notas, decisis, iura, obiter, videos, glossario };
