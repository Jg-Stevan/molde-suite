// Tests de los normalizadores de identificadores (plan de autonomía F2, fila #108).
// Todo SINTÉTICO: los formatos («CC», «REC-», «OP-») son FORMA del papel, y los
// números de ejemplo son inventados — cero dato de documento real (regla 6).

import { describe, expect, test } from 'bun:test';
import {
  LONGITUD_MINIMA_IDENTIFICADOR,
  esNormalizadorValido,
  identificadorValido,
  normalizarIdentificador,
  whitelistDeNormalizador,
} from './normalizadores';

describe('normalizarIdentificador', () => {
  test('solo_digitos quita prefijos, puntos, guiones y espacios', () => {
    expect(normalizarIdentificador('CC 800000001', 'solo_digitos')).toBe('800000001');
    expect(normalizarIdentificador('C.C 12.345.678', 'solo_digitos')).toBe('12345678');
    expect(normalizarIdentificador('DNI: 1.020.304.506', 'solo_digitos')).toBe('1020304506');
    expect(normalizarIdentificador('  12.345.678  ', 'solo_digitos')).toBe('12345678');
  });

  test('alfanumerico_mayus quita guiones/espacios y sube a mayúsculas', () => {
    expect(normalizarIdentificador('OP-2024-000001', 'alfanumerico_mayus')).toBe('OP2024000001');
    expect(normalizarIdentificador('REC-2024-000007', 'alfanumerico_mayus')).toBe('REC2024000007');
    expect(normalizarIdentificador('rec-2024-000007', 'alfanumerico_mayus')).toBe('REC2024000007');
    expect(normalizarIdentificador('RUT A-800000002', 'alfanumerico_mayus')).toBe('RUTA800000002');
  });

  test('ninguno conserva el texto limpio (trim)', () => {
    expect(normalizarIdentificador('  OP-2024-000001  ', 'ninguno')).toBe('OP-2024-000001');
    expect(normalizarIdentificador('CC 800000001', 'ninguno')).toBe('CC 800000001');
  });

  test('el mismo cliente con prefijo distinto normaliza IGUAL (cruce viable)', () => {
    // El motivo de no exigir prefijo (plan §2.4): «CC» en un papel, «DNI» en otro.
    expect(normalizarIdentificador('CC 12345678', 'solo_digitos')).toBe(
      normalizarIdentificador('DNI 12.345.678', 'solo_digitos'),
    );
  });
});

describe('identificadorValido', () => {
  test(`solo_digitos exige mínimo ${LONGITUD_MINIMA_IDENTIFICADOR} dígitos`, () => {
    const corto = identificadorValido('C.C 98.903', 'solo_digitos');
    expect(corto.valido).toBe(false);
    expect(corto.motivo).toContain('rescate o inválido');
    expect(identificadorValido('C.C 12.345.678', 'solo_digitos').valido).toBe(true);
  });

  test('solo_digitos vacío es inválido sin inventar nada', () => {
    expect(identificadorValido('CC .. -', 'solo_digitos').valido).toBe(false);
  });

  test('ninguno acepta lo que quedó tras el trim', () => {
    expect(identificadorValido('  X  ', 'ninguno').valido).toBe(true);
    expect(identificadorValido('   ', 'ninguno').valido).toBe(false);
  });
});

describe('whitelistDeNormalizador', () => {
  test('deriva whitelist para el re-OCR del rescate', () => {
    expect(whitelistDeNormalizador('solo_digitos')).toBe('0123456789');
    expect(whitelistDeNormalizador('alfanumerico_mayus')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    expect(whitelistDeNormalizador('ninguno')).toBeNull();
  });
});

describe('esNormalizadorValido', () => {
  test('rechaza lo que no es del enum (guarda de contrato)', () => {
    expect(esNormalizadorValido('solo_digitos')).toBe(true);
    expect(esNormalizadorValido('alfanumerico_mayus')).toBe(true);
    expect(esNormalizadorValido('ninguno')).toBe(true);
    expect(esNormalizadorValido('MAYUSCULAS')).toBe(false);
    expect(esNormalizadorValido(undefined)).toBe(false);
  });
});
