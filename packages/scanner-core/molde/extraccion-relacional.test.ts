// Tests unitarios del plan de extracción relacional (FASES 1, 2b y 3).
// Cubren las primitivas que el motor exporta para pruebas y las dos defensas
// que evitan el falso positivo: la cota de desplazamiento del bypass textual y
// el endurecimiento del fallback sin verificar.

import { test, expect, describe, beforeAll, afterAll } from 'bun:test';
import {
  ANCLA_SCORE_MIN,
  ANCLA_TEXUAL_DESPLAZAMIENTO_MAX,
  buscarAncla,
  endurecerFallbackNoVerificado,
  evaluarDocumentoUniversal,
  marcarColisiones,
  parsearFechaTexto,
  parsearRango,
  resolverRectCampo,
  textoEnRect,
} from './universal-engine';
import type {
  CampoUniversal,
  MoldeUniversal,
  RectNorm,
  ResultadoCampoUniversal,
} from './universal-types';
import { configurarProveedorOcr, type LineaOcr, type PalabraOcr } from './ocr-tipos';
import { valorRelacionalDe } from './valor-relacional';
import { comoCanvas, lienzo, montarDomFalso, pincel } from './canvas-falso';

const W = 1000;
const H = 1400;

/** Línea OCR sintética: palabras consecutivas de 90 px a la altura `cy` (px). */
function linea(texto: string, cy: number, x0 = 100): LineaOcr {
  const pals = texto.split(' ');
  const palabras: PalabraOcr[] = pals.map((t, i) => ({
    texto: t,
    conf: 0.95,
    bbox: [x0 + i * 90, cy - 12, x0 + (i + 1) * 90, cy + 12],
  }));
  return {
    texto,
    bbox: [x0, cy - 12, x0 + pals.length * 90, cy + 12],
    palabras,
  };
}

describe('buscarAncla — bypass textual solo_textual', () => {
  // Centro esperado del ancla en el molde de referencia.
  const esperado: RectNorm = { x: 0.1, y: 0.56, w: 0.27, h: 0.02 };
  const textoAncla = 'En concepto de';

  test('match perfecto ÚNICO con desplazamiento moderado (recorte) se acepta', () => {
    // dy = 0.20 → penalizado 1/(1+3·0.20) = 0.625 < ANCLA_SCORE_MIN: sin el
    // bypass el campo caería al fallback de referencia (el caso del recibo).
    const hit = buscarAncla(textoAncla, [linea(textoAncla, 0.77 * H)], W, H, esperado);
    expect(hit).not.toBeNull();
    expect(hit!.solo_textual).toBe(true);
    expect(hit!.score).toBeGreaterThanOrEqual(ANCLA_SCORE_MIN);
  });

  test('match perfecto pero LEJOS de la posición esperada NO se acepta', () => {
    // dy = 0.42 > ANCLA_TEXUAL_DESPLAZAMIENTO_MAX: la etiqueta está en la
    // cabecera, no en la banda del campo. Aceptarla anclaría el dato en un
    // sitio equivocado con aspecto de verificado.
    expect(ANCLA_TEXUAL_DESPLAZAMIENTO_MAX).toBeLessThan(0.42);
    const hit = buscarAncla(textoAncla, [linea(textoAncla, 0.15 * H)], W, H, esperado);
    expect(hit).not.toBeNull();
    expect(hit!.solo_textual).toBeFalsy();
    expect(hit!.score).toBeLessThan(ANCLA_SCORE_MIN);
  });

  test('con DOS ventanas perfectas dentro de la cota manda la posición', () => {
    const cerca = linea(textoAncla, 0.77 * H);
    const lejis = linea(textoAncla, 0.8 * H);
    const hit = buscarAncla(textoAncla, [lejis, cerca], W, H, esperado);
    expect(hit!.solo_textual).toBeFalsy();
    // El rect elegido es el de la línea más cercana al esperado.
    expect(hit!.rect.y).toBeCloseTo((0.77 * H - 12) / H, 6);
  });

  test('dos ventanas perfectas, una fuera de cota: sigue siendo ambiguo', () => {
    // Regresión medida: filtrar por cota antes de contar dejaba 1 «perfecto» y
    // concedía el bypass → las dos firmas del recibo tachado volvían a 'ok'.
    const hit = buscarAncla(
      textoAncla,
      [linea(textoAncla, 0.15 * H), linea(textoAncla, 0.77 * H)],
      W,
      H,
      esperado,
    );
    expect(hit!.solo_textual).toBeFalsy();
    expect(hit!.score).toBeLessThan(ANCLA_SCORE_MIN);
  });

  test('sin rect esperado no hay bypass que aplicar', () => {
    const hit = buscarAncla(textoAncla, [linea(textoAncla, 0.15 * H)], W, H);
    expect(hit!.solo_textual).toBeFalsy();
    expect(hit!.score).toBe(1);
  });

  test('DOS «Firma» perfectas en columnas distintas (recorte): la columna concede el bypass', () => {
    // Medido en recorte-66pct-sin-firma: etiquetas al pie (y≈0.9) contra la
    // referencia del molde (y≈0.622) → dy≈0.27 y score posicional < 0.72.
    // El match no es único, pero cada campo espera SU columna: la x desambigua.
    const izq = linea('Firma', 0.9 * H, 245);
    const der = linea('Firma', 0.9 * H, 666);
    const espEmisor: RectNorm = { x: 0.268, y: 0.622, w: 0.044, h: 0.01 };
    const espPagador: RectNorm = { x: 0.689, y: 0.622, w: 0.045, h: 0.01 };
    const hitE = buscarAncla('Firma', [izq, der], W, H, espEmisor);
    const hitP = buscarAncla('Firma', [izq, der], W, H, espPagador);
    expect(hitE!.solo_textual).toBe(true);
    expect(hitP!.solo_textual).toBe(true);
    expect(hitE!.rect.x).toBeCloseTo(245 / W, 6);
    expect(hitP!.rect.x).toBeCloseTo(666 / W, 6);
  });

  test('única perfecta en columna pero FUERA de la cota vertical: sin bypass', () => {
    // La «Firma» de la cabecera (dy≈0.48) no puede ganar el bypass aunque su
    // columna coincida: aceptarla anclaría el campo en una zona equivocada.
    const arriba = linea('Firma', 0.15 * H, 245);
    const pie = linea('Firma', 0.9 * H, 666);
    const espEmisor: RectNorm = { x: 0.268, y: 0.622, w: 0.044, h: 0.01 };
    const hit = buscarAncla('Firma', [arriba, pie], W, H, espEmisor);
    expect(hit!.solo_textual).toBeFalsy();
    expect(hit!.score).toBeLessThan(ANCLA_SCORE_MIN);
  });

  test('un solo «Firma» en columna (el otro par ausente): sigue mandando la posición', () => {
    // Recorte que elimina la columna derecha: el único perfecto está en la
    // columna del emisor y dentro de la cota → bypass (comportamiento nuevo,
    // misma cota que el caso único con desplazamiento).
    const izq = linea('Firma', 0.9 * H, 245);
    const espEmisor: RectNorm = { x: 0.268, y: 0.622, w: 0.044, h: 0.01 };
    const hit = buscarAncla('Firma', [izq], W, H, espEmisor);
    expect(hit!.solo_textual).toBe(true);
  });
});

