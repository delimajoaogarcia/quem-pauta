import {protegidas} from './obiter-gravuras.mjs';
import './fachadas-stf.mjs';
import {gerar as obiterCelular} from './obiter-celular.mjs';
import {borda,desvio,normalizar,retirarAmarelo} from './papel.mjs';
import sharp from 'sharp';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';

const pasta = 'public/gravuras/';
const pesos = new Map();
async function salvar(pixels, width, height, channels, arquivo, mini) {
  const base = sharp(pixels, {raw:{width,height,channels}})
    .resize({width:mini ? 336 : 720, withoutEnlargement:true});
  // Manter o traço mesmo quando o teto de peso não for atingível.
  const noite = channels === 4;
  let bytes;
  for (const quality of mini ? [80,78,75] : noite ? [80] : [85]) {
    bytes = await base.clone().webp({quality, alphaQuality:noite ? 55 : 90, effort:4}).toBuffer();
    if (!mini || bytes.length <= 25000) break;
  }
  if (!noite) {
    // Medir o arquivo decodificado, inclusive nas tentativas de reduzir o peso.
    async function medir(buffer) {
      const {data,info}=await sharp(buffer).raw().toBuffer({resolveWithObject:true});
      return borda(data,info.width,info.height);
    }
    let cor=await medir(bytes);
    if (!cor) {
      console.warn('Sem amostra clara suficiente na variante:',arquivo);
    } else if (desvio(cor)>2) {
      const {data,info}=await base.clone().raw().toBuffer({resolveWithObject:true});
      const limpo=normalizar(data,borda(data,info.width,info.height));
      const limpa=sharp(Buffer.from(limpo.buffer),{raw:info});
      for (const opcoes of [
        {quality:mini ? 80 : 85,smartSubsample:true},
        {quality:mini ? 85 : 90,smartSubsample:true},
        {lossless:true,effort:3}
      ]) {
        bytes=await limpa.clone().webp(opcoes).toBuffer();
        cor=await medir(bytes);
        if (cor && desvio(cor)<=2) break;
      }
      if (!cor || desvio(cor)>2) throw new Error(arquivo+' fora do papel: '+cor);
    }
  }
  if (!noite && arquivo.endsWith('-qp-brb-banco-central.png.webp')) {
    console.log(arquivo,bytes.length,'bytes');
    if (bytes.length>(mini ? 25000 : 150000)) console.warn('Rever peso de '+arquivo);
  }
  await writeFile(pasta+arquivo, bytes);
  const tipo = arquivo.split('qp-')[0];
  const resumo = pesos.get(tipo) ?? {arquivos:0, total:0, maior:0};
  resumo.arquivos++;
  resumo.total += bytes.length;
  resumo.maior = Math.max(resumo.maior, bytes.length);
  pesos.set(tipo, resumo);
  if (mini && bytes.length>25000) console.warn('Miniatura acima de 25 kB',arquivo,bytes.length);
}
// Versão clara da matéria: WebP de até 1440 px (o dobro da coluna de texto), no mesmo papel.
// O original continua no img, para navegadores sem WebP; só vale a versão que ficar mais leve.
async function salvarArtigo(claro, width, height, name) {
  const base=sharp(Buffer.from(claro.buffer),{raw:{width,height,channels:3}}).resize({width:1440,withoutEnlargement:true});
  const arquivo=pasta+'artigo-'+name+'.webp', original=(await stat(dir+name)).size;
  for (const quality of [82,88,93]) {
    const bytes=await base.clone().webp({quality,smartSubsample:true,effort:4}).toBuffer();
    const {data,info}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
    const cor=borda(data,info.width,info.height);
    if (cor && desvio(cor)>2) continue;
    if (bytes.length>=original) break;
    await writeFile(arquivo,bytes);
    const resumo=pesos.get('artigo-') ?? {arquivos:0,total:0,maior:0};
    pesos.set('artigo-',{arquivos:resumo.arquivos+1,total:resumo.total+bytes.length,maior:Math.max(resumo.maior,bytes.length)});
    return;
  }
  await rm(arquivo,{force:true});
}
const clamp = v => Math.min(1, Math.max(0, v));
function tinta(data, mode, width, cx, cy, radius) {
  const rgba = new Uint8ClampedArray(data.length / 3 * 4);
  for (let i=0, j=0; i<data.length; i+=3, j+=4) {
    const r=data[i], g=data[i+1], b=data[i+2];
    const yellow=r>=g ? clamp((g-b-28)/112) : 0;
    const ink=clamp((223-20*yellow-(0.3*r+0.6*g+0.1*b))/202);
    // A densidade das hachuras continua visível nas áreas de petróleo.
    const teal=clamp((Math.min(g,b)-r-7)/52);
    const alpha=Math.max(ink,teal*0.42);
    // O amarelo já vem misturado ao papel. Recuperar a cobertura antes
    // de aplicar a cor da marca, sem escurecer o centro do círculo.
    const disk=mode==='artigo' ? yellow
      : mode==='destaque' && yellow
      ? 0.90*yellow*clamp(0.70*radius+0.5-Math.hypot(i/3%width-cx,Math.floor(i/3/width)-cy)) : 0;
    const back=disk*(1-alpha), total=alpha+back;
    if (!total) continue;
    rgba[j]=((239-179*teal)*alpha+255*back)/total;
    rgba[j+1]=((233-35*teal)*alpha+216*back)/total;
    rgba[j+2]=((220-28*teal)*alpha+74*back)/total;
    rgba[j+3]=255*total;
  }
  return Buffer.from(rgba.buffer);
}
const dir = 'public/imagens/textos/';
await mkdir('public/gravuras', {recursive:true});
await obiterCelular();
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
  if (protegidas.has(name)) continue;
  if (!/^qp-[a-z0-9-]+\.(jpg|png|webp)$/.test(name)) continue;
  const {data,info:{width,height}} = await sharp(dir+name).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const claro=normalizar(data,borda(data,width,height));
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
  await salvarArtigo(claro,width,height,name);
  const [cx,cy,radius]=circulos[name] ?? [(left+right)/2,(top+bottom)/2,Math.max(right-left,bottom-top)/2];
  for (const mode of ['mini','lista','destaque']) {
    const file=mode+'-'+name+'.webp';
    const mini = mode==='mini';
    await salvar(tinta(data,mode,width,cx,cy,radius),width,height,4,'noite-'+file,mini);
    const out=new Uint8ClampedArray(claro);
    for (const p of mask) {
      const x=(p/3)%width, y=Math.floor(p/3/width);
      const keep=mode!=='destaque'?0:0.74*Math.min(1,Math.max(0,0.70*radius+0.5-Math.hypot(x-cx,y-cy)));
      retirarAmarelo(out,p,keep);
    }
    await salvar(Buffer.from(out.buffer),width,height,3,file,mini);
  }
}

console.table(Object.fromEntries(pesos));
// O template com picture escolhe o arquivo. Manter apenas as dimensões do tema.
const img='img[src^="/gravuras/"]:is([src*="/lista-"],[src*="/destaque-"])';
const style='{object-fit:contain}';
const mobile='{width:88%;margin-inline:auto;aspect-ratio:2/1}';
function theme(root) {
  return root+' .qp-foto img[src^="/imagens/textos/qp-"]'+style+'\n'+root+' '+img+style+'\n@media(max-width:600px){'+root+' .qp-card-foto '+img+mobile+
    root+' .qp-grade-home .qp-card:not(:first-child) .qp-card-foto '+img+'{width:100%;aspect-ratio:1}}';
}
await writeFile('public/gravuras/tinta.css',theme(':root[data-theme=dark]')+
  '@media(prefers-color-scheme:dark){'+theme(':root:not([data-theme=light])')+'}');
