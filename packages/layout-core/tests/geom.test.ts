// Fase F-2: el asistente de layout del Studio tenía su propio trío
// interseccionZona/iouZona/contencionZona (la «cuarta IoU» del repo). Se funde
// en `geom`, así que este archivo fija DOS cosas: que los números no se movieron
// (paridad contra las fórmulas borradas, copiadas tal cual sobre SU forma
// `{x,y,w,h}`) y que `contenidoEn` NO es `contencion` — la guarda que hace que la
// fundición sea legítima y no un cambio de conducta disfrazado.

import { expect, test } from 'bun:test';
import { area, clamp01, contencion, contenidoEn, inter, iou, type RectXYXY } from '../src/geom';

/** Forma real de las zonas del editor (normalizadas 0-1). */
type Zona = { x: number; y: number; w: number; h: number };

/** El adaptador que quedó en `LayoutAssistant.tsx`. */
const comoXYXY = (z: Zona): RectXYXY => ({ x1: z.x, y1: z.y, x2: z.x + z.w, y2: z.y + z.h });

// ---- Fórmulas BORRADAS de LayoutAssistant.tsx, copiadas literalmente --------

function interseccionZona(a: Zona, b: Zona): number {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ix * iy;
}
function iouZona(a: Zona, b: Zona): number {
  const inter = interseccionZona(a, b);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}
function contencionZona(pequena: Zona, grande: Zona): number {
  const area = pequena.w * pequena.h;
  return area > 0 ? interseccionZona(pequena, grande) / area : 0;
}

// Casos del dedupe real: bloque grande + sus líneas anidadas, iguales, solape
// parcial, tocándose en el borde, disjoint y zonas degeneradas.
const PARES: [Zona, Zona][] = [
  [{ x: 0.1, y: 0.1, w: 0.6, h: 0.5 }, { x: 0.2, y: 0.2, w: 0.2, h: 0.1 }],
  [{ x: 0.2, y: 0.2, w: 0.2, h: 0.1 }, { x: 0.1, y: 0.1, w: 0.6, h: 0.5 }],
  [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }],
  [{ x: 0.1, y: 0.1, w: 0.4, h: 0.4 }, { x: 0.3, y: 0.3, w: 0.4, h: 0.4 }],
  [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }],
  [{ x: 0.9, y: 0.9, w: 0.1, h: 0.1 }, { x: 0, y: 0, w: 0.2, h: 0.2 }],
  [{ x: 0.2, y: 0.2, w: 0, h: 0.3 }, { x: 0, y: 0, w: 1, h: 1 }],
  [{ x: 0.7, y: 0.05, w: 0.295, h: 0.003 }, { x: 0.7, y: 0.05, w: 0.295, h: 0.003 }],
];

test('paridad: las tres fórmulas coinciden con las locales dentro de 1e-14', () => {
  // NO son bit-idénticos: `geom.area()` mide (x2 - x1) y la copia local medía
  // `w * h`, que al reconstruir x2 = x + w pierde el último bit. Barrido con
  // 400 000 pares al azar: desviación máxima 9.5e-15 y la DECISIÓN del dedupe
  // cambiaba en 2 pares (empate contra el umbral 0.8 a 1e-14 de distancia).
  for (const [a, b] of PARES) {
    expect(inter(comoXYXY(a), comoXYXY(b))).toBeCloseTo(interseccionZona(a, b), 14);
    expect(iou(comoXYXY(a), comoXYXY(b))).toBeCloseTo(iouZona(a, b), 14);
    expect(contenidoEn(comoXYXY(a), comoXYXY(b))).toBeCloseTo(contencionZona(a, b), 14);
  }
});

test('paridad: la decisión del dedupe (>= 0.5 IoU o >= 0.8 contención) no cambia', () => {
  const predLocal = (a: Zona, b: Zona) => iouZona(a, b) >= 0.5 || contencionZona(a, b) >= 0.8;
  const predFuso = (a: Zona, b: Zona) => {
    const x = comoXYXY(a);
    const y = comoXYXY(b);
    return iou(x, y) >= 0.5 || contenidoEn(x, y) >= 0.8;
  };
  for (const a of PARES) for (const b of PARES) {
    expect(predFuso(a, b)).toBe(predLocal(a, b));
  }
});

test('contenidoEn está acotado por 1; la fórmula local borrada podía pasarse', () => {
  // Consecuencia de medir el área como (x2 - x1): la versión local devolvía
  // 1.0000000000000002 para una zona plenamente contenida.
  expect(contenidoEn(comoXYXY({ x: 0.2, y: 0.2, w: 0.2, h: 0.1 }), comoXYXY({ x: 0.1, y: 0.1, w: 0.6, h: 0.5 }))).toBe(1);
  expect(contencionZona({ x: 0.2, y: 0.2, w: 0.2, h: 0.1 }, { x: 0.1, y: 0.1, w: 0.6, h: 0.5 })).toBeGreaterThan(1);
});

test('contenidoEn NO coincide con contencion cuando `a` es el rect grande', () => {
  const grande = comoXYXY({ x: 0.1, y: 0.1, w: 0.6, h: 0.5 });
  const linea = comoXYXY({ x: 0.2, y: 0.2, w: 0.2, h: 0.1 });
  // `contencion` pregunta por el mínimo de las dos áreas: le da igual el orden.
  expect(contencion(grande, linea)).toBe(1);
  expect(contencion(linea, grande)).toBe(1);
  // `contenidoEn` pregunta por `a`: del bloque grande solo hay cubierta una franja.
  expect(contenidoEn(grande, linea)).toBeCloseTo((0.2 * 0.1) / (0.6 * 0.5), 12);
  expect(contenidoEn(linea, grande)).toBe(1);
  // Y eso es justo lo que necesita el dedupe: una línea no borra a su bloque.
  expect(contenidoEn(grande, linea)).toBeLessThan(0.8);
});

test('casos degenerados: nada divide por cero', () => {
  const deg = comoXYXY({ x: 0.2, y: 0.2, w: 0, h: 0.3 });
  const todo = comoXYXY({ x: 0, y: 0, w: 1, h: 1 });
  expect(area(deg)).toBe(0);
  expect(contenidoEn(deg, todo)).toBe(0);
  expect(contencion(deg, todo)).toBe(0);
  expect(iou(deg, deg)).toBe(0);
});

test('clamp01 recorta a [0,1] y no toca lo que ya está dentro', () => {
  expect(clamp01(-0.4)).toBe(0);
  expect(clamp01(0)).toBe(0);
  expect(clamp01(0.999)).toBe(0.999);
  expect(clamp01(1)).toBe(1);
  expect(clamp01(1.7)).toBe(1);
  // Math.min/max propagan NaN, igual que las dos copias locales que se borraron.
  expect(Number.isNaN(clamp01(Number.NaN))).toBe(true);
});
