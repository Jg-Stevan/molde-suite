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

import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  esMoldeUniversal,
  erroresMolde,
  type CampoUniversal,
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
import { binarizeNoLines, inkRatio } from '@molde-suite/scanner-core/molde/imageproc';
import { aplicarRespaldos } from '@molde-suite/scanner-core/molde/respaldos';
import {
  dictaminarCampo,
  evaluarValidaciones,
  limpiarValor,
  patronEfectivo,
  resolverRectCampo,
  umbralEfectivo,
  vocabDeRotulos,
  type RectResuelto,
} from '@molde-suite/scanner-core/molde/universal-engine';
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

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');

const LADO_PEDIDO = Number(arg('--lado'));
const LADO_OCR = Number.isFinite(LADO_PEDIDO) && LADO_PEDIDO > 0 ? LADO_PEDIDO : 1600; // §N.7; `--lado 1000` replica el canvas actual de la app
const PSM = '3';
const ORIENTACIONES: Grados[] = [90, 270, 0, 180];
const CONF_MIN_OK = 0.7; // solo diagnóstico; el umbral real lo aplica dictaminarCampo

type Grados = 0 | 90 | 180 | 270;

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
  falsosOk: string[];
  fallos: string[];
  error?: string;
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

function evaluarCampoTexto(campo: CampoUniversal, lineas: LineaOcr[], img: RGBA, rotulos?: string[]): ResultadoCampoUniversal {
  const W = img.w;
  const H = img.h;
  const banderas: string[] = [];
  const rr = resolverRectCampo(campo, lineas, W, H, undefined, rotulos);
  if (!esLecturaPorAncla(rr)) {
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
  const anclaRect = rr.ancla_rect;
  let texto: string | null = null;
  let conf: number | null = null;
  let extraccion: 'relacional' | 'zona' = 'relacional';
  if (campo.extraccion && campo.extraccion.modo !== 'rect') {
    const rel = valorRelacionalDe(campo, lineas, anclaRect, W, H);
    if (rel) {
      texto = rel.texto;
      conf = rel.conf;
    }
  }
  if (texto === null) {
    const ps = palabrasEnRect(lineas, rr.rect, W, H);
    const t = ps.map((p) => p.texto).join(' ').replace(/\s+/g, ' ').trim();
    texto = t || null;
    conf = confMedia(ps);
    extraccion = 'zona';
  }
  if (texto === null) {
    const ratio = tintaEnZona(img, rr.rect);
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
      rect: rr.rect,
      ancla_rect: anclaRect,
      fuente: rr.fuente ?? null,
      banderas,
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
    esFragmentoDeRotulo(texto, lineaDelAncla(lineas, anclaRect, W, H))
  ) {
    banderas.push('valor_es_rotulo');
  }
  const estado =
    banderas.includes('patron_no_cumple') || banderas.includes('patron_invalido')
      ? 'requiere_revision'
      : dictaminarCampo(false, campo.obligatorio === true, conf, banderas).estado;
  return {
    id: campo.id,
    etiqueta: campo.etiqueta,
    tipo: campo.tipo,
    pagina: campo.pagina ?? 1,
    estado,
    valor: texto,
    conf,
    rect: rr.rect,
    ancla_rect: anclaRect,
    fuente: rr.fuente ?? null,
    origen: 'lectura',
    banderas: [...banderas, `extraccion_${extraccion}`],
  };
}

function evaluarCampoFirma(campo: CampoUniversal, lineas: LineaOcr[], img: RGBA, rotulos?: string[]): ResultadoCampoUniversal {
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
  const ratio = tintaEnZona(img, rr.rect);
  const umbral = umbralEfectivo(campo);
  const hayTinta = ratio !== null && ratio >= umbral;
  // Mismas ramas que el motor: trazo claro → ok; banda 0,6–1,4× el umbral →
  // revisión honesta (un binario frío al borde miente por los dos lados);
  // vacío obligatorio con ancla localizada → firma_pendiente (archivable).
  let estado: ResultadoCampoUniversal['estado'];
  if (ratio !== null && ratio >= umbral * 1.4) {
    estado = 'ok';
    banderas.push('firma_con_tinta');
  } else if (ratio !== null && ratio >= umbral * 0.6) {
    estado = 'requiere_revision';
    banderas.push('umbral_al_borde');
  } else if (campo.obligatorio === true) {
    estado = 'firma_pendiente';
    banderas.push('firma_pendiente');
  } else {
    estado = 'no_encontrado';
    banderas.push('firma_ausente_opcional');
  }
  return {
    id: campo.id,
    etiqueta: campo.etiqueta,
    tipo: campo.tipo,
    pagina: campo.pagina ?? 1,
    estado,
    valor: hayTinta,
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
    const umbral = def ? umbralEfectivo(def) : 0.02;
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
      validaciones.some((v) => v.ok !== true) ||
      filas.some((f) => f.estado === 'requiere_revision'),
    obligatoriosFaltantes,
    banderas,
    tiempos: { render_ms: 0, ocr_ms: Math.round(ocrMs), motor_ms: Math.round(motorMs) },
    campos,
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
];

function falsosOk(molde: MoldeUniversal, filas: ResultadoCampoUniversal[]): string[] {
  const porId = new Map(molde.campos.map((c) => [c.id, c]));
  const out: string[] = [];
  for (const f of filas) {
    if (f.estado !== 'ok' || f.tipo !== 'texto') continue;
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
    if (!invalido) {
      const sucia = (f.banderas ?? []).filter((b) => BANDERAS_QUE_NIEGAN_OK.includes(b));
      if (sucia.length > 0) {
        out.push(`${f.id}[${sucia.join('+')}]`);
        continue;
      }
    }
    if (invalido) out.push(f.id);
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
    fallos: [],
  };
  try {
    const base = escalarLadoMayor(decodificar(path.join(carpetaAbs, archivo), deps), LADO_OCR);
    let mejor: Candidato | null = null;
    let mejorParcial: Candidato | null = null;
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
      if (!mejorParcial || (cand.hit?.hits ?? 0) > (mejorParcial.hit?.hits ?? 0)) mejorParcial = cand;
      if (exclusivo && (!mejor || (cand.hit?.hits ?? 0) > (mejor.hit?.hits ?? 0))) mejor = cand;
      if (exclusivo && (cand.hit?.hits ?? 0) >= 3) break; // suficiente para identificar
    }
    const elegido = mejor ?? mejorParcial;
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
    const filas = molde.campos.map((c) =>
      c.tipo === 'firma'
        ? evaluarCampoFirma(c, elegido.ocr.lineas, elegido.img, vocabDeRotulos(molde, c.pagina ?? 1))
        : evaluarCampoTexto(c, elegido.ocr.lineas, elegido.img, vocabDeRotulos(molde, c.pagina ?? 1)),
    );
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
    salida.filas = filas;
    salida.validaciones = validaciones;
    salida.falsosOk = falsosOk(molde, filas);

    const resumen = construirResumen(molde, filas, validaciones, elegido.hit, elegido.ocr.ms, performance.now() - motorT0);
    salida.veredicto = veredictoDeResumen(resumen);
    salida.autoGuardado = decidirAutoGuardado(
      { status: salida.veredicto.status, evaluacionMolde: resumen, procesadaVacia: false },
      true,
    );
    salida.archivable = procedeArchivadoAutomatico(salida.veredicto.status);
    salida.desenlace = clasificarDesenlace(resumen);

    if (salida.veredicto.status === 'RECHAZADA') salida.fallos.push('falso_rechazo');
    if (salida.falsosOk.length > 0) salida.fallos.push('falso_ok');
    if (salida.veredicto.status === 'OPTIMA' && !salida.autoGuardado.autoEnviar) salida.fallos.push('autoguardado_optima');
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
  const corpusAbs = corpus ? path.resolve(corpus) : '';
  const salidaMd = argOpt('--salida');
  const salidaJson = argOpt('--json')
    ?? (process.argv.includes('--json')
      ? path.join(process.env.TEMP ?? RAIZ, 'arnes-impresos.json')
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
        : cargarMolde(MOLDE_COMPROBANTE);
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
    };
    const ETIQUETA: Record<string, string> = { recibo_pago: 'recibo', comprobante_entrega: 'comprob' };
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
        if (!tipo) {
          censo.sinMolde.push(`${entrada.name}/${sub} (${n})`);
          continue;
        }
        censo.probadas += n;
      }
    }
    const moldePorTipo = new Map(
      Object.values(CARPETA_TIPO).map((t) => [t, cargarMolde(MOLDE_POR_TIPO[t].archivo)]),
    );
    for (const [carpeta, tipo] of Object.entries(CARPETA_TIPO)) {
      const molde = moldePorTipo.get(tipo)!;
      const otro = moldePorTipo.get(tipo === 'recibo_pago' ? 'comprobante_entrega' : 'recibo_pago')!;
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
      .filter((f) => /\.(jpe?g|png)$/i.test(f))
      .sort();
    if (imagenes.length === 0) {
      console.error(`Sin imágenes .jpg/.png en: ${t.dir}`);
      process.exit(2);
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
    falsosOk: resultados.filter((r) => r.fallos.includes('falso_ok')).length,
    errores: resultados.filter((r) => r.fallos.includes('error')).length,
    firmasPendientes: resultados.reduce((s, r) => s + (r.desenlace?.firmasPendientes.length ?? 0), 0),
    enRevision: resultados.filter((r) => r.veredicto?.status === 'EN_REVISION_HUMANA').length,
    advertidas: resultados.filter((r) => r.veredicto?.status === 'ADVERTENCIA').length,
    optimas: resultados.filter((r) => r.veredicto?.status === 'OPTIMA').length,
    msTotal: Math.round(performance.now() - t0),
  };
  console.log('─'.repeat(118));
  console.log(
    `RESUMEN: ${totales.identificadas}/${totales.imagenes} identificadas (≥2 anclas exclusivas: ${totales.exclusivas}) · ` +
      `rechazos: ${totales.rechazos} · falsos ok: ${totales.falsosOk} · errores: ${totales.errores} · ` +
      `ÓPTIMA/ADVERTENCIA/REVISIÓN: ${totales.optimas}/${totales.advertidas}/${totales.enRevision} · ` +
      `firmas pendientes: ${totales.firmasPendientes} · ${(totales.msTotal / 1000).toFixed(1)} s`,
  );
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
  filasMd.push('| papel | archivo | orient | OCR ms | identificado | anclas | otro molde | veredicto | auto-guardado | ok/total |');
  filasMd.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of resultados) {
    filasMd.push(
      `| ${r.carpeta} | ${r.archivo} | ${r.orientacion ?? '—'} | ${Math.round(r.ocrMs)} | ${r.identificado ? 'sí' : 'NO'} | ` +
        `${r.hit ? `${r.hit.hits}/${r.hit.minimo}` : '—'} | ${r.otro ? `${r.otro.hits}/${r.otro.minimo}` : '—'} | ` +
        `${r.veredicto?.status ?? (r.error ? 'ERROR' : '—')} | ${r.autoGuardado ? (r.autoGuardado.autoEnviar ? 'sí' : `no (${r.autoGuardado.motivo ?? '—'})`) : '—'} | ` +
        `${r.filas.filter((f) => f.estado === 'ok').length}/${r.filas.length} |`,
    );
  }
  const md = [
    '# Verificación impresa — corpus real (plan §O fase 6)',
    '',
    `- Corpus externo (no copiado al repo). Imágenes: ${totales.imagenes} (5 recibo de pago + 4 comprobante de entrega).`,
    `- Motor: Tesseract 4.0.0_fast (spa, PSM 3 y reintento PSM 6 si la identificación no sale) sobre lado mayor ${LADO_OCR} px; enderezado por orientación (la app usa warp de quad).`,
    `- Identificadas: ${totales.identificadas}/${totales.imagenes} · exclusivas: ${totales.exclusivas} · rechazos: ${totales.rechazos} · falsos ok: ${totales.falsosOk} · errores: ${totales.errores}.`,
    `- Veredictos ÓPTIMA/ADVERTENCIA/EN_REVISION_HUMANA: ${totales.optimas}/${totales.advertidas}/${totales.enRevision}. Firmas pendientes (ADVERTENCIA archivable): ${totales.firmasPendientes}.`,
    '',
    ...filasMd,
    '',
    'Criterio: un papel válido nunca sale RECHAZADA; las firmas en blanco son `firma_pendiente` (ADVERTENCIA archivable); ningún campo `ok` sin patrón cumplido.',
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
      desenlace: r.desenlace,
      fallos: r.fallos,
      error: r.error ?? null,
    }));
    fs.writeFileSync(path.resolve(salidaJson), JSON.stringify({ totales, imagenes: paraJson }, null, 2), 'utf8');
    console.log(`JSON: ${path.resolve(salidaJson)}`);
  }

  const fallidos = resultados.filter((r) => r.fallos.length > 0).length;
  process.exit(fallidos > 0 ? 1 : 0);
}

principal().catch((e) => {
  console.error(e);
  process.exit(2);
});