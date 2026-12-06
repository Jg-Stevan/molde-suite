'use client';

// Render de paginas (PDF via pdf.js, imagen directa) a canvas para el motor.

// Fase E-3: la pestaña Verificación puede pedir el TECHO del motor (1600, sin
// agrandar) para medir tinta y OCR sobre la misma imagen que ve Tamiz.
import { dimsSinAgrandar, LADO_OCR_MOTOR } from '@molde-suite/scanner-core/molde/escala-ocr';
import { urlAssetPublico } from '@molde-suite/scanner-core/dominio/entorno';

// Las calibraciones del molde v2 (blockSize 31, area_min 150, umbrales de tinta)
// fueron ajustadas sobre paginas de 1000 px de ancho: mantener esa escala.
const TARGET_WIDTH = 1000;

 interface OpcionesRender {
  /** Lado MAYOR máximo del canvas de salida (techo, nunca objetivo). Sin este
   *  valor se mantiene el render de calibración del editor (ancho 1000). */
  lado?: number;
}

 interface RenderizadoDocumento {
  canvases: HTMLCanvasElement[];
  numPaginas: number;
  renderMsPorPagina: number[];
}

async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  // Runtime 100% same-origin (misma regla que tesseract): el worker se copia a
  // `public/pdfjs/` por `preparar-ocr.mjs` (assets-ocr.lock.json). Antes
  // apuntaba a jsDelivr: sin red, TODO el flujo de PDF fallaba.
  pdfjs.GlobalWorkerOptions.workerSrc = urlAsset('/pdfjs/pdf.worker.min.mjs');
  return pdfjs;
}

/** Igual que el cierre de ocr-tesseract.ts: `blob:`/base-path no resuelven
 *  rutas relativas, el asset sale absoluto desde el origen actual. */
function urlAsset(ruta: string): string {
  const conBase = urlAssetPublico(ruta);
  if (typeof location === 'undefined') return conBase;
  return new URL(conBase, location.href).href;
}

function dibujarEn(source: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return c;
}

function drawScaled(
  source: HTMLCanvasElement,
  targetWidth: number,
): HTMLCanvasElement {
  // Matiz 2 (Fase 2.6): escalar SIEMPRE al ancho objetivo — antes el
  // Math.min(1, …) nunca agrandaba imágenes < 1000 px (fotos de gama baja
  // llegaban aún más pequeñas) y la corrida se evaluaba en una resolución
  // distinta a la de calibración (1000 px).
  const scale = targetWidth / source.width;
  return dibujarEn(
    source,
    Math.max(1, Math.round(source.width * scale)),
    Math.max(1, Math.round(source.height * scale)),
  );
}

/** Escala al TECHO de lado mayor sin agrandar (E-1/E-3: la regla del campo).
 *  Si la imagen ya cabe, devuelve el MISMO canvas: cero re-muestreo. */
export function reducirALado(
  source: HTMLCanvasElement,
  lado: number = LADO_OCR_MOTOR,
): HTMLCanvasElement {
  const dims = dimsSinAgrandar(source.width, source.height, lado);
  if (dims.escala === 1) return source;
  return dibujarEn(source, dims.w, dims.h);
}

/** Escala un canvas arbitrario al ancho de calibración del motor (1000 px).
 * El editor usa el MISMO render sobre el que se calibró/verificó (Matiz 2). */
export function escalarCanvas(source: HTMLCanvasElement, targetWidth = TARGET_WIDTH): HTMLCanvasElement {
  if (source.width === targetWidth) return source;
  return drawScaled(source, targetWidth);
}

export async function renderDocumento(
  file: File,
  opts?: OpcionesRender,
): Promise<RenderizadoDocumento> {
  const lado = opts?.lado;
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await loadPdfjs();
    const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
    const doc = await loadingTask.promise;
    const canvases: HTMLCanvasElement[] = [];
    const renderMsPorPagina: number[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      // Con `lado` el objetivo es el lado MAYOR (la regla del campo); sin él, el
      // ancho de calibración del editor (1000 px).
      const objetivo = lado ? Math.max(base.width, base.height) : base.width;
      const raw = lado ? lado / objetivo : TARGET_WIDTH / base.width;
      const scale = Math.min(3, Math.max(1, raw));
      const viewport = page.getViewport({ scale });
      const t0 = performance.now();
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport } as never).promise;
      canvases.push(lado ? reducirALado(canvas, lado) : canvas);
      renderMsPorPagina.push(performance.now() - t0);
    }
    await loadingTask.destroy();
    return { canvases, numPaginas: canvases.length, renderMsPorPagina };
  }
  // imagen suelta (foto recortada del documento)
  const bitmap = await createImageBitmap(file);
  const src = document.createElement('canvas');
  src.width = bitmap.width;
  src.height = bitmap.height;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const t0 = performance.now();
  const canvas = lado ? reducirALado(src, lado) : drawScaled(src, TARGET_WIDTH);
  return { canvases: [canvas], numPaginas: 1, renderMsPorPagina: [performance.now() - t0] };
}

/** Acepta un PDF (varias paginas) o varias imagenes (una por pagina). */
export async function renderArchivos(
  files: File[],
  opts?: OpcionesRender,
): Promise<RenderizadoDocumento> {
  const pdf = files.find(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
  );
  if (pdf) return renderDocumento(pdf, opts);
  const canvases: HTMLCanvasElement[] = [];
  const renderMsPorPagina: number[] = [];
  for (const f of files) {
    const r = await renderDocumento(f, opts);
    canvases.push(...r.canvases);
    renderMsPorPagina.push(...r.renderMsPorPagina);
  }
  return { canvases, numPaginas: canvases.length, renderMsPorPagina };
}
