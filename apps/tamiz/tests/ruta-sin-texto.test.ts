/**
 * REGLA DEL DUEÑO 2026-12-04: «si no se reconoce texto de ningún molde, tiene
 * que decir DOCUMENTO NO RECONOCIDO».
 *
 * Medido en el A56 sobre una hoja SIN documento: el binarizado sale con speckle
 * negro por todas partes y la tinta de las firmas se decide por densidad
 * (`universal-engine.ts:1821`, `diligenciado = ratio >= umbralCampo` con
 * `umbral: 0.03`). El ruido pasaba el umbral, la firma quedaba `ok` y ese `ok`
 * era el único `ok_count > 0` del lote — con eso `debeEnrutar` daba `enrutado`,
 * `estaIdentificado` es `identificado || enrutado` (`ui/banner.ts:56`), así que
 * `sinPlantilla` se apagaba y la VERIFICACIÓN DOCUMENTAL desplegaba 11 filas y
 * dos cajas de firma EN VERDE sobre una foto de la mesa vacía.
 *
 * Lo que se fija aquí: ruteo y pantalla se ganan con TEXTO leído, no con una
 * mancha que el motor llama tinta.
 */
import { describe, expect, test } from "bun:test";
import type { Acta, ResumenMoldeActa } from "@molde-suite/scanner-core/dominio/types";
import { debeEnrutar, moldeElectoral } from "../src/lib/documento/molde/enrutamiento";
import { DOCUMENTO_NO_RECONOCIDO, estaIdentificado, textoDelBanner } from "../src/lib/documento/ui/banner";

const MOLDE_RECIBO = { tipo: "universal", documento: "generico/recibo_pago", nombre: "Recibo de pago" } as never;

describe("el ruteo exige texto leído, no tinta", () => {
  test("cero lecturas de texto → NO se enruta, aunque haya ok de firma", () => {
    // El `ok_count` del motor en la corrida medida era 1: SOLO `firma_pagador`.
    expect(debeEnrutar(MOLDE_RECIBO, undefined, 11, 0)).toBe(false);
  });

  test("una sola lectura de texto sí identifica el papel", () => {
    expect(debeEnrutar(MOLDE_RECIBO, undefined, 11, 1)).toBe(true);
  });

  test("el acta electoral reconocida conserva el gate (no es regresión del 2026-11-27)", () => {
    const moldeE14 = { tipo: "universal", documento: "acta_e14", nombre: "E-14" } as never;
    expect(moldeElectoral(moldeE14)).toBe(true);
    expect(debeEnrutar(moldeE14, { esE14: true }, 90, 8)).toBe(false);
  });
});

describe("hoja sin documento → DOCUMENTO NO RECONOCIDO en pantalla", () => {
  /** La forma exacta de la corrida medida: OCR basura, ninguna ancla, y el
   *  único `ok` es una firma con valor booleano. */
  const sinDocumento = {
    moldeNombre: "Recibo de pago",
    total: 9,
    ok: 1,
    score: 11,
    requiereRevision: true,
    obligatoriosFaltantes: ["fecha_emision", "numero_recibo", "datos_receptor"],
    banderas: [],
    tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
    campos: [
      { id: "firma_pagador", etiqueta: "Firma del pagador", tipo: "firma", estado: "ok", valor: true, conf: 0.9, obligatorio: false, fuente: "tinta", banderas: ["firma_ausente"] },
      { id: "fecha_emision", etiqueta: "Fecha de emisión", tipo: "texto", estado: "no_encontrado", valor: null, conf: null, obligatorio: true, banderas: ["ancla_no_encontrada"] },
    ],
    identificado: false,
    enrutado: false,
  } as unknown as ResumenMoldeActa;

  test("sin texto ni candidato el molde NO está identificado", () => {
    expect(estaIdentificado(sinDocumento)).toBe(false);
  });

  test("el banner no puede nombrar el molde ni pintar sus datos", () => {
    const a = { titulo: "", status: "EN_REVISION_HUMANA", evaluacionMolde: sinDocumento } as unknown as Acta;
    expect(textoDelBanner(a)).toBe(DOCUMENTO_NO_RECONOCIDO);
    expect(textoDelBanner(a)).not.toContain("Recibo de pago");
  });
});
