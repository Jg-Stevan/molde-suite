// Fachada de la librería de documento: LO ÚNICO que importan los componentes
// de UI. Re-exporta el contrato (scanner-core) + los helpers de presentación.

import type { Documento, EstadoDocumento, EtapaAnalisis, FuenteCaptura, HistorialRow } from '@molde-suite/scanner-core/dominio/types';
import type { Quad } from '@molde-suite/scanner-core/core/types';
import { loadImageMemo } from '@molde-suite/scanner-core/dominio/image-utils';
import { defaultQuad } from '@molde-suite/scanner-core/core/types';
import {
  ErrorRescateHeic,
  fileToCaptureDataUrl,
  jpegDimensionsFromBlob,
} from '@molde-suite/scanner-core/core/image-processor';
import { detectarQuadDeFoto } from './bridge/deteccion-quad';

export type { Documento, EstadoDocumento, EtapaAnalisis, FuenteCaptura, HistorialRow, Quad };

export { defaultQuad };

export type Point = Quad[number];

/** loadImage (contrato upstream del QuadEditor): decodifica un data URL — es
 *  directamente el decode memoizado del paquete (LRU tope 2). */
export const loadImage = loadImageMemo;

export { ErrorRescateHeic, fileToCaptureDataUrl, jpegDimensionsFromBlob };

/** detectDocumentEdges (contrato upstream): quad del detector sobre la foto.
 *  Usa el MISMO detector del visor en vivo (worker OpenCV); la heurística
 *  Sobel del core queda solo como respaldo si el worker no está. */
export function detectDocumentEdges(foto: string): Promise<Quad> {
  return detectarQuadDeFoto(foto).then((d) => d.quad);
}

/** Precalienta el motor de procesado (warm-up del canvas/worker). */
export function warmUpScannerWorker(): void {
  // D19 — warm-up del worker OpenCV REAL (public/scanner/detection-worker.js
  // vía detector-client del fork). Sin worker listo, detectDocumentEdges cae
  // a su detector Sobel local (contrato del cliente — null honesto).
  void import('@molde-suite/scanner-core/core/detector-client').then((m) => m.warmUpScannerWorker());
}
