// node --test automacao/glossario.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as glossario from './glossario.mjs';
import { tirarLinksNaoVistos } from './avulsos/lib.mjs';

const { removerLinksGlossario, ehEnderecoDoGlossario, separarFontesGlossario, avisosGlossario, semLinks } = glossario;
const limpar = (md) => removerLinksGlossario(md).texto;

test('reconhece o antigo glossário pelo host e pelo caminho', () => {
  for (const u of [
    '/glossario', '/glossario/', '/glossario/ministerio', '/glossario/ministerio/',
    'https://quempauta.com.br/glossario', 'https://quempauta.com.br/glossario/',
    'http://www.quempauta.com.br/glossario/medida-provisoria/', 'HTTPS://WWW.QUEMPAUTA.COM.BR/Glossario/X/',
    'https://quempauta.com.br/glossario/tema/?utm=1', 'https://quempauta.com.br/glossario/tema/#uso', '/glossario?x=1', '/glossario#a',
    '//quempauta.com.br/glossario/tema/', '//www.quempauta.com.br/glossario', 'quempauta.com.br/glossario/tema/',
    '<https://quempauta.com.br/glossario/tema/>',
  ]) assert.equal(ehEnderecoDoGlossario(u), true, u);
  for (const u of [
    'https://www.congressonacional.leg.br/legislacao-e-publicacoes/glossario-legislativo',
    'https://www12.senado.leg.br/glossario/medida-provisoria', 'https://quempauta.com.br/analises/x/',
    'https://quempauta.com.br/glossario-novo/', '/glossarios/x', 'https://exemplo.com/?u=quempauta.com.br/glossario/',
    'https://quempauta.com.br.exemplo.com/glossario/x', 'glossario/x', '', undefined,
  ]) assert.equal(ehEnderecoDoGlossario(u), false, String(u));
});

test('tira o link e conserva as palavras: índice, verbete, barra, www, consulta, fragmento, sem protocolo', () => {
  const casos = [
    '[glossário](/glossario)', '[glossário](/glossario/)',
    '[medida provisória](https://quempauta.com.br/glossario/medida-provisoria/)',
    '[medida provisória](https://quempauta.com.br/glossario/medida-provisoria)',
    '[medida provisória](https://www.quempauta.com.br/glossario/medida-provisoria/?a=1)',
    '[medida provisória](https://quempauta.com.br/glossario/medida-provisoria/#uso)',
    '[medida provisória](//quempauta.com.br/glossario/medida-provisoria/)',
    '[medida provisória](/glossario/medida-provisoria/ "Verbete")',
    "[medida provisória](/glossario/medida-provisoria/ 'Verbete')",
    '[medida provisória](</glossario/medida-provisoria/>)',
    '<a href="/glossario/medida-provisoria/">medida provisória</a>',
    "<a class='x' href='https://quempauta.com.br/glossario/medida-provisoria/' title=\"v\">medida provisória</a>",
    '<a href=//quempauta.com.br/glossario/medida-provisoria/>medida provisória</a>',
  ];
  for (const c of casos) {
    const r = removerLinksGlossario(`A ${c} foi editada.`);
    assert.match(r.texto, /^A (glossário|medida provisória) foi editada\.$/, c);
    assert.equal(r.remocoes, 1, c);
    assert.deepEqual(r.pendencias, [], c);
  }
});

test('links por referência', () => {
  const md = 'A [medida provisória][mp] e o [veto] e o [decreto][] e a [lei][l].\n\n[mp]: /glossario/medida-provisoria/ "Verbete"\n[veto]: https://quempauta.com.br/glossario/veto/\n[Decreto]: <//quempauta.com.br/glossario/decreto/>\n[l]: https://www.planalto.gov.br/lei\n';
  const r = removerLinksGlossario(md);
  assert.equal(r.texto, 'A medida provisória e o veto e o decreto e a [lei][l].\n\n[l]: https://www.planalto.gov.br/lei\n');
  assert.equal(r.remocoes, 3);
});

test('rótulo com formatação, imagens, código e outros links sobrevivem', () => {
  assert.equal(limpar('A [**medida** _provisória_](/glossario/medida-provisoria/) vale.'), 'A **medida** _provisória_ vale.');
  assert.equal(limpar('O [art. 62 [da CF]](/glossario/mp/) diz.'), 'O art. 62 [da CF] diz.');
  const intactos = [
    '![gravura](/glossario/figura.png)',
    'Use `[x](/glossario/x/)` no texto.',
    '```\n[x](https://quempauta.com.br/glossario/x/)\n```',
    'O [glossário do Congresso](https://www.congressonacional.leg.br/legislacao-e-publicacoes/glossario-legislativo) define o termo.',
    'Veja a [portaria](https://www.in.gov.br/web/dou/-/portaria-1) e a [análise](https://quempauta.com.br/analises/x/).',
    '**negrito**, _itálico_ e [nota][1].\n\n[1]: https://www.stf.jus.br/glossario/x',
  ];
  for (const md of intactos) {
    const r = removerLinksGlossario(md);
    assert.equal(r.texto, md, md);
    assert.equal(r.remocoes, 0, md);
  }
  assert.equal(limpar('[![selo](/imagens/selo.png)](/glossario/selo/)'), '![selo](/imagens/selo.png)');
});

