'use client';

// F6 (PLAN-AGENTE-LAYOUT) — Almacenamiento INDEXEDDB de moldes importados.
//
// localStorage (`tamiz.moldeActivo.v1`, registry.ts) sigue siendo la fuente del
// molde ACTIVO; esta base agrega una BIBLIOTECA local por dispositivo:
//  · DB: `tamiz-moldes-v1` · store: `moldes` (keyPath 'id').
//  · Cada fila: { id, nombre, guardadoEn (ISO), version, json (molde plano),
//    checksum? } — el json se guarda SIN sobre (ya validado al importar).
//  · API cruda de IndexedDB, sin dependencias nuevas.
//  · activarGuardado NO revalida: delega en activarMolde() del registry
//    (misma validación que siempre — un solo camino de verdad).
//  · migrarDesdeLocalStorage(): si hay un molde activo viejo en localStorage,
//    lo copia a la biblioteca (idempotente — mismo contenido, misma id).

import type { MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';
import { pedir } from '../idb';
import { activarMolde } from './registry';

const DB_NOMBRE = 'tamiz-moldes-v1';
const STORE = 'moldes';

export interface GuardadoMolde {
  id: string;
  nombre: string;
  /** Fecha de guardado en ISO 8601. */
  guardadoEn: string;
  version: string;
  /** El MOLDE plano (sin sobre/checksum) — listo para activarMolde(). */
  json: MoldeUniversal;
  /** Hex del sha256 si vino del sobre con checksum de Studio. */
  checksum?: string;
}

/** Abre (y migra si hace falta) la base. Falla honesto si no hay IndexedDB. */
function abrirDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este entorno'));
      return;
    }
    const req = indexedDB.open(DB_NOMBRE, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB: no se pudo abrir'));
  });
}

/** Clave de identidad de un molde: qué PAPEL describe, no cómo se llama ni qué
 *  bytes tenga. Dueño 2026-12-05: *«solo deberia existir solo un molde de recibo
 *  de pago … unir lo mejor de uno y otro»* — mientras la fila se claveara por
 *  checksum, cada re-guardado (el `geometria_ref` de #53 cambió el hash) abría una
 *  fila NUEVA y dejaba la vieja viva, y `candidatosDeSesion` las mandaba las dos a
 *  competir por la misma hoja. `documento` es lo que el molde declara; si no lo
 *  declara, el `nombre` normalizado es lo único que queda.
 *
 *  Último segmento del `documento`, medido en el escritorio el 2026-12-05: el
 *  catálogo empaquetado escribe `generico/recibo_pago` y el molde importado del
 *  dueño declara `recibo_pago`. La familia del prefijo es ANAQUEL, no papel — con
 *  la cadena completa A no absorbía sus propias filas sembradas y seguían tres
 *  candidatos para una hoja. */
export function claveDocumentoDe(molde: MoldeUniversal): string {
  const documento = String(molde.documento ?? '').split('/').pop() ?? '';
  return slug(documento || molde.nombre || 'molde');
}

/** `molde_<clave>`: mismo papel ⇒ misma fila ⇒ `put` actualiza en vez de duplicar. */
function idDe(molde: MoldeUniversal): string {
  return `molde_${claveDocumentoDe(molde)}`.slice(0, 80);
}

/** Normalizador compartido: la clave con la que dos moldes se reconocen el mismo
 *  papel. Tolerante a tildes, mayúsculas, barras y espacios de sobra. */
