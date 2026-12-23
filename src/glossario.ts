// Ligações entre o glossário e os textos do site, calculadas no build.
import { getCollection, type CollectionEntry } from 'astro:content';
import { SECOES, type Colecao } from './og/secoes';

export type Verbete = CollectionEntry<'glossario'>;
export type TextoComVerbetes = {
  colecao: Colecao; id: string; titulo: string; href: string; data: Date; verbetes: string[]; links: string[];
  // Ocorrências de cada verbete no texto e verbetes do título, para ordenar o bloco Na pauta por relevância
  ocorrencias: Record<string, number>; noTitulo: string[];
};

const L = 'A-Za-zÀ-ÿ0-9';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const palavra = (s: string, flags: string) => new RegExp(`(?<![${L}])${esc(s)}(?![${L}])`, flags);

// A ordem de preferência é a extensão da ocorrência, não a do título da página.
// Mesmo uma expressão descartada protege seus componentes de associações indevidas.
const variantes: Record<string, string[]> = {
  'distincao': ['distinguishing', 'distinção de precedente', 'distinção do precedente', 'distinção entre o caso e o precedente'],
  'superacao': ['overruling', 'superação de precedente', 'superação do precedente', 'superação da tese jurídica'],
  'precedente': ['precedente qualificado', 'precedentes qualificados'],
  'comissao-de-constituicao-e-justica': ['Comissão de Constituição e Justiça e de Cidadania', 'CCJC'],
  'resolucao': ['resoluções'],
  'banco-central': ['Bacen', 'Banco Central brasileiro', 'BC'],
  'banco-central-instituicao': ['bancos centrais'],
  'federal-reserve': ['banco central dos Estados Unidos', 'banco central estadunidense', 'banco central dos EUA'],
  'uniao-europeia': ['UE'],
  'conselho-da-uniao-europeia': ['Conselho da UE'],
  'conselho-do-bce': ['Conselho do Banco Central Europeu'],
  'zona-do-euro': ['área do euro'],
  'conselho-de-seguranca-da-onu': ['Conselho de Segurança das Nações Unidas', 'Conselho de Segurança da Organização das Nações Unidas'],
  'operacao-de-paz': ['missão de paz', 'missões de paz', 'operações de paz', 'operação de manutenção da paz'],
  'mandato-de-missao-de-paz': ['mandato da missão de paz'],
  'resolucao-onu': ['resolução das Nações Unidas'],
  'acordo-de-livre-comercio': ['acordo de livre-comércio'],
  'sherpa': ['sherpas'],
  'tarifa-de-importacao': ['tarifa', 'tarifas'],
  'entrada-em-vigor': ['entrada em vigor'],
  'conselho-constitucional-franca': ['Conselho Constitucional'],
  'tribunal-constitucional-coreia-do-sul': ['Tribunal Constitucional'],
  'concertacao-salarial-colombia': ['Comissão Permanente de Concertação de Políticas Salariais e Trabalhistas'],
  'taxa-selic': ['Selic'],
  'rolagem-da-divida': ['rolagem', 'rolagem da dívida pública', 'refinanciamento da dívida', 'refinanciamento da dívida pública'],
  'destaque-stf': ['destaque no STF'],
  'advocacia-geral-da-uniao': ['advogado-geral da União', 'advogada-geral da União'],
  'relator': ['relatora'],
  'emenda-constitucional': ['EC'],
  'lei-complementar': ['LC'],
  'projeto-de-lei': ['PL'],
  'medida-provisoria': ['MP'],
  'requisicao-de-pequeno-valor': ['requisição judicial de pequeno valor', 'requisições judiciais de pequeno valor'],
  'estabilidade-do-servidor-publico': ['estabilidade do servidor', 'estabilidade dos servidores', 'estabilidade no serviço público'],
  'prescricao-da-improbidade-administrativa': ['prescrição da improbidade', 'prescrição da ação de improbidade', 'prescrição das ações de improbidade'],
  // A grafia francesa fica no texto; a forma sem acento só serve para reconhecer a palavra.
  'agrement': ['agrement'],
};

// O filtro da lista também reconhece formas alternativas como Bacen.
export function nomesParaBusca(v: Verbete) {
  return [v.data.termo, v.data.sigla, ...(variantes[v.id] ?? [])].filter(Boolean).join(' ');
}

