// Tests del RECORTE DE TINTA EN B/W (petición del dueño, 2026-11-30): cuando la
// app pasa `opts.canvasesBw`, los campos de TINTA (firma / presencia / checkbox)
// y los MANUSCRITOS (`campo.htr`) se recortan y miden sobre el canvas B/W del
// filtro de Tamiz; el texto IMPRESO, las anclas y el OCR siguen en el original.
//
// CONTRATO QUE FIJAN:
//   1. RETROCOMPATIBILIDAD — sin `canvasesBw` la salida del motor es IDÉNTICA
//      (mismo ratio, mismo estado, mismos banderas y mismos crops): el paquete
//      se comparte con Tamiz, que no produce B/W.
//   2. LA FUENTE SE USA DE VERDAD — con B/W sintético la medición de la firma
//      cambia y el preview sale del B/W.
//   3. GUARDA DE DIMS — un B/W con dims distintas se IGNORA (la ventana de 31 px
//      del umbral adaptativo de `medirTinta` tiene que significar los mismos
//      milímetros de papel que calibraron los umbrales del molde).
//
// Bun no trae DOM: el arnés es un canvas en memoria con la matemática mínima que
// consume el motor (drawImage con/sin recorte y con transform, getImageData,
// createImageData, putImageData y un toDataURL determinista POR CONTENIDO, que
// es lo que permite afirmar que el preview salió de otra imagen).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { configurarProveedorOcr } from './ocr-tipos';
import { veredictoDe } from './presentacion';
import { campoEsDeTinta, evaluarDocumentoUniversal } from './universal-engine';
import type { MoldeUniversal, RectNorm, ResultadoCampoUniversal } from './universal-types';

// ---------------- arnés de canvas (sin dependencias npm) ----------------

