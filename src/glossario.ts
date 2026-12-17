// Ligações entre o glossário e os textos do site, calculadas no build.
// Um verbete "aparece" num texto quando o termo (ou a sigla, com 3 letras ou mais, em maiúsculas) está escrito nele
// como palavra inteira. Termos contidos num termo maior já encontrado não contam ("República" dentro de
// "Presidente da República", "Emenda" dentro de "Emenda constitucional").
import { getCollection, type CollectionEntry } from 'astro:content';
import { SECOES, type Colecao } from './og/secoes';

export type Verbete = CollectionEntry<'glossario'>;
export type TextoComVerbetes = { colecao: Colecao; id: string; titulo: string; href: string; data: Date; verbetes: string[]; links: string[] };

const L = 'A-Za-zÀ-ÿ0-9';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const palavra = (s: string, flags: string) => new RegExp(`(?<![${L}])${esc(s)}(?![${L}])`, flags);

type Padrao = { id: string; area: string; termo: RegExp; sigla?: RegExp; tamanho: number };
const padroes = (verbetes: Verbete[]): Padrao[] =>
  verbetes
    .map((v) => ({
      id: v.id,
      area: v.data.area,
      termo: palavra(v.data.termo.trim(), 'gi'),
      sigla: v.data.sigla && v.data.sigla.trim().length >= 3 ? palavra(v.data.sigla.trim(), 'g') : undefined,
      tamanho: v.data.termo.length,
    }))
    .sort((a, b) => b.tamanho - a.tamanho);

