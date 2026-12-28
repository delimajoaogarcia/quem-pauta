// Filtro do Iura Novit Curia, sem IA. Decide quais atos do DOU chegam à triagem.
// Regra de João (21/12/2026, com o parecer do conselho): o ato só fica de fora se reprovar na forma
// e no conteúdo. Antes dos dois vem uma exclusão curta, só para ato individual ou interno.
//
//  0. Exclusão: ato sobre uma pessoa ou empresa determinada, ou assunto interno do órgão.
//     Emenda, lei e medida provisória nunca caem aqui.
//  1. Forma: espécies normativas e atos normativos de agências e órgãos reguladores.
//  2. Conteúdo: "sim", "não" ou "não sei". Sem ementa, ou com ementa que só diz qual norma é alterada,
//     a resposta é "não sei", e o filtro lê os dispositivos do ato antes de decidir.
//
// Para ajustar: cada lista abaixo é independente. Prefira expressão específica ("regime próprio")
// a palavra solta ("educação"), que enche a lista de ruído.

// ---------- 1. forma ----------
const ESPECIES = [
  ['Emenda Constitucional', /^emenda constitucional/i],
  ['Lei Complementar', /^lei complementar/i],
  ['Medida Provisória', /^medida provis[óo]ria/i],
  ['Lei', /^lei\b/i],
  ['Decreto Legislativo', /^decreto legislativo/i],
  ['Decreto', /^decreto\b/i],
];
const NUNCA_EXCLUIR = ['Emenda Constitucional', 'Lei Complementar', 'Medida Provisória', 'Lei'];
export const AGENCIA = 'Ato de agência ou órgão regulador';
export const OUTRO_ORGAO = 'Portaria ou ato de outro órgão';
export const ORDEM = ['Emenda Constitucional', 'Lei Complementar', 'Lei', 'Medida Provisória', 'Decreto Legislativo', 'Resolução do Senado', 'Decreto', AGENCIA, OUTRO_ORGAO];

// Órgãos com poder regulatório cujos atos normativos interessam à seção
const REGULADORES = /ag[êe]ncia nacional|ANEEL|ANATEL|ANVISA|ANAC\b|ANTT|ANTAQ|ANCINE|ANPD|Ag[êe]ncia Nacional de Minera|Banco Central|Conselho Monet[áa]rio|Comiss[ãa]o de Valores Mobili[áa]rios|Superintend[êe]ncia de Seguros Privados|Previd[êe]ncia Complementar|Receita Federal|Tesouro Nacional|Conselho Administrativo de Defesa Econ[ôo]mica|Tribunal de Contas da Uni[ãa]o|Conselho Nacional de Justi[çc]a|Conselho Nacional do Minist[ée]rio P[úu]blico|Comit[êe] Gestor do Imposto|CONAMA|Conselho Nacional do Meio Ambiente|CONTRAN|Advocacia-Geral da Uni[ãa]o|Procuradoria-Geral (?:Federal|da Uni[ãa]o|da Fazenda Nacional)/i;
// "Ato conjunto" é a forma das normas da Receita Federal com o Comitê Gestor do IBS
const TIPOS_NORMATIVOS = /ato (?:t[ée]cnico )?conjunto|resolu[çc][ãa]o|instru[çc][ãa]o normativa|portaria normativa|delibera[çc][ãa]o|circular|s[úu]mula|orienta[çc][ãa]o normativa|solu[çc][ãa]o de (?:consulta|diverg[êe]ncia)/i;

export function especieDe(ato) {
  const titulo = ato.identifica.trim();
  for (const [nome, re] of ESPECIES) if (re.test(ato.tipo.trim()) || re.test(titulo)) return nome;
  // Resolução do Senado (Atos do Poder Legislativo): "Faço saber que o Senado Federal aprovou"
  if (/^resolu[çc][ãa]o\b/i.test(titulo) && /Senado Federal aprovou/i.test(ato.texto.slice(0, 600))) return 'Resolução do Senado';
  if (TIPOS_NORMATIVOS.test(`${ato.tipo} ${titulo}`) && REGULADORES.test(ato.orgao)) return AGENCIA;
  return null;
}

