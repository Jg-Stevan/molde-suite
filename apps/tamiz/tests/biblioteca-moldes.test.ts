import { describe, expect, it } from "bun:test";
import type {
  CampoUniversal,
  MoldeUniversal,
  TipoCampo,
} from "@molde-suite/scanner-core/molde/universal-types";
import type { GuardadoMolde } from "../src/lib/documento/molde/almacen";
import {
  contarAnclas,
  etiquetaFecha,
  resumenBiblioteca,
  tamanoKbDeMolde,
} from "../src/lib/documento/molde/biblioteca";

function molde(parcial: Partial<MoldeUniversal> & { nombre: string }): MoldeUniversal {
  return {
    tipo: "universal",
    version: "3.4.0",
    campos: [],
    ...parcial,
  } as MoldeUniversal;
}

function campo(
  id: string,
  tipo: TipoCampo,
  obligatorio: boolean,
  ancla?: string,
): CampoUniversal {
  return {
    id,
    etiqueta: id,
    pagina: 1,
    tipo,
    estrategia: "ancla_relativa",
    zona: { x: 0, y: 0, w: 1, h: 1 },
    obligatorio,
    ...(ancla ? { ancla: { texto: ancla } } : {}),
  } as unknown as CampoUniversal;
}

function fila(id: string, m: MoldeUniversal, guardadoEn = "2026-12-05T00:00:00.000Z"): GuardadoMolde {
  return { id, nombre: m.nombre, guardadoEn, version: m.version, json: m };
}

const AHORA = new Date(2026, 11, 7, 15, 0);

describe("resumenBiblioteca — una fila por molde, con datos reales", () => {
  it("cuenta campos por tipo, obligatorios/opcionales y anclas únicas", () => {
    const m = molde({
      nombre: "Recibo de pago",
      documento: "generico/recibo_pago",
      campos: [
        campo("fecha", "texto", true, "Fecha"),
        campo("importe", "texto", true, "Importe"),
        campo("firma", "firma", false, "Firma"),
        campo("check", "checkbox", false, "FECHA"),
      ],
      identificacion: { anclas: [{ texto: "RECIBO" }, { texto: "fecha" }] },
    });
    const [f] = resumenBiblioteca([fila("molde_r", m)], null, AHORA);
    expect(f.campos).toBe(4);
    expect(f.obligatorios).toBe(2);
    expect(f.opcionales).toBe(2);
    expect(f.porTipo).toEqual({ texto: 2, presencia: 0, firma: 1, checkbox: 1 });
    // fecha/FECHA/fecha se deduplican sin distinguir mayúsculas.
    expect(f.anclas).toBe(4);
    expect(f.claveDocumento).toBe("recibo-pago");
    expect(f.documento).toBe("generico/recibo_pago");
    expect(f.version).toBe("3.4.0");
    expect(f.origen).toBe("catalogo");
    expect(f.activo).toBe(false);
  });

  it("marca activo por PAPEL (no por nombre) y solo la primera fila gana", () => {
    const activo = molde({ nombre: "Recibo", documento: "generico/recibo_pago" });
    const filas = [
      fila("a", molde({ nombre: "Recibo de pago", documento: "recibo_pago" })),
      fila("b", molde({ nombre: "Copia del recibo", documento: "generico/recibo_pago" })),
      fila("c", molde({ nombre: "Comprobante", documento: "comprobante_entrega" })),
    ];
    const resumen = resumenBiblioteca(filas, activo, AHORA);
    expect(resumen.filter((f) => f.activo).length).toBe(1);
    expect(resumen[0].id).toBe("a");
    expect(resumen.find((f) => f.id === "c")?.activo).toBe(false);
  });

  it("deja el activo primero y respeta el orden recibido en el resto (sort estable)", () => {
    const activo = molde({ nombre: "Viejo", documento: "recibo_pago" });
    const filas = [
      fila("reciente", molde({ nombre: "Nuevo", documento: "nuevo" }), "2026-12-06T10:00:00.000Z"),
      fila("activa", activo, "2026-12-01T10:00:00.000Z"),
      fila("antigua", molde({ nombre: "Antiguo", documento: "antiguo" }), "2026-11-01T10:00:00.000Z"),
    ];
    expect(resumenBiblioteca(filas, activo, AHORA).map((f) => f.id)).toEqual([
      "activa",
      "reciente",
      "antigua",
    ]);
  });

  it("lee origen del meta y el checksum corto sin parsear nada", () => {
    const m = molde({ nombre: "Del operador", meta: { origen: "operador" } as MoldeUniversal["meta"] });
    const [f] = resumenBiblioteca(
      [{ ...fila("molde_o", m), checksum: "abcdef0123456789" }],
      null,
      AHORA,
    );
    expect(f.origen).toBe("operador");
    expect(f.checksumCorto).toBe("abcdef01");
  });
});

describe("tamanoKbDeMolde — bytes del JSON guardado", () => {
  it("nunca baja de 0.1 KB", () => {
    expect(tamanoKbDeMolde(molde({ nombre: "x" }))).toBe(0.1);
  });

  it("mide el JSON real con 1 decimal", () => {
    const m = molde({ nombre: "Grande", descripcion: "a".repeat(5400) });
    const bytes = new TextEncoder().encode(JSON.stringify(m)).length;
    expect(tamanoKbDeMolde(m)).toBe(Math.round((bytes / 1024) * 10) / 10);
  });
});

describe("etiquetaFecha — hoy / ayer / fecha corta", () => {
  it("etiqueta hoy y ayer con hora local", () => {
    expect(etiquetaFecha(new Date(2026, 11, 7, 9, 5).toISOString(), AHORA)).toBe("Hoy, 09:05");
    expect(etiquetaFecha(new Date(2026, 11, 6, 18, 40).toISOString(), AHORA)).toBe("Ayer, 18:40");
  });

  it("usa día + mes en español para fechas viejas", () => {
    expect(etiquetaFecha(new Date(2026, 9, 28, 7, 3).toISOString(), AHORA)).toBe("28 oct, 07:03");
  });

  it("devuelve cadena vacía si la fecha es inválida", () => {
    expect(etiquetaFecha("no-es-fecha", AHORA)).toBe("");
  });
});

describe("contarAnclas — únicas y normalizadas", () => {
  it("incluye anclas de campo, respaldo, anclas[] e identificación sin repetir", () => {
    const m = molde({
      nombre: "Anclas",
      campos: [
        campo("a", "texto", true, "Total"),
        { ...campo("b", "texto", true, "Total"), ancla_respaldo: "TOTAL " } as CampoUniversal,
        {
          ...campo("c", "texto", true),
          anclas: [{ texto: "NIT" }],
        } as CampoUniversal,
      ],
      identificacion: { anclas: [{ texto: "nit" }, { texto: "" }] },
    });
    expect(contarAnclas(m)).toBe(2);
  });
});
