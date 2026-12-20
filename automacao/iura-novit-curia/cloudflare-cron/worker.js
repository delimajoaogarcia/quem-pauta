// Relógio externo da rotina do Stare decisis no GitHub Actions.
// O agendamento do próprio GitHub chega a atrasar mais de 15 horas. Este Worker do Cloudflare
// dispara a rotina na hora certa, pela API do GitHub (workflow_dispatch).
//
// Iura Novit Curia: desde 20/12/2026 não há rodada automática. João baixa o DOU e envia os PDFs
// na conversa do projeto, e o rascunho é feito a partir deles. As horas antigas do Iura (13h e 23h
// UTC) são ignoradas aqui, caso os gatilhos ainda estejam no painel.
//
// Horários (o Cloudflare usa UTC; Brasília = UTC-3):
//   0 10,11,15 * * MON-FRI → Stare decisis: 7h (gera), 8h (coleta o lote) e 12h (reserva com o Opus).
//                       Um só gatilho com três horas, porque o plano gratuito tem 5 gatilhos por conta.
//
// Segredo necessário no Worker: GITHUB_TOKEN (token fine-grained só deste repositório,
// com permissão "Actions: Read and write").

const REPO = 'delimajoaogarcia/quem-pauta';
// A rotina é escolhida pela hora (UTC) do disparo, e não pela grafia do gatilho no painel
const HORAS_STARE_DECISIS = [10, 11, 15]; // 7h, 8h e 12h em Brasília
const HORAS_IURA_DESLIGADAS = [13, 23];    // antigas rodadas do Iura (10h e 20h em Brasília)

async function chamarGitHub(env, workflow, inputs) {
  const resp = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'quem-pauta-cron',
    },
    body: JSON.stringify({ ref: 'main', inputs }),
  });
  if (resp.status !== 204) throw new Error(`GitHub respondeu ${resp.status}: ${await resp.text()}`);
}

// Stare decisis: passa ao workflow o horário equivalente do agendamento do GitHub, para a rotina
// saber se gera (7h), só coleta o lote (8h) ou faz a reserva com o Opus (12h).
async function dispararStareDecisis(env, quando) {
  const hora = new Date(quando).getUTCHours();
  const agenda = `0 ${hora} * * 1-5`;
  await chamarGitHub(env, 'stare-decisis.yml', { modo: 'gerar', agenda });
  return agenda;
}

export default {
  async scheduled(evento, env) {
    const hora = new Date(evento.scheduledTime).getUTCHours();
    if (HORAS_STARE_DECISIS.includes(hora)) {
      const agenda = await dispararStareDecisis(env, evento.scheduledTime);
      console.log(`Stare decisis disparado (agenda ${agenda})`);
      return;
    }
    if (HORAS_IURA_DESLIGADAS.includes(hora)) {
      console.log('Iura Novit Curia sem rodada automática desde 20/12/2026; nada disparado.');
      return;
    }
    throw new Error(`Gatilho ${evento.cron} às ${hora}h UTC não corresponde a nenhuma rotina`);
  },
};
