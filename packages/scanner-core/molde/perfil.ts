// PERFIL DE PROYECCIÓN: ¿la página llegó TUMBADADA? (2026-11-30).
//
// Por qué: `normalizarPagina` llamaba a `processImageDual(foto, quad, 0, …)` con
// rotación FIJA 0, así que una foto tomada con la hoja de lado sobre la mesa
// llegaba al OCR tumbada. Resultado medido en la corrida del dueño
// (comprobante-b-todo-mano-02.jpg): 0 líneas leídas → 0 anclas → 0 votos del
// arnés → los 9 campos en `referencia` y las 2 firmas en `fallback_no_verificado`
// — score 0 con el papel perfectamente visible.
//
// Qué mide: el texto impreso es una CEBRA horizontal — filas con tinta alternando
// con filas de blanco entre líneas. Si la página está tumbada 90°, la cebra está
// VERTICAL. Comparar la variabilidad (coeficiente de variación = desviación
// típica / media) de los perfiles de fila y de columna dice en qués el eje, SIN
// una sola pasada de OCR y sin modelo ninguno: es la misma señal que usa el
// `binarizeNoLines` del core para distinguir reglas de trazo, pero agregada.
//
// Qué NO hace: no decide SENTIDO (0 vs 180, o 90 vs 270). Eso solo lo sabe leer,
// y lo sondea el motor (`universal-engine.ts`, Fase 3.3 ampliada: OCR con la
// página rotada cuando el vocabulario de anclas no aparece). Aquí se elige eje;
// el motor elige sentido. Por eso esta función solo devuelve 0 o 90.

import { grayFromImageData, otsuThreshold } from './imageproc';

/** Muestreo de la rejilla: 2 deja ~4× menos píxeles y el perfil es idéntico en
 *  un documento de 1000 px de ancho (cada fila muestreada sigue tiene ~500 px). */
const PASO = 2;
/** Piso de tinta de la página: sobre papel casi en blanco el perfil es ruido y
 *  no se decide nada (mejor no rotar). */
const TINTA_MINIMA = 0.004;
/** Desnivel mínimo del perfil dominante (unidades de CV) para declarar eje. */
const CV_MINIMO = 0.5;
/** Cuánto tiene que ganar un perfil al otro para mover la imagen. */
const RAZON_MINIMA = 1.25;

export interface PerfilesTinta {
  /** Coeficiente de variación del perfil por FILA (cebra horizontal). */
  cvFila: number;
  /** Coeficiente de variación del perfil por COLUMNA (cebra vertical). */
  cvCol: number;
  /** Fracción de píxeles muestreados que son tinta. */
  tinta: number;
}

const cv = (xs: number[]): { media: number; desviacion: number } => {
  if (!xs.length) return { media: 0, desviacion: 0 };
  let s = 0;
  for (const x of xs) s += x;
  const media = s / xs.length;
  let v = 0;
  for (const x of xs) v += (x - media) * (x - media);
  return { media, desviacion: Math.sqrt(v / xs.length) };
};

/** Perfiles de tinta por fila y por columna sobre umbral de Otsu. `null` si el
 *  canvas no expone píxeles (host sin 2d). */
export function perfilesDeTinta(canvas: HTMLCanvasElement): PerfilesTinta | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 16 || h < 16) return null;
  const img = ctx.getImageData(0, 0, w, h);
  const gray = grayFromImageData(img as unknown as ImageData);
  const thr = otsuThreshold(gray);
  const fila = new Float64Array(Math.ceil(h / PASO));
  const col = new Float64Array(Math.ceil(w / PASO));
  let muestras = 0;
  let oscuras = 0;
  for (let y = 0; y < h; y += PASO) {
    const base = y * w;
    for (let x = 0; x < w; x += PASO) {
      const oscuro = gray[base + x] <= thr ? 1 : 0;
      fila[y / PASO] += oscuro;
      col[x / PASO] += oscuro;
      muestras++;
      oscuras += oscuro;
    }
  }
  if (!muestras) return null;
  const cf = cv(Array.from(fila));
  const cc = cv(Array.from(col));
  return {
    cvFila: cf.media > 0 ? cf.desviacion / cf.media : 0,
    cvCol: cc.media > 0 ? cc.desviacion / cc.media : 0,
    tinta: oscuras / muestras,
  };
}

/**
 * Grados HORARIOS que hay que girar la página para poner su eje de texto
 * horizontal: `0` (ya está en eje, o no hay señal suficiente para afirmar) y
 * `90` (cebra vertical ⇒ hoja tumbada). El sentido (0 vs 180) lo decide el motor.
 */
export function gradosDeEje(canvas: HTMLCanvasElement): 0 | 90 {
  const p = perfilesDeTinta(canvas);
  if (!p || p.tinta < TINTA_MINIMA) return 0;
  if (p.cvCol < CV_MINIMO) return 0;
  if (p.cvCol < p.cvFila * RAZON_MINIMA) return 0;
  return 90;
}

