// Stare decisis: verifica os informativos oficiais e grava um rascunho por edição nova.
//
// Uso:  node gerar.mjs            verifica e gera (precisa de ANTHROPIC_API_KEY)
//       MODO=verificar node gerar.mjs   só lista o que encontraria, sem chamar a API nem gravar nada
//       MODO=imagem node gerar.mjs      só acrescenta foto aos rascunhos (rascunho: true) que ainda não têm
//                                       (uso manual, para foto documental pedida por João)
//       FOTO=1 node gerar.mjs           volta a pôr foto em cada rascunho novo (desligado por padrão)
//
// Na primeira vez (estado vazio), pega só a edição mais recente de cada fonte.
// Depois, só gera edições mais novas que a última já vista ou já publicada (no máximo 3 por fonte por rodada).
// Nunca volta ao passado. Os pedidos à API vão num lote da Batch API, que custa metade.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { parse } from 'node-html-parser';
import { extractText, getDocumentProxy } from 'unpdf';
import { ilustrar } from './imagem.mjs';
import { carregarVerbetes, instrucaoGlossario, ajustarLinksGlossario, termosSemLink, semLinks, ehLinkDoGlossario } from '../glossario.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const PASTA_TEXTOS = path.join(RAIZ, 'src/content/decisis');
const ARQ_ESTADO = path.join(AQUI, 'estado.json');
const MODO = process.env.MODO ?? 'gerar';
const MAX_POR_FONTE = 3;
// Regra: Fable 5.2. Reserva: Opus 5.5, usado
//  - na rodada de reserva das 12h (cron '0 15 * * 1-5'), que só gera o que a rodada das 7h não conseguiu;
//  - quando a rodada manual pede o Opus (MODELO=opus no Run workflow);
//  - quando o Fable fica sem créditos ou sem limite de uso (erro de cobrança, cota ou 429);
//  - quando o Fable devolve resposta vazia ou JSON inválido duas vezes.
const MODELO_RESERVA = 'claude-opus-5-5';
const RODADA_DE_RESERVA = (process.env.AGENDA ?? '') === '0 15 * * 1-5';
const MODELO = RODADA_DE_RESERVA || process.env.MODELO === 'opus' ? MODELO_RESERVA : 'claude-fable-5-2';
const TENTATIVAS = [MODELO, MODELO, MODELO_RESERVA];
// Erro de crédito, cobrança ou cota do modelo: não adianta repetir com o mesmo modelo
const semCredito = (e) => [402, 403, 429].includes(e?.status) || (e?.status === 400 && /credit|billing|balance|quota|limit/i.test(e?.message ?? ''));
const UA = 'Mozilla/5.0 (compatible; QuemPautaBot/1.0; +https://quempauta.com.br/sobre)';

// ---------- utilidades ----------

async function baixar(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, redirect: 'follow' });
  if (!r.ok) throw new Error(`${r.status} em ${url}`);
  const tipo = r.headers.get('content-type') ?? '';
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (process.env.DEPURAR) console.log(`   [${r.status} ${tipo} ${bytes.length} bytes] ${url}\n   ${new TextDecoder('latin1').decode(bytes.slice(0, 600)).replace(/\s+/g, ' ')}`);
  return { tipo, bytes, url: r.url };
}

