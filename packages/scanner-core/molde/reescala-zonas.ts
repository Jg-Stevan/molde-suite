// Reescalado de ZONAS de baja confianza (2026-12-08).
//
// El motor lee la página entera a 1600 px de lado mayor (`escala-ocr.ts`,
// `LADO_OCR_MOTOR`: techo sin agrandar). En una foto de 1427×1771 eso recorta
// bandas de texto a 26-160 px
// de ancho — medido en el A56 el 2026-12-08: cuatro campos `no_encontrado` cuyos
// recortes eran más estrechos que la palabra que contenían. El sondeo de
// resolución de página completa (`SONDEO DE RESOLUCIÓN` en
// `apps/tamiz/src/lib/documento/molde/evaluacion.ts`) ya no alcanza: relee TODO a
// 2200 y adopta un veredicto u otro en bloque, así que la lectura que sí mejora
// se pierde arrastrada por las que empeoran.
//
// Esta es la parte PURA: qué zonas merecen una segunda lectura y cómo se funde esa
// lectura con el mapa de la pasada completa. El píxel (recorte + OCR) vive en
// `apps/tamiz/src/lib/documento/bridge/ocr-zonas.ts`.
//
// Doctrina que se respeta: el mapa de líneas sigue siendo UNO y coherente — una
// zona re-leída REPLACEA las líneas que caían dentro, nunca se agregan lecturas
// paralelas. Si la releída no dio texto, el mapa base queda intacto.

import type { LineaOcr, PalabraOcr } from './ocr-tipos';
import type { MoldeUniversal, RectNorm, ResultadoCampoUniversal, ResultadoUniversal } from './universal-types';
import { rectEditor } from './universal-engine';
import { CONF_MIN } from './veredicto-campo';
import type { NormalizadorIdentificador } from './normalizadores';

/** Lado mayor al que se reescala el recorte de una zona sospechosa. */
export const LADO_ZONA_REESCALA = 1900;

/** Tope de zonas por página: en el teléfono cada releída cuesta un vuelo de
 *  Tesseract; más de seis es latencia sin beneficio (los peores van primero). */
export const MAX_ZONAS_REESCALA = 6;

/** Un recorte más chico que esto no tiene glifos que ampliar: es una zona mal
 *  dimensionada, no una zona de baja resolución. Se reporta, no se relee. */
export const PX_MINIMO_ZONA = 12;

/** Tope de amplificación del recorte: ×12 sobre 26 px ya es interpolar humo. */
export const ESCALA_MAX_ZONA = 12;

export interface ZonaReleible {
  id: string;
  etiqueta: string;
  pagina: number;
  /** Caja de la zona, normalizada (0-1 de la página). */
  rect: RectNorm;
  conf: number | null;
  estado: ResultadoCampoUniversal['estado'];
  /** Ancho de la zona en px del mapa base (telemetría: cuánto hay que ampliar). */
  px?: number;
  /** Patrón declarado por el molde; de él se deriva la whitelist de la releída. */
  patron?: string;
  /** v3.7.0 (plan de autonomía): el campo es LLAVE de destino — entra por su
   *  CUOTA PROPIA (`molde.maxPalabrasClaveRescate`) con prioridad sobre el resto. */
  esIdentificadorDestino?: boolean;
  /** v3.7.0: normalizador declarado; deriva whitelist para la releída como
   *  fallback de `whitelistDePatron`. */
  normalizador?: NormalizadorIdentificador;
}

/** Estado de un campo que justifica gastar píxeles extra. */
function esSospechoso(c: ResultadoCampoUniversal, confMin: number): boolean {
  if (c.estado !== 'ok') return true;
  return c.conf === null || c.conf < confMin;
}

function rectUsable(r: RectNorm | null | undefined): r is RectNorm {
  if (!r) return false;
  return [r.x, r.y, r.w, r.h].every((n) => Number.isFinite(n)) && r.w > 0.001 && r.h > 0.001;
}

