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
const artigos = new Map();
for (const rota of publicas) {
  const path = join(raiz,rota.slice(1),'index.html');
  const html = readFileSync(path,'utf8');
  const saida = html.replace(/(<a\s[^<>]*?\shref=|<a\s+href=)(["'])([^"']*)\2/gi,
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
// como páginas diferentes. O glossário cabe numa regra só, porque a pasta dele só tem páginas;
// as demais seções guardam também o rss.xml, então cada página tem a sua regra.
// Limites do Cloudflare: 2.000 regras fixas e 100 com variável.
const soltos = readdirSync(join(raiz, 'glossario'), { withFileTypes: true })
  .filter(e => !e.isDirectory() && e.name !== 'index.html');
if (soltos.length) throw Error('Arquivo solto em dist/glossario/, a regra do glossário o redirecionaria: ' + soltos[0].name);
const fixas = paginas.filter(p => p !== '/' && !/^\/glossario\/[^/]+\/$/.test(p)).sort();
// Páginas que saíram do ar e têm sucessora clara (o Search Console as acusa como 404).
const aposentadas = {
  '/glossario/plebiscito-e-referendo/': '/glossario/plebiscito/', // verbete separado em 13/12/2026
};
for (const [antiga, nova] of Object.entries(aposentadas)) {
  if (rotas.has(antiga)) throw Error('Página aposentada voltou a existir; tire-a da lista: ' + antiga);
  if (!rotas.has(nova)) throw Error('Destino de redirecionamento inexistente: ' + nova);
}
const antigas = Object.entries(aposentadas).flatMap(([a, n]) => [`${a.slice(0, -1)} ${n} 301`, `${a} ${n} 301`]);
const vagas = 2000 - antigas.length;
if (fixas.length > vagas) console.warn('Redirecionamentos: só cabem 2.000 regras fixas; ficaram de fora', fixas.length - vagas);
writeFileSync(join(raiz, '_redirects'),
  [...antigas, ...fixas.slice(0, vagas).map(p => `${p.slice(0, -1)} ${p} 301`)].join('\n') +
  '\n/glossario/:termo /glossario/:termo/ 301\n');
console.log('Redirecionamentos 301:', antigas.length, 'de páginas aposentadas,', Math.min(fixas.length, vagas), 'fixos + glossário');
