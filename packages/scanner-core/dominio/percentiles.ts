/**
 * Percentiles de un histograma de grises: el núcleo que `core/canvas-imagen`
 * (estiramiento p5-p95 en el canvas) y `molde/imageproc` (realce de recortes)
 * calculaban igual, copia y copia. Cada llamador sigue armando su histograma a
 * su manera — una imagen ya en gris lee un canal, un RGBA calcula la luma — y
 * aquí solo vive el barrido, que sí era idéntico.
 */

/** `span` mínimo 8: una imagen casi plana daría p95-p5 = 0 y dividiría por cero. */
export function percentilesP5P95(
  hist: Uint32Array,
  total: number,
): { p5: number; p95: number; span: number } {
  let acc = 0;
  let p5 = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total * 0.05) {
      p5 = v;
      break;
    }
  }
  acc = 0;
  let p95 = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total * 0.95) {
      p95 = v;
      break;
    }
  }
  return { p5, p95, span: Math.max(8, p95 - p5) };
}