const hashFNV = (b: Uint8ClampedArray): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) {
    h ^= b[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
};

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
  imageSmoothingQuality: 'low' | 'medium' | 'high' = 'low';
  // Transform acumulado: SOLO lo que usa el motor (translate + scale de
  // `voltear180`). device = k*usuario + t.
  private tx = 0;
  private ty = 0;
  private kx = 1;
  private ky = 1;

  constructor(private readonly host: CanvasFalso) {}

  translate(x: number, y: number): void {
    this.tx += x;
    this.ty += y;
  }

  scale(x: number, y: number): void {
    this.kx *= x;
    this.ky *= y;
  }

  /** drawImage en sus 3 firmas, con muestreo vecino más cercano. */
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

    const ax = this.kx * dx + this.tx;
    const ay = this.ky * dy + this.ty;
    const bx = this.kx * (dx + dw) + this.tx;
    const by = this.ky * (dy + dh) + this.ty;
    const x0 = Math.max(0, Math.round(Math.min(ax, bx)));
    const x1 = Math.min(this.host.width, Math.round(Math.max(ax, bx)));
    const y0 = Math.max(0, Math.round(Math.min(ay, by)));
    const y1 = Math.min(this.host.height, Math.round(Math.max(ay, by)));
    const pix = this.host.pix;
    const spix = img.pix;
    for (let y = y0; y < y1; y++) {
      const vy = sy0 + Math.min(sh - 1, Math.max(0, Math.floor(((y - ay) / (by - ay)) * sh)));
      for (let x = x0; x < x1; x++) {
        const vx = sx0 + Math.min(sw - 1, Math.max(0, Math.floor(((x - ax) / (bx - ax)) * sw)));
        const s = (vy * img.width + vx) * 4;
        const d = (y * this.host.width + x) * 4;
        pix[d] = spix[s];
        pix[d + 1] = spix[s + 1];
        pix[d + 2] = spix[s + 2];
        pix[d + 3] = spix[s + 3];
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
  /** Cambio de dims = buffer nuevo conservando lo escrito (lienzo 0×0 inicial). */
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
  /** Determinista POR CONTENIDO: dos imágenes distintas ⇒ dos dataURL distintos. */
  toDataURL(mime?: string): string {
    return `data:${mime ?? 'image/png'};base64,arnes-${hashFNV(this.pix)}-${this._w}x${this._h}`;
  }
}

const comoCanvas = (c: CanvasFalso): HTMLCanvasElement => c as unknown as HTMLCanvasElement;

// ---------------- imágenes sintéticas ----------------

// Dims del arnés: pequeñas a propósito. `binarizeNoLines` es O(píxeles·kernel)
// en JS puro y el arnés no tiene canvas nativo; 520×720 deja la pasada del motor
// en cientos de ms sin cambiar el contrato que se prueba (las zonas son
// normalizadas y el B/W coincide de dims con el original, que es lo que importa).
const W = 520;
const H = 720;

function lienzo(v = 255): CanvasFalso {
  const c = new CanvasFalso();
  c.width = W;
  c.height = H;
  for (let i = 0; i < c.pix.length; i += 4) {
    c.pix[i] = v;
    c.pix[i + 1] = v;
    c.pix[i + 2] = v;
    c.pix[i + 3] = 255;
  }
  return c;
}

function pincel(c: CanvasFalso, x: number, y: number, grosor: number, v: number): void {
  for (let j = y; j < y + grosor; j++) {
    for (let i = x; i < x + grosor; i++) {
      if (i < 0 || j < 0 || i >= c.width || j >= c.height) continue;
      const p = (j * c.width + i) * 4;
      c.pix[p] = v;
      c.pix[p + 1] = v;
      c.pix[p + 2] = v;
      c.pix[p + 3] = 255;
    }
  }
}

/** Regla impresa (línea horizontal larga): el filtro de Tamiz la borra. */
function regla(c: CanvasFalso, y: number, v: number): void {
  for (let x = 0; x < c.width; x++) pincel(c, x, y, 2, v);
}

const zonaFirma: RectNorm = { x: 0.08, y: 0.6, w: 0.34, h: 0.14 };
const zonaNota: RectNorm = { x: 0.55, y: 0.6, w: 0.32, h: 0.14 };
const zonaImpresa: RectNorm = { x: 0.08, y: 0.06, w: 0.6, h: 0.05 };

/** La rúbrica se dibuja DENTRO de la zona (mismas coords normalizadas en las
 *  dos versiones de la página: lo único que cambia es la condición de imagen). */
function trazoZona(c: CanvasFalso, zona: RectNorm, grosor: number, v: number): void {
  const x0 = Math.round(zona.x * W) + 6;
  const x1 = Math.round((zona.x + zona.w) * W) - 8;
  const y0 = Math.round(zona.y * H) + 8;
  const alto = Math.round(zona.h * H * 0.55);
  const paso = Math.max(1, Math.round((x1 - x0) / 120));
  for (let x = x0, k = 0; x <= x1; x += paso, k++) {
    const y = Math.round(y0 + (alto / 2) * (1 + Math.sin((k / 120) * Math.PI * 5)));
    pincel(c, x, y, grosor, v);
    // perpendículo corto: sin él el trazo sería demasiado fino para nada
    pincel(c, x, y - grosor * 2, grosor, v);
  }
}

/** Página ORIGINAL (lo que hoy mide el motor): papel 232, reglas impresas y una
 *  rúbrica TENUE (225: 7 niveles bajo el papel) de trazo fino (2 px). Con el
 *  umbral adaptativo `C = 12` de `medirTinta` esa rúbrica NO cuenta como tinta:
 *  ratio 0 → `firma_pendiente`. Es exactamente el caso que el dueño quiere
 *  recuperar pasando el B/W del filtro de Tamiz (unsharp + sombras +
 *  Bradley-Roth: la misma rúbrica llega a negro puro y sí se mide). */
function paginaOriginal(): CanvasFalso {
  const c = lienzo(232);
  for (let y = 40; y < Math.round(H * 0.55); y += 28) regla(c, y, 196);
  trazoZona(c, zonaFirma, 2, 225);
  trazoZona(c, zonaNota, 2, 225);
  return c;
}

/** Página B/W (filtro de Tamiz): papel blanco puro, reglas eliminadas y la
 *  misma rúbrica como TINTA NEGRA de trazo ancho. */
function paginaBw(): CanvasFalso {
  const c = lienzo(255);
  trazoZona(c, zonaFirma, 5, 0);
  trazoZona(c, zonaNota, 5, 0);
  return c;
}

/** El mismo B/W re-escalado a 900 px (dims DISTINTAS a las de análisis). */
function reescalar(c: CanvasFalso, targetW: number): CanvasFalso {
  const out = new CanvasFalso();
  out.width = targetW;
  out.height = Math.round((c.height * targetW) / c.width);
  out.getContext('2d')!.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

const molde = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'firma', etiqueta: 'Firma del acreedor', pagina: 1, tipo: 'firma',
      estrategia: 'zona_fija', zona: zonaFirma, obligatorio: true, umbral: 0.02,
    },
    {
      id: 'nota', etiqueta: 'Nota manuscrita', pagina: 1, tipo: 'texto', htr: true,
      estrategia: 'zona_fija', zona: zonaNota, obligatorio: false,
    },
    {
      id: 'impreso', etiqueta: 'Encabezado impreso', pagina: 1, tipo: 'texto',
      estrategia: 'zona_fija', zona: zonaImpresa, obligatorio: false,
    },
  ],
} as unknown as MoldeUniversal;

