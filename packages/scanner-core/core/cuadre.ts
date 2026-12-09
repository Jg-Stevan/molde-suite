// UN SOLO CUADRO (regla 5 de AGENTS.md).
//
// El motor de moldes resuelve los campos sobre el lienzo que ÉL decidió usar
// (el perfil de eje puede declarar la hoja acostada, y el operador la gira desde
// el acta con «girar foto»).
// Esos `rect` están normalizados contra ese lienzo girado, no contra la foto que
// el acta guarda. Si el host pinta los rects sobre la foto sin girar, cada caja
// cae donde no hay texto — el defecto medido el 2026-12-02: un acta al revés con
// los chips en espejo exacto de su rótulo.
//
// Este módulo es la aritmética para que host y motor hablen del MISMO cuadro:
// girar el rect tanto como se gira la imagen (o viceversa). Es una transformación
// de coordenadas, no una inferencia: el rect sigue apuntando a los mismos píxeles.

/** Rect normalizado 0-1 (compatible con `RectNorm` de universal-types). */
export interface RectNg {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Rota un rect 0-1 con la IMAGEN, en sentido horario, para 0/90/180/270.
 *
 * Convención: la imagen gira `grados` a la derecha y las dims se intercambian en
 * 90/270, igual que `rotarCanvas90`. Un punto (x, y) del cuadro viejo pasa a
 *   · 90°  → (1 − y, x)
 *   · 180° → (1 − x, 1 − y)
 *   · 270° → (y, 1 − x)
 * aplicado a las dos esquinas del rect.
 */
export function rotarRect(rect: RectNg, grados: number): RectNg {
  const g = ((Math.round(grados / 90) * 90) % 360 + 360) % 360;
  const { x, y, w, h } = rect;
  if (g === 0) return { x, y, w, h };
  if (g === 90) return { x: 1 - y - h, y: x, w: h, h: w };
  if (g === 180) return { x: 1 - x - w, y: 1 - y - h, w, h };
  return { x: y, y: 1 - x - w, w: h, h: w };
}

/** Inverso: el rect está en el cuadro girado y se quiere en el de la foto tal cual. */
export function desrotarRect(rect: RectNg, grados: number): RectNg {
  return rotarRect(rect, -grados);
}
