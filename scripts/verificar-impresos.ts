// Plan §O fase 6 — verificación del corpus impreso REAL (fuera del repo).
//
// Corre el mismo criterio que Tamiz sobre las 9 fotos reales (5 recibo +
// 4 comprobante) SIN copiar ninguna imagen al repo y SIN navegador:
//   1. reduce la foto al lado mayor @1600 (decisión §N.7) — nunca inventa
//      píxeles (sin upscale);
//   2. la endereza probando 90°/270°/180° (la captura del operador va girada:
//      el warp de la app es quien la rectifica en producción);
//   3. OCR Tesseract 4.0.0_fast (spa, PSM 3) con bloques → LineaOcr[];
//   4. identifica el papel con `molde.identificacion` (≥2 anclas EXCLUSIVAS,
//      sin memorizar zonas) y exige que el OTRO molde no se identifique;
//   5. resuelve cada campo con el MISMO código del producto
//      (`resolverRectCampo` + `valorRelacionalDe`), mide tinta con el MISMO
//      binarizador (`binarizeNoLines`/`inkRatio`) y aplica respaldos y
//      validaciones del molde;
//   6. emite veredicto y auto-guardado con las funciones reales
//      (`veredictoDeResumen`, `decidirAutoGuardado`).
//
// NO es la app. Divergencias medidas en el mismo molde y la misma foto
// (recibo de chat v4 · recibo-a-impreso-firmas-vacias-02.jpg): arnés 7/8
// campos ok, app 3/8. Faltan aquí los mecanismos de recuperación de la app:
//   · PSM 3 y, si las anclas exclusivas no salen, un segundo pase en PSM 6
//     (el equivalente global de la banda fina de la app) — con esto el corpus
//     pasó de 7/9 a 9/9 identificaciones;
//   · sin OCR por recorte de campo (`realce`, `whitelist`);
//   · sin el warp/enderezado de píxeles de la app (aquí solo se gira 90/180/270),
//     que es lo que deja los conteos de campos por debajo de la app: las cajas
//     del molde sin rectificar no cuadran y el ancla se pierde.
// Sus números sirven para comparar moldes entre sí y para ver qué anclas nunca
// aparecen; para aprobar un molde, la última palabra es la app en el dispositivo.
//
// Salida: tabla agregada por imagen (sin texto personal salvo `--texto`, que
// es solo para depuración local). Exit ≠ 0 si algún papel no se identifica,
// pierde la exclusividad, sale RECHAZADO o produce un `ok` falso.
//
// Uso:
//   bun scripts/verificar-impresos.ts --corpus "C:\ruta\externa\3-DOCUMENTOS-IMPRESOS"
//        [--salida <informe.md>] [--json <resultado.json>] [--texto]
//   Molde arbitrario sobre un solo directorio de fotos reales (p. ej. el que
//   devolvió un chat de IA):
//   bun scripts/verificar-impresos.ts --imagenes "<dir con .jpg o .png>" \
//        --molde "<ruta del .molde.json>" [--control "<otro molde>"] [--sin-control] \
//        [--salida <md>] [--json <json>] [--texto]
//   r16 (guía de renglón, apagada por defecto):
//        [--guia-renglon on|off] [--forma <forma.json>]
//   `--guia-renglon on` enciende la guía (zona de grupo con `zonasDeGrupo`, la MISMA
//   función del motor) y no puede promover `ok`: la geometría guía la caja, no el dato.
//   `--forma` escribe el diff on/off SOLO FORMA (estados, banderas y `recorteDelta`;
//   jamás valores leídos) y corre la variante off sobre las MISMAS líneas OCR.

import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  esMoldeUniversal,
  erroresMolde,
  type CampoUniversal,
  type HerenciaMolde,
  type MoldeUniversal,
  type RectNorm,
  type ResultadoCampoUniversal,
  type ResultadoValidacion,
} from '@molde-suite/scanner-core/molde/universal-types';
import type { LineaOcr, PalabraOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { lineasDesdeBlocksTesseract } from '@molde-suite/scanner-core/molde/ocr-mapeo';
import {
  evaluarIdentificacion,
  type HitIdentificacionMolde,
} from '@molde-suite/scanner-core/molde/identificacion-molde';
import {
  esFragmentoDeRotulo,
  lineaDelAncla,
  valorRelacionalDe,
} from '@molde-suite/scanner-core/molde/valor-relacional';
import { nuncaOk, sinConfianza, validacionBloquea } from '@molde-suite/scanner-core/molde/veredicto-campo';
import { binarizeNoLines, fraccionNegro, inkRatio, otsuThreshold, PISO_NO_PAPEL } from '@molde-suite/scanner-core/molde/imageproc';
import { aplicarRespaldos } from '@molde-suite/scanner-core/molde/respaldos';
import { metricasFirmaDesdeGrises } from '@molde-suite/scanner-core/molde/marca';
import {
  dictaminarCampo,
  celdasVecinas,
  lineasCortadasEnRect,
  endurecerFallbackNoVerificado,
  evaluarValidaciones,
  limpiarValor,
  patronEfectivo,
  rectTintaEfectivo,
  resolverRectCampo,
  umbralTinta,
  vocabDeRotulos,
  type RectResuelto,
} from '@molde-suite/scanner-core/molde/universal-engine';
// r16 (K3): la MISMA `zonasDeGrupo` del motor y de `puntaje-fotos.ts`. El paquete no
// exporta `./molde/guia-renglon` en su mapa (no se toca el paquete por un arnés):
// import relativo, como ya hace este archivo con la política de Tamiz.
import { guiaRenglon, zonasDeGrupo } from '../packages/scanner-core/molde/guia-renglon';
import type { ResumenMoldeActa, ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';

import { veredictoDeResumen, type VeredictoMolde } from '../apps/tamiz/src/lib/documento/molde/enrutamiento';
import {
  decidirAutoGuardado,
  procedeArchivadoAutomatico,
  type DecisionAutoGuardado,
} from '../apps/tamiz/src/lib/documento/politica/auto-guardado';
import { clasificarDesenlace } from '../apps/tamiz/src/lib/documento/molde/desenlaces';
// H3: el mapeo tipo → archivo de molde canónico vive en el puente de la empresa. Usar
// aquí el nombre a mano dejaba el corpus contra `comprobante_entrega.molde.json` (1.3.1),
// que no declara `identificacion`, y el gate salía rojo por un molde que ya no es control.
import { MOLDE_POR_TIPO } from './empresa/molde.ts';

const MOLDE_COMPROBANTE = MOLDE_POR_TIPO.comprobante_entrega.archivo;

/** El control por defecto de `--imagenes` es el molde del OTRO tipo (H3): si el
 *  `--molde` es el comprobante, el control era el MISMO archivo (1997: `MOLDE_COMPROBANTE`
 *  fijo) y la «exclusividad» comparaba el molde contra sí mismo — `otroHits` = `hits`,
 *  `exclusivo=false` en toda orientación, el corte temprano jamás dispara y el plan B
 *  por confianza de página elegía el giro (medido 2026-12-07: GEN-CMP-A-08 a 90°, 0/12).
 *  El molde de control es el del otro tipo declarado en `MOLDE_POR_TIPO`; si `--molde`
 *  no es ninguno de los dos, queda el comprobante (comportamiento histórico). */
function otroMoldePorDefecto(rutaMolde: string): string {
  const nombre = path.basename(rutaMolde);
  const tipos = Object.values(MOLDE_POR_TIPO);
  const propio = tipos.find((t) => t.archivo === nombre);
  if (!propio) return MOLDE_COMPROBANTE;
  const otro = tipos.find((t) => t !== propio);
  return otro ? otro.archivo : MOLDE_COMPROBANTE;
}

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');

const LADO_PEDIDO = Number(arg('--lado'));
const LADO_OCR = Number.isFinite(LADO_PEDIDO) && LADO_PEDIDO > 0 ? LADO_PEDIDO : 1600; // §N.7; `--lado 1000` replica el canvas actual de la app
const PSM = '3';
/** 0° PRIMERO, y el corte temprano exige texto legible, no solo anclas. Medido 2026-12-04
 *  sobre el banco generado (24 hojas verticales, papel a pié): con `[90,270,0,180]` y el
 *  corte por `hits ≥ 3`, el arnés se quedaba en una orientación GIRADA — las anclas son
 *  rótulos preimpuestos y sobreviven al giro, los VALORES no — y el cotejo salía `0/12 ok`
 *  sobre hojas perfectamente impresas (la misma hoja, devuelta a pié, dio `4 ok` a 91-97 %).
 *  Probar 0° antes no le quita nada al papel apaisado: si a 0° no identifica, se sigue
 *  girando; lo que cambia es que la primera orientación que cruza el umbral de anclas ya no
 *  puede sentenciar sin confianza. */
const ORIENTACIONES: Grados[] = [0, 90, 270, 180];
/** Corte del giro, no del dictamen: producción dictamina con `CONF_MIN = 0,5`
 *  (`packages/scanner-core/molde/veredicto-campo.ts:31`); este 0,7 es la barra de LEGIBILIDAD de
 *  página del arnés (igual a `ARNES_TEXTO_CONF_MIN`) y decide cuándo dejar de girar, nada más. */
const CONF_MIN_OK = 0.7;

type Grados = 0 | 90 | 180 | 270;

/** Cuándo se puede DEJAR DE girar: identificación exclusiva, ≥2… ≥3 anclas y texto
 *  legible. La confianza es obligatoria precisamente porque el umbral de anclas no
 *  distingue el papel a pié del girado — con solo anclas, la primera orientación que
 *  cruzaba `hits ≥ 3` sentenciaba y las 24 hojas del banco generado salieron `0/12 ok`. */
export function bastaParaCortar(
  c: { hits: number; conf: number | null; exclusivo: boolean },
  confMin = CONF_MIN_OK,
): boolean {
  return c.exclusivo && c.hits >= 3 && (c.conf ?? 0) >= confMin;
}

interface Sen {
  i: number;
  hits: number;
  conf: number | null;
  exclusivo: boolean;
  /** Si esa orientación encontró el molde (aunque no fuera exclusiva). */
  reconocido: boolean;
}

/** Plan B, cuando NINGUNA orientación pasa el corte: primero la que reconoce el formulario, y entre
 *  iguales la más LEGIBLE. Por anclas solas, una 90° girada le ganaba a una 0° sí legible (las anclas
 *  son rótulos preimpuestos y sobreviven al giro); por confianza sola se pierde una hoja que sí
 *  reconoce el molde por 0,03 de confianza de página (medido en el corpus real: 21/21 → 20/21).
 *  `conf = null` (regla N-9: Tesseract no reportó confianza) vale 0, nunca 0,5 inventado. */
export function ganaLectura(
  a: { hits: number; conf: number | null; reconocido?: boolean },
  b: { hits: number; conf: number | null; reconocido?: boolean },
): boolean {
  if (!!a.reconocido !== !!b.reconocido) return !!a.reconocido;
  const [ca, cb] = [a.conf ?? 0, b.conf ?? 0];
  if (ca !== cb) return ca > cb;
  return a.hits > b.hits;
}

/** Decide con las orientaciones MEDIDAS hasta ahora, en orden de prueba. `corta` = hay candidato
 *  que basta y no hace falta seguir girando; si no, se elige el plan B pero se sigue probando. */
export function decidirOrientacion(vistas: Sen[], confMin = CONF_MIN_OK): { i: number; corta: boolean } {
  const k = vistas.findIndex((c) => bastaParaCortar(c, confMin));
  if (k >= 0) return { i: vistas[k].i, corta: true };
  let mejor = 0;
  for (let k = 1; k < vistas.length; k += 1) if (ganaLectura(vistas[k], vistas[mejor])) mejor = k;
  return { i: vistas[mejor].i, corta: false };
}

interface RGBA {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

interface OcrPagina {
  lineas: LineaOcr[];
  conf: number | null;
  ms: number;
}

interface SalidaImagen {
  /** Etiqueta corta y legible de la hoja (columna «papel» de la tabla). */
  carpeta: string;
  /** Ruta del directorio relativa al corpus (`01-RECIBO-DE-PAGO/escaneado`), o los dos
   *  últimos tramos cuando se pasó `--imagenes`. `scripts/empresa/verificar.ts` casa la
   *  corrida con la verdad de terreno por `carpetaRel/archivo`: con la etiqueta corta
   *  sola, dos hojas llamadas `pag-01` de papeles distintos son inseparables. */
  carpetaRel: string;
  archivo: string;
  orientacion: Grados | null;
  orientacionesProbadas: Grados[];
  ocrMs: number;
  confOcr: number | null;
  lineas: number;
  identificado: string | null;
  hit: HitIdentificacionMolde | null;
  otro: HitIdentificacionMolde | null;
  filas: ResultadoCampoUniversal[];
  validaciones: ResultadoValidacion[];
  veredicto: VeredictoMolde | null;
  autoGuardado: DecisionAutoGuardado | null;
  archivable: boolean;
  desenlace: ReturnType<typeof clasificarDesenlace>;
  falsosOk: FalsoOk[];
  /** Medición de la Fase A (rama de limpieza): `ok` que la regla 2 del paquete ya
   *  prohíbe pero que el criterio histórico de arriba no contaba. Informa, no falla. */
  okConBanderaNoLectura: string[];
  okSinConfianza: string[];
  fallos: string[];
  /** SONDA de calibración de tinta (#20): por cada campo `firma`, dónde cayó su caja y
   *  qué fondo tenía. Solo números — ningún píxel sale hacia el informe (regla V6). */
  firmas?: SondaFirma[];
  /** r16: diff on/off SOLO FORMA de la guía de renglón (`--forma`). Nunca lleva valores. */
  forma?: FormaImagen;
  error?: string;
}

interface SondaFirma {
  id: string;
  estado: ResultadoCampoUniversal['estado'];
  banderas: string[];
  ratio: number | null;
  umbral: number;
  rect: RectNorm | null;
  /** De dónde salió el rect: `ancla` (se leyó el rótulo) o una posición adivinada. */
  fuente: string | null;
  /** Luminancia mediana del rect: el fondo sobre el que se midió la tinta. */
  fondo: number | null;
  /** Percentil 90 de la hoja: el papel de ESA foto. */
  papel: number | null;
  /** Caja del papel medida en la hoja (rejilla luminosa). */
  papel_caja: RectNorm | null;
  /** Fracción del rect que cae FUERA de esa caja (0 = todo sobre papel). */
  fuera: number | null;
  /** _bbox del rótulo que ancló la caja (null = el rect es una posición adivinada). */
  ancla: RectNorm | null;
  /** Tinta de la banda QUE QUEDA al descontar el rótulo (`rectTintaEfectivo` del motor).
   *  Es la medida que debería decidir: `ratio` cuenta la palabra impresa como rúbrica. */
  ratio_sin_rotulo: number | null;
  /** TRAZOS medidos con la función del motor (`metricasFirmaDesdeGrises`) sobre ESA
   *  misma banda: es lo que casa con `min_trazos` del molde. Null = zona sin medir. */
  trazos: number | null;
  banda: RectNorm | null;
  /** FRACCIÓN DE NEGRO CRUDO de la banda (piso 128, `fraccionNegro` del motor): sobre
   *  papel con rúbrica es la cobertura del trazo (≈0,03–0,15); sobre escritorio o sombra
   *  es el fondo entero (≈0,5–1,0). Es el número que dice si la caja está sobre papel. */
  negro: number | null;
}

// ─── dependencias del arnés privado (nunca del bundle de la app) ────────────

function depsArnes(): {
  jpeg: { decode: (b: Buffer, o?: Record<string, unknown>) => RGBA };
  // `sync.write` es ESTÁTICO de PNG (pngjs.PNG.sync.write, ~línea 241), no miembro
  // del objeto construido: declararlo al revés era el error de tipos.
  png: {
    PNG: {
      new (o: { width: number; height: number }): { data: Buffer };
      sync: { write: (p: unknown) => Buffer; read: (b: Buffer) => PNGLeido };
    };
  };
  createWorker: (lang: string, oem: number, opts: Record<string, unknown>) => Promise<WorkerTess>;
} {
  const req = createRequire(path.join(RAIZ, 'scripts', 'entrega', 'bench-ocr', 'package.json'));
  const jpeg = req('jpeg-js');
  const pngjs = req('pngjs');
  const tess = req('tesseract.js');
  return { jpeg, png: pngjs, createWorker: tess.createWorker };
}

interface PNGLeido {
  width: number;
  height: number;
  data: Buffer | Uint8ClampedArray;
}

interface WorkerTess {
  setParameters: (p: Record<string, string>) => Promise<unknown>;
  recognize: (
    img: Uint8Array,
    o?: Record<string, unknown>,
    out?: Record<string, unknown>,
  ) => Promise<{ data: unknown }>;
  terminate: () => Promise<unknown>;
}

// ─── imagen pura (sin canvas) ───────────────────────────────────────────────

function decodificar(ruta: string, deps: ReturnType<typeof depsArnes>): RGBA {
  // La hoja ESCANEADA del corpus es .png y la fotografiada es .jpg: el arnés no
  // puede medir un formato y descartar el otro, o el contraste impreso vs escaneado
  // queda imposible. pngjs entrega RGBA directo, igual que jpeg-js.
  if (/\.png$/i.test(ruta)) {
    const d = deps.png.PNG.sync.read(fs.readFileSync(ruta));
    return { w: d.width, h: d.height, data: new Uint8ClampedArray(d.data as ArrayLike<number>) };
  }
  const d = deps.jpeg.decode(fs.readFileSync(ruta), { useTArray: true, maxMemoryUsageInMB: 2048 }) as unknown as {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  };
  return { w: d.width, h: d.height, data: d.data };
}

/** Downsample por promedio de área — determinista y sin librerías gráficas. */
function escalarLadoMayor(img: RGBA, lado: number): RGBA {
  const mayor = Math.max(img.w, img.h);
  if (mayor <= lado) return img;
  const k = lado / mayor;
  const dw = Math.max(1, Math.round(img.w * k));
  const dh = Math.max(1, Math.round(img.h * k));
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy0 = Math.floor((y * img.h) / dh);
    const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * img.h) / dh));
    for (let x = 0; x < dw; x++) {
      const sx0 = Math.floor((x * img.w) / dw);
      const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * img.w) / dw));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const p = (sy * img.w + sx) * 4;
          r += img.data[p];
          g += img.data[p + 1];
          b += img.data[p + 2];
          n++;
        }
      }
      const q = (y * dw + x) * 4;
      out[q] = r / n;
      out[q + 1] = g / n;
      out[q + 2] = b / n;
      out[q + 3] = 255;
    }
  }
  return { w: dw, h: dh, data: out };
}