const porId = (campos: ResultadoCampoUniversal[], id: string): ResultadoCampoUniversal => {
  const c = campos.find((x) => x.id === id);
  if (!c) throw new Error(`campo ${id} ausente en el resultado`);
  return c;
};

async function correr(
  opts?: { canvasesBw?: HTMLCanvasElement[] },
): Promise<ResultadoCampoUniversal[]> {
  const res = await evaluarDocumentoUniversal(
    [comoCanvas(paginaOriginal())],
    molde,
    'fixture-bw.png',
    undefined,
    0,
    { previews: true, ...opts },
  );
  return res.paginas[0].campos;
}

// ---------------- montaje / desmontaje del entorno ----------------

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
  // Proveedor OCR falso: sin líneas (los campos fijan su rect por zona_fija).
  configurarProveedorOcr({
    ocrLines: async () => ({ lines: [], conf: null }),
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
});

afterAll(() => {
  if (docOriginal === undefined) delete (globalThis as unknown as { document?: unknown }).document;
  else (globalThis as unknown as { document: unknown }).document = docOriginal;
  if (imageDataOriginal === undefined) delete (globalThis as unknown as { ImageData?: unknown }).ImageData;
  else (globalThis as unknown as { ImageData: unknown }).ImageData = imageDataOriginal;
});

// ---------------- tests ----------------

describe('campoEsDeTinta — qué campos salen del B/W', () => {
  test('firma / presencia / checkbox y TODO manuscrito entran; texto impreso no', () => {
    expect(campoEsDeTinta({ tipo: 'firma' } as never)).toBe(true);
    expect(campoEsDeTinta({ tipo: 'presencia' } as never)).toBe(true);
    expect(campoEsDeTinta({ tipo: 'checkbox' } as never)).toBe(true);
    expect(campoEsDeTinta({ tipo: 'texto', htr: true } as never)).toBe(true);
    expect(campoEsDeTinta({ tipo: 'texto' } as never)).toBe(false);
    expect(campoEsDeTinta({ tipo: 'numero' } as never)).toBe(false);
    expect(campoEsDeTinta({ tipo: 'fecha' } as never)).toBe(false);
  });
});

describe('evaluarDocumentoUniversal — opts.canvasesBw', () => {
  test('(a) SIN canvasesBw la salida es idéntica (retrocompatible con Tamiz)', async () => {
    const sinOpts = await correr();
    const conUndefined = await correr({ canvasesBw: undefined });
    const conVacio = await correr({ canvasesBw: [] });
    // Deep-equal: mismo ratio, mismo estado, mismas banderas y mismo crop.
    expect(conUndefined).toEqual(sinOpts);
    expect(conVacio).toEqual(sinOpts);
    // Y la firma del fixture realmente se midió (no es un test vacío).
    expect(typeof porId(sinOpts, 'firma').ratio).toBe('number');
    expect(porId(sinOpts, 'firma').crop).toContain('arnes-');
  }, 30_000);

  test('(b) con canvasesBw la firma se mide en el B/W (ratio y preview cambian)', async () => {
    const base = await correr();
    const conBw = await correr({ canvasesBw: [comoCanvas(paginaBw())] });
    const firmaBase = porId(base, 'firma');
    const firmaBw = porId(conBw, 'firma');
    expect(firmaBw.ratio).not.toBe(firmaBase.ratio);
    expect(firmaBw.ratio!).toBeGreaterThan(firmaBase.ratio!);
    // El veredicto cambia PORQUE cambió la fuente: sin filtro la rúbrica tenue
    // no se mide (ratio 0 → firma pendiente); con el B/W sí es tinta.
    expect(firmaBase.ratio).toBe(0);
    expect(firmaBase.valor).toBe(false);
    expect(firmaBase.estado).toBe('firma_pendiente');
    expect(firmaBw.valor).toBe(true);
    expect(firmaBw.estado).toBe('ok');
    // El preview (base.crop) salió de OTRO lienzo: lo que se ve es lo que se midió.
    expect(firmaBw.crop).not.toBe(firmaBase.crop);
    // Texto IMPRESO: intocable — ni su medición ni su preview ven el B/W.
    expect(porId(conBw, 'impreso')).toEqual(porId(base, 'impreso'));
  }, 30_000);

  test('(c) manuscrito (htr): el preview también sale del B/W, la lectura no', async () => {
    const base = await correr();
    const conBw = await correr({ canvasesBw: [comoCanvas(paginaBw())] });
    const notaBase = porId(base, 'nota');
    const notaBw = porId(conBw, 'nota');
    expect(notaBw.crop).not.toBe(notaBase.crop);
    expect(notaBw.ratio).not.toBe(notaBase.ratio);
    expect(notaBase.ratio).toBe(0);
    expect(notaBw.ratio!).toBeGreaterThan(0);
    // El valor del texto sigue viniendo del mapa OCR del original: aquí no hay
    // líneas, así que ninguna de las dos versiones inventa lectura.
    expect(notaBw.valor).toBe(notaBase.valor);
  }, 30_000);

  test('(d) B/W con dims distintas se IGNORA (guarda de resolución)', async () => {
    const base = await correr();
    const dimsMal = await correr({ canvasesBw: [comoCanvas(reescalar(paginaBw(), 470))] });
    expect(dimsMal).toEqual(base);
  }, 30_000);
});

