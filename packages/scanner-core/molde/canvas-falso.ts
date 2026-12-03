// ARNÉS DE CANVAS SIN DOM (2026-11-30) — helper de pruebas, no produción.
//
// Bun no trae DOM y el motor entero (`medirTinta`, `recortar`, `rotarCanvas`,
// `bandasDeTinta`) habla con `HTMLCanvasElement`. Este módulo implementa la
// matemática mínima que el motor consume: `getImageData`, `createImageData`,
// `putImageData`, `drawImage` en sus tres firmas con transform de
// translate+scale (el que usa `voltear180`) y un `toDataURL` determinista POR
// CONTENIDO — que es lo que permite afirmar que un preview salió de otra imagen.
//
// Copiado verbatim del arnés de `recorte-tinta-bw.test.ts` (el más completo: el de
// `arnes-geometrico.test.ts` no implementa transform). Los dos tests históricos
// conservan SU copia para no mover una aserción que ya está verde; los módulos
// nuevos (`rubrica.test.ts`, `orientacion.test.ts`) usan esta.

const hashFNV = (b: Uint8ClampedArray): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) {
    h ^= b[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
};

export class ImageDataFalso {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(data: Uint8ClampedArray, width: number, height?: number) {
    this.data = data;
    this.width = width;
    this.height = height ?? data.length / (4 * width);
  }
}

export class ContextoFalso {
  imageSmoothingEnabled = true;
  imageSmoothingQuality: 'low' | 'medium' | 'high' = 'low';
  fillStyle = '#000000';
  // Transform acumulado: SOLO lo que usa el motor (translate + scale).
  private tx = 0;
  private ty = 0;
  private kx = 1;
  private ky = 1;

  constructor(private readonly host: CanvasFalso) {}

  /** Relleno sólido de un rect (grises hex, lo único que pinta el arnés). */
  fillRect(x: number, y: number, w: number, h: number): void {
    const v = this.fillStyle.startsWith('#') ? parseInt(this.fillStyle.slice(1, 3), 16) : 0;
    for (let j = Math.max(0, y); j < Math.min(this.host.height, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(this.host.width, x + w); i++) {
        const p = (j * this.host.width + i) * 4;
        this.host.pix[p] = v;
        this.host.pix[p + 1] = v;
        this.host.pix[p + 2] = v;
        this.host.pix[p + 3] = 255;
      }
    }
  }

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

export class CanvasFalso {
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

export const comoCanvas = (c: CanvasFalso): HTMLCanvasElement => c as unknown as HTMLCanvasElement;

/** Lienzo liso de `v` (255 = papel limpio). */
export function lienzo(w: number, h: number, v = 255): CanvasFalso {
  const c = new CanvasFalso();
  c.width = w;
  c.height = h;
  for (let i = 0; i < c.pix.length; i += 4) {
    c.pix[i] = v;
    c.pix[i + 1] = v;
    c.pix[i + 2] = v;
    c.pix[i + 3] = 255;
  }
  return c;
}

/** Cuadrado de lado `grosor` en (x,y) con luminancia `v`. */
export function pincel(c: CanvasFalso, x: number, y: number, grosor: number, v: number): void {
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

/** Regla impresa (línea horizontal de 2 px): el filtro de tinta la descarta. */
export function regla(c: CanvasFalso, y: number, v = 0, x0 = 0, x1?: number): void {
  for (let x = x0; x < (x1 ?? c.width); x++) pincel(c, x, y, 2, v);
}

/** Trazo SINUSOIDAL (una rúbrica sintética): recorre `ancho` px subiendo y
 *  bajando `alto` px, con `vueltas` ondas. Cada columna se puentea en Y para que
 *  el trazo sea CONTINUO (una pluma real no salta píxeles): sin el puente, en las
 *  partes empinadas el pincel dejaba la curva partida en 40 componentes sueltos y
 *  el detector —correctamente— no veía más que manchas. */
export function trazo(
  c: CanvasFalso,
  x0: number,
  yCentro: number,
  ancho: number,
  alto: number,
  grosor: number,
  v = 0,
  vueltas = 2.5,
): void {
  let prev: number | null = null;
  for (let k = 0; k <= ancho; k++) {
    const yr = Math.round(yCentro + (alto / 2) * Math.sin((k / ancho) * Math.PI * 2 * vueltas));
    if (prev === null) {
      pincel(c, x0 + k, yr, grosor, v);
    } else {
      for (let j = Math.min(prev, yr); j <= Math.max(prev, yr); j++) pincel(c, x0 + k, j, grosor, v);
    }
    prev = yr;
  }
}

/** Montaje del `document` y del `ImageData` falsos sobre globalThis (el motor los
 *  necesita para `createElement('canvas')`). Devuelve el inverso, para `afterAll`. */
export function montarDomFalso(): () => void {
  const docOriginal = (globalThis as { document?: unknown }).document;
  const imageDataOriginal = (globalThis as { ImageData?: unknown }).ImageData;
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`arnés de canvas: etiqueta no soportada ${tag}`);
      return new CanvasFalso();
    },
  };
  (globalThis as unknown as { ImageData: unknown }).ImageData = ImageDataFalso;
  return () => {
    if (docOriginal === undefined) delete (globalThis as unknown as { document?: unknown }).document;
    else (globalThis as unknown as { document: unknown }).document = docOriginal;
    if (imageDataOriginal === undefined) delete (globalThis as unknown as { ImageData?: unknown }).ImageData;
    else (globalThis as unknown as { ImageData: unknown }).ImageData = imageDataOriginal;
  };
}
