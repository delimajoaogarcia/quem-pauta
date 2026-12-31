// Rodar: node --test acervo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { carregarAcervo, referencias, normasAfetadas, atosDoAcervo, anotar } from './acervo.mjs';

// As leis saíram da lista (ficaram com a resenha do Planalto), mas a leitura das citações é a mesma e segue testada
const acervo = new Map(['lei:8112:1990', 'lei:14133:2021', 'lei:8429:1992', 'lei:9784:1999', 'lei:12527:2011', 'decreto.lei:200:1967', 'lei.complementar:101:2000', 'lei.complementar:214:2025', 'lei.complementar:224:2025', 'constituicao:1988:1988']
  .map((n) => { const [t, x, a] = n.split(':'); return [`${t}:${x}`, a]; }));
const orgaos = await carregarAcervo();
const ato = (tipo, identifica, ementa, texto = '') => ({ id: identifica, tipo, identifica, orgao: 'Atos do Poder Legislativo', ementa, texto: `${identifica}\n${ementa}\n${texto}`, link: '' });
const resumo = (a) => normasAfetadas(a, acervo).map((n) => `${n.acao} ${n.norma}`).sort();

test('enumeração com datas', () => {
  assert.deepEqual(referencias('Altera as Leis nºs 8.212 e 8.213, de 24 de julho de 1991, e 9.250, de 26 de dezembro de 1995.').map((r) => r.numero), ['8212', '8213', '9250']);
  assert.deepEqual(referencias('Altera as Leis nºs 8.212, de 24 de julho de 1991, 8.213, de 24 de julho de 1991, e 9.250, de 26 de dezembro de 1995.').map((r) => `${r.numero}/${r.ano}`), ['8212/1991', '8213/1991', '9250/1995']);
});

test('ementa que altera', () => {
  assert.deepEqual(resumo(ato('Lei', 'LEI Nº 16.000, DE 2 DE JANEIRO DE 2027', 'Altera a Lei nº 8.112, de 11 de dezembro de 1990, para dispor sobre licenças.')), ['altera Lei nº 8.112/1990']);
});

test('corpo que altera e revoga, sem marcar o que só é citado', () => {
  const texto = [
    'Art. 1º A Lei nº 14.133, de 1º de abril de 2021, alterada pela Lei nº 14.770, de 2023, passa a vigorar com as seguintes alterações:',
    '"Art. 5º Observado o disposto na Lei nº 12.527, de 2011, ...',
    'Art. 2º Nos termos da Lei nº 9.784, de 1999, o processo será instaurado de ofício.',
    'Art. 3º Ficam revogados:',
    'I - o art. 5º da Lei nº 8.429, de 2 de junho de 1992; e',
    'II - o Decreto-Lei nº 200, de 25 de fevereiro de 1967.',
    'Art. 4º Esta Lei entra em vigor na data de sua publicação, observada a Lei Complementar nº 101, de 2000.',
  ].join('\n');
  assert.deepEqual(resumo(ato('Lei', 'LEI Nº 16.001, DE 2 DE JANEIRO DE 2027', 'Dispõe sobre contratações.', texto)),
    ['altera Lei nº 14.133/2021', 'revoga Decreto-Lei nº 200/1967', 'revoga Lei nº 8.429/1992']);
});

test('emenda altera a Constituição', () => {
  assert.deepEqual(resumo(ato('Emenda Constitucional', 'EMENDA CONSTITUCIONAL Nº 144, DE 2027', 'Altera o art. 37 da Constituição Federal.')), ['altera Constituição Federal de 1988']);
});

test('LC 242/2026: a ementa cita a LC 224 sem alterá-la', () => {
  const ementa = 'Altera a Lei Complementar nº 214, de 16 de janeiro de 2025, e exclui incentivos à cultura e ao esporte da redução prevista no art. 4º da Lei Complementar nº 224, de 26 de dezembro de 2025.';
  assert.deepEqual(resumo(ato('Lei Complementar', 'LEI COMPLEMENTAR Nº 242, DE 18 DE DEZEMBRO DE 2026', ementa)), ['altera Lei Complementar nº 214/2025']);
});

test('veto derrubado republica norma do acervo', () => {
  assert.deepEqual(resumo(ato('Lei', 'LEI Nº 14.133, DE 1º DE ABRIL DE 2021', 'Lei de Licitações.')), ['nova publicação (veto derrubado ou retificação) Lei nº 14.133/2021']);
});

test('ano diferente, portaria e lei que só cita ficam de fora', () => {
  assert.deepEqual(resumo(ato('Decreto', 'DECRETO Nº 99.999, DE 2027', 'Altera o Decreto nº 200, de 1º de março de 1935.')), []);
  assert.deepEqual(resumo(ato('Portaria', 'PORTARIA Nº 1, DE 2027', 'Altera a Lei nº 8.112, de 1990.')), []);
  assert.deepEqual(resumo(ato('Lei', 'LEI Nº 16.002, DE 2027', 'Institui o Dia do Servidor, de que trata a Lei nº 8.112, de 1990.')), []);
});

test('registro do dia junta rodadas sem duplicar', async () => {
  const arquivo = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'acervo-')), 'lidos/acervo/2027-01-02.json');
  const achados = atosDoAcervo([ato('Lei', 'LEI Nº 16.000, DE 2027', 'Altera a Lei nº 8.112, de 1990.')], acervo);
  await anotar([], arquivo);
  await assert.rejects(fs.access(arquivo));
  await anotar(achados, arquivo);
  await anotar(achados, arquivo);
  assert.equal(JSON.parse(await fs.readFile(arquivo, 'utf8')).length, 1);
});

const deOrgao = (orgao, tipo, identifica, ementa, texto = '') => normasAfetadas({ ...ato(tipo, identifica, ementa, texto), orgao }, orgaos).map((n) => `${n.acao} ${n.norma}`).sort();
const BC = 'Ministério da Fazenda/Banco Central do Brasil';

test('CMN e Banco Central, com e sem sigla', () => {
  assert.deepEqual(deOrgao(BC, 'Resolução', 'RESOLUÇÃO CMN Nº 5.400, DE 2027', 'Altera a Resolução CMN nº 4.966, de 25 de novembro de 2021, e a Resolução nº 4.557, de 23 de fevereiro de 2017.'),
    ['altera Resolução CMN nº 4.557/2017', 'altera Resolução CMN nº 4.966/2021']);
  assert.deepEqual(deOrgao(BC, 'Resolução', 'RESOLUÇÃO BCB Nº 600, DE 2027', 'Altera a Circular nº 3.978, de 23 de janeiro de 2020, e a Resolução BCB nº 1, de 12 de agosto de 2020.'),
    ['altera Circular BCB nº 3.978/2020', 'altera Resolução BCB nº 1/2020']);
  assert.deepEqual(deOrgao(BC, 'Resolução Conjunta', 'RESOLUÇÃO CONJUNTA Nº 20, DE 2027', 'Altera a Resolução Conjunta nº 1, de 4 de maio de 2020.'), ['altera Resolução Conjunta nº 1/2020']);
});

test('CVM, agências e normas regulamentadoras', () => {
  assert.deepEqual(deOrgao('Ministério da Fazenda/Comissão de Valores Mobiliários', 'Resolução', 'RESOLUÇÃO CVM Nº 260, DE 2027', 'Dispõe sobre fundos.', 'Art. 1º A Resolução CVM nº 175, de 23 de dezembro de 2022, passa a vigorar com as seguintes alterações:'), ['altera Resolução CVM nº 175/2022']);
  assert.deepEqual(deOrgao('Ministério de Portos e Aeroportos/Agência Nacional de Aviação Civil', 'Resolução', 'RESOLUÇÃO Nº 800, DE 2027', 'Altera a Resolução nº 400, de 13 de dezembro de 2016.'), ['altera Resolução Anac nº 400/2016']);
  assert.deepEqual(deOrgao('Ministério do Trabalho e Emprego/Gabinete do Ministro', 'Portaria', 'PORTARIA MTE Nº 10, DE 2027', 'Altera a Norma Regulamentadora nº 05 - Comissão Interna de Prevenção de Acidentes.'), ['altera Norma Regulamentadora nº 5']);
});

test('resolução de outro órgão com o mesmo número e norma só citada ficam de fora', () => {
  assert.deepEqual(deOrgao('Ministério da Saúde/Agência Nacional de Vigilância Sanitária', 'Resolução', 'RESOLUÇÃO Nº 9, DE 2027', 'Altera a Resolução nº 400, de 13 de dezembro de 2016.'), []);
  assert.deepEqual(deOrgao(BC, 'Resolução', 'RESOLUÇÃO BCB Nº 601, DE 2027', 'Divulga o modelo de que trata a Resolução CMN nº 4.966, de 2021.'), []);
  assert.deepEqual(deOrgao('Atos do Poder Legislativo', 'Lei', 'LEI Nº 16.000, DE 2027', 'Altera a Lei nº 8.112, de 1990.'), []);
});
