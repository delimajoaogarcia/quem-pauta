import { existsSync } from 'node:fs';

// Apenas gravuras editoriais. Fotografias e imagens da coluna mantêm o original.
export function miniatura(src: string, destaque = false) {
  if (!/^\/imagens\/textos\/qp-[a-z0-9-]+\.(jpg|png|webp)$/.test(src)) return src;
  const url = '/gravuras/' + (destaque ? 'destaque-' : 'lista-') + src.split('/').pop() + '.webp';
  return existsSync('public' + url) ? url : src;
}
