import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const analises = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/analises' }),
  schema: z.object({
    titulo: z.string(),
    destaque: z.string().optional(), // trecho do título que ganha a linha de pauta
    resumo: z.string(),
    editoria: z.string().default('Análise'),
    data: z.coerce.date(),
    atualizado: z.coerce.date().optional(),
    fontes: z.array(z.object({ nome: z.string(), url: z.string().url().optional() })).default([]),
    rascunho: z.boolean().default(false),
  }),
});

const videos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/videos' }),
  schema: z.object({
    titulo: z.string(),
    dailymotion: z.string().optional(), // id do vídeo no Dailymotion, ex.: x9abcde (o que vem depois de /video/ no link)
    youtube: z.string().optional(), // alternativa: id do vídeo no YouTube
    duracao: z.string().optional(),
    capa: z.string().optional(), // imagem em /public/thumbs; se vazio usa a da plataforma
    data: z.coerce.date(),
    resumo: z.string().optional(),
  }),
});

const resumos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/resumos' }),
  schema: z.object({
    titulo: z.string(),
    pdf: z.string(), // caminho em /public/pdf
    paginas: z.number().optional(),
    data: z.coerce.date(),
  }),
});

export const collections = { analises, videos, resumos };
