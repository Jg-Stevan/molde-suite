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
import type { MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';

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

/**
 * EMPAQUETAR los votos dentro del JSON del molde (#75, ronda #37). El puntero
 * `ocrRef` es una ruta LOCAL de Studio: Tamiz no puede abrirla, así que su
 * arnés votaba solo con las anclas declaradas (medido: `votosRef: 0` frente a
 * los 46-48 votos de la verificación del dueño). Al guardar se resuelve el
 * sidecar y quedan las palabras normalizadas dentro del molde, que es el único
 * artefacto que viaja al teléfono.
 *
 * Sin sidecar resuelto la entrada se deja SIN `votosRef` (no se escribe `[]`:
 * el motor distingue «ausente» = comportamiento histórico).
 */
export async function empaquetarVotosRef(molde: MoldeUniversal): Promise<MoldeUniversal> {
  const entradas = molde.paginasRef;
  if (!entradas?.length) return molde;
  const paginasRef: NonNullable<MoldeUniversal['paginasRef']> = [];
  for (const e of entradas) {
    if (!e.ocrRef) {
      paginasRef.push(e);
      continue;
    }
    const ocr = await cargarOcr(e.imagen).catch(() => null);
    const votos = ocr ? votosDesdeOcrRef(ocr) : [];
    if (!votos.length) {
      paginasRef.push(e);
      continue;
    }
    paginasRef.push({ ...e, votosRef: votos.map((v) => ({ texto: v.texto, x: v.x, y: v.y, ...(v.senalada ? { senalada: true } : {}) })) });
  }
  return { ...molde, paginasRef };
}
