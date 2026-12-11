// r23 (2026-12-11) — `metricasFirmaDesdeGrises`: la matemática de trazos del
// motor, reachable SIN DOM. Existe para que el laboratorio
// (`scripts/verificar-impresos.ts`) mida los mismos trazos que el motor en vez
// de reimplementar el veredicto de tinta: dos verdades del mismo criterio es
// exactamente el defecto que cerró esta ronda.
//
// Regla 6 del criterio: TODO aquí es sintético (bloques y grano pintados a mano,
// ningún píxel de documento real).

import { describe, expect, test } from 'bun:test';
import { metricasFirma, metricasFirmaDesdeGrises } from './marca';
import { grayFromImageData } from './imageproc';
import { comoCanvas, lienzo, pincel, trazo, type CanvasFalso } from './canvas-falso';

const BLANCO = 255;
const TINTA = 0;
const W = 200;
const H = 60;
/** Piso de área de la función: max(8 px, 0,02% del área). Con estas dims manda 8. */
const PISO_AREA = Math.max(8, Math.round(W * H * 0.0002));

function grises(v = BLANCO): { g: Uint8Array; w: number; h: number } {
  return { g: new Uint8Array(W * H).fill(v), w: W, h: H };
}

function rect(g: Uint8Array, x: number, y: number, ancho: number, alto: number, v = TINTA): void {
  for (let j = y; j < y + alto; j++) {
    for (let i = x; i < x + ancho; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      g[j * W + i] = v;
    }
  }
}

/** Barra DIAGONAL gruesa: `largo` pasos en X y en Y con `grosor` px de pluma.
 *  Ni corrida horizontal ni vertical alcanza el kernel de `binarizeNoLines`
 *  (max(20, 0,083·ancho) = 20 px aquí), así que el filtro de líneas la deja. */
function diagonal(g: Uint8Array, x0: number, y0: number, largo: number, grosor: number): void {
  for (let k = 0; k < largo; k++) {
    for (let j = 0; j < grosor; j++) {
      rect(g, x0 + k + j, y0 + k, 1, 1);
      rect(g, x0 + k, y0 + k + j, 1, 1);
    }
  }
}

/** Grano de escáner: motas de 1 y 2 px repartidas, muy por debajo del piso. */
function ruido(g: Uint8Array): void {
  const specks: [number, number, number][] = [
    [10, 12, 1],
    [48, 40, 1],
    [92, 8, 2],
    [140, 44, 1],
    [176, 16, 2],
  ];
  for (const [x, y, lado] of specks) rect(g, x, y, lado, lado);
}

/** El gris crudo que produce un lienzo del arnés (mismos pesos que el motor). */
function grisesDelLienzo(c: CanvasFalso): { g: Uint8Array; w: number; h: number } {
  const ctx = c.getContext('2d')!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  return { g: grayFromImageData(img as unknown as ImageData), w: c.width, h: c.height };
}

describe('metricasFirmaDesdeGrises — la matemática sin DOM', () => {
  test('papel limpio (blanco puro): cero trazos, cero densidad, sin bbox', () => {
    const z = grises();
    const m = metricasFirmaDesdeGrises(z.g, z.w, z.h);
    expect(m.trazos).toBe(0);
    expect(m.densidad).toBe(0);
    expect(m.extension).toBe(0);
    expect(m.bbox).toBeNull();
  });

  test('barra diagonal gruesa: al menos un trazo y densidad positiva', () => {
    const z = grises();
    diagonal(z.g, 20, 8, 90, 9);
    const m = metricasFirmaDesdeGrises(z.g, z.w, z.h);
    expect(m.trazos).toBeGreaterThanOrEqual(1);
    expect(m.densidad).toBeGreaterThan(0);
  });

  test('dos motas separadas: exactamente DOS trazos', () => {
    const z = grises();
    rect(z.g, 30, 20, 14, 14);
    rect(z.g, 130, 20, 14, 14);
    const m = metricasFirmaDesdeGrises(z.g, z.w, z.h);
    expect(m.trazos).toBe(2);
    expect(m.bbox).not.toBeNull();
  });

  test('ruido de 1-2 px: por debajo del piso de área NO cuenta como trazo', () => {
    const z = grises();
    ruido(z.g);
    const m = metricasFirmaDesdeGrises(z.g, z.w, z.h);
    expect(PISO_AREA).toBe(8);
    expect(m.trazos).toBe(0);
    expect(m.bbox).toBeNull();
  });

  test('señal real + ruido: el grano no añade trazos', () => {
    const limpio = grises();
    diagonal(limpio.g, 20, 8, 90, 9);
    const sucio = grises();
    diagonal(sucio.g, 20, 8, 90, 9);
    ruido(sucio.g);
    expect(metricasFirmaDesdeGrises(sucio.g, sucio.w, sucio.h).trazos).toBe(
      metricasFirmaDesdeGrises(limpio.g, limpio.w, limpio.h).trazos,
    );
  });

  test('extensión y bbox acotados a [0,1]', () => {
    for (const pintar of [
      (z: { g: Uint8Array }) => diagonal(z.g, 20, 8, 90, 9),
      (z: { g: Uint8Array }) => {
        rect(z.g, 30, 20, 14, 14);
        rect(z.g, 130, 20, 14, 14);
      },
      (z: { g: Uint8Array }) => rect(z.g, 0, 0, W, H),
    ]) {
      const z = grises();
      pintar(z);
      const m = metricasFirmaDesdeGrises(z.g, z.w, z.h);
      expect(m.extension).toBeGreaterThanOrEqual(0);
      expect(m.extension).toBeLessThanOrEqual(1);
      if (m.bbox) {
        const b = m.bbox;
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(1);
        expect(b.y + b.h).toBeLessThanOrEqual(1);
      }
    }
  });

  test('dims degeneradas (w u h < 4): ceros, sin tocar el búfer', () => {
    const g = new Uint8Array(3 * 3).fill(TINTA);
    expect(metricasFirmaDesdeGrises(g, 3, 3)).toEqual({
      densidad: 0,
      trazos: 0,
      extension: 0,
      bbox: null,
    });
    expect(metricasFirmaDesdeGrises(new Uint8Array(0), 0, 0).trazos).toBe(0);
  });
});

describe('paridad canvas ↔ grises crudos (misma función, no una copia)', () => {
  const casos: Record<string, (c: CanvasFalso) => void> = {
    'papel limpio': () => {},
    'una mota': (c) => pincel(c, 30, 20, 14, TINTA),
    'dos motas': (c) => {
      pincel(c, 30, 20, 14, TINTA);
      pincel(c, 130, 20, 14, TINTA);
    },
    'rúbrica sintética': (c) => trazo(c, 20, 30, 150, 34, 3, TINTA, 2.5),
    'grano de 1 y 2 px': (c) => {
      pincel(c, 10, 12, 1, TINTA);
      pincel(c, 48, 40, 1, TINTA);
      pincel(c, 92, 8, 2, TINTA);
      pincel(c, 140, 44, 1, TINTA);
      pincel(c, 176, 16, 2, TINTA);
    },
  };
  for (const [nombre, pintar] of Object.entries(casos)) {
    test(nombre, () => {
      const c = lienzo(W, H, BLANCO);
      pintar(c);
      const z = grisesDelLienzo(c);
      expect(metricasFirmaDesdeGrises(z.g, z.w, z.h)).toEqual(metricasFirma(comoCanvas(c)));
    });
  }
});
