/**
 * Tests del CATÁLOGO empaquetado (AUTO, 2026-11-27).
 *
 * Estado (2026-11-29): `CATALOGO_NOMBRES` viaja VACÍO porque los moldes del repo
 * se retiraron y se rehacen desde cero. Lo que se prueba aquí es la MAQUINARIA —
 * el criterio de siembra, el barrido de duplicados y la identidad por nombre
 * visible — con listas sintéticas, más la guarda de que toda entrada futura del
 * catálogo tenga su archivo empaquetado. Criterio de pureza intacto: sin DOM,
 * sin IndexedDB, sin red.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { MoldeUniversal } from "@molde-suite/scanner-core/molde/universal-types";
import { votosRefPorPaginaDe } from "@molde-suite/scanner-core/molde/universal-types";

import {
  CATALOGO_NOMBRES,
  CATALOGO_VERSION,
  decidirSiembra,
  nombresDeOperador,
  absorberDuplicados,
  urlDelMolde,
} from "../src/lib/documento/molde/catalogo";

const CARPETA_MOLDES = join(import.meta.dir, "..", "public", "moldes");

/** Lista sintética: la siembra ya no trae moldes, pero su lógica sí se prueba. */
const LISTA = ["recibo_pago", "comprobante_entrega", "e14_acta", "recibo_real"];

/** Molde mínimo con nombre: al barrido solo le interesa la identidad del papel. */
function molde(nombre: string): MoldeUniversal {
  return { tipo: "universal", version: "1.0.0", nombre, campos: [] } as MoldeUniversal;
}

