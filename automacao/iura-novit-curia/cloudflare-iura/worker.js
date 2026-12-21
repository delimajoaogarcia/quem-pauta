// Relógio do Iura Novit Curia e do aviso de DOU extra no GitHub Actions (Worker próprio, separado do
// stare-decisis-cron). O agendamento do próprio GitHub chega a atrasar mais de 15 horas; este Worker
// dispara as rotinas na hora certa, pela API do GitHub (workflow_dispatch).
//
// Horários (o Cloudflare usa UTC; Brasília = UTC-3), todos os dias:
//   0 11,14,22 * * *   → Iura: 8h e 11h (Seção 1 do dia) e 19h (extras; ou o dia inteiro, se ainda faltar)
//   50 2 * * *         → Iura: 23h50 (extras que saíram depois das 19h)
//   40 0-2,14-23 * * * → aviso de extra por e-mail, de hora em hora, das 11h40 às 23h40
//
// Segredo necessário no Worker: GITHUB_TOKEN (token fine-grained só deste repositório, com permissão
// "Actions: Read and write").

const REPO = 'delimajoaogarcia/quem-pauta';
// A rotina é escolhida pelo horário (UTC) do disparo, e não pela grafia do gatilho no painel
const RODADAS_IURA = { '11:00': 'manha', '14:00': 'manha', '22:00': 'noite', '2:50': 'noite' };
const MINUTO_AVISO = 40;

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
  if (!resp.ok) throw new Error(`GitHub respondeu ${resp.status}: ${await resp.text()}`);
}

export default {
  async scheduled(evento, env) {
    const quando = new Date(evento.scheduledTime);
    const minuto = quando.getUTCMinutes();
    if (minuto === MINUTO_AVISO) {
      await chamarGitHub(env, 'dou-extra.yml', {});
      console.log('Aviso de DOU extra disparado');
      return;
    }
    const rodada = RODADAS_IURA[`${quando.getUTCHours()}:${String(minuto).padStart(2, '0')}`];
    if (!rodada) throw new Error(`Gatilho ${evento.cron} não corresponde a nenhuma rotina`);
    // O dia do DOU vai calculado em Brasília: a rodada das 23h50 pode começar depois da meia-noite
    const data = new Date(quando.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
    await chamarGitHub(env, 'iura-novit-curia.yml', { modo: 'gerar', data, rodada });
    console.log(`Iura Novit Curia disparado (${rodada}, DOU de ${data})`);
  },
};
