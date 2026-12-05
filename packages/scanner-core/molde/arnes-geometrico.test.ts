// Tests del plan de extracción relacional — FASES 5 y 6.
// Arnés geométrico (proyección afín desde ≥3 anclas fiables), votación 2/3
// en la adopción (geometría + patrón/confianza; nunca 'ok' con una señal) y
// conversión/reparación número↔letras con cruce verificable.

import { afterAll, beforeAll, test, expect, describe } from 'bun:test';
import {
  ARNES_CONF_PROY_MIN,
  ARNES_CONF_PROY_SOPORTE,
  ARNES_RESIDUO_MAX,
  ARNES_VOTOS_SOPORTE,
  encuadreDifiere,
  escalaDeEncuadre,
  evaluarValidaciones,
  proyectarPorArnes,
  rectTintaEfectivo,
  votosDesdeOcrRef,
  type CajaLayout,
  type VotoReferencia,
} from './universal-engine';
import { ajustarAfin } from './homografia';
import { letrasANumero, repararNumeroAmbiguo } from './letras-numero';
import { ARNES_ESCALA_CORTE_MIN, votosRefPorPaginaDe } from './universal-types';
import type {
  CampoUniversal,
  MoldeUniversal,
  RectNorm,
  ResultadoCampoUniversal,
} from './universal-types';
import type { LineaOcr, PalabraOcr } from './ocr-tipos';

const W = 1000;
const H = 1400;

function linea(texto: string, cy: number, conf = 0.95, x0 = 100): LineaOcr {
  const pals = texto.split(' ');
  const palabras: PalabraOcr[] = pals.map((t, i) => ({
    texto: t,
    conf,
    bbox: [x0 + i * 90, cy - 12, x0 + (i + 1) * 90, cy + 12],
  }));
  return { texto, bbox: [x0, cy - 12, x0 + pals.length * 90, cy + 12], palabras };
}

/** Campo ancla_relativa cuya caja de referencia (rectEditor) es `ref`. */
function campoAncla(id: string, ref: RectNorm, extra: Partial<CampoUniversal> = {}): CampoUniversal {
  return {
    id,
    etiqueta: id,
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    zona: { x: 0, y: 0.04, w: ref.w, h: ref.h },
    ancla: { texto: `ANCLA ${id}`, rect: { x: ref.x, y: ref.y - 0.04, w: 0.2, h: 0.02 } },
    obligatorio: true,
    ...extra,
  } as CampoUniversal;
}

function resOk(id: string, rect: RectNorm): ResultadoCampoUniversal {
  return {
    id, etiqueta: id, tipo: 'texto', pagina: 1, estado: 'ok', valor: 'x', conf: 0.95,
    rect, ancla_rect: { x: rect.x, y: rect.y - 0.04, w: 0.2, h: 0.02 },
    crop: null, crop_dims: null, fuente: 'ancla', banderas: [],
  };
}

function resFallback(id: string, rect: RectNorm): ResultadoCampoUniversal {
  return {
    id, etiqueta: id, tipo: 'texto', pagina: 1, estado: 'requiere_revision', valor: null,
    conf: null, rect, crop: null, crop_dims: null, fuente: 'referencia',
    banderas: ['ancla_no_encontrada', 'fallback_no_verificado'],
  };
}

const traslacion = (r: RectNorm, dy: number): RectNorm => ({ ...r, y: r.y + dy });

describe('proyectarPorArnes — arnés geométrico (FASE 5)', () => {
  // x diverso entre votos: sin él los centros son colineales y el afín no
  // es identificable (el motor devuelve null y no proyecta — correcto).
  const ref1: RectNorm = { x: 0.05, y: 0.10, w: 0.4, h: 0.04 };
  const ref2: RectNorm = { x: 0.30, y: 0.24, w: 0.4, h: 0.04 };
  const ref3: RectNorm = { x: 0.05, y: 0.50, w: 0.4, h: 0.04 };
  const ref4: RectNorm = { x: 0.10, y: 0.32, w: 0.5, h: 0.04 };
  const DY = 0.2;

  const campos = [
    campoAncla('a1', ref1),
    campoAncla('a2', ref2),
    campoAncla('a3', ref3),
    campoAncla('t4', ref4),
  ];

  test('3 anclas fiables reubican el huérfano y su valor del mapa global', () => {
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFallback('t4', ref4),
    ];
    // La posición REAL del valor de t4: centro (0.35, 0.34+DY).
    const cy = (0.34 + DY) * H;
    const out = proyectarPorArnes(campos, resultados, [linea('PAGO ACREEDOR', cy, 0.95, 200)], W, H);
    expect(out).not.toBeNull();
    expect(out!.anclas).toBe(3);
    expect(out!.confProyeccion).toBeGreaterThanOrEqual(ARNES_CONF_PROY_MIN);
    expect(out!.rescatados).toBe(1);
    const t4 = resultados[3];
    expect(t4.fuente).toBe('arnes');
    expect(t4.valor).toBe('PAGO ACREEDOR');
    expect(t4.estado).toBe('ok'); // votación 2/3: geometría + patrón/confianza
    expect(t4.banderas).toContain('ancla_inferida');
    expect(t4.banderas).not.toContain('fallback_no_verificado');
    expect(t4.banderas).toContain('ancla_no_encontrada'); // honesto: nunca apareció
  });

  test('con menos de 3 anclas NO toca nada', () => {
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resFallback('t4', ref4),
    ];
    const out = proyectarPorArnes(campos.slice(0, 4), resultados, [], W, H);
    expect(out).toBeNull();
    expect(resultados[2].fuente).toBe('referencia');
    expect(resultados[2].banderas).toContain('fallback_no_verificado');
  });

  test('anclas incoherentes (residual alto) → geometría no fiable, cero adopción', () => {
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, -0.25)), // voto que contradice a los otros dos
      resFallback('t4', ref4),
    ];
    const cy = (0.34 + DY) * H;
    const out = proyectarPorArnes(campos, resultados, [linea('PAGO ACREEDOR', cy, 0.95, 200)], W, H);
    expect(out).not.toBeNull();
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    expect(out!.rescatados).toBe(0);
    expect(resultados[3].fuente).toBe('referencia'); // jamás 'ok' por geometría dudosa
  });

  test('lectura con confianza insuficiente: fuente arnes pero requiere_revision (votación 2/3)', () => {
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFallback('t4', ref4),
    ];
    const cy = (0.34 + DY) * H;
    proyectarPorArnes(campos, resultados, [linea('PAGO ACREEDOR', cy, 0.55, 200)], W, H);
    const t4 = resultados[3];
    expect(t4.fuente).toBe('arnes');
    expect(t4.valor).toBe('PAGO ACREEDOR');
    expect(t4.estado).toBe('requiere_revision');
    expect(t4.banderas).toContain('conf_baja');
  });

  test('lectura que no cumple el patrón → requiere_revision con patron_no_cumple', () => {
    const camposPatron = [
      campoAncla('a1', ref1),
      campoAncla('a2', ref2),
      campoAncla('a3', ref3),
      campoAncla('t4', ref4, { patron: '^\\d+([.,]\\d+)?$' }),
    ];
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFallback('t4', ref4),
    ];
    const cy = (0.34 + DY) * H;
    proyectarPorArnes(camposPatron, resultados, [linea('PAGO ACREEDOR', cy, 0.95, 200)], W, H);
    expect(resultados[3].estado).toBe('requiere_revision');
    expect(resultados[3].banderas).toContain('patron_no_cumple');
  });

  test('dos firmas de zona fija con cajas seal reciben rects DISTINTOS (FASE 5c)', () => {
    const refF: RectNorm = { x: 0.15, y: 0.60, w: 0.3, h: 0.08 };
    // Soporte en la banda de la firma: desde 2026-12-04 §B la tinta exige votos
    // CERCANOS (banda de y y rango x), no solo un buen modelo global.
    const refPie: RectNorm = { x: 0.45, y: 0.55, w: 0.3, h: 0.04 };
    const camposF = [
      campoAncla('a1', ref1),
      campoAncla('a2', ref2),
      campoAncla('a3', ref3),
      campoAncla('ap', refPie),
      { ...campoAncla('f1', refF, { tipo: 'firma', estrategia: 'zona_fija', zona: refF }) },
      { ...campoAncla('f2', refF, { tipo: 'firma', estrategia: 'zona_fija', zona: refF }) },
    ];
    const rF = (id: string) => ({
      ...resFallback(id, refF),
      tipo: 'firma' as const,
      fuente: 'fija' as const,
      banderas: [],
    });
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resOk('ap', traslacion(refPie, DY)),
      rF('f1'),
      rF('f2'),
    ];
    const seal = (x: number, y: number): CajaLayout => ({
      clase: 'seal',
      rect: { x, y, w: 0.18, h: 0.09 },
      conf: 0.9,
    });
    // Centro proyectado de ambas: (0.30, 0.64+0.2=0.84) — sellanos cerca.
    const cajas: CajaLayout[] = [seal(0.05, 0.88), seal(0.45, 0.92)];
    const out = proyectarPorArnes(camposF, resultados, [], W, H, { cajasLayout: cajas });
    expect(out!.rescatados).toBe(2);
    expect(resultados[4].rect).not.toEqual(resultados[5].rect);
    expect(resultados[4].fuente).toBe('arnes');
    expect(resultados[5].fuente).toBe('arnes');
  });
});

// ---------------- canvas mínimo (solo TINTA: medición y recorte) ----------------
// Bun no trae DOM. Se implementa lo justo que consume el arnés del motor:
// drawImage con recorte (muestreo vecino) y getImageData. Sin dependencias.

class ImageDataFalso {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(data: Uint8ClampedArray, width: number, height?: number) {
    this.data = data;
    this.width = width;
    this.height = height ?? data.length / (4 * width);
  }
}

class ContextoFalso {
  imageSmoothingEnabled = true;
  constructor(private readonly host: CanvasFalso) {}

  drawImage(img: CanvasFalso, ...r: number[]): void {
    let sx0 = 0;
    let sy0 = 0;
    let sw = img.width;
    let sh = img.height;
    let dx = 0;
    let dy = 0;
    let dw = sw;
    let dh = sh;
    if (r.length === 5) [dx, dy, dw, dh] = r;
    else if (r.length >= 8) [sx0, sy0, sw, sh, dx, dy, dw, dh] = r;
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return;
    const x0 = Math.max(0, Math.round(dx));
    const x1 = Math.min(this.host.width, Math.round(dx + dw));
    const y0 = Math.max(0, Math.round(dy));
    const y1 = Math.min(this.host.height, Math.round(dy + dh));
    for (let y = y0; y < y1; y++) {
      const vy = sy0 + Math.min(sh - 1, Math.max(0, Math.floor(((y - dy) / dh) * sh)));
      for (let x = x0; x < x1; x++) {
        const vx = sx0 + Math.min(sw - 1, Math.max(0, Math.floor(((x - dx) / dw) * sw)));
        const s = (vy * img.width + vx) * 4;
        const d = (y * this.host.width + x) * 4;
        this.host.pix[d] = img.pix[s];
        this.host.pix[d + 1] = img.pix[s + 1];
        this.host.pix[d + 2] = img.pix[s + 2];
        this.host.pix[d + 3] = img.pix[s + 3];
      }
    }
  }

