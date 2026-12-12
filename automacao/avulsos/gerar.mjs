// Distribuição de avulsos: faz pela API o que hoje se faz à mão no Playground do Console.
//
// Uso:  PODER=Legislativo node gerar.mjs                escolhe sozinho um tema do Poder (padrão: Executivo)
//       TEMA="MP 1.405" PODER=Executivo node gerar.mjs  tema dado (qualquer Poder)
//       MODO=verificar node gerar.mjs                   só mostra os candidatos e a mensagem; não chama a API
//
// Variáveis: TEMA, PODER (Executivo, Legislativo ou Judiciário), ANGULO, PAGINAS (links separados
// por espaço ou linha), MODELO (opus, sonnet-advisor ou fable), REVISAR (1 ou 0), ANTHROPIC_API_KEY.
//
// Etapas:
//  1. Pauta (só sem TEMA): junta os candidatos do Poder da rodada (Executivo: atos do DOU que a
//     Iura Novit Curia já gravou e manchetes do Planalto; Legislativo: agenda dos plenários do
//     Senado e do Congresso e notícias das agências da Câmara e do Senado; Judiciário: notícias
//     do STF, do STJ e do CNJ) e pede ao modelo um tema, com as páginas oficiais em HTML.
//  2. Redação: o mesmo Sistema do Playground (sistema.md), com busca e leitura limitadas a gov.br,
//     leg.br e jus.br, e a mensagem no modelo do Playground.
//  3. Revisão: segunda chamada, com o Fable 5.2 e sem ferramentas, com as seções 1 a 8 de regras-editoriais.md.
//     Ajusta título, destaques e resumo e marca o checklist. A conferência das fontes continua
//     com o revisor humano (ou com o Claude do projeto).
//     O texto linka a primeira ocorrência de cada termo que tem verbete no glossário do site
//     (lista no fim do Sistema); o script confere os links de glossário (ver ../glossario.mjs).
//  4. Grava src/content/analises/<slug>.md com "rascunho: true". Destaque 2, lacunas, checklist,
//     custo e a mensagem usada ficam num comentário no começo do texto (não aparece no site).

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { parse } from 'node-html-parser';
import {
  DOMINIOS, custo, somarUso, textoFinal, linksVistos, linksLidos, lerResposta, lerPauta,
  dominioOficial, checar, tirarLinksNaoVistos, slug, agoraBrasilia, frontmatter, palavras,
} from './lib.mjs';
import { carregarVerbetes, instrucaoGlossario, ajustarLinksGlossario, termosSemLink, semLinks } from '../glossario.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const PASTA_TEXTOS = path.join(RAIZ, 'src/content/analises');
const PASTA_IURA = path.join(RAIZ, 'src/content/iura');
const UA = 'Mozilla/5.0 (compatible; QuemPautaBot/1.0; +https://quempauta.com.br/sobre)';

const MODO = process.env.MODO || 'gerar';
const PODER = process.env.PODER || 'Executivo';
const REVISAR = (process.env.REVISAR ?? '1') !== '0';
const CONFIG = {
  opus: { modelo: 'claude-opus-5-5' },
  'sonnet-advisor': { modelo: 'claude-sonnet-5-5', advisor: 'claude-opus-5-5' },
  fable: { modelo: 'claude-fable-5-2' },
}[process.env.MODELO || 'opus'];
if (!CONFIG) throw new Error(`MODELO desconhecido: ${process.env.MODELO} (use opus, sonnet-advisor ou fable)`);
if (!['Executivo', 'Legislativo', 'Judiciário'].includes(PODER)) throw new Error(`PODER desconhecido: ${PODER}`);

const HOJE = agoraBrasilia().slice(0, 10);
const resumoDaRodada = []; // vai para o resumo do GitHub Actions
const log = (s) => { console.log(s); resumoDaRodada.push(s); };

// ---------- etapa 1: pauta ----------

