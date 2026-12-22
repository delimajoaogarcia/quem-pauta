# Relógio do Iura Novit Curia no Cloudflare

Worker próprio (`iura-novit-curia-cron`), pedido por João em 21/12/2026. O `stare-decisis-cron`
(pasta `../cloudflare-cron`) não muda.

| Horário (Brasília) | O que faz |
|---|---|
| 8h, 11h, 19h e 23h50 | Lê o que ainda não foi lido no dia. Com a edição normal, grava `-dou.md`; só com extras, `-dou-extra.md` (depois `-dou-extra-2.md` etc.). Sem nada novo, não grava nem gasta API |
| 11h40 às 23h40, de hora em hora | Vê a lista do INLABS (`dou-extra.yml`). Extra nova: e-mail e rascunho na hora. Edição normal ainda não lida: rascunho na hora, sem e-mail. O que não deu para ler é tentado de novo na hora seguinte |

O registro do que já foi lido fica em `../lidos/AAAA-MM-DD.json`, com a edição normal e as extras em separado.

## Instalação (uma vez)

1. **Worker:** Workers & Pages › Create › Worker › nome `iura-novit-curia-cron` › Deploy. Em Edit code,
   apague o exemplo, cole o `worker.js` desta pasta e clique em Deploy.
2. **Token do GitHub:** fine-grained, só o repositório `quem-pauta`, permissão *Actions: Read and
   write*. No Worker: Settings › Variables and Secrets › Add › *Secret* `GITHUB_TOKEN`.
3. **Horários:** Settings › Trigger Events › Add › Cron Triggers: `0 11,14,22 * * *`, `50 2 * * *` e
   `40 0-2,14-23 * * *`. O plano gratuito permite 5 gatilhos por conta (o Stare decisis usa 1).
4. **Chave da API:** crie no Console da Anthropic uma chave só do Iura e grave-a no GitHub (Settings ›
   Secrets and variables › Actions) como `ANTHROPIC_API_KEY_IURA`. Sem ela, a rotina usa a chave geral.