function recortar(r: RectNorm): RectNorm {
  const x = Math.min(Math.max(r.x, 0), 1);
  const y = Math.min(Math.max(r.y, 0), 1);
  return { x, y, w: Math.min(Math.max(r.w, 0), 1 - x), h: Math.min(Math.max(r.h, 0), 1 - y) };
}

/**
 * Zonas que se releen a `LADO_ZONA_REESCALA`. Criterios:
 *  · solo `tipo: 'texto'` — presencia/checkbox/firma se deciden por tinta u ONNX,
 *    y ampliarlas no cambia la señal;
 *  · estado distinto de `ok`, o `ok` con confianza nula/baja — el piso es el
 *    GLOBAL (`CONF_MIN`, o el `opts.confMin` del host) SUBIENDO al que el campo
 *    declare (`confianzaOcrMinima`, v3.7.0: declarar más alto solo AMPLÍA el
 *    rescate, jamás cambia un veredicto por sí solo);
 *  · la caja es la QUE MIDÓ el motor (`campo.rect`) y, si no midió ninguna (el
 *    `no_encontrado` típico), la que DECLARA el molde (`rectEditor`, la misma que
 *    dibuja el overlay de Revisión) — sin esa segunda fuente un campo sin lectura
 *    jamás se reelige, que es justo el caso que motivó el cambio;
 *  · DOS presupuestos (v3.7.0, plan de autonomía): los campos con
 *    `esIdentificadorDestino` tienen su CUOTA PROPIA (`molde.maxPalabrasClaveRescate`,
 *    default documentado 3) y entran primero — de menor `conf` a mayor, para que el
 *    tope corte por necesidad y no por posición en el molde; el resto comparte el
 *    tope general (`MAX_ZONAS_REESCALA`). Un molde sin NINGUNA clave nueva produce
 *    EXACTAMENTE el resultado de v3.6.0 (no hay identificadores marcados ⇒ sin
 *    cuota que aplique, piso global, un solo tope).
 */
export function zonasReescalables(
  resultado: ResultadoUniversal,
  molde: MoldeUniversal,
  opts?: { confMin?: number; max?: number; anchoPaginaPx?: number },
): ZonaReleible[] {
  const confMin = opts?.confMin ?? CONF_MIN;
  const max = opts?.max ?? MAX_ZONAS_REESCALA;
  // Default DOCUMENTADO del contrato (3): un molde que marca identificadores sin
  // declarar cuota obtiene la cuota reservada igual. Para moldes SIN ninguna clave
  // nueva el valor es irrelevante (no hay identificadores marcados ⇒ sin claves),
  // así que v3.6.0 corre EXACTO igual.
  const topeClave = molde.maxPalabrasClaveRescate ?? 3;
  const W = opts?.anchoPaginaPx;
  const defs = new Map(molde.campos.map((c) => [c.id, c]));
  const salida: ZonaReleible[] = [];
  for (const c of resultado.paginas.flatMap((p) => p.campos)) {
    if (c.tipo !== 'texto') continue;
    const def = defs.get(c.id);
    const piso = Math.max(confMin, def?.confianzaOcrMinima ?? 0);
    if (!esSospechoso(c, piso)) continue;
    const declarada = def ? rectEditor(def) : null;
    const rect = rectUsable(c.rect) ? c.rect : rectUsable(declarada) ? declarada : null;
    if (!rectUsable(rect)) continue;
    const r = recortar(rect);
    const esClave = def?.esIdentificadorDestino === true;
    salida.push({
      id: c.id,
      etiqueta: c.etiqueta,
      pagina: c.pagina,
      rect: r,
      conf: c.conf,
      estado: c.estado,
      ...(W === undefined ? {} : { px: r.w * W }),
      ...(def?.patron ? { patron: def.patron } : {}),
      ...(esClave ? { esIdentificadorDestino: true } : {}),
      ...(def?.normalizador ? { normalizador: def.normalizador } : {}),
    });
  }
  const porGravedad = (a: ZonaReleible, b: ZonaReleible): number =>
    (a.conf ?? -1) - (b.conf ?? -1) || a.pagina - b.pagina || a.rect.y - b.rect.y;
  // La cuota aplica a los campos marcados `esIdentificadorDestino` (default 3,
  // el del contrato); los demás compiten por el tope general. El excedente de
  // claves NO se veta: entra al tope general por gravedad.
  const claves = salida.filter((z) => z.esIdentificadorDestino).sort(porGravedad).slice(0, topeClave);
  const enClaves = new Set(claves.map((z) => z.id));
  const resto = salida.filter((z) => !enClaves.has(z.id)).sort(porGravedad).slice(0, max);
  return [...claves, ...resto];
}

