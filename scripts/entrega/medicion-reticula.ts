/**
 * medicion-reticula.ts — ¿el stack actual identifica las DIVISIONES (filas/columnas)
 * de las tablas de un documento real? Medición, no implementación: no toca contrato,
 * ni motor, ni Studio.
 *
 * Corre las dos vías reales sobre tres marcos y reporta solo GEOMETRÍA (conteos,
 * posiciones normalizadas, Δ). Cero texto del papel en la salida — regla 6 del
 * criterio de la raíz: ninguna lectura alimenta este informe.
 *
 * Por qué la zona importa tanto: el kernel de apertura es RELATIVO A LA ZONA
 * (`KERNEL_H_FRACCION` 0,45 del ancho de la zona, `tabla-imagen.ts:39,119`). Medir
 * sobre el fotograma completo de una foto de escritorio exige una raya de ~720 px
 * y ninguna la tiene: se mediría cero por construcción. Las zonas salen del propio
 * molde (unión de las cajas de cada `grupo`, ampliadas por `HOLGURA`), no de
 * coordenadas dibujadas a mano.
 *
 * Marcos:
 *   ref  → raster limpio de la hoja de REFERENCIA (la verdad del formato).
 *   exif → foto real en su marco EXIF upright (sin deskew, sin warp): sesgo conocido,
 *          la caja del papel se estima del bbox del OCR de esa misma foto.
 *   app  → raster YA warpeado que evaluó la app (la última palabra, ver el header de
 *          `scripts/verificar-impresos.ts`); se le pasa con `--rasters`.
 *
 * Uso:
 *   bun scripts/entrega/medicion-reticula.ts [--marco ref,exif,app] [--delta 0.006]
 *     [--w 1600] [--json <salida>] [--sonda 0.442,0.347] [--alto 0.10] [--bajo 0.20]
 *     [--tabla-comprador [grupo]] [--margen-x 0.02] [--margen-y 0.005]
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reglasHorizontales, reticulaDesdeImagen } from '../../packages/scanner-core/molde/tabla-imagen';
import { adaptiveThresholdInv, grayFromImageData } from '../../packages/scanner-core/molde/imageproc';
import { detectarTablaCompleta, detectarTabla } from '../../packages/scanner-core/molde/tabla-detect';
import { lienzo, regla, comoCanvas } from '../../packages/scanner-core/molde/canvas-falso';
import type { RectNorm } from '../../packages/scanner-core/molde/universal-types';

const RAIZ = resolve(fileURLToPath(import.meta.url), '..', '..', '..');
const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : d;
};
const listo = (n: string, d: string) => (arg(n, d) ?? '').split(',').filter(Boolean);

const CANVAS = arg('canvas', 'node_modules/.bun/@napi-rs+canvas@1.1.1/node_modules/@napi-rs/canvas')!;
const { loadImage, createCanvas } = (await import(resolve(RAIZ, CANVAS))) as unknown as {
  loadImage: (src: string) => Promise<object>;
  createCanvas: (w: number, h: number) => HTMLCanvasElement;
};

const ANCHO = Number(arg('w', '1600'));
const DELTA = Number(arg('delta', '0.006'));
const HOLGURA = Number(arg('holgura', '0.03'));
// Rutas SIN usuario: `tmpdir()`/`homedir()` en tiempo de ejecución, y las fotos reales se pueden
// pasar por `--imagenes` o por la variable `MOLDE_FOTOS`. Ninguna ruta personal queda en el archivo.
const TEMP = arg('temp', join(tmpdir(), 'qoder-molde-comprobante'))!;
const RUTA_MOLDE = resolve(RAIZ, arg('molde', `${TEMP}/comprobante_entrega-v12.molde.json`)!);
const REF_PNG = resolve(RAIZ, arg('referencia', 'apps/molde-studio/uploads/34a829bb-66d6-45c0-8513-36778155824a.png')!);
const DIR_FOTOS = arg('imagenes', process.env.MOLDE_FOTOS
  ?? join(homedir(), 'Downloads', '3-DOCUMENTOS-IMPRESOS - copia', '02-RECIBO-DE-ENTREGA', 'real'))!;
const DIR_SIDECARS = arg('sidecars', `${TEMP}/lote`)!;
const DIR_RASTERS = arg('rasters', `${TEMP}/raster-app`)!;

interface Campo {
  id: string;
  grupo?: string;
  estrategia?: string;
  ancla?: { rect?: RectNorm };
  zona?: RectNorm;
}
const crudo = JSON.parse(readFileSync(RUTA_MOLDE, 'utf8'));
const molde = (crudo.molde ?? crudo) as { nombre: string; version: string; campos: Campo[] };

/** Caja del grupo = unión de (ancla ∪ ancla+zona) de sus campos, ampliada y recortada. */
function zonasPorGrupo(campos: Campo[]): [string, RectNorm][] {
  const por = new Map<string, RectNorm[]>();
  for (const c of campos) {
    const ar = c.ancla?.rect;
    const z = c.zona;
    if (!ar || !z) continue;
    const abs = { x: ar.x + z.x, y: ar.y + z.y, w: z.w, h: z.h };
    const lista = por.get(c.grupo ?? 'SIN GRUPO') ?? [];
    lista.push({ ...ar }, abs);
    por.set(c.grupo ?? 'SIN GRUPO', lista);
  }
  const out: [string, RectNorm][] = [];
  for (const [g, rs] of por) {
    const x0 = Math.min(...rs.map((r) => r.x));
    const y0 = Math.min(...rs.map((r) => r.y));
    const x1 = Math.max(...rs.map((r) => r.x + r.w));
    const y1 = Math.max(...rs.map((r) => r.y + r.h));
    const cl = (v: number) => Math.max(0, Math.min(1, v));
    out.push([g, { x: cl(x0 - HOLGURA), y: cl(y0 - HOLGURA), w: cl(x1 + HOLGURA) - cl(x0 - HOLGURA), h: cl(y1 + HOLGURA) - cl(y0 - HOLGURA) }]);
  }
  return out.sort((a, b) => a[1].y - b[1].y);
}

const ZONAS = zonasPorGrupo(molde.campos);

/** Reglas H de la zona, en y normalizado a la PÁGINA del marco, con grosor y extento. */
function medir(cv: HTMLCanvasElement, zona: RectNorm, lines: any[], dims: { w: number; h: number }) {
  const ret = reticulaDesdeImagen(cv, zona);
  const reglas = reglasHorizontales(cv, zona);
  const mat = detectarTablaCompleta(lines as any, zona, dims, cv);
  const filas = (ret?.filas ?? []).map((b) => (b.a + b.b) / 2 / cv.height);
  const cols = (ret?.columnas ?? []).map((b) => (b.a + b.b) / 2 / cv.width);
  const grosor = reglas.map((r) => r.h);
  const extento = reglas.map((r) => r.w / Math.max(1e-6, zona.w));
  return {
    senal: ret?.senal ?? 'nulo',
    yReglas: reglas.map((r) => r.y + r.h / 2).sort((a, b) => a - b),
    yFilas: filas.sort((a, b) => a - b),
    xCols: cols.sort((a, b) => a - b),
    grosorMax: grosor.length ? Math.max(...grosor) : 0,
    extentoMin: extento.length ? Math.min(...extento) : 0,
    matriz: `${(mat?.filas ?? []).length}x${(mat?.filas?.[0] ?? []).length}`,
    celdasConTexto: (mat?.filas ?? []).reduce((a: number, r: any[]) => a + r.filter((x) => x.texto.trim()).length, 0),
  };
}

/** Cuántas reglas de la VERDAD reaparecen en el marco dentro de ±DELTA. */
function emparejar(verdad: number[], visto: number[]) {
  const hit = verdad.filter((v) => visto.some((x) => Math.abs(x - v) <= DELTA)).length;
  return `${hit}/${verdad.length}`;
}

/**
 * Residuo de CADA raya vista contra la verdad más cercana. No es lo mismo que el
 * emparejamiento: responde si el desfase es ruidos sueltos o un corrimiento
 * SISTEMÁTICO del mapa (sin warp el segundo es lo esperable, y entonces Δ 0,006
 * es la cota equivocada, no un fallo de detección).
 */
/**
 * Ajuste afín 1-D (traslación + escala) del marco medido a la página de la verdad.
 * No es un truco para subir el score: es la pregunta correcta. Un raster warpeado o
 * una caja de papel estimada NO comparten origen con la página del formato; sin quitar
 * ese mapa, cualquier Δ de posición mide el encuadre, no la detección. Barrido
 * (b 0,90..1,10 · a ±0,06); se reportan crudos y ajustados por separado.
 */