function rotar(img: RGBA, grados: Grados): RGBA {
  if (grados === 0) return img;
  const dw = grados === 180 ? img.w : img.h;
  const dh = grados === 180 ? img.h : img.w;
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      let nx: number;
      let ny: number;
      if (grados === 90) {
        nx = img.h - 1 - y;
        ny = x;
      } else if (grados === 270) {
        nx = y;
        ny = img.w - 1 - x;
      } else {
        nx = img.w - 1 - x;
        ny = img.h - 1 - y;
      }
      const p = (y * img.w + x) * 4;
      const q = (ny * dw + nx) * 4;
      out[q] = img.data[p];
      out[q + 1] = img.data[p + 1];
      out[q + 2] = img.data[p + 2];
      out[q + 3] = 255;
    }
  }
  return { w: dw, h: dh, data: out };
}

function aPng(img: RGBA, pngjs: ReturnType<typeof depsArnes>['png']): Buffer {
  const p = new pngjs.PNG({ width: img.w, height: img.h });
  p.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
  return pngjs.PNG.sync.write(p);
}

function grisEnZona(img: RGBA, r: RectNorm): { g: Uint8Array; w: number; h: number } | null {
  const x0 = Math.max(0, Math.floor(r.x * img.w));
  const y0 = Math.max(0, Math.floor(r.y * img.h));
  const x1 = Math.min(img.w, Math.ceil((r.x + r.w) * img.w));
  const y1 = Math.min(img.h, Math.ceil((r.y + r.h) * img.h));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 3 || h < 3) return null;
  const g = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = ((y0 + y) * img.w + x0 + x) * 4;
      g[y * w + x] = (0.299 * img.data[p] + 0.587 * img.data[p + 1] + 0.114 * img.data[p + 2]) | 0;
    }
  }
  return { g, w, h };
}

/** Mismo camino que `medirTinta` del motor: recorte → binarizar sin líneas → ratio. */
function tintaEnZona(img: RGBA, r: RectNorm): number | null {
  const z = grisEnZona(img, r);
  if (!z) return null;
  const bin = binarizeNoLines(z.g, z.w, z.h, 0.083);
  return inkRatio(bin, [0, 0, z.w, z.h], { fraccion_ancho: 0.5, grosor_max: 6 });
}

/** Corte «el fondo de esta caja no es papel»: `PISO_NO_PAPEL`, declarado en el motor
 *  (`imageproc`, junto a `fraccionNegro`) y medido sobre las 13 cajas de firma del corpus
 *  (0,000–0,081 en foto y 0,007–0,041 en escaneado, frente a 0,553–1,000 sobre sombra). El
 *  arnés importa el MISMO número que ejecuta el producto: si el motor lo mueve, el gate se
 *  re-mide solo. Es un corte ABSOLUTO de negro (píxeles < 128), no un umbral de tinta: el
 *  binarizador adaptativo llama «trazo» a todo lo oscuro cuando media caja es sombra. */

/** Luminancia MEDIANA del rect (0–255): el FONDO sobre el que se midió la tinta. */
function medianaEnZona(img: RGBA, r: RectNorm): number | null {
  const z = grisEnZona(img, r);
  if (!z) return null;
  const v = Array.from(z.g).sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)] ?? null;
}

/** Luminancia del PAPEL de la hoja (percentil 90, muestreado con paso): la referencia
 *  contra la que «fondo oscuro» significa «esto no es papel». */
function luzPapel(img: RGBA, paso = 4): number | null {
  const vs: number[] = [];
  for (let i = 0; i < img.data.length; i += 4 * paso) {
    vs.push((0.299 * img.data[i]! + 0.587 * img.data[i + 1]! + 0.114 * img.data[i + 2]!) | 0);
  }
  if (!vs.length) return null;
  vs.sort((a, b) => a - b);
  return vs[Math.floor(vs.length * 0.9)] ?? null;
}