export interface RelecturaZona {
  /** Caja de la zona en píxeles del MAPA BASE. */
  rectPx: [number, number, number, number];
  /** Líneas de la releída, YA en píxeles del mapa base. */
  lineas: LineaOcr[];
}

/**
 * La caja que hay que releer NO es el rect del campo: es la LÍNEA IMPRESA que lo
 * contiene. Medido el 2026-12-08 con el JPG del corpus — recortar solo el rect
 * (que en `ancla_relativa` con `zona.x = 0` es el propio rótulo) devolvía una
 * línea con «Concepto» y sin su valor, y el motor seguía dictando
 * `no_encontrado`: la releída reemplazaba la línea buena del mapa por una
 * mutilada. Con la línea completa, el anclaje y la lectura relacional tienen con
 * qué trabajar.
 *
 * Puro y en px del mapa base: la unión de la zona con las líneas cuyo centro cae
 * en su banda vertical (± media altura de la zona) y que la solapan en ancho.
 */
export function cajaDeLinea(
  zona: [number, number, number, number],
  lineas: LineaOcr[],
): [number, number, number, number] {
  const [x0, y0, x1, y1] = zona;
  const padY = Math.max(2, (y1 - y0) * 0.5);
  let out: [number, number, number, number] = [x0, y0, x1, y1];
  for (const l of lineas) {
    const cy = (l.bbox[1] + l.bbox[3]) / 2;
    if (cy < y0 - padY || cy > y1 + padY) continue;
    // Solape horizontal exigido: si la línea no toca la zona, es de otra columna
    // y arrastrarla convertiría el recorte en media página.
    if (l.bbox[2] < x0 || l.bbox[0] > x1) continue;
    out = [
      Math.min(out[0], l.bbox[0]),
      Math.min(out[1], l.bbox[1]),
      Math.max(out[2], l.bbox[2]),
      Math.max(out[3], l.bbox[3]),
    ];
  }
  return out;
}

function centroEn(bbox: [number, number, number, number], caja: [number, number, number, number], padY: number): boolean {
  const [x0, y0, x1, y1] = bbox;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const [bx0, by0, bx1, by1] = caja;
  return cx >= bx0 && cx <= bx1 && cy >= by0 - padY && cy <= by1 + padY;
}

/**
 * Reemplazo de las líneas de una zona por su releída de alta resolución.
 *
 * Solo se descarta una línea base si la releída trae TEXTO: sin esa guarda, una
 * zona que en la pasada alta sale vacada (glifo raro, PSM que parte la línea)
 * BORRARÍA la lectura que sí había, y el acta empeoraría por el intento. Con
 * `lineas: []` la zona queda como estaba, que es el resultado honesto.
 */
export function fusionarLineas(base: LineaOcr[], relecturas: RelecturaZona[]): LineaOcr[] {
  const utiles = relecturas.filter((r) => r.lineas.some((l) => l.texto.trim().length > 0));
  if (utiles.length === 0) return base;
  const fuera = base.filter((l) => {
    const alto = Math.max(2, (l.bbox[3] - l.bbox[1]) * 0.5);
    return !utiles.some((r) => centroEn(l.bbox, r.rectPx, alto));
  });
  const nuevas = utiles.flatMap((r) => r.lineas.filter((l) => l.texto.trim().length > 0));
  return [...fuera, ...nuevas].sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
}

