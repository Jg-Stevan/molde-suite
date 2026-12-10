/**
 * nuevo-molde.ts — autor(a) un molde universal v3.4.0 a partir de una RECETA
 * (`spec.json`, lo que una persona declara) y el sidecar OCR de la hoja de
 * referencia que produce la app (LiteRT, `apps/molde-studio/uploads/<uuid>.ocr.json`).
 *
 * Lo que automatiza es la MEDICIÓN y las GUARDAS, no la decisión: las coordenadas
 * salen del OCR de la referencia (`buscarAncla`), nunca del spec ni de la mano.
 * El spec aporta rótulos, faros de celda, relaciones y exigencia por campo.
 *
 * Uso:
 *   bun run scripts/nuevo-molde.ts --spec <receta.json> --salida <molde.json>
 *        [--informe <informe.md>] [--dom <geometría-dom.json>]
 *        [--sidecar <sidecar-referencia.ocr.json>]
 *
 * `--salida` es obligatorio (refutado 2026-12-03): sin él el generador escribía en el
 * directorio actual con el nombre del spec, que en la práctica borraba el molde
 * versionado del fixture o dejaba basura sin rastrear según desde dónde se corriera.
 *
 * Variables de entorno (precedencia FLAG > ENV > SPEC):
 *   MOLDE_REF — sidecar OCR de la hoja de referencia (equivale a --sidecar; si no
 *               viene por ningún conducto, se lee spec.referencia.sidecar).
 *   MOLDE_DOM — geometría DOM del render para el contraste (equivale a --dom).
 * Nacen para que la receta sea reproducible en otra máquina sin rutas absolutas
 * personales dentro del spec: el spec declara rótulos y relaciones; la ruta de
 * mi papel vive en el entorno de quien corre.
 *
 * Salidas:
 *   - `<documento>.molde.json` (v3.4.0, con `paginasRef[].votosRef` medidos).
 *   - Informe por stdout y opcionalmente a archivo: score, rect medido, delta
 *     DOM-vs-OCR y colisiones por campo; votos emitidos y rótulos que no votan.
 *
 * Cero dependencias nuevas. Cero memoria de documento (regla 6): si un rótulo no
 * aparece UNA sola vez en la referencia, el generador no inventa su posición.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import {
  vocabDeRotulos,
  votosAnclasRef,
} from '../packages/scanner-core/molde/universal-engine';
import type { LineaOcr } from '../packages/scanner-core/molde/ocr-tipos';
import type { CampoUniversal, MoldeUniversal, RectNorm } from '../packages/scanner-core/molde/universal-types';
import { erroresContrato } from '../packages/scanner-core/src/contract/contrato';
import { aparicionesDeAncla, bandaDeLectura, cotarColumna, dentro } from './recetas/medir-anclas';
import type { Aparicion } from './recetas/medir-anclas';

/** Tolerancia del contraste DOM-vs-OCR (plan §2.7). Por encima, gana el OCR medido. */
const DELTA_DOM_MAX = 0.005;

/**
 * El `faro` de la receta es la CELDA IMPRESA medida en el DOM; `holgura` es la
 * tolerancia de corrimiento que se le añade en el sentido de lectura. Va aparte
 * porque el faro es geometría del papel (se contrasta contra el DOM) y la holgura
 * es una medición de cámara: en V1 el pliego fotografiado cayó ~0,019 más abajo que
 * la referencia, y un faro justo deja de cubrir el rótulo.
 */
const ampliarFaro = (faro: RectNorm, direccion: string, holgura: number): RectNorm => {
  if (!(holgura > 0)) return faro;
  return direccion === 'arriba'
    ? { x: faro.x, y: r5(faro.y - holgura), w: faro.w, h: r5(faro.h + holgura) }
    : { x: faro.x, y: faro.y, w: faro.w, h: r5(faro.h + holgura) };
};

/** Banda adyacente al ancla DENTRO del faro. Paridad con `bandaAdyacente` del motor
 *  (`universal-engine.ts:862`), que es privada: si el motor cambia su geometría, esto
 *  cambia con él — el `zona` que se emite en `ancla_relativa` tiene que ser la MISMA
 *  caja que el motor resolvería en `ancla_relacional`, no una aproximación. */
const bandaAdyacenteDe = (ancla: RectNorm, faro: RectNorm, direccion: string): RectNorm =>
  direccion === 'arriba'
    ? { x: faro.x, y: faro.y, w: faro.w, h: Math.max(0.004, ancla.y - faro.y) }
    : direccion === 'derecha'
      ? { x: Math.min(0.999, ancla.x + ancla.w), y: ancla.y, w: Math.max(0.004, faro.x + faro.w - (ancla.x + ancla.w)), h: ancla.h }
      : direccion === 'izquierda'
        ? { x: faro.x, y: ancla.y, w: Math.max(0.004, ancla.x - faro.x), h: ancla.h }
        : {
            x: faro.x,
            y: Math.min(0.999, ancla.y + ancla.h),
            w: faro.w,
            h: Math.max(0.004, faro.y + faro.h - (ancla.y + ancla.h)),
          };

