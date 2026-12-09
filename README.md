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
| Análise | `src/content/analises/` | `titulo`, `destaque` (trecho com a linha de pauta), `resumo`, `editoria`, `data`, `fontes` |
| Vídeo | `src/content/videos/` | `titulo`, `dailymotion` (id do vídeo: em dailymotion.com/video/x9abcde é `x9abcde`), `duracao`, `data`, `resumo`, `capa` |
| Resumo em PDF | `src/content/resumos/` | `titulo`, `pdf` (arquivo em `public/pdf/`), `paginas`, `data` |

Use `rascunho: true` numa análise para ela não aparecer no site. Copie um arquivo existente como modelo.

## Identidade

`public/quem-pauta.css` vem do kit de identidade (tokens de cor, fontes e componentes). Ajustes próprios do site ficam em `public/site.css`. Logos e símbolo em `public/marca/`.

## Hospedagem (Cloudflare Pages)

Build command `npm run build`, output `dist`. Domínio `quempauta.com.br` apontado pelo painel da Cloudflare.

Na tela nova do Cloudflare (Workers & Pages › Create application › From Git repository) o projeto vira um Worker com arquivos estáticos: build `npm run build`, deploy `npx wrangler deploy` (lê o `wrangler.jsonc`).
