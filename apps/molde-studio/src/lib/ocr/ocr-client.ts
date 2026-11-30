'use client';

// Cliente OCR del navegador: LiteRT.js (PP-OCRv6-Small) con la API de
// tesseract.js — lineas/palabras (equivale a ocr_lines del motor Python) y
// re-OCR del ID amplificado con whitelist de digitos (fuente ocr_relectura).
//
// MOTOR = LiteRT (litert-ocr 0.2.2, PP-OCRv6-Small sobre LiteRT.js), el mas
// preciso del scorecard de motores (10/10 etiquetas, 9/9 campos en A56) y el
// elegido por el dueño para Molde Studio (2026-11-29). Un solo modelo lee
// latin/griego/CJK; 'spa' solo valida el codigo — el modelo es el mismo.
//
// RESOLUCION: el canvas que ve el motor tiene lado mayor COMO MAXIMO 1600 px
// (Fase E-1: la regla es UNA y vive en @molde-suite/scanner-core/molde/escala-ocr;
// una foto menor se usa INTACTA, igual que en Tamiz). El editor decodifica el
// ORIGINAL y lo escala con canvasMotor; la evaluacion del Studio escala su
// render y reescala las bboxes a sus dims (ocrLinesMotor).
//
// PRIVACIDAD: la imagen se lee dentro de la pestaña (Web Worker). Solo se
// descargan una vez ~34 MB de pesos/runtime (CDN/HuggingFace, cacheados por
// sha256); ningun documento, foto o molde sale del equipo.
//
// RECUPERACION (heredada del cliente tesseract): ante error del worker se
// termina, se recrea y se reintenta UNA vez con las opciones por llamada. Si
// el reintento falla, el error propagado describe la causa real (antes: toast
// generico "Error procesando ..." sin detalle y corrida colgada en "Cargando").
//
// LOGGER: solo los estados del ciclo de vida alimentan la barra de progreso;
// 'notice' y cualquier otro mensaje se degradan a console.debug.

import type { Worker as OcrWorker } from 'litert-ocr';
import { canvasGrayscale, otsuThreshold } from '@/lib/molde/imageproc';
// Fase 3 (migración scanner-core): mapeo OCR compartido con Tamiz (D3).
import { lineasDesdeBlocksTesseract } from '@molde-suite/scanner-core/molde/ocr-mapeo';
// Fase E-1: la regla de escalado del motor es UNA para laboratorio y campo.
import { dimsSinAgrandar } from '@molde-suite/scanner-core/molde/escala-ocr';
import type { LineaOcr, PalabraOcr } from '@/lib/molde/types';

type ProgressCb = (info: { status: string; progress: number }) => void;

// Estados del ciclo de vida de litert-ocr que la UI muestra con barra de
// progreso. Cualquier otro mensaje ('notice', bytes de un archivo) es ruido.
const ESTADOS_CICLO = new Set([
  'loading runtime',
  'loading model',
  'initializing model',
  'initialized',
  'recognizing text',
  'caching model',
]);

let progressCb: ProgressCb | null = null;
let workerPromise: Promise<OcrWorker> | null = null;

export function setOcrProgress(cb: ProgressCb | null): void {
  progressCb = cb;
}

/** Logger propio: filtra el ruido del motor y alimenta la barra de progreso. */
function loggerOcr(m: { status?: unknown; progress?: unknown }): void {
  if (typeof m.status !== 'string') return;
  if (ESTADOS_CICLO.has(m.status)) {
    if (progressCb) progressCb({ status: m.status, progress: Number(m.progress) || 0 });
    return;
  }
  console.debug('[litert-ocr]', m.status);
}

async function crearWorker(): Promise<OcrWorker> {
  const { createWorker } = await import('litert-ocr');
  // oem=1 (LSTM) se acepta por compatibilidad y se ignora: LiteRT tiene un
  // solo engine. 'spa' valida el codigo; el modelo PP-OCRv6-Small es unico.
  return createWorker('spa', 1, {
    logger: loggerOcr,
    // Sin errorHandler, un reject del worker se relanza como excepción no
    // controlada en la página. Con errorHandler el fallo queda capturado y la
    // recuperación decide.
    errorHandler: (err: unknown) => {
      console.debug('[litert-ocr] error de worker capturado:', err);
    },
  });
}