/** GUARDA DE ECO — medida 2026-12-09 en la corrida de Verificación (A-01): con
 *  `siguiente_linea` la línea impresa de una fila fusionada puede devolverse como
 *  valor y el campo publica SU PROPIO RÓTULO como `ok` (CALLE leyó «CALLE»). El motor
 *  ya tiene `esFragmentoDeRotulo` (G-11) pero solo lo consulta cuando el campo NO
 *  declara `patron` ni `limpiar_valor` (`valor-relacional.ts:263`), así que un molde
 *  con contrato —lo que exige R9— no queda cubierto. La guarda vive DENTRO del
 *  `patron` (formato declarado, no memoria) y va sin grupos de captura para no mover
 *  los índices del anti-repetido que ya usan `calle` y `descripcion`. */
const STOP_ECO = new Set(['de','del','y','o','la','el','en','al','los','las','un','una','n','no','s','r']);
const escapa = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const vocabEco = (rotulos: string[]): string => {
  const palabras = new Set<string>();
  for (const rt of rotulos) {
    for (const w of rt.split(/\s+/)) {
      const t = w.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ.º]/g, '').replace(/[.º]+$/, '');
      if (t.length >= 3 && !STOP_ECO.has(t.toLowerCase())) palabras.add(t.toLowerCase());
    }
  }
  return [...palabras].sort((a, b) => b.length - a.length).map(escapa).join('|');
};
const aplicaGuarda = (patron: string, guard: string): string =>
  patron.startsWith('^') ? `^${guard}${patron.slice(1)}` : `${guard}(?:${patron})`;