describe("catálogo de moldes empaquetados", () => {
  test("el recibo recalibrado viaja empaquetado y sin autoría de Studio", () => {
    expect([...CATALOGO_NOMBRES]).toContain("recibo_pago_copia");
    const ruta = join(CARPETA_MOLDES, "recibo_pago_copia.molde.json");
    const m = JSON.parse(readFileSync(ruta, "utf8"));
    expect(m.tipo).toBe("universal");
    expect(Array.isArray(m.campos) && m.campos.length > 0).toBe(true);
    const CLAVES_AUTORIA = ["imagen", "imagenHash", "ocrRef"];
    for (const ref of m.paginasRef ?? []) {
      expect(CLAVES_AUTORIA.some((k) => k in ref)).toBe(false);
    }
    // 2026-12-09: la autoría sale del archivo y entra la capa derivada (`geometriaRef`).
    // Sin esa clave `votosRefPorPaginaDe` devuelve undefined y el arnés del teléfono no
    // tiene con qué votar — medirlo aquí, no solo en el dispositivo.
    expect(m.paginasRef).toBeUndefined();
    expect(votosRefPorPaginaDe(m)?.[0]?.length).toBeGreaterThan(0);
    expect((m.campos ?? []).some((c: any) => c.tipo === "firma" && c.obligatorio)).toBe(true);
  });

  test("las dos firmas del recibo reducida no pisan sus cajas de tinta", () => {
    // v11 (2026-12-13): el recibo empaquetado es la versión REDUCIDA 2.8.0 —
    // las firmas ya no se separan por dos rótulos «Firma» distintos, sino por
    // CAJAS que no se disputan: ambos campos anclan en los mismos rótulos del
    // pie pero su `zona` queda en mitades opuestas de la hoja. Si las cajas se
    // solapan, `marcarColisiones` (IoU > 0,8) manda ambas a revisión y ninguna
    // firma se cierra nunca. Se comprueba aquí, no en el dispositivo.
    const m = JSON.parse(
      readFileSync(join(CARPETA_MOLDES, "recibo_pago_copia.molde.json"), "utf8"),
    );
    const firmas = (m.campos ?? []).filter((c: any) => c.tipo === "firma");
    expect(firmas.map((c: any) => c.id).sort()).toEqual(["firma_emisor", "firma_pagador"]);
    for (const f of firmas) {
      expect(f.obligatorio).toBe(true);
      expect(f.min_trazos).toBe(1);
      // Varias anclas del mismo pie, cada una con su caja derivada.
      expect((f.anclas ?? []).length).toBeGreaterThan(1);
    }
    const [a, b] = firmas;
    expect(a.anclas.map((x: any) => x.texto)).toEqual(b.anclas.map((x: any) => x.texto));
    const cajas = (f: any) =>
      f.anclas.map((ancla: any) => ({ x0: ancla.zona.x, x1: ancla.zona.x + ancla.zona.w }));
    const [izq, der] = [cajas(a), cajas(b)].sort((p, q) => p[0].x0 - q[0].x0);
    // Espejo del mismo reparto sobre cada rótulo: la franja que ambos recortes
    // se disputan debe ser despreciable.
    expect(der[0].x0 - izq[0].x0).toBeGreaterThan(0.35);
    for (let i = 0; i < izq.length; i++) {
      expect(Math.max(0, izq[i].x1 - der[i].x0)).toBeLessThanOrEqual(0.01);
    }
  });

  test("el comprobante reducido viaja empaquetado, sin autoría y con su firma obligatoria", () => {
    expect([...CATALOGO_NOMBRES]).toContain("comprobante_entrega");
    const ruta = join(CARPETA_MOLDES, "comprobante_entrega.molde.json");
    const m = JSON.parse(readFileSync(ruta, "utf8"));
    expect(m.tipo).toBe("universal");
    expect(Array.isArray(m.campos) && m.campos.length > 0).toBe(true);
    // La guarda de privacidad (#5 de verificar-dato-personal.mjs): nada que ate
    // el JSON a un disco concreto o a la hoja del dueño.
    const CLAVES_AUTORIA = ["imagen", "imagenHash", "ocrRef"];
    expect(CLAVES_AUTORIA.some((k) => k in m)).toBe(false);
    for (const ref of m.paginasRef ?? []) {
      expect(Object.keys(ref).sort()).toEqual(["pagina", "votosRef"]);
    }
    const firma = (m.campos ?? []).find((c: any) => c.tipo === "firma");
    expect(firma?.id).toBe("firma_comprador");
    expect(firma?.obligatorio).toBe(true);
  });

  test("toda entrada del catálogo tiene su .molde.json empaquetado", () => {
    for (const nombre of CATALOGO_NOMBRES) {
      expect(existsSync(join(CARPETA_MOLDES, `${nombre}.molde.json`))).toBe(true);
    }
  });

  test("decidirSiembra: dispositivo nuevo → faltan TODOS", () => {
    const d = decidirSiembra(null, LISTA, []);
    expect(d.falta).toBe(true);
    expect(d.nombres).toEqual(LISTA);
  });

  test("decidirSiembra: catálogo vacío no manda a la red", () => {
    const d = decidirSiembra(null, [], []);
    expect(d.falta).toBe(true);
    expect(d.nombres).toEqual([]);
  });

  test("decidirSiembra: con la marca puesta NO se vuelve a la red", () => {
    const d = decidirSiembra(String(CATALOGO_VERSION), LISTA, []);
    expect(d.falta).toBe(false);
    expect(d.nombres).toEqual([]);
  });

  test("decidirSiembra: nunca pisa un molde ya importado por el operador", () => {
    const d = decidirSiembra(null, LISTA, [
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
    expect(decidirSiembra(String(CATALOGO_VERSION - 1), LISTA, []).falta).toBe(true);
    expect(decidirSiembra("basura", LISTA, []).falta).toBe(true);
  });

  test("decidirSiembra v2: filas del catálogo (marcadas o heredadas) se RE-SIEMBRAN al subir versión", () => {
    // Heredadas sin marca (sembradas con catálogo v1 o importadas antes de
    // existir meta.origen): la corrección del molde empaquetado debe llegar.
    const heredadas = decidirSiembra(String(CATALOGO_VERSION - 1), LISTA, [...LISTA]);
    expect(heredadas.falta).toBe(true);
    expect(heredadas.nombres).toEqual(LISTA);
    // Marcadas explícitamente como catálogo: mismo criterio (re-siembra).
    const marcadas = decidirSiembra(
      String(CATALOGO_VERSION - 1),
      LISTA,
      LISTA.map((nombre) => ({ nombre, origen: "catalogo" as const })),
    );
    expect(marcadas.nombres).toEqual(LISTA);
    expect(marcadas.bloqueados).toEqual([]);
  });

  test("urlDelMolde lleva la versión (el cache-first del SW no puede estancarse)", () => {
    expect(urlDelMolde("recibo_pago")).toContain("/moldes/recibo_pago.molde.json");
    expect(urlDelMolde("recibo_pago")).toContain(`v=${CATALOGO_VERSION}`);
  });

  test("absorberDuplicados: una fila por papel y gana el operador", () => {
    // Medido en el banco del corpus impreso: v1.4.1 y v1.4.0 convivían con
    // v1.5.0 porque la limpieza comparaba la clave de archivo (`recibo_pago`)
    // contra `fila.nombre`, que es el nombre visible del molde. Desde #55 la
    // regla es la MISMA del almacén (`mismoPapel`), así que el barrido no puede
    // contradecir a un re-guardado.
    const ids = absorberDuplicados([
      { id: "nueva", molde: molde("Recibo de pago"), origen: "catalogo" as const },
      { id: "vieja-1", molde: molde("Recibo de pago"), origen: "catalogo" as const },
      { id: "vieja-2", molde: molde("Recibo de pago") },
      { id: "humana", molde: molde("Comprobante de entrega del producto"), origen: "operador" as const },
      { id: "sembrada", molde: molde("Comprobante de entrega del producto"), origen: "catalogo" as const },
      { id: "otra", molde: molde("Documento E-14 Exterior") },
    ]);
    expect(ids.sort()).toEqual(["sembrada", "vieja-1", "vieja-2"]);
  });

  test("absorberDuplicados: sin duplicados no propone borrar nada", () => {
    expect(
      absorberDuplicados([
        { id: "a", molde: molde("Documento E-14 Exterior") },
        { id: "b", molde: molde("Recibo de pago") },
      ]),
    ).toEqual([]);
  });

  test("nombresDeOperador: la clave de archivo no protege (identidad = nombre visible)", () => {
    const protegidos = nombresDeOperador([{ id: "x", nombre: "Recibo de pago", origen: "operador" as const }]);
    expect(protegidos.has("recibo_pago")).toBe(false);
    expect(protegidos.has("Recibo de pago")).toBe(true);
  });
});