  getImageData(x: number, y: number, w: number, h: number): ImageDataFalso {
    const out = new Uint8ClampedArray(Math.max(0, w * h * 4));
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const sx = x + i;
        const sy = y + j;
        if (sx < 0 || sy < 0 || sx >= this.host.width || sy >= this.host.height) continue;
        const s = (sy * this.host.width + sx) * 4;
        const d = (j * w + i) * 4;
        out[d] = this.host.pix[s];
        out[d + 1] = this.host.pix[s + 1];
        out[d + 2] = this.host.pix[s + 2];
        out[d + 3] = this.host.pix[s + 3];
      }
    }
    return new ImageDataFalso(out, w, h);
  }

  createImageData(w: number, h: number): ImageDataFalso {
    return new ImageDataFalso(new Uint8ClampedArray(Math.max(0, w * h * 4)), w, h);
  }

  putImageData(img: ImageDataFalso, dx: number, dy: number): void {
    for (let j = 0; j < img.height; j++) {
      for (let i = 0; i < img.width; i++) {
        const x = dx + i;
        const y = dy + j;
        if (x < 0 || y < 0 || x >= this.host.width || y >= this.host.height) continue;
        const s = (j * img.width + i) * 4;
        const d = (y * this.host.width + x) * 4;
        this.host.pix[d] = img.data[s];
        this.host.pix[d + 1] = img.data[s + 1];
        this.host.pix[d + 2] = img.data[s + 2];
        this.host.pix[d + 3] = img.data[s + 3];
      }
    }
  }
}

class CanvasFalso {
  private _w = 0;
  private _h = 0;
  pix: Uint8ClampedArray = new Uint8ClampedArray(0);
  private _ctx: ContextoFalso | null = null;

  get width(): number {
    return this._w;
  }
  set width(v: number) {
    this._w = Math.max(0, Math.trunc(v));
    this.alloc();
  }
  get height(): number {
    return this._h;
  }
  set height(v: number) {
    this._h = Math.max(0, Math.trunc(v));
    this.alloc();
  }
  private alloc(): void {
    const next = new Uint8ClampedArray(this._w * this._h * 4);
    next.set(this.pix.subarray(0, Math.min(this.pix.length, next.length)));
    this.pix = next;
  }
  getContext(tipo: string): ContextoFalso | null {
    if (tipo !== '2d') return null;
    if (!this._ctx) this._ctx = new ContextoFalso(this);
    return this._ctx;
  }
}

const comoCanvas = (c: CanvasFalso): HTMLCanvasElement => c as unknown as HTMLCanvasElement;

const CW = 520;
const CH = 720;

function lienzo(v = 255): CanvasFalso {
  const c = new CanvasFalso();
  c.width = CW;
  c.height = CH;
  for (let i = 0; i < c.pix.length; i += 4) {
    c.pix[i] = v;
    c.pix[i + 1] = v;
    c.pix[i + 2] = v;
    c.pix[i + 3] = 255;
  }
  return c;
}

/** Trazo corto (no es línea larga: sobrevive al filtro de líneas de medirTinta). */
function barra(c: CanvasFalso, x: number, y: number, ancho: number, alto: number, v = 0): void {
  for (let j = y; j < y + alto; j++) {
    for (let i = x; i < x + ancho; i++) {
      if (i < 0 || j < 0 || i >= c.width || j >= c.height) continue;
      const p = (j * c.width + i) * 4;
      c.pix[p] = v;
      c.pix[p + 1] = v;
      c.pix[p + 2] = v;
      c.pix[p + 3] = 255;
    }
  }
}

/** Regla impresa (línea horizontal): lo que `reglasHorizontales` busca y lo que
 *  `binarizeNoLines` descarta de la MEDICIÓN de tinta. FASE 2 (ancla local). */
function regla(c: CanvasFalso, y: number, v = 0, x0 = 0, x1?: number): void {
  for (let j = y; j < y + 2; j++) {
    for (let i = x0; i < (x1 ?? c.width); i++) {
      if (i < 0 || j < 0 || i >= c.width || j >= c.height) continue;
      const p = (j * c.width + i) * 4;
      c.pix[p] = v;
      c.pix[p + 1] = v;
      c.pix[p + 2] = v;
      c.pix[p + 3] = 255;
    }
  }
}

const docOriginal = (globalThis as { document?: unknown }).document;
const imageDataOriginal = (globalThis as { ImageData?: unknown }).ImageData;

beforeAll(() => {
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`arnés de canvas: etiqueta no soportada ${tag}`);
      return new CanvasFalso();
    },
  };
  (globalThis as unknown as { ImageData: unknown }).ImageData = ImageDataFalso;
});

afterAll(() => {
  if (docOriginal === undefined) delete (globalThis as unknown as { document?: unknown }).document;
  else (globalThis as unknown as { document: unknown }).document = docOriginal;
  if (imageDataOriginal === undefined)
    delete (globalThis as unknown as { ImageData?: unknown }).ImageData;
  else (globalThis as unknown as { ImageData: unknown }).ImageData = imageDataOriginal;
});

function resFija(id: string, zona: RectNorm, extra: Partial<ResultadoCampoUniversal> = {}) {
  return {
    id,
    etiqueta: id,
    tipo: 'firma' as const,
    pagina: 1,
    estado: 'no_encontrado' as const,
    valor: false,
    conf: null,
    rect: zona,
    crop: null,
    crop_dims: null,
    fuente: 'fija' as const,
    banderas: [] as string[],
    ...extra,
  };
}

describe('proyectarPorArnes — confianza robusta (FASE 5d)', () => {
  test('5 votos con 1 errático: los inliers (4/5) siguen rescatando el huérfano', () => {
    const ref1: RectNorm = { x: 0.05, y: 0.10, w: 0.4, h: 0.04 };
    const ref2: RectNorm = { x: 0.30, y: 0.24, w: 0.4, h: 0.04 };
    const ref3: RectNorm = { x: 0.05, y: 0.50, w: 0.4, h: 0.04 };
    const ref4: RectNorm = { x: 0.30, y: 0.70, w: 0.4, h: 0.04 };
    const ref5: RectNorm = { x: 0.50, y: 0.30, w: 0.3, h: 0.04 };
    const refT: RectNorm = { x: 0.10, y: 0.40, w: 0.5, h: 0.04 };
    const DY = 0.2;
    const campos = [
      campoAncla('a1', ref1),
      campoAncla('a2', ref2),
      campoAncla('a3', ref3),
      campoAncla('a4', ref4),
      campoAncla('a5', ref5),
      campoAncla('t6', refT),
    ];
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resOk('a4', traslacion(ref4, DY)),
      resOk('a5', traslacion(ref5, -0.3)), // voto errático: NO debe arrastrar
      resFallback('t6', refT),
    ];
    const cy = (0.42 + DY) * H;
    const out = proyectarPorArnes(campos, resultados, [linea('PAGO ACREEDOR', cy, 0.95, 200)], W, H);
    expect(out).not.toBeNull();
    expect(out!.confProyeccion).toBeGreaterThanOrEqual(ARNES_CONF_PROY_MIN);
    expect(out!.rescatados).toBe(1);
    expect(resultados[5].fuente).toBe('arnes');
    expect(resultados[5].estado).toBe('ok');
    expect(resultados[5].banderas).toContain('ancla_inferida');
  });

  test('un voto de LÍNEA completa no cuenta: su centro lo fija el texto, no la geometría', () => {
    // Caso real (prueba.jpg desplazada): 3 anclas coherentes + 1 campo
    // ancla_relacional que='linea' cuyo centro se corre con el ancho del texto.
    // Si ese voto contara, la confianza caería a 3/4 = 0.75 (< 0.8) y el
    // huérfano NO se rescataría aunque la geometría de las anclas sea exacta.
    const ref1: RectNorm = { x: 0.05, y: 0.10, w: 0.4, h: 0.04 };
    const ref2: RectNorm = { x: 0.30, y: 0.24, w: 0.4, h: 0.04 };
    const ref3: RectNorm = { x: 0.05, y: 0.50, w: 0.4, h: 0.04 };
    const refL: RectNorm = { x: 0.30, y: 0.60, w: 0.4, h: 0.04 };
    const refT: RectNorm = { x: 0.10, y: 0.40, w: 0.5, h: 0.04 };
    const DY = 0.2;
    const campoLinea = campoAncla('l1', refL, {
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 },
      relacion: { direccion: 'abajo', que: 'linea', orden: 'mas_cercano' },
    });
    const campos = [
      campoAncla('a1', ref1),
      campoAncla('a2', ref2),
      campoAncla('a3', ref3),
      campoLinea,
      campoAncla('t4', refT),
    ];
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      // Centro desplazado 0.2 EN X: residuo estructural del texto, no del papel.
      resOk('l1', { ...traslacion(refL, DY), x: refL.x - 0.2 }),
      resFallback('t4', refT),
    ];
    const cy = (0.42 + DY) * H;
    const out = proyectarPorArnes(campos, resultados, [linea('PAGO ACREEDOR', cy, 0.95, 200)], W, H);
    expect(out).not.toBeNull();
    // Solo las 3 anclas geométricas votan: confianza plena y rescate.
    expect(out!.anclas).toBe(3);
    expect(out!.confProyeccion).toBe(1);
    expect(out!.rescatados).toBe(1);
    expect(resultados[4].fuente).toBe('arnes');
    expect(resultados[4].estado).toBe('ok');
    expect(resultados[4].banderas).toContain('ancla_inferida');
  });

  test('rescate de texto guiado por patrón (línea a unos px del rect proyectado)', () => {
    const ref1: RectNorm = { x: 0.05, y: 0.10, w: 0.4, h: 0.04 };
    const ref2: RectNorm = { x: 0.30, y: 0.24, w: 0.4, h: 0.04 };
    const ref3: RectNorm = { x: 0.05, y: 0.50, w: 0.4, h: 0.04 };
    const refT: RectNorm = { x: 0.10, y: 0.30, w: 0.10, h: 0.03 };
    const DY = 0.1;
    const campos = [
      campoAncla('a1', ref1),
      campoAncla('a2', ref2),
      campoAncla('a3', ref3),
      campoAncla('t4', refT, { patron: '[A-Z]{2,4}-\\d{4}-\\d{3,5}' }),
    ];
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFallback('t4', refT),
    ];
    // Centro de la palabra a 0.215 (fuera del rect proyectado 0.10-0.20, dentro
    // del margen de rescate 0.22): textoEnRect sola NO la vería.
    const cy = 0.415 * H;
    proyectarPorArnes(campos, resultados, [linea('REC-2026-0157', cy, 0.9, 170)], W, H);
    const t4 = resultados[3];
    expect(t4.fuente).toBe('arnes');
    expect(t4.valor).toBe('REC-2026-0157');
    expect(t4.estado).toBe('ok');
    expect(t4.banderas).toContain('lectura_inferida_patron');
    expect(t4.banderas).toContain('ancla_inferida');
  });
});