// ---------- 0. exclusão ----------
// Cada padrão tem de ser inequívoco: nunca uma palavra solta, como "crédito" ou "nomeação".
const TIPO_INDIVIDUAL = /RESOLU[ÇC][ÃA]O[- ]RE\b|RESOLU[ÇC][ÃA]O AUTORIZATIVA|RESOLU[ÇC][ÃA]O HOMOLOGAT[ÓO]RIA|RESOLU[ÇC][ÃA]O INTERNA|RESOLU[ÇC][ÃA]O OPERACIONAL|ATO DECLARAT[ÓO]RIO EXECUTIVO|DESPACHO|RETIFICA[ÇC][ÃA]O|EXTRATO|AC[ÓO]RD[ÃA]O|ALVAR[ÁA]/i;
const EXCLUSOES = [
  ['crédito orçamentário', /abre(?:m|-se|r)?\b.{0,120}cr[ée]ditos? (?:suplementar|especia|extraordin)|abre(?:r)? (?:ao|aos) or[çc]amento|cr[ée]dito (?:suplementar|especial|extraordin[áa]rio),? no valor/i],
  ['ato de pessoal', /^\W*(?:nomea|nomeia|exonera|designa|dispensa|aposenta|remove|redistribu|cede|reconduz|concede (?:aposentadoria|pens[ãa]o|licen[çc]a|progress[ãa]o|promo[çc][ãa]o))|transforma cargos|remaneja cargos|remanejamento de (?:cargos|fun[çc])/i],
  ['homenagem', /diplomas? de |medalha|condecora|concede (?:a|o) (?:ordem|t[íi]tulo)|congratula[çc]/i],
  ['ato sobre uma empresa ou pessoa', /aprova o ato que (?:renova|outorga)|resultado (?:preliminar|final|definitivo|consolidado)|torna(?:r)? p[úu]blico o resultado|homologa(?:r)? o (?:resultado|concurso)|propostas? selecionadas?|rela[çc][ãa]o de contribuintes credenciados|reajust\w+ (?:do |da |o |a )?(?:teto tarif|teto da tarifa|receita teto)|\bCNPJ\b/i],
  ['organização interna', /regimento interno|estrutura (?:organizacional|regimental)|grupo de trabalho|comiss[ãa]o (?:interna|de [ée]tica)|plano de gest[ãa]o anual|pol[íi]tica de gest[ãa]o de riscos|plano de dados abertos|\bcampus\b|\bcampi\b|programa de gest[ãa]o e desempenho|delega(?:r)? compet[êe]ncia|subdelega|hor[áa]rio de funcionamento|fundo API/i],
];
// Estes também aparecem na ementa de norma geral ("Altera a Resolução X, que disciplina a autorização de
// funcionamento das instituições de pagamento"): só valem se a ementa não abrir como norma.
const DECISAO_DE_CASO = /\bficam? (?:deferid|indeferid|homologad|referendad|reconhecid|dispensad|suspens)|termo aditivo|equil[íi]brio econ[ôo]mico-financeiro|tarifa (?:b[áa]sica )?de ped[áa]gio|relat[óo]rio final|cancelamento, a pedido|declara(?:r)? extint[ao]|expedir termo de autoriza|em favor d[aeo] (?:empresa|\S+ (?:S\.?A|Ltda))|regime especial de dire[çc][ãa]o|liquida[çc][ãa]o extrajudicial|cancela(?:r|mento d[oa])? (?:o )?registro|autoriza[çc][ãa]o de funcionamento|autoriza[çc][ãa]o tempor[áa]ria n|pesquisa cl[íi]nica|conhecer d?o recurso|recurso administrativo interposto|declara(?:r)? de utilidade p[úu]blica|para fins de desapropria|autoriza (?:a|o) (?:empresa|munic[íi]pio|funcionamento)|(?:credencia|recredencia|habilita|qualifica)(?:r)? (?:a|o|as|os) (?!crit[ée]rios)/i;
const ABRE_COMO_NORMA = /^\W*(?:altera|disp[õo]e|disciplina|estabelece|regulamenta|institui|define|fixa|revoga|aprova (?:a|o|as|os) (?:norma|regra|regulamento))\b/i;
// Conselhos regionais de fiscalização profissional: alcance de um estado e de uma só categoria
const CONSELHO_REGIONAL = /\bCR(?:M|EF|EMERJ|EMESP|ESS|EA|C|A|F|O|P|N|Q|TR|BM|MV|ECI|EFITO)\d*(?:[-/ ][A-Z]{2}\b|\d)|\bCREMERJ\b|\bCREMESP\b|conselho regional/i;