test('controle positivo: glossário oficial do Congresso fica, com os links permitidos', () => {
  const congresso = 'https://www.congressonacional.leg.br/legislacao-e-publicacoes/glossario-legislativo/-/legislativo/termo/veto';
  const md = `O [veto](${congresso}) e a [sanção](https://quempauta.com.br/glossario/sancao/) e o [boato](https://exemplo.com/x).`;
  const limpo = removerLinksGlossario(md);
  const { texto, removidos } = tirarLinksNaoVistos(limpo.texto, new Set([congresso]));
  assert.equal(texto, `O [veto](${congresso}) e a sanção e o boato.`);
  assert.deepEqual(removidos, ['https://exemplo.com/x']);
});

test('o que não dá para tratar com segurança vai para o revisor', () => {
  let r = removerLinksGlossario('Leia em https://quempauta.com.br/glossario/veto/ e em <https://quempauta.com.br/glossario/sancao/>.');
  assert.equal(r.remocoes, 0);
  assert.equal(r.pendencias.length, 2);
  r = removerLinksGlossario('O veto é a recusa do presidente. Veja o verbete no glossário do Quem pauta. Segue o texto.');
  assert.equal(r.pendencias.length, 1);
  assert.match(r.pendencias[0], /Veja o verbete no glossário do Quem pauta\./);
  r = removerLinksGlossario('O glossário do Congresso define veto como recusa.');
  assert.deepEqual(r.pendencias, []);
  r = removerLinksGlossario('[veto](/glossario/veto/ "título com "aspas" dentro")');
  assert.ok(r.pendencias.length >= 1);
});

test('rodar duas vezes dá o mesmo resultado', () => {
  const md = 'A [MP](/glossario/medida-provisoria/ "v") e o <a href="/glossario/veto/">veto</a> e a [lei][l] e [[x](/glossario/x/)](/glossario/y/).\n\n[l]: //quempauta.com.br/glossario/lei/\n\nVeja https://quempauta.com.br/glossario/.';
  const um = removerLinksGlossario(md);
  const dois = removerLinksGlossario(um.texto);
  assert.equal(dois.texto, um.texto);
  assert.equal(dois.remocoes, 0);
  assert.deepEqual(dois.pendencias, um.pendencias);
});

test('fontes: a que aponta para o antigo glossário sai da lista documental', () => {
  const fontes = [
    { nome: 'Lei', url: 'https://www.planalto.gov.br/lei' },
    { nome: 'Verbete', url: 'https://quempauta.com.br/glossario/veto/' },
    { nome: 'Glossário do Congresso', url: 'https://www.congressonacional.leg.br/legislacao-e-publicacoes/glossario-legislativo' },
  ];
  const r = separarFontesGlossario(fontes);
  assert.deepEqual(r.fontes.map((f) => f.nome), ['Lei', 'Glossário do Congresso']);
  assert.deepEqual(r.retiradas.map((f) => f.nome), ['Verbete']);
});

test('aviso só quando há intervenção ou dúvida', () => {
  assert.deepEqual(avisosGlossario(removerLinksGlossario('Texto sem nada.')), []);
  assert.deepEqual(avisosGlossario({ remocoes: 0, pendencias: [], fontesRetiradas: [] }), []);
  assert.equal(avisosGlossario({ remocoes: 2, pendencias: ['x'], fontesRetiradas: [{ nome: 'V', url: '/glossario/v/' }] }).length, 3);
});

test('uma pasta de verbetes não reativa o catálogo', async () => {
  for (const nome of ['carregarVerbetes', 'instrucaoGlossario', 'ajustarLinksGlossario', 'termosSemLink', 'urlVerbete', 'ehLinkDoGlossario'])
    assert.equal(nome in glossario, false, nome);
  const fonte = await fs.readFile(new URL('./glossario.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(fonte, /^import /m); // não lê pasta nem arquivo
  // Com uma pasta simulada de verbetes, o resultado é o mesmo
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'qp-'));
  await fs.mkdir(path.join(tmp, 'src/content/glossario'), { recursive: true });
  await fs.writeFile(path.join(tmp, 'src/content/glossario/veto.md'), '---\ntermo: Veto\n---\n');
  const antes = process.cwd();
  process.chdir(tmp);
  try { assert.equal(limpar('O [veto](/glossario/veto/) caiu.'), 'O veto caiu.'); } finally { process.chdir(antes); }
  for (const g of ['avulsos', 'iura-novit-curia', 'stare-decisis']) {
    const codigo = await fs.readFile(new URL(`./${g}/gerar.mjs`, import.meta.url), 'utf8');
    assert.doesNotMatch(codigo, /carregarVerbetes|instrucaoGlossario|ajustarLinksGlossario|termosSemLink|ehLinkDoGlossario|content\/glossario/, g);
    assert.match(codigo, /removerLinksGlossario/, g);
  }
});

test('semLinks continua protegendo os campos curtos', () => {
  assert.equal(semLinks('STF julga [tema](https://x.jus.br/y) hoje'), 'STF julga tema hoje');
  assert.equal(semLinks(undefined), '');
});
