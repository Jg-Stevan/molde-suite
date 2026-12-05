/// <reference types="bun-types" />
// Volcado crudo de la capa OCR: el diagnóstico de «por qué el motor partió una
// fila visual en dos líneas». Geometría sintética con las medidas reales del
// recibo (rótulo «Fecha de pago:» línea 12, valor «05/02/2026» línea 13).
// Ejecutar desde apps/molde-studio:  bun test tests/ocr-crudo.test.ts

import { describe, expect, test } from 'bun:test';

import { espaciadoMediano, solapeVertical, vecinaMismaFila, volcadoCrudo } from '@/lib/ocr/ocr-crudo';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

function linea(
  texto: string,
  palabras: [string, number, number, number, number][],
  /** Caja de línea del motor: puede ser más ancha que sus palabras. */
  bbox?: [number, number, number, number],
): LineaOcr {
  const xs0 = palabras.map((p) => p[1]);
  const ys0 = palabras.map((p) => p[2]);
  const xs1 = palabras.map((p) => p[3]);
  const ys1 = palabras.map((p) => p[4]);
  return {
    texto,
    bbox: bbox ?? [Math.min(...xs0), Math.min(...ys0), Math.max(...xs1), Math.max(...ys1)],
    palabras: palabras.map(([t, x0, y0, x1, y1]) => ({ texto: t, conf: 1, bbox: [x0, y0, x1, y1] as [number, number, number, number] })),
  };
}

// Medido en d4e94a0e…ocr.json (canvas 1236×1600, motor
// litert-ppocrv6-small@1600). La caja de la línea del valor empieza en 297, 28
// px antes de su única palabra (325): la detección hincha la caja de línea
// sobre el renglón, y el hueco tiene que medirse al texto real.
const rotulo = linea('Fecha de pago:', [['Fecha', 162, 1258, 215, 1284], ['de', 223, 1259, 241, 1285], ['pago:', 249, 1259, 297, 1286]]);
const valor = linea('05/02/2026', [['05/02/2026', 325, 1263, 419, 1280]], [297, 1263, 421, 1280]);
const otraFila = linea('Firma', [[ 'Firma', 362, 1393, 413, 1420]]);
const lineas = [rotulo, valor, otraFila];

describe('vecinaMismaFila', () => {
  test('el valor rayado tiene vecina a la izquierda en la MISMA fila', () => {
    const v = vecinaMismaFila(lineas, 1);
    expect(v).not.toBeNull();
    expect(v!.linea).toBe(0);
    expect(v!.texto).toBe('pago:');
    expect(v!.huecoPx).toBe(28);
    // Espaciado real de «Fecha | de | pago:» = 8 px en los dos huecos.
    expect(v!.espaciadoNormalPx).toBe(8);
    // 17 px de alto contra 28 px del rótulo.
    expect(v!.ratioAltura).toBe(0.61);
  });

  test('un rótulo sin nada a la izquierda no tiene vecina', () => {
    expect(vecinaMismaFila(lineas, 0)).toBeNull();
    expect(vecinaMismaFila(lineas, 2)).toBeNull();
  });

  test('no llama «misma fila» a una línea que apenas roza la vecina', () => {
    const rozando = linea('05/02/2026', [['05/02/2026', 325, 1280, 419, 1297]]);
    expect(vecinaMismaFila([rotulo, rozando], 1)).toBeNull();
  });

  test('el hueco se mide al texto real, no a la caja hinchada de la línea', () => {
    // La caja de la línea del valor empieza en 297, justo donde termina
    // «pago:»: medirla a ella daría un hueco de 0 px autocontradictorio.
    expect(valor.bbox[0]).toBe(297);
    expect(vecinaMismaFila(lineas, 1)!.huecoPx).toBe(28);
  });
});

describe('espaciadoMediano y solape', () => {
  test('la mediana de los huecos de «Fecha de pago:» es 8 px', () => {
    expect(espaciadoMediano(rotulo)).toBe(8);
  });

  test('una línea de una sola palabra no tiene espaciado', () => {
    expect(espaciadoMediano(valor)).toBe(0);
  });

  test('el solape vertical de la fila rayada es la altura entera del valor', () => {
    expect(solapeVertical(rotulo.bbox, valor.bbox)).toBe(17);
  });
});

describe('volcadoCrudo', () => {
  test('declara la línea partida y su evidencia', () => {
    const t = volcadoCrudo(lineas);
    expect(t).toContain('#1  x 162..297  y 1258..1286  alto 28  3 palabra(s)');
    expect(t).toContain('#2  x 297..421  y 1263..1280  alto 17  1 palabra(s)');
    expect(t).toContain('MISMA FILA VISUAL QUE #1 («pago:»): hueco 28 px');
    expect(t).toContain('3.5×');
    expect(t).toContain('caja 0.61× su altura → el motor la sacó a otra línea');
    // Los huecos internos de una línea también se ven.
    expect(t).toContain('de               x 223..241');
    expect(t).toContain('hueco 8');
  });

  test('declara CON qué motor se midió, que no es el de la verificación', () => {
    expect(
      volcadoCrudo(lineas, 'litert-ppocrv6-small@1600').startsWith(
        'motor litert-ppocrv6-small@1600 · una línea OCR por caja detectada · 3 líneas',
      ),
    ).toBe(true);
    // Sin motor declarado (capa sin sidecar) no se inventa ninguno.
    expect(volcadoCrudo(lineas).startsWith('motor sin declarar ·')).toBe(true);
  });

  test('el reparto anunciado es el del motor, no siempre el de LiteRT', () => {
    // Tesseract psm3 NO emite una línea por caja: anunciarlo sería mentira y
    // condenaría al dueño a buscar un partido que su capa no tiene.
    const t = volcadoCrudo(lineas, 'tesseract-4.0.0_fast@psm3-1600');
    expect(t.startsWith('motor tesseract-4.0.0_fast@psm3-1600 · psm3 agrupa el renglón por análisis de layout')).toBe(true);
    expect(t).not.toContain('una línea OCR por caja detectada');
    // Un motor desconocido tampoco se describe como LiteRT.
    expect(volcadoCrudo(lineas, 'otro-motor').startsWith('motor otro-motor · reparto en líneas')).toBe(true);
  });

  test('una capa vacía no rompe el volcado', () => {
    expect(volcadoCrudo([])).toBe('');
  });
});
