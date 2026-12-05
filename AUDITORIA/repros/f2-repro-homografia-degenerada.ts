// F2 repro 2 — quads finitos pero DEGENERADOS atraviesan las guardas del
// package y hacen LANZAR a la homografía; image-processor.ts:977 (ruta warp de
// processImage) NO tiene try/catch que atrape ese throw.
// Cadena demostrada: sanearQuad (quad-guardas) deja pasar quads FINITOS aunque
// sean degenerados; quadSesgado → true manda el quad a warpPerspectiva;
// resolverHomografia (gauss8) lanza 'Homografía degenerada'.
// Ejecutar: bun AUDITORIA/repros/f2-repro-homografia-degenerada.ts
import { resolverHomografia, quadSesgado } from '../../packages/scanner-core/molde/homografia';
import { sanearQuad } from '../../packages/scanner-core/core/quad-guardas';
import type { Quad } from '../../packages/scanner-core/core/types';

const rect = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
  { x: 1000, y: 1200 },
  { x: 0, y: 1200 },
];

// Quad finito con las 4 esquinas sobre una MISMA recta (p. ej. un detector o
// un quad manual mal tomado sobre el borde de la hoja).
const quadColineal: Quad = [
  { x: 0.1, y: 0.1 },
  { x: 0.3, y: 0.2 },
  { x: 0.5, y: 0.3 },
  { x: 0.7, y: 0.4 },
];

console.log('--- Cadena de guardas con quad 4-colineal (finito) ---');
console.log('sanearQuad:', JSON.stringify(sanearQuad(quadColineal)), '→ NO se sanea (guarda §B solo cubre NO-finitos)');
console.log('quadSesgado:', quadSesgado(quadColineal), '→ la ruta elegida en image-processor.ts:977 es warpPerspectiva');
try {
  resolverHomografia(rect, quadColineal);
  console.log('resolverHomografia: NO lanzó (inesperado)');
} catch (e) {
  console.log(`resolverHomografia: LANZÓ "${(e as Error).message}"`);
  console.log('→ ese mismo throw escala por warpPerspectiva → processImage, que NO lo atrapa (:977 sin try/catch)');
}

console.log('\n--- Contraste: otros quads degenerados ---');
const quadRepetido: Quad = [
  { x: 0.3, y: 0.3 }, { x: 0.3, y: 0.3 }, { x: 0.3, y: 0.3 }, { x: 0.3, y: 0.3 },
];
console.log('4 esquinas idénticas: quadSesgado =', quadSesgado(quadRepetido), '(ruta recorte recto, 1×1 — no lanza)');
try {
  resolverHomografia(rect, [
    { x: 0.1, y: 0.1 }, { x: 0.1, y: 0.1 }, { x: 0.7, y: 0.7 }, { x: 0.1, y: 0.7 },
  ]);
  console.log('2 esquinas coincidentes: resolverHomografia NO lanza (devuelve H degenerada de facto, sin error)');
} catch (e) {
  console.log('2 esquinas coincidentes: LANZÓ', (e as Error).message);
}