// ---------------- r22: firma VACÍA = FALTA FIRMA (rojo), no revisión (ámbar) ----------------
//
// Dueño (2026-12-10): «si una firma está vacía que salga en rojo indicando y
// avisando que falta la firma». Con `min_trazos` declarado (el comprobante pide
// 2), 0 trazos disparaba `trazos_insuficientes` y el gate mandaba a
// `requiere_revision` ANTES de llegar a `firma_pendiente` — la tarjeta salía
// ámbar «REVISAR» tapando el rojo «FALTA FIRMA» que el dueño ordenó el
// 2026-11-30. Cero trazos es vacío, no «insuficiente»: un trazo parcial sigue
// en revisión.

/** Página sin rúbrica: papel limpio y reglas impresas lejos de la zona. */
function paginaSinFirma(): CanvasFalso {
  const c = lienzo(232);
  for (let y = 40; y < Math.round(H * 0.55); y += 28) regla(c, y, 196);
  return c;
}

const moldeMinTrazos = {
  ...molde,
  campos: molde.campos.map((c) => (c.id === 'firma' ? { ...c, min_trazos: 2 } : c)),
} as unknown as MoldeUniversal;

describe('r22 — firma vacía con min_trazos sigue siendo FALTA FIRMA', () => {
  test('0 trazos → firma_pendiente (rojo), conserva firma_ausente + trazos_insuficientes y bloquea el auto-guardado', async () => {
    const res = await evaluarDocumentoUniversal(
      [comoCanvas(paginaSinFirma())],
      moldeMinTrazos,
      'fixture-sin-firma.png',
      undefined,
      0,
      { previews: true },
    );
    const firma = porId(res.paginas[0].campos, 'firma');
    expect(firma.firma?.trazos).toBe(0);
    expect(firma.banderas).toContain('firma_ausente');
    expect(firma.banderas).toContain('trazos_insuficientes');
    expect(firma.estado).toBe('firma_pendiente');
    expect(veredictoDe(firma)).toBe('ausente');
    // El rojo no relaja el guardado: el obligatorio sigue faltando.
    expect(res.requiere_revision).toBe(true);
    expect(res.obligatorios_faltantes).toContain('Firma del acreedor');
  }, 30_000);
});

// ---------------- firma anclada a su rótulo («Firma» dentro del recuadro) ----------------

// Rótulo impreso dentro del recuadro de firma (petición del dueño, 2026-11-30):
// el recuadro lo contiene, pero la MEDICIÓN descarta la franja del rótulo.
const ROTULO: RectNorm = { x: 0.29, y: 0.871, w: 0.044, h: 0.016 };
// Recuadro de referencia = rótulo + offsets (incluye la palabra adentro).
const ZONA_ANCLADA: RectNorm = {
  x: 0.1205 - ROTULO.x,
  y: 0.8038 - ROTULO.y,
  w: 0.38065,
  h: 0.0957,
};

