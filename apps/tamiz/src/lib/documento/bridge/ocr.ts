// OCR del pipeline (plan 2026-11-29 — motor único): UNA pasada de Tesseract
// `4.0.0_fast` PSM 3 sobre la página escalada a lado mayor 1600 (≈ ancho 1240
// en papel 3:4), en el worker compartido `ocr-worker` (el mismo del router de
// moldes). La cascada RapidOCR, el escalonado 1280/1920, las bandas y la
// sonda de orientación se retiraron: el scorecard §N.7 eligió este motor
// (93,9/94,3/94,4) y los datos de la escalera de resolución fijaron 1600.

import { canvasCon, loadImageMemo } from '@molde-suite/scanner-core/dominio/image-utils';
import { lineasDesdeBlocksTesseract } from '@molde-suite/scanner-core/molde/ocr-mapeo';
// Fase E-1: la regla de escalado es UNA y la comparte con el laboratorio (Studio).
import { dimsSinAgrandar, LADO_OCR_MOTOR } from '@molde-suite/scanner-core/molde/escala-ocr';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { logger } from '../../logger';
import { getWorker, marcarReconocimientoTesseract } from './ocr-worker';

/** Lado mayor (TECHO, no objetivo) de la pasada de página: 1600 — en un papel
 *  vertical 3:4 equivale a un ancho de ~1240 px. Sin agrandar: una foto menor se
 *  usa tal cual. La regla vive en el paquete; esto es solo el nombre local. */
export const LADO_OCR_PAGINA = LADO_OCR_MOTOR;

export interface LecturaPagina {
  texto: string;
  lineas: LineaOcr[];
  conf: number | null;
  ms: number;
}

/**
 * ÚNICO motor del escaneo (plan 2026-11-29): una pasada de Tesseract fast
 * PSM 3 sobre la PÁGINA COMPLETA a LADO_OCR_PAGINA, con líneas y cajas para
 * clasificación, gate y router de moldes. Sustituye la cascada y las bandas
 * RapidOCR: mismo worker caliente que el router (`ocr-worker`).
 */
export async function reconocerTesseractPagina(
  fotoOcr: string,
  onProgress?: (p: number) => void,
  opts?: { lado?: number },
): Promise<LecturaPagina> {
  const t0 = performance.now();
  const lado = opts?.lado ?? LADO_OCR_PAGINA;
  const img = await loadImageMemo(fotoOcr);
  const mayor = Math.max(img.naturalWidth, img.naturalHeight);
  if (!mayor) throw new Error('OCR de página sin dimensiones');
  const { w: W, h: H } = dimsSinAgrandar(img.naturalWidth, img.naturalHeight, lado);
  const canvas = canvasCon(W, H);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('OCR de página sin contexto 2D');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  onProgress?.(0.45);
  marcarReconocimientoTesseract(1);
  try {
    const worker = await getWorker();
    const ret = await worker.recognize(canvas, {}, { text: true, blocks: true, hocr: false, tsv: false });
    const data = ret.data as unknown as { text?: string } &
      Parameters<typeof lineasDesdeBlocksTesseract>[0];
    const { lines, conf } = lineasDesdeBlocksTesseract(data);
    const texto = (data.text ?? '').trim() || lines.map((l) => l.texto).join('\n');
    const ms = Math.round(performance.now() - t0);
    logger.info(
      `[e14] ocr-pagina motor=tesseract psm=3 lado=${Math.max(W, H)} lineas=${lines.length} ` +
        `chars=${texto.length} conf=${conf == null ? '·' : conf.toFixed(2)} ms=${ms}`,
    );
    onProgress?.(1);
    return { texto, lineas: lines, conf, ms };
  } finally {
    marcarReconocimientoTesseract(-1);
  }
}