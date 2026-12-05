'use client';

// Votos del ARNÉS GEOMÉTRICO desde la hoja de referencia del molde.
//
// El Editor ya persiste el OCR de esa hoja (`paginasRef[].ocrRef` → sidecar
// `/api/ocr/<uuid>`, fuera del repo). Convertirlo en votos cuesta UN GET local,
// pero el conjunto NO es «todas las palabras leídas»: son los RÓTULOS QUE EL MOLDE
// DECLARA (`vocabDeRotulos`), colocados donde el OCR de la referencia los encontró.
// El texto lo elige la autoría; la posición la mide la hoja.
//
// Por qué no las palabras del OCR (medido 2026-12-03): la hoja de referencia es un
// recibo ya impreso con datos, así que el paquete crudo metía en la geometría los
// nombres, los documentos de identidad, el importe y el IBAN de UN documento
// concreto — y el arnés se enderezaba con memoria de papel (regla 6 del criterio).
// Además no generalizaba: de los 103, 97 no son ningún rótulo declarado (medido con
// `vocabDeRotulos` sobre el sidecar), y votados así solo casaban 26 en otro recibo
// del mismo formato — cifra de la pantalla de verificación, no reproducible desde el
// repo porque aquí no hay más que un sidecar.
//
// Sin sidecar (referencia aún sin OCR, o import estático sin uuid) la página
// devuelve `null` y el motor vota solo con las anclas de los campos — el
// comportamiento anterior, intacto.

import { votosAnclasRef, type VotoReferencia } from '@/lib/molde/universal-engine';
import { declararRectsIdentificacion } from '@molde-suite/scanner-core/molde/identificacion-molde';
import { cargarOcr, type OcrPersistido } from '@/lib/ocr/ocr-persistencia';
import type { MoldeDeAutoria, PaginaRef } from '@/lib/molde/autoría';
import type { MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';

/** Líneas del sidecar sin las que el operador potó al mapear (ruido). */
function visibles(ocr: Pick<OcrPersistido, 'lineas' | 'excluidas'>) {
  const fuera = new Set(ocr.excluidas ?? []);
  return fuera.size ? ocr.lineas.filter((_, i) => !fuera.has(i)) : ocr.lineas;
}

/** Votos de la página `pagina` desde el sidecar ya cargado. Puro: lo que el molde
 *  declara, colocado donde el OCR de la referencia lo leyó. */
export function votosDesdeSidecar(
  molde: MoldeUniversal,
  pagina: number,
  ocr: Pick<OcrPersistido, 'lineas' | 'excluidas' | 'dims'>,
): VotoReferencia[] {
  return votosAnclasRef(molde, pagina, { lineas: visibles(ocr), dims: ocr.dims });
}

/** Votos por página de la CORRIDA (índice 0-based ↔ `canvases` del motor). */
export async function votosDeReferencia(
  molde: MoldeUniversal,
  nPaginas: number,
): Promise<(VotoReferencia[] | null)[]> {
  const out: (VotoReferencia[] | null)[] = [];
  for (let p = 0; p < nPaginas; p++) {
    const entrada = molde.paginasRef?.find((e) => e.pagina === p + 1);
    if (!entrada?.ocrRef) {
      out.push(null);
      continue;
    }
    const ocr = await cargarOcr(entrada.imagen);
    out.push(ocr ? votosDesdeSidecar(molde, p + 1, ocr) : null);
  }
  return out;
}

/**
 * EMPAQUETAR los votos dentro del JSON de autoría (#75, ronda #37). El puntero
 * `ocrRef` es una ruta LOCAL de Studio: Tamiz no puede abrirla, así que su arnés
 * votaba solo con las anclas declaradas (medido: `votosRef: 0` frente a los
 * 46-48 votos de la verificación del dueño). Al guardar se resuelve el sidecar y
 * los votos quedan junto a su página — es dato DERIVADO, se recalcula en cada
 * guardado y nunca se edita a mano.
 *
 * Lo que viaja son RÓTULOS DECLARADOS con su posición medida, nunca palabras del
 * papel: `sinAutoria` degrada el bloque a `{pagina, votosRef}` antes del checksum,
 * y `votosRefDelMolde` filtra al leer un paquete crudo anterior a esta regla.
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
    const votos = ocr ? votosDesdeSidecar(molde, e.pagina, ocr) : [];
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
