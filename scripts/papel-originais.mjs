// Depois do Astro: corrigir somente as cópias servidas pelo site.
// Assim os originais do CMS e a entrada das variantes noturnas ficam intactos.
import sharp from 'sharp';
import {readdir, writeFile} from 'node:fs/promises';
import {borda,desvio,normalizar} from './papel.mjs';

import {protegidas} from './obiter-gravuras.mjs';
const dir='dist/imagens/textos/';
let total=0, corrigidos=0;
for (const nome of await readdir(dir)) {
  if (!/^qp-[a-z0-9-]+\.(jpg|png|webp)$/.test(nome) || protegidas.has(nome)) continue;
  const arquivo=dir+nome;
  const {data,info:{width,height,channels}}=await sharp(arquivo).toColourspace('srgb')
    .raw().toBuffer({resolveWithObject:true});
  if (channels!==3 && channels!==4) throw new Error('Canais inesperados em '+nome);
  const rgb=channels===3 ? data : await sharp(arquivo).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const fundo=borda(rgb,width,height);
  total++;
  if (desvio(fundo)<=2) continue;
  const limpo=normalizar(rgb,fundo);
  if (channels===4) {
    for (let i=0,j=0;i<data.length;i+=4,j+=3) {
      data[i]=limpo[j]; data[i+1]=limpo[j+1]; data[i+2]=limpo[j+2];
    }
  }
  const img=sharp(channels===4 ? data : Buffer.from(limpo.buffer),{raw:{width,height,channels}});
  const bytes=await (nome.endsWith('.png') ? img.png() : nome.endsWith('.jpg')
    ? img.jpeg({quality:97,chromaSubsampling:'4:4:4'}) : img.webp({lossless:true})).toBuffer();
  const final=borda(await sharp(bytes).removeAlpha().raw().toBuffer(),width,height);
  if (desvio(final)>2) throw new Error(nome+' fora do papel: '+final);
  await writeFile(arquivo,bytes);
  corrigidos++;
  console.log(nome,fundo,'→',final);
}
console.log('Originais claros verificados:',total,'corrigidos:',corrigidos);
