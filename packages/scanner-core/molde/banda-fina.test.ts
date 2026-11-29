// v3.4.0 (plan §O fase 5) — tests del segundo pase de banda fina.
// Disparador (documento limpio = coste 0), geometría del recorte y fusión de
// líneas remapeadas: las tres piezas que el motor compone en el canvas.

import { describe, expect, test } from 'bun:test';
import {
  CONF_MIN_BANDA,
  bboxDeBanda,
  decidirBandaFina,
  fusionarLineas,
  planDeBanda,
} from './banda-fina';
import type { CampoUniversal, RectNorm, ResultadoCampoUniversal } from './universal-types';
import type { LineaOcr } from './ocr-tipos';

function campo(parcial: Partial<CampoUniversal> & { id: string; obligatorio?: boolean }): CampoUniversal {
  return {
    etiqueta: parcial.id,
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    zona: { x: 0, y: 0, w: 0.1, h: 0.02 },
    ...parcial,
  } as CampoUniversal;
}

function fila(
  parcial: Partial<ResultadoCampoUniversal> & { id: string },
): ResultadoCampoUniversal {
  return {
    etiqueta: parcial.id,
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor: 'x',
    conf: 0.95,
    rect: null,
    crop: null,
    crop_dims: null,
    fuente: 'ancla',
    banderas: [],
    ...parcial,
  } as ResultadoCampoUniversal;
}

describe('decidirBandaFina — disparadores', () => {
  test('documento limpio (todos los obligatorios anclados con conf alta) → NO dispara', () => {
    const campos = [campo({ id: 'a', obligatorio: true }), campo({ id: 'b', obligatorio: true })];
    const filas = [fila({ id: 'a' }), fila({ id: 'b' })];
    expect(decidirBandaFina(campos, filas)).toBeNull();
  });

  test('≥2 obligatorios sin ancla ubicada → dispara con la unión de sus zonas', () => {
    const r1: RectNorm = { x: 0.1, y: 0.1, w: 0.1, h: 0.02 };
    const r2: RectNorm = { x: 0.6, y: 0.3, w: 0.1, h: 0.02 };
    const campos = [campo({ id: 'a', obligatorio: true }), campo({ id: 'b', obligatorio: true })];
    const filas = [
      fila({ id: 'a', estado: 'no_encontrado', valor: null, fuente: 'layout', rect: r1 }),
      fila({ id: 'b', estado: 'no_encontrado', valor: null, fuente: 'layout', rect: r2 }),
    ];
    const t = decidirBandaFina(campos, filas)!;
    expect(t.motivo).toBe('sin_ancla');
    expect(t.campos).toEqual(['a', 'b']);
    expect(t.zona.y).toBeCloseTo(0.1 - 0.008, 6);
    // w de la unión (0.6) + padding 0.016 supera el tope 0.6 → se recorta.
    expect(t.zona.w).toBeLessThanOrEqual(0.6);
    expect(t.zona.x + t.zona.w).toBeLessThanOrEqual(1);
  });

  test('sin rect resuelto se usa el rect del ANCLA del molde (no se inventa zona)', () => {
    const ancla: RectNorm = { x: 0.6, y: 0.14, w: 0.1, h: 0.012 };
    const campos = [
      campo({ id: 'fecha', obligatorio: true, ancla: { texto: 'Fecha', rect: ancla } }),
      campo({ id: 'numero', obligatorio: true }),
    ];
    const filas = [fila({ id: 'fecha', estado: 'no_encontrado', valor: null, fuente: 'layout' })];
    // 'numero' no tiene fila ni ancla → cuenta como sin_ancla pero no aporta zona.
    const t = decidirBandaFina(campos, filas)!;
    expect(t.motivo).toBe('sin_ancla');
    expect(t.zona.x).toBeCloseTo(ancla.x - 0.008, 6);
  });

  test('sin NINGUNA zona resoluble → null (no se recorta a ciegas)', () => {
    const campos = [campo({ id: 'a', obligatorio: true }), campo({ id: 'b', obligatorio: true })];
    expect(decidirBandaFina(campos, [])).toBeNull();
  });

  test('1 obligatorio leído con conf < 0.7 → dispara por baja confianza', () => {
    const campos = [campo({ id: 'a', obligatorio: true }), campo({ id: 'b', obligatorio: true })];
    const filas = [
      fila({ id: 'a', conf: 0.5, rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.02 } }),
      fila({ id: 'b' }),
    ];
    const t = decidirBandaFina(campos, filas)!;
    expect(t.motivo).toBe('baja_confianza');
    expect(t.campos).toEqual(['a']);
  });

  test('conf exactamente en el mínimo no dispara (comparación estricta)', () => {
    const campos = [campo({ id: 'a', obligatorio: true })];
    const filas = [fila({ id: 'a', conf: CONF_MIN_BANDA })];
    expect(decidirBandaFina(campos, filas)).toBeNull();
  });

  test('firma_pendiente con ancla ubicada NO dispara (ningún OCR crea tinta)', () => {
    const ancla: RectNorm = { x: 0.27, y: 0.62, w: 0.04, h: 0.01 };
    const campos = [
      campo({ id: 'firma1', obligatorio: true, tipo: 'firma', ancla: { texto: 'Firma', rect: ancla } }),
      campo({ id: 'firma2', obligatorio: true, tipo: 'firma', ancla: { texto: 'Firma', rect: ancla } }),
    ];
    const filas = [
      fila({ id: 'firma1', tipo: 'firma', estado: 'firma_pendiente', valor: null, fuente: 'ancla', rect: ancla }),
      fila({ id: 'firma2', tipo: 'firma', estado: 'firma_pendiente', valor: null, fuente: 'ancla', rect: ancla }),
    ];
    expect(decidirBandaFina(campos, filas)).toBeNull();
  });

  test('los opcionales no disparan ni aunque estén sin leer', () => {
    const campos = [
      campo({ id: 'a', obligatorio: true }),
      campo({ id: 'b', obligatorio: false, ancla: { texto: 'B', rect: { x: 0.5, y: 0.5, w: 0.1, h: 0.01 } } }),
      campo({ id: 'c', obligatorio: false, ancla: { texto: 'C', rect: { x: 0.5, y: 0.6, w: 0.1, h: 0.01 } } }),
    ];
    expect(decidirBandaFina(campos, [fila({ id: 'a' })])).toBeNull();
  });
});