/** Caja del PAPEL (región luminosa mayoritaria) en coordenadas normalizadas, o `null` si
 *  no se distingue. Rejilla de bloques → Otsu sobre las medias → componente conexo más
 *  grande: resuelve la foto con escritorio de fondo sin pedir un umbral absoluto de
 *  blancura (la luz de cada foto es la que es). Si la región luminosa ya es casi todo el
 *  fotograma, se devuelve el fotograma entero — el recorte sería ruido de borde.
 *
 *  No es el detector de quad del producto: ese va sobre `canvas` y el worker de OpenCV.
 *  Esta versión es pura para poder medir sobre la hoja decodificada. */
function bboxPapel(img: RGBA): RectNorm | null {
  const L = Math.max(4, Math.round(Math.min(img.w, img.h) / 64));
  const cols = Math.max(1, Math.floor(img.w / L));
  const filas = Math.max(1, Math.floor(img.h / L));
  const medios = new Float64Array(cols * filas);
  const muestras = new Uint8Array(cols * filas);
  for (let by = 0; by < filas; by++) {
    for (let bx = 0; bx < cols; bx++) {
      let s = 0;
      let n = 0;
      for (let y = by * L; y < Math.min(img.h, by * L + L); y += 2) {
        for (let x = bx * L; x < Math.min(img.w, bx * L + L); x += 2) {
          const p = (y * img.w + x) * 4;
          s += 0.299 * img.data[p]! + 0.587 * img.data[p + 1]! + 0.114 * img.data[p + 2]!;
          n++;
        }
      }
      const m = n ? s / n : 0;
      medios[by * cols + bx] = m;
      muestras[by * cols + bx] = Math.round(Math.min(255, m));
    }
  }
  const thr = otsuThreshold(muestras);
  const bin = new Uint8Array(cols * filas);
  let total = 0;
  for (let i = 0; i < medios.length; i++) {
    if (medios[i]! > thr) {
      bin[i] = 1;
      total++;
    }
  }
  if (!total) return null;
  let mejor: [number, number, number, number] | null = null;
  let mejorArea = 0;
  const pila = new Int32Array(cols * filas);
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i]) continue;
    let tope = 0;
    pila[tope++] = i;
    bin[i] = 0;
    let x0 = cols;
    let y0 = filas;
    let x1 = -1;
    let y1 = -1;
    let area = 0;
    while (tope > 0) {
      const c = pila[--tope]!;
      const cx = c % cols;
      const cy = (c / cols) | 0;
      area++;
      if (cx < x0) x0 = cx;
      if (cy < y0) y0 = cy;
      if (cx > x1) x1 = cx;
      if (cy > y1) y1 = cy;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= filas) continue;
          const q = ny * cols + nx;
          if (!bin[q]) continue;
          bin[q] = 0;
          pila[tope++] = q;
        }
      }
    }
    if (area > mejorArea) {
      mejorArea = area;
      mejor = [x0, y0, x1, y1];
    }
  }
  if (!mejor || mejorArea / total < 0.5) return null;
  const [x0, y0, x1, y1] = mejor;
  if (mejorArea / (cols * filas) > 0.92) return { x: 0, y: 0, w: 1, h: 1 };
  return {
    x: (x0 * L) / img.w,
    y: (y0 * L) / img.h,
    w: ((x1 + 1) * L - x0 * L) / img.w,
    h: ((y1 + 1) * L - y0 * L) / img.h,
  };
}

/** Fracción del área del rect que cae FUERA de la caja de papel (0 = todo dentro). */
function fueraDePapel(r: RectNorm, papel: RectNorm): number {
  const ix = Math.max(0, Math.min(r.x + r.w, papel.x + papel.w) - Math.max(r.x, papel.x));
  const iy = Math.max(0, Math.min(r.y + r.h, papel.y + papel.h) - Math.max(r.y, papel.y));
  const dentro = ix * iy;
  const area = r.w * r.h;
  return area <= 0 ? 1 : 1 - dentro / area;
}

function confMedia(ps: PalabraOcr[]): number | null {
  const con = ps.filter((p) => Number.isFinite(p.conf) && p.conf >= 0);
  return con.length ? con.reduce((s, p) => s + (p.conf as number), 0) / con.length : null;
}

function palabrasEnRect(lineas: LineaOcr[], r: RectNorm, w: number, h: number): PalabraOcr[] {
  const x0 = r.x * w;
  const y0 = r.y * h;
  const x1 = (r.x + r.w) * w;
  const y1 = (r.y + r.h) * h;
  const out: PalabraOcr[] = [];
  for (const l of lineas) {
    for (const p of l.palabras) {
      const cx = (p.bbox[0] + p.bbox[2]) / 2;
      const cy = (p.bbox[1] + p.bbox[3]) / 2;
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) out.push(p);
    }
  }
  return out;
}

// ─── OCR ────────────────────────────────────────────────────────────────────

async function ocr(worker: WorkerTess, img: RGBA, pngjs: ReturnType<typeof depsArnes>['png'], psm = '3'): Promise<OcrPagina> {
  const t0 = performance.now();
  if (psm !== '3') await worker.setParameters({ tessedit_pageseg_mode: psm });
  const { data } = await worker.recognize(aPng(img, pngjs), {}, { text: true, blocks: true });
  if (psm !== '3') await worker.setParameters({ tessedit_pageseg_mode: '3' });
  const { lines, conf } = lineasDesdeBlocksTesseract(data as Parameters<typeof lineasDesdeBlocksTesseract>[0]);
  return { lineas: lines, conf, ms: performance.now() - t0 };
}

// ─── campos (mismo código que el producto) ──────────────────────────────────

function esLecturaPorAncla(rr: RectResuelto | null): rr is RectResuelto & { ancla_rect: RectNorm } {
  return rr != null && (rr.fuente === 'ancla' || rr.fuente === 'respaldo') && rr.ancla_rect != null;
}

