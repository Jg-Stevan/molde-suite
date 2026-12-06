/**
 * Tests unitarios de los portados del plan de consolidación (Bloques 1-3):
 *   · rotarDataUrl90 (P5 — guarda honesta fuera del DOM)
 *   · PDF individual y CONSOLIDADO multipágina (Bloque 2.6 — jspdf, sin ZIP)
 *   · senal-lectura UNIVERSAL (Bloque 2.4 — anclas genéricas, cero E-14)
 *   · política universal del gate (C3 lectura + escudo-fondo + escudo-MANUAL)
 */
import { describe, expect, test } from "bun:test";

import { rotarDataUrl90 } from "@molde-suite/scanner-core/core/canvas-imagen";
import { downloadBlob, pdfConsolidadoDeActas, pdfDeActa, type DocPdf } from "../src/lib/documento/core/pdf-export";
import { aplicarPoliticaUniversal, TECHO_MANUAL } from "../src/lib/documento/politica/gate";
import { ANCLAS_LECTURA, norm, senalDeLectura } from "@molde-suite/scanner-core/dominio/senal-lectura";
import { RealCoreBridge } from "../src/lib/documento/bridge/real-core-bridge";
import {
  MOLDE_DEMO_RECIBO,
  UMBRAL_RUTA_ANCLAS,
  UMBRAL_RUTA_SCORE,
  debeEnrutar,
  elegirCandidato,
  veredictoDeResumen,
} from "../src/lib/documento/molde/enrutamiento";
import type { MoldeUniversal } from "@molde-suite/scanner-core/molde/universal-types";

/** Plantilla mínima con las anclas de `MOLDE_DEMO_RECIBO` — para medir AL
 *  MENOS dos candidatos del mismo papel sin traer un JSON al test. */
function plantilla(nombre: string): MoldeUniversal {
  return { ...MOLDE_DEMO_RECIBO, nombre } as MoldeUniversal;
}

// ── fixture: JPEG mínimo (16×12) inline — el test NO depende de binarios ───
const JPEG_FIXTURE =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAMABADASIAAhEBAxEB/8QAFwAAAwEAAAAAAAAAAAAAAAAAAAUGBP/EABsQAAEEAwAAAAAAAAAAAAAAAAABAgMEBQYH/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAWEQEBAAAAAAAAAAAAAAAAAAAABQf/2gAMAwEAAhEDEQA/AJgA//9k=";

describe("resultado documental", () => {
  test("no inventa firmas detectadas", () => {
    const bridge = new RealCoreBridge() as unknown as {
      construirActa: (opciones: object, parcial: object, campos: object) => { firmas: unknown[] };
    };
    const acta = bridge.construirActa(
      { fuente: "ARCHIVO" },
      {},
      { score: 9, scoreVisual: 9, status: "OPTIMA" },
    );
    expect(acta.firmas).toEqual([]);
  });
});

describe("rotarDataUrl90 (P5)", () => {
  test("rechaza input inválido SIN crashear el proceso (guard honesto)", async () => {
    expect(rotarDataUrl90("no-es-dataurl")).rejects.toThrow();
  });
});

