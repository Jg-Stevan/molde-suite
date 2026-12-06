/**
 * TESTS DE CARACTERIZACIÓN del panel de REVISIÓN — red de seguridad del
 * checklist data-driven (los grupos salen de las filas del molde, no de la UI).
 *
 * Caracterizan el comportamiento ACTUAL de los módulos puros de Tamiz:
 *   · checklist.ts   — plantilla DOCUMENTO (grupos, estados, contadores, tonos).
 *   · politica/umbrales.ts — ÚNICA fuente de verdad de los números del gate.
 *   · errores.ts     — cobertura del copy de avisos al operador.
 *
 * Regla de caracterización: fijan el comportamiento observable HOY. Si un
 * test falla tras tocar el código, se discute el cambio de comportamiento
 * ANTES de aceptarlo (no se "arregla" el test sin decidir la intención).
 */

import { describe, expect, test } from "bun:test";
import type { Documento, ResumenMoldeCampo } from "@molde-suite/scanner-core/dominio/types";
import {
  construirChecklist,
  conteoDeGrupo,
  PLANTILLA_DOCUMENTO,
  resumenDe,
  tonoDeGrupo,
  tonoDeStatus,
  type GrupoChecklist,
} from "../src/lib/documento/checklist";
import { TEXTO_MOTIVO, type MotivoOperador } from "../src/lib/documento/errores";
import {
  SHUTTER_SCORE_VISOR,
  TECHO_ESCUDO_FONDO,
  TECHO_SIN_SENAL,
  TECHO_SEGUNDO_INTENTO,
  TIMEOUT_ALTO_MS,
  TIMEOUT_BAJO_MS,
  TIMEOUT_MEDIO_MS,
  UMBRAL_RECHAZO_SCORE,
} from "../src/lib/documento/politica/umbrales";

// ───────────────────────── Fixtures base ─────────────────────────

const campo = (
  id: string,
  etiqueta: string,
  estado: ResumenMoldeCampo["estado"],
  valor: string | boolean | null,
  obligatorio: boolean,
): ResumenMoldeCampo => ({
  id,
  etiqueta,
  tipo: "texto",
  estado,
  valor,
  conf: 0.9,
  obligatorio,
});

const EVALUACION = {
  moldeNombre: "RECIBO DE PAGO",
  total: 6,
  ok: 4,
  score: 84,
  requiereRevision: true,
  obligatoriosFaltantes: ["importe"],
  banderas: [],
  tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
  campos: [
    campo("fecha_emision", "FECHA DE EMISIÓN", "ok", "2026-11-03", true),
    campo("numero_recibo", "N.º RECIBO", "ok", "014", true),
    campo("importe", "IMPORTE", "no_encontrado", null, true),
    campo("firma_emisor", "FIRMA DEL EMISOR", "firma_pendiente", false, true),
    campo("concepto", "CONCEPTO", "ok", "Alquiler", false),
    campo("sello", "SELLO", "no_encontrado", null, false),
  ],
  identificado: true,
  enrutado: true,
} as unknown as Documento["evaluacionMolde"];

/** Documento mínimo con campos REALES del tipo de dominio del paquete. */
function actaBase(sobre: Partial<Documento> = {}): Documento {
  return {
    id: "documento-test-1",
    titulo: "RECIBO DE PAGO — P1",
    tipo: "RECIBO DE PAGO",
    pagina: { index: 1, total: 1 },
    candidatos: [],
    firmas: [],
    score: 8.6,
    status: "OPTIMA",
    rechazo: null,
    intento: 1,
    maxIntentos: 2,
    fuente: "CAMARA",
    evaluacionMolde: EVALUACION,
    ...sobre,
  };
}

function item(grupo: GrupoChecklist, id: string) {
  const it = grupo.items.find((x) => x.id === id);
  expect(it).toBeDefined();
  return it!;
}

function grupoDe(
  pl: ReturnType<typeof construirChecklist>,
  id: string,
): GrupoChecklist {
  const g = pl.grupos.find((x) => x.id === id);
  expect(g).toBeDefined();
  return g!;
}

// ─────────────── PLANTILLA_DOCUMENTO.construir (grupos) ───────────────