// Decodifica HTML respeitando o charset (páginas antigas do STF usam windows-1252)
function decodificar({ tipo, bytes }) {
  let charset = /charset=([\w-]+)/i.exec(tipo)?.[1];
  if (!charset) {
    const cabeca = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
    charset = /charset=["']?([\w-]+)/i.exec(cabeca)?.[1];
  }
  try { return new TextDecoder(charset ?? 'utf-8').decode(bytes); }
  catch { return new TextDecoder('utf-8').decode(bytes); }
}

const ehPdf = (d) => d.tipo.includes('pdf') || (d.bytes[0] === 0x25 && d.bytes[1] === 0x50 && d.bytes[2] === 0x44 && d.bytes[3] === 0x46);
const absoluto = (href, base) => { try { return new URL(href, base).href; } catch { return null; } };
const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

// Extrai texto e links de um documento baixado
async function conteudo(doc) {
  if (ehPdf(doc)) {
    // cópia: o leitor de PDF esvazia o buffer que recebe, e o PDF escaneado ainda vai para a API
    const pdf = await getDocumentProxy(doc.bytes.slice());
    const { text } = await extractText(pdf, { mergePages: true });
    const links = [...new Set(text.match(/https?:\/\/[^\s)>\]"]+/g) ?? [])];
    return { texto: text, links, pdf: doc.bytes };
  }
  const html = parse(decodificar(doc));
  const links = [...new Set(html.querySelectorAll('a').map((a) => absoluto(a.getAttribute('href') ?? '', doc.url)).filter((u) => u && u.startsWith('http')))];
  html.querySelectorAll('script,style,nav,header,footer').forEach((n) => n.remove());
  return { texto: html.structuredText, links };
}


// Lista de PDFs numa página de listagem: devolve da edição mais recente para a mais antiga.
// A ordem vem do ano e do número lidos no texto do link ou no endereço; sem número, vale a ordem da página.
async function listaDePdfs(pagina, filtro, { tribunal, publicacao }) {
  const d = await baixar(pagina);
  const html = parse(decodificar(d));
  const vistos = new Set();
  const lista = [];
  html.querySelectorAll('a').forEach((a, pos) => {
    const href = absoluto(a.getAttribute('href') ?? '', d.url);
    if (!href || !filtro.test(href) || vistos.has(href)) return;
    vistos.add(href);
    const texto = `${a.text} ${a.getAttribute('title') ?? ''} ${decodeURIComponent(href.split('/').pop())}`;
    const num = /n[º°o.]*\s*-?\s*(\d{1,4})/i.exec(texto)?.[1] ?? /(?:edi[cç][aã]o|boletim|informativo)[^\d]{0,12}(\d{1,4})/i.exec(texto)?.[1] ?? '';
    const ano = /(20\d\d)/.exec(texto)?.[1] ?? '';
    lista.push({ id: href, tribunal, publicacao, edicao: num ? String(Number(num)) : '', url: href, pagina: href, chave: Number(ano || 0) * 1e4 + Number(num || 0), pos });
  });
  const ordenavel = lista.every((x) => x.chave > 0);
  return ordenavel ? lista.sort((x, y) => y.chave - x.chave) : lista;
}

// ---------- fontes ----------
// Cada fonte devolve as edições disponíveis, da mais recente para a mais antiga:
// { id, tribunal, publicacao, edicao, url (documento a ler), pagina (link para o leitor) }

const FONTES = {
  // STF: páginas HTML numeradas em sequência; procura a partir da última vista
  async stf(estado) {
    const base = (n) => `https://www.stf.jus.br/arquivo/informativo/documento/informativo${n}.htm`;
    let n = estado.ultimo ?? 1239;
    const achadas = [];
    for (let tentativas = 0; tentativas < 6; tentativas++) {
      const prox = n + 1;
      try {
        const d = await baixar(base(prox));
        if (!/informativo/i.test(decodificar(d))) break;
        achadas.unshift({ id: String(prox), tribunal: 'STF', publicacao: 'Informativo STF', edicao: String(prox), url: base(prox), pagina: base(prox) });
        n = prox;
      } catch { break; }
    }
    if (!estado.ultimo && !achadas.length) achadas.push({ id: String(n), tribunal: 'STF', publicacao: 'Informativo STF', edicao: String(n), url: base(n), pagina: base(n) });
    return achadas;
  },

  // STJ: feed RSS oficial; o texto vem do PDF da edição
  async stj() {
    const d = await baixar('https://processo.stj.jus.br/jurisprudencia/externo/InformativoFeed');
    const xml = parse(decodificar(d), { lowerCaseTagName: true });
    // o feed é Atom (<entry>, <link href>); aceita também RSS (<item>, <link>texto</link>)
    return xml.querySelectorAll('entry, item').map((it) => {
      const titulo = it.querySelector('title')?.text.trim() ?? '';
      const link = it.querySelector('link');
      const pagina = (link?.getAttribute('href') || link?.text || it.querySelector('guid')?.text || '').trim().replace(/&amp;/g, '&');
      const num = /n\.?\s*(\d+)/i.exec(titulo)?.[1];
      if (!num) return null;
      const ed = num.padStart(4, '0');
      return { id: num, tribunal: 'STJ', publicacao: 'Informativo de Jurisprudência', edicao: String(Number(num)),
        url: `https://scon.stj.jus.br/SCON/GetPDFINFJ?edicao=${ed}`, pagina: pagina || `https://scon.stj.jus.br/SCON/GetPDFINFJ?edicao=${ed}` };
    }).filter(Boolean);
  },

  // TCU: Boletim de Jurisprudência, listado no portal com links para PDF
  async tcu() {
    const d = await baixar('https://portal.tcu.gov.br/jurisprudencia');
    const html = parse(decodificar(d));
    const lista = [];
    const vistos = new Set();
    for (const a of html.querySelectorAll('a')) {
      const href = absoluto(a.getAttribute('href') ?? '', d.url);
      if (!href || !/ObterDocumentoSisdoc\?codArqCatalogado=\d+$/.test(href) || vistos.has(href)) continue;
      vistos.add(href);
      // o número da edição fica no texto em volta do link
      let no = a.parentNode, texto = '';
      for (let i = 0; i < 4 && no; i++, no = no.parentNode) { texto = no.text; if (/n[º°]\s*\d+/i.test(texto)) break; }
      if (!/boletim de jurisprud/i.test(texto) && !/boletim de jurisprud/i.test(html.text)) continue;
      const num = /n[º°]\s*(\d+)/i.exec(texto)?.[1] ?? '';
      lista.push({ id: href, tribunal: 'TCU', publicacao: 'Boletim de Jurisprudência', edicao: num, url: href, pagina: href });
    }
    return lista.sort((x, y) => Number(y.edicao || 0) - Number(x.edicao || 0));
  },

  // CJF: Boletim da Turma Nacional de Uniformização (TNU), em PDF
  async cjf() {
    return listaDePdfs('https://www.cjf.jus.br/cjf/corregedoria-da-justica-federal/turma-nacional-de-uniformizacao/publicacoes-1/boletim-tnu-1',
      /boletim.*(\.pdf|\/view|\/at_download)/i, { tribunal: 'CJF', publicacao: 'Boletim da TNU' });
  },

  // CNJ: Informativo de Jurisprudência, lista em atos.cnj.jus.br com links para PDF
  async cnj() {
    return listaDePdfs('https://atos.cnj.jus.br/jurisprudencia', /atos\.cnj\.jus\.br\/files\/.+\.pdf$/i,
      { tribunal: 'CNJ', publicacao: 'Informativo de Jurisprudência do CNJ' });
  },

  // CNMP: Boletim da Sessão, publicado depois de cada sessão do Plenário (presencial e virtual)
  async cnmp() {
    const base = 'https://cnmp.mp.br/portal/institucional/comissoes/comissao-de-acompanhamento-legislativo-e-jurisprudencia/jurisprudenciacalj/';
    const filtro = /\/images\/CALJ\/.*\.pdf$/i;
    const [pres, virt] = await Promise.all([
      listaDePdfs(base + 'boletim-da-sessao', filtro, { tribunal: 'CNMP', publicacao: 'Boletim da Sessão' }),
      listaDePdfs(base + 'boletim-da-sessao-virtual', filtro, { tribunal: 'CNMP', publicacao: 'Boletim da Sessão Virtual' }).catch(() => []),
    ]);
    return [...pres.slice(0, 1), ...virt.slice(0, 1), ...pres.slice(1), ...virt.slice(1)];
  },
};

// ---------- geração ----------

const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['titulo', 'resumo', 'publicacao', 'edicao', 'periodo', 'texto', 'lacunas'],
  properties: {
    titulo: { type: 'string' },
    resumo: { type: 'string' },
    publicacao: { type: 'string' },
    edicao: { type: 'string' },
    periodo: { type: 'string' },
    texto: { type: 'string' },
    lacunas: { type: 'string' },
  },
};

// ---------- destaque nos portais oficiais ----------
// Páginas de notícias de cada órgão. Um julgado que virou notícia no portal do próprio órgão
// ganha prioridade na seleção (critério pedido por João). Se a página falhar, a rodada segue sem ela.
const NOTICIAS = {
  STF: 'https://noticias.stf.jus.br/',
  STJ: 'https://www.stj.jus.br/sites/portalp/Paginas/Comunicacao/Ultimas-noticias.aspx',
  TCU: 'https://portal.tcu.gov.br/imprensa/noticias',
  CJF: 'https://www.cjf.jus.br/cjf/noticias',
  CNJ: 'https://www.cnj.jus.br/noticias/',
  CNMP: 'https://www.cnmp.mp.br/portal/todas-as-noticias',
};

async function manchetes(tribunal) {
  const url = NOTICIAS[tribunal];
  if (!url) return [];
  try {
    const raiz = parse(decodificar(await baixar(url)));
    const vistas = new Set();
    const lista = [];
    for (const a of raiz.querySelectorAll('a')) {
      const titulo = a.text.replace(/\s+/g, ' ').trim();
      const href = a.getAttribute('href');
      if (!href || titulo.length < 40 || vistas.has(titulo)) continue; // manchete tem frase inteira
      vistas.add(titulo);
      lista.push({ titulo, url: new URL(href, url).href });
      if (lista.length >= 60) break;
    }
    return lista;
  } catch (e) {
    console.log(`   portal de notícias indisponível (${e.message}); seleção sem esse critério`);
    return [];
  }
}

// Monta o pedido de um informativo (o mesmo na Batch API e na chamada direta)
async function montarPedido(sistema, edicao, doc) {
  const pouco = doc.texto.trim().length < 800; // PDF escaneado ou extração falhou: manda o PDF inteiro
  if (pouco && doc.pdf && !doc.pdf.length) throw new Error('documento vazio ou ilegível na fonte');
  const noticias = await manchetes(edicao.tribunal);
  doc.links.push(...noticias.map((n) => n.url)); // notícias do portal oficial podem ser citadas como fonte
  const destaque = noticias.length
    ? `\n\nManchetes recentes no portal oficial do órgão (${NOTICIAS[edicao.tribunal]}):\n${noticias.map((n) => `- ${n.titulo} | ${n.url}`).join('\n')}`
    : '\n\nManchetes do portal oficial: indisponíveis nesta rodada.';
  const cabecalho = `Tribunal: ${edicao.tribunal}\nPublicação: ${edicao.publicacao}\nEdição: ${edicao.edicao || 'ver documento'}\nEndereço oficial: ${edicao.pagina}\n\nLinks que aparecem no documento:\n${[edicao.pagina, ...doc.links].join('\n')}${destaque}`;
  const conteudoUsuario = pouco && doc.pdf
    ? [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: Buffer.from(doc.pdf).toString('base64') } },
        { type: 'text', text: cabecalho },
      ]
    : [{ type: 'text', text: `${cabecalho}\n\n--- TEXTO DO INFORMATIVO ---\n${doc.texto}` }];
  return {
    max_tokens: 16000,
    // Sistema fixo com cache: a partir do segundo informativo da rodada, sai bem mais barato
    system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
    messages: [{ role: 'user', content: conteudoUsuario }],
  };
}

