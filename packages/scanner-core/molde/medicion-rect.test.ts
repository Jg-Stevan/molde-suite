/// <reference types="bun-types" />
// Tests de la MEDICIÓN INFORMATIVA DEL RECT COMPLETO de las firmas (ronda #34,
// petición del dueño: «quiero que se mida el recorte solo con el filtro blanco y
// negro, sin recorte interno (para recortar la palabra firma), y medir qué cambia
// cuando está "sin firma" y cuando tiene diferentes firmas»).
//
// Qué fija cada bloque:
//   1. `fraccionNegro`: el negro CRUDO (corte absoluto, sin umbral adaptativo ni
//      filtro de líneas) — blanco 0, negro 1, fracciones y el efecto de `piso`.
//   2. `ratio_rect` describe el rect COMPLETO: descontarle la franja del rótulo CAMBIA
//      la cifra, y en el papel SIN firmar `ratio_rect` es MAYOR que `ratio` (la imprenta
//      está y el descuento la saca) — esa diferencia ES la constante de fondo que busca
//      la campaña. OJO: `ratio` es una DENSIDAD, no una suma, así que con la caja ya
//      trazada el rect completo puede quedar por debajo (más área con la misma tinta).
//      Sin franja que descontar son IGUALES por contrato.
//   2b. Un rótulo dibujado como BARRA SÓLIDA desaparece de `ratio`: las aperturas H/V de
//      `binarizeNoLines` (k = max(20, 0,083·ancho)) borran las corridas más largas que k.
//      Por eso el fixture pinta glifos de 16 px, como el «Firma» impreso de los recibos.
//   3. El salto con firma real: la misma hoja con trazo y sin él sube `ratio_rect`
//      y sube `negro_rect`. Es el dato que busca la campaña de constantes.
//   4. Solo firmas: los campos de texto no emiten las claves.
//   5. El escalón de rúbrica MOVIÓ la caja: las cifras se recalculan sobre el trazo
//      medido, no sobre la plantilla (`ratio_rect === ratio`, sin franja ahí).
//   6. REGRESIÓN del kill-switch `opts.medicionBruta`: la MISMA imagen apagada y
//      prendida no puede mover NINGÚN número del veredicto, y apagada las claves
//      están AUSENTES (no null).
//
// Bun no trae DOM: el arnés es el canvas en memoria compartido (`canvas-falso.ts`).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { fraccionNegro } from './imageproc';
import { aplicarEscalonTinta, evaluarDocumentoUniversal } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import { comoCanvas, lienzo, montarDomFalso, pincel, trazo } from './canvas-falso';
import type {
  CampoUniversal,
  MoldeUniversal,
  ResultadoCampoUniversal,
  ResultadoUniversal,
} from './universal-types';

const CW = 1000;
const CH = 1400;

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

describe('fraccionNegro — el negro crudo, sin umbral adaptativo', () => {
  test('papel entero blanco 0 y entero negro 1', () => {
    expect(fraccionNegro(new Uint8Array(64).fill(255))).toBe(0);
    expect(fraccionNegro(new Uint8Array(64).fill(0))).toBe(1);
  });

  test('fracción medida, no recuento: un cuarto de píxeles oscuros vale 0,25', () => {
    const g = new Uint8Array(16).fill(255);
    for (let i = 0; i < 4; i++) g[i] = 10;
    expect(fraccionNegro(g)).toBeCloseTo(0.25, 12);
  });

  test('vacío ⇒ 0 (nunca NaN: la clave llegaría al JSON como null)', () => {
    expect(fraccionNegro(new Uint8Array(0))).toBe(0);
  });

  test('`piso` es un corte ABSOLUTO: 127 cuenta y 128 no', () => {
    const g = Uint8Array.from([100, 127, 128, 200]);
    expect(fraccionNegro(g)).toBeCloseTo(0.5, 12);
    expect(fraccionNegro(g, 120)).toBeCloseTo(0.25, 12);
    expect(fraccionNegro(g, 250)).toBe(1);
    expect(fraccionNegro(g, 50)).toBe(0);
  });
});

// ---------------- corrida completa ----------------

/** Rótulos impresos de la hoja de referencia (posición fija, k = 1). */
const ROTULOS: { texto: string; x: number; y: number; w: number; h: number }[] = [
  // El de la caja que SÍ se solapa: la caja va de y 0,60 a 0,74 y el rótulo vive en 0,70..0,72.
  { texto: 'FIRMA', x: 0.3, y: 0.7, w: 0.1, h: 0.02 },
  // El de la caja que NO: la caja termina en y 0,29 y el rótulo arranca en 0,30.
  { texto: 'PAGO', x: 0.6, y: 0.3, w: 0.1, h: 0.02 },
  { texto: 'MONTO', x: 0.1, y: 0.12, w: 0.1, h: 0.02 },
];

