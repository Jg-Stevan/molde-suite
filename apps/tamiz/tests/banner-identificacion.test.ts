/**
 * Tests del banner de REVISIÓN con AUTO (2026-11-27). `src/lib/documento/ui/banner.ts`
 * es puro (tipos del dominio + strings) → se prueba sin DOM ni React, que es
 * justo la razón de extraer los textos del componente.
 */
import { describe, expect, test } from "bun:test";
import type { Documento } from "@molde-suite/scanner-core/dominio/types";
import {
  DOCUMENTO_NO_RECONOCIDO,
  estaIdentificado,
  faltantesDelMolde,
  mandaElMolde,
  notaDelBanner,
  textoDelBanner,
  tituloDelAviso,
} from "../src/lib/documento/ui/banner";

/** Documento mínima: solo lo que leen los helpers. */
function acta(parte: Partial<Documento>): Documento {
  return { titulo: "", status: "DATOS_FALTANTES", ...parte } as Documento;
}

const EVALUACION = {
  moldeNombre: "RECIBO DE PAGO",
  total: 12,
  ok: 5,
  score: 42,
  requiereRevision: false,
  obligatoriosFaltantes: ["importe", "firma_emisor"],
  banderas: [],
  tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
  // Plan §5: «falta» solo se afirma con ANCLA real encontrada y tinta medida
  // CERO; el fixture representa ausencia comprobada, no incertidumbre.
  campos: [
    { id: "importe", etiqueta: "IMPORTE", tipo: "texto", estado: "no_encontrado", valor: null, conf: null, obligatorio: true, rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.04 }, fuente: "ancla", ancla_rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.04 }, tinta: false },
    { id: "firma_emisor", etiqueta: "FIRMA DEL EMISOR", tipo: "firma", estado: "no_encontrado", valor: false, conf: null, obligatorio: true, fuente: "ancla", ancla_rect: { x: 0.1, y: 0.6, w: 0.2, h: 0.04 }, tinta: false },
    { id: "fecha_emision", etiqueta: "FECHA DE EMISIÓN", tipo: "texto", estado: "ok", valor: "2026-11-03", conf: 0.9, obligatorio: true },
    { id: "numero_recibo", etiqueta: "N.º RECIBO", tipo: "texto", estado: "ok", valor: "014", conf: 0.9, obligatorio: true },
    { id: "concepto", etiqueta: "CONCEPTO", tipo: "texto", estado: "ok", valor: "Alquiler", conf: 0.9, obligatorio: false },
  ],
  enrutado: true,
  identificado: true,
} as const;

describe("banner con identificación automática", () => {
  test("documento identificado por la biblioteca → su nombre", () => {
    const a = acta({ evaluacionMolde: { ...EVALUACION } as unknown as Documento["evaluacionMolde"] });
    expect(textoDelBanner(a)).toBe("RECIBO DE PAGO");
    expect(estaIdentificado(a.evaluacionMolde)).toBe(true);
    expect(mandaElMolde(a)).toBe(true);
  });

  test("sin molde → DOCUMENTO NO RECONOCIDO", () => {
    const a = acta({ titulo: "— · DOC — — DOC", evaluacionMolde: null });
    expect(textoDelBanner(a)).toBe(DOCUMENTO_NO_RECONOCIDO);
    expect(notaDelBanner(a)).toBe("Ninguna plantilla de la biblioteca coincide con esta foto.");
    expect(tituloDelAviso(a)).toBe(DOCUMENTO_NO_RECONOCIDO);
  });

  test("el aviso de un documento identificado dice QUÉ falta, no cuántos intentos", () => {
    const a = acta({
      status: "DATOS_FALTANTES",
      evaluacionMolde: { ...EVALUACION } as unknown as Documento["evaluacionMolde"],
    });
    const nota = notaDelBanner(a)!;
    expect(nota).toContain("FALTAN 2 DE 4");
    expect(nota).toContain("IMPORTE");
    expect(nota).toContain("FIRMA DEL EMISOR");
    expect(faltantesDelMolde(a.evaluacionMolde, 3)).toEqual(["IMPORTE", "FIRMA DEL EMISOR"]);
    expect(tituloDelAviso(a)).toBe("DATOS INCOMPLETOS");
    for (const txt of [textoDelBanner(a), nota, tituloDelAviso(a)]) {
      expect(txt).not.toContain("CLASIFICACIÓN PENDIENTE");
      expect(txt).not.toContain("INTENTO");
    }
  });

  test("identificado y completo → sin nota (la píldora ya informa)", () => {
    const a = acta({
      status: "OPTIMA",
      evaluacionMolde: {
        ...EVALUACION,
        obligatoriosFaltantes: [],
        requiereRevision: false,
        campos: EVALUACION.campos.filter((c) => c.estado === "ok"),
      } as unknown as Documento["evaluacionMolde"],
    });
    expect(notaDelBanner(a)).toBeNull();
  });

  test("obligatorio sin zona resuelta → sin lectura segura, no se afirma que falte", () => {
    // Plan §5: la ausencia del impreso y la incertidumbre del OCR no son lo
    // mismo. Sin rect/fuente/tinta el motor no puede decir «falta».
    const sinZona = {
      ...EVALUACION,
      requiereRevision: true,
      campos: EVALUACION.campos.map((c) =>
        c.estado === "no_encontrado" ? { ...c, rect: null, tinta: undefined } : c,
      ),
    };
    const a = acta({
      status: "DATOS_FALTANTES",
      evaluacionMolde: sinZona as unknown as Documento["evaluacionMolde"],
    });
    expect(tituloDelAviso(a)).toBe("DATOS INCOMPLETOS");
    const nota = notaDelBanner(a)!;
    expect(nota).toContain("SIN LECTURA O UBICACIÓN SEGURA");
    expect(nota).toContain("IMPORTE");
    expect(nota).toContain("FIRMA DEL EMISOR");
    expect(faltantesDelMolde(a.evaluacionMolde, 3)).toEqual([]);
  });

  test("regla bloqueante no tapa las firmas obligatorias sin verificar", () => {
    const conRegla = {
      ...EVALUACION,
      campos: EVALUACION.campos.map((c) =>
        c.id === "concepto"
          ? { ...c, banderas: ["validacion_fallida"] }
          : c,
      ),
    };
    const a = acta({
      status: "DATOS_FALTANTES",
      evaluacionMolde: conRegla as unknown as Documento["evaluacionMolde"],
    });
    const nota = notaDelBanner(a)!;
    expect(nota).toContain("REGLA DEL MOLDE INCUMPLIDA");
    expect(nota).toContain("CONCEPTO");
    expect(nota).toContain("FIRMAS");
    expect(nota).toContain("FIRMA DEL EMISOR");
  });

  test("hoja sin lectura utilizable → «NO SE PUDO VERIFICAR»", () => {
    const a = acta({
      status: "DOCUMENTO_NO_RECONOCIDO",
      evaluacionMolde: { ...EVALUACION } as unknown as Documento["evaluacionMolde"],
    });
    expect(tituloDelAviso(a)).toBe("NO SE PUDO VERIFICAR");
  });
});