describe('parsearRango (regla nueva del contrato, FASE 3)', () => {
  test('acepta >= y <= entre identificadores', () => {
    expect(parsearRango('fecha_pago >= fecha_emision')).toEqual({
      izq: 'fecha_pago',
      op: '>=',
      der: 'fecha_emision',
    });
    expect(parsearRango('a  <=  b')!.op).toBe('<=');
  });

  test('rechaza cualquier otro operador o forma (sin eval de expresiones)', () => {
    for (const mal of ['a == b', 'a > b', 'a < b', 'a >= b >= c', '1 >= b', 'a>=', '']) {
      expect(parsearRango(mal)).toBeNull();
    }
  });
});

describe('parsearFechaTexto (FASE 3)', () => {
  const utc = (a: number, m: number, d: number) => Date.UTC(a, m - 1, d);

  test('dd/mm/aaaa es europeo, no invertido', () => {
    expect(parsearFechaTexto('05/12/2026')).toBe(utc(2026, 12, 5));
  });

  test('ISO, separadores . y -, año de 2 dígitos y nombre de mes', () => {
    expect(parsearFechaTexto('2026-12-05')).toBe(utc(2026, 12, 5));
    expect(parsearFechaTexto('05.12.2026')).toBe(utc(2026, 12, 5));
    expect(parsearFechaTexto('05-12-26')).toBe(utc(2026, 12, 5));
    expect(parsearFechaTexto('24 de noviembre de 2026')).toBe(utc(2026, 11, 24));
    expect(parsearFechaTexto('10 setiembre 2026')).toBe(utc(2026, 9, 10));
    // OCR que pega «de» al año (medido en Recibo julian.jpg, 2026-12-07).
    expect(parsearFechaTexto('02 de febrero de2026')).toBe(utc(2026, 2, 2));
  });

  test('fechas imposibles o fuera de rango no producen veredicto inventado', () => {
    expect(parsearFechaTexto('31/02/2026')).toBeNull();
    expect(parsearFechaTexto('00/13/2026')).toBeNull();
    expect(parsearFechaTexto('05/12/1899')).toBeNull();
    expect(parsearFechaTexto('')).toBeNull();
    expect(parsearFechaTexto('sin fecha')).toBeNull();
    expect(parsearFechaTexto(null as unknown as string)).toBeNull();
  });
});

describe('textoEnRect (FASE 1a: mapa OCR global)', () => {
  const lineas = [
    linea('RECIBO DE PAGO', 0.1 * H),
    linea('Pago del 50', 0.55 * H),
    linea('porcentaje restante', 0.58 * H),
    linea('PIE DE PAGINA', 0.95 * H),
  ];

  test('reúne solo las palabras dentro del rect, en orden de lectura', () => {
    const r = textoEnRect(lineas, { x: 0, y: 0.5, w: 1, h: 0.12 }, W, H);
    expect(r.texto).toBe('Pago del 50 porcentaje restante');
    expect(r.palabras).toBe(5);
    // Overlay por palabra (2026-12-08): piezas reales con bbox y confianza.
    expect(r.piezas.map((p) => p.texto)).toEqual(['Pago', 'del', '50', 'porcentaje', 'restante']);
    expect(r.piezas[0].bbox).toEqual([100, 0.55 * H - 12, 190, 0.55 * H + 12]);
    expect(r.piezas[0].conf).toBeCloseTo(0.95, 6);
  });

  test('rect vacío: sin texto y sin confianza (no un 0 fingido)', () => {
    const r = textoEnRect(lineas, { x: 0, y: 0.3, w: 1, h: 0.05 }, W, H);
    expect(r).toEqual({ texto: '', conf: null, palabras: 0, piezas: [] });
  });

  test('conf es la media de las palabras (documentado: cambió la magnitud)', () => {
    const mix = [
      {
        texto: 'a b',
        bbox: [100, 100, 280, 124] as [number, number, number, number],
        palabras: [
          { texto: 'a', conf: 0.9, bbox: [100, 100, 190, 124] as [number, number, number, number] },
          { texto: 'b', conf: 0.7, bbox: [190, 100, 280, 124] as [number, number, number, number] },
        ],
      },
    ];
    const r = textoEnRect(mix, { x: 0, y: 0.05, w: 1, h: 0.1 }, W, H);
    expect(r.texto).toBe('a b');
    expect(r.conf).toBeCloseTo(0.8, 6);
  });

  test('no fusiona dos líneas físicas separadas más de la tolerancia', () => {
    const r = textoEnRect([linea('uno', 0.5 * H), linea('dos', 0.7 * H)], { x: 0, y: 0.45, w: 1, h: 0.35 }, W, H);
    expect(r.palabras).toBe(2);
    expect(r.texto).toBe('uno dos');
  });
});

describe('valorRelacionalDe — palabras del valor (overlay 2026-12-08)', () => {
  const rotulo: LineaOcr = {
    texto: 'RÓTULO: valor',
    bbox: [100, 760, 290, 784],
    palabras: [
      { texto: 'RÓTULO:', conf: 0.95, bbox: [100, 760, 190, 784] },
      { texto: 'valor', conf: 0.9, bbox: [200, 760, 290, 784] },
    ],
  };
  const anclaRect: RectNorm = { x: 0.1, y: 760 / H, w: 0.09, h: 24 / H };
  const campo = (modo: 'resto_linea' | 'linea_ancla'): CampoUniversal => ({
    id: 'x',
    etiqueta: 'X',
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    zona: { x: 0.1, y: 0, w: 0.09, h: 24 / H },
    ancla: { texto: 'RÓTULO:', rect: anclaRect },
    extraccion: { modo },
    obligatorio: false,
  });

  test('resto_linea publica solo las palabras del valor', () => {
    const r = valorRelacionalDe(campo('resto_linea'), [rotulo], anclaRect, W, H);
    expect(r?.texto).toBe('valor');
    expect(r?.palabras.map((p) => p.texto)).toEqual(['valor']);
  });

  test('linea_ancla publica la línea completa', () => {
    const r = valorRelacionalDe(campo('linea_ancla'), [rotulo], anclaRect, W, H);
    expect(r?.texto).toBe('RÓTULO: valor');
    expect(r?.palabras.map((p) => p.texto)).toEqual(['RÓTULO:', 'valor']);
  });
});