const molde = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'firma_con_rotulo', etiqueta: 'Firma (caja con la palabra dentro)', pagina: 1,
      tipo: 'firma', estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
      ancla: { texto: 'FIRMA', rect: { x: 0.3, y: 0.7, w: 0.1, h: 0.02 } },
      zona: { x: -0.05, y: -0.1, w: 0.25, h: 0.14 },
    },
    {
      id: 'firma_sin_rotulo', etiqueta: 'Firma (caja limpia)', pagina: 1,
      tipo: 'firma', estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
      ancla: { texto: 'PAGO', rect: { x: 0.6, y: 0.3, w: 0.1, h: 0.02 } },
      zona: { x: -0.1, y: -0.09, w: 0.25, h: 0.08 },
    },
    {
      id: 'monto', etiqueta: 'Monto', pagina: 1, tipo: 'texto',
      estrategia: 'ancla_relativa',
      ancla: { texto: 'MONTO', rect: { x: 0.1, y: 0.12, w: 0.1, h: 0.02 } },
      zona: { x: 0.11, y: 0, w: 0.16, h: 0.02 },
    },
  ],
} as unknown as MoldeUniversal;

/** Cuadrado oscuro: el sustituto de una palabra impresa. */
function barra(c: ReturnType<typeof lienzo>, x: number, y: number, ancho: number, alto: number): void {
  for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) pincel(c, x + i, y + j, 1, 0);
}

/**
 * Palabra IMPRESA como glifos separados (5 px de ancho × 14 de alto). A propósito a la
 * altura del rótulo real de los recibos: la apertura H/V de `binarizeNoLines` usa
 * k = max(20, 0,083·ancho_crop) y MATA las corridas continuas más largas que k, así que
 * una barra sólida (como `barra`) desaparece de `ratio` — el dato que la campaña necesita
 * es el de imprenta que SÍ sobrevive al filtro, que es lo que se ve en las fotos del dueño.
 */
function palabra(c: ReturnType<typeof lienzo>, x: number, y: number, ancho: number, alto: number): void {
  const glifo = Math.max(4, Math.round(alto * 0.35));
  const paso = Math.max(glifo + 2, Math.round(ancho / 5));
  for (let g = 0; g < 5; g++) {
    const gx = x + g * paso;
    if (gx + glifo > x + ancho) break;
    barra(c, gx, y, glifo, alto);
  }
}

/** `conTrazo` pinta una rúbrica REAL dentro de la caja de `firma_con_rotulo` (arriba del rótulo). */
function hoja(conTrazo: boolean): HTMLCanvasElement {
  const c = lienzo(CW, CH, 255);
  for (const r of ROTULOS) {
    // 16 px de alto: el grosor de un renglón impreso que el filtro NO se come.
    palabra(c, Math.round(r.x * CW), Math.round(r.y * CH), Math.round(r.w * CW), 16);
  }
  if (conTrazo) {
    trazo(c, 0.28 * CW, 0.62 * CH, 0.18 * CW, 0.06 * CH, 5);
    trazo(c, 0.36 * CW, 0.635 * CH, 0.12 * CW, 0.05 * CH, 5);
  }
  return comoCanvas(c);
}