// ---- FRANJAS DE TINTA (canal ESTRUCTURAL, 2026-11-30) ---------------------
//
// El dueño lo pidió así: «un documento oficial siempre va a tener renglones». Sin
// leer UNA SOLA palabra, el perfil de tinta por fila dice CUÁNTO texto hay, DÓNDE y
// a QUÉ pitch — y eso permite distinguir una franja de rúbrica (un trazo AISLADO y
// MÁS ALTO que el renglón impreso) de un párrafo. Es el canal que faltaba para que
// un documento que no es del molde se señale por geometría, no por OCR.
//
// Nota honesta de reutilización: el plan decía «usar la extracción de franjas que
// ya existía en `banda-fina.ts`». Ese módulo se borró con la lectura impresa de
// una sola pasada (decidía CUÁNDO reléer una banda con OCR) y nunca perfiló
// tinta. Aquí se escribe el perfil, sobre la misma maquinaria de
// `perfilesDeTinta` (Otsu + muestreo PASO).

/** Fila considerada «dentro de una franja» si su tinta supera esta fracción del
 *  ancho. Una línea de texto impreso a 1000 px de ancho ronda el 4-12 %. */
const TINTA_DE_BANDA = 0.03;
/** Hueco máximo entre franjas consecutivas (fracción de la altura) que se fusionan:
 *  dos renglones de la misma línea partida por un hueco pequeño son una franja. */
const HUECO_MAX = 0.006;
/** Franjas mínimas para declarar pitch (con menos no hay estadística). */
const FRANJAS_MINIMAS = 3;

export interface FranjaTinta {
  /** Borde superior normalizado (0-1). */
  y0: number;
  /** Borde inferior normalizado (0-1). */
  y1: number;
  /** Centro normalizado. */
  centro: number;
  /** Altura normalizada. */
  alto: number;
  /** Máximo de tinta de la franja (fracción del ancho). */
  pico: number;
}

export interface PerfilBandas {
  franjas: FranjaTinta[];
  /** Altura MEDIANA de las franjas (≈ alto de un renglón impreso). */
  altoMedio: number | null;
  /** Distancia MEDIANA entre centros consecutivos (pitch de renglones). */
  espaciado: number | null;
  /** Fracción de la altura cubierta por franjas (densidad vertical de texto). */
  cobertura: number;
  /** Fracción global de tinta. */
  tinta: number;
}

const SIN_BANDAS: PerfilBandas = {
  franjas: [],
  altoMedio: null,
  espaciado: null,
  cobertura: 0,
  tinta: 0,
};

const medianaDe = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Franjas horizontales de tinta (renglones) de una página ya en su eje.
 * `null`-seguro: devuelve `SIN_BANDAS` si el canvas no expone píxeles o no hay
 * señal. Coste: un `getImageData` + un recorrido O(w·h/PASO), sin OCR.
 */
export function bandasDeTinta(canvas: HTMLCanvasElement): PerfilBandas {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return SIN_BANDAS;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 16 || h < 16) return SIN_BANDAS;
  const gray = grayFromImageData(ctx.getImageData(0, 0, w, h) as unknown as ImageData);
  const thr = otsuThreshold(gray);
  const n = Math.ceil(h / PASO);
  const perfil = new Float64Array(n);
  const porFila = Math.ceil(w / PASO);
  let oscuras = 0;
  for (let y = 0; y < h; y += PASO) {
    const base = y * w;
    let c = 0;
    for (let x = 0; x < w; x += PASO) {
      if (gray[base + x] <= thr) c++;
    }
    perfil[y / PASO] = c / porFila;
    oscuras += c;
  }
  const muestras = n * porFila;
  const tinta = muestras ? oscuras / muestras : 0;
  // Franjas = tramos contiguos de filas con tinta sobre el piso.
  const brutas: { i0: number; i1: number; pico: number }[] = [];
  let inicio = -1;
  for (let i = 0; i < n; i++) {
    const dentro = perfil[i]! >= TINTA_DE_BANDA;
    if (dentro && inicio < 0) inicio = i;
    if (!dentro && inicio >= 0) {
      let pico = 0;
      for (let k = inicio; k < i; k++) pico = Math.max(pico, perfil[k]!);
      brutas.push({ i0: inicio, i1: i - 1, pico });
      inicio = -1;
    }
  }
  if (inicio >= 0) {
    let pico = 0;
    for (let k = inicio; k < n; k++) pico = Math.max(pico, perfil[k]!);
    brutas.push({ i0: inicio, i1: n - 1, pico });
  }
  // Fusionar franjas separadas por un hueco ínfimo (misma línea partida).
  const unidas: { i0: number; i1: number; pico: number }[] = [];
  for (const b of brutas) {
    const a = unidas[unidas.length - 1];
    if (a && (b.i0 - a.i1) / n <= HUECO_MAX) {
      a.i1 = b.i1;
      a.pico = Math.max(a.pico, b.pico);
    } else unidas.push({ ...b });
  }
  const franjas: FranjaTinta[] = unidas.map((b) => {
    const y0 = b.i0 / n;
    const y1 = (b.i1 + 1) / n;
    return { y0, y1, centro: (y0 + y1) / 2, alto: y1 - y0, pico: b.pico };
  });
  if (franjas.length < FRANJAS_MINIMAS) {
    return { ...SIN_BANDAS, franjas, tinta };
  }
  const huecos: number[] = [];
  for (let i = 1; i < franjas.length; i++) huecos.push(franjas[i]!.centro - franjas[i - 1]!.centro);
  const cubierta = franjas.reduce((s, f) => s + f.alto, 0);
  return {
    franjas,
    altoMedio: medianaDe(franjas.map((f) => f.alto)),
    espaciado: medianaDe(huecos),
    cobertura: Math.min(1, cubierta),
    tinta,
  };
}

