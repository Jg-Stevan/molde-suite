// FASE 0 (blueprint DLA): proveedor OCR de TAMIZ para el motor universal
// compartido (packages/scanner-core/molde). Reutiliza el MISMO worker
// Tesseract spa del puente (bridge/ocr-worker.ts) en lugar de crear otro:
// un solo worker caliente por app, mismo patrón getWorker/lazy.
//
// El motor necesita ocrLines (líneas con palabras y bboxes — para anclas y
// editor) y ocrTextoUnico (lectura de recortes de campo con psm/whitelist).
// Fase 3 (migración): el MAPEO de blocks → LineaOcr vive en scanner-core
// (molde/ocr-mapeo) y es compartido con Molde Studio (D3) — misma
// normalización de confianza y misma regla N-9.

import type { LineaOcr, ProveedorOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { lineasDesdeBlocksTesseract } from '@molde-suite/scanner-core/molde/ocr-mapeo';
import { DPI_PAGINA, prepararPaginaOcr, reescalar } from '@molde-suite/scanner-core/molde/ocr-pagina';
import { getWorker, marcarReconocimientoTesseract } from '../bridge/ocr-worker';

/** OCR de página completa con líneas/palabras y bboxes (px del canvas).
 *  v3.4.0 (plan §O fase 5): `opts.psm` permite el PSM 6 del segundo pase de
 *  banda fina; el worker se restaura a PSM AUTO ('3') al terminar (mismo
 *  cierre que ocrTextoUnico para no envenenar la página siguiente).
 *
 *  Ronda #37 (#71): el pase de PÁGINA corre la cadena compartida de
 *  `scanner-core/molde/ocr-pagina` — lado mayor exacto 1600, filtro B/W, marco
 *  blanco de 3 % y DPI declarado 300 — que es lo que Molde Studio le entrega al
 *  mismo Tesseract. Sin eso el motor recibe un canvas crudo y no localiza los
 *  rótulos impresos: 46 anclas en Studio contra 6 aquí con el mismo molde. Los
 *  `psm` de RECORTE van intactos (el recorte ya lo amplía el motor). */
export async function ocrLines(
  canvas: HTMLCanvasElement,
  opts?: { psm?: '3' | '6' | '7' | '8' | '13'; lado?: number },
): Promise<{
  lines: LineaOcr[];
  conf: number | null;
}> {
  const pagina = !opts?.psm;
  // `lado` (sondeo de resolución, 2026-12-07): el pase de página puede pedirse
  // a un render mayor que el histórico 1600 — mismo preprocesado (B/W + marco
  // + DPI), glifos más grandes. Las bboxes vuelven al canvas recibido igual.
  const prep = pagina ? prepararPaginaOcr(canvas, opts?.lado) : null;
  // Vuelo marcado ANTES de getWorker(): el reciclado F4 no puede ver 0 y
  // terminar el worker entre la obtención y el recognize (carrera cerrada).
  marcarReconocimientoTesseract(1);
  try {
    const worker = await getWorker();
    const cambio = Boolean(opts?.psm);
    if (cambio) {
      await worker.setParameters({ tessedit_pageseg_mode: opts!.psm!, tessedit_char_whitelist: '' });
    }
    if (pagina) await worker.setParameters({ user_defined_dpi: DPI_PAGINA });
    try {
      const ret = await worker.recognize(prep ? prep.canvas : canvas, {}, { text: true, blocks: true, hocr: false, tsv: false });
      const data = ret.data as unknown as Parameters<typeof lineasDesdeBlocksTesseract>[0];
      const res = lineasDesdeBlocksTesseract(data);
      if (!prep) return res;
      return reescalar(res, prep.fx, prep.fy, prep.margen);
    } finally {
      if (pagina) await worker.setParameters({ user_defined_dpi: '0' }).catch(() => undefined);
      if (cambio) {
        await worker.setParameters({ tessedit_pageseg_mode: '3', tessedit_char_whitelist: '' });
      }
    }
  } finally {
    marcarReconocimientoTesseract(-1);
  }
}

/** OCR de una línea única (recorte de campo) con psm/whitelist opcionales. */
async function ocrTextoUnico(
  canvas: HTMLCanvasElement,
  opts?: { whitelist?: string; psm?: '6' | '7' | '8' | '13' },
): Promise<{ texto: string; conf: number | null }> {
  // Vuelo marcado ANTES de getWorker(): mismo cierre de carrera que ocrLines.
  marcarReconocimientoTesseract(1);
  try {
    const worker = await getWorker();
    // BUG CORREGIDO (worker compartido): el PSM/whitelist fijado para el recorte
    // quedaba vigente para toda la sesión — el OCR de PÁGINA COMPLETA de la
    // PÁGINA SIGUIENTE del motor universal corría en modo "una línea" (psm 7)
    // y todas sus anclas fallaban (también afectaba moldes multipágina).
    // tesseract.js v7 no expone getParameters, así que la restauración es
    // explícita al estado que el OCR de página completa espera: PSM AUTO ('3',
    // el default de createWorker) sin whitelist — el mismo valor que asumen
    // ocrLines (aquí) y el OCR de bandas del documento (lib/documento/ocr/tesseract.ts).
    const cambio = Boolean(opts?.psm || opts?.whitelist !== undefined);
    if (cambio) {
      await worker.setParameters({
        tessedit_pageseg_mode: opts?.psm ?? '7',
        tessedit_char_whitelist: opts?.whitelist ?? '',
      });
    }
    const ret = await worker.recognize(canvas, {}, { text: true, blocks: false });
    if (cambio) {
      await worker.setParameters({
        tessedit_pageseg_mode: '3',
        tessedit_char_whitelist: '',
      });
    }
    const conf = (ret.data as unknown as { confidence?: number }).confidence;
    return {
      texto: (ret.data.text ?? '').trim(),
      conf: typeof conf === 'number' && conf >= 0 ? conf / 100 : null,
    };
  } finally {
    marcarReconocimientoTesseract(-1);
  }
}

/** El proveedor completo que la app host registra en scanner-core. */
export const proveedorOcrTamiz: ProveedorOcr = {
  ocrLines,
  ocrTextoUnico,
};
