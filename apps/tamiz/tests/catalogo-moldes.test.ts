/**
 * Tests del CATÁLOGO empaquetado (AUTO, 2026-11-27). Criterio de pureza: la
 * decisión de siembra es una función pura (`decidirSiembra`) y la lista se
 * contrasta con los archivos reales de `public/moldes/` — sin DOM, sin
 * IndexedDB, sin red.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import {
  CATALOGO_NOMBRES,
  CATALOGO_VERSION,
  decidirSiembra,
  nombresDeOperador,
  planDeDuplicados,
  urlDelMolde,
} from "../src/lib/e14/molde/catalogo";
import { esMoldeUniversal } from "@molde-suite/scanner-core/molde/universal-types";

const CARPETA_MOLDES = join(import.meta.dir, "..", "public", "moldes");

describe("catálogo de moldes empaquetados", () => {
  test("la lista vive sincronizada con public/moldes/", () => {
    const enDisco = readdirSync(CARPETA_MOLDES)
      .filter((f) => f.endsWith(".molde.json"))
      .map((f) => f.replace(/\.molde\.json$/, ""))
      .sort();
    // `prueba_2paginas` es un artefacto de prueba del Studio, no un documento.
    const esperados = enDisco.filter((n) => n !== "prueba_2paginas");
    expect([...CATALOGO_NOMBRES].sort()).toEqual(esperados);
  });

  test("variantes/ NO se siembra (empatan en ratio y el router elige a ciegas)", () => {
    const variantes = readdirSync(join(CARPETA_MOLDES, "variantes"))
      .filter((f) => f.endsWith(".molde.json"))
      .map((f) => f.replace(/\.molde\.json$/, ""));
    expect(variantes.length).toBeGreaterThan(0);
    for (const v of variantes) expect(CATALOGO_NOMBRES).not.toContain(v);
  });

  test("cada molde del catálogo es UNIVERSAL v3 válido", () => {
    const invalidos: string[] = [];
    const sinCampos: string[] = [];
    for (const nombre of CATALOGO_NOMBRES) {
      const json = JSON.parse(readFileSync(join(CARPETA_MOLDES, `${nombre}.molde.json`), "utf8"));
      if (!esMoldeUniversal(json)) invalidos.push(nombre);
      else if (json.campos.length === 0) sinCampos.push(nombre);
    }
    expect(invalidos).toEqual([]);
    expect(sinCampos).toEqual([]);
  });

  test("decidirSiembra: dispositivo nuevo → faltan TODOS", () => {
    const d = decidirSiembra(null, CATALOGO_NOMBRES, []);
    expect(d.falta).toBe(true);
    expect(d.nombres).toEqual([...CATALOGO_NOMBRES]);
  });

  test("decidirSiembra: con la marca puesta NO se vuelve a la red", () => {
    const d = decidirSiembra(String(CATALOGO_VERSION), CATALOGO_NOMBRES, []);
    expect(d.falta).toBe(false);
    expect(d.nombres).toEqual([]);
  });

  test("decidirSiembra: nunca pisa un molde ya importado por el operador", () => {
    const d = decidirSiembra(null, CATALOGO_NOMBRES, [
      { nombre: "recibo_pago", origen: "operador" as const },
      { nombre: "e14_acta", origen: "operador" as const },
    ]);
    expect(d.falta).toBe(true);
    expect(d.nombres).not.toContain("recibo_pago");
    expect(d.nombres).not.toContain("e14_acta");
    expect(d.nombres).toContain("recibo_real");
    expect(d.bloqueados).toEqual(["recibo_pago", "e14_acta"]);
  });

  test("decidirSiembra: un bump de CATALOGO_VERSION reabre la siembra", () => {
    expect(decidirSiembra(String(CATALOGO_VERSION - 1), CATALOGO_NOMBRES, []).falta).toBe(true);
    expect(decidirSiembra("basura", CATALOGO_NOMBRES, []).falta).toBe(true);
  });

  test("decidirSiembra v2: filas del catálogo (marcadas o heredadas) se RE-SIEMBRAN al subir versión", () => {
    // Heredadas sin marca (sembradas con catálogo v1 o importadas antes de
    // existir meta.origen): la corrección del molde empaquetado debe llegar.
    const heredadas = decidirSiembra(String(CATALOGO_VERSION - 1), CATALOGO_NOMBRES, [...CATALOGO_NOMBRES]);
    expect(heredadas.falta).toBe(true);
    expect(heredadas.nombres).toEqual([...CATALOGO_NOMBRES]);
    // Marcadas explícitamente como catálogo: mismo criterio (re-siembra).
    const marcadas = decidirSiembra(
      String(CATALOGO_VERSION - 1),
      CATALOGO_NOMBRES,
      CATALOGO_NOMBRES.map((nombre) => ({ nombre, origen: "catalogo" as const })),
    );
    expect(marcadas.nombres).toEqual([...CATALOGO_NOMBRES]);
    expect(marcadas.bloqueados).toEqual([]);
  });

  test("urlDelMolde lleva la versión (el cache-first del SW no puede estancarse)", () => {
    expect(urlDelMolde("recibo_pago")).toContain("/moldes/recibo_pago.molde.json");
    expect(urlDelMolde("recibo_pago")).toContain(`v=${CATALOGO_VERSION}`);
  });

  test("planDeDuplicados: una fila por nombre visible y gana el operador", () => {
    // Medido en el banco del corpus impreso: v1.4.1 y v1.4.0 convivían con
    // v1.5.0 porque la limpieza comparaba la clave de archivo (`recibo_pago`)
    // contra `fila.nombre`, que es el nombre visible del molde.
    const ids = planDeDuplicados([
      { id: "nueva", nombre: "Recibo de pago", origen: "catalogo" as const },
      { id: "vieja-1", nombre: "Recibo de pago", origen: "catalogo" as const },
      { id: "vieja-2", nombre: "Recibo de pago" },
      { id: "humana", nombre: "Comprobante de entrega del producto", origen: "operador" as const },
      { id: "sembrada", nombre: "Comprobante de entrega del producto", origen: "catalogo" as const },
      { id: "otra", nombre: "Acta E-14 Exterior" },
    ]);
    expect(ids.sort()).toEqual(["sembrada", "vieja-1", "vieja-2"]);
  });

  test("planDeDuplicados: sin duplicados no propone borrar nada", () => {
    expect(planDeDuplicados([{ id: "a", nombre: "Acta E-14 Exterior" }, { id: "b", nombre: "Recibo de pago" }])).toEqual([]);
  });

  test("nombresDeOperador: la clave de archivo no protege (identidad = nombre visible)", () => {
    const protegidos = nombresDeOperador([{ id: "x", nombre: "Recibo de pago", origen: "operador" as const }]);
    expect(protegidos.has("recibo_pago")).toBe(false);
    expect(protegidos.has("Recibo de pago")).toBe(true);
  });
});
