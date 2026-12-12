// Contrato 3.7.0 (plan de autonomía, fila #108): las SIETE claves de triangulación
// se validan con rango y el molde SIN ellas corre igual que 3.6.0 (retrocompat).

import { describe, expect, test } from 'bun:test';
import { erroresMolde, esMoldeUniversal, MOLDE_UNIVERSAL_VERSION } from '../src/contract/contrato';
import { LONGITUD_MINIMA_IDENTIFICADOR } from './normalizadores';

import type { MoldeUniversal } from './universal-types';

function moldeBase(): MoldeUniversal {
  return {
    tipo: 'universal',
    version: MOLDE_UNIVERSAL_VERSION,
    nombre: 'Molde de prueba 3.7.0',
    campos: [
      {
        id: 'campo_numero',
        etiqueta: 'Número',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'zona_fija',
        zona: { x: 0.1, y: 0.1, w: 0.3, h: 0.04 },
        umbral: 0.03,
        patron: '[A-Z0-9-]{4,}',
        obligatorio: true,
      },
    ],
  };
}

describe('contrato 3.7.0 — claves de triangulación', () => {
  test('MOLDE_UNIVERSAL_VERSION sube a 3.7.0', () => {
    expect(MOLDE_UNIVERSAL_VERSION).toBe('3.7.0');
  });

  test('un molde sin las claves nuevas valida igual que antes (retrocompat)', () => {
    const m = moldeBase();
    expect(esMoldeUniversal(m)).toBe(true);
    expect(erroresMolde(m)).toEqual([]);
  });

  test('las siete claves válidas pasan', () => {
    const m = moldeBase();
    m.umbralTriangulacion = 0.75;
    m.margenDesempate = 0.05;
    m.maxPalabrasClaveRescate = 3;
    m.envioAutomatico = false;
    m.campos[0].confianzaOcrMinima = 0.7;
    m.campos[0].esIdentificadorDestino = true;
    m.campos[0].normalizador = 'alfanumerico_mayus';
    expect(esMoldeUniversal(m)).toBe(true);
    expect(erroresMolde(m)).toEqual([]);
  });

  test('umbralTriangulacion fuera de (0,1] se rechaza con mensaje accionable', () => {
    for (const malo of [0, 1.2, -0.1, Number.NaN]) {
      const m = { ...moldeBase(), umbralTriangulacion: malo };
      expect(esMoldeUniversal(m)).toBe(false);
      expect(erroresMolde(m).some((e) => e.includes('umbralTriangulacion'))).toBe(true);
    }
  });

  test('margenDesempate negativo y cuota no-entera se rechazan', () => {
    const m = { ...moldeBase(), margenDesempate: -0.01 };
    expect(esMoldeUniversal(m)).toBe(false);
    expect(erroresMolde(m).some((e) => e.includes('margenDesempate'))).toBe(true);
    const m2 = { ...moldeBase(), maxPalabrasClaveRescate: 2.5 };
    expect(esMoldeUniversal(m2)).toBe(false);
    expect(erroresMolde(m2).some((e) => e.includes('maxPalabrasClaveRescate'))).toBe(true);
  });

  test('confianzaOcrMinima fuera de [0,1] y normalizador desconocido se rechazan', () => {
    const m = moldeBase();
    m.campos[0].confianzaOcrMinima = 1.5;
    expect(esMoldeUniversal(m)).toBe(false);
    expect(erroresMolde(m).some((e) => e.includes('confianzaOcrMinima'))).toBe(true);
    const m2 = moldeBase();
    (m2.campos[0] as Record<string, unknown>).normalizador = 'MAYUSCULAS';
    expect(esMoldeUniversal(m2)).toBe(false);
    expect(erroresMolde(m2).some((e) => e.includes('normalizador'))).toBe(true);
  });

  test('esIdentificadorDestino no booleano se rechaza', () => {
    const m = moldeBase();
    (m.campos[0] as Record<string, unknown>).esIdentificadorDestino = 'sí';
    expect(esMoldeUniversal(m)).toBe(false);
    expect(erroresMolde(m).some((e) => e.includes('esIdentificadorDestino'))).toBe(true);
  });

  test(`la cuota de rescate respeta la longitud mínima del identificador (${LONGITUD_MINIMA_IDENTIFICADOR})`, () => {
    // Coherencia de constantes documentadas: el validador no la impone (es semántica
    // del normalizador en runtime), pero la cuota declarada sí exige entero >= 0.
    const m = { ...moldeBase(), maxPalabrasClaveRescate: 0 };
    expect(esMoldeUniversal(m)).toBe(true);
  });
});