function afinMejor(verdad: number[], visto: number[]) {
  if (verdad.length < 2 || visto.length < 2) return null;
  let mejor: { a: number; b: number; hits: number; cubre: number; med: number } | null = null;
  for (let b = 0.9; b <= 1.1001; b += 0.005) {
    for (let a = -0.06; a <= 0.0601; a += 0.0025) {
      const p = visto.map((v) => (v - a) / b);
      const hits = p.filter((x) => verdad.some((t) => Math.abs(t - x) <= DELTA)).length;
      const cubre = verdad.filter((t) => p.some((x) => Math.abs(t - x) <= DELTA)).length;
      const med = p.reduce((s, x) => s + Math.min(...verdad.map((t) => Math.abs(t - x))), 0) / p.length;
      if (!mejor || cubre > mejor.cubre || (cubre === mejor.cubre && hits > mejor.hits) || (cubre === mejor.cubre && hits === mejor.hits && med < mejor.med)) {
        mejor = { a: +a.toFixed(4), b: +b.toFixed(4), hits, cubre, med: +med.toFixed(4) };
      }
    }
  }
  return mejor;
}

function residuos(verdad: number[], visto: number[]) {
  if (!verdad.length || !visto.length) return null;
  const d = visto.map((v) => Math.min(...verdad.map((x) => Math.abs(x - v)))).sort((a, b) => a - b);
  return {
    n: d.length,
    min: +d[0].toFixed(4),
    mediana: +d[Math.floor(d.length / 2)].toFixed(4),
    max: +d[d.length - 1].toFixed(4),
    dentro: { delta: d.filter((x) => x <= DELTA).length, '2delta': d.filter((x) => x <= 2 * DELTA).length, '0.02': d.filter((x) => x <= 0.02).length },
  };
}

/**
 * Huella = separaciones entre rayas consecutivas. Es invariante al afín de la caja
 * (sólo se escala), así que compara marcos sin fingir un emparejamiento que el mapa
 * sin warp aún no permite. `k` = mediana de razones contra la separación más cercana.
 */
function huella(ys: number[]) {
  const s = [...ys].sort((a, b) => a - b).filter((v) => v >= 0 && v <= 1);
  return s.slice(1).map((y, i) => +(y - s[i]).toFixed(3));
}
function compararHuella(verdad: number[], visto: number[]) {
  const A = huella(verdad).filter((g) => g > 0.004), B = huella(visto).filter((g) => g > 0.004);
  if (!A.length || !B.length) return null;
  const razones = B.map((b) => b / A.reduce((m, a) => (Math.abs(a - b) < Math.abs(m - b) ? a : m), A[0]));
  const k = +razones.sort((x, y) => x - y)[Math.floor(razones.length / 2)].toFixed(3);
  const desviadas = B.filter((b) => !A.some((a) => Math.abs(b - a) <= Math.max(DELTA, 0.25 * a))).length;
  return { separacionesVerdad: A, separacionesVistas: B, k, desviadas };
}

/**
 * `auto` gira SOLO si hace falta: `loadImage` de @napi-rs/canvas ya aplica el tag EXIF,
 * así que girar a ciegas una foto vertical la tumbaría (medido: marco 1600x1200 con
 * caja de papel h>1, todo el EXIF ilegible). Se reporta lo que se hizo.
 */
async function lienzoDesde(ruta: string, auto: boolean) {
  const src = await loadImage(ruta);
  const d = src as { width: number; height: number };
  const girar = auto && d.width > d.height;
  const w = girar ? d.height : d.width;
  const h = girar ? d.width : d.height;
  const alto = Math.round((h * ANCHO) / w);
  const cv = createCanvas(ANCHO, alto);
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D & {
    drawImage: (i: object, x: number, y: number, ww: number, hh: number) => void;
    translate: (x: number, y: number) => void;
    rotate: (rad: number) => void;
  };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, ANCHO, alto);
  if (girar) {
    ctx.translate(alto, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(src, 0, 0, ANCHO, alto);
  } else {
    ctx.drawImage(src, 0, 0, ANCHO, alto);
  }
  return { cv, bruto: { w: d.width, h: d.height }, girado: girar };
}

/** Escala del sidecar al marco del canvas: ejes por separado (los `dims` son del análisis). */
function escalaLineas(l: any[], sx: number, sy: number) {
  const en = (b: number[]) => [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy];
  return l.map((x) => ({ ...x, bbox: en(x.bbox), palabras: (x.palabras ?? []).map((p: any) => ({ ...p, bbox: en(p.bbox) })) }));
}

/** Caja del papel dentro del marco EXIF, estimada del bbox del OCR de ESA foto. */
function cajaPapel(lines: any[]) {
  if (!lines.length) return { x: 0, y: 0, w: 1, h: 1 };
  const x0 = Math.min(...lines.map((l) => l.bbox[0]));
  const y0 = Math.min(...lines.map((l) => l.bbox[1]));
  const x1 = Math.max(...lines.map((l) => l.bbox[2]));
  const y1 = Math.max(...lines.map((l) => l.bbox[3]));
  const mx = (x1 - x0) * 0.06, my = (y1 - y0) * 0.06;
  return { x: x0 - mx, y: y0 - my, w: x1 - x0 + 2 * mx, h: y1 - y0 + 2 * my };
}
const alMarco = (cv: HTMLCanvasElement, caja: RectNorm) => {
  const cl = (v: number) => Math.max(0, Math.min(1, v));
  const x0 = caja.x / cv.width, y0 = caja.y / cv.height;
  const x1 = (caja.x + caja.w) / cv.width, y1 = (caja.y + caja.h) / cv.height;
  return {
    caja: { x: cl(x0), y: cl(y0), w: cl(x1) - cl(x0), h: cl(y1) - cl(y0) },
    // Si el bbox desborda el marco, el papel está fuera de foto: la caja recortada
    // COMPRIME el mapeo a página, y eso hay que decirlo, no esconderlo con el clamp.
    desborda: x0 < 0 || y0 < 0 || x1 > 1 || y1 > 1,
  };
};
/** Zona de página → zona del marco EXIF (afín por la caja del papel). */
function mapear(z: RectNorm, p: RectNorm): RectNorm {
  return { x: p.x + z.x * p.w, y: p.y + z.y * p.h, w: z.w * p.w, h: z.h * p.h };
};
/** Reglas vistas en el marco EXIF → y de página (para comparar con la verdad). */
const despages = (ys: number[], p: RectNorm) => ys.map((y) => (y - p.y) / p.h);

/** Fusiona posiciones separadas menos de `minSep`. A 900 px el kernel V caza también
 *  troncos de letra: sin podar, una columna impresa y un palo de «1» dan la misma banda. */
function podar(xs: number[], minSep = 0.02) {
  const s = [...xs].sort((a, b) => a - b);
  const out: number[] = [];
  let grupo: number[] = [];
  for (const v of s) {
    if (grupo.length && v - grupo[grupo.length - 1] > minSep) { out.push(grupo[Math.floor(grupo.length / 2)]); grupo = []; }
    grupo.push(v);
  }
  if (grupo.length) out.push(grupo[Math.floor(grupo.length / 2)]);
  return out;
}

/**
 * Sonda de TINTA: perfil de proyección horizontal de una franja, sin pasar por el
 * kernel de apertura del motor. Sirve para separar las tres explicaciones de una raya
 * no recuperada — «no está impresa», «está impresa en otro sitio», «está impresa pero
 * la vía de píxel no la ve» — que el conteo del motor no puede distinguir por sí solo.
 * `hunde` = niveles de gris por debajo de la mediana de la franja.
 */
