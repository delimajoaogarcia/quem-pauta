// Ensaio de ponta a ponta dos três geradores (avulsos, Iura Novit Curia, Stare decisis) com
// respostas de IA inventadas, que trazem de propósito links para o antigo glossário.
// Roda numa cópia temporária do repositório, com o SDK e a rede trocados por versões de mentira:
// não chama a API, não acessa a internet e não grava nada no repositório.
//
//   (antes, uma vez: npm ci em automacao/avulsos, automacao/iura-novit-curia e automacao/stare-decisis)
//   node automacao/ensaio/ensaio.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { removerLinksGlossario, ehEnderecoDoGlossario } from '../glossario.mjs';
import { CONGRESSO, PAGINA, ATO, INFORMATIVO } from './cenarios.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const GERADORES = ['avulsos', 'iura-novit-curia', 'stare-decisis'];
const PASTAS = { avulsos: 'analises', 'iura-novit-curia': 'iura', 'stare-decisis': 'decisis' };

// ---------- cópia temporária ----------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'qp-ensaio-'));
fs.cpSync(path.join(RAIZ, 'automacao'), path.join(TMP, 'automacao'), { recursive: true, filter: (f) => !f.includes('node_modules') });
for (const g of GERADORES) {
  const real = path.join(RAIZ, 'automacao', g, 'node_modules');
  if (!fs.existsSync(real)) throw new Error(`falta rodar "npm ci" em automacao/${g}`);
  const falso = path.join(TMP, 'automacao', g, 'node_modules');
  fs.mkdirSync(path.join(falso, '@anthropic-ai'), { recursive: true });
  for (const n of fs.readdirSync(real)) if (n !== '@anthropic-ai') fs.symlinkSync(path.join(real, n), path.join(falso, n));
  fs.cpSync(path.join(AQUI, 'sdk-falso'), path.join(falso, '@anthropic-ai/sdk'), { recursive: true });
  fs.cpSync(path.join(RAIZ, 'src/content', PASTAS[g]), path.join(TMP, 'src/content', PASTAS[g]), { recursive: true });
}
fs.symlinkSync(path.join(RAIZ, 'automacao/iura-novit-curia/node_modules'), path.join(TMP, 'automacao/ensaio/node_modules'));
// Pasta de verbetes simulada: não pode reativar o catálogo
fs.mkdirSync(path.join(TMP, 'src/content/glossario'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'src/content/glossario/veto.md'), '---\ntermo: Veto\nsigla: ""\narea: Legislativo\n---\nRecusa do presidente a um projeto.\n');
const ESTADO = path.join(TMP, 'automacao/stare-decisis/estado.json');
const estadoOriginal = fs.readFileSync(ESTADO, 'utf8');

// ---------- cenários ----------
const edicao1240 = { id: '1240', tribunal: 'STF', publicacao: 'Informativo STF', edicao: '1240', url: INFORMATIVO, pagina: INFORMATIVO };
const CENARIOS = [
  { nome: 'avulsos-sem-revisao', gerador: 'avulsos', permitido: PAGINA, env: { TEMA: 'Ato de ensaio', PODER: 'Executivo', PAGINAS: PAGINA, REVISAR: '0', MODELO: 'fable' } },
  { nome: 'avulsos-com-revisao', gerador: 'avulsos', permitido: PAGINA, env: { TEMA: 'Ato de ensaio', PODER: 'Executivo', PAGINAS: PAGINA, REVISAR: '1', MODELO: 'fable' } },
  { nome: 'avulsos-com-revisao-limpo', gerador: 'avulsos', permitido: PAGINA, env: { TEMA: 'Ato de ensaio', PODER: 'Executivo', PAGINAS: PAGINA, REVISAR: '1', MODELO: 'fable' } },
  { nome: 'iura-regular', gerador: 'iura-novit-curia', permitido: ATO, arquivo: '2026-12-28-dou.md', env: { DATA: '2026-12-28', INLABS_EMAIL: 'ensaio', INLABS_SENHA: 'ensaio' } },
  { nome: 'iura-extra', gerador: 'iura-novit-curia', permitido: ATO, arquivo: '2026-12-28-dou-extra.md', env: { DATA: '2026-12-28', INLABS_EMAIL: 'ensaio', INLABS_SENHA: 'ensaio' } },
  { nome: 'iura-regular-limpo', gerador: 'iura-novit-curia', permitido: ATO, arquivo: '2026-12-28-dou.md', env: { DATA: '2026-12-28', INLABS_EMAIL: 'ensaio', INLABS_SENHA: 'ensaio' } },
  { nome: 'stare-novo', gerador: 'stare-decisis', permitido: INFORMATIVO, env: {} },
  { nome: 'stare-lote-antigo', gerador: 'stare-decisis', permitido: INFORMATIVO, env: { AGENDA: '0 11 * * 1-5' },
    preparar: () => fs.writeFileSync(ESTADO, JSON.stringify({ ...JSON.parse(estadoOriginal), _lote: { id: 'lote_antigo', itens: { i0: { ed: edicao1240, fonte: 'stf', links: [INFORMATIVO, CONGRESSO] } } } })) },
  { nome: 'stare-novo-limpo', gerador: 'stare-decisis', permitido: INFORMATIVO, env: {} },
];

const destinos = (md) => [
  ...[...md.matchAll(/\]\(\s*<?([^)\s>]+)/g)].map((m) => m[1]),
  ...[...md.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?\s*$/gm)].map((m) => m[1]),
  ...[...md.matchAll(/href\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]),
];

