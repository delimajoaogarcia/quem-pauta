// Stare decisis: foto de acervo público para cada rascunho (mesmo método do Iura Novit Curia).
// Busca no Wikimedia Commons fotos de licença aberta, de preferência da Agência Brasil, da
// Agência Senado e da Agência Câmara; o modelo sugere as buscas e escolhe a foto, com texto
// alternativo. A foto vai para public/imagens/decisis/ e o rascunho ganha imagem, descrição e crédito.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'node-html-parser';

const UA = 'Mozilla/5.0 (compatible; QuemPautaBot/1.0; +https://quempauta.com.br/sobre)';
const LICENCA_ABERTA = /^(CC BY(-SA)? [\d.]+( br)?|CC0|Public domain|PD\b|Domínio público)/i;
// Preferência de João: Agência Brasil, Agência Senado e Agência Câmara; depois, outros acervos públicos
const AGENCIAS = /Ag[êe]ncia Brasil|\bABr\b|Ag[êe]ncia Senado|Senado Federal|Ag[êe]ncia C[âa]mara|C[âa]mara dos Deputados/i;
const ACERVO_PUBLICO = /Ag[êe]ncia Brasil|Ag[êe]ncia Senado|Senado Federal|C[âa]mara dos Deputados|Pal[áa]cio do Planalto|Planalto|Presid[êe]ncia da Rep[úu]blica|Minist[ée]rio|Governo|gov\.br|Banco Central|Ag[êe]ncia Nacional|STF|Supremo|STJ|Superior Tribunal|TCU|Tribunal de Contas|CNJ|Conselho Nacional/i;

const ESQUEMA_BUSCA = {
  type: 'object', additionalProperties: false, required: ['buscas'],
  properties: { buscas: { type: 'array', items: { type: 'string' } } },
};
const SISTEMA_BUSCA = 'Você escolhe termos de busca no Wikimedia Commons para ilustrar um texto sobre um informativo de jurisprudência de um tribunal ou conselho brasileiro (STF, STJ, TCU, CJF, CNJ, CNMP). A foto deve se ligar ao julgado em destaque no título: o setor ou o tema decidido (hospital, posto de combustível, agência do INSS, Receita Federal, linhas de transmissão, escola, presídio) ou, na falta, a sede do tribunal ou do órgão envolvido. Devolva de 4 a 6 buscas curtas (2 a 5 palavras), da mais específica para a mais genérica. Sem nomes de pessoas. Pode misturar português e inglês.';
const ESQUEMA_ESCOLHA = {
  type: 'object', additionalProperties: false, required: ['n', 'descricao'],
  properties: { n: { type: 'integer' }, descricao: { type: 'string' } },
};
const SISTEMA_ESCOLHA = 'Você escolhe a foto que ilustra um texto sobre um informativo de jurisprudência de um tribunal ou conselho brasileiro, entre candidatas do Wikimedia Commons (título, data e legenda de cada uma). Prefira a foto ligada ao julgado em destaque no título; na falta, a sede do tribunal. Prefira lugares, prédios, objetos ou o setor tratado. Evite close de pessoa identificável, sobretudo ministros e políticos, e fotos de um evento datado que o leitor possa confundir com o julgamento. Se nenhuma servir, devolva n = -1. Em "descricao", escreva o texto alternativo da foto escolhida para leitores de tela: uma frase, até 150 caracteres, que descreve o que se vê, sem interpretar.';

// Sede de cada fonte, para a segunda rodada quando nenhuma foto do tema serve
const SEDES = {
  STF: ['Supremo Tribunal Federal fachada', 'Supremo Tribunal Federal Brasília'],
  STJ: ['Superior Tribunal de Justiça Brasília', 'Superior Tribunal de Justiça prédio'],
  TCU: ['Tribunal de Contas da União Brasília', 'Tribunal de Contas da União sede'],
  CJF: ['Conselho da Justiça Federal Brasília', 'Superior Tribunal de Justiça Brasília'],
  CNJ: ['Conselho Nacional de Justiça Brasília', 'Supremo Tribunal Federal fachada'],
  CNMP: ['Conselho Nacional do Ministério Público', 'Procuradoria-Geral da República Brasília'],
};

const textoPlano = (h) => (h ? parse(String(h)).text.replace(/\s+/g, ' ').trim() : '');
const autoria = (i) => `${i.extmetadata?.Artist?.value ?? ''} ${i.extmetadata?.Credit?.value ?? ''}`;

