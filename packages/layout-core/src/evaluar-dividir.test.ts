/**
 * Tests de `dividir` y de la NMS canónica (F3-003 / F3-010 / F3-011,
 * auditoría). Conversión de los repros AUDITORIA/repros/f3-repro-1 (fuera del índice desde 2026-12-05: `git show 8ef337a:<ruta>`)
 * (contenedor superviviente → doble conteo), f3-repro-5 (cortes borde →
 * partes de alto cero y 'sobrante' por aritmética) y f3-repro-4 (NMS con
 * umbral en el borde del IoU).
 */
import { describe, expect, test } from "bun:test";

import { evaluarEstructura } from "./evaluar";
import { nmsClaseAgnostico, type CajaConScore } from "./nms";
import type { CajaLayout } from "./tipos";
import type { ReglaLayout } from "@molde-suite/scanner-core/molde/universal-types";

const W = 1000;
const H = 2000;

describe("dividir: el contenedor se consume con sus partes (F3-003)", () => {
  const cont: CajaLayout = { clase: "table", score: 0.9, x1: 100, y1: 200, x2: 900, y2: 1200 };

  const reglaDividir: ReglaLayout = {
    id: "tabla_filas",
    etiqueta: "Filas de la tabla",
    zona: { x: 0.05, y: 0.1, w: 0.9, h: 0.5 },
    clases: ["table"],
    minimo: 4,
    maximo: 4,
    obligatorio: false,
    dividir: { eje: "y", cortes: [0.25, 0.5, 0.75], etiquetas: ["f1", "f2", "f3", "f4"] },
  };

  const reglaTabla: ReglaLayout = {
    id: "tabla_presente",
    etiqueta: "La tabla existe",
    zona: { x: 0.05, y: 0.1, w: 0.9, h: 0.5 },
    clases: ["table"],
    minimo: 1,
    maximo: 1,
    obligatorio: false,
  };

  test("la regla siguiente NO vuelve a contar el contenedor (doble conteo muerto)", () => {
    const res = evaluarEstructura([cont], [reglaDividir, reglaTabla], W, H);
    const [ra, rb] = res.reglas;
    expect(ra.estado).toBe("ok");
    expect(ra.partes?.length).toBe(4);
    // Con cada parte ≈ 1/4 del contenedor, IoU(parte, contenedor) < 0.5: el
    // contenedor antes SOBREVIVÍA y esta regla daba ok contándolo de nuevo.
    expect(rb.estado).toBe("faltante");
    expect(rb.cajas.length).toBe(0);
  });

  test("el resultado de dividir expone el contenedor consumido (contrato del fix)", () => {
    const res = evaluarEstructura([cont], [reglaDividir], W, H);
    expect(res.reglas[0].contenedorConsumido?.y1).toBe(200);
  });
});

describe("dividir: casos borde (F3-011)", () => {
  const cont: CajaLayout = { clase: "table", score: 0.9, x1: 100, y1: 400, x2: 900, y2: 1200 };

  test("cortes duplicados [0.5,0.5] → 2 partes SIN alto cero y estado ok (maximo 2)", () => {
    const regla: ReglaLayout = {
      id: "dup",
      etiqueta: "Cortes duplicados",
      zona: { x: 0.05, y: 0.15, w: 0.9, h: 0.45 },
      clases: ["table"],
      minimo: 2,
      maximo: 2,
      obligatorio: true,
      dividir: { eje: "y", cortes: [0.5, 0.5], etiquetas: ["a", "b"] },
    };
    const r = evaluarEstructura([cont], [regla], W, H).reglas[0];
    const alturas = (r.partes ?? []).map((p) => +(p.caja.y2 - p.caja.y1).toFixed(3));
    expect(r.partes?.length).toBe(2);
    expect(alturas).not.toContain(0);
    expect(r.estado).toBe("ok");
  });

  test("corte fuera de [0,1] (1.5) → se descarta en el borde: 2 partes sin alto cero", () => {
    const regla: ReglaLayout = {
      id: "fuera",
      etiqueta: "Corte fuera de rango",
      zona: { x: 0.05, y: 0.15, w: 0.9, h: 0.45 },
      clases: ["table"],
      minimo: 2,
      maximo: 2,
      obligatorio: true,
      dividir: { eje: "y", cortes: [0.5, 1.5], etiquetas: ["a", "b"] },
    };
    const r = evaluarEstructura([cont], [regla], W, H).reglas[0];
    const alturas = (r.partes ?? []).map((p) => +(p.caja.y2 - p.caja.y1).toFixed(3));
    expect(r.partes?.length).toBe(2);
    expect(alturas).not.toContain(0);
  });

  test("más cortes que maximo → se respeta el máximo declarado (no sobrante por aritmética)", () => {
    const regla: ReglaLayout = {
      id: "tope",
      etiqueta: "Tope respetado",
      zona: { x: 0.05, y: 0.15, w: 0.9, h: 0.45 },
      clases: ["table"],
      minimo: 2,
      maximo: 2,
      obligatorio: true,
      dividir: { eje: "y", cortes: [0.25, 0.5, 0.75], etiquetas: ["a", "b", "c", "d"] },
    };
    const r = evaluarEstructura([cont], [regla], W, H).reglas[0];
    expect(r.partes?.length).toBe(2);
    expect(r.estado).toBe("ok");
  });
});

describe("nmsClaseAgnostico: umbral en el borde (F3-010)", () => {
  // Par con IoU EXACTO 0.5: A=[0,0]-[6,2] (12), B=[2,0]-[8,2] (12), inter 8, union 16.
  const a: CajaConScore = { score: 0.9, x1: 0, y1: 0, x2: 6, y2: 2 };
  const b: CajaConScore = { score: 0.8, x1: 2, y1: 0, x2: 8, y2: 2 };

  test("IoU == umbral SUPRIME (>=, la única semántica del repo: el worker ya está alineado)", () => {
    const keep = nmsClaseAgnostico([a, b], 0.5);
    expect(keep.length).toBe(1);
    expect(keep[0].score).toBe(0.9);
  });

  test("IoU bajo el umbral mantiene ambas", () => {
    const c: CajaConScore = { score: 0.8, x1: 6, y1: 0, x2: 12, y2: 2 };
    expect(nmsClaseAgnostico([a, c], 0.5).length).toBe(2);
  });
});