/** Termina el worker actual (si existe) y fuerza su recreación en el próximo uso. */
export function resetOcrWorker(): void {
  if (workerPromise) {
    workerPromise
      .then((w) => {
        w.terminate().catch(() => {});
      })
      .catch(() => {});
  }
  workerPromise = null;
}

async function getWorker(): Promise<OcrWorker> {
  if (!workerPromise) {
    workerPromise = crearWorker();
    // Si la creación falla (p. ej. modelo no disponible), limpiar para permitir reintento.
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

/**
 * Ejecuta una operación OCR con recuperación ante abort del worker:
 * 1. intento con el worker vivo;
 * 2. si falla → terminate + recrear + UN reintento (las opciones de cada
 *    llamada viajan en recognize, así que el worker nuevo no necesita estado);
 * 3. si el reintento también falla → error explícito con la causa real.
 */
async function conRecuperacion<T>(op: (worker: OcrWorker) => Promise<T>): Promise<T> {
  let worker = await getWorker();
  try {
    return await op(worker);
  } catch (errPrimero) {
    const msg = errPrimero instanceof Error ? errPrimero.message : String(errPrimero);
    console.warn(`[ocr] worker falló (${msg}); terminando y recreando para reintentar una vez...`);
    resetOcrWorker();
    worker = await getWorker();
    try {
      return await op(worker);
    } catch (errSegundo) {
      const msg2 = errSegundo instanceof Error ? errSegundo.message : String(errSegundo);
      // Abort persistente: el error que sube a la UI describe la causa real.
      throw new Error(`El OCR falló tras reintentar con un worker nuevo. Causa: ${msg2}`);
    }
  }
}

/** Render del motor: lado mayor COMO MÁXIMO 1600 px (Fase E-1 — el techo y la
 *  regla compartidos con Tamiz, `@molde-suite/scanner-core/molde/escala-ocr`).
 *
 *  Antes de E-1 esta función AGRANDABA: llevaba el lado mayor a 1600 EXACTO, así
 *  que un papel de 900 px se OCRueaba sobre píxeles interpolados que la cámara del
 *  operador no produce, y los `umbral`/`conf` calibrados ahí describían una imagen
 *  inexistente. Una foto menor se devuelve INTACTA (el mismo objeto), que es justo
 *  lo que activa la vía rápida `prep === canvas` de `ocrLinesMotor`. */
export function canvasMotor(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const dims = dimsSinAgrandar(canvas.width, canvas.height);
  if (dims.escala === 1) return canvas;
  const out = document.createElement('canvas');
  out.width = dims.w;
  out.height = dims.h;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, dims.w, dims.h);
  return out;
}

/** OCR de una pagina -> lineas con palabras y bbox (misma estructura que ocr_lines en Python). */
export async function ocrLines(
  canvas: HTMLCanvasElement,
): Promise<{ lines: LineaOcr[]; conf: number | null }> {
  return conRecuperacion(async (worker) => {
    const ret = await worker.recognize(
      canvas,
      {},
      { text: true, blocks: true, hocr: false, tsv: false },
    );
    // Fase 3 (migración scanner-core): mapeo compartido con Tamiz (D3) —
    // misma normalización 0-100 → 0-1 y misma regla N-9 (sin confianza
    // reportada → null, nunca un número inventado).
    const data = ret.data as unknown as Parameters<typeof lineasDesdeBlocksTesseract>[0];
    return lineasDesdeBlocksTesseract(data);
  });
}

/** OCR con la regla del motor (≤1600, sin agrandar) para el MOTOR UNIVERSAL de
 *  Studio: escala el canvas recibido SOLO si pasa el techo y devuelve las bboxes
 *  en las dims del canvas ORIGINAL — el motor recorta tinta sobre ese mismo
 *  canvas y las coordenadas deben coincidir. */
export async function ocrLinesMotor(
  canvas: HTMLCanvasElement,
): Promise<{ lines: LineaOcr[]; conf: number | null }> {
  const prep = canvasMotor(canvas);
  const res = await ocrLines(prep);
  if (prep === canvas) return res;
  const fx = canvas.width / prep.width;
  const fy = canvas.height / prep.height;
  const escala = (b: [number, number, number, number]): [number, number, number, number] => [
    Math.round(b[0] * fx),
    Math.round(b[1] * fy),
    Math.round(b[2] * fx),
    Math.round(b[3] * fy),
  ];
  return {
    conf: res.conf,
    lines: res.lines.map((l) => ({
      texto: l.texto,
      bbox: escala(l.bbox),
      palabras: l.palabras.map((w) => ({ texto: w.texto, conf: w.conf, bbox: escala(w.bbox) })),
    })),
  };
}

/** OCR de una sola línea/valor sobre un recorte — motor universal v3.
 * opts.whitelist restringe los caracteres reconocidos (ej. dígitos para manuscritos).
 * Las opciones viajan EN la llamada (RecognizeOptions): no dejan estado en el
 * worker compartido, así una relectura de línea no afecta el OCR de página.
 * conf es null cuando el motor no reporta confianza (antes se inventaba 0.6). */
export async function ocrTextoUnico(
  canvas: HTMLCanvasElement,
  opts?: { whitelist?: string; psm?: '6' | '7' | '8' | '13' },
): Promise<{ texto: string; conf: number | null }> {
  return conRecuperacion(async (worker) => {
    const ret = await worker.recognize(
      canvas,
      {
        tessedit_pageseg_mode: opts?.psm ?? '7',
        tessedit_char_whitelist: opts?.whitelist ?? '',
      },
      { text: true, blocks: false },
    );
    const texto = (ret.data.text ?? '').trim();
    const conf = ret.data.confidence;
    return {
      texto,
      conf: typeof conf === 'number' && conf >= 0 ? conf / 100 : null,
    };
  });
}

/** Recorta la palabra del ID, la amplifica x4 y la re-OCR-iza con whitelist de digitos. */
export async function relecturaId(
  canvas: HTMLCanvasElement,
  lines: LineaOcr[],
): Promise<string | null> {
  const patronId = /^7\d{14}$|^\d{15}$/;
  let objetivo: { bbox: [number, number, number, number] } | null = null;
  for (const l of lines) {
    for (const w of l.palabras) {
      if (patronId.test(w.texto)) {
        objetivo = { bbox: w.bbox };
        break;
      }
    }
    if (objetivo) break;
  }
  if (!objetivo) return null;

  const [x0, y0, x1, y1] = objetivo.bbox;
  const padx = Math.round((x1 - x0) * 0.08);
  const pady = Math.round((y1 - y0) * 0.35);
  // Clamp: el recorte del ID nunca sale de los límites del canvas — cajas
  // fuera de bounds corrompen el pipeline del motor.
  const cx0 = Math.max(0, x0 - padx);
  const cy0 = Math.max(0, y0 - pady);
  const cx1 = Math.min(canvas.width, x1 + padx);
  const cy1 = Math.min(canvas.height, y1 + pady);
  if (cx1 <= cx0 || cy1 <= cy0) return null;

  const factor = 4;
  const crop = document.createElement('canvas');
  crop.width = Math.round((cx1 - cx0) * factor);
  crop.height = Math.round((cy1 - cy0) * factor);
  const cctx = crop.getContext('2d', { willReadFrequently: true })!;
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, 0, 0, crop.width, crop.height);

  const grayCanvas = canvasGrayscale(crop);
  const gctx = grayCanvas.getContext('2d', { willReadFrequently: true })!;
  const gData = gctx.getImageData(0, 0, grayCanvas.width, grayCanvas.height);
  const gray = new Uint8Array(grayCanvas.width * grayCanvas.height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = gData.data[p];
  const thr = otsuThreshold(gray);
  const binCanvas = document.createElement('canvas');
  binCanvas.width = grayCanvas.width;
  binCanvas.height = grayCanvas.height;
  const bctx = binCanvas.getContext('2d', { willReadFrequently: true })!;
  const binImg = bctx.createImageData(binCanvas.width, binCanvas.height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const v = gray[i] <= thr ? 0 : 255;
    binImg.data[p] = v;
    binImg.data[p + 1] = v;
    binImg.data[p + 2] = v;
    binImg.data[p + 3] = 255;
  }
  bctx.putImageData(binImg, 0, 0);

  return conRecuperacion(async (worker) => {
    const opciones = {
      tessedit_pageseg_mode: '7',
      tessedit_char_whitelist: '0123456789',
    };
    for (const prep of [binCanvas, grayCanvas]) {
      const ret = await worker.recognize(prep, opciones, { text: true, blocks: false, hocr: false, tsv: false });
      const txt = (ret.data.text ?? '').trim().replace(/\s+/g, '');
      if (/^\d{15}$/.test(txt)) return txt;
    }
    return null;
  });
}