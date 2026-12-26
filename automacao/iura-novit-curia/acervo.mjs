// Acervo de legislação do Rescripsit: anota, sem IA, os atos do DOU que alteram ou revogam uma das normas
// de acervo-legislacao.json. O registro vai para lidos/acervo/AAAA-MM-DD.json e só avisa o que conferir;
// o texto consolidado continua vindo do Portal da Legislação. Na dúvida, anota (um aviso a mais custa pouco).
import fs from 'node:fs/promises';
import path from 'node:path';
import { especieDe } from './filtro.mjs';

export const carregarAcervo = async () => {
  const { normas } = JSON.parse(await fs.readFile(new URL('./acervo-legislacao.json', import.meta.url), 'utf8'));
  return new Map(normas.map((n) => { const [tipo, numero, ano] = n.split(':'); return [`${tipo}:${numero}`, ano]; }));
};

const NOMES = {
  'lei.complementar': 'Lei Complementar', 'decreto.lei': 'Decreto-Lei', 'medida.provisoria': 'Medida Provisória',
  'emenda.constitucional': 'Emenda Constitucional', decreto: 'Decreto', lei: 'Lei',
};
const tipoDe = (s) => /complementar/i.test(s) ? 'lei.complementar' : /decretos?-leis?/i.test(s) ? 'decreto.lei'
  : /medida/i.test(s) ? 'medida.provisoria' : /emenda/i.test(s) ? 'emenda.constitucional'
  : /decreto/i.test(s) ? 'decreto' : 'lei';

const CABECA = /(?<![\p{L}-])(Leis? Complementar(?:es)?|Decretos?-Leis?|Medidas? Provis[óo]rias?|Emendas? Constituciona(?:l|is)|Decretos?|Leis?)\s+(?:Federa(?:l|is)\s+)?n\.?\s?[º°o]s?\.?\s*/giu;
const ITEM = /^(\d{1,3}(?:\.\d{3})+|\d+)(-[0-9A-Z]+(?![\p{L}]))?(?:\s*,?\s+de\s+(?:\d{1,2}\s?[º°o]?\.?\s+de\s+\p{L}+\s+de\s+)?(\d{4})|\s*\/\s*(\d{4}))?/iu;
const SEPARADOR = /^(?:\s*\([^)]*\))?(?:\s*[,;]?\s*e\s+|\s*,\s*)(?:[ao]s?\s+)?(?:n\.?\s?[º°o]s?\.?\s*)?(?=\d)/i;

// Todas as normas numeradas citadas no trecho, inclusive em enumerações ("Leis nºs 8.212, de ..., e 8.213, de ...")
export function referencias(trecho) {
  const achadas = [];
  for (const m of trecho.matchAll(CABECA)) {
    const tipo = tipoDe(m[1]);
    let pos = m.index + m[0].length;
    for (let primeiro = true; ; primeiro = false) {
      const item = ITEM.exec(trecho.slice(pos));
      // Na enumeração, só conta o número seguido do ano (evita ler "5º" ou "20 anos" como norma)
      if (!item || (!primeiro && !(item[3] || item[4]))) break;
      achadas.push({ tipo, numero: item[1].replace(/\./g, '') + (item[2] ?? '').toUpperCase(), ano: item[3] ?? item[4] ?? '', indice: m.index });
      pos += item[0].length;
      const sep = SEPARADOR.exec(trecho.slice(pos));
      if (!sep) break;
      pos += sep[0].length;
    }
  }
  return achadas;
}

const VERBOS = /(?<![\p{L}])(altera(?:m|ndo)?|revoga(?:m|ndo)?|acrescenta(?:m|ndo)?|acresce(?:m)?|modifica(?:m)?|insere(?:m)?|inclui(?:r)?|restabelece(?:m)?|prorroga(?:m)?|d[áa] nova reda[çc][ãa]o)(?![\p{L}])/giu;
const MUDA_REDACAO = /passa(?:m)? a (?:vigorar|ter)|(?:fica(?:m)?|[ée]|s[ãa]o) acrescid|acrescente(?:m)?-se/i;
const REVOGA = /revoga(?:m)?-se|fica(?:m)? (?:expressamente )?revogad|[ée] revogad|s[ãa]o revogad/i;
// "...redução prevista no art. 4º da Lei Complementar nº 224" só cita a norma
const SO_CITA = /(?:previst[ao]s?|de que trata(?:m)?|a que se refere(?:m)?|nos termos|na forma|disposto)\s+(?:n[oa]s?\s+|d[oa]s?\s+)?(?:arts?\.[^;]{0,40}?d[ao]s?\s+)?$/i;
const QUE_PODEM_ALTERAR = ['Emenda Constitucional', 'Lei Complementar', 'Lei', 'Medida Provisória', 'Decreto Legislativo', 'Decreto'];