export function evaluarCampoTexto(
  campo: CampoUniversal,
  lineas: LineaOcr[],
  img: RGBA,
  rotulos?: string[],
  /** r16 (D3): zona de RENGLÓN del grupo de este campo en ESTA página
   *  (`zonasDeGrupo`). `null`/`undefined` = sin guía y la salida es la del baseline. */
  zonaRenglon?: RectNorm | null,
  /** r16 (I5): testigo del estado que devolvió `guiaRenglon` para este campo (medición
   *  del arnés, no bandera del motor). Sin callback no cambia nada. */
  alGuiar?: (estado: 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon') => void,
  camposPagina: CampoUniversal[] = [],
): ResultadoCampoUniversal {
  const W = img.w;
  const H = img.h;
  const banderas: string[] = [];
  const rr = resolverRectCampo(campo, lineas, W, H, undefined, rotulos);
  // r16 (D3): GUÍA DE RENGLÓN — el MISMO bloque que `universal-engine.evaluarCampo`,
  // en el mismo punto (tras resolver y antes de leer). Solo texto impreso del grupo que
  // cayó a plantilla. `guiado` mueve la `y` de la caja y la lectura sale de ahí;
  // `confirmado` no mueve (solo deja procedencia); `incoherente`/`sin_renglon` no tocan
  // nada — esa salida es la del baseline.
  let recorteDelta: number | undefined;
  let guiado = false;
  if (
    rr &&
    zonaRenglon &&
    campo.grupo &&
    campo.tipo === 'texto' &&
    !campo.htr &&
    rr.fuente === 'referencia'
  ) {
    const guia = guiaRenglon({
      lineas,
      zona: zonaRenglon,
      dims: { w: W, h: H },
      rect: rr.rect,
    });
    alGuiar?.(guia.estado);
    if (guia.estado === 'guiado') {
      rr.rect = { ...rr.rect, y: guia.rect.y };
      recorteDelta = guia.delta;
      banderas.push('recorte_guiado_por_renglon');
      guiado = true;
    } else if (guia.estado === 'confirmado') {
      banderas.push('recorte_confirmado_por_renglon');
    }
  }
  if (!esLecturaPorAncla(rr) && !guiado) {
    // Sin hit REAL del ancla: no se lee por la zona memorizada (regla del dueño).
    banderas.push('ancla_no_encontrada');
    return {
      id: campo.id,
      etiqueta: campo.etiqueta,
      tipo: campo.tipo,
      pagina: campo.pagina ?? 1,
      estado: 'no_encontrado',
      valor: null,
      conf: null,
      rect: rr?.rect ?? null,
      ancla_rect: null,
      fuente: null,
      banderas,
    };
  }
  // En el camino guiado `rr` viene de una PLANTILLA: puede no traer `ancla_rect`.
  const anclaRect = rr?.ancla_rect ?? null;
  let texto: string | null = null;
  let conf: number | null = null;
  let extraccion: 'relacional' | 'zona' = 'relacional';
  if (anclaRect && campo.extraccion && campo.extraccion.modo !== 'rect') {
    const rel = valorRelacionalDe(campo, lineas, anclaRect, W, H, rr?.rect ?? undefined);
    if (rel) {
      texto = rel.texto;
      conf = rel.conf;
    }
  }
  if (texto === null) {
    const ps = palabrasEnRect(lineas, rr!.rect, W, H);
    const t = ps.map((p) => p.texto).join(' ').replace(/\s+/g, ' ').trim();
    texto = t || null;
    conf = confMedia(ps);
    extraccion = 'zona';
  }
  if (texto === null) {
    const ratio = tintaEnZona(img, rr!.rect);
    banderas.push('sin_lectura');
    return {
      id: campo.id,
      etiqueta: campo.etiqueta,
      tipo: campo.tipo,
      pagina: campo.pagina ?? 1,
      estado: 'no_encontrado',
      valor: null,
      conf: null,
      ratio: ratio ?? null,
      rect: rr!.rect,
      ancla_rect: anclaRect,
      fuente: rr!.fuente ?? null,
      banderas,
      ...(recorteDelta !== undefined ? { recorteDelta } : {}),
    };
  }
  texto = limpiarValor(texto, campo, banderas);
  const patron = patronEfectivo(campo);
  if (patron) {
    try {
      const re = new RegExp(`^(?:${patron})$`, 'i');
      if (!re.test(texto)) banderas.push('patron_no_cumple');
    } catch {
      banderas.push('patron_invalido');
    }
  }
  if (
    campo.tipo === 'texto' &&
    !patron &&
    !campo.limpiar_valor &&
    anclaRect &&
    esFragmentoDeRotulo(texto, lineaDelAncla(lineas, anclaRect, W, H))
  ) {
    banderas.push('valor_es_rotulo');
  }
  // El motor empuja `ancla_no_encontrada` cuando el resolver NO encontró la ancla. En
  // el camino guiado `ancla_encontrada` puede ser true (rótulo visto, relación sin
  // candidato) y entonces no se empuja — igual que `universal-engine.evaluarCampo`.
  if (guiado && rr && !rr.ancla_encontrada) banderas.push('ancla_no_encontrada');
  if (texto && rr?.rect && (!campo.extraccion || campo.extraccion.modo === 'rect') &&
      lineasCortadasEnRect(lineas, rr.rect, W, H, rr.ancla_encontrada && rr.ancla_rect
        ? celdasVecinas(campo, camposPagina, lineas, W, H, rotulos) : [])) banderas.push('valor_cortado');
  if (campo.htr) banderas.push('htr_manual');
  const estado =
    banderas.includes('patron_no_cumple') || banderas.includes('patron_invalido')
      ? 'requiere_revision'
      : dictaminarCampo(!!campo.htr, campo.obligatorio === true, conf, banderas).estado;
  const fila: ResultadoCampoUniversal = {
    id: campo.id,
    etiqueta: campo.etiqueta,
    tipo: campo.tipo,
    pagina: campo.pagina ?? 1,
    estado,
    valor: texto,
    conf,
    rect: rr!.rect,
    ancla_rect: anclaRect,
    fuente: rr!.fuente ?? null,
    origen: 'lectura',
    banderas: [...banderas, `extraccion_${extraccion}`],
  };
  if (recorteDelta !== undefined) fila.recorteDelta = recorteDelta;
  // Regla 7 con la MISMA función del motor: una lectura de plantilla con
  // `ancla_no_encontrada` no puede cerrar `ok` (la geometría guía la caja, no prueba
  // el dato). Sin la guía este endurecedor no corre y la salida es la del baseline.
  if (guiado) endurecerFallbackNoVerificado(campo, fila);
  return fila;
}

function evaluarCampoFirma(
  campo: CampoUniversal,
  lineas: LineaOcr[],
  img: RGBA,
  rotulos?: string[],
  herencia?: HerenciaMolde,
): ResultadoCampoUniversal {
  const banderas: string[] = [];
  const rr = resolverRectCampo(campo, lineas, img.w, img.h, undefined, rotulos);
  if (!esLecturaPorAncla(rr)) {
    banderas.push('ancla_no_encontrada');
    return {
      id: campo.id,
      etiqueta: campo.etiqueta,
      tipo: campo.tipo,
      pagina: campo.pagina ?? 1,
      estado: 'no_encontrado',
      valor: null,
      conf: null,
      rect: rr?.rect ?? null,
      ancla_rect: null,
      fuente: null,
      banderas,
    };
  }
  // La tinta se mide sobre la BANDA QUE DEJA el rótulo, igual que el motor
  // (`rectTintaEfectivo`): si la caja contiene su palabra impresa, la imprenta es tinta y
  // el `ok` afirma una firma que no existe.
  const banda = rectTintaEfectivo(rr.rect, rr.ancla_rect);
  const z = banda ? grisEnZona(img, banda) : null;
  const ratio = banda ? tintaEnZona(img, banda) : null;
  const negro = z ? fraccionNegro(z.g) : null;
  const umbral = umbralTinta(campo, herencia);
  const hayTinta = ratio !== null && ratio >= umbral;
  // Los TRAZOS se miden con la misma función del motor (`metricasFirma`), sobre la
  // misma banda: sin esto el laboratorio certificaba «0 falsos ok» con una versión
  // propia del criterio que ignoraba `min_trazos` del molde.
  const mf = z ? metricasFirmaDesdeGrises(z.g, z.w, z.h) : null;
  // Regla 7 aplicada a la tinta: una caja cuyo FONDO no es papel no puede afirmar rúbrica,
  // por densa que sea la «tinta» que le sale al binarizador adaptativo. Medido en el corpus
  // (2026-12-04, 13 cajas de firma): sobre las dos que daban `firma_con_tinta` el negro crudo
  // del fondo es 0,553 y 0,971; sobre las cajas realmente papeleras no pasa de 0,081 (fotos
  // de comprobante) y 0,041 (escaneados). El corte deja 6,8× de margen a cada lado.
  const fondoNoEsPapel = negro !== null && negro > PISO_NO_PAPEL;
  // r23: la firma es BINARIA por tinta (piso de motor): sobre el piso → ok; bajo el
  // piso → pendiente/ausente. No hay banda de indeterminación ni revisión por tinta.
  let estado: ResultadoCampoUniversal['estado'];
  if (fondoNoEsPapel) {
    estado = 'requiere_revision';
    banderas.push('firma_fuera_de_papel');
  } else if (ratio !== null && ratio >= umbral) {
    estado = 'ok';
    banderas.push('firma_con_tinta');
  } else if (campo.obligatorio === true) {
    estado = 'firma_pendiente';
    banderas.push('firma_pendiente');
  } else {
    estado = 'no_encontrado';
    banderas.push('firma_ausente_opcional');
  }
  // Exigencia de trazos del molde, COPIADA de la regla del motor (`evaluarCampo`,
  // universal-engine.ts:2552-2575): 0 < trazos < `min_trazos` es un trazo parcial
  // ⇒ revisión; CERO trazos no es parcial, es firma ausente (r22, dueño 2026-12-10)
  // y eso ya lo decide el piso de tinta de arriba. Mismo nombre de bandera para que
  // el cotejo Studio↔arnés siga hablando un solo idioma.
  if (mf) {
    if (mf.trazos === 0 && !banderas.includes('firma_ausente')) banderas.push('firma_ausente');
    if (campo.min_trazos !== undefined && mf.trazos < campo.min_trazos) {
      banderas.push('trazos_insuficientes');
      if (mf.trazos > 0) estado = 'requiere_revision';
    }
  }
  return {
    id: campo.id,
    etiqueta: campo.etiqueta,
    tipo: campo.tipo,
    pagina: campo.pagina ?? 1,
    estado,
    valor: hayTinta,
    firma: mf
      ? { trazos: mf.trazos, densidad: mf.densidad, extension: mf.extension, bbox: mf.bbox }
      : undefined,
    conf: null,
    ratio: ratio ?? null,
    rect: rr.rect,
    ancla_rect: rr.ancla_rect ?? null,
    fuente: rr.fuente ?? null,
    banderas,
  };
}

// ─── resumen / veredicto (funciones reales de producto) ─────────────────────

function construirResumen(
  molde: MoldeUniversal,
  filas: ResultadoCampoUniversal[],
  validaciones: ResultadoValidacion[],
  hit: HitIdentificacionMolde,
  ocrMs: number,
  motorMs: number,
): ResumenMoldeActa {
  const ok = filas.filter((f) => f.estado === 'ok').length;
  const score = filas.length ? Math.round((ok / filas.length) * 1000) / 10 : 0;
  const porIdMolde = new Map(molde.campos.map((c) => [c.id, c]));
  const campos: ResumenMoldeCampo[] = filas.map((f) => {
    const def = porIdMolde.get(f.id);
    const umbral = def ? umbralTinta(def, molde.herencia) : 0.02;
    return {
      id: f.id,
      etiqueta: f.etiqueta,
      tipo: f.tipo,
      estado: f.estado,
      valor: f.valor,
      conf: f.conf,
      rect: f.rect,
      ancla_rect: f.ancla_rect ?? null,
      fuente: f.fuente ?? null,
      htr: def?.htr === true || f.tipo === 'firma',
      obligatorio: def?.obligatorio === true,
      tinta: f.ratio != null ? f.ratio >= (f.tipo === 'firma' ? umbral : 0.001) : undefined,
      banderas: f.banderas,
    };
  });
  const obligatoriosFaltantes = molde.campos
    .filter((c) => c.obligatorio === true)
    .filter((c) => filas.find((f) => f.id === c.id)?.estado !== 'ok')
    .map((c) => c.etiqueta);
  const banderas = [...new Set(filas.flatMap((f) => f.banderas))];
  return {
    moldeNombre: molde.nombre,
    total: filas.length,
    ok,
    score,
    requiereRevision:
      obligatoriosFaltantes.length > 0 ||
      validaciones.some(validacionBloquea) ||
      filas.some((f) => f.estado === 'requiere_revision'),
    obligatoriosFaltantes,
    banderas,
    tiempos: { render_ms: 0, ocr_ms: Math.round(ocrMs), motor_ms: Math.round(motorMs) },
    campos,
    politica: molde.meta?.politica,
    enrutado: true,
    identificado: true,
    identificacionAnclas: {
      hits: hit.hits,
      minimo: hit.minimo,
      encontradas: hit.encontradas,
      faltantes: hit.faltantes,
    },
  };
}

/** Banderas que niegan el `ok`: cada una dice que ESTE campo no tiene lectura confirmada
 *  en su sitio (posición inferida, rescatada sin corroborar o llegada de otro rótulo). El
 *  motor las usa para mandar a revisión; si alguna acompaña a un `ok`, o el motor se
 *  contradice o la guarda no corrió — en los dos casos el `ok` es falso. Refutación
 *  externa 2026-12-04: `numero_direccion` cerraba `ok` (conf 0,74) con
 *  `ancla_no_encontrada,respaldo_sustituye` y este chequeo no miraba banderas NUNCA. */
const BANDERAS_QUE_NIEGAN_OK = [
  'ancla_no_encontrada',
  'ancla_inferida',
  'lectura_inferida',
  'lectura_inferida_patron',
  'ancla_rescate_anti_tachon',
  'valor_rescate_anti_tachon',
  'rescate_anti_tachon',
  'ancla_rescatada_fuera_de_faro',
  'rescate_sin_corroborar',
  'rescate_banda_fuera_de_fila',
  'respaldo_sin_ancla_propia',
  'valor_de_respaldos',
  'fallback_no_verificado',
  'firma_fuera_de_papel',
];

/** Un `ok` que el propio informe desmiente. Es OBJETO y no `id[bandera]` porque el
 *  resumen publicaba `falsosOk: N` contando HOJAS con el fallo: con 2 campos falsos en la
 *  misma hoja el informe decía 1 y el dueño no veía CUÁLES (refutación externa 2026-12-04).
 *  `motivo`: `bandera` = el motor afirmó y a la vez declaró que no tiene evidencia propia;
 *  `vacio_o_patron` = no hay lectura, o la lectura no cumple lo que el molde exige. */
interface FalsoOk {
  campo: string;
  tipo: ResultadoCampoUniversal['tipo'];
  banderas: string[];
  motivo: 'bandera' | 'vacio_o_patron';
}

function falsosOk(molde: MoldeUniversal, filas: ResultadoCampoUniversal[]): FalsoOk[] {
  const porId = new Map(molde.campos.map((c) => [c.id, c]));
  const out: FalsoOk[] = [];
  for (const f of filas) {
    if (f.estado !== 'ok') continue;
    // Las banderas se miran con CUALQUIER tipo: una `firma` en `ok` con
    // `firma_fuera_de_papel` es el mismo fraude que un `texto` en `ok` con
    // `ancla_no_encontrada`, y el filtro viejo (`tipo === 'texto'`) la dejaba pasar.
    const sucia = (f.banderas ?? []).filter((b) => BANDERAS_QUE_NIEGAN_OK.includes(b));
    if (sucia.length > 0) {
      out.push({ campo: f.id, tipo: f.tipo, banderas: sucia, motivo: 'bandera' });
      continue;
    }
    if (f.tipo !== 'texto') continue;
    const texto = typeof f.valor === 'string' ? f.valor.trim() : '';
    const campo = porId.get(f.id);
    const patron = campo ? patronEfectivo(campo) : undefined;
    let invalido = texto.length === 0;
    if (!invalido && patron) {
      try {
        invalido = !new RegExp(`^(?:${patron})$`, 'i').test(texto);
      } catch {
        invalido = true;
      }
    }
    if (invalido) out.push({ campo: f.id, tipo: f.tipo, banderas: [], motivo: 'vacio_o_patron' });
  }
  return out;
}

// ─── proceso por imagen ─────────────────────────────────────────────────────

interface Candidato {
  orientacion: Grados;
  img: RGBA;
  ocr: OcrPagina;
  hit: HitIdentificacionMolde | null;
  otro: HitIdentificacionMolde | null;
  exclusivo: boolean;
}

/** Los dos últimos tramos de la ruta del directorio, con `/`: `01-RECIBO-DE-PAGO/escaneado`.
 *  Es la forma en que `documento.archivo` guarda la hoja en la verdad de terreno. */
function tramosFinales(dir: string): string {
  return dir.split(/[\\/]+/).filter(Boolean).slice(-2).join('/');
}

interface EvaluacionPagina {
  filas: ResultadoCampoUniversal[];
  validaciones: ResultadoValidacion[];
}

/** Una pasada COMPLETA de la página con el mismo código que el producto: campos (con el
 *  resolver real), segundo pase PSM 6 para los rótulos perdidos, respaldos y validaciones.
 *  Existe para el diff on/off de r16: la variante OFF corre sobre las MISMAS líneas OCR
 *  (el PSM 6 se cachea y no se vuelve a pagar), así que lo único que cambia entre las dos
 *  variantes es la guía de renglón — no el OCR ni el orden de las pasadas. */
async function evaluarCamposPagina(
  molde: MoldeUniversal,
  lineas: LineaOcr[],
  psm6: () => Promise<LineaOcr[]>,
  img: RGBA,
  /** Zona de renglón por página → grupo. `null` = corrida sin guía (off). */
  zonas: Map<number, Map<string, RectNorm>> | null,
  /** Testigo por CAMPO del estado que devolvió `guiaRenglon` en esta pasada (I5: la
   *  segunda pasada PSM 6 pisa la entrada del campo rescatado, como pisa su fila). */
  alGuiar?: (id: string, estado: 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon') => void,
): Promise<EvaluacionPagina> {
  const zonaDe = (c: CampoUniversal): RectNorm | null =>
    zonas?.get(c.pagina ?? 1)?.get(c.grupo ?? '') ?? null;
  const aviso = (c: CampoUniversal) =>
    alGuiar ? (e: 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon') => alGuiar(c.id, e) : undefined;
  const filas = molde.campos.map((c) =>
    c.tipo === 'firma'
      ? evaluarCampoFirma(c, lineas, img, vocabDeRotulos(molde, c.pagina ?? 1), molde.herencia)
      : evaluarCampoTexto(c, lineas, img, vocabDeRotulos(molde, c.pagina ?? 1), zonaDe(c), aviso(c), molde.campos),
  );
  // SEGUNDO PASE PSM6 POR CAMPO (2026-12-07): el PSM 3 pierde rótulos y celdas de la
  // fila de dirección cuando segmenta la tabla por sus bordes (medido en el corpus
  // regenerado: GEN-CMP-A-03/04 sin «NRO./PISO/DPTO.» ni sus valores). El pase PSM 6
  // —el mismo que ya corría como respaldo de IDENTIFICACIÓN— los lee. Regla de fusión:
  // PSM 3 manda; solo los campos cuyo ANCLA no se encontró se re-evalúan sobre el
  // pase largo, con bandera propia para auditarlo. No elige valores: recupera lecturas.
  // Va ANTES de respaldos y validaciones: ambas consumen las filas ya rescatadas.
  if (filas.some((f) => f.tipo !== 'firma' && f.estado === 'no_encontrado')) {
    const lineas6 = await psm6();
    const camposNoEncontrados = new Set(filas.filter((f) => f.tipo !== 'firma' && f.estado === 'no_encontrado').map((f) => f.id));
    const re6 = molde.campos
      .filter((c) => camposNoEncontrados.has(c.id) && c.tipo !== 'firma')
      .map((c) => evaluarCampoTexto(c, lineas6, img, vocabDeRotulos(molde, c.pagina ?? 1), zonaDe(c), aviso(c), molde.campos));
    for (const f6 of re6) {
      const i = filas.findIndex((f) => f.id === f6.id);
      if (i < 0) continue;
      if (f6.estado !== 'no_encontrado') {
        filas[i] = { ...f6, banderas: [...f6.banderas.filter((b) => b !== 'ancla_no_encontrada'), 'segundo_pase_psm6'] };
      }
    }
  }
  aplicarRespaldos(molde.respaldos, filas);
  const porId = new Map(filas.map((f) => [f.id, f]));
  const validaciones = evaluarValidaciones(molde, porId);
  for (const v of validaciones) {
    if (v.ok !== false) continue;
    for (const id of v.campos) {
      const f = porId.get(id);
      if (!f) continue;
      f.banderas.push('validacion_fallida');
      if (f.estado === 'ok') f.estado = 'requiere_revision';
    }
  }
  return { filas, validaciones };
}

/** Zona de renglón por página, con la MISMA `zonasDeGrupo` del motor (K3) y el wrapper
 *  alrededor del `resolverRectCampo` de ESTE arnés (sin canvas, como sus campos). */
function zonasPorPagina(molde: MoldeUniversal, lineas: LineaOcr[], img: RGBA): Map<number, Map<string, RectNorm>> {
  const paginas = [...new Set(molde.campos.map((c) => c.pagina ?? 1))];
  const out = new Map<number, Map<string, RectNorm>>();
  for (const p of paginas) {
    const camposPagina = molde.campos.filter((c) => (c.pagina ?? 1) === p);
    const rotulos = vocabDeRotulos(molde, p);
    const wrapper = (c: CampoUniversal) => {
      const r = resolverRectCampo(c, lineas, img.w, img.h, undefined, rotulos);
      return r ? { rect: r.rect, fuente: r.fuente, ancla_encontrada: r.ancla_encontrada } : null;
    };
    out.set(p, zonasDeGrupo(camposPagina, wrapper));
  }
  return out;
}

// ─── forma on/off por campo (r16, I5) ──────────────────────────────────────
// Regla 6: nada de valores ni texto leído en la salida. El valor solo se usa EN MEMORIA
// para responder «¿cambió la lectura?» con un booleano; nunca se serializa.

interface FormaCampo {
  id: string;
  pagina: number;
  grupo: string | null;
  fuente: string | null;
  /** Estado con la guía (ON). */
  estado: string;
  /** Estado del MISMO campo en la corrida off de la misma hoja. */
  estado_off: string | null;
  banderas: string[];
  /** |Δy| que aplicó la guía (`recorteDelta` de la fila), o null si no movió. */
  recorteDelta: number | null;
  cambio_valor_vs_off: boolean;
  /** Objetivo de la guía: texto impreso con `grupo`, sin `htr`, que cayó a plantilla. */
  objetivo: boolean;
  /** I5: objetivo con `grupo` pero sin entrada en el `Map` de `zonasDeGrupo`. */
  sin_zona: boolean;
  /** Estado que devolvió `guiaRenglon` para ESTE campo (medición del arnés, no bandera). */
  guia: 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon' | null;
}

interface FormaImagen {
  archivo: string;
  carpeta: string;
  orientacion: number | null;
  guia_renglon: boolean;
  grupos: Array<{ grupo: string; pagina: number; tiene_zona: boolean; zona: RectNorm | null }>;
  objetivos: number;
  estados_guia: { guiado: number; confirmado: number; incoherente: number; sin_renglon: number };
  sin_zona: number;
  campos: FormaCampo[];
}

/** Sello SOLO forma de un valor: booleano de igualdad sin exportar el texto. */
function selloDeValor(v: unknown): string {
  if (v === null || v === undefined) return '\u0000null';
  if (typeof v === 'string') return `s:${v.replace(/\s+/g, ' ').trim()}`;
  return `v:${String(v)}`;
}

/** Diff de FORMA entre la corrida ON y la OFF de la misma hoja. El objetivo de cada
 *  campo se decide con el MISMO criterio del motor (texto impreso con `grupo`, sin
 *  `htr`, sobre plantilla); el estado de la guía viene del testigo por campo de la
 *  corrida ON (exacto también tras el rescate PSM 6). */
function construirForma(op: {
  molde: MoldeUniversal;
  lineas: LineaOcr[];
  img: RGBA;
  zonas: Map<number, Map<string, RectNorm>> | null;
  estadosPorId: Map<string, 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon'>;
  on: ResultadoCampoUniversal[];
  off: ResultadoCampoUniversal[];
  guia: boolean;
}): FormaImagen {
  const onPorId = new Map(op.on.map((f) => [f.id, f]));
  const offPorId = new Map(op.off.map((f) => [f.id, f]));
  const grupos = new Map<string, { grupo: string; pagina: number; tiene_zona: boolean; zona: RectNorm | null }>();
  const estados = { guiado: 0, confirmado: 0, incoherente: 0, sin_renglon: 0 };
  let objetivos = 0;
  let sinZona = 0;
  const campos: FormaCampo[] = [];
  for (const c of op.molde.campos) {
    const onF = onPorId.get(c.id);
    if (!onF) continue;
    const offF = offPorId.get(c.id);
    const pagina = c.pagina ?? 1;
    const rr = resolverRectCampo(c, op.lineas, op.img.w, op.img.h, undefined, vocabDeRotulos(op.molde, pagina));
    const objetivo = !!c.grupo && c.tipo === 'texto' && !c.htr && rr?.fuente === 'referencia';
    const zona = objetivo ? op.zonas?.get(pagina)?.get(c.grupo as string) ?? null : null;
    const guia = objetivo ? op.estadosPorId.get(c.id) ?? null : null;
    if (objetivo) {
      objetivos++;
      const clave = `${pagina}:${c.grupo}`;
      if (!grupos.has(clave)) {
        grupos.set(clave, { grupo: c.grupo as string, pagina, tiene_zona: !!zona, zona });
      }
      if (!zona) sinZona++;
      else if (guia) estados[guia]++;
    }
    campos.push({
      id: c.id,
      pagina,
      grupo: c.grupo ?? null,
      fuente: onF.fuente ?? null,
      estado: onF.estado,
      estado_off: offF?.estado ?? null,
      banderas: onF.banderas ?? [],
      recorteDelta: typeof onF.recorteDelta === 'number' ? onF.recorteDelta : null,
      cambio_valor_vs_off: selloDeValor(onF.valor) !== selloDeValor(offF?.valor),
      objetivo,
      sin_zona: objetivo && !zona,
      guia,
    });
  }
  return {
    archivo: '',
    carpeta: '',
    orientacion: null,
    guia_renglon: op.guia,
    grupos: [...grupos.values()],
    objetivos,
    estados_guia: estados,
    sin_zona: sinZona,
    campos,
  };
}

async function verificarImagen(
  carpeta: SalidaImagen['carpeta'],
  archivo: string,
  carpetaAbs: string,
  molde: MoldeUniversal,
  otro: MoldeUniversal,
  worker: WorkerTess,
  deps: ReturnType<typeof depsArnes>,
): Promise<SalidaImagen> {
  const salida: SalidaImagen = {
    carpeta,
    carpetaRel: tramosFinales(carpetaAbs),
    archivo,
    orientacion: null,
    orientacionesProbadas: [],
    ocrMs: 0,
    confOcr: null,
    lineas: 0,
    identificado: null,
    hit: null,
    otro: null,
    filas: [],
    validaciones: [],
    veredicto: null,
    autoGuardado: null,
    archivable: false,
    desenlace: null,
    falsosOk: [],
    okConBanderaNoLectura: [],
    okSinConfianza: [],
    fallos: [],
  };
  try {
    const base = escalarLadoMayor(decodificar(path.join(carpetaAbs, archivo), deps), LADO_OCR);
    const vistas: Sen[] = [];
    const candidatos: Candidato[] = [];
    let elegido: Candidato | null = null;
    for (const g of ORIENTACIONES) {
      salida.orientacionesProbadas.push(g);
      const img = rotar(base, g);
      let o = await ocr(worker, img, deps.png);
      let hit = evaluarIdentificacion(molde, o.lineas);
      let otroHit = evaluarIdentificacion(otro, o.lineas);
      // Segundo pase en PSM 6 (lo mismo que hace la app con la banda fina): sin
      // rectificado de quad, el PSM 3 de una foto con sombra o sesgo pierde
      // trozos de línea y las anclas exclusivas no aparecen.
      if (!hit?.identificado) {
        const o6 = await ocr(worker, img, deps.png, '6');
        const hit6 = evaluarIdentificacion(molde, o6.lineas);
        if ((hit6?.hits ?? 0) > (hit?.hits ?? 0)) {
          o = o6;
          hit = hit6;
          otroHit = evaluarIdentificacion(otro, o6.lineas);
        }
      }
      const exclusivo = !!hit?.identificado && otroHit?.identificado !== true;
      const cand: Candidato = { orientacion: g, img, ocr: o, hit, otro: otroHit, exclusivo };
      candidatos.push(cand);
      vistas.push({
        i: candidatos.length - 1,
        hits: hit?.hits ?? 0,
        conf: o.conf,
        exclusivo,
        reconocido: !!hit?.identificado,
      });
      const d = decidirOrientacion(vistas);
      if (d.corta) {
        elegido = candidatos[d.i];
        break;
      }
      elegido = candidatos[d.i];
    }
    if (!elegido) throw new Error('sin lecturas OCR utilizables');
    salida.orientacion = elegido.orientacion;
    salida.ocrMs = elegido.ocr.ms;
    salida.confOcr = elegido.ocr.conf;
    salida.lineas = elegido.ocr.lineas.length;
    // `--volcar <dir>`: las líneas OCR QUE EL ArnÉS VE, junto a su canvas. Sin esto,
    // calibrar contra los sidecars de la app y medir contra el arnés son dos mundos
    // distintos (medido 2026-12-04: `importe` ancla en los sidecars y `ancla_no_encontrada`
    // en el arnés). El volcado va a Temp y nunca al repo (regla V6).
    const volcar = arg('--volcar');
    if (volcar) {
      fs.mkdirSync(String(volcar), { recursive: true });
      const nombre = `${carpeta}-${path.basename(archivo).replace(/\.[a-z]+$/i, '')}.ocr.json`;
      fs.writeFileSync(
        path.join(String(volcar), nombre),
        JSON.stringify({ dims: { w: elegido.img.w, h: elegido.img.h }, lineas: elegido.ocr.lineas }, null, 2),
      );
    }
    salida.hit = elegido.hit;
    salida.otro = elegido.otro;
    salida.identificado = elegido.hit?.identificado ? molde.nombre : null;

    if (!elegido.exclusivo) salida.fallos.push(elegido.hit?.identificado ? 'exclusividad' : 'identificacion');
    if (!elegido.hit?.identificado) return salida;

    // campos con el MISMO motor (sin canvas): respaldo → validaciones → democión
    const motorT0 = performance.now();
    // r16: `--guia-renglon on` → zona del grupo por página (`zonasDeGrupo`, K3) y la
    // guía dentro de `evaluarCampoTexto`. Apagado ⇒ `zonas = null` y la salida es la
    // del baseline. La variante OFF del diff corre sobre las MISMAS líneas OCR.
    const conGuia = (argOpt('--guia-renglon') ?? 'off').toLowerCase() === 'on';
    const conForma = process.argv.includes('--forma');
    const zonas = conGuia ? zonasPorPagina(molde, elegido.ocr.lineas, elegido.img) : null;
    const estadosPorId = new Map<string, 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon'>();
    let l6: LineaOcr[] | null = null;
    const psm6 = async (): Promise<LineaOcr[]> => {
      l6 ??= (await ocr(worker, elegido.img, deps.png, '6')).lineas;
      return l6;
    };
    const evOn = await evaluarCamposPagina(molde, elegido.ocr.lineas, psm6, elegido.img, zonas, (id, e) =>
      estadosPorId.set(id, e),
    );
    const filas = evOn.filas;
    const validaciones = evOn.validaciones;
    if (conForma) {
      // Diff on/off SOLO FORMA (regla 6): la variante off corre el mismo pipeline sin
      // zonas, sobre las mismas líneas (PSM 6 ya cacheado). El valor sólo se usa en
      // memoria para el booleano de «¿cambió la lectura?».
      const evOff = zonas ? await evaluarCamposPagina(molde, elegido.ocr.lineas, psm6, elegido.img, null) : evOn;
      salida.forma = {
        ...construirForma({
          molde,
          lineas: elegido.ocr.lineas,
          img: elegido.img,
          zonas,
          estadosPorId,
          on: evOn.filas,
          off: evOff.filas,
          guia: conGuia,
        }),
        archivo,
        carpeta,
        orientacion: elegido.orientacion,
      };
    }
    salida.filas = filas;
    salida.validaciones = validaciones;
    salida.falsosOk = falsosOk(molde, filas);
    // Regla 2 contada con la verdad del paquete, sin tocar el criterio histórico ni
    // los `fallos`: esto informa, no aprueba ni suspende el corpus.
    salida.okConBanderaNoLectura = filas.filter((f) => f.estado === 'ok' && nuncaOk(f)).map((f) => f.id);
    salida.okSinConfianza = filas.filter((f) => f.estado === 'ok' && sinConfianza(f)).map((f) => f.id);
    // SONDA (#20): el fondo de la caja de cada firma contra el papel de la hoja. Se mide
    // aquí, sobre la imagen YA elegida, porque `dictaminarCampo` decide `ok` con la tinta
    // del rect sin preguntar nunca si ese rect está sobre papel.
    const papel = luzPapel(elegido.img);
    const caja = bboxPapel(elegido.img);
    salida.firmas = filas
      .filter((f) => f.tipo === 'firma')
      .map((f) => {
        const def = molde.campos.find((c) => c.id === f.id);
        return {
          id: f.id,
          estado: f.estado,
          banderas: f.banderas,
          ratio: f.ratio ?? null,
          umbral: def ? umbralTinta(def, molde.herencia) : 0.02,
          trazos: f.firma?.trazos ?? null,
          rect: f.rect ?? null,
          fuente: f.fuente ?? null,
          fondo: f.rect ? medianaEnZona(elegido.img, f.rect) : null,
          papel,
          papel_caja: caja,
          fuera: f.rect && caja ? fueraDePapel(f.rect, caja) : null,
          ancla: f.ancla_rect ?? null,
          ...(() => {
            if (!f.rect) return { banda: null, ratio_sin_rotulo: null, negro: null };
            const banda = rectTintaEfectivo(f.rect, f.ancla_rect);
            if (!banda) return { banda: null, ratio_sin_rotulo: null, negro: null };
            const z = grisEnZona(elegido.img, banda);
            return {
              banda,
              ratio_sin_rotulo: tintaEnZona(elegido.img, banda),
              negro: z ? fraccionNegro(z.g) : null,
            };
          })(),
        };
      });

    const resumen = construirResumen(molde, filas, validaciones, elegido.hit, elegido.ocr.ms, performance.now() - motorT0);
    salida.veredicto = veredictoDeResumen(resumen);
    salida.autoGuardado = decidirAutoGuardado(
      { status: salida.veredicto.status, evaluacionMolde: resumen, procesadaVacia: false } as unknown as Parameters<
        typeof decidirAutoGuardado
      >[0],
      true,
    );
    salida.archivable = procedeArchivadoAutomatico(salida.veredicto.status);
    salida.desenlace = clasificarDesenlace(resumen);

    // `veredictoDeResumen` emite en runtime los estados del gate ('OPTIMA',
    // 'ADVERTENCIA', 'RECHAZADA'...) que `EstadoDocumento` (3 estados del
    // dominio) no declara: los compares van con cast — scripts/ está en el
    // gate de typecheck desde el inventario P1.
    if ((salida.veredicto.status as unknown as string) === 'RECHAZADA') salida.fallos.push('falso_rechazo');
    if (salida.falsosOk.length > 0) salida.fallos.push('falso_ok');
    // veredictoDeResumen SÍ emite estados del gate ('OPTIMA'/'ADVERTENCIA') que
    // el enum `EstadoDocumento` no declara — cast (mismo caso del resumen final).
    if ((salida.veredicto.status as unknown as string) === 'OPTIMA' && !salida.autoGuardado.autoEnviar) salida.fallos.push('autoguardado_optima');
    return salida;
  } catch (e) {
    salida.error = e instanceof Error ? e.message : String(e);
    salida.fallos.push('error');
    return salida;
  }
}

// ─── CLI ────────────────────────────────────────────────────────────────────

function arg(nombre: string): string | undefined {
  const i = process.argv.indexOf(nombre);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
}

/** Como `arg` pero sin comerse la flag siguiente: `--json --texto` devolvía `--texto` como
 *  nombre de archivo y `--corpus --sin-control` salía exit 2 sin decir por qué (refutación
 *  externa 2026-12-04). Un valor que empieza por `--` no es un valor. */
function argOpt(nombre: string): string | undefined {
  const v = arg(nombre);
  return v && !v.startsWith('--') ? v : undefined;
}

function cargarMolde(archivo: string): MoldeUniversal {
  // `public/moldes` no está rastreado (regla V6: la copia servida puede traer datos),
  // así que en un worktree limpio el control solo existe como fixture del contrato.
  const rutas = [
    path.join(RAIZ, 'apps', 'tamiz', 'public', 'moldes', archivo),
    path.join(RAIZ, 'packages', 'scanner-core', 'src', 'contract', '__fixtures__', archivo),
  ];
  const ruta = rutas.find((r) => fs.existsSync(r));
  if (!ruta) throw new Error(`no hay control '${archivo}' en ${rutas.join(' ni ')} — pase --control`);
  const json: unknown = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  if (!esMoldeUniversal(json)) throw new Error(`molde inválido: ${archivo}`);
  return json;
}

/** Molde fuera del catálogo (el que devolvió un chat, p. ej.). */
function cargarMoldeRuta(ruta: string): MoldeUniversal {
  const abs = path.resolve(RAIZ, ruta);
  if (!fs.existsSync(abs)) throw new Error(`no existe el molde: ${abs}`);
  const json: unknown = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!esMoldeUniversal(json)) {
    throw new Error(`molde inválido (${abs}):\n  ${erroresMolde(json).join('\n  ')}`);
  }
  return json;
}

/**
 * Control de exclusividad vacío: sin `identificacion` el motor nunca se
 * identifica con él, así que la competencia se anula (útil para medir UN molde
 * aislado, sin el catálogo de referencia interfiriendo). Es un sentinel, no un
 * molde publicable: le falta `version` (obligatoria en el contrato) a propósito y
 * jamás pasa por `erroresContrato`. Aseverado, no anotado, para que el typecheck
 * no obligue a inventar metadatos.
 */
const MOLDE_SIN_CONTROL = { tipo: 'universal', nombre: '(sin control)', campos: [] } as unknown as MoldeUniversal;

function fmtConf(c: number | null): string {
  return c == null ? '  ·  ' : `${(c * 100).toFixed(0).padStart(3)}%`;
}

function describirFila(f: ResultadoCampoUniversal): string {
  const marca =
    f.estado === 'ok' ? 'ok ' : f.estado === 'firma_pendiente' ? 'pend' : f.estado === 'requiere_revision' ? 'rev ' : 'fal ';
  const ban = f.banderas.filter((b) => !b.startsWith('extraccion_'));
  return `${marca} ${f.id}(${fmtConf(f.conf)})${ban.length ? ` [${ban.join(',')}]` : ''}`;
}

async function principal(): Promise<void> {
  const corpus = argOpt('--corpus');
  const dirImagenes = argOpt('--imagenes');
  const archivoImagen = argOpt('--archivo');
  const rutaMolde = argOpt('--molde');
  const controlArg = argOpt('--control');
  const sinControl = process.argv.includes('--sin-control');
  if (!corpus && !dirImagenes) {
    console.error(
      process.argv.includes('--corpus') || process.argv.includes('--imagenes')
        ? 'La flag --corpus/--imagenes va con su ruta entrecomillada (un valor que empieza por -- no es un valor).'
        : 'Falta --corpus "<ruta externa>" o --imagenes "<dir con .jpg>" (requiere --molde)',
    );
    process.exit(2);
  }
  if (dirImagenes && !rutaMolde) {
    console.error('Con --imagenes falta --molde "<ruta del .molde.json>"');
    process.exit(2);
  }
  if (archivoImagen && (!dirImagenes || path.basename(archivoImagen) !== archivoImagen)) {
    console.error('--archivo exige --imagenes y el nombre exacto de una imagen de esa carpeta');
    process.exit(2);
  }
  const corpusAbs = corpus ? path.resolve(corpus) : '';
  const salidaMd = argOpt('--salida');
  const salidaJson = argOpt('--json')
    ?? (process.argv.includes('--json')
      ? path.join(process.env.TEMP ?? RAIZ, 'arnes-impresos.json')
      : undefined);
  const salidaForma = argOpt('--forma')
    ?? (process.argv.includes('--forma')
      ? path.join(process.env.TEMP ?? RAIZ, 'arnes-impresos-forma.json')
      : undefined);
  const conTexto = process.argv.includes('--texto');

  const deps = depsArnes();
  const censo = { hojas: 0, probadas: 0, sinMolde: [] as string[] };
  const trabajos: Array<{
    carpeta: SalidaImagen['carpeta'];
    dir: string;
    molde: MoldeUniversal;
    otro: MoldeUniversal;
  }> = [];
  if (dirImagenes) {
    const control = sinControl
      ? MOLDE_SIN_CONTROL
      : controlArg
        ? cargarMoldeRuta(controlArg)
        : cargarMolde(otroMoldePorDefecto(String(rutaMolde)));
    trabajos.push({
      carpeta: 'agente',
      dir: path.resolve(dirImagenes),
      molde: cargarMoldeRuta(String(rutaMolde)),
      otro: control,
    });
  } else {
    // UNA verdad del mapeo carpeta→tipo→molde: el archivo del molde sale de
    // `MOLDE_POR_TIPO` (H3, el bug del gate retirado está documentado en CAMBIOS #51(j)).
    const CARPETA_TIPO: Record<string, string> = {
      '01-RECIBO-DE-PAGO': 'recibo_pago',
      '02-RECIBO-DE-ENTREGA': 'comprobante_entrega',
      '03-E26-ACTA-PARCIAL-6PAG': 'e26_acta_parcial',
      '04-ACTA-E14-2PAG': 'e14_acta',
    };
    const ETIQUETA: Record<string, string> = {
      recibo_pago: 'recibo',
      comprobante_entrega: 'comprob',
      e26_acta_parcial: 'e26',
      e14_acta: 'e14',
    };
    const SUBS = ['real', 'escaneado'] as const;
    // Censo del banco ANTES de elegir qué se prueba: decir «corpus completo» sobre 7 de
    // las hojas que hay es exactamente el denominador inflado que la auditoría refutó.
    for (const entrada of fs.readdirSync(corpusAbs, { withFileTypes: true })) {
      if (!entrada.isDirectory()) continue;
      const tipo = CARPETA_TIPO[entrada.name];
      for (const sub of SUBS) {
        const dir = path.join(corpusAbs, entrada.name, sub);
        if (!fs.existsSync(dir)) continue;
        const n = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).length;
        censo.hojas += n;
        if (!tipo || !MOLDE_POR_TIPO[tipo]) {
          // Tipo declarado en la carpeta pero SIN molde en `MOLDE_POR_TIPO` (las actas
          // E14/E26 se retiraron del repo): no se prueba ni se cuenta como probada.
          censo.sinMolde.push(`${entrada.name}/${sub} (${n})`);
          continue;
        }
        censo.probadas += n;
      }
    }
    // `Object.values(CARPETA_TIPO)` indexaba los CUATRO tipos de carpeta contra un
    // `MOLDE_POR_TIPO` de dos y reventaba (`undefined.archivo`) antes de leer la primera
    // hoja: el modo `--corpus` estaba muerto en `main`. Solo los tipos con molde entran.
    const moldePorTipo = new Map(
      Object.values(CARPETA_TIPO)
        .filter((t) => MOLDE_POR_TIPO[t])
        .map((t) => [t, cargarMolde(MOLDE_POR_TIPO[t].archivo)]),
    );
    for (const [carpeta, tipo] of Object.entries(CARPETA_TIPO)) {
      const molde = moldePorTipo.get(tipo);
      // Control cruzado: el molde de OTRO papel, cualquiera que sea. Se eligió el primero
      // que diferencia, no un nombre concreto — con cuatro tipos la regla «recibo↔comprob»
      // dejaba a las actas sin control o con un control por casualidad. Sin control no hay
      // prueba: compararse contra sí mismo es el bug H3 de CAMBIOS #51(j).
      const otro = [...moldePorTipo.entries()].find(([t]) => t !== tipo)?.[1];
      if (!molde || !otro) continue;
      for (const sub of SUBS) {
        const dir = path.join(corpusAbs, carpeta, sub);
        if (!fs.existsSync(dir)) continue;
        trabajos.push({ carpeta: `${ETIQUETA[tipo]}/${sub}` as SalidaImagen['carpeta'], dir, molde, otro });
      }
    }
    console.log(
      `Censo del banco: ${censo.hojas} hojas en ${SUBS.length} subcarpetas de ${Object.keys(CARPETA_TIPO).length + censo.sinMolde.length} tipos · ` +
        `${censo.probadas} con molde declarado (${trabajos.length} carpetas-lectura) · sin molde: ${censo.sinMolde.length ? censo.sinMolde.join(', ') : 'ninguno'}`,
    );
  }

  const worker = await deps.createWorker('spa', 1, {
    langPath: path.join(RAIZ, 'apps', 'tamiz', 'public', 'models', 'tess', '4.0.0_fast'),
    cacheMethod: 'none',
    logger: () => {},
  });
  await worker.setParameters({ tessedit_pageseg_mode: PSM, preserve_interword_spaces: '1' });

  const resultados: SalidaImagen[] = [];
  const t0 = performance.now();
  for (const t of trabajos) {
    if (!fs.existsSync(t.dir)) {
      console.error(`Carpeta no encontrada: ${t.dir}`);
      process.exit(2);
    }
    const imagenes = fs
      .readdirSync(t.dir)
      // MISMA extensión que cuenta el censo: si aquí se filtrara distinto, el denominador
      // publicado («21 hojas») no sería el de las hojas que corrieron.
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .filter((f) => !archivoImagen || f === archivoImagen)
      .sort();
    if (imagenes.length === 0) {
      // Una carpeta vacía DENTRO del banco del dueño es un hecho del banco (el E26 real no
      // tiene fotos, solo escaneos), no un error de invocación: se avisa y sigue. Sobre una
      // ruta que pidió el usuario, vacío sí es señal de que apuntó mal.
      if (dirImagenes) {
        console.error(`Sin imágenes .jpg/.png/.webp en: ${t.dir}`);
        process.exit(2);
      }
      console.error(`(carpeta sin imágenes, se cuenta 0 hojas: ${t.dir})`);
      continue;
    }
    for (const archivo of imagenes) {
      const r = await verificarImagen(t.carpeta, archivo, t.dir, t.molde, t.otro, worker, deps);
      resultados.push(r);
    }
  }
  await worker.terminate();

  // ── salida por consola ──
  console.log('');
  console.log('VERIFICACIÓN IMPRESA — corpus externo (sin copiar imágenes al repo)');
  if (rutaMolde) {
    console.log(`Molde bajo prueba: ${rutaMolde}${sinControl ? ' · exclusividad sin control de referencia' : ''}`);
  }
  console.log('─'.repeat(118));
  console.log(
    'papel        archivo                             orient  OCR ms  ident           hits  otro  veredicto          auto  ok/total',
  );
  for (const r of resultados) {
    const papel = r.carpeta.padEnd(12).slice(0, 12);
    const arch = r.archivo.padEnd(36).slice(0, 36);
    const orient = r.orientacion == null ? '  —  ' : `${String(r.orientacion).padStart(3)}°`.padEnd(6);
    const ident = (r.identificado ? 'sí' : 'NO').padEnd(6);
    const hits = r.hit ? `${r.hit.hits}/${r.hit.minimo}` : '—';
    const otro = r.otro ? `${r.otro.hits}/${r.otro.minimo}` : '—';
    const verd = (r.veredicto?.status ?? (r.error ? 'ERROR' : '—')).padEnd(18);
    const auto = r.autoGuardado ? (r.autoGuardado.autoEnviar ? 'sí' : 'no') : '—';
    const okN = `${r.filas.filter((f) => f.estado === 'ok').length}/${r.filas.length}`;
    console.log(
      `${papel} ${arch} ${orient} ${String(Math.round(r.ocrMs)).padStart(7)}  ${ident} ${String(hits).padStart(6)} ${String(otro).padStart(5)}  ${verd} ${auto.padEnd(5)} ${okN}`,
    );
    if (r.hit && (!r.identificado || conTexto)) {
      console.log(
        `   anclas ${r.hit.hits}/${r.hit.minimo} · seen=[${r.hit.encontradas.join(' | ')}] · missing=[${r.hit.faltantes.join(' | ')}]`,
      );
    }
    if (r.error) console.log(`   ERROR: ${r.error}`);
    if (r.filas.length) {
      console.log(`   ${r.filas.map(describirFila).join(' · ')}`);
      if (r.desenlace) {
        const d = r.desenlace;
        console.log(
          `   ausentes: ${d.ausentes.length} · inciertos: ${d.inciertos.length} · sinFila: ${d.sinFila.length} · firmasPendientes: ${d.firmasPendientes.length} · regla: ${d.regla.length}`,
        );
      }
      if (r.validaciones.length) {
        console.log(`   validaciones: ${r.validaciones.map((v) => `${v.id}:${v.ok === null ? 'n/e' : v.ok ? 'ok' : 'FALLA'}`).join(' · ')}`);
      }
      if (conTexto) {
        for (const f of r.filas) {
          if (f.tipo === 'texto' && typeof f.valor === 'string') console.log(`     ${f.id} = "${f.valor}"`);
        }
      }
    }
    if (r.fallos.length) console.log(`   FALLOS: ${r.fallos.join(', ')}`);
  }

  const totales = {
    imagenes: resultados.length,
    corpus: censo,
    identificadas: resultados.filter((r) => r.identificado && !r.fallos.includes('identificacion')).length,
    exclusivas: resultados.filter((r) => !r.fallos.includes('exclusividad') && !r.fallos.includes('identificacion') && r.identificado).length,
    rechazos: resultados.filter((r) => r.fallos.includes('falso_rechazo')).length,
    falsosOk: resultados.reduce((s, r) => s + r.falsosOk.length, 0),
    okRegla2: resultados.reduce((s, r) => s + r.okConBanderaNoLectura.length, 0),
    imagenesRegla2: resultados.filter((r) => r.okConBanderaNoLectura.length > 0).length,
    okSinConfianza: resultados.reduce((s, r) => s + r.okSinConfianza.length, 0),
    imagenesSinConfianza: resultados.filter((r) => r.okSinConfianza.length > 0).length,
    falsosOkHojas: resultados.filter((r) => r.fallos.includes('falso_ok')).length,
    falsosOkDetalle: resultados
      .filter((r) => r.falsosOk.length > 0)
      .flatMap((r) =>
        r.falsosOk.map(
          (f) =>
            `${r.carpeta}/${path.basename(r.archivo)} → ${f.campo}${f.banderas.length ? `[${f.banderas.join('+')}]` : `(${f.motivo === 'vacio_o_patron' ? 'vacío o patrón' : f.motivo})`}`,
        ),
      ),
    errores: resultados.filter((r) => r.fallos.includes('error')).length,
    firmasPendientes: resultados.reduce((s, r) => s + (r.desenlace?.firmasPendientes.length ?? 0), 0),
    enRevision: resultados.filter((r) => (r.veredicto?.status as unknown as string) === 'EN_REVISION_HUMANA').length,
    // El veredicto llega de objetos del corpus (JS sin tipar): en runtime el
    // status PUEDE traer estados del gate ('OPTIMA'/'ADVERTENCIA') que el enum
    // `EstadoDocumento` no declara — por eso el cast (tsc exigía TS2367 y el
    // filtro era correcto). Inventario P1: scripts/ entra al gate de CI.
    advertidas: resultados.filter((r) => (r.veredicto?.status as unknown as string) === 'ADVERTENCIA').length,
    optimas: resultados.filter((r) => (r.veredicto?.status as unknown as string) === 'OPTIMA').length,
    msTotal: Math.round(performance.now() - t0),
  };
  console.log('─'.repeat(118));
  console.log(
    `RESUMEN: ${totales.identificadas}/${totales.imagenes} identificadas (≥2 anclas exclusivas: ${totales.exclusivas}) · ` +
      `rechazos: ${totales.rechazos} · falsos ok: ${totales.falsosOk} campos en ${totales.falsosOkHojas} hoja(s) · ` +
      `errores: ${totales.errores} · ` +
      `ÓPTIMA/ADVERTENCIA/REVISIÓN: ${totales.optimas}/${totales.advertidas}/${totales.enRevision} · ` +
      `firmas pendientes: ${totales.firmasPendientes} · ${(totales.msTotal / 1000).toFixed(1)} s`,
  );
  console.log(
    `  regla 2: ${totales.okRegla2} ok con bandera de no-lectura en ${totales.imagenesRegla2} imgs · ` +
      `${totales.okSinConfianza} ok sin confianza en ${totales.imagenesSinConfianza} imgs`,
  );
  if (totales.falsosOk > 0) {
    console.log(`  falsos ok: ${totales.falsosOkDetalle.join(' · ')}`);
  }
  if (corpus) {
    console.log(
      `Banco: ${censo.hojas} hojas en el corpus · ${censo.probadas} con molde declarado y probadas · ` +
        `sin molde declarado: ${censo.sinMolde.length ? censo.sinMolde.join(', ') : 'ninguno'}`,
    );
  }
  console.log(
    'OJO: arnés = PSM 3 + reintento PSM 6, sin OCR por recorte ni warp de la app. Comparó moldes entre sí; para aprobar, prueba en el dispositivo.',
  );

  // ── informes (sin texto personal salvo --texto) ──
  const filasMd: string[] = [];
  filasMd.push('| papel | archivo | orient | OCR ms | identificado | anclas | otro molde | veredicto | auto-guardado | ok/total | regla 2 · sin conf |');
  filasMd.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of resultados) {
    filasMd.push(
      `| ${r.carpeta} | ${r.archivo} | ${r.orientacion ?? '—'} | ${Math.round(r.ocrMs)} | ${r.identificado ? 'sí' : 'NO'} | ` +
        `${r.hit ? `${r.hit.hits}/${r.hit.minimo}` : '—'} | ${r.otro ? `${r.otro.hits}/${r.otro.minimo}` : '—'} | ` +
        `${r.veredicto?.status ?? (r.error ? 'ERROR' : '—')} | ${r.autoGuardado ? (r.autoGuardado.autoEnviar ? 'sí' : `no (${r.autoGuardado.motivo ?? '—'})`) : '—'} | ` +
        `${r.filas.filter((f) => f.estado === 'ok').length}/${r.filas.length} | ` +
        `${r.okConBanderaNoLectura.length} · ${r.okSinConfianza.length} |`,
    );
  }
  const md = [
    '# Verificación impresa — corpus real (plan §O fase 6)',
    '',
    `- Corpus externo (no copiado al repo). Hojas probadas: ${totales.imagenes} (${
      Object.entries(
        resultados.reduce<Record<string, number>>((m, r) => {
          const tipo = r.carpetaRel.split('/')[0] ?? r.carpeta;
          m[tipo] = (m[tipo] ?? 0) + 1;
          return m;
        }, {}),
      )
        .map(([t, n]) => `${n} ${t}`)
        .join(' + ') || '—'
    }).`,
    `- Motor: Tesseract 4.0.0_fast (spa, PSM 3 y reintento PSM 6 si la identificación no sale) sobre lado mayor ${LADO_OCR} px; enderezado por orientación (la app usa warp de quad).`,
    `- Identificadas: ${totales.identificadas}/${totales.imagenes} · exclusivas: ${totales.exclusivas} · rechazos: ${totales.rechazos} · falsos ok: ${totales.falsosOk} campos en ${totales.falsosOkHojas} hoja(s) · errores: ${totales.errores}.`,
    `- Regla 2 (banderas de no-lectura sobre un \`ok\`): ${totales.okRegla2} campos en ${totales.imagenesRegla2} imágenes. Sin confianza medida o bajo \`CONF_MIN\`: ${totales.okSinConfianza} campos en ${totales.imagenesSinConfianza} imágenes. El conteo de la línea anterior es el criterio histórico (valor vacío o fuera de patrón) y mide MENOS que la regla: ambas cifras van juntas desde aquí.`,
    ...(totales.falsosOk > 0 ? [`- Falsos ok (campo y bandera que lo desmiente): ${totales.falsosOkDetalle.join('; ')}.`] : []),
    `- Veredictos ÓPTIMA/ADVERTENCIA/EN_REVISION_HUMANA: ${totales.optimas}/${totales.advertidas}/${totales.enRevision}. Firmas pendientes (ADVERTENCIA archivable): ${totales.firmasPendientes}.`,
    '',
    ...filasMd,
    '',
    'Criterio: un papel válido nunca sale RECHAZADA; las firmas en blanco son `firma_pendiente` (ADVERTENCIA archivable); ningún campo `ok` sin patrón cumplido. Qué anula un `ok` lo define `BANDERAS_NO_LECTURA` de `packages/scanner-core/molde/veredicto-campo.ts`, no este informe.',
  ].join('\n');
  if (salidaMd) {
    fs.writeFileSync(path.resolve(salidaMd), md, 'utf8');
    console.log(`Informe: ${path.resolve(salidaMd)}`);
  }
  if (salidaJson) {
    const paraJson = resultados.map((r) => ({
      carpeta: r.carpeta,
      carpeta_rel: r.carpetaRel,
      archivo: r.archivo,
      orientacion: r.orientacion,
      /** Cuántas orientaciones llegó a probar la hoja: con el corte temprano por `hits ≥ 3`
       *  bastaba una para sentenciar, y así fue como el giro incorrecto pasó desapercibido. */
      orientaciones_probadas: r.orientacionesProbadas,
      ocrMs: Math.round(r.ocrMs),
      confOcr: r.confOcr,
      lineas: r.lineas,
      identificado: r.identificado,
      hits: r.hit?.hits ?? null,
      minimo: r.hit?.minimo ?? null,
      anclasVistas: r.hit?.encontradas ?? null,
      anclasFaltantes: r.hit?.faltantes ?? null,
      otroHits: r.otro?.hits ?? null,
      veredicto: r.veredicto?.status ?? null,
      autoEnviar: r.autoGuardado?.autoEnviar ?? null,
      motivo: r.autoGuardado?.motivo ?? null,
      archivable: r.archivable,
      campos: r.filas.map((f) => ({
        id: f.id,
        estado: f.estado,
        conf: f.conf,
        banderas: f.banderas,
        ...(conTexto ? { valor: f.valor } : {}),
      })),
      firmas: r.firmas ?? [],
      desenlace: r.desenlace,
      fallos: r.fallos,
      error: r.error ?? null,
    }));
    fs.writeFileSync(path.resolve(salidaJson), JSON.stringify({ totales, imagenes: paraJson }, null, 2), 'utf8');
    console.log(`JSON: ${path.resolve(salidaJson)}`);
  }
  if (salidaForma) {
    // r16 (I5 / M3 / M5): artefacto de MEDICIÓN, solo forma — sin valores leídos (regla 6).
    const formas = resultados.map((r) => r.forma).filter((f): f is FormaImagen => !!f);
    const campos = formas.flatMap((f) => f.campos);
    const guiados = campos.filter((c) => c.guia === 'guiado');
    const resumen = {
      imagenes: formas.length,
      guia_renglon: argOpt('--guia-renglon') ?? 'off',
      objetivos: campos.filter((c) => c.objetivo).length,
      objetivos_sin_zona: campos.filter((c) => c.sin_zona).length,
      guiado: campos.filter((c) => c.guia === 'guiado').length,
      confirmado: campos.filter((c) => c.guia === 'confirmado').length,
      incoherente: campos.filter((c) => c.guia === 'incoherente').length,
      sin_renglon: campos.filter((c) => c.guia === 'sin_renglon').length,
      delta_y: guiados.map((c) => c.recorteDelta).filter((d): d is number => d !== null),
      cambios_estado: campos.filter((c) => c.estado !== c.estado_off).length,
      revision_a_ok: campos.filter((c) => c.estado_off === 'requiere_revision' && c.estado === 'ok').length,
      no_encontrado_a_revision: campos.filter((c) => c.estado_off === 'no_encontrado' && c.estado === 'requiere_revision').length,
      revisiones_nuevas: campos.filter((c) => c.estado === 'requiere_revision' && c.estado_off !== 'requiere_revision').length,
      cambios_valor: campos.filter((c) => c.cambio_valor_vs_off).length,
      falsos_ok: resultados.reduce((s, r) => s + r.falsosOk.length, 0),
      confirmado_solo_procedencia: campos.filter(
        (c) => c.guia === 'confirmado' && c.estado === c.estado_off && !c.cambio_valor_vs_off,
      ).length,
      guiado_sin_cambio_estado: guiados.filter((c) => c.estado === c.estado_off).length,
    };
    fs.writeFileSync(
      path.resolve(salidaForma),
      JSON.stringify({ arnes: 'verificar-impresos', resumen, imagenes: formas }, null, 2),
      'utf8',
    );
    console.log(`Forma: ${path.resolve(salidaForma)}`);
  }

  const fallidos = resultados.filter((r) => r.fallos.length > 0).length;
  process.exit(fallidos > 0 ? 1 : 0);
}

// Con `import.meta.main` para que el archivo se pueda IMPORTAR desde un test: las dos reglas
// de orientación (`ganaOrientacion`, `bastaParaCortar`) se fijan ahí, y sin el guard importar
// el arnés ejecutaba `principal()` y salía con código 2 por falta de flags.
if (import.meta.main) {
  principal().catch((e) => {
    console.error(e);
    process.exit(2);
  });
}
