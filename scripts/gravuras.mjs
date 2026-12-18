import sharp from 'sharp';
import { mkdir, readdir } from 'node:fs/promises';

const dir = 'public/imagens/textos/';
await mkdir('public/gravuras', {recursive:true});
// Centros e raios medidos na edição de referência, em pixels.
const circulos = {
  'qp-1812-dosimetria.jpg':[357,163,139],
  'qp-1812-nomeacoes.jpg':[374,155,125],
  'qp-1812-orcamento.jpg':[345,161,123],
  'qp-stj-914.jpg':[441,207,142],
  'qp-1812-westminster.jpg':[337,175,145]
};
for (const name of await readdir(dir)) {
  if (!/^qp-[a-z0-9-]+\.(jpg|png|webp)$/.test(name)) continue;
  const {data,info:{width,height}} = await sharp(dir+name).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  let left=width, right=0, top=height, bottom=0;
  const mask=[];
  for (let p=0;p<data.length;p+=3) {
    const r=data[p], g=data[p+1], b=data[p+2];
    if (r<g || g-b<=8) continue;
    const x=(p/3)%width, y=Math.floor(p/3/width);
    if (r>220 && g>163 && g-b>85) {
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
    }
    mask.push(p);
  }
  if (right<=left) continue;
  const [cx,cy,radius]=circulos[name] ?? [(left+right)/2,(top+bottom)/2,Math.max(right-left,bottom-top)/2];
  for (const mode of ['lista','destaque']) {
    const out=new Uint8ClampedArray(data);
    for (const p of mask) {
      const x=(p/3)%width, y=Math.floor(p/3/width);
      const keep=mode==='lista'?0:0.74*Math.min(1,Math.max(0,0.70*radius+0.5-Math.hypot(x-cx,y-cy)));
      const v=Math.min(1,(data[p+1]-data[p+2]-8)/127)*(1-keep);
      out[p]-=13*v; out[p+1]+=21*v; out[p+2]+=157*v;
    }
    await sharp(Buffer.from(out.buffer),{raw:{width,height,channels:3}}).resize({width:960,withoutEnlargement:true}).webp({quality:91}).toFile('public/gravuras/'+mode+'-'+name+'.webp');
  }
}
