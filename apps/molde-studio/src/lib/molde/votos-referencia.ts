'use client';

// Votos del ARNÉS GEOMÉTRICO desde la hoja de referencia del molde.
//
// El Editor ya persiste el OCR de esa hoja (`paginasRef[].ocrRef` → sidecar
// `/api/ocr/<uuid>`, fuera del repo). Convertirlo en votos cuesta UN GET local:
// el arnés pasa de extrapolar desde media docena de rects dibujados a mano a
// triangular con decenas de palabras MEDIDAS, repartidas por todo el ancho y el
// alto de la hoja. Es lo que hace viable reubicar una firma cuyo rótulo no se
// leyó: la posición deja de ser «la de la plantilla» y pasa a ser geometría.
//
// Sin sidecar (referencia aún sin OCR, o import estático sin uuid) la página
// devuelve `null` y el motor vota solo con sus anclas declaradas — el
// comportamiento anterior, intacto.

import { votosDesdeOcrRef, type VotoReferencia } from '@/lib/molde/universal-engine';
import { cargarOcr } from '@/lib/ocr/ocr-persistencia';

type EntradaRef = { pagina: number; imagen: string; ocrRef?: string };

/** Votos por página de la CORRIDA (índice 0-based ↔ `canvases` del motor). */
export async function votosDeReferencia(
  paginasRef: EntradaRef[] | undefined,
  nPaginas: number,
): Promise<(VotoReferencia[] | null)[]> {
  const out: (VotoReferencia[] | null)[] = [];
  for (let p = 0; p < nPaginas; p++) {
    const entrada = paginasRef?.find((e) => e.pagina === p + 1);
    if (!entrada?.ocrRef) {
      out.push(null);
      continue;
    }
    const ocr = await cargarOcr(entrada.imagen);
    out.push(ocr ? votosDesdeOcrRef(ocr) : null);
  }
  return out;
}