describe("checklist.ts — construirChecklist (documento completo)", () => {
  const pl = construirChecklist(
    actaBase({
      firmas: [
        { nombre: "Ana Pérez", estado: "OK" },
        { nombre: "—", estado: "TENUE" },
        { nombre: "Luis Ruiz", estado: "NO_DETECTADO" },
      ],
      diagnostico: {
        gate: {
          completa: true,
          ladoEsquina: null,
          fondo: false,
          votos: { skipPag2: false, ok: true, densidadPct: 12.4 },
        },
        metricas: { sharpnessHi: 1, sharpness: 1, brightness: 128, contrasteEfectivo: 40 },
        tiempos: {},
      },
    }),
  );

  test("la plantilla activa es documento / DOCUMENTO", () => {
    expect(PLANTILLA_DOCUMENTO.id).toBe("documento");
    expect(PLANTILLA_DOCUMENTO.nombre).toBe("DOCUMENTO");
    expect(pl.id).toBe("documento");
  });

  test("los 4 grupos presentes", () => {
    expect(pl.grupos.map((g) => g.id)).toEqual([
      "huellas",
      "obligatorios",
      "integridad",
      "variables",
    ]);
  });

  test("firmas: nombre propio o «Firma N» cuando el nombre falta", () => {
    const g = grupoDe(pl, "huellas");
    expect(item(g, "firma-0")).toMatchObject({
      etiqueta: "Ana Pérez",
      estado: "ok",
      detalle: "Presente",
    });
    expect(item(g, "firma-1")).toMatchObject({
      etiqueta: "Firma 2",
      estado: "alerta",
      detalle: "Tenue / baja nitidez",
    });
    expect(item(g, "firma-2")).toMatchObject({
      etiqueta: "Luis Ruiz",
      estado: "fallo",
      detalle: "No detectado",
    });
  });

  test("obligatorios: ok / firma pendiente (alerta) / ausente (fallo)", () => {
    const g = grupoDe(pl, "obligatorios");
    expect(item(g, "fecha_emision")).toMatchObject({ estado: "ok", detalle: "2026-11-03" });
    expect(item(g, "numero_recibo")).toMatchObject({ estado: "ok", detalle: "014" });
    expect(item(g, "firma_emisor")).toMatchObject({
      estado: "alerta",
      detalle: "Sin lectura segura",
    });
    expect(item(g, "importe")).toMatchObject({ estado: "fallo", detalle: "No encontrado" });
  });

  test("integridad: papel ok, corte ok, fondo limpio, tinta con densidad redondeada", () => {
    const g = grupoDe(pl, "integridad");
    expect(item(g, "papel")).toMatchObject({
      estado: "ok",
      detalle: "Bordes dentro del cuadro",
    });
    expect(item(g, "corte")).toMatchObject({ estado: "ok", detalle: "Sin corte detectado" });
    expect(item(g, "fondo")).toMatchObject({ estado: "ok", detalle: "Limpio" });
    expect(item(g, "votos")).toMatchObject({ estado: "ok", detalle: "Tinta 12%" });
    expect(item(g, "tinta-foto")).toMatchObject({ estado: "ok", detalle: "Tinta suficiente" });
  });

  test("variables: ok y ausencia en ÁMBAR (informativa, jamás rojo)", () => {
    const g = grupoDe(pl, "variables");
    expect(item(g, "concepto")).toMatchObject({ estado: "ok", detalle: "Alquiler" });
    expect(item(g, "sello")).toMatchObject({ estado: "alerta", detalle: "No encontrado" });
  });

  test("contadores: resumen global [pasados/total]", () => {
    const r = resumenDe(pl);
    // firmas 3 + obligatorios 4 + integridad 5 + variables 2.
    expect(r.total).toBe(3 + 4 + 5 + 2);
    expect(r.pasados).toBe(r.total - 5); // 2 firmas + 1 obligatorio + 2 variables no-ok
  });
});

describe("checklist.ts — degradaciones honestas", () => {
  test("sin firmas el grupo huellas se OMITE", () => {
    const pl = construirChecklist(actaBase({ firmas: [] }));
    expect(pl.grupos.map((g) => g.id)).not.toContain("huellas");
  });

  test("sin campos de molde no hay grupos obligatorios/variables", () => {
    const pl = construirChecklist(actaBase({ evaluacionMolde: null }));
    expect(pl.grupos.map((g) => g.id)).toEqual(["integridad"]);
  });

  test("recorte con lado → fallo con nombre legible del margen", () => {
    const pl = construirChecklist(
      actaBase({ recortada: true, recorteLado: "inf-izq" }),
    );
    const g = grupoDe(pl, "integridad");
    expect(item(g, "corte")).toMatchObject({
      estado: "fallo",
      detalle: "Margen inferior izquierdo: corte detectado",
    });
  });

  test("recorte con lado fuera del catálogo → el lado crudo va en el detalle", () => {
    const pl = construirChecklist(
      actaBase({ recortada: true, recorteLado: "x" }),
    );
    const g = grupoDe(pl, "integridad");
    expect(item(g, "corte").detalle).toBe("Margen x: corte detectado");
  });

  test("recorte sin lado conocido → detalle genérico", () => {
    const pl = construirChecklist(
      actaBase({ recortada: true, recorteLado: null }),
    );
    const g = grupoDe(pl, "integridad");
    expect(item(g, "corte").detalle).toBe("Corte de contenido detectado");
  });

  test("rechazo INCOMPLETA sin diagnóstico → papel fallo", () => {
    const pl = construirChecklist(
      actaBase({ rechazo: { tipo: "INCOMPLETA", detalle: null } }),
    );
    const g = grupoDe(pl, "integridad");
    expect(item(g, "papel")).toMatchObject({
      estado: "fallo",
      detalle: "Papel cortado por el encuadre",
    });
  });

  test("fondo incluido → alerta; sin tinta en votos → fallo; procesadaVacia → fallo", () => {
    const pl = construirChecklist(
      actaBase({
        procesadaVacia: true,
        diagnostico: {
          gate: {
            completa: true,
            ladoEsquina: null,
            fondo: true,
            votos: { skipPag2: false, ok: false },
          },
          metricas: { sharpnessHi: 1, sharpness: 1, brightness: 128, contrasteEfectivo: 40 },
          tiempos: {},
        },
      }),
    );
    const g = grupoDe(pl, "integridad");
    expect(item(g, "fondo")).toMatchObject({
      estado: "alerta",
      detalle: "Fondo incluido en el recorte",
    });
    expect(item(g, "votos")).toMatchObject({
      estado: "fallo",
      detalle: "Sin tinta en la zona de contenido",
    });
    expect(item(g, "tinta-foto")).toMatchObject({
      estado: "fallo",
      detalle: "Procesada sin tinta suficiente",
    });
  });

  test("skipPag2 omite el item de votos (página sin zona de contenido)", () => {
    const pl = construirChecklist(
      actaBase({
        diagnostico: {
          gate: {
            completa: true,
            ladoEsquina: null,
            fondo: false,
            votos: { skipPag2: true, ok: false },
          },
          metricas: { sharpnessHi: 1, sharpness: 1, brightness: 128, contrasteEfectivo: 40 },
          tiempos: {},
        },
      }),
    );
    const g = grupoDe(pl, "integridad");
    expect(g.items.find((x) => x.id === "votos")).toBeUndefined();
  });
});

