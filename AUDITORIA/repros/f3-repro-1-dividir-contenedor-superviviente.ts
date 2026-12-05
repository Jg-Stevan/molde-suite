// REPRO F3-1 — El contenedor de una regla `dividir` SOBREVIVE en el pool
// cuando sus partes ocupan < 50 % cada una (IoU(contenedor, parte) < 0.5) y
// puede ser consumido por la regla siguiente → doble conteo.
//
// Mecanismo citado (packages/layout-core/src/evaluar.ts:212-224): el consumo
// quita de pool las cajas ACEPTADAS (las PARTES nuevas, no el contenedor) y
// sus duplicados con IoU >= 0.5. Con N >= 2 cortes, cada parte es ~1/(N+1) del
// contenedor → IoU < 0.5 → el contenedor queda vivo para reglas siguientes.
import { evaluarEstructura } from '../../packages/layout-core/src/evaluar';
import { iou } from '../../packages/layout-core/src/geom';
import type { CajaLayout } from '../../packages/layout-core/src/tipos';
import type { ReglaLayout } from '../../packages/scanner-core/molde/universal-types';

const W = 1000;
const H = 2000;
const cont: CajaLayout = { clase: 'table', score: 0.9, x1: 100, y1: 200, x2: 900, y2: 1200 };

const reglaDividir: ReglaLayout = {
  id: 'tabla_filas',
  etiqueta: 'Filas de la tabla',
  zona: { x: 0.05, y: 0.1, w: 0.9, h: 0.5 },
  clases: ['table'],
  minimo: 4,
  maximo: 4,
  obligatorio: false,
  dividir: { eje: 'y', cortes: [0.25, 0.5, 0.75], etiquetas: ['f1', 'f2', 'f3', 'f4'] },
};

const reglaTabla: ReglaLayout = {
  id: 'tabla_presente',
  etiqueta: 'La tabla existe',
  zona: { x: 0.05, y: 0.1, w: 0.9, h: 0.5 },
  clases: ['table'],
  minimo: 1,
  maximo: 1,
  obligatorio: false,
};

const res = evaluarEstructura([cont], [reglaDividir, reglaTabla], W, H);
const [ra, rb] = res.reglas;
const parte0 = ra.partes?.[0]?.caja;
console.log('regla A (dividir 3 cortes): estado =', ra.estado, '| partes =', ra.partes?.length);
console.log('IoU(contenedor, parte0) =', parte0 ? iou(cont, parte0) : 'n/a', '(umbral de consumo: 0.5)');
console.log('regla B (la tabla existe): estado =', rb.estado, '| cajas aceptadas =', rb.cajas.length);
const rbBox = rb.cajas[0];
const doble =
  rbBox && rbBox.x1 === cont.x1 && rbBox.y1 === cont.y1 && rbBox.x2 === cont.x2 && rbBox.y2 === cont.y2;
console.log('¿La regla B aceptó el MISMO contenedor original?', doble);
console.log('Veredicto del repro:', doble && rb.estado === 'ok' ? 'CONFIRMADO: doble conteo (partes + contenedor cubren los mismos píxeles)' : 'NO reproducido');
