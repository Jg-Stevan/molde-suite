// EVIDENCIA AJUSTADA A LA PALABRA (plan de autonomía v2.1, §2.1 / fila #110).
//
// Hoy la evidencia puede mostrar el rect FIJO del molde; el plan pide que muestre
// el bbox de la PALABRA que finalmente se usó. El acta ya trae todo lo necesario
// (`ResultadoCampoUniversal.palabras` con rol 'ancla'|'valor', la bandera
// `zona_reescalada` del canal de relectura y el `crop`), así que esto es un
// módulo PURAMENTE DERIVADO: cero cambios en el motor, cero medición nueva —
// se ordena lo que ya se midió en la forma que la pantalla y el acta deben mostrar.
//
// Reglas del plan:
//  · una palabra ⇒ `bboxUsado` es su rect; varias ⇒ la UNIÓN (con los rects
//    individuales en `bboxesPalabras` para diagnóstico);
//  · sin lectura ⇒ el rect fijo (motor/plantilla) con fuente 'sin_lectura',
//    nunca un inventado;
//  · la triangulación de destino no produce recorte: la evidencia siempre es
//    del documento.

import type { RectNorm, ResultadoCampoUniversal } from './universal-types';

export type FuenteEvidencia = 'ocr_global' | 'segunda_pasada' | 'sin_lectura';

export interface EvidenciaCampo {
  fuenteEvidencia: FuenteEvidencia;
  /** Rect que finalmente se usó (unión de palabras, o el fijo si no hubo lectura). */
  bboxUsado: RectNorm | null;
  /** Rects INDIVIDUALES de las palabras usadas (diagnóstico; [] si no hubo). */
  bboxesPalabras: RectNorm[];
  /** El crop que muestra la pantalla (dataURL del acta; null si no se generó). */
  cropUsado: string | null;
}

function unionRects(rects: RectNorm[]): RectNorm | null {
  if (rects.length === 0) return null;
  // Una sola palabra: SU rect, sin aritmética (la unión con un solo término
  // introduce deriva de punto flotante: 0.7+0.1-0.7 ≠ 0.1 exacto).
  if (rects.length === 1) return { ...rects[0] };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  // 6 decimales: sub-píxel en la canónica y determinista para el acta.
  const red = (n: number): number => Math.round(n * 1e6) / 1e6;
  return { x: red(x0), y: red(y0), w: red(x1 - x0), h: red(y1 - y0) };
}

/**
 * Evidencia de un campo del acta, DERIVADA (pura, sin efectos):
 *  · palabras de lectura (`rol: 'valor'`) presentes ⇒ 'ocr_global', o
 *    'segunda_pasada' si el canal de relectura adoptó la zona (`zona_reescalada`);
 *  · campo de texto sin palabras de lectura ⇒ 'sin_lectura' con el rect fijo;
 *  · campo de tinta (firma/presencia/checkbox): no hay palabras de OCR — su
 *    evidencia es la banda medida de la pasada global ('ocr_global'), o
 *    'sin_lectura' si la zona no se resolvió.
 */
export function evidenciaDeCampo(c: ResultadoCampoUniversal): EvidenciaCampo {
  const palabrasValor = (c.palabras ?? []).filter((p) => p.rol === 'valor');
  const bboxesPalabras: RectNorm[] = palabrasValor.map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h }));
  const relectura = c.banderas.includes('zona_reescalada');
  // «Sin lectura» SOLO cuando de verdad no hubo lectura: estado no_encontrado, o
  // texto sin palabras Y sin valor. Un campo con VALOR leído (por respaldo, por
  // proyección o por una resolución sin palabras publicadas) NO es «sin lectura»:
  // su evidencia es la de la pasada global con el rect fijo — decir «nada leído»
  // sobre un campo con valor mentiría (regla 5: lo mostrado es lo leído).
  const sinLectura =
    c.estado === 'no_encontrado' ||
    (c.tipo === 'texto' && bboxesPalabras.length === 0 && (c.valor === null || c.valor === ''));
  const fuenteEvidencia: FuenteEvidencia = sinLectura
    ? 'sin_lectura'
    : relectura
      ? 'segunda_pasada'
      : 'ocr_global';
  return {
    fuenteEvidencia,
    bboxUsado: bboxesPalabras.length > 0 ? unionRects(bboxesPalabras) : (c.rect ?? null),
    bboxesPalabras,
    cropUsado: c.crop ?? null,
  };
}

/** Formateo COMPARTIDO (Studio y Tamiz) del detalle de evidencia: una sola
 *  verdad del rótulo, los hosts solo la invocan. */
export function fuenteEvidenciaLegible(f: FuenteEvidencia): string {
  switch (f) {
    case 'segunda_pasada':
      return 'evidencia de la segunda pasada (palabra releída a alta resolución)';
    case 'sin_lectura':
      return 'sin lectura: caja declarada, nada leído';
    default:
      return 'evidencia de la pasada global';
  }
}
