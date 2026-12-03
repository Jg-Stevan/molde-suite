// ALMACÉN LOCAL DE EVIDENCIA (ronda #37, F2) — IndexedDB VANILLA, anillo de 5
// corridas. Mismo patrón de `jornada.ts` y `masiva/cola.ts`: cero dependencias
// nuevas, errores de IDB que NUNCA tumban la app.
//
// POR QUÉ EXISTE. Tras un EN_REVISION_HUMANA el acta y las fotos crudas quedan a
// 0 filas a propósito (`politica/auto-guardado.ts`: lo que revisa un humano no se
// auto-guarda) y la foto PROCESADA no es recuperable: el informe de la ronda #36
// hubo que medirlo en el momento, conectando el teléfono por CDP, y aun así una
// carrera de escrituras se comió la línea de una corrida. Este almacén no decide
// nada ni guarda nada para el negocio — conserva los ÚLTIMOS CINCO hechos forenses
// del dispositivo para poder describirlos después.
//
// PRIVACIDAD. El contenido es dato de documento por naturaleza, así que: (a) no
// sale nunca del dispositivo — no hay envío, ni export, ni referencia desde la
// navegación del operador; (b) vive solo bajo el panel DEV; (c) tope duro de 5 por
// antigüedad y borrado en un clic; (d) `bun run privacidad` lo vigila en gates.
//
// La foto se guarda como JPEG re-encodeado (calidad CALIDAD_EVIDENCIA), no como el
// dataURL base64 que trae el acta: el base64 infla ~33 % los bytes reales y en un
// celular de gama baja 5 fotos así pesan. Se compacta AL ESCRIBIR y se materializa
// AL LEER, igual que el kit e68/e69 de la jornada.

import type { Acta, ResumenMoldeActa } from '@molde-suite/scanner-core/dominio/types';
import { logger } from '../../logger';

const DB_NOMBRE = 'e14-diag-v1';
const DB_VERSION = 1;
const STORE = 'corridas';

/** Tope duro del anillo (orden del dueño, ronda #37: «sí, con tope de 5»). */
export const TOPE_EVIDENCIA = 5;

/** Calidad JPEG de la evidencia: suficiente para leer un rótulo impreso y ver un
 *  trazo de firma; no es la imagen de archivo, es la de diagnóstico. */
const CALIDAD_EVIDENCIA = 0.72;

export interface CorridaEvidencia {
  id: number;
  /** Epoch ms de la corrida (orden del anillo). */
  ts: number;
  titulo: string;
  status: string;
  fuente: string;
  /** Nombre del molde que evaluó la hoja (null = sin molde activo). */
  moldeNombre: string | null;
  ok: number;
  total: number;
  score: number;
  /** De dónde salió el quad de recorte (`'identidad'` = NO se rectificó). */
  origenQuad: string | null;
  /** El resumen forense completo, tal cual lo publica el puente (F1.1/F1.3). */
  resumen: ResumenMoldeActa | null;
  /** Foto procesada compactada. null si el acta no la traía o no se pudo codificar. */
  foto: Blob | null;
}

let dbSingleton: IDBDatabase | null = null;

function abrirDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (dbSingleton) {
      resolve(dbSingleton);
      return;
    }
    if (typeof indexedDB === 'undefined') {
      reject(new Error('SIN_INDEXEDDB'));
      return;
    }
    const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
    req.onupgradeneeded = (e: IDBVersionChangeEvent) => {
      const db = req.result;
      const vieja = e?.oldVersion ?? 0;
      if (vieja < 1 && !db.objectStoreNames.contains(STORE)) {
        // keyPath propia + índice por ts: el anillo se recorta por antigüedad y la
        // lista se sirve más nueva primero sin ordenar en memoria.
        const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('por_ts', 'ts');
      }
    };
    req.onsuccess = () => {
      dbSingleton = req.result;
      dbSingleton.onclose = () => {
        dbSingleton = null;
      };
      resolve(dbSingleton);
    };
    req.onerror = () => reject(req.error ?? new Error('IDB_DIAG_NO_ABRIO'));
    req.onblocked = () => reject(new Error('IDB_DIAG_BLOQUEADA'));
  });
}

function pedir<T>(req: IDBRequest<T>, contexto: string): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error(contexto));
  });
}

function dataUrlABlob(dataUrl: string): Blob | null {
  const m = /^data:([^;,]+);base64,(.*)$/.exec(dataUrl);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: m[1] });
  } catch {
    return null;
  }
}

export function blobADataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const lector = new FileReader();
      lector.onload = () => resolve(typeof lector.result === 'string' ? lector.result : null);
      lector.onerror = () => resolve(null);
      lector.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
}

/** dataURL del acta → JPEG compacto. Si el re-encode falla se guarda el blob
 *  ORIGINAL: una evidencia algo más pesada vale más que ninguna evidencia. */
