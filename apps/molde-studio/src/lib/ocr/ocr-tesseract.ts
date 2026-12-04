'use client';

// Proveedor OCR de la CORRIDA del verificador: Tesseract.js 7 con el modelo
// `4.0.0_fast` (fast = el elegido por el scorecard de Tamiz) en PSM 3, el
// mismo motor del pipeline de campo. Port fiel de
// apps/tamiz/src/lib/documento/bridge/ocr-worker.ts + molde/ocr-proveedor.ts:
//  - un solo worker caliente para la app (getWorker lazy);
//  - un reconocimiento a la vez (cola) para que un recorte PSM 7/6 no corra
//    concurrente con el OCR de página y envenene el PSM del worker;
//  - PSM/whitelist de recorte SIEMPRE restaurados a página ('3', sin
//    whitelist) — bug documentado del worker compartido en Tamiz;
//  - mismo mapeo blocks → LineaOcr (scanner-core) y misma recuperación
//    (terminar + recrear + un reintento) que `ocr-client.ts`.
//
// La capa OCR del EDITOR sigue en LiteRT (`ocr-client.ts`): este proveedor se
// registra solo en el shim del motor (`universal-engine.ts`), así que solo la
// corrida del verificador usa Tesseract.
//
// RESOLUCIÓN: el canvas del motor son 1000 px (render del pipeline); Tesseract
// fast necesita ~1600 de lado mayor, así que se escala con `canvasMotor1600`
// (agranda si hace falta, a diferencia de Tamiz, cuyas fotos ya vienen ≥1600)
// y las bboxes se devuelven en las dims del canvas recibido — el motor recorta
// tinta sobre su propio canvas y las coordenadas deben coincidir.

