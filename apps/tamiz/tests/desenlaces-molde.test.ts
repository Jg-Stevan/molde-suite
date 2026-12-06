/**
 * Plan §5 — desenlaces honestos de un documento regido por molde, ahora con
 * 3 estados (F3, 2026-12-05):
 *   · ausencia obligatoria comprobada / regla incumplida → DATOS_FALTANTES + rechazo
 *   · obligatorio sin ubicación o lectura segura          → DATOS_FALTANTES
 *   · pie de la hoja fuera de la foto                     → DOCUMENTO_NO_RECONOCIDO
 *   · obligatorios verificados y score ≥ 8.5              → ENVIADA
 * Sin filas por campo, `veredictoDeResumen` conserva el comportamiento viejo
 * (faltantes o score bajo → DATOS_FALTANTES, jamás verde).
 */
import { describe, expect, test } from "bun:test";
import type {
  ResumenMoldeDocumento,
  ResumenMoldeCampo,
} from "@molde-suite/scanner-core/dominio/types";
import { veredictoDeResumen } from "../src/lib/documento/molde/enrutamiento";
import {
  ausenciaComprobada,
  clasificarDesenlace,
  etiquetasInseguras,
} from "../src/lib/documento/molde/desenlaces";

const RECT = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };

function fila(parte: Partial<ResumenMoldeCampo> & { id: string; etiqueta: string }): ResumenMoldeCampo {
  return {
    tipo: "texto",
    estado: "ok",
    valor: "x",
    conf: 0.9,
    obligatorio: true,
    banderas: [],
    ...parte,
  } as ResumenMoldeCampo;
}

function resumen(parte: Partial<ResumenMoldeDocumento> & { campos?: ResumenMoldeCampo[] }): ResumenMoldeDocumento {
  const campos = parte.campos;
  const faltan = (campos ?? [])
    .filter((c) => c.obligatorio && c.estado !== "ok")
    .map((c) => c.etiqueta);
  return {
    moldeNombre: "RECIBO DE PAGO",
    total: campos?.length ?? 0,
    ok: (campos ?? []).filter((c) => c.estado === "ok").length,
    score: 80,
    requiereRevision: false,
    obligatoriosFaltantes: faltan,
    banderas: [],
    tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
    enrutado: true,
    identificado: true,
    ...parte,
    ...(campos ? { campos } : {}),
  } as ResumenMoldeDocumento;
}

describe("clasificarDesenlace", () => {
  test("no_encontrado con ANCLA real y tinta CERO = ausencia comprobada", () => {
    const c = fila({
      id: "importe",
      etiqueta: "IMPORTE",
      estado: "no_encontrado",
      valor: null,
      rect: RECT,
      fuente: "ancla",
      ancla_rect: RECT,
      tinta: false,
    });
    expect(ausenciaComprobada(c)).toBe(true);
  });

  test("no_encontrado SIN zona = incertidumbre (no se afirma que falte)", () => {
    const c = fila({ id: "importe", etiqueta: "IMPORTE", estado: "no_encontrado", valor: null });
    expect(ausenciaComprobada(c)).toBe(false);
  });

  test("zona puesta por LAYOUT sin hit de ancla = incierto (E2E recibo, falso FALTA)", () => {
    // Caso medido 2026-11-28: «Forma de pago»/«Fecha de pago» existen en el
    // papel pero el OCR no las leyó; con rect de layout se contaban como
    // ausencia y el documento salía RECHAZADA en falso.
    const c = fila({
      id: "forma_pago",
      etiqueta: "FORMA DE PAGO",
      estado: "no_encontrado",
      valor: null,
      rect: RECT,
      fuente: "layout",
    });
    expect(ausenciaComprobada(c)).toBe(false);
  });

  test("ancla real pero TINTA presente = incierto (fallo de OCR, no ausencia)", () => {
    const c = fila({
      id: "fecha_pago",
      etiqueta: "FECHA DE PAGO",
      estado: "no_encontrado",
      valor: null,
      rect: RECT,
      fuente: "ancla",
      ancla_rect: RECT,
      tinta: true,
    });
    expect(ausenciaComprobada(c)).toBe(false);
  });

  test("firma sin tinta medida junto a su ancla = ausencia comprobada", () => {
    const c = fila({
      id: "firma_emisor",
      etiqueta: "FIRMA DEL EMISOR",
      tipo: "firma",
      estado: "no_encontrado",
      valor: false,
      fuente: "ancla",
      ancla_rect: RECT,
      tinta: false,
    });
    expect(ausenciaComprobada(c)).toBe(true);
  });

  test("página declarada que no se capturó = ausencia comprobada", () => {
    const c = fila({
      id: "pagina2",
      etiqueta: "PÁGINA 2",
      estado: "no_encontrado",
      valor: null,
      banderas: ["pagina_faltante"],
    });
    expect(ausenciaComprobada(c)).toBe(true);
  });

  test("requiere_revision nunca es ausencia", () => {
    const c = fila({ id: "importe", etiqueta: "IMPORTE", estado: "requiere_revision", rect: RECT });
    expect(ausenciaComprobada(c)).toBe(false);
  });

  test("sin filas → null (camino histórico)", () => {
    expect(clasificarDesenlace({ obligatoriosFaltantes: ["X"] } as unknown as ResumenMoldeDocumento)).toBeNull();
  });
});

