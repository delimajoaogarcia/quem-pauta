// Cópia menor das ilustrações do Obiter dictum para o celular. O original não é alterado.
import {existsSync} from 'node:fs';
import {mkdir,readdir,readFile,rm,stat,writeFile} from 'node:fs/promises';

const colunas='src/content/obiter/';
export function versaoCelular(src) {
  if (!/^\/imagens\/[\w./-]+\.(jpe?g|png|webp)$/i.test(src)) return undefined;
  return '/gravuras/celular-'+src.slice('/imagens/'.length).replaceAll('/','-')+'.webp';
}

export async function gerar() {
  const {default:sharp}=await import('sharp');
  await mkdir('public/gravuras',{recursive:true});
  for (const nome of await readdir(colunas,{recursive:true})) {
    if (!nome.endsWith('.md')) continue;
    const src=(await readFile(colunas+nome,'utf8')).match(/^imagem:\s*["']?([^"'\s]+)/m)?.[1];
    const destino=src && versaoCelular(src);
    if (!destino || !existsSync('public'+src)) continue;
    const bytes=await sharp('public'+src).rotate().resize({width:1080,withoutEnlargement:true})
      .webp({quality:82,smartSubsample:true}).toBuffer();
    const original=(await stat('public'+src)).size;
    if (bytes.length<original) await writeFile('public'+destino,bytes);
    else await rm('public'+destino,{force:true});
    console.log('Obiter no celular:',src,original,'→',Math.min(bytes.length,original),'bytes');
  }
}