describe('proyectarPorArnes — tinta en zona fija desplazada (FASE 5e)', () => {
  const ref1: RectNorm = { x: 0.05, y: 0.10, w: 0.4, h: 0.04 };
  const ref2: RectNorm = { x: 0.30, y: 0.24, w: 0.4, h: 0.04 };
  const ref3: RectNorm = { x: 0.05, y: 0.50, w: 0.4, h: 0.04 };
  const DY = 0.1;
  const zonaFirma: RectNorm = { x: 0.1, y: 0.6, w: 0.2, h: 0.08 };
  const campoFirma = {
    id: 'f1',
    etiqueta: 'Firma',
    pagina: 1,
    tipo: 'firma',
    estrategia: 'zona_fija',
    zona: zonaFirma,
    umbral: 0.02,
    obligatorio: true,
  } as unknown as CampoUniversal;
  // Soporte geométrico EN LA BANDA de la firma (|Δy| ≤ 0.25 y rango x que la
  // cobije): desde 2026-12-04 §B la tinta ya no se reubica con votos lejanos.
  const refPie: RectNorm = { x: 0.45, y: 0.55, w: 0.3, h: 0.04 };
  const campos = [
    campoAncla('a1', ref1),
    campoAncla('a2', ref2),
    campoAncla('a3', ref3),
    campoFirma,
    campoAncla('ap', refPie),
  ];
  const conPie = (resultados: ResultadoCampoUniversal[]): ResultadoCampoUniversal[] => [
    ...resultados,
    resOk('ap', traslacion(refPie, DY)),
  ];

  test('hoja en blanco desplazada: la zona se proyecta, no inventa tinta y queda «falta firma»', () => {
    const resultados = conPie([
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFija('f1', zonaFirma),
    ]);
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(out!.rescatados).toBe(1);
    const f1 = resultados[3];
    expect(f1.fuente).toBe('arnes');
    expect(f1.banderas).toContain('zona_proyectada');
    expect(f1.estado).toBe('firma_pendiente');
    expect(f1.banderas).toContain('firma_ausente');
  });

  test('sin geometría sólida la zona queda DECLARADA pero se señala (medido en fotos reales)', () => {
    // a3 miente: el consenso cae por debajo de ARNES_CONF_PROY_MIN y el arnés no
    // reubica. Así llegó el recibo photographed (confProy 0,70–0,73): la caja NO debe
    // moverse, pero el operador tiene que saber que no la ubicó la geometría.
    const resultados = [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, -0.25)),
      resOk('ap', traslacion(refPie, DY)),
      resFija('f1', { ...zonaFirma }),
    ];
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    expect(out!.rescatados).toBe(0);
    const f1 = resultados[4];
    expect(f1.fuente).toBe('fija');
    expect(f1.rect).toEqual(zonaFirma);
    expect(f1.banderas).toContain('arnes_geometria_insuficiente');
    // Regla 5 del plan: sin modelo no se puede afirmar que la hoja esté cortada.
    expect(f1.banderas).not.toContain('recorte_fuera_de_encuadre');
  });

  test('hoja firmada desplazada: la tinta se RE-MIDE en la zona proyectada', () => {
    const resultados = conPie([
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFija('f1', zonaFirma),
    ]);
    const pagina = lienzo(255);
    // Trazos CORTOS dentro de la zona proyectada (zona + DY): si miden ≥21 px
    // verticales el filtro de líneas de binarizeNoLines los confundiría con
    // una regla impresa y los borraría (k = max(20, w·0.083) sobre el crop).
    const yT = Math.round((zonaFirma.y + DY) * CH) + 14;
    barra(pagina, 64, yT, 6, 14);
    barra(pagina, 82, yT + 6, 6, 14);
    barra(pagina, 100, yT + 2, 6, 14);
    barra(pagina, 118, yT + 8, 6, 14);
    barra(pagina, 136, yT + 3, 6, 14);
    proyectarPorArnes(campos, resultados, [], CW, CH, { canvas: comoCanvas(pagina) });
    const f1 = resultados[3];
    expect(f1.fuente).toBe('arnes');
    expect(f1.banderas).toContain('zona_proyectada');
    expect(f1.estado).toBe('ok');
    expect(f1.firma?.trazos ?? 0).toBeGreaterThanOrEqual(1);
  });

  test('desplazamiento por debajo del mínimo (identidad): no toca la zona fija', () => {
    const resultados = [
      resOk('a1', ref1),
      resOk('a2', ref2),
      resOk('a3', ref3),
      resFija('f1', zonaFirma),
    ];
    const pagina = lienzo(255);
    const yT = Math.round(zonaFirma.y * CH) + 10;
    barra(pagina, 70, yT, 8, 24);
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(pagina),
    });
    expect(out!.rescatados).toBe(0);
    const f1 = resultados[3];
    expect(f1.fuente).toBe('fija');
    expect(f1.banderas).not.toContain('zona_proyectada');
  });

  // Firma anclada a su rótulo («Firma» dentro del recuadro) cuyo ancla no se
  // OCR-eó: el arnés la reubica y la mide SIN la franja del rótulo proyectado.
  const anclaFirma: RectNorm = { x: 0.12, y: 0.66, w: 0.05, h: 0.02 };
  const zonaAnclada: RectNorm = { x: 0.10 - anclaFirma.x, y: 0.60 - anclaFirma.y, w: 0.2, h: 0.1 };
  const campoFirmaAnclada = {
    id: 'fA',
    etiqueta: 'Firma anclada',
    pagina: 1,
    tipo: 'firma',
    estrategia: 'ancla_relativa',
    ancla: { texto: 'Firma', rect: anclaFirma },
    zona: zonaAnclada,
    umbral: 0.02,
    obligatorio: true,
  } as unknown as CampoUniversal;
  const ref4: RectNorm = { x: 0.01, y: 0.63, w: 0.4, h: 0.04 };
  const camposAnclada = [
    campoAncla('a1', ref1),
    campoAncla('a2', ref2),
    campoAncla('a3', ref3),
    campoAncla('a4', ref4),
    campoFirmaAnclada,
  ];
  const baseAnclada = (dy = DY) => [
    resOk('a1', traslacion(ref1, dy)),
    resOk('a2', traslacion(ref2, dy)),
    resOk('a3', traslacion(ref3, dy)),
    resOk('a4', traslacion(ref4, dy)),
    { ...resFallback('fA', { x: 0.1, y: 0.6, w: 0.2, h: 0.1 }), tipo: 'firma' as const },
  ];
  /** Rótulo «Firma» impreso como letras DENTRO del ancla proyectada. */
  const rotuloProyectado = (c: CanvasFalso, dy = DY): void => {
    const x0 = Math.round(anclaFirma.x * CW) + 1;
    const y0 = Math.round((anclaFirma.y + dy) * CH) + 1;
    for (let i = 0; i < 6; i++) for (let y = y0; y < y0 + 11; y++) barra(c, x0 + i * 4, y, 3, 1);
  };

  test('firma anclada huérfana: se proyecta y el rótulo proyectado NO cuenta', () => {
    const resultados = baseAnclada();
    const pagina = lienzo(255);
    rotuloProyectado(pagina);
    proyectarPorArnes(camposAnclada, resultados, [], CW, CH, { canvas: comoCanvas(pagina) });
    const fA = resultados[4];
    expect(fA.fuente).toBe('arnes');
    expect(fA.banderas).toContain('zona_proyectada');
    // El ancla proyectada se reporta (base de la franja descontada).
    expect(fA.ancla_rect).toBeTruthy();
    expect(Math.abs(fA.ancla_rect!.y - (anclaFirma.y + DY))).toBeLessThan(0.01);
    // Sin rúbrica: aunque el recuadro contiene el rótulo, queda «falta firma».
    expect(fA.ratio).toBe(0);
    expect(fA.valor).toBe(false);
    expect(fA.estado).toBe('firma_pendiente');
    expect(fA.banderas).toContain('firma_ausente');
  });

  test('firma anclada huérfana con rúbrica arriba: ok con trazos', () => {
    const resultados = baseAnclada();
    const pagina = lienzo(255);
    rotuloProyectado(pagina);
    const yT = Math.round((0.60 + DY) * CH) + 8;
    for (let i = 0; i < 5; i++) barra(pagina, 64 + i * 18, yT, 6, 14);
    proyectarPorArnes(camposAnclada, resultados, [], CW, CH, { canvas: comoCanvas(pagina) });
    const fA = resultados[4];
    expect(fA.fuente).toBe('arnes');
    expect(fA.banderas).toContain('zona_proyectada');
    expect(fA.estado).toBe('ok');
    expect(fA.firma?.trazos ?? 0).toBeGreaterThanOrEqual(1);
  });

  test('votan los rótulos reales aunque el valor esté en revisión; las firmas no votan', () => {
    const resultados = baseAnclada();
    for (const r of resultados.slice(0, 4)) r.rect = { x: 0.8, y: 0.2, w: 0.1, h: 0.05 };
    resultados[3].estado = 'requiere_revision';
    resultados[3].banderas.push('conf_baja', 'ancla_solo_textual');
    const firmaDetectada = { ...campoFirmaAnclada, id: 'fB' };
    resultados.push({
      ...resOk('fB', { x: 0.7, y: 0.1, w: 0.2, h: 0.1 }),
      tipo: 'firma',
    });
    const pagina = lienzo(255);
    rotuloProyectado(pagina);
    const out = proyectarPorArnes([...camposAnclada, firmaDetectada], resultados, [], CW, CH, {
      canvas: comoCanvas(pagina),
    });
    expect(out!.anclas).toBe(4);
    expect(out!.confProyeccion).toBe(1);
    expect(resultados[4].fuente).toBe('arnes');
    expect(resultados[4].rect!.y).toBeCloseTo(0.6 + DY, 4);
    expect(resultados[4].estado).toBe('firma_pendiente');
  });

  test('referencias duplicadas o de identidad ambigua no inflan el consenso', () => {
    const resultados = baseAnclada();
    const duplicado = { ...camposAnclada[3], id: 'a5' };
    const ambiguo = campoAncla('a6', { x: 0.4, y: 0.4, w: 0.3, h: 0.04 });
    resultados.push({ ...resultados[3], id: 'a5' });
    resultados.push({ ...resOk('a6', ambiguo.zona), banderas: ['desambiguacion_fallida'] });
    const out = proyectarPorArnes([...camposAnclada, duplicado, ambiguo], resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(out!.anclas).toBe(4);
    expect(out!.confProyeccion).toBe(1);
  });

  test('una proyección validada de identidad también reubica y mide la firma', () => {
    const resultados = baseAnclada(0);
    const pagina = lienzo(255);
    rotuloProyectado(pagina, 0);
    const out = proyectarPorArnes(camposAnclada, resultados, [], CW, CH, { canvas: comoCanvas(pagina) });
    expect(out!.rescatados).toBe(1);
    expect(resultados[4].fuente).toBe('arnes');
    expect(resultados[4].ratio).toBe(0);
    expect(resultados[4].estado).toBe('firma_pendiente');
  });

  test('referencias cercanas solo a la izquierda no verifican una firma lejana a la derecha', () => {
    const resultados = baseAnclada();
    const firmaDerecha = {
      ...campoFirmaAnclada,
      id: 'fB',
      ancla: { texto: 'Firma', rect: { ...anclaFirma, x: 0.75 } },
      zona: { ...zonaAnclada, x: -0.02 },
    };
    resultados.push({ ...resFallback('fB', { x: 0.73, y: 0.6, w: 0.2, h: 0.1 }), tipo: 'firma' });
    proyectarPorArnes([...camposAnclada, firmaDerecha], resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(resultados[5].fuente).toBe('referencia');
    expect(resultados[5].estado).toBe('requiere_revision');
    expect(resultados[5].valor).toBeNull();
    expect(resultados[5].banderas).toContain('arnes_geometria_insuficiente');
  });

  test('dos referencias cercanas pero fuera de la columna de firma no bastan', () => {
    const resultados = baseAnclada();
    const ref5 = { x: 0.18, y: 0.60, w: 0.4, h: 0.04 };
    const ref6 = { x: 0.18, y: 0.65, w: 0.4, h: 0.04 };
    const firmaDerecha = {
      ...campoFirmaAnclada,
      id: 'fB',
      ancla: { texto: 'Firma', rect: { ...anclaFirma, x: 0.38 } },
      zona: { ...zonaAnclada, x: -0.02 },
    };
    resultados.push(resOk('a5', traslacion(ref5, DY)), resOk('a6', traslacion(ref6, DY)));
    resultados.push({ ...resFallback('fB', { x: 0.36, y: 0.6, w: 0.2, h: 0.1 }), tipo: 'firma' });
    const campos = [...camposAnclada, campoAncla('a5', ref5), campoAncla('a6', ref6), firmaDerecha];
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, { canvas: comoCanvas(lienzo(255)) });
    expect(out!.confProyeccion).toBe(1);
    expect(resultados[7].fuente).toBe('referencia');
    expect(resultados[7].banderas).toContain('arnes_geometria_insuficiente');
  });

  test('la proyección afín transforma las dimensiones de la caja y del rótulo', () => {
    const resultados = baseAnclada();
    for (let i = 0; i < 4; i++) {
      const a = camposAnclada[i].ancla!.rect!;
      const x = a.x + a.w / 2;
      const y = a.y + a.h / 2;
      resultados[i].ancla_rect = {
        ...a,
        x: 0.95 * x + 0.05 * y + 0.01 - a.w / 2,
        y: -0.02 * x + 1.05 * y + 0.03 - a.h / 2,
      };
    }
    proyectarPorArnes(camposAnclada, resultados, [], CW, CH, { canvas: comoCanvas(lienzo(255)) });
    expect(resultados[4].fuente).toBe('arnes');
    expect(resultados[4].rect!.w).toBeCloseTo(0.195, 4);
    expect(resultados[4].rect!.h).toBeCloseTo(0.109, 4);
    expect(resultados[4].ancla_rect!.w).toBeCloseTo(0.0485, 4);
    expect(resultados[4].ancla_rect!.h).toBeCloseTo(0.022, 4);
  });

  test('una escala afín excesiva mantiene la firma en revisión', () => {
    const resultados = baseAnclada();
    for (let i = 0; i < 4; i++) {
      const a = camposAnclada[i].ancla!.rect!;
      const x = a.x + a.w / 2;
      resultados[i].ancla_rect = { ...a, x: 1.4 * x - a.w / 2 };
    }
    proyectarPorArnes(camposAnclada, resultados, [], CW, CH, { canvas: comoCanvas(lienzo(255)) });
    expect(resultados[4].fuente).toBe('referencia');
    expect(resultados[4].estado).toBe('requiere_revision');
    expect(resultados[4].banderas).toContain('arnes_geometria_insuficiente');
  });

  // ---- par de firmas: el reparto conocido del rótulo hermano ----
  // «Firma» izquierda y «Firma» derecha van impresas a un dx constante. Si el
  // OCR solo leyó la izquierda, la caja derecha se coloca trasladando ESE
  // rótulo real por el reparto del molde (medido en prueba.jpg: la derecha se
  // perdía porque abajo a la derecha no hay ninguna otra palabra de plantilla).
  const anclaFirmaDer: RectNorm = { x: 0.60, y: 0.66, w: 0.05, h: 0.02 };
  const campoFirmaDer = {
    id: 'fB',
    etiqueta: 'Firma derecha',
    pagina: 1,
    tipo: 'firma',
    estrategia: 'ancla_relativa',
    ancla: { texto: 'Firma', rect: anclaFirmaDer },
    zona: zonaAnclada,
    umbral: 0.02,
    obligatorio: true,
  } as unknown as CampoUniversal;
  /** fA con su rótulo LEÍDO en la página desplazada dy; fB sin leer. */
  const baseHermana = (dy = DY, xEncontrada = anclaFirma.x, banderasHna: string[] = []) => [
    resOk('a1', traslacion(ref1, dy)),
    resOk('a2', traslacion(ref2, dy)),
    resOk('a3', traslacion(ref3, dy)),
    resOk('a4', traslacion(ref4, dy)),
    {
      ...resOk('fA', { x: 0.1, y: 0.6 + dy, w: 0.2, h: 0.1 }),
      tipo: 'firma' as const,
      valor: true,
      fuente: 'ancla' as const,
      banderas: banderasHna,
      ancla_rect: { x: xEncontrada, y: anclaFirma.y + dy, w: anclaFirma.w, h: anclaFirma.h },
    },
    { ...resFallback('fB', { x: 0.58, y: 0.6, w: 0.2, h: 0.1 }), tipo: 'firma' as const },
  ];
  /** Rótulo «Firma» derecho impreso como letras en su posición proyectada. */
  const rotuloDer = (c: CanvasFalso, dy = DY): void => {
    const x0 = Math.round(anclaFirmaDer.x * CW) + 1;
    const y0 = Math.round((anclaFirmaDer.y + dy) * CH) + 1;
    for (let i = 0; i < 6; i++) for (let y = y0; y < y0 + 11; y++) barra(c, x0 + i * 4, y, 3, 1);
  };
  const camposHermanos = [...camposAnclada, campoFirmaDer];

  test('hermano detectado: la firma derecha se coloca con el reparto del molde', () => {
    const resultados = baseHermana();
    const pagina = lienzo(255);
    rotuloDer(pagina);
    const yT = Math.round((0.60 + DY) * CH) + 8;
    for (let i = 0; i < 5; i++) barra(pagina, 320 + i * 18, yT, 6, 14);
    proyectarPorArnes(camposHermanos, resultados, [], CW, CH, { canvas: comoCanvas(pagina) });
    const fB = resultados[5];
    expect(fB.fuente).toBe('arnes');
    expect(fB.banderas).toContain('rotulo_hermanado');
    expect(fB.banderas).not.toContain('arnes_geometria_insuficiente');
    expect(fB.ancla_rect!.x).toBeCloseTo(anclaFirmaDer.x, 4);
    expect(fB.ancla_rect!.y).toBeCloseTo(anclaFirmaDer.y + DY, 4);
    expect(fB.rect!.x).toBeCloseTo(0.58, 4);
    expect(fB.rect!.y).toBeCloseTo(0.6 + DY, 4);
    // La rúbrica está en la caja proyectada (no en la posición fija de y 0.60).
    expect(fB.ratio!).toBeGreaterThan(0.02);
    expect(fB.estado).toBe('ok');
    expect(fB.firma?.trazos ?? 0).toBeGreaterThanOrEqual(1);
  });

  test('hermano detectado: el rótulo proyectado de la derecha tampoco cuenta', () => {
    const resultados = baseHermana();
    const pagina = lienzo(255);
    rotuloDer(pagina);
    proyectarPorArnes(camposHermanos, resultados, [], CW, CH, { canvas: comoCanvas(pagina) });
    const fB = resultados[5];
    expect(fB.banderas).toContain('rotulo_hermanado');
    expect(fB.ratio).toBe(0);
    expect(fB.valor).toBe(false);
    expect(fB.estado).toBe('firma_pendiente');
  });

  test('sin hermano fiable (rótulo fuera de la página) la derecha sigue en revisión', () => {
    const resultados = baseHermana(DY, 0.55);
    proyectarPorArnes(camposHermanos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(resultados[5].fuente).toBe('referencia');
    expect(resultados[5].estado).toBe('requiere_revision');
    expect(resultados[5].banderas).toContain('arnes_geometria_insuficiente');
  });

  test('un hermano con rótulo en colisión no presta su geometría', () => {
    const resultados = baseHermana(DY, anclaFirma.x, ['ancla_colision']);
    proyectarPorArnes(camposHermanos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(resultados[5].banderas).not.toContain('rotulo_hermanado');
    expect(resultados[5].fuente).toBe('referencia');
    expect(resultados[5].estado).toBe('requiere_revision');
  });

  // prueba.jpg real: el quad ceñido estira la página (los rótulos medidos
  // quedan a dx 0,46, no al reparto impreso de 0,377). Un traslado puro por
  // plantilla dejaría la caja a media firma; el reparto viaja por la parte
  // lineal del modelo, así que sigue la escala medida.
  test('el reparto del hermano sigue la escala del modelo (encuadre estirado)', () => {
    const resultados = baseHermana(DY, 0.149);
    for (let i = 0; i < 4; i++) {
      const a = camposHermanos[i].ancla!.rect!;
      resultados[i].ancla_rect = { ...a, x: 1.2 * (a.x + a.w / 2) - a.w / 2, y: a.y + DY };
    }
    proyectarPorArnes(camposHermanos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    const fB = resultados[5];
    expect(fB.banderas).toContain('rotulo_hermanado');
    expect(fB.ancla_rect!.x).toBeCloseTo(0.149 + 0.48 * 1.2, 2);
    expect(fB.rect!.x).toBeCloseTo(0.149 + 0.48 * 1.2 - 0.02, 2);
  });
});

// Las fotos del dueño nunca pasan de confProy 0,73 (recibo 03: 0,698; julian: 0,778) aunque el
// modelo se ajuste a <1 % de la página (residuo 0,0048-0,0094). Gobernar solo por consenso dejaba
// §B dormido: la tinta se medía siempre en la zona declarada. Segunda vía: consenso medio +
// ajuste ceñido + votos de sobra.
describe('proyectarPorArnes — puerta de proyección por RESIDUO (H4, 2026-12-05)', () => {
  const DY = 0.1;
  const zonaFirma: RectNorm = { x: 0.1, y: 0.6, w: 0.2, h: 0.08 };
  const campoFirma = {
    id: 'f1', etiqueta: 'Firma', pagina: 1, tipo: 'firma', estrategia: 'zona_fija',
    zona: zonaFirma, umbral: 0.02, obligatorio: true,
  } as unknown as CampoUniversal;
  // q6 sostiene la BANDA de la firma (plan §B: sin soporte local no se reubica).
  const refs: RectNorm[] = [
    { x: 0.05, y: 0.06, w: 0.3, h: 0.04 },
    { x: 0.4, y: 0.14, w: 0.3, h: 0.04 },
    { x: 0.04, y: 0.28, w: 0.3, h: 0.04 },
    { x: 0.42, y: 0.4, w: 0.3, h: 0.04 },
    { x: 0.06, y: 0.56, w: 0.3, h: 0.04 },
    { x: 0.44, y: 0.7, w: 0.3, h: 0.04 },
  ];
  // Dos anclas que mienten: bajan el consenso por debajo de ARNES_CONF_PROY_MIN sin ensuciar el
  // ajuste (quedan fuera del modelo, no lo deforman).
  const MIENTEN: Array<[RectNorm, number]> = [
    [{ x: 0.08, y: 0.34, w: 0.3, h: 0.04 }, 0.32],
    [{ x: 0.5, y: 0.5, w: 0.3, h: 0.04 }, -0.2],
  ];
  const campos = [
    ...refs.map((r, i) => campoAncla(`q${i + 1}`, r)),
    ...MIENTEN.map(([r], i) => campoAncla(`m${i + 1}`, r)),
    campoFirma,
  ];
  const idxFirma = campos.length - 1;
  const votos = (): ResultadoCampoUniversal[] => [
    ...refs.map((r, i) => resOk(`q${i + 1}`, traslacion(r, DY))),
    ...MIENTEN.map(([r, d], i) => resOk(`m${i + 1}`, traslacion(r, DY + d))),
    resFija('f1', zonaFirma),
  ];

  test('consenso 0,75 (< 0,80) con residuo ceñido y ≥5 votos: la tinta SÍ se reubica', () => {
    const resultados = votos();
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    expect(out!.confProyeccion).toBeGreaterThanOrEqual(ARNES_CONF_PROY_SOPORTE);
    expect(out!.residuo ?? 1).toBeLessThanOrEqual(ARNES_RESIDUO_MAX);
    const f1 = resultados[idxFirma];
    expect(f1.fuente).toBe('arnes');
    expect(f1.banderas).toContain('zona_proyectada');
    expect(f1.banderas).not.toContain('arnes_geometria_insuficiente');
    expect(f1.rect!.y).toBeCloseTo(zonaFirma.y + DY, 2);
    expect(f1.rect!.y).not.toBe(zonaFirma.y);
  });

  test('el mismo consenso sin votos suficientes (4 < ARNES_VOTOS_SOPORTE) sigue dormido', () => {
    // El piso de votos es lo que separa «pocas anclas casadas pero coherentes» de «modelo flojo»:
    // con 4 votos ceñidos no se mueve la caja, y el operador lo ve como bandera, no como firma.
    const pocos = [
      campoAncla('q1', refs[0]), campoAncla('q5', refs[4]), campoAncla('q6', refs[5]),
      campoAncla('m1', MIENTEN[0][0]), campoFirma,
    ];
    const resultados = [
      resOk('q1', traslacion(refs[0], DY)),
      resOk('q5', traslacion(refs[4], DY)),
      resOk('q6', traslacion(refs[5], DY)),
      resOk('m1', traslacion(MIENTEN[0][0], DY + MIENTEN[0][1])),
      resFija('f1', zonaFirma),
    ];
    const out = proyectarPorArnes(pocos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    const f1 = resultados[4];
    expect(f1.fuente).toBe('fija');
    expect(f1.rect).toEqual(zonaFirma);
    expect(f1.banderas).toContain('arnes_geometria_insuficiente');
    expect(f1.banderas).not.toContain('zona_proyectada');
  });
});

describe('proyectarPorArnes — votos de la hoja de referencia (2026-11-30)', () => {
  // El molde de la derecha es el caso medido en prueba.jpg: sus anclas están
  // TODAS en la columna izquierda (x ≈ 0,15) y proyectar su firma era extrapolar
  // ~50 px. Los votos de la referencia (palabras MEDIDAS del OCR guardado de la
  // hoja de referencia, emparejadas con las de la foto) aportan soporte donde el
  // molde no tiene nada — y el soporte local decide si se pinta la caja.
  const ref1: RectNorm = { x: 0.05, y: 0.10, w: 0.3, h: 0.04 };
  const ref2: RectNorm = { x: 0.05, y: 0.30, w: 0.3, h: 0.04 };
  const ref3: RectNorm = { x: 0.05, y: 0.50, w: 0.3, h: 0.04 };
  const DY = 0.1;
  const anclaDer: RectNorm = { x: 0.70, y: 0.66, w: 0.05, h: 0.02 };
  const campoDer = {
    id: 'fB',
    etiqueta: 'Firma derecha',
    pagina: 1,
    tipo: 'firma',
    estrategia: 'ancla_relativa',
    ancla: { texto: 'Firma', rect: anclaDer },
    zona: { x: -0.02, y: -0.06, w: 0.2, h: 0.1 },
    umbral: 0.02,
    obligatorio: true,
  } as unknown as CampoUniversal;
  const camposDer = [
    campoAncla('a1', ref1),
    campoAncla('a2', ref2),
    campoAncla('a3', ref3),
    campoDer,
  ];
  const baseDer = () => [
    resOk('a1', traslacion(ref1, DY)),
    resOk('a2', traslacion(ref2, DY)),
    resOk('a3', traslacion(ref3, DY)),
    { ...resFallback('fB', { x: 0.68, y: 0.60, w: 0.2, h: 0.1 }), tipo: 'firma' as const },
  ];
  /** Línea OCR de UNA palabra centrada en (cx, cy) normalizadas. */
  const pal = (texto: string, cx: number, cy: number): LineaOcr => {
    const bbox: [number, number, number, number] = [
      (cx - 0.03) * CW,
      (cy - 0.012) * CH,
      (cx + 0.03) * CW,
      (cy + 0.012) * CH,
    ];
    return { texto, bbox, palabras: [{ texto, conf: 0.95, bbox }] };
  };

  test('el texto de la referencia da soporte a la firma derecha y la reubica', () => {
    const resultados = baseDer();
    const ref: VotoReferencia[] = [
      { texto: 'CONCEPTO', x: 0.30, y: 0.67, senalada: true },
      { texto: 'IMPORTE', x: 0.55, y: 0.67 },
      { texto: 'AUTORIZADO', x: 0.85, y: 0.70 },
    ];
    const lineas = [
      pal('concepto', 0.30, 0.77),
      pal('Importe', 0.55, 0.77),
      pal('AUTORIZADO', 0.85, 0.80),
    ];
    const out = proyectarPorArnes(camposDer, resultados, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref,
    });
    expect(out!.anclas).toBe(6);
    expect(out!.votosRef).toBe(3);
    // Las 3 anclas pesan 2 (6) y los votos de referencia 2+1+1 (4) → 10.
    expect(out!.pesoTot).toBe(10);
    expect(out!.pesoIn).toBe(10);
    expect(out!.confProyeccion).toBe(1);
    expect(out!.residuo ?? 1).toBeLessThan(0.005);
    expect(out!.rescatados).toBe(1);
    const fB = resultados[3];
    expect(fB.fuente).toBe('arnes');
    expect(fB.rect!.x).toBeCloseTo(0.68, 4);
    expect(fB.rect!.y).toBeCloseTo(0.70, 4);
    expect(fB.ancla_rect!.y).toBeCloseTo(0.76, 4);
  });

  test('Fase 1: los votos que VIAJAN en el molde son los que reubican la firma', () => {
    // El puente completo, sin DOM ni red: JSON del contrato → `votosRefPorPaginaDe`
    // → `opts.refPaginas` → arnés. Medido el 2026-12-05, en Tamiz esta cadena daba
    // `votosRef: 0` porque nadie armaba `refPaginas`; aquí se fija que sí puede dar 3.
    const molde = {
      geometriaRef: [
        {
          pagina: 1,
          votos: [
            { texto: 'CONCEPTO', x: 0.3, y: 0.67, senalada: true },
            { texto: 'IMPORTE', x: 0.55, y: 0.67 },
            { texto: 'AUTORIZADO', x: 0.85, y: 0.7 },
          ],
        },
      ],
    } as unknown as MoldeUniversal;
    const ref = votosRefPorPaginaDe(molde)?.[0] ?? [];
    expect(ref.length).toBe(3);

    const resultados = baseDer();
    const lineas = [pal('concepto', 0.3, 0.77), pal('Importe', 0.55, 0.77), pal('AUTORIZADO', 0.85, 0.8)];
    const out = proyectarPorArnes(camposDer, resultados, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref,
    });
    expect(out!.votosRef).toBe(3);
    expect(out!.rescatados).toBe(1);
    expect(resultados[3].fuente).toBe('arnes');
    expect(resultados[3].rect!.y).toBeCloseTo(0.7, 4);
  });

  test('sin votos en la banda de la firma, la caja NO se pinta sobre la plantilla', () => {
    const resultados = baseDer();
    const ref: VotoReferencia[] = [
      { texto: 'CONCEPTO', x: 0.30, y: 0.67 },
      { texto: 'IMPORTE', x: 0.25, y: 0.68 },
    ];
    const lineas = [pal('concepto', 0.30, 0.77), pal('importe', 0.25, 0.78)];
    const out = proyectarPorArnes(camposDer, resultados, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref,
    });
    // Geometría global impecable (conf 1) y, aun así, rechazo: el soporte de la
    // franja inferior está todo a la izquierda del centro proyectado (0,78).
    expect(out!.votosRef).toBe(2);
    expect(out!.confProyeccion).toBe(1);
    expect(out!.rescatados).toBe(0);
    const fB = resultados[3];
    expect(fB.fuente).toBe('referencia');
    expect(fB.banderas).toContain('arnes_geometria_insuficiente');
    expect(fB.rect).toEqual({ x: 0.68, y: 0.60, w: 0.2, h: 0.1 });
  });

  test('cortas, numéricas y repetidas no votan; el resto sí', () => {
    const resultados = baseDer();
    const ref: VotoReferencia[] = [
      { texto: 'DE', x: 0.40, y: 0.50 },
      { texto: '2026', x: 0.50, y: 0.50 },
      { texto: 'TOTAL', x: 0.60, y: 0.55 },
      { texto: 'RECIBI', x: 0.20, y: 0.90 },
    ];
    const lineas = [
      pal('de', 0.40, 0.60),
      pal('2026', 0.50, 0.60),
      pal('TOTAL', 0.60, 0.65),
      pal('TOTAL', 0.10, 0.95),
      pal('recibí', 0.20, 0.98),
    ];
    const out = proyectarPorArnes(camposDer, resultados, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref,
    });
    expect(out!.votosRef).toBe(1);
    expect(out!.anclas).toBe(4);
  });

  test('una palabra señalada que miente pesa el doble y tumba el modelo', () => {
    const ref4: RectNorm = { x: 0.40, y: 0.60, w: 0.3, h: 0.04 };
    const campos = [...camposDer.slice(0, 3), campoAncla('t4', ref4)];
    const base = () => [
      resOk('a1', traslacion(ref1, DY)),
      resOk('a2', traslacion(ref2, DY)),
      resOk('a3', traslacion(ref3, DY)),
      resFallback('t4', ref4),
    ];
    // FOLIO cuadra con la traslación; RECIBI no (0,2 de y en contra).
    const lineas = [pal('FOLIO', 0.45, 0.72), pal('recibi', 0.20, 0.70)];
    const mentira = { texto: 'RECIBI', x: 0.20, y: 0.90 };
    const fuertes = base();
    const outFuerte = proyectarPorArnes(campos, fuertes, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref: [{ ...mentira, senalada: true }, { texto: 'FOLIO', x: 0.45, y: 0.62 }],
    });
    // 3 anclas (2) + RECIBI señalada (2) + FOLIO (1) = 9; sostienen 7.
    expect(outFuerte!.pesoTot).toBe(9);
    expect(outFuerte!.pesoIn).toBe(7);
    expect(outFuerte!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    expect(outFuerte!.rescatados).toBe(0);

    const debiles = base();
    const outDebil = proyectarPorArnes(campos, debiles, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref: [mentira, { texto: 'FOLIO', x: 0.45, y: 0.62 }],
    });
    expect(outDebil!.pesoTot).toBe(8);
    expect(outDebil!.pesoIn).toBe(7);
    expect(outDebil!.confProyeccion).toBeGreaterThanOrEqual(ARNES_CONF_PROY_MIN);
    expect(outDebil!.rescatados).toBe(1);
    expect(debiles[3].fuente).toBe('arnes');
  });

  test('sin `ref` el arnés se comporta EXACTAMENTE como antes', () => {
    const sinRef = baseDer();
    const conRefVacia = baseDer();
    const lineas = [pal('concepto', 0.30, 0.77)];
    const a = proyectarPorArnes(camposDer, sinRef, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    const b = proyectarPorArnes(camposDer, conRefVacia, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      ref: [],
    });
    expect(JSON.stringify(sinRef)).toBe(JSON.stringify(conRefVacia));
    expect(b).toEqual(a);
    expect(b!.votosRef).toBe(0);
  });

  test('votosDesdeOcrRef: centros normalizados, señaladas por id y líneas excluidas', () => {
    const lineas = [
      pal('CONCEPTO', 0.30, 0.67),
      pal('IMPORTE', 0.55, 0.67),
      pal('AGUA', 0.50, 0.50),
    ];
    const votos = votosDesdeOcrRef({
      lineas,
      dims: { w: CW, h: CH },
      señaladas: [
        { id: '0:0', texto: 'CONCEPTO' },
        // id de control: la palabra de esa posición ya no es esa → no señala.
        { id: '1:0', texto: 'OTRA COSA' },
      ],
      excluidas: [2],
    });
    expect(votos.map((v) => v.texto)).toEqual(['CONCEPTO', 'IMPORTE']);
    expect(votos[0].senalada).toBe(true);
    expect(votos[1].senalada).toBe(false);
    expect(votos[0].x).toBeCloseTo(0.30, 4);
    expect(votos[0].y).toBeCloseTo(0.67, 4);
  });
});

