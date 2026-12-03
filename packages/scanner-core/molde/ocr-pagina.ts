// Preprocesado del PASE DE PÁGINA del OCR: la cadena upscale → B/W → margen →
// DPI que decide si el motor localiza los rótulos impresos («Firma») y por tanto
// si mide tinta o cae a `referencia`. Vive aquí para que Molde Studio y Tamiz le
// entreguen al MISMO Tesseract el MISMO material de página — la ronda #37 midió
// 46 anclas de un lado contra 6 del otro con el mismo molde y el mismo motor, y
// la diferencia no era el reconocedor sino la imagen que entraba (D-2).
//
// Las bboxes salen en el espacio del OCR (1600 + marco), pero el motor recorta
// tinta sobre el canvas que recibió: `reescalar` deshace margen y escala, y por
// eso el margen se RESTA antes de escalar — va pegado al borde del canvas de
// entrada, no se aplica dos veces.

import { aplicarFiltroBw } from '../core/image-processor';
import { canvasCon } from '../dominio/image-utils';
import type { LineaOcr } from './ocr-tipos';

/** Lado mayor del render que ve el motor: EXACTO (agranda si es menor). */
export const LADO_MOTOR = 1600;

/** Margen blanco del pase de página, fracción del lado mayor del canvas ya
 *  escalado. MEDIDO: sin él Tesseract descarta la última línea cuando el texto
 *  toca el borde, y el quad cierra DENTRO del papel, así que «Firma» llega
 *  pegada al borde inferior. */
export const MARGEN_FRAC = 0.03;

/** DPI declarado del pase de página: la lib estima 235–284 sobre este render y
 *  con la subestimación descarta la franja inferior sombreada. */
export const DPI_PAGINA = '300';

/** Ancho del marco blanco, en píxeles del canvas del OCR. */
export function margenPagina(w: number, h: number): number {
  return Math.round(Math.max(w, h) * MARGEN_FRAC);
}

export type SalidaOcr = { lines: LineaOcr[]; conf: number | null };

/** Lleva un resultado de OCR del espacio del motor (1600 + margen) al del canvas
 *  recibido. */
export function reescalar(res: SalidaOcr, fx: number, fy: number, margen = 0): SalidaOcr {
  const escala = (b: [number, number, number, number]): [number, number, number, number] => [
    Math.round((b[0] - margen) * fx),
    Math.round((b[1] - margen) * fy),
    Math.round((b[2] - margen) * fx),
    Math.round((b[3] - margen) * fy),
  ];
  return {
    conf: res.conf,
    lines: res.lines.map((l) => ({
      texto: l.texto,
      bbox: escala(l.bbox),
      palabras: l.palabras.map((w) => ({ texto: w.texto, conf: w.conf, bbox: escala(w.bbox) })),
    })),
  };
}

/** Escala un canvas al lado mayor EXACTAMENTE `lado` (agranda si es menor): el
 *  modelo de Tesseract está calibrado a ese tamaño de glifo. */
export function canvasLadoMotor(
  canvas: HTMLCanvasElement,
  lado: number = LADO_MOTOR,
): HTMLCanvasElement {
  const mayor = Math.max(canvas.width, canvas.height);
  if (mayor === lado) return canvas;
  const escala = lado / mayor;
  const w = Math.max(1, Math.round(canvas.width * escala));
  const h = Math.max(1, Math.round(canvas.height * escala));
  const out = canvasCon(w, h);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, w, h);
  return out;
}

/** Binariza (el filtro B/W del core: unsharp + sombras + Bradley-Roth +
 *  despeckle) y monta el marco blanco. `null` si no se pueden leer los píxeles
 *  → el caller usa el canvas sin preparar: el preprocesado mejora, nunca puede
 *  tumbar la corrida. */
export function binarizarConMargen(
  canvas: HTMLCanvasElement,
  margen: number,
): HTMLCanvasElement | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  let pix: ImageData;
  try {
    pix = ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    return null;
  }
  const rgba = aplicarFiltroBw(pix.data, canvas.width, canvas.height);
  if (rgba.length === 0) return null;
  const out = canvasCon(canvas.width + 2 * margen, canvas.height + 2 * margen);
  const octx = out.getContext('2d', { willReadFrequently: true });
  if (!octx) return null;
  // putImageData reemplaza (no compone), así que el blanco se pone a mano.
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, out.width, out.height);
  const img = octx.createImageData(canvas.width, canvas.height);
  img.data.set(rgba);
  octx.putImageData(img, margen, margen);
  return out;
}

export interface PreparoPagina {
  /** Lo que hay que OCR-ear, en px del espacio del OCR. */
  canvas: HTMLCanvasElement;
  /** Marco blanco efectivamente montado (0 si no se pudo binarizar). */
  margen: number;
  /** Escalas de vuelta al canvas recibido. */
  fx: number;
  fy: number;
}

/** La cadena completa sobre el canvas del motor. `fx`/`fy` se miden contra el
 *  render de 1600 (no contra el preparado), que es lo que `reescalar` espera. */
export function prepararPaginaOcr(
  canvas: HTMLCanvasElement,
  lado: number = LADO_MOTOR,
): PreparoPagina {
  const base = canvasLadoMotor(canvas, lado);
  const fx = canvas.width / base.width;
  const fy = canvas.height / base.height;
  const margen = margenPagina(base.width, base.height);
  const prep = binarizarConMargen(base, margen);
  if (!prep) return { canvas: base, margen: 0, fx, fy };
  return { canvas: prep, margen, fx, fy };
}
