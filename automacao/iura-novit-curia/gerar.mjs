// Iura Novit Curia: lê a Seção 1 do DOU no INLABS (Imprensa Nacional) e grava um rascunho do dia.
//
// Uso:  node gerar.mjs                      DOU de hoje (horário de Brasília); se o texto do dia
//                                           já existe, só a edição extra (ver RODADA abaixo)
//       DATA=2026-12-10 node gerar.mjs      DOU de um dia específico (o INLABS guarda uns 4 meses)
//       MODO=imagem DATA=... node gerar.mjs  só acrescenta a foto aos rascunhos já gravados do dia
//                                           (uso manual, para foto documental pedida por João)
//       FOTO=1 node gerar.mjs               volta a buscar foto no fim da rodada (desligado por padrão)
//       MODO=verificar node gerar.mjs       só baixa, filtra e lista; não chama a API nem grava nada
//       MODO=triar node gerar.mjs           vai até a triagem com IA e mostra a escolha; não grava nada
//
// Precisa de INLABS_EMAIL e INLABS_SENHA (cadastro gratuito em inlabs.in.gov.br) e, no modo gerar,
// de ANTHROPIC_API_KEY.
//
// Etapas:
//  1. Filtro sem IA (filtro.mjs): o ato passa pela forma (tipo de ato) ou pelo conteúdo (tema). Só fica
//     de fora se reprovar nos dois, ou se for ato individual ou interno.
//  2. Triagem com IA (Fable 5.2): escolhe até 8 assuntos (atos irmãos contam como um só) e aponta os que
//     quase entraram, que vão para o comentário do rascunho.
//  3. Redação com IA (Fable 5.2) dos atos escolhidos. A lista "Também no DOU do dia" é montada pelo código,
//     com número, ementa e link do resto que passou pela etapa 1, até LIMITE_LISTA atos. O texto linka a primeira
//     ocorrência de cada termo que tem verbete no glossário do site (lista no fim do Sistema), e o
//     código confere esses links (ver ../glossario.mjs).

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { unzipSync, strFromU8 } from 'fflate';
import { parse } from 'node-html-parser';
import { filtrar, ORDEM } from './filtro.mjs';
import { carregarAcervo, atosDoAcervo, anotar } from './acervo.mjs';
import { carregarVerbetes, instrucaoGlossario, ajustarLinksGlossario, termosSemLink, semLinks, ehLinkDoGlossario } from '../glossario.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const PASTA_TEXTOS = path.join(RAIZ, 'src/content/iura');
const MODO = process.env.MODO ?? 'gerar';
// Dias (horário de Brasília) em que o Opus é excepcionalmente o modelo principal, a pedido de João
const DIAS_COM_OPUS = ['2026-12-15'];
const HOJE_BRASILIA = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
// Rodadas de reserva (12h e 22h), que só fazem texto quando a rodada principal falhou, usam o Opus
const RODADA_DE_RESERVA = ['0 15 * * 1-5', '0 1 * * *'].includes(process.env.AGENDA ?? '');
const MODELO = DIAS_COM_OPUS.includes(HOJE_BRASILIA) || RODADA_DE_RESERVA ? 'claude-opus-5-5' : 'claude-fable-5-2';
// Se o Fable devolver resposta vazia ou JSON inválido, tenta de novo uma vez e depois passa ao Opus
const MODELO_RESERVA = 'claude-opus-5-5';
const TENTATIVAS = [MODELO, MODELO, MODELO_RESERVA];
// A triagem decide o que entra no texto: vai com o mesmo modelo da redação
const MODELO_TRIAGEM = MODELO;
const TENTATIVAS_TRIAGEM = TENTATIVAS;
const UA = 'Mozilla/5.0 (compatible; QuemPautaBot/1.0; +https://quempauta.com.br/sobre)';
// A rodada das 20h (cron das 23h UTC) é sempre sobre o DOU daquele dia, mesmo que o GitHub
// atrase o disparo para depois da meia-noite.
function dataPadrao() {
  // Rodada agendada: o DOU é o do dia (em Brasília) do horário agendado, mesmo que o GitHub
  // atrase o disparo para depois da meia-noite.
  const m = /^(\d+) (\d+) /.exec(process.env.AGENDA ?? '');
  if (m) {
    const agendado = new Date();
    agendado.setUTCHours(Number(m[2]), Number(m[1]), 0, 0);
    if (agendado > new Date()) agendado.setUTCDate(agendado.getUTCDate() - 1);
    return new Date(agendado.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
  }
  return new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
}
const DATA = process.env.DATA || dataPadrao();
const [ANO, MES, DIA] = DATA.split('-');
const DATA_BR = `${DIA}/${MES}/${ANO}`;
const LEITURA_DO_DIA = `https://www.in.gov.br/leiturajornal?data=${DIA}-${MES}-${ANO}&secao=do1`;

// ---------- INLABS ----------
// Protocolo do script oficial da Imprensa Nacional (github.com/Imprensa-Nacional/inlabs):
// login em logar.php devolve o cookie inlabs_session_cookie; o zip do dia sai em
// index.php?p=AAAA-MM-DD&dl=AAAA-MM-DD-DO1.zip. 404 = sem edição (sábado sem extra, domingo, feriado).

async function entrarNoInlabs() {
  const { INLABS_EMAIL: email, INLABS_SENHA: senha } = process.env;
  if (!email || !senha) throw new Error('faltam INLABS_EMAIL e INLABS_SENHA');
  const r = await fetch('https://inlabs.in.gov.br/logar.php', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA },
    body: new URLSearchParams({ email, password: senha }),
    redirect: 'manual',
  });
  const cookies = r.headers.getSetCookie?.() ?? [r.headers.get('set-cookie') ?? ''];
  const sessao = cookies.map((c) => /inlabs_session_cookie=([^;]+)/.exec(c)?.[1]).find(Boolean);
  if (!sessao) {
    const destino = r.headers.get('location') || '(sem location)';
    const nomes = cookies.map((c) => c.split('=')[0]).join(', ') || '(nenhum)';
    const corpo = (await r.text()).replace(/\s+/g, ' ').slice(0, 300);
    throw new Error(`login no INLABS falhou (status ${r.status}, redireciona para ${destino}, cookies: ${nomes}, corpo: ${corpo}); confira e-mail e senha nos segredos`);
  }
  return sessao;
}

