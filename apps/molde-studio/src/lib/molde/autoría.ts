// Autoría de referencias: `paginasRef` vive AQUÍ y no en el contrato compartido
// porque el molde que se distribuye a un teléfono no puede transportar punteros a
// imágenes de un documento real ni rutas a sidecars de OCR locales — y el lienzo del
// Editor, las páginas navegables y el GC de blobs de Studio sí necesitan esas cosas
// mientras se calibra. La capa DERIVADA (rótulos de la plantilla con su centro
// normalizado) sí viaja, como `MoldeUniversal.geometriaRef`: es texto impreso del
// formato, del mismo modo que `identificacion.anclas[].texto` ya viajaba.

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
 *  el sobre cubra exactamente lo que viaja.
 *
 *  `paginasRef` NO viaja entera: `imagen` y `ocrRef` son punteros locales. Lo que sí
 *  viaja es su capa derivada — `votosRef`, rótulos de la plantilla con centro
 *  normalizado — que se reempaqueta como `geometriaRef` (plan `stoic-lake-swan` F1).
 *  Con ella el arnés de Tamiz vota interpolando; sin ella solo le quedan las anclas
 *  dibujadas, y una columna sin rótulos es extrapolación. */
export function sinAutoria(molde: MoldeDeAutoria): MoldeUniversal {
  if (!('paginasRef' in molde)) return molde;
  // Rest a props sueltas: conserva el orden de claves, así `JSON.stringify` del
  // sobre sale idéntico al que Tamiz va a recalcular.
  const { paginasRef: fuera, ...contrato } = molde;
  const paginas = (fuera ?? [])
    .filter((p) => Array.isArray(p?.votosRef) && p.votosRef.length > 0)
    .map((p) => ({
      pagina: p.pagina,
      votos: (p.votosRef ?? []).map((v) => ({
        texto: v.texto,
        x: v.x,
        y: v.y,
        ...(v.senalada ? { senalada: true } : {}),
      })),
    }));
  if (paginas.length === 0) return contrato;
  return { ...contrato, geometriaRef: paginas };
}