const guardaEco = (
  patron: string | undefined,
  rotulos: string[],
): string | undefined => {
  if (!patron) return patron;
  const phrases = rotulos
    .map((r) => r.replace(/[:.;,]+$/, '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escapa);
  const vocab = vocabEco(rotulos);
  const guard =
    `(?!(?:${phrases.join('|')})[\\s.,;:]*$)` +
    (vocab ? `(?!(?:${vocab})(?:[\\s.,;:]+(?:${vocab}))*[\\s.,;:]*$)` : '');
  if (patron.includes(guard)) return patron;
  return aplicaGuarda(patron, guard);
};

/** Ajuste fino: x/y offset, w/h tamaño FINAL con 0 = hereda. Paridad con
 *  `aplicarFinura` del motor (`universal-engine.ts:951`). */
const aplicarFinuraDe = (candidato: RectNorm, zona: RectNorm): RectNorm => ({
  x: candidato.x + zona.x,
  y: candidato.y + zona.y,
  w: zona.w > 0 ? zona.w : candidato.w,
  h: zona.h > 0 ? zona.h : candidato.h,
});

/** Unión de rects normalizados. */
const unionRects = (rs: RectNorm[]): RectNorm => {
  const x0 = Math.min(...rs.map((r) => r.x));
  const y0 = Math.min(...rs.map((r) => r.y));
  const x1 = Math.max(...rs.map((r) => r.x + r.w));
  const y1 = Math.max(...rs.map((r) => r.y + r.h));
  return { x: r5(x0), y: r5(y0), w: r5(x1 - x0), h: r5(y1 - y0) };
};

const rectLinea = (l: LineaOcr, dims: { w: number; h: number }): RectNorm => ({
  x: r5(l.bbox[0] / dims.w),
  y: r5(l.bbox[1] / dims.h),
  w: r5((l.bbox[2] - l.bbox[0]) / dims.w),
  h: r5((l.bbox[3] - l.bbox[1]) / dims.h),
});

/**
 * FARO DE FILA (regla R8). El OCR de campo fusiona la fila impresa en UNA línea y
 * `lineasEnFaro` filtra por CENTRO de línea: un faro recortado a la columna no ve
 * nunca el rótulo, el ancla cae al arnés y `endurecerLecturaInferida` la pasa a
 * revisión — techo de score, no error del papel. La receta lo resuelve sin tocar el
 * motor: el faro pasa a ser la FILA (unión medida de la celda, los rótulos de la fila
 * y la línea OCR que los contiene) y la COLUMNA la fija la banda — `x` desde el propio
 * rótulo hasta el rótulo siguiente de la fila (o el borde de la celda si es la última).
 * `textoEnRect` recorta por CENTRO DE PALABRA (universal-engine.ts:1512), así que la
 * banda de columna aísla el valor aunque el OCR haya entregado la fila pegada.
 *
 * Todo medido sobre la referencia: cero coordenadas dibujadas a mano.
 */
function faroDeFila(
  fila: string[],
  anclaRect: RectNorm,
  celda: RectNorm,
  holgura: number,
  direccion: string,
  lineas: LineaOcr[],
  dims: { w: number; h: number },
  celdas: Map<string, RectNorm | undefined>,
): { faro: RectNorm; hastaX: number; hallados: { rotulo: string; x: number }[]; noHallados: string[] } {
  const hallados: { rotulo: string; rect: RectNorm; linea?: RectNorm }[] = [];
  const noHallados: string[] = [];
  for (const rotulo of fila) {
    const ap = medirRotulo(rotulo, lineas, dims, celdas.get(rotulo))[0];
    if (!ap) {
      noHallados.push(rotulo);
      continue;
    }
    hallados.push({
      rotulo,
      rect: { x: r5(ap.rect.x), y: r5(ap.rect.y), w: r5(ap.rect.w), h: r5(ap.rect.h) },
      ...(ap.linea >= 0 && lineas[ap.linea] ? { linea: rectLinea(lineas[ap.linea], dims) } : {}),
    });
  }
  const partes = [celda, ...hallados.map((h) => h.rect), ...hallados.flatMap((h) => (h.linea ? [h.linea] : []))];
  const unido = unionRects(partes);
  const faro = ampliarFaro(unido, direccion, holgura);
  // La columna cierra en el siguiente rótulo de la fila (en x); si es el último, en
  // el borde de su celda impresa — el borde de la TABLA no: la raya del cuadro vive
  // justo ahí y el OCR la devuelve como palabra «|».
  // COTA (R12): techo = borde de la celda declarada, aunque el vecino medido esté más
  // allá — ver `cotarColumna`, la regla vive ahí para ser testeable como función pura.
  const orden = [...hallados].sort((a, b) => a.rect.x - b.rect.x);
  const hastaX = cotarColumna(celda, orden.map((h) => h.rect), anclaRect.x, r5);
  return { faro, hastaX, hallados: orden.map((h) => ({ rotulo: h.rotulo, x: h.rect.x })), noHallados };
}

/**
 * Medición de un rótulo. Con `fila` la celda deja de decir dónde está el rótulo (es
 * justo lo que se quiere medir), así que el hint se apaga: `buscarAncla` penaliza la
 * posición `1/(1+3d)` y un faro ancho hundiría un match correcto por debajo del corte.
 * La celda entonces SOLO desempata entre apariciones.
 */
const medirRotulo = (
  rotulo: string,
  lineas: LineaOcr[],
  dims: { w: number; h: number },
  celda?: RectNorm,
  hint?: RectNorm,
): Aparicion[] => {
  const aps = aparicionesDeAncla(rotulo, lineas, dims, hint);
  if (!celda || aps.length < 2) return aps;
  const cx = celda.x + celda.w / 2;
  const cy = celda.y + celda.h / 2;
  const d = (a: Aparicion) => Math.hypot(a.rect.x + a.rect.w / 2 - cx, a.rect.y + a.rect.h / 2 - cy);
  const i = aps.reduce((best, a, k) => (d(a) < d(aps[best]) ? k : best), 0);
  return [aps[i], ...aps.filter((_, k) => k !== i)];
};

interface SpecCampo {
  id: string;
  etiqueta: string;
  rotulo: string;
  tipo: 'texto' | 'firma' | string;
  direccion?: 'abajo' | 'arriba' | 'derecha' | 'izquierda';
  que?: 'zona' | 'linea' | 'caja' | 'linea_del_rotulo';
  /** FASE F2d: autoriza el rescate del ancla fuera del faro EN ESTE campo (ver
   *  `RescateAnclaDeclarado`). Si el spec lo omite, se aplica `spec.rescate` cuando lo
   *  declare; `null` lo apaga para este campo aunque el formato lo traiga. Sin ninguno de
   *  los dos el campo no tiene rescate y va a revisión. */
  rescate?: { causa?: string; veredicto?: 'revision' | 'ok_si_corroborado' } | null;
  faro?: RectNorm;
  holgura?: number;
  valor_rect?: RectNorm;
  finura?: RectNorm;
  /** Rótulos IMPRESOS de la fila, en orden de lectura. Cuando el OCR de campo
   *  fusiona la fila en una sola línea, el faro por celda no la cubre (filtra por
   *  CENTRO de línea) y el ancla cae al arnés → revisión por diseño. Con `fila`,
   *  el generador ensancha el faro a la fila medida y cierra la banda de lectura en
   *  el rótulo siguiente: la columna la fija la geometría del papel, no la mano. */
  fila?: string[];
  limpiar_valor?: string;
  /** Lectura del VALOR respecto a la línea del ancla. Sin esto el motor manda el
   *  `rect` resuelto y su guard de honestidad degrada a `requiere_revision` toda
   *  fila impresa que el recorte deje incompleta (`valor_cortado`,
   *  `universal-engine.ts:2491`) — en un papel de fila fusionada (R8) eso es el
   *  100 % de los campos relacionales. Declararla desactiva el guard porque el
   *  trozo de línea que se toma pasa a ser INTENCIONAL: por eso va siempre junto
   *  a `patron` y, si la línea trae relleno, a `limpiar_valor` con grupo (R9). */
  extraccion?: { modo: 'rect' | 'linea_ancla' | 'resto_linea' | 'siguiente_linea'; radio?: number };
  orden?: 'mas_cercano' | 'indice';
  ancla_respaldo?: string;
  patron?: string;
  umbral?: number;
  min_trazos?: number;
  obligatorio?: boolean;
  destacado?: boolean;
  htr?: boolean;
  realce?: boolean;
  grupo?: string;
  nota?: string;
}

/** El DOM da dos cajas: `bloque` (el elemento) y `tinta` (Range sobre el texto). Para
 *  anclar se usa la tinta: un rótulo centrado tiene bloque ≠ tinta en x. */
interface GeomDom {
  rotulos: Record<
    string,
    { bloque?: RectNorm; tinta?: RectNorm; celda?: RectNorm; linea?: RectNorm; valor?: RectNorm; al?: string }
  >;
}

const tintaDe = (g?: GeomDom['rotulos'][string]): RectNorm | undefined => g?.tinta ?? g?.bloque;

interface Spec {
  molde: {
    nombre: string;
    documento: string;
    version?: string;
    idioma?: string;
    descripcion?: string;
    tipo?: string;
    /** Estrategia de los campos de TEXTO impreso. Por omisión `ancla_relacional`:
     *  el rótulo se busca SOLO dentro del faro, así que un corrimiento de marco
     *  mayor que el faro (~0,05 de alto en una fila) deja el rótulo fuera y el
     *  campo va a revisión. `ancla_relativa` busca el rótulo en TODA la página —
     *  el camino con el que está verificado `recibo_pago` — y usa el faro solo
     *  para medir la columna de lectura, no para acotar la búsqueda. */
    estrategia_texto?: 'ancla_relacional' | 'ancla_relativa';
  };
  referencia: { sidecar?: string; imagen?: string; ocrRef?: string; sin_punteros?: boolean };
  /** Rescate de ancla declarado para TODOS los campos relacionales del formato (la causa
   *  es una propiedad del PAPEL —el paso de línea cambia entre escaneo y foto—, no de un
   *  campo). `campo.rescate` lo anula o lo afinaba por campo. */
  rescate?: { causa?: string; veredicto?: 'revision' | 'ok_si_corroborado' };
  identificacion: { minimo: number; anclas: { texto: string; variantes?: string[] }[]; pagina?: number };
  huella?: unknown;
  herencia?: Record<string, { umbral?: number }>;
  respaldos?: unknown[];
  validaciones?: unknown[];
  campos: SpecCampo[];
  meta?: Record<string, unknown>;
}

interface Medida {
  id: string;
  rotulo: string;
  estrategia: string;
  found: boolean;
  score: number;
  rect?: RectNorm;
  /** Otras apariciones del mismo rótulo en la hoja (T3/T4): texto del vecino y score. */
  colisiones: { centro: [number, number]; score: number }[];
  deltaDom?: { x: number; y: number; w: number; h: number };
  /** Máximo |Δ| entre el faro del spec y la celda impresa medida en el DOM. */
  deltaFaro?: number;
  /** Faro que entra al molde: la celda del spec ampliada en `holgura` (o la FILA
   *  entera medida cuando el campo declara `fila`). */
  faroAplicado?: RectNorm;
  /** `true` si el faro se ensanchó a la fila (regla R8). */
  faroFila?: boolean;
  /** Borde derecho de la banda de columna (rótulo siguiente de la fila, medido). */
  hastaX?: number;
  /** Rect de LECTURA final (banda + finura) — lo que el motor va a recortar. */
  banda?: RectNorm;
  filaSinMedir?: string[];
  aviso?: string;
}

const r5 = (n: number): number => Math.round(n * 1e5) / 1e5;
const centro = (r: RectNorm): [number, number] => [r5(r.x + r.w / 2), r5(r.y + r.h / 2)];
const rectTxt = (r?: RectNorm): string =>
  r ? `${r5(r.x)},${r5(r.y)} ${r5(r.w)}×${r5(r.h)}` : '—';

function argv(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

/**
 * La medición del ancla vive en `scripts/recetas/medir-anclas.ts` (la comparte el
 * auditor): `aparicionesDeAncla` usa el puntaje real del motor y devuelve TODAS las
 * apariciones del rótulo. Con dos, el arnés no vota y hay que desambiguar por faro.
 */

const specRuta = argv('--spec');
if (!specRuta) {
  console.error('Falta --spec <receta.json>');
  process.exit(2);
}
const spec = JSON.parse(readFileSync(specRuta, 'utf8')) as Spec;
// Precedencia de la referencia: flag > env > spec (ver bloque de uso). El spec NO
// debe llevar rutas absolutas: eso es lo que rompía la reproducibilidad.
const sidecarRuta = argv('--sidecar') ?? process.env.MOLDE_REF ?? spec.referencia.sidecar;
if (!sidecarRuta) {
  console.error('Falta la hoja de referencia: pasa --sidecar <ocr.json>, define MOLDE_REF, o declara referencia.sidecar en el spec.');
  process.exit(2);
}
const sidecar = JSON.parse(readFileSync(sidecarRuta, 'utf8')) as {
  imagen: string;
  imagenHash?: string;
  motor?: string;
  dims: { w: number; h: number };
  lineas: { texto: string; bbox: [number, number, number, number]; palabras?: unknown[]; conf?: number }[];
};
// Precedencia del contraste DOM: flag > env (documentado en el bloque de uso).
const domRuta = argv('--dom') ?? process.env.MOLDE_DOM;
const dom = domRuta ? (JSON.parse(readFileSync(domRuta, 'utf8')) as GeomDom) : null;

const lineas = (sidecar.lineas || []).map(
  (l) => ({ texto: l.texto, bbox: l.bbox, conf: l.conf ?? 1, palabras: l.palabras || [] }) as LineaOcr,
);
const dims = sidecar.dims;

const medidas: Medida[] = [];
const campos: CampoUniversal[] = [];

/**
 * `rescate_ancla` (FASE F2d) desde la receta: lo declara el campo, o el formato entero
 * (`spec.rescate`) cuando la causa es del PAPEL — el paso de línea y el hueco entre bloques
 * cambian entre el escaneo plano y la foto del mismo recibo, así que la autorización no es
 * por campo. Se emite SOLO con causa escrita: el contrato la exige porque un radio ampliado
 * sin causa es exactamente cómo se cuela un falso positivo «porque sí».
 */
function rescateDe(c: SpecCampo): { causa: string; veredicto?: 'revision' | 'ok_si_corroborado' } | undefined {
  const r = c.rescate === null ? undefined : (c.rescate ?? spec.rescate);
  return r?.causa ? { causa: r.causa, ...(r.veredicto ? { veredicto: r.veredicto } : {}) } : undefined;
}

/** Celda impresa declarada por rótulo: es la PISTA POSICIONAL con la que se miden
 *  los demás rótulos de la fila (R8). No fija coordenada: solo desambúa. */
const celdas = new Map<string, RectNorm | undefined>(
  spec.campos.map((c) => [c.rotulo, c.faro ?? tintaDe(dom?.rotulos[c.rotulo])]),
);

/** Rótulos declarados del formato: la fila fusionada (R8) arrastra los VECINOS, así
 *  que la guarda de eco se construye con todos, no solo con el del campo. */
const rotulosDeFormato = spec.campos.map((c) => c.rotulo).filter(Boolean);

for (const c of spec.campos) {
  const esFirma = c.tipo === 'firma';
  const relativaTexto = !esFirma && spec.molde.estrategia_texto === 'ancla_relativa';
  const g = dom?.rotulos[c.rotulo];
  const faroCelda = c.faro ? ampliarFaro(c.faro, c.direccion ?? 'abajo', c.holgura ?? 0) : undefined;
  let faroAplicado = faroCelda;
  // Pista posicional para desempatar: la caja de TINTA del rótulo en el DOM si la
  // hay; si no, la CELDA (nunca el faro ya ensanchado a la fila: desviaría x).
  const esperado = tintaDe(g) ?? c.faro;
  const apariciones = medirRotulo(
    c.rotulo,
    lineas,
    dims,
    c.faro,
    c.fila?.length ? undefined : esperado,
  );
  const hit = apariciones[0] ?? null;
  const colisiones = apariciones.slice(1).map((p) => ({ centro: centro(p.rect), score: r5(p.score) }));

  // R8 — el campo declara `fila`: el faro pasa a ser la fila impresa MEDIDA y la
  // banda de lectura se cierra en el rótulo siguiente (columna). Cota del motor
  // intocable; esto es geometría del papel, no memoria del documento.
  let finuraAplicada: RectNorm | undefined = c.finura;
  let fila: ReturnType<typeof faroDeFila> | null = null;
  if (!esFirma && hit && c.fila?.length && c.faro) {
    fila = faroDeFila(
      c.fila, hit.rect, c.faro, c.holgura ?? 0, c.direccion ?? 'abajo', lineas, dims, celdas,
    );
    faroAplicado = fila.faro;
    const cruda = bandaDeLectura(hit.rect, fila.faro, c.direccion ?? 'abajo');
    const ancho = r5(fila.hastaX - hit.rect.x);
    if (ancho >= 0.02) {
      finuraAplicada = { x: r5(hit.rect.x - cruda.x), y: c.finura?.y ?? 0, w: ancho, h: c.finura?.h ?? 0 };
    } else {
      finuraAplicada = c.finura;
    }
  }
  const banda =
    !esFirma && hit && faroAplicado
      ? bandaDeLectura(hit.rect, faroAplicado, c.direccion ?? 'abajo', finuraAplicada ?? undefined)
      : undefined;

  const m: Medida = {
    id: c.id,
    rotulo: c.rotulo,
    estrategia: esFirma || relativaTexto ? 'ancla_relativa' : 'ancla_relacional',
    found: !!hit,
    score: hit ? r5(hit.score) : 0,
    rect: hit?.rect,
    colisiones,
    ...(faroAplicado ? { faroAplicado } : {}),
    ...(banda ? { banda } : {}),
    ...(fila ? { faroFila: true, hastaX: fila.hastaX, ...(fila.noHallados.length ? { filaSinMedir: fila.noHallados } : {}) } : {}),
  };

  const ancla: CampoUniversal['ancla'] = { texto: c.rotulo };
  if (hit) ancla.rect = { x: r5(hit.rect.x), y: r5(hit.rect.y), w: r5(hit.rect.w), h: r5(hit.rect.h) };
  else m.aviso = 'rótulo no hallado en la referencia: se emite sin rect (el motor caerá en revisión, no se inventa posición)';

  if (g && hit) {
    const d = tintaDe(g) as RectNorm;
    m.deltaDom = {
      x: r5(Math.abs(hit.rect.x - d.x)),
      y: r5(Math.abs(hit.rect.y - d.y)),
      w: r5(Math.abs(hit.rect.w - d.w)),
      h: r5(Math.abs(hit.rect.h - d.h)),
    };
    if (m.deltaDom.x > DELTA_DOM_MAX || m.deltaDom.y > DELTA_DOM_MAX) {
      m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}Δ DOM (x ${m.deltaDom.x}, y ${m.deltaDom.y}) > ${DELTA_DOM_MAX}: gana el OCR medido`;
    }
  }
  if (c.faro && g?.celda) {
    m.deltaFaro = r5(
      Math.max(
        Math.abs(c.faro.x - g.celda.x),
        Math.abs(c.faro.y - g.celda.y),
        Math.abs(c.faro.w - g.celda.w),
        Math.abs(c.faro.h - g.celda.h),
      ),
    );
    if (m.deltaFaro > DELTA_DOM_MAX) {
      m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}el faro declarado difiere de la celda impresa (${m.deltaFaro}): el spec está dibujado, no medido`;
    }
  }
  if (colisiones.length) {
    m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}${colisiones.length} aparición(es) extra del rótulo: no vota en el arnés y hay que desambiguar por faro (T3/T4)`;
  }
  if (faroAplicado && hit && !esFirma && !dentro(hit.rect, faroAplicado, 0.005)) {
    m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}el rótulo medido queda fuera del faro declarado (T5): agrandar el faro o mover la celda`;
  }
  if (fila?.noHallados.length) {
    m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}rótulo(s) de la fila no medidos (${fila.noHallados.join(', ')}): la columna cierra en el borde de la CELDA DECLARADA, no en el vecino — GUARDA, no detalle: el vecino sin medir queda dentro de la banda y su valor se mezcla con el de este campo`;
  }
  if (fila && hit && r5(fila.hastaX - hit.rect.x) < 0.02) {
    m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}banda de columna de ancho < 0,02: no se aplica la finura calculada (hereda la declarada)`;
  }
  // Que la banda asome por debajo del faro es LEGAL (R3: el faro es zona de BÚSQUEDA,
  // no de lectura). Solo importa si se sale de la hoja, donde `clampRect` la recorta.
  if (banda && (banda.x < 0 || banda.y < 0 || banda.x + banda.w > 1 || banda.y + banda.h > 1)) {
    m.aviso = `${m.aviso ? m.aviso + ' | ' : ''}la banda de lectura se sale de la hoja: el motor la recorta (clampRect), revisar la celda o la finura`;
  }
  medidas.push(m);

  const base: Partial<CampoUniversal> = {
    id: c.id,
    etiqueta: c.etiqueta,
    pagina: 1,
    tipo: c.tipo as CampoUniversal['tipo'],
    obligatorio: c.obligatorio ?? false,
    ...(c.destacado ? { destacado: true } : {}),
    ...(c.grupo ? { grupo: c.grupo } : {}),
    ...(c.patron ? { patron: guardaEco(c.patron, rotulosDeFormato) } : {}),
    ...(c.nota ? { nota: c.nota } : {}),
  };

  if (esFirma) {
    if (!c.valor_rect) throw new Error(`campo ${c.id}: un campo de firma necesita valor_rect (la caja de tinta sobre el rótulo)`);
    // `aplicarOffset` lee zona como OFFSET de x/y y TAMAÑO FINAL de w/h. El rótulo
    // va DEBAJO de la línea en este formato, así que el offset es negativo.
    const zona = hit
      ? { x: r5(c.valor_rect.x - hit.rect.x), y: r5(c.valor_rect.y - hit.rect.y), w: c.valor_rect.w, h: c.valor_rect.h }
      : c.valor_rect;
    campos.push({
      ...(base as CampoUniversal),
      estrategia: 'ancla_relativa',
      zona,
      ancla,
      ...(c.umbral !== undefined ? { umbral: c.umbral } : {}),
      ...(c.min_trazos !== undefined ? { min_trazos: c.min_trazos } : {}),
    });
    continue;
  }

  if (!c.faro) throw new Error(`campo ${c.id}: un campo de texto necesita faro (la celda impresa que fija su columna)`);
  if (relativaTexto) {
    // `ancla_relativa`: el motor resuelve la caja como OFFSET del ancla con w/h
    // finales (`universal-engine.ts:1511`). Se emite la MISMA caja que saldría por la
    // vía relacional (banda adyacente al faro + finura), re-expresada contra el ancla:
    // lo que cambia es el ALCANCE de búsqueda del rótulo —página completa, sin faro—,
    // no la geometría de lectura. Sin `rescate_ancla`: fuera del faro no hay nada que
    // rescatar y el contrato lo rechaza (`universal-types.ts:1413`).
    const caja = aplicarFinuraDe(
      bandaAdyacenteDe(hit?.rect ?? faroAplicado!, faroAplicado!, c.direccion ?? 'abajo'),
      finuraAplicada ?? { x: 0, y: 0, w: 0, h: 0 },
    );
    // Sin `hit` no hay ancla medido: el offset se expresa contra la celda declarada y
    // `ancla` sale sin `rect` (aviso T0 arriba) — el motor buscara el rótulo en vivo.
    const origen = hit?.rect ?? faroAplicado!;
    campos.push({
      ...(base as CampoUniversal),
      estrategia: 'ancla_relativa',
      zona: {
        x: r5(caja.x - origen.x),
        y: r5(caja.y - origen.y),
        w: r5(caja.w),
        h: r5(caja.h),
      },
      ...(c.limpiar_valor ? { limpiar_valor: c.limpiar_valor } : {}),
      ...(c.extraccion ? { extraccion: c.extraccion } : {}),
      ancla,
      ...(c.ancla_respaldo ? { ancla_respaldo: c.ancla_respaldo } : {}),
      ...(c.htr ? { htr: true } : {}),
      ...(c.realce ? { realce: true } : {}),
      ...(c.umbral !== undefined ? { umbral: c.umbral } : {}),
    });
    continue;
  }
  campos.push({
    ...(base as CampoUniversal),
    estrategia: 'ancla_relacional',
    zona: finuraAplicada ?? { x: 0, y: 0, w: 0, h: 0 },
    zona_busqueda: faroAplicado as RectNorm,
    ...(c.limpiar_valor ? { limpiar_valor: c.limpiar_valor } : {}),
    ...(c.extraccion ? { extraccion: c.extraccion } : {}),
    relacion: {
      direccion: c.direccion ?? 'abajo',
      que: c.que ?? 'zona',
      orden: c.orden ?? 'mas_cercano',
    },
    ancla,
    ...(rescateDe(c) ? { rescate_ancla: rescateDe(c) } : {}),
    ...(c.ancla_respaldo ? { ancla_respaldo: c.ancla_respaldo } : {}),
    ...(c.htr ? { htr: true } : {}),
    ...(c.realce ? { realce: true } : {}),
    ...(c.umbral !== undefined ? { umbral: c.umbral } : {}),
  });
}