describe('plan 2026-12-04 §A/§B/§C — la tinta se guía por la geometría del documento', () => {
  /** Línea OCR de una palabra centrada en (cx, cy) normalizadas. */
  const pal = (texto: string, cx: number, cy: number): LineaOcr => {
    const bbox: [number, number, number, number] = [
      (cx - 0.03) * CW,
      (cy - 0.012) * CH,
      (cx + 0.03) * CW,
      (cy + 0.012) * CH,
    ];
    return { texto, bbox, palabras: [{ texto, conf: 0.95, bbox }] };
  };

  /** Tinta de firma: 5 trazos en la mitad inferior de la caja, con altura
   *  PROPORCIONAL a ella (mismo papel, misma tinta). Si la caja no escala con la
   *  hoja, la misma firma cambia de densidad medida: el incidente del dueño. */
  const firmar = (c: CanvasFalso, r: RectNorm): void => {
    const alto = Math.max(4, Math.round(r.h * CH * 0.24));
    for (let i = 0; i < 5; i++) {
      barra(
        c,
        Math.round((r.x + r.w * (0.12 + i * 0.17)) * CW),
        Math.round((r.y + r.h * 0.55) * CH),
        6,
        alto,
      );
    }
  };

  // x diverso entre votos: sin él los centros son colineales y no hay afín.
  const r1: RectNorm = { x: 0.05, y: 0.10, w: 0.3, h: 0.04 };
  const r2: RectNorm = { x: 0.30, y: 0.24, w: 0.3, h: 0.04 };
  const r3: RectNorm = { x: 0.02, y: 0.45, w: 0.3, h: 0.04 };
  const r4: RectNorm = { x: 0.28, y: 0.52, w: 0.3, h: 0.04 };
  const zonaFirma: RectNorm = { x: 0.10, y: 0.55, w: 0.20, h: 0.08 };
  const campoFirma = {
    id: 'f1', etiqueta: 'Firma', pagina: 1, tipo: 'firma', estrategia: 'zona_fija',
    zona: zonaFirma, umbral: 0.02, obligatorio: true,
  } as unknown as CampoUniversal;
  const campos = [
    campoAncla('a1', r1), campoAncla('a2', r2), campoAncla('a3', r3), campoAncla('a4', r4), campoFirma,
  ];

  // Hoja cortada por el pie: el quad normaliza lo poco que hay, así que el documento
  // se ESTIRA en y (ey ≈ 1,33). El voto de un campo va de (ref.y − 0,03) a
  // (K·ref.y − 0,03) ⇒ afín con ey = K y traslación 0,03·(K−1).
  const K = 1.33;
  const T = 0.03 * (K - 1);
  const esc = (r: RectNorm): RectNorm => ({ x: r.x, y: r.y * K, w: r.w, h: r.h * K });
  const cajaEstirada: RectNorm = { x: zonaFirma.x, y: zonaFirma.y * K + T, w: zonaFirma.w, h: zonaFirma.h * K };

  test('§B ey 1,33: la caja proyectada conserva las unidades del documento', () => {
    const resultados = [
      resOk('a1', esc(r1)), resOk('a2', esc(r2)), resOk('a3', esc(r3)), resOk('a4', esc(r4)),
      resFija('f1', zonaFirma),
    ];
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: true,
    });
    expect(out!.escala!.ey).toBeGreaterThan(1.2);
    const f1 = resultados[4];
    expect(f1.fuente).toBe('arnes');
    expect(f1.banderas).toContain('zona_proyectada');
    // Tamaño: crece con el estiramiento (0,08 → ≈0,106). Quedarse en el alto de
    // plantilla es lo que diluía/inflaba la tinta del incidente.
    expect(f1.rect!.h).toBeCloseTo(cajaEstirada.h, 2);
    expect(f1.rect!.w).toBeCloseTo(cajaEstirada.w, 3);
    // Posición: baja con el resto del papel, no se queda en y = 0,55.
    expect(f1.rect!.y).toBeCloseTo(cajaEstirada.y, 2);
    expect(f1.rect!.y + f1.rect!.h).toBeLessThan(1);
  });

  test('§B: la misma firma rinde el mismo ratio cortada o completa (no se diluye)', () => {
    // A: hoja completa (traslación pequeña, ey = 1 → el arnés mide en la caja de
    //    documento). B: el MISMO papel con el pie fuera del cuadro (ey = 1,33 → caja
    //    proyectada). La misma tinta repartida igual: la densidad no puede cambiar.
    const dyA = 0.05;
    const a = [
      resOk('a1', traslacion(r1, dyA)), resOk('a2', traslacion(r2, dyA)),
      resOk('a3', traslacion(r3, dyA)), resOk('a4', traslacion(r4, dyA)),
      resFija('f1', zonaFirma),
    ];
    const cajaA: RectNorm = { ...zonaFirma, y: zonaFirma.y + dyA };
    const lienzoA = lienzo(255);
    firmar(lienzoA, cajaA);
    proyectarPorArnes(campos, a, [], CW, CH, { canvas: comoCanvas(lienzoA) });
    expect(a[4].estado).toBe('ok');

    const b = [
      resOk('a1', esc(r1)), resOk('a2', esc(r2)), resOk('a3', esc(r3)), resOk('a4', esc(r4)),
      resFija('f1', zonaFirma),
    ];
    const lienzoB = lienzo(255);
    firmar(lienzoB, cajaEstirada);
    proyectarPorArnes(campos, b, [], CW, CH, { canvas: comoCanvas(lienzoB), recorte: true });
    expect(b[4].estado).toBe('ok');
    expect(b[4].rect!.h).toBeGreaterThan(a[4].rect!.h);
    expect(Math.abs((b[4].ratio ?? 0) - (a[4].ratio ?? 1))).toBeLessThan(0.02);
  });

  // ── §C: la caja no cabe en el encuadre ─────────────────────────────────────
  const DY = 0.28;
  const zonaPie: RectNorm = { x: 0.10, y: 0.68, w: 0.20, h: 0.10 };
  const campoPie = {
    id: 'f1', etiqueta: 'Firma del recibí', pagina: 1, tipo: 'firma', estrategia: 'zona_fija',
    zona: zonaPie, umbral: 0.02, obligatorio: true,
  } as unknown as CampoUniversal;
  const r5: RectNorm = { x: 0.02, y: 0.60, w: 0.3, h: 0.04 };
  const camposPie = [
    campoAncla('a1', r1), campoAncla('a2', r2), campoAncla('ap', r4), campoAncla('a5', r5), campoPie,
  ];

  test('§C caja fuera del encuadre → recorte_fuera_de_encuadre, jamás «falta firma»', () => {
    const resultados = [
      resOk('a1', traslacion(r1, DY)), resOk('a2', traslacion(r2, DY)),
      resOk('ap', traslacion(r4, DY)), resOk('a5', traslacion(r5, DY)),
      resFija('f1', zonaPie, { estado: 'firma_pendiente', banderas: ['firma_ausente'] }),
    ] as ResultadoCampoUniversal[];
    const out = proyectarPorArnes(camposPie, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    const f1 = resultados[4];
    expect(f1.banderas).toContain('recorte_fuera_de_encuadre');
    // Un canto fuera no es una firma en blanco: se retira la afirmación de ausencia y
    // la medida de la pasada previa (era de OTRA caja).
    expect(f1.banderas).not.toContain('firma_ausente');
    expect(f1.banderas).not.toContain('zona_proyectada');
    expect(f1.estado).toBe('requiere_revision');
    expect(f1.valor).toBeNull();
    expect(f1.ratio).toBeNull();
    expect(out!.rescatados).toBe(0);
    // Y nombra el lado que falta, derivado del modelo (el pie se salió del cuadro).
    expect(out!.fuera).toEqual(['inferior']);
  });

  test('§C sin soporte en SU banda: caja intacta, bandera geométrica y CERO rechazo por corte', () => {
    // La misma firma asoma fuera del cuadro, pero los votos están todos en la
    // cabecera: el modelo no la sostiene y no se puede afirmar que el papel esté
    // cortado (regla 5) — quedaría en revisión, no en rechazo.
    const r6: RectNorm = { x: 0.55, y: 0.18, w: 0.3, h: 0.04 };
    const camposCabecera = [
      campoAncla('a1', r1), campoAncla('a2', r2), campoAncla('a6', r6), campoPie,
    ];
    const resultados = [
      resOk('a1', traslacion(r1, DY)), resOk('a2', traslacion(r2, DY)), resOk('a6', traslacion(r6, DY)),
      resFija('f1', zonaPie, { estado: 'firma_pendiente', banderas: ['firma_ausente'] }),
    ] as ResultadoCampoUniversal[];
    const out = proyectarPorArnes(camposCabecera, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    const f1 = resultados[3];
    expect(f1.banderas).toContain('arnes_geometria_insuficiente');
    expect(f1.banderas).not.toContain('recorte_fuera_de_encuadre');
    expect(f1.rect).toEqual(zonaPie);
    expect(f1.fuente).toBe('fija');
    expect(out!.fuera).toBeUndefined();
  });

  // ── §A: los rótulos de identificación sostienen la geometría ───────────────
  test('§A anclas de identificación votan y reubican las DOS firmas sin anclas de campo', () => {
    const identificacion = {
      pagina: 1,
      minimo: 2,
      anclas: [
        { texto: 'CABECERA', rect: { x: 0.05, y: 0.08, w: 0.2, h: 0.03 } },
        { texto: 'CONCEPTO', rect: { x: 0.30, y: 0.20, w: 0.2, h: 0.03 } },
        { texto: 'IMPORTE', rect: { x: 0.55, y: 0.35, w: 0.2, h: 0.03 } },
        { texto: 'FECHA', rect: { x: 0.02, y: 0.45, w: 0.2, h: 0.03 } },
        { texto: 'AUTORIZADO', rect: { x: 0.80, y: 0.50, w: 0.2, h: 0.03 } },
      ],
    };
    // Ningún ancla de campo: el molde tiene solo las dos firmas del pie (así llegó el
    // recibo real — los rótulos del tercio inferior no eran campo de ningún dato).
    const camposFirmas = [
      { id: 'fI', etiqueta: 'Firma izquierda', pagina: 1, tipo: 'firma', estrategia: 'zona_fija', zona: { x: 0.08, y: 0.62, w: 0.2, h: 0.08 }, umbral: 0.02, obligatorio: true },
      { id: 'fD', etiqueta: 'Firma derecha', pagina: 1, tipo: 'firma', estrategia: 'zona_fija', zona: { x: 0.66, y: 0.62, w: 0.2, h: 0.08 }, umbral: 0.02, obligatorio: true },
    ] as unknown as CampoUniversal[];
    const resultados = [
      resFija('fI', { x: 0.08, y: 0.62, w: 0.2, h: 0.08 }),
      resFija('fD', { x: 0.66, y: 0.62, w: 0.2, h: 0.08 }),
    ] as ResultadoCampoUniversal[];
    const dy = 0.1;
    const lineas = [
      pal('CABECERA', 0.15, 0.095 + dy),
      pal('CONCEPTO', 0.40, 0.215 + dy),
      pal('IMPORTE', 0.65, 0.365 + dy),
      pal('FECHA', 0.12, 0.465 + dy),
      pal('AUTORIZADO', 0.90, 0.515 + dy),
    ];
    const out = proyectarPorArnes(camposFirmas, resultados, lineas, CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      identificacion,
    });
    expect(out!.votosIden).toBe(5);
    expect(out!.rescatados).toBe(2);
    for (const id of ['fI', 'fD']) {
      const f = resultados.find((r) => r.id === id)!;
      expect(f.fuente).toBe('arnes');
      expect(f.banderas).toContain('zona_proyectada');
      expect(f.rect!.y).toBeCloseTo(0.62 + dy, 2);
    }
  });
  test('un sello de layout no manda sobre la raya impresa del propio campo', () => {
    const resultados = [
      resOk('a1', r1), resOk('a2', r2), resOk('a3', r3), resOk('a4', r4),
      resFija('f1', zonaFirma),
    ];
    const pagina = lienzo(255);
    const yRegla = Math.round(0.68 * CH); // canto declarado 0,63 → delta 0,05
    regla(pagina, yRegla, 0, 0, CW);
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(pagina),
      cajasLayout: [
        { rect: { x: 0.08, y: 0.62, w: 0.3, h: 0.06 }, area: 0.03, aspect: 5, solidez: 0.5, relleno: 0.1, clase: 'seal' },
      ],
    });
    const f1 = resultados[4];
    expect(f1.banderas).toContain('recorte_guiado_por_regla');
    expect(out!.fuera).toBeUndefined();
    expect(Math.abs(f1.rect!.y + f1.rect!.h - 0.68)).toBeLessThan(0.006);
  });
});

