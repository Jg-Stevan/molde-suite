// REPRO F3-5 — Casos borde de `dividir` (partirContenedor, evaluar.ts:67-88):
//   (a) cortes duplicados [0.5, 0.5] → 3 partes, la del medio de ALTO CERO,
//       conteo = 3 > maximo → la regla queda en 'sobrante' FORZADA por la
//       aritmética (no por el documento): N cortes siempre producen N+1 partes
//       y el código NO respeta maximo en la rama dividir (evaluar.ts:118-124).
//   (b) corte fuera de [0,1] (1.5) → clamp01 lo trae al borde → parte final
//       de alto cero igualmente.
import { evaluarEstructura } from '../../packages/layout-core/src/evaluar';
import type { CajaLayout } from '../../packages/layout-core/src/tipos';
import type { ReglaLayout } from '../../packages/scanner-core/molde/universal-types';

const W = 1000;
const H = 2000;
const cont: CajaLayout = { clase: 'table', score: 0.9, x1: 100, y1: 400, x2: 900, y2: 1200 };

const reglaDuplicada: ReglaLayout = {
  id: 'dup', etiqueta: 'Cortes duplicados', zona: { x: 0.05, y: 0.15, w: 0.9, h: 0.45 },
  clases: ['table'], minimo: 2, maximo: 2, obligatorio: true,
  dividir: { eje: 'y', cortes: [0.5, 0.5], etiquetas: ['a', 'b'] },
};
const r1 = evaluarEstructura([cont], [reglaDuplicada], W, H).reglas[0];
const alturas = (r1.partes ?? []).map((p) => +(p.caja.y2 - p.caja.y1).toFixed(3));
console.log('(a) cortes [0.5,0.5] → partes =', r1.partes?.length, '| alturas =', alturas, '| estado =', r1.estado, '(maximo declarado: 2)');
console.log('    ¿parte de alto cero?', alturas.includes(0), '| ¿estado sobrante por aritmética?', r1.estado === 'sobrante');

const reglaFuera: ReglaLayout = {
  id: 'fuera', etiqueta: 'Corte fuera de rango', zona: { x: 0.05, y: 0.15, w: 0.9, h: 0.45 },
  clases: ['table'], minimo: 2, maximo: 2, obligatorio: true,
  dividir: { eje: 'y', cortes: [0.5, 1.5], etiquetas: ['a', 'b'] },
};
const r2 = evaluarEstructura([cont], [reglaFuera], W, H).reglas[0];
const alturas2 = (r2.partes ?? []).map((p) => +(p.caja.y2 - p.caja.y1).toFixed(3));
console.log('(b) cortes [0.5,1.5] → partes =', r2.partes?.length, '| alturas =', alturas2, '| estado =', r2.estado);

const reglaOk: ReglaLayout = {
  id: 'normal', etiqueta: '1 corte, maximo 2', zona: { x: 0.05, y: 0.15, w: 0.9, h: 0.45 },
  clases: ['table'], minimo: 2, maximo: 2, obligatorio: true,
  dividir: { eje: 'y', cortes: [0.5] },
};
const r3 = evaluarEstructura([cont], [reglaOk], W, H).reglas[0];
console.log('(c) control: 1 corte, maximo 2 → estado =', r3.estado, '(caso sano del fixture E-14: candidatos)');
console.log('Veredicto del repro:', r1.estado === 'sobrante' ? 'CONFIRMADO: cortes duplicados/fuera de rango fuerzan sobrante con partes de alto cero' : 'NO reproducido');