const moldeAnclado = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'firma', etiqueta: 'Firma anclada', pagina: 1, tipo: 'firma',
      estrategia: 'ancla_relativa',
      ancla: { texto: 'Firma', rect: ROTULO },
      zona: ZONA_ANCLADA,
      umbral: 0.01, obligatorio: true,
    },
  ],
} as unknown as MoldeUniversal;

/** Página de análisis con el rótulo «Firma» IMPRESO dentro del recuadro y, si
 *  `conFirma`, una rúbrica de trazos cortos en la franja de arriba (la única
 *  que se mide). El rótulo se dibuja como LETRAS (barras con huecos), no como
 *  un bloque sólido: un bloque de 23×12 lo borraría el filtro de líneas. */
function paginaAnclada(conFirma: boolean, simple = false): CanvasFalso {
  const c = lienzo(232);
  for (let y = 40; y < Math.round(H * 0.55); y += 28) regla(c, y, 196);
  const rx0 = Math.round(ROTULO.x * W);
  const ry0 = Math.round(ROTULO.y * H);
  for (let i = 0; i < 6; i++) {
    const bx = rx0 + 1 + i * 4;
    for (let y = ry0 + 1; y < ry0 + 12; y++) pincel(c, bx, y, 3, 0);
  }
  if (conFirma && simple) {
    // r23: dos motas — un «trazo simple», no una rúbrica.
    pincel(c, 120, 592, 4, 0);
    pincel(c, 140, 600, 2, 0);
  } else if (conFirma) {
    // Trazos cortos dentro de la franja medida, por encima del rótulo.
    for (let i = 0; i < 6; i++) pincel(c, 90 + i * 20, 590, 6, 0);
    for (let i = 0; i < 6; i++) pincel(c, 90 + i * 20, 604, 6, 0);
    for (let i = 0; i < 5; i++) pincel(c, 96 + i * 20, 596, 3, 0);
  }
  return c;
}

const lineaRotulo = {
  texto: 'Firma',
  bbox: [
    ROTULO.x * W,
    ROTULO.y * H,
    (ROTULO.x + ROTULO.w) * W,
    (ROTULO.y + ROTULO.h) * H,
  ],
  palabras: [
    {
      texto: 'Firma',
      conf: 0.95,
      bbox: [
        ROTULO.x * W,
        ROTULO.y * H,
        (ROTULO.x + ROTULO.w) * W,
        (ROTULO.y + ROTULO.h) * H,
      ],
    },
  ],
};

async function correrAnclada(
  conFirma: boolean,
  moldeUsado: MoldeUniversal = moldeAnclado,
  simple = false,
): Promise<ResultadoCampoUniversal> {
  const res = await evaluarDocumentoUniversal(
    [comoCanvas(paginaAnclada(conFirma, simple))],
    moldeUsado,
    'firma-anclada.png',
    undefined,
    0,
    { previews: true },
  );
  return res.paginas[0].campos[0];
}

