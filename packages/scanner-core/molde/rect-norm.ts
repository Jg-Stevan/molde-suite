// Utilidades de rects normalizados compartidas entre el motor y el editor.

import type { RectNorm } from './universal-types';

/** Unión normalizada de dos rects (rect envolvente). Exportada porque el
 *  asistente de layout del Studio tenía la MISMA fórmula copiada (Fase F-2):
 *  cuerpo idéntico, solo distintos los nombres de las variables locales. */
export function unirRect(a: RectNorm, b: RectNorm): RectNorm {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.w, b.x + b.w);
  const y1 = Math.max(a.y + a.h, b.y + b.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