describe("checklist.ts — tonos del semáforo", () => {
  const g = (estados: Array<"ok" | "alerta" | "fallo">): GrupoChecklist => ({
    id: "g",
    titulo: "G",
    items: estados.map((estado, i) => ({
      id: `i${i}`,
      etiqueta: `I${i}`,
      detalle: null,
      estado,
    })),
  });

  test("tonoDeGrupo: fallo→crit · alerta→warn · ok→ok", () => {
    expect(tonoDeGrupo(g(["ok", "ok"]))).toBe("ok");
    expect(tonoDeGrupo(g(["ok", "alerta"]))).toBe("warn");
    expect(tonoDeGrupo(g(["alerta", "fallo"]))).toBe("crit");
  });

  test("conteoDeGrupo cuenta SOLO los ok como pasados", () => {
    expect(conteoDeGrupo(g(["ok", "alerta", "fallo", "ok"]))).toEqual({
      pasados: 2,
      total: 4,
    });
  });

  test("tonoDeStatus replica el semáforo de los 3 estados", () => {
    expect(tonoDeStatus("DOCUMENTO_NO_RECONOCIDO")).toBe("crit");
    expect(tonoDeStatus("DATOS_FALTANTES")).toBe("warn");
    expect(tonoDeStatus("ENVIADA")).toBe("ok");
  });
});

// ─────────────── politica/umbrales.ts — números del producto ───────────────

describe("politica/umbrales.ts — ÚNICA fuente de verdad del gate", () => {
  test("umbrales de calidad y techos del gate (escala del mantenedor 0..10)", () => {
    expect(UMBRAL_RECHAZO_SCORE).toBe(6.5);
    expect(SHUTTER_SCORE_VISOR).toBe(0.55);
    expect(TECHO_SIN_SENAL).toBe(6.9);
    expect(TECHO_ESCUDO_FONDO).toBe(7.2);
    expect(TECHO_SEGUNDO_INTENTO).toBe(8.9);
  });

  test("timeouts por tier de dispositivo (ms)", () => {
    expect(TIMEOUT_ALTO_MS).toBe(120_000);
    expect(TIMEOUT_MEDIO_MS).toBe(240_000);
    expect(TIMEOUT_BAJO_MS).toBe(480_000);
  });
});

// ─────────────── errores.ts — copy de avisos ───────────────

describe("errores.ts — avisos al operador", () => {
  test("cada motivo canónico tiene copy no vacío (píldora del visor)", () => {
    const motivos: MotivoOperador[] = [
      "CAMARA_NO_DISPONIBLE",
      "PERMISO_DENEGADO",
      "SIN_SENAL",
      "ANALISIS_INTERRUMPIDO",
      "ALMACENAMIENTO_LLENO",
      "ARCHIVO_INVALIDO",
      "HEIC_NO_SOPORTADO",
      "ESCANEO_FALLIDO",
      "MEMORIA_AGOTADA",
    ];
    expect(Object.keys(TEXTO_MOTIVO).sort()).toEqual([...motivos].sort());
    for (const m of motivos) {
      expect(TEXTO_MOTIVO[m].length).toBeGreaterThan(0);
    }
  });
});