describe('ajustarAfin — pesos del arnés', () => {
  // El mismo afín exacto, con y sin pesos: todos a 1 NO puede cambiar el
  // resultado (los tests históricos del arnés pasan sin `ref`, con peso 1).
  const SRC: { x: number; y: number }[] = [
    { x: 0.1, y: 0.1 },
    { x: 0.5, y: 0.15 },
    { x: 0.2, y: 0.6 },
    { x: 0.7, y: 0.7 },
  ];
  const afines = (p: { x: number; y: number }) => ({
    x: 0.95 * p.x + 0.05 * p.y + 0.01,
    y: -0.02 * p.x + 1.05 * p.y + 0.03,
  });
  const DST = SRC.map(afines);

  test('pesos todos a 1 = sin pesos', () => {
    const sin = ajustarAfin(SRC, DST);
    const unos = ajustarAfin(SRC, DST, [1, 1, 1, 1]);
    expect(sin && unos?.every((v, i) => Math.abs(v - sin[i]) < 1e-9)).toBe(true);
  });

  test('peso 0 saca el voto del ajuste', () => {
    const malo = { x: 0.3, y: 0.9 };
    const src = [...SRC, malo];
    const dst = [...DST, { x: 0.8, y: 0.1 }];
    const con = ajustarAfin(src, dst, [1, 1, 1, 1, 0]);
    const sin = ajustarAfin(SRC, DST);
    expect(con && sin?.every((v, i) => Math.abs(v - sin[i]) < 1e-9)).toBe(true);
  });

  test('sin votos de peso positivo no hay modelo (null, no NaN)', () => {
    expect(ajustarAfin(SRC, DST, [0, 0, 0, 0])).toBeNull();
  });
});

