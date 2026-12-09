// DETECTOR DE RÚBRICA POR TINTA (2026-11-30).
//
// Por qué existe: el molde localiza el campo de firma por su rótulo impreso
// («Firma», «Firma del recepcionista»). Si el rótulo no está —foto girada, pie
// cortado fuera de encuadre, hoja sin etiqueta— el motor no tiene NINGÚN canal
// para decir «aquí hay una firma» y el campo cae en `referencia` (posición de
// plantilla, que jamás se pinta) o en `fallback_no_verificado`. Este módulo da
// ese canal: busca el trazo manuscrito EN SÍ, sin leer una sola palabra.
//
// Matemática reutilizada, no inventada: `adaptiveThresholdInv` (el mismo umbral
// adaptativo gaussiano blockSize 31 / C 12 con el que el motor mide tinta),
// `connectedComponents` (8-conectividad con stats) y el filtro de línea impresa
// de `inkRatio` (`fraccion_ancho 0.5`, `grosor_max 6`).
//
// Qué NO usa y por qué: `binarizeNoLines`. Su apertura morfológica
// (k = max(20, 8,3 % del ancho)) borra estructuras de extensión ≥ k en H o V,
// es decir SE COME los trazos largos de una rúbrica — justo lo que buscamos —
// cuando la ventana de rastreo es angosta (un recorte). Aquí se binariza directo
// y la discriminación trazo/línea se hace por GEOMETRÍA del componente.
//
// Criterio de trazo manuscrito (calibrado en canvas de 1000 px de ANCHO, la
// escala de calibración del molde v2 — ver `normalizar.ts`): una letra impresa a
// ese tamaño mide ≈ 12-20 px de alto; una rúbrica real cruza 30-90 px de alto y
// decenas de px de ancho con trazo fino (fill bajo). Por eso: alto ≥ 18,
// ancho ≥ 24, fill ≤ 0,45, área ≥ piso, y no es línea impresa. Los componentes se
// agrupan por proximidad (hueco < 1,5× el alto mediano) y el clúster es el
// candidato; el PUNTAJE premia trazos, extensión y AISLAMIENTO (blanco alrededor:
// una firma va sola, un bloque de texto no).

import {
  adaptiveThresholdInv,
  connectedComponents,
  grayFromImageData,
  opening1D,
  type CompStats,
} from './imageproc';
import type { RectNorm } from './universal-types';

export interface RubricaCfg {
  /** Trazos mínimos del clúster (se superpone con `min_trazos` del molde). */
  minTrazos: number;
  /** Alto mínimo (px @1000 de ancho) de un trazo candidato. */
  altoTrazoMin: number;
  /** Ancho mínimo (px) de un trazo candidato. */
  anchoTrazoMin: number;
  /** Área mínima: max(areaPiso, areaMinFrac × área de la ventana). */
  areaPiso: number;
  areaMinFrac: number;
  /** area/(w·h) máximo: trazo fino, no bloque ni letra llena. */
  fillMax: number;  /** Hueco de agrupación: huecoFactor × mediana de alto de los trazos. */
  huecoFactor: number;
  /** El clúster debe cruzar al menos esta fracción del ancho de la ventana. */
  anchoClusterFrac: number;
  /** Alto mínimo (px) del clúster — descarta subrayados y filas de texto. */
  altoClusterMin: number;
  /** Ancho del halo con el que se mide el aislamiento (px). */
  haloPx: number;
}

export const RUBRICA_DEFECTO: RubricaCfg = {
  minTrazos: 1,
  altoTrazoMin: 18,
  anchoTrazoMin: 24,
  areaPiso: 12,
  areaMinFrac: 0.0004,
  fillMax: 0.35,
  huecoFactor: 1.5,
  anchoClusterFrac: 0.18,
  altoClusterMin: 22,
  haloPx: 10,
};

/** PISO DE TRAZOS PARA CERRAR UNA FIRMA (decisión del dueño 2026-11-30): «una rúbrica
 *  no es un palo». Un componente suelto —por válido que sea geométricamente— es un
 *  guion, una tilde o un pliegue: como MÍNIMO tiene que haber dos trazos. El detector
 *  publica candidatos con `minTrazos: 1` (ver `RUBRICA_DEFECTO`) para que el operador
 *  los VE; lo que no puede es llamar firma a un trazo. Un molde que declare
 *  `min_trazos` manda sobre este valor. */