function sondaTinta(cv: HTMLCanvasElement, y0: number, y1: number, x0 = 0.08, x1 = 0.92, hunde = 24) {
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D & {
    getImageData: (x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray };
  };
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const { data } = img;
  const px0 = Math.round(x0 * cv.width), px1 = Math.round(x1 * cv.width);
  const gris = (ry: number, px: number) => {
    const o = (ry * cv.width + px) * 4;
    return 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  };
  const media = (ry: number) => {
    let s = 0;
    for (let px = px0; px < px1; px++) s += gris(ry, px);
    return s / (px1 - px0);
  };
  const r0 = Math.max(0, Math.round(y0 * cv.height)), r1 = Math.min(cv.height - 1, Math.round(y1 * cv.height));
  const rows: [number, number][] = [];
  for (let ry = r0; ry <= r1; ry++) rows.push([ry, media(ry)]);
  const fondo = rows.map(([, v]) => v).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  // Criterio de tinta del motor, LLAMANDO a su función: `adaptiveThresholdInv` es gaussiano
  // (σ = 0,3·((31−1)·0,5−1)+0,8 = 5,0) con `gray <= round(blur) − 12` (`imageproc.ts:71-103`,
  // invocada en `tabla-imagen.ts:65`). Emularla con media de caja daría otra racha. Única
  // diferencia declarada: el motor binariza el RECORTE de la zona (ventanas truncadas en su
  // borde) y aquí se binariza el lienzo completo.
  const W = cv.width, HH = cv.height;
  const bin = adaptiveThresholdInv(grayFromImageData(img), W, HH, 31, 12);
  const oscuro = (x: number, y: number) => bin.data[y * W + x] === 1;
  const picos: { y: number; hunde: number; grosorPx: number; cubre: number; tramoMax: number; tramoBin: number }[] = [];
  for (let i = 1; i < rows.length - 1; i++) {
    const [ry, v] = rows[i];
    if (fondo - v < hunde || v > rows[i - 1][1] || v > rows[i + 1][1]) continue;
    let g2 = 1;
    while (i - g2 >= 0 && fondo - rows[i - g2][1] >= hunde) g2++;
    while (i + g2 < rows.length && fondo - rows[i + g2][1] >= hunde) g2++;
    const y = ry / cv.height;
    if (picos.some((p) => Math.abs(p.y - y) < 4 / cv.height)) continue;
    // Cobertura de la FILA del pico, no el promedio de la franja: la vía de píxel abre
    // con un kernel de 0,45 del ANCHO de zona, así que lo que decide si ve una raya es su
    // tramo continuo, no su profundidad media.
    let oscuros = 0, racha = 0, rachaMax = 0, rachaB = 0, rachaBMax = 0;
    for (let px = px0; px < px1; px++) {
      const g = gris(ry, px);
      if (fondo - g >= hunde) { oscuros++; racha++; if (racha > rachaMax) rachaMax = racha; } else racha = 0;
      if (oscuro(px, ry)) { rachaB++; if (rachaB > rachaBMax) rachaBMax = rachaB; } else rachaB = 0;
    }
    picos.push({
      y: +y.toFixed(4), hunde: +(fondo - v).toFixed(1), grosorPx: g2,
      cubre: +(oscuros / (px1 - px0)).toFixed(3), tramoMax: +(rachaMax / (px1 - px0)).toFixed(3),
      tramoBin: +(rachaBMax / (px1 - px0)).toFixed(3),
    });
  }
  return { fondo: +fondo.toFixed(1), franja: [+y0.toFixed(3), +y1.toFixed(3)], umbral: hunde, picos, perfil: rows.map(([ry, v]) => [+(ry / cv.height).toFixed(4), +v.toFixed(1)]) };
}

/**
 * Racha continua de tinta que ve el MOTOR en el recorte de una zona: réplica de
 * `binarizarZona` (`tabla-imagen.ts:51-67`) — mismo crop, misma `adaptiveThresholdInv`
 * — y máximo tramo horizontal en las filas de la raya. Es el número comparable con `kH`.
 */
function rachaEnRecorte(cv: HTMLCanvasElement, z: RectNorm, ry: number) {
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D & {
    getImageData: (x: number, y: number, w: number, h: number) => ImageData;
  };
  const x0 = Math.max(0, Math.floor(z.x * cv.width)), y0 = Math.max(0, Math.floor(z.y * cv.height));
  const x1 = Math.min(cv.width, Math.ceil((z.x + z.w) * cv.width)), y1 = Math.min(cv.height, Math.ceil((z.y + z.h) * cv.height));
  const zw = x1 - x0, zh = y1 - y0;
  if (zw < 60 || zh < 60) return null;
  const bin = adaptiveThresholdInv(grayFromImageData(ctx.getImageData(x0, y0, zw, zh)), zw, zh, 31, 12);
  // El motor agrupa bandas de hasta GROSOR_MAX=12 filas y `bandasDesdePerfil` puede abrir en
  // cualquiera de ellas; la fila más oscura del perfil no siempre es la que pasa la apertura, así
  // que se barría ±6 en vez de ±2 (medido: la regla devuelta cae 4-6 filas sobre el pico).
  let mejor = 0;
  for (let f = Math.max(0, ry - y0 - 6); f <= Math.min(zh - 1, ry - y0 + 6); f++) {
    let cur = 0;
    for (let x = 0; x < zw; x++) {
      if (bin.data[f * zw + x]) { cur++; if (cur > mejor) mejor = cur; } else cur = 0;
    }
  }
  return { racha: mejor, kH: Math.max(24, Math.round(zw * 0.45)) | 1, zw };
}

const MARCOS = listo('marco', 'ref,exif,app');
const SONDA = listo('sonda', '').map(Number).filter((n) => !Number.isNaN(n));
const HUNDE = Number(arg('hunde', '24'));
const CV_CACHE = new Map<string, HTMLCanvasElement>();
const salida: any = { molde: molde.nombre, v: molde.version, delta: DELTA, holgura: HOLGURA, zonas: {}, marcos: {}, controles: {} };

console.log(`molde ${molde.nombre} v${molde.version} · ${ZONAS.length} zonas derivadas de los grupos:`);
for (const [g, z] of ZONAS) console.log(`  ${g.padEnd(22)} x ${z.x.toFixed(3)}..${(z.x + z.w).toFixed(3)}  y ${z.y.toFixed(3)}..${z.y + z.h}`);
ZONAS.forEach(([g, z]) => (salida.zonas[g] = z));

// ---------- verdad: hoja de referencia ----------
let verdad: number[] = [];
let verdadX: number[] = [];
const VERDAD_X: Record<string, number[]> = {};
if (MARCOS.includes('ref') && existsSync(REF_PNG)) {
  const { cv } = await lienzoDesde(REF_PNG, false);
  CV_CACHE.set('ref', cv);
  const ocr = JSON.parse(readFileSync(REF_PNG.replace(/\.png$/, '.ocr.json'), 'utf8'));
  const lines = ocr.lineas ?? [];
  const dims = { w: cv.width, h: cv.height };
  console.log(`\n##### MARCO ref (${cv.width}x${cv.height}) — verdad del formato`);
  const todas: Set<number> = new Set();
  for (const [g, z] of ZONAS) {
    const m = medir(cv, z, lines, dims);
    m.yReglas.forEach((y) => todas.add(Math.round(y * 1000) / 1000));
    VERDAD_X[g] = podar(m.xCols);
    console.log(`  ${g.padEnd(22)} senal=${m.senal.padEnd(7)} H=${String(m.yReglas.length).padStart(2)} V=${String(m.xCols.length).padStart(2)} grosorMax=${m.grosorMax.toFixed(4)} extentoMin=${m.extentoMin.toFixed(2)} matriz=${m.matriz} celdasTexto=${m.celdasConTexto}`);
    console.log(`     y=${m.yReglas.map((v) => v.toFixed(3)).join(' ') || '—'} | x=${m.xCols.map((v) => v.toFixed(3)).join(' ') || '—'}`);
    salida.marcos[`ref:${g}`] = m;
  }
  // y la página completa, para la trampa del kernel
  const pg = medir(cv, { x: 0, y: 0, w: 1, h: 1 }, lines, dims);
  console.log(`  ${'PÁGINA COMPLETA'.padEnd(22)} senal=${pg.senal.padEnd(7)} H=${pg.yReglas.length} V=${pg.xCols.length} grosorMax=${pg.grosorMax.toFixed(4)} extentoMin=${pg.extentoMin.toFixed(2)} matriz=${pg.matriz}`);
  salida.marcos['ref:PÁGINA'] = pg;
  verdad = [...todas].sort((a, b) => a - b);
  salida.verdad = { yReglas: verdad.length, ys: verdad };
  console.log(`  VERDAD: ${verdad.length} posiciones de raya · ${verdad.map((v) => v.toFixed(3)).join(' ')}`);
  const unionX = podar(Object.values(VERDAD_X).flat());
  verdadX = unionX;
  salida.verdad.xPorZona = VERDAD_X;
  salida.verdad.xCols = unionX;
  console.log(`  VERDAD X (podada a ≥0,02): ${unionX.length} · ${JSON.stringify(VERDAD_X)}`);
} else if (MARCOS.includes('ref')) console.log(`\nsin referencia en ${REF_PNG}`);

