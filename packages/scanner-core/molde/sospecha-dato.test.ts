/// <reference types="bun-types" />
// DETECTOR DE MEMORIA EN LA AUTORÍA (regla 6 del criterio).
//
// El filtro del motor solo admite rótulos DECLARADOS, así que el último modo de
// meter el contenido de un papel en la geometría es declarar el contenido como
// ancla. Esto no lo impide —lo avisa al guardar— porque un corte en seco también
// descartaría el rótulo legítimo que casualmente lleve cifras.
//
// Ejecutar desde packages/scanner-core: bun test molde/sospecha-dato.test.ts

import { describe, expect, test } from 'bun:test';
import { sospechaDeDatoVariable } from './universal-engine';

describe('sospechaDeDatoVariable: pinta de dato del papel', () => {
  test('cifrón de documento de identidad', () => {
    expect(sospechaDeDatoVariable('48221907')).toBe('documento de identidad');
    expect(sospechaDeDatoVariable('DNI 79554312')).toBe('documento de identidad');
  });

  test('IBAN', () => {
    expect(sospechaDeDatoVariable('ES9121000412345678910000')).toBe('IBAN');
  });

  test('fecha del papel', () => {
    expect(sospechaDeDatoVariable('04/04/2044')).toBe('fecha');
    expect(sospechaDeDatoVariable('4-4-44')).toBe('fecha');
  });

  test('importe del papel', () => {
    expect(sospechaDeDatoVariable('4.321,00')).toBe('importe');
    expect(sospechaDeDatoVariable('999,99 euros')).toBe('importe');
  });

  test('saludo + nombre propio', () => {
    expect(sospechaDeDatoVariable('Doña Fulana De Tal')).toBe('persona');
    expect(sospechaDeDatoVariable('D. Menganito Perez')).toBe('persona');
  });

  test('los rótulos de un formato NO disparan el aviso', () => {
    for (const rotulo of [
      'RECIBO DE PAGO',
      'N.º Recibo',
      'Forma de pago',
      'Fecha de pago',
      'Fecha De Pago',
      'La suma de',
      'En concepto de',
      'Recibí de',
      'Quién entrega',
      'Firma izquierda',
      'Lugar y fecha',
    ]) {
      expect(sospechaDeDatoVariable(rotulo), rotulo).toBeNull();
    }
  });

  test('vacío y espacios no son nada que avisar', () => {
    expect(sospechaDeDatoVariable('')).toBeNull();
    expect(sospechaDeDatoVariable('   ')).toBeNull();
  });
});
