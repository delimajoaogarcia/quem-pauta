// Papel do tema claro. Trabalhar em RGB sRGB, nunca nos buffers de tinta noturna.
export const papel = [243,239,228];
export const desvio = (cor, alvo=papel) => Math.max(...cor.map((v,i)=>Math.abs(v-alvo[i])));

// Mediana por canal dos tons claros, sem contar tinta escura ou amarelo vivo.
// Em papel texturizado até 1% de pixels idênticos pode dominar a moda RGB.
export function borda(rgb,w,h) {
  const canais=[[],[],[]];
  let total=0;
  function contar(x,y) {
    total++;
    const i=3*(y*w+x);
    const r=rgb[i], g=rgb[i+1], b=rgb[i+2];
    if (r<218 || g<213 || b<192 || Math.max(r,g,b)-Math.min(r,g,b)>60) return;
    canais[0].push(r); canais[1].push(g); canais[2].push(b);
  }
  for (const d of [1,2]) {
    for (let x=d;x<w-d;x++) { contar(x,d); contar(x,h-1-d); }
    for (let y=d+1;y<h-1-d;y++) { contar(d,y); contar(w-1-d,y); }
  }
  // Sangria: sem amostra representativa, manter o desenho e sinalizar a exceção.
  if (!total || canais[0].length<total*0.1) return null;
  return canais.map(c=>{
    c.sort((a,b)=>a-b);
    return Math.round((c[(c.length-1)>>1]+c[c.length>>1])/2);
  });
}

export function normalizar(rgb,fundo) {
  const out = new Uint8ClampedArray(rgb);
  if (!fundo) return out;
  // Se a borda for parte do desenho, não a tomar como amostra de papel.
  const delta=desvio(fundo);
  const [r,g,b] = delta<=32 ? fundo : papel;
  // Abranger a granulação do papel quente sem ampliar a faixa dos demais.
  const textura=delta>18 && delta<=32 && r>=g && g>b;
  const limite=textura ? 18 : 12;
  for (let i=0;i<out.length;i+=3) {
    const R=rgb[i], G=rgb[i+1], B=rgb[i+2];
    const d=Math.min(Math.max(Math.abs(R-r),Math.abs(G-g),Math.abs(B-b)),
      Math.max(Math.abs(R-243),Math.abs(G-239),Math.abs(B-228)));
    if (d>=limite) continue;
    // Transição gradual nas bordas das hachuras.
    const t=Math.min(1,(limite-d)/6);
    out[i]=R+(243-R)*t;
    out[i+1]=G+(239-G)*t;
    out[i+2]=B+(228-B)*t;
  }
  return out;
}

// O próprio papel já tem G−B = 11. A máscara anterior começava em 8.
export function retirarAmarelo(out,p,keep) {
  const excesso=out[p+1]-out[p+2]-11;
  if (out[p]<out[p+1] || excesso<=0) return;
  const v=Math.min(1,excesso/131)*(1-keep);
  out[p]-=12*v; out[p+1]+=23*v; out[p+2]+=154*v;
}