// Para termos ambíguos, exigir indicação do sentido do verbete na própria frase.
// Os links escolhidos pela redação entram separadamente, em ligacoes().
type Contexto = { antes: RegExp; depois: RegExp };
const contextos = new Map<string, Contexto>([
  ['destaque', {
    antes: /(?:bancada|deputad[oa]|senadora?|Câmara|Senado|Congresso|partido)[^.!?;\n]{0,60}\b(?:apresentou|pediu|aprovou|rejeitou|votou|requereu)\s+(?:(?:um|o)\s+)?$/iu,
    depois: /^\s+(?:para\s+(?:votar|votação|suprimir|(?:retirar|excluir|manter)\s+(?:(?:o|a|um|uma)\s+)?(?:trecho|emenda|artigo|dispositivo))|d[aeo]\s+(?:bancada|partido|deputad[oa]|senadora?|emenda)|supressivo|de\s+votação\s+em\s+separado)\b/iu,
  }],
  ['resolucao', {
    antes: /(?:Congresso(?: Nacional)?|Senado(?: Federal)?|Câmara(?: dos Deputados)?)\s+(?:aprova|aprovou|edita|editou|promulga|promulgou)\s+(?:(?:uma|a|o)\s+)?(?:projeto de\s+)?$/iu,
    depois: /^\s+(?:(?:n[º°.]?\s*)?\d+(?:\/\d+|,\s*de\s*\d+)?\s+)?(?:legislativa\b|d[ao]\s+(?:Congresso|Senado|Câmara dos Deputados)\b|\(?(?:PRC|PRS|PRN)\b)/iu,
  }],
  ['mandato', {
    antes: /(?:eleit[oa]|reeleit[oa])\s+para\s+(?:(?:um|o|seu|novo|primeiro|segundo|terceiro)\s+)*$/iu,
    depois: /^\s+(?:eletivo|eleitoral|parlamentar|presidencial|legislativo|(?:de|do|da)\s+(?:deputad[oa]|senadora?|vereadora?|prefeit[oa]|governadora?|presidente da República))\b/iu,
  }],
]);

// Em notícias internacionais, só inferir instituições brasileiras com referência
// local explícita. Nas demais seções também descartar usos estrangeiros ou genéricos.
const instituicoes = new Map<string, { outroSentido: RegExp; brasileiro: RegExp }>([
  ['congresso-nacional', {
    outroSentido: /^\s+(?:indiano|africano|chinês|argentino|chileno|d[ao]\s+(?!Brasil\b))/iu,
    brasileiro: /^\s+(?:brasileiro|do Brasil)\b/iu,
  }],
  ['banco-central', {
    outroSentido: /^\s+(?:europeu|americano|chinês|japonês|inglês|argentino|d[ao]s?\s+(?!Brasil\b|governo\b)|de\s+(?:Portugal|Israel|Angola))\b/iu,
    brasileiro: /^\s+(?:do Brasil|brasileiro|\(BCB\))/iu,
  }],
  ['uniao', {
    outroSentido: /^\s+(?:europeia|africana|soviética|aduaneira|monetária|estável|sindical|entre|de partidos|brasil)\b/iu,
    brasileiro: /^(?:,\s*(?:os )?estados|\s+(?:federal|e (?:os )?estados))\b/iu,
  }],
  ['governador', {
    outroSentido: /^\s+(?:d[ao]\s+(?:banco|BCE|Fed|banca)|geral)\b/iu,
    brasileiro: /^\s+(?:brasileiro|do Distrito Federal|d[eo]\s+(?:um )?estado brasileiro)\b/iu,
  }],
]);

function contextoCompativel(padrao: Padrao, texto: string, inicio: number, tamanho: number, colecao: Colecao) {
  const { id, area } = padrao;
  const instituicao = instituicoes.get(id);
  if (instituicao) {
    const complemento = texto.slice(inicio + tamanho, inicio + tamanho + 90).split('\n')[0];
    if (instituicao.outroSentido.test(complemento)) return false;
    return colecao !== 'notas' || instituicao.brasileiro.test(complemento);
  }
  const regra = contextos.get(id);
  if (!regra) {
    // Nas Notas verbais, conceitos gerais e internacionais circulam entre países.
    // Para os demais, procurar uma referência brasileira na mesma frase.
    if (colecao !== 'notas' || area === 'Internacional' || area === 'Ciência política') return true;
    const esquerda = texto.slice(Math.max(0, inicio - 100), inicio).split(/[.!?;\n]/).pop() ?? '';
    const direita = texto.slice(inicio + tamanho, inicio + tamanho + 100).split(/[.!?;\n]/)[0];
    return /\b(?:Brasil|brasileir[oa]s?|Brasília)\b/iu.test(esquerda + ' ' + direita);
  }
  // Consultar o texto antes de ocultar os termos compostos, sem atravessar parágrafos.
  const antes = texto.slice(Math.max(0, inicio - 90), inicio).split('\n').pop() ?? '';
  const depois = texto.slice(inicio + tamanho, inicio + tamanho + 90).split('\n')[0];
  return regra.antes.test(antes) || regra.depois.test(depois);
}

// Ids dos verbetes citados no texto, com o número de ocorrências, dos termos maiores para os menores
function verbetesNoTexto(texto: string, lista: Padrao[], colecao: Colecao): Map<string, number> {
  const original = texto.replace(/\]\([^)]*\)/g, ']'); // ignora endereços de links do markdown
  const limpo = original.replace(/[*_\[\]`]/g, '');
  let resto = limpo;
  const achados = new Map<string, number>();
  for (const p of lista) {
    let n = 0;
    for (const re of [p.termo, p.sigla]) {
      if (!re) continue;
      resto = resto.replace(re, (m, inicio: number) => {
        if (contextoCompativel(p, limpo, inicio, m.length, colecao)) n++;
        return ' '.repeat(m.length);
      });
    }
    if (n) achados.set(p.id, n);
  }
  // O título do verbete judicial contém "(STF)", em geral ausente no corpo.
  if (lista.some(p => p.id === 'destaque-stf') && /\bSTF\b|Supremo Tribunal Federal/u.test(limpo)) {
    for (const trecho of limpo.split(/[.!?;\n]/)) {
      if (/\bdestaque\b/iu.test(trecho) &&
          /(?:plenário|julgamento|sessão|ambiente)\s+(?:virtual|presencial)|(?:ministr[oa]|relator)\b.{0,50}\b(?:pediu|solicitou)\s+(?:o\s+)?destaque\b/iu.test(trecho)) {
        achados.set('destaque-stf', 1);
        break;
      }
    }
  }
  return achados;
}

let cache: Promise<{ verbetes: Verbete[]; textos: TextoComVerbetes[] }> | undefined;
export function ligacoes() {
  cache ??= (async () => {
    const verbetes = await getCollection('glossario', (e) => !e.data.rascunho);
    const lista = padroes(verbetes);
    const textos: TextoComVerbetes[] = [];
    for (const c of Object.keys(SECOES) as Colecao[]) {
      for (const e of await getCollection(c)) {
        if (e.data.rascunho) continue;
        const corpo = e.body ?? '';
        const links = Array.from(new Set(Array.from(corpo.matchAll(/\/glossario\/([a-z0-9-]+)(?=[/?#)"'\s]|$)/gi), (m) => m[1])));
        const achados = verbetesNoTexto(`${e.data.titulo}\n${(e.data as any).resumo ?? ''}\n${corpo}`, lista, c);
        // Ordem: termos compostos e siglas primeiro (mais específicos), depois os mais citados
        const composto = (id: string) => { const v = verbetes.find((x) => x.id === id)!; return /\s/.test(v.data.termo.trim()) || !!v.data.sigla; };
        const ids = [...achados.keys()].sort((a, b) => Number(composto(b)) - Number(composto(a)) || achados.get(b)! - achados.get(a)!);
        textos.push({ colecao: c, id: e.id, titulo: e.data.titulo, href: `/${SECOES[c].caminho}/${e.id}/`, data: e.data.data, verbetes: ids, links });
      }
    }
    textos.sort((a, b) => b.data.valueOf() - a.data.valueOf());
    return { verbetes, textos };
  })();
  return cache;
}

// Verbetes do glossário citados num texto (para o quadro "No glossário" ao pé do texto)
export async function verbetesDoTexto(colecao: Colecao, id: string, max = 6) {
  const { verbetes, textos } = await ligacoes();
  const t = textos.find((x) => x.colecao === colecao && x.id === id);
  if (!t) return [];
  const ids = [...new Set([...t.links, ...t.verbetes])];
  return ids.map((i) => verbetes.find((v) => v.id === i)).filter((v): v is Verbete => Boolean(v)).slice(0, max);
}

// Textos que tratam do verbete: primeiro os que linkam para ele, depois os que citam o termo; os mais recentes antes
export async function textosDoVerbete(id: string, max = 3) {
  const { textos } = await ligacoes();
  const linkam = textos.filter((t) => t.links.includes(id));
  const citam = textos.filter((t) => !t.links.includes(id) && t.verbetes.includes(id));
  return [...linkam, ...citam].slice(0, max);
}

// Os textos mais recentes do site, para o verbete que ainda não aparece em nenhum
export async function textosRecentes(max = 3) {
  return (await ligacoes()).textos.slice(0, max);
}
