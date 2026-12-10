// FASE 2 (plan `stoic-lake-swan`) — ANCLA LOCAL DE TINTA.
//
// El arnés reubica un recorte proyectando la posición declarada con el modelo
// AFÍN de toda la hoja. Medido en las fotos del celular, ese modelo no se
// sostiene (conf 0,50-0,61) y el campo cae a `arnes_geometria_insuficiente`:
// la caja se queda en plantilla y el recorte mide otra cosa. Pero el PAPEL sí
// dice dónde va la firma: la raya `______` sobre la que se firma vive
// exactamente en la franja del campo, y un recuadro impreso encierra la suya.
// Es evidencia LOCAL — no necesita el modelo de toda la hoja.
//
// Decisión del dueño (2026-12-05), codificada aquí:
//   1. ancla local (regla o recuadro de la propia franja)
//   2. proyección por afín
//   3. zona declarada + aviso
// y «manda el ancla local»: si contradice el recorte declarado, se sigue el
// papel, se publica el `delta` y el desacuerdo grande se paga con revisión.
//
// Conservadurismo deliberado: cuando la raya cae donde el molde ya ponía la
// caja (`delta < ANCLA_INSIGNIA`) el recorte NO se mueve: un molde bien calibrado
// sale exactamente con los mismos píxeles de siempre. PERO desde 2026-12-09 ese
// caso se informa como `confirmada` en vez de borrarse con `null`: el papel dio un
// testigo, y confundir «el papel coincide» con «el papel no dice nada» dejaba al
// campo SIN medir (medido en el recorte del dueño: caja esperada 0,8746..0,9742
// contra reglas impresas 0,8722..0,9689 — `firma_emisor` nunca se midió).

import { reglasHorizontales } from './tabla-imagen';
import type { RectNorm } from './universal-types';

export interface AnclaLocal {
  /** Caja resuelta desde la impresión del papel (0-1 de página). */
  caja: RectNorm;
  /** 'regla' = una raya impresa (la firma se escribe SOBRE ella) ·
   *  'caja' = dos reglas que encuadran la franja (recuadro/celda impresa). */
  senal: 'regla' | 'caja';
  /** Distancia entre el centro de la caja esperada y el de `caja` (0-1 de página). */
  delta: number;
  /** El papel CONFIRMA la caja esperada (`delta < ANCLA_INSIGNIA`): no hay nada que
   *  reubicar, pero la caja ya no es plantilla y por eso se puede medir. */
  confirmada: boolean;
}

/** Margen de búsqueda alrededor de la caja esperada. Una franja de firma mide
 * ~0,07-0,10 de alto de página; ±0,16 cubre una foto torcida o un molde
 * dibujado con la caja medio renglón corrido, sin llegar al renglón vecino. */
const ANCLA_VENTANA_Y = 0.16;
/** Margen lateral: la raya puede empezar antes o terminar después de la caja. */
const ANCLA_VENTANA_X = 0.05;
/** Por debajo de este desplazamiento el molde y el papel ya coinciden: no se
 *  mueve nada (los recortes bien calibrados quedan byte a byte como estaban). */
export const ANCLA_INSIGNIA = 0.015;
/** Desplazamiento a partir del cual el desacuerdo se señala y el campo NO se
 *  certifica (decisión del dueño #3: manda el papel, pero se avisa). */
export const RECORTE_INCOHERENCIA = 0.12;
/** Dos reglas más juntas que esto son una línea doble o el borde de una tabla,
 *  no un recuadro de firma: se ignora la de arriba y se usa la de abajo. */
const CAJA_ALTO_MIN = 0.02;
/** r18 (2026-12-10): cuando el molde declara rótulo, una raya habla de ESTE campo
 *  solo si es contigua al rótulo (la firma se escribe sobre la raya y el rótulo se
 *  imprime pegado a ella, arriba o abajo). Medido en Studio sobre la hoja 01 del
 *  comprobante: sin esta guarda, el canto emparejó el borde de la tabla de ítems
 *  (0,3165) con la raya de firmar (0,5174) como «recuadro», la caja tragó renglones
 *  impresos y certificó `ratio 0,046 / 74 trazos` — un `ok` falso sobre palabra
 *  impresa (regla 7). Con rótulo lejano la raya no es del campo: no se afirma nada. */
const ANCLA_ROTULO_CONTIGUO = 0.06;

const centroX = (r: RectNorm) => r.x + r.w / 2;
const centroY = (r: RectNorm) => r.y + r.h / 2;
const distCentros = (a: RectNorm, b: RectNorm) =>
  Math.hypot(centroX(a) - centroX(b), centroY(a) - centroY(b));

/**
 * `modo` define qué le debe la raya al campo:
 *  * `'firma'` — la rúbrica se escribe SOBRE la línea ⇒ la caja se apoya con su
 *    canto inferior en la regla (`regla`), o queda entre dos reglas si el papel
 *    imprime un recuadro (`caja`).
 *  * `'celda'` — presencia/checkbox: la raya impresa es el SEPARADOR de la fila,
 *    no el suelo del trazo. Ahí solo vale el recuadro (dos reglas que encierren
 *    la franja); con una sola raya no se afirma nada y el recorte queda intacto.
 */
