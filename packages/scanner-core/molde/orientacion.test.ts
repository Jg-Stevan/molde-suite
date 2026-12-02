// Tests del SONDEO DE ORIENTACIÓN de 4 vientos (plan 2026-11-30 §1).
//
// Por qué: la foto que dio score 0 era una hoja TUMBADA sobre la mesa. El motor
// recibía la página en la orientación que salía del warp (`normalizar.ts` pasa
// rotación fija 0) y el único sondeo que existía era el flip 180° ad-hoc, además
// solo en páginas ≥ 2. Con la hoja de lado Tesseract no lee una sola ancla: 0
// anclas → 0 votos → arnés vacío → los 9 campos en plantilla y un score mudo.
//
// Lo que se fija aquí, en el orden del plan:
//   1. Hoja girada 90°: el sondeo la endereza, `pagina.rotacion === 90`, cada campo
//      carga `rotacion_90_corregida` y las anclas SÍ se leen.
//   2. Documento sano: CERO OCR extra — ni una llamada al proveedor más que la
//      pasada de página, y `tiempos.sondeo_ms === 0` (el coste tiene que ser visible
//      y nulo cuando no hace falta).
//   3. Página 1 también se sondea (regresión del viejo `p >= 1`) y, si en NINGUNA
//      orientación aparece un rótulo, la página se marca
//      `documento_no_identificado` con el motivo completo (§4): la Orientación
//      probada y cuántas anclas se buscaban.
//
// El proveedor falso distingue la orientación por las DIMENSIONES del canvas
// (retrato 520×720 vs paisaje 720×520): `rotarCanvas` 90/270 intercambia dims, así
// que no hay que simular OCR real — solo «esta orientación sí se lee».

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { evaluarDocumentoUniversal } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import type { MoldeUniversal, ResultadoUniversal } from './universal-types';
import { comoCanvas, lienzo, montarDomFalso } from './canvas-falso';

const CW = 520;
const CH = 720;

/** Las anclas del molde, LEÍDAS (una por línea, con su valor al lado). */
function lineasLeidas(w: number, h: number): LineaOcr[] {
  const pal = (texto: string, cx: number, cy: number): LineaOcr => {
    const bbox: [number, number, number, number] = [
      (cx - 0.06) * w,
      (cy - 0.02) * h,
      (cx + 0.06) * w,
      (cy + 0.02) * h,
    ];
    return { texto, bbox, palabras: [{ texto, conf: 0.94, bbox }] };
  };
  return [pal('FECHA DE EMISION', 0.7, 0.14), pal('TOTAL A PAGAR', 0.62, 0.8)];
}

const molde = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'fecha', etiqueta: 'Fecha de emisión', pagina: 1, tipo: 'fecha',
      estrategia: 'ancla_relativa', ancla: { texto: 'FECHA DE EMISION' },
      zona: { x: 0, y: 0.02, w: 0.22, h: 0.04 }, obligatorio: true,
    },
    {
      id: 'total', etiqueta: 'Total a pagar', pagina: 1, tipo: 'numero',
      estrategia: 'ancla_relativa', ancla: { texto: 'TOTAL A PAGAR' },
      zona: { x: 0, y: 0.02, w: 0.18, h: 0.04 }, obligatorio: true,
    },
  ],
} as unknown as MoldeUniversal;

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

/** Dims que vio el proveedor en la última corrida (prueba de coste del sondeo). */
let dims: string[] = [];

