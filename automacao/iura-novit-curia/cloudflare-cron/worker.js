// Relógio externo das rotinas do Stare decisis, do Iura Novit Curia e do aviso de DOU extra no GitHub Actions.
// O agendamento do próprio GitHub chega a atrasar mais de 15 horas. Este Worker do Cloudflare
// dispara cada rotina na hora certa, pela API do GitHub (workflow_dispatch).
//
// Iura Novit Curia: desligado em 20/12/2026 e religado por João em 21/12/2026, com duas rodadas (11h e
// 23h59). As horas antigas (13h e 23h UTC) são ignoradas aqui, caso os gatilhos ainda estejam no painel.
//
// Horários (o Cloudflare usa UTC; Brasília = UTC-3):
//   0 10,11,15 * * MON-FRI → Stare decisis: 7h (gera), 8h (coleta o lote) e 12h (reserva com o Opus).
//                       Um só gatilho com três horas, porque o plano gratuito tem 5 gatilhos por conta.
//   0 14 * * MON-FRI   → Iura Novit Curia, 11h: Seção 1 do dia (o INLABS publica a partir das 10h).
//   59 2 * * *         → Iura Novit Curia, 23h59, todos os dias: edições extras que saíram depois.
//   40 0-2,14-23 * * * → aviso de DOU extra da Seção 1: de hora em hora, das 11h40 às 23h40, todos os
//                       dias. Só lê a lista de arquivos do INLABS e avisa por e-mail; não gera rascunho.
//
// Segredo necessário no Worker: GITHUB_TOKEN (token fine-grained só deste repositório,
// com permissão "Actions: Read and write").

const REPO = 'delimajoaogarcia/quem-pauta';
// A rotina é escolhida pela hora (UTC) do disparo, e não pela grafia do gatilho no painel
const HORAS_STARE_DECISIS = [10, 11, 15]; // 7h, 8h e 12h em Brasília
const HORA_IURA_MANHA = 14;                // 11h em Brasília
const MINUTO_IURA_NOITE = 59;              // 23h59 em Brasília (2h59 UTC do dia seguinte)
const HORAS_IURA_DESLIGADAS = [13, 23];    // antigas rodadas do Iura (10h e 20h em Brasília)

const MINUTO_DOU_EXTRA = 40;               // só o aviso de DOU extra roda no minuto 40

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

// Iura Novit Curia: manda o dia do DOU já calculado em Brasília, porque a rodada das 23h59 só começa
// de fato depois da meia-noite.
async function dispararIura(env, quando, rodada) {
  const data = new Date(quando - 3 * 3600e3).toISOString().slice(0, 10);
  await chamarGitHub(env, 'iura-novit-curia.yml', { modo: 'gerar', data, rodada });
  console.log(`Iura Novit Curia disparado (${rodada}, DOU de ${data})`);
}

export default {
  async scheduled(evento, env) {
    const hora = new Date(evento.scheduledTime).getUTCHours();
    const minuto = new Date(evento.scheduledTime).getUTCMinutes();
    if (minuto === MINUTO_IURA_NOITE) return dispararIura(env, evento.scheduledTime, 'noite');
    if (minuto === MINUTO_DOU_EXTRA) {
      await chamarGitHub(env, 'dou-extra.yml', {});
      console.log('Aviso de DOU extra disparado');
      return;
    }
    if (hora === HORA_IURA_MANHA) return dispararIura(env, evento.scheduledTime, 'manha');
    if (HORAS_STARE_DECISIS.includes(hora)) {
      const agenda = await dispararStareDecisis(env, evento.scheduledTime);
      console.log(`Stare decisis disparado (agenda ${agenda})`);
      return;
    }
    if (HORAS_IURA_DESLIGADAS.includes(hora)) {
      console.log('Horário antigo do Iura Novit Curia; nada disparado.');
      return;
    }
    throw new Error(`Gatilho ${evento.cron} às ${hora}h UTC não corresponde a nenhuma rotina`);
  },
};
