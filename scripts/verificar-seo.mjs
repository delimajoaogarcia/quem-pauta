import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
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
assert.match(ler('glossario/ministerio/index.html'),/DefinedTerm/);
assert.match(ler('glossario/index.html'),/DefinedTermSet/);
assert.match(ler('autor/joao-pedro-carvalho-garcia-de-lima/index.html'),/ProfilePage/);
assert.match(ler('_redirects'),/\/glossario\/ministerio \/glossario\/ministerio\/ 301/);
console.log('Verbetes com leituras relacionadas:',comMencoes);
console.log('Verificação concluída:',urls.length,'URLs');