const tirarAspas = (s) => s.trim().replace(/^["']|["']$/g, '');
// Campo de texto do frontmatter, inclusive no formato dobrado (">-" e linhas recuadas)
const campo = (md, nome) => {
  const m = new RegExp(`^${nome}:[ \\t]*(>-?|\\|-?)?[ \\t]*(.*)\\n((?:[ \\t]+.*\\n)*)`, 'm').exec(md);
  return m ? tirarAspas(`${m[2]} ${m[3]}`.replace(/\s+/g, ' ')) : null;
};

async function candidatosDoDou() {
  const ontem = new Date(Date.parse(`${HOJE}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const nomes = (await fs.readdir(PASTA_IURA).catch(() => [])).filter((n) => n.startsWith(HOJE) || n.startsWith(ontem)).sort();
  const linhas = [];
  for (const n of nomes) {
    const md = await fs.readFile(path.join(PASTA_IURA, n), 'utf8');
    const titulo = campo(md, 'titulo') ?? n;
    linhas.push(`Texto da Iura Novit Curia (${n}): ${titulo}`);
    for (const m of md.matchAll(/^\s+- nome: (.*)\n\s+url: (.*)$/gm)) linhas.push(`- ${tirarAspas(m[1])} | ${tirarAspas(m[2])}`);
    const tambem = md.split('## Também no DOU do dia')[1];
    if (tambem) linhas.push(...tambem.trim().split('\n').filter((l) => l.startsWith('- ')).slice(0, 25));
  }
  return linhas;
}

async function manchetes(urls) {
  const lista = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(String(r.status));
      let n = 0;
      for (const a of parse(await r.text()).querySelectorAll('a')) {
        const titulo = a.text.replace(/\s+/g, ' ').trim();
        const href = a.getAttribute('href');
        if (!href || titulo.length < 40 || lista.some((x) => x.titulo === titulo)) continue;
        lista.push({ titulo, url: new URL(href, url).href });
        if (++n >= 25) break;
      }
    } catch (e) { console.log(`   ${url} indisponível (${e.message})`); }
  }
  return lista.map((m) => `- ${m.titulo} | ${m.url}`);
}

// Agenda dos plenários do Senado e do Congresso (dados abertos do Senado), de hoje a três dias
async function agendaDoSenado() {
  const linhas = [];
  const tag = (xml, nome) => new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`).exec(xml)?.[1]?.replace(/\s+/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim() ?? '';
  for (let d = 0; d <= 3; d++) {
    const dia = new Date(Date.parse(`${HOJE}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
    try {
      const r = await fetch(`https://legis.senado.leg.br/dadosabertos/plenario/agenda/dia/${dia.replaceAll('-', '')}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(String(r.status));
      for (const sessao of (await r.text()).split('<Sessao>').slice(1)) {
        const tipo = tag(sessao, 'TipoSessao');
        const materias = sessao.split('<Materia>').slice(1);
        if (!materias.length || /especial|solene/i.test(tipo)) continue;
        linhas.push(`Sessão de ${dia} (${tag(sessao, 'Casa') === 'CN' ? 'Congresso Nacional' : 'Senado'}, ${tipo}, ${tag(sessao, 'SituacaoSessao')}, pauta confirmada: ${tag(sessao, 'PautaConfirmada')})`);
        for (const m of materias.slice(0, 20)) {
          linhas.push(`- ${tag(m, 'DescricaoIdentificacaoMateria')}: ${tag(m, 'Ementa').slice(0, 300)} | ${tag(m, 'Apreciacao')} | https://www25.senado.leg.br/web/atividade/materias/-/materia/${tag(m, 'CodigoMateria')}`);
        }
        if (materias.length > 20) linhas.push(`- (e mais ${materias.length - 20} itens)`);
      }
    } catch (e) { console.log(`   agenda do Senado de ${dia} indisponível (${e.message})`); }
  }
  return linhas;
}

// De onde vêm os candidatos de cada Poder. A pauta ainda pode buscar por conta própria.
const CANDIDATOS = {
  Executivo: async () => [
    ['Atos do DOU de hoje e de ontem (já resumidos na Iura Novit Curia)', await candidatosDoDou()],
    ['Manchetes recentes do Planalto', await manchetes(['https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/noticias'])],
  ],
  Legislativo: async () => [
    ['Agenda dos plenários do Senado e do Congresso, de hoje a três dias', await agendaDoSenado()],
    ['Notícias recentes da Agência Câmara e da Agência Senado', await manchetes(['https://www.camara.leg.br/noticias/ultimas', 'https://www12.senado.leg.br/noticias/ultimas'])],
  ],
  'Judiciário': async () => [
    ['Notícias recentes do STF, do STJ e do CNJ', await manchetes(['https://noticias.stf.jus.br/', 'https://www.stj.jus.br/sites/portalp/Comunicacao/Ultimas-noticias', 'https://www.cnj.jus.br/noticias/'])],
  ],
};

async function textosAnteriores() {
  const nomes = (await fs.readdir(PASTA_TEXTOS).catch(() => [])).filter((n) => n.endsWith('.md'));
  const out = [];
  for (const n of nomes) {
    const md = await fs.readFile(path.join(PASTA_TEXTOS, n), 'utf8');
    const t = campo(md, 'titulo');
    const data = /^data:\s*'?([\d-]+)/m.exec(md)?.[1] ?? '';
    out.push(`- ${data} ${t ?? n}${campo(md, 'resumo') ? ` | Resumo: ${campo(md, 'resumo')}` : ''}`);
  }
  return out.sort().reverse().slice(0, 40);
}

// ---------- chamadas à API ----------

const client = MODO === 'gerar' ? new Anthropic() : null;
let usoTotal = 0;

function ferramentasWeb(buscas, leituras) {
  return [
    { type: 'web_search_20260318', name: 'web_search', max_uses: buscas, allowed_domains: DOMINIOS, user_location: { type: 'approximate', country: 'BR', timezone: 'America/Sao_Paulo' } },
    ...(leituras ? [{ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: leituras, max_content_tokens: 30000, allowed_domains: DOMINIOS }] : []),
  ];
}

// Uma conversa com ferramentas do servidor: retoma pause_turn e, se vier resposta vazia
// (o que aconteceu com o Fable no Console depois de ler páginas), pede a resposta uma vez.
async function conversar({ etapa, modelo, sistema, mensagem, ferramentas, esforco, marcador, advisor }) {
  const betas = ['server-side-fallback-2026-07-01'];
  if (advisor) betas.push('advisor-tool-2026-03-01');
  const tools = [...ferramentas];
  if (advisor) tools.push({ type: 'advisor_20260301', name: 'advisor', model: advisor, max_uses: 3, caching: { type: 'ephemeral', ttl: '5m' } });
  const messages = [{ role: 'user', content: mensagem }];
  const conteudo = [];
  let uso = null;
  let container;
  let pediuDeNovo = false;
  for (let volta = 0; volta < 8; volta++) {
    const params = {
      model: modelo,
      max_tokens: 32000,
      betas,
      fallbacks: 'default',
      system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: esforco },
      tools,
      messages,
      ...(container ? { container } : {}),
    };
    const r = await client.beta.messages.stream(params).finalMessage();
    uso = somarUso(uso, r.usage);
    conteudo.push(...r.content);
    if (r.container?.id) container = r.container.id;
    console.log(`   [${etapa}] volta ${volta + 1}: ${r.stop_reason}, entrada ${r.usage.input_tokens}, cache lido ${r.usage.cache_read_input_tokens ?? 0}, saída ${r.usage.output_tokens}`);
    if (r.stop_reason === 'refusal') throw new Error(`recusa do modelo na ${etapa} (${r.stop_details?.category ?? 'sem categoria'})`);
    if (r.stop_reason === 'max_tokens') throw new Error(`resposta da ${etapa} cortada por tamanho`);
    messages.push({ role: 'assistant', content: r.content });
    if (r.stop_reason === 'pause_turn') continue;
    if (textoFinal(conteudo, marcador)) break;
    if (pediuDeNovo) throw new Error(`a ${etapa} terminou sem resposta no formato pedido`);
    pediuDeNovo = true;
    console.log(`   [${etapa}] resposta vazia ou fora do formato; pedindo a resposta com o que já foi lido`);
    messages.push({ role: 'user', content: `Escreva agora a resposta completa no formato pedido, começando por "${marcador}", só com o que já leu. Não faça novas buscas nem leituras.` });
  }
  const bruto = textoFinal(conteudo, marcador);
  if (!bruto) throw new Error(`a ${etapa} não terminou depois de 8 voltas`);
  const dolares = custo(modelo, uso);
  usoTotal += dolares ?? 0;
  log(`- ${etapa}: ${modelo}${advisor ? ` com advisor ${advisor}` : ''}, ${uso.input_tokens + (uso.cache_read_input_tokens ?? 0) + (uso.cache_creation_input_tokens ?? 0)} tokens de entrada, ${uso.output_tokens} de saída, ${uso.server_tool_use.web_search_requests} buscas, ${uso.server_tool_use.web_fetch_requests} leituras, cerca de US$ ${dolares?.toFixed(2) ?? '?'}${advisor ? ' (sem contar o advisor)' : ''}`);
  return { bruto, conteudo };
}

// Se o modelo devolver resposta vazia ou JSON inválido, tenta de novo uma vez e depois passa ao Opus
async function chamarJson({ etapa, modelo, sistema, mensagem, esquema, esforco }) {
  let ultimoErro;
  for (const [i, m] of [modelo, modelo, 'claude-opus-5-5'].entries()) {
    if (i > 0) log(`- ${etapa}: nova tentativa com ${m} (${ultimoErro.message})`);
    const r = await client.beta.messages.stream({
      model: m,
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: esforco, format: { type: 'json_schema', schema: esquema } },
      messages: [{ role: 'user', content: mensagem }],
    }).finalMessage();
    if (r.stop_reason === 'refusal') throw new Error(`recusa do modelo na ${etapa}`);
    if (r.stop_reason === 'max_tokens') throw new Error(`resposta da ${etapa} cortada por tamanho`);
    const dolares = custo(r.model, r.usage) ?? custo(m, r.usage);
    usoTotal += dolares ?? 0;
    log(`- ${etapa}: ${r.model}, ${r.usage.input_tokens + (r.usage.cache_read_input_tokens ?? 0)} tokens de entrada, ${r.usage.output_tokens} de saída, cerca de US$ ${dolares?.toFixed(2) ?? '?'}`);
    const bloco = r.content.find((b) => b.type === 'text');
    if (!bloco?.text?.trim()) { ultimoErro = new Error('resposta vazia'); continue; }
    try { return JSON.parse(bloco.text); } catch { ultimoErro = new Error('JSON inválido na resposta'); }
  }
  throw ultimoErro;
}

// ---------- rodada ----------

let tema = (process.env.TEMA ?? '').trim();
let angulo = (process.env.ANGULO ?? '').trim();
let paginas = (process.env.PAGINAS ?? '').split(/\s+/).filter(Boolean);
let motivo = '';

log(`## Distribuição de avulsos, ${HOJE}`);
if (!tema) {
  const [blocos, anteriores] = await Promise.all([CANDIDATOS[PODER](), textosAnteriores()]);
  const mensagemPauta = [
    `Hoje é ${HOJE}. O Poder desta rodada é o ${PODER}.`,
    ...blocos.map(([titulo, linhas]) => `\n${titulo}:\n${linhas.length ? linhas.join('\n') : 'indisponível nesta rodada; use a busca'}`),
    `\nTextos já publicados ou em rascunho na Distribuição de avulsos (não repetir):\n${anteriores.join('\n') || 'nenhum'}`,
  ].join('\n');
  if (MODO !== 'gerar') {
    console.log(`\n--- mensagem da pauta ---\n${mensagemPauta}\n`);
    process.exit(0);
  }
  console.log('Pauta…');
  const { bruto, conteudo } = await conversar({
    etapa: 'pauta', modelo: 'claude-opus-5-5', sistema: await fs.readFile(path.join(AQUI, 'pauta.md'), 'utf8'),
    mensagem: mensagemPauta, ferramentas: ferramentasWeb(4, 2), esforco: 'medium', marcador: 'TEMA:',
  });
  const p = lerPauta(bruto);
  if (p.nenhum) { log(`A pauta não achou tema do ${PODER} hoje: ${p.motivo || bruto}`); await resumir(); process.exit(0); }
  const vistos = new Set([...linksVistos(conteudo), ...(mensagemPauta.match(/https?:\/\/[^\s)]+/g) ?? [])]);
  tema = p.tema.replace(/[.\s]+$/, ''); angulo = p.angulo.replace(/[.\s]+$/, ''); motivo = p.motivo;
  paginas = p.paginas.filter((u) => dominioOficial(u) && !/\.pdf($|\?)/i.test(u) && vistos.has(u)).slice(0, 4);
  log(`- tema escolhido: ${tema}\n- ângulo: ${angulo}\n- motivo: ${motivo}`);
}

const mensagem = `Tema: ${tema}. Poder: ${PODER}.${angulo ? ` Ângulo: ${angulo}.` : ''}${paginas.length ? ` Leia só estas páginas, sem abrir PDFs: ${paginas.join(' ')}.` : ' Ache as páginas oficiais em HTML pela busca, sem abrir PDFs.'} Se a data, o relator ou o autor não estiverem confirmados em fonte oficial, diga isso.${CONFIG.advisor ? ' Consulte o advisor uma vez depois de ler as páginas e antes de redigir, e outra vez antes de entregar a resposta.' : ''}`;
log(`- mensagem: ${mensagem}`);
if (MODO !== 'gerar') process.exit(0);

console.log('Redação…');
const verbetes = await carregarVerbetes(RAIZ);
const sistema = (await fs.readFile(path.join(AQUI, 'sistema.md'), 'utf8')) + instrucaoGlossario(verbetes);
const { bruto, conteudo } = await conversar({
  etapa: 'redação', modelo: CONFIG.modelo, advisor: CONFIG.advisor, sistema, mensagem,
  ferramentas: ferramentasWeb(4, 8), esforco: 'high', marcador: 'TÍTULO:',
});
let r = lerResposta(bruto);
const vistos = new Set([...linksVistos(conteudo), ...paginas]);
const lidos = linksLidos(conteudo);
let avisos = checar(r);

let revisao = null;
if (REVISAR) {
  console.log('Revisão…');
  const regras = await fs.readFile(path.join(AQUI, 'regras-editoriais.md'), 'utf8');
  const sistemaRevisao = `Você revisa rascunhos da seção "Distribuição de avulsos" do "Quem pauta" com as regras editoriais abaixo. Corrija só o que as regras pedem: forma, título, destaques, resumo, ordem e nome das seções, atribuições, ressalvas, causas presumidas, tamanho. Não acrescente fato, número, nome, data ou link que não esteja no rascunho: você não tem acesso às fontes. Quando uma regra exigir conferência na fonte, marque o item do checklist como não conferido e diga o que conferir. Mantenha o Markdown, os links (inclusive os links para o glossário do site, em quempauta.com.br/glossario/) e os subtítulos em ##. Título, destaques e resumo não levam link.\n\n${regras}`;
  revisao = await chamarJson({
    etapa: 'revisão', modelo: 'claude-fable-5-2', sistema: sistemaRevisao, esforco: 'high',
    mensagem: `Mensagem que gerou o rascunho:\n${mensagem}\n\nPáginas que o rascunho leu de fato:\n${[...lidos].join('\n') || 'nenhuma'}\n\nAvisos da checagem mecânica:\n${avisos.map((a) => `- ${a}`).join('\n') || 'nenhum'}\n\nRascunho:\n${bruto}`,
    esquema: {
      type: 'object', additionalProperties: false,
      required: ['titulo', 'destaque1', 'destaque2', 'resumo', 'editoria', 'texto', 'mudancas', 'checklist'],
      properties: {
        titulo: { type: 'string' }, destaque1: { type: 'string' }, destaque2: { type: 'string' },
        resumo: { type: 'string' }, editoria: { type: 'string', enum: ['Análise', 'Explica'] }, texto: { type: 'string' },
        mudancas: { type: 'array', items: { type: 'string' } },
        checklist: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['item', 'situacao', 'nota'], properties: { item: { type: 'string' }, situacao: { type: 'string', enum: ['passou', 'não passou', 'não conferido'] }, nota: { type: 'string' } } } },
      },
    },
  });
  r = { ...r, titulo: revisao.titulo, destaque1: revisao.destaque1, destaque2: revisao.destaque2, resumo: revisao.resumo, editoria: revisao.editoria, texto: revisao.texto };
  avisos = checar(r);
}