describe('letrasANumero / repararNumeroAmbiguo (FASE 6b)', () => {
  test('conversión español', () => {
    expect(letrasANumero('ciento cincuenta mil')).toBe(150000);
    expect(letrasANumero('ciento cincuenta mil pesos')).toBe(150000);
    expect(letrasANumero('dos mil cuatrocientos ochenta')).toBe(2480);
    expect(letrasANumero('veinticinco')).toBe(25);
    expect(letrasANumero('un millón doscientos mil')).toBe(1200000);
    expect(letrasANumero('trescientos sesenta y cinco')).toBe(365);
    expect(letrasANumero('dos mil con cincuenta')).toBe(2000.5);
  });
  test('null cuando no es número completo — nunca inventa', () => {
    expect(letrasANumero('')).toBeNull();
    expect(letrasANumero('lo')).toBeNull();
    expect(letrasANumero('ciento cinco manzanas')).toBeNull();
    expect(letrasANumero('150000')).toBeNull();
  });
  test('reparación unívoca de glifos ambiguos', () => {
    const r = repararNumeroAmbiguo('15O.000');
    expect(r).not.toBeNull();
    expect(r!.texto).toBe('150.000');
    expect(r!.valor).toBe(150000);
    expect(repararNumeroAmbiguo('2.480,50')).toBeNull(); // ya limpio
    expect(repararNumeroAmbiguo('15X.000')).toBeNull();  // X sin dígito unívoco
    expect(repararNumeroAmbiguo('DEPAGO')).toBeNull();
  });
});

