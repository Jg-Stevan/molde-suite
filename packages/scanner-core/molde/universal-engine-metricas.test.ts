/**
 * Tests de las métricas de lectura del motor (F2-004, auditoría) y del
 * contrato REAL de statusDeScore (F2-003). Conversión del repro
 * AUDITORIA/repros/f2-repro-dictamen-conf-null.ts (fuera del índice desde 2026-12-05: `git show 8ef337a:<ruta>`) y
 * f2-repro-status-de-score.ts en red permanente.
 *
 * F2-004: antes el score contaba `estado === 'ok'` crudo — un campo opcional
 * `ok` con conf null (< 0.5) llevaba bandera `conf_baja` y AUN ASÍ inflaba
 * ok_count/score/pct_lectura, contradiciendo la regla 2 del paquete
 * (BANDERAS_NO_LECTURA anulan la lectura). Ahora las métricas pasan por
 * `lecturaVerificada`.
 */
import { describe, expect, test } from "bun:test";

import { dictaminarCampo, metricasDeLectura } from "./universal-engine";
import { lecturaVerificada, nuncaOk } from "./veredicto-campo";
import { estadoDeScore } from "../dominio/types";

describe("dictaminarCampo: el dictamen no cambia (F2-004 no toca veredictos)", () => {
  test("opcional con conf null → ok (la regla 2 lo excluye del score, no del dictamen)", () => {
    const r = dictaminarCampo(false, false, null, []);
    expect(r.estado).toBe("ok");
  });

  test("opcional con conf 0.3 → ok", () => {
    expect(dictaminarCampo(false, false, 0.3, []).estado).toBe("ok");
  });

  test("obligatorio con conf null → requiere_revision (cambió hace tiempo, se fija aquí)", () => {
    expect(dictaminarCampo(false, true, null, []).estado).toBe("requiere_revision");
  });
});

describe("metricasDeLectura: regla 2 aplicada al score (F2-004)", () => {
  test("el campo ok del repro (conf null + banderas de no-lectura) NO cuenta como verificada", () => {
    // El campo que el motor deja 'ok' con conf_baja + sin_confianza_ocr:
    // nuncaOk = true → lecturaVerificada = false → fuera del score.
    const fila = {
      estado: "ok",
      conf: null,
      banderas: ["conf_baja", "sin_confianza_ocr"],
      tipo: "texto",
    };
    expect(nuncaOk(fila)).toBe(true);
    expect(lecturaVerificada(fila)).toBe(false);
    const m = metricasDeLectura([fila]);
    expect(m.okCount).toBe(0);
    expect(m.score).toBe(0);
    expect(m.pctLectura).toBe(0);
  });

  test("lecturas sanas siguen contando igual (2 verificadas de 2 → 100)", () => {
    const m = metricasDeLectura([
      { estado: "ok", conf: 0.9, banderas: [], tipo: "texto" },
      { estado: "ok", conf: 0.7, banderas: [], tipo: "texto" },
    ]);
    expect(m.okCount).toBe(2);
    expect(m.score).toBe(100);
    expect(m.pctLectura).toBe(100);
  });

  test("mezcla real: 2 sanas + 1 conf_baja + 1 requiere_revision → score 50, pct_lectura 50", () => {
    const m = metricasDeLectura([
      { estado: "ok", conf: 0.9, banderas: [], tipo: "texto" },
      { estado: "ok", conf: 0.8, banderas: [], tipo: "texto" },
      { estado: "ok", conf: null, banderas: ["conf_baja"], tipo: "texto" },
      { estado: "requiere_revision", conf: null, banderas: ["zona_vacia"], tipo: "texto" },
    ]);
    expect(m.total).toBe(4);
    expect(m.okCount).toBe(2);
    expect(m.score).toBe(50);
    // pct_lectura sobre textos (4, todos texto): 2 verificadas / 4 = 50
    expect(m.pctLectura).toBe(50);
  });

  test("pct_lectura excluye campos de tinta del denominador; sin bandera de no-lectura, el ok cuenta aunque el motor nunca emita conf null sin bandera", () => {
    const m = metricasDeLectura([
      { estado: "ok", conf: 0.9, banderas: [], tipo: "texto" },
      { estado: "ok", conf: null, banderas: ["forma_sin_caja"], tipo: "presencia" },
    ]);
    // 1 texto (verificado) / 1 texto = 100
    expect(m.pctLectura).toBe(100);
    // El ok de tinta lleva forma_sin_caja (BANDERAS_NO_LECTURA) → no cuenta
    // en el score global: 1/2 = 50 (la regla 2 se aplica a todo el resumen).
    expect(m.score).toBe(50);
  });

  test("sin filas → score 0 y pct null (contrato de la versión anterior)", () => {
    const m = metricasDeLectura([]);
    expect(m.okCount).toBe(0);
    expect(m.score).toBe(0);
    expect(m.pctLectura).toBeNull();
  });
});

describe("estadoDeScore: tres estados y la lectura manda", () => {
  test("8.5 legible → ENVIADA (frontera inclusiva)", () => {
    expect(estadoDeScore(8.5, true)).toBe("ENVIADA");
  });

  test("score bajo pero legible → DATOS_FALTANTES", () => {
    expect(estadoDeScore(0, true)).toBe("DATOS_FALTANTES");
    expect(estadoDeScore(4, true)).toBe("DATOS_FALTANTES");
  });

  test("ilegible → DOCUMENTO_NO_RECONOCIDO aunque el score sea alto", () => {
    expect(estadoDeScore(9.9, false)).toBe("DOCUMENTO_NO_RECONOCIDO");
  });
});