/**
 * Unión de las palabras RECONOCIDAS cuyo centro cae en la zona: el recorte
 * exacto del valor, sin el rótulo ni la línea completa. `null` si no hay
 * ninguna palabra en la zona (caso `no_encontrado`: no hay recorte de palabra).
 */
export function cajaDePalabras(
  zona: [number, number, number, number],
  lineas: LineaOcr[],
): [number, number, number, number] | null {
  const [x0, y0, x1, y1] = zona;
  const padY = Math.max(2, (y1 - y0) * 0.3);
  let ax = Infinity;
  let ay = Infinity;
  let bx = -Infinity;
  let by = -Infinity;
  for (const l of lineas) {
    for (const p of l.palabras) {
      const cx = (p.bbox[0] + p.bbox[2]) / 2;
      const cy = (p.bbox[1] + p.bbox[3]) / 2;
      if (cx < x0 || cx > x1 || cy < y0 - padY || cy > y1 + padY) continue;
      ax = Math.min(ax, p.bbox[0]);
      ay = Math.min(ay, p.bbox[1]);
      bx = Math.max(bx, p.bbox[2]);
      by = Math.max(by, p.bbox[3]);
    }
  }
  return bx > ax ? [ax, ay, bx, by] : null;
}

const DIGITOS = '0123456789';

/**
 * Whitelist de una releída derivada del `patron` declarado por el molde.
 * `\d{1,2}/\d{1,2}/\d{4}` → `0123456789/`. Devuelve `null` ante cualquier
 * construcción que no sea dígitos + separadores literales: una whitelist
 * agresiva sobre un patrón textual borraría letras legítimas.
 */
export function whitelistDePatron(patron?: string): string | null {
  if (!patron) return null;
  const chars = new Set<string>();
  let i = 0;
  while (i < patron.length) {
    const c = patron[i];
    if (c === '\\') {
      const n = patron[i + 1];
      if (n === 'd') {
        for (const d of DIGITOS) chars.add(d);
        i += 2;
        continue;
      }
      if (n && '/-.:'.includes(n)) {
        chars.add(n);
        i += 2;
        continue;
      }
      return null;
    }
    if (c === '[') {
      const m = /^\[0-9\]/.exec(patron.slice(i));
      if (!m) return null;
      for (const d of DIGITOS) chars.add(d);
      i += m[0].length;
      continue;
    }
    if (c === '{') {
      const m = /^\{\d+(?:,\d*)?\}/.exec(patron.slice(i));
      if (!m) return null;
      i += m[0].length;
      continue;
    }
    if (c === '^' || c === '$') {
      i++;
      continue;
    }
    if (DIGITOS.includes(c) || '/-.:'.includes(c)) {
      chars.add(c);
      i++;
      continue;
    }
    return null;
  }
  if (chars.size < 2) return null;
  const digs = DIGITOS.split('').filter((d) => chars.has(d)).join('');
  const seps = '/-.:'.split('').filter((s) => chars.has(s)).join('');
  return digs + seps;
}

function unirCajas(bs: [number, number, number, number][]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of bs) {
    x0 = Math.min(x0, b[0]);
    y0 = Math.min(y0, b[1]);
    x1 = Math.max(x1, b[2]);
    y1 = Math.max(y1, b[3]);
  }
  return [x0, y0, x1, y1];
}

function lineaDesde(palabras: PalabraOcr[]): LineaOcr {
  const orden = [...palabras].sort((a, b) => a.bbox[0] - b.bbox[0] || a.bbox[1] - b.bbox[1]);
  return { texto: orden.map((p) => p.texto).join(' '), bbox: unirCajas(orden.map((p) => p.bbox)), palabras: orden };
}

