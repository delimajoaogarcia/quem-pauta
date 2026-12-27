// Compatibilidade com o antigo glossário do site, comum às automações (avulsos, Iura Novit Curia,
// Stare decisis).
//
// O glossário saiu do site em 24/12/2026. Os rascunhos novos explicam o termo no próprio texto e
// não levam link de definição. Este módulo não lê pasta de verbetes, não gera endereço e não
// oferece lista ao modelo: só tira do rascunho a marcação de um link antigo, preservando as
// palavras, e avisa o revisor quando não consegue fazer isso com segurança.
// Sem dependências.

// Tira links (qualquer um) de campos curtos que não podem ter link: título, destaque, resumo
export const semLinks = (s) => (s ?? '').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');

const HOSTS = new Set(['quempauta.com.br', 'www.quempauta.com.br']);

// O destino é o antigo glossário do Quem pauta? Decide pelo host e pelo caminho, nunca pela
// palavra "glossário": caminho da raiz do próprio site (/glossario...), endereço absoluto, sem
// protocolo (//quempauta.com.br/...) ou sem barras (quempauta.com.br/...), com ou sem www,
// consulta e fragmento. Glossários de outros domínios (Congresso, tribunais) não entram.
export function ehEnderecoDoGlossario(destino) {
  let d = String(destino ?? '').trim().replace(/^<([\s\S]*)>$/, '$1').trim();
  let caminho;
  if (/^\/(?!\/)/.test(d)) caminho = d;
  else {
    const m = /^(?:(?:https?:)?\/\/)?([^\/?#\s]+)([^?#]*)/i.exec(d);
    if (!m || !HOSTS.has(m[1].toLowerCase().replace(/:\d+$/, ''))) return false;
    caminho = m[2] || '/';
  }
  caminho = caminho.split(/[?#]/)[0].toLowerCase();
  return caminho === '/glossario' || caminho.startsWith('/glossario/');
}

// Destino de link Markdown: <...> ou sequência sem espaço (aceita um nível de parênteses),
// seguido de título opcional entre aspas ou parênteses
const DESTINO = String.raw`\(\s*(<[^>\n]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)`;
const ROTULO = String.raw`((?:[^\[\]\\]|\\.|\[[^\[\]]*\])+)`;
const RE_INLINE = new RegExp(String.raw`(?<!!)\[${ROTULO}\]${DESTINO}`, 'g');
const RE_DEFINICAO = /^[ ]{0,3}\[([^\]\n]+)\]:[ \t]*(<[^>\n]*>|\S+)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?[ \t]*$/gm;
const RE_HTML = /<a\s[^<>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))[^<>]*>([\s\S]*?)<\/a>/gi;
const RE_SOLTO = /<?((?:(?:https?:)?\/\/)?(?:www\.)?quempauta\.com\.br\/glossario(?![\p{L}\p{N}-])[^\s<>)\]"']*)>?/giu;
const RE_REMISSAO = /[^.!?\n]*\b(?:vej[ao]|ver|consulte|confira|leia|saiba mais)\b[^.!?\n]{0,60}\bgloss[áa]rio\b[^.!?\n]*[.!?]?/giu;

const umaLinha = (s) => s.replace(/\s+/g, ' ').trim();

// Tira do texto os links para o antigo glossário, conservando o rótulo (com a formatação dele).
// Trata link Markdown comum, com título, com destino entre <>, link por referência e <a> em HTML.
// Não mexe em imagens, ênfases, trechos de código nem links de outros endereços.
// Devolve o texto, a quantidade de remoções e as pendências que o revisor precisa resolver antes
// de publicar (endereço solto, remissão a verbete). Rodar duas vezes dá o mesmo resultado.
export function removerLinksGlossario(md) {
  let remocoes = 0;
  const pendencias = [];
  // Código fica de fora: blocos cercados e trechos entre crases
  const guardados = [];
  const guardar = (m) => `\u0000${guardados.push(m) - 1}\u0000`;
  let texto = String(md ?? '')
    .replace(/^([ ]{0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ ]{0,3}\2[`~]*[ \t]*$|(?![\s\S]))/gm, guardar)
    .replace(/(`+)[^`\n](?:[^\n]*?[^`\n])?\1(?!`)/g, guardar);

  // Links por referência: a definição que aponta para o glossário sai, e os usos viram texto
  const refs = new Set();
  texto = texto.replace(RE_DEFINICAO, (m, id, destino) => {
    if (!ehEnderecoDoGlossario(destino)) return m;
    refs.add(id.trim().toLowerCase().replace(/\s+/g, ' '));
    return '\u0001';
  }).replace(/\u0001\n?/g, '');
  if (refs.size) {
    const ehRef = (id) => refs.has(id.trim().toLowerCase().replace(/\s+/g, ' '));
    texto = texto
      .replace(new RegExp(String.raw`(?<!!)\[${ROTULO}\]\[([^\]\n]*)\]`, 'g'), (m, rotulo, id) => (ehRef(id || rotulo) ? (remocoes++, rotulo) : m))
      .replace(new RegExp(String.raw`(?<!!)\[${ROTULO}\](?![\[(:])`, 'g'), (m, rotulo) => (ehRef(rotulo) ? (remocoes++, rotulo) : m));
  }
  // Repete enquanto houver o que tirar, para o caso de link dentro de rótulo
  for (let antes; antes !== texto;) {
    antes = texto;
    texto = texto.replace(RE_INLINE, (m, rotulo, destino) => (ehEnderecoDoGlossario(destino) ? (remocoes++, rotulo) : m));
    texto = texto.replace(RE_HTML, (m, a, b, c, conteudo) => (ehEnderecoDoGlossario(a ?? b ?? c ?? '') ? (remocoes++, conteudo) : m));
  }
  // O que sobrou não tem palavras a preservar ou não pôde ser tratado com segurança: fica no
  // texto e vai para o revisor
  for (const m of texto.matchAll(RE_SOLTO)) pendencias.push(`endereço do antigo glossário ainda no texto: ${m[1]}`);
  for (const m of texto.matchAll(/(?:href\s*=\s*["']?|\]\(\s*<?|\]:[ \t]*<?)(\/glossario(?![\p{L}\p{N}-])[^\s<>)"']*)/giu)) pendencias.push(`endereço do antigo glossário ainda no texto: ${m[1]}`);
  for (const m of texto.matchAll(RE_REMISSAO)) pendencias.push(`remissão a glossário, rever a frase: "${umaLinha(m[0])}"`);
  texto = texto.replace(/\u0000(\d+)\u0000/g, (_, i) => guardados[+i]);
  return { texto, remocoes, pendencias: [...new Set(pendencias)] };
}

// Separa da lista documental as fontes que apontam para o antigo glossário
export function separarFontesGlossario(fontes) {
  const ficam = [];
  const retiradas = [];
  for (const f of fontes ?? []) (ehEnderecoDoGlossario(f?.url) ? retiradas : ficam).push(f);
  return { fontes: ficam, retiradas };
}

// Linhas para o comentário do rascunho. Só há aviso quando houve intervenção ou dúvida.
export function avisosGlossario({ remocoes = 0, pendencias = [], fontesRetiradas = [] } = {}) {
  const linhas = [];
  if (remocoes) linhas.push(`${remocoes} link(s) para o antigo glossário retirado(s) do texto; as palavras ficaram. Confira se o termo está explicado na primeira menção.`);
  for (const f of fontesRetiradas) linhas.push(`fonte retirada da lista por apontar para o antigo glossário: ${f.nome ? `${f.nome} ` : ''}${f.url}. Se alguma afirmação ficou sem fonte, confira antes de publicar; não foi posta fonte substituta.`);
  for (const p of pendencias) linhas.push(`NÃO PUBLICAR sem resolver: ${p}`);
  return linhas;
}
