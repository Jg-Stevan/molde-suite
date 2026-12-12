// Evidencia ajustada a la palabra (v3.7.0, plan de autonomía F1, fila #110):
// la línea legible del forense de Tamiz y su integración en `detalleForense`.
// Puro (strings), sin DOM — mismo criterio que `forense-fila.test.ts`.

import { describe, expect, test } from 'bun:test';
import type { ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import { detalleForense, evidenciaLegible } from '../src/lib/documento/ui/forense';

function campo(sobre: Partial<ResumenMoldeCampo>): ResumenMoldeCampo {
  return {
    id: 'campo_fecha',
    etiqueta: 'Fecha',
    tipo: 'texto',
    estado: 'ok',
    valor: '02/11/2026',
    conf: 0.82,
    ...sobre,
  } as ResumenMoldeCampo;
}

describe('evidenciaLegible (forense Tamiz)', () => {
  test('sin evidencia (corrida anterior) ⇒ null, la fila no se ensucia', () => {
    expect(evidenciaLegible(campo({}))).toBeNull();
  });

  test('segunda pasada adoptada: nombra la segunda pasada y cuántas palabras', () => {
    const linea = evidenciaLegible(
      campo({
        evidencia: {
          fuenteEvidencia: 'segunda_pasada',
          bboxUsado: { x: 0.7, y: 0.2, w: 0.1, h: 0.02 },
          bboxesPalabras: [{ x: 0.7, y: 0.2, w: 0.1, h: 0.02 }],
          cropUsado: null,
        },
      }),
    );
    expect(linea).toContain('segunda pasada');
    expect(linea).toContain('1 palabra');
  });

  test('varias palabras: dice cuántas', () => {
    const linea = evidenciaLegible(
      campo({
        evidencia: {
          fuenteEvidencia: 'ocr_global',
          bboxUsado: { x: 0.4, y: 0.3, w: 0.14, h: 0.015 },
          bboxesPalabras: [
            { x: 0.4, y: 0.3, w: 0.08, h: 0.015 },
            { x: 0.49, y: 0.3, w: 0.05, h: 0.015 },
          ],
          cropUsado: null,
        },
      }),
    );
    expect(linea).toContain('2 palabras');
  });
});

describe('detalleForense integra la evidencia', () => {
  test('la pasada global NO entra en la línea forense (lo normal no ensucia)', () => {
    const d = detalleForense(
      campo({
        fuente: 'ancla',
        rect: { x: 0.68, y: 0.2, w: 0.14, h: 0.02 },
        evidencia: {
          fuenteEvidencia: 'ocr_global',
          bboxUsado: null,
          bboxesPalabras: [],
          cropUsado: null,
        },
      }),
    );
    expect(d).not.toContain('pasada global');
    expect(d).not.toContain('evidencia');
  });

  test('sin lectura SÍ se nombra (la excepción se explica)', () => {
    const d = detalleForense(
      campo({
        estado: 'no_encontrado',
        valor: null,
        rect: { x: 0.68, y: 0.2, w: 0.14, h: 0.02 },
        evidencia: {
          fuenteEvidencia: 'sin_lectura',
          bboxUsado: { x: 0.68, y: 0.2, w: 0.14, h: 0.02 },
          bboxesPalabras: [],
          cropUsado: null,
        },
      }),
    );
    expect(d).toContain('sin lectura');
  });

  test('segunda pasada adoptada entra en la línea forense', () => {
    const d = detalleForense(
      campo({
        fuente: 'ancla',
        rect: { x: 0.7, y: 0.2, w: 0.1, h: 0.02 },
        banderas: ['zona_reescalada'],
        evidencia: {
          fuenteEvidencia: 'segunda_pasada',
          bboxUsado: { x: 0.7, y: 0.2, w: 0.1, h: 0.02 },
          bboxesPalabras: [{ x: 0.7, y: 0.2, w: 0.1, h: 0.02 }],
          cropUsado: null,
        },
      }),
    );
    expect(d).toContain('segunda pasada');
  });
});