function proveedor(): void {
  configurarProveedorOcr({
    ocrLines: async (canvas: HTMLCanvasElement) => {
      const w = canvas.width;
      const h = canvas.height;
      const lines: LineaOcr[] = ROTULOS.map((r) => {
        const bbox: [number, number, number, number] = [
          r.x * w,
          r.y * h,
          (r.x + r.w) * w,
          (r.y + r.h) * h,
        ];
        return { texto: r.texto, bbox, palabras: [{ texto: r.texto, conf: 0.95, bbox }] };
      });
      return { lines, conf: 0.94 };
    },
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
}

const correr = async (
  conTrazo: boolean,
  extras: Record<string, unknown> = {},
): Promise<ResultadoUniversal> =>
  evaluarDocumentoUniversal([hoja(conTrazo)], molde, `fixture-medicion-rect.png`, undefined, 0, {
    previews: true,
    arnes: false,
    rubrica: false,
    encuadre: false,
    ...extras,
  });

const campo = (res: ResultadoUniversal, id: string): ResultadoCampoUniversal =>
  res.paginas[0].campos.find((c) => c.id === id)!;

describe('ratio_rect — la caja COMPLETA medida con los mismos filtros', () => {
  test('papel SIN firmar: ratio_rect > ratio — esa diferencia es la constante de fondo', async () => {
    proveedor();
    const res = await correr(false);
    const firma = campo(res, 'firma_con_rotulo');
    expect(typeof firma.ratio).toBe('number');
    expect(typeof firma.ratio_rect).toBe('number');
    expect(typeof firma.negro_rect).toBe('number');
    // La caja descontada queda en papel limpio; el rect completo ve la imprenta.
    expect(firma.ratio).toBeLessThan(0.005);
    expect(firma.ratio_rect!).toBeGreaterThan(firma.ratio!);
    expect(firma.negro_rect!).toBeGreaterThan(0);
    expect(firma.negro_rect!).toBeLessThanOrEqual(1);
    // Invariante del plan: la caja de medición NUNCA se ensancha.
    expect(firma.rect!).not.toBeNull();
    expect(firma.rect!.y + firma.rect!.h).toBeLessThanOrEqual(1);
  }, 180_000);

  test('caja sin franja que descontar: ratio_rect === ratio, byte a byte', async () => {
    proveedor();
    const res = await correr(true);
    const firma = campo(res, 'firma_sin_rotulo');
    expect(firma.ratio_rect).toBe(firma.ratio);
    expect(firma.negro_rect).toBeGreaterThanOrEqual(0);
  }, 180_000);

  test('el trazo real SUBE las dos cifras de la misma caja: eso es lo que mide la campaña', async () => {
    proveedor();
    const sin = campo(await correr(false), 'firma_con_rotulo');
    proveedor();
    const con = campo(await correr(true), 'firma_con_rotulo');
    expect(con.ratio_rect!).toBeGreaterThan(sin.ratio_rect!);
    expect(con.negro_rect!).toBeGreaterThan(sin.negro_rect!);
  }, 300_000);

  test('solo firmas: un campo de texto no emite las claves', async () => {
    proveedor();
    const res = await correr(true);
    const monto = campo(res, 'monto');
    expect('ratio_rect' in monto).toBe(false);
    expect('negro_rect' in monto).toBe(false);
  }, 180_000);
});

describe('aplicarEscalonTinta — las cifras siguen al rect movido', () => {
  const campoFirma = {
    id: 'firma', etiqueta: 'Firma del acreedor', pagina: 1, tipo: 'firma',
    estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
    ancla: { texto: 'Firma', rect: { x: 0.58, y: 0.78, w: 0.12, h: 0.02 } },
    zona: { x: 0, y: 0.01, w: 0.3, h: 0.08 },
    zona_busqueda: { x: 0.5, y: 0.62, w: 0.45, h: 0.24 },
  } as unknown as CampoUniversal;

  const huerfana = (): ResultadoCampoUniversal =>
    ({
      id: 'firma', etiqueta: 'Firma del acreedor', tipo: 'firma', pagina: 1,
      estado: 'requiere_revision', valor: null, conf: null,
      rect: { x: 0.58, y: 0.79, w: 0.3, h: 0.08 },
      crop: null, crop_dims: null, fuente: 'referencia',
      banderas: ['ancla_no_encontrada', 'fallback_no_verificado'],
    }) as ResultadoCampoUniversal;

  test('OK por tinta: las cifras describen el TRAZO medido, no la plantilla', () => {
    const c = lienzo(CW, CH, 255);
    trazo(c, 560, 1000, 150, 60, 5);
    trazo(c, 760, 1050, 150, 60, 5);
    const r = huerfana();
    expect(aplicarEscalonTinta([campoFirma], [r], comoCanvas(c), comoCanvas(c))).toBe(1);
    expect(r.fuente).toBe('tinta');
    expect(r.ratio_rect).toBe(r.ratio); // en el trazo no hay rótulo que descontar
    expect(r.negro_rect!).toBeGreaterThan(0);
  });

  test('kill-switch del escalón: apagado, las claves no existen', () => {
    const c = lienzo(CW, CH, 255);
    trazo(c, 560, 1000, 150, 60, 5);
    trazo(c, 760, 1050, 150, 60, 5);
    const r = huerfana();
    aplicarEscalonTinta([campoFirma], [r], comoCanvas(c), comoCanvas(c), { medicionBruta: false });
    expect(r.fuente).toBe('tinta');
    expect('ratio_rect' in r).toBe(false);
    expect('negro_rect' in r).toBe(false);
  });
});

describe('REGRESIÓN medicionBruta — señal que no puede mover el veredicto', () => {
  const clavesVerbales = ['estado', 'valor', 'fuente', 'ratio', 'rect', 'banderas'] as const;

  test('MISMA imagen apagada vs prendida: idénticos veredicto, medición, recorte y score', async () => {
    proveedor();
    const apagado = await correr(true, { medicionBruta: false });
    proveedor();
    const prendido = await correr(true, { medicionBruta: true });
    expect(prendido.score).toBe(apagado.score);
    expect(prendido.paginas[0].campos.length).toBe(apagado.paginas[0].campos.length);
    const base = new Map(apagado.paginas[0].campos.map((c) => [c.id, c]));
    let firmas = 0;
    for (const c of prendido.paginas[0].campos) {
      const b = base.get(c.id)!;
      for (const k of clavesVerbales) {
        expect([k, c[k]]).toEqual([k, b[k]]);
      }
      expect(c.conf).toBe(b.conf);
      expect(c.crop).toBe(b.crop);
      expect(c.crop_dims).toEqual(b.crop_dims);
      // Apagado: las claves NO EXISTEN (no null — el contrato dice «ausentes»).
      expect('ratio_rect' in b).toBe(false);
      expect('negro_rect' in b).toBe(false);
      if (c.tipo === 'firma') {
        firmas++;
        expect(typeof c.ratio_rect).toBe('number');
        expect(typeof c.negro_rect).toBe('number');
      }
    }
    expect(firmas).toBe(2);
  }, 360_000);
});
