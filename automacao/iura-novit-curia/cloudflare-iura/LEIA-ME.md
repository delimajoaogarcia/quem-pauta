# Relógio do Iura Novit Curia no Cloudflare

Worker próprio (`iura-novit-curia-cron`), pedido por João em 21/12/2026. O `stare-decisis-cron`
(pasta `../cloudflare-cron`) não muda.

| Horário (Brasília) | O que faz |
|---|---|
| 8h e 11h | Rascunho da Seção 1 do dia. Se o INLABS ainda não a tem, ou se o texto do dia já existe, não grava nada |
| 19h | Rascunho das extras que não estão no texto do dia. Se o texto do dia ainda não existe, faz o do dia |
| 23h50 | Rascunho das extras que saíram depois (`-dou-extra-2.md`, se já houver um) |
| 11h40 às 23h40, de hora em hora | Aviso de extra por e-mail (`dou-extra.yml`). Com extra nova, dispara o Iura na hora, e o rascunho sai em minutos; as rodadas das 19h e 23h50 ficam de reserva. Também dispara o Iura se a Seção 1 do dia já estiver no INLABS sem ter sido lida |

## Instalação (uma vez)

1. **Worker:** Workers & Pages › Create › Worker › nome `iura-novit-curia-cron` › Deploy. Em Edit code,
   apague o exemplo, cole o `worker.js` desta pasta e clique em Deploy.
2. **Token do GitHub:** fine-grained, só o repositório `quem-pauta`, permissão *Actions: Read and
   write*. No Worker: Settings › Variables and Secrets › Add › *Secret* `GITHUB_TOKEN`.
3. **Horários:** Settings › Trigger Events › Add › Cron Triggers: `0 11,14,22 * * *`, `50 2 * * *` e
   `40 0-2,14-23 * * *`. O plano gratuito permite 5 gatilhos por conta (o Stare decisis usa 1).
4. **Chave da API:** crie no Console da Anthropic uma chave só do Iura e grave-a no GitHub (Settings ›
   Secrets and variables › Actions) como `ANTHROPIC_API_KEY_IURA`. Sem ela, a rotina usa a chave geral.
