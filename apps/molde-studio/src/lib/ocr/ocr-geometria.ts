// Geometría PURA del preprocesado OCR de página — sin DOM, sin worker, sin
// navegador: es lo único comprobable desde un test.
//
// El pase de página (`ocrLinesTesseract`) no OCR-ea el canvas que le da el motor:
// lo escala al lado mayor 1600, lo binariza con el filtro B/W de Tamiz y le monta
// un margen blanco. Las bboxes salen en ESE espacio y el motor recorta tinta
// sobre su propio canvas, así que hay que devolverlas al sistema de coordenadas
// de entrada restando primero el margen (que vive en el espacio del OCR) y
// escalando después.

import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

/** Margen blanco del pase de página, fracción del lado mayor del canvas ya
 *  escalado. MEDIDO: sin él Tesseract descarta la última línea cuando el texto
 *  toca el borde, y aquí el quad cierra DENTRO del papel (0,9475–0,965 frente a
 *  papel hasta 0,995), así que «Firma» llega pegada al borde inferior. */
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
 *  recibido. El margen se RESTA antes de escalar: va pegado al borde del canvas
 *  de entrada, no se aplica dos veces. */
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
