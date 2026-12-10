import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// O painel (Pages CMS) pode gravar campos opcionais vazios como "" ou null: tratamos como ausentes
const vazio = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v === '' || v === null ? undefined : v), t);

const analises = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/analises' }),
  schema: z.object({
    titulo: z.string(),
    destaque: vazio(z.string().optional()), // trecho do título que ganha a linha de pauta
    resumo: z.string(),
    editoria: z.string().default('Análise'),
    poder: vazio(z.enum(['Executivo', 'Legislativo', 'Judiciário']).optional()), // Poder central do texto
    data: z.coerce.date(),
    atualizado: vazio(z.coerce.date().optional()),
    nota: vazio(z.string().optional()), // nota de atualização visível ao leitor: o que mudou e quando
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    rascunho: z.boolean().default(false),
  // O painel preenche "Atualizado em" com a data do dia: só vale se for depois da publicação
  }).transform((a) => ({ ...a, atualizado: a.atualizado && a.atualizado > a.data ? a.atualizado : undefined })),
});

// Notas verbais: textos sobre o que acontece fora do Brasil e chega até ele
const notas = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notas' }),
  schema: z.object({
    titulo: z.string(),
    destaque: vazio(z.string().optional()),
    resumo: z.string(),
    editoria: z.string().default('Análise'),
    regiao: vazio(z.enum(['América do Sul', 'América do Norte e Central', 'Europa', 'África', 'Oriente Médio', 'Ásia e Oceania', 'Multilateral']).optional()),
    data: z.coerce.date(),
    atualizado: vazio(z.coerce.date().optional()),
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    rascunho: z.boolean().default(false),
  }).transform((a) => ({ ...a, atualizado: a.atualizado && a.atualizado > a.data ? a.atualizado : undefined })),
});

// Stare decisis: informativos de jurisprudência do STF, STJ, TSE, TCU e dos conselhos (CJF, CNJ, CNMP).
// Rascunhos gerados pela automação em automacao/stare-decisis/ e revisados no painel.
const decisis = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/decisis' }),
  schema: z.object({
    titulo: z.string(),
    resumo: z.string(),
    tribunal: z.enum(['STF', 'STJ', 'TSE', 'TCU', 'CJF', 'CNJ', 'CNMP']), // tribunal ou conselho
    publicacao: vazio(z.string().optional()), // ex.: Informativo STF, Boletim de Jurisprudência
    edicao: vazio(z.coerce.string().optional()), // número da edição
    periodo: vazio(z.string().optional()), // período coberto, como está no informativo
    data: z.coerce.date(),
    atualizado: vazio(z.coerce.date().optional()),
    nota: vazio(z.string().optional()),
    fontes: vazio(z.array(z.object({ nome: z.string(), url: vazio(z.string().url().optional()) })).default([])),
    rascunho: z.boolean().default(false),
  }).transform((a) => ({ ...a, atualizado: a.atualizado && a.atualizado > a.data ? a.atualizado : undefined })),
});

const videos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/videos' }),
  schema: z.object({
    titulo: z.string(),
    dailymotion: z.string().optional(), // id do vídeo no Dailymotion, ex.: x9abcde (o que vem depois de /video/ no link)
    youtube: z.string().optional(), // alternativa: id do vídeo no YouTube
    duracao: vazio(z.string().optional()),
    capa: vazio(z.string().optional()), // imagem em /public/thumbs; se vazio usa a da plataforma
    data: z.coerce.date(),
    resumo: vazio(z.string().optional()),
  }),
});


export const collections = { analises, notas, decisis, videos };