// Lê o JSON de uma resposta; resposta vazia ou JSON inválido viram erro
function lerJson(resposta) {
  if (resposta.stop_reason === 'refusal') throw new Error(`recusa do modelo (${resposta.stop_details?.category ?? 'sem categoria'})`);
  if (resposta.stop_reason === 'max_tokens') throw new Error('resposta cortada por tamanho');
  const u = resposta.usage;
  console.log(`   ${resposta.model} · tokens: entrada ${u.input_tokens}, cache lido ${u.cache_read_input_tokens ?? 0}, cache gravado ${u.cache_creation_input_tokens ?? 0}, saída ${u.output_tokens}`);
  const bloco = resposta.content.find((b) => b.type === 'text');
  if (!bloco?.text?.trim()) throw new Error('resposta vazia');
  try { return JSON.parse(bloco.text); } catch { throw new Error('JSON inválido na resposta'); }
}

// Chamada direta, com reserva por recusa: usada quando um pedido do lote falha
async function gerarTexto(client, sistema, edicao, doc) {
  const pedido = await montarPedido(sistema, edicao, doc);
  let ultimoErro;
  for (const [i, modelo] of TENTATIVAS.entries()) {
    if (i > 0 && modelo !== MODELO_RESERVA && ultimoErro?.semCredito) continue; // sem crédito: vai direto ao Opus
    if (i > 0) console.log(`   nova tentativa com ${modelo} (${ultimoErro.message})`);
    let resposta;
    try {
      resposta = await client.beta.messages.create({
        ...pedido,
        model: modelo,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
    } catch (e) {
      if (modelo === MODELO_RESERVA || !semCredito(e)) throw e;
      ultimoErro = Object.assign(new Error(`${modelo} sem crédito ou sem limite (${e.status})`), { semCredito: true });
      continue;
    }
    try { return lerJson(resposta); } catch (e) {
      if (/^recusa|cortada/.test(e.message)) throw e;
      ultimoErro = e;
    }
  }
  throw ultimoErro;
}

// Chamada curta com saída JSON (busca e escolha da foto), com a mesma reserva de modelos
async function chamarJson(sistema, texto, esquema, maxTokens) {
  let ultimoErro;
  for (const [i, modelo] of TENTATIVAS.entries()) {
    if (i > 0 && modelo !== MODELO_RESERVA && ultimoErro?.semCredito) continue;
    if (i > 0) console.log(`   nova tentativa com ${modelo} (${ultimoErro.message})`);
    try {
      return lerJson(await client.beta.messages.create({
        model: modelo,
        max_tokens: maxTokens,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: esquema } },
        messages: [{ role: 'user', content: texto }],
      }));
    } catch (e) {
      if (/^recusa|cortada/.test(e.message) || modelo === MODELO_RESERVA) throw e;
      ultimoErro = semCredito(e) ? Object.assign(e, { semCredito: true }) : e;
    }
  }
  throw ultimoErro;
}

