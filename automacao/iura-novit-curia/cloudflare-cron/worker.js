// Iura Novit Curia: relógio externo para a rotina do GitHub Actions.
// O agendamento do próprio GitHub chega a atrasar mais de 15 horas. Este Worker do Cloudflare
// dispara a rotina na hora certa, pela API do GitHub (workflow_dispatch), com a data do DOU.
//
// Horários (o Cloudflare usa UTC; Brasília = UTC-3):
//   0 13 * * MON-FRI  → 10h, segunda a sexta: texto do dia
//   0 23 * * *        → 20h, todos os dias: edição extra, se houver
//
// Segredo necessário no Worker: GITHUB_TOKEN (token fine-grained só deste repositório,
// com permissão "Actions: Read and write").

const REPO = 'delimajoaogarcia/quem-pauta';
const WORKFLOW = 'iura-novit-curia.yml';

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
    const data = await disparar(env, evento.scheduledTime);
    console.log(`Rotina do Iura disparada para o DOU de ${data}`);
  },
};
