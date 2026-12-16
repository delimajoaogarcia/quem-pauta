// Relógio externo das rotinas do GitHub Actions: Iura Novit Curia e Stare decisis.
// O agendamento do próprio GitHub chega a atrasar mais de 15 horas. Este Worker do Cloudflare
// dispara a rotina na hora certa, pela API do GitHub (workflow_dispatch), com a data do DOU.
//
// Horários (o Cloudflare usa UTC; Brasília = UTC-3):
//   0 13 * * MON-FRI  → 10h, segunda a sexta: texto do dia
//   0 23 * * *        → 20h, todos os dias: edição extra, se houver
//   0 10,11,15 * * MON-FRI → Stare decisis: 7h (gera), 8h (coleta o lote) e 12h (reserva com o Opus).
//                       Um só gatilho com três horas, porque o plano gratuito tem 5 gatilhos por conta.
//
// Segredo necessário no Worker: GITHUB_TOKEN (token fine-grained só deste repositório,
// com permissão "Actions: Read and write").

const REPO = 'delimajoaogarcia/quem-pauta';
const WORKFLOW = 'iura-novit-curia.yml';
const STARE_DECISIS = '0 10,11,15 * * MON-FRI';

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

async function disparar(env, quando) {
  // Data do DOU = dia em Brasília no horário agendado
  const data = new Date(quando - 3 * 3600e3).toISOString().slice(0, 10);
  const resp = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'iura-novit-curia-cron',
    },
    body: JSON.stringify({ ref: 'main', inputs: { modo: 'gerar', data } }),
  });
  if (resp.status !== 204) {
    // Erro aparece nos logs do Worker (Observability) e marca a execução como falha
    throw new Error(`GitHub respondeu ${resp.status}: ${await resp.text()}`);
  }
  return data;
}

export default {
  async scheduled(evento, env) {
    if (evento.cron === STARE_DECISIS) {
      const agenda = await dispararStareDecisis(env, evento.scheduledTime);
      console.log(`Stare decisis disparado (agenda ${agenda})`);
      return;
    }
    const data = await disparar(env, evento.scheduledTime);
    console.log(`Rotina do Iura disparada para o DOU de ${data}`);
  },
};
