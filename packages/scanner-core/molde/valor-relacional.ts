// v3.4.0 (plan §O, 2026-11-28) — EXTRACCIÓN RELACIONAL del valor de un campo
// a partir del OCR global de la página, RELATIVO al ancla encontrada.
//
// El contrato `campo.extraccion` declara CÓMO leer el valor sin memorizar
// coordenadas: las zonas del molde eran offsets calibrados a un escaneo de
// referencia y un impreso real (desplazado, escalado, otra impresora) caía
// fuera. Aquí el valor se deduce del TEXTO ya leído por OCR:
//  - 'linea_ancla'    → la línea completa donde cayó el ancla;
//  - 'resto_linea'    → las palabras a la derecha (o izquierda) del ancla en
//                       su misma línea;
//  - 'siguiente_linea'→ la línea OCR más cercana DEBAJO del ancla con solape
//                       horizontal (formularios con el valor en la línea de abajo).
//
// Todo es PURO (bun-testable): no toca DOM, ni canvas, ni OCR. La decisión de
// qué lectura gana (relacional vs rect) vive en `evaluarCampo` (patrón +
// confianza primero; la zona sólo desempata; empate ⇒ `relacion_ambigua`).

import type { CampoUniversal, RectNorm } from './universal-types';
import type { LineaOcr, PalabraOcr } from './ocr-tipos';

export interface ValorRelacional {
  texto: string;
  conf: number | null;
  modo: 'linea_ancla' | 'resto_linea' | 'siguiente_linea';
  /** BBox en px del canvas de las palabras usadas (para overlay/diagnóstico). */
  bbox: [number, number, number, number];
}