const molde = {
  tipo: spec.molde.tipo ?? 'universal',
  version: spec.molde.version ?? '1.0.0',
  nombre: spec.molde.nombre,
  descripcion: spec.molde.descripcion ?? '',
  documento: spec.molde.documento,
  idioma: spec.molde.idioma ?? 'es',
  identificacion: {
    anclas: spec.identificacion.anclas,
    minimo: spec.identificacion.minimo,
    pagina: spec.identificacion.pagina ?? 1,
  },
  huella: spec.huella ?? { frasesClave: [], paginas: 1 },
  validaciones: spec.validaciones ?? [],
  campos,
  paginasRef: [] as unknown[],
  meta: { origen: 'operador', orden: 50, ...(spec.meta ?? {}) },
  ...(spec.herencia ? { herencia: spec.herencia } : {}),
  ...(spec.respaldos ? { respaldos: spec.respaldos } : {}),
} as unknown as MoldeUniversal;

const votosRef = votosAnclasRef(molde, 1, { lineas, dims });
// `referencia.sin_punteros` es el DEFECTO desde el juntado del 2026-12-04: un molde
// VERSIONADO no puede llevar la ruta ni el hash de la hoja de quien lo curó (no es
// geometría del formato, es procedencia de una máquina, y el nombre del archivo
// identifica el papel real del dueño). Los votos sí viajan: son rótulos declarados,
// y `admitirRotulosDeclarados` es la puerta que impide que traigan dato del papel.
// Una receta que quiera los punteros (calibración local) tiene que pedirlos
// explícitamente con `"sin_punteros": false`.
// OJO al sentido (arreglado 2026-12-09): `imagen` tiene que ser una URL que el
// navegador pueda pintar (`/api/upload/<uuid>.png` o `idb:<clave>`). El nombre
// suelto del sidecar no lo es: importado así, el editor del molde pedía
// `/comprobante-blanco-288dpi.png` → 404 y el lienzo quedaba vacío sin aviso.
const punteros = spec.referencia.sin_punteros === false
  ? {
      imagen: spec.referencia.imagen ?? sidecar.imagen,
      ...(spec.referencia.ocrRef ? { ocrRef: spec.referencia.ocrRef } : {}),
      ...(sidecar.imagenHash ? { imagenHash: sidecar.imagenHash } : {}),
    }
  : {};