describe('endurecerFallbackNoVerificado (FASE 1b)', () => {
  const campo = (obligatorio: boolean, tipo = 'texto'): CampoUniversal =>
    ({ id: 'x', etiqueta: 'X', tipo, pagina: 1, obligatorio } as CampoUniversal);
  const resultado = (p: Partial<ResultadoCampoUniversal>): ResultadoCampoUniversal =>
    ({
      id: 'x',
      etiqueta: 'X',
      tipo: 'texto',
      pagina: 1,
      estado: 'ok',
      valor: 'texto reconocido con longitud suficiente',
      conf: 0.95,
      rect: null,
      crop: null,
      crop_dims: null,
      fuente: 'referencia',
      banderas: ['ancla_no_encontrada'],
      ...p,
    }) as ResultadoCampoUniversal;

  test('obligatorio sin posición verificada jamás queda ok', () => {
    const r = resultado({});
    endurecerFallbackNoVerificado(campo(true), r);
    expect(r.estado).toBe('requiere_revision');
    expect(r.banderas).toContain('fallback_no_verificado');
  });

  test('opcional sin posición verificada pasa a no_encontrado (el bug de importe_texto)', () => {
    // Medido en corrida real: `importe_texto` = "o", conf 0.14, ocr_vacio +
    // zona_vacia terminaba 'ok' y sumaba 8.3 al score.
    const r = resultado({ valor: 'o', conf: 0.14, banderas: ['ancla_no_encontrada', 'ocr_vacio', 'zona_vacia'] });
    endurecerFallbackNoVerificado(campo(false), r);
    expect(r.estado).toBe('no_encontrado');
  });

  test('lectura degenerada sin ancla perdida también se demuele', () => {
    const r = resultado({ valor: 'o', conf: 0.1, banderas: ['ocr_vacio'] });
    endurecerFallbackNoVerificado(campo(false), r);
    expect(r.estado).toBe('no_encontrado');
    expect(r.banderas).toContain('lectura_degenerada');
  });

  test('lectura corta pero anclada NO se toca (no es ruido de fallback)', () => {
    const r = resultado({ fuente: 'ancla', banderas: [], valor: 'SI' });
    endurecerFallbackNoVerificado(campo(false), r);
    expect(r.estado).toBe('ok');
  });

  test('FIRMA anclada solo por texto nunca queda ok (el falso positivo del diagnóstico)', () => {
    // Medido en corrida real tras el bypass: firma_emisor/firma_pagador 'ok'
    // conf 0.97, valor "true", fuente 'ancla' y `forma_sin_caja`. Su veredicto
    // es geometría; sin caja no hay firma.
    const firma = campo(true, 'firma');
    const r = resultado({
      tipo: 'firma',
      fuente: 'ancla',
      valor: 'true',
      conf: 0.97,
      banderas: ['ancla_solo_textual', 'forma_borrosa', 'forma_sin_caja'],
    });
    endurecerFallbackNoVerificado(firma, r);
    expect(r.estado).toBe('requiere_revision');
    expect(r.banderas).toContain('ancla_sin_geometria');
  });

  test('FIRMA con ancla geométrica sí se respeta', () => {
    const r = resultado({
      tipo: 'firma',
      fuente: 'ancla',
      valor: 'true',
      conf: 0.97,
      banderas: [],
    });
    endurecerFallbackNoVerificado(campo(true, 'firma'), r);
    expect(r.estado).toBe('ok');
  });
});

describe('resolverRectCampo — ancla_rect para el overlay (aditivo)', () => {
  const campo: CampoUniversal = {
    id: 'fecha',
    etiqueta: 'Fecha',
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    zona: { x: 0.2, y: 0.02, w: 0.2, h: 0.02 },
    ancla: { texto: 'Fecha:', rect: { x: 0.1, y: 0.5, w: 0.1, h: 0.02 } },
  };
  test('ancla encontrada → ancla_rect = rect del hit (normalizado)', () => {
    // El hit vive en cy = 0.5·H → su bbox normalizado y ≈ 0.5 (no la referencia).
    const r = resolverRectCampo(campo, [linea('Fecha:', 0.5 * H)], W, H);
    expect(r?.fuente).toBe('ancla');
    expect(r?.ancla_rect).toBeDefined();
    expect(r!.ancla_rect!.y).toBeCloseTo(0.5 - 12 / H, 2);
    expect(r!.ancla_rect!.x).toBeCloseTo(100 / W, 3);
  });
  test('referencia (ancla no encontrada) → sin ancla_rect', () => {
    const sinHit = resolverRectCampo(campo, [linea('Otra cosa', 0.9 * H)], W, H);
    expect(sinHit?.fuente).toBe('referencia');
    expect(sinHit?.ancla_encontrada).toBe(false);
    expect(sinHit?.ancla_rect).toBeUndefined();
  });

  test('firmas «Firma» duplicadas en documento recortado → rect al pie, no a la referencia', () => {
    // Geometría REAL del molde recibo_pago v1.4.0 (zona relativa al ancla
    // «Firma»). Antes: dy≈0.27 anulaba ambos matches → fallback y=0.548 (las
    // palabras del overlay aparecían a media página). Ahora la columna
    // desambigua y el rect cae sobre la rúbrica real (y≈0.82).
    const firma = (zonaX: number, anclaX: number): CampoUniversal => ({
      id: 'firma_emisor',
      etiqueta: 'Firma emisor (receptor)',
      pagina: 1,
      tipo: 'firma',
      estrategia: 'ancla_relativa',
      zona: { x: zonaX, y: -0.074, w: 0.34, h: 0.06 },
      ancla: { texto: 'Firma', rect: { x: anclaX, y: 0.622, w: 0.044, h: 0.01 } },
    });
    const lineas = [linea('Firma', 0.9 * H, 245), linea('Firma', 0.9 * H, 666)];
    const r = resolverRectCampo(firma(-0.168, 0.268), lineas, W, H);
    expect(r?.fuente).toBe('ancla');
    expect(r?.ancla_solo_textual).toBe(true);
    expect(r!.rect.y).toBeCloseTo(0.9 - 12 / H - 0.074, 3);
    expect(r!.rect.y).toBeGreaterThan(0.8);
    expect(r!.ancla_rect!.x).toBeCloseTo(245 / W, 6);
  });
});

