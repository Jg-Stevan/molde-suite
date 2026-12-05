// REPRO F3-3 — La pista de AGENTS.md (dato del repo, L262-263): "geom.contencion
// divide por Math.min(área), así que puede dar > 1". Se pone a prueba de forma
// exhaustiva: barrido aleatorio + casos adversarios (rects invertidos, NaN,
// cero-área). Resultado esperado del repro: contencion ∈ [0,1] SIEMPRE con esta
// implementación (inter <= min(area_a, area_b) matemáticamente).
import { contencion, contenidoEn, iou } from '../../packages/layout-core/src/geom';
import type { RectXYXY } from '../../packages/layout-core/src/geom';

function rndRect(): RectXYXY {
  const x1 = Math.random() * 2 - 0.5;
  const y1 = Math.random() * 2 - 0.5;
  const x2 = x1 + (Math.random() * 2 - 0.75); // puede quedar invertido (x2 < x1)
  const y2 = y1 + (Math.random() * 2 - 0.75);
  return { x1, y1, x2, y2 };
}

let maxCont = 0;
let maxEn = 0;
let maxIou = 0;
const N = 400000;
for (let i = 0; i < N; i++) {
  const a = rndRect();
  const b = rndRect();
  const c = contencion(a, b);
  const e = contenidoEn(a, b);
  const v = iou(a, b);
  if (c > maxCont) maxCont = c;
  if (e > maxEn) maxEn = e;
  if (v > maxIou) maxIou = v;
  if (c > 1 + 1e-12 || e > 1 + 1e-12 || v > 1 + 1e-12) {
    console.log('EXCEDIDO en iteración', i, JSON.stringify({ a, b, c, e, v }));
    process.exit(1);
  }
}

// Adversarios puntuales.
const grande: RectXYXY = { x1: 0, y1: 0, x2: 10, y2: 10 };
const chica: RectXYXY = { x1: 2, y1: 2, x2: 4, y2: 4 };
const invertido: RectXYXY = { x1: 5, y1: 5, x2: 1, y2: 1 };
const nan: RectXYXY = { x1: Number.NaN, y1: 0, x2: 1, y2: 1 };
console.log('Barrido aleatorio:', N, 'pares → máximos: contencion =', maxCont, '| contenidoEn =', maxEn, '| iou =', maxIou);
console.log('Adversarios: contencion(grande,chica) =', contencion(grande, chica), '| contencion(invertido,*) =', contencion(invertido, grande), '| contencion(NaN,*) =', contencion(nan, grande));
console.log('contenidoEn(invertido, grande) =', contenidoEn(invertido, grande), '| iou(invertido, invertido) =', iou(invertido, invertido));
const ok = maxCont <= 1 + 1e-12 && maxEn <= 1 + 1e-12 && maxIou <= 1 + 1e-12;
console.log('Veredicto del repro:', ok ? 'CONFIRMADO: contencion/contenidoEn/iou acotados por 1 — el "puede dar > 1" de AGENTS.md NO se reproduce para geom.contencion' : 'FALLO: se superó 1');
