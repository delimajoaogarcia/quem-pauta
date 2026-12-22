// Aviso de edição extra da Seção 1 do DOU. Lê só a LISTA de arquivos do dia no INLABS (Imprensa
// Nacional) e, se houver edição extra ainda não avisada, abre uma issue que menciona João: o GitHub
// manda o e-mail. Em seguida, dispara o Iura Novit Curia para escrever o rascunho dessa edição, e ele
// responde na mesma issue. Esta rotina não baixa o DOU nem usa IA.
//
// Edição normal: se a Seção 1 já está no INLABS e ainda não foi lida, também dispara o Iura, sem e-mail.
// Cobre o dia em que o INLABS atrasa e as rodadas das 8h e 11h não acham nada.
//
// O que já foi avisado fica no título das issues, então rodar de novo não repete aviso.
// Uso: node avisar.mjs            confere ontem e hoje (horário de Brasília)
//      DATA=2026-12-19 node avisar.mjs   confere só esse dia
// Precisa de INLABS_EMAIL, INLABS_SENHA, GITHUB_TOKEN (issues e actions: write) e GITHUB_REPOSITORY.

import fs from 'node:fs';

const { INLABS_EMAIL, INLABS_SENHA, GITHUB_TOKEN, GITHUB_REPOSITORY, DATA } = process.env;
const AVISAR = 'delimajoaogarcia';
const UA = 'Mozilla/5.0 (compatible; quem-pauta)';
const INLABS = 'https://inlabs.in.gov.br';

const diaEmBrasilia = (diasAtras) => new Date(Date.now() - (3 + 24 * diasAtras) * 3600e3).toISOString().slice(0, 10);
const emBR = (data) => data.split('-').reverse().join('/');
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function entrar() {
  if (!INLABS_EMAIL || !INLABS_SENHA) throw new Error('faltam os segredos INLABS_EMAIL e INLABS_SENHA');
  const r = await fetch(`${INLABS}/logar.php`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA },
    body: new URLSearchParams({ email: INLABS_EMAIL, password: INLABS_SENHA }),
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });
  const cookies = r.headers.getSetCookie();
  const sessao = cookies.map((c) => /inlabs_session_cookie=([^;]+)/.exec(c)?.[1]).find(Boolean);
  if (!sessao) throw new Error(`login recusado pelo INLABS (status ${r.status})`);
  return sessao;
}

// Devolve as letras das extras da Seção 1 e se a edição normal já saiu. Dia sem DOU mostra a lista
// geral de pastas: nem uma coisa nem outra.
async function edicoesDoDia(sessao, data) {
  const r = await fetch(`${INLABS}/index.php?p=${data}`, {
    headers: { cookie: `inlabs_session_cookie=${sessao}`, 'user-agent': UA },
    signal: AbortSignal.timeout(30000),
  });
  const html = await r.text();
  // Sessão inválida cai em acessar.php com status 200; a lista de arquivos tem a coluna "Modificado"
  if (!r.ok || r.url.includes('acessar.php') || !html.includes('Modificado')) {
    throw new Error(`o INLABS não mostrou a lista de arquivos de ${emBR(data)} (status ${r.status})`);
  }
  const nome = new RegExp(`${data.replaceAll('-', '_')}_ASSINADO_do1_extra_([A-Z]+)\\.pdf`, 'gi');
  return {
    letras: [...new Set([...html.matchAll(nome)].map((m) => m[1].toUpperCase()))].sort(),
    normal: html.includes(`${data}-DO1.zip`), // o arquivo que o Iura lê
  };
}

async function lerInlabs(datas) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const sessao = await entrar();
      const dias = [];
      for (const data of datas) dias.push({ data, ...(await edicoesDoDia(sessao, data)) });
      return dias;
    } catch (erro) {
      if (tentativa === 3) throw erro;
      console.log(`Tentativa ${tentativa} falhou: ${erro.message}`);
      await espera(20000);
    }
  }
}