async function buscarImagens(busca) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '25',
    gsrsearch: `${busca} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1600', iiextmetadatalanguage: 'pt' }).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`Commons ${r.status}`);
  const paginas = Object.values((await r.json()).query?.pages ?? {}).sort((a, b) => a.index - b.index);
  return paginas.map((p) => ({ titulo: p.title, ...p.imageinfo?.[0] })).filter((i) => {
    const lic = i.extmetadata?.LicenseShortName?.value ?? '';
    return /jpeg|png/.test(i.mime ?? '') && i.width >= 1200 && i.width >= i.height * 1.25
      && LICENCA_ABERTA.test(lic) && !/NC|ND/.test(lic) && i.thumburl;
  });
}

// chamar(sistema, texto, esquema, maxTokens) devolve o JSON da resposta (com a reserva de modelos do gerar.mjs)
export async function ilustrar(arquivo, chamar, raiz) {
  try {
    const md = await fs.readFile(arquivo, 'utf8');
    if (/^imagem:/m.test(md)) { console.log(`   ${path.basename(arquivo)} já tem imagem.`); return; }
    // Aceita valor numa linha ("..." ou '...') e em bloco (>- ou |, como o Pages CMS grava)
    const campo = (c) => {
      const m = new RegExp(`^${c}: (.*)\\n((?:  .*\\n)*)`, 'm').exec(md);
      if (!m) return '';
      const v = /^[>|]-?$/.test(m[1].trim()) ? m[2].replace(/\s+/g, ' ') : m[1];
      return v.trim().replace(/^(["'])(.*)\1$/, '$2');
    };
    const titulo = campo('titulo'), resumo = campo('resumo'), tribunal = campo('tribunal');
    console.log(`Imagem para ${path.basename(arquivo)}…`);
    const { buscas } = await chamar(SISTEMA_BUSCA, `Fonte: ${tribunal}\nTítulo: ${titulo}\nResumo: ${resumo}`, ESQUEMA_BUSCA, 1000);
    const vistas = new Set();
    const juntar = async (termos) => {
      const agencias = [], acervos = [];
      for (const b of termos) {
        for (const q of [`${b} Agência Brasil`, `${b} Agência Senado`, `${b} Câmara dos Deputados`, b]) {
          const lista = await buscarImagens(q).catch((e) => { console.log(`   busca "${q}": ${e.message}`); return []; });
          for (const i of lista) {
            if (vistas.has(i.titulo)) continue; vistas.add(i.titulo);
            if (AGENCIAS.test(autoria(i))) agencias.push(i); else if (ACERVO_PUBLICO.test(autoria(i))) acervos.push(i);
          }
        }
        if (agencias.length >= 15) break;
      }
      return [...agencias, ...acervos].slice(0, 25);
    };
    const escolher = async (candidatas) => {
      if (!candidatas.length) return null;
      const lista = candidatas.map((c, n) => `[${n}] ${c.titulo} | data: ${textoPlano(c.extmetadata?.DateTimeOriginal?.value).slice(0, 20)} | autoria: ${textoPlano(autoria(c)).slice(0, 80)} | legenda: ${textoPlano(c.extmetadata?.ImageDescription?.value).slice(0, 300)}`).join('\n');
      const e = await chamar(SISTEMA_ESCOLHA, `Texto — Fonte: ${tribunal}\nTítulo: ${titulo}\nResumo: ${resumo}\n\nCandidatas (as primeiras são das agências preferidas: Agência Brasil, Agência Senado e Agência Câmara):\n${lista}`, ESQUEMA_ESCOLHA, 1500);
      return candidatas[e.n] ? { foto: candidatas[e.n], descricao: e.descricao } : null;
    };
    let escolha = await escolher(await juntar(buscas));
    if (!escolha) {
      console.log('   nenhuma candidata do tema serviu; tentando a sede do tribunal.');
      escolha = await escolher(await juntar([...(SEDES[tribunal] ?? []), 'Praça dos Três Poderes']));
    }
    if (!escolha) { console.log('   nenhuma foto de acervo público serviu; o rascunho fica sem imagem.'); return; }
    const { foto } = escolha;
    console.log(`   escolhida: ${foto.titulo}`);
    const m = foto.extmetadata;
    const ext = /\.png$/i.test(foto.thumburl) ? 'png' : 'jpg';
    const nome = `${path.basename(arquivo, '.md')}.${ext}`;
    const resp = await fetch(foto.thumburl, { headers: { 'user-agent': UA } });
    if (!resp.ok) throw new Error(`download ${resp.status}`);
    const pasta = path.join(raiz, 'public/imagens/decisis');
    await fs.mkdir(pasta, { recursive: true });
    await fs.writeFile(path.join(pasta, nome), new Uint8Array(await resp.arrayBuffer()));
    // "Agência Senado from Brasilia, Brazil" (importação do Flickr) vira "Agência Senado"
    const autor = (textoPlano(m.Artist?.value) || textoPlano(m.Credit?.value) || 'autor não identificado').replace(/\s+from\s+.*$/i, '');
    const credito = `Foto: ${autor} (${m.LicenseShortName.value}), via Wikimedia Commons`;
    const campos = [`imagem: ${JSON.stringify(`/imagens/decisis/${nome}`)}`, `descricao_imagem: ${JSON.stringify(escolha.descricao.trim())}`, `credito_imagem: ${JSON.stringify(credito)}`];
    // Antes do fim do frontmatter (o resumo pode estar em bloco de várias linhas)
    const novo = md.replace(/^(---\n[\s\S]*?\n)---\n/, (_, fm) => `${fm}${campos.join('\n')}\n---\n`);
    const aviso = `IMAGEM (para o revisor): ${foto.descriptionurl}. Conferir se a foto combina com o julgado em destaque.\n\n`;
    await fs.writeFile(arquivo, novo.replace(/<!-- (LACUNAS[^\n]*\n|Para o revisor[^\n]*\n)/, (l) => `${l}${aviso}`));
    console.log(`   gravada public/imagens/decisis/${nome}`);
  } catch (e) { console.log(`   imagem não gravada (${e.message}); o rascunho segue sem imagem.`); }
}
