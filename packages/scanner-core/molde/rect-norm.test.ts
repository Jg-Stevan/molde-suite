// `unirRect` vivía duplicada en el asistente de layout del Studio y en la banda
// fina; al borrar la banda fina (lectura impresa = una sola pasada) quedó aquí.
// La prueba fija las tres formas que usa el editor: solape, cajas disjuntas y contención.

import { describe, expect, test } from 'bun:test';
import { unirRect } from './rect-norm';
import type { RectNorm } from './universal-types';

const r = (x: number, y: number, w: number, h: number): RectNorm => ({ x, y, w, h });

describe('unirRect — rect envolvente en coordenadas normalizadas', () => {
  test('dos cajas que se solapan', () => {
    const u = unirRect(r(0.1, 0.1, 0.2, 0.1), r(0.25, 0.15, 0.2, 0.2));
    expect(u.x).toBeCloseTo(0.1);
    expect(u.y).toBeCloseTo(0.1);
    expect(u.w).toBeCloseTo(0.35);
    expect(u.h).toBeCloseTo(0.25);
  });

  test('cajas separadas (el hueco entra en la unión)', () => {
    expect(unirRect(r(0.1, 0.1, 0.1, 0.1), r(0.6, 0.5, 0.1, 0.1))).toEqual(r(0.1, 0.1, 0.6, 0.5));
  });

  test('caja contenida: devuelve la exterior', () => {
    const fuera = r(0.1, 0.1, 0.6, 0.4);
    expect(unirRect(fuera, r(0.3, 0.2, 0.1, 0.1))).toEqual(fuera);
    expect(unirRect(r(0.3, 0.2, 0.1, 0.1), fuera)).toEqual(fuera);
  });
});