// Remove links que não estão no documento oficial (o modelo não pode inventar endereço).
// Links de glossário passam, depois de conferidos em ajustarLinksGlossario (../glossario.mjs).
function limparLinks(texto, permitidos) {
  return texto.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, rotulo, url) => (permitidos.has(url) || ehLinkDoGlossario(url) ? m : rotulo));
}

const yaml = (v) => JSON.stringify(v ?? ''); // string JSON é YAML válido

async function gravarRascunho(edicao, r, doc) {
  const permitidos = new Set([edicao.pagina, edicao.url, ...doc.links]);
  const num = r.edicao || edicao.edicao;
  const pub = r.publicacao || edicao.publicacao;
  const nome = slugify(`${pub.includes(edicao.tribunal) ? pub : `${edicao.tribunal} ${pub}`} ${num || hojeBR()}`);
  const arquivo = path.join(PASTA_TEXTOS, `${nome}.md`);
  try { await fs.access(arquivo); console.log(`   já existe ${nome}.md, não sobrescrevo`); return null; } catch {}
  const fontes = [{ nome: `${edicao.tribunal}, ${r.publicacao || edicao.publicacao}${num ? ` nº ${num}` : ''}`, url: edicao.pagina }];
  if (edicao.url !== edicao.pagina) fontes.push({ nome: 'Documento da edição (PDF)', url: edicao.url });
  const glossario = ajustarLinksGlossario(r.texto, verbetes);
  const texto = limparLinks(glossario.texto, permitidos).trim();
  const semLink = termosSemLink(texto, verbetes);
  console.log(`   glossário: ${glossario.linkados.length} verbetes linkados${glossario.tirados.length ? `, ${glossario.tirados.length} links tirados` : ''}`);
  const notaGlossario = [
    `GLOSSÁRIO: verbetes linkados: ${glossario.linkados.join(', ') || 'nenhum'}`,
    ...(glossario.tirados.length ? [`Links de glossário tirados: ${glossario.tirados.join('; ')}`] : []),
    ...(semLink.length ? [`Termos com verbete que aparecem sem link (conferir se é o mesmo sentido): ${semLink.map((v) => v.termo).join(', ')}`] : []),
  ].join('\n');
  const lacunas = `\n<!-- ${r.lacunas?.trim() ? `LACUNAS para o revisor (não aparece no site):\n${r.lacunas.replace(/-->/g, '—>')}\n\n` : 'Para o revisor (não aparece no site):\n'}${notaGlossario}\n-->\n`;
  const md = `---
titulo: ${yaml(semLinks(r.titulo))}
resumo: ${yaml(semLinks(r.resumo))}
tribunal: ${edicao.tribunal}
publicacao: ${yaml(r.publicacao || edicao.publicacao)}
edicao: ${yaml(num)}
periodo: ${yaml(r.periodo)}
data: ${hojeBR()}
fontes:
${fontes.map((f) => `  - nome: ${yaml(f.nome)}\n    url: ${yaml(f.url)}`).join('\n')}
rascunho: true
---
${lacunas}
${texto}
`;
  await fs.mkdir(PASTA_TEXTOS, { recursive: true });
  await fs.writeFile(arquivo, md);
  console.log(`   gravado src/content/decisis/${nome}.md`);
  return arquivo;
}

