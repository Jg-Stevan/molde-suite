// Tests del preprocesado del PASE DE PÁGINA (#71, ronda #37 — divergencia D-2).
//
// Por qué: Tamiz entregaba a Tesseract el canvas crudo del motor y Studio le
// entregaba 1600 + B/W + marco + DPI 300. Con el MISMO molde y el MISMO motor, la
// brecha medida fue 46 anclas contra 6 — y sin anclas el rótulo «Firma» no aparece,
// la fuente cae a `referencia` y el `ratio` no se mide. La cadena ahora vive en un
// solo sitio, así que lo que hay que fijar es la geometría del ida-y-vuelta: si el
// remapeo falla, las anclas vuelven bien leídas pero en el marco equivocado, que es
// peor que no leerlas (el motor recorta tinta en otro lado).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  DPI_PAGINA,
  LADO_MOTOR,
  MARGEN_FRAC,
  binarizarConMargen,
  canvasLadoMotor,
  margenPagina,
  prepararPaginaOcr,
  reescalar,
} from './ocr-pagina';
import type { LineaOcr } from './ocr-tipos';
import { comoCanvas, lienzo, montarDomFalso, pincel } from './canvas-falso';

let desmontar: () => void;
beforeAll(() => {
  desmontar = montarDomFalso();
});
afterAll(() => desmontar());

describe('constantes del pase de página', () => {
  test('son las medidas del informe #37 (1600 exactos, 3 % de marco, DPI 300)', () => {
    expect(LADO_MOTOR).toBe(1600);
    expect(MARGEN_FRAC).toBe(0.03);
    expect(DPI_PAGINA).toBe('300');
    expect(margenPagina(1242, 1600)).toBe(48);
  });
});

describe('canvasLadoMotor', () => {
  test('AGRANDA: 1000×1300 pasa a lado mayor 1600 (Tamiz no agrandaba)', () => {
    const out = canvasLadoMotor(comoCanvas(lienzo(1000, 1300)));
    expect(Math.max(out.width, out.height)).toBe(1600);
    expect(out.width).toBe(Math.round(1000 * (1600 / 1300)));
  });

  test('con el lado mayor ya en 1600 NO crea un canvas nuevo (misma referencia)', () => {
    const c = comoCanvas(lienzo(1242, 1600));
    expect(canvasLadoMotor(c)).toBe(c);
  });
});

describe('binarizarConMargen', () => {
  test('monta el marco blanco y conserva la tinta dentro', () => {
    const c = lienzo(100, 80);
    pincel(c, 40, 40, 6, 0);
    const prep = binarizarConMargen(comoCanvas(c), 10)!;
    expect(prep.width).toBe(120);
    expect(prep.height).toBe(100);
    const ctx = prep.getContext('2d')!;
    const pix = ctx.getImageData(0, 0, prep.width, prep.height).data;
    // El marco: la primera fila entera es papel.
    for (let x = 0; x < prep.width; x++) expect(pix[x * 4]).toBe(255);
    // La tinta del trazo sigue ahí (el filtro no se la come).
    let oscuras = 0;
    for (let i = 0; i < pix.length; i += 4) if (pix[i] < 128) oscuras++;
    expect(oscuras).toBeGreaterThan(0);
  });
});

describe('prepararPaginaOcr — el ida y vuelta de coordenadas', () => {
  const linea = (bbox: [number, number, number, number]): LineaOcr => ({
    texto: 'Firma',
    bbox,
    palabras: [{ texto: 'Firma', conf: 0.9, bbox }],
  });

  test('fx/fy llevan una bbox del espacio del OCR de vuelta al canvas recibido', () => {
    // canvas del motor 1000×1300 → base 1231×1600 → prep + 2·48.
    const canvas = comoCanvas(lienzo(1000, 1300));
    const { canvas: prep, margen, fx, fy } = prepararPaginaOcr(canvas);
    expect(margen).toBe(margenPagina(prep.width - 2 * margen, prep.height - 2 * margen));

    const original: [number, number, number, number] = [120, 900, 200, 918];
    // Así pinta el motor la caja en el espacio del OCR: escalar y sumar el marco.
    const e = 1600 / 1300;
    const enOcr: [number, number, number, number] = [
      Math.round(original[0] * e) + margen,
      Math.round(original[1] * e) + margen,
      Math.round(original[2] * e) + margen,
      Math.round(original[3] * e) + margen,
    ];
    const vuelta = reescalar({ lines: [linea(enOcr)], conf: 0.9 }, fx, fy, margen).lines[0].bbox;
    vuelta.forEach((v, i) => expect(Math.abs(v - original[i])).toBeLessThanOrEqual(1));
  });

  test('el marco va fuera del canvas: lo que cae en él no se reubica dentro', () => {
    const canvas = comoCanvas(lienzo(1242, 1600));
    const { margen, fx, fy } = prepararPaginaOcr(canvas);
    const vuelta = reescalar({ lines: [linea([0, 0, margen - 1, margen - 1])], conf: 0.9 }, fx, fy, margen)
      .lines[0].bbox;
    expect(vuelta[0]).toBeLessThan(0);
    expect(vuelta[1]).toBeLessThan(0);
  });

  test('la confidencia y las palabras se conservan', () => {
    const canvas = comoCanvas(lienzo(900, 1200));
    const { canvas: prep, margen, fx, fy } = prepararPaginaOcr(canvas);
    const res = reescalar({ lines: [linea([300, 700, 380, 716])], conf: 0.87 }, fx, fy, margen);
    expect(res.conf).toBe(0.87);
    expect(res.lines[0].palabras[0].bbox).toEqual(res.lines[0].bbox);
    expect(res.lines[0].texto).toBe('Firma');
  });
});
