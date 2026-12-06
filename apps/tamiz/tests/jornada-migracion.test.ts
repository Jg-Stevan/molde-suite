/**
 * Migración de la base LEGADA «e14-jornada-v1» → «tamiz-jornada-v1» y del
 * formato 1 (`actasSesion`) al 2 (`documentosSesion`) — decisión del dueño
 * (inventario P1). Contra fake-indexeddb: IndexedDB de verdad en memoria —
 * sin DOM, sin red. La migración copia solo los huecos de la base nueva y
 * borra la legada; el registro v1 se normaliza al leer (mismo criterio del
 * plan e68: normalizar solo al leer).
 */
import { describe, expect, test } from "bun:test";
import "fake-indexeddb/auto";

import {
  cargarJornada,
  guardarJornada,
} from "../src/lib/documento/jornada";

/** Registro tal como lo dejó la app anterior: formato 1, contador con el
 *  nombre viejo. */
const REGISTRO_V1 = {
  version: 1,
  historial: [],
  completadas: 3,
  asignadasHoy: 5,
  actasSesion: 7,
  colaOffline: 0,
  solicitudesRescaneo: 1,
  motivosNoEnvio: { firma: 2 },
};

/** Siembra la base LEGADA con el esquema y el registro viejos. */
async function sembrarLegada(): Promise<void> {
  const req = indexedDB.open("e14-jornada-v1");
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains("estado")) db.createObjectStore("estado");
    if (!db.objectStoreNames.contains("acta")) db.createObjectStore("acta");
    if (!db.objectStoreNames.contains("crudas"))
      db.createObjectStore("crudas", { keyPath: "id", autoIncrement: true });
  };
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("estado", "readwrite");
    tx.objectStore("estado").put(REGISTRO_V1, "jornada");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
}

describe("migración de la base legada (inventario P1)", () => {
  test("v1 con actasSesion → v2 con documentosSesion (normalizada al leer)", async () => {
    await sembrarLegada();
    const estado = await cargarJornada();
    expect(estado).not.toBeNull();
    expect(estado?.version).toBe(2);
    expect(estado?.documentosSesion).toBe(7);
    expect(estado?.completadas).toBe(3);
    // Poda al leer (inventario P1): los campos retirados del formato no
    // sobreviven a la normalización, ni siquiera si el registro los trae.
    expect("motivosNoEnvio" in (estado as object)).toBe(false);
    expect("asignadasHoy" in (estado as object)).toBe(false);
    expect("colaOffline" in (estado as object)).toBe(false);
    expect("solicitudesRescaneo" in (estado as object)).toBe(false);
    expect("actasSesion" in (estado as object)).toBe(false);
  });

  test("la jornada re-guardada persiste ya en v2 (roundtrip del formato nuevo)", async () => {
    const estado = await cargarJornada();
    expect(estado).not.toBeNull();
    await guardarJornada({ ...(estado as NonNullable<typeof estado>), completadas: 4 });
    const releida = await cargarJornada();
    expect(releida?.version).toBe(2);
    expect(releida?.completadas).toBe(4);
    expect(releida?.documentosSesion).toBe(7);
  });
});