describe("PDF (Bloque 2.6 — jspdf)", () => {
  const doc = (n: number): DocPdf => ({
    titulo: `DOCUMENTO DE PRUEBA ${n}`,
    estado: "GUARDADO_LOCAL",
    score: 8.6,
    foto: JPEG_FIXTURE,
    hora: "2026-11-24 19:20",
  });

  test("pdfDeActa produce un PDF de UNA página", async () => {
    const blob = pdfDeActa(doc(1));
    expect(blob.size).toBeGreaterThan(200);
    const txt = await blob.text();
    expect(txt.startsWith("%PDF")).toBe(true);
    expect((txt.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
  });

  test("pdfConsolidadoDeActas produce multipágina (2 docs = 2 páginas)", async () => {
    const blob = pdfConsolidadoDeActas([doc(1), doc(2)]);
    expect(blob.size).toBeGreaterThan(200);
    const txt = await blob.text();
    expect(txt.startsWith("%PDF")).toBe(true);
    expect((txt.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(2);
  });

  test("downloadBlob existe (flujo de guardado)", () => {
    expect(typeof downloadBlob).toBe("function");
  });
});

describe("senal-lectura UNIVERSAL (Bloque 2.4)", () => {
  test("norm es byte-fiel con upstream (pleave de diacríticos)", () => {
    expect(norm("ÁÉÍ  óú-ñ")).toBe("AEI OU N");
  });

  test("documento genérico real → nivel FUERTE (anclas genéricas)", () => {
    const texto =
      "REGISTRO DE PRUEBA FECHA 2026-11-24 FOLIO 001842 TOTAL 1850000 " +
      "SERIE A2026 XY 77341 FIRMA DIRECCION OFICINA NIT 900123456";
    const s = senalDeLectura(texto);
    expect(s.nivel).toBe("FUERTE");
    expect(s.anclas).toBeGreaterThanOrEqual(6);
  });

  test("texto casi vacío → DEBIL (techo honesto)", () => {
    expect(senalDeLectura("hola").nivel).toBe("DEBIL");
  });

  test("cero anclas electorales: las regex NO mencionan E-14/REGISTRADURÍA/MESA", () => {
    const patrones = ANCLAS_LECTURA.map(([, re]) => re.source).join("|");
    expect(patrones).not.toMatch(/E\\s\*-\\s\*14|REGISTRADUR|MESA/);
  });
});

describe("política universal del gate (Bloque 2.4)", () => {
  test("C3 FUERTE: el piso de lectura vence (score ≥ 8.5)", () => {
    const r = aplicarPoliticaUniversal({
      score: 5.0,
      nivelLectura: "FUERTE",
      calidadPoor: false,
      contrasteEfectivo: 0.5,
      completa: true,
      manual: false,
    });
    expect(r.score).toBeGreaterThanOrEqual(8.5);
    expect(r.vetoIncompleta).toBe(false);
  });

  test("C3 DEBIL: techo honesto 5.9", () => {
    const r = aplicarPoliticaUniversal({
      score: 9.0,
      nivelLectura: "DEBIL",
      calidadPoor: false,
      contrasteEfectivo: 0.5,
      completa: true,
      manual: false,
    });
    expect(r.score).toBeLessThanOrEqual(5.9);
  });

  test("escudo-MANUAL Q2: recorte manual NO veto, degrada al techo 7.9", () => {
    const r = aplicarPoliticaUniversal({
      score: 9.5,
      nivelLectura: "MEDIA",
      calidadPoor: false,
      contrasteEfectivo: 0.5,
      completa: false, // el guard sospecha cortadura
      manual: true, // …pero el operador recortó a mano en el editor
    });
    expect(r.vetoIncompleta).toBe(false);
    expect(r.score).toBeLessThanOrEqual(TECHO_MANUAL);
    expect(r.techoDiag.join(",")).toContain("escudo-manual");
  });

  test("escudo-fondo: contraste < 0.18 caps el score", () => {
    const r = aplicarPoliticaUniversal({
      score: 9.5,
      nivelLectura: "MEDIA",
      calidadPoor: false,
      contrasteEfectivo: 0.1,
      completa: true,
      manual: false,
    });
    expect(r.score).toBeLessThanOrEqual(7.2);
    expect(r.techoDiag.join(",")).toContain("escudo-fondo");
  });
});

describe("enrutado universal de moldes (ETAPA B)", () => {
  test("una lectura de texto basta para que el molde rija", () => {
    expect(debeEnrutar(3)).toBe(true);
  });

  test("AUTO: identificar NO es aprobar — el score ya no es puerta de ruta", () => {
    // 2026-11-27 (medido en el A56): con el umbral de score como puerta, un
    // recibo reconocido al 42 % de anclas se quedaba con un veredicto ajeno y
    // el operador NO veía los datos que su propia plantilla pide. Basta con
    // que el molde HAYA LEÍDO algo; el score decide el SEMÁFORO, no el display.
    expect(UMBRAL_RUTA_SCORE).toBeGreaterThan(0);
    // Prohibido el falso ok: cero campos leídos ⇒ nunca veredicto del molde.
    expect(debeEnrutar(0)).toBe(false);
  });

  test("veredictoDeResumen sin filas sigue marcando faltantes como DATOS_FALTANTES", () => {
    const resumenBajo = {
      moldeNombre: "RECIBO DE LUZ",
      total: 12,
      ok: 5,
      score: 42,
      requiereRevision: false,
      obligatoriosFaltantes: ["importe", "firma_emisor"],
      banderas: [],
      tiempos: { render_ms: 10, ocr_ms: 100, motor_ms: 20 },
      enrutado: true,
      identificado: true,
    };
    const v = veredictoDeResumen(resumenBajo);
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo?.tipo).toBe("MOLDE");
    expect(v.rechazo?.detalle ?? "").toContain("importe");
  });

  test("empate de anclas: gana el primero de la lista — así desempata el ACTIVO", () => {
    // AUTO siempre (2026-11-27): el molde activado ya NO se salta el router;
    // su privilegio es ir PRIMERO en `candidatosDeSesion` y que la comparación
    // del router sea `>` estricta. Dos plantillas del mismo papel impreso
    // (recibo_pago vs recibo_real) empatan en ratio: el orden decide.
    // Las líneas caen sobre el rect que DECLARA MOLDE_DEMO_RECIBO (canvas
    // 1000×1300): SUSCRIPTOR No (y≈0.245) · PERIODO (0.277) · CONSUMO (0.308).
    const linea = (texto: string, ancla: string, x0: number, y0: number, x1: number, y1: number) => ({
      texto,
      bbox: [x0, y0, x1, y1] as [number, number, number, number],
      palabras: [{ texto: ancla, conf: 95, bbox: [x0, y0, x0 + 120, y1] as [number, number, number, number] }],
    });
    const lineas = [
      linea("SUSCRIPTOR No 30488418", "SUSCRIPTOR", 170, 295, 430, 320),
      linea("PERIODO 2026-09", "PERIODO", 170, 335, 330, 360),
      linea("CONSUMO kWh 214", "CONSUMO", 170, 375, 360, 400),
    ];
    const g = elegirCandidato([plantilla("A"), plantilla("B")], lineas, 1000, 1300);
    expect(g?.molde.nombre).toBe("A");
    expect(g?.ratioAnclas ?? 0).toBeGreaterThanOrEqual(UMBRAL_RUTA_ANCLAS);
    const g2 = elegirCandidato([plantilla("B"), plantilla("A")], lineas, 1000, 1300);
    expect(g2?.molde.nombre).toBe("B");
    // Sin anclas leídas no hay candidato: el llamador cae al molde activo.
    expect(elegirCandidato([plantilla("A")], [], 1000, 1300)).toBeNull();
  });
});
