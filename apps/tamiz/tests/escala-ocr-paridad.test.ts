/// <reference types="bun-types" />
// Fase E-1 — PARIDAD de escalado entre laboratorio y campo.
//
// El dueño decidió que los dos deben ver los mismos píxeles: «mismo
// comportamiento, 1600 px». La regla vive en
// `@molde-suite/scanner-core/molde/escala-ocr` (techo, no objetivo: nunca
// agranda) y este test fija que la pasada de página de Tamiz la CONSUME, así el
// día que alguien vuelva a escribir `lado / mayor` a mano en un lado, el diff
// lab/campo deja de ser invisible.
//
// Ejecutar desde apps/tamiz:  bun test tests/escala-ocr-paridad.test.ts

import { describe, expect, mock, test } from 'bun:test';

import { dimsSinAgrandar, LADO_OCR_MOTOR } from '@molde-suite/scanner-core/molde/escala-ocr';

const imageUtils = await import('@molde-suite/scanner-core/dominio/image-utils');
const ocrWorker = await import('../src/lib/documento/bridge/ocr-worker');
const loggerReal = await import('../src/lib/logger');

/**Dims del canvas que el bridge pide crear, en el orden en que las pidió. */
const canvases: [number, number][] = [];
const DIMS_IMG: Record<string, [number, number]> = {
  'foto-chica': [900, 1200],
  'papel-a5': [1240, 1754],
  'foto-grande': [3000, 4000],
};

mock.module('@molde-suite/scanner-core/dominio/image-utils', () => ({
  ...imageUtils,
  loadImageMemo: async (clave: string) => {
    const [naturalWidth, naturalHeight] = DIMS_IMG[clave] ?? [1000, 1000];
    return { naturalWidth, naturalHeight };
  },
  canvasCon: (w: number, h: number) => {
    canvases.push([w, h]);
    return {
      width: w,
      height: h,
      getContext: () => ({
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        drawImage: () => {},
      }),
    } as unknown as HTMLCanvasElement;
  },
}));

mock.module('../src/lib/documento/bridge/ocr-worker', () => ({
  ...ocrWorker,
  marcarReconocimientoTesseract: () => {},
  getWorker: async () => ({
    recognize: async () => ({ data: { text: 'importe 12', blocks: [] } }),
  }),
}));

mock.module('../src/lib/logger', () => ({
  ...loggerReal,
  logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
}));

const { LADO_OCR_PAGINA, reconocerTesseractPagina } = await import(
  '../src/lib/documento/bridge/ocr'
);

async function dimsPrep(clave: string, opts?: { lado?: number }): Promise<[number, number]> {
  canvases.length = 0;
  await reconocerTesseractPagina(clave, undefined, opts);
  return canvases[0];
}

describe('escalado del campo = escalado del laboratorio (E-1)', () => {
  test('el número de Tamiz es el del paquete, no una copia literal', () => {
    expect(LADO_OCR_PAGINA).toBe(LADO_OCR_MOTOR);
  });

  test('foto menor se usa INTACTA (900x1200 → 900x1200, jamás 1600 exactos)', async () => {
    expect(await dimsPrep('foto-chica')).toEqual([900, 1200]);
  });

  test('papel alto se reduce al techo: 1240x1754 → 1131x1600', async () => {
    expect(await dimsPrep('papel-a5')).toEqual([1131, 1600]);
  });

  test('foto grande se reduce y mantiene el aspecto: 3000x4000 → 1200x1600', async () => {
    expect(await dimsPrep('foto-grande')).toEqual([1200, 1600]);
  });

  test('para las mismas dims de origen, la salida es dimsSinAgrandar', async () => {
    for (const [clave, [w, h]] of Object.entries(DIMS_IMG)) {
      const esperado = dimsSinAgrandar(w, h);
      expect(await dimsPrep(clave)).toEqual([esperado.w, esperado.h]);
    }
  });

  test('opts.lado sigue siendo un techo, no un objetivo', async () => {
    expect(await dimsPrep('foto-chica', { lado: 800 })).toEqual([600, 800]);
    expect(await dimsPrep('foto-chica', { lado: 2400 })).toEqual([900, 1200]);
  });
});
