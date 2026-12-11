// Gera /og/<seção>/<texto>.png para cada texto publicado
import { textosPublicados, SECOES } from '../../og/secoes';
import { imagemPNG } from '../../og/imagem';
export async function getStaticPaths() {
  return (await textosPublicados()).map((t) => ({ params: { caminho: `${SECOES[t.colecao].caminho}/${t.id}` }, props: { t } }));
}
export async function GET({ props }: { props: { t: Awaited<ReturnType<typeof textosPublicados>>[number] } }) {
  const png = await imagemPNG(props.t);
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
}
