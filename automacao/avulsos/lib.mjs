// Funções sem rede da automação dos avulsos: leitura da resposta no formato do Sistema,
// checagens mecânicas, nome do arquivo e frontmatter. Ficam separadas para dar para testar.

export const DOMINIOS = ['gov.br', 'leg.br', 'jus.br'];

// Preço por milhão de tokens (entrada, saída, leitura de cache, gravação de cache de 5 min)
export const PRECOS = {
  'claude-opus-5-5': { entrada: 4, saida: 20, cacheLido: 0.2, cacheGravado: 5 },
  'claude-sonnet-5-5': { entrada: 2, saida: 10, cacheLido: 0.1, cacheGravado: 2.5 },
  'claude-fable-5-2': { entrada: 8, saida: 40, cacheLido: 0.2, cacheGravado: 10 },
};
const PRECO_BUSCA = 10 / 1000; // US$ 10 por mil buscas

export function custo(modelo, u) {
  const p = PRECOS[modelo];
  if (!p) return null;
  const buscas = u.server_tool_use?.web_search_requests ?? 0;
  return (
    (u.input_tokens * p.entrada + u.output_tokens * p.saida
      + (u.cache_read_input_tokens ?? 0) * p.cacheLido + (u.cache_creation_input_tokens ?? 0) * p.cacheGravado) / 1e6
    + buscas * PRECO_BUSCA
  );
}

export function somarUso(a, b) {
  if (!a) return structuredClone(b);
  const soma = (x, y) => (x ?? 0) + (y ?? 0);
  return {
    input_tokens: soma(a.input_tokens, b.input_tokens),
    output_tokens: soma(a.output_tokens, b.output_tokens),
    cache_read_input_tokens: soma(a.cache_read_input_tokens, b.cache_read_input_tokens),
    cache_creation_input_tokens: soma(a.cache_creation_input_tokens, b.cache_creation_input_tokens),
    server_tool_use: {
      web_search_requests: soma(a.server_tool_use?.web_search_requests, b.server_tool_use?.web_search_requests),
      web_fetch_requests: soma(a.server_tool_use?.web_fetch_requests, b.server_tool_use?.web_fetch_requests),
    },
  };
}

// Texto corrido da resposta: só os blocos de texto, a partir do último marcador pedido
export function textoFinal(content, marcador) {
  const tudo = content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const i = tudo.lastIndexOf(marcador);
  return i < 0 ? '' : tudo.slice(i).trim();
}

// Links que a resposta realmente viu: resultados de busca e páginas lidas
export function linksVistos(content) {
  const urls = new Set();
  for (const b of content) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) urls.add(r.url);
    if (b.type === 'web_fetch_tool_result' && b.content?.url) urls.add(b.content.url);
  }
  return urls;
}
export function linksLidos(content) {
  const urls = new Set();
  for (const b of content) if (b.type === 'web_fetch_tool_result' && b.content?.type === 'web_fetch_result' && b.content.url) urls.add(b.content.url);
  return urls;
}

const ROTULOS = ['TÍTULO', 'DESTAQUE 1', 'DESTAQUE 2', 'RESUMO', 'EDITORIA', 'FONTES', 'TEXTO', 'LACUNAS'];

// Lê a resposta no formato do Sistema do Playground
export function lerResposta(bruto) {
  const re = new RegExp(`^(${ROTULOS.join('|')}):[ \\t]*`, 'gm');
  const marcas = [...bruto.matchAll(re)];
  const campos = {};
  marcas.forEach((m, i) => {
    const fim = i + 1 < marcas.length ? marcas[i + 1].index : bruto.length;
    if (!(m[1] in campos)) campos[m[1]] = bruto.slice(m.index + m[0].length, fim).trim();
  });
  const faltam = ['TÍTULO', 'DESTAQUE 1', 'RESUMO', 'FONTES', 'TEXTO'].filter((r) => !campos[r]);
  if (faltam.length) throw new Error(`a resposta não trouxe ${faltam.join(', ')}`);
  const fontes = campos.FONTES.split('\n').map((l) => l.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean).map((l) => {
    const m = /^(.*?)\s*\|\s*(https?:\/\/\S+)\s*$/.exec(l) ?? /^(.*?)\s*[:(–-]?\s*(https?:\/\/[^\s)]+)\)?\s*$/.exec(l);
    return m ? { nome: m[1].replace(/[\s:–-]+$/, '').trim(), url: m[2] } : null;
  }).filter(Boolean);
  const editoria = /explica/i.test(campos.EDITORIA ?? '') ? 'Explica' : 'Análise';
  return {
    titulo: limpar(campos['TÍTULO']),
    destaque1: limpar(campos['DESTAQUE 1']),
    destaque2: limpar(campos['DESTAQUE 2'] ?? ''),
    resumo: campos.RESUMO.replace(/\s+/g, ' ').trim(),
    editoria,
    fontes,
    texto: campos.TEXTO.trim(),
    lacunas: (campos.LACUNAS ?? '').trim(),
  };
}
const limpar = (s) => s.split('\n')[0].trim().replace(/^["“*]+|["”*]+$/g, '').trim();

