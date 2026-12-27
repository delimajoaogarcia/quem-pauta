// Rede de mentira para o ensaio (node --import): nenhum pedido sai da máquina.
import { zipSync, strToU8 } from 'fflate';
import { CONGRESSO, ATO } from './cenarios.mjs';

const html = (corpo, status = 200) => new Response(`<html><head><title>Página de ensaio</title></head><body>${corpo}</body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
const ato = (edicao) => `<xml><article id="1" idMateria="9999${edicao.length}" name="ensaio" artType="Decreto" artCategory="Atos do Poder Executivo" editionNumber="${edicao}" numberPage="1" pdfPage="${ATO}">
<body><Identifica><![CDATA[DECRETO Nº 99.991, DE 28 DE DEZEMBRO DE 2026]]></Identifica><Ementa><![CDATA[Regulamenta o benefício de ensaio e altera regras de concessão.]]></Ementa>
<Texto><![CDATA[<p class="identifica">DECRETO Nº 99.991, DE 28 DE DEZEMBRO DE 2026</p><p class="ementa">Regulamenta o benefício de ensaio e altera regras de concessão.</p><p>Art. 1º Este Decreto regulamenta o benefício de ensaio.</p><p>Art. 2º Este Decreto entra em vigor na data de sua publicação.</p>]]></Texto></body></article></xml>`;
const zip = (edicao) => new Response(zipSync({ 'ato.xml': strToU8(ato(edicao)) }), { status: 200, headers: { 'content-type': 'application/zip' } });
const informativo = `<h1>Informativo STF 1240</h1>${'<p>O Plenário julgou o recurso e fixou tese sobre o tema de ensaio, por maioria, nos termos do voto do relator.</p>'.repeat(20)}<a href="${CONGRESSO}">Glossário do Congresso Nacional, termo veto, página oficial</a>`;

globalThis.fetch = async (entrada) => {
  const url = String(entrada?.url ?? entrada);
  const resposta = responder(url);
  Object.defineProperty(resposta, 'url', { value: url }); // como na rede de verdade
  return resposta;
};

function responder(url) {
  const extra = process.env.ENSAIO.startsWith('iura-extra');
  if (url.includes('inlabs.in.gov.br/logar.php')) return new Response('', { status: 302, headers: { 'set-cookie': 'inlabs_session_cookie=ensaio; path=/' } });
  if (url.includes('inlabs.in.gov.br') && url.includes('-DO1E.zip')) return extra ? zip('245-A') : html('sem edição extra');
  if (url.includes('inlabs.in.gov.br') && url.includes('-DO1.zip')) return extra ? html('', 404) : zip('245');
  if (url.includes('gov.br/planalto')) return html(`<a href="${CONGRESSO}">Glossário do Congresso Nacional explica o que é veto presidencial</a>`);
  if (/informativo1240\.htm/.test(url)) return html(informativo);
  if (/stf\.jus\.br\/arquivo\/informativo/.test(url)) return html('', 404);
  return html(''); // qualquer outro endereço: página vazia
}
