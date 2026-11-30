// Geometría de apoyo del Editor Visual (extraída de EditorTab.tsx sin cambio
// de comportamiento). Son puras: no tocan estado ni DOM.

import type { LineaOcr } from '@/lib/molde/types';
import type { RectNorm } from '@/lib/molde/universal-types';

/** Recorta un valor normalizado al rango [a, b] (por defecto 0–1). */
export const CLAMP = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Rect normalizado (0–1) de la caja de una línea OCR sobre la página. */
export function rectDeLineaOcr(l: LineaOcr, dims: { w: number; h: number }): RectNorm {
  const [x0, y0, x1, y1] = l.bbox;
  return {
    x: x0 / dims.w,
    y: y0 / dims.h,
    w: (x1 - x0) / dims.w,
    h: (y1 - y0) / dims.h,
  };
}

/** FASE 2 (v3.2.0): faro por defecto generoso alrededor de una posición —
 *  el FARO es la zona aproximada (el mapa), la finura va en `zona`. */
export function faroDesdeRect(r: RectNorm): RectNorm {
  const x = Math.max(0, Math.min(0.98, r.x - 0.06));
  const y = Math.max(0, Math.min(0.95, r.y - 0.05));
  return {
    x,
    y,
    w: Math.min(1 - x, Math.max(0.2, r.w + 0.12)),
    h: Math.min(1 - y, Math.max(0.08, r.h + 0.1)),
  };
}