// ---------------------------------------------------------------------------
// `linea_del_rotulo` — vacío se mide con los MISMOS centros de palabra que
// `textoEnRect`. Medido en la referencia limpia del dueño (Recibo julian.jpg,
// 2026-12-07): «Fecha de pago:» y «01/12/2026» llegan como dos líneas OCR de la
// misma fila y la cola de los dos puntos dejaba una banda de ~2 px con «contenido»;
// el campo intentaba leerla (ocr_vacio) en vez de usar la banda de respaldo.
// ---------------------------------------------------------------------------
describe('linea_del_rotulo — banda sin palabras cae al respaldo', () => {
  const W = 1000;
  const H = 1400;
  const palabra = (texto: string, x0: number, x1: number, y0 = 760, y1 = 784): PalabraOcr => ({
    texto, conf: 0.95, bbox: [x0, y0, x1, y1],
  });
  const campo = (): CampoUniversal => ({
    id: 'fecha_pago',
    etiqueta: 'Fecha de pago',
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relacional',
    zona: { x: 0, y: 0, w: 0.3, h: 0.03 },
    zona_busqueda: { x: 0.08, y: 0.52, w: 0.2, h: 0.06 },
    ancla: { texto: 'Fecha de pago', rect: { x: 0.1, y: 0.543, w: 0.15, h: 0.017 } },
    relacion: { direccion: 'derecha', que: 'linea_del_rotulo', orden: 'mas_cercano' },
    extraccion: { modo: 'resto_linea' },
  });

  test('solo la cola de «pago:» en la banda → banda_de_linea_vacia + respaldo legible', () => {
    // La línea OCR termina 6 px después del rótulo (la cola de los dos puntos):
    // ninguna palabra tiene su centro ahí.
    const rotulo: LineaOcr = {
      texto: 'Fecha de pago:',
      bbox: [100, 760, 276, 784],
      palabras: [
        palabra('Fecha', 100, 190),
        palabra('de', 200, 235),
        palabra('pago:', 240, 270),
      ],
    };
    const fecha = linea('01/12/2026', 772, 280);
    const r = resolverRectCampo(campo(), [rotulo, fecha], W, H);
    expect(r!.fuente).toBe('referencia');
    expect(r!.banderasRelacionales ?? []).toContain('banda_de_linea_vacia');
    // El respaldo es la banda declarada del molde (ancla de referencia + zona).
    expect(r!.rect.x).toBeCloseTo(0.1, 6);
    expect(r!.rect.w).toBeCloseTo(0.3, 6);
    expect(textoEnRect([rotulo, fecha], r!.rect, W, H).texto).toContain('01/12/2026');
  });

  test('valor en la MISMA línea del rótulo → la banda lo lee (sin regresión)', () => {
    const lineas: LineaOcr[] = [
      {
        texto: 'Fecha de pago: 01/12/2026',
        bbox: [100, 760, 370, 784],
        palabras: [
          palabra('Fecha', 100, 190),
          palabra('de', 200, 235),
          palabra('pago:', 240, 270),
          palabra('01/12/2026', 280, 370),
        ],
      },
    ];
    const r = resolverRectCampo(campo(), lineas, W, H);
    expect(r!.fuente).toBe('ancla');
    expect(r!.banderasRelacionales ?? []).not.toContain('banda_de_linea_vacia');
    expect(textoEnRect(lineas, r!.rect, W, H).texto).toContain('01/12/2026');
  });
});

// ---------------------------------------------------------------------------
// `marcarColisiones` — dos piezas atómicas del MISMO bloque comparten zona
// impresa por diseño. Antes del fix, el solape de rects marcaba `ancla_colision`
// a los 10 campos de partes pese a leer valores correctos y distintos: el
// formulario entero caía a «revisar». Si las lecturas difieren, son anclas
// independientes del mismo párrafo; si coinciden, sigue siendo colisión.
// ---------------------------------------------------------------------------
describe('marcarColisiones — texto atómico con zona compartida', () => {
  const ZONA: RectNorm = { x: 0.09, y: 0.198, w: 0.8, h: 0.078 };
  const atomico = (id: string, valor: string): ResultadoCampoUniversal =>
    ({
      id,
      etiqueta: id,
      tipo: 'texto',
      pagina: 1,
      estado: 'ok',
      valor,
      conf: 0.95,
      rect: ZONA,
      crop: null,
      crop_dims: null,
      fuente: 'referencia',
      banderas: [],
    }) as ResultadoCampoUniversal;

  test('lecturas distintas del mismo bloque NO son colisión', () => {
    const rs = [atomico('emisor_nombre', 'Julian Stevan Gomez Cortes'), atomico('emisor_dni', '102.446.825')];
    marcarColisiones(rs);
    for (const r of rs) {
      expect(r.banderas).not.toContain('ancla_colision');
      expect(r.estado).toBe('ok');
    }
  });

  test('lecturas idénticas con rect idéntico SÍ son colisión (dos anclas en una etiqueta)', () => {
    const rs = [atomico('emisor_nombre', 'PincelTeck'), atomico('emisor_empresa', 'PincelTeck')];
    marcarColisiones(rs);
    for (const r of rs) {
      expect(r.banderas).toContain('ancla_colision');
      expect(r.estado).toBe('requiere_revision');
    }
  });
});