// Plural do núcleo do termo ("precatórios", "medidas provisórias", "tribunais de justiça").
// Só muda as palavras antes da primeira preposição; termos com hífen ou sigla ficam como estão.
const preposicoes = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'ou', 'em', 'no', 'na', 'à', 'ao', 'por', 'para', 'sobre', 'entre', 'contra']);
// Plurais que a regra geral erraria. "não" fica como está ("organizações não governamentais").
const pluraisIrregulares: Record<string, string> = {
  'não': 'não', 'acórdão': 'acórdãos', 'cidadão': 'cidadãos', 'órgão': 'órgãos', 'irmão': 'irmãos',
  'cristão': 'cristãos', 'mão': 'mãos', 'órfão': 'órfãos', 'alemão': 'alemães', 'capitão': 'capitães',
  'escrivão': 'escrivães', 'tabelião': 'tabeliães', 'pão': 'pães', 'juiz': 'juízes', 'país': 'países',
};
const comCaixa = (modelo: string, w: string) => modelo[0] === modelo[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;
const pluralPalavra = (w: string) =>
  pluraisIrregulares[w.toLowerCase()] ? comCaixa(w, pluraisIrregulares[w.toLowerCase()])
  : /^[A-ZÀ-Ý0-9]+$/.test(w) || /-/.test(w) ? undefined
  : /ão$/i.test(w) ? w.slice(0, -2) + 'ões'
  : /[rz]$/i.test(w) ? w + 'es'
  : /[aeo]l$/i.test(w) ? w.slice(0, -1) + 'is'
  : /m$/i.test(w) ? w.slice(0, -1) + 'ns'
  : /[aeiouáéíóú]$/i.test(w) ? w + 's'
  : undefined;
export function plural(termo: string): string | undefined {
  const palavras = termo.trim().split(/\s+/);
  const fim = palavras.findIndex((w) => preposicoes.has(w.toLowerCase()));
  // "Administração direta e indireta": o plural exigiria mexer nos dois lados do "e"; fica sem plural.
  if (fim !== -1 && ['e', 'ou'].includes(palavras[fim].toLowerCase())) return;
  const nucleo = fim === -1 ? palavras : palavras.slice(0, fim);
  if (!nucleo.length) return;
  const plurais = nucleo.map(pluralPalavra);
  if (plurais.some((w) => !w)) return;
  return [...plurais, ...palavras.slice(nucleo.length)].join(' ');
}

type Padrao = { id: string; internacional: boolean; re: RegExp; tamanho: number };
function padroes(verbetes: Verbete[]): Padrao[] {
  // Um plural gerado nunca toma o lugar de um termo ou variante já cadastrado em outro verbete.
  const jaUsados = new Set(verbetes.flatMap(({ id, data }) => [data.termo, ...(variantes[id] ?? [])].map((t) => t.trim().toLowerCase())));
  return verbetes.flatMap(({ id, data }) => {
    const termos = new Set([data.termo.trim(), ...(variantes[id] ?? [])]);
    const p = plural(data.termo);
    if (p && !jaUsados.has(p.toLowerCase())) termos.add(p);
    if (data.sigla && data.sigla.trim().length >= 3) termos.add(data.sigla.trim());
    return [...termos].map(t => ({
      id, internacional: data.area === 'Internacional', tamanho: t.length,
      re: palavra(t, t === data.sigla || /^[A-Z0-9]+$/.test(t) ? 'g' : 'gi'),
    }));
  }).sort((a, b) => b.tamanho - a.tamanho);
}

// Para termos ambíguos, exigir indicação do sentido do verbete na própria frase.
// Os links escolhidos pela redação entram separadamente, em ligacoes().
type Contexto = { antes: RegExp; depois: RegExp };
const contextos = new Map<string, Contexto>([
  ['destaque', {
    antes: /(?:bancada|deputad[oa]|senadora?|Câmara|Senado|Congresso|partido)[^.!?;\n]{0,60}\b(?:apresentou|pediu|aprovou|rejeitou|votou|requereu)\s+(?:(?:um|o)\s+)?$/iu,
    depois: /^\s+(?:para\s+(?:votar|votação|suprimir|(?:retirar|excluir|manter)\s+(?:(?:o|a|um|uma)\s+)?(?:trecho|emenda|artigo|dispositivo))|d[aeo]\s+(?:bancada|partido|deputad[oa]|senadora?|emenda)|supressivo|de\s+votação\s+em\s+separado)\b/iu,
  }],
  ['resolucao', {
    antes: /(?:Congresso(?: Nacional)?|Senado(?: Federal)?|Câmara(?: dos Deputados)?)\s+(?:aprova|aprovou|edita|editou|promulga|promulgou)\s+(?:(?:uma|a|o)\s+)?(?:projeto de\s+)?$/iu,
    depois: /^\s+(?:(?:n[º°.]?\s*)?\d+(?:\/\d+|,\s*de\s*\d+)?\s+)?(?:legislativa\b|d[ao]\s+(?:Congresso|Senado|Câmara dos Deputados)\b|\(?(?:PRC|PRS|PRN)\b)/iu,
  }],
  ['mandato', {
    antes: /(?:eleit[oa]|reeleit[oa])\s+para\s+(?:(?:um|o|seu|novo|primeiro|segundo|terceiro)\s+)*$/iu,
    depois: /^\s+(?:eletivo|eleitoral|parlamentar|presidencial|legislativo|(?:de|do|da)\s+(?:deputad[oa]|senadora?|vereadora?|prefeit[oa]|governadora?|presidente da República))\b/iu,
  }],
]);

const tribunal = /\b(?:STF|STJ|TRF|TST|TSE|Supremo|tribunal|ministr[oa] do STF|ministr[oa] do STJ|desembargador|julgamento|acórdão|ADI|ADPF|recurso especial|repercussão geral)\b/iu;
const legislativo = /\b(?:Câmara|Senado|deputad[oa]|senadora?|bancada|comissão de Constituição|PEC|PLP|Senado Federal|Congresso)\b/iu;
// Expressões que podem ocorrer em comparações com o Brasil, se a frase o indicar.
const brNotas = new Set(['lei-complementar', 'crime-de-responsabilidade']);
const stf = /\bSTF\b|Supremo Tribunal Federal/u;

// Contexto imediato de Estoque, Fluxo e Rolagem.
const complemento = /^\s+(?:[a-zà-ÿ]+\s+)?(?:d[aeo]s?|n[ao]s?)\s+/iu;
const complementoFiscal = /^\s+(?:(?:total|atual|bruto|líquido)\s+)?d[aeo]s?\s+(?:dívida|débitos da União|títulos (?:públicos|da dívida|do Tesouro)|precatórios|restos a pagar)(?![A-Za-zÀ-ÿ])/iu;
// Dívida privada, ou de estados e municípios com a União: outro assunto.
const dividaDeOutros = /^(?:\s+d[aeo]s?\s+dívidas?)?\s+(?:privada|bancária|d[aeo]s?\s+(?:empresas?|companhias?|famílias|estados|municípios|clube|consumidor(?:es)?))(?![A-Za-zÀ-ÿ])/iu;

function sentido(id: string, termo: string, antes: string, depois: string, texto: string, secao: Colecao, internacional: boolean): string | undefined {
  const frase = antes + termo + depois;
  const notas = secao === 'notas';
  const brasil = /\b(?:Brasil|brasileir[oa]s?|Copom|Selic|BCB|Bacen)\b/iu.test(frase);
  const onu = /\b(?:ONU|MONUSCO|CSNU|Nações Unidas)\b/u.test(frase);
  const judicial = tribunal.test(frase);
  const parlamento = legislativo.test(frase);
  const regra = contextos.get(id);
  // Até 45 caracteres de cada lado, sem passar de vírgula ou de oração com "enquanto", "mas" etc.
  const corte = /[,:()]|\s(?:enquanto|mas|porém|embora)\s/iu;
  const perto = (antes.split(corte).pop() ?? '').slice(-45) + termo + depois.split(corte)[0].slice(0, 45);
  if (/^(?:EC|LC|PL|MP)$/.test(termo) && (notas || !/^\s+(?:n[º°.]?\s*)?\d/u.test(depois))) return;
  switch (id) {
    case 'common-law':
    case 'civil-law':
    case 'distincao':
    case 'superacao':
    // Conceitos de desenho institucional, comuns a parlamentos de qualquer país.
    case 'bicameralismo':
    case 'camara-alta':
    case 'camara-baixa':
      return id;
    case 'procurador-geral-da-republica':
      if (termo === 'PGR') {
        if (/\b(?:a|da|na|pela|Procuradoria-Geral da República)\s+\(?$/iu.test(antes)) return 'procuradoria-geral-da-republica';
        if (!/\b(?:o|do|no|pelo|procurador-geral da República)\s+\(?$/iu.test(antes)) return;
      }
      break;
    case 'banco-central-instituicao':
      if (/^bancos /iu.test(termo) || /\b(?:um|qualquer|cada)\s+$/iu.test(antes)) return id;
      if (/^\s+(?:do|da|de|dos|das|europeu|americano|argentino|chinês|japonês|inglês|canadense)\b/iu.test(depois)) return;
      if (termo === 'Banco Central' && !notas && /(?:supervisão no|sistema de crédito do) $/iu.test(antes) &&
          /\b(?:STJ|Senado Federal|Senado|Câmara dos Deputados)\b/u.test(texto)) return 'banco-central';
      if (termo === 'Banco Central' && !notas && /Copom|Selic|BCB|BACEN|Banco Central do Brasil|Banco Central é uma autarquia/u.test(texto) &&
          !/Fed\b|BCE|banco central (?:d[aeo]|europeu)/iu.test(texto.replace(/Banco Central do Brasil/giu, ''))) return 'banco-central';
      if (brasil && !/\b(?:Fed|BCE|Estados Unidos)\b/u.test(frase)) return 'banco-central';
      return /^(?:B|b)anco central$/u.test(termo) && !notas ? id : undefined;
    case 'cupula':
      return /G20|chefes de (?:Estado|governo)|líderes de países/iu.test(frase) ? id : undefined;
    case 'banco-central':
      if (termo === 'BC' && !/Copom|Selic|Banco Central do Brasil|BCB|Bacen/u.test(frase)) return;
      return id;
    case 'conselho-monetario-nacional':
    case 'copom':
    case 'taxa-selic':
    case 'supremo-tribunal-federal':
      return id;
    case 'uniao':
      if (/União Europeia|União Africana/u.test(texto) && !/federal|estados|municípios|Distrito Federal|Brasil/iu.test(frase)) return;
      if (termo !== 'União' || /^\s+(?:europeia|africana|soviética|aduaneira|monetária|estável|sindical|entre|de|dos|das|brasil|nacional|econômica|civil)\b/iu.test(depois)) return;
      return !notas || /^\s*(?:,\s*(?:os )?estados|federal|e (?:os )?estados)\b/iu.test(depois) ? id : undefined;
    case 'camara-dos-deputados':
    case 'senado-federal':
    case 'presidente-da-republica':
      if (/^\s+(?:d[aeo]s? (?!Brasil\b|República Federativa do Brasil)|argentino|chileno|mexicano|francês|indiano)/iu.test(depois)) return;
      return !notas || brasil ? id : undefined;
    case 'governador':
    case 'congresso-nacional':
      if (id === 'congresso-nacional' && /^\s+d[ao]s? (?!Brasil\b)/iu.test(depois)) return;
      if (/^[- ](?:geral|indiano|africano|chinês|argentino|chileno|d[ao]s? (?:banco|BCE|Fed|banca)|de (?:Portugal|Israel))\b/iu.test(depois)) return;
      return !notas || /^\s+(?:brasileiro|do Brasil|do Distrito Federal|de um estado brasileiro)\b/iu.test(depois) ? id : undefined;
    case 'projeto-de-resolucao':
      if (/ONU|Conselho de Segurança|Assembleia Geral das Nações Unidas/u.test(frase)) return 'resolucao-onu';
      if (notas && !brasil) return;
      break;
    case 'resolucao':
      if (/^\s+de (?:conflitos|problemas|disputas)/iu.test(depois)) return;
      if (/^\s+(?:normativas? )?d[ao] (?:Agência Nacional|Conselho Monetário Nacional|Conselho Nacional de Justiça)\b/iu.test(depois)) return 'resolucao-agencias-e-conselhos';
      if (/^\s+(?:n[º°.]?\s*)?(?:\d+(?:\/\d+)?\s+)?(?:d[ao] )?(?:CNJ|CNMP|CMN|Anvisa|ANEEL|ANTT|Banco Central|Conselho Nacional de Justiça)\b/iu.test(depois) ||
          /\b(?:CNJ|CNMP|CMN|Anvisa|ANEEL|ANTT)\b.{0,35}(?:aprovou|editou|publicou) (?:a |uma )?$/iu.test(antes)) return 'resolucao-agencias-e-conselhos';
      if (/^\s+(?:do Conselho de Segurança (?:da ONU|das Nações Unidas)|da Assembleia Geral da ONU)\b/iu.test(depois) ||
          (onu && /\b(?:MONUSCO|CSNU|Conselho de Segurança|Assembleia Geral da ONU)\b/u.test(frase) && !parlamento)) return 'resolucao-onu';
      if (notas && /Conselho de Segurança da ONU/u.test(texto) && /MONUSCO|missão de paz/iu.test(texto) &&
          /^\s+(?:\d+\b|em vigor\b)/iu.test(depois) && /missão|mandato|cessar-fogo/iu.test(frase) && !parlamento) return 'resolucao-onu';
      if (notas && !brasil) return;
      break;
    case 'mandato':
      if (/^\s+(?:atual )?d[ao] (?:MONUSCO|missão de paz|missão da ONU)\b/iu.test(depois)) return 'mandato-de-missao-de-paz';
      if (notas && !brasil) return;
      if (/^\s+(?:dos|das) (?:senador(?:es|as)|deputad[oa]s|vereadore?s)\b/iu.test(depois)) return id;
      break;
    case 'destaque':
      if (!notas && /^\s+é o pedido para votar\b/iu.test(depois)) return id;
      if (stf.test(texto) && /STF|Supremo|ministr[oa]|julgamento|plenário|sessão|\bADI\b|relator/iu.test(frase) && !parlamento && !/^\s+(?:para votar|de bancada|supressivo|de votação)/iu.test(depois) && !/\b(?:STJ|TSE|TST)\b/u.test(frase) &&
          (/\b(?:pediu|solicitou|requereu|pedido de)\s+(?:o |um )?$/iu.test(antes) ||
           /^(?:,\s+que)?\s+(?:interrompe|retira|leva|tirou|levou)\b/iu.test(depois) && /virtual|presencial/iu.test(frase))) return 'destaque-stf';
      if (notas && !brasil) return;
      if (parlamento && !judicial && /\bpedidos?\s+de\s+$/iu.test(antes)) return id;
      break;
    // Só a seleção para cargo ou emprego público no Brasil; fora daqui, a regra é outra.
    case 'concurso-publico':
      if (notas && !brasil) return;
      return /^\s+(?:nacional\s+)?(?:de\s+(?:fotografias?|projetos?|arquitetura|redação|desenhos?|músicas?|literatura|ideias|monografias?|artigos?|ensaios?|inovação|obras?\s+(?:literárias?|artísticas?)|logomarcas?|logotipos?)|para\s+(?:a\s+)?(?:escolha|criação)\s+d[aeo]\s+(?:logomarca|logotipo|símbolo|nome|projeto|mascote|hino)|literário)(?![A-Za-zÀ-ÿ])/iu.test(depois) ? undefined : id;
    case 'relator':
    case 'plenario':
      if (notas || /^(?:TCU|CNJ|CNMP|Tribunal de Contas|Conselho Nacional)/u.test(texto)) return;
      if (/^\s+d[oa] (?:STF|STJ|TSE|TST|Supremo)\b/iu.test(depois)) return id + '-tribunais';
      if (/^\s+d[oa] (?:CNJ|CNMP|TCU)\b/iu.test(depois)) return;
      if (judicial && !parlamento) return id + '-tribunais';
      if (parlamento && !judicial) return id;
      if (!parlamento && /\b(?:STF|STJ|ADI|ADPF)\b/u.test(texto.split('\n', 2).join(' ')) &&
          /votou|voto|presencial|julgamento|ministr[oa]|relator[ae]?,/iu.test(frase)) return id + '-tribunais';
      return;
    case 'plenario-virtual':
      return stf.test(texto) && !/CNMP|CNJ|TCU|STJ/u.test(frase) ? id : undefined;
    case 'referendo':
      if (stf.test(texto) && !/CNJ|CNMP|TCU|STJ/u.test(frase) && /liminar|cautelar|decisão|ministro|plenário/iu.test(frase) && !/popular|eleitor/iu.test(frase)) return 'referendo-stf';
      return /popular|eleitor|urna|plebiscito|população/iu.test(frase) ? id : undefined;
    case 'tema':
      return !notas && /^\s+(?:n[º°.]?\s*)?\d/u.test(depois) ? id : undefined;
    // Estoque, fluxo e rolagem só no sentido das contas públicas. Quem decide é o complemento da
    // expressão ("estoque da dívida", "estoque de medicamentos"). Sem complemento, vale o trecho
    // imediato da frase, nunca a frase ou o texto inteiros.
    case 'rolagem-da-divida':
      if (notas || dividaDeOutros.test(depois)) return;
      if (/dívida/iu.test(termo) || complementoFiscal.test(depois)) return id;
      return !complemento.test(depois) && /\b(?:dívida|títulos?|Tesouro)(?![A-Za-zÀ-ÿ])/iu.test(perto) ? id : undefined;
    case 'estoque':
      if (notas || dividaDeOutros.test(depois)) return;
      if (complementoFiscal.test(depois)) return id;
      return !complemento.test(depois) && /\b(?:dívida pública|dívida federal|rolagem)(?![A-Za-zÀ-ÿ])/iu.test(perto) ? id : undefined;
    case 'fluxo':
      if (notas || /^\s+(?:migratóri|cambia|comercia|diári|turístic|polític)/iu.test(depois)) return;
      if (complemento.test(depois)) return /^\s+d[aeo]s?\s+(?:receitas?|despesas?|juros|dívida pública|contas públicas)(?![A-Za-zÀ-ÿ])/iu.test(depois) ? id : undefined;
      return /(?<![A-Za-zÀ-ÿ])(?:déficit|superávit|dívida pública|resultado primário)(?![A-Za-zÀ-ÿ])/iu.test(perto) ? id : undefined;
    case 'taxa':
      return !notas && /tribut|poder de polícia|serviço público|fiscalização/iu.test(frase) && !/^\s+de (?:juros|câmbio|inflação)/iu.test(depois) ? id : undefined;
    case 'federacao':
      if (!notas && /^\s+(?:PSOL-Rede|PSDB-Cidadania)\b/iu.test(depois)) return 'federacao-partidaria';
      if (/^\s+(?:de|d[ao]s?|nacional|brasileira|internacional|partidária)\b/iu.test(depois)) return;
      if (!/unidades? da |entes? da |estados? da /iu.test(antes)) return;
      break;
    // Só a associação de Estados soberanos. Entidades sindicais, empresariais e esportivas ficam de fora.
    case 'confederacao':
      return /^\s+(?:de|dos|entre)\s+(?:Estados (?!Unidos)|países)/iu.test(depois) || /\bfederação (?:e|ou) (?:a |uma )?$/iu.test(antes) ||
        /^\s+(?:e|ou) (?:a |uma )?federação(?![A-Za-zÀ-ÿ])/iu.test(depois) ? id : undefined;
    // "Sob o escrutínio da imprensa" é exame atento, não votação.
    case 'escrutinio':
      return /^\s+(?:secreto|público|aberto|eleitoral|d[aoe]s? (?:votos?|votação|urnas?|eleiç(?:ão|ões)))(?![A-Za-zÀ-ÿ])/iu.test(depois) ||
        /\b(?:primeiro|segundo|terceiro|novo) $/iu.test(antes) ? id : undefined;
    // Órgão de mesmo nome em outro país.
    case 'ministerio-da-fazenda':
      if (/^\s+d[aeo]s? (?!Brasil\b)[A-ZÀ-Ý]/u.test(depois)) return;
      break;
    case 'ministerio':
      if (/^\s+Públic/iu.test(depois) || !/^\s+(?:d[ao]s?|de)\s+/iu.test(depois)) return;
      break;
    case 'intervencao':
      return !notas && /^\s+(?:federal|estadual|da União|do estado)\b/iu.test(depois) ? id : undefined;
    case 'inquerito':
      if (/^\s+civil/iu.test(depois)) return;
      break;
    case 'denuncia':
      if (!/criminal|penal|Ministério Público|PGR|procurador|promotor/iu.test(frase)) return;
      break;
    case 'redacao-final':
      if (/^\s+da (?:tese|decisão)/iu.test(depois)) return;
      break;
    case 'candidato':
      // Candidato de concurso público não é candidato a cargo eletivo
      // Só contextos de seleção profissional: "vaga" e "aprovado" sozinhos também servem à eleição.
      if (/concurso|processo seletivo|seleção pública|\bedital\b|nomeaç(?:ão|ões)/iu.test(frase) ||
          (/concurso/iu.test(texto) && !/eleiç|eleitor|partid|candidatura|a (?:presidente|governador|prefeit|deputad|senador|vereador)/iu.test(frase))) return;
      break;
    case 'pauta':
      if (/\baviso\s+de\s+$/iu.test(antes)) return;
      break;
    case 'cidadania':
      if (/-$|Justiça e de |Ação e /iu.test(antes)) return;
      break;
    case 'urgencia':
      if (!/requerimentos? de urgência|regime de urgência|urgência (?:regimental|constitucional)|(?:vot|aprov|pedi|rejeit).{0,25}urgência/iu.test(frase)) return;
      break;
    case 'agenda':
      if (!/agenda (?:pública|política|legislativa|de governo|governamental)/iu.test(frase)) return;
      break;
    case 'republica':
      if (/\b(?:da|à)\s+$/iu.test(antes)) return;
      break;
    case 'reclamacao':
      if (!/\b(?:STF|STJ|Rcl|ajuizou|constitucional|Supremo)\b/iu.test(frase)) return;
      break;
    case 'sancao':
      if (!/presiden|projeto|sancionar|veto|lei|enviad[oa]|segue para/iu.test(frase) || /multa|penalidade|administrativa/iu.test(frase)) return;
      break;
    case 'tarifa-de-importacao':
      if (!/importa|exporta|aduaneir|comércio|comercia|fronteira|alfândega|carro europeu/iu.test(frase)) return;
      break;
    case 'entrada-em-vigor':
    case 'aplicacao-provisoria':
      if (!/tratado|acordo (?:comercial|de livre.comércio)|convenção internacional/iu.test(texto) || /\b(?:lei|decreto|portaria)\b/iu.test(frase)) return;
      break;
    case 'conselho-constitucional-franca':
      if (!/França|franc[eê]s/iu.test(texto)) return;
      break;
    case 'tribunal-constitucional-coreia-do-sul':
      if (!/Coreia do Sul|sul-corean/iu.test(texto)) return;
      break;
    case 'sherpa':
      if (!/G20|cúpula/iu.test(texto)) return;
      break;
  }
  if (regra) return regra.antes.test(antes) || regra.depois.test(depois) ? id : undefined;
  if (internacional) return id;
  if (notas && !brNotas.has(id)) return;
  return !notas || brasil ? id : undefined;
}

function verbetesNoTexto(texto: string, lista: Padrao[], colecao: Colecao): Map<string, number> {
  const limpo = texto.normalize('NFC').replace(/<!--[\s\S]*?-->/gu, '\n').replace(/!\[[^\]]*\]\([^)]*\)|\]\((?:[^()]|\([^)]*\))*\)|https?:\/\/[^\s)]+|<\/?[a-zA-Z][^>\n]*>|`[^`]*`/gu, ' ')
    .replace(/[*_\[\]]/g, '');
  const disponiveis = new Set(lista.map(p => p.id));
  const achados = new Map<string, number>();
  let resto = limpo;
  for (const { id, re, internacional } of lista) {
    resto = resto.replace(re, (m, inicio: number) => {
      const antes = limpo.slice(Math.max(0, inicio - 150), inicio).split(/[.!?;\n]/).pop() ?? '';
      const depois = limpo.slice(inicio + m.length, inicio + m.length + 150).split(/[!?;\n]|\.(?!\d)/)[0];
      const destino = sentido(id, m, antes, depois, limpo, colecao, internacional);
      if (destino && disponiveis.has(destino)) achados.set(destino, (achados.get(destino) ?? 0) + 1);
      return ' '.repeat(m.length);
    });
  }
  return achados;
}

const pautaSubstantivo = /\bem pauta\b|\b(?:na|da|à|fora da) pauta d[aeo]s? (?:Câmara|Senado|Congresso|Supremo|STF|STJ|TSE|TST|plenário|Plenário|sessão|comissão|CCJ|Turma|Seção|tribunal)\b|\bretirad[oa]s? de pauta\b|\bpauta (?:de votações|do (?:dia|plenário|Plenário))\b/iu;

let cache: Promise<{ verbetes: Verbete[]; textos: TextoComVerbetes[] }> | undefined;
export function ligacoes() {
  cache ??= (async () => {
    const verbetes = await getCollection('glossario', (e) => !e.data.rascunho);
    const lista = padroes(verbetes);
    const porId = new Map(verbetes.map(v => [v.id, v.data]));
    const textos: TextoComVerbetes[] = [];
    for (const c of Object.keys(SECOES) as Colecao[]) {
      for (const e of await getCollection(c)) {
        if (e.data.rascunho) continue;
        const corpo = (e.body ?? '').replace(/<!--[\s\S]*?-->/gu, '\n');
        const links = Array.from(new Set(Array.from(corpo.matchAll(/\/glossario\/([a-z0-9-]+)(?=[/?#)"'\s]|$)/gi), (m) => m[1])));
        const achados = verbetesNoTexto(`${e.data.titulo}\n${(e.data as any).resumo ?? ''}\n${corpo}`, lista, c);
        // Ordem do quadro: termos do título e do resumo antes dos demais, e o termo específico
        // (com mais de uma palavra ou sigla) antes do genérico.
        // A abertura só ordena: nunca insere um verbete que não ocorreu no texto.
        const resumo = (e.data as any).resumo ?? '';
        const noTitulo = verbetesNoTexto(e.data.titulo, lista, c);
        const noResumo = verbetesNoTexto(resumo, lista, c);
        // "Hugo Motta pauta…" é o verbo, e "a pauta dos minerais" é agenda de governo: o verbete Pauta
        // continua detectado, mas só ganha peso onde a abertura fala da pauta de votação.
        if (!pautaSubstantivo.test(e.data.titulo)) noTitulo.delete('pauta');
        if (!pautaSubstantivo.test(resumo)) noResumo.delete('pauta');
        const relacionados = new Set([...noTitulo.keys(), ...noResumo.keys()].flatMap(id => porId.get(id)?.relacionados ?? []));
        const prioridade = (id: string) => {
          const v = porId.get(id)!;
          const especifico = Number(/\s/.test(v.termo.trim()) || !!v.sigla);
          // Pesos: título 4, resumo 2, termo específico 2, relacionado à abertura 1.
          // Assim o termo do título vem primeiro, e um termo genérico do resumo empata com um específico do corpo.
          return 4 * Number(noTitulo.has(id)) + 2 * Number(noResumo.has(id)) + 2 * especifico +
            Number(relacionados.has(v.termo) && id !== 'pauta');
        };
        const ids = [...achados.keys()].sort((a, b) =>
          prioridade(b) - prioridade(a) || achados.get(b)! - achados.get(a)!);
        textos.push({ colecao: c, id: e.id, titulo: e.data.titulo, href: `/${SECOES[c].caminho}/${e.id}/`, data: e.data.data, verbetes: ids, links,
          ocorrencias: Object.fromEntries(achados), noTitulo: [...noTitulo.keys()] });
      }
    }
    textos.sort((a, b) => b.data.valueOf() - a.data.valueOf());
    return { verbetes, textos };
  })();
  return cache;
}

// Verbetes do glossário citados num texto (para o quadro "No glossário" ao pé do texto)
export async function verbetesDoTexto(colecao: Colecao, id: string, max = 6) {
  const { verbetes, textos } = await ligacoes();
  const t = textos.find((x) => x.colecao === colecao && x.id === id);
  if (!t) return [];
  const ids = [...new Set([...t.links, ...t.verbetes])];
  const lista = ids.map((i) => verbetes.find((v) => v.id === i)).filter((v): v is Verbete => Boolean(v));
  // Sem repetir o genérico ao lado do específico: com "Emenda constitucional", "Emenda" sai do quadro.
  const termo = (v: Verbete) => v.data.termo.toLowerCase();
  const escolhidos: Verbete[] = [];
  for (const v of lista) {
    if (escolhidos.length >= max) break;
    if (!t.links.includes(v.id) && lista.slice(0, max + 1).some((o) => o !== v && termo(o).startsWith(termo(v) + ' '))) continue;
    escolhidos.push(v);
  }
  return escolhidos;
}

// Relevância de um texto para um verbete: link da redação, termo no título e número de menções.
// Empate: o mais recente primeiro (a lista de textos já vem em ordem de data).
function relevancia(t: TextoComVerbetes, id: string) {
  return 4 * Number(t.links.includes(id)) + 3 * Number(t.noTitulo.includes(id)) + Math.min(t.ocorrencias[id] ?? 0, 3);
}

// Bloco Na pauta: os textos que tratam do próprio verbete, por relevância
export async function textosDoVerbete(id: string, max = 3) {
  const { textos } = await ligacoes();
  return textos
    .filter((t) => t.links.includes(id) || t.verbetes.includes(id))
    .map((t, i) => ({ t, i, r: relevancia(t, id) }))
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .slice(0, max).map(({ t }) => t);
}

// Na pauta · Temas relacionados: sem texto sobre o verbete, os textos que tratam dos verbetes
// relacionados a ele (campo Relacionados e remissões inversas). Sem nenhum, o bloco não aparece.
export async function textosDosRelacionados(ids: string[], max = 3) {
  const { textos } = await ligacoes();
  return textos
    // Só conta o relacionado que é assunto do texto (no título ou com três menções),
    // não a menção de passagem, mesmo com link.
    .map((t, i) => ({ t, i, r: ids.reduce((soma, id) => {
      const n = t.ocorrencias[id] ?? 0;
      return soma + (t.noTitulo.includes(id) || n >= 3 ? relevancia(t, id) : 0);
    }, 0) }))
    .filter(({ r }) => r > 0)
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .slice(0, max).map(({ t }) => t);
}
