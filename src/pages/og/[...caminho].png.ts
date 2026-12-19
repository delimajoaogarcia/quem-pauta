// Gera /og/<seção>/<texto>.png para cada texto publicado
import { textosPublicados, SECOES } from '../../og/secoes';
import { imagemPNG, gravuraPNG } from '../../og/imagem';
export async function getStaticPaths() {
  return (await textosPublicados()).map((t) => ({ params: { caminho: `${SECOES[t.colecao].caminho}/${t.id}` }, props: { t } }));
}
export async function GET({ props }: { props: { t: Awaited<ReturnType<typeof textosPublicados>>[number] } }) {
  // Com gravura (exceto Obiter dictum, cuja imagem é escolha de João), a prévia mostra a gravura; sem ela, o cartão de texto
  const t = props.t;
  const png = (t.colecao !== 'obiter' && t.imagem && (await gravuraPNG(t.imagem))) || (await imagemPNG(t));
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
}