// ---------------------------------------------------------------------------
// `relacion.que === 'caja'` — cobertura que el plan `stoic-lake-swan` pedía
// porque era el único `que:` SIN test (y porque la Fase 2 tenía que decidir si
// el ancla local reutilizaba este camino). Se comprueba AQUÍ la promesa de
// honestidad: con recuadro impreso dentro del faro, la caja sale del papel; sin
// él, el campo cae a la referencia con `relacion_sin_candidato` y NUNCA se
// inventa una caja.
// ---------------------------------------------------------------------------
describe("relacion.que === 'caja' — el recuadro lo pone el papel o no hay", () => {
  /** Recuadro impreso hueco (borde de 2 px) — el mismo régimen que mide
   *  `marca.test.ts`: bbox 20 px dentro de una ventana de 44. */
  function cajaImpresa(c: ReturnType<typeof lienzo>, x: number, y: number): void {
    for (let i = 0; i < 19; i++) {
      pincel(c, x + i, y, 2, 0);
      pincel(c, x + i, y + 18, 2, 0);
    }
    for (let j = 0; j < 19; j++) {
      pincel(c, x, y + j, 2, 0);
      pincel(c, x + 18, y + j, 2, 0);
    }
  }

  const FARO = { x: 0.2, y: 0.5, w: 0.044, h: 0.044 };
  const campo = (): CampoUniversal => ({
    id: 'caja_firma',
    etiqueta: 'Firma (recuadro impreso)',
    pagina: 1,
    tipo: 'firma',
    estrategia: 'ancla_relacional',
    zona: { x: 0, y: 0, w: 0, h: 0 }, // 0 = heredar tamaño del candidato
    zona_busqueda: FARO,
    ancla: { texto: 'Firma', rect: { x: 0.16, y: 0.5014, w: 0.09, h: 0.0171 } },
    relacion: { direccion: 'abajo', que: 'caja', orden: 'mas_cercano' },
  });
  // Centro de la línea (205, 714) dentro del faro; el rótulo queda arriba.
  const lineas = [linea('Firma', 714, 160)];

  test('recuadro impreso DENTRO del faro: el rect es el recuadro, no la referencia', () => {
    const c = lienzo(W, H);
    cajaImpresa(c, 210, 730);
    const r = resolverRectCampo(campo(), lineas, W, H, comoCanvas(c));
    expect(r).not.toBeNull();
    expect(r!.fuente).toBe('ancla');
    expect(r!.banderasRelacionales ?? []).not.toContain('relacion_sin_candidato');
    expect(r!.rect.y).toBeCloseTo(730 / H, 3);
    expect(r!.rect.h).toBeCloseTo(20 / H, 3);
  });

  test('sin canvas no hay candidatos ⇒ referencia + bandera (jamás caja inventada)', () => {
    const r = resolverRectCampo(campo(), lineas, W, H);
    expect(r!.fuente).toBe('referencia');
    expect(r!.banderasRelacionales ?? []).toContain('relacion_sin_candidato');
  });

  test('recuadro FUERA del faro no existe para el campo (regla del dueño: cero búsqueda global)', () => {
    const c = lienzo(W, H);
    cajaImpresa(c, 210, 900);
    const r = resolverRectCampo(campo(), lineas, W, H, comoCanvas(c));
    expect(r!.fuente).toBe('referencia');
    expect(r!.banderasRelacionales ?? []).toContain('relacion_sin_candidato');
  });
});

// 2026-12-08 — MEDIDO con los campos de nombre/rol del recibo: el patrón
// describe el VALOR FINAL y `limpiar_valor` se aplica antes de validarlo, así
// que la elección rel-vs-rect también tiene que votar sobre el valor RECORTADO.
// Antes, una línea con relleno tras el dato («<dato>, y») no dejaba ganar la
// lectura relacional: el crudo no cumplía el patrón aunque su valor limpio sí,
// y el campo acababa `patron_no_cumple` con el dato delante.
describe('limpiar_valor en el voto rel-vs-rect (medido 2026-12-08)', () => {
  let desmontar: () => void;
  beforeAll(() => {
    desmontar = montarDomFalso();
  });
  afterAll(() => desmontar());

  const CY = 760;
  const anclaEn = (x0: number, nPals: number): RectNorm => ({
    x: x0 / W,
    y: (CY - 12) / H,
    w: (nPals * 90) / W,
    h: 24 / H,
  });

  async function correr(lineas: LineaOcr[], campos: CampoUniversal[]) {
    configurarProveedorOcr({
      ocrLines: async () => lineas,
      ocrTextoUnico: async () => '',
    });
    const molde = { version: '3.6.0', tipo_documento: 'recibo', campos } as unknown as MoldeUniversal;
    const r = await evaluarDocumentoUniversal(
      [comoCanvas(lienzo(W, H, 250))],
      molde,
      'relacional.png',
      undefined,
      0,
      { lineas, ocrConf: 0.95, previews: false } as never,
    );
    return r.paginas[0].campos[0];
  }

  // Fixture ficticio: el rótulo «D.» abre la frase y la línea sigue con
  // tratamiento, cola documental y cargo (la forma medida en el recibo).
  const LINEA_EMISOR = linea('D. Ana Ruiz, con Documento 48221907, en calidad de Administradora', CY);

  test('resto_linea con recorte publica SOLO el dato y vence al rect sobre el rótulo', async () => {
    const c = await correr([LINEA_EMISOR], [
      {
        id: 'nombre_emisor',
        etiqueta: 'Nombre del emisor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        // La zona cae sobre el rótulo («D.»): es la lectura equivocada.
        zona: { x: 0, y: 0, w: 0.09, h: 24 / H },
        ancla: { texto: 'D.', rect: anclaEn(100, 1) },
        extraccion: { modo: 'resto_linea' },
        limpiar_valor: '^(.+?)\\s*,\\s*con\\b',
        patron: '^[A-ZÁÉÍÓÚÑ][a-záéíóúüñ]+ [A-ZÁÉÍÓÚÑ][a-záéíóúüñ]+$',
      },
    ]);
    expect(c.valor).toBe('Ana Ruiz');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).toContain('valor_limpiado');
    expect(c.banderas).not.toContain('relacion_ambigua');
    expect(c.banderas).not.toContain('patron_no_cumple');
  });

  test('linea_ancla + recorte extrae el cargo de una línea con colas', async () => {
    const c = await correr([LINEA_EMISOR], [
      {
        id: 'rol_emisor',
        etiqueta: 'Cargo del emisor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 0.09, h: 24 / H },
        ancla: { texto: 'D.', rect: anclaEn(100, 1) },
        extraccion: { modo: 'linea_ancla' },
        limpiar_valor: 'en calidad de\\s+([^,]+)',
        patron: '^[A-ZÁÉÍÓÚÑ][a-záéíóúüñ ]{2,30}$',
      },
    ]);
    expect(c.valor).toBe('Administradora');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).not.toContain('relacion_ambigua');
  });

  test('la fecha con relleno posterior («, y») vence al rótulo: recorte antes del patrón', async () => {
    const c = await correr([linea('Fecha de pago: 01/02/2026, y', CY)], [
      {
        id: 'fecha_pago',
        etiqueta: 'Fecha de pago',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 0.27, h: 24 / H },
        ancla: { texto: 'Fecha de pago:', rect: anclaEn(100, 3) },
        extraccion: { modo: 'resto_linea' },
        limpiar_valor: '(\\d{2}/\\d{2}/\\d{4})',
        patron: '^\\d{2}/\\d{2}/\\d{4}$',
      },
    ]);
    expect(c.valor).toBe('01/02/2026');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('valor_limpiado');
    expect(c.banderas).not.toContain('patron_no_cumple');
    expect(c.banderas).not.toContain('relacion_ambigua');
  });

  test('rect y rel que coinciden tras el recorte NO son lectura ambigua', async () => {
    const c = await correr([linea('Fecha de pago: 01/02/2026, y', CY)], [
      {
        id: 'fecha_pago_ancha',
        etiqueta: 'Fecha de pago',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        // La zona cubre la línea entera: misma lectura que la relacional.
        zona: { x: 0, y: 0, w: 0.45, h: 24 / H },
        ancla: { texto: 'Fecha de pago:', rect: anclaEn(100, 3) },
        extraccion: { modo: 'resto_linea' },
        limpiar_valor: '(\\d{2}/\\d{2}/\\d{4})',
        patron: '^\\d{2}/\\d{2}/\\d{4}$',
      },
    ]);
    expect(c.valor).toBe('01/02/2026');
    expect(c.estado).toBe('ok');
    expect(c.banderas).not.toContain('relacion_ambigua');
  });

  // 2026-12-08 (medido en GEN-REC-A-01): la zona impresa de «Forma de pago»
  // cortaba la línea y su lectura («Tarjeta de») competía como si fuera otra
  // lectura; el campo quedaba en revisión por `relacion_ambigua`. Un recorte
  // dentro de la misma línea es un valor INCOMPLETO de la lectura relacional,
  // no una lectura que discrepa: gana la que trae la línea entera.
  test('un recorte que es prefijo de la lectura completa NO es ambigüedad', async () => {
    const c = await correr([linea('Forma de pago: Tarjeta de crédito', CY)], [
      {
        id: 'forma_pago',
        etiqueta: 'Forma de pago',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        // Recorte que termina tras las dos primeras palabras del valor.
        zona: { x: 0.27, y: 0, w: 0.18, h: 24 / H },
        ancla: { texto: 'Forma de pago:', rect: anclaEn(100, 3) },
        extraccion: { modo: 'resto_linea' },
        limpiar_valor: '^[_·.\\s]*(?:[Ff]orma\\s+de\\s+pago:?\\s*)?([A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{0,40}?)$',
        patron: '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{1,40}$',
      },
    ]);
    expect(c.valor).toBe('Tarjeta de crédito');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).not.toContain('relacion_ambigua');
    expect(c.banderas).not.toContain('patron_no_cumple');
  });
});