describe('cruce número↔letras en validaciones (FASE 6b)', () => {
  const moldeConCruce = (): MoldeUniversal =>
    ({
      version: '3.2.0',
      tipo_documento: 'recibo',
      campos: [
        campoAncla('importe', { x: 0.1, y: 0.3, w: 0.3, h: 0.04 }),
        campoAncla('importe_texto', { x: 0.1, y: 0.36, w: 0.6, h: 0.04 }),
      ],
      validaciones: [
        { id: 'c1', regla: 'igualdad', expresion: 'importe == importe_texto' },
      ],
    }) as unknown as MoldeUniversal;

  test('importe ambiguo reparado Y validado por las letras → ok con bandera', () => {
    const molde = moldeConCruce();
    const porId = new Map<string, ResultadoCampoUniversal>([
      ['importe', {
        id: 'importe', etiqueta: 'importe', tipo: 'texto', pagina: 1,
        estado: 'requiere_revision', valor: '15O.000', conf: 0.9, rect: null,
        crop: null, crop_dims: null, fuente: 'ancla',
        banderas: ['patron_no_cumple'],
      }],
      ['importe_texto', {
        id: 'importe_texto', etiqueta: 'importe texto', tipo: 'texto', pagina: 1,
        estado: 'ok', valor: 'ciento cincuenta mil pesos', conf: 0.95, rect: null,
        crop: null, crop_dims: null, fuente: 'ancla', banderas: [],
      }],
    ]);
    const res = evaluarValidaciones(molde, porId);
    expect(res).toHaveLength(1);
    expect(res[0].ok).toBe(true);
    const imp = porId.get('importe')!;
    expect(imp.valor).toBe('150.000');
    expect(imp.estado).toBe('ok');
    expect(imp.banderas).toContain('auto_reparado_numero');
    expect(imp.banderas).not.toContain('patron_no_cumple');
  });

  test('sin cruce verificable NO se repara (prohibido inventar)', () => {
    const molde = moldeConCruce();
    const porId = new Map<string, ResultadoCampoUniversal>([
      ['importe', {
        id: 'importe', etiqueta: 'importe', tipo: 'texto', pagina: 1,
        estado: 'requiere_revision', valor: '15O.000', conf: 0.9, rect: null,
        crop: null, crop_dims: null, fuente: 'ancla', banderas: [],
      }],
      ['importe_texto', {
        id: 'importe_texto', etiqueta: 'importe texto', tipo: 'texto', pagina: 1,
        estado: 'ok', valor: 'doscientos mil pesos', conf: 0.95, rect: null,
        crop: null, crop_dims: null, fuente: 'ancla', banderas: [],
      }],
    ]);
    const res = evaluarValidaciones(molde, porId);
    expect(res[0].ok).toBeNull(); // no evaluable: 15O.000 sigue sin parsear
    expect(porId.get('importe')!.valor).toBe('15O.000'); // intacto
    expect(porId.get('importe')!.banderas).not.toContain('auto_reparado_numero');
  });
});

describe('rectTintaEfectivo — firma anclada a su rótulo (FASE 5f)', () => {
  const rect: RectNorm = { x: 0.10, y: 0.50, w: 0.40, h: 0.10 };

  test('rótulo en la mitad inferior: se mide solo la franja de arriba', () => {
    const ancla: RectNorm = { x: 0.20, y: 0.58, w: 0.05, h: 0.01 };
    const eff = rectTintaEfectivo(rect, ancla)!;
    expect(eff.x).toBe(rect.x);
    expect(eff.w).toBe(rect.w);
    expect(eff.y).toBe(rect.y);
    expect(eff.h).toBeGreaterThan(0.06);
    expect(eff.h).toBeLessThan(0.08);
    // La franja del rótulo queda FUERA de lo medido.
    expect(eff.y + eff.h).toBeLessThanOrEqual(ancla.y);
  });

  test('rótulo en la mitad superior: se mide solo la franja de abajo', () => {
    const ancla: RectNorm = { x: 0.20, y: 0.505, w: 0.05, h: 0.01 };
    const eff = rectTintaEfectivo(rect, ancla)!;
    expect(eff.y).toBeGreaterThanOrEqual(ancla.y + ancla.h);
    expect(eff.y + eff.h).toBeCloseTo(rect.y + rect.h, 5);
    expect(eff.h).toBeGreaterThan(0.07);
    expect(eff.h).toBeLessThan(0.09);
  });

  test('rótulo FUERA del recuadro (x o y): no se toca nada (retrocompatible)', () => {
    expect(rectTintaEfectivo(rect, { x: 0.60, y: 0.58, w: 0.05, h: 0.01 })).toEqual(rect);
    expect(rectTintaEfectivo(rect, { x: 0.20, y: 0.90, w: 0.05, h: 0.01 })).toEqual(rect);
  });

  test('rótulo que ocupa casi todo el recuadro: no se mide como firma', () => {
    const ancla: RectNorm = { x: 0.12, y: 0.495, w: 0.36, h: 0.11 };
    expect(rectTintaEfectivo(rect, ancla)).toBeNull();
  });

  test('sin ancla (OCRd sin el rótulo) devuelve el rect intacto', () => {
    expect(rectTintaEfectivo(rect, null)).toEqual(rect);
    expect(rectTintaEfectivo(rect)).toEqual(rect);
  });
});

describe('proyectarPorArnes — escala Y relajada SOLO con recorte declarado (plan 2026-11-30 §2)', () => {
  // El pie cortado de una foto acható la hoja en Y: el afín medido sale con
  // ey ≈ 1,4, que `afinDecente` admite (0,5–1,5) pero la banda histórica de
  // `afinAplicable` (0,7–1,3) rechazaba → la firma se quedaba en plantilla.
  // Con la señal de recorte (`recorte: true`, que llega de `esquinasDeActa` +
  // `papelPorLado` en Studio) el techo sube a 1,8 y la proyección se marca
  // `arnes_escala_por_recorte`. SIN la señal, los topes viejos siguen intactos:
  // eso es lo que fija el segundo caso.
  //
  // Geometría: y' = 1,4·y − 0,2 (escala 1,4 alrededor de y = 0,5), x intacto.
  const S = (y: number): number => 1.4 * y - 0.2;
  const r1: RectNorm = { x: 0.05, y: 0.30, w: 0.30, h: 0.04 };
  const r2: RectNorm = { x: 0.05, y: 0.45, w: 0.30, h: 0.04 };
  const r3: RectNorm = { x: 0.35, y: 0.55, w: 0.30, h: 0.04 };
  // Voto CERCA de la firma en x (0,75) y en y: sin soporte local la caja no se
  // pinta ni con la banda relajada (regla de la ronda #31).
  const r4: RectNorm = { x: 0.60, y: 0.68, w: 0.30, h: 0.04 };
  const campoFirma = {
    id: 'fX',
    etiqueta: 'Firma pie cortado',
    pagina: 1,
    tipo: 'firma',
    estrategia: 'ancla_relativa',
    ancla: { texto: 'Firma', rect: { x: 0.68, y: 0.66, w: 0.05, h: 0.02 } },
    zona: { x: -0.02, y: -0.06, w: 0.20, h: 0.10 },
    umbral: 0.02,
    obligatorio: true,
  } as unknown as CampoUniversal;
  const campos = [
    campoAncla('a1', r1),
    campoAncla('a2', r2),
    campoAncla('a3', r3),
    campoAncla('a4', r4),
    campoFirma,
  ];
  const base = () => [
    resOk('a1', { ...r1, y: S(r1.y) }),
    resOk('a2', { ...r2, y: S(r2.y) }),
    resOk('a3', { ...r3, y: S(r3.y) }),
    resOk('a4', { ...r4, y: S(r4.y) }),
    { ...resFallback('fX', { x: 0.68, y: 0.60, w: 0.20, h: 0.10 }), tipo: 'firma' as const },
  ];

  test('recorte declarado: proyecta la firma y deja la bandera de la relajación', () => {
    const resultados = base();
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: true,
    });
    expect(out).not.toBeNull();
    expect(out!.rescatados).toBe(1);
    const fX = resultados[4];
    expect(fX.fuente).toBe('arnes');
    expect(fX.banderas).toContain('zona_proyectada');
    expect(fX.banderas).toContain('arnes_escala_por_recorte');
    expect(fX.banderas).not.toContain('arnes_geometria_insuficiente');
    // El estiramiento baja la caja respecto de la plantilla (0,60 → ~0,65).
    expect(fX.rect!.y).toBeGreaterThan(0.62);
  });

  test('SIN señal de recorte: la misma escala sigue rechazada (topes de la casa)', () => {
    const resultados = base();
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
    });
    expect(out!.rescatados).toBe(0);
    const fX = resultados[4];
    expect(fX.fuente).toBe('referencia');
    expect(fX.banderas).toContain('arnes_geometria_insuficiente');
    expect(fX.banderas).not.toContain('arnes_escala_por_recorte');
    expect(fX.rect!.y).toBe(0.60);
  });

  // RONDA #33: la señal de ENCUADRE prefiere el afín del arnés (regresión robusta por
  // inliers) sobre la mediana de cocientes por rótulo. El afín ya existe y ya se audita
  // (`afinDecente`) — reutilizarlo cuesta un campo aditivo del diagnóstico, no matemática
  // nueva. y' = 1,4·y − 0,2 ⇒ escala (1, 1,4), y los topes de arriba NO se mueven.
  test('el afín publica su escala y `escalaDeEncuadre` la prefiere (origen «afin»)', () => {
    const resultados = base();
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: true,
    });
    expect(out!.escala).not.toBeUndefined();
    expect(out!.escala!.ex).toBeCloseTo(1, 6);
    expect(out!.escala!.ey).toBeCloseTo(1.4, 6);
    const k = escalaDeEncuadre(campos, resultados, out!)!;
    expect(k.origen).toBe('afin');
    expect(k.ey).toBeCloseTo(1.4, 6);
    expect(k.anclas).toBe(out!.anclas);
    expect(encuadreDifiere(k)).toBe(true);
  });
});

