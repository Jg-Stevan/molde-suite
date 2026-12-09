/// <reference types="bun-types" />
// Recorte por delimitadores (2026-12-08): el par «empieza tras / termina en»
// debe compilar a un `limpiar_valor` que el motor entienda tal cual, round-trip
// sin perder autoría, y con el caso medido cubierto: cuando el delimitador de
// cierre falta en el papel, el recorte NO puede devolver la línea entera (es lo
// que en el A56 acababa en `patron_no_cumple` con el rótulo dentro).

import { describe, expect, test } from 'bun:test';

import {
  aplicarRecorte,
  compilarRecorte,
  formaSegura,
  leerDelimitadores,
  vistaRecorte,
} from '@/lib/molde/recorte-delimitadores';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

/** Fijos SINTÉTICOS (regla V6): ni nombres ni documentos del papel del dueño. */
const LINEA_EMISOR = 'D. Ana Ruiz Gómez, con C.C. 1234567890, en calidad de Gerente';
const LINEA_RECEPTOR = 'Recibí de: D. Luis Pérez Soto, con C.C. 987654321, en calidad de Tesorero';
const linea = (texto: string): LineaOcr =>
  ({ texto, bbox: [0, 0, 100, 10], palabras: texto.split(' ').map((t) => ({ texto: t, bbox: [0, 0, 10, 10], conf: 0.9 })) }) as LineaOcr;

describe('compilarRecorte', () => {
  test('dos delimitadores → la forma canónica que lee el motor', () => {
    expect(compilarRecorte('D.', ',')).toBe('(?:^|\\s)D\\.\\s*(.+?)(?:\\s*,|\\s*$)');
  });

  test('un solo delimitador o ninguno', () => {
    expect(compilarRecorte('D.', '')).toBe('(?:^|\\s)D\\.\\s*(.+?)\\s*$');
    expect(compilarRecorte('', ',')).toBe('^(.+?)(?:\\s*,|\\s*$)');
    expect(compilarRecorte('  ', '   ')).toBeUndefined();
  });

  test('escapa los meta-caracteres del delimitador', () => {
    const re = compilarRecorte('N.º Recibo:', ',')!;
    expect(LINEA_EMISOR).not.toMatch(re);
    expect('N.º Recibo: 0042, resto').toMatch(new RegExp(re, 'i'));
    // «.» escapado: un «Nxº» del OCR no puede hacer de ancla de corte.
    expect('Nxº Recibo: 0042, resto').not.toMatch(new RegExp(re, 'i'));
  });

  test('delimitador de varias palabras: colapsa espacios, casa con el OCR', () => {
    const re = compilarRecorte('de la  empresa', ',')!;
    expect(`${LINEA_EMISOR}, de la empresa Telas S.L., fin`).toMatch(new RegExp(re, 'i'));
  });
});

describe('el recorte aplicado (contrato de limpiarValor)', () => {
  test('captura el grupo 1 entre los dos delimitadores', () => {
    const re = compilarRecorte('D.', ',');
    expect(aplicarRecorte(re, LINEA_EMISOR).valor).toBe('Ana Ruiz Gómez');
    expect(aplicarRecorte(re, LINEA_RECEPTOR).valor).toBe('Luis Pérez Soto');
  });

  test('sin el delimitador de cierre NO devuelve el rótulo', () => {
    const re = compilarRecorte('D.', ',');
    const sinComa = 'D. Ana Ruiz Gómez con C.C. 1234567890';
    const r = aplicarRecorte(re, sinComa);
    expect(r.valor).toBe('Ana Ruiz Gómez con C.C. 1234567890');
    expect(r.valor).not.toContain('D.');
  });

  test('sin el delimitador de arranque sí devuelve el crudo (y eso se ve)', () => {
    const re = compilarRecorte('D.', ',');
    const r = aplicarRecorte(re, 'Fecha: 1 de enero de 2026');
    expect(r.casa).toBe(false);
    expect(r.valor).toBe('Fecha: 1 de enero de 2026');
  });

  test('no casa a mitad de token: «2026.D.» no es un arranque', () => {
    expect(aplicarRecorte(compilarRecorte('D.', ','), '2026.D. Ana').casa).toBe(false);
  });

  test('regex inválida se reporta, no revienta', () => {
    const r = aplicarRecorte('D.(', LINEA_EMISOR);
    expect(r.invalida).toBe(true);
    expect(r.valor).toBe(LINEA_EMISOR);
  });

  test('sin recorte = crudo, no inválida', () => {
    expect(aplicarRecorte(undefined, LINEA_EMISOR)).toEqual({
      valor: LINEA_EMISOR, casa: false, invalida: false,
    });
  });
});

describe('leerDelimitadores (round-trip de la autoría)', () => {
  for (const [d, h] of [['D.', ','], ['de la empresa', ','], ['', ':'], ['Fecha:', '']] as const) {
    test(`«${d}» / «${h}» vuelve igual`, () => {
      expect(leerDelimitadores(compilarRecorte(d, h))).toEqual({ desde: d, hasta: h, personal: false });
    });
  }

  test('sin limpiar_valor no es personalizado', () => {
    expect(leerDelimitadores(undefined)).toEqual({ desde: '', hasta: '', personal: false });
  });

  test('una regex a mano se marca como personalizada y no se pisa', () => {
    expect(leerDelimitadores('\\bD\\.\\s*(.+?)\\s*,\\s*con\\b')).toEqual({
      desde: '', hasta: '', personal: true,
    });
  });
});

describe('formaSegura y vistaRecorte (previsualización V6)', () => {
  test('la forma revela estructura, nunca el dato', () => {
    const f = formaSegura('Ana Ruiz, C.C. 1234567890');
    expect(f).toBe('xxx xxxx, x.x. 9999999999');
    expect(f).not.toContain('Ana');
  });

  test('ordena lo que recorta de verdad y cuenta lo que no casa', () => {
    const re = compilarRecorte('D.', ',')!;
    const v = vistaRecorte(re, [
      linea('Fecha: 1 de enero de 2026'),
      linea(LINEA_EMISOR),
      linea(LINEA_RECEPTOR),
    ]);
    expect(v.totales).toBe(3);
    expect(v.casadas).toBe(2);
    expect(v.vistas[0].formaValor).toBe('xxxx xxxxx xxxx');
    expect(v.vistas[1].formaValor).toBe('xxx xxxx xxxxx');
    expect(v.vistas.some((x) => !x.casa)).toBe(true);
  });

  test('un recorte que no acorta nada se marca sinEfecto', () => {
    const v = vistaRecorte('(.*)', [linea('Solo texto sin coma')]);
    expect(v.vistas[0].sinEfecto).toBe(true);
    expect(v.casadas).toBe(0);
  });
});
