import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const ler = p => readFileSync('dist/'+p,'utf8');
const site = 'https://quempauta.com.br';
const mapa = readdirSync('dist').filter(p=>/^sitemap-\d+\.xml$/.test(p)).map(ler).join('\n');
const urls = Array.from(mapa.matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1]);
assert(urls.length > 0);
assert.equal(urls.length,new Set(urls).size);
assert.match(ler('busca/index.html'), /noindex/);
assert(!urls.some(u=>/\/(busca|vista|videos|analises)\/|\/tribunal\/tse\//.test(u)));
const caminhos = new Set(urls.map(u=>new URL(u).pathname));
for (const u of urls) {
  assert(u.startsWith(site+'/') && u.endsWith('/'),u);
  const html = ler(u.slice(site.length+1)+'index.html');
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
const variaveis = regras.filter(([origem, destino]) => origem.endsWith(':pagina') && destino === origem + '/').map(([origem]) => origem.replace(':pagina', ''));
for (const pasta of variaveis) for (const e of readdirSync('dist' + pasta, {withFileTypes:true}))
  if (!e.isDirectory() && e.name !== 'index.html') {
    const i = regras.findIndex(([origem]) => origem === pasta + e.name);
    assert(i >= 0 && i < regras.findIndex(([origem]) => origem === pasta + ':pagina'), `${pasta}${e.name} precisa de regra própria antes de ${pasta}:pagina`);
  }
// Endereços antigos das seções: redirecionamento definitivo para o novo, sem página intermediária com noindex.
const regra = (origem, destino) => assert(regras.some(r => r.join(' ') === `${origem} ${destino} 301`), `falta o redirecionamento ${origem} → ${destino}`);
for (const [antiga, nova] of [['/analises', '/avulsos'], ['/videos', '/vista']]) {
  assert(!existsSync('dist' + antiga), `${antiga}: o endereço antigo não pode ter páginas, só redirecionamento`);
  assert(existsSync(`dist${nova}/index.html`), `${nova}: destino do redirecionamento`);
  regra(antiga, nova + '/'); regra(antiga + '/', nova + '/');
  regra(antiga + '/:pagina', nova + '/:pagina/'); regra(antiga + '/:pagina/', nova + '/:pagina/');
}
// Textos de todas as seções: os campos de busca mudam só <title> e meta description; vazios, valem a manchete e o resumo.
const entidades = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
const texto = s => s?.replace(/&#(x?)([\da-f]+);/gi,(_,x,n)=>String.fromCodePoint(parseInt(n,x?16:10))).replace(/&(amp|lt|gt|quot|apos);/g,(_,n)=>entidades[n]);
const artigos = JSON.parse(execFileSync('python3',['-c',`
from pathlib import Path
import json, yaml
d = {f"{secao}/{p.stem}": yaml.safe_load(p.read_text(encoding="utf-8").split("---", 2)[1]) for pasta, secao in [("analises", "avulsos"), ("obiter", "obiter-dictum"), ("notas", "notas-verbais"), ("iura", "iura-novit-curia"), ("decisis", "stare-decisis")] for p in Path("src/content", pasta).glob("*.md")}
print(json.dumps(d, default=str, ensure_ascii=False))
`],{encoding:'utf8',maxBuffer:32*1024*1024}));
let comBusca = 0;
for (const [id,d] of Object.entries(artigos)) {
  if (d.rascunho) continue;
  const pagina = `${id}/index.html`;
  const html = ler(pagina);
  const meta = (tipo,nome) => texto(html.match(new RegExp(`<meta ${tipo}="${nome}" content="([^"]*)"`))?.[1]);
  const artigo = Array.from(html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs),m=>JSON.parse(m[1])).find(x=>x['@type']==='NewsArticle');
  assert.equal(texto(html.match(/<title>([^<]*)<\/title>/)[1]),`${d.tituloSeo?.trim() || d.titulo} · Quem pauta`,pagina+' title');
  assert.equal(meta('name','description'),d.descricaoSeo?.trim() || d.resumo,pagina+' description');
  assert.equal(meta('property','og:title'),d.titulo,pagina+' og:title');
  assert.equal(meta('property','og:description'),d.resumo,pagina+' og:description');
  assert.equal(artigo.headline,d.titulo,pagina+' headline');
  assert.equal(artigo.description,d.resumo,pagina+' description dos dados estruturados');
  if (d.tituloSeo || d.descricaoSeo) comBusca++;
}
console.log('Textos com título ou descrição de busca:',comBusca);
// O glossário saiu do site: nenhuma página, entrada do sitemap, regra de redirecionamento ou link para ele.
assert(!existsSync('dist/glossario'),'o glossário saiu do site');
assert(!urls.some(u=>u.includes('/glossario')),'o sitemap não lista o glossário');
assert(!ler('_redirects').includes('/glossario'),'nenhum redirecionamento cita o glossário');
for (const p of readdirSync('dist',{recursive:true,encoding:'utf8'}).filter(p=>p.endsWith('.html') || p.endsWith('.xml')))
  assert(!/(?:href=["']|<link>|<loc>)(?:(?:https?:)?\/\/(?:www\.)?quempauta\.com\.br)?\/glossario(?:[\/"'?#<]|$)/i.test(ler(p)),p+' ainda aponta para o glossário');
// O portal não tem página de autor nem declara fundador nos dados estruturados.
assert(!existsSync('dist/autor'),'a página de autor saiu do site');
assert(!ler('index.html').includes('"founder"'),'os dados estruturados não declaram fundador');
console.log('Verificação concluída:',urls.length,'URLs');