// ---------- rodada ----------

const estado = JSON.parse(await fs.readFile(ARQ_ESTADO, 'utf8').catch(() => '{}'));
const verbetes = await carregarVerbetes(RAIZ);
const sistema = (await fs.readFile(path.join(AQUI, 'sistema.md'), 'utf8')) + instrucaoGlossario(verbetes);
const client = MODO === 'gerar' || MODO === 'imagem' ? new Anthropic() : null;
let falhas = 0;
const salvarEstado = async () => { if (MODO === 'gerar') await fs.writeFile(ARQ_ESTADO, JSON.stringify(estado, null, 2) + '\n'); };

// ---------- lote (Batch API: metade do preço) ----------
// Os informativos novos vão num lote só. O script espera o lote por até ESPERA_MIN minutos; se não
// terminar, o lote fica anotado em estado.json e a rodada de coleta (8h) grava os rascunhos.
const ESPERA_MIN = 20;
const SO_COLETAR = (process.env.AGENDA ?? '').startsWith('0 11');

async function gravarResultado(ed, r, links) {
  if (/SEM JULGADOS DE DIREITO P[ÚU]BLICO/i.test(r.texto)) console.log(`   ${ed.edicao || ed.id}: sem julgados de direito público; nenhum rascunho gravado`);
  else {
    const arquivo = await gravarRascunho(ed, r, { links });
    if (arquivo && process.env.FOTO === '1') await ilustrar(arquivo, chamarJson, RAIZ); // rascunho sem imagem: a gravura entra na revisão
  }
}

