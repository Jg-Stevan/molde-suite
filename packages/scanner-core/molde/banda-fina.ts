// v3.4.0 (plan §O fase 5) — SEGUNDO PASE DE BANDA FINA.
//
// Problema medido (N.6/N.7/N.10): la pasada de página completa a 1000-1600 px
// pierde la cabecera de los impresos reales (fecha y número del recibo); un
// RECORTE de esa banda con Tesseract PSM 6 ×3 la cierra (9/9 campos) a una
// fracción del coste de un motor nuevo. Este módulo decide CUÁNDO hace falta
// (documento limpio: nunca, coste 0), qué zona recortar y cómo fusionar las
// líneas del recorte con el mapa OCR de la página.
//
// Disparadores (plan §O): ≥2 obligatorios sin ancla localizada, o ≥1
// obligatorio con confianza < 0.7. Sin disparador NO se toca la red ni el OCR.
//
// Todo es PURO salvo la composición del canvas, que vive en el motor. Módulo
// sin DOM, sin OCR — bun-testable.

import type { CampoUniversal, RectNorm, ResultadoCampoUniversal } from './universal-types';
import type { LineaOcr } from './ocr-tipos';

export interface TriggerBanda {
  motivo: 'sin_ancla' | 'baja_confianza';
  /** IDs de los campos que dispararon el pase. */
  campos: string[];
  /** Unión normalizada de sus zonas (con padding y tope ya aplicados). */
  zona: RectNorm;
}

/** Relleno alrededor de la unión (fracción de página) — plan §O: +0.008. */
const PAD = 0.008;
/** Tope de cada lado de la zona (x 0.60–0.95 ya ocupa 0.35 de ancho; el tope
 *  evita que una unión dispersa recorte media página y multiplique el coste). */
const LADO_MAX_FRAC = 0.6;
/** Confianza mínima de un obligatorio leído para no pedir el pase (plan §O). */
export const CONF_MIN_BANDA = 0.7;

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

/** Zona aproximada de un campo: su rect REAL resuelto si existe; si no, el
 *  rect del ancla de referencia (calibrada por el molde). Un campo sin ancla
 *  ni rect no aporta zona (no se inventa). */
function zonaDeCampo(campo: CampoUniversal, fila: ResultadoCampoUniversal | undefined): RectNorm | null {
  if (fila?.rect) return fila.rect;
  if (campo.ancla?.rect) return campo.ancla.rect;
  return null;
}

/**
 * Decide si hace falta el segundo pase y con qué zona. `null` = no hace falta.
 * Dispara con ≥2 obligatorios SIN ancla ubicada o con ≥1 obligatorio leído con
 * confianza < 0.7 (los estados `firma_pendiente` con ancla ubicada NO
 * disparan: ninguna pasada de OCR crea tinta).
 */
export function decidirBandaFina(
  campos: readonly CampoUniversal[],
  resultados: readonly ResultadoCampoUniversal[],
): TriggerBanda | null {
  const porId = new Map(resultados.map((r) => [r.id, r]));
  const sinAncla: CampoUniversal[] = [];
  const bajaConf: CampoUniversal[] = [];
  for (const c of campos) {
    if (c.obligatorio !== true) continue;
    const f = porId.get(c.id);
    if (!f || f.estado !== 'ok') {
      // Sin fila o con fuente distinta de un hit REAL de ancla = el molde no
      // localizó el obligatorio en el OCR de página.
      if (!f || f.fuente !== 'ancla') sinAncla.push(c);
    } else if (typeof f.conf === 'number' && f.conf < CONF_MIN_BANDA) {
      bajaConf.push(c);
    }
  }
  const dispara = sinAncla.length >= 2 ? sinAncla : bajaConf.length >= 1 ? bajaConf : null;
  if (!dispara) return null;
  const zonas = dispara
    .map((c) => zonaDeCampo(c, porId.get(c.id)))
    .filter((z): z is RectNorm => z != null);
  if (zonas.length === 0) return null;
  let u = zonas[0];
  for (const z of zonas.slice(1)) u = unirRect(u, z);
  // Padding + tope por lado (centrado en la unión) + clamp a la página.
  let x = u.x - PAD;
  let y = u.y - PAD;
  let w = u.w + PAD * 2;
  let h = u.h + PAD * 2;
  if (w > LADO_MAX_FRAC) {
    x = u.x + (u.w - LADO_MAX_FRAC) / 2;
    w = LADO_MAX_FRAC;
  }
  if (h > LADO_MAX_FRAC) {
    y = u.y + (u.h - LADO_MAX_FRAC) / 2;
    h = LADO_MAX_FRAC;
  }
  x = Math.max(0, Math.min(1, x));
  y = Math.max(0, Math.min(1, y));
  w = Math.max(0.01, Math.min(1 - x, w));
  h = Math.max(0.01, Math.min(1 - y, h));
  return {
    motivo: sinAncla.length >= 2 ? 'sin_ancla' : 'baja_confianza',
    campos: dispara.map((c) => c.id),
    zona: { x, y, w, h },
  };
}

