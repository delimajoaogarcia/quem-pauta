// Aplica o mesmo padrão aos links dos componentes e aos textos antigos do CMS.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const raiz = 'dist';
const site = 'https://quempauta.com.br';
const paginas = readdirSync(raiz, {recursive:true,encoding:'utf8'})
  .map(p => p.replaceAll('\\','/')).filter(p => /(^|\/)index\.html$/.test(p))
  .map(p => '/' + p.slice(0,-10));
const rotas = new Set(paginas);
const publicas = paginas.filter(p => !/^\/(?:videos|analises|vista|admin|pagefind)(?:\/|$)/.test(p));
const mapa = readdirSync(raiz).filter(p => /^sitemap-\d+\.xml$/.test(p))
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
for (const rota of publicas) {
  const path = join(raiz,rota.slice(1),'index.html');
  const html = readFileSync(path,'utf8');
  const saida = html.replace(/(<a\s[^<>]*?\shref=|<a\s+href=)(["'])([^"']*)\2/gi,
    (_,prefixo,q,href) => prefixo+q+destino(href)+q);
  if (saida !== html) writeFileSync(path,saida);
  if (html.includes('application/ld+json')) {
    for (const [,json] of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)) JSON.parse(json);
  }
}
// O Worker usa auto-trailing-slash como fallback. Reserve regras para as URLs estáveis.
const fixas = publicas.filter(p => /^\/[a-z0-9-]+\/$/.test(p) || /^\/glossario\/[a-z0-9-]+\/$/.test(p)).sort();
const redirects = join(raiz,'_redirects');
const anteriores = existsSync(redirects) ? readFileSync(redirects,'utf8').split('# SEO Quem Pauta')[0].trim() : '';
const limite = Math.max(0, 2000 - (anteriores ? anteriores.split('\n').length : 0));
const regras = fixas.slice(0,limite).map(p => p.slice(0,-1)+' '+p+' 301');
writeFileSync(redirects, [anteriores,'# SEO Quem Pauta', ...regras,''].filter((s,i)=>i || s).join('\n'));
console.log('SEO:',publicas.length,'páginas,',regras.length,'redirecionamentos permanentes');