export function slug(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** ¿Dos moldes describen el MISMO papel? Clave de documento igual, o nombre igual:
 *  lo segundo cubre al molde que declaró `documento` con otro texto (medido: el C
 *  decía `generico/recibo_pago` y el canónico `recibo_pago`, y los dos se llamaban
 *  «Recibo de pago»). Una sola regla, compartida con el barrido del catálogo. */
export function mismoPapel(a: MoldeUniversal, b: MoldeUniversal): boolean {
  if (claveDocumentoDe(a) === claveDocumentoDe(b)) return true;
  return slug(a.nombre) !== '' && slug(a.nombre) === slug(b.nombre);
}

/** ¿Esta fila la puso un humano en el dispositivo? La regla histórica del catálogo
 *  («el molde del operador manda») se respeta también en la absorción. */
function esDelOperador(molde: MoldeUniversal): boolean {
  return molde.meta?.origen === 'operador';
}

/** Decisión de guarda, SIN IndexedDB (pura para poder probarla, mismo criterio que
 *  `absorberDuplicados` en catalogo.ts). */
export interface PlanAbsorcion {
  id: string;
  /** Filas del MISMO papel (o con el mismo nombre) que esta guarda reemplaza. */
  absorbidos: string[];
  /** `true` si la fila vigente es del operador y la que llega no: no se toca nada. */
  intactaPorOperador: boolean;
}

export function planDeAbsorcion(
  existentes: readonly { id: string; nombre: string; json: MoldeUniversal }[],
  molde: MoldeUniversal,
): PlanAbsorcion {
  const id = idDe(molde);
  const vigente = existentes.find((f) => f.id === id);
  if (vigente && esDelOperador(vigente.json) && !esDelOperador(molde)) {
    return { id, absorbidos: [], intactaPorOperador: true };
  }
  const llegaDelOperador = esDelOperador(molde);
  return {
    id,
    // Entre dos filas del OPERADOR manda la que llega: la protección es contra el
    // catálogo («el catálogo jamás pisa lo tuyo»), no entre decisiones del humano
    // («Duro: un molde por documento, absorbe»). Sin esta cláusula A y `molde_rig_a56`
    // convivían guardado tras guardado — medido el 2026-12-05 en el A56: ninguna de
    // las dos absorbía a la otra porque las dos se declaraban del operador.
    absorbidos: existentes
      .filter((f) => f.id !== id && mismoPapel(f.json, molde) && (llegaDelOperador || !esDelOperador(f.json)))
      .map((f) => f.id),
    intactaPorOperador: false,
  };
}

/** Lista de moldes guardados, más recientes primero. */
export async function listarMoldes(): Promise<GuardadoMolde[]> {
  try {
    const db = await abrirDb();
    const filas = await pedir(db.transaction(STORE, 'readonly').objectStore(STORE).getAll() as IDBRequest<GuardadoMolde[]>);
    db.close();
    return filas.sort((a, b) => (a.guardadoEn < b.guardadoEn ? 1 : -1));
  } catch {
    return [];
  }
}

/** Resultado de guardar: la fila vigente + qué filas del MISMO papel se absorbieron. */
export interface ResultadoGuardado {
  fila: GuardadoMolde;
  /** Ids borrados por esta guarda (tenían el mismo `documento`, o el mismo nombre). */
  absorbidos: string[];
  /** `true` si la fila existente era del operador y la que llegaba no: no se tocó nada. */
  intactaPorOperador: boolean;
}

/**
 * Guarda un molde absorbiendo a sus duplicados. Dueño 2026-12-05: *«solo deberia
 * existir solo un molde … unir lo mejor de uno y otro»* — dos filas del mismo papel
 * significaba dos candidatos al OCR y que ganara el peor (medido en el A56: ganaba el
 * molde de Studio y tapaba al que tiene el ancla local). La regla histórica sobrevive:
 * **un molde del catálogo jamás pisa al del operador**, y aquí tampoco lo absorbe.
 */
export async function guardarMolde(
  molde: MoldeUniversal,
  checksum?: string,
): Promise<ResultadoGuardado> {
  const db = await abrirDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const existentes = (await pedir(store.getAll() as IDBRequest<GuardadoMolde[]>)) ?? [];
  const { id, absorbidos, intactaPorOperador } = planDeAbsorcion(existentes, molde);
  const actual = existentes.find((f) => f.id === id);
  if (intactaPorOperador && actual) {
    db.close();
    return { fila: actual, absorbidos: [], intactaPorOperador: true };
  }
  const fila: GuardadoMolde = {
    id,
    nombre: molde.nombre,
    guardadoEn: new Date().toISOString(),
    version: molde.version,
    json: molde,
    ...(checksum ? { checksum } : {}),
  };
  for (const viejo of absorbidos) await pedir(store.delete(viejo));
  await pedir(store.put(fila));
  await new Promise<void>((resolver, rechazar) => {
    tx.oncomplete = () => resolver();
    tx.onerror = () => rechazar(tx.error ?? new Error('IndexedDB: no se pudo guardar'));
  });
  db.close();
  return { fila, absorbidos, intactaPorOperador: false };
}

/** Borra un molde por id. */
export async function borrarMolde(id: string): Promise<void> {
  const db = await abrirDb();
  await pedir(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id));
  db.close();
}

/**
 * AUTO (2026-11-27): el molde IDENTIFICADO por el router vive en la biblioteca,
 * no en localStorage — el lote multipágina y las páginas esperadas lo necesitan
 * por nombre. Más nuevo primero si hubiera dos filas con el mismo nombre.
 */
export async function moldePorNombre(nombre: string): Promise<MoldeUniversal | null> {
  if (!nombre) return null;
  const fila = (await listarMoldes()).find((f) => f.nombre === nombre);
  return fila?.json ?? null;
}

/** Carga la fila y activa su molde vía el registry EXISTENTE (validación
 *  única — aquí no se duplica esMoldeUniversal). */
export async function activarGuardado(
  id: string,
): Promise<{ ok: boolean; errores: string[]; nombre?: string }> {
  const db = await abrirDb();
  const fila = await pedir(db.transaction(STORE, 'readonly').objectStore(STORE).get(id) as IDBRequest<GuardadoMolde | undefined>);
  db.close();
  if (!fila) return { ok: false, errores: ['El molde guardado ya no existe en el dispositivo.'] };
  return activarMolde(fila.json);
}

/** Migra el molde activo viejo (localStorage `tamiz.moldeActivo.v1`) a la
 *  biblioteca IndexedDB. Silencioso y UNIFORME: pasa por `guardarMolde`, así la
 *  copia migada cae en la misma fila del documento (id por `documento`) en vez de
 *  abrir una segunda con prefijo `molde_local_` — que era otra fuente de duplicados. */
export async function migrarDesdeLocalStorage(): Promise<void> {
  try {
    if (typeof window === 'undefined') return;
    const crudo = window.localStorage.getItem('tamiz.moldeActivo.v1');
    if (!crudo) return;
    const molde = JSON.parse(crudo) as MoldeUniversal;
    if (typeof molde?.nombre !== 'string' || typeof molde?.campos === 'undefined') return;
    await guardarMolde(molde);
  } catch {
    /* migración best-effort: nunca bloquea el panel */
  }
}
