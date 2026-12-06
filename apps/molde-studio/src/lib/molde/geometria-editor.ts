// Geometría de apoyo del Editor Visual (extraída de EditorTab.tsx sin cambio
// de comportamiento). Son puras: no tocan estado ni DOM.

import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import type { RectNorm } from '@/lib/molde/universal-types';

/** Recorta un valor normalizado al rango [a, b] (por defecto 0–1). */
export const CLAMP = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Pisos de tamaño del arrastre (los mismos que había sueltos en
 *  `useArrastreZonas.onPointerMoveZona`). */
const PISO_W = 0.008;
const PISO_H = 0.004;

/**
 * Zona contenida en la hoja: `0 ≤ x`, `x + w ≤ 1` (y lo mismo en vertical).
 *
 * Por qué: al REDIMENSIONAR, `useArrastreZonas` solo aplicaba piso al ancho
 * (`Math.max(0.008, …)`), así que arrastrar el borde derecho dejaba `x + w > 1`;
 * al MOVER, el margen `-0.2` permitía origen negativo. Una zona así se guarda
 * normalizada pero no describe el papel: el motor recorta una caja que asoma del
 * bitmap y el `ratio` de tinta se mide sobre otra cosa.
 *
 * NO va al contrato: `packages/scanner-core/src/contract/contrato.ts` no valida
 * geometría a propósito, y rechazar un molde que el motor recorta bien violaría
 * «nunca rechazar un documento válido y legible». Es guarda de edición, no de
 * formato. Ojo con el orden: se encoge `w` contra la `x` ya clampeada, y a la
 * inversa no — por eso el size va después del origen.
 */
export function clampZona(z: RectNorm): RectNorm {
  const x = CLAMP(z.x, 0, 1 - PISO_W);
  const y = CLAMP(z.y, 0, 1 - PISO_H);
  return { x, y, w: CLAMP(z.w, PISO_W, 1 - x), h: CLAMP(z.h, PISO_H, 1 - y) };
}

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
