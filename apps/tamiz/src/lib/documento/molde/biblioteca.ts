// Vista de la BIBLIOTECA de moldes del dispositivo (IndexedDB `tamiz-moldes-v1`).
// Puro a propósito: sin DOM ni IndexedDB — `listarMoldes` es la única puerta de
// I/O y la UI solo pinta `FilaBiblioteca[]`. Una fila por PAPEL (`mismoPapel`),
// con la versión real de `GuardadoMolde.version` (no se parsea el JSON).

import type { TipoCampo, MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';
import { claveDocumentoDe, listarMoldes, mismoPapel, type GuardadoMolde } from './almacen';

export interface FilaBiblioteca {
  id: string;
  nombre: string;
  version: string;
  claveDocumento: string;
  documento: string;
  descripcion: string;
  campos: number;
  porTipo: Record<TipoCampo, number>;
  /** Rótulos únicos de campo + identificación (normalizados sin acentos/mayúsculas). */
  anclas: number;
  obligatorios: number;
  opcionales: number;
  origen: 'catalogo' | 'operador';
  guardadoEn: string;
  fechaCorta: string;
  /** Bytes del JSON GUARDADO (no del archivo original), 1 decimal, mínimo 0.1. */
  tamanoKb: number;
  checksumCorto: string | null;
  activo: boolean;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function tamanoKbDeMolde(molde: MoldeUniversal): number {
  const bytes = new TextEncoder().encode(JSON.stringify(molde)).length;
  return Math.max(0.1, Math.round((bytes / 1024) * 10) / 10);
}

export function contarAnclas(molde: MoldeUniversal): number {
  const vistos = new Set<string>();
  const sumar = (texto: string | undefined): void => {
    const t = (texto ?? '').trim().toLowerCase();
    if (t) vistos.add(t);
  };
  for (const c of molde.campos) {
    sumar(c.ancla?.texto);
    for (const a of c.anclas ?? []) sumar(a.texto);
    sumar(c.ancla_respaldo);
  }
  for (const a of molde.identificacion?.anclas ?? []) sumar(a.texto);
  return vistos.size;
}

export function etiquetaFecha(iso: string, ahora: Date = new Date()): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  const hhmm = `${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
  const mismoDia = (a: Date, b: Date): boolean =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (mismoDia(fecha, ahora)) return `Hoy, ${hhmm}`;
  const ayer = new Date(ahora);
  ayer.setDate(ayer.getDate() - 1);
  if (mismoDia(fecha, ayer)) return `Ayer, ${hhmm}`;
  return `${fecha.getDate()} ${MESES[fecha.getMonth()]}, ${hhmm}`;
}

function filaDe(fila: GuardadoMolde, activo: boolean, ahora: Date): FilaBiblioteca {
  const porTipo: Record<TipoCampo, number> = { texto: 0, presencia: 0, firma: 0, checkbox: 0 };
  let obligatorios = 0;
  for (const c of fila.json.campos) {
    porTipo[c.tipo] += 1;
    if (c.obligatorio) obligatorios += 1;
  }
  return {
    id: fila.id,
    nombre: fila.nombre,
    version: fila.version,
    claveDocumento: claveDocumentoDe(fila.json),
    documento: fila.json.documento ?? 'general',
    descripcion: fila.json.descripcion ?? '',
    campos: fila.json.campos.length,
    porTipo,
    anclas: contarAnclas(fila.json),
    obligatorios,
    opcionales: fila.json.campos.length - obligatorios,
    origen: fila.json.meta?.origen === 'operador' ? 'operador' : 'catalogo',
    guardadoEn: fila.guardadoEn,
    fechaCorta: etiquetaFecha(fila.guardadoEn, ahora),
    tamanoKb: tamanoKbDeMolde(fila.json),
    checksumCorto: fila.checksum ? fila.checksum.slice(0, 8) : null,
    activo,
  };
}

/**
 * Resumen para la UI: el molde activo primero (solo la primera fila que coincide
 * por PAPEL gana el chip) y el resto en el orden recibido — `listarMoldes` ya
 * llega más reciente primero, y `Array.sort` es estable.
 */
export function resumenBiblioteca(
  filas: readonly GuardadoMolde[],
  activo: MoldeUniversal | null,
  ahora: Date = new Date(),
): FilaBiblioteca[] {
  let activoMarcado = false;
  const resumen = filas.map((f) => {
    const esActivo = !activoMarcado && activo !== null && mismoPapel(f.json, activo);
    if (esActivo) activoMarcado = true;
    return filaDe(f, esActivo, ahora);
  });
  return resumen.sort((a, b) => Number(b.activo) - Number(a.activo));
}

export async function cargarResumenBiblioteca(
  activo: MoldeUniversal | null,
): Promise<FilaBiblioteca[]> {
  return resumenBiblioteca(await listarMoldes(), activo);
}