async function baixarSecao(sessao, secao) {
  const url = `https://inlabs.in.gov.br/index.php?p=${DATA}&dl=${DATA}-${secao}.zip`;
  const r = await fetch(url, { headers: { cookie: `inlabs_session_cookie=${sessao}`, origem: '736372697074', 'user-agent': UA } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${r.status} ao baixar ${secao}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  // Sem edição extra no dia, o INLABS devolve uma página HTML em vez de 404. No fim de semana
  // a Seção 1 normal não sai, e a resposta pode vir do mesmo jeito: também conta como sem edição.
  const fimDeSemana = [0, 6].includes(new Date(`${DATA}T12:00:00Z`).getUTCDay());
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b) && (secao === 'DO1E' || fimDeSemana)) return null;
  // Dia útil sem a Seção 1 no INLABS: o DOU ainda não foi carregado lá. Não é erro da rotina.
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) { console.log(`::warning::O DOU de ${DATA_BR} (Seção 1) ainda não está no INLABS; a próxima rodada tenta de novo.`); return null; }
  return unzipSync(bytes);
}

const atributo = (xml, nome) => new RegExp(`\\s${nome}="([^"]*)"`).exec(xml)?.[1] ?? '';
const elemento = (xml, nome) => {
  const m = new RegExp(`<${nome}>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${nome}>`).exec(xml);
  return m ? m[1].trim() : '';
};
const textoPlano = (html) => parse(html).structuredText.replace(/\n{3,}/g, '\n\n').trim();
const entidades = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function lerAtos(arquivos) {
  const atos = [];
  for (const [nome, bytes] of Object.entries(arquivos)) {
    if (!nome.toLowerCase().endsWith('.xml')) continue;
    const xml = strFromU8(bytes);
    const html = elemento(xml, 'Texto');
    const texto = textoPlano(html);
    const identifica = textoPlano(elemento(xml, 'Identifica')) || texto.split('\n')[0];
    // Ementa: campo próprio; senão o parágrafo marcado como ementa; senão a primeira linha que não repete o título
    const inicio = identifica.split(/,| DE /)[0].trim();
    const ementaPropria = textoPlano(elemento(xml, 'Ementa'))
      || textoPlano(parse(html).querySelector('p.ementa')?.innerHTML ?? '');
    const ementa = ementaPropria
      || texto.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith(inicio) && !/no uso d[aeo]s? (suas )?(atribui|compet)|com base n[oa]|resolve:?$/i.test(l))?.slice(0, 400) || '';
    atos.push({
      id: atributo(xml, 'idMateria') || atributo(xml, 'id') || nome,
      tipo: entidades(atributo(xml, 'artType')),
      orgao: entidades(atributo(xml, 'artCategory')),
      letra: /-([A-Z]+)$/.exec(atributo(xml, 'editionNumber'))?.[1] ?? '', // edição extra: "238-G" -> G
      pagina: atributo(xml, 'numberPage'),
      link: entidades(atributo(xml, 'pdfPage')) || LEITURA_DO_DIA,
      identifica, ementa, texto, semEmenta: !ementaPropria,
    });
  }
  return atos;
}

// ---------- destaque nos portais oficiais ----------
const PORTAIS = [
  'https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/noticias',
  'https://www.gov.br/pt-br/noticias',
];