function solape(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function confMedia(palabras: PalabraOcr[]): number | null {
  const con = palabras.filter((p) => Number.isFinite(p.conf) && p.conf >= 0);
  if (!con.length) return null;
  return con.reduce((s, p) => s + p.conf, 0) / con.length;
}

function textoDe(palabras: PalabraOcr[]): string {
  return palabras
    .map((p) => p.texto)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bboxDe(palabras: PalabraOcr[]): [number, number, number, number] | null {
  if (!palabras.length) return null;
  const xs0 = palabras.map((p) => p.bbox[0]);
  const ys0 = palabras.map((p) => p.bbox[1]);
  const xs1 = palabras.map((p) => p.bbox[2]);
  const ys1 = palabras.map((p) => p.bbox[3]);
  return [Math.min(...xs0), Math.min(...ys0), Math.max(...xs1), Math.max(...ys1)];
}

/**
 * La línea OCR que mejor representa el ancla: máximo solape vertical con el
 * rect del ancla (expandido por `radio` como fracción de página; default 0.02).
 * Exige solape horizontal o proximidad de centro — nunca una línea de otra
 * columna a la misma altura.
 */
export function lineaDelAncla(
  lineas: LineaOcr[],
  ancla: RectNorm,
  canvasW: number,
  canvasH: number,
  radio = 0.02,
): LineaOcr | null {
  const ax0 = ancla.x * canvasW;
  const ay0 = ancla.y * canvasH;
  const ax1 = (ancla.x + ancla.w) * canvasW;
  const ay1 = (ancla.y + ancla.h) * canvasH;
  const margenY = Math.max(2, radio * canvasH);
  let mejor: LineaOcr | null = null;
  let mejorScore = -1;
  for (const l of lineas) {
    const [x0, y0, x1, y1] = l.bbox;
    const sv = solape(y0, y1, ay0 - margenY, ay1 + margenY);
    if (sv <= 0) continue;
    const sh = solape(x0, x1, ax0, ax1);
    const cercaCentro =
      Math.abs((x0 + x1) / 2 - (ax0 + ax1) / 2) <= Math.max(x1 - x0, ax1 - ax0);
    if (sh <= 0 && !cercaCentro) continue;
    const alto = Math.max(1, y1 - y0);
    const cy = (y0 + y1) / 2;
    const cya = (ay0 + ay1) / 2;
    const score = sv / alto + 1 / (1 + Math.abs(cy - cya)) * 0.001;
    if (score > mejorScore) {
      mejorScore = score;
      mejor = l;
    }
  }
  return mejor;
}

/** Palabras del RESTO de la línea respecto al ancla: primero a la derecha
 *  (borde derecho del ancla); si no hay, a la izquierda. */
export function palabrasResto(linea: LineaOcr, ancla: RectNorm, canvasW: number): PalabraOcr[] {
  const ax0 = ancla.x * canvasW;
  const ax1 = (ancla.x + ancla.w) * canvasW;
  const tol = Math.max(2, ancla.w * canvasW * 0.05);
  const derecha = linea.palabras.filter((p) => p.bbox[0] >= ax1 - tol);
  if (derecha.length) return derecha;
  return linea.palabras.filter((p) => p.bbox[2] <= ax0 + tol);
}

/**
 * La línea OCR más cercana DEBAJO del ancla, con solape horizontal y dentro de
 * `radio` (fracción de página, default 0.08). Excluye la propia línea del ancla.
 */
export function lineaSiguiente(
  lineas: LineaOcr[],
  ancla: RectNorm,
  canvasW: number,
  canvasH: number,
  radio = 0.08,
): LineaOcr | null {
  const ax0 = ancla.x * canvasW;
  const ax1 = (ancla.x + ancla.w) * canvasW;
  const ay0 = ancla.y * canvasH;
  const ay1 = (ancla.y + ancla.h) * canvasH;
  const cya = (ay0 + ay1) / 2;
  let mejor: LineaOcr | null = null;
  let mejorDy = Infinity;
  for (const l of lineas) {
    const [x0, y0, x1, y1] = l.bbox;
    const cy = (y0 + y1) / 2;
    if (cy <= cya) continue;
    const dy = y0 - ay1;
    // No aceptar la MISMA línea (solape vertical alto con el ancla).
    if (solape(y0, y1, ay0, ay1) > (y1 - y0) * 0.5) continue;
    if (dy > radio * canvasH) continue;
    const sh = solape(x0, x1, ax0, ax1);
    if (sh <= 0) continue;
    if (dy < mejorDy) {
      mejorDy = dy;
      mejor = l;
    }
  }
  return mejor;
}

/** Palabras de la línea siguiente dentro de la banda horizontal del ancla
 *  (expandida a la derecha: el valor suele empezar bajo el rótulo). */
export function palabrasEnBanda(
  linea: LineaOcr,
  ancla: RectNorm,
  canvasW: number,
): PalabraOcr[] {
  const ax0 = ancla.x * canvasW - Math.max(2, ancla.w * canvasW * 0.05);
  const ax1 = (ancla.x + ancla.w) * canvasW + Math.max(4, ancla.w * canvasW * 0.25);
  return linea.palabras.filter((p) => {
    const cx = (p.bbox[0] + p.bbox[2]) / 2;
    return cx >= ax0 && cx <= ax1;
  });
}

/**
 * G-11 (medido 2026-11-28 en fotos reales): un valor que es el trozo que sobra
 * de una línea-rótulo escrita TODA en mayúsculas no es un dato leído, es parte
 * del propio rótulo. El caso real: el ancla `Recibi de` casaba por tolerancia
 * con el título «RECIBO DE PAGO», `resto_linea` devolvía `PAGO` y el campo
 * quedaba `ok` al 95 %. Puro y testeable; solo debe consultarse cuando el campo
 * no trae evidencia de forma (ni `patron` heredado ni `limpiar_valor`).
 */
export function esFragmentoDeRotulo(valor: string, linea: LineaOcr | null): boolean {
  if (!linea) return false;
  const v = valor.trim();
  if (v.length < 2) return false;
  if (v.split(/\s+/).length > 2) return false;
  if (/[a-záéíóúüñ]/.test(v)) return false;
  if (/[0-9]/.test(v)) return false;
  if (/[a-záéíóúüñ]/.test(linea.texto)) return false;
  return linea.texto.toUpperCase().includes(v.toUpperCase());
}

/** Valor del campo según `campo.extraccion`, usando el OCR global y el rect
 * REAL del ancla encontrada. `null` = sin lectura relacional (el llamador
 * conserva la lectura por rect). PURA.
 */
export function valorRelacionalDe(
  campo: CampoUniversal,
  lineas: LineaOcr[],
  anclaRect: RectNorm,
  canvasW: number,
  canvasH: number,
): ValorRelacional | null {
  const ext = campo.extraccion;
  if (!ext || ext.modo === 'rect') return null;

  if (ext.modo === 'linea_ancla') {
    const l = lineaDelAncla(lineas, anclaRect, canvasW, canvasH, ext.radio ?? 0.02);
    if (!l) return null;
    const texto = l.texto.replace(/\s+/g, ' ').trim();
    if (!texto) return null;
    return { texto, conf: confMedia(l.palabras), modo: 'linea_ancla', bbox: l.bbox };
  }

  if (ext.modo === 'resto_linea') {
    const l = lineaDelAncla(lineas, anclaRect, canvasW, canvasH, ext.radio ?? 0.02);
    if (!l) return null;
    const ps = palabrasResto(l, anclaRect, canvasW);
    const texto = textoDe(ps);
    if (!texto) return null;
    return {
      texto,
      conf: confMedia(ps),
      modo: 'resto_linea',
      bbox: bboxDe(ps) ?? l.bbox,
    };
  }

  // siguiente_linea
  const l = lineaSiguiente(lineas, anclaRect, canvasW, canvasH, ext.radio ?? 0.08);
  if (!l) return null;
  const banda = palabrasEnBanda(l, anclaRect, canvasW);
  const usar = banda.length ? banda : l.palabras;
  const texto = textoDe(usar);
  if (!texto) return null;
  return {
    texto,
    conf: confMedia(usar),
    modo: 'siguiente_linea',
    bbox: bboxDe(usar) ?? l.bbox,
  };
}