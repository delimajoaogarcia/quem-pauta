// Papel do tema claro. Trabalhar em RGB sRGB, nunca nos buffers de tinta noturna.
export const papel = [243,239,228];
export const desvio = (cor, alvo=papel) => Math.max(...cor.map((v,i)=>Math.abs(v-alvo[i])));

// Moda conjunta dos canais nas quatro bordas, a 1 e 2 px da margem.
export function borda(rgb,w,h) {
  const hist = new Map();
  function contar(x,y) {
    const i = 3*(y*w+x);
    const cor = (rgb[i]<<16) | (rgb[i+1]<<8) | rgb[i+2];
    hist.set(cor,(hist.get(cor)??0)+1);
  }
  for (const d of [1,2]) {
    for (let x=d;x<w-d;x++) { contar(x,d); contar(x,h-1-d); }
    for (let y=d+1;y<h-1-d;y++) { contar(d,y); contar(w-1-d,y); }
  }
  let maior=0, cor=0;
  for (const [k,n] of hist) if (n>maior) { maior=n; cor=k; }
  return [cor>>16,(cor>>8)&255,cor&255];
}

export function normalizar(rgb,fundo) {
  const out = new Uint8ClampedArray(rgb);
  // Se a borda for parte do desenho, não a tomar como amostra de papel.
  const [r,g,b] = desvio(fundo)<=18 ? fundo : papel;
  for (let i=0;i<out.length;i+=3) {
    const R=rgb[i], G=rgb[i+1], B=rgb[i+2];
    const d=Math.min(Math.max(Math.abs(R-r),Math.abs(G-g),Math.abs(B-b)),
      Math.max(Math.abs(R-243),Math.abs(G-239),Math.abs(B-228)));
    if (d>=12) continue;
    // Transição gradual nas bordas das hachuras.
    const t=Math.min(1,(12-d)/6);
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
