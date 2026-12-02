/// <reference types="bun-types" />
// Geometría pura del preprocesado OCR de página: el margen blanco que hace que
// Tesseract lea el pie y el remapeo de bboxes al canvas del motor. Se prueba sin
// navegador porque `ocrLinesTesseract` solo añade el Bradley-Roth y el escalado.
// Ejecutar desde apps/molde-studio:  bun test tests/ocr-geometria.test.ts

import { describe, expect, test } from 'bun:test';

import { DPI_PAGINA, MARGEN_FRAC, margenPagina, reescalar } from '@/lib/ocr/ocr-geometria';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

/** Línea con una palabra en `bbox` (px del espacio del OCR). */
function linea(bbox: [number, number, number, number], texto = 'Firma'): LineaOcr {
  return { texto, bbox, palabras: [{ texto, conf: 0.9, bbox }] };
}

describe('margenPagina', () => {
  test('es fracción del lado MAYOR, en px del canvas del OCR', () => {
    expect(margenPagina(1600, 1000)).toBe(Math.round(1600 * MARGEN_FRAC));
    expect(margenPagina(1000, 1600)).toBe(margenPagina(1600, 1000));
    expect(MARGEN_FRAC).toBe(0.03);
    // Medido: «Firma» llega a y ≈ 0,977 del quad; sin marco Tesseract descarta la
    // última línea, así que el margen no es decorativo pero tampoco un tercio de página.
    expect(margenPagina(1600, 1000)).toBe(48);
  });

  test('el DPI declarado es fija y entera (la lib estima 235–284 y descarta el pie)', () => {
    expect(DPI_PAGINA).toBe('300');
  });
});

describe('reescalar — del espacio del OCR al canvas del motor', () => {
  const res = (l: LineaOcr) => ({ lines: [l], conf: 0.87 });

  test('sin margen y con escala 1 es identidad', () => {
    const b: [number, number, number, number] = [100, 900, 180, 918];
    expect(reescalar(res(linea(b)), 1, 1).lines[0].bbox).toEqual(b);
  });

  test('el margen se RESTA antes de escalar (ida y vuelta exacta)', () => {
    // canvas del motor 1000 px → base 1600 (e = 1,6) → prep 1600 + 2·48.
    const margen = margenPagina(1600, 1600);
    const fx = 1000 / 1600;
    const enOcr = (v: number): number => Math.round(v * 1.6) + margen;
    const original: [number, number, number, number] = [100, 900, 160, 918];
    const bbox: [number, number, number, number] = [
      enOcr(original[0]),
      enOcr(original[1]),
      enOcr(original[2]),
      enOcr(original[3]),
    ];
    const out = reescalar(res(linea(bbox)), fx, fx, margen);
    // 1 px de tolerancia por el doble redondeo (ida y vuelta).
    out.lines[0].bbox.forEach((v, i) => expect(Math.abs(v - original[i])).toBeLessThanOrEqual(1));
  });

  test('sin margen declarado NO se descuenta nada (proveedor sin binarizado)', () => {
    const out = reescalar(res(linea([200, 400, 300, 420])), 0.5, 0.5);
    expect(out.lines[0].bbox).toEqual([100, 200, 150, 210]);
  });

  test('una palabra dentro del marco blanco cae fuera del canvas (no se inventa)', () => {
    const margen = margenPagina(1600, 1600);
    const out = reescalar(res(linea([0, 0, margen - 1, margen - 1])), 0.625, 0.625, margen);
    expect(out.lines[0].bbox[0]).toBeLessThan(0);
    expect(out.lines[0].bbox[1]).toBeLessThan(0);
  });

  test('las palabras heredan la misma transformación y la confianza se conserva', () => {
    const margen = margenPagina(1600, 1600);
    const b: [number, number, number, number] = [500, 1500, 600, 1530];
    const out = reescalar(res(linea(b)), 0.625, 0.625, margen);
    expect(out.conf).toBe(0.87);
    expect(out.lines[0].palabras[0].bbox).toEqual(out.lines[0].bbox);
    expect(out.lines[0].palabras[0].conf).toBe(0.9);
    expect(out.lines[0].texto).toBe('Firma');
  });
});
