import {readFile,readdir} from 'node:fs/promises';
const colunas='src/content/obiter/';
export const protegidas=new Set();
for (const nome of await readdir(colunas,{recursive:true})) {
  if (!nome.endsWith('.md')) continue;
  const texto=await readFile(colunas+nome,'utf8');
  for (const arquivo of texto.match(/qp-[a-z0-9-]+\.(?:png|jpg|webp)/g)??[]) protegidas.add(arquivo);
}
