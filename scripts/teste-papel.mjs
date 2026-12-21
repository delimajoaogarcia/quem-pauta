import assert from 'node:assert/strict';
import {borda,desvio,normalizar,retirarAmarelo,papel} from './papel.mjs';

for (const hex of ['fef0d6','faedd9','fdf7ea','f5ebdb','f9f2e7','f6eee1','f3efe4','f3ece0','f4ede0','f5f1e8']) {
  const fundo=hex.match(/../g).map(x=>parseInt(x,16));
  const rgb=new Uint8Array(Array(100).fill(fundo).flat());
  const desenho=[255,216,74,33,87,93,19,22,30];
  rgb.set(desenho,132);
  const antes=rgb.slice();
  const limpo=normalizar(rgb,borda(rgb,10,10));
  assert.deepEqual(rgb,antes);
  assert.deepEqual([...limpo.slice(132,141)],desenho);
  assert.deepEqual(borda(limpo,10,10),papel);
  for (const keep of [0,0.74]) {
    const out=limpo.slice();
    for (let i=0;i<out.length;i+=3) retirarAmarelo(out,i,keep);
    assert.equal(desvio(borda(out,10,10)),0);
    if (!keep) assert.deepEqual([...out.slice(132,135)],papel);
  }
}

// A cor exata mais frequente é o papel, mas quase todo o céu continua bege.
const textura=new Uint8Array(100*100*3);
for (let i=0;i<10000;i++) {
  textura.set(i%23===0 ? papel : [248+i%7,231+i%9,204+i%10],3*i);
}
const amostra=borda(textura,100,100);
assert.ok(desvio(amostra)>18);
const corrigida=normalizar(textura,amostra);
assert.ok(desvio(borda(corrigida,100,100))<=2);
assert.ok(desvio([...corrigida.slice(15150,15153)])<=2);
const tinta=new Uint8Array(300).fill(42);
assert.equal(borda(tinta,10,10),null);
assert.deepEqual([...normalizar(tinta,null)],[...tinta]);
