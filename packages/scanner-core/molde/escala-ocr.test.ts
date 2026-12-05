/**
 * FASE E-1 — la regla de escalado compartida. Lo que se fija acá es el criterio
 * que el laboratorio y la calle venían aplicando distinto: 1600 es TECHO, no
 * objetivo. Un `ok` del Studio calibrado sobre una foto agrandada no describe
 * nada que la cámara del operador vaya a producir.
 */
import { describe, expect, test } from 'bun:test';
import { LADO_OCR_MOTOR, dimsSinAgrandar, escalaSinAgrandar } from './escala-ocr';

describe('LADO_OCR_MOTOR', () => {
  test('el techo del motor es 1600 (decisión §N.7, la misma en lab y campo)', () => {
    expect(LADO_OCR_MOTOR).toBe(1600);
  });
});

describe('escalaSinAgrandar', () => {
  test('lado mayor EXACTO: no se toca nada', () => {
    expect(escalaSinAgrandar(1600)).toBe(1);
  });

  test('foto MENOR: escala 1 — AQUÍ estaba la divergencia (el lab agrandaba a 1600)', () => {
    expect(escalaSinAgrandar(800)).toBe(1);
    expect(escalaSinAgrandar(1)).toBe(1);
  });

  test('foto MAYOR: reduce hasta el techo, sin sobrar un píxel', () => {
    expect(escalaSinAgrandar(3200)).toBe(0.5);
    expect(escalaSinAgrandar(1601)).toBeCloseTo(1600 / 1601, 12);
  });

  test('lado arbitrario (el caller puede pedir otro techo)', () => {
    expect(escalaSinAgrandar(4000, 2000)).toBe(0.5);
    expect(escalaSinAgrandar(1500, 2000)).toBe(1);
  });

  test('dimensión inválida: 1, jamás NaN ni Infinity', () => {
    // Un Infinity acá se multiplica por el ancho del canvas y produce NaN, que
    // drawImage convierte en un no-op SILENCIOSO (toDataURL('') medido).
    expect(escalaSinAgrandar(0)).toBe(1);
    expect(escalaSinAgrandar(-5)).toBe(1);
    expect(escalaSinAgrandar(Number.NaN)).toBe(1);
    expect(escalaSinAgrandar(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe('dimsSinAgrandar', () => {
  test('reduce conservando proporciones y tocando el techo en el lado mayor', () => {
    const d = dimsSinAgrandar(4000, 3000);
    expect(d).toEqual({ w: 1600, h: 1200, escala: 0.4 });
    expect(Math.max(d.w, d.h)).toBe(LADO_OCR_MOTOR);
  });

  test('una foto chica pasa INTACTA (el arreglo de E-1)', () => {
    expect(dimsSinAgrandar(900, 600)).toEqual({ w: 900, h: 600, escala: 1 });
  });

  test('piso de 1 px: un lado que redondea a 0 no puede existir', () => {
    const d = dimsSinAgrandar(1, 100_000);
    expect(d.h).toBe(1600);
    expect(d.w).toBe(1);
  });

  test('el lado mayor de la salida jamás supera el techo', () => {
    for (const [w, h] of [[5000, 400], [800, 800], [1600, 1600], [12_000, 12_000]] as const) {
      const d = dimsSinAgrandar(w, h);
      expect(Math.max(d.w, d.h)).toBeLessThanOrEqual(LADO_OCR_MOTOR);
      expect(Math.max(d.w, d.h)).toBeLessThanOrEqual(Math.max(w, h));
    }
  });
});
