/**
 * puntaje-fotos.ts — runner HEADLESS del motor de campo sobre sidecars OCR.
 * =============================================================================
 * Pasa un `.molde.json` por `evaluarDocumentoUniversal` (el motor REAL de
 * `packages/scanner-core`, contrato 3.4.0) sobre sidecars OCR medidos sobre papel
 * y imprime, por foto: campos OK / revisión / vacíos, score numérico, banderas del
 * contrato y delta contra un baseline.
 *
 * NO reimplementa el scoring: el score, los estados y las banderas los devuelve el
 * motor. Lo único que este script hace por su cuenta es
 *   (a) leer el sidecar y ponerlo en el marco de píxeles que espera el motor,
 *   (b) elegir la orientación por su cuenta (`buscarAncla` +
 *       `ANCLA_SCORE_MIN`, la MISMA pareja que usa `contarAnclas`), y
 *   (c) formatear la tabla.
 *
 * Uso:
 *   bun run scripts/recetas/puntaje-fotos.ts --molde <x.molde.json> \
 *        --sidecars <dir|glob|a.json,b.json> [--baseline <archivo>]
 *        [--giro auto|0|90|180|270] [--arnes on|off] [--previews on|off]
 *        [--guia-renglon on|off] [--forma] [--no-detalle] [--json] [--ancho <n>]
 *
 * `--guia-renglon on` enciende la guía de renglón (r16) del motor
 * (`opts.guiaRenglones`) y, además, el arnés mide por su cuenta la MISMA zona de grupo
 * (`zonasDeGrupo` de `guia-renglon.ts`, K3) para distinguir «objetivo sin zona» de «no
 * era objetivo» (I5). `--forma` imprime SOLO FORMA (regla 6): por campo id, grupo,
 * fuente, estado on/off, banderas, `recorteDelta` y un booleano de cambio de valor; jamás
 * el valor leído ni el texto de la página.
 *
 * `--sidecars` también puede venir por la variable `MOLDE_LOTE` (precedencia
 * FLAG > ENV, mismo criterio que `nuevo-molde.ts`/`validar-molde.ts`): la receta
 * debe poder correrse en otra máquina sin rutas personales en ningún archivo.
 *
 * Limitación medible y declarada (no es un bug del script): el sidecar trae TEXTO y
 * cajas, no píxeles. Todo lo que en campo depende de mirar la imagen queda apagado
 * o degradado a «sin lectura», y el runner lo anuncia en la cabecera:
 *   · campos de TINTA (firma/presencia/checkbox): ratio 0 ⇒ nunca `ok`.
 *   · `ocrTextoUnico` (evidencia de recortes de manuscrito/firma): devuelve ''.
 *   · orientación: el motor no la sondea (se retiró 2026-12-09), la elige este
 *     script por `--giro`. Con `--giro auto` los números son OPTIMISTAS frente a
 *     una foto al revés en campo — ahí el humano gira la foto.
 * Para comparar contra un baseline de campo hay que usar el MISMO molde y saber que
 * los campos de tinta cuentan como no-leídos en las dos mitades de la comparación.
 *
 * Cero dependencias nuevas, cero imagen dentro del repo (las rutas entran por
 * argumento; nada se persiste — regla 6 del criterio).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import {
  ANCLA_SCORE_MIN,
  buscarAncla,
  evaluarDocumentoUniversal,
  resolverRectCampo,
  vocabDeRotulos,
} from '../../packages/scanner-core/molde/universal-engine';
import { guiaRenglon, zonasDeGrupo } from '../../packages/scanner-core/molde/guia-renglon';
import { nuncaOk } from '../../packages/scanner-core/molde/veredicto-campo';
import { configurarProveedorOcr } from '../../packages/scanner-core/molde/ocr-tipos';
import type { LineaOcr } from '../../packages/scanner-core/molde/ocr-tipos';
import { comoCanvas, lienzo, montarDomFalso } from '../../packages/scanner-core/molde/canvas-falso';
import { plegarDiacriticos } from '../../packages/scanner-core/molde/texto';
import { erroresContrato, esMoldeUniversal } from '../../packages/scanner-core/src/contract/contrato';
import type {
  CampoUniversal,
  MoldeUniversal,
  RectNorm,
  ResultadoUniversal,
} from '../../packages/scanner-core/molde/universal-types';

// ──────────────────────────── sidecar de campo ────────────────────────────

type Caja = [number, number, number, number];

export interface PalabraSidecar {
  texto: string;
  conf?: number;
  bbox: Caja;
}

export interface LineaSidecar {
  texto: string;
  conf?: number;
  bbox: Caja;
  palabras?: PalabraSidecar[];
}

export interface Sidecar {
  version?: number;
  imagen?: string;
  motor?: string;
  idioma?: string;
  conf?: number | null;
  dims: { w: number; h: number };
  lineas: LineaSidecar[];
}

// ─────────────────────────────── CLI ───────────────────────────────

interface Opciones {
  molde: string;
  sidecars: string;
  baseline?: string;
  giro: 'auto' | 0 | 90 | 180 | 270;
  arnes: boolean;
  previews: boolean;
  /** r16: `--guia-renglon on` pasa `opts.guiaRenglones` al motor (default off = baseline). */
  guiaRenglon: boolean;
  /** r16 (I5): salida SOLO FORMA con el diff on/off por campo (sin valores, regla 6). */
  forma: boolean;
  detalle: boolean;
  json: boolean;
  ancho: number;
}

function leerArgs(argv: string[]): Opciones {
  const banderas = new Map<string, string>();
  const pos: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const sin = a.slice(2);
      if (sin.includes('=')) {
        const [k, v] = sin.split(/=(.*)/s);
        banderas.set(k, v);
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        banderas.set(sin, argv[++i]);
      } else banderas.set(sin, 'si');
    } else pos.push(a);
  }
  const exigir = (k: string): string => {
    const v = banderas.get(k) ?? pos.shift() ?? (k === 'sidecars' ? process.env.MOLDE_LOTE : undefined);
    if (!v) throw new Error(`falta --${k} (o MOLDE_LOTE para los sidecars; posiciones libres agotadas: ${pos.join(' ') || 'ninguna'})`);
    return v;
  };
  const onOff = (k: string, porDefecto: boolean): boolean => {
    const v = banderas.get(k);
    if (v === undefined) return porDefecto;
    return !['off', 'no', 'false', '0'].includes(String(v).toLowerCase());
  };
  const giroTxt = String(banderas.get('giro') ?? 'auto').toLowerCase();
  const giro = (giroTxt === 'auto' ? 'auto' : Number(giroTxt)) as Opciones['giro'];
  if (giro !== 'auto' && ![0, 90, 180, 270].includes(giro as number)) {
    throw new Error(`--giro debe ser auto, 0, 90, 180 o 270 (llegó "${giroTxt}")`);
  }
  return {
    molde: exigir('molde'),
    sidecars: exigir('sidecars'),
    baseline: banderas.get('baseline'),
    giro,
    arnes: onOff('arnes', true),
    previews: onOff('previews', false),
    guiaRenglon: onOff('guia-renglon', false),
    forma: banderas.has('forma'),
    detalle: !banderas.has('no-detalle'),
    json: banderas.has('json'),
    ancho: Number(banderas.get('ancho') ?? 26),
  };
}