r = { ...r, titulo: semLinks(r.titulo), destaque1: semLinks(r.destaque1), destaque2: semLinks(r.destaque2), resumo: semLinks(r.resumo) };
const glossario = ajustarLinksGlossario(r.texto, verbetes);
for (const v of verbetes) vistos.add(v.url); // links de glossário já conferidos acima
const { texto, removidos } = tirarLinksNaoVistos(glossario.texto, vistos);
const semLink = termosSemLink(texto, verbetes);
if (removidos.length) avisos.push(`links tirados do texto por não terem aparecido na apuração: ${removidos.join(', ')}`);
// Fontes que o modelo listou sem abrir: o script abre cada uma (sem custo de API) para ver se a
// página existe. Isso confere o link, não o que o texto diz sobre a fonte.
const semBarra = (u) => u.replace(/#.*$/, '').replace(/\/$/, '');
const lidosNorm = new Set([...lidos].map(semBarra));
const naoLidas = r.fontes.filter((f) => !lidosNorm.has(semBarra(f.url)));
const conferidas = await Promise.all(naoLidas.map((f) => conferirLink(f.url)));
const existem = [];
const comProblema = [];
naoLidas.forEach((f, i) => {
  const c = conferidas[i];
  if (c.ok && lidosNorm.has(semBarra(c.final))) return; // redirecionou para uma página que o modelo leu
  if (c.ok) existem.push(`${f.url}${c.final !== f.url ? ` (redireciona para ${c.final})` : ''}${c.titulo ? ` [título da página: ${c.titulo}]` : ''}`);
  else comProblema.push(`${f.url} (${c.motivo})`);
});
if (comProblema.length) avisos.push(`fontes que o modelo não leu e que o script não conseguiu abrir (conferir se o link existe):\n${comProblema.map((x) => `    · ${x}`).join('\n')}`);
if (existem.length) avisos.push(`fontes que o modelo listou sem ler; a página existe, mas o conteúdo não foi conferido:\n${existem.map((x) => `    · ${x}`).join('\n')}`);

const comentario = [
  'GERADO PELA AUTOMAÇÃO (não aparece no site; apague este bloco ao publicar, se quiser)',
  `Modelo: ${CONFIG.modelo}${CONFIG.advisor ? ` com advisor ${CONFIG.advisor}` : ''}. Custo estimado da rodada: US$ ${usoTotal.toFixed(2)}.`,
  `Mensagem: ${mensagem}`,
  motivo ? `Por que este tema: ${motivo}` : '',
  `DESTAQUE 2 (alternativa): ${r.destaque2 || '(nenhum)'}`,
  `Palavras: ${palavras(texto)}`,
  '',
  'AVISOS DA CHECAGEM MECÂNICA:',
  ...(avisos.length ? avisos.map((a) => `- ${a}`) : ['- nenhum']),
  ...(revisao ? ['', 'MUDANÇAS DA REVISÃO AUTOMÁTICA:', ...(revisao.mudancas.length ? revisao.mudancas.map((m) => `- ${m}`) : ['- nenhuma']),
    '', 'CHECKLIST (seção 8 das regras):', ...revisao.checklist.map((c) => `- [${c.situacao}] ${c.item}${c.nota ? `: ${c.nota}` : ''}`)] : []),
  '',
  'GLOSSÁRIO:',
  `- verbetes linkados: ${glossario.linkados.join(', ') || 'nenhum'}`,
  ...(glossario.tirados.length ? [`- links de glossário tirados: ${glossario.tirados.join('; ')}`] : []),
  ...(semLink.length ? [`- termos com verbete que aparecem sem link (conferir se é o mesmo sentido): ${semLink.map((v) => v.termo).join(', ')}`] : []),
  '',
  'LACUNAS:',
  r.lacunas || '- nenhuma',
].join('\n').replace(/--/g, '–'); // "--" fecharia o comentário HTML antes da hora

let nome = slug(r.titulo);
for (let i = 2; await fs.stat(path.join(PASTA_TEXTOS, `${nome}.md`)).catch(() => null); i++) nome = `${slug(r.titulo)}-${i}`;
const md = `${frontmatter({
  titulo: r.titulo, destaque: r.destaque1, resumo: r.resumo, editoria: r.editoria, poder: PODER,
  data: agoraBrasilia(), fontes: r.fontes,
})}\n\n<!--\n${comentario}\n-->\n\n${texto.trim()}\n`;
await fs.mkdir(PASTA_TEXTOS, { recursive: true });
await fs.writeFile(path.join(PASTA_TEXTOS, `${nome}.md`), md);
log(`- gravado: src/content/analises/${nome}.md (rascunho)`);
log(`- título: ${r.titulo}`);
log(`- glossário: ${glossario.linkados.length} verbetes linkados${glossario.tirados.length ? `, ${glossario.tirados.length} links tirados` : ''}`);
log(`- custo estimado da rodada: US$ ${usoTotal.toFixed(2)}`);
if (avisos.length) log(`- avisos: ${avisos.join('; ')}`);
await resumir();

async function conferirLink(url) {
  try {
    const resp = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!resp.ok) return { ok: false, motivo: `status ${resp.status}` };
    const tipo = resp.headers.get('content-type') ?? '';
    if (!/html/i.test(tipo)) return { ok: true, final: resp.url, titulo: tipo.split(';')[0] };
    const html = new TextDecoder(/8859-1|latin1|1252/i.test(tipo) ? 'latin1' : 'utf-8').decode((await resp.arrayBuffer()).slice(0, 200000));
    const titulo = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 120) ?? '';
    if (/captcha|access denied|acesso negado|just a moment/i.test(`${titulo} ${html.slice(0, 3000)}`)) return { ok: false, motivo: 'a página pede verificação (captcha) ou bloqueia robôs' };
    return { ok: true, final: resp.url, titulo };
  } catch (e) {
    return { ok: false, motivo: e.name === 'TimeoutError' ? 'sem resposta em 20 segundos' : `falha de rede (${e.cause?.code ?? e.message})` };
  }
}

async function resumir() {
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, resumoDaRodada.join('\n') + '\n');
}
