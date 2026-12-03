// Autoría de referencias: `paginasRef` vive AQUÍ y no en el contrato compartido
// porque el molde que se distribuye a un teléfono no puede transportar punteros a
// imágenes de un documento real, rutas a sidecars de OCR locales ni el texto
// impreso del papel — y el lienzo del Editor, las páginas navegables y el GC de
// blobs de Studio sí necesitan esas tres cosas mientras se calibra.

import type { MoldeUniversal } from '@/lib/molde/universal-types';

/** Una hoja de referencia del Editor: el escaneo limpio sobre el que se dibuja el
 *  molde, más lo que Studio resuelve localmente para calibrarla. */
export interface PaginaRef {
  pagina: number;
  /** Clave local de Studio: `/api/upload/<uuid>.png`, `idb:<uuid>/<nombre>` o una
   *  ruta de `/public`. Nunca un dataURL. */
  imagen: string;
  /** sha256 de la imagen: sello de procedencia del sidecar. */
  imagenHash?: string;
  /** Sidecar de OCR de esa imagen (`/api/ocr/<uuid>`, fuera del repo). */
  ocrRef?: string;
  /** PALABRAS de esa hoja normalizadas (centro 0-1): dato DERIVADO del sidecar,
   *  recalculado al guardar — con ellas vota el arnés geométrico del Editor. */
  votosRef?: { texto: string; x: number; y: number; senalada?: boolean }[];
}

/** Molde tal como lo guarda Studio: el contrato compartido + su autoría. */
export type MoldeDeAutoria = MoldeUniversal & { paginasRef?: PaginaRef[] };

/** El molde que se distribuye. Se llama ANTES de calcular el checksum, para que
 *  el sobre cubra exactamente lo que viaja. */
export function sinAutoria(molde: MoldeDeAutoria): MoldeUniversal {
  if (!('paginasRef' in molde)) return molde;
  // Rest a props sueltas: conserva el orden de claves, así `JSON.stringify` del
  // sobre sale idéntico al que Tamiz va a recalcular.
  const { paginasRef: fuera, ...contrato } = molde;
  void fuera;
  return contrato;
}