/** Provee líneas SOLO en la orientación que se le indique (`leerEn`). */
function proveedor(leerEn: 'retrato' | 'paisaje' | 'ninguna'): void {
  dims = [];
  configurarProveedorOcr({
    ocrLines: async (c: HTMLCanvasElement) => {
      const modo = c.width > c.height ? 'paisaje' : 'retrato';
      dims.push(`${c.width}x${c.height}`);
      const lee = leerEn !== 'ninguna' && modo === leerEn;
      return { lines: lee ? lineasLeidas(c.width, c.height) : [], conf: lee ? 0.93 : null };
    },
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
}

const correr = (): Promise<ResultadoUniversal> =>
  evaluarDocumentoUniversal([comoCanvas(lienzo(CW, CH, 248))], molde, 'fixture-orientacion.png', undefined, 0, {
    previews: false,
  });

describe('sondeo de orientación — la hoja tumbada se endereza sola', () => {
  test('foto girada 90°: elige 90°, marca la bandera y lee las anclas', async () => {
    proveedor('paisaje');
    const res = await correr();
    const pg = res.paginas[0];
    expect(pg.rotacion).toBe(90);
    // El sondeo giró de verdad: entre las dims vistas está la página apaisada.
    expect(dims).toContain(`${CH}x${CW}`);
    expect(dims.filter((d) => d === `${CH}x${CW}`).length).toBeGreaterThanOrEqual(1);
    expect(typeof res.tiempos.sondeo_ms).toBe('number');
    for (const id of ['fecha', 'total']) {
      const c = pg.campos.find((x) => x.id === id)!;
      expect(c.banderas).toContain('rotacion_90_corregida');
      expect(c.fuente).toBe('ancla');
      expect(c.banderas).not.toContain('ancla_no_encontrada');
    }
    // Documento IDENTIFICADO: con rótulos leídos no hay «no identificado».
    expect(pg.documento_no_identificado).toBeUndefined();
    expect(res.motivo).toBeUndefined();
    // RONDA #33 (degradación honesta): este molde NO declara `ancla.rect`, así que no hay
    // cociente posible ⇒ `encuadre` ausente y CERO movimiento visual. Sin referencia el
    // motor no adivina: mismo recorte de siempre.
    expect(pg.encuadre).toBeUndefined();
    for (const id of ['fecha', 'total']) {
      expect(pg.campos.find((x) => x.id === id)!.rect_muestra ?? null).toBeNull();
    }
  }, 60_000);

  test('documento sano: CERO OCR extra (ninguna llamada de sondeo, sondeo_ms = 0)', async () => {
    proveedor('retrato');
    const res = await correr();
    expect(res.paginas[0].rotacion).toBeUndefined();
    expect(res.tiempos.sondeo_ms).toBe(0);
    // Una sola pasada de página: el sondeo no se disparó ni una vez.
    expect(dims.length).toBe(1);
    expect(dims[0]).toBe(`${CW}x${CH}`);
    expect(res.paginas[0].campos.every((c) => !c.banderas.some((b) => b.startsWith('rotacion_')))).toBe(true);
  }, 60_000);

  test('página 1 también se sondea: 4 orientaciones y DOCUMENTO NO IDENTIFICADO si ninguna lee', async () => {
    proveedor('ninguna');
    const res = await correr();
    const pg = res.paginas[0];
    // Regresión del viejo `p >= 1`: antes la página 1 nunca entraba al bucle.
    expect(dims).toContain(`${CW}x${CH}`);
    expect(dims).toContain(`${CH}x${CW}`);
    expect(pg.rotacion).toBeUndefined();
    expect(pg.documento_no_identificado).toBe(true);
    expect(res.motivo).not.toBeUndefined();
    expect(res.motivo!.paginas).toEqual([1]);
    expect(res.motivo!.rotaciones_probadas).toEqual([0, 90, 180, 270]);
    expect(res.motivo!.buscadas).toEqual(['FECHA DE EMISION', 'TOTAL A PAGAR']);
    expect(res.motivo!.anclas_lectoras).toEqual({ declaradas: 2, encontradas: 0 });
    // Señal honesta en cada campo: no se inventó ninguna posición.
    for (const c of pg.campos) {
      expect(c.banderas).toContain('anclas_de_la_pagina_ausentes');
      expect(c.fuente).not.toBe('tinta');
    }
  }, 60_000);
});