// ---------- fotos reales ----------
if (MARCOS.includes('exif') && existsSync(DIR_FOTOS)) {
  const fotos = readdirSync(DIR_FOTOS).filter((f) => /\.jpe?g$/i.test(f)).sort();
  for (const f of fotos) {
    const { cv, bruto, girado } = await lienzoDesde(join(DIR_FOTOS, f), true);
    const scRuta = join(DIR_SIDECARS, f.replace(/\.jpe?g$/i, '') + '.sidecar.json');
    const sc = existsSync(scRuta) ? JSON.parse(readFileSync(scRuta, 'utf8')) : null;
    const sx = cv.width / (sc?.dims?.w ?? cv.width), sy = cv.height / (sc?.dims?.h ?? cv.height);
    const lines = sc ? escalaLineas(sc.lineas ?? [], sx, sy) : [];
    const { caja: p, desborda } = alMarco(cv, cajaPapel(lines));
    console.log(`\n##### MARCO exif ${f} · decode ${bruto.w}x${bruto.h} ${girado ? '→ girado 90°' : '(ya vertical)'} · canvas ${cv.width}x${cv.height} · sidecar ${sc?.dims?.w ?? '—'}x${sc?.dims?.h ?? '—'} (k ${sx.toFixed(3)}x${sy.toFixed(3)})${sc ? '' : ' SIN SIDECAR'} · caja del papel x ${p.x.toFixed(3)}..${(p.x + p.w).toFixed(3)} y ${p.y.toFixed(3)}..${(p.y + p.h).toFixed(3)}${desborda ? ' DESBORDA (papel fuera de foto → mapeo a página comprimido)' : ''}`);
    const vistas: Set<number> = new Set();
    for (const [g, z] of ZONAS) {
      const m = medir(cv, mapear(z, p), lines, { w: cv.width, h: cv.height });
      const enPagina = despages(m.yReglas, p).sort((a, b) => a - b);
      enPagina.forEach((y) => vistas.add(Math.round(y * 1000) / 1000));
      const res = residuos(verdad, enPagina);
      console.log(`  ${g.padEnd(22)} senal=${m.senal.padEnd(7)} H=${String(m.yReglas.length).padStart(2)} V=${String(m.xCols.length).padStart(2)} grosorMax=${m.grosorMax.toFixed(4)} extentoMin=${m.extentoMin.toFixed(2)} matriz=${m.matriz} celdasTexto=${m.celdasConTexto} | verdad Δ≤${DELTA}: ${verdad.length ? emparejar(verdad, enPagina) : 'n/d'}${res ? ` · residuo min ${res.min} med ${res.mediana} máx ${res.max}` : ''}`);
      console.log(`     y(página)=${enPagina.map((v) => v.toFixed(3)).join(' ') || '—'} | x=${m.xCols.map((v) => v.toFixed(3)).join(' ') || '—'}`);
      salida.marcos[`exif:${f}:${g}`] = { ...m, yPagina: enPagina, emparejadas: verdad.length ? emparejar(verdad, enPagina) : null, residuos: res };
    }
    const ys = [...vistas].sort((a, b) => a - b);
    const afin = afinMejor(verdad, ys);
    console.log(`  RESUMEN ${f}: ${ys.length} posiciones vistas (unión de zonas) · crudo Δ≤${DELTA} ${emparejar(verdad, ys)} · residuos ${JSON.stringify(residuos(verdad, ys))} · huella ${JSON.stringify(compararHuella(verdad, ys))}`);
    console.log(`  ${''.padEnd(9)}afín ${JSON.stringify(afin)} · Δ≤${DELTA} tras alinear: cubre ${afin ? afin.cubre : 'n/d'}/${verdad.length} · cruces ${afin ? afin.hits : 'n/d'}/${ys.length}`);
    salida.marcos[`exif:${f}··resumen`] = {
      posiciones: ys, emparejadas: emparejar(verdad, ys), residuos: residuos(verdad, ys), huella: compararHuella(verdad, ys), afin,
    };
    salida.marcos[`exif:${f}:·marco`] = {
      decodificado: bruto, girado, canvas: { w: cv.width, h: cv.height },
      sidecar: sc?.dims ?? null, escala: { sx, sy }, cajaPapel: p, desborda: desborda || null, lineasOcr: lines.length,
    };
  }
} else if (MARCOS.includes('exif')) console.log(`\nsin fotos en ${DIR_FOTOS}`);

// ---------- raster de la app (última palabra) ----------
if (MARCOS.includes('app')) {
  if (!existsSync(DIR_RASTERS)) {
    console.log(`\n##### MARCO app: SIN RASTERS en ${DIR_RASTERS} — la app es la última palabra; este marco queda PENDIENTE, no se sustituye por el EXIF.`);
    salida.marcos['app'] = 'pendiente';
  } else {
    for (const f of readdirSync(DIR_RASTERS).filter((x) => /\.(png|jpe?g)$/i.test(x)).sort()) {
      const { cv } = await lienzoDesde(join(DIR_RASTERS, f), false);
      CV_CACHE.set('app:' + f, cv);
      console.log(`\n##### MARCO app ${f} (${cv.width}x${cv.height}) — raster warpeado que evaluó la app`);
      const vistas: Set<number> = new Set();
      const vistasX: Set<number> = new Set();
      for (const [g, z] of ZONAS) {
        const m = medir(cv, z, [], { w: cv.width, h: cv.height });
        m.yReglas.forEach((y) => vistas.add(Math.round(y * 1000) / 1000));
        const res = residuos(verdad, m.yReglas);
        const px = podar(m.xCols), cx = emparejar(VERDAD_X[g] ?? [], px);
        px.forEach((x) => vistasX.add(Math.round(x * 1000) / 1000));
        console.log(`  ${g.padEnd(22)} senal=${m.senal.padEnd(7)} H=${String(m.yReglas.length).padStart(2)} V=${String(m.xCols.length).padStart(2)}→${String(px.length).padStart(2)} podadas grosorMax=${m.grosorMax.toFixed(4)} extentoMin=${m.extentoMin.toFixed(2)} | verdad Δ≤${DELTA}: ${verdad.length ? emparejar(verdad, m.yReglas) : 'n/d'} · cols ${cx}${res ? ` · residuo min ${res.min} med ${res.mediana} máx ${res.max}` : ''}`);
        console.log(`     y=${m.yReglas.map((v) => v.toFixed(3)).join(' ') || '—'} | x=${m.xCols.map((v) => v.toFixed(3)).join(' ') || '—'}`);
        salida.marcos[`app:${f}:${g}`] = { ...m, xPodadas: px, emparejadas: verdad.length ? emparejar(verdad, m.yReglas) : null, emparejadasCols: cx, residuos: res };
      }
      const ys = [...vistas].sort((a, b) => a - b);
      const xs = [...vistasX].sort((a, b) => a - b);
      const afin = afinMejor(verdad, ys);
      const afinX = afinMejor(verdadX, xs);
      console.log(`  RESUMEN ${f}: ${ys.length} posiciones · crudo Δ≤${DELTA} ${emparejar(verdad, ys)} · residuos ${JSON.stringify(residuos(verdad, ys))} · huella ${JSON.stringify(compararHuella(verdad, ys))}`);
      console.log(`         · afín Y ${JSON.stringify(afin)} → cubre ${afin ? afin.cubre : 'n/d'}/${verdad.length} · cruces ${afin ? afin.hits : 'n/d'}/${ys.length} (Δ≤${DELTA} tras alinear el mapa)`);
      console.log(`         · columnas: ${xs.length} vistas · crudo ${emparejar(verdadX, xs)} · afín X ${JSON.stringify(afinX)} → cubre ${afinX ? afinX.cubre : 'n/d'}/${verdadX.length}`);
      salida.marcos[`app:${f}··resumen`] = { canvas: { w: cv.width, h: cv.height }, posiciones: ys, columnas: xs, emparejadas: emparejar(verdad, ys), residuos: residuos(verdad, ys), huella: compararHuella(verdad, ys), afin, afinX };
    }
  }
}

