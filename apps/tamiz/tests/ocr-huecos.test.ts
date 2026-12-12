/// <reference types="bun-types" />
// HUECOS DEL PAPEL EN EL TEXTO OCR (2026-12-12).
//
// Tesseract ya entrega la caja de cada palabra; el texto reconstruido debe
// conservar el aire medido para que dos rótulos lejanos en el papel no se lean
// como una frase. Estas pruebas fijan la escala, el orden y los bordes.

import { describe, expect, test } from 'bun:test';

import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { lineaConHuecos, lineasConHuecos, textoConHuecos } from '@/lib/documento/ocr-huecos';

const palabra = (texto: string, x0: number, y0 = 0, ancho = 40, alto = 20): LineaOcr['palabras'][number] => ({
  texto,
  conf: 0.9,
  bbox: [x0, y0, x0 + ancho, y0 + alto],
});

const linea = (texto: string, palabras: LineaOcr['palabras']): LineaOcr => ({
  texto,
  bbox: [0, 0, 800, 40],
  palabras,
});

describe('texto OCR con los huecos del papel', () => {
  test('un hueco normal vale un espacio', () => {
    const l = linea('A B', [palabra('A', 0), palabra('B', 50)]);
    expect(lineaConHuecos(l, 10)).toBe('A B');
  });

  test('un rótulo lejano se separa en proporción al hueco (no una fila nueva)', () => {
    const l = linea('Número de Documento: Teléfono:', [
      palabra('Número', 0),
      palabra('de', 50),
      palabra('Documento:', 80),
      palabra('Teléfono:', 420),
    ]);
    const out = lineaConHuecos(l, 10);
    // 420 − 120 = 300 px de aire = 30 espacios con la escala de 10 px.
    expect(out).toBe(`Número de Documento:${' '.repeat(30)}Teléfono:`);
    expect(out.includes('\n')).toBe(false);
  });

  test('ordena por x aunque las palabras lleguen desordenadas', () => {
    const l = linea('B A', [palabra('B', 100), palabra('A', 0)]);
    // 100 − 40 = 60 px de aire = 6 espacios.
    expect(lineaConHuecos(l, 10)).toBe(`A${' '.repeat(6)}B`);
  });

  test('cajas solapadas o pegadas conservan al menos un espacio', () => {
    const l = linea('AB', [palabra('A', 0), palabra('B', 30)]);
    expect(lineaConHuecos(l, 10)).toBe('A B');
  });

  test('el hueco no crece sin tope', () => {
    const l = linea('A B', [palabra('A', 0), palabra('B', 10_000)]);
    expect(lineaConHuecos(l, 10)).toBe(`A${' '.repeat(40)}B`);
  });

  test('una línea sin palabras cae al texto del motor', () => {
    expect(lineaConHuecos(linea('SIN CAJAS', []), 10)).toBe('SIN CAJAS');
  });

  test('la página une renglones con \\n y la escala sale del alto mediano', () => {
    const lineas = [
      linea('A B', [palabra('A', 0), palabra('B', 50)]),
      linea('C D', [palabra('C', 0), palabra('D', 50)]),
    ];
    expect(textoConHuecos(lineas)).toBe('A B\nC D');
    expect(lineasConHuecos([])).toEqual([]);
    expect(textoConHuecos([])).toBe('');
  });
});
