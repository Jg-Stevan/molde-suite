// INVARIANTE DE UNA SOLA PASADA (plan 2026-12-07).
//
// La lectura del texto impreso sale del MAPA OCR de la página y de ningún otro
// sitio. El motor ya no re-OCRa recortes (se borraron realce, rescate
// anti-tachón, mapa de rescate y segundo pase de banda), pero nadie lo vigilaba:
// este test hace que cualquier re-OCR de recorte o de página EXTRA explote.
//
// Además fija dos propiedades del mapa: el motor no lo muta (se pasa congelado)
// y todo valor certificado es un trozo literal de lo que dijo el OCR.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { evaluarDocumentoUniversal } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import type { MoldeUniversal } from './universal-types';
import { comoCanvas, lienzo, montarDomFalso } from './canvas-falso';

const CW = 600;
const CH = 900;

function pal(texto: string, cx: number, cy: number): LineaOcr {
  const bbox: [number, number, number, number] = [
    (cx - 0.07) * CW,
    (cy - 0.018) * CH,
    (cx + 0.07) * CW,
    (cy + 0.018) * CH,
  ];
  return { texto, bbox, palabras: [{ texto, conf: 0.95, bbox }] };
}

const ROTULO = 'En concepto de';
const VALOR = 'alquiler del local calle mayor catorce.';

const lineas: LineaOcr[] = [pal(ROTULO, 0.25, 0.3), pal(VALOR, 0.25, 0.325)];

const molde = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'concepto',
      etiqueta: 'Concepto',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      patron: '^[\\s\\S]{25,}\\.$',
      zona: { x: 0, y: 0.025, w: 0.24, h: 0.03 },
      ancla: { texto: ROTULO, rect: { x: 0.08, y: 0.29, w: 0.3, h: 0.02 } },
      obligatorio: true,
    },
  ],
} as unknown as MoldeUniversal;

/** Congela el mapa entero: cualquier escritura del motor revienta en ESM estricto. */
function congelar(l: LineaOcr[]): LineaOcr[] {
  for (const linea of l) {
    for (const p of linea.palabras) Object.freeze(p.bbox);
    Object.freeze(linea.palabras);
    Object.freeze(linea.bbox);
    Object.freeze(linea);
  }
  return Object.freeze(l) as LineaOcr[];
}

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

const prohibido = (via: string) => async (): Promise<never> => {
  throw new Error(`OCR extra por ${via}: el texto impreso se lee de UNA pasada`);
};

describe('el texto impreso se lee del mapa y de ningún otro sitio', () => {
  test('aprobar un campo no llama a OCR de recorte ni repite la página', async () => {
    configurarProveedorOcr({
      ocrLines: prohibido('página'),
      ocrTextoUnico: prohibido('recorte'),
    });
    const mapa = congelar([...lineas]);
    const r = await evaluarDocumentoUniversal(
      [comoCanvas(lienzo(CW, CH, 250))],
      molde,
      'una-pasada.png',
      undefined,
      0,
      { lineas: mapa, ocrConf: 0.95, previews: false } as never,
    );
    const c = r.paginas[0].campos[0];
    expect(c.estado).toBe('ok');
    expect(c.valor).toBe(VALOR);
    // El valor certificado es un trozo literal del mapa (nada inventado).
    expect(lineas.map((l) => l.texto).join(' ')).toContain(c.valor as string);
  });
});
