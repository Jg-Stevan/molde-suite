/**
 * medición compartida de anclas para la receta de autoría
 * =========================================================
 * Lo mismo que usa `scripts/nuevo-molde.ts` al medir la hoja de referencia y
 * `scripts/validar-molde.ts` al auditar (T3/T4): TODAS las apariciones de un
 * rótulo, no solo la ganadora. La unicidad es lo que decide si un rótulo puede
 * votar en el arnés (`votosAnclasRef` exige exactamente una) y lo que delata la
 * trampa del mini-rótulo que casaba con su propio valor («CALLE» vs «Calle N…», dirección anonimizada).
 *
 * Reutiliza el puntaje REAL del motor (`buscarAncla` + `ANCLA_SCORE_MIN`): si aquí
 * un rótulo no aparece, en campo tampoco.
 */
import { ANCLA_SCORE_MIN, buscarAncla } from '../../packages/scanner-core/molde/universal-engine';
import type { LineaOcr } from '../../packages/scanner-core/molde/ocr-tipos';
import type { RectNorm } from '../../packages/scanner-core/molde/universal-types';

/** Dos hits a < 1 % de centro son la MISMA aparición (el OCR recorta el span). */
export const MISMO_RECT = 0.01;

export interface Aparicion {
  rect: RectNorm;
  score: number;
  /** Índice de la línea física del sidecar que lo produjo (para descartarla). */
  linea: number;
}

export const centro = (r: RectNorm): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];

/** `esperado` SOLO desambúa entre candidatas; la coordenada devuelta es la medida. */
export function aparicionesDeAncla(
  rotulo: string,
  lineas: LineaOcr[],
  dims: { w: number; h: number },
  esperado?: RectNorm,
  tope = 4,
): Aparicion[] {
  const disponibles = lineas.map((_, i) => i);
  const salida: Aparicion[] = [];
  for (let ronda = 0; ronda < tope; ronda++) {
    const candidatas = disponibles.map((i) => lineas[i]);
    if (!candidatas.length) break;
    const hit = buscarAncla(rotulo, candidatas, dims.w, dims.h, esperado);
    if (!hit || hit.score < ANCLA_SCORE_MIN) break;
    const [cx, cy] = centro(hit.rect);
    if (
      salida.some(
        (p) => Math.abs(centro(p.rect)[0] - cx) < MISMO_RECT && Math.abs(centro(p.rect)[1] - cy) < MISMO_RECT,
      )
    ) {
      break;
    }
    // La línea ganadora es la física que contiene el centro del hit.
    const linea = disponibles.find((i) => {
      const l = lineas[i];
      const lx = (l.bbox[0] + l.bbox[2]) / 2 / dims.w;
      const ly = (l.bbox[1] + l.bbox[3]) / 2 / dims.h;
      return Math.abs(lx - cx) < MISMO_RECT && Math.abs(ly - cy) < MISMO_RECT * 1.5;
    });
    salida.push({ rect: hit.rect, score: hit.score, linea: linea ?? -1 });
    if (linea === undefined) break;
    disponibles.splice(disponibles.indexOf(linea), 1);
  }
  return salida;
}

/** Rect normalizado de la banda donde el campo relacional va a LEER (espejo de
 *  `bandaAdyacente`, universal-engine.ts:651, que es privado y no se toca).
 *
 *  `finura` es el espejo de `aplicarFinura` (universal-engine.ts:740): el `zona` del
 *  molde se aplica DESPUÉS de la banda, con x/y como OFFSET y w/h como TAMAÑO FINAL
 *  (0 = hereda). Importa porque la banda cruda es `ancla medido → borde ABSOLUTO del
 *  faro`: si el papel fotografiado se corre hacia abajo, ese resto se come y la banda
 *  colapsa a ~0. Con `finura.h` fijo la banda nace del rótulo medido y viaja con él. */
export const bandaDeLectura = (
  ancla: RectNorm,
  faro: RectNorm,
  direccion: 'abajo' | 'arriba' | 'derecha' | 'izquierda',
  finura?: RectNorm,
): RectNorm => {
  const base =
    direccion === 'abajo'
      ? {
          x: faro.x,
          y: Math.min(0.999, ancla.y + ancla.h),
          w: faro.w,
          h: Math.max(0.004, faro.y + faro.h - (ancla.y + ancla.h)),
        }
      : direccion === 'arriba'
        ? { x: faro.x, y: faro.y, w: faro.w, h: Math.max(0.004, ancla.y - faro.y) }
        : direccion === 'derecha'
          ? { x: ancla.x + ancla.w, y: faro.y, w: Math.max(0.004, faro.x + faro.w - (ancla.x + ancla.w)), h: faro.h }
          : { x: faro.x, y: ancla.y, w: Math.max(0.004, ancla.x - faro.x), h: ancla.h };
  if (!finura) return base;
  return {
    x: base.x + (finura.x ?? 0),
    y: base.y + (finura.y ?? 0),
    w: finura.w && finura.w > 0 ? finura.w : base.w,
    h: finura.h && finura.h > 0 ? finura.h : base.h,
  };
};

/**
 * R12 — cota de la COLUMNA dentro de una fila de mini-rótulos (regla, no detalle).
 *
 * La columna de lectura cierra en el siguiente rótulo de la fila (en x). Si ese vecino
 * NO se midió en la hoja de referencia —medido en `calle`: «NRO.» lo pierde el OCR de
 * campo y en otra hoja sale como «HRO.»—, el «siguiente» pasa a ser el vecino MÁS
 * LEJANO que sí se midió («PISO», x 0,670) y la banda se traga la columna entera de al
 * lado con su valor. TECHO: el borde derecho de la celda impresa declarada (0,56366),
 * que es geometría del papel medida en la plantilla y cae antes del centro del rótulo
 * vecino (0,573 medido en la hoja). Un vecino medido MÁS ACÁ del techo sigue mandando:
 * la cota cierra, no abre.
 *
 * `redondear` entra por parámetro para que la regla sea pura y testeable.
 */
export function cotarColumna(
  celda: RectNorm,
  vecinos: RectNorm[],
  xAncla: number,
  redondear: (n: number) => number = (n) => n,
): number {
  const techo = redondear(celda.x + celda.w);
  const vecinoMedido = [...vecinos]
    .map((v) => redondear(v.x))
    .filter((x) => x > redondear(xAncla) + 0.005)
    .sort((a, b) => a - b)[0];
  return Math.min(vecinoMedido ?? techo, techo);
}

export const dentro = (r: RectNorm, caja: RectNorm, holgura = 0): boolean =>
  r.x >= caja.x - holgura &&
  r.y >= caja.y - holgura &&
  r.x + r.w <= caja.x + caja.w + holgura &&
  r.y + r.h <= caja.y + caja.h + holgura;
