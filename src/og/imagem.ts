// Imagem de compartilhamento (1200x630) de cada texto: chapéu, título com a linha de pauta e o logo.
// Gerada no build com satori (layout em SVG) e resvg (SVG para PNG).
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
// @ts-ignore: módulo JS sem tipos, o mesmo usado na geração das variantes
import { borda, normalizar } from '../../scripts/papel.mjs';

const fonte = (arquivo: string) => readFileSync(new URL(`./fontes/${arquivo}`, `file://${process.cwd()}/src/og/`));
const FONTES = [
  { name: 'Newsreader', data: fonte('Newsreader-Bold.ttf'), weight: 700 as const, style: 'normal' as const },
  { name: 'Fraunces', data: fonte('Fraunces-Black.ttf'), weight: 900 as const, style: 'normal' as const },
  { name: 'Mono', data: fonte('JetBrainsMono-Medium.ttf'), weight: 500 as const, style: 'normal' as const },
];
const PAPEL = '#f3efe4', TINTA = '#111111', PETROLEO = '#0e7c86', PETROLEO_TEXTO = '#0b7079';

const el = (type: string, style: Record<string, any>, children?: any) => ({ type, props: { style, children } });

// Palavras do título, marcando as que formam o destaque (mesma regra do componente Titulo)
function palavras(titulo: string, destaque?: string) {
  const i = destaque ? titulo.lastIndexOf(destaque) : -1;
  const partes = i >= 0
    ? [[titulo.slice(0, i), false], [destaque!, true], [titulo.slice(i + destaque!.length), false]] as const
    : [[titulo, false]] as const;
  return partes.flatMap(([t, d]) => t.split(/\s+/).filter(Boolean).map((p) => ({ p, d })));
}

export async function imagemPNG({ chapeu, titulo, destaque }: { chapeu: string; titulo: string; destaque?: string }) {
  const n = titulo.length;
  const tamanho = n <= 50 ? 76 : n <= 80 ? 64 : n <= 110 ? 54 : 46;
  const svg = await satori(
    el('div', { width: 1200, height: 630, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: PAPEL, padding: '64px 72px', boxSizing: 'border-box' }, [
      el('div', { display: 'flex', fontFamily: 'Mono', fontSize: 24, letterSpacing: 1, color: PETROLEO_TEXTO, textTransform: 'uppercase' }, chapeu),
      el('div', { display: 'flex', flexWrap: 'wrap', width: 1056, fontFamily: 'Newsreader', fontSize: tamanho, lineHeight: 1.12, color: TINTA, letterSpacing: -1 },
        palavras(titulo, destaque).map(({ p, d }, i, todas) => {
          const espaco = tamanho * 0.24;
          // dentro do destaque o espaço vira padding, para a linha de pauta seguir contínua entre as palavras
          const continua = d && todas[i + 1]?.d;
          return el('span', {
            ...(continua ? { paddingRight: espaco } : { marginRight: espaco }),
            ...(d ? { borderBottom: `${Math.round(tamanho / 10)}px solid ${PETROLEO}` } : {}),
          }, p);
        })),
      el('div', { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', borderTop: `3px solid ${TINTA}`, paddingTop: 24 }, [
        el('div', { display: 'flex', fontFamily: 'Fraunces', fontSize: 46, color: TINTA, letterSpacing: -1 }, [
          el('span', { borderBottom: `5px solid ${PETROLEO}`, marginRight: 12 }, 'Quem'),
          el('span', {}, 'pauta'),
        ]),
        el('div', { display: 'flex', fontFamily: 'Mono', fontSize: 22, color: '#5a5a5a' }, 'quempauta.com.br'),
      ]),
    ]) as any,
    { width: 1200, height: 630, fonts: FONTES },
  );
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

// Prévia com a gravura do texto: a imagem inteira, centralizada e com margem num quadro 1200x630 de papel.
// Devolve null se a imagem não estiver no site (endereço externo ou arquivo ausente).
export async function gravuraPNG(imagem: string) {
  if (!imagem.startsWith('/')) return null;
  const arquivo = `${process.cwd()}/public${imagem}`;
  if (!existsSync(arquivo)) return null;
  // Gravuras: uniformizar o papel em #f3efe4 antes de montar o quadro, como nas variantes do site
  // (scripts/papel.mjs). O arquivo de public/ fica intacto. Fotografias não passam por aqui.
  let entrada = sharp(arquivo);
  if (/^\/imagens\/textos\/qp-[a-z0-9-]+\.(jpg|png|webp)$/.test(imagem)) {
    const { data, info } = await sharp(arquivo).flatten({ background: PAPEL }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const limpo = normalizar(data, borda(data, info.width, info.height));
    entrada = sharp(Buffer.from(limpo.buffer), { raw: { width: info.width, height: info.height, channels: 3 } });
  }
  // margem de 30 px em volta, para a composição aparecer inteira (docs/gravuras.md)
  return entrada
    .flatten({ background: PAPEL })
    .resize(1140, 570, { fit: 'contain', background: PAPEL, kernel: 'lanczos3' })
    .extend({ top: 30, bottom: 30, left: 30, right: 30, background: PAPEL })
    .png({ palette: true, quality: 90, effort: 7 })
    .toBuffer();
}
