import { describe, expect, test } from 'bun:test';
import { parsearNumeroEs } from './numero';
import { evaluarValidaciones, valorNumerico } from './universal-engine';
import { numeroDeTexto } from './respaldos';
import type { MoldeUniversal, ResultadoCampoUniversal } from './universal-types';

function campo(id: string, valor: string): ResultadoCampoUniversal {
  return {
    id, etiqueta: id, tipo: 'texto', pagina: 1, estado: 'ok', valor, conf: 0.95,
    rect: null, crop: null, crop_dims: null, fuente: 'ancla', banderas: [],
  };
}

function moldeCon(expresion: string, tolerancia?: number): MoldeUniversal {
  return {
    version: '3.2.0',
    campos: [],
    validaciones: [{ id: 'v1', regla: 'igualdad', expresion, ...(tolerancia !== undefined ? { tolerancia } : {}) }],
  } as unknown as MoldeUniversal;
}

describe('parsearNumeroEs — convenio es-ES', () => {
  test('millares agrupados con punto o espacio', () => {
    expect(parsearNumeroEs('1.234')).toBe(1234);
    expect(parsearNumeroEs('1 234')).toBe(1234);
    expect(parsearNumeroEs('1.234.567')).toBe(1234567);
  });

  test('importe canónico español: millares + decimal', () => {
    expect(parsearNumeroEs('1.234,56')).toBe(1234.56);
    expect(parsearNumeroEs('1 234,56')).toBe(1234.56);
  });

  test('sin agrupar', () => {
    expect(parsearNumeroEs('0')).toBe(0);
    expect(parsearNumeroEs('12,5')).toBe(12.5);
    expect(parsearNumeroEs('-3,25')).toBe(-3.25);
  });

  test('símbolo de moneda pegado por el OCR', () => {
    expect(parsearNumeroEs('1.250,00 €')).toBe(1250);
  });

  test('no es un número legible → null (prohibido inventar)', () => {
    expect(parsearNumeroEs('')).toBeNull();
    expect(parsearNumeroEs('quinientos')).toBeNull();
    expect(parsearNumeroEs('1.2.3')).toBeNull();
    expect(parsearNumeroEs('1 23')).toBeNull();
  });
});

describe('un camino, un veredicto (el parser estaba duplicado y contradicho)', () => {
  // Antes: valorNumerico aceptaba «1 234» y rechazaba «1.234,56»; numeroDeTexto
  // hacía exactamente lo contrario. Los dos casos que se contradecían:
  for (const texto of ['1.234,56', '1 234', '1.234', '12,5', 'no-numero']) {
    test(`motor y respaldo coinciden en «${texto}»`, () => {
      expect(valorNumerico(campo('c', texto))).toBe(numeroDeTexto(texto));
    });
  }
});

describe('tolerancia de suma — ruido binario vs discrepancia real', () => {
  test('0,01 + 0,05 == 0,06 sin tolerancia declarada', () => {
    // La suma flotante da 0.060000000000000005. Con tolerancia 0 el motor
    // dictaba «no cuadra» y rechazaba un documento correcto.
    const porId = new Map<string, ResultadoCampoUniversal>([
      ['total', campo('total', '0,06')],
      ['a', campo('a', '0,01')],
      ['b', campo('b', '0,05')],
    ]);
    expect(0.01 + 0.05).not.toBe(0.06); // el resto existe de verdad
    const res = evaluarValidaciones(moldeCon('total == a + b'), porId);
    expect(res[0].ok).toBe(true);
  });

  test('magnitudes grandes del banco real siguen cuadrando', () => {
    const porId = new Map<string, ResultadoCampoUniversal>([
      ['total', campo('total', '1.234.567,90')],
      ['a', campo('a', '1.234.567,89')],
      ['b', campo('b', '0,01')],
    ]);
    expect(evaluarValidaciones(moldeCon('total == a + b'), porId)[0].ok).toBe(true);
  });

  test('UN CENTAVO de diferencia real NO se perdona', () => {
    // Guarda el piso de tolerancia: si alguien lo sube a 0,01+, esto falla.
    const porId = new Map<string, ResultadoCampoUniversal>([
      ['total', campo('total', '0,07')],
      ['a', campo('a', '0,01')],
      ['b', campo('b', '0,05')],
    ]);
    expect(evaluarValidaciones(moldeCon('total == a + b'), porId)[0].ok).toBe(false);
  });

  test('la tolerancia explícita del molde sigue mandando', () => {
    const porId = new Map<string, ResultadoCampoUniversal>([
      ['total', campo('total', '100,40')],
      ['a', campo('a', '100')],
    ]);
    expect(evaluarValidaciones(moldeCon('total == a'), porId)[0].ok).toBe(false);
    expect(evaluarValidaciones(moldeCon('total == a', 0.5), porId)[0].ok).toBe(true);
  });
});