/** `--sidecars` acepta: un archivo, una lista separada por coma, un directorio o un
 *  glob sobre el nombre de archivo (p. ej. «ref-campo-« + estrellita + «.json», o
 *  doble estrellita para bajar por los subdirectorios). */
export function resolverSidecars(ruta: string): string[] {
  const expandir = (p: string): string[] => {
    if (!p.includes('*')) {
      const absoluto = resolve(p);
      let st;
      try {
        st = statSync(absoluto);
      } catch {
        throw new Error(`no existe el sidecar: ${p}`);
      }
      if (st.isDirectory()) {
        return readdirSync(absoluto)
          .filter((f) => f.toLowerCase().endsWith('.json'))
          .map((f) => join(absoluto, f))
          .sort();
      }
      return [absoluto];
    }
    // glob simple sobre el directorio raíz de `p` (recursivo con `**`)
    const recursivo = p.includes('**');
    const corte = recursivo ? p.indexOf('**') : p.lastIndexOf('/');
    const raiz = p.slice(0, Math.max(0, corte)).replace(/[\\/]+$/, '') || '.';
    const nombre = (recursivo ? p.slice(corte + 2) : p.slice(corte + 1))
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    const re = new RegExp(`^${nombre}$`, 'i');
    const base = resolve(raiz);
    const pila: string[] = [base];
    const encontrados: string[] = [];
    while (pila.length) {
      const dir = pila.pop() as string;
      let entradas: string[] = [];
      try {
        entradas = readdirSync(dir);
      } catch {
        continue;
      }
      for (const e of entradas) {
        const full = join(dir, e);
        let esDir = false;
        try {
          esDir = statSync(full).isDirectory();
        } catch {
          esDir = false;
        }
        if (esDir) {
          if (recursivo) pila.push(full);
          continue;
        }
        if (re.test(e)) encontrados.push(full);
      }
    }
    if (!encontrados.length) throw new Error(`el glob no casó con nada: ${p}`);
    return encontrados;
  };

  const salidas: string[] = [];
  for (const trozo of ruta.split(',')) {
    if (!trozo.trim()) continue;
    salidas.push(...expandir(trozo.trim()));
  }
  if (!salidas.length) throw new Error(`--sidecars no resolvió ningún archivo: ${ruta}`);
  return [...new Set(salidas)];
}

/** Baseline: JSON map {nombre: score}, JSON array [{imagen|archivo|nombre, score}],
 *  o texto con líneas `nombre = 41.7`. */
function leerBaseline(ruta?: string): Map<string, number> {
  const salida = new Map<string, number>();
  if (!ruta) return salida;
  const crudo = readFileSync(resolve(ruta), 'utf8').trim();
  const meter = (k: unknown, v: unknown): void => {
    const kk = String(k).trim();
    const nn = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
    if (kk && Number.isFinite(nn)) salida.set(kk, nn);
  };
  if (crudo.startsWith('{') || crudo.startsWith('[')) {
    const o = JSON.parse(crudo);
    if (Array.isArray(o)) {
      for (const fila of o) {
        const k = fila?.imagen ?? fila?.archivo ?? fila?.nombre ?? fila?.id;
        meter(k, fila?.score ?? fila?.puntaje);
      }
    } else for (const [k, v] of Object.entries(o)) meter(k, v);
  } else {
    for (const linea of crudo.split(/\r?\n/)) {
      const m = linea.match(/^\s*([^=|]+?)\s*[=|:]\s*([0-9.,]+)\s*(?:%.*)?$/);
      if (m) meter(m[1], m[2]);
    }
  }
  return salida;
}

/** El sidecar trae `imagen` (el nombre del papel) y el archivo puede llamarse otro.
 *  Se busca por: clave exacta → sin extensión → sufijo numérico-grupo del baseline. */
function buscarBaseline(nombre: string, archivo: string, base: Map<string, number>): number | null {
  const claves = [nombre, nombre.replace(/\.[a-z0-9]+$/i, ''), basename(archivo), basename(archivo).replace(/\.[a-z0-9]+$/i, '')];
  for (const k of claves) {
    if (base.has(k)) return base.get(k) as number;
    for (const [bk, bv] of base) if (bk.toLowerCase() === k.toLowerCase()) return bv;
  }
  // «A-01» ↔ «comprobante-a-impreso-firmas-vacias-01.jpg»
  for (const [bk, bv] of base) {
    const m = bk.match(/^([a-z])[-_ ]?0*(\d+)$/i);
    if (!m) continue;
    const grupo = m[1].toLowerCase();
    const idx = m[2];
    const destino = (nombre || archivo).toLowerCase();
    if (new RegExp(`-${grupo}[-_].*?0*${idx}(?:\\.|-|_|$)`).test(destino)) return bv;
  }
  return null;
}

// ─────────────────────── geometría del sidecar ───────────────────────

/** Giro de cajas siguiendo la convención de `rotarCanvas90` (horario): `90` toma
 *  dst(x,y)=src(y, h-1-x), `270` toma dst(x,y)=src(w-1-y, x). Es el MISMO giro que
 *  la receta aplica a la foto, así el número de `--giro` describe el cuadro. */
function girarCaja(caja: Caja, w: number, h: number, g: number): Caja {
  const [x0, y0, x1, y1] = caja;
  if (g === 90) return [h - y1, x0, h - y0, x1];
  if (g === 180) return [w - x1, h - y1, w - x0, h - y0];
  if (g === 270) return [y0, w - x1, y1, w - x0];
  return [x0, y0, x1, y1];
}

interface LineaLista extends LineaOcr {
  conf: number;
}

