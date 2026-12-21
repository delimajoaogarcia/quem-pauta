# Relógio do Stare decisis no Cloudflare

> **Iura Novit Curia sem rodada automática desde 20/12/2026.** João baixa o DOU e envia os PDFs na
> conversa do projeto, e o rascunho é feito a partir deles. No painel do Worker, apague os gatilhos
> `0 13 * * MON-FRI` e `0 23 * * *` (Settings › Trigger Events). O `worker.js` atual ignora essas
> horas, caso os gatilhos fiquem. O texto abaixo é o histórico da instalação.
>
> Em 20/12/2026 o Worker foi renomeado de `iura-novit-curia-cron` para `stare-decisis-cron`
> (Settings › General › Name). Gatilhos e segredo continuam os mesmos.

O agendamento do GitHub Actions atrasa (em 15 e 16/12/2026, até 17 horas). Este Worker dispara a
rotina às 10h (segunda a sexta) e às 20h (todos os dias), horário de Brasília, pela API do GitHub.
Desde 17/12/2026 o workflow do Iura não tem mais agendamento no GitHub: só este Worker dispara
as rodadas. Se o INLABS ainda não tem a Seção 1 do dia, a rodada termina sem erro e a das 20h faz o
texto completo.

## Instalação (uma vez)

1. **Token do GitHub.** Em github.com › Settings › Developer settings › Personal access tokens ›
   Fine-grained tokens › Generate new token:
   - Repository access: *Only select repositories* › `quem-pauta`.
   - Permissions › Repository permissions › **Actions: Read and write** (o resto fica sem acesso).
   - Validade: até 1 ano. Anote a data para renovar.
2. **Worker.** No painel do Cloudflare: Workers & Pages › Create › Worker › nome
   `iura-novit-curia-cron` › Deploy. Depois, Edit code: apague o exemplo, cole o conteúdo de
   `worker.js` e clique em Deploy.
3. **Segredo.** No Worker: Settings › Variables and Secrets › Add › tipo *Secret*, nome
   `GITHUB_TOKEN`, valor = o token do passo 1.
4. **Horários.** No Worker: Settings › Trigger Events › Add › Cron Triggers. Crie dois:
   `0 13 * * MON-FRI` e `0 23 * * *`.
5. **Teste.** Em Settings › Trigger Events, use o botão de testar o cron (ou espere o próximo
   horário) e confira em github.com/delimajoaogarcia/quem-pauta/actions se apareceu uma rodada
   "Iura Novit Curia" disparada por workflow_dispatch.

Quem preferir linha de comando pode, nesta pasta, rodar `npx wrangler deploy` e
`npx wrangler secret put GITHUB_TOKEN`: o `wrangler.jsonc` já traz os dois horários.

## Stare decisis no mesmo Worker

O mesmo Worker e o mesmo token disparam o *Stare decisis* às 7h (gera), 8h (coleta o lote) e 12h
(reserva com o Opus), de segunda a sexta. É um só gatilho com três horas, porque o plano gratuito
do Cloudflare permite 5 gatilhos por conta. Para ligar:

1. No Worker: Edit code › apague tudo › cole o `worker.js` novo › Deploy.
2. Settings › Trigger Events › Add › Cron Triggers: `0 10,11,15 * * MON-FRI`.
3. O token não muda: a permissão "Actions: Read and write" no `quem-pauta` vale para todos os workflows.

Os agendamentos do próprio GitHub continuam no workflow como reserva. Uma rodada atrasada não
duplica nada: a rotina pula as edições já vistas ou que já têm texto.

## Aviso de DOU extra (Seção 1)

De hora em hora, das 11h40 às 23h40 (Brasília), todos os dias, o Worker dispara `dou-extra.yml`. A
rotina lê a lista de arquivos do dia no INLABS e abre uma issue quando há edição extra nova; o
GitHub manda o e-mail. Não baixa o DOU nem gera rascunho. Para ligar:

1. No Worker: Edit code › apague tudo › cole o `worker.js` novo › Deploy.
2. Settings › Trigger Events › Add › Cron Triggers: `40 0-2,14-23 * * *`.

Para desligar, basta apagar esse gatilho. O segredo `GITHUB_TOKEN` é o mesmo.

## Quando o token vencer

O GitHub avisa por e-mail. Gere outro igual ao do passo 1 e troque o segredo `GITHUB_TOKEN`
no Worker. Se o Worker falhar, o erro aparece em Workers › iura-novit-curia-cron › Logs.
