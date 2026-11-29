/// <reference types="bun-types" />
// G-11 — un texto leído que es el resto de una línea-rótulo en mayúsculas no
// puede aprobarse. Medido en fotos reales del recibo: el ancla `Recibi de`
// casaba con el título «RECIBO DE PAGO» y el campo quedaba `ok` al 95 % con el
// valor `PAGO`.
// Ejecutar desde la raíz: bun test tests/g11-valor-es-rotulo.test.ts

import { describe, expect, test } from 'bun:test';

import { esFragmentoDeRotulo } from '@molde-suite/scanner-core/molde/valor-relacional';
import { dictaminarCampo } from '@molde-suite/scanner-core/molde/universal-engine';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

function linea(texto: string): LineaOcr {
  return { texto, bbox: [100, 200, 900, 230], palabras: [] };
}

describe('G-11 esFragmentoDeRotulo', () => {
  const titulo = linea('RECIBO DE PAGO');

  test('el sobrante de un título en mayúsculas es rótulo, no dato', () => {
    expect(esFragmentoDeRotulo('PAGO', titulo)).toBe(true);
    expect(esFragmentoDeRotulo('DE PAGO', titulo)).toBe(true);
  });

  test('un valor con minúsculas es un dato leído', () => {
    expect(esFragmentoDeRotulo('Delta S.L., D. Lucía', titulo)).toBe(false);
  });

  test('un valor con dígitos no es el rótulo', () => {
    expect(esFragmentoDeRotulo('REC-2026', titulo)).toBe(false);
    expect(esFragmentoDeRotulo('1.250,00', linea('LA SUMA DE 1.250,00'))).toBe(false);
  });

  test('una línea con minúsculas no es un rótulo puro', () => {
    expect(esFragmentoDeRotulo('PAGO', linea('Fecha de pago: PAGO'))).toBe(false);
  });

  test('más de dos palabras ya no es un fragmento corto', () => {
    expect(esFragmentoDeRotulo('TRANSFERENCIA BANCARIA PROVISIONAL', titulo)).toBe(false);
  });

  test('sin línea no se opina', () => {
    expect(esFragmentoDeRotulo('PAGO', null)).toBe(false);
    expect(esFragmentoDeRotulo('', titulo)).toBe(false);
  });
});

describe('G-11 dictamen', () => {
  test('valor_es_rotulo bloquea el ok aunque la confianza sea alta', () => {
    expect(
      dictaminarCampo(false, true, 0.95, ['extraccion_relacional', 'valor_es_rotulo']).estado,
    ).toBe('requiere_revision');
  });

  test('sin la bandera, la lectura buena sigue siendo ok', () => {
    expect(dictaminarCampo(false, true, 0.95, ['extraccion_relacional']).estado).toBe('ok');
  });
});
