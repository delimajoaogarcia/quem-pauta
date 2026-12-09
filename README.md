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
| Texto (Distribuído em avulso) | `src/content/analises/` | `titulo`, `destaque` (trecho com a linha de pauta), `resumo`, `editoria`, `data`, `fontes` |
| Vídeo | `src/content/videos/` | `titulo`, `dailymotion` (id do vídeo: em dailymotion.com/video/x9abcde é `x9abcde`), `duracao`, `data`, `resumo`, `capa` |

Use `rascunho: true` num texto para ele não aparecer no site. Copie um arquivo existente como modelo.

### Pelo painel (Pages CMS)

Em vez de editar os arquivos à mão, dá para usar o painel em [app.pagescms.org](https://app.pagescms.org), que funciona também no celular:

1. Entre com a conta do GitHub e autorize o Pages CMS a acessar o repositório `quem-pauta` (só na primeira vez).
2. Escolha **Distribuído em avulso** (ou **Pedido de vista**, para vídeos) e clique em **Add an entry**.
3. Preencha o formulário e clique em **Save**. O painel grava o arquivo Markdown na pasta certa e o site se atualiza sozinho.

O nome do arquivo vira o endereço da página (`/avulsos/nome-do-arquivo`) e é sugerido a partir do título. Imagens inseridas nos textos ficam em `public/imagens/`. Os campos do painel estão definidos em `.pages.yml`.

## Identidade

`public/quem-pauta.css` vem do kit de identidade (tokens de cor, fontes e componentes). Ajustes próprios do site ficam em `public/site.css`. Logos e símbolo em `public/marca/`.

## Hospedagem (Cloudflare Pages)

Build command `npm run build`, output `dist`. Domínio `quempauta.com.br` apontado pelo painel da Cloudflare.

Na tela nova do Cloudflare (Workers & Pages › Create application › From Git repository) o projeto vira um Worker com arquivos estáticos: build `npm run build`, deploy `npx wrangler deploy` (lê o `wrangler.jsonc`).
