/// <reference types="bun-types" />
// Reparto de sidecars por MOTOR: cambiar de motor en el editor no pisa la capa
// ni las anotaciones del otro. El motor por defecto conserva el nombre
// histórico `<uuid>.ocr.json`, así que los sidecars y los `paginasRef[].ocrRef`
// ya escritos siguen valiendo.
// Ejecutar desde apps/molde-studio:  bun test tests/ocr-motor.test.ts

import { describe, expect, test } from 'bun:test';

import {
  MOTOR_LITERT,
  MOTOR_TESSERACT,
  MOTORES_EDITOR,
  nombreSidecar,
  slugDeMotor,
  slugDeQuery,
  slugEfectivo,
  urlSidecar,
} from '@/lib/ocr/ocr-motor';

const UUID = 'd4e94a0e-b864-40d2-8178-f5b77af24dad';

describe('slugEfectivo', () => {
  test('el motor por defecto NO lleva slug: su archivo es el histórico', () => {
    expect(slugEfectivo(MOTOR_LITERT)).toBeNull();
    expect(slugEfectivo(null)).toBeNull();
    expect(slugEfectivo('')).toBeNull();
    expect(slugEfectivo(undefined)).toBeNull();
  });

  test('Tesseract lleva slug propio', () => {
    expect(slugEfectivo(MOTOR_TESSERACT)).toBe('tesseract-4.0.0_fast-psm3-1600');
  });

  test('los dos motores del editor caen en archivos distintos', () => {
    const slugs = MOTORES_EDITOR.map((m) => slugEfectivo(m.id));
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('nombreSidecar y urlSidecar', () => {
  test('sin slug el nombre es exactamente el de siempre', () => {
    expect(nombreSidecar(UUID, null)).toBe(`${UUID}.ocr.json`);
    expect(urlSidecar(UUID, MOTOR_LITERT)).toBe(`/api/ocr/${UUID}`);
  });

  test('con slug, archivo y URL nuevos sin tocar el histórico', () => {
    const s = slugEfectivo(MOTOR_TESSERACT)!;
    expect(nombreSidecar(UUID, s)).toBe(`${UUID}.ocr.${s}.json`);
    expect(nombreSidecar(UUID, s)).not.toBe(nombreSidecar(UUID, null));
    expect(urlSidecar(UUID, MOTOR_TESSERACT)).toBe(`/api/ocr/${UUID}?motor=${s}`);
  });
});

describe('slug desde el cliente y desde la query', () => {
  test('la @ del identificador de motor se sanea, los puntos del nombre no', () => {
    expect(slugDeMotor('tesseract-4.0.0_fast@psm3-1600')).toBe('tesseract-4.0.0_fast-psm3-1600');
    expect(slugDeMotor('litert/ppocr v6')).toBe('litert-ppocr-v6');
  });

  test('un motor hostil no produce ruta de escape', () => {
    expect(slugDeMotor('../../etc/passwd')).toBe('');
    expect(slugDeMotor('.')).toBe('');
    expect(slugDeMotor('..')).toBe('');
    expect(slugDeMotor('')).toBe('');
  });

  test('la query solo admite slugs sanos; lo demás se descarta', () => {
    expect(slugDeQuery('tesseract-4.0.0_fast-psm3-1600')).toBe('tesseract-4.0.0_fast-psm3-1600');
    for (const mala of ['..', '../x', 'a/b', 'a\\b', '', null, 'x'.repeat(41)]) {
      expect(slugDeQuery(mala)).toBeNull();
    }
  });
});