function conferir(c, md, registro) {
  const sujo = !c.nome.endsWith('-limpo');
  const [, front, ...resto] = md.split(/^---\s*$/m);
  const depois = resto.join('---');
  const comentarios = [...depois.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]).join('\n');
  const corpo = depois.replace(/<!--[\s\S]*?-->/g, '');

  assert.match(front, /^rascunho: true$/m, 'o rascunho sai com rascunho: true');
  assert.doesNotMatch(front, /quempauta\.com\.br\/glossario|["' ]\/glossario/i, 'o frontmatter (título, resumo, fontes) não cita o antigo glossário');
  assert.deepEqual([...front.matchAll(/^\s+url: "?([^"\n]+)"?$/gm)].map((m) => m[1]).filter(ehEnderecoDoGlossario), [], 'nenhuma fonte aponta para o antigo glossário');
  assert.doesNotMatch(front, /\]\(/, 'título, destaque e resumo sem link');
  assert.deepEqual(destinos(corpo).filter(ehEnderecoDoGlossario), [], 'nenhum link do corpo aponta para o antigo glossário');
  for (const palavra of ['medida provisória', 'veto', 'sanção', 'decreto', '**lei complementar**']) assert.ok(corpo.includes(palavra), `as palavras ficaram: ${palavra}`);
  assert.ok(corpo.includes(`[glossário do Congresso](${CONGRESSO})`), 'o link do glossário oficial do Congresso ficou');
  assert.ok(corpo.includes(`[página oficial](${c.permitido})`), 'o link documental permitido ficou');
  assert.ok(!corpo.includes('exemplo.com') || !/\]\(https:\/\/exemplo\.com/.test(corpo), 'o link fora da lista permitida saiu');
  assert.doesNotMatch(corpo, /\]\(https:\/\/exemplo\.com/, 'o link fora da lista permitida saiu');
  assert.doesNotMatch(comentarios, /GLOSSÁRIO:|verbetes linkados|Termos com verbete/, 'sem o antigo relatório de verbetes');
  assert.equal(removerLinksGlossario(corpo).remocoes, 0, 'rodar a limpeza de novo não muda nada');
  if (sujo) {
    assert.match(comentarios, /5 link\(s\) para o antigo glossário retirado\(s\)/, 'o comentário conta as 5 retiradas');
    assert.match(comentarios, /NÃO PUBLICAR sem resolver: endereço do antigo glossário ainda no texto/, 'o endereço solto vira pendência');
    assert.match(comentarios, /NÃO PUBLICAR sem resolver: remissão a glossário/, 'a remissão vira pendência');
    if (c.gerador === 'avulsos') assert.match(comentarios, /fonte retirada da lista por apontar para o antigo glossário/, 'a fonte do glossário saiu de FONTES com aviso');
  } else {
    assert.doesNotMatch(comentarios, /antigo glossário|NÃO PUBLICAR/i, 'texto limpo não gera aviso');
    if (c.gerador === 'stare-decisis') assert.equal(comentarios.trim(), '', 'Stare: sem lacunas nem avisos, não há comentário');
  }
  for (const r of registro) {
    assert.doesNotMatch(r.sistema, /quempauta\.com\.br\/glossario|Verbetes \(termo|Links para o glossário do site/, 'o Sistema enviado não oferece verbetes');
  }
  if (c.nome !== 'stare-lote-antigo') assert.ok(registro.length > 0, 'houve chamada simulada à IA');
}

// ---------- rodada ----------
let falhas = 0;
for (const c of CENARIOS) {
  const pasta = path.join(TMP, 'src/content', PASTAS[c.gerador]);
  const antes = new Set(fs.readdirSync(pasta));
  const registro = path.join(TMP, `registro-${c.nome}.jsonl`);
  fs.writeFileSync(ESTADO, estadoOriginal);
  c.preparar?.();
  const r = spawnSync(process.execPath, ['--import', path.join(TMP, 'automacao/ensaio/rede.mjs'), 'gerar.mjs'], {
    cwd: path.join(TMP, 'automacao', c.gerador), encoding: 'utf8', timeout: 120000,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, MODO: 'gerar', ANTHROPIC_API_KEY: 'ensaio-sem-chave', ...c.env,
      ENSAIO: c.nome, ENSAIO_CENARIOS: path.join(TMP, 'automacao/ensaio/cenarios.mjs'), ENSAIO_REGISTRO: registro },
  });
  const novos = fs.readdirSync(pasta).filter((n) => !antes.has(n));
  try {
    assert.equal(r.status, 0, `o gerador terminou com erro:\n${r.stdout}\n${r.stderr}`);
    assert.equal(novos.length, 1, `esperava 1 rascunho novo, vieram ${novos.length}:\n${r.stdout}\n${r.stderr}`);
    if (c.arquivo) assert.equal(novos[0], c.arquivo);
    const chamadas = fs.existsSync(registro) ? fs.readFileSync(registro, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    const md = fs.readFileSync(path.join(pasta, novos[0]), 'utf8');
    conferir(c, md, chamadas);
    console.log(`ok    ${c.nome}  (${novos[0]}, ${chamadas.length} chamada(s) simulada(s))`);
    if (process.env.MOSTRAR === c.nome) console.log(`\n${md}\n`);
  } catch (e) {
    falhas++;
    console.log(`FALHA ${c.nome}: ${e.message}`);
    if (process.env.MOSTRAR === c.nome) console.log(`${r.stdout}\n${r.stderr}\n${novos[0] ? fs.readFileSync(path.join(pasta, novos[0]), 'utf8') : ''}`);
  }
  for (const n of novos) fs.rmSync(path.join(pasta, n));
}
// Nada pode ter sido gravado no repositório de verdade
fs.rmSync(TMP, { recursive: true, force: true });
console.log(falhas ? `\n${falhas} cenário(s) com falha.` : `\nOs ${CENARIOS.length} cenários passaram.`);
process.exit(falhas ? 1 : 0);