async function manchetes() {
  const lista = [];
  for (const url of PORTAIS) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA } });
      if (!r.ok) throw new Error(String(r.status));
      const raiz = parse(await r.text());
      for (const a of raiz.querySelectorAll('a')) {
        const titulo = a.text.replace(/\s+/g, ' ').trim();
        const href = a.getAttribute('href');
        if (!href || titulo.length < 40 || lista.some((x) => x.titulo === titulo)) continue;
        lista.push({ titulo, url: new URL(href, url).href });
        if (lista.length >= 80) break;
      }
    } catch (e) { console.log(`   portal ${url} indisponível (${e.message})`); }
  }
  return lista;
}

// ---------- API ----------

async function chamar(client, sistema, texto, esquema, maxTokens, tentativas = TENTATIVAS) {
  let ultimoErro;
  for (const [i, modelo] of tentativas.entries()) {
    if (i > 0) console.log(`   nova tentativa com ${modelo} (${ultimoErro.message})`);
    // O Haiku não tem reserva automática por recusa no servidor: uma recusa passa à próxima tentativa
    const haiku = modelo.startsWith('claude-haiku');
    const resposta = await client.beta.messages.create({
      model: modelo,
      max_tokens: maxTokens,
      ...(haiku ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
      system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: esquema } },
      messages: [{ role: 'user', content: texto }],
    });
    if (resposta.stop_reason === 'refusal' && haiku && i < tentativas.length - 1) { ultimoErro = new Error('recusa do Haiku'); continue; }
    if (resposta.stop_reason === 'refusal') throw new Error(`recusa do modelo (${resposta.stop_details?.category ?? 'sem categoria'})`);
    if (resposta.stop_reason === 'max_tokens') throw new Error('resposta cortada por tamanho');
    const u = resposta.usage;
    console.log(`   ${resposta.model} · tokens: entrada ${u.input_tokens}, cache lido ${u.cache_read_input_tokens ?? 0}, saída ${u.output_tokens}`);
    const bloco = resposta.content.find((b) => b.type === 'text');
    if (!bloco?.text?.trim()) { ultimoErro = new Error('resposta vazia'); continue; }
    try { return JSON.parse(bloco.text); } catch { ultimoErro = new Error('JSON inválido na resposta'); }
  }
  throw ultimoErro;
}

const ESQUEMA_TRIAGEM = {
  type: 'object', additionalProperties: false, required: ['escolhidos', 'quase'],
  properties: {
    escolhidos: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['n', 'assunto', 'motivo'], properties: { n: { type: 'integer' }, assunto: { type: 'string' }, motivo: { type: 'string' } } },
    },
    quase: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['n', 'motivo'], properties: { n: { type: 'integer' }, motivo: { type: 'string' } } },
    },
  },
};
const ESQUEMA_TEXTO = {
  type: 'object', additionalProperties: false, required: ['titulo', 'resumo', 'texto', 'lacunas'],
  properties: { titulo: { type: 'string' }, resumo: { type: 'string' }, texto: { type: 'string' }, lacunas: { type: 'string' } },
};

// ---------- imagem de acervo público ----------
// Desde 18/12/2026 os rascunhos saem sem imagem: a gravura entra depois, na revisão. Esta busca de
// foto de licença aberta no Wikimedia Commons (de preferência Agência Brasil, Agência Senado, Câmara,
// Planalto, ministérios), com crédito e descrição, só roda com MODO=imagem ou FOTO=1.
const PASTA_IMAGENS = path.join(RAIZ, 'public/imagens/iura');
const LICENCA_ABERTA = /^(CC BY(-SA)? [\d.]+( br)?|CC0|Public domain|PD\b|Domínio público)/i;
// Preferência de João: Agência Brasil, Agência Senado e Agência Câmara; depois, outros acervos públicos
const AGENCIAS = /Ag[êe]ncia Brasil|\bABr\b|Ag[êe]ncia Senado|Senado Federal|Ag[êe]ncia C[âa]mara|C[âa]mara dos Deputados/i;
const ACERVO_PUBLICO = /Ag[êe]ncia Brasil|Ag[êe]ncia Senado|Senado Federal|C[âa]mara dos Deputados|Pal[áa]cio do Planalto|Planalto|Presid[êe]ncia da Rep[úu]blica|Minist[ée]rio|Governo|gov\.br|Banco Central|Ag[êe]ncia Nacional|STF|Supremo/i;
const ESQUEMA_BUSCA = {
  type: 'object', additionalProperties: false, required: ['buscas'],
  properties: { buscas: { type: 'array', items: { type: 'string' } } },
};
const SISTEMA_BUSCA = 'Você escolhe termos de busca no Wikimedia Commons para ilustrar um texto sobre atos normativos federais do Brasil. Devolva de 4 a 6 buscas curtas (2 a 5 palavras), da mais específica para a mais genérica, pensando em fotos de acervo público: prédios e sessões (Congresso Nacional, Palácio do Planalto, Esplanada dos Ministérios, sede do órgão), o setor regulado (usinas, linhas de transmissão, posto de combustível, escola, hospital) ou o tema do ato. Sem nomes de pessoas. Pode misturar português e inglês.';
const textoPlanoHtml = (h) => (h ? parse(String(h)).text.replace(/\s+/g, ' ').trim() : '');