// Solução de consulta da Receita Federal: só a da Cosit entra. As das divisões regionais (Disit) seguem
// entendimento que a Cosit já publicou.
const CONSULTA = /solu[çc][ãa]o de (?:consulta|diverg[êe]ncia)/i;
const COSIT = /Coordena[çc][ãa]o-Geral de Tributa[çc][ãa]o/i;

function exclusao(ato, especie) {
  if (NUNCA_EXCLUIR.includes(especie)) return null;
  const titulo = `${ato.tipo} ${ato.identifica}`;
  if (TIPO_INDIVIDUAL.test(titulo)) return 'tipo de ato individual ou interno';
  if (CONSULTA.test(titulo) && !COSIT.test(ato.orgao)) return 'consulta respondida por divisão regional';
  if (/fiscaliza[çc][ãa]o do exerc[íi]cio das profiss/i.test(ato.orgao) && CONSELHO_REGIONAL.test(`${titulo} ${ato.orgao} ${ato.ementa}`)) return 'conselho regional';
  for (const [motivo, re] of EXCLUSOES) if (re.test(ato.ementa)) return motivo;
  if (!ABRE_COMO_NORMA.test(ato.ementa) && DECISAO_DE_CASO.test(ato.ementa)) return 'ato sobre uma empresa ou pessoa';
  return null;
}