describe('firma anclada al rótulo «Firma» (recorte efectivo)', () => {
  beforeAll(() => {
    configurarProveedorOcr({
      ocrLines: async () => ({ lines: [lineaRotulo], conf: 0.95 }),
      ocrTextoUnico: async () => ({ texto: 'Firma', conf: 0.95 }),
    });
  });

  test('hoja sin rúbrica: el rótulo impreso NO cuenta (falta firma, ratio 0)', async () => {
    const firma = await correrAnclada(false);
    // El ancla se encontró en ESTA página y el recuadro se movió con ella.
    expect(firma.fuente).toBe('ancla');
    expect(firma.ancla_rect).toBeTruthy();
    expect(firma.rect).toBeTruthy();
    // La medición descarta la franja del rótulo: no hay tinta de firma.
    expect(firma.ratio).toBe(0);
    expect(firma.valor).toBe(false);
    expect(firma.estado).toBe('firma_pendiente');
    expect(firma.firma?.trazos).toBe(0);
    // El crop es el recuadro completo del editor —rótulo dentro—, no la franja
    // que se midió (la exclusión del rótulo se comprueba con ratio = 0).
    expect(firma.crop_dims![1]).toBeGreaterThanOrEqual(Math.round(ZONA_ANCLADA.h * H));
    expect(firma.crop_dims![1]).toBeLessThan(Math.round(ZONA_ANCLADA.h * H * 1.3));
    expect(firma.crop_dims![0]).toBeGreaterThanOrEqual(Math.round(ZONA_ANCLADA.w * W));
  }, 30_000);

  test('hoja firmada: la rúbrica de la franja sí se mide (ok con trazos)', async () => {
    const firma = await correrAnclada(true);
    expect(firma.fuente).toBe('ancla');
    expect(firma.ratio!).toBeGreaterThan(0.01);
    expect(firma.valor).toBe(true);
    expect(firma.estado).toBe('ok');
    expect(firma.firma!.trazos).toBeGreaterThanOrEqual(1);
  }, 30_000);

  test('dos cajas con la misma etiqueta pero zonas distintas NO son colisión', async () => {
    const original = moldeAnclado.campos[0];
    const molde = {
      ...moldeAnclado,
      campos: [original, { ...original, id: 'firma2', zona: { ...original.zona, x: original.zona.x + 0.22 } }],
    };
    const res = await evaluarDocumentoUniversal(
      [comoCanvas(paginaAnclada(false))], molde, 'firmas.png', undefined, 0, { previews: true },
    );
    for (const firma of res.paginas[0].campos) {
      expect(firma.banderas).toContain('etiqueta_compartida');
      expect(firma.banderas).not.toContain('ancla_colision');
      expect(firma.ratio).not.toBeNull();
      expect(firma.crop).not.toBeNull();
      expect(firma.crop_dims).not.toBeNull();
    }
    // La evidencia de cada caja es distinta: dos zonas, no una repetida.
    const [a, b] = res.paginas[0].campos;
    expect(a.crop).not.toBe(b.crop);
  }, 30_000);

  test('dos firmas que miden la MISMA zona: colisión real, revisión y recorte conservado', async () => {
    const original = moldeAnclado.campos[0];
    const molde = {
      ...moldeAnclado,
      campos: [original, { ...original, id: 'firma2' }],
    };
    const res = await evaluarDocumentoUniversal(
      [comoCanvas(paginaAnclada(true))], molde, 'firmas.png', undefined, 0, { previews: true },
    );
    for (const firma of res.paginas[0].campos) {
      expect(firma.estado).toBe('requiere_revision');
      expect(firma.banderas).toContain('ancla_colision');
      expect(firma.valor).toBeNull();
      expect(firma.ratio).toBeNull();
      expect(firma.crop).not.toBeNull();
      expect(firma.crop_dims).not.toBeNull();
    }
  }, 30_000);

  test('si la franja del rótulo ocupa la caja, no se mide como firma', async () => {
    const original = moldeAnclado.campos[0];
    const molde = {
      ...moldeAnclado,
      campos: [{ ...original, zona: { x: 0, y: 0, w: ROTULO.w, h: ROTULO.h } }],
    };
    const res = await evaluarDocumentoUniversal(
      [comoCanvas(paginaAnclada(false))], molde, 'firma.png', undefined, 0, { previews: true },
    );
    const firma = res.paginas[0].campos[0];
    expect(firma.estado).toBe('requiere_revision');
    expect(firma.banderas).toContain('franja_rotulo_invalida');
    expect(firma.valor).toBeNull();
    expect(firma.ratio == null).toBe(true);
  }, 30_000);

  test('si el OCR no ve «Firma»: cae a referencia y NUNCA queda ok', async () => {
    configurarProveedorOcr({
      ocrLines: async () => ({ lines: [], conf: null }),
      ocrTextoUnico: async () => ({ texto: '', conf: null }),
    });
    for (const conFirma of [false, true]) {
      const firma = await correrAnclada(conFirma);
      expect(firma.fuente).toBe('referencia');
      expect(firma.banderas).toContain('ancla_no_encontrada');
      expect(firma.estado).toBe('requiere_revision');
      expect(firma.valor).toBeNull();
      expect(firma.ratio == null).toBe(true);
      expect(firma.firma == null).toBe(true);
      expect(firma.banderas).toContain('fallback_no_verificado');
    }
  }, 30_000);
});

// ---------------- firma ancla_relacional caída a la banda de plantilla ----------------

