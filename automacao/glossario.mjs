// Links para o glossário do site, comum às automações (avulsos, Iura Novit Curia, Stare decisis).
//
// Regra (regras-editoriais.md, seção 6): na primeira ocorrência de um termo que tem verbete
// publicado no glossário, o texto linka o verbete. Só o primeiro uso de cada termo; nada de link
// no título, no destaque, no resumo, nos subtítulos, em citações ou na lista de fontes.
//
// O modelo recebe a lista de verbetes no Sistema e linka. O código confere depois: link para
// verbete que não existe (ou ainda é rascunho) vira texto, link repetido para o mesmo verbete
// vira texto, link em subtítulo ou citação vira texto, e todo link de verbete fica no endereço
// canônico https://quempauta.com.br/glossario/<slug>/. Sem dependências: só node:fs e node:path.

import fs from 'node:fs/promises';
import path from 'node:path';

export const SITE = 'https://quempauta.com.br';
export const urlVerbete = (slug) => `${SITE}/glossario/${slug}/`;

const tirarAspas = (s) => s.trim().replace(/^["']|["']$/g, '').trim();
const campo = (md, nome) => {
  const m = new RegExp(`^${nome}:[ \\t]*(.*)$`, 'm').exec(md);
  return m ? tirarAspas(m[1]) : '';
};

// Verbetes publicados (rascunho: true fica de fora), em ordem alfabética do termo
export async function carregarVerbetes(raiz) {
  const pasta = path.join(raiz, 'src/content/glossario');
  const nomes = (await fs.readdir(pasta).catch(() => [])).filter((n) => n.endsWith('.md'));
  const verbetes = [];
  for (const n of nomes) {
    const md = await fs.readFile(path.join(pasta, n), 'utf8');
    const front = md.split(/^---\s*$/m)[1] ?? '';
    if (/^rascunho:\s*true\b/m.test(front)) continue;
    const termo = campo(front, 'termo');
    if (!termo) continue;
    const slug = n.replace(/\.md$/, '');
    verbetes.push({ slug, termo, sigla: campo(front, 'sigla'), area: campo(front, 'area'), url: urlVerbete(slug) });
  }
  return verbetes.sort((a, b) => a.termo.localeCompare(b.termo, 'pt'));
}

// Bloco que vai no fim do Sistema de cada automação (fica no cache junto com o Sistema)
export function instrucaoGlossario(verbetes) {
  if (!verbetes.length) return '';
  return `

## Links para o glossário do site

O site tem um glossário com os verbetes abaixo. Na primeira vez que o texto usar um desses termos (ou a sigla dele) no mesmo sentido do verbete, transforme essa ocorrência num link Markdown para o endereço do verbete, exatamente como está na lista: [medida provisória](${urlVerbete('medida-provisoria')}).
- Só a primeira ocorrência de cada termo leva link; as seguintes ficam sem link.
- Não ponha link no título, no destaque, no resumo, nos subtítulos (linhas que começam com #), dentro de citações entre aspas nem na lista de fontes.
- Linke só quando o sentido for o do verbete: "pauta" como pauta de votação ou de julgamento, "destaque" como destaque de votação, "tema" como tema de repercussão geral. Na dúvida, não linke.
- Use só endereços desta lista. Termo sem verbete fica sem link; não invente endereço de glossário.
- Esses links não substituem a explicação na primeira menção: continue explicando siglas e termos técnicos no próprio texto.

Verbetes (termo, sigla entre parênteses quando houver, endereço):
${verbetes.map((v) => `- ${v.termo}${v.sigla ? ` (${v.sigla})` : ''}: ${v.url}`).join('\n')}`;
}

// Endereço de glossário em qualquer forma (absoluto, relativo, com ou sem barra) → slug
const RE_GLOSSARIO = /^(?:https?:\/\/(?:www\.)?quempauta\.com\.br)?\/glossario\/([a-z0-9-]+)\/?(?:[?#].*)?$/i;
export const slugDoGlossario = (url) => RE_GLOSSARIO.exec(url)?.[1]?.toLowerCase() ?? null;
export const ehLinkDoGlossario = (url) => slugDoGlossario(url) !== null;

// Confere os links de glossário do texto. Devolve o texto ajustado e o que mudou.
export function ajustarLinksGlossario(md, verbetes) {
  const existentes = new Set(verbetes.map((v) => v.slug));
  const usados = new Set();
  const linkados = [];
  const tirados = [];
  const linhas = md.split('\n').map((linha) => {
    const titulo = /^\s{0,3}#{1,6}\s/.test(linha);
    const citacao = /^\s{0,3}>/.test(linha);
    return linha.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, rotulo, url) => {
      const slug = slugDoGlossario(url);
      if (slug === null) return m;
      if (!existentes.has(slug)) { tirados.push(`${rotulo} → ${url} (verbete não existe)`); return rotulo; }
      if (titulo || citacao) { tirados.push(`${rotulo} → ${slug} (link em ${titulo ? 'subtítulo' : 'citação'})`); return rotulo; }
      if (usados.has(slug)) { tirados.push(`${rotulo} → ${slug} (repetido; só o primeiro uso leva link)`); return rotulo; }
      usados.add(slug);
      linkados.push(slug);
      return `[${rotulo}](${urlVerbete(slug)})`;
    });
  });
  return { texto: linhas.join('\n'), linkados, tirados };
}

// Tira links (qualquer um) de campos curtos que não podem ter link: título, destaque, resumo
export const semLinks = (s) => (s ?? '').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');

// Termos com verbete que aparecem no texto e ficaram sem link (só para o revisor conferir).
// Procura o termo por extenso (sem diferença de maiúsculas) e a sigla (com maiúsculas exatas),
// fora de subtítulos e fora de links (sigla usada por dois verbetes, como MP, fica de fora). Pode apontar usos em outro sentido: é aviso, não regra.
export function termosSemLink(md, verbetes) {
  const linkados = new Set([...md.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => slugDoGlossario(m[1])).filter(Boolean));
  const corpo = md.split('\n').filter((l) => !/^\s{0,3}#{1,6}\s/.test(l)).join('\n')
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, ' ');
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const borda = (s, flags) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(s)}(?![\\p{L}\\p{N}])`, flags);
  const contagemSigla = {};
  for (const v of verbetes) if (v.sigla) contagemSigla[v.sigla] = (contagemSigla[v.sigla] ?? 0) + 1;
  const achados = [];
  for (const v of verbetes) {
    if (linkados.has(v.slug)) continue;
    const termo = v.termo.replace(/\s*\(.*\)\s*$/, '');
    if (borda(termo, 'iu').test(corpo) || (v.sigla && v.sigla.length > 1 && contagemSigla[v.sigla] === 1 && borda(v.sigla, 'u').test(corpo))) achados.push(v);
  }
  return achados;
}
