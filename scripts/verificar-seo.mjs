import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
const ler = p => readFileSync('dist/'+p,'utf8');
const site = 'https://quempauta.com.br';
const mapa = readdirSync('dist').filter(p=>/^sitemap-\d+\.xml$/.test(p)).map(ler).join('\n');
const urls = Array.from(mapa.matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1]);
assert(urls.length > 0);
assert.equal(urls.length,new Set(urls).size);
assert.match(ler('busca/index.html'), /noindex/);
assert(!urls.some(u=>/\/(busca|vista|videos|analises)\/|\/tribunal\/tse\//.test(u)));
const caminhos = new Set(urls.map(u=>new URL(u).pathname));
let comMencoes = 0;
for (const u of urls) {
  assert(u.startsWith(site+'/') && u.endsWith('/'),u);
  const html = ler(u.slice(site.length+1)+'index.html');
  if (u.includes('/glossario/') && html.includes('>Na pauta</h2>')) comMencoes++;
  assert(html.includes('rel="canonical" href="'+u+'"'),u+' canonical');
  assert(html.includes('property="og:url" content="'+u+'"'),u+' og:url');
  assert(!html.includes('content="noindex'),u);
  const dados = Array.from(html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs),m=>JSON.parse(m[1]));
  assert(dados.length>0,u);
  if (u!==site+'/') assert(dados.some(d=>d['@type']==='BreadcrumbList'),u);
  for (const [,href] of html.matchAll(/<a\s[^<>]*?href="([^"]+)"/gi)) {
    const destino = new URL(href,u);
    if (destino.origin===site && caminhos.has(destino.pathname+'/')) assert.fail(u+' → '+href);
  }
}
// noindex só enquanto a página não tem conteúdo; quando o conteúdo volta, ela volta ao índice e ao sitemap.
const noindex = html => /<meta name="robots" content="noindex/.test(html);
for (const t of readdirSync('dist/stare-decisis/tribunal')) {
  const html = ler(`stare-decisis/tribunal/${t}/index.html`);
  const temTexto = html.includes('class="qp-card"');
  assert.equal(noindex(html), !temTexto, `stare-decisis/tribunal/${t}: noindex só pode valer sem informativo publicado`);
  assert.equal(caminhos.has(`/stare-decisis/tribunal/${t}/`), temTexto, `stare-decisis/tribunal/${t}: sitemap`);
}
if (existsSync('dist/vista')) for (const v of readdirSync('dist/vista',{withFileTypes:true}).filter(e=>e.isDirectory())) {
  const html = ler(`vista/${v.name}/index.html`);
  const emBreve = html.includes('Pedido de vista · Em breve');
  assert.equal(noindex(html), emBreve, `vista/${v.name}: noindex só no aviso de "em breve"`);
  if (emBreve) assert(!html.includes('<video'), `vista/${v.name}: o aviso não exibe o vídeo`);
}
// Redirecionamentos: todo arquivo solto numa pasta com regra de variável tem regra própria antes dela.
const regras = ler('_redirects').trim().split('\n').map(l => l.split(' '));
const variaveis = regras.filter(([origem]) => origem.includes(':')).map(([origem]) => origem.replace(':pagina', ''));
for (const pasta of variaveis) for (const e of readdirSync('dist' + pasta, {withFileTypes:true}))
  if (!e.isDirectory() && e.name !== 'index.html') {
    const i = regras.findIndex(([origem]) => origem === pasta + e.name);
    assert(i >= 0 && i < regras.findIndex(([origem]) => origem === pasta + ':pagina'), `${pasta}${e.name} precisa de regra própria antes de ${pasta}:pagina`);
  }
assert.match(ler('glossario/ministerio/index.html'),/DefinedTerm/);
assert.match(ler('glossario/index.html'),/DefinedTermSet/);
assert.match(ler('autor/joao-pedro-carvalho-garcia-de-lima/index.html'),/ProfilePage/);
console.log('Verbetes com leituras relacionadas:',comMencoes);
console.log('Verificação concluída:',urls.length,'URLs');