// Dueño 2026-12-07: la guarda de no-recorte cubría `ancla_relativa`; en
// `ancla_relacional` el fallback puede llegar con `ancla_encontrada:true`
// (rótulo visto, relación sin candidato) y recortaba la banda de PLANTILLA.
// Ese crop es el que produce falsos positivos (impreso/raya contados como
// tinta): sin ubicación anclada no debe haber ni `crop` ni `ratio`.
const moldeRelacionalFirma = {
  version: '3.7.1',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'firma', etiqueta: 'Firma relacional', pagina: 1, tipo: 'firma',
      estrategia: 'ancla_relacional',
      ancla: { texto: 'Firma', rect: ROTULO },
      zona: { x: 0, y: 0, w: 0, h: 0 },
      zona_busqueda: { x: 0.2, y: 0.75, w: 0.6, h: 0.2 },
      relacion: { direccion: 'derecha', que: 'linea', orden: 'mas_cercano' },
      umbral: 0.01, obligatorio: true,
    },
  ],
} as unknown as MoldeUniversal;

describe('firma ancla_relacional sin relación: la plantilla NO se recorta', () => {
  beforeAll(() => {
    configurarProveedorOcr({
      ocrLines: async () => ({ lines: [lineaRotulo], conf: 0.95 }),
      ocrTextoUnico: async () => ({ texto: 'Firma', conf: 0.95 }),
    });
  });

  test('rótulo hallado pero relación sin candidato → sin crop ni medición', async () => {
    const res = await evaluarDocumentoUniversal(
      [comoCanvas(paginaAnclada(false))],
      moldeRelacionalFirma,
      'firma-relacional.png',
      undefined,
      0,
      { previews: true },
    );
    const firma = res.paginas[0].campos[0];
    // Caso latente: el rótulo SÍ se halló en la página (ancla_encontrada
    // puede ser true) y aun así la banda es de plantilla.
    expect(firma.fuente).toBe('referencia');
    expect(firma.banderas).toContain('relacion_sin_candidato');
    expect(firma.banderas).not.toContain('ancla_no_encontrada');
    // La guarda corta ANTES de recortar: no hay evidencia que pueda mentir.
    expect(firma.estado).toBe('requiere_revision');
    expect(firma.banderas).toContain('fallback_no_verificado');
    expect(firma.ratio == null).toBe(true);
    expect(firma.firma == null).toBe(true);
    expect(firma.crop).toBeNull();
    expect(firma.crop_dims).toBeNull();
  }, 30_000);
});

// ---------------- r23: la firma es binaria por un piso de tinta del motor ----------------
//
// Dueño (2026-12-11): «definir el mínimo de tinta que tiene el recorte (el texto y la
// línea), de ahí dejamos un espacio para que un simple trazo no cuente como firma;
// después de ese espacio se declara firma. Una firma no entra a revisión: o hay trazo
// o no hay trazo.» Medido 2026-12-11: vacío 0,000545–0,00152; firma real más pequeña
// 0,00677 (GEN-CMP-F-05 con v1.7.7); piso 0,003 (2× sobre el vacío, 2,26× bajo la
// firma). El molde sigue mandando en `min_trazos`, no en el umbral de tinta.

describe('r23 — piso de tinta binario para firmas', () => {
  beforeAll(() => {
    configurarProveedorOcr({
      ocrLines: async () => ({ lines: [lineaRotulo], conf: 0.95 }),
      ocrTextoUnico: async () => ({ texto: 'Firma', conf: 0.95 }),
    });
  });

  test('firma sobre el piso con umbral de molde alto (0,05) → ok, sin umbral_al_borde', async () => {
    const moldeUmbralAlto = {
      ...moldeAnclado,
      campos: [{ ...moldeAnclado.campos[0], umbral: 0.05 }],
    } as unknown as MoldeUniversal;
    const firma = await correrAnclada(true, moldeUmbralAlto);
    expect(firma.ratio!).toBeGreaterThan(0.01);
    expect(firma.estado).toBe('ok');
    expect(firma.valor).toBe(true);
    expect(firma.banderas).not.toContain('umbral_al_borde');
  }, 30_000);

  test('trazo simple bajo el piso → falta firma, sin revisión por tinta', async () => {
    const firma = await correrAnclada(true, moldeAnclado, true);
    expect(firma.ratio!).toBeLessThan(0.003);
    expect(firma.estado).toBe('firma_pendiente');
    expect(firma.valor).toBe(false);
    expect(veredictoDe(firma)).toBe('ausente');
    expect(firma.banderas).not.toContain('umbral_al_borde');
  }, 30_000);
});