describe('continuación de línea cuando el valor salta (medido 2026-12-08)', () => {
  let desmontar: () => void;
  beforeAll(() => {
    desmontar = montarDomFalso();
  });
  afterAll(() => desmontar());

  const CY = 760;
  // Fixture ficticio con la FORMA del recibo real: la frase del receptor
  // termina en «de la» y la empresa continúa en la línea siguiente.
  const L1 = linea('Recibi de: Ana Ruiz, con Documento 48221907, en calidad de Representante legal. de la', CY);
  const L2 = linea('empresa Construcciones Roble S.A. con CIF B-2345678', CY + 32);
  const anclaReceptor: RectNorm = { x: 100 / W, y: (CY - 12) / H, w: 180 / W, h: 24 / H };

  async function correr(lineas: LineaOcr[], campos: CampoUniversal[]) {
    configurarProveedorOcr({
      ocrLines: async () => lineas,
      ocrTextoUnico: async () => '',
    });
    const molde = { version: '3.6.0', tipo_documento: 'recibo', campos } as unknown as MoldeUniversal;
    const r = await evaluarDocumentoUniversal(
      [comoCanvas(lienzo(W, H, 250))],
      molde,
      'continuacion.png',
      undefined,
      0,
      { lineas, ocrConf: 0.95, previews: false } as never,
    );
    return r.paginas[0].campos[0];
  }

  test('valorRelacionalDe une la línea siguiente tras «de la»', () => {
    const campo = {
      id: 'empresa_receptor',
      etiqueta: 'Empresa del receptor',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      zona: { x: 0, y: 0, w: 0.18, h: 24 / H },
      ancla: { texto: 'Recibi de', rect: anclaReceptor },
      extraccion: { modo: 'linea_ancla' },
    } as unknown as CampoUniversal;
    const rel = valorRelacionalDe(campo, [L1, L2], anclaReceptor, W, H);
    expect(rel).not.toBeNull();
    expect(rel!.texto).toContain('Representante legal. de la empresa Construcciones');
    expect(rel!.palabras.length).toBe(L1.palabras.length + L2.palabras.length);
    expect(rel!.bbox[3]).toBe(L2.bbox[3]);
  });

  test('sin conector al final NO se une la línea siguiente', () => {
    const l1 = linea('Recibi de: Ana Ruiz, con Documento 48221907', CY);
    const campo = {
      id: 'nombre_receptor',
      etiqueta: 'Nombre del receptor',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      zona: { x: 0, y: 0, w: 0.18, h: 24 / H },
      ancla: { texto: 'Recibi de', rect: anclaReceptor },
      extraccion: { modo: 'linea_ancla' },
    } as unknown as CampoUniversal;
    const rel = valorRelacionalDe(campo, [l1, L2], anclaReceptor, W, H);
    expect(rel).not.toBeNull();
    expect(rel!.texto).not.toContain('Construcciones');
  });

  test('conector pero línea siguiente lejana: no se une', () => {
    const lejos = linea('empresa Construcciones Roble S.A.', CY + 12 * 6);
    const campo = {
      id: 'empresa_receptor',
      etiqueta: 'Empresa del receptor',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      zona: { x: 0, y: 0, w: 0.18, h: 24 / H },
      ancla: { texto: 'Recibi de', rect: anclaReceptor },
      extraccion: { modo: 'linea_ancla' },
    } as unknown as CampoUniversal;
    const rel = valorRelacionalDe(campo, [L1, lejos], anclaReceptor, W, H);
    expect(rel).not.toBeNull();
    expect(rel!.texto).not.toContain('Construcciones');
  });

  test('empresa del receptor: empresa en la línea siguiente cierra ok', async () => {
    const c = await correr([L1, L2], [
      {
        id: 'empresa_receptor',
        etiqueta: 'Empresa del receptor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 0.18, h: 24 / H },
        ancla: { texto: 'Recibi de', rect: anclaReceptor },
        extraccion: { modo: 'resto_linea' },
        limpiar_valor: 'de la(?: empresa)?\\s+(?!empresa\\b)((?:(?!\\s+[Cc]on\\s+)[^,])+)',
        patron: '^[A-Za-z0-9ÁÉÍÓÚÜÑ][A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ.&\' -]{3,60}$',
      },
    ]);
    expect(c.valor).toBe('Construcciones Roble S.A.');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).toContain('valor_limpiado');
    expect(c.banderas).not.toContain('patron_no_cumple');
  });

  test('cargo del receptor: recorte tolerante al punto del OCR', async () => {
    const c = await correr([L1, L2], [
      {
        id: 'rol_receptor',
        etiqueta: 'Cargo del receptor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 0.18, h: 24 / H },
        ancla: { texto: 'Recibi de', rect: anclaReceptor },
        extraccion: { modo: 'linea_ancla' },
        limpiar_valor:
          'en calidad de\\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?: [A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+){0,3})',
        patron: '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{1,40}$',
      },
    ]);
    expect(c.valor).toBe('Representante legal');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).not.toContain('patron_no_cumple');
  });

  // Segundo corte medido 2026-12-08 en el demo de referencia de Studio: la
  // empresa del emisor quedó «…de la empresa Suministros» / «Textiles S.L.»,
  // y la del receptor «…, de la empresa» / «PincelTeck S.L.».
  const E1 = linea(
    'D. Jimena Demo Fausto, con C.C 99.924.187, en calidad de Administradora, de la empresa Suministros',
    CY,
  );
  const E2 = linea('Textiles S.L., con CIF B-2345678', CY + 32);
  const anclaEmisor: RectNorm = { x: 100 / W, y: (CY - 12) / H, w: 30 / W, h: 24 / H };
  const R1 = linea(
    'Recibi de: D. Ana Demo Fuentes, con DNI 9100000001, en calidad de Apoderada, de la empresa',
    CY,
  );
  const R2 = linea('PincelTeck S.L., con CIF B-2345678', CY + 32);

  test('linea_ancla: «… de la empresa Suministros» + «Textiles S.L.» se unen', () => {
    const campo = {
      id: 'empresa_emisor',
      etiqueta: 'Empresa del emisor',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      zona: { x: 0, y: 0, w: 30 / W, h: 24 / H },
      ancla: { texto: 'D.', rect: anclaEmisor },
      extraccion: { modo: 'linea_ancla' },
    } as unknown as CampoUniversal;
    const rel = valorRelacionalDe(campo, [E1, E2], anclaEmisor, W, H);
    expect(rel).not.toBeNull();
    expect(rel!.texto).toContain('de la empresa Suministros Textiles S.L.');
    expect(rel!.palabras.length).toBe(E1.palabras.length + E2.palabras.length);
  });

  test('resto_linea: empresa cortada tras «empresa» se completa con la siguiente', async () => {
    const c = await correr([R1, R2], [
      {
        id: 'empresa_receptor',
        etiqueta: 'Empresa del receptor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 0.18, h: 24 / H },
        ancla: { texto: 'Recibi de', rect: anclaReceptor },
        extraccion: { modo: 'resto_linea' },
        limpiar_valor:
          'de la(?: empresa)?\\s+(?!empresa\\b)((?:(?!\\s+[Cc]on\\s+)[^,])+?)\\s*(?:,|\\s+[Cc]on\\b|$)',
        patron: '^[A-Za-z0-9ÁÉÍÓÚÜÑ][A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ.&\' -]{3,60}$',
      },
    ]);
    expect(c.valor).toBe('PincelTeck S.L.');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).not.toContain('patron_no_cumple');
  });

  test('empresa del emisor e2e: nombre partido en dos líneas cierra ok', async () => {
    const c = await correr([E1, E2], [
      {
        id: 'empresa_emisor',
        etiqueta: 'Empresa del emisor',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 30 / W, h: 24 / H },
        ancla: { texto: 'D.', rect: anclaEmisor },
        extraccion: { modo: 'linea_ancla' },
        limpiar_valor:
          'de la(?: empresa)?\\s+(?!empresa\\b)((?:(?!\\s+[Cc]on\\s+)[^,])+?)\\s*(?:,|\\s+[Cc]on\\b|$)',
        patron: '^[A-Za-z0-9ÁÉÍÓÚÜÑ][A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ.&\' -]{3,60}$',
      },
    ]);
    expect(c.valor).toBe('Suministros Textiles S.L.');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('valor_limpiado');
  });

  test('una frase normal que acaba en mayúscula NO se une', () => {
    const l = linea('Pago de la cuota Principal', CY);
    const sig = linea('Textiles S.L.', CY + 32);
    const campo = {
      id: 'concepto',
      etiqueta: 'Concepto',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      zona: { x: 0, y: 0, w: 30 / W, h: 24 / H },
      ancla: { texto: 'D.', rect: anclaEmisor },
      extraccion: { modo: 'linea_ancla' },
    } as unknown as CampoUniversal;
    const rel = valorRelacionalDe(campo, [l, sig], anclaEmisor, W, H);
    expect(rel).not.toBeNull();
    expect(rel!.texto).not.toContain('Textiles');
  });
});

