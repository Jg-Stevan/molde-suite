'use client';

// Persistencia del OCR por DOCUMENTO (imagen de referencia), no por corrida.
//
// El sidecar vive fuera del repo (`uploads/<uuid>.ocr.json`, servido por
// /api/ocr) y guarda el sha256 de la imagen calculado por el servidor. El molde
// solo lleva el puntero `paginasRef[].ocrRef` (+ `imagenHash`), así el texto de
// un documento real nunca se commitea — y ese bloque es de autoría: no sale en
// el molde que se distribuye (`sinAutoria`).
//
// Best-effort por diseño: en modo estático (imagen `idb:`/dataURL) o sin
// servidor no hay nada que persistir y devolvemos null — la capa OCR del
// editor sigue funcionando igual.

import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

import { urlSidecar } from '@/lib/ocr/ocr-motor';

export interface OcrPersistido {
  version: number;
  imagen: string;
  imagenHash: string;
  motor: string;
  idioma: string;
  conf: number | null;
  dims: { w: number; h: number };
  lineas: LineaOcr[];
  /** Palabras señaladas en la capa OCR: id `línea:palabra` + texto de control. */
  señaladas?: { id: string; texto: string }[];
  /** Índices de línea excluidos de la capa (ruido eliminado al mapear). */
  excluidas?: number[];
  creado: string;
  actualizado?: string;
}

export interface DatosOcr {
  motor: string;
  idioma: string;
  conf: number | null;
  dims: { w: number; h: number };
  lineas: LineaOcr[];
}

export interface AnotacionesOcr {
  señaladas: { id: string; texto: string }[];
  excluidas: number[];
}

const IMAGEN_UPLOAD = /^\/api\/upload\/([a-zA-Z0-9-]{8,})\.(png|jpe?g|webp|heic|heif)$/i;

/** uuid de la imagen si es un upload de esta API; null si no es persistible. */
export function uuidDeImagen(imagen: string): string | null {
  return IMAGEN_UPLOAD.exec(imagen)?.[1] ?? null;
}

/** Puntero que va en `paginasRef[].ocrRef` para esa imagen. */
export function ocrRefDe(imagen: string, motor?: string | null): string | null {
  const uuid = uuidDeImagen(imagen);
  return uuid ? urlSidecar(uuid, motor) : null;
}

/**
 * OCR ya guardado para esa imagen CON ESE MOTOR, o null (no guardado / no
 * persistible / declarado por otro motor). Sin `motor` se lee el sidecar
 * histórico, que es el del motor por defecto.
 */
export async function cargarOcr(imagen: string, motor?: string | null): Promise<OcrPersistido | null> {
  const uuid = uuidDeImagen(imagen);
  if (!uuid) return null;
  try {
    const r = await fetch(urlSidecar(uuid, motor), { cache: 'no-store' });
    if (!r.ok) return null;
    const d = (await r.json()) as OcrPersistido;
    // El sidecar es de ESTA imagen exacta y trae líneas utilizables.
    if (d?.imagen !== imagen || !Array.isArray(d.lineas) || d.lineas.length === 0) return null;
    if (!d.dims || !(d.dims.w > 0) || !(d.dims.h > 0)) return null;
    // Pedimos un motor concreto: si el archivo declara otro, la geometría no es
    // la que se pidió (índices y cajas no coinciden) y no sirve.
    if (motor && d.motor !== motor) return null;
    return d;
  } catch {
    return null;
  }
}

/** Guarda (o sobrescribe) el OCR de la imagen. Devuelve {url, imagenHash} u null. */
export async function guardarOcr(
  imagen: string,
  datos: DatosOcr,
): Promise<{ url: string; imagenHash: string } | null> {
  return putOcr(imagen, datos);
}

/** Guarda SOLO las anotaciones (señaladas/excluidas): el servidor fusiona sobre
 *  el sidecar previo, así no se reenvía el OCR cada clic. Van al sidecar DEL
 *  MOTOR indicado, porque son índices de esa capa. */
export async function guardarAnotaciones(
  imagen: string,
  ann: AnotacionesOcr,
  motor?: string | null,
): Promise<{ url: string; imagenHash: string } | null> {
  return putOcr(imagen, motor ? { ...ann, motor } : ann);
}

async function putOcr(imagen: string, body: object): Promise<{ url: string; imagenHash: string } | null> {
  const uuid = uuidDeImagen(imagen);
  if (!uuid) return null;
  try {
    const r = await fetch('/api/ocr', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imagen, ...body }),
    });
    if (!r.ok) return null;
    const d = (await r.json()) as { url?: string; imagenHash?: string };
    return d.url && d.imagenHash ? { url: d.url, imagenHash: d.imagenHash } : null;
  } catch {
    return null;
  }
}
