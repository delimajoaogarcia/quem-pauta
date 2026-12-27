// Respostas inventadas para o ensaio dos geradores. As "sujas" trazem de propósito links para o
// antigo glossário, em todas as formas que o filtro precisa tratar.
export const CONGRESSO = 'https://www.congressonacional.leg.br/legislacao-e-publicacoes/glossario-legislativo/-/legislativo/termo/veto';
export const PAGINA = 'https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/noticias/2026/12/ato-de-ensaio';
export const ATO = 'https://www.in.gov.br/web/dou/-/decreto-n-99.991-de-28-de-dezembro-de-2026-1';
export const INFORMATIVO = 'https://www.stf.jus.br/arquivo/informativo/documento/informativo1240.htm';

const recheio = Array.from({ length: 60 }, (_, i) => `A frase ${i + 1} descreve o ato com base no documento oficial lido.`).join(' ');
export const corpo = (sujo, permitido) => [
  sujo
    ? 'A [medida provisória](https://quempauta.com.br/glossario/medida-provisoria/) foi editada, e o [veto](/glossario/veto/ "Verbete") caiu.'
    : 'A medida provisória, norma com força de lei editada pelo presidente, foi editada, e o veto caiu.',
  '',
  '## Quem pautou',
  '',
  sujo
    ? `A [sanção](//www.quempauta.com.br/glossario/sancao/#uso) veio por <a href="https://quempauta.com.br/glossario/decreto/">decreto</a>, e a [**lei complementar**][lc] segue em vigor. O documento está em [página oficial](${permitido}).`
    : `A sanção veio por decreto, e a **lei complementar** segue em vigor. O documento está em [página oficial](${permitido}).`,
  '',
  '## O que muda',
  '',
  `O [glossário do Congresso](${CONGRESSO}) define o veto, e há um [endereço inventado](https://exemplo.com/x). ${recheio}`,
  '',
  '## A quem interessa',
  '',
  sujo ? 'Veja o verbete no glossário do Quem pauta. O endereço solto é https://quempauta.com.br/glossario/plebiscito/ e fica para o revisor.' : 'Interessa a quem recebe o benefício.',
  ...(sujo ? ['', '[lc]: https://quempauta.com.br/glossario/lei-complementar/'] : []),
].join('\n');

const texto = (s) => [{ type: 'text', text: s }];
const json = (o) => texto(JSON.stringify(o));
const titulo = (sujo) => (sujo ? 'Governo edita [medida provisória](https://quempauta.com.br/glossario/medida-provisoria/) de ensaio' : 'Governo edita medida provisória de ensaio');
const resumo = (sujo) => (sujo ? 'O [decreto](/glossario/decreto/) de ensaio muda a regra.' : 'O decreto de ensaio muda a regra.');

export function responder(cenario, params) {
  const sujo = !cenario.endsWith('-limpo');
  const esquema = params.output_config?.format?.schema?.required ?? [];
  if (cenario.startsWith('avulsos')) {
    if (esquema.includes('checklist')) return json({ // segunda chamada: a revisão devolve os links como vieram
      titulo: titulo(sujo), destaque1: 'medida provisória', destaque2: 'de ensaio', resumo: resumo(sujo), editoria: 'Análise', texto: corpo(sujo, PAGINA),
      mudancas: ['nenhuma'], checklist: [{ item: 'Explicação na primeira menção', situacao: 'não conferido', nota: 'ensaio' }],
    });
    return [
      { type: 'web_search_tool_result', tool_use_id: 't1', content: [{ type: 'web_search_result', url: CONGRESSO, title: 'Glossário' }] },
      { type: 'web_fetch_tool_result', tool_use_id: 't2', content: { type: 'web_fetch_result', url: PAGINA } },
      ...texto([
        `TÍTULO: ${titulo(sujo)}`, 'DESTAQUE 1: medida provisória', 'DESTAQUE 2: de ensaio', `RESUMO: ${resumo(sujo)}`, 'EDITORIA: Análise',
        'FONTES:', `- Planalto | ${PAGINA}`, `- Glossário do Congresso | ${CONGRESSO}`,
        ...(sujo ? ['- Verbete do Quem pauta | https://quempauta.com.br/glossario/veto/'] : []),
        'TEXTO:', corpo(sujo, PAGINA), 'LACUNAS:', '- nenhuma',
      ].join('\n')),
    ];
  }
  if (cenario.startsWith('iura')) {
    if (esquema.includes('escolhidos')) return json({ escolhidos: [{ n: 0, assunto: 'Ensaio', motivo: 'ato de ensaio' }], quase: [] });
    return json({ titulo: titulo(sujo), resumo: resumo(sujo), texto: corpo(sujo, ATO), lacunas: '' });
  }
  if (cenario.startsWith('stare')) return json({
    titulo: titulo(sujo), resumo: resumo(sujo), publicacao: 'Informativo STF', edicao: '1240', periodo: '14 a 18 de dezembro de 2026', texto: corpo(sujo, INFORMATIVO), lacunas: '',
  });
  throw new Error(`cenário desconhecido: ${cenario}`);
}
