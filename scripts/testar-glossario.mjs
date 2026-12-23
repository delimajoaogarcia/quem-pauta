// Na raiz do projeto, com Node 24 e Python 3 + PyYAML: node scripts/testar-glossario.mjs
// O teste lê o conteúdo local, sem rede, e substitui apenas o acesso virtual do Astro.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const arquivos = JSON.parse(execFileSync('python3', ['-c', `
from pathlib import Path
import json, yaml
out = []
for p in sorted(Path("src/content").glob("*/*.md")):
    _, front, body = p.read_text(encoding="utf-8").split("---", 2)
    d = yaml.safe_load(front)
    if not d.get("rascunho"):
        out.append(dict(sec=p.parent.name, id=p.stem, data=d, body=body))
print(json.dumps(out, default=str, ensure_ascii=False))
`], {encoding: 'utf8', maxBuffer: 32 * 1024 * 1024}));
const colecao = (c, filtro) => arquivos.filter(v => v.sec === c && (!filtro || filtro(v)));
const secoes = ['analises', 'notas', 'decisis', 'iura', 'obiter'];
const verbetes = colecao('glossario');
const termos = new Set(verbetes.map(v => v.data.termo.toLocaleLowerCase('pt-BR')));
assert.equal(termos.size, verbetes.length);
for (const v of verbetes) {
  const d = v.data;
  assert.ok(d.termo.trim() && d.definicao.trim() && d.area && d.fontes?.length && v.body.trim(), v.id);
  const refs = d.relacionados ?? [];
  assert.equal(new Set(refs).size, refs.length, v.id);
  for (const ref of refs) {
    assert.notEqual(ref, d.termo);
    assert.ok(verbetes.some(u => u.data.termo === ref), v.id + ' → ' + ref);
  }
  for (const f of d.fontes) if (f.url) assert.ok(/^https?:$/.test(new URL(f.url).protocol), v.id);
}
for (const v of arquivos) if (v.data.data) v.data.data = new Date(v.data.data);
const fonte = readFileSync('src/glossario.ts', 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const {nomesParaBusca, ligacoes, verbetesDoTexto, textosDoVerbete, padroes, verbetesNoTexto} =
  new Function('getCollection', 'SECOES', stripTypeScriptTypes(fonte) +
    '\nreturn {nomesParaBusca, ligacoes, verbetesDoTexto, textosDoVerbete, padroes, verbetesNoTexto}')(colecao,
      Object.fromEntries(secoes.map(c => [c, {caminho: c}])));
assert.match(nomesParaBusca(verbetes.find(v => v.id === 'banco-central')), /Bacen/);
const {textos} = await ligacoes();
const lista = padroes(verbetes);
const ids = new Set(verbetes.map(v => v.id));
assert.equal(textos.length, arquivos.filter(v => secoes.includes(v.sec)).length);
// Ordem do quadro aprovada no PR 138: links da redação primeiro, depois os termos por prioridade, até
// seis, sem o genérico ao lado do específico ("Emenda" sai quando há "Emenda constitucional").
const termoDe = i => verbetes.find(v => v.id === i).data.termo.toLowerCase();
const conferirQuadro = (t, quadro) => {
  const todos = [...new Set([...t.links, ...t.verbetes])];
  const repetido = i => !t.links.includes(i) && todos.slice(0, 7).some(o => termoDe(o).startsWith(termoDe(i) + ' '));
  assert.deepEqual(quadro, todos.filter(i => !repetido(i)).slice(0, 6), t.id);
};
for (const t of textos) {
  const todos = [...new Set([...t.links, ...t.verbetes])];
  for (const i of todos) {
    assert.ok(ids.has(i), t.id + ' → ' + i);
    assert.ok((await textosDoVerbete(i, textos.length)).includes(t), t.id);
  }
  conferirQuadro(t, (await verbetesDoTexto(t.colecao, t.id)).map(v => v.id));
  if (process.argv.includes('--listar')) console.log(t.colecao, t.id, todos.join(' '));
}
const verificar = (rotulo, encontrados, sim, nao) => {
  for (const i of sim.split(' ').filter(Boolean)) assert.ok(encontrados.includes(i), rotulo + ' sem ' + i);
  for (const i of nao.split(' ').filter(Boolean)) assert.ok(!encontrados.includes(i), rotulo + ' com ' + i);
};
const casos = [
  ['conselho-de-seguranca-da-onu-vota', 'monusco conselho-de-seguranca-da-onu mandato-de-missao-de-paz resolucao-onu cessar-fogo', 'resolucao mandato'],
  ['conselho-europeu-nomeia', 'banco-central-europeu conselho-do-bce conselho-europeu conselho-da-uniao-europeia parlamento-europeu', 'banco-central conselho-da-europa governador mandato uniao'],
  ['india-e-uniao-europeia', 'congresso-nacional-indiano comissao-europeia acordo-de-livre-comercio aplicacao-provisoria cbam uniao-europeia', 'congresso-nacional uniao'],
  ['fed-de-warsh', 'banco-central federal-reserve fomc copom indice-pce', 'mandato banco-central-europeu'],
  ['carney-descarta', 'grupo-dos-vinte conselho-de-estabilidade-financeira mercosul', 'banco-central'],
  ['uniao-africana-lamenta', 'uniao-africana uniao-europeia sherpa grupo-dos-vinte', 'uniao'],
  ['senado-de-thune', 'shutdown resolucao-de-continuidade', 'sancao resolucao senado-federal'],
  ['china-convoca', 'congresso-dos-estados-unidos', 'congresso-nacional deputado senador'],
  ['colombia-governo', 'concertacao-salarial-colombia', 'salario-minimo'],
  ['coreia-do-sul', 'tribunal-constitucional-coreia-do-sul supremo-tribunal-federal', 'impeachment'],
  ['david-lisnard', 'conselho-constitucional-franca', 'agenda'],
  ['eisenkot-e-o-novo', 'knesset primeiro-ministro', 'congresso-nacional'],
  ['fachin-pauta-adi-5911', 'destaque-stf acao-direta-de-inconstitucionalidade relator-tribunais', 'destaque relator plenario'],
  ['fachin-remarca-adi-5911', 'destaque-stf acao-direta-de-inconstitucionalidade relator-tribunais', 'destaque relator plenario'],
];
for (const [prefixo, sim, nao] of casos) {
  const t = textos.find(v => v.id.startsWith(prefixo));
  assert.ok(t, prefixo);
  verificar(prefixo, t.verbetes, sim, nao);
  if (prefixo.includes('5911')) assert.ok(t.links.includes('destaque-stf'));
}
verificar('tradições jurídicas nas Notas', [...verbetesNoTexto('O Canadá reúne common law e civil law.', lista, 'notas').keys()], 'common-law civil-law', '');
const frases = [
  ['No common law, o tribunal aplicou o precedente.', 'common-law precedente', 'civil-law'],
  ['A tradição do civil law', 'civil-law', 'common-law'],
  ['O Código Civil e o processo civil', '', 'common-law civil-law'],
  ['O STJ aplicou o distinguishing.', 'distincao', 'superacao'],
  ['O tribunal adotou a técnica de overruling.', 'superacao', 'distincao'],
  ['A distinção entre o caso e o precedente', 'distincao', 'superacao'],
  ['Superação do precedente', 'superacao', 'distincao'],
  ['Foram publicados precedentes qualificados.', 'precedente', ''],
  ['A distinção por sexo e a superação da crise.', '', 'distincao superacao'],
  ['A PGR se manifestou.', 'procuradoria-geral-da-republica', 'procurador-geral-da-republica'],
  ['O PGR se manifestou.', 'procurador-geral-da-republica', 'procuradoria-geral-da-republica'],
  ['PGR', '', 'procurador-geral-da-republica procuradoria-geral-da-republica'],
  ['O Senado aprovou o PDL 136/2024.', 'projeto-de-decreto-legislativo', 'decreto-legislativo'],
  ['O Decreto Legislativo 269/2026 foi promulgado.', 'decreto-legislativo', 'projeto-de-decreto-legislativo'],
  ['Um banco central define juros.', 'banco-central-instituicao', 'banco-central'],
  ['Bacen e BCB', 'banco-central', 'banco-central-instituicao'],
  ['Banco Central do Brasil', 'banco-central', 'banco-central-instituicao'],
  ['Banco Central Europeu', 'banco-central-europeu', 'banco-central banco-central-instituicao'],
  ['Banco central de Portugal', '', 'banco-central'],
  ['Conselho da UE', 'conselho-da-uniao-europeia', 'conselho-europeu uniao uniao-europeia'],
  ['Conselho da Europa', 'conselho-da-europa', 'conselho-europeu conselho-da-uniao-europeia'],
  ['A União Europeia e a União Africana', 'uniao-europeia uniao-africana', 'uniao'],
  ['A União e os estados', 'uniao', 'uniao-europeia'],
  ['O Senado aprovou uma resolução.', 'resolucao', 'resolucao-onu'],
  ['Resolução do CNJ', 'resolucao-agencias-e-conselhos', 'resolucao'],
  ['Resolução do Conselho de Segurança da ONU', 'resolucao-onu', 'resolucao'],
  ['Mandato eletivo', 'mandato-eletivo', 'mandato mandato-de-missao-de-paz'],
  ['Mandato parlamentar', 'mandato', 'mandato-de-missao-de-paz'],
  ['Mandato da MONUSCO', 'mandato-de-missao-de-paz monusco', 'mandato'],
  ['Mandato duplo do Fed', 'federal-reserve', 'mandato'],
  ["O Senado aprovou resolução de conflitos", "", "resolucao"],
  ["O Banco Central do Brasil reuniu o Copom. O BCE divulgou os juros.", "banco-central banco-central-europeu copom", "banco-central-instituicao"],
  ["O Banco Central da Argentina e o Banco Central Europeu", "banco-central-europeu", "banco-central"],
  ["O BC divulgou a Selic.", "banco-central taxa-selic", "taxa"],
  ["A União estável não é união aduaneira.", "", "uniao"],
  ["O STF marcou o julgamento. O destaque do dia foi a sessão.", "", "destaque destaque-stf"],
  ["O Conselho da União Europeia", "conselho-da-uniao-europeia", "uniao conselho-europeu"],
  ["A taxa de mortalidade e a intervenção do Poder Judiciário", "", "taxa intervencao"],
  ['O deputado pediu destaque para votar em separado.', 'destaque', 'destaque-stf'],
  ['No STF o ministro pediu destaque.', 'destaque-stf', 'destaque'],
  ['O destaque da sessão virtual do STF foi o voto.', '', 'destaque destaque-stf'],
  ['O deputado pediu destaque. O ministro do STF pediu destaque.', 'destaque destaque-stf', ''],
  ['PL 123 e MP 456', 'projeto-de-lei medida-provisoria', 'ministerio-publico'],
  ['O MP ouviu o PL.', '', 'ministerio-publico medida-provisoria projeto-de-lei'],
  ['<!-- STF e MONUSCO --> [leia](https://example.org/BCE) e bce', '', 'monusco banco-central-europeu supremo-tribunal-federal'],
  ['A taxa de juros e o tema do encontro', '', 'taxa tema'],
  ['O estoque da dívida cresceu com a rolagem.', 'estoque rolagem-da-divida', 'fluxo'],
  ['O déficit é um fluxo que aumenta a dívida.', 'fluxo', 'estoque'],
  ['O estoque de medicamentos e o fluxo de caixa da empresa.', '', 'estoque fluxo'],
  ['O fluxo de caixa comporta a dívida.', '', 'fluxo'],
  ['A rolagem da página ficou lenta.', '', 'rolagem-da-divida'],
  ['A dívida da empresa aumentou enquanto o estoque de medicamentos diminuiu.', '', 'estoque'],
  ['A dívida da empresa aumentou e o estoque diminuiu.', '', 'estoque'],
  ['A rolagem da página apresenta os dados da dívida pública.', '', 'rolagem-da-divida'],
  ['A rolagem da dívida das empresas ficou mais cara.', '', 'rolagem-da-divida'],
  ['O refinanciamento da dívida dos estados foi aprovado.', '', 'rolagem-da-divida'],
  ['É a chamada rolagem da dívida.', 'rolagem-da-divida', ''],
  ['O estoque total da dívida e o estoque de precatórios.', 'estoque', ''],
  ['O estoque ou o fluxo diário do cliente chega a US$ 10 mil.', '', 'estoque fluxo'],
  ['O fluxo de pacientes caiu com o déficit do hospital.', '', 'fluxo'],
  ['A Comissão de Constituição e Justiça e de Cidadania', 'comissao-de-constituicao-e-justica', 'cidadania'],
  ['A Confederação dos Estados do Sahel reúne três países.', 'confederacao', 'federacao'],
  ['Qual é a diferença entre federação e confederação?', 'confederacao', ''],
  ['As confederações de Estados soberanos são raras.', 'confederacao', ''],
  ['A Confederação Nacional da Indústria e a Confederação Nacional de Municípios', '', 'confederacao'],
  ['A Confederação Brasileira do Desporto Escolar e as confederações patronais', '', 'confederacao'],
  ['A Confederação de Trabalhadores da Colômbia assinou o acordo.', '', 'confederacao'],
  ['A Mesa é eleita em escrutínio secreto, e houve segundo escrutínio.', 'escrutinio', ''],
  ['O contrato ficou sob o escrutínio da imprensa.', '', 'escrutinio'],
  ['O tribunal pagou precatórios e requisições de pequeno valor (RPV).', 'precatorio requisicao-de-pequeno-valor', ''],
  ['O projeto muda a estabilidade dos servidores.', 'estabilidade-do-servidor-publico', ''],
  ['A estabilidade de preços e o Conselho de Estabilidade Tecnológica', '', 'estabilidade-do-servidor-publico'],
  ['O Ministério da Fazenda anunciou o plano.', 'ministerio-da-fazenda', 'ministerio'],
  ['O Ministério da Fazenda do Japão divulgou os dados.', '', 'ministerio-da-fazenda'],
  ['O empregado público e o servidor público são agentes públicos.', 'empregado-publico servidor-publico agente-publico', ''],
  ['A apuração cita as condutas vedadas a agentes públicos.', 'condutas-vedadas-a-agentes-publicos', 'agente-publico'],
  ['O STF julgou a prescrição da improbidade administrativa.', 'prescricao-da-improbidade-administrativa', 'improbidade-administrativa'],
  ['A Fundação Oswaldo Cruz é uma fundação pública.', 'fundacao-publica', ''],
  ['O concurso público terá 950 vagas para o Ibama.', 'concurso-publico', ''],
  ['Os aprovados em concursos públicos aguardam a nomeação.', 'concurso-publico', ''],
  ['A escola abriu um concurso de fotografia.', '', 'concurso-publico'],
  ['A prefeitura abriu um concurso público de projetos de arquitetura.', '', 'concurso-publico'],
  ['O órgão lançou um concurso público de monografias.', '', 'concurso-publico'],
  ['O concurso público de inovação recebe propostas.', '', 'concurso-publico'],
  ['Abriu o concurso público de obras literárias.', '', 'concurso-publico'],
  ['O concurso público para escolha de logomarca terminou.', '', 'concurso-publico'],
  ['O concurso público para a escolha da logomarca terminou.', '', 'concurso-publico'],
  ['O concurso público para professor terá 200 vagas.', 'concurso-publico', ''],
  ['O concurso de crimes aumenta a pena.', '', 'concurso-publico'],
  ['O partido apresentou um pedido de destaque na Câmara.', 'destaque', 'destaque-stf'],
  ['O plenário do Senado rejeitou os pedidos de destaque.', 'destaque', 'destaque-stf'],
  ['O destaque da edição é a votação na Câmara.', '', 'destaque destaque-stf'],
  ['No STF, o ministro fez um pedido de destaque.', 'destaque-stf', 'destaque'],
  ['A decisão fez coisa julgada formal.', 'coisa-julgada-formal', 'coisa-julgada-material'],
  ['A coisa julgada material impede nova ação.', 'coisa-julgada-material', 'coisa-julgada-formal'],
  ['A lei não prejudicará a coisa julgada.', '', 'coisa-julgada-formal coisa-julgada-material'],
  ['A lei respeita o ato jurídico perfeito e o direito adquirido.', 'ato-juridico-perfeito direito-adquirido', ''],
  ['O ato foi perfeito, e o jurídico da empresa aprovou.', '', 'ato-juridico-perfeito'],
  ['O Brasil concedeu o agrément ao novo embaixador.', 'agrement', ''],
  ['O governo deu o agrement ao embaixador indicado.', 'agrement', ''],
  ['O credor pediu o cumprimento de sentença.', 'cumprimento-de-sentenca', ''],
  ['O réu iniciou o cumprimento da pena.', '', 'cumprimento-de-sentenca'],
  ['A União propôs ação rescisória no tribunal.', 'acao-rescisoria', ''],
  ['As ações rescisórias têm prazo de dois anos.', 'acao-rescisoria', ''],
  ['O contrato prevê uma cláusula rescisória.', '', 'acao-rescisoria'],
];
for (const [s, sim, nao] of frases) verificar(s, [...verbetesNoTexto(s, lista, 'analises').keys()], sim, nao);
for (const v of colecao('videos')) {
  const encontrados = verbetesNoTexto([v.data.titulo, v.data.resumo, v.body].join('\n'), lista, 'analises');
  if (v.id.includes('especies')) verificar(v.id, [...encontrados.keys()], 'lei-complementar medida-provisoria decreto-legislativo', 'resolucao-onu');
}
console.log({verbetes: verbetes.length, textos: textos.length, videos: colecao('videos').length, casos: casos.length, frases: frases.length});

// Após npm run build, compare os destinos do HTML com os do mecanismo.
if (process.argv.includes('--dist')) {
  const ler = rota => readFileSync('dist/' + rota + '/index.html', 'utf8');
  const rotas = {analises:'avulsos', notas:'notas-verbais', decisis:'stare-decisis', iura:'iura-novit-curia', obiter:'obiter-dictum'};
  const indice = ler('glossario');
  for (const v of verbetes) {
    assert.ok(indice.includes('href="/glossario/' + v.id + '/"'), v.id);
    assert.match(ler('glossario/' + v.id), /class="qp-verbete-definicao"/, v.id);
  }
  assert.match(indice, /data-busca="[^"]*banco central do brasil[^"]*bacen/);
  for (const t of textos) {
    const pagina = ler(rotas[t.colecao] + '/' + t.id);
    const quadro = pagina.match(/<aside class="qp-no-glossario"[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? '';
    const destinos = [...quadro.matchAll(/href="\/glossario\/([^/"]+)\/"/g)].map(m => m[1]);
    conferirQuadro(t, destinos);
  }
  console.log('HTML conferido para todos os verbetes e quadros No glossário.');
}