describe('resto del renglón partido por el OCR (medido 2026-12-08)', () => {
  // El OCR de Studio separó «Forma de pago:» del método como DOS líneas a la
  // misma altura (hueco grande entre rótulo y valor); `resto_linea` miraba
  // solo la línea del ancla y devolvía vacío.
  const CY = 800;
  const ancla: RectNorm = { x: 100 / W, y: (CY - 12) / H, w: 270 / W, h: 24 / H };
  const campo = (rect: RectNorm = ancla): CampoUniversal =>
    ({
      id: 'forma_pago',
      etiqueta: 'Forma de pago',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla_relativa',
      zona: { x: rect.x, y: 0, w: rect.w, h: rect.h },
      ancla: { texto: 'Forma de pago:', rect },
      extraccion: { modo: 'resto_linea' },
      obligatorio: false,
    }) as unknown as CampoUniversal;

  test('el valor en otra línea OCR a la DERECHA del mismo renglón se lee', () => {
    const rotulo = linea('Forma de pago:', CY, 100); // 100..370
    const valor = linea('Tarjeta de crédito', CY, 400); // 400..670
    const rel = valorRelacionalDe(campo(), [rotulo, valor], ancla, W, H);
    expect(rel).not.toBeNull();
    expect(rel!.texto).toBe('Tarjeta de crédito');
    expect(rel!.modo).toBe('resto_linea');
    expect(rel!.palabras.map((p) => p.texto)).toEqual(['Tarjeta', 'de', 'crédito']);
  });

  test('una fila de ABAJO a la derecha no se confunde con el mismo renglón', () => {
    const rotulo = linea('Forma de pago:', CY, 100);
    const abajo = linea('Texto de otra fila', CY + 40, 400);
    const rel = valorRelacionalDe(campo(), [rotulo, abajo], ancla, W, H);
    expect(rel).toBeNull();
  });

  test('una columna a la IZQUIERDA no se toma como valor', () => {
    // Ancla a x=300; la otra columna (0..180) no solapa ni está cerca.
    const anclaIzq: RectNorm = { x: 300 / W, y: (CY - 12) / H, w: 270 / W, h: 24 / H };
    const izquierda = linea('Otra columna', CY, 0); // 0..180
    const rotulo = linea('Forma de pago:', CY, 300); // 300..570
    const rel = valorRelacionalDe(campo(anclaIzq), [izquierda, rotulo], anclaIzq, W, H);
    expect(rel).toBeNull();
  });

  test('e2e: el motor prefiere la lectura relacional cuando la zona solo pilla el rótulo', async () => {
    const desmontar = montarDomFalso();
    try {
      const lineas = [
        linea('Forma de pago:', CY, 100),
        linea('Tarjeta de crédito', CY, 400),
      ];
      configurarProveedorOcr({
        ocrLines: async () => lineas,
        ocrTextoUnico: async () => '',
      });
      const molde = {
        version: '3.8.0',
        tipo_documento: 'recibo',
        campos: [
          {
            id: 'forma_pago',
            etiqueta: 'Forma de pago',
            pagina: 1,
            tipo: 'texto',
            estrategia: 'ancla_relativa',
            zona: { x: 100 / W, y: 0, w: 270 / W, h: 24 / H },
            ancla: { texto: 'Forma de pago:', rect: ancla },
            extraccion: { modo: 'resto_linea' },
            limpiar_valor:
              '^([A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]+?)(?:\\s+(?:a\\s+)?(?:la\\s+)?[Cc]uenta\\b.*|\\s*\\d.*|$)',
            patron: '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{1,40}$',
            obligatorio: false,
          },
        ],
      } as unknown as MoldeUniversal;
      const r = await evaluarDocumentoUniversal(
        [comoCanvas(lienzo(W, H, 250))],
        molde,
        'renglon.png',
        undefined,
        0,
        { lineas, ocrConf: 0.95, previews: false } as never,
      );
      const c = r.paginas[0].campos[0];
      expect(c.valor).toBe('Tarjeta de crédito');
      expect(c.estado).toBe('ok');
      expect(c.banderas).toContain('extraccion_relacional');
    } finally {
      desmontar();
    }
  });
});