function girarSidecar(s: Sidecar, g: number): { lineas: LineaLista[]; dims: { w: number; h: number } } {
  const { w, h } = s.dims;
  const dims = g === 90 || g === 270 ? { w: h, h: w } : { w, h };
  const lineas = s.lineas.map((l) => ({
    texto: l.texto,
    conf: l.conf ?? 1,
    bbox: girarCaja(l.bbox, w, h, g),
    palabras: (l.palabras ?? []).map((p) => ({
      texto: p.texto,
      conf: p.conf ?? 1,
      bbox: girarCaja(p.bbox, w, h, g),
    })),
  })) as LineaLista[];
  return { lineas, dims };
}

/** Espejo de `contarAnclas` del motor (privado en universal-engine.ts:4826): la MISMA
 *  `buscarAncla` y el MISMO corte `ANCLA_SCORE_MIN`. Cuenta las dos variantes porque
 *  significan cosas distintas y la tabla tiene que poder decir DÓNDE se perdió:
 *   · `texto` = sin `rectEsperado` (igual que el sondeo de campo, `conRect=false`):
 *     el rótulo está en el papel. Es INVARIANTE al giro — girar la caja no cambia el
 *     texto—, así que solo sirve para saber si el vocabulario aparece.
 *   · `rect` = con `rectEsperado = ancla.rect` del molde: el rótulo está ADEMÁS donde
 *     el molde lo declara. Es lo que discrimina la orientación y lo que delata un
 *     Marco-Mal: si `texto` > 0 y `rect` = 0, el sidecar viene en el marco de la foto
 *     cruda y la penalización de posición (`1/(1+3d)`, Matiz 1 de Fase 2.6) hunde
 *     todas las anclas por debajo de 0,72 → el campo cae al arnés y a revisión. */
function contarAnclas(
  lineas: LineaOcr[],
  molde: MoldeUniversal,
  w: number,
  h: number,
): { texto: number; rect: number; declaradas: number } {
  const conAnclas = (molde.campos ?? []).filter(
    (c) => (c.estrategia === 'ancla_relativa' || c.estrategia === 'ancla_relacional') && c.ancla?.texto,
  );
  const objetivo = conAnclas;
  let texto = 0;
  let rect = 0;
  if (objetivo.length) {
    for (const c of objetivo) {
      if ((buscarAncla(c.ancla!.texto, lineas, w, h)?.score ?? 0) >= ANCLA_SCORE_MIN) texto++;
      const conRect = buscarAncla(c.ancla!.texto, lineas, w, h, c.ancla!.rect);
      if (conRect && conRect.score >= ANCLA_SCORE_MIN) rect++;
    }
    return { texto, rect, declaradas: objetivo.length };
  }
  // Molde sin anclas (zona_fija pura): el disparador del sondeo es el vocabulario,
  // tal como hace el motor.
  const vocab = vocabDeRotulos(molde, 1);
  for (const t of vocab) if ((buscarAncla(t, lineas, w, h)?.score ?? 0) >= ANCLA_SCORE_MIN) texto++;
  return { texto, rect: texto, declaradas: vocab.length };
}

const mediana = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const v = [...xs].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
};

/** DESVÍO DE MARCO (diagnóstico, nunca veredicto): con las anclas que SÍ se leyeron
 *  por texto, cuánto se corrió y cuánto se escaló el pliego respecto al marco de la
 *  referencia donde se autors el molde. Es la cifra que responde «¿por qué `con-rect`
 *  es 0 si el papel está completo?»: si |dy| o la escala se salen, el sidecar viene en
 *  el marco de la FOTO y no en el de la página normalizada que ve el motor, y ningún
 *  faro va a casar. Mismo medido que `escalaDeEncuadre` del motor: cociente
 *  rótulo-declarado / rótulo-medido, mediana, sin inventar nada. */
