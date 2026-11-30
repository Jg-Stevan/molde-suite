/// <reference types="bun-types" />
// Fase E-2 — los DOS lados de la casa, en un solo lugar.
//
// `LADO_LAYOUT` (2048) es el techo del canvas de DETECCIÓN y `LADO_OCR_MOTOR`
// (1600) el del canvas que lee el OCR. Studio y Tamiz consumen ambos del
// paquete: antes el asistente de layout del Studio tenía su propio MAX_LADO =
// 2000 y su propio drawImage, así que calibraba el borrador sobre una imagen
// distinta a la que el campo evalúa.
//
// No cubre píxeles (eso necesita DOM): fija los números y su relación, que es
// lo primero que se rompe cuando alguien «baja un tope por rendimiento» en una
// sola app.

import { describe, expect, test } from 'bun:test';

import { LADO_LAYOUT } from './canvas-imagen';
import { LADO_OCR_MOTOR } from '../molde/escala-ocr';

describe('lados compartidos (E-2)', () => {
  test('el techo de layout es 2048', () => {
    expect(LADO_LAYOUT).toBe(2048);
  });

  test('el canvas de detección nunca queda por debajo del que lee el OCR', () => {
    expect(LADO_LAYOUT).toBeGreaterThan(LADO_OCR_MOTOR);
  });
});