async function buscarImagens(busca) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '25',
    gsrsearch: `${busca} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1600', iiextmetadatalanguage: 'pt' }).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`Commons ${r.status}`);
  const paginas = Object.values((await r.json()).query?.pages ?? {}).sort((a, b) => a.index - b.index);
  return paginas.map((p) => ({ titulo: p.title, ...p.imageinfo?.[0] })).filter((i) => {
    const lic = i.extmetadata?.LicenseShortName?.value ?? '';
    return /jpeg|png/.test(i.mime ?? '') && i.width >= 1200 && i.width >= i.height * 1.25
      && LICENCA_ABERTA.test(lic) && !/NC|ND/.test(lic) && i.thumburl;
  });
}

const autoria = (i) => `${i.extmetadata?.Artist?.value ?? ''} ${i.extmetadata?.Credit?.value ?? ''}`;
const ESQUEMA_ESCOLHA = {
  type: 'object', additionalProperties: false, required: ['n', 'descricao'],
  properties: { n: { type: 'integer' }, descricao: { type: 'string' } },
};
const SISTEMA_ESCOLHA = 'Você escolhe a foto que ilustra um texto sobre atos normativos federais do Brasil, entre candidatas do Wikimedia Commons (título, data e legenda de cada uma). Prefira fotos de lugares, prédios, objetos ou do setor tratado (usinas, linhas de transmissão, escolas, bandeiras, fachadas, plenários vazios ou vistos de longe). Evite close de pessoa identificável, sobretudo políticos, e fotos de um evento datado que o leitor possa confundir com o fato do texto. Se nenhuma servir, devolva n = -1. Em "descricao", escreva o texto alternativo da foto escolhida para leitores de tela: uma frase, até 150 caracteres, que descreve o que se vê, sem interpretar.';

async function ilustrar(arquivo) {
  try {
    const md = await fs.readFile(arquivo, 'utf8');
    if (/^imagem:/m.test(md)) { console.log(`   ${path.basename(arquivo)} já tem imagem.`); return; }
    const titulo = /^titulo: (.*)$/m.exec(md)?.[1] ?? '';
    const resumo = /^resumo: (.*)$/m.exec(md)?.[1] ?? '';
    console.log(`Imagem para ${path.basename(arquivo)}…`);
    const client = new Anthropic();
    const { buscas } = await chamar(client, SISTEMA_BUSCA, `Título: ${titulo}\nResumo: ${resumo}`, ESQUEMA_BUSCA, 1000);
    // Candidatas: primeiro as três agências (preferência de João), depois outros acervos públicos.
    // Se nenhuma servir ao tema, uma segunda rodada só com fotos genéricas de Brasília.
    const vistas = new Set();
    const juntar = async (termos) => {
      const agencias = [], acervos = [];
      for (const b of termos) {
        for (const q of [`${b} Agência Brasil`, `${b} Agência Senado`, `${b} Câmara dos Deputados`, b]) {
          const lista = await buscarImagens(q).catch((e) => { console.log(`   busca "${q}": ${e.message}`); return []; });
          for (const i of lista) {
            if (vistas.has(i.titulo)) continue; vistas.add(i.titulo);
            if (AGENCIAS.test(autoria(i))) agencias.push(i); else if (ACERVO_PUBLICO.test(autoria(i))) acervos.push(i);
          }
        }
        if (agencias.length >= 15) break;
      }
      return [...agencias, ...acervos].slice(0, 25);
    };
    const escolher = async (candidatas) => {
      if (!candidatas.length) return null;
      const lista = candidatas.map((c, n) => `[${n}] ${c.titulo} | data: ${textoPlanoHtml(c.extmetadata?.DateTimeOriginal?.value).slice(0, 20)} | autoria: ${textoPlanoHtml(autoria(c)).slice(0, 80)} | legenda: ${textoPlanoHtml(c.extmetadata?.ImageDescription?.value).slice(0, 300)}`).join('\n');
      const e = await chamar(client, SISTEMA_ESCOLHA, `Texto — Título: ${titulo}\nResumo: ${resumo}\n\nCandidatas (as primeiras são das agências preferidas: Agência Brasil, Agência Senado e Agência Câmara):\n${lista}`, ESQUEMA_ESCOLHA, 1500);
      return candidatas[e.n] ? { foto: candidatas[e.n], descricao: e.descricao } : null;
    };
    let escolha = await escolher(await juntar(buscas));
    if (!escolha) {
      console.log('   nenhuma candidata do tema serviu; tentando fotos genéricas de Brasília.');
      escolha = await escolher(await juntar(['Congresso Nacional fachada', 'Esplanada dos Ministérios', 'Palácio do Planalto', 'Praça dos Três Poderes']));
    }
    if (!escolha) { console.log('   nenhuma foto de acervo público serviu; o rascunho fica sem imagem.'); return; }
    const { foto } = escolha;
    console.log(`   escolhida: ${foto.titulo}`);
    const m = foto.extmetadata;
    const ext = /\.png$/i.test(foto.thumburl) ? 'png' : 'jpg';
    const nome = `${path.basename(arquivo, '.md')}.${ext}`;
    const resp = await fetch(foto.thumburl, { headers: { 'user-agent': UA } });
    if (!resp.ok) throw new Error(`download ${resp.status}`);
    await fs.mkdir(PASTA_IMAGENS, { recursive: true });
    await fs.writeFile(path.join(PASTA_IMAGENS, nome), new Uint8Array(await resp.arrayBuffer()));
    // "Agência Senado from Brasilia, Brazil" (importação do Flickr) vira "Agência Senado"
    const autor = (textoPlanoHtml(m.Artist?.value) || textoPlanoHtml(m.Credit?.value) || 'autor não identificado').replace(/\s+from\s+.*$/i, '');
    const credito = `Foto: ${autor} (${m.LicenseShortName.value}), via Wikimedia Commons`;
    const campos = [`imagem: ${JSON.stringify(`/imagens/iura/${nome}`)}`, `descricao_imagem: ${JSON.stringify(escolha.descricao.trim())}`, `credito_imagem: ${JSON.stringify(credito)}`];
    // depois do resumo inteiro, inclusive quando ele vem em bloco dobrado (resumo: >- e linhas recuadas)
    const novo = md.replace(/^(resumo:.*(?:\n[ \t]+.*)*)$/m, (l) => [l, ...campos].join('\n'));
    const aviso = `IMAGEM (para o revisor): ${foto.descriptionurl}. Conferir se a foto combina com o texto.\n\n`;
    await fs.writeFile(arquivo, novo.replace(/<!--\n/, `<!--\n${aviso}`));
    console.log(`   gravada public/imagens/iura/${nome}`);
  } catch (e) { console.log(`   imagem não gravada (${e.message}); o rascunho segue sem imagem.`); }
}

// ---------- rodada ----------

// Cada rodada automática (RODADA preenchida) lê o que ainda não foi lido no dia. A edição normal e as
// extras são controladas em separado, em lidos/AAAA-MM-DD.json, porque uma extra pode aparecer no
// INLABS antes da normal:
//   - edição normal lida nesta rodada -> AAAA-MM-DD-dou.md (com as extras ainda não lidas, se houver)
//   - só extras -> AAAA-MM-DD-dou-extra.md, depois -dou-extra-2.md etc.
// Sem RODADA (uso manual), o registro de lidos é ignorado e vale um texto do dia e um de extras.
// EXTRAS traz as letras que o aviso viu na lista do INLABS, para saber se alguma ainda não dá para ler.
const RODADA = process.env.RODADA ?? '';
const EXTRAS_ESPERADAS = (process.env.EXTRAS ?? '').split(',').map((l) => l.trim()).filter(Boolean);
const existentes = (await fs.readdir(PASTA_TEXTOS)).filter((n) => n.startsWith(`${DATA}-dou`) && n.endsWith('.md'));
const arquivoDia = path.join(PASTA_TEXTOS, `${DATA}-dou.md`);
const extrasGravadas = existentes.filter((n) => n.startsWith(`${DATA}-dou-extra`)).length;
const arquivoExtra = path.join(PASTA_TEXTOS, `${DATA}-dou-extra${extrasGravadas ? `-${extrasGravadas + 1}` : ''}.md`);
// MODO=imagem: só ilustra os rascunhos já gravados do dia (DATA), sem ler o DOU
if (MODO === 'imagem') {
  for (const n of existentes) await ilustrar(path.join(PASTA_TEXTOS, n));
  process.exit(0);
}

// Para a resposta na issue do aviso: resultado (rascunho, sem_ato ou indisponivel; vazio = falha), a edição
// lida e as extras esperadas que ainda não dá para ler, mesmo quando outra edição rendeu rascunho.
let faltam = [];
let edicaoLida = '';
let quaseTexto = ''; // títulos dos que quase entraram, para a resposta na issue quando não há rascunho
const informar = async (resultado) => {
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `resultado=${resultado}\nedicao=${edicaoLida}\nfaltam=${faltam.join(', ')}\nquase=${quaseTexto.replace(/\s+/g, ' ')}\n`);
};
const encerrar = async (resultado, mensagem) => { await informar(resultado); console.log(mensagem); process.exit(0); };

// Os atos lidos ficam fora do texto porque a revisão pode cortar ou reescrever o que a rotina listou
const arquivoLidos = path.join(AQUI, 'lidos', `${DATA}.json`);
const gravado = JSON.parse(await fs.readFile(arquivoLidos, 'utf8').catch(() => '{}'));
// Até 21/12/2026 o arquivo era só a lista de atos
const lidos = { normal: false, extras: [], atos: [], ...(Array.isArray(gravado) ? { atos: gravado } : gravado) };
const NORMAL_JA_LIDA = existentes.includes(`${DATA}-dou.md`) || (RODADA !== '' && lidos.normal);
if (NORMAL_JA_LIDA && !RODADA && extrasGravadas) await encerrar('sem_ato', `Já existem os rascunhos de ${DATA_BR} (dia e edição extra); nada a fazer.`);

const sessao = await entrarNoInlabs();
const lerSecao = async (secao) => {
  const arquivos = await baixarSecao(sessao, secao);
  return arquivos && lerAtos(arquivos).map((a) => ({ ...a, secao }));
};
const normal = NORMAL_JA_LIDA ? null : await lerSecao('DO1');
const extras = await lerSecao('DO1E'); // edição extra da Seção 1
const todos = [...(normal ?? []), ...(extras ?? [])];
// Aviso de mudança no acervo de legislação do Rescripsit (acervo.mjs): sem IA, e uma falha aqui não derruba o texto do dia
try {
  const achados = atosDoAcervo(todos, await carregarAcervo());
  for (const a of achados) console.log(`   acervo: ${a.identifica} | ${a.normas.map((n) => `${n.acao} ${n.norma}`).join('; ')}`);
  console.log(`Acervo de legislação: ${achados.length} ato(s) alteram ou revogam norma acompanhada.`);
  if (MODO === 'gerar') await anotar(achados, path.join(AQUI, 'lidos', 'acervo', `${DATA}.json`));
} catch (e) { console.log(`::warning::Aviso do acervo não gravado (${e.message}).`); }
const letrasLidas = [...new Set([...lidos.extras, ...(extras ?? []).map((a) => a.letra).filter(Boolean)])].sort();
faltam = EXTRAS_ESPERADAS.filter((l) => !letrasLidas.includes(l));
if (faltam.length) console.log(`::warning::Extra ${faltam.join(', ')} de ${DATA_BR} ainda não disponível para leitura no INLABS; a próxima rodada tenta de novo.`);
const marcarLidos = async () => {
  if (MODO !== 'gerar') return;
  const registro = { normal: NORMAL_JA_LIDA || lidos.normal || normal !== null, extras: letrasLidas, atos: [...new Set([...lidos.atos, ...todos.map((a) => a.id)])] };
  await fs.mkdir(path.dirname(arquivoLidos), { recursive: true });
  await fs.writeFile(arquivoLidos, `${JSON.stringify(registro)}\n`);
};

// Deixa de fora o que já foi lido em outra rodada ou já está num texto do dia, inclusive feito à mão
const igualar = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const textosDoDia = igualar((await Promise.all(existentes.map((n) => fs.readFile(path.join(PASTA_TEXTOS, n), 'utf8')))).join('\n'));
const atos = todos.filter((a) => {
  const nome = igualar(a.identifica);
  if (RODADA && lidos.atos.includes(a.id)) return false;
  return !(/\d/.test(nome) && nome.length > 15 && textosDoDia.includes(nome));
});
if (!atos.length) {
  if (todos.length) await marcarLidos();
  await encerrar(faltam.length ? 'indisponivel' : 'sem_ato', `Nada novo na Seção 1 em ${DATA_BR}.`);
}
const arquivoFinal = normal ? arquivoDia : arquivoExtra;
const letras = [...new Set(atos.map((a) => a.letra).filter(Boolean))].sort();
const nomeExtras = letras.length > 1 ? `edições extras ${letras.slice(0, -1).join(', ')} e ${letras.at(-1)}` : `edição extra${letras.length ? ` ${letras[0]}` : ''}`;
const temExtra = atos.some((a) => a.secao === 'DO1E');
const EDICAO = `DOU de ${DATA_BR}, Seção 1${normal ? (temExtra ? `, e ${nomeExtras}` : '') : `, ${nomeExtras}`}`;
edicaoLida = EDICAO;

const analisados = atos.map((a) => ({ ...a, ...filtrar(a) }));
const posicao = (a) => ORDEM.indexOf(a.especie);
const candidatos = analisados.filter((a) => a.entra).sort((a, b) => posicao(a) - posicao(b));
// Passou na forma ou no conteúdo, mas caiu na exclusão: o revisor vê a contagem de todos e o título dos
// que podem ter caído por engano (tema de direito público ou organização de um órgão regulador)
const rever = (a) => a.motivo === 'organização interna';
const excluidos = analisados.filter((a) => !a.entra && a.via);
const contagem = Object.entries(Object.groupBy(excluidos, (a) => a.motivo)).map(([m, l]) => `${m} (${l.length})`).join(', ');
const pelaForma = candidatos.filter((a) => a.via === 'forma').length;
console.log(`${EDICAO}: ${atos.length} atos, ${candidatos.length} passaram pelo filtro (${pelaForma} pela forma, ${candidatos.length - pelaForma} só pelo conteúdo); excluídos: ${contagem || 'nenhum'}.`);
const porEspecie = Object.groupBy(candidatos, (a) => a.especie);
for (const [e, l] of Object.entries(porEspecie)) console.log(`   ${e}: ${l.length}`);
if (!['gerar', 'triar'].includes(MODO)) {
  const tipos = Object.entries(Object.groupBy(atos, (a) => a.tipo)).map(([t, l]) => [t, l.length]).sort((x, y) => y[1] - x[1]);
  console.log(`   tipos no dia: ${tipos.map(([t, n]) => `${t} (${n})`).join(', ')}`);
  candidatos.forEach((a) => console.log(`   · [${a.especie}] ${a.identifica} | ${a.porque}${a.tema ? `, ${a.tema}` : ''} | ${a.ementa.slice(0, 160)}`));
  excluidos.forEach((a) => console.log(`   - excluído (${a.motivo}; passaria pela via ${a.via}): ${a.identifica} | ${a.ementa.slice(0, 120)}`));
  process.exit(0);
}
quaseTexto = excluidos.filter(rever).slice(0, 5).map((a) => a.identifica).join('; ');
if (!candidatos.length) { await marcarLidos(); await encerrar('sem_ato', 'Nenhum ato normativo no dia; nenhum rascunho gravado.'); }

const client = new Anthropic();
const triagem = await fs.readFile(path.join(AQUI, 'triagem.md'), 'utf8');
const verbetes = await carregarVerbetes(RAIZ);
const sistema = (await fs.readFile(path.join(AQUI, 'sistema.md'), 'utf8')) + instrucaoGlossario(verbetes);
const noticias = await manchetes();

// Etapa 2: triagem
console.log('Triagem…');
const listaTriagem = candidatos.map((a, i) => `[${i}] (${a.especie}) ${a.identifica} | Órgão: ${a.orgao} | Ementa: ${a.ementa}${a.trecho ? ` | Trecho dos dispositivos: ${a.trecho}` : ''}`).join('\n');
const manchetesTexto = noticias.length ? noticias.map((n) => `- ${n.titulo} | ${n.url}`).join('\n') : 'indisponíveis nesta rodada';
const { escolhidos, quase } = await chamar(client, triagem,
  `${EDICAO}. Atos que passaram pelo filtro:\n${listaTriagem}\n\nManchetes recentes nos portais oficiais do governo central:\n${manchetesTexto}`,
  ESQUEMA_TRIAGEM, 6000, TENTATIVAS_TRIAGEM);
const LIMITE_ASSUNTOS = 8;
const assuntos = [...new Set(escolhidos.filter((e) => candidatos[e.n]).map((e) => e.assunto.trim()))].slice(0, LIMITE_ASSUNTOS);
const vistos = new Set();
const selecionados = assuntos.flatMap((assunto) => escolhidos.filter((e) => candidatos[e.n] && e.assunto.trim() === assunto && !vistos.has(e.n) && vistos.add(e.n))
  .map((e) => ({ ...candidatos[e.n], assunto, motivo: e.motivo })));
const quaseEntraram = [
  ...quase.filter((e) => candidatos[e.n] && !vistos.has(e.n)).map((e) => ({ ...candidatos[e.n], motivo: e.motivo })),
  ...excluidos.filter(rever).map((a) => ({ ...a, motivo: `excluído: ${a.motivo}` })),
].slice(0, 12);
quaseTexto = quaseEntraram.slice(0, 5).map((a) => a.identifica.replace(/\s+/g, ' ')).join('; ');
if (MODO === 'triar') {
  selecionados.forEach((a) => console.log(`   ESCOLHIDO [${a.assunto}] ${a.identifica} | ${a.motivo}`));
  quaseEntraram.forEach((a) => console.log(`   QUASE ${a.identifica} | ${a.motivo}`));
  process.exit(0);
}
if (!selecionados.length) { await marcarLidos(); await encerrar('sem_ato', 'A triagem não achou ato de direito público relevante; nenhum rascunho gravado.'); }
console.log(`   escolhidos: ${selecionados.map((a) => a.identifica).join('; ')}`);

// Etapa 3: redação dos atos escolhidos
console.log('Redação…');
const LIMITE = 60000; // caracteres por ato (anexos longos ficam de fora)
const integra = selecionados.map((a, i) => `=== ATO ${i + 1} (${a.especie}) ===\nAssunto: ${a.assunto}\nIdentificação: ${a.identifica}\nÓrgão: ${a.orgao}\nLink oficial: ${a.link}\nMotivo da escolha: ${a.motivo}\n\n${a.texto.slice(0, LIMITE)}${a.texto.length > LIMITE ? '\n[texto cortado: o restante é anexo ou continuação]' : ''}`).join('\n\n');
const links = new Set([LEITURA_DO_DIA, ...selecionados.map((a) => a.link), ...noticias.map((n) => n.url)]);
const r = await chamar(client, sistema,
  `${EDICAO}. Leitura do dia: ${LEITURA_DO_DIA}\n\nLinks permitidos:\n${[...links].join('\n')}\n\nManchetes recentes nos portais oficiais:\n${manchetesTexto}\n\n${integra}`,
  ESQUEMA_TEXTO, 16000);

// Links de glossário conferidos (verbete existe, só o primeiro uso, fora de subtítulos);
// os demais links fora da lista permitida saem do texto (fica só o texto do link)
const glossario = ajustarLinksGlossario(r.texto, verbetes);
const texto = glossario.texto.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, t, u) => (links.has(u) || ehLinkDoGlossario(u) ? m : t));
const semLink = termosSemLink(texto, verbetes);
console.log(`   glossário: ${glossario.linkados.length} verbetes linkados${glossario.tirados.length ? `, ${glossario.tirados.length} links tirados` : ''}`);
const notaGlossario = [
  `GLOSSÁRIO: verbetes linkados: ${glossario.linkados.join(', ') || 'nenhum'}`,
  ...(glossario.tirados.length ? [`Links de glossário tirados: ${glossario.tirados.join('; ')}`] : []),
  ...(semLink.length ? [`Termos com verbete que aparecem sem link (conferir se é o mesmo sentido): ${semLink.map((v) => v.termo).join(', ')}`] : []),
].join('\n');
const umaLinha = (s) => s.replace(/\s+/g, ' ').replace(/-->/g, '—>').trim();
const notaQuase = [
  'QUASE ENTRARAM (para o revisor):',
  ...(quaseEntraram.length ? quaseEntraram.map((a) => `- ${umaLinha(a.identifica)} (${a.orgao.split('/').pop().trim()}): ${umaLinha(a.motivo)} ${a.link}`) : ['nenhum']),
  `Excluídos como atos individuais ou internos: ${contagem || 'nenhum'}.`,
].join('\n');

// "Também no DOU do dia": o resto do filtro, montado pelo código, na ordem das espécies
const LIMITE_LISTA = 15;
const restoTodo = candidatos.filter((a) => !selecionados.includes(a) && !selecionados.some((s) => s.id === a.id));
const resto = restoTodo.slice(0, LIMITE_LISTA);
const notaLista = restoTodo.length > resto.length
  ? `\nFora da lista "Também no DOU do dia", que vai até ${LIMITE_LISTA} atos: ${restoTodo.slice(LIMITE_LISTA).map((a) => umaLinha(a.identifica)).join('; ')}` : '';
const lista = resto.length
  ? `\n\n## Também no DOU do dia\n\n${resto.map((a) => `- [${a.identifica}](${a.link}) (${a.orgao.split('/').pop().trim()})${a.ementa ? `: ${a.ementa.replace(/\s+/g, ' ')}` : ''}`).join('\n')}`
  : '';