export const RUBRICA_FIRMA_MIN_TRAZOS = 2;

/** Mismo criterio con el que `inkRatio` apaga bordes y rayas impresas. */
const esLineaImpresa = (s: CompStats, wVentana: number): boolean =>
  s.w >= 0.5 * wVentana && s.area <= 6 * s.w;

/** Techo de `grosor/largo` para admitir un trazo como manuscrito (criterio 1). */
const GROSOR_REL_MAX = 0.12;

/** Grosor eficaz de un componente: área entre su lado mayor. Una rúbrica es trazo
 *  FINO y LARGO (`grosor/largo` pequeño); un glifo impreso es compacto. Medido en el
 *  set de pruebas: letras impresas ≈ 0,2-0,4, trazos de tinta ≈ 0,03-0,10. */
const esTrazoGrueso = (s: CompStats): boolean => {
  const largo = Math.max(s.w, s.h);
  if (largo <= 0) return true;
  return s.area / (largo * largo) > GROSOR_REL_MAX;
};

/** Fracción de solape con el bbox de un ROTULO impreso a partir de la cual el clúster
 *  se descarta (criterio 4): si la tinta vive encima de la palabra «Firma», lo que se
 *  vio es la imprenta, no la rúbrica. */
const ROTULO_SOLAPE_MAX = 0.35;

/** Densidad mínima del clúster (criterio 3): trazos muy separados que apenas rellenan
 *  su bbox son ruido de papel, no una firma (medido: rúbricas ≥ 0,03). */
const DENSIDAD_MIN = 0.02;

/** Cuánto más alto que un RENGLÓN IMPRESO tiene que ser un trazo para no ser texto
 *  (criterio 2). Una rúbrica cruza el renglón: mide 1,5-4× su alto. */
const RENGLON_FACTOR = 1.3;


export interface CandidatoRubrica {
  /** bbox del clúster NORMALIZADO a la página completa (0-1). */
  rect: RectNorm;
  /** Nº de componentes conexos que forman el clúster. */
  trazos: number;
  /** Ancho del clúster como fracción del ancho de la ventana (0-1). */
  extension: number;
  /** Tinta por px del bbox del clúster. */
  densidad: number;
  /** Fracción de BLANCO en el halo alrededor del clúster (0-1). */
  aislamiento: number;
  puntaje: number;
  /** El clúster cae dentro de la banda declarada por el molde. */
  dentroDeBanda: boolean;
}

export interface RubricaResultado {
  /** Clústeres válidos, ordenados por puntaje descendente. */
  candidatos: CandidatoRubrica[];
  mejor: CandidatoRubrica | null;
  /** Mejor candidato que SÍ cae dentro de la banda (el único que puede cerrar OK). */
  mejorEnBanda: CandidatoRubrica | null;
  /** Ventana realmente rastreada (normalizada a la página). */
  ventana: RectNorm;
}

const VACIO: RubricaResultado = {
  candidatos: [],
  mejor: null,
  mejorEnBanda: null,
  ventana: { x: 0, y: 0, w: 0, h: 0 },
};

/**
 * Ventana de rastreo a partir de la banda declarada: la banda ensanchada al ancho
 * completo de la página y estirada `factor` veces su propio alto (centrada),
 * recortada a 0-1. Con el pie cortado la banda de plantilla puede caer fuera de lo
 * visible: el clamp hace que solo se rastree lo que existe.
 */
export function ventanaDeRastreo(banda: RectNorm, factor = 2.5): RectNorm {
  const h = Math.max(0.02, banda.h) * factor;
  const cy = banda.y + banda.h / 2;
  const y = Math.max(0, Math.min(0.98, cy - h / 2));
  return { x: 0, y, w: 1, h: Math.min(1 - y, h) };
}

const mediana = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
};

/** Distancia entre dos bboxes (0 si se tocan o se solapan). */
const hueco = (a: CompStats, b: CompStats): number => {  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
};