import type { LineaOcr, ProveedorOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { lineasDesdeBlocksTesseract } from '@molde-suite/scanner-core/molde/ocr-mapeo';
import { urlAssetPublico } from '@molde-suite/scanner-core/dominio/entorno';
import type { Worker as TessWorker } from 'tesseract.js';
import { DPI_PAGINA, prepararPaginaOcr, reescalar } from './ocr-geometria';
import { emitirProgresoOcr } from './ocr-progreso';

type SalidaBloques = Parameters<typeof lineasDesdeBlocksTesseract>[0];
type PsmRecorte = '6' | '7' | '8' | '13';

/** tesseract.js arma el worker sobre `blob:` y ahí `importScripts` no resuelve
 *  rutas relativas: worker/core/lang salen absolutas (mismo cierre que Tamiz). */
function urlAbsoluta(ruta: string): string {
  if (typeof location === 'undefined') return ruta;
  return new URL(ruta, location.href).href;
}
const ASSET = (ruta: string) => urlAbsoluta(urlAssetPublico(ruta));

function loggerTess(m: { status?: unknown; progress?: unknown }): void {
  if (typeof m.status !== 'string') return;
  // Tesseract emite exactamente 'recognizing text' — el estado que la UI
  // (barra de progreso) ya filtra; el resto solo pinta estados de carga.
  emitirProgresoOcr(m.status, Number(m.progress) || 0);
}

let workerPromise: Promise<TessWorker> | null = null;
/** Serializa TODA operación del worker: PSM y whitelist son estado del worker. */
let cola: Promise<unknown> = Promise.resolve();

async function crearWorker(): Promise<TessWorker> {
  const { createWorker } = await import('tesseract.js');
  return createWorker('spa', 1, {
    // Todo same-origin (materializado por scripts/preparar-ocr.mjs): sin esto
    // la lib hace importScripts al CDN y el OCR muere sin red.
    workerPath: ASSET('/tesseract/worker.min.js'),
    // DIRECTORIO: la lib elige simd-lstm / relaxedsimd-lstm / lstm por sonda
    // del dispositivo (todas las variantes quedan vendorizadas).
    corePath: ASSET('/tesseract'),
    langPath: ASSET('/tesseract/lang-data'),
    // Clave de IndexedDB versionada: un modelo de otra versión cacheado no se
    // reutiliza en silencio.
    cachePath: 'spa-4.0.0_fast',
    logger: loggerTess,
    // Sin errorHandler un reject del worker se relanza como excepción no
    // controlada en la página; con él, decide la recuperación.
    errorHandler: (err: unknown) => {
      console.debug('[ocr-tesseract] error de worker capturado:', err);
    },
  });
}

function getWorker(): Promise<TessWorker> {
  if (!workerPromise) {
    workerPromise = crearWorker();
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

async function reiniciarWorker(): Promise<void> {
  const viejo = workerPromise;
  workerPromise = null;
  if (!viejo) return;
  try {
    const w = await viejo;
    await w.terminate();
  } catch {
    /* el worker viejo ya estaba muerto */
  }
}

/** Termina el worker y libera su WASM (llamar al salir de Verificación). */
export async function terminarOcrTesseract(): Promise<void> {
  await cola.catch(() => undefined);
  await reiniciarWorker();
}

function enCola<T>(op: () => Promise<T>): Promise<T> {
  const siguiente = cola.then(op, op);
  cola = siguiente.then(
    () => undefined,
    () => undefined,
  );
  return siguiente;
}

async function conRecuperacion<T>(op: (worker: TessWorker) => Promise<T>): Promise<T> {
  let worker = await getWorker();
  try {
    return await op(worker);
  } catch (errPrimero) {
    const msg = errPrimero instanceof Error ? errPrimero.message : String(errPrimero);
    console.warn(`[ocr-tesseract] worker falló (${msg}); terminando y recreando para reintentar una vez...`);
    await reiniciarWorker();
    worker = await getWorker();
    try {
      return await op(worker);
    } catch (errSegundo) {
      const msg2 = errSegundo instanceof Error ? errSegundo.message : String(errSegundo);
      throw new Error(`El OCR (Tesseract) falló tras reintentar con un worker nuevo. Causa: ${msg2}`);
    }
  }
}

/** Ejecuta `op` con params de recorte y RESTAURA el estado de página
 *  (PSM '3', sin whitelist, DPI auto) incluso si la operación falla. */
const ESTADO_PAGINA: Record<string, string> = {
  tessedit_pageseg_mode: '3',
  tessedit_char_whitelist: '',
  user_defined_dpi: '0',
};

async function conParametrosRecorte<T>(
  worker: TessWorker,
  params: Record<string, string>,
  op: () => Promise<T>,
): Promise<T> {
  await worker.setParameters(params);
  try {
    return await op();
  } finally {
    await worker.setParameters(ESTADO_PAGINA).catch(() => undefined);
  }
}

async function reconocerBloques(
  worker: TessWorker,
  canvas: HTMLCanvasElement,
): Promise<{ lines: LineaOcr[]; conf: number | null }> {
  const ret = await worker.recognize(canvas, {}, { text: true, blocks: true, hocr: false, tsv: false });
  return lineasDesdeBlocksTesseract(ret.data as unknown as SalidaBloques);
}

/** OCR de página (PSM 3) para el motor: binariza + margen blanco + DPI fijo,
 *  escala a 1600 y devuelve las bboxes en las dims del canvas recibido.
 *
 *  SIN sondeo de orientación AQUÍ a propósito: las líneas que devuelve este
 *  proveedor van en el marco del canvas que le pasó el motor, y enderezar dentro
 *  del OCR dejaría el mapa en otro marco (recortes y preview desalineados). El
 *  eje 90/270 lo decide `normalizarPagina` sobre la IMAGEN (perfil de proyección,
 *  `molde/perfil.ts`) y el sentido 180 lo sondea el motor con OCR sobre su propio
 *  canvas rotado (`universal-engine.ts`, Fase 3.3 ampliada). */
export function ocrLinesTesseract(
  canvas: HTMLCanvasElement,
): Promise<{ lines: LineaOcr[]; conf: number | null }> {
  return enCola(async () => {
    const { canvas: prep, margen, fx, fy } = prepararPaginaOcr(canvas);
    const res = await conRecuperacion((w) =>
      conParametrosRecorte(
        w,
        { user_defined_dpi: DPI_PAGINA },
        () => reconocerBloques(w, prep),
      ),
    );
    return reescalar(res, fx, fy, margen);
  });
}

/** OCR CRUDO de página completa con el motor del verificador: `4.0.0_fast` spa
 *  en PSM 3, la misma cadena de `ocrLinesTesseract` (binariza + margen + DPI +
 *  escala a 1600 y reescala las cajas al marco del canvas recibido). La única
 *  diferencia es que AQUÍ también se devuelve `data.text` sin tocar.
 *
 *  Para qué: las trampas de la receta (R8) son del OCR, no del molde — el motor
 *  fusiona la fila impresa en una línea, parte palabras o se come tildes. Ver la
 *  salida cruda es lo que permite declarar `fila`/`limpiar_valor` con evidencia
 *  en vez de adivinar. Las bboxes vienen en el marco del canvas del motor. */
export function ocrCrudoPaginaTesseract(
  canvas: HTMLCanvasElement,
): Promise<{ texto: string; lines: LineaOcr[]; conf: number | null }> {
  return enCola(async () => {
    const { canvas: prep, margen, fx, fy } = prepararPaginaOcr(canvas);
    const res = await conRecuperacion(async (w) =>
      conParametrosRecorte(
        w,
        { user_defined_dpi: DPI_PAGINA, tessedit_pageseg_mode: '3' },
        async () => {
          const ret = await w.recognize(prep, {}, { text: true, blocks: true, hocr: false, tsv: false });
          const data = ret.data as unknown as SalidaBloques & { text?: string; confidence?: number };
          const mapeo = lineasDesdeBlocksTesseract(data);
          const conf = data.confidence;
          return {
            texto: (data.text ?? '').replace(/\s+$/, ''),
            ...mapeo,
            conf: typeof conf === 'number' && conf >= 0 ? conf / 100 : mapeo.conf,
          };
        },
      ),
    );
    const re = reescalar({ conf: res.conf, lines: res.lines }, fx, fy, margen);
    return { texto: res.texto, lines: re.lines, conf: re.conf };
  });
}

/** OCR de un RECORTE con PSM explícito (segundo pase de banda fina del motor).
 *  El recorte ya viene ampliado por el motor: NO se reescala a 1600 (mismo
 *  comportamiento que el proveedor de Tamiz). */
export function ocrLinesPsmTesseract(
  canvas: HTMLCanvasElement,
  opts: { psm: PsmRecorte },
): Promise<{ lines: LineaOcr[]; conf: number | null }> {
  return enCola(() =>
    conRecuperacion((w) =>
      conParametrosRecorte(
        w,
        { tessedit_pageseg_mode: opts.psm, tessedit_char_whitelist: '' },
        () => reconocerBloques(w, canvas),
      ),
    ),
  );
}

/** OCR de un recorte de campo (PSM 7 por defecto, whitelist opcional). */
export function ocrTextoUnicoTesseract(
  canvas: HTMLCanvasElement,
  opts?: { whitelist?: string; psm?: PsmRecorte },
): Promise<{ texto: string; conf: number | null }> {
  return enCola(() =>
    conRecuperacion(async (w) => {
      const ret = await conParametrosRecorte(
        w,
        {
          tessedit_pageseg_mode: opts?.psm ?? '7',
          tessedit_char_whitelist: opts?.whitelist ?? '',
        },
        () => w.recognize(canvas, {}, { text: true, blocks: false }),
      );
      const conf = (ret.data as unknown as { confidence?: number }).confidence;
      return {
        texto: (ret.data.text ?? '').trim(),
        conf: typeof conf === 'number' && conf >= 0 ? conf / 100 : null,
      };
    }),
  );
}

/** Proveedor completo que el shim del motor registra (solo la corrida). */
export const proveedorOcrVerificador: ProveedorOcr = {
  ocrLines: ocrLinesTesseract,
  ocrTextoUnico: ocrTextoUnicoTesseract,
  ocrLinesPsm: ocrLinesPsmTesseract,
};