const yaml = (v) => JSON.stringify(v);
const fontes = [
  { nome: `Diário Oficial da União, Seção 1, ${DATA_BR}`, url: LEITURA_DO_DIA },
  ...selecionados.filter((a) => a.link !== LEITURA_DO_DIA).map((a) => ({ nome: a.identifica, url: a.link })),
];
const md = [
  '---',
  `titulo: ${yaml(semLinks(r.titulo))}`,
  `resumo: ${yaml(semLinks(r.resumo))}`,
  `edicao: ${yaml(EDICAO)}`,
  'especies:',
  ...[...new Set(selecionados.map((a) => a.especie))].map((e) => `  - ${yaml(e)}`),
  `data: ${new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)}`,
  'fontes:',
  ...fontes.map((f) => `  - nome: ${yaml(f.nome)}\n    url: ${yaml(f.url)}`),
  'rascunho: true',
  '---',
  '',
  `<!--\n${r.lacunas?.trim() ? `LACUNAS (para o revisor; não aparece no site):\n${r.lacunas.trim().replace(/-->/g, '—>')}\n\n` : ''}${notaQuase}${notaLista}\n\n${notaGlossario}\n-->\n`,
  texto.trim() + lista,
  '',
].join('\n');
await fs.mkdir(PASTA_TEXTOS, { recursive: true });
await fs.writeFile(arquivoFinal, md);
await marcarLidos();
await informar('rascunho');
console.log(`Gravado src/content/iura/${path.basename(arquivoFinal)}`);
if (process.env.FOTO === '1') await ilustrar(arquivoFinal); // rascunho sem imagem: a gravura entra na revisão