describe('planDeBanda — geometría del recorte', () => {
  test('banda de cabecera ×3 (caso medido 1299×288 en A12)', () => {
    const p = planDeBanda({ x: 0.6, y: 0.135, w: 0.35, h: 0.06 }, 1233, 1600)!;
    expect(p.xPx).toBe(739);
    expect(p.wPx).toBe(432);
    expect(p.hPx).toBe(96);
    expect(p.escala).toBe(3);
    expect(p.ancho).toBe(1296);
    expect(p.alto).toBe(288);
  });

  test('recorte grande: la escala se reduce para no pasar el tope de 4000 px', () => {
    const p = planDeBanda({ x: 0, y: 0, w: 1, h: 0.5 }, 4000, 4000)!;
    expect(p.escala).toBe(1);
    expect(p.ancho).toBe(4000);
    expect(p.alto).toBe(2000);
  });

  test('zona pegada al borde derecho se recorta al canvas', () => {
    const p = planDeBanda({ x: 0.99, y: 0.5, w: 0.05, h: 0.02 }, 1000, 1000)!;
    expect(p.xPx).toBe(990);
    expect(p.wPx).toBe(10);
  });

  test('recorte degenerado (<8 px) → null', () => {
    expect(planDeBanda({ x: 0, y: 0, w: 0.001, h: 0.001 }, 1000, 1000)).toBeNull();
  });
});

describe('bboxDeBanda — remapeo recorte → página', () => {
  test('divide por la escala y suma el origen del recorte', () => {
    expect(bboxDeBanda([10, 20, 30, 40], { xPx: 100, yPx: 200, escala: 2 })).toEqual([105, 210, 115, 220]);
  });
});

describe('fusionarLineas — merge sin pisar el mapa primario', () => {
  const base: LineaOcr[] = [
    { texto: 'Fecha', bbox: [0, 0, 100, 20], palabras: [] },
    { texto: 'Recibo', bbox: [200, 0, 300, 20], palabras: [] },
  ];

  test('descarta duplicados (IoU ≥ 0.6) y añade solo lo nuevo', () => {
    const extra: LineaOcr[] = [
      { texto: 'Fecha', bbox: [0, 0, 100, 20], palabras: [] }, // misma caja
      { texto: '02 de febrero de 2026', bbox: [0, 30, 260, 50], palabras: [] },
    ];
    const f = fusionarLineas(base, extra);
    expect(f.agregadas).toBe(1);
    expect(f.lineas.map((l) => l.texto)).toEqual(['Fecha', 'Recibo', '02 de febrero de 2026']);
  });

  test('texto vacío no entra y el orden de la base se conserva', () => {
    const f = fusionarLineas(base, [{ texto: '   ', bbox: [400, 0, 500, 20], palabras: [] }]);
    expect(f.agregadas).toBe(0);
    expect(f.lineas).toEqual(base);
  });
});