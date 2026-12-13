/// <reference types="bun-types" />
// r19 (2026-12-10) — VARIAS ANCLAS FIJAS para ubicar la banda de tinta.
//
// El dueño: «según las coordenadas donde detectaste las palabras, se puede intuir
// que en esta ubicación se debe de hacer el recorte del manuscrito». Un campo de
// tinta con `anclas[]` (voto, FASE 3) ya resolvía la caja por consenso — lo que
// faltaba era que eso llegara ENTERO a la medición: el rótulo propio manda como
// semilla del ancla local y la impresión de CUALQUIER ancla que caiga dentro del
// recorte se descuenta (una palabra impresa no es rúbrica).
//
// Regla V6: fixture sintético — ningún dato ni píxel de papel real aquí.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { evaluarDocumentoUniversal, rectExhibicionConRotulo, resolverRectCampo } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import { comoCanvas, lienzo, montarDomFalso, pincel } from './canvas-falso';
import type { MoldeUniversal, RectNorm, ResultadoCampoUniversal } from './universal-types';

const CW = 1000;
const CH = 1400;
const yPx = (f: number) => Math.round(f * CH);
const xPx = (f: number) => Math.round(f * CW);
const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar);

/** Banda de tinta que el papel declara (la que el dueño dibujó). */
const CAJA: RectNorm = { x: 0.25, y: 0.58, w: 0.25, h: 0.14 };
/** Rótulo propio, impreso DEBAJO de la raya (como en el comprobante). */
const PROPIA: RectNorm = { x: 0.3, y: 0.715, w: 0.1, h: 0.012 };
/** Rótulo vecino de la misma fila, a la derecha. */
const VECINA: RectNorm = { x: 0.62, y: 0.715, w: 0.12, h: 0.012 };
/** Párrafo fijo de abajo — cae DENTRO de la banda: su impresión no es rúbrica. */
const PARRAFO: RectNorm = { x: 0.28, y: 0.65, w: 0.3, h: 0.012 };

const offsetHacia = (desde: RectNorm, caja: RectNorm = CAJA): RectNorm => ({
  x: caja.x - desde.x,
  y: caja.y - desde.y,
  w: caja.w,
  h: caja.h,
});

const TEXTO = {
  propia: 'FIRMA DEL COMPRADOR',
  vecina: 'FECHA DE ENTREGA',
  parrafo: 'AL FIRMAR EL COMPROBANTE',
};

const molde = {
  version: '3.6.0',
  tipo_documento: 'comprobante',
  campos: [
    {
      id: 'firma', etiqueta: 'Firma del comprador', pagina: 1,
      tipo: 'firma', estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.03,
      ancla: { texto: TEXTO.propia, rect: PROPIA },
      zona: offsetHacia(PROPIA),
      anclas: [
        { texto: TEXTO.propia, rect: PROPIA, zona: offsetHacia(PROPIA) },
        { texto: TEXTO.vecina, rect: VECINA, zona: offsetHacia(VECINA) },
        { texto: TEXTO.parrafo, rect: PARRAFO, zona: offsetHacia(PARRAFO) },
      ],
    },
  ],
} as unknown as MoldeUniversal;

/** Línea OCR sintética: una palabra por token, repartida a lo ancho del bbox. */
function linea(texto: string, r: RectNorm, dy = 0): LineaOcr {
  const palabras = texto.split(' ');
  const total = palabras.reduce((s, p) => s + p.length, 0);
  let x = r.x;
  const bbox: [number, number, number, number] = [
    xPx(r.x), yPx(r.y + dy), xPx(r.x + r.w), yPx(r.y + r.h + dy),
  ];
  return {
    texto,
    bbox,
    palabras: palabras.map((p) => {
      const w = (p.length / total) * r.w;
      const b: [number, number, number, number] = [
        xPx(x), yPx(r.y + dy), xPx(x + w), yPx(r.y + r.h + dy),
      ];
      x += w;
      return { texto: p, conf: 0.95, bbox: b };
    }),
  };
}

