/// <reference types="bun-types" />
// Fase E-1: el laboratorio deja de inventar píxeles.
//
// `canvasMotor` llevaba el lado mayor a 1600 EXACTO, así que una foto de 900 px
// se OCRueaba interpolada y los `umbral`/`conf` calibrados ahí describían una
// imagen que la cámara del operador no produce. Hoy aplica la regla compartida
// con Tamiz (`@molde-suite/scanner-core/molde/escala-ocr`): techo de 1600 y
// NUNCA agranda — y cuando no hay que reducir devuelve el MISMO canvas, que es
// lo que activa la vía rápida `prep === canvas` de `ocrLinesMotor` (no reescala
// bboxes que ya están en las dims correctas).
//
// Ejecutar desde apps/molde-studio:  bun test tests/escala-motor.test.ts

import { describe, expect, test } from 'bun:test';

import { canvasMotor } from '@/lib/ocr/ocr-client';
import { reducirALado } from '@/lib/ocr/pdf-client';
import { dimsSinAgrandar, LADO_OCR_MOTOR } from '@molde-suite/scanner-core/molde/escala-ocr';

/** Canvas mínimo: a `canvasMotor` solo le interesan dims, contexto y drawImage. */
function canvasFalso(w: number, h: number) {
  const c = {
    width: w,
    height: h,
    dibujado: null as null | [number, number],
    getContext: () => ({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low' as const,
      drawImage: (_s: unknown, _x: number, _y: number, dw: number, dh: number) => {
        c.dibujado = [dw, dh];
      },
    }),
  };
  return c as unknown as HTMLCanvasElement & { dibujado: null | [number, number] };
}

// `canvasMotor` crea su canvas de salida con `document.createElement`; contar
// creaciones es lo que demuestra que la vía rápida no toca el bitmap.
let creados = 0;
(globalThis as { document?: unknown }).document = {
  createElement: () => {
    creados += 1;
    return canvasFalso(0, 0);
  },
};

const DIMS: [number, number][] = [
  [1, 1],
  [640, 480],
  [1240, 1754],
  [1600, 1600],
  [1601, 1601],
  [3000, 4000],
  [4000, 3000],
  [800, 5000],
];

describe('canvasMotor (E-1: techo 1600, sin agrandar)', () => {
  test('foto menor se devuelve INTACTA: el mismo objeto, sin crear bitmap', () => {
    const antes = creados;
    const c = canvasFalso(900, 1200);
    expect(canvasMotor(c)).toBe(c);
    expect(creados).toBe(antes);
  });

  test('canvas exactamente en el techo tampoco se toca (1600 no es > 1600)', () => {
    const c = canvasFalso(1240, 1600);
    expect(canvasMotor(c)).toBe(c);
  });

  test('foto mayor se reduce a 1200x1600 y el drawImage recibe ese tamaño', () => {
    const c = canvasFalso(3000, 4000);
    const out = canvasMotor(c);
    expect(out).not.toBe(c);
    expect([out.width, out.height]).toEqual([1200, 1600]);
    expect((out as unknown as { dibujado: [number, number] }).dibujado).toEqual([1200, 1600]);
  });

  test('paridad con la regla del paquete, en las mismas dims que Tamiz', () => {
    for (const [w, h] of DIMS) {
      const esperado = dimsSinAgrandar(w, h);
      const out = canvasMotor(canvasFalso(w, h));
      expect([out.width, out.height]).toEqual([esperado.w, esperado.h]);
      expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(LADO_OCR_MOTOR);
    }
  });
});

// E-3: el render de la pestaña Verificación usa la MISMA función, con el mismo
// techo. Si `canvasMotor` y `reducirALado` llegaran a divergir, el laboratorio
// volvería a tener dos imágenes.
describe('reducirALado — un solo re-muestreo para OCR y para tinta (E-3)', () => {
  test('lado arbitrario respeta el techo sin agrandar nunca', () => {
    for (const [w, h] of DIMS) {
      for (const lado of [800, LADO_OCR_MOTOR, 2048]) {
        const esperado = dimsSinAgrandar(w, h, lado);
        const out = reducirALado(canvasFalso(w, h), lado);
        expect([out.width, out.height]).toEqual([esperado.w, esperado.h]);
      }
    }
  });

  test('canvasMotor es reducirALado al techo del motor (misma salida)', () => {
    for (const [w, h] of DIMS) {
      const a = canvasMotor(canvasFalso(w, h));
      const b = reducirALado(canvasFalso(w, h), LADO_OCR_MOTOR);
      expect([a.width, a.height]).toEqual([b.width, b.height]);
    }
  });
});
