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
import type { Documento, ResumenMoldeDocumento } from "@molde-suite/scanner-core/dominio/types";
import { debeEnrutar } from "../src/lib/documento/molde/enrutamiento";
import { DOCUMENTO_NO_RECONOCIDO, estaIdentificado, textoDelBanner } from "../src/lib/documento/ui/banner";

describe("el ruteo exige texto leído, no tinta", () => {
  test("cero lecturas de texto → NO se enruta, aunque haya ok de firma", () => {
    // El `ok_count` del motor en la corrida medida era 1: SOLO `firma_pagador`.
    expect(debeEnrutar(0)).toBe(false);
  });

  test("una sola lectura de texto sí identifica el papel", () => {
    expect(debeEnrutar(1)).toBe(true);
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
  } as unknown as ResumenMoldeDocumento;

  test("sin texto ni candidato el molde NO está identificado", () => {
    expect(estaIdentificado(sinDocumento)).toBe(false);
  });

  test("el banner no puede nombrar el molde ni pintar sus datos", () => {
    const a = { titulo: "", status: "EN_REVISION_HUMANA", evaluacionMolde: sinDocumento } as unknown as Documento;
    expect(textoDelBanner(a)).toBe(DOCUMENTO_NO_RECONOCIDO);
    expect(textoDelBanner(a)).not.toContain("Recibo de pago");
  });
});
