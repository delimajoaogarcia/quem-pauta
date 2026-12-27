// Aplica o mesmo padrão aos links dos componentes e aos textos antigos do CMS.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const raiz = 'dist';
const site = 'https://quempauta.com.br';
const paginas = readdirSync(raiz, {recursive:true,encoding:'utf8'})
  .map(p => p.replaceAll('\\','/')).filter(p => /(^|\/)index\.html$/.test(p))
  .map(p => '/' + p.slice(0,-10));
const rotas = new Set(paginas);
const publicas = paginas.filter(p => !/^\/(?:videos|analises|vista|admin|pagefind)(?:\/|$)/.test(p));
const arquivos = readdirSync(raiz).filter(p => /^sitemap-\d+\.xml$/.test(p));
const mapa = arquivos
  .map(p => readFileSync(join(raiz,p),'utf8')).join('\n');
if (!mapa || !rotas.has('/')) throw Error('Sitemap ou página inicial ausente');
function destino(href) {
  const partes = href.match(/^(?:https?:\/\/(?:www\.)?quempauta\.com\.br)?(\/(?!\/)[^?#]*)(.*)$/i);
  if (!partes) return href;
  const [,path,sufixo] = partes;
  const rota = path.endsWith('/') ? path : path + '/';
  if (!rotas.has(rota)) return href;
  return (href.startsWith('/') ? '' : site) + rota + sufixo;
}
for (const url of Array.from(mapa.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1])) {
  if (!url.startsWith(site+'/') || !rotas.has(url.slice(site.length)) || /^\/(busca|vista|videos|analises)\//.test(url.slice(site.length)))
    throw Error('Verifique a URL no sitemap: '+url);
}
// O glossário saiu do site, mas os textos gravados antes disso trazem links para verbetes.
// O arquivo de cada texto fica como está; na página, o link para um verbete vira texto simples.
// Os mesmos destinos de automacao/glossario.mjs: caminho da raiz, endereço absoluto ou sem protocolo, com ou sem www.
const linkDeVerbete = /<a\s[^<>]*?href=(["'])(?:(?:https?:)?\/\/(?:www\.)?quempauta\.com\.br)?\/glossario(?:[\/?#][^"']*)?\1[^<>]*>([\s\S]*?)<\/a>/gi;
const artigos = new Map();
for (const rota of publicas) {
  const path = join(raiz,rota.slice(1),'index.html');
  const html = readFileSync(path,'utf8');
  const saida = html.replace(linkDeVerbete, '$2').replace(/(<a\s[^<>]*?\shref=|<a\s+href=)(["'])([^"']*)\2/gi,
    (_,prefixo,q,href) => prefixo+q+destino(href)+q);
  if (saida !== html) writeFileSync(path,saida);
  if (html.includes('application/ld+json')) {
    for (const [,json] of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)) {
      const dados = JSON.parse(json);
      if (dados['@type'] === 'NewsArticle' && dados.url === site + rota) {
        artigos.set(dados.url, dados);
      }
    }
  }
}
console.log('SEO:',publicas.length,'páginas normalizadas');


// Só usamos datas editoriais, nunca a hora da compilação como lastmod.
const agora = Date.now();
const noticias = new Map();
const secoes = /^\/(avulsos|notas-verbais|iura-novit-curia|stare-decisis)\//;
for (const arquivo of arquivos) {
  const caminho = join(raiz, arquivo);
  const xml = readFileSync(caminho, 'utf8');
  const atualizado = xml.replace(/<url>[\s\S]*?<\/url>/g, bloco => {
    const url = bloco.match(/<loc>([^<]+)<\/loc>/)?.[1];
    // Página marcada como noindex (ex.: órgão do Stare decisis ainda sem informativo) não vai para o sitemap.
    const html = url?.startsWith(site + '/') ? readFileSync(join(raiz, url.slice(site.length + 1), 'index.html'), 'utf8') : '';
    if (/<meta name="robots" content="noindex/.test(html)) return '';
    const artigo = artigos.get(url);
    if (!artigo) return bloco;

    const publicada = Date.parse(artigo.datePublished);
    const modificada = Date.parse(artigo.dateModified);
    if (!Number.isFinite(publicada) || publicada > agora) return bloco;
    if (agora - publicada < 48 * 60 * 60 * 1000 && secoes.test(new URL(url).pathname)) {
      noticias.set(url, artigo);
    }
    if (modificada < publicada || modificada > agora || !Number.isFinite(modificada)) return bloco;
    const data = '<lastmod>' + artigo.dateModified + '</lastmod>';
    return bloco.replace(/<lastmod>[^<]*<\/lastmod>/g, '').replace('</loc>', '</loc>' + data);
  });
  writeFileSync(caminho, atualizado);
}

function escapar(texto) {
  return texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const recentes = Array.from(noticias.values())
  .sort((a, b) => Date.parse(b.datePublished) - Date.parse(a.datePublished))
  .slice(0, 1000);
const entradas = recentes.map(artigo => `  <url>
    <loc>${escapar(artigo.url)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapar(artigo.publisher.name)}</news:name>
        <news:language>pt</news:language>
      </news:publication>
      <news:publication_date>${artigo.datePublished}</news:publication_date>
      <news:title>${escapar(artigo.headline)}</news:title>
    </news:news>
  </url>`).join('\n');
writeFileSync(join(raiz, 'sitemap-news.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${entradas}
</urlset>
`);

const robots = join(raiz, 'robots.txt');
const regras = readFileSync(robots, 'utf8').trimEnd();
const anuncio = 'Sitemap: ' + site + '/sitemap-news.xml';
if (!regras.includes(anuncio)) writeFileSync(robots, regras + '\n' + anuncio + '\n');
console.log('Notícias no sitemap:', recentes.length);

// Endereço sem a barra final → endereço canônico, com redirecionamento definitivo (301).
// Sem isto, o Cloudflare redireciona com 307 (temporário), e o Google trata as duas formas
// como páginas diferentes. Limites do Cloudflare: 2.000 regras fixas e 100 com variável.
// Para não esbarrar no limite de fixas, cada pasta que guarda páginas leva uma regra com variável
// (/avulsos/:pagina → /avulsos/:pagina/). Os arquivos soltos nessas pastas (como o rss.xml) vêm antes,
// numa regra fixa que os serve como estão; as páginas de primeiro nível (/sobre) têm regra fixa própria.
const LIMITE_FIXAS = 2000, LIMITE_VARIAVEIS = 100;
// Páginas que saíram do ar e têm sucessora clara (o Search Console as acusa como 404).
// O glossário saiu do site sem sucessora: os endereços dele respondem "página não encontrada" e não entram aqui.
const aposentadas = {};
for (const [antiga, nova] of Object.entries(aposentadas)) {
  if (rotas.has(antiga)) throw Error('Página aposentada voltou a existir; tire-a da lista: ' + antiga);
  if (!rotas.has(nova)) throw Error('Destino de redirecionamento inexistente: ' + nova);
}
// Seções que mudaram de endereço: o antigo leva ao novo com redirecionamento definitivo (301), que passa
// ao endereço novo o histórico do antigo. Uma página intermediária com "noindex" não faz isso, e o
// Search Console a lista em "Excluída pela tag noindex".
const renomeadas = { '/analises/': '/avulsos/', '/videos/': '/vista/' };
for (const [antiga, nova] of Object.entries(renomeadas)) {
  if (paginas.some(p => p.startsWith(antiga))) throw Error('O endereço antigo voltou a ter páginas; tire-o da lista: ' + antiga);
  if (!rotas.has(nova)) throw Error('Destino de redirecionamento inexistente: ' + nova);
}
const pastas = [...new Set(paginas.filter(p => p.split('/').length > 3).map(p => p.replace(/[^/]+\/$/, '')))].sort();
const soltos = pastas.flatMap(pasta => readdirSync(join(raiz, pasta.slice(1)), { withFileTypes: true })
  .filter(e => !e.isDirectory() && e.name !== 'index.html').map(e => pasta + e.name)).sort();
const fixas = [
  ...Object.entries({ ...aposentadas, ...renomeadas }).flatMap(([a, n]) => [`${a.slice(0, -1)} ${n} 301`, `${a} ${n} 301`]),
  ...paginas.filter(p => p.split('/').length === 3).sort().map(p => `${p.slice(0, -1)} ${p} 301`),
  ...soltos.map(arquivo => `${arquivo} ${arquivo} 200`),
];
const variaveis = [
  ...pastas.map(pasta => `${pasta}:pagina ${pasta}:pagina/ 301`),
  // Cada texto ou vídeo do endereço antigo, com e sem a barra final, vai direto ao endereço novo, num salto só.
  ...Object.entries(renomeadas).flatMap(([a, n]) => [`${a}:pagina ${n}:pagina/ 301`, `${a}:pagina/ ${n}:pagina/ 301`]),
];
// Aviso no registro da compilação (e anotação no GitHub Actions) a 75% e a 90% de cada limite.
for (const [nome, usadas, limite] of [['fixas', fixas.length, LIMITE_FIXAS], ['com variável', variaveis.length, LIMITE_VARIAVEIS]]) {
  const uso = usadas / limite;
  if (uso > 1) throw Error(`Redirecionamentos: ${usadas} regras ${nome}, acima do limite de ${limite} do Cloudflare`);
  if (uso >= 0.75) console.warn(`::warning::Redirecionamentos: ${usadas} regras ${nome} de ${limite} (${Math.round(uso * 100)}%)${uso >= 0.9 ? ' — perto do limite' : ''}`);
}
writeFileSync(join(raiz, '_redirects'), [...fixas, ...variaveis].join('\n') + '\n');
console.log('Redirecionamentos:', fixas.length, 'fixos de', LIMITE_FIXAS, '·', variaveis.length, 'com variável de', LIMITE_VARIAVEIS);