// ---------- sonda de tinta: ¿dónde está realmente la raya no recuperada? ----------
if (SONDA.length) {
  salida.sondas = {};
  const BAJO = Number(arg('bajo', '0.20')), ALTO = Number(arg('alto', '0.10'));
  const contiene = (y: number) => ZONAS.filter(([, z]) => y >= z.y - 1e-9 && y <= z.y + z.h + 1e-9).map(([g]) => g);
  for (const p of SONDA) {
    const zonasQ = contiene(p);
    const kHdeclarado = zonasQ.map((g) => { const w = ZONAS.find(([n]) => n === g)![1].w; return `${g} (ancho ${w.toFixed(2)}): ${Math.max(24, Math.round(w * ANCHO * 0.45)) | 1}px`; }).join(' · ');
    console.log(`\n##### SONDA de tinta · raya-verdad y=${p.toFixed(3)} del marco de página · zonas que la contienen: ${zonasQ.join(' + ') || 'NINGUNA'} · el kernel H exige tramo continuo ≥0,45×ancho de zona${kHdeclarado ? ' → ' + kHdeclarado : ''}`);
    for (const [clave, cv] of CV_CACHE) {
      const afin = (clave === 'ref' ? { a: 0, b: 1 } : salida.marcos[`app:${clave.slice(4)}··resumen`]?.afin) ?? { a: 0, b: 1 };
      const esperado = afin.a + afin.b * p;
      const s = sondaTinta(cv, esperado - ALTO, esperado + BAJO, 0.08, 0.92, HUNDE);
      const aPagina = (y: number) => (y - afin.a) / afin.b;
      const picos = s.picos.map((q) => ({ ...q, yPagina: +aPagina(q.y).toFixed(4), buscada: Math.abs(aPagina(q.y) - p) <= DELTA }))
        .sort((x, y) => y.hunde - x.hunde);
      console.log(`  ${clave.padEnd(22)} afín a=${afin.a} b=${afin.b} · esperado en el marco ${esperado.toFixed(3)} · fondo ${s.fondo} gris · ${picos.length} hundimientos`);
      const kpx = Math.max(24, Math.round(Math.round(0.9 * cv.width) * 0.45)) | 1;
      for (const q of picos.slice(0, Number(arg('top', '5')))) console.log(`     y=${q.y.toFixed(3)} (página ${q.yPagina.toFixed(3)}) · hunde ${q.hunde} · grosor ${q.grosorPx}px · cubre ${(q.cubre * 100).toFixed(0)}% · tramo gris ${(q.tramoMax * 100).toFixed(0)}% · tramo BINARIO ${(q.tramoBin * 100).toFixed(0)}% = ${Math.round(q.tramoBin * 0.84 * ANCHO)}px ${Math.round(q.tramoBin * 0.84 * ANCHO) >= kpx ? '✔ pasa el kernel' : `✘ no llega a los ${kpx}px que exige la apertura (ventana = 0,45 × 0,9 × ${ANCHO})`} · ${q.buscada ? 'LA raya buscada' : `Δ ${(q.yPagina - p).toFixed(3)}`}`);
      // ¿Es la ANCHURA de la zona lo que hunde la raya? El kernel es 0,45 del ancho, así que
      // medir por sub-zona (una columna de la tabla) baja la exigencia sin tocar ningún
      // umbral del motor. Se re-mide el pico buscado con tres anchos, solo geometría.
      const objetivo = picos.find((q) => q.buscada) ?? picos[0];
      const anchos = listo('anchos', '0.9,0.45,0.25').map(Number);
      const re: Record<string, { senal: string; ys: number[]; racha: number | null; kH: number | null }> = {};
      if (objetivo) {
        for (const aw of anchos) {
          const zz: RectNorm = { x: 0.05, y: Math.max(0, Math.min(1 - 0.12, objetivo.y - 0.06)), w: aw, h: 0.12 };
          const m = medir(cv, zz, [], { w: cv.width, h: cv.height });
          const rc = rachaEnRecorte(cv, zz, Math.round(objetivo.y * cv.height));
          re[`${aw}`] = { senal: m.senal, ys: m.yReglas.map((v) => +v.toFixed(3)), racha: rc?.racha ?? null, kH: rc?.kH ?? null };
        }
        console.log(`     re-medida del pico buscado (y=${objetivo.y.toFixed(3)}) según el ANCHO de la zona → ${anchos.map((aw) => `ancho ${aw}: ${re[`${aw}`].senal} H=${re[`${aw}`].ys.length}${re[`${aw}`].ys.length ? ` [${re[`${aw}`].ys.join(' ')}]` : ''} · racha del recorte ${re[`${aw}`].racha}px vs kH ${re[`${aw}`].kH}`).join('\n       ')}`);
      }
      salida.sondas[`${clave}@${p}`] = { afin, esperado: +esperado.toFixed(4), contieneZonas: zonasQ, kpx, ...s, picos, objetivo: objetivo?.y ?? null, remedida: re };
    }
  }
}

// ---------- controles (falsos positivos y sensibilidad) ----------
const limpio = lienzo(ANCHO, 1200, 255);
const conReglas = lienzo(ANCHO, 1200, 255);
regla(conReglas, 360, 0, 120, 1200);
regla(conReglas, 480, 0, 120, 1200);
const zLlena = { x: 0.05, y: 0.2, w: 0.9, h: 0.35 };
const cLimpio = medir(comoCanvas(limpio), zLlena, [], { w: ANCHO, h: 1200 });
const cReglas = medir(comoCanvas(conReglas), zLlena, [], { w: ANCHO, h: 1200 });

/**
 * Controles de COLUMNA: sin ellos, cualquier V=0 es ininterpretable (podría ser papel
 * sin bordes o ceguera del arnés). Verticales de 2 px a x 0,40 y 0,70 de la página, con
 * alto fracción de la zona. El kernel V abre a 0,30 del alto de zona ⇒ una raya de
 * 0,40 debe verse y una de 0,20 NO: eso acota la longitud mínima real de una división.
 */
const XS_COL = [0.35, 0.6, 0.85];
function lienzoConVerticales(altoFractions: number[]) {
  const cv = createCanvas(ANCHO, 1200);
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, ANCHO, 1200);
  ctx.fillStyle = '#111';
  const zY0 = zLlena.y * 1200, zH = zLlena.h * 1200;
  altoFractions.forEach((f, i) => {
    ctx.fillRect(Math.round(XS_COL[i] * ANCHO), Math.round(zY0), 2, Math.round(zH * f));
  });
  return cv;
}
const cColumnaLlena = medir(lienzoConVerticales([0.4, 1]), zLlena, [], { w: ANCHO, h: 1200 });
const cColumnaCorta = medir(lienzoConVerticales([0.15, 1]), zLlena, [], { w: ANCHO, h: 1200 });
const cColumnaMixta = medir(lienzoConVerticales([0.15, 1, 1]), zLlena, [], { w: ANCHO, h: 1200 });

console.log(`\n##### CONTROLES`);
console.log(`  papel limpio       → H=${cLimpio.yReglas.length} V=${cLimpio.xCols.length} senal=${cLimpio.senal}  (esperado 0 · 0 · ninguno)`);
console.log(`  2 rayas H sintéticas → H=${cReglas.yReglas.length} senal=${cReglas.senal} y=${cReglas.yReglas.map((v) => v.toFixed(3)).join(' ')} (esperado 2 · 0,301 y 0,401)`);
console.log(`  vertical al 40% + completa → V=${cColumnaLlena.xCols.length} x=${cColumnaLlena.xCols.map((v) => v.toFixed(3)).join(' ')} (esperado 2 en 0,351 y 0,601: el kernel V abre a 0,30 del alto de zona)`);
console.log(`  vertical al 15% + completa → V=${cColumnaCorta.xCols.length} (esperado 0, NO 1: el gate de tabla-imagen.ts:143-146 descarta la señal si NINGÚN eje llega a 2 — aquí hay 0 filas y 1 columna. OJO: con ≥2 filas la columna única SÍ sobrevive, medido 2H+1V → filas 2 · columnas 1 · senal bordes)`);
console.log(`  al 15% + 2 completas → V=${cColumnaMixta.xCols.length} x=${cColumnaMixta.xCols.map((v) => v.toFixed(3)).join(' ')} (esperado 2 en 0,601 y 0,851: la corta cae, el par sobrevive)`);
salida.controles = {
  limpio: { H: cLimpio.yReglas.length, V: cLimpio.xCols.length, senal: cLimpio.senal },
  rayas: { H: cReglas.yReglas.length, ys: cReglas.yReglas, senal: cReglas.senal },
  columnaMedia: { V: cColumnaLlena.xCols.length, xs: cColumnaLlena.xCols },
  columnaCorta: { V: cColumnaCorta.xCols.length, xs: cColumnaCorta.xCols },
  columnaMixta: { V: cColumnaMixta.xCols.length, xs: cColumnaMixta.xCols },
};

// ---------- vía de PALABRAS OCR: ¿identify la tabla del comprador y sus divisiones? ----------
// r15. `detectarTabla` (vía palabras, sin canvas) sobre la zona del grupo, con margen
// anisotrópico (A3), skew intra-línea estimado del propio OCR (C1) y pasada corregida que
// recalcula `line.bbox` como envolvente de las palabras rotadas (C2: el filtro de zona y los
// renglones salen del bbox de LÍNEA, `tabla-detect.ts:160-168,176-185,199-202` — rotar solo
// palabras dejaría los renglones agrupados con el centro-y crudo). Orden fijo skew → afín
// (A1): en la pasada corregida el afín se re-ajusta por marco (barrido existente).
const TABLA_ON = process.argv.includes('--tabla-comprador');
const GRUPO_TABLA = (() => { const v = arg('tabla-comprador'); return v && !v.startsWith('--') ? v : 'Datos del comprador'; })();
const MARGEN_X = Number(arg('margen-x', '0.02'));
const MARGEN_Y = Number(arg('margen-y', '0.005'));

type Pal = { texto: string; conf?: number; bbox: number[] };
type Linea = { bbox: number[]; palabras: Pal[] };
const c01 = (v: number) => Math.max(0, Math.min(1, v));