/** La línea toca la caja si se solapan en ancho y su banda vertical la cruza. */
function solapaCaja(
  bbox: [number, number, number, number],
  caja: [number, number, number, number],
): boolean {
  const padY = Math.max(2, (bbox[3] - bbox[1]) * 0.5);
  const ix = Math.min(bbox[2], caja[2]) - Math.max(bbox[0], caja[0]);
  const iy = Math.min(bbox[3], caja[3]) - Math.max(bbox[1], caja[1]);
  return ix > 0 && iy > -padY;
}

/**
 * Reemplazo QUIRÚRGICO: las palabras releídas sustituyen a las palabras base
 * cuyo centro cae dentro de su caja, y el resto de la línea (el rótulo) se
 * conserva. Reemplazar la línea entera — lo que hace `fusionarLineas` — borraría
 * el rótulo y rompería las anclas de los otros campos impresos en esa línea.
 *
 * Sin texto releído la base queda intacta (misma regla de honestidad que
 * `fusionarLineas`). Una releída que no encaja en ninguna línea base se agrega
 * como línea nueva (caso `no_encontrado`, donde la zona declarada no tenía
 * lectura previa).
 */
export function fusionarPalabras(base: LineaOcr[], relecturas: RelecturaZona[]): LineaOcr[] {
  const entrantes = relecturas
    .map((r) => ({
      zona: r.rectPx,
      palabras: r.lineas.flatMap((l) => l.palabras.filter((p) => p.texto.trim().length > 0)),
    }))
    .filter((e) => e.palabras.length > 0);
  if (entrantes.length === 0) return base;
  const usadas = new Set<number>();
  const salida: LineaOcr[] = [];
  for (const l of base) {
    const toca = entrantes
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => solapaCaja(l.bbox, e.zona));
    if (toca.length === 0) {
      salida.push(l);
      continue;
    }
    const cajas = toca.map(({ e }) => e.zona);
    const quedan = l.palabras.filter(
      (p) => !cajas.some((c) => centroEn(p.bbox, c, Math.max(2, (p.bbox[3] - p.bbox[1]) * 0.5))),
    );
    const nuevas = toca.flatMap(({ e, i }) => {
      usadas.add(i);
      return e.palabras;
    });
    salida.push(lineaDesde([...quedan, ...nuevas]));
  }
  entrantes.forEach((e, i) => {
    if (!usadas.has(i)) salida.push(lineaDesde(e.palabras));
  });
  return salida.sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
}

/**
 * Lleva las líneas del recorte (px del recorte amplificado) al espacio del mapa
 * base: la caja de la zona en px de la página, proporcionalmente.
 *
 * `recorte` son las dims del canvas que se OCR-eó. Se devuelve también la escala
 * para que el log diga cuántos píxeles reales había detrás.
 */
export function mapearLineasAlMapa(
  lineas: LineaOcr[],
  cajaPagina: [number, number, number, number],
  recorte: { w: number; h: number },
): LineaOcr[] {
  const [x0, y0, x1, y1] = cajaPagina;
  const w = x1 - x0;
  const h = y1 - y0;
  if (!(recorte.w > 0) || !(recorte.h > 0) || !(w > 0) || !(h > 0)) return [];
  const fx = w / recorte.w;
  const fy = h / recorte.h;
  const caja = (b: [number, number, number, number]): [number, number, number, number] => [
    x0 + b[0] * fx,
    y0 + b[1] * fy,
    x0 + b[2] * fx,
    y0 + b[3] * fy,
  ];
  return lineas.map((l) => ({
    texto: l.texto,
    bbox: caja(l.bbox),
    palabras: l.palabras.map((p): PalabraOcr => ({ texto: p.texto, conf: p.conf, bbox: caja(p.bbox) })),
  }));
}

/** Escala (≥1) a la que se amplifica un recorte para llegar a `lado`. */
export function escalaDelRecorte(w: number, h: number, lado = LADO_ZONA_REESCALA): number {
  const mayor = Math.max(w, h);
  if (!(mayor > 0)) return 1;
  return Math.min(Math.max(lado / mayor, 1), ESCALA_MAX_ZONA);
}
