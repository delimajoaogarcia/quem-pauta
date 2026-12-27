# Quem pauta: site

Site de [quempauta.com.br](https://quempauta.com.br), feito em [Astro](https://astro.build). Fluxos, Ritos e Crivos.

## Rodar no computador

```sh
npm install
npm run dev      # abre em http://localhost:4321
npm run build    # gera o site pronto em dist/
```

## Publicar conteúdo

Cada item é um arquivo Markdown. Ao salvar no GitHub, o site se atualiza sozinho.

| O quê | Pasta | Campos principais |
|---|---|---|
| Texto (Distribuição de avulsos) | `src/content/analises/` | `titulo`, `destaque` (trecho com a linha de pauta), `resumo`, `editoria`, `data`, `fontes` |
| Texto (Notas verbais) | `src/content/notas/` | os mesmos de avulsos, com `regiao` no lugar de `poder` |
| Vídeo | `src/content/videos/` | `titulo`, `arquivo` (o .mp4, até 25 MB, em `public/midia/`), `duracao`, `data`, `resumo`, `capa` |

Use `rascunho: true` num texto para ele não aparecer no site. Copie um arquivo existente como modelo.

### Pelo painel (Pages CMS)

Em vez de editar os arquivos à mão, dá para usar o painel em [app.pagescms.org](https://app.pagescms.org), que funciona também no celular:

1. Entre com a conta do GitHub e autorize o Pages CMS a acessar o repositório `quem-pauta` (só na primeira vez).
2. Escolha **Distribuição de avulsos** (ou **Pedido de vista**, para vídeos) e clique em **New entry**.
3. Preencha o formulário e clique em **Save**. O painel grava o arquivo Markdown na pasta certa e o site se atualiza sozinho.

O nome do arquivo vira o endereço da página (`/avulsos/nome-do-arquivo`) e é sugerido a partir do título. Imagens inseridas nos textos ficam em `public/imagens/`. Os campos do painel estão definidos em `.pages.yml`.

### Fluxo editorial da Distribuição de avulsos

1. **Rascunho no Claude Console (Playground).** Modelo `claude-opus-5-5`, com busca na web (máx. 8 usos) e obtenção de conteúdo (máx. 5 usos, 20.000 tokens por página), ambas restritas a domínios oficiais: `gov.br`, `leg.br`, `jus.br`, `mp.br`, `def.br`, `mil.br`. O prompt de sistema pede a resposta nos campos TÍTULO, DESTAQUE, RESUMO, EDITORIA, FONTES e TEXTO. Orçamento: até US$ 30 por mês para a seção (cerca de US$ 1 por texto).
2. **Acabamento com o Claude do projeto.** A resposta do Playground é colada na conversa. O Claude revisa o tom, confere se cada fonte existe e sustenta o que o texto afirma, ajusta título e destaque, e grava o arquivo em `src/content/analises/` com `rascunho: true`, direto no `main`. Ele só cria ou altera arquivos de texto dessa pasta.
3. **Revisão e publicação no painel.** O texto aparece em **Distribuição de avulsos** no Pages CMS. Depois de revisar, desmarque **Rascunho** e salve. O site se atualiza em cerca de um minuto.

Pequenas correções são mais baratas no painel do que numa nova rodada no Console.

### Glossário

O glossário saiu do site em dezembro de 2026. Os endereços `/glossario/...` devem responder "página não encontrada" (404 direto), sem redirecionamento para a capa nem para outro portal. Em 27/12/2026, quatro dos cinco endereços testados pelo workflow de SEO devolviam 404, e `/glossario/plebiscito-e-referendo/` ainda devolvia 301 para `/glossario/plebiscito/`. A origem desse desvio está em apuração; a exigência de 404 direto continua valendo.

Os textos novos explicam siglas, instituições e termos técnicos na primeira menção, dentro da própria matéria, e não levam link de definição. Os links que ficam são os documentais: as fontes oficiais que sustentam o texto, inclusive glossários oficiais externos quando foram de fato consultados.

Os textos gravados antes disso ainda trazem links para verbetes. O arquivo de cada texto fica como está; depois da compilação, `scripts/seo.mjs` transforma esses links em texto simples em todas as páginas, e `scripts/verificar-seo.mjs` confere que nenhuma página, entrada do sitemap ou redirecionamento aponta para o glossário.

Nas automações (avulsos, *Iura Novit Curia* e *Stare decisis*), `automacao/glossario.mjs` não lê pasta de verbetes nem oferece lista ao modelo, exista ou não a pasta `src/content/glossario/`. Ele só tira do rascunho a marcação de um link para o antigo glossário, conservando as palavras, e separa da lista de fontes a que apontar para lá. O comentário do rascunho só traz aviso quando houve retirada ou quando sobrou algo que o revisor precisa resolver antes de publicar (endereço solto ou frase que remete a um verbete). Testes: `node --test automacao/glossario.test.mjs` confere o filtro, e `node automacao/ensaio/ensaio.mjs` roda os três geradores do começo ao fim com respostas de IA inventadas, numa cópia temporária, sem chamar a API, sem acessar a internet e sem gravar nada no repositório.

## Identidade

`public/quem-pauta.css` vem do kit de identidade (tokens de cor, fontes e componentes). Ajustes próprios do site ficam em `public/site.css`. Logos e símbolo em `public/marca/`.

## Hospedagem (Cloudflare Pages)

Build command `npm run build`, output `dist`. Domínio `quempauta.com.br` apontado pelo painel da Cloudflare.

Na tela nova do Cloudflare (Workers & Pages › Create application › From Git repository) o projeto vira um Worker com arquivos estáticos: build `npm run build`, deploy `npx wrangler deploy` (lê o `wrangler.jsonc`).

## *Stare decisis* (automação)

Seção de informativos de jurisprudência do STF, STJ, TCU, CJF (TNU), CNJ e CNMP, em `src/content/decisis/`, com página em `/stare-decisis`. Os rascunhos são gerados sozinhos:

- `.github/workflows/stare-decisis.yml` roda de segunda a sexta às 7h (Brasília; às 8h, só coleta o lote da Batch API se ele ainda não tiver terminado) e também pela aba **Actions › Stare decisis › Run workflow** (modo `verificar` só lista o que encontraria, sem gastar nada).
- `automacao/stare-decisis/gerar.mjs` verifica cada fonte oficial, baixa as edições novas (HTML ou PDF), extrai o texto e chama a API da Anthropic num lote da Batch API, que custa metade (`claude-fable-5-2`, esforço médio, Sistema com cache; se a resposta vier vazia, tenta de novo e depois usa o `claude-opus-5-5`). Grava um arquivo por edição com `rascunho: true`. Links que não estão no documento oficial são removidos do texto.
- `automacao/stare-decisis/sistema.md` é o Sistema (regras de redação da seção). `estado.json` guarda as edições já vistas.
- A chave fica no secret `ANTHROPIC_API_KEY` do repositório (Settings › Secrets and variables › Actions), de um espaço de trabalho próprio no Console com limite de gasto.

Revisão: o rascunho aparece em **Stare decisis** no Pages CMS. Um comentário `LACUNAS` no topo do texto, quando houver, aponta o que o revisor deve conferir (não aparece no site). Revise, desmarque **Rascunho** e salve.

## *Iura Novit Curia* (automação)

Seção de atualização normativa, em `src/content/iura/`, com página em `/iura-novit-curia`. Um rascunho por dia útil com publicação relevante na Seção 1 do DOU:

- `.github/workflows/iura-novit-curia.yml` roda de segunda a sábado às 10h e às 20h (Brasília; no sábado, só há DOU se sair edição extra) e também pela aba **Actions › Iura Novit Curia › Run workflow** (dá para escolher o dia; o modo `verificar` só lista os atos que passaram no filtro, sem gastar nada).
- `automacao/iura-novit-curia/gerar.mjs` entra no INLABS da Imprensa Nacional (segredos `INLABS_EMAIL` e `INLABS_SENHA`), baixa o XML da Seção 1 (e da edição extra), filtra por espécie de ato sem IA, faz a triagem (`triagem.md`) e redige o texto (`sistema.md`) com o `claude-fable-5-2` (resposta vazia: nova tentativa e depois `claude-opus-5-5`). A lista "Também no DOU do dia" é montada pelo código, com número, ementa e link.

Revisão: igual ao *Stare decisis*, na coleção **Iura Novit Curia** do Pages CMS.

## Distribuição de avulsos (automação, protótipo)

Faz pela API o que hoje se faz à mão no Playground do Console. Grava um texto por rodada em `src/content/analises/` com `rascunho: true`; a revisão e a publicação continuam no Pages CMS.

- `.github/workflows/avulsos.yml` roda pela aba **Actions › Distribuição de avulsos › Run workflow**. Os rascunhos automáticos de segunda a sexta, às 11h, com um texto de cada Poder, saem de uma tarefa agendada do Claude, com o Fable, fora do Console; para voltar ao agendamento pelo GitHub, descomente as linhas de `schedule` no arquivo.
- Sem tema, escolhe sozinho um fato do dia para cada Poder e grava um texto de cada (ou só do Poder escolhido). Candidatos: no Executivo, os atos do DOU que a Iura Novit Curia já gravou e as manchetes do Planalto; no Legislativo, a agenda dos plenários do Senado e do Congresso e as notícias das agências da Câmara e do Senado; no Judiciário, as notícias do STF, do STJ e do CNJ. A pauta também busca por conta própria e não repete tema de texto anterior. Com tema, escreve sobre ele no Poder indicado.
- `automacao/avulsos/sistema.md` é o mesmo Sistema do Playground. A redação usa busca (até 4) e leitura de páginas (até 8, 30 mil tokens cada) só em `gov.br`, `leg.br` e `jus.br`.
- Uma segunda chamada, com o `claude-fable-5-2`, revisa o rascunho com `automacao/avulsos/regras-editoriais.md` (cópia das seções 1 a 8 das regras do projeto). Ela não abre fontes: a conferência dos fatos continua com o revisor. Se a resposta vier vazia, tenta de novo e depois usa o `claude-opus-5-5`.
- As fontes que o modelo listou sem abrir são abertas pelo script, que registra se a página existe. Isso confere o link, não o conteúdo.
- No começo do texto fica um comentário, que não aparece no site, com o destaque alternativo, as lacunas, o checklist, os avisos da checagem mecânica, a mensagem usada e o custo estimado.
- Modelos da redação: `opus` (Opus 5.5, padrão), `sonnet-advisor` (Sonnet 5.5 escrevendo, com o Opus 5.5 orientando pelo advisor tool, em beta) ou `fable` (Fable 5.2).
- Se o Sistema mudar no Playground, copie o novo texto para `automacao/avulsos/sistema.md`; se as regras mudarem, para `regras-editoriais.md`.