/** Envolvente [x0,y0,x1,y1] de varias cajas. */
function envBox(boxes: number[][]): number[] {
  return [
    Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3])),
  ];
}
/** Rota una caja θ rad alrededor de (cx,cy); devuelve la envolvente de sus 4 esquinas. */
function rotarBox(b: number[], t: number, cx: number, cy: number): number[] {
  const c = Math.cos(t), s = Math.sin(t);
  const pts = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => {
    const dx = x - cx, dy = y - cy;
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  });
  // envBox lee b[2]/b[3]: cada esquina entra como caja degenerada [x,y,x,y].
  return envBox(pts.map((p) => [p[0], p[1], p[0], p[1]]));
}
/** C1: skew por línea — pendiente primera→última palabra de las líneas con span ≥ 0,10 de
 *  la zona; θ = mediana (robusta a líneas de 2 palabras contiguas). <2 líneas → no estimable. */
function thetaIntraLinea(lines: Linea[], zona: RectNorm, dims: { w: number; h: number }) {
  const spanMin = 0.1 * zona.w * dims.w;
  const pend: number[] = [];
  for (const l of lines) {
    const ws = (l.palabras ?? []).filter((p) => p.texto.trim() !== '').sort((a, b) => a.bbox[0] - b.bbox[0]);
    if (ws.length < 2) continue;
    const ca = (ws[0].bbox[0] + ws[0].bbox[2]) / 2, ya = (ws[0].bbox[1] + ws[0].bbox[3]) / 2;
    const cb = (ws[ws.length - 1].bbox[0] + ws[ws.length - 1].bbox[2]) / 2, yb = (ws[ws.length - 1].bbox[1] + ws[ws.length - 1].bbox[3]) / 2;
    if (cb - ca < spanMin) continue;
    pend.push((yb - ya) / (cb - ca));
  }
  if (pend.length < 2) return { theta: null as number | null, fuente: 'no_estimable' as const, n: pend.length, pend: pend.map((v) => +v.toFixed(5)) };
  const s = [...pend].sort((x, y) => x - y);
  return { theta: s[Math.floor(s.length / 2)], fuente: 'intra_linea' as const, n: pend.length, pend: pend.map((v) => +v.toFixed(5)) };
}
/** Pasada corregida (C2): rota palabras Y línea (envolvente) y la zona, alrededor del centro. */
function pasadaCorregida(lines: Linea[], zona: RectNorm, dims: { w: number; h: number }, theta: number) {
  const cx = (zona.x + zona.w / 2) * dims.w, cy = (zona.y + zona.h / 2) * dims.h;
  const t = -theta;
  const corr = lines.map((l) => {
    const wb = (l.palabras ?? []).map((p) => rotarBox(p.bbox, t, cx, cy));
    return { ...l, bbox: wb.length ? envBox(wb) : rotarBox(l.bbox, t, cx, cy), palabras: (l.palabras ?? []).map((p, i) => ({ ...p, bbox: wb[i] })) };
  });
  const zb = rotarBox([zona.x * dims.w, zona.y * dims.h, (zona.x + zona.w) * dims.w, (zona.y + zona.h) * dims.h], t, cx, cy);
  return { lines: corr, zona: { x: c01(zb[0] / dims.w), y: c01(zb[1] / dims.h), w: (zb[2] - zb[0]) / dims.w, h: (zb[3] - zb[1]) / dims.h } };
}
/** Réplica del filtro de zona de `detectarTabla` (:160-168) para contar materia prima. */
function admitidas(lines: Linea[], zona: RectNorm, dims: { w: number; h: number }) {
  let nl = 0, np = 0;
  for (const l of lines) {
    const cx = (l.bbox[0] + l.bbox[2]) / 2, cy = (l.bbox[1] + l.bbox[3]) / 2;
    if (cx >= zona.x * dims.w && cx <= (zona.x + zona.w) * dims.w && cy >= zona.y * dims.h && cy <= (zona.y + zona.h) * dims.h) {
      nl++; np += (l.palabras ?? []).filter((p) => p.texto.trim() !== '').length;
    }
  }
  return { nl, np };
}
/** Resumen de la grilla: bandas de columna y de renglón + celdas solo en forma (regla 6). */
function resumenGrilla(mat: { filas: { rect: RectNorm; nPalabras: number; texto: string }[][]; nLineas: number; truncada: boolean } | null) {
  if (!mat) return null;
  const cols = mat.filas[0]?.length ?? 0;
  const bands = Array.from({ length: cols }, (_, j) => {
    let x0 = Infinity, x1 = -Infinity;
    for (const f of mat.filas) { x0 = Math.min(x0, f[j].rect.x); x1 = Math.max(x1, f[j].rect.x + f[j].rect.w); }
    return { x0: +x0.toFixed(4), x1: +x1.toFixed(4), cx: +((x0 + x1) / 2).toFixed(4) };
  });
  const renglones = mat.filas.map((f) => {
    let y0 = Infinity, y1 = -Infinity;
    for (const c of f) { y0 = Math.min(y0, c.rect.y); y1 = Math.max(y1, c.rect.y + c.rect.h); }
    return { y0: +y0.toFixed(4), y1: +y1.toFixed(4), cy: +((y0 + y1) / 2).toFixed(4) };
  });
  const celdas = mat.filas.flatMap((f, i) => f.map((c, j) => ({ i, j, rect: c.rect, nPalabras: c.nPalabras, largo: c.texto.length })));
  return { filas: mat.filas.length, cols, nLineas: mat.nLineas, truncada: mat.truncada, bands, renglones, celdas };
}
/** ¿En cuántas celdas cae un rect de página (contención ≥0,5 de su área)? */
function contencion(rectPag: RectNorm, grilla: ReturnType<typeof resumenGrilla>, aPagina: (r: RectNorm) => RectNorm) {
  if (!grilla) return 'fuera';
  const r = aPagina(rectPag);
  const hit = grilla.celdas.filter((c) => {
    const ix = Math.max(0, Math.min(r.x + r.w, c.rect.x + c.rect.w) - Math.max(r.x, c.rect.x));
    const iy = Math.max(0, Math.min(r.y + r.h, c.rect.y + c.rect.h) - Math.max(r.y, c.rect.y));
    return (ix * iy) / Math.max(1e-9, r.w * r.h) >= 0.5;
  });
  if (hit.length === 0) return 'fuera';
  if (hit.length === 1) return `${hit[0].i},${hit[0].j}`;
  return `multiple(${hit.map((c) => `${c.i},${c.j}`).join('|')})`;
}
/** Celda que contiene el CENTRO del rect: la `zona` declarada de un campo suele cruzar dos
 *  renglones, así que la contención por área la manda a «fuera» por construcción y el centro
 *  dice dónde cayó realmente la caja. */
function celdaPorCentro(rectPag: RectNorm, grilla: ReturnType<typeof resumenGrilla>, aPagina: (r: RectNorm) => RectNorm) {
  if (!grilla) return 'fuera';
  const r = aPagina(rectPag);
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const hit = grilla.celdas.find((c) => cx >= c.rect.x && cx <= c.rect.x + c.rect.w && cy >= c.rect.y && cy <= c.rect.y + c.rect.h);
  return hit ? `${hit.i},${hit.j}` : 'fuera';
}

