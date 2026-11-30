/**
 * Varianza del Laplaciano sobre píxeles RGBA ya traídos a un array: la medida
 * de nitidez que los dos hooks de cámara calculaban con veinte líneas
 * idénticas cada uno (`useAnilloBestShot` a 120 px, `useSesiónCamara` a 96).
 *
 * Se conserva EXACTO el algoritmo — gris por promedio de canales (no por
 * luma ponderada: así estaba), ventana interior 1..n-2 y varianza poblacional
 * `E[l²] − E[l]²`. El lado W lo elige cada llamador porque cambiar la
 * resolución de muestreo cambia el score, y de eso viven el anillo y el
 * disparo.
 */

/** `px` son los RGBA de un getImageData (4 bytes por píxel, W×H en orden fila). */
export function varianzaLaplaciano(
  px: Uint8ClampedArray | Uint8Array,
  W: number,
  H: number,
): number {
  const g = new Float32Array(W * H);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (px[p]! + px[p + 1]! + px[p + 2]!) / 3;
  let suma = 0;
  let suma2 = 0;
  let n = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const l = 4 * g[i]! - g[i - 1]! - g[i + 1]! - g[i - W]! - g[i + W]!;
      suma += l;
      suma2 += l * l;
      n++;
    }
  }
  if (!n) return 0;
  const media = suma / n;
  return suma2 / n - media * media;
}

/** Altura que mantiene la proporción de origen para un ancho fijo. */
export function ladoProporcional(anchoOriginal: number, altoOriginal: number, W: number): number {
  return Math.max(1, Math.round((altoOriginal / anchoOriginal) * W));
}