async function compactarFoto(dataUrl: string): Promise<Blob | null> {
  const crudo = dataUrlABlob(dataUrl);
  if (!crudo) return null;
  try {
    const bitmap = await createImageBitmap(crudo);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return crudo;
      ctx.drawImage(bitmap, 0, 0);
      const jpeg = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', CALIDAD_EVIDENCIA),
      );
      return jpeg && jpeg.size > 0 ? jpeg : crudo;
    } finally {
      bitmap.close?.();
    }
  } catch {
    return crudo;
  }
}

/** El acta se queda sin evidencia cuando no hay ni foto ni molde evaluado: no es
 *  un hecho forense, es ruido ocupando el anillo. Y la SIMULACIÓN nunca contamina
 *  lo persistido (doctrina de `jornada.ts`): lo que se ve aquí tienen que ser
 *  documentos de verdad, no las escenas del guion. */
export function mereceEvidencia(acta: Acta): boolean {
  return acta.fuente !== 'SIMULACION' && Boolean(acta.fotoProcesada || acta.evaluacionMolde);
}

/** Cabecera ESCALAR de la corrida, derivada del acta sin tocar el DOM ni IDB. Vive
 *  separada de `guardarCorridaEvidencia` para poder fijar en test QUÉ entra al
 *  anillo y con qué rótulo: el visor DEV se juzga por estas cifras, y son la parte
 *  del almacén que no necesita navegador. */
export function cabeceraEvidencia(acta: Acta): Pick<
  CorridaEvidencia,
  'titulo' | 'status' | 'fuente' | 'moldeNombre' | 'ok' | 'total' | 'score' | 'origenQuad'
> {
  const resumen = acta.evaluacionMolde ?? null;
  return {
    titulo: acta.titulo,
    status: acta.status,
    fuente: acta.fuente,
    moldeNombre: resumen?.moldeNombre ?? null,
    ok: resumen?.ok ?? 0,
    total: resumen?.total ?? 0,
    score: acta.score,
    origenQuad: resumen?.geometria?.origenQuad ?? null,
  };
}

/**
 * Escribe la corrida y recorta el anillo a `TOPE_EVIDENCIA` por antigüedad.
 * NO LANZA: la evidencia es un efecto secundario del escaneo y jamás puede
 * romperlo (mismo criterio que `guardarJornada`).
 */
export async function guardarCorridaEvidencia(acta: Acta): Promise<void> {
  if (!mereceEvidencia(acta)) return;
  try {
    const db = await abrirDb();
    const foto = acta.fotoProcesada ? await compactarFoto(acta.fotoProcesada) : null;
    const registro = {
      ts: Date.now(),
      ...cabeceraEvidencia(acta),
      resumen: acta.evaluacionMolde ?? null,
      foto,
    };
    const tx = db.transaction(STORE, 'readwrite');
    await pedir(tx.objectStore(STORE).add(registro), 'IDB_DIAG_ADD');
    // Recorte del anillo: `por_ts` da las claves ascendentes, así que sobran las
    // de arriba. Se leen SOLO las claves (no los Blobs) y se borra en la misma
    // transacción, de modo que el almacén nunca quede más allá de TOPE+1 filas.
    const claves = await pedir<IDBValidKey[]>(
      tx.objectStore(STORE).index('por_ts').getAllKeys(),
      'IDB_DIAG_KEYS',
    );
    for (const vieja of claves.slice(0, Math.max(0, claves.length - TOPE_EVIDENCIA))) {
      tx.objectStore(STORE).delete(vieja);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IDB_DIAG_TX'));
      tx.onabort = () => reject(tx.error ?? new Error('IDB_DIAG_ABORTO'));
    });
  } catch (e) {
    // QuotaExceededError incluido: se loguea y se sigue escaneando.
    logger.warn('[evidencia] no se pudo guardar la corrida', { mensaje: (e as Error).message });
  }
}

/** Corridas guardadas, más nueva primero. */
export async function listarCorridasEvidencia(): Promise<CorridaEvidencia[]> {
  try {
    const db = await abrirDb();
    const tx = db.transaction(STORE, 'readonly');
    // `getAll` del índice viene ascendente por `ts`; el almacén está topado a 5
    // filas, así que se ordena en memoria en vez de pelear con la dirección del
    // cursor (el `lib.dom.d.ts` del proyecto no expone el argumento `direction`).
    const filas = await pedir<CorridaEvidencia[]>(
      tx.objectStore(STORE).index('por_ts').getAll(),
      'IDB_DIAG_GETALL',
    );
    return filas.reverse().slice(0, TOPE_EVIDENCIA);
  } catch (e) {
    logger.warn('[evidencia] no se pudo listar', { mensaje: (e as Error).message });
    return [];
  }
}

/** Vaciar el almacén (botón BORRAR TODO del panel DEV). */
export async function borrarEvidencia(): Promise<void> {
  try {
    const db = await abrirDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IDB_DIAG_CLEAR'));
    });
  } catch (e) {
    logger.warn('[evidencia] no se pudo borrar', { mensaje: (e as Error).message });
  }
}