if (TABLA_ON) {
  salida.tabla = { grupo: GRUPO_TABLA, margenX: MARGEN_X, margenY: MARGEN_Y, marcos: {}, controles: {} };
  const zonaPag = ZONAS.find(([g]) => g === GRUPO_TABLA)?.[1];
  if (!zonaPag) {
    console.log(`\n##### TABLA-PALABRAS: el grupo «${GRUPO_TABLA}» no está en el molde ${molde.version}`);
  } else {
    const campos = molde.campos.filter((c) => c.grupo === GRUPO_TABLA && c.ancla?.rect && c.zona);
    const verdadY: number[] = salida.marcos[`ref:${GRUPO_TABLA}`]?.yReglas ?? [];
    const verdadX: number[] = VERDAD_X[GRUPO_TABLA] ?? [];
    const zonaEstricta = { ...zonaPag };
    const zonaMargen = { x: c01(zonaPag.x - MARGEN_X), y: c01(zonaPag.y - MARGEN_Y), w: c01(zonaPag.x + zonaPag.w + MARGEN_X) - c01(zonaPag.x - MARGEN_X), h: c01(zonaPag.y + zonaPag.h + MARGEN_Y) - c01(zonaPag.y - MARGEN_Y) };
    console.log(`\n##### TABLA-PALABRAS · grupo «${GRUPO_TABLA}» · ${campos.length} campos · zona página x ${zonaPag.x.toFixed(3)}..${(zonaPag.x + zonaPag.w).toFixed(3)} y ${zonaPag.y.toFixed(3)}..${(zonaPag.y + zonaPag.h).toFixed(3)} · margen x ${MARGEN_X} / y ${MARGEN_Y} (A3)`);
    console.log(`  verdad píxel: ${verdadY.length} reglas y · ${verdadX.length} bandas x ${JSON.stringify(verdadX.map((v) => +v.toFixed(3)))}`);

    interface Frame { clave: string; lines: Linea[]; dims: { w: number; h: number }; zona: RectNorm; p: RectNorm | null; osd: number | null }
    const frames: Frame[] = [];
    if (existsSync(REF_PNG)) {
      const { cv } = await lienzoDesde(REF_PNG, false);
      const ocr = JSON.parse(readFileSync(REF_PNG.replace(/\.png$/, '.ocr.json'), 'utf8'));
      const sx = cv.width / (ocr.dims?.w ?? cv.width), sy = cv.height / (ocr.dims?.h ?? cv.height);
      frames.push({ clave: 'ref', lines: escalaLineas((ocr.lineas ?? []) as Linea[], sx, sy), dims: { w: cv.width, h: cv.height }, zona: zonaMargen, p: null, osd: null });
    }
    if (existsSync(DIR_FOTOS)) {
      for (const f of readdirSync(DIR_FOTOS).filter((x) => /\.jpe?g$/i.test(x)).sort()) {
        const { cv } = await lienzoDesde(join(DIR_FOTOS, f), true);
        const scRuta = join(DIR_SIDECARS, f.replace(/\.jpe?g$/i, '') + '.sidecar.json');
        const sc = existsSync(scRuta) ? JSON.parse(readFileSync(scRuta, 'utf8')) : null;
        const sx = cv.width / (sc?.dims?.w ?? cv.width), sy = cv.height / (sc?.dims?.h ?? cv.height);
        const lines = sc ? (escalaLineas((sc.lineas ?? []) as Linea[], sx, sy)) : [];
        const p = alMarco(cv, cajaPapel(lines)).caja;
        frames.push({ clave: `exif:${f}`, lines, dims: { w: cv.width, h: cv.height }, zona: mapear(zonaMargen, p), p, osd: sc?.osd_grados ?? null });
      }
    }
    if (!frames.length) console.log('  sin marcos con capa OCR (ref ni fotos) — nada que medir');

    for (const fr of frames) {
      const aPagina = (r: RectNorm): RectNorm => fr.p ? { x: (r.x * fr.dims.w - fr.p.x * fr.dims.w) / (fr.p.w * fr.dims.w), y: (r.y * fr.dims.h - fr.p.y * fr.dims.h) / (fr.p.h * fr.dims.h), w: r.w * fr.dims.w / (fr.p.w * fr.dims.w), h: r.h * fr.dims.h / (fr.p.h * fr.dims.h) } : r;
      const zonaStricFrame = fr.p ? mapear(zonaEstricta, fr.p) : zonaEstricta;
      const admStric = admitidas(fr.lines, zonaStricFrame, fr.dims);
      const admMargen = admitidas(fr.lines, fr.zona, fr.dims);
      console.log(`\n  --- ${fr.clave} · líneas admitidas zona estricta ${admStric.nl}/${fr.lines.length} (${admStric.np} palabras) · con margen ${admMargen.nl} (${admMargen.np} palabras) · ruido del margen: +${admMargen.nl - admStric.nl} líneas / +${admMargen.np - admStric.np} palabras`);
      for (const pasada of ['raw', 'skew'] as const) {
        let theta: number | null = null, fuente: string = '—', linesD = fr.lines, zonaD = fr.zona;
        if (pasada === 'skew') {
          const t = thetaIntraLinea(fr.lines, fr.zona, fr.dims);
          if (t.theta !== null) { theta = t.theta; fuente = t.fuente; }
          else if (fr.osd !== null && fr.osd !== 0) { theta = (fr.osd * Math.PI) / 180; fuente = 'osd'; }
          else { fuente = 'no_estimable'; }
          if (theta !== null) { const c = pasadaCorregida(fr.lines, fr.zona, fr.dims, theta); linesD = c.lines; zonaD = c.zona; }
          const t2 = thetaIntraLinea(fr.lines, fr.zona, fr.dims);
          console.log(`    θ ${fuente} ${theta === null ? '(no se corrige — no se finge 0)' : theta.toFixed(5)} · líneas con span≥0,10: ${t2.n} · pend ${JSON.stringify(t2.pend.slice(0, 4))}${fr.osd !== null ? ` · sidecar osd_grados ${fr.osd}` : ''}`);
        }
        const mat = detectarTabla(linesD as any, zonaD, fr.dims);
        const g = resumenGrilla(mat);
        const adm = admitidas(linesD, zonaD, fr.dims);
        const colsPag = g ? g.bands.map((b) => aPagina({ x: b.cx, y: 0, w: 0, h: 0 }).x).sort((a, b) => a - b) : [];
        const bordesPag = g ? g.renglones.flatMap((r) => [aPagina({ x: 0, y: r.y0, w: 0, h: 0 }).y, aPagina({ x: 0, y: r.y1, w: 0, h: 0 }).y]).sort((a, b) => a - b) : [];
        const centrosPag = g ? g.renglones.map((r) => aPagina({ x: 0, y: r.cy, w: 0, h: 0 }).y).sort((a, b) => a - b) : [];
        const afinX = afinMejor(verdadX, colsPag), afinY = afinMejor(verdadY, bordesPag);
        const midCentros = verdadY.slice(1).map((y, i) => (y + verdadY[i]) / 2);
        const afinC = afinMejor(midCentros, centrosPag);
        const cont: Record<string, unknown> = {};
        for (const c of campos) {
          const ar = c.ancla!.rect!, z = c.zona!;
          const az = { x: ar.x + z.x, y: ar.y + z.y, w: z.w, h: z.h };
          const ca = contencion(ar, g, aPagina), cz = contencion(az, g, aPagina);
          const caC = celdaPorCentro(ar, g, aPagina), czC = celdaPorCentro(az, g, aPagina);
          // La relación etiqueta→valor se evalúa con las celdas del CENTRO: la `zona` declarada
          // cruza renglones y la contención por área la manda a «fuera» por construcción.
          const pc = caC.match(/^(\d+),(\d+)$/), pzc = czC.match(/^(\d+),(\d+)$/);
          cont[c.id] = {
            ancla: ca, zona: cz, anclaCentro: caC, zonaCentro: czC,
            apilada: !!(pc && pzc && Math.abs(+pzc[1] - +pc[1]) === 1 && pzc[2] === pc[2]),
            adyacente: !!(pc && pzc && pc[1] === pzc[1] && Math.abs(+pzc[2] - +pc[2]) === 1),
          };
        }
        const rec = {
          marco: fr.clave, pasada, theta: theta === null ? null : +theta.toFixed(5), theta_fuente: fuente,
          lineasAdmitidas: adm.nl, palabrasAdmitidas: adm.np, margenX: MARGEN_X, margenY: MARGEN_Y,
          ruidoMargen: { lineas: admMargen.nl - admStric.nl, palabras: admMargen.np - admStric.np },
          celdas: g ? g.celdas.map((c) => ({ rect: c.rect, nPalabras: c.nPalabras, largo: c.largo })) : [],
          dxCols: { verdad: verdadX.map((v) => +v.toFixed(4)), vistos: colsPag.map((v) => +v.toFixed(4)), crudo: verdadX.length ? emparejar(verdadX, colsPag) : null, afin: afinX, cubreAfin: afinX ? afinX.cubre : null, residuos: residuos(verdadX, colsPag) },
          dyReglas: { verdad: verdadY.map((v) => +v.toFixed(4)), bordes: bordesPag.map((v) => +v.toFixed(4)), crudo: verdadY.length ? emparejar(verdadY, bordesPag) : null, afin: afinY, centros: { verdad: midCentros.map((v) => +v.toFixed(4)), vistos: centrosPag.map((v) => +v.toFixed(4)), afin: afinC } },
          contencionPorCampo: cont,
          // Geometría en coordenadas del canvas del marco, para el informe visual local (Temp):
          // `p` es la caja del papel en el canvas normalizado; con `dims` y `p` se reproduce
          // `aPagina` sin adivinar. Solo forma — cero texto (regla 6).
          dims: fr.dims, zona: { ...fr.zona }, p: fr.p,
          bandas: g?.bands ?? [], renglones: g?.renglones ?? [],
          notas: ['asignación palabra→celda por centro (tabla-detect.ts:230-234); el orden de lectura solo entra en el texto de exhibición (:237), que aquí se registra como largo'],
        };
        salida.tabla.marcos[`${fr.clave}@${pasada}`] = rec;
        console.log(`    ${pasada.padEnd(4)} → filas ${g?.filas ?? 0} · columnas ${g?.cols ?? 0} · palabras en celdas ${g ? g.celdas.filter((c) => c.nPalabras > 0).length : 0}/${g?.celdas.length ?? 0}`);
        console.log(`         x(página)=${colsPag.map((v) => v.toFixed(3)).join(' ') || '—'} crudo ${verdadX.length ? emparejar(verdadX, colsPag) : 'n/d'} · afin ${JSON.stringify(afinX)} cubre ${afinX ? afinX.cubre : 'n/d'}/${verdadX.length}`);
        console.log(`         y(página) renglones=${centrosPag.map((v) => v.toFixed(3)).join(' ') || '—'} · bordes Δ≤${DELTA} ${verdadY.length ? emparejar(verdadY, bordesPag) : 'n/d'} · afin ${JSON.stringify(afinY)} cubre ${afinY ? afinY.cubre : 'n/d'}/${verdadY.length}`);
        console.log(`         contención: ${Object.entries(cont).map(([k, v]) => `${k} ancla=${(v as any).ancla}/${(v as any).anclaCentro} zona=${(v as any).zona}/${(v as any).zonaCentro} apilada=${(v as any).apilada} ady=${(v as any).adyacente}`).join(' · ')}`);
      }
    }

    // ---------- controles sintéticos (palabras, cero papel) ----------
    const D = { w: 1600, h: 1200 };
    const zSyn: RectNorm = { x: 0.05, y: 0.15, w: 0.9, h: 0.35 };
    const pal = (t: string, x0: number, x1: number, y: number, hgt = 0.012): Pal => ({ texto: t, conf: 0.9, bbox: [x0 * D.w, y * D.h, x1 * D.w, (y + hgt) * D.h] });
    const lin = (...ps: Pal[]): Linea => ({ bbox: envBox(ps.map((p) => p.bbox)), palabras: ps });
    const corr = (lines: Linea[], t: number): Linea[] => {
      const cx = D.w / 2, cy = D.h / 2;
      return lines.map((l) => ({ bbox: envBox(l.palabras.map((p) => rotarBox(p.bbox, t, cx, cy))), palabras: l.palabras.map((p) => ({ ...p, bbox: rotarBox(p.bbox, t, cx, cy) })) }));
    };
    const correr = (lines: Linea[], zona: RectNorm) => resumenGrilla(detectarTabla(lines as any, zona, D));
    const c2x3 = [
      lin(pal('Etiqueta', 0.08, 0.18, 0.18), pal('Uno', 0.5, 0.6, 0.18)),
      lin(pal('Etiqueta', 0.08, 0.18, 0.26), pal('Dos', 0.5, 0.6, 0.26)),
      lin(pal('Etiqueta', 0.08, 0.18, 0.34), pal('Tres', 0.5, 0.6, 0.34)),
    ];
    const c124 = [
      lin(pal('Fila', 0.08, 0.3, 0.18), pal('ancha', 0.31, 0.9, 0.18)),
      lin(pal('Etiqueta', 0.08, 0.28, 0.26), pal('Valor', 0.45, 0.65, 0.26)),
      lin(pal('A', 0.08, 0.2, 0.34), pal('B', 0.32, 0.44, 0.34), pal('C', 0.56, 0.68, 0.34), pal('D', 0.8, 0.92, 0.34)),
    ];
    const c124apilada = [
      lin(pal('Fila', 0.08, 0.3, 0.18), pal('ancha', 0.31, 0.9, 0.18)),
      lin(pal('Etiqueta', 0.08, 0.28, 0.25), pal('Valor', 0.45, 0.65, 0.25)),
      lin(pal('cc', 0.08, 0.2, 0.27), pal('310', 0.45, 0.65, 0.27)),
      lin(pal('A', 0.08, 0.2, 0.33), pal('B', 0.32, 0.44, 0.33), pal('C', 0.56, 0.68, 0.33), pal('D', 0.8, 0.92, 0.33)),
      lin(pal('a', 0.08, 0.2, 0.35), pal('b', 0.32, 0.44, 0.35), pal('c', 0.56, 0.68, 0.35), pal('d', 0.8, 0.92, 0.35)),
    ];
    const cRot = corr(c2x3, (1 * Math.PI) / 180);
    const cAB = [
      lin(pal('Etiqueta', 0.1, 0.2, 0.2), pal('Etiqueta', 0.4, 0.5, 0.2), pal('Etiqueta', 0.7, 0.8, 0.2)),
      lin(pal('Valor', 0.1, 0.2, 0.28), pal('Valor', 0.4, 0.5, 0.28), pal('Valor', 0.7, 0.8, 0.28)),
    ];
    const cLarga = [
      lin(pal('a', 0.08, 0.2, 0.2), pal('b', 0.21, 0.33, 0.2), pal('c', 0.34, 0.47, 0.2), pal('d', 0.48, 0.61, 0.2), pal('e', 0.62, 0.75, 0.2), pal('f', 0.76, 0.9, 0.2)),
      lin(pal('g', 0.08, 0.2, 0.28), pal('h', 0.21, 0.33, 0.28), pal('i', 0.34, 0.47, 0.28), pal('j', 0.48, 0.61, 0.28), pal('k', 0.62, 0.75, 0.28), pal('l', 0.76, 0.9, 0.28)),
    ];
    const ctrl = (nombre: string, lines: Linea[], zona: RectNorm, esperado: string) => {
      const g = correr(lines, zona);
      const vacia = lines.length === 0;
      console.log(`  ${nombre.padEnd(34)} → filas ${g?.filas ?? 0} · columnas ${g?.cols ?? 0} (esperado: ${esperado})`);
      salida.tabla.controles[nombre] = {
        filas: g?.filas ?? 0, columnas: g?.cols ?? 0, esperado, vacia: vacia || undefined,
        nPalabrasCeldas: g ? g.celdas.filter((c) => c.nPalabras > 0).length : 0,
        // Misma geometría que los marcos, para el informe: cajas de palabra (solo rects), bbox de
        // línea, bandas, renglones y celdas. Cero texto (regla 6).
        dims: D, zona: { ...zona },
        palabras: lines.flatMap((l) => (l.palabras ?? []).map((p) => p.bbox)),
        lineas: lines.map((l) => l.bbox),
        bandas: g?.bands ?? [], renglones: g?.renglones ?? [], celdas: g?.celdas ?? [],
      };
    };
    console.log(`\n  CONTROLES de la vía por palabras (dims ${D.w}x${D.h}, zona sintética):`);
    ctrl('2x3 etiqueta/valor', c2x3, zSyn, '2 cols · 3 renglones');
    ctrl('1/2/4 cols por fila (misma línea)', c124, zSyn, 'colapso a 1 banda = hallazgo NO estructural (C3)');
    ctrl('1/2/4 cols apiladas (C3 voto)', c124apilada, zSyn, '≥2 renglones por hueco → el voto corta');
    ctrl('2x3 rotada 1° cruda', cRot, zSyn, 'measure');
    // pasada corregida del control rotado: θ intra-línea sobre el propio conjunto
    const tRot = thetaIntraLinea(cRot, zSyn, D);
    const cRotCorr = tRot.theta !== null ? resumenGrilla(detectarTabla(pasadaCorregida(cRot, zSyn, D, tRot.theta).lines as any, pasadaCorregida(cRot, zSyn, D, tRot.theta).zona, D)) : null;
    console.log(`  ${'2x3 rotada 1° + skew (θ ' + (tRot.theta ?? null) + ' ' + tRot.fuente + ')'.padEnd(34)} → filas ${cRotCorr?.filas ?? 0} · columnas ${cRotCorr?.cols ?? 0} (esperado: 2 cols · 3 renglones si el skew basta)`);
    salida.tabla.controles['2x3 rotada 1° + skew'] = {
      filas: cRotCorr?.filas ?? 0, columnas: cRotCorr?.cols ?? 0, theta: tRot.theta, fuente: tRot.fuente, esperado: '2 cols · 3 renglones',
      dims: D, zona: { ...zSyn },
      palabras: cRot.flatMap((l) => l.palabras.map((p) => p.bbox)), lineas: cRot.map((l) => l.bbox),
      bandas: cRotCorr?.bands ?? [], renglones: cRotCorr?.renglones ?? [], celdas: cRotCorr?.celdas ?? [],
    };
    ctrl('etiquetas línea A / valores B', cAB, zSyn, '3 cols · 2 renglones (por x, no por orden)');
    ctrl('zona vacía', [], zSyn, '0 filas (requisito duro; null del detector = 0/0)');
    ctrl('banda larga continua (2 líneas)', cLarga, zSyn, '1 columna (respaldo de banda única, A5)');
  }
}

const destino = arg('json', `${TEMP}/medicion-reticula.json`);
if (destino) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(destino, JSON.stringify(salida, null, 1), 'utf8');
  console.log(`\nJSON (solo geometría): ${destino}`);
}
