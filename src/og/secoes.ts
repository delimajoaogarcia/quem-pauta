// Seções de texto do site: caminho, nome e chapéu de cada coleção.
// Usado na imagem de compartilhamento, nos dados estruturados e nos feeds RSS.
import { getCollection } from 'astro:content';

export const SECOES = {
  analises: { caminho: 'avulsos', nome: 'Distribuição de avulsos' },
  notas: { caminho: 'notas-verbais', nome: 'Notas verbais' },
  obiter: { caminho: 'obiter-dictum', nome: 'Obiter dictum' },
  decisis: { caminho: 'stare-decisis', nome: 'Stare decisis' },
  iura: { caminho: 'iura-novit-curia', nome: 'Iura Novit Curia' },
} as const;
export type Colecao = keyof typeof SECOES;

export type Texto = {
  colecao: Colecao; id: string; titulo: string; destaque?: string; resumo: string;
  data: Date; atualizado?: Date; chapeu: string; link: string; imagem?: string;
};

// Chapéu da imagem: a seção e, quando houver, o Poder, a região ou o tribunal
const chapeuDe = (c: Colecao, d: Record<string, any>) =>
  [SECOES[c].nome, d.poder ?? d.regiao ?? d.tribunal].filter(Boolean).join(' · ');

// Todos os textos publicados (sem rascunhos), de uma coleção ou de todas
export async function textosPublicados(so?: Colecao): Promise<Texto[]> {
  const colecoes = so ? [so] : (Object.keys(SECOES) as Colecao[]);
  const listas = await Promise.all(colecoes.map(async (c) =>
    (await getCollection(c, (e: any) => !e.data.rascunho)).map((e: any): Texto => ({
      colecao: c, id: e.id, titulo: e.data.titulo, destaque: e.data.destaque, resumo: e.data.resumo,
      data: e.data.publicadoEm ?? e.data.data, atualizado: e.data.atualizado, chapeu: chapeuDe(c, e.data),
      link: `/${SECOES[c].caminho}/${e.id}/`, imagem: e.data.imagem,
    }))));
  return listas.flat().sort((a, b) => b.data.valueOf() - a.data.valueOf());
}

// Endereço da imagem de compartilhamento de um texto
// ?v=2: força WhatsApp e redes a buscarem de novo a prévia (agora com a gravura)
export const imagemDe = (c: Colecao, id: string) => `/og/${SECOES[c].caminho}/${id}.png?v=2`;