// ---------- 2. conteúdo ----------
export const TEMAS = [
  ['tributário', /\btribut[áaoe]|al[íi]quota|\bimpostos?\b|\bCBS\b|\bIBS\b|\bICMS\b|\bIPI\b|\bCofins\b|Simples Nacional|d[íi]vida ativa|aduaneir|incentivos? fisca/i],
  ['previdenciário', /regimes? pr[óo]prios?|\bRPPS\b|\bRGPS\b|previd[êe]ncia social|previdenci[áa]ri|aposentadorias?\b|pens[ãa]o por morte|presta[çc][ãa]o continuada|\bBPC\b|seguro[- ]defeso/i],
  ['administrativo', /licita[çc]|contrata[çc][õo]es p[úu]blicas|contratos? administrativos?|servidor(?:es)? p[úu]blic|concursos? p[úu]blicos?|processo administrativo|improbidade|conv[êe]nios? e contratos? de repasse|transfer[êe]ncias? (?:especia|volunt[áa]ri|da uni[ãa]o|de recursos)|acesso [àa] informa[çc]|bens? p[úu]blicos?|im[óo]veis da uni[ãa]o|parcerias? p[úu]blico/i],
  ['financeiro', /classifica[çc][õo]es or[çc]ament|or[çc]amento de 20\d\d|execu[çc][ãa]o or[çc]ament|programa[çc][ãa]o (?:or[çc]ament|financeir)|restos a pagar|emendas? parlamentar|opera[çc][õo]es de cr[ée]dito|responsabilidade fiscal|precat[óo]rio|fundos? de participa[çc]|fundos? constituciona|receitas? p[úu]blicas?|natureza de receita/i],
  ['econômico e regulatório', /tarif[áa]|pre[çc]os? m[íi]nimo|petr[óo]leo|g[áa]s natural|biocombust|energia el[ée]trica|setor el[ée]trico|leil[ãa]o de|telecomunica|radiodifus|pesquisa e desenvolvimento|com[ée]rcio exterior|importa[çc][ãa]o|exporta[çc][ãa]o|antidumping|defesa comercial|cr[ée]dito rural|minera[çc]|concess[õo]es (?:de|p[úu]blicas)|espectro|portu[áa]ri|ferrovi|rodovi/i],
  ['saúde pública', /Sistema [ÚU]nico de Sa[úu]de|\bSUS\b|vigil[âa]ncia sanit|assist[êe]ncia farmac|planos? de sa[úu]de|imuniza[çc]|requisi[çc][ãa]o administrativa/i],
  ['ambiental', /licenciamento ambiental|unidades? de conserva|desmatamento|recursos h[íi]dricos|\bpesca\b|gases de efeito|res[íi]duos s[óo]lidos|mercado de carbono|\bfauna\b|\bflora\b/i],
  ['direitos e políticas sociais', /Bolsa Fam[íi]lia|Cadastro [ÚU]nico|com defici[êe]ncia|espectro autista|terras? ind[íi]gena|quilombol|defesa do consumidor|dados pessoais|\bFies\b|\bProuni\b|\bFundeb\b|\bPNAE\b|a[çc][õo]es afirmativas|Minha Casa|habita[çc][ãa]o de interesse|seguro-desemprego|sal[áa]rio[- ]m[íi]nimo/i],
  ['Justiça e eleições', /eleitora(?:l|is)|cumprimento de senten|processo judicial|juizados especia|custas (?:judicia|processua)|peticionamento/i],
];

// Normas gerais acompanhadas: quem as altera entra direto, mesmo que a ementa não diga o assunto.
export const NORMAS_ACOMPANHADAS = [
  ['previdência de servidores (regimes próprios)', /Portaria MTP n\S* ?1\.?467/i],
  ['regulamento da CBS', /Decreto n\S* ?12\.?955/i],
  ['regulamento do IBS', /Resolu[çc][ãa]o CGIBS n\S* ?6\b/i],
  ['PIS e Cofins', /Instru[çc][ãa]o Normativa RFB n\S* ?2\.?121/i],
  ['contribuições previdenciárias', /Instru[çc][ãa]o Normativa RFB n\S* ?2\.?110/i],
  ['benefícios do INSS', /Instru[çc][ãa]o Normativa PRES\/INSS n\S* ?128\b/i],
  ['orientações normativas da AGU', /Orienta[çc][ãa]o Normativa n\S* ?\d/i],
  ['convênios e contratos de repasse', /Portaria Conjunta MGI\/MF\/CGU n\S* ?33\b/i],
];

// O ato cria, altera ou revoga regra (e não só decide um caso)
const REGRA = /\baltera|\bdisp[õo]e\b|\bdispor\b|regulament|estabelece|\binstitu[ií]|disciplina|\bdefine|\bfixa\b|\brevoga|\baprova (?:a|o|as|os) (?:norma|regulament|resolu|instru|manua|diretriz|crit[ée]rio|tabela)|crit[ée]rios|procedimentos (?:para|relativos)|prorroga (?:o|os) prazo|decis[ãa]o de(?:, [^,]{0,80},)? (?:n[ãa]o )?(?:incorporar|excluir)/i;
const REGRA_NO_CORPO = /passa(?:m)? a vigorar|esta (?:portaria|resolu[çc][ãa]o|instru[çc][ãa]o normativa|norma) (?:estabelece|disp[õo]e|regulamenta|disciplina|define|institui|altera)|ficam? (?:estabelecid|institu[íi]d|definid|aprovad|alterad|revogad)[ao]s? (?:a|o|as|os) (?:crit|proced|norma|regra|diretriz|prazo|programa|limite|art)/i;