(molde as any).paginasRef = [
  {
    pagina: 1,
    ...punteros,
    ...(votosRef.length ? { votosRef } : {}),
  },
];

const errores = erroresContrato(molde);
const vocab = vocabDeRotulos(molde, 1);
const queNoVotan = vocab.filter((t) => !votosRef.some((v) => v.texto === t));

// Sin `--salida` explícita el generador NO escribe: el default de antes caía en el CWD y
// dejaba un `.molde.json` suelto en la raíz del repo, sin cubrir por .gitignore (refutación
// externa 2026-12-03). Un artefacto de documento no se genera donde pueda commitearse solo.
const rutaSalida = argv('--salida');
if (!rutaSalida) {
  console.error('falta --salida <ruta>: el generador no escribe en el directorio actual. Ejemplo: --salida packages/scanner-core/src/contract/__fixtures__/<x>.molde.json');
  process.exit(2);
}
writeFileSync(rutaSalida, JSON.stringify(molde, null, 2) + '\n');

const filas = [
  `# Autoría de molde: ${spec.molde.nombre}`,
  ``,
  `- receta: \`${specRuta}\``,
  `- referencia: \`${sidecarRuta}\` · motor \`${sidecar.motor ?? '?'}\` · dims ${dims.w}×${dims.h} · hash \`${(sidecar.imagenHash ?? '?').slice(0, 12)}…\``,
  `- dom: ${dom ? `\`${domRuta}\`` : 'sin contraste DOM-vs-OCR'}`,
  `- salida: \`${rutaSalida}\` · campos ${campos.length} · votos del arnés ${votosRef.length} · erroresContrato ${errores.length}`,
  ``,
  `| campo | ancla | estrategia | score | rect medido (x,y x w×h) | faro aplicado (FILA si corresponde) | banda de lectura | Δ dom x/y · w/h | Δ faro-celda | apariciones extra |`,
  `|---|---|---|---|---|---|---|---|---|---|---|`,
  ...medidas.map(
    (m) =>
      `| ${m.id} | ${m.rotulo} | ${m.estrategia} | ${m.score} | ${rectTxt(m.rect)} | ${rectTxt(m.faroAplicado)}${
        m.faroFila ? ' · FILA→' + m.hastaX : ''
      } | ${rectTxt(m.banda)} | ${
        m.deltaDom ? `${m.deltaDom.x}/${m.deltaDom.y} · ${m.deltaDom.w}/${m.deltaDom.h}` : '—'
      } | ${m.deltaFaro ?? '—'} | ${m.colisiones.length ? m.colisiones.map((c) => `${c.centro.join(',')} (${c.score})`).join(' ') : '0'} |`,
  ),
  ``,
  `## Votos emitidos (${votosRef.length})`,
  ...votosRef.map((v) => `- \`${v.texto}\` @ ${r5(v.x)},${r5(v.y)}`),
  ``,
  `## Rótulos declarados que NO votan (${queNoVotan.length})`,
  ...(queNoVotan.length ? queNoVotan.map((t) => `- \`${t}\` (no está impreso, está duplicado o el OCR no lo lee: el arnés lo ignora y el campo depende del faro)`) : ['- ninguno']),
  ``,
  `## Avisos por campo`,
  ...(medidas.filter((m) => m.aviso).length
    ? medidas.filter((m) => m.aviso).map((m) => `- **${m.id}**: ${m.aviso}`)
    : ['- ninguno']),
  ``,
  `## Contrato`,
  ...(errores.length ? errores.map((e) => `- FALLO: ${e}`) : ['- `erroresContrato = []`']),
  ``,
];
const informe = filas.join('\n');
const rutaInforme = argv('--informe');
if (rutaInforme) writeFileSync(rutaInforme, informe);
console.log(informe);

if (errores.length) {
  console.error(`\n${errores.length} error(es) de contrato: no se aprueba la autoría.`);
  process.exit(1);
}
console.log(`molde escrito en ${rutaSalida}`);
