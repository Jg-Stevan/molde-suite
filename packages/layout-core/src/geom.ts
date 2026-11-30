// Geometría de cajas xyxy (px de la página). Única fuente de verdad de
// IoU/contención — el matcher del GT y el NMS interno comparten estas fórmulas
// (prototipo docs/investigacion/pp-doclayout/estructura-e14.js, tipado).

export interface RectXYXY {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function area(a: RectXYXY): number {
  return Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
}

export function inter(a: RectXYXY, b: RectXYXY): number {
  const w = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const h = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  return w * h;
}

export function iou(a: RectXYXY, b: RectXYXY): number {
  const i = inter(a, b);
  const u = area(a) + area(b) - i;
  return u > 0 ? i / u : 0;
}

/** Contención del más pequeño dentro del más grande (inter / min(area)). */
export function contencion(a: RectXYXY, b: RectXYXY): number {
  const min = Math.min(area(a), area(b));
  return min > 0 ? inter(a, b) / min : 0;
}

/** Contención DIRECTIONAL: qué fracción de `a` cae dentro de `b`
 *  (inter / area(a)). NO es lo mismo que `contencion`: cuando `a` es el rect
 *  GRANDE, `contencion` devuelve 1 (uno de los dos contiene al otro) mientras
 *  `contenidoEn` mide cuánto del grande está realmente cubierto. El dedupe de
 *  zonas del asistente de layout pregunta por `zona` concreta, no por el mínimo,
 *  así que usa esta. */
export function contenidoEn(a: RectXYXY, b: RectXYXY): number {
  const propio = area(a);
  return propio > 0 ? inter(a, b) / propio : 0;
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