// Os dispositivos do ato, sem o preâmbulo, que cita leis de outros assuntos ("no uso das atribuições...").
export function dispositivos(ato) {
  const t = ato.texto.replace(/\s+/g, ' ');
  const m = /\b(?:resolvem?|decreta|delibera|determina)\s*:|\bArt\. ?1[º°o]/i.exec(t);
  return m ? t.slice(m.index + (/^Art/i.test(m[0]) ? 0 : m[0].length)).trim() : '';
}
// "Altera a Portaria MTP nº 1.467, de 2 de junho de 2022." não diz o assunto
const SO_REFERENCIA = /^\W*(?:altera|revoga|retifica|prorroga|acrescenta|inclui)\b[^.;]{0,60}?\b(?:portaria|resolu[çc][ãa]o|instru[çc][ãa]o normativa|circular|delibera[çc][ãa]o|decreto|anexo|ato)\b(?:(?!\bque\b|\bpara\b|\bsobre\b|\bdisp[õo]e\b).){0,160}$/i;
const temasEm = (s) => TEMAS.filter(([, re]) => re.test(s)).map(([t]) => t);
const semPonto = (s) => s.replace(/\s+/g, ' ').trim();

export function conteudo(ato) {
  const ementa = semPonto(ato.ementa);
  const norma = NORMAS_ACOMPANHADAS.find(([, re]) => /^\W*(?:art\. ?1[º°o]\s*)?(?:altera|revoga|acrescenta)/i.test(ementa) && re.test(ementa));
  if (norma) return { resposta: 'sim', tema: norma[0], porque: 'altera norma acompanhada' };
  const naoSei = ato.semEmenta || !ementa || SO_REFERENCIA.test(ementa);
  if (!naoSei) {
    const temas = temasEm(ementa);
    if (temas.length && REGRA.test(ementa)) return { resposta: 'sim', tema: temas[0], porque: 'ementa' };
    return { resposta: 'não', tema: temas[0] ?? '' };
  }
  const corpo = dispositivos(ato).slice(0, 8000);
  const temas = temasEm(corpo);
  if (temas.length && REGRA_NO_CORPO.test(corpo)) return { resposta: 'sim', tema: temas[0], porque: 'corpo do ato' };
  return { resposta: 'não', tema: temas[0] ?? '' };
}

// ---------- decisão ----------
export function filtrar(ato) {
  const numerado = /\bn[º°o.]{1,2}[\s-]*\d/i.test(ato.identifica); // com dígito: "NOVA FARMA" não é número
  const especie = especieDe(ato);
  const mat = conteudo(ato);
  const passa = numerado && (especie || mat.resposta === 'sim');
  const via = especie ? 'forma' : 'conteúdo';
  if (!passa) return { entra: false, motivo: 'reprovou na forma e no conteúdo', via: null, especie, tema: mat.tema };
  const fora = exclusao(ato, especie);
  if (fora) return { entra: false, motivo: fora, via, especie, tema: mat.tema };
  // Trecho para a triagem quando a ementa não diz o assunto
  const precisa = ato.semEmenta || SO_REFERENCIA.test(semPonto(ato.ementa));
  // Solução de consulta ("Assunto: Simples Nacional") e orientação normativa ("Enunciado:") não têm artigos
  const soRotulo = /^\W*(?:assunto|enunciado)\s*:/i.test(ato.ementa);
  const trecho = soRotulo ? semPonto(ato.texto).slice(0, 900) : precisa ? dispositivos(ato).slice(0, 900) : '';
  return { entra: true, via, especie: especie ?? OUTRO_ORGAO, tema: mat.tema, porque: especie ? 'tipo de ato' : mat.porque, trecho };
}
