// HUECOS DEL PAPEL EN EL TEXTO OCR (2026-12-12)
//
// Tesseract devuelve la caja de CADA palabra; su `data.text` une con un solo
// espacio rótulos que en el papel están en columnas distintas («Número de
// Documento:» … «Teléfono:»). Aquí el renglón se reconstruye con el aire medido
// entre cajas: cada hueco se vuelve espacios (mínimo 1), sin cambiar palabras ni
// orden. Es PRESENTACIÓN — el veredicto se calcula con las líneas del motor, no
// con este texto.

import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

/** Un espacio por cada fracción del alto de palabra: el ancho de un espacio
 *  tipográfico ronda la mitad del alto de la letra. */
const ALTO_POR_ESPACIO = 0.5;
/** Tope del separador: un salto de columna no debe empujar el renglón sin fin. */
const MAX_ESPACIOS = 40;

function altoMediano(lineas: LineaOcr[]): number {
  const alturas = lineas
    .flatMap((l) => l.palabras.map((p) => p.bbox[3] - p.bbox[1]))
    .filter((h) => h > 0)
    .sort((a, b) => a - b);
  return alturas[Math.floor(alturas.length / 2)] ?? 0;
}

/** Un renglón con sus huecos, ordenado por x. `pxPorEspacio` fija la escala. */
export function lineaConHuecos(linea: LineaOcr, pxPorEspacio: number): string {
  const palabras = [...linea.palabras].sort((a, b) => a.bbox[0] - b.bbox[0]);
  if (!palabras.length) return linea.texto;
  let out = palabras[0].texto;
  for (let i = 1; i < palabras.length; i++) {
    const hueco = palabras[i].bbox[0] - palabras[i - 1].bbox[2];
    const espacios = Math.min(MAX_ESPACIOS, Math.max(1, Math.round(hueco / pxPorEspacio)));
    out += ' '.repeat(espacios) + palabras[i].texto;
  }
  return out;
}

/** Un renglón por línea del OCR, todos con la MISMA escala de espacios. */
export function lineasConHuecos(lineas: LineaOcr[]): string[] {
  const px = Math.max(4, altoMediano(lineas) * ALTO_POR_ESPACIO);
  return lineas.map((l) => lineaConHuecos(l, px));
}

/** Texto de la página con los huecos horizontales medidos. Vacío sin líneas. */
export function textoConHuecos(lineas: LineaOcr[]): string {
  return lineasConHuecos(lineas).join('\n');
}
