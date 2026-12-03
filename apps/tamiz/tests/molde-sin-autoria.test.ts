/**
 * El molde que llega al teléfono no trae papel dentro.
 *
 * `paginasRef` es autoría de Molde Studio: punteros a las imágenes del documento,
 * al sidecar local de OCR y a las palabras literales de la hoja. No forma parte
 * del contrato compartido, así que importar un molde que la traiga es error DURO
 * — no un aviso ni un saneado silencioso, porque el sobre ya no cubriría lo que
 * se ejecuta. Criterio de pureza: sin DOM, sin IndexedDB, sin red.
 */
import { describe, expect, test } from "bun:test";

import { crearSobreMolde } from "@molde-suite/scanner-core/contract/sobre";
import type { MoldeUniversal } from "@molde-suite/scanner-core/molde/universal-types";

import { importarMoldeDesdeTexto } from "../src/lib/documento/molde/importar";

const BASE = {
  tipo: "universal" as const,
  version: "3.4.0",
  nombre: "Recibo de prueba",
  campos: [
    {
      id: "numero_recibo",
      etiqueta: "Nº de recibo",
      pagina: 1,
      tipo: "texto" as const,
      estrategia: "ancla" as const,
      zona: { x: 0.5, y: 0.1, w: 0.4, h: 0.06 },
      umbral: 0.6,
      anclas: [{ texto: "Recibo" }, { texto: "Nº" }],
      obligatorio: true,
    },
  ],
};

describe("importarMoldeDesdeTexto: rechaza la autoría de Studio", () => {
  test("molde plano con paginasRef de ruta relativa → error duro", async () => {
    const r = await importarMoldeDesdeTexto(
      JSON.stringify({
        ...BASE,
        paginasRef: [{ pagina: 1, imagen: "/api/upload/abcd1234-abcd-1234-abcd-1234567890ab.png" }],
      }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.join(" ")).toContain("paginasRef");
      expect(r.errores.join(" ")).toContain("re-exporta");
    }
  });

  test("molde plano con paginasRef de URL absoluta → el mismo error duro", async () => {
    const r = await importarMoldeDesdeTexto(
      JSON.stringify({
        ...BASE,
        paginasRef: [{ pagina: 1, imagen: "https://ejemplo.org/papel.png" }],
      }),
    );
    expect(r.ok).toBe(false);
  });

  test("paginasRef VACÍA también se rechaza: la clave no viaja", async () => {
    const r = await importarMoldeDesdeTexto(JSON.stringify({ ...BASE, paginasRef: [] }));
    expect(r.ok).toBe(false);
  });

  test("el rechazo es por el bloque, no por el checksum: un sobre válido con autoría tampoco entra", async () => {
    const sucio = {
      ...BASE,
      paginasRef: [{ pagina: 1, imagen: "idb:11111111/hoja.png", votosRef: [{ texto: "Recibo", x: 0.1, y: 0.2 }] }],
    } as unknown as MoldeUniversal;
    const sobre = await crearSobreMolde(sucio);
    expect(sobre).not.toBeNull();
    const r = await importarMoldeDesdeTexto(JSON.stringify(sobre));
    expect(r.ok).toBe(false);
  });

  test("el molde sano importa igual (sin avisos de referencia)", async () => {
    const r = await importarMoldeDesdeTexto(JSON.stringify(BASE));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.molde.nombre).toBe("Recibo de prueba");
      expect(r.avisos).toEqual([]);
      expect("paginasRef" in r.molde).toBe(false);
    }
  });
});