function desvioMarco(
  molde: MoldeUniversal,
  lineas: LineaOcr[],
  w: number,
  h: number,
): { n: number; dx: number; dy: number; ex: number; ey: number } {
  const dx: number[] = [];
  const dy: number[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  for (const c of molde.campos ?? []) {
    const ref = c.ancla?.rect;
    if (!ref || !c.ancla?.texto || ref.w <= 0 || ref.h <= 0) continue;
    const hit = buscarAncla(c.ancla.texto, lineas, w, h);
    if (!hit || hit.score < ANCLA_SCORE_MIN) continue;
    const m = hit.rect;
    if (m.w <= 0 || m.h <= 0) continue;
    dx.push(m.x + m.w / 2 - (ref.x + ref.w / 2));
    dy.push(m.y + m.h / 2 - (ref.y + ref.h / 2));
    xs.push(ref.w / m.w);
    ys.push(ref.h / m.h);
  }
  return { n: dx.length, dx: mediana(dx), dy: mediana(dy), ex: mediana(xs), ey: mediana(ys) };
}

// ─────────────────────────── corrida por foto ───────────────────────────

interface FilaFoto {
  archivo: string;
  imagen: string;
  motor: string;
  confPagina: number | null;
  giro: number;
  girosProbados: number[];
  porGiro: Record<number, { texto: number; rect: number }>;
  anclas: { texto: number; rect: number; declaradas: number };
  marco: { n: number; dx: number; dy: number; ex: number; ey: number };
  score: number;
  total: number;
  ok: number;
  revision: number;
  vacios: number;
  firmaPendiente: number;
  requiereRevision: boolean;
  obligatoriosFaltantes: string[];
  motivo?: unknown;
  banderas: Record<string, number>;
  /** Valores que son trozo de un rótulo declarado: dato inventado, no lectura. */
  trampas: string[];
  campos: Array<{
    id: string;
    etiqueta: string;
    tipo: string;
    estado: string;
    fuente: string | null;
    rect: { x: number; y: number; w: number; h: number } | null;
    ancla_rect: { x: number; y: number; w: number; h: number } | null;
    conf: number | null;
    banderas: string[];
    valor: string | null;
  }>;
  delta: number | null;
  baseline: number | null;
}

/** Banderas del contrato que el plan pide mirar explícitamente, más `fuente:arnes`. */
const BANDERAS_CLAVE = [
  'ancla_fuera_de_zona',
  'ancla_rescatada_fuera_de_faro',
  'rescate_sin_corroborar',
  'rescate_banda_fuera_de_fila',
  'relacion_sin_candidato',
  'relacion_ambigua',
  'valor_limpiado',
  'arnes',
  'ancla_no_encontrada',
  'ocr_vacio',
  'zona_vacia',
  'lectura_degenerada',
  'conf_baja',
  'fallback_no_verificado',
  'ancla_rescate_anti_tachon',
  'lectura_inferida_patron',
  'segundo_pase_banda',
];

/** Todos los textos que el propio molde declara como IMPRESOS: si el valor leído
 *  es un trozo de uno de ellos, no es un dato (R11 — medido: `calle` = `“DATOS`). */
/**
 * Comparador de la casa, MEMOIZADO. `esFragmentoDeRotulo` (motor) exige que ni el
 * valor ni la línea tengan minúsculas — nacido para «RECIBO DE PAGO», un rótulo
 * TODO EN MAYÚSCULAS. Medido 2026-12-03: con esa restricción es CIEGO a
 * «Descripción:», y el molde publicado devolvía `articulo = "Descripción:"` en `ok`
 * sin que el detector se enterara. Aquí se compara normalizado (sin acentos, sin
 * mayúsculas, palabras completas), que es lo que hace `normTxt` del matcher.
 */
const normCache = new Map<string, string>();
function normVal(s: string): string {
  const visto = normCache.get(s);
  if (visto !== undefined) return visto;
  const n = plegarDiacriticos(s)
    .toLowerCase()
    .replace(/[^a-z0-9ñ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  normCache.set(s, n);
  return n;
}

export function rotulosDeclarados(molde: MoldeUniversal): string[] {
  const out = new Set<string>();
  const sube = (t: unknown): void => {
    if (typeof t === 'string' && t.trim().length >= 2) out.add(t.trim());
  };
  for (const c of molde.campos ?? []) {
    sube(c.etiqueta);
    sube((c as { ancla?: { texto?: string } }).ancla?.texto);
    sube((c as { ancla_respaldo?: string }).ancla_respaldo);
  }
  for (const f of (molde.huella as { frasesClave?: string[] })?.frasesClave ?? []) sube(f);
  for (const a of (molde.identificacion as { anclas?: Array<{ texto: string; variantes?: string[] }> })?.anclas ?? []) {
    sube(a.texto);
    for (const v of a.variantes ?? []) sube(v);
  }
  return [...out];
}

/** Etiquetas del propio campo: si el valor termina en SU rótulo no es «banda pasada»,
 *  es el papel que repite la palabra (medido en `calle`: «Calle 12 A 34-56»). */
function propiosDe(molde: MoldeUniversal, id: string): string[] {
  const c = (molde.campos ?? []).find((x) => x.id === id) as
    | { etiqueta?: string; ancla?: { texto?: string }; ancla_respaldo?: string }
    | undefined;
  return [c?.etiqueta, c?.ancla?.texto, c?.ancla_respaldo].filter(
    (x): x is string => typeof x === 'string' && x.trim().length > 0,
  );
}

/**
 * `ok` cuyo valor ES un rótulo declarado (o termina en uno) ⇒ trampa R11: la banda
 * Leyó la línea impresa vecina y el motor la afirm como dato. Dos formas:
 *  1. el valor completo es trozo de un rótulo → dato inventado con pinta de etiqueta
 *     (medido: `calle = "“DATOS"` con h 0,03 · `articulo = "Descripción:"`);
 *  2. el valor TERMINA en el rótulo de OTRO campo → la banda se pasó de línea y
 *     devolvió dato + etiqueta pegadas (medido: `articulo = "… X-320 Descripción:"`).
 * Compara normalizado y sin mayúsculas porque eso es lo que hace `normTxt` del
 * matcher: `esFragmentoDeRotulo` (motor) exige línea y valor SIN minúsculas — nació
 * para «RECIBO DE PAGO»— y por eso es ciego a «Descripción:» y al falso negativo
 * que produjo sobre el molde publicado.
 */
export type CampoTrampa = { id: string; estado: string; valor: string | null; propios?: string[] };
const normRotCache = new WeakMap<string[], Array<{ r: string; n: string }>>();
function normRotulos(rotulos: string[]): Array<{ r: string; n: string }> {
  const visto = normRotCache.get(rotulos);
  if (visto) return visto;
  const lista = rotulos.map((r) => ({ r, n: normVal(r) })).filter((x) => x.n.length >= 3);
  normRotCache.set(rotulos, lista);
  return lista;
}
/**
 * ¿El texto leído es en realidad un rótulo del formato? Devuelve el porqué o `''`.
 * `propios` = etiquetas del propio campo: que el valor empiece con SU palabra es el
 * papel repetido (medido en `calle`: «Calle 12 A 34-56»), no una banda pasada.
 */
export function valorEsRotulo(valor: string, rotulos: string[], propios: string[] = []): string {
  // El OCR pega comillas y signos al primer token («“DATOS»): se comparan las dos formas.
  const formas = [...new Set([valor, valor.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim()].map(normVal))]
    .filter((n) => n.length >= 3);
  if (!formas.length) return '';
  const N = normVal(valor);
  const norm = normRotulos(rotulos);
  const propiosN = new Set(propios.map(normVal));
  for (const { r, n: K } of norm) {
    if (!formas.some((n) => ` ${K} `.includes(` ${n} `))) continue;
    // Exención JUSTA por igualdad, no por pertenencia: un campo de identidad puede
    // tener su propio rótulo como valor (medido 2026-12-04: `titulo` = «RECIBO DE
    // PAGO» saltaba en las 4 hojas con los dos moldes, falso positivo que hacía la
    // trampa inservible para ese campo). Un FRAGMENTO de su propio rótulo sigue
    // siendo trampa — «Calle 12 A 34-56» vs «“DATOS» se distinguen por eso.
    if (K === N && propiosN.has(K)) continue;
    return `es trozo del rótulo ${JSON.stringify(r)}`;
  }
  for (const { r, n: K } of norm) {
    if (K.length >= 4 && !propiosN.has(K) && ` ${N} `.endsWith(` ${K} `)) {
      return `termina en el rótulo ${JSON.stringify(r)} (banda pasada)`;
    }
  }
  return '';
}

export function detectarTrampas(rotulos: string[], campos: CampoTrampa[]): string[] {
  const falsos: string[] = [];
  for (const c of campos) {
    if (c.estado !== 'ok' || !c.valor) continue;
    const why = valorEsRotulo(c.valor, rotulos, c.propios ?? []);
    if (why) falsos.push(`${c.id} = ${JSON.stringify(c.valor)} ${why}`);
  }
  return falsos;
}

/** Una corrida completa del motor sobre UN sidecar, con o sin la guía de renglón. Se
 *  separa de `evaluarFoto` para que el modo `--forma` pueda correr el MISMO sidecar dos
 *  veces (off y on) y comparar por campo sin inventar un segundo motor (K3). */
interface Corrida {
  sidecar: Sidecar;
  lineas: LineaOcr[];
  dims: { w: number; h: number };
  canvas: HTMLCanvasElement;
  giro: number;
  girosProbados: number[];
  porGiro: Record<number, { texto: number; rect: number }>;
  anclas: { texto: number; rect: number; declaradas: number };
  res: ResultadoUniversal;
}

async function correrMotor(
  ruta: string,
  molde: MoldeUniversal,
  op: Opciones,
  conGuia: boolean,
): Promise<Corrida> {
  const s = JSON.parse(readFileSync(ruta, 'utf8')) as Sidecar;
  if (!s.dims || !s.lineas) throw new Error(`${ruta}: sidecar sin {dims,lineas}`);
  const candidatos: number[] = op.giro === 'auto' ? [0, 90, 180, 270] : [op.giro];
  let mejor = candidatos[0];
  let mejorClave = [-1, -1];
  let declaradas = 0;
  const porGiro: Record<number, { texto: number; rect: number }> = {};
  for (const g of candidatos) {
    const r = girarSidecar(s, g);
    const c = contarAnclas(r.lineas, molde, r.dims.w, r.dims.h);
    declaradas = c.declaradas;
    porGiro[g] = { texto: c.texto, rect: c.rect };
    // Se elige por `rect` (las anclas caen donde el molde las declara) y se desempata
    // por `texto`. Con `auto` y sidecars en marco de foto cruda los cuatro giros dan
    // el mismo `texto`: el que gana es 0° porque va primero en la lista.
    const clave = [c.rect, c.texto];
    if (clave[0] > mejorClave[0] || (clave[0] === mejorClave[0] && clave[1] > mejorClave[1])) {
      mejorClave = clave;
      mejor = g;
    }
  }
  const { lineas, dims } = girarSidecar(s, mejor);
  const canvas = comoCanvas(lienzo(dims.w, dims.h, 255));
  // Proveedor: sin píxeles no hay re-lectura posible. `ocrLines` devuelve el MISMO
  // mapa global (única fuente del texto impreso); `ocrTextoUnico` entrega vacío ⇒
  // ninguna evidencia de recorte se cuela como lectura (regla 7 del criterio).
  configurarProveedorOcr({
    ocrLines: async () => ({ lines: lineas as unknown as LineaOcr[], conf: s.conf ?? null }),
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
  const res: ResultadoUniversal = await evaluarDocumentoUniversal([canvas], molde, s.imagen ?? basename(ruta), undefined, 0, {
    lineas: lineas as unknown as LineaOcr[],
    // `ocrConf` del motor es `number | undefined` (universal-engine.ts:4300) y se
    // consume con `?? null` (:4405): pasar `undefined` en vez de `null` es el MISMO
    // comportamiento; `null` aquí era un error de tipos, no de diseño.
    ocrConf: s.conf ?? undefined,
    previews: op.previews,
    arnes: op.arnes,
    // r16 (D5): opt-in de la guía de renglón. `false` = salida byte-idéntica al baseline.
    guiaRenglones: conGuia,
  });
  return {
    sidecar: s,
    lineas: lineas as unknown as LineaOcr[],
    dims,
    canvas,
    giro: mejor,
    girosProbados: candidatos,
    porGiro,
    anclas: { texto: porGiro[mejor].texto, rect: porGiro[mejor].rect, declaradas },
    res,
  };
}

async function evaluarFoto(
  ruta: string,
  molde: MoldeUniversal,
  op: Opciones,
  base: Map<string, number>,
): Promise<FilaFoto> {
  const corrida = await correrMotor(ruta, molde, op, op.guiaRenglon);
  const { sidecar: s, lineas, dims, res, giro: mejor, girosProbados: candidatos, porGiro, anclas } = corrida;

  const campos = res.paginas.flatMap((p) => p.campos);
  const banderas: Record<string, number> = {};
  const anotar = (b: string): void => {
    banderas[b] = (banderas[b] ?? 0) + 1;
  };
  for (const c of campos) {
    for (const b of c.banderas ?? []) anotar(b);
    if (c.fuente === 'arnes') anotar('arnes');
    if (c.fuente) anotar(`fuente:${c.fuente}`);
  }
  const total = res.total;
  const porEstado = (e: string): number => campos.filter((c) => c.estado === e).length;
  const b = buscarBaseline(s.imagen ?? '', basename(ruta), base);
  return {
    archivo: basename(ruta),
    imagen: s.imagen ?? basename(ruta),
    motor: s.motor ?? '?',
    confPagina: s.conf ?? null,
    giro: mejor,
    girosProbados: candidatos,
    porGiro,
    anclas,
    marco: desvioMarco(molde, lineas as unknown as LineaOcr[], dims.w, dims.h),
    score: res.score,
    total,
    ok: porEstado('ok'),
    revision: porEstado('requiere_revision'),
    vacios: porEstado('no_encontrado'),
    firmaPendiente: porEstado('firma_pendiente'),
    requiereRevision: res.requiere_revision,
    obligatoriosFaltantes: res.obligatorios_faltantes ?? [],
    motivo: res.motivo,
    banderas,
    campos: campos.map((c) => ({
      id: c.id,
      etiqueta: c.etiqueta,
      tipo: c.tipo,
      estado: c.estado,
      fuente: c.fuente ?? null,
      // Geometría resuelta: sin `rect`/`ancla_rect` el JSON no permitía comprobar
      // que dos campos con el MISMO rótulo impreso («Firma» izquierda y derecha)
      // anclaron en ocurrencias distintas.
      rect: c.rect ?? null,
      ancla_rect: c.ancla_rect ?? null,
      conf: c.conf,
      banderas: c.banderas ?? [],
      valor:
        c.valor === null || c.valor === undefined
          ? null
          : typeof c.valor === 'string'
            ? c.valor.replace(/\s+/g, ' ').trim().slice(0, 70)
            : String(c.valor),
    })),
    trampas: detectarTrampas(
      rotulosDeclarados(molde),
      campos.map((c) => ({
        id: c.id,
        estado: c.estado,
        valor: typeof c.valor === 'string' ? c.valor.replace(/\s+/g, ' ').trim() : null,
        propios: propiosDe(molde, c.id),
      })),
    ),
    baseline: b,
    delta: b === null ? null : Math.round((res.score - b) * 10) / 10,
  };
}

// ─────────────────── forma on/off por campo (r16, I5) ───────────────────
// Regla 6: nada de valores ni texto leído en la salida. El valor solo se usa EN MEMORIA
// para responder «¿cambió la lectura?» con un booleano; nunca se serializa.

interface FormaCampo {
  id: string;
  grupo: string | null;
  fuente: string | null;
  /** Estado con la guía (ON). */
  estado: string;
  /** Estado del MISMO campo en la corrida off del mismo sidecar. */
  estado_off: string | null;
  banderas: string[];
  /** |Δy| que aplicó la guía (`recorteDelta` del motor), o null si no movió. */
  recorteDelta: number | null;
  cambio_valor_vs_off: boolean;
  objetivo: boolean;
  /** I5: objetivo con `grupo` pero sin entrada en el `Map` de `zonasDeGrupo`. */
  sin_zona: boolean;
  /** Estado que devolvió `guiaRenglon` para ESTE campo (medición del arnés, no bandera:
   *  `incoherente`/`sin_renglon` no dejan rastro en las banderas del motor). */
  guia: 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon' | null;
}

interface FormaFoto {
  imagen: string;
  archivo: string;
  giro: number;
  guia_renglon: boolean;
  grupos: Array<{ grupo: string; tiene_zona: boolean; zona: RectNorm | null }>;
  objetivos: number;
  estados_guia: { guiado: number; confirmado: number; incoherente: number; sin_renglon: number };
  sin_zona: number;
  campos: FormaCampo[];
}

/** Zona del grupo por página con la MISMA función pura del motor (K3). El wrapper es
 *  `resolverRectCampo` con el contexto de ESTA corrida: mismas líneas OCR, mismas dims,
 *  mismo canvas en blanco y mismo vocabulario que recibió el motor. */
function zonasDeLaCorrida(molde: MoldeUniversal, c: Corrida, pagina: number): Map<string, RectNorm> {
  const camposPagina = molde.campos.filter((x) => (x.pagina ?? 1) === pagina);
  const rotulos = vocabDeRotulos(molde, pagina);
  const wrapper = (campo: CampoUniversal) => {
    const r = resolverRectCampo(campo, c.lineas, c.dims.w, c.dims.h, c.canvas, rotulos);
    return r ? { rect: r.rect, fuente: r.fuente, ancla_encontrada: r.ancla_encontrada } : null;
  };
  return zonasDeGrupo(camposPagina, wrapper);
}

/** Sello SOLO forma de un valor: booleano de igualdad sin exportar el texto. */
function selloDeValor(v: unknown): string {
  if (v === null || v === undefined) return '\u0000null';
  if (typeof v === 'string') return `s:${v.replace(/\s+/g, ' ').trim()}`;
  return `v:${String(v)}`;
}

async function evaluarFotoForma(ruta: string, molde: MoldeUniversal, op: Opciones): Promise<FormaFoto> {
  const off = await correrMotor(ruta, molde, op, false);
  const on = op.guiaRenglon ? await correrMotor(ruta, molde, op, true) : off;
  const camposOn = on.res.paginas.flatMap((p) => p.campos);
  const camposOff = off.res.paginas.flatMap((p) => p.campos);
  const offPorId = new Map(camposOff.map((c) => [c.id, c]));

  // Zona por página, cacheada y pedida con la MISMA `zonasDeGrupo` del motor (K3).
  const zonasCache = new Map<number, Map<string, RectNorm>>();
  const zonaDe = (pagina: number): Map<string, RectNorm> => {
    let z = zonasCache.get(pagina);
    if (!z) {
      z = op.guiaRenglon ? zonasDeLaCorrida(molde, on, pagina) : new Map();
      zonasCache.set(pagina, z);
    }
    return z;
  };

  const grupos = new Map<string, { grupo: string; tiene_zona: boolean; zona: RectNorm | null }>();
  const estados = { guiado: 0, confirmado: 0, incoherente: 0, sin_renglon: 0 };
  let objetivos = 0;
  let sinZona = 0;

  const campos: FormaCampo[] = camposOn.map((f) => {
    const def = molde.campos.find((x) => x.id === f.id);
    const grupo = def?.grupo ?? null;
    const offF = offPorId.get(f.id) ?? null;
    // El objetivo de la guía se decide con el MISMO criterio del motor: campo de texto
    // impreso con `grupo`, sin `htr`, cuya resolución propia cae a plantilla
    // (`fuente === 'referencia'`). Se mide con el resolver de la corrida, NO con la
    // fila final: respaldos y proyecciones cambian `fuente` después de la guía.
    const pagina = def?.pagina ?? 1;
    const rotulos = vocabDeRotulos(molde, pagina);
    const rr = def ? resolverRectCampo(def, on.lineas, on.dims.w, on.dims.h, on.canvas, rotulos) : null;
    const objetivo = !!grupo && def?.tipo === 'texto' && !def?.htr && rr?.fuente === 'referencia';
    const zona = objetivo ? zonaDe(pagina).get(grupo as string) ?? null : null;
    let guia: FormaCampo['guia'] = null;
    if (objetivo) {
      objetivos++;
      const g = grupos.get(grupo as string);
      if (!g) grupos.set(grupo as string, { grupo: grupo as string, tiene_zona: !!zona, zona });
      if (!zona) sinZona++;
      else if (rr) {
        // Entradas idénticas al bloque del motor (misma caja resuelta, mismas líneas):
        // el estado re-medido es el que aplicó la corrida ON y cuenta también
        // `incoherente`/`sin_renglon`, que no dejan bandera.
        guia = guiaRenglon({
          lineas: on.lineas,
          zona,
          dims: { w: on.dims.w, h: on.dims.h },
          rect: rr.rect,
        }).estado;
        estados[guia]++;
      }
    }
    return {
      id: f.id,
      grupo,
      fuente: f.fuente ?? null,
      estado: f.estado,
      estado_off: offF?.estado ?? null,
      banderas: f.banderas ?? [],
      recorteDelta: typeof f.recorteDelta === 'number' ? f.recorteDelta : null,
      cambio_valor_vs_off: selloDeValor(f.valor) !== selloDeValor(offF?.valor),
      objetivo,
      sin_zona: objetivo && !zona,
      guia,
    };
  });

  return {
    imagen: on.sidecar.imagen ?? basename(ruta),
    archivo: basename(ruta),
    giro: on.giro,
    guia_renglon: op.guiaRenglon,
    grupos: [...grupos.values()],
    objetivos,
    estados_guia: estados,
    sin_zona: sinZona,
    campos,
  };
}

// ───────────────────────────── salida ─────────────────────────────

const f1 = (n: number | null): string => (n === null || n === undefined || Number.isNaN(n) ? '—' : n.toFixed(1));
const conSigno = (n: number | null): string => (n === null ? '  —  ' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`);

/** Alias legible para la tabla: `comprobante-a-impreso-firmas-vacias-01.jpg` → `A-01`. Toma la
 *  letra-suelta del nombre y el número final; si no hay letra suelta, deja el recorte. El nombre
 *  completo sigue en el bloque de detalle y en `--json`. */
function alias(imagen: string): string {
  const sinExt = imagen.replace(/\.[a-z0-9]+$/i, '');
  const letras = sinExt.split(/[-_ ]+/).filter((t) => /^[a-z]$/i.test(t));
  const num = sinExt.match(/(\d{1,2})$/);
  return letras.length && num ? `${letras[0].toUpperCase()}-${num[1]}` : sinExt.slice(0, 12);
}

function tabla(filas: FilaFoto[], op: Opciones): string {
  const cab = ['foto', 'giro', 'OK', 'rev', 'vac', 'pend', 'anclas t/r', 'score', 'base', 'Δ', 'banderas del contrato'];
  const anchos = [op.ancho, 4, 3, 3, 3, 4, 11, 6, 6, 6, 0];
  const lineas: string[] = [];
  const fila = (celdas: (string | number)[]): string =>
    celdas
      .map((c, i) => {
        const t = String(c);
        return i === celdas.length - 1 ? t : t.padEnd(anchos[i] ?? 0).slice(0, anchos[i] || t.length);
      })
      .join(' ');
  lineas.push(fila(cab));
  lineas.push('─'.repeat(Math.max(64, anchos.slice(0, -1).reduce((a, b) => a + b + 1, 0))));
  for (const f of filas) {
    const band = BANDERAS_CLAVE.filter((b) => f.banderas[b])
      .map((b) => `${b}×${f.banderas[b]}`)
      .join(' · ');
    lineas.push(
      fila([
        `${alias(f.imagen)} ${f.imagen.slice(0, Math.max(0, anchos[0] - 6))}`.trim(),
        `${f.giro}°`,
        f.ok,
        f.revision,
        f.vacios,
        f.firmaPendiente,
        `${f.anclas.texto}/${f.anclas.rect}`,
        f1(f.score),
        f1(f.baseline),
        conSigno(f.delta),
        band || '—',
      ]),
    );
  }
  return lineas.join('\n');
}

/** Fila de diagnóstico de marco para el detalle (se imprime tal cual, sin interpretar). */
function marcoTexto(f: FilaFoto): string {
  const m = f.marco;
  if (!m.n) return `   marco: sin anclas leídas por texto — nada contra lo que se compare`;
  const f3n = (x: number): string => (Number.isFinite(x) ? x.toFixed(3) : '—');
  // Corte pragmático: la banda de `escalaDeEncuadre` del motor es [0,5, 1,8]; fuera de
  // ella la escala ya no es «la hoja ocupa otra fracción», es otro marco.
  const escalaFuera = Number.isFinite(m.ey) && (m.ey > 1.8 || m.ey < 0.55);
  const corridoFuera = Number.isFinite(m.dy) && Math.abs(m.dy) > 0.05;
  const veredicto = escalaFuera ? 'MARCO-ESCALADO (no es el marco del motor)' : corridoFuera ? 'MARCO-CORRIDO' : 'coherente';
  return (
    `   marco (medido sobre ${m.n} anclas): corrimiento dx ${f3n(m.dx)} dy ${f3n(m.dy)} · ` +
    `escala hoja→marco ex ${f3n(m.ex)} ey ${f3n(m.ey)} → ${veredicto}`
  );
}

function detalle(filas: FilaFoto[]): string {
  const bloques: string[] = [];
  for (const f of filas) {
    const marcas = { ok: '✓', requiere_revision: '~', no_encontrado: '·', firma_pendiente: '!' } as Record<string, string>;
    const campo = (c: FilaFoto['campos'][number]): string => {
      const bs = [...(c.banderas ?? [])];
      if (c.fuente) bs.push(`fuente:${c.fuente}`);
      return [
        `  ${marcas[c.estado] ?? '?'} ${c.id.padEnd(20)} ${c.estado.padEnd(18)} conf ${c.conf === null ? '—' : c.conf.toFixed(2)}  ${bs.length ? bs.join(',') : '—'}`,
        `      valor: ${c.valor === null ? '∅' : JSON.stringify(c.valor)}`,
      ].join('\n');
    };
    const orden = [...f.campos].sort((a, b) => {
      const peso = (x: string): number => (x === 'ok' ? 0 : x === 'requiere_revision' ? 1 : x === 'firma_pendiente' ? 2 : 3);
      return peso(a.estado) - peso(b.estado) || a.id.localeCompare(b.id);
    });
    const faltan = f.obligatoriosFaltantes.length ? `\n  obligatorios faltantes: ${f.obligatoriosFaltantes.join(' | ')}` : '';
    const trampas = f.trampas.length ? `\n  ⚠ TRAMPA (valor que es rótulo declarado): ${f.trampas.join(' · ')}` : '';
    bloques.push(
      [
        `── ${f.imagen} · ${f.giro}° · score ${f1(f.score)} (Δ ${conSigno(f.delta)}) · anclas texto ${f.anclas.texto}/${f.anclas.declaradas} · con-rect ${f.anclas.rect}/${f.anclas.declaradas} · por giro ${Object.entries(f.porGiro).map(([g, n]) => `${g}° ${n.texto}/${n.rect}`).join(', ')}
${marcoTexto(f)}`,

        `   motor ${f.motor} · conf página ${f.confPagina === null ? '—' : f.confPagina.toFixed(2)} · veredicto ${f.requiereRevision ? 'REVISIÓN' : 'OK'}`,
        orden.map(campo).join('\n'),
        faltan,
        trampas,
      ].join('\n'),
    );
  }
  return bloques.join('\n');
}

// ───────────────────────────── principal ─────────────────────────────

async function main(): Promise<void> {
  const op = leerArgs(process.argv.slice(2));
  const moldeCrudo = JSON.parse(readFileSync(resolve(op.molde), 'utf8'));
  const molde: MoldeUniversal = moldeCrudo.molde ?? moldeCrudo;
  if (!esMoldeUniversal(molde)) {
    const errs = erroresContrato(molde as unknown as MoldeUniversal);
    throw new Error(`el archivo no pasa el contrato (${errs.length} errores):\n  ${errs.slice(0, 12).join('\n  ')}`);
  }
  const base = leerBaseline(op.baseline);
  const rutas = resolverSidecars(op.sidecars).sort((a, b) => basename(a).localeCompare(basename(b)));
  montarDomFalso();
  const promedio = (xs: number[]): number => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : NaN);

  // r16 (paso 5): medición on/off SOLO FORMA por campo (regla 6 — sin valor ni texto).
  // La corrida off de cada sidecar es la que compara `cambio_valor_vs_off`; con la guía
  // apagada el «on» ES el «off» y todos los booleanos salen en falso por construcción.
  if (op.forma) {
    const fotos: FormaFoto[] = [];
    for (const r of rutas) {
      try {
        fotos.push(await evaluarFotoForma(r, molde, op));
      } catch (e) {
        console.error(`✗ ${basename(r)}: ${(e as Error).message}`);
      }
    }
    const campos = fotos.flatMap((f) => f.campos);
    const objetivos = campos.filter((c) => c.objetivo);
    const deltaY = objetivos
      .map((c) => c.recorteDelta)
      .filter((d): d is number => typeof d === 'number');
    const cambio = campos.filter((c) => c.estado !== c.estado_off);
    const resumen = {
      n: fotos.length,
      objetivos: objetivos.length,
      objetivos_sin_zona: objetivos.filter((c) => c.sin_zona).length,
      guiado: fotos.reduce((s, f) => s + f.estados_guia.guiado, 0),
      confirmado: fotos.reduce((s, f) => s + f.estados_guia.confirmado, 0),
      incoherente: fotos.reduce((s, f) => s + f.estados_guia.incoherente, 0),
      sin_renglon: fotos.reduce((s, f) => s + f.estados_guia.sin_renglon, 0),
      delta_y: deltaY.map((d) => Math.round(d * 10000) / 10000),
      cambios_estado: cambio.length,
      revision_a_ok: campos.filter((c) => c.estado_off === 'requiere_revision' && c.estado === 'ok').length,
      no_encontrado_a_revision: campos.filter((c) => c.estado_off === 'no_encontrado' && c.estado === 'requiere_revision').length,
      revisiones_nuevas: campos.filter((c) => c.estado === 'requiere_revision' && c.estado_off !== 'requiere_revision').length,
      cambios_valor: campos.filter((c) => c.cambio_valor_vs_off).length,
      falsos_ok: fotos
        .flatMap((f) => f.campos)
        .filter((c) => c.estado === 'ok' && nuncaOk({ estado: c.estado, banderas: c.banderas })).length,
      // I4: `confirmado` no mueve ni cambia lectura/estado — solo deja procedencia.
      confirmado_solo_procedencia: campos.filter(
        (c) =>
          c.banderas.includes('recorte_confirmado_por_renglon') &&
          c.estado === c.estado_off &&
          !c.cambio_valor_vs_off,
      ).length,
      guiado_sin_cambio_estado: objetivos.filter(
        (c) => c.banderas.includes('recorte_guiado_por_renglon') && c.estado === c.estado_off,
      ).length,
    };
    console.log(
      JSON.stringify(
        {
          arnes: 'puntaje-fotos',
          molde: basename(op.molde),
          molde_version: molde.version,
          guia_renglon: op.guiaRenglon,
          // M1: cota honesta del banco — N sidecars de los 9 del corpus externo.
          cota: `${fotos.length} sidecars de los 9 del banco`,
          fotos,
          resumen,
        },
        null,
        1,
      ),
    );
    return;
  }

  const filas: FilaFoto[] = [];
  for (const r of rutas) {
    try {
      filas.push(await evaluarFoto(r, molde, op, base));
    } catch (e) {
      console.error(`✗ ${basename(r)}: ${(e as Error).message}`);
    }
  }
  const conBaseline = filas.filter((f) => f.baseline !== null);

  if (op.json) {
    console.log(
      JSON.stringify(
        {
          molde: basename(op.molde),
          molde_version: molde.version,
          campos_molde: (molde.campos ?? []).length,
          fotos: filas,
          resumen: {
            n: filas.length,
            score_promedio: promedio(filas.map((f) => f.score)),
            delta_promedio: conBaseline.length ? promedio(conBaseline.map((f) => f.delta as number)) : null,
          },
        },
        null,
        1,
      ),
    );
    return;
  }

  console.log(
    [
      `molde ${basename(op.molde)} v${molde.version} · ${(molde.campos ?? []).length} campos · arnés ${op.arnes ? 'ON' : 'OFF'} · giro ${op.giro}`,
      `sin píxeles: TINTA nunca ok · relecturas de recorte desactivadas · sondeo interno off (orienta este runner)`,
      `sidecars: ${filas.length} foto(s)`,
    ].join('\n'),
  );
  console.log('');
  console.log(tabla(filas, op));
  if (conBaseline.length) {
    console.log('');
    console.log(
      `promedio todo ${f1(promedio(filas.map((f) => f.score)))} (${filas.length} fotos) · promedio con baseline ${f1(
        promedio(conBaseline.map((f) => f.score)),
      )} vs ${f1(promedio(conBaseline.map((f) => f.baseline as number)))} · Δ ${conSigno(
        promedio(conBaseline.map((f) => f.delta as number)),
      )} (solo las ${conBaseline.length} que tienen baseline; las demás salen «—» porque no se inventa)`,
    );
  }
  const conTrampa = filas.filter((f) => f.trampas.length);
  if (conTrampa.length) {
    console.log('');
    console.log(
      `⚠ TRAMPA R11 en ${conTrampa.length}/${filas.length} hoja(s) — un campo en «ok» devuelve trozo de un rótulo declarado (banda que alcanza la línea impresa de abajo):`,
    );
    for (const f of conTrampa) for (const t of f.trampas) console.log(`   ${alias(f.imagen)} · ${t}`);
  } else {
    console.log('');
    console.log('✓ sin trampas R11: ningún campo en «ok» devuelve un fragmento de rótulo declarado');
  }
  if (op.detalle) {
    console.log('');
    console.log(detalle(filas));
  }
}

if (import.meta.main) await main();