describe('proyectarPorArnes — §C: hoja cortada afirmada por ESCALA sin geometría sólida', () => {
  // Cuatro rótulos estiran UN eje 1,33 y dos mienten: el afín se ajusta bien pero el
  // consenso cae por debajo de ARNES_CONF_PROY_MIN, así que la proyección —y con ella
  // el `proyectarRect` que nombraba el recorte— nunca corre. Medido: hoja completa
  // 0,96 en los dos ejes; cortada por el pie, un eje 1,24 / 1,41 con el perpendicular
  // intacto. CUÁL eje se infla cambia entre apps (Studio X, Tamiz Y) porque cambia el
  // lienzo, y en Tamiz la señal fotométrica además sale `recortada:false` sobre un
  // corte real — por eso la regla no puede exigir ni eje fijo ni esa señal.
  const d1: RectNorm = { x: 0.05, y: 0.10, w: 0.4, h: 0.04 };
  const d2: RectNorm = { x: 0.05, y: 0.24, w: 0.4, h: 0.04 };
  const d3: RectNorm = { x: 0.05, y: 0.50, w: 0.4, h: 0.04 };
  const d4: RectNorm = { x: 0.45, y: 0.55, w: 0.3, h: 0.04 };
  // Dos anclas más, con declaradas DISTINTAS (si repiten la posición el arnés las
  // deduplica por origen y no quedan votos contradictorios).
  const d5: RectNorm = { x: 0.45, y: 0.12, w: 0.3, h: 0.04 };
  const d6: RectNorm = { x: 0.45, y: 0.30, w: 0.3, h: 0.04 };
  const estiraX = (r: RectNorm): RectNorm => ({ ...r, x: r.x * 1.33 + 0.02, y: r.y });
  const estiraY = (r: RectNorm): RectNorm => ({ ...r, x: r.x, y: r.y * 1.33 + 0.02 });
  // Medido en Tamiz sobre el corte del 30 % (con `rotacion_90` horneada): el eje del
  // corte se estira a 1,48 y el OTRO se encoge a 0,83 — la banda del papel no llena el
  // ancho del lienzo. Exigirle al perpendicular «1,0 ± 0,15» mataba el caso real.
  const corteTamiz = (r: RectNorm): RectNorm => ({ ...r, x: r.x * 0.83, y: r.y * 1.48 });
  const estiraAmbos = (r: RectNorm): RectNorm => ({
    ...r,
    x: r.x * 1.33 + 0.02,
    y: r.y * 1.33 + 0.02,
  });
  const miente = (r: RectNorm): RectNorm => ({ ...r, x: r.x + 0.3, y: r.y + 0.1 });
  const zonaAbajo: RectNorm = { x: 0.1, y: 0.78, w: 0.2, h: 0.08 };
  const zonaArriba: RectNorm = { x: 0.1, y: 0.06, w: 0.2, h: 0.08 };
  const campos = [
    campoAncla('a1', d1),
    campoAncla('a2', d2),
    campoAncla('a3', d3),
    campoAncla('a4', d4),
    campoAncla('a5', d5),
    campoAncla('a6', d6),
    {
      id: 'f1',
      etiqueta: 'Firma de quien recibe',
      pagina: 1,
      tipo: 'firma',
      estrategia: 'zona_fija',
      zona: zonaAbajo,
      obligatorio: true,
    } as unknown as CampoUniversal,
    {
      id: 'f2',
      etiqueta: 'Rúbrica del encabezado',
      pagina: 1,
      tipo: 'firma',
      estrategia: 'zona_fija',
      zona: zonaArriba,
      obligatorio: true,
    } as unknown as CampoUniversal,
  ];
  const votos = (mueve: (r: RectNorm) => RectNorm): ResultadoCampoUniversal[] => [
    resOk('a1', mueve(d1)),
    resOk('a2', mueve(d2)),
    resOk('a3', mueve(d3)),
    resOk('a4', mueve(d4)),
    resOk('a5', miente(d5)),
    resOk('a6', miente(d6)),
    { ...resFija('f1', { ...zonaAbajo }), estado: 'ok', valor: true, ratio: 0.06 },
    { ...resFija('f2', { ...zonaArriba }), estado: 'ok', valor: true, ratio: 0.06 },
  ];

  test('eje X estirado (medido en Studio) SIN señal de recorte: nombra el corte', () => {
    const resultados = votos(estiraX);
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    const f1 = resultados[6];
    expect(f1.banderas).toContain('recorte_fuera_de_encuadre');
    expect(f1.banderas).toContain('recorte_por_escala');
    expect(f1.recorteEscala).toBeGreaterThanOrEqual(ARNES_ESCALA_CORTE_MIN);
    expect(f1.estado).toBe('requiere_revision');
    // La densidad se midió sobre texto impreso: no vale como lectura ni como ausencia.
    expect(f1.ratio).toBeNull();
    expect(f1.valor).toBeNull();
    expect(f1.banderas).not.toContain('firma_ausente');
    expect(f1.banderas).not.toContain('arnes_geometria_insuficiente');
    expect(out!.fuera).toContain('inferior');
  });

  test('GEOMETRÍA SÓLIDA con eje estirado: el corte se afirma IGUAL (regresión 2026-12-05)', () => {
    // Medido en Tamiz: al abrirse la puerta de proyección, la hoja cortada al 30 % entraba por el
    // ramo sólido, `arnesAplicable` (ey 1,477 > 1,3 sin señal de recorte) se negaba a proyectar y
    // la medida de la PASADA PREVIA seguía viva ⇒ `firma_recibe ok ratio 0,054` sobre texto
    // impreso. La señal de corte es del MODELO, no del ramo en que cayó la puerta.
    const resultados = [
      resOk('a1', corteTamiz(d1)), resOk('a2', corteTamiz(d2)), resOk('a3', corteTamiz(d3)),
      resOk('a4', corteTamiz(d4)), resOk('a5', corteTamiz(d5)), resOk('a6', corteTamiz(d6)),
      { ...resFija('f1', { ...zonaAbajo }), estado: 'ok', valor: true, ratio: 0.054 },
      { ...resFija('f2', { ...zonaArriba }), estado: 'ok', valor: true, ratio: 0.054 },
    ];
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    expect(out!.confProyeccion).toBeGreaterThanOrEqual(ARNES_CONF_PROY_MIN);
    const f1 = resultados[6];
    expect(f1.banderas).toContain('recorte_fuera_de_encuadre');
    expect(f1.banderas).toContain('recorte_por_escala');
    expect(f1.recorteEscala).toBeGreaterThanOrEqual(ARNES_ESCALA_CORTE_MIN);
    expect(f1.estado).toBe('requiere_revision');
    expect(f1.ratio).toBeNull();
    expect(f1.valor).toBeNull();
    // No se movió la caja: se ANULÓ la medida (era de otra zona física).
    expect(f1.fuente).toBe('fija');
    expect(out!.fuera).toContain('inferior');
    // La rúbrica del encabezado no vive en la banda del pie: no se toca por el corte.
    expect(resultados[7].banderas).not.toContain('recorte_fuera_de_encuadre');
  });

  test('los DOS ejes estirados con geometría sólida = papel torcido: NO anula la medida', () => {
    // El hoisting de §C abre la regla al ramo sólido, así que hay que fijar su borde: los dos
    // ejes inflados parejo (1,33 / 1,33) son encuadre lejano o papel curvo, no pie cortado. Si
    // aquí se negara la medida se rechazarían fotos buenas.
    const resultados = [
      resOk('a1', estiraAmbos(d1)), resOk('a2', estiraAmbos(d2)), resOk('a3', estiraAmbos(d3)),
      resOk('a4', estiraAmbos(d4)), resOk('a5', estiraAmbos(d5)), resOk('a6', estiraAmbos(d6)),
      { ...resFija('f1', { ...zonaAbajo }), estado: 'ok', valor: true, ratio: 0.06 },
      { ...resFija('f2', { ...zonaArriba }), estado: 'ok', valor: true, ratio: 0.06 },
    ];
    proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    const f1 = resultados[6];
    expect(f1.banderas).not.toContain('recorte_fuera_de_encuadre');
    expect(f1.banderas).not.toContain('recorte_por_escala');
    expect(f1.ratio).toBe(0.06);
    expect(f1.estado).toBe('ok');
  });

  test('eje Y estirado (medido en Tamiz): el mismo rechazo, sin tocar la señal óptica', () => {
    const resultados = votos(estiraY);
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    const f1 = resultados[6];
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    expect(f1.banderas).toContain('recorte_fuera_de_encuadre');
    expect(f1.recorteEscala).toBeGreaterThanOrEqual(ARNES_ESCALA_CORTE_MIN);
    expect(f1.estado).toBe('requiere_revision');
  });

  test('corte medido en Tamiz (1,48 estirado con 0,83 perpendicular): dispara', () => {
    const resultados = votos(corteTamiz);
    proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    const f1 = resultados[6];
    expect(f1.banderas).toContain('recorte_fuera_de_encuadre');
    expect(f1.banderas).toContain('recorte_por_escala');
    expect(f1.estado).toBe('requiere_revision');
    expect(f1.ratio).toBeNull();
    // El que se encogió no es el del corte: el número que viaja al rechazo es el grande.
    expect(f1.recorteEscala).toBeGreaterThanOrEqual(1.4);
  });

  test('los DOS ejes estirados = foto torcida, no recorte: solo el aviso', () => {
    const resultados = votos(estiraAmbos);
    proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    const f1 = resultados[6];
    expect(f1.banderas).not.toContain('recorte_fuera_de_encuadre');
    expect(f1.banderas).toContain('arnes_geometria_insuficiente');
    expect(f1.estado).toBe('ok');
    expect(f1.ratio).toBe(0.06);
  });

  test('la regla solo aplica a la banda del pie: arriba queda aviso', () => {
    const resultados = votos(estiraX);
    proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: false,
    });
    const f2 = resultados[7];
    expect(f2.banderas).not.toContain('recorte_fuera_de_encuadre');
    expect(f2.estado).toBe('ok');
  });

  test('ex ≈ ey ≈ 1 (hoja completa) con la misma confianza: solo el aviso, cero rechazo', () => {
    const resultados: ResultadoCampoUniversal[] = [
      resOk('a1', traslacion(d1, 0.03)),
      resOk('a2', traslacion(d2, 0.03)),
      resOk('a3', traslacion(d3, 0.03)),
      resOk('a4', traslacion(d4, 0.03)),
      resOk('a5', miente(d5)),
      resOk('a6', miente(d6)),
      { ...resFija('f1', { ...zonaAbajo }), estado: 'ok', valor: true, ratio: 0.06 },
      { ...resFija('f2', { ...zonaArriba }), estado: 'ok', valor: true, ratio: 0.06 },
    ];
    const out = proyectarPorArnes(campos, resultados, [], CW, CH, {
      canvas: comoCanvas(lienzo(255)),
      recorte: true,
    });
    expect(out!.confProyeccion).toBeLessThan(ARNES_CONF_PROY_MIN);
    const f1 = resultados[6];
    expect(f1.banderas).not.toContain('recorte_fuera_de_encuadre');
    expect(f1.banderas).toContain('arnes_geometria_insuficiente');
    expect(f1.estado).toBe('ok');
    expect(f1.ratio).toBe(0.06);
  });
});
