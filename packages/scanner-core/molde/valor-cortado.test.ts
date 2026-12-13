// `valor_cortado` (plan 2026-12-07): la lectura impresa sale del mapa OCR
// completo, y una banda que corta la línea devuelve un FRAGMENTO. El motor no
// puede distinguir un valor corto legítimo de uno truncado mirando el texto; la
// geometría sí: hay palabras de la MISMA línea a ambos lados del rect.
//
// Ruido que esta prueba impide reintroducir: la banda de 0,016 de alto de
// `forma_pago` certificaba media palabra, y el valor truncado salía con chip
// verde. El corte se detecta SOLO si la línea sobresale del rect más de medio
// ancho medio de palabra (el padding normal del bbox de Tesseract no cuenta).

import { describe, expect, test } from 'bun:test';
import { lineasCortadasEnRect } from './universal-engine';
import type { LineaOcr } from './ocr-tipos';
import type { RectNorm } from './universal-types';

const W = 1000;
const H = 1000;
// 200..400 px en x, 200..220 en y.
const RECT: RectNorm = { x: 0.2, y: 0.2, w: 0.2, h: 0.02 };

function linea(
  bbox: [number, number, number, number],
  palabras: Array<[number, number, number, number]>,
): LineaOcr {
  return {
    texto: 'x',
    bbox,
    palabras: palabras.map((b) => ({ texto: 'x', conf: 0.9, bbox: b })),
  };
}

/** Palabra de 50 px de ancho centrada en `cx`, dentro de la franja y. */
function palabra(cx: number): [number, number, number, number] {
  return [cx - 25, 202, cx + 25, 218];
}

describe('lineasCortadasEnRect — un fragmento no se certifica', () => {
  test('una columna separada solo explica las palabras que contiene completas', () => {
    const vecina = { x: 0.45, y: 0.2, w: 0.15, h: 0.02 };
    const l = linea([225, 201, 525, 219], [palabra(250), palabra(500)]);
    expect(lineasCortadasEnRect([l], RECT, W, H)).toBe(true);
    expect(lineasCortadasEnRect([l], RECT, W, H, [vecina])).toBe(false);
    expect(lineasCortadasEnRect([l], RECT, W, H, [vecina, vecina])).toBe(true);
    expect(lineasCortadasEnRect([l], RECT, W, H, [{ ...vecina, x: 0.49 }])).toBe(true);
    const fragmento = linea([225, 201, 525, 219], [palabra(250), palabra(390), palabra(500)]);
    expect(lineasCortadasEnRect([fragmento], RECT, W, H, [vecina])).toBe(true);
    const pegada = linea([325, 201, 475, 219], [palabra(375), palabra(430)]);
    expect(lineasCortadasEnRect([pegada], RECT, W, H, [{ ...vecina, x: 0.4 }])).toBe(true);
  });

  test('palabras dentro y fuera con sobrante grande: CORTADA', () => {
    // La banda toma dos palabras; la línea sigue a izquierda y derecha.
    const l = linea([100, 201, 600, 219], [palabra(150), palabra(250), palabra(350), palabra(500)]);
    expect(lineasCortadasEnRect([l], RECT, W, H)).toBe(true);
  });

  test('la misma línea entera dentro de un rect ancho: no está cortada', () => {
    const l = linea([100, 201, 600, 219], [palabra(150), palabra(250), palabra(350), palabra(500)]);
    expect(lineasCortadasEnRect([l], { x: 0.05, y: 0.19, w: 0.6, h: 0.04 }, W, H)).toBe(false);
  });

  test('el padding del bbox de la línea no cuenta como corte', () => {
    // Todas las palabras dentro del rect; la caja de línea sobresale 40 px por
    // cada lado (padding de Tesseract), menos que medio ancho medio de palabra.
    const l = linea([160, 201, 440, 219], [palabra(220), palabra(280), palabra(340), palabra(380)]);
    expect(lineasCortadasEnRect([l], RECT, W, H)).toBe(false);
  });

  test('línea de otra fila: ni se mira', () => {
    const arriba = linea([100, 100, 600, 118], [palabra(150), palabra(300), palabra(500)]);
    expect(lineasCortadasEnRect([arriba], RECT, W, H)).toBe(false);
  });

  test('sin palabras (línea vacía del OCR): no hay evidencia de corte', () => {
    const vacia = linea([100, 201, 600, 219], []);
    expect(lineasCortadasEnRect([vacia], RECT, W, H)).toBe(false);
  });
});
