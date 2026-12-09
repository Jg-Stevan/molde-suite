// v2.7.0 — severidad y aplicable en el veredicto GLOBAL del motor.
// `advertencia` deja bandera visible sin demover; `aplicable:false` no cuenta
// como no-evaluable. La semántica de bloqueo por defecto no cambia.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { evaluarDocumentoUniversal } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import type { MoldeUniversal } from './universal-types';
import { comoCanvas, lienzo, montarDomFalso } from './canvas-falso';

const CW = 600;
const CH = 900;

function pal(texto: string, cx: number, cy: number): LineaOcr {
  const bbox: [number, number, number, number] = [
    (cx - 0.09) * CW,
    (cy - 0.018) * CH,
    (cx + 0.09) * CW,
    (cy + 0.018) * CH,
  ];
  return { texto, bbox, palabras: [{ texto, conf: 0.95, bbox }] };
}

function moldeCon(validaciones: unknown[], lineaValor: string): MoldeUniversal {
  return {
    version: '3.4.0',
    tipo_documento: 'recibo',
    campos: [
      {
        id: 'valor',
        etiqueta: 'Valor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0.025, w: 0.3, h: 0.03 },
        ancla: { texto: 'Valor', rect: { x: 0.08, y: 0.29, w: 0.2, h: 0.02 } },
        obligatorio: true,
      },
    ],
    validaciones,
  } as unknown as MoldeUniversal;
}

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

async function correr(validaciones: unknown[], lineaValor: string) {
  configurarProveedorOcr({
    ocrLines: async () => [pal('Valor', 0.25, 0.3), pal(lineaValor, 0.25, 0.325)],
    ocrTextoUnico: async () => '',
  });
  const molde = moldeCon(validaciones, lineaValor);
  const r = await evaluarDocumentoUniversal(
    [comoCanvas(lienzo(CW, CH, 250))],
    molde,
    'severidad.png',
    undefined,
    0,
    { lineas: [pal('Valor', 0.25, 0.3), pal(lineaValor, 0.25, 0.325)], ocrConf: 0.95, previews: false } as never,
  );
  return { r, campo: r.paginas[0].campos[0] };
}

describe('severidad y aplicable en requiere_revision', () => {
  test('bloqueante (default): falla → democión + validacion_fallida + revisión', async () => {
    const { r, campo } = await correr(
      [{ id: 'cuadra', regla: 'igualdad', expresion: 'valor == 200' }],
      '100',
    );
    expect(campo.estado).toBe('requiere_revision');
    expect(campo.banderas).toContain('validacion_fallida');
    expect(r.requiere_revision).toBe(true);
  });

  test('advertencia: falla → bandera visible, estado ok y sin revisión global', async () => {
    const { r, campo } = await correr(
      [{ id: 'cuadra', regla: 'igualdad', expresion: 'valor == 200', severidad: 'advertencia' }],
      '100',
    );
    expect(campo.estado).toBe('ok');
    expect(campo.banderas).toContain('validacion_advertencia');
    expect(campo.banderas).not.toContain('validacion_fallida');
    expect(r.requiere_revision).toBe(false);
  });

  test('aplicable:false (IBAN sin mención) no cuenta como no-evaluable', async () => {
    const { r, campo } = await correr(
      [{ id: 'pago', regla: 'iban', expresion: 'valor' }],
      'Efectivo en mano',
    );
    expect(campo.estado).toBe('ok');
    expect(campo.banderas).not.toContain('validacion_no_evaluable');
    expect(r.requiere_revision).toBe(false);
    expect(r.validaciones?.[0].aplicable).toBe(false);
  });
});
