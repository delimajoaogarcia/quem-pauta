import './fachadas-stf.mjs';
import sharp from 'sharp';
import { mkdir, readdir, writeFile } from 'node:fs/promises';

const rules = [];
const clamp = v => Math.min(1, Math.max(0, v));
function tinta(data, mode, width, cx, cy, radius) {
  const rgba = new Uint8ClampedArray(data.length / 3 * 4);
  for (let i=0, j=0; i<data.length; i+=3, j+=4) {
    const r=data[i], g=data[i+1], b=data[i+2];
    const ink=clamp((223-(0.3*r+0.6*g+0.1*b))/202);
    const teal=clamp((Math.min(g,b)-r-7)/52);
    const alpha=Math.max(ink,teal*0.89);
    const disk=mode==='artigo'
      ? (r>=g ? 0.58*clamp((g-b-28)/112) : 0)
      : mode==='destaque' && r>=g && g-b>8
      ? 0.48*clamp((g-b-8)/127)*clamp(0.70*radius+0.5-Math.hypot(i/3%width-cx,Math.floor(i/3/width)-cy)) : 0;
    const back=disk*(1-alpha), total=alpha+back;
    if (!total) continue;
    rgba[j]=((236-167*teal)*alpha+255*back)/total;
    rgba[j+1]=((231-28*teal)*alpha+216*back)/total;
    rgba[j+2]=((214-20*teal)*alpha+74*back)/total;
    rgba[j+3]=255*total;
  }
  return Buffer.from(rgba.buffer);
}
const dir = 'public/imagens/textos/';
await mkdir('public/gravuras', {recursive:true});
// Centros e raios medidos na edição de referência, em pixels.
const circulos = {
  'qp-praca-stf-justica.png':[830,264,238],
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
  // A matéria usa o original, inclusive quando não há círculo detectável.
  const artigo='noite-artigo-'+name+'.webp';
  await sharp(tinta(data,'artigo',width),{raw:{width,height,channels:4}})
    .webp({quality:93}).toFile('public/gravuras/'+artigo);
  rules.push('.qp-foto > img[src="/imagens/textos/'+name+'"]{--qp-noite:url("/gravuras/'+artigo+'")}');
  if (right<=left) continue;
  const [cx,cy,radius]=circulos[name] ?? [(left+right)/2,(top+bottom)/2,Math.max(right-left,bottom-top)/2];
  for (const mode of ['lista','destaque']) {
    const file=mode+'-'+name+'.webp';
    await sharp(tinta(data,mode,width,cx,cy,radius),{raw:{width,height,channels:4}})
      .resize({width:960,withoutEnlargement:true}).webp({quality:91}).toFile('public/gravuras/noite-'+file);
    rules.push('img[src="/gravuras/'+file+'"]{--qp-noite:url("/gravuras/noite-'+file+'")}');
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

const img='img[src^="/gravuras/"]:is([src*="/lista-"],[src*="/destaque-"])';
const style='{content:var(--qp-noite,normal);object-fit:contain}';
const mobile='{width:88%;margin-inline:auto;aspect-ratio:2/1}';
function theme(root) {
  return root+' .qp-foto > img[src^="/imagens/textos/qp-"]'+style+'\n'+root+' '+img+style+'\n@media(max-width:600px){'+root+' .qp-card-foto '+img+mobile+
    root+' .qp-grade-home .qp-card:not(:first-child) .qp-card-foto '+img+'{width:100%;aspect-ratio:1}}';
}
await writeFile('public/gravuras/tinta.css',rules.join('\n')+'\n'+theme(':root[data-theme=dark]')+
  '@media(prefers-color-scheme:dark){'+theme(':root:not([data-theme=light])')+'}');
