// REPRO F3-4 — Divergencia de umbrales entre las DOS NMS del repo para DLA:
//   · layout-core nmsClaseAgnostico: suprime con iou >= umbral (nms.ts:23).
//   · dla-onnx worker nms: suprime con iou > umbral ESTRICTO (worker.ts:423).
// Con IoU EXACTAMENTE 0.5 (umbral del contrato plus-L, modelos.ts iouNms:0.5 y
// worker detectarLayoutDocumento nms(lista, 0.5) en worker.ts:252), una
// implementación mantiene 1 caja y la otra 2.
// Además: empate EXACTO de score → decide el orden de entrada (sort estable),
// es decir la NMS es dependiente del orden para scores iguales.
import { nmsClaseAgnostico } from '../../packages/layout-core/src/nms';
import type { RectXYXY } from '../../packages/layout-core/src/geom';

// Par con IoU EXACTO 0.5: A = [0,0]-[6,2] (12), B = [2,0]-[8,2] (12), inter = 8, union = 16.
const a = { score: 0.9, x1: 0, y1: 0, x2: 6, y2: 2 } as RectXYXY & { score: number };
const b = { score: 0.8, x1: 2, y1: 0, x2: 8, y2: 2 } as RectXYXY & { score: number };

// Copia LITERAL del nms del worker (packages/dla-onnx/src/worker.ts:419-437,
// incluida su iou {x,y,w,h} de la línea 429) — el worker no puede importarse
// en bun (importa onnxruntime-web y usa self).
type CajaWH = { x: number; y: number; w: number; h: number };
interface Det { clase: string; conf: number; caja: CajaWH }
function nmsWorker(lista: Det[], iouUmbral: number): Det[] {
  const orden = [...lista].sort((x, y) => y.conf - x.conf);
  const keep: Det[] = [];
  for (const d of orden) {
    if (keep.some((k) => iouWorker(k.caja, d.caja) > iouUmbral)) continue;
    keep.push(d);
  }
  return keep;
}
function iouWorker(a2: CajaWH, b2: CajaWH): number {
  const x0 = Math.max(a2.x, b2.x);
  const y0 = Math.max(a2.y, b2.y);
  const x1 = Math.min(a2.x + a2.w, b2.x + b2.w);
  const y1 = Math.min(a2.y + a2.h, b2.y + b2.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const union = a2.w * a2.h + b2.w * b2.h - inter;
  return union > 0 ? inter / union : 0;
}

const xyxyAWh = (r: RectXYXY) => ({ x: r.x1, y: r.y1, w: r.x2 - r.x1, h: r.y2 - r.y1 });
const listaWorker: Det[] = [
  { clase: 'text', conf: a.score, caja: xyxyAWh(a) },
  { clase: 'image', conf: b.score, caja: xyxyAWh(b) },
];

const keepLayout = nmsClaseAgnostico([a, b], 0.5);
const keepWorker = nmsWorker(listaWorker, 0.5);
console.log('IoU del par =', iouWorker(listaWorker[0].caja, listaWorker[1].caja), '(exactamente 0.5)');
console.log('layout-core nmsClaseAgnostico(umbral 0.5) mantiene:', keepLayout.length, 'caja(s) — criterio iou >= 0.5 (nms.ts:23)');
console.log('worker nms(umbral 0.5) mantiene:', keepWorker.length, 'caja(s) — criterio iou > 0.5 ESTRICTO (worker.ts:423)');
console.log('Veredicto del repro:', keepLayout.length !== keepWorker.length ? 'CONFIRMADO: misma entrada, distinto resultado entre las dos NMS' : 'NO reproducido');

// Empates: dos cajas idénticas con score igual — gana la primera del array.
const p = { score: 0.7, x1: 0, y1: 0, x2: 10, y2: 10 };
const q = { score: 0.7, x1: 0, y1: 0, x2: 10, y2: 10 };
const k1 = nmsClaseAgnostico([p, q], 0.5);
const k2 = nmsClaseAgnostico([q, p], 0.5);
console.log('Empate de score: [p,q] → primer superviviente es p?', k1[0] === p, '| [q,p] → primer superviviente es q?', k2[0] === q, '(sort estable → dependiente del orden de entrada)');