test('pie recortado: las referencias dispersas ajustan la altura e ignoran un rótulo desplazado', () => {
  const referencias = [
    ...molde.campos[0].anclas!,
    ...['CLIENTE', 'CONTACTO', 'NOTA'].map((texto, i) => {
      const rect = { x: [0.1, 0.55, 0.11][i], y: [0.19, 0.21, 0.77][i], w: 0.12, h: 0.01 };
      return { texto, rect, zona: offsetHacia(rect) };
    }),
  ];
  const campo = { ...molde.campos[0], anclas: referencias };
  const lineas = referencias.map(({ texto, rect }, i) => {
    const r = rect!;
    return linea(texto, { ...r, y: 1.28*r.y - 0.08 + 0.02*r.x + (i === 2 ? -0.15 : 0) });
  });
  const resultado = resolverRectCampo(campo, lineas, CW, CH);
  expect(resultado?.anclas_rects?.length).toBe(5);
  expect(Math.abs(resultado!.rect.y - (1.28*CAJA.y - 0.08 + 0.02*CAJA.x))).toBeLessThan(0.004);
  expect(Math.abs(resultado!.rect.h - (1.28*CAJA.h + 0.02*CAJA.w))).toBeLessThan(0.004);
});

function hoja(conTintaImpresa = false): HTMLCanvasElement {
  const c = lienzo(CW, CH, 255);
  if (conTintaImpresa) {
    // «Impresión» dentro de la franja del párrafo: cinco trazos como los de una palabra.
    for (let g = 0; g < 5; g++) pincel(c, xPx(PARRAFO.x) + g * 22, yPx(PARRAFO.y), 16, 0);
  }
  return comoCanvas(c);
}