export function anclaLocal(
  canvas: HTMLCanvasElement,
  esperado: RectNorm,
  modo: 'firma' | 'celda' = 'firma',
  /** Rótulo impreso declarado por el molde («Firma»). Cuando existe, la caja es el
   *  par de reglas que lo ENCUADRA: la palabra va dentro del recuadro donde se firma. */
  rotulo?: RectNorm,
): AnclaLocal | null {
  if (esperado.w <= 0 || esperado.h <= 0) return null;
  const v: RectNorm = {
    x: Math.max(0, esperado.x - ANCLA_VENTANA_X),
    y: Math.max(0, esperado.y - ANCLA_VENTANA_Y),
    w: 0,
    h: 0,
  };
  v.w = Math.min(1, esperado.x + esperado.w + ANCLA_VENTANA_X) - v.x;
  v.h = Math.min(1, esperado.y + esperado.h + ANCLA_VENTANA_Y) - v.y;
  if (v.w <= 0 || v.h <= 0) return null;

  const cx = centroX(esperado);
  const reglas = reglasHorizontales(canvas, v)
    // La raya tiene que PASAR POR DEBAJO de la caja: es el filtro que distingue la
    // línea de firmar izquierda de la derecha (un recibo con dos firmas imprime dos
    // rayas, y `reglasHorizontales` publica su extento precisamente para esto). La
    // longitud ya la garantiza el kernel de `reglasHorizontales` — una raya más corta
    // que ~0,45 del ancho de la ventana no es línea impresa y nunca llega aquí.
    .filter((r) => r.x <= cx && r.x + r.w >= cx)
    .filter((r) => r.y >= esperado.y - ANCLA_VENTANA_Y && r.y <= esperado.y + esperado.h + ANCLA_VENTANA_Y);
  if (!reglas.length) return null;

  // 2026-12-09 — SEMILLA POR RÓTULO. Medido en el recorte del dueño (741×931): el
  // canto declarado elegía 0,8711 (borde superior del recuadro) con superior 0,8067
  // (la raya de «Forma de pago») → delta 0,0128 < insignia → null, y el campo de
  // firma se quedaba SIN MEDIR. El par que encuadra «Firma» es 0,8722..0,9689.
  const cy = rotulo && rotulo.w > 0 && rotulo.h > 0 ? centroY(rotulo) : NaN;
  const bajoRotulo = Number.isFinite(cy)
    ? reglas.filter((r) => r.y >= cy).sort((a, b) => a.y - b.y)[0]
    : undefined;
  const sobreRotulo = Number.isFinite(cy)
    ? reglas.filter((r) => r.y + r.h <= cy).sort((a, b) => b.y - a.y)[0]
    : undefined;

  let caja: RectNorm | null = null;
  let senal: AnclaLocal['senal'] = 'regla';
  if (bajoRotulo && sobreRotulo) {
    const y = sobreRotulo.y + sobreRotulo.h;
    const h = bajoRotulo.y - y;
    // El encuadre solo vale si es un recuadro de verdad: ni una raya doble, ni una
    // franja del tamaño de media página agarrada por un rótulo desfasado.
    if (h >= CAJA_ALTO_MIN && h <= Math.max(0.15, 2.5 * esperado.h)) {
      caja = { x: esperado.x, w: esperado.w, y, h };
      senal = 'caja';
    }
  }

  if (!caja) {
    // r18 (2026-12-10): con rótulo declarado, la vía del canto SOLO escucha rayas
    // contiguas al rótulo: la raya de firmar es contigua a su etiqueta (la calibra el
    // propio papel), y un borde de tabla medio centímetro más arriba pertenece a otro
    // renglón. Sin la guarda, emparejar «borde de tabla + raya» como recuadro mete
    // texto impreso en la caja y el veredicto lo certifica como trazo (ok falso medido
    // en la hoja 01 del comprobante). Sin rótulo, la ventana ±0,16 es el único coto.
    const cercanas = Number.isFinite(cy)
      ? reglas.filter(
          (r) => Math.min(Math.abs(r.y - cy), Math.abs(r.y + r.h - cy)) <= ANCLA_ROTULO_CONTIGUO,
        )
      : reglas;
    if (!cercanas.length) return null;
    const canto = esperado.y + esperado.h;
    const masCercanaAlCanto = (a: RectNorm, b: RectNorm) =>
      Math.abs(a.y - canto) - Math.abs(b.y - canto);
    const inferior = [...cercanas].sort(masCercanaAlCanto)[0];

    // ¿Hay una segunda raya encuadrando la franja por arriba? Entonces el papel
    // imprimió un recuadro (o una celda de tabla) y el contenido va ENTRE las dos.
    const candidatasArriba = cercanas
      .filter((r) => inferior.y - (r.y + r.h) >= CAJA_ALTO_MIN)
      .filter((r) => Math.abs(r.y + r.h - esperado.y) <= ANCLA_VENTANA_Y)
      .sort((a, b) => Math.abs(a.y + a.h - esperado.y) - Math.abs(b.y + b.h - esperado.y));
    const superior = candidatasArriba[0];

    if (superior) {
      const y = superior.y + superior.h;
      const h = inferior.y - y;
      if (h < CAJA_ALTO_MIN) return null;
      caja = { x: esperado.x, w: esperado.w, y, h };
      senal = 'caja';
    } else {
      if (modo === 'celda') return null; // un separador de fila no ubica una casilla
      caja = { x: esperado.x, w: esperado.w, y: inferior.y - esperado.h, h: esperado.h };
      senal = 'regla';
    }
  }
  if (caja.y < 0 || caja.y + caja.h > 1) return null;

  const delta = distCentros(esperado, caja);
  return { caja, senal, delta, confirmada: delta < ANCLA_INSIGNIA };
}
