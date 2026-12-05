/**
 * Interpretación de la segunda opinión de casillas (F3-008, auditoría): una
 * clase FUERA del vocabulario del detector ya no cuenta como marcada — el
 * viejo `!includes('vacia')` convertía `clase_0` en `marcada=true` y, con
 * conf ≥ 0.7, el consumidor (evaluacion.ts) cambiaba el campo a `ok`.
 * Conservador: lo desconocido NO afirma nada.
 */
import { describe, expect, test } from "bun:test";

import { interpretarCasilla } from "./casillas";

describe("interpretarCasilla (F3-008)", () => {
  test("vocabulario positivo → marcada", () => {
    expect(interpretarCasilla("marcada")).toEqual({ marcada: true, claseDesconocida: false });
    expect(interpretarCasilla("checked")).toEqual({ marcada: true, claseDesconocida: false });
    expect(interpretarCasilla("si")).toEqual({ marcada: true, claseDesconocida: false });
  });

  test("vocabulario negativo → NO marcada, conocida", () => {
    expect(interpretarCasilla("vacia")).toEqual({ marcada: false, claseDesconocida: false });
    expect(interpretarCasilla("checkbox_vacia")).toEqual({ marcada: false, claseDesconocida: false });
    expect(interpretarCasilla("unchecked")).toEqual({ marcada: false, claseDesconocida: false });
  });

  test("clase desconocida (`clase_0`, nombres de otro modelo) → NO marcada + bandera", () => {
    expect(interpretarCasilla("clase_0")).toEqual({ marcada: false, claseDesconocida: true });
    expect(interpretarCasilla("checkbox")).toEqual({ marcada: false, claseDesconocida: true });
    expect(interpretarCasilla("")).toEqual({ marcada: false, claseDesconocida: true });
  });

  test("el caso del repro: antes `clase_0` era marcada=true (regresión imposible)", () => {
    const { marcada, claseDesconocida } = interpretarCasilla("clase_1");
    expect(marcada).toBe(false);
    expect(claseDesconocida).toBe(true);
  });
});
