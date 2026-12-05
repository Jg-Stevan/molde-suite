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
import { declararRectsIdentificacion } from '@molde-suite/scanner-core/molde/identificacion-molde';
import { cargarOcr } from '@/lib/ocr/ocr-persistencia';
import type { MoldeDeAutoria, PaginaRef } from '@/lib/molde/autoría';

/** Votos por página de la CORRIDA (índice 0-based ↔ `canvases` del motor). */
export async function votosDeReferencia(
  paginasRef: PaginaRef[] | undefined,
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
 * EMPAQUETAR los votos dentro del JSON de autoría (#75, ronda #37). El puntero
 * `ocrRef` es una ruta LOCAL de Studio, así que al guardar se resuelve el sidecar
 * y las palabras normalizadas quedan junto a su página. Es dato DERIVADO: se
 * recalcula en cada guardado y nunca se edita a mano. El molde que se exporta se
 * sanea con `sinAutoria` — el otro host vota con lo que mide en la foto.
 *
 * Sin sidecar resuelto la entrada se deja SIN `votosRef` (no se escribe `[]`:
 * el motor distingue «ausente» = comportamiento histórico).
 */
export async function empaquetarVotosRef(molde: MoldeDeAutoria): Promise<MoldeDeAutoria> {
  const entradas = molde.paginasRef;
  if (!entradas?.length) return molde;
  const paginasRef: PaginaRef[] = [];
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

/**
 * DECLARAR la posición de los rótulos de `identificacion` (plan 2026-12-04 §A).
 * Los votos de `paginasRef` solo existen acá, en Studio; Tamiz evalúa con el
 * molde saneado (`sinAutoria`). Para que el arnés de Tamiz pueda triangular la
 * geometría de un pie de página lleno de firmas —donde casi ningún campo de
 * texto tiene ancla— los rótulos que identifican el papel tienen que llevar su
 * posición DECLARADA dentro del contrato. Se mide en el sidecar de la hoja de
 * referencia y se guarda en el molde: dato derivado, y los `rect` escritos a mano
 * se respetan (no se pisan).
 */
export async function empaquetarRectsIdentificacion(
  molde: MoldeDeAutoria,
): Promise<{ molde: MoldeDeAutoria; declaradas: number; sin_posicion: string[] }> {
  const vacio = { molde, declaradas: 0, sin_posicion: [] };
  const regla = molde.identificacion;
  if (!regla?.anclas?.length) return vacio;
  const entrada = molde.paginasRef?.find((e) => e.pagina === (regla.pagina ?? 1));
  if (!entrada?.ocrRef) return vacio;
  const ocr = await cargarOcr(entrada.imagen).catch(() => null);
  if (!ocr?.lineas?.length) return vacio;
  const r = declararRectsIdentificacion(molde, ocr.lineas, ocr.dims.w, ocr.dims.h);
  return { molde: r.molde as MoldeDeAutoria, declaradas: r.declaradas, sin_posicion: r.sin_posicion };
}