export interface PlanBanda {
  /** Recorte en px del canvas de página (antes de escalar). */
  xPx: number;
  yPx: number;
  wPx: number;
  hPx: number;
  /** Factor de ampliación aplicado (×3 salvo que el resultado supere el tope). */
  escala: number;
  /** Tamaño final del canvas de recorte. */
  ancho: number;
  alto: number;
}

/** Geometría del recorte: zona normalizada → px, ampliación ×3 con tope de
 *  lado (4000 px). `null` si el recorte es degenerado (<8 px). */
export function planDeBanda(
  zona: RectNorm,
  canvasW: number,
  canvasH: number,
  escalaDeseada = 3,
  ladoMaxPx = 4000,
): PlanBanda | null {
  const xPx = Math.max(0, Math.floor(zona.x * canvasW));
  const yPx = Math.max(0, Math.floor(zona.y * canvasH));
  const wPx = Math.min(canvasW - xPx, Math.ceil(zona.w * canvasW));
  const hPx = Math.min(canvasH - yPx, Math.ceil(zona.h * canvasH));
  if (wPx < 8 || hPx < 8) return null;
  const escala = Math.max(1, Math.min(escalaDeseada, ladoMaxPx / Math.max(wPx, hPx)));
  const ancho = Math.min(ladoMaxPx, Math.round(wPx * escala));
  const alto = Math.min(ladoMaxPx, Math.round(hPx * escala));
  return { xPx, yPx, wPx, hPx, escala, ancho, alto };
}

/** Proyecta una caja del recorte (ya ampliado) al espacio del canvas de
 *  página. `escala` = factor aplicado al recorte. */
export function bboxDeBanda(
  bbox: [number, number, number, number],
  plan: Pick<PlanBanda, 'xPx' | 'yPx' | 'escala'>,
): [number, number, number, number] {
  const [x0, y0, x1, y1] = bbox;
  return [
    plan.xPx + x0 / plan.escala,
    plan.yPx + y0 / plan.escala,
    plan.xPx + x1 / plan.escala,
    plan.yPx + y1 / plan.escala,
  ];
}

function iou(a: [number, number, number, number], b: [number, number, number, number]): number {
  const ix0 = Math.max(a[0], b[0]);
  const iy0 = Math.max(a[1], b[1]);
  const ix1 = Math.min(a[2], b[2]);
  const iy1 = Math.min(a[3], b[3]);
  const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
  if (inter <= 0) return 0;
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - inter;
  return union > 0 ? inter / union : 0;
}

/** Fusiona las líneas del recorte con las de página: una línea nueva entra
 *  SOLO si no duplica (IoU de bbox > 0.6) una ya existente — el mapa primario
 *  nunca se pisa, solo se completa. PURA. */
export function fusionarLineas(
  base: readonly LineaOcr[],
  extra: readonly LineaOcr[],
  iouMin = 0.6,
): { lineas: LineaOcr[]; agregadas: number } {
  const lineas = [...base];
  let agregadas = 0;
  for (const l of extra) {
    if (!l.texto.trim()) continue;
    if (lineas.some((x) => iou(x.bbox, l.bbox) >= iouMin)) continue;
    lineas.push(l);
    agregadas++;
  }
  return { lineas, agregadas };
}