// Casos reais do DOU que fixam o comportamento do filtro. Rodar: node --test filtro.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { filtrar, AGENCIA, OUTRO_ORGAO } from './filtro.mjs';

const ato = (tipo, identifica, orgao, ementa, texto = '') => filtrar({ tipo, identifica, orgao, ementa, texto: `${identifica}\n${ementa}\n${texto}`, semEmenta: !ementa });

const ENTRA = [
  ['Portaria MPS 1.728, pela norma acompanhada', OUTRO_ORGAO, 'Portaria', 'PORTARIA MPS Nº 1.728, DE 17 DE DEZEMBRO DE 2026', 'Ministério da Previdência Social/Gabinete do Ministro', 'Altera a Portaria MTP nº 1.467, de 2 de junho de 2022.', 'resolve: Art. 1º A Portaria MTP nº 1.467 passa a vigorar com as seguintes alterações: o servidor submetido ao regime próprio'],
  ['o mesmo ato alterando norma fora da lista, pela leitura do corpo', OUTRO_ORGAO, 'Portaria', 'PORTARIA MPS Nº 1.729, DE 17 DE DEZEMBRO DE 2026', 'Ministério da Previdência Social/Gabinete do Ministro', 'Altera a Portaria MPS nº 999, de 2 de junho de 2022.', 'O MINISTRO, no uso de suas atribuições, resolve: Art. 1º A Portaria MPS nº 999 passa a vigorar com as seguintes alterações: "Art. 2º As contribuições ao regime próprio serão recalculadas."'],
  ['Ato Conjunto RFB/CGIBS 22', AGENCIA, 'Ato', 'ATO CONJUNTO RFB/CGIBS Nº 22, DE 18 DE DEZEMBRO DE 2026', 'Ministério da Fazenda/Secretaria Especial da Receita Federal do Brasil', 'Dispõe sobre o laudo de avaliação para comprovação da deficiência e sobre o reconhecimento do direito às reduções a zero das alíquotas da CBS e do IBS na aquisição de automóveis.'],
  ['norma geral que cita autorização de funcionamento', AGENCIA, 'Resolução', 'RESOLUÇÃO BCB Nº 633, DE 17 DE DEZEMBRO DE 2026', 'Banco Central do Brasil', 'Altera a Resolução BCB nº 80, de 25 de março de 2021, que disciplina a constituição das instituições de pagamento e os pedidos de autorização de funcionamento.'],
  ['classificação orçamentária', OUTRO_ORGAO, 'Portaria', 'PORTARIA SOF/MPO Nº 579, DE 17 DE DEZEMBRO DE 2026', 'Ministério do Planejamento e Orçamento/Secretaria de Orçamento Federal', 'Dispõe sobre as classificações orçamentárias por natureza de receita e por fonte/destinação de recursos para aplicação no âmbito da União.'],
  ['medida provisória de crédito nunca cai na exclusão', 'Medida Provisória', 'Medida Provisória', 'MEDIDA PROVISÓRIA Nº 1.400, DE 1º DE DEZEMBRO DE 2026', 'Atos do Poder Executivo', 'Abre crédito extraordinário, em favor do Ministério da Integração, no valor de R$ 1.000,00.'],
  ['emendas de comissão permanente não é organização interna', OUTRO_ORGAO, 'Portaria', 'PORTARIA MIDR Nº 4.502, DE 15 DE DEZEMBRO DE 2026', 'Ministério da Integração e do Desenvolvimento Regional/Gabinete do Ministro', 'Altera a Portaria MIDR nº 3.343, que estabelece critérios e orientações para a execução, no orçamento de 2027, dos projetos passíveis de emendas parlamentares e emendas de comissão permanente do Senado Federal.'],
];
const FICA_FORA = [
  ['diploma do CRM', 'Resolução', 'RESOLUÇÃO CRM-MA Nº 18, DE 25 DE NOVEMBRO DE 2026', 'Entidades de Fiscalização do Exercício das Profissões Liberais/Conselho Regional de Medicina do Maranhão', 'Dispõe sobre a concessão do Diploma de Congratulações aos médicos que completam 10 anos de graduação.'],
  ['campus', 'Portaria', 'PORTARIA Nº 2.728/GR/IFAM, DE 16 DE DEZEMBRO DE 2026', 'Ministério da Educação/Instituto Federal do Amazonas', 'Altera a Estrutura Organizacional do Campus Santo Antônio do Içá.'],
  ['crédito suplementar', 'Portaria', 'PORTARIA GM/MPO Nº 589, DE 21 DE DEZEMBRO DE 2026', 'Ministério do Planejamento e Orçamento/Gabinete do Ministro', 'Abre ao Orçamento da Seguridade Social da União, em favor dos Ministérios da Saúde e do Desenvolvimento Social, crédito suplementar no valor de R$ 1.107.409.955,00.'],
  ['decreto de crédito', 'Decreto', 'DECRETO Nº 13.300, DE 21 DE DEZEMBRO DE 2026', 'Atos do Poder Executivo', 'Abre ao Orçamento Fiscal da União crédito suplementar no valor de R$ 1.000,00.'],
  ['despacho da Aneel', 'Despacho', 'DESPACHO Nº 4.903, DE 18 DE DEZEMBRO DE 2026', 'Ministério de Minas e Energia/Agência Nacional de Energia Elétrica', '', 'Decisão: suspender os efeitos do Despacho nº 2.129.'],
  ['rádio comunitária', 'Decreto Legislativo', 'DECRETO LEGISLATIVO Nº 672, DE 2026', 'Atos do Poder Legislativo', 'Aprova o ato que renova a permissão outorgada à Fundação X para executar serviço de radiodifusão sonora.'],
  ['nomeação sem ementa', 'Portaria', 'PORTARIA Nº 10, DE 1º DE DEZEMBRO DE 2026', 'Ministério da Saúde', '', 'O MINISTRO, no uso das atribuições que lhe confere a lei de licitações, resolve: Art. 1º Nomear Fulano para o cargo.'],
  ['tarifa de um aeroporto', 'Portaria', 'PORTARIA Nº 20.492, DE 11 DE DEZEMBRO DE 2026', 'Ministério de Portos e Aeroportos/Agência Nacional de Aviação Civil', '', 'resolve: Art. 1º Reajustar a Receita Teto do Aeroporto Santos Dumont.'],
  ['aditivo de uma concessão', 'Deliberação', 'DELIBERAÇÃO ANTT Nº 364, DE 16 DE DEZEMBRO DE 2026', 'Ministério dos Transportes/Agência Nacional de Transportes Terrestres', 'Art. 1º Fica aprovada a celebração do 1º Termo Aditivo ao Contrato de Concessão.'],
  ['empresa sem número de ato (Anvisa)', 'Resolução', 'NOVA FARMA DROGARIAS LIMITADA / 37.895.053/0026-86', 'Ministério da Saúde/Agência Nacional de Vigilância Sanitária/Coordenação de Autorização de Funcionamento de Empresas', '25351.591456/2022-31 / 7950175'],
];
for (const [nome, especie, ...a] of ENTRA) test(`entra: ${nome}`, () => { const r = ato(...a); assert.equal(r.entra, true, r.motivo); assert.equal(r.especie, especie); });
for (const [nome, ...a] of FICA_FORA) test(`fica fora: ${nome}`, () => assert.equal(ato(...a).entra, false));
test('ementa que só cita a norma leva o trecho dos dispositivos à triagem', () => assert.match(ato(...ENTRA[1].slice(2)).trecho, /regime próprio/));
test('alteração de circular também leva o trecho dos dispositivos', () => assert.match(ato('Resolução', 'RESOLUÇÃO SUSEP nº 112, de 18 de dezembro de 2026', 'Superintendência de Seguros Privados', 'Altera a Circular Susep n° 605, de 28 de maio de 2020.', 'resolve: Art. 1º A Circular Susep nº 605 passa a vigorar com nova redação.').trecho, /passa a vigorar/));