async function coletarLote() {
  const lote = estado._lote;
  if (!lote) return true;
  const feitos = new Set();
  if (lote.id) {
    const info = await client.messages.batches.retrieve(lote.id);
    if (info.processing_status !== 'ended') { console.log(`   lote ${lote.id} ainda em processamento`); return false; }
    console.log(`\n== LOTE ${lote.id}: ${info.request_counts.succeeded} ok, ${info.request_counts.errored} com erro, ${info.request_counts.expired} expirados`);
  }
  for await (const res of lote.id ? await client.messages.batches.results(lote.id) : []) {
    const item = lote.itens[res.custom_id];
    if (!item || res.result.type !== 'succeeded') continue;
    try { await gravarResultado(item.ed, lerJson(res.result.message), item.links); feitos.add(res.custom_id); }
    catch (e) { console.log(`   ${item.ed.edicao || item.ed.id}: ${e.message}; vai pela chamada direta`); }
  }
  // O que falhou no lote (erro, recusa, resposta vazia) vai pela chamada direta, com reserva
  for (const [id, item] of Object.entries(lote.itens)) {
    if (feitos.has(id)) continue;
    try {
      const doc = await conteudo(await baixar(item.ed.url));
      await gravarResultado(item.ed, await gerarTexto(client, sistema, item.ed, doc), doc.links);
    } catch (e) {
      console.log(`   falhou a edição ${item.ed.edicao || item.ed.id}: ${e.message}; fica para a próxima rodada`);
      falhas++;
      // Tira a edição dos vistos, para a próxima rodada tentar de novo
      const est = estado[item.fonte];
      if (est) est.vistos = est.vistos.filter((v) => v !== item.ed.id);
    }
  }
  delete estado._lote;
  await salvarEstado();
  return true;
}

