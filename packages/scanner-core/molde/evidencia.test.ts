// Tests de la evidencia ajustada a la palabra (plan de autonomía F1, fila #110).
// Los tres casos que el plan exige: palabra única, varias palabras (unión) y
// campo sin lectura. Todo sintético (regla 6).

import { describe, expect, test } from 'bun:test';
import { evidenciaDeCampo, fuenteEvidenciaLegible } from './evidencia';
import type { ResultadoCampoUniversal } from './universal-types';

function campoTexto(sobre: Partial<ResultadoCampoUniversal>): ResultadoCampoUniversal {
  return {
    id: 'campo_fecha',
    etiqueta: 'Fecha',
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor: '02/11/2026',
    conf: 0.82,
    rect: { x: 0.68, y: 0.2, w: 0.14, h: 0.02 },
    banderas: [],
    ...sobre,
  };
}

describe('evidenciaDeCampo', () => {
  test('campo resuelto con UNA palabra: bboxUsado es SU rect', () => {
    const e = evidenciaDeCampo(
      campoTexto({
        palabras: [{ texto: '02/11/2026', x: 0.7, y: 0.2, w: 0.1, h: 0.02, conf: 0.82, rol: 'valor' }],
      }),
    );
    expect(e.fuenteEvidencia).toBe('ocr_global');
    expect(e.bboxesPalabras).toHaveLength(1);
    expect(e.bboxUsado).toEqual({ x: 0.7, y: 0.2, w: 0.1, h: 0.02 });
  });

  test('varias palabras: bboxUsado es la UNIÓN y los rects individuales quedan', () => {
    const e = evidenciaDeCampo(
      campoTexto({
        valor: 'transferencia bancaria',
        palabras: [
          { texto: 'transferencia', x: 0.4, y: 0.3, w: 0.08, h: 0.015, conf: 0.9, rol: 'valor' },
          { texto: 'bancaria', x: 0.49, y: 0.3, w: 0.05, h: 0.015, conf: 0.88, rol: 'valor' },
        ],
      }),
    );
    expect(e.bboxesPalabras).toHaveLength(2);
    expect(e.bboxUsado).toEqual({ x: 0.4, y: 0.3, w: 0.14, h: 0.015 });
  });

  test('las palabras del ANCLA no cuentan como evidencia del valor', () => {
    const e = evidenciaDeCampo(
      campoTexto({
        palabras: [
          { texto: 'Fecha:', x: 0.6, y: 0.2, w: 0.06, h: 0.02, conf: 0.95, rol: 'ancla' },
          { texto: '02/11/2026', x: 0.7, y: 0.2, w: 0.1, h: 0.02, conf: 0.82, rol: 'valor' },
        ],
      }),
    );
    expect(e.bboxesPalabras).toHaveLength(1);
    expect(e.bboxUsado).toEqual({ x: 0.7, y: 0.2, w: 0.1, h: 0.02 });
  });

  test('segunda pasada adoptada ⇒ fuenteEvidencia segunda_pasada', () => {
    const e = evidenciaDeCampo(
      campoTexto({
        banderas: ['zona_reescalada'],
        palabras: [{ texto: '02/11/2026', x: 0.7, y: 0.2, w: 0.1, h: 0.02, conf: 0.91, rol: 'valor' }],
      }),
    );
    expect(e.fuenteEvidencia).toBe('segunda_pasada');
  });

  test('campo sin lectura: rect fijo + sin_lectura, NUNCA un bbox inventado', () => {
    const e = evidenciaDeCampo(campoTexto({ estado: 'no_encontrado', valor: null, palabras: [] }));
    expect(e.fuenteEvidencia).toBe('sin_lectura');
    expect(e.bboxesPalabras).toEqual([]);
    expect(e.bboxUsado).toEqual({ x: 0.68, y: 0.2, w: 0.14, h: 0.02 });
  });

  test('texto ok CON valor y sin palabras (respaldo/proyección): pasada global con rect fijo, NO «sin lectura»', () => {
    const e = evidenciaDeCampo(campoTexto({}));
    expect(e.fuenteEvidencia).toBe('ocr_global');
    expect(e.bboxUsado).toEqual({ x: 0.68, y: 0.2, w: 0.14, h: 0.02 });
  });

  test('texto sin palabras Y sin valor: sin lectura, rect fijo', () => {
    const e = evidenciaDeCampo(campoTexto({ valor: null }));
    expect(e.fuenteEvidencia).toBe('sin_lectura');
    expect(e.bboxUsado).toEqual({ x: 0.68, y: 0.2, w: 0.14, h: 0.02 });
  });

  test('campo de tinta OK: evidencia de la pasada global, sin palabras de OCR', () => {
    const e = evidenciaDeCampo({
      id: 'firma_1',
      etiqueta: 'Firma',
      tipo: 'firma',
      pagina: 1,
      estado: 'ok',
      valor: true,
      ratio: 0.02,
      conf: null,
      rect: { x: 0.1, y: 0.8, w: 0.2, h: 0.08 },
      banderas: ['firma_con_tinta'],
      crop: 'data:image/jpeg;base64,AAAA',
    });
    expect(e.fuenteEvidencia).toBe('ocr_global');
    expect(e.bboxesPalabras).toEqual([]);
    expect(e.bboxUsado).toEqual({ x: 0.1, y: 0.8, w: 0.2, h: 0.08 });
    expect(e.cropUsado).toBe('data:image/jpeg;base64,AAAA');
  });

  test('campo sin rect resuelto: bboxUsado null (no se inventa)', () => {
    const e = evidenciaDeCampo(campoTexto({ estado: 'no_encontrado', valor: null, rect: null }));
    expect(e.bboxUsado).toBeNull();
  });
});

describe('fuenteEvidenciaLegible', () => {
  test('una sola verdad del rótulo', () => {
    expect(fuenteEvidenciaLegible('ocr_global')).toContain('pasada global');
    expect(fuenteEvidenciaLegible('segunda_pasada')).toContain('segunda pasada');
    expect(fuenteEvidenciaLegible('sin_lectura')).toContain('sin lectura');
  });
});
