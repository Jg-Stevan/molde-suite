/**
 * F2-005 (auditoría) — quads FINITOS pero degenerados atraviesan las guardas
 * del paquete y hacen LANZAR a la homografía. Conversión del repro
 * AUDITORIA/repros/f2-repro-homografia-degenerada.ts (fuera del índice desde 2026-12-05: `git show 8ef337a:<ruta>`) en red permanente.
 *
 * Cadena: sanearQuad SOLO reemplaza no-finitos (un quad 4-colineal pasa) →
 * quadSesgado = true manda el quad a warpPerspectiva → resolverHomografia
 * (gauss8) lanza «Homografía degenerada». Ese throw ya NO escala: processImage
 * lo atrapa y degrada al recorte recto (image-processor.ts, helper
 * `recorteRectoDeQuad`) — la degradación que ya tenían los quads no finitos.
 * El catch mismo es ruta DOM (no testeable sin canvas aquí); este test fija la
 * capa matemática que lo dispara y sus contrastes.
 */
import { describe, expect, test } from "bun:test";

import { resolverHomografia, quadSesgado } from "./homografia";
import { sanearQuad } from "../core/quad-guardas";
import type { Quad } from "../core/types";

const rect = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
  { x: 1000, y: 1200 },
  { x: 0, y: 1200 },
];

// Quad finito con las 4 esquinas sobre una MISMA recta (detector con error de
// esquina o quad manual mal tomado sobre el borde de la hoja).
const quadColineal: Quad = [
  { x: 0.1, y: 0.1 },
  { x: 0.3, y: 0.2 },
  { x: 0.5, y: 0.3 },
  { x: 0.7, y: 0.4 },
];

describe("F2-005: quad finito-degenerado y la cadena de guardas", () => {
  test("sanearQuad NO reemplaza un quad finito aunque sea colineal (guarda §B solo cubre no-finitos)", () => {
    const s = sanearQuad(quadColineal);
    expect(s.saneado).toBe(false);
  });

  test("quadSesgado = true → la ruta elegida era warpPerspectiva (hoy protegida por catch)", () => {
    expect(quadSesgado(quadColineal)).toBe(true);
  });

  test("resolverHomografia LANZA con quad colineal — el caso que processImage ahora degrada", () => {
    expect(() => resolverHomografia(rect, quadColineal)).toThrow(/Homografía degenerada/);
  });

  test("contraste: 4 esquinas idénticas → NO sesgado (el pipeline va a recorte recto 1×1), pero la homografía directa TAMBIÉN lanza", () => {
    const quadRepetido: Quad = [
      { x: 0.3, y: 0.3 },
      { x: 0.3, y: 0.3 },
      { x: 0.3, y: 0.3 },
      { x: 0.3, y: 0.3 },
    ];
    expect(quadSesgado(quadRepetido)).toBe(false);
    // En el pipeline ese quad no llega al warp (no sesgado → recorte recto);
    // directo, gauss8 lanza igual: el throw es de la MATEMÁTICA, no de la
    // ruta — y por eso processImage protege su llamada al warp.
    expect(() => resolverHomografia(rect, quadRepetido)).toThrow(/Homografía degenerada/);
  });

  test("contraste: 2 esquinas coincidentes → sesgado, la homografía NO lanza pero la H es degenerada de facto", () => {
    const quadDoble: Quad = [
      { x: 0.1, y: 0.1 },
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.2 },
      { x: 0.7, y: 0.9 },
    ];
    expect(quadSesgado(quadDoble)).toBe(true);
    // gauss8 encuentra pivote: devuelve una H que aplana el documento a una
    // recta (fila 2 de valores ~0). No es un crash — es salida sin sentido,
    // el límite residual documentado del fix (el throw sí se atrapa).
    expect(() => resolverHomografia(rect, quadDoble)).not.toThrow();
  });
});