// MODO=imagem: só ilustra os rascunhos que ainda não têm foto, sem ler os informativos
if (MODO === 'imagem') {
  for (const nome of await fs.readdir(PASTA_TEXTOS)) {
    const arquivo = path.join(PASTA_TEXTOS, nome);
    if (nome.endsWith('.md') && /^rascunho: true$/m.test(await fs.readFile(arquivo, 'utf8'))) await ilustrar(arquivo, chamarJson, RAIZ);
  }
  process.exit(0);
}

if (MODO === 'gerar' && estado._lote && !(await coletarLote())) {
  if (SO_COLETAR) process.exit(0);
  console.log('   há um lote anterior pendente; as edições novas ficam para a próxima rodada');
  process.exit(0);
}
if (SO_COLETAR) { console.log('Rodada de coleta: nenhum lote pendente.'); process.exit(0); }
const pedidos = [];

// Edições que já têm texto em src/content/decisis (lê tribunal e edição do frontmatter de cada arquivo)
const existentes = [];
for (const nome of await fs.readdir(PASTA_TEXTOS).catch(() => [])) {
  if (!nome.endsWith('.md')) continue;
  const md = await fs.readFile(path.join(PASTA_TEXTOS, nome), 'utf8');
  const campo = (c) => new RegExp(`^${c}:\\s*"?([^"\\n]*)"?`, 'm').exec(md)?.[1]?.trim();
  existentes.push({ tribunal: campo('tribunal'), edicao: campo('edicao') });
}