async function github(caminho, corpo) {
  const r = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/${caminho}`, {
    method: corpo ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quem-pauta' },
    body: corpo && JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}: ${await r.text()}`);
  const texto = await r.text(); // o disparo de workflow pode responder sem corpo
  return texto ? JSON.parse(texto) : null;
}

const avisar = (title, linhas) => github('issues', { title, body: `@${AVISAR}\n\n${linhas.join('\n')}`, assignees: [AVISAR] });

const datas = DATA ? [DATA] : [diaEmBrasilia(1), diaEmBrasilia(0)];
if (datas.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) throw new Error('DATA deve estar no formato AAAA-MM-DD');

// Só as issues abertas por esta rotina contam (o repositório é público)
const issues = await github('issues?state=all&creator=github-actions%5Bbot%5D&per_page=100');
const titulos = issues.map((i) => i.title);

let dias;
try {
  dias = await lerInlabs(datas);
} catch (erro) {
  // Um aviso de falha por dia, para que falha não se confunda com "não saiu nada"
  console.log(`::warning::${erro.message}`);
  const titulo = `Aviso de DOU extra: verificação falhou em ${emBR(diaEmBrasilia(0))}`;
  if (!titulos.includes(titulo)) {
    await avisar(titulo, [`Motivo: ${erro.message}.`, '', 'A próxima verificação tenta de novo. Enquanto isso, confira o DOU à mão.']);
  }
  process.exit(0);
}

const chamarIura = (inputs) => github('actions/workflows/iura-novit-curia.yml/dispatches', { ref: 'main', inputs: { modo: 'gerar', ...inputs } });
// O que o Iura já leu do dia. A edição normal também conta como lida se já há texto do dia, feito à mão
const raiz = (arquivo) => new URL(`../../${arquivo}`, import.meta.url);
const leituraDoIura = (data) => {
  const arquivo = raiz(`automacao/iura-novit-curia/lidos/${data}.json`);
  const lidos = fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8')) : {};
  return { normal: lidos.normal === true || fs.existsSync(raiz(`src/content/iura/${data}-dou.md`)), extras: lidos.extras ?? [] };
};

for (const { data, letras, normal } of dias) {
  const prefixo = `DOU extra de ${emBR(data)}, Seção 1: `;
  const avisadas = new Set(titulos.filter((t) => t.startsWith(prefixo)).flatMap((t) => t.slice(prefixo.length).split(', ')));
  const novas = letras.filter((l) => !avisadas.has(l));
  console.log(`${emBR(data)}: extras ${letras.join(', ') || 'nenhuma'}; novas ${novas.join(', ') || 'nenhuma'}`);
  let aviso;
  if (novas.length) {
    const [a, m, d] = data.split('-');
    const issue = await avisar(prefixo + novas.join(', '), [
      `Edição extra nova na Seção 1: **${novas.join(', ')}**. No dia, até agora: ${letras.join(', ')}.`,
      '',
      `- PDFs no INLABS (pede login): ${INLABS}/index.php?p=${data}`,
      `- Leitura no site do DOU: https://www.in.gov.br/leiturajornal?data=${d}-${m}-${a}&secao=do1e`,
      '',
      'O Iura Novit Curia vai ler a edição agora e responde aqui em alguns minutos.',
    ]);
    aviso = issue.number;
  }
  // Dispara o Iura enquanto houver algo na lista que ele não leu. Assim, edição que ainda não dava para
  // ler, ou rodada que falhou, é tentada de novo na hora seguinte, com resposta na mesma issue.
  const lido = leituraDoIura(data);
  const pendentes = letras.filter((l) => !lido.extras.includes(l));
  const normalPendente = normal && !lido.normal;
  if (!pendentes.length && !normalPendente) continue;
  aviso ??= issues.find((i) => i.title.startsWith(prefixo) && i.title.slice(prefixo.length).split(', ').some((l) => pendentes.includes(l)))?.number;
  await chamarIura({ data, rodada: 'aviso', extras: letras.join(', '), aviso: String(aviso ?? '') });
  console.log(`   Iura disparado (edição normal ${normalPendente ? 'pendente' : 'em dia'}; extras pendentes: ${pendentes.join(', ') || 'nenhuma'})`);
}