// 2026-12-08 — MEDIDO en la foto del recibo: con `linea_ancla` la zona es
// (0,0), así que la lectura por rect cae sobre la CAJA DEL ANCLA y devuelve la
// etiqueta. Si el patrón aceptaba letras y espacios, etiqueta y dato "cumplían"
// y el campo quedaba `relacion_ambigua`; y si el dato real traía ruido, la
// etiqueta se certificaba como lectura. La etiqueta nunca es un valor.
describe('la etiqueta del ancla nunca compite como valor (medido 2026-12-08)', () => {
  let desmontar: () => void;
  beforeAll(() => {
    desmontar = montarDomFalso();
  });
  afterAll(() => desmontar());

  const CY = 760;
  const LINEA_EMPRESA = linea('Empresa Constructora Andina, con RUT 76543210.', CY);

  async function correr(campo: CampoUniversal) {
    configurarProveedorOcr({
      ocrLines: async () => [LINEA_EMPRESA],
      ocrTextoUnico: async () => '',
    });
    const molde = {
      version: '3.6.0',
      tipo_documento: 'recibo',
      campos: [campo],
    } as unknown as MoldeUniversal;
    const r = await evaluarDocumentoUniversal(
      [comoCanvas(lienzo(W, H, 250))],
      molde,
      'etiqueta.png',
      undefined,
      0,
      { lineas: [LINEA_EMPRESA], ocrConf: 0.95, previews: false } as never,
    );
    return r.paginas[0].campos[0];
  }

  const campoEmpresa = (patron: string): CampoUniversal => ({
    id: 'empresa',
    etiqueta: 'Empresa',
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    // w = una palabra: el rect cae EXACTAMENTE sobre el rótulo.
    zona: { x: 0, y: 0, w: 90 / W, h: 24 / H },
    ancla: {
      texto: 'Empresa',
      rect: { x: 100 / W, y: (CY - 12) / H, w: 90 / W, h: 24 / H },
    },
    extraccion: { modo: 'linea_ancla' },
    limpiar_valor: '(?:^|\\s)empresa\\s+(.+?)(?:\\s*[,:;]|\\s*$)',
    patron,
  }) as unknown as CampoUniversal;

  test('rect sobre la etiqueta no empata: gana la lectura relacional', async () => {
    const c = await correr(campoEmpresa('^[A-ZÁÉÍÓÚÑ][a-záéíóúüñ ]{2,30}$'));
    expect(c.valor).toBe('Constructora Andina');
    expect(c.estado).toBe('ok');
    expect(c.banderas).toContain('extraccion_relacional');
    expect(c.banderas).not.toContain('relacion_ambigua');
    expect(c.banderas).not.toContain('patron_no_cumple');
  });

  test('si el dato no cumple el patrón, la etiqueta tampoco se certifica', async () => {
    const c = await correr(campoEmpresa('^\\d+$'));
    expect(c.valor).not.toBe('Empresa');
    expect(c.banderas).toContain('patron_no_cumple');
    expect(c.estado).not.toBe('ok');
  });
});