/** Área de solape entre dos rects NORMALIZADOS (0 si no se tocan). */
const solapeCon = (a: RectNorm, b: RectNorm): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Detecta rúbricas (trazos manuscritos) dentro de `rastre` y marca cuáles caen
 * dentro de `banda`. Devuelve `VACIO` si la ventana es demasiado pequeña o el
 * canvas no expone `getImageData` — sin inventar candidatos.
 *
 * `opts.altoRenglonPx` (criterio 2): alto MEDIO de un renglón IMPRESO de esta
 * página, en px del canvas. Con él, un componente que no supere
 * `RENGLON_FACTOR ×` ese alto es texto imprenta, no trazo, y se descarta. Se obtiene
 * de `bandasDeTinta()` de `molde/perfil.ts` (canal estructural, sin OCR).
 * `opts.rotulo` (criterio 4): rect NORMALIZADO a la página del rótulo impreso que se
 * sabía buscar (p. ej. la palabra «Firma»). Un clúster pegado encima es la propia
 * imprenta: no se publica.
 */
export function buscarRubrica(
  canvas: HTMLCanvasElement,
  banda: RectNorm,
  opts: {
    rastre?: RectNorm;
    cfg?: Partial<RubricaCfg>;
    altoRenglonPx?: number;
    rotulo?: RectNorm;
    /** 2026-12-08 — suprimir RAYAS IMPRESAS horizontales antes de los componentes
     *  conexos: extensión mínima (px) por la que una corrida horizontal se considera
     *  raya y se borra. Con la rúbrica CRUZANDO el rótulo/marco impreso, la tinta y
     *  la raya forman UN solo componente y el bbox medido es el marco entero (falso
     *  OK medido en la hoja del dueño: 0,82×0,26 de página). Solo horizontal: las
     *  verticales del marco son delgadas y ya las descarta el filtro de trazo.
     *  Si el valor viene en `0`/ausente, la corrida es idéntica a la de siempre. */
    quitarRayaHorizPx?: number;
  } = {},
): RubricaResultado {
  const cfg = { ...RUBRICA_DEFECTO, ...(opts.cfg ?? {}) };
  const W = canvas.width;
  const H = canvas.height;
  if (W < 16 || H < 16) return VACIO;
  const rast = opts.rastre ?? ventanaDeRastreo(banda);

  const vx0 = Math.max(0, Math.floor(rast.x * W));
  const vy0 = Math.max(0, Math.floor(rast.y * H));
  const vx1 = Math.min(W, Math.ceil((rast.x + rast.w) * W));
  const vy1 = Math.min(H, Math.ceil((rast.y + rast.h) * H));
  const vw = vx1 - vx0;
  const vh = vy1 - vy0;
  if (vw < 16 || vh < 16) return { ...VACIO, ventana: rast };

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { ...VACIO, ventana: rast };
  const bin = adaptiveThresholdInv(
    grayFromImageData(ctx.getImageData(vx0, vy0, vw, vh)),
    vw,
    vh,
    31,
    12,
  );
  let data: Uint8Array = bin.data;
  const rayaK = opts.quitarRayaHorizPx ?? 0;
  if (rayaK >= 3) {
    const hor = opening1D(bin, rayaK | 1, 'h');
    data = new Uint8Array(bin.data.length);
    for (let i = 0; i < data.length; i++) data[i] = bin.data[i] && !hor[i] ? 1 : 0;
  }
  const { w: bw, h: bh } = bin;
  const { stats } = connectedComponents(data, bw, bh);

  const piso = Math.max(cfg.areaPiso, Math.round(vw * vh * cfg.areaMinFrac));
  // Criterio 2 (altura relativa al renglón impreso): solo aplica si el host lo mide.
  const altoMinRenglon = opts.altoRenglonPx
    ? Math.max(0, RENGLON_FACTOR * opts.altoRenglonPx)
    : 0;
  const trazos = stats
    .filter(
      (s) =>
        s.area >= piso &&
        s.h >= cfg.altoTrazoMin &&
        s.w >= cfg.anchoTrazoMin &&
        s.area / Math.max(1, s.w * s.h) <= cfg.fillMax &&
        !esTrazoGrueso(s) &&
        (altoMinRenglon === 0 || s.h > altoMinRenglon) &&
        !esLineaImpresa(s, vw),
    )
    .sort((a, b) => a.x - b.x);
  if (!trazos.length) return { ...VACIO, ventana: rast };

  // Agrupación por proximidad (unión-búsqueda). Los bbox van ordenados por x, así
  // que en cuanto el hueco en x supera el máximo la fila interior se corta.
  const gapMax = cfg.huecoFactor * Math.max(cfg.altoTrazoMin, mediana(trazos.map((s) => s.h)));
  const padre = trazos.map((_, i) => i);
  const raiz = (i: number): number => {
    while (padre[i] !== i) {
      padre[i] = padre[padre[i]];
      i = padre[i];
    }
    return i;
  };
  for (let i = 0; i < trazos.length; i++) {
    for (let j = i + 1; j < trazos.length; j++) {
      if (trazos[j].x - (trazos[i].x + trazos[i].w) > gapMax) break;
      if (hueco(trazos[i], trazos[j]) <= gapMax) {
        const ri = raiz(i);
        const rj = raiz(j);
        if (ri !== rj) padre[rj] = ri;
      }
    }
  }
  const grupos = new Map<number, CompStats[]>();
  for (let i = 0; i < trazos.length; i++) {
    const r = raiz(i);
    const g = grupos.get(r);
    if (g) g.push(trazos[i]);
    else grupos.set(r, [trazos[i]]);
  }

  const bandaX0 = banda.x * W - vx0;
  const bandaX1 = (banda.x + banda.w) * W - vx0;
  const bandaY0 = banda.y * H - vy0;
  const bandaY1 = (banda.y + banda.h) * H - vy0;
  const candidatos: CandidatoRubrica[] = [];
  for (const g of grupos.values()) {
    const x0 = Math.min(...g.map((s) => s.x));
    const y0 = Math.min(...g.map((s) => s.y));
    const x1 = Math.max(...g.map((s) => s.x + s.w));
    const y1 = Math.max(...g.map((s) => s.y + s.h));
    const cw = x1 - x0;
    const ch = y1 - y0;
    if (g.length < cfg.minTrazos) continue;
    if (cw < cfg.anchoClusterFrac * vw) continue;
    if (ch < cfg.altoClusterMin) continue;

    const ink = g.reduce((acc, s) => acc + s.area, 0);
    const densidad = ink / Math.max(1, cw * ch);
    // Criterio 3: un clúster casi vacío son puntos sueltos (ruido de papel), no una
    // rúbrica continua.
    if (densidad < DENSIDAD_MIN) continue;
    // Aislamiento: blanco en el halo (anillo exterior) — una rúbrica va sola; un
    // párrafo o una tabla pegada a rayas no.
    const hx0 = Math.max(0, x0 - cfg.haloPx);
    const hy0 = Math.max(0, y0 - cfg.haloPx);
    const hx1 = Math.min(vw, x1 + cfg.haloPx);
    const hy1 = Math.min(vh, y1 + cfg.haloPx);
    let haloPx = 0;
    let haloTinta = 0;
    for (let y = hy0; y < hy1; y++) {
      for (let x = hx0; x < hx1; x++) {
        if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
        haloPx++;
        haloTinta += data[y * bw + x];
      }
    }
    const aislamiento = haloPx > 0 ? 1 - haloTinta / haloPx : 1;
    const extension = cw / vw;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    // Dentro de banda: el CENTRO cae en la banda y el clúster solapa ≥ 50 % de su
    // propio alto con la banda (un trazo que asoma apenas por el borde no cuenta).
    const solape = Math.max(0, Math.min(y1, bandaY1) - Math.max(y0, bandaY0));
    const dentroDeBanda =
      cx >= bandaX0 && cx <= bandaX1 && cy >= bandaY0 && cy <= bandaY1 && solape >= 0.5 * ch;

    const rect: RectNorm = { x: (vx0 + x0) / W, y: (vy0 + y0) / H, w: cw / W, h: ch / H };
    // Criterio 4: si el clúster se come el rect del RÓTULO impreso que se sabía
    // buscar (la palabra «Firma»), lo que hay detrás es la propia imprenta.
    if (opts.rotulo && solapeCon(opts.rotulo, rect) > ROTULO_SOLAPE_MAX * rect.w * rect.h) {
      continue;
    }

    candidatos.push({
      rect,
      trazos: g.length,
      extension,
      densidad,
      aislamiento,
      puntaje: Math.min(g.length, 6) * Math.min(1, extension / 0.5) * Math.max(0, aislamiento),
      dentroDeBanda,
    });
  }
  candidatos.sort((a, b) => b.puntaje - a.puntaje);
  return {
    candidatos,
    mejor: candidatos[0] ?? null,
    mejorEnBanda: candidatos.find((c) => c.dentroDeBanda) ?? null,
    ventana: rast,
  };
}
