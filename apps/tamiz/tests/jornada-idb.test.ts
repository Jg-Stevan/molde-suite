/**
 * El slot «en-revisión» y el store «crudas» ya tienen ciclo completo
 * (F4-001/F4-002, auditoría): el slot se ESCRIBE por edición y AHORA SE LEE
 * al arrancar (arrancarJornada → leerActaEnRevision → documentoActual + vista
 * «revision»), y las fotos crudas archivadas sin verificación tienen ruta de
 * BORRADO (borrarCrudasDeIdb, llamada desde reiniciarJornada). Tests contra
 * fake-indexeddb: IndexedDB de verdad en memoria — sin DOM, sin red.
 */
import { describe, expect, test } from "bun:test";
import "fake-indexeddb/auto";

import type { Documento } from "@molde-suite/scanner-core/dominio/types";

import {
  borrarCrudasDeIdb,
  guardarActaEnRevision,
  guardarCrudaEnIdb,
  leerActaEnRevision,
} from "../src/lib/documento/jornada";

/** Documento mínima para IDB: compactarActa solo toca fotos; sin dataURLs el slot
 * queda sin Blobs (ruta «actas sin fotos» del módulo). */
const ACTA = {
  id: "acta-prueba-1",
  status: "EN_REVISION_HUMANA",
  fuente: "CAMARA",
  paginas: [],
} as unknown as Documento;

describe("slot en-revisión (F4-002)", () => {
  test("guardar → leer restaura el acta (el ciclo ya no es write-only)", async () => {
    await guardarActaEnRevision(ACTA);
    const leida = await leerActaEnRevision();
    expect(leida).not.toBeNull();
    expect(leida?.id).toBe("acta-prueba-1");
    expect(leida?.status).toBe("EN_REVISION_HUMANA");
  });

  test("guardar(null) limpia el slot → leer da null (reiniciarJornada lo usa)", async () => {
    await guardarActaEnRevision(ACTA);
    await guardarActaEnRevision(null);
    expect(await leerActaEnRevision()).toBeNull();
  });

  test("el acta sin fotos persiste SIN blobs de foto (compactar no-op honesto)", async () => {
    await guardarActaEnRevision(ACTA);
    const leida = await leerActaEnRevision();
    expect(leida && "fotoOriginal" in leida ? leida.fotoOriginal : undefined).toBeUndefined();
  });
});

describe("store «crudas» (F4-001)", () => {
  const PNG_1PX =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  test("guardarCrudaEnIdb escribe y borrarCrudasDeIdb devuelve el total y vacía", async () => {
    const guardada = await guardarCrudaEnIdb({
      fotoOriginalDataUrl: PNG_1PX,
      titulo: "cruda de prueba",
      hora: null,
      score: 0.5,
    });
    expect(guardada).not.toBeNull();
    expect(guardada?.id).toBeTypeOf("number");

    const borradas = await borrarCrudasDeIdb();
    expect(borradas).toBeGreaterThanOrEqual(1);

    // Segunda pasada: ya vacío → 0 (idempotente, mismo criterio DELETE /pruebas).
    expect(await borrarCrudasDeIdb()).toBe(0);
  });
});