// Os portais às vezes recusam ou derrubam a conexão vinda dos servidores do GitHub, e o bloqueio
// costuma passar em minutos. Quem falhar entra de novo depois de 3 e de 6 minutos (no máximo 3 tentativas).
const ESPERAS_MIN = [3, 6];
async function processarFonte(nome, buscar) {
  const est = (estado[nome] ??= { vistos: [] });
  console.log(`\n== ${nome.toUpperCase()}`);
  let disponiveis;
  try { disponiveis = await buscar(est); }
  catch (e) { console.log(`   não consegui verificar: ${e.message}`); return false; }
  if (process.env.DEPURAR) disponiveis.slice(0, 3).forEach((d) => console.log(`   · ${JSON.stringify({ edicao: d.edicao, url: d.url, pagina: d.pagina })}`));
  const primeiraVez = est.vistos.length === 0 && !est.ultimo;
  // Só edições mais novas que a última já vista: a lista vem da mais recente para a mais antiga,
  // e a busca para na primeira edição já vista ou que já tem texto no site. Não volta ao passado.
  const jaTemTexto = (d) => d.edicao && existentes.some((x) => x.tribunal === d.tribunal && x.edicao === String(d.edicao));
  let novas = [];
  for (const d of disponiveis) {
    if (est.vistos.includes(d.id) || jaTemTexto(d)) break;
    if (pedidos.some((p) => p.ed.id === d.id)) continue; // já entrou no lote numa tentativa anterior
    novas.push(d);
  }
  novas = novas.slice(0, primeiraVez ? 1 : MAX_POR_FONTE);
  console.log(`   ${disponiveis.length} edições na fonte, ${novas.length} para gerar${novas.length ? ': ' + novas.map((n) => n.edicao || n.id).join(', ') : ''}`);
  if (MODO !== 'gerar') return true;
  let ok = true;
  if (primeiraVez) est.vistos.push(...disponiveis.slice(1).map((d) => d.id)); // não volta ao passado
  for (const ed of novas.reverse()) {
    // Já existe texto desta edição (inclusive feito à mão, com outro nome de arquivo)? Não gera de novo.
    if (ed.edicao && existentes.some((x) => x.tribunal === ed.tribunal && x.edicao === String(ed.edicao))) {
      console.log(`   edição ${ed.edicao} já tem texto no site; pulando`);
      est.vistos.push(ed.id);
      continue;
    }
    try {
      const doc = await conteudo(await baixar(ed.url));
      const params = await montarPedido(sistema, ed, doc);
      pedidos.push({ custom_id: `i${pedidos.length}`, ed, fonte: nome, links: doc.links, params });
      est.vistos.push(ed.id);
      if (nome === 'stf') est.ultimo = Math.max(est.ultimo ?? 0, Number(ed.edicao));
    } catch (e) {
      console.log(`   falhou a edição ${ed.edicao || ed.id}: ${e.message}`);
      ok = false;
    }
  }
  est.vistos = est.vistos.slice(-60);
  return ok;
}

let pendentes = Object.entries(FONTES);
for (let rodada = 0; pendentes.length; rodada++) {
  const falharam = [];
  for (const [nome, buscar] of pendentes) if (!(await processarFonte(nome, buscar))) falharam.push([nome, buscar]);
  if (!falharam.length || rodada >= ESPERAS_MIN.length) { falhas += falharam.length; break; }
  console.log(`\n${falharam.map(([n]) => n.toUpperCase()).join(', ')} falharam; nova tentativa em ${ESPERAS_MIN[rodada]} minutos.`);
  await new Promise((ok) => setTimeout(ok, ESPERAS_MIN[rodada] * 60e3));
  pendentes = falharam;
}

if (pedidos.length) {
  // Se a Batch API recusar o lote, o lote "local" abaixo manda tudo pela chamada direta
  const lote = await client.messages.batches.create({
    requests: pedidos.map((p) => ({ custom_id: p.custom_id, params: { ...p.params, model: MODELO } })),
  }).catch((e) => { console.log(`\nA Batch API recusou o lote (${e.message}); usando a chamada direta.`); return { id: null }; });
  estado._lote = { id: lote.id, itens: Object.fromEntries(pedidos.map((p) => [p.custom_id, { ed: p.ed, fonte: p.fonte, links: p.links }])) };
  await salvarEstado();
  console.log(`\nLote ${lote.id} enviado com ${pedidos.length} informativo(s). Esperando até ${ESPERA_MIN} minutos…`);
  const limite = Date.now() + ESPERA_MIN * 60e3;
  while (!(await coletarLote()) && Date.now() < limite) await new Promise((ok) => setTimeout(ok, 60e3));
  if (estado._lote) console.log('O lote não terminou a tempo; a rodada de coleta das 8h grava os rascunhos.');
}

await salvarEstado();
console.log(`\nFim. ${falhas} falha(s).`);
