// Identificación de página y COSTE de OCR. Nació como tests del sondeo de
// orientación de 4 vientos; el sondeo se retiró el 2026-12-09 por orden del dueño
// («aquí las imágenes vienen derechas») y lo que queda es la parte que sigue
// siendo verdad: una página = UNA pasada de OCR, y si ningún rótulo aparece la
// salida es `DOCUMENTO NO RECONOCIDO` con el motivo completo (§4), no un score 0
// mudo.
//
// El proveedor falso distingue «lee» de «no lee» por las DIMENSIONES del canvas
// (retrato 520×720 vs paisaje 720×520): así el contador de llamadas mide el coste.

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

/** Dims que vio el proveedor en la última corrida (prueba de coste de OCR). */
let dims: string[] = [];

/** `lee` ⇒ el OCR devuelve las anclas; `no lee` ⇒ página en blanco para el motor. */
function proveedor(lee: boolean): void {
  dims = [];
  configurarProveedorOcr({
    ocrLines: async (c: HTMLCanvasElement) => {
      dims.push(`${c.width}x${c.height}`);
      return { lines: lee ? lineasLeidas(c.width, c.height) : [], conf: lee ? 0.93 : null };
    },
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
}

const correr = (): Promise<ResultadoUniversal> =>
  evaluarDocumentoUniversal([comoCanvas(lienzo(CW, CH, 248))], molde, 'fixture-identificacion.png', undefined, 0, {
    previews: false,
  });

describe('una página = una pasada de OCR', () => {
  test('hoja legible: UNA sola llamada, anclas resueltas, sin `motivo`', async () => {
    proveedor(true);
    const res = await correr();
    expect(dims.length).toBe(1);
    expect(dims[0]).toBe(`${CW}x${CH}`);
    const pg = res.paginas[0];
    for (const id of ['fecha', 'total']) {
      const c = pg.campos.find((x) => x.id === id)!;
      expect(c.fuente).toBe('ancla');
      expect(c.banderas).not.toContain('ancla_no_encontrada');
    }
    expect(pg.documento_no_identificado).toBeUndefined();
    expect(res.motivo).toBeUndefined();
    // Molde sin `ancla.rect` declarados: no hay cociente posible ⇒ sin `encuadre`
    // (RONDA #33, degradación honesta) y CERO movimiento visual.
    expect(pg.encuadre).toBeUndefined();
    for (const id of ['fecha', 'total']) {
      expect(pg.campos.find((x) => x.id === id)!.rect_muestra ?? null).toBeNull();
    }
  }, 60_000);

  test('ningún rótulo del molde aparece: DOCUMENTO NO RECONOCIDO y UNA sola pasada', async () => {
    proveedor(false);
    const res = await correr();
    const pg = res.paginas[0];
    // El motor ya no gira la hoja: si en la orientación recibida no lee nada, eso es
    // lo que hay. Retirar el sondeo no puede costar ni una llamada de OCR extra.
    expect(dims).toEqual([`${CW}x${CH}`]);
    expect(pg.documento_no_identificado).toBe(true);
    expect(res.motivo).not.toBeUndefined();
    expect(res.motivo!.paginas).toEqual([1]);
    expect(res.motivo!.buscadas).toEqual(['FECHA DE EMISION', 'TOTAL A PAGAR']);
    expect(res.motivo!.anclas_lectoras).toEqual({ declaradas: 2, encontradas: 0 });
    // Señal honesta en cada campo: no se inventó ninguna posición.
    for (const c of pg.campos) {
      expect(c.banderas).toContain('anclas_de_la_pagina_ausentes');
      expect(c.fuente).not.toBe('tinta');
    }
  }, 60_000);
});