describe("veredictoDeResumen con filas (tres desenlaces)", () => {
  test("obligatorio AUSENTE con zona verificada → DATOS_FALTANTES y lo nombra", () => {
    const v = veredictoDeResumen(
      resumen({
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          fila({
            id: "importe",
            etiqueta: "IMPORTE",
            estado: "no_encontrado",
            valor: null,
            rect: RECT,
            fuente: "ancla",
            ancla_rect: RECT,
            tinta: false,
          }),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo?.tipo).toBe("MOLDE");
    expect(v.rechazo?.detalle).toContain("AUSENTES");
    expect(v.rechazo?.detalle).toContain("IMPORTE");
  });

  test("obligatorio dudoso (requiere_revision) → DATOS_FALTANTES sin rechazo", () => {
    const v = veredictoDeResumen(
      resumen({
        requiereRevision: true,
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          fila({ id: "importe", etiqueta: "IMPORTE", estado: "requiere_revision", rect: RECT }),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });

  test("obligatorio no_encontrado SIN zona → DATOS_FALTANTES (no se inventa ausencia)", () => {
    const v = veredictoDeResumen(
      resumen({
        campos: [fila({ id: "importe", etiqueta: "IMPORTE", estado: "no_encontrado", valor: null })],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
  });

  test("declarado faltante sin fila propia → DATOS_FALTANTES", () => {
    const v = veredictoDeResumen(
      resumen({
        campos: [fila({ id: "fecha", etiqueta: "FECHA" })],
        obligatoriosFaltantes: ["FIRMA DEL PAGADOR"],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
  });

  test("regla del molde incumplida → DATOS_FALTANTES (defensa del cierre)", () => {
    const v = veredictoDeResumen(
      resumen({
        requiereRevision: true,
        campos: [
          fila({
            id: "fecha_pago",
            etiqueta: "FECHA DE PAGO",
            estado: "requiere_revision",
            banderas: ["validacion_fallida"],
          }),
          fila({ id: "fecha", etiqueta: "FECHA DE EMISIÓN" }),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo?.detalle).toContain("REGLA DEL MOLDE INCUMPLIDA");
    expect(v.rechazo?.detalle).toContain("FECHA DE PAGO");
  });

  test("obligatorios verificados con score bajo → DATOS_FALTANTES (el % solo no rechaza)", () => {
    const v = veredictoDeResumen(
      resumen({
        score: 42,
        requiereRevision: true,
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA" }),
          fila({ id: "importe", etiqueta: "IMPORTE" }),
          fila({ id: "concepto", etiqueta: "CONCEPTO", obligatorio: false, estado: "no_encontrado" }),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });

  test("todo verificado, sin dudas y sobre el umbral → ENVIADA", () => {
    const v = veredictoDeResumen(
      resumen({ score: 100, campos: [fila({ id: "importe", etiqueta: "IMPORTE" })] }),
    );
    expect(v.status).toBe("ENVIADA");
  });

  test("todo verificado pero score bajo el umbral → DATOS_FALTANTES (sin verde automático)", () => {
    const v = veredictoDeResumen(
      resumen({ score: 80, campos: [fila({ id: "importe", etiqueta: "IMPORTE" })] }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });
});

describe("veredictoDeResumen sin filas (compatibilidad)", () => {
  test("faltantes declarados sin filas → DATOS_FALTANTES con motivo", () => {
    const v = veredictoDeResumen(
      resumen({ score: 42, obligatoriosFaltantes: ["IMPORTE", "FIRMA DEL EMISOR"] }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo?.detalle).toContain("FALTANTES");
  });

  test("score bajo sin filas → DATOS_FALTANTES con motivo", () => {
    const v = veredictoDeResumen(resumen({ score: 42 }));
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo?.detalle).toContain("UMBRAL");
  });
});

describe("firma_pendiente (v3.4.0 — formulario válido con firmas en blanco)", () => {
  const firmaPendiente = (id: string, etiqueta: string): ResumenMoldeCampo =>
    fila({
      id,
      etiqueta,
      tipo: "firma",
      estado: "firma_pendiente",
      valor: null,
      conf: null,
      fuente: "ancla",
      ancla_rect: RECT,
      tinta: false,
    });

  test("se separa de ausentes e inciertos (no es ausencia ni duda de OCR)", () => {
    const d = clasificarDesenlace(
      resumen({
        campos: [
          firmaPendiente("firma_emisor", "FIRMA DEL EMISOR"),
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
        ],
      }),
    )!;
    expect(d.firmasPendientes.map((c) => c.id)).toEqual(["firma_emisor"]);
    expect(d.ausentes).toEqual([]);
    expect(d.inciertos).toEqual([]);
  });

  test("solo firmas pendientes → DATOS_FALTANTES archivable (jamás no reconocido)", () => {
    const v = veredictoDeResumen(
      resumen({
        requiereRevision: true,
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          firmaPendiente("firma_emisor", "FIRMA DEL EMISOR"),
          firmaPendiente("firma_pagador", "FIRMA DEL PAGADOR"),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });

  test("firma pendiente + obligatorio incierto → DATOS_FALTANTES (la duda manda)", () => {
    const v = veredictoDeResumen(
      resumen({
        requiereRevision: true,
        campos: [
          firmaPendiente("firma_emisor", "FIRMA DEL EMISOR"),
          fila({ id: "importe", etiqueta: "IMPORTE", estado: "requiere_revision", rect: RECT }),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });
});

describe("recorte_fuera_de_encuadre (plan 2026-12-04 §C — hoja cortada donde van las firmas)", () => {
  const firmaCortada = fila({
    id: "firma_recibi",
    etiqueta: "Firma del recibí",
    tipo: "firma",
    estado: "requiere_revision",
    valor: null,
    conf: null,
    rect: RECT,
    fuente: "arnes",
    banderas: ["recorte_fuera_de_encuadre"],
  });

  test("tiene su propia categoría: no es ausencia ni incertidumbre de OCR", () => {
    const d = clasificarDesenlace(
      resumen({
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          fila({ id: "importe", etiqueta: "IMPORTE", valor: "120.000" }),
          firmaCortada,
        ],
      }),
    )!;
    expect(d.fueraDeEncuadre.map((c) => c.id)).toEqual(["firma_recibi"]);
    expect(d.ausentes).toHaveLength(0);
    expect(d.inciertos).toHaveLength(0);
  });

  test("rechazo INCOMPLETA con los textos leídos bien (el corte manda sobre el semáforo)", () => {
    const v = veredictoDeResumen(
      resumen({
        score: 92,
        requiereRevision: false,
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          fila({ id: "importe", etiqueta: "IMPORTE", valor: "120.000" }),
          firmaCortada,
        ],
      }),
    );
    expect(v.status).toBe("DOCUMENTO_NO_RECONOCIDO");
    // `INCOMPLETA` es el rechazo FÍSICO del store: pide otra foto, no discute datos.
    expect(v.rechazo?.tipo).toBe("INCOMPLETA");
    expect(v.rechazo?.detalle).toBe("ZONA DE FIRMAS FUERA DEL ENCUADRE: Firma del recibí");
  });

  test("va ANTES que la ausencia: el motivo es el corte, no «falta firma»", () => {
    const v = veredictoDeResumen(
      resumen({
        campos: [
          fila({
            id: "importe",
            etiqueta: "IMPORTE",
            estado: "no_encontrado",
            valor: null,
            rect: RECT,
            fuente: "ancla",
            ancla_rect: RECT,
            tinta: false,
          }),
          firmaCortada,
        ],
      }),
    );
    expect(v.rechazo?.tipo).toBe("INCOMPLETA");
    expect(v.rechazo?.detalle).toContain("FUERA DEL ENCUADRE");
    expect(v.rechazo?.detalle).not.toContain("AUSENTES");
  });

  test("dos zonas cortadas se nombran las dos", () => {
    const v = veredictoDeResumen(
      resumen({
        campos: [
          firmaCortada,
          fila({
            id: "firma_autorizado",
            etiqueta: "Firma autorizado",
            tipo: "firma",
            estado: "requiere_revision",
            valor: null,
            banderas: ["recorte_fuera_de_encuadre"],
          }),
        ],
      }),
    );
    expect(v.rechazo?.detalle).toBe(
      "ZONA DE FIRMAS FUERA DEL ENCUADRE: Firma del recibí, Firma autorizado",
    );
  });

  test("cuando el corte lo afirma la ESCALA, el detalle cita el número", () => {
    const v = veredictoDeResumen(
      resumen({
        campos: [
          fila({
            id: "firma_recibi",
            etiqueta: "Firma del recibí",
            tipo: "firma",
            estado: "requiere_revision",
            valor: null,
            conf: null,
            rect: RECT,
            fuente: "fija",
            banderas: ["recorte_fuera_de_encuadre", "recorte_por_escala"],
            recorteEscala: 1.4087,
          }),
        ],
      }),
    );
    expect(v.status).toBe("DOCUMENTO_NO_RECONOCIDO");
    expect(v.rechazo?.tipo).toBe("INCOMPLETA");
    expect(v.rechazo?.detalle).toBe(
      "ZONA DE FIRMAS FUERA DEL ENCUADRE: Firma del recibí (estiramiento 1.41× — el pie de la hoja está fuera de la foto)",
    );
  });
});

describe("etiquetasInseguras", () => {
  test("inciertos + sin fila, sin duplicados y con tope", () => {
    const d = clasificarDesenlace(
      resumen({
        campos: [
          fila({ id: "a", etiqueta: "A", estado: "requiere_revision", rect: RECT }),
          fila({ id: "b", etiqueta: "B", estado: "requiere_revision", rect: RECT }),
        ],
        obligatoriosFaltantes: ["B", "C", "D"],
      }),
    )!;
    expect(etiquetasInseguras(d, 10)).toEqual(["A", "B", "C", "D"]);
    expect(etiquetasInseguras(d, 2)).toEqual(["A", "B"]);
  });

  test("C2: los contradictorios también se nombran (la regla 4 pide explicación)", () => {
    const d = clasificarDesenlace(
      resumen({
        campos: [
          fila({ id: "importe", etiqueta: "IMPORTE", conf: 0.2, banderas: ["conf_baja"] }),
          fila({ id: "a", etiqueta: "A", estado: "requiere_revision", rect: RECT }),
        ],
      }),
    )!;
    expect(etiquetasInseguras(d, 10)).toEqual(["A", "IMPORTE"]);
  });
});

/* ── C2 (plan ref/logica-3) — regla 2 y acta sin filas ─────────────────────── */

describe("contradictorios (regla 2: obligatorio 'ok' que no es lectura)", () => {
  test("obligatorio ok con bandera de no-lectura entra al bucket", () => {
    const d = clasificarDesenlace(
      resumen({
        campos: [
          fila({ id: "importe", etiqueta: "IMPORTE", conf: null, banderas: ["sin_confianza_ocr"] }),
        ],
      }),
    )!;
    expect(d.contradictorios.map((c) => c.id)).toEqual(["importe"]);
    // No es ausencia ni incertidumbre de lectura: el campo SÍ está declarado ok.
    expect(d.ausentes).toEqual([]);
    expect(d.inciertos).toEqual([]);
  });

  test("la corrección del operador LO PERDONA (regla 5b: 0 revisiones sobre lecturas completas)", () => {
    const d = clasificarDesenlace(
      resumen({
        campos: [
          fila({
            id: "importe",
            etiqueta: "IMPORTE",
            conf: 0.2,
            banderas: ["conf_baja", "valor_editado_operador"],
          }),
        ],
      }),
    )!;
    expect(d.contradictorios).toEqual([]);
  });

  test("un OPCIONAL en la misma condición no ensucia nada", () => {
    const d = clasificarDesenlace(
      resumen({
        score: 100,
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          fila({
            id: "notas",
            etiqueta: "NOTAS",
            obligatorio: false,
            conf: 0.3,
            banderas: ["conf_baja"],
          }),
        ],
      }),
    )!;
    expect(d.contradictorios).toEqual([]);
    expect(d.sinEvidencia).toBe(false);
  });

  test("ok + falta declarada a la vez no es contradictorio (no está leído)", () => {
    // Un `no_encontrado` con bandera de no-lectura es incertidumbre, no
    // contradicción: el bucket es solo para el `ok` auto-afirmativo.
    const d = clasificarDesenlace(
      resumen({
        campos: [
          fila({
            id: "importe",
            etiqueta: "IMPORTE",
            estado: "no_encontrado",
            valor: null,
            banderas: ["ancla_no_encontrada"],
          }),
        ],
      }),
    )!;
    expect(d.contradictorios).toEqual([]);
    expect(d.inciertos.map((c) => c.id)).toEqual(["importe"]);
  });

  test("veredicto: contradictorio → DATOS_FALTANTES, jamás no reconocido", () => {
    // El documento PUEDE traer el dato (el motor lo leyó); lo que no se pudo
    // verificar fue la lectura. Rechazar sería inventar (regla 1).
    const v = veredictoDeResumen(
      resumen({
        score: 100,
        campos: [
          fila({ id: "fecha", etiqueta: "FECHA", valor: "2026-11-03" }),
          fila({ id: "importe", etiqueta: "IMPORTE", conf: null, banderas: ["fallback_no_verificado"] }),
        ],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });

  test("veredicto: contradictorios van ANTES del verde y del score", () => {
    const v = veredictoDeResumen(
      resumen({
        score: 100,
        campos: [fila({ id: "importe", etiqueta: "IMPORTE", banderas: ["zona_vacia"] })],
      }),
    );
    expect(v.status).toBe("DATOS_FALTANTES");
  });
});

describe("acta sin filas leídas (C2 — `campos: []` no es camino histórico)", () => {
  test("[] con total > 0 → sinEvidencia, y NO null", () => {
    const d = clasificarDesenlace(resumen({ campos: [], total: 4, score: 92 }));
    expect(d).not.toBeNull();
    expect(d!.sinEvidencia).toBe(true);
  });

  test("[] con total > 0 → DATOS_FALTANTES aunque el score pase el umbral", () => {
    // Antes: desenlace vacío → caía en la rama final → ENVIADA sin una lectura.
    const v = veredictoDeResumen(resumen({ campos: [], total: 4, score: 92 }));
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });

  test("[] con total > 0 y score BAJO → revisión, no rechazo por score", () => {
    // El plan proponía `filas.length === 0 → null`, que manda el acta al camino
    // histórico y la rechaza por score (:342). Rechazar un papel legible sin
    // haber leído nada viola la regla 1, así que el desenlace se queda propio.
    const v = veredictoDeResumen(resumen({ campos: [], total: 4, score: 20 }));
    expect(v.status).toBe("DATOS_FALTANTES");
    expect(v.rechazo).toBeNull();
  });

  test("[] con total 0 (molde vacío) no es evidencia faltante", () => {
    const d = clasificarDesenlace(resumen({ campos: [], total: 0 }))!;
    expect(d.sinEvidencia).toBe(false);
  });

  test("`campos` ausente (host viejo) sigue siendo null", () => {
    const r = resumen({ obligatoriosFaltantes: [] });
    expect(r.campos).toBeUndefined();
    expect(clasificarDesenlace(r)).toBeNull();
  });
});