export function normasAfetadas(ato, acervo) {
  const especie = especieDe(ato);
  if (!QUE_PODEM_ALTERAR.includes(especie) && !/retifica/i.test(ato.tipo)) return [];
  const achados = new Map(); // norma -> conjunto de ações
  const anotar = (ref, acao) => {
    const ano = acervo.get(`${ref.tipo}:${ref.numero}`);
    if (!ano || (ref.ano && ref.ano !== ano)) return;
    const nome = `${NOMES[ref.tipo]} nº ${ref.numero.replace(/^\d+/, (n) => Number(n).toLocaleString('pt-BR'))}/${ano}`;
    if (!achados.has(nome)) achados.set(nome, new Set());
    achados.get(nome).add(acao);
  };

  // O próprio ato é norma do acervo: partes vetadas promulgadas ou retificação
  const propria = referencias(ato.identifica.replace(/\s+/g, ' '))[0];
  if (propria) anotar(propria, 'nova publicação (veto derrubado ou retificação)');
  const outra = (ref) => !(propria && ref.tipo === propria.tipo && ref.numero === propria.numero);

  if (especie === 'Emenda Constitucional') achados.set('Constituição Federal de 1988', new Set(['altera']));

  const ementa = ato.ementa.replace(/\s+/g, ' ');
  const verbos = [...ementa.matchAll(VERBOS)];
  for (const ref of referencias(ementa).filter(outra)) {
    const verbo = verbos.filter((v) => v.index < ref.indice).at(-1);
    if (verbo && !SO_CITA.test(ementa.slice(0, ref.indice))) anotar(ref, /^revoga/i.test(verbo[1]) ? 'revoga' : 'altera');
  }

  let emRevogacao = false;
  for (const linha of ato.texto.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    if (/^["“]/.test(linha)) continue; // redação nova transcrita: cita outras normas sem alterá-las
    // "alterada pela Lei nº X" conta a história da norma, não muda a Lei X
    const citadas = (t) => referencias(t).filter((r) => outra(r) && !/pel[ao]s? $/i.test(t.slice(0, r.indice)));
    const muda = MUDA_REDACAO.exec(linha);
    if (REVOGA.test(linha)) {
      for (const ref of citadas(linha)) anotar(ref, 'revoga');
      emRevogacao = linha.endsWith(':');
    } else if (emRevogacao && !/^(?:Art\.|Bras[íi]lia)/.test(linha)) {
      for (const ref of citadas(linha)) anotar(ref, 'revoga');
    } else {
      emRevogacao = false;
      if (muda) {
        const antes = citadas(linha.slice(0, muda.index));
        for (const ref of antes.length ? antes : citadas(linha)) anotar(ref, 'altera');
      }
    }
  }
  return [...achados].map(([norma, acoes]) => ({ norma, acao: [...acoes].sort().join(' e ') }));
}

export const atosDoAcervo = (atos, acervo) => atos
  .map((a) => ({ id: a.id, identifica: a.identifica.replace(/\s+/g, ' '), ementa: a.ementa.replace(/\s+/g, ' ').slice(0, 400), link: a.link, normas: normasAfetadas(a, acervo) }))
  .filter((a) => a.normas.length);

// Junta ao que já foi anotado no dia; não cria arquivo quando não há nada
export async function anotar(achados, arquivo) {
  if (!achados.length) return;
  const antes = JSON.parse(await fs.readFile(arquivo, 'utf8').catch(() => '[]'));
  const porId = new Map([...antes, ...achados].map((a) => [a.id, a]));
  await fs.mkdir(path.dirname(arquivo), { recursive: true });
  await fs.writeFile(arquivo, `${JSON.stringify([...porId.values()], null, 1)}\n`);
}