async function correr(
  lineas: LineaOcr[],
  m: MoldeUniversal = molde,
  conTintaImpresa = false,
): Promise<ResultadoCampoUniversal> {
  configurarProveedorOcr({
    ocrLines: async () => ({ lines: lineas, conf: 0.94 }),
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
  const res = await evaluarDocumentoUniversal([hoja(conTintaImpresa)], m, 'fixture-r19.png', undefined, 0, {
    previews: false, arnes: false, rubrica: false, encuadre: false, medicionBruta: false,
  });
  return res.paginas[0].campos.find((c) => c.id === 'firma')!;
}

describe('r19 — varias anclas fijas ubican la banda de tinta', () => {
  test('las tres anclas leídas: consenso, 3 votos y la caja es la del papel', async () => {
    const r = await correr([linea(TEXTO.propia, PROPIA), linea(TEXTO.vecina, VECINA), linea(TEXTO.parrafo, PARRAFO)]);
    expect(r.banderas).toContain('ancla_consensuada');
    expect(r.anclasVotos).toBe(3);
    expect(r.rect!.x).toBeCloseTo(CAJA.x, 2);
    expect(r.rect!.y).toBeCloseTo(CAJA.y, 2);
    // El rótulo PROPIO sigue siendo la semilla (es el que se descuenta y el del ancla local).
    expect(r.ancla_rect!.y).toBeCloseTo(PROPIA.y, 2);
  }, 180_000);

  test('documento corrido: mandan las coordenadas leídas, no la plantilla', async () => {
    // Las tres palabras aparecen 0,06 más abajo de lo declarado (foto corrida).
    const dy = 0.06;
    const r = await correr([
      linea(TEXTO.propia, PROPIA, dy),
      linea(TEXTO.vecina, VECINA, dy),
      linea(TEXTO.parrafo, PARRAFO, dy),
    ]);
    expect(r.anclasVotos).toBe(3);
    expect(r.rect!.y).toBeCloseTo(CAJA.y + dy, 2);
    // Por bypass textual la caja no está probada por POSICIÓN; además la hoja
    // del fixture está en blanco: sin tinta, la firma no puede cerrar ok.
    expect(r.banderas).toContain('ancla_solo_textual');
    expect(r.estado).not.toBe('ok');
  }, 180_000);

  test('hoja re-escalada (desplazamiento 0,33 > cota del bypass): la unicidad del rótulo ubica la banda', async () => {
    // Medido 2026-12-10 en el comprobante recortado: las tres frases se leen
    // PERFECTAS a dx+dy 0,318–0,340 — por encima de la cota 0,3 — y el voto
    // quedaba en cero. Para tinta la unicidad sustituye la cota.
    const dy = 0.33;
    const r = await correr([
      linea(TEXTO.propia, PROPIA, dy),
      linea(TEXTO.vecina, VECINA, dy),
      linea(TEXTO.parrafo, PARRAFO, dy),
    ]);
    expect(r.anclasVotos).toBe(3);
    expect(r.banderas).toContain('ancla_consensuada');
    expect(r.banderas).toContain('ancla_solo_textual');
    expect(r.rect!.y).toBeCloseTo(CAJA.y + dy, 2);
    expect(r.ancla_rect!.y).toBeCloseTo(PROPIA.y + dy, 2);
    // Por bypass textual la caja no está probada por POSICIÓN; además la hoja
    // del fixture está en blanco: sin tinta, la firma no puede cerrar ok.
    expect(r.estado).not.toBe('ok');
  }, 180_000);

  test('rótulo propio perdido (recorte): la vecina y el párrafo siguen ubicando la banda', async () => {
    const r = await correr([linea(TEXTO.vecina, VECINA), linea(TEXTO.parrafo, PARRAFO)]);
    expect(r.banderas).toContain('ancla_consensuada');
    expect(r.anclasVotos).toBe(2);
    expect(r.rect!.y).toBeCloseTo(CAJA.y, 2);
    expect(r.estado).not.toBe('ok');
  }, 180_000);

  test('una sola ancla leída: su offset basta, sin consenso', async () => {
    const r = await correr([linea(TEXTO.vecina, VECINA)]);
    expect(r.anclasVotos).toBe(1);
    expect(r.banderas).not.toContain('ancla_consensuada');
    expect(r.rect!.x).toBeCloseTo(CAJA.x, 2);
    expect(r.rect!.y).toBeCloseTo(CAJA.y, 2);
  }, 180_000);

  test('anclas que no coinciden: no se escoge un lado — revisión nombrada', async () => {
    const m = {
      ...molde,
      campos: [{
        ...molde.campos[0],
        anclas: [
          { texto: TEXTO.propia, rect: PROPIA, zona: offsetHacia(PROPIA) },
          { texto: TEXTO.parrafo, rect: PARRAFO, zona: { ...offsetHacia(PARRAFO), y: -0.02 } },
        ],
      }],
    } as unknown as MoldeUniversal;
    const r = await correr([linea(TEXTO.propia, PROPIA), linea(TEXTO.parrafo, PARRAFO)], m);
    expect(r.banderas).toContain('anclas_discrepantes');
    expect(r.estado).toBe('requiere_revision');
  }, 180_000);

  test('la impresión del párrafo dentro de la banda NO cuenta como rúbrica', async () => {
    const r = await correr(
      [linea(TEXTO.propia, PROPIA), linea(TEXTO.vecina, VECINA), linea(TEXTO.parrafo, PARRAFO)],
      molde,
      true,
    );
    expect(r.estado).not.toBe('ok');
    expect(r.banderas).not.toContain('firma_dudosa');
  }, 180_000);
});

describe('r20 — la caja de recorte abraza el rótulo pegado', () => {
  const CAJA_REC = { x: 0.1, y: 0.7, w: 0.4, h: 0.0968 };

  test('rótulo pegado justo debajo de la raya: la caja crece hasta su base', () => {
    const rotulo = { x: 0.12, y: 0.8108, w: 0.2, h: 0.0144 };
    const r = rectExhibicionConRotulo(CAJA_REC, rotulo);
    expect(r.y).toBeCloseTo(0.7, 6);
    expect(r.y + r.h).toBeCloseTo(0.8252, 6);
  });

  test('rótulo dentro de la caja: la caja no cambia', () => {
    const r = rectExhibicionConRotulo(CAJA_REC, { x: 0.15, y: 0.75, w: 0.2, h: 0.0144 });
    expect(r).toEqual(CAJA_REC);
  });

  test('rótulo lejano o de otra columna: no agranda el recorte', () => {
    expect(rectExhibicionConRotulo(CAJA_REC, { x: 0.12, y: 0.9, w: 0.2, h: 0.014 })).toEqual(CAJA_REC);
    expect(rectExhibicionConRotulo(CAJA_REC, { x: 0.85, y: 0.8108, w: 0.1, h: 0.014 })).toEqual(CAJA_REC);
  });
});
