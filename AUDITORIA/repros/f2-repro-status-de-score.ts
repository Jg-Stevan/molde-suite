// F2 repro 4 — statusDeScore nunca devuelve RECHAZADA aunque su docstring
// documenta "≥ UMBRAL_RECHAZO_SCORE → ADVERTENCIA, si no RECHAZADA"
// (dominio/types.ts:413-415) y UMBRAL_RECHAZO_SCORE ni siquiera existe en
// scanner-core (vive en apps/tamiz/src/lib/documento/politica/umbrales.ts:5).
// Ejecutar: bun AUDITORIA/repros/f2-repro-status-de-score.ts
import { statusDeScore, UMBRAL_ADMISIBLE_SCORE } from '../../packages/scanner-core/dominio/types';

console.log('UMBRAL_ADMISIBLE_SCORE =', UMBRAL_ADMISIBLE_SCORE);
for (const score of [0, 3, 6.4, 6.5, 7.9, 8.4, 8.5, 10]) {
  console.log(`statusDeScore(${score}) →`, statusDeScore(score));
}
console.log('\n→ score 0 (nada leído) = "ADVERTENCIA": el RECHAZADO por score lo pone el puente de Tamiz (real-core-bridge.ts:498,519), no esta función');