export function lerPauta(bruto) {
  const pega = (r) => new RegExp(`^${r}:[ \\t]*(.*)$`, 'm').exec(bruto)?.[1]?.trim() ?? '';
  const tema = pega('TEMA');
  const paginas = [...(/^PÁGINAS:([\s\S]*?)(?=^MOTIVO:|$(?![\s\S]))/m.exec(bruto)?.[1] ?? '').matchAll(/https?:\/\/[^\s)>\]]+/g)].map((m) => m[0]);
  return { tema, angulo: pega('ÂNGULO'), paginas, motivo: pega('MOTIVO'), nenhum: !tema || /^nenhum\b/i.test(tema) };
}

export const dominioOficial = (url) => {
  try { const h = new URL(url).hostname; return DOMINIOS.some((d) => h === d || h.endsWith(`.${d}`)); } catch { return false; }
};

export const palavras = (md) => md.replace(/^#+\s.*$/gm, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;

// Checagens mecânicas do checklist (seção 8 das regras)
export function checar(r) {
  const avisos = [];
  const nTitulo = [...r.titulo].length;
  if (nTitulo > 90) avisos.push(`título com ${nTitulo} caracteres (máximo 90)`);
  for (const [nome, d] of [['destaque 1', r.destaque1], ['destaque 2', r.destaque2]]) {
    if (!d) { if (nome === 'destaque 1') avisos.push('sem destaque 1'); continue; }
    if (!r.titulo.includes(d)) avisos.push(`${nome} ("${d}") não está copiado exatamente do título`);
    const n = d.split(/\s+/).filter(Boolean).length;
    if (n < 1 || n > 4) avisos.push(`${nome} com ${n} palavras (de 1 a 4)`);
  }
  const n = palavras(r.texto);
  if (n > 900) avisos.push(`texto com ${n} palavras (máximo 900)`);
  if (n < 500) avisos.push(`texto com ${n} palavras (mínimo 500)`);
  if (!/^##\s+Quem pautou\s*$/m.test(r.texto)) avisos.push('falta o subtítulo "## Quem pautou"');
  else if (r.texto.match(/^##\s+.*$/m)?.[0].replace(/^##\s+/, '').trim() !== 'Quem pautou') avisos.push('"Quem pautou" não é o primeiro subtítulo');
  const sub = (r.texto.match(/^##\s/gm) ?? []).length;
  if (sub < 3 || sub > 4) avisos.push(`${sub} subtítulos (de 3 a 4)`);
  const primeira = r.resumo.split(/(?<=[.!?])\s+/)[0] ?? '';
  if ([...primeira].length > 160) avisos.push(`primeira frase do resumo com ${[...primeira].length} caracteres (máximo 160)`);
  for (const f of r.fontes) if (!dominioOficial(f.url)) avisos.push(`fonte fora dos domínios oficiais: ${f.url}`);
  if (!r.fontes.length) avisos.push('nenhuma fonte com link');
  return avisos;
}

// Links no texto que a resposta não viu saem (fica só o texto do link)
export function tirarLinksNaoVistos(md, vistos) {
  const removidos = [];
  const texto = md.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, t, u) => {
    if (vistos.has(u)) return m;
    removidos.push(u);
    return t;
  });
  return { texto, removidos };
}

export function slug(titulo) {
  const PARADAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'por', 'para', 'com', 'que', 'ao', 'aos', 'se']);
  const s = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/(\d)\.(\d)/g, '$1$2').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .filter((p) => p && !PARADAS.has(p));
  let out = '';
  for (const p of s) { if ((out + '-' + p).length > 80) break; out = out ? `${out}-${p}` : p; }
  return out || 'avulso';
}

// Data e hora de Brasília (UTC-3, sem horário de verão)
export function agoraBrasilia(d = new Date()) {
  return new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 16);
}

const y = (v) => JSON.stringify(v);
export function frontmatter({ titulo, destaque, resumo, editoria, poder, data, fontes }) {
  return [
    '---',
    `titulo: ${y(titulo)}`,
    `destaque: ${y(destaque)}`,
    `resumo: ${y(resumo)}`,
    `editoria: ${editoria}`,
    `poder: ${poder}`,
    `data: ${y(data)}`,
    'fontes:',
    ...fontes.map((f) => `  - nome: ${y(f.nome)}\n    url: ${y(f.url)}`),
    'rascunho: true',
    '---',
  ].join('\n');
}
