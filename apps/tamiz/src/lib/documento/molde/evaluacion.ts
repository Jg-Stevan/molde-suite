// ETAPA B (plan "interfaz única documento") — evaluación de MOLDES en el acta.
//
// Antes (FASE 0): solo el molde ACTIVO del operador se evaluaba tras el gate
// y su resumen era estrictamente ADITIVO (nadie lo mostraba). Ahora este
// módulo es el PUENTE Studio→Tamiz completo:
//
//   1. Registra el proveedor OCR de Tamiz en el motor compartido (una vez) y
//      siembra el catálogo empaquetado (molde/catalogo.ts) — la biblioteca no
//      empieza vacía en un dispositivo nuevo.
//   2. AUTO siempre: el ROUTER (molde/enrutamiento.ts) corre UNA pasada de OCR
//      compartida, prefiltra la biblioteca por anclas y evalúa COMPLETO solo al
//      mejor candidato (motor universal, modo ligero) — incluso habiendo molde
//      activo, que solo desempata y sirve de fallback si nadie responde.
//   3. El resumen marca `identificado` (qué plantilla es) y, si el molde leyó
//      algo y no es el documento reconocida, también `enrutado` (el veredicto
//      del acta deriva del MOLDE). Identificar ≠ aprobar: un documento
//      identificado puede salir RECHAZADA por campos obligatorios faltantes.
//
// FASE B2/B4 del blueprint DLA intactas: segunda opinión ONNX para casillas
// dudosas y bandera de presencia manuscrita (señales, nunca veredictos).

import { evaluarDocumentoUniversal, PISO_TINTA_FIRMA, umbralTinta } from '@molde-suite/scanner-core/molde/universal-engine';
import {
  votosRefPorPaginaDe,
  type MoldeUniversal,
  type ResultadoCampoUniversal,
  type ResultadoUniversal,
} from '@molde-suite/scanner-core/molde/universal-types';
import { evidenciaDeCampo } from '@molde-suite/scanner-core/molde/evidencia';
import { configurarProveedorOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { canvasDesdeDataUrl } from '@molde-suite/scanner-core/core/canvas-imagen';
import { leerFechaLocal } from './fecha-local';
import { evaluarIdentificacion } from '@molde-suite/scanner-core/molde/identificacion-molde';
import type { ResumenMoldeDocumento, ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import { proveedorOcrTamiz, ocrLines } from './ocr-proveedor';
import { lineasConHuecos } from '../ocr-huecos';
import { releerZonasEnAlta } from '../bridge/ocr-zonas';
import { fusionarPalabras, zonasReescalables } from '@molde-suite/scanner-core/molde/reescala-zonas';
import { binarizarConMargen } from '@molde-suite/scanner-core/molde/ocr-pagina';
import { moldeActivo, paginasEsperadasDe } from './registry';
import {
  candidatosDeSesion,
  debeEnrutar,
  elegirCandidato,
  ratioAnclasDe,
  sembrarMoldeDemo,
  UMBRAL_RUTA_ANCLAS,
} from './enrutamiento';
import '../dla/config';
import { leerFlags } from '../flags';
import { logger } from '../../logger';
import { sembrarCatalogo } from './catalogo';
import { moldePorNombre } from './almacen';

let proveedorRegistrado = false;

/** Lado mayor del canvas de evaluación: el 1600 decidido por el scorecard (§N.7).
 *  El `ancho: 1000` anterior (≈ lado 1333 en un vertical) identificaba lo mismo
 *  pero leía 24 de los 28 campos del corpus impreso; el coste medido es +40 % OCR. */
const LADO_EVALUACION = 1600;
function asegurarProveedor(): void {
  if (!proveedorRegistrado) {
    configurarProveedorOcr(proveedorOcrTamiz);
    proveedorRegistrado = true;
  }
}

/** Banderas agregadas (sin duplicar) de todos los campos del resultado. */
function banderasAgregadas(resultado: ResultadoUniversal): string[] {
  const set = new Set<string>();
  for (const c of resultado.paginas.flatMap((p) => p.campos)) {
    for (const b of c.banderas) set.add(b);
  }
  return [...set];
}

/** Filas por campo para el checklist universal (Etapa B) — la presentación
 *  (destacado/obligatorio/grupo/orden) viaja desde la DEFINICIÓN del molde
 *  por id. */
function filasDeCampos(molde: MoldeUniversal, resultado: ResultadoUniversal): ResumenMoldeCampo[] {
  const defPorId = new Map(molde.campos.map((c) => [c.id, c]));
  const filas = resultado.paginas.flatMap((p) => p.campos).map((c): ResumenMoldeCampo => {
    const def = defPorId.get(c.id);
    return {
      id: c.id,
      etiqueta: c.etiqueta,
      tipo: c.tipo,
      estado: c.estado,
      valor: c.valor,
      conf: c.conf,
      rect: c.rect,
      ancla_rect: c.ancla_rect ?? null,
      fuente: c.fuente ?? null,
      banderas: c.banderas ?? [],
      ...(def?.destacado ? { destacado: true } : {}),
      ...(def?.obligatorio ? { obligatorio: true } : {}),
      // v1.4.2: la declaración de manuscrito viaja desde la definición — el
      // overlay la necesita para pintar «hay trazo / no hay trazo».
      ...(def?.htr ? { htr: true } : {}),
      // v1.5.1: TINTA medida, no lectura. El overlay pinta «hay trazo / no hay
      // trazo» con el umbral que DECIDE: en firma el piso binario r23; en el resto
      // el piso de «tinta real» del motor (0,001 ≈ 20 px en la canónica). Sin
      // ratio (zona sin resolver) no se inventa.
      ...(typeof c.ratio === "number"
        ? {
            tinta:
              c.ratio >=
              (def?.tipo === "firma" || def?.firma_esperada === true ? PISO_TINTA_FIRMA : 0.001),
          }
        : {}),
      // RONDA #37 (visibilidad): el motor EMITÍA estas cifras y el puente las
      // tiraba. Se copian crudas —la presentación decide qué se muestra— para
      // que en el teléfono se pueda leer WHY cayó el campo, no solo que cayó.
      // `tinta` se conserva: el overlay pinta por el booleano, el forense por el
      // número. `umbral` es el EFECTIVO (firma → piso r23; resto → campo → herencia
      // → 0,02), el mismo que usó el motor, no el que escribió el dueño a mano.
      ...(typeof c.ratio === "number"
        ? {
            ratio: c.ratio,
            umbral: def ? umbralTinta(def, molde.herencia) : null,
          }
        : {}),
      ...(typeof c.ratio_rect === "number" ? { ratio_rect: c.ratio_rect } : {}),
      ...(typeof c.negro_rect === "number" ? { negro_rect: c.negro_rect } : {}),
      ...(typeof c.recorteEscala === "number" ? { recorteEscala: c.recorteEscala } : {}),
      // FASE 2 (plan `stoic-lake-swan`): cuánto se movió el recorte de tinta desde lo que
      // el molde declaró hasta la raya impresa del papel. Sin el número, «el papel mandó»
      // sería otra opinión del motor.
      ...(typeof c.recorteDelta === "number" ? { recorteDelta: c.recorteDelta } : {}),
      // Ronda #35: el negro de la BANDA es lo que negó el `ok` (bandera
      // `firma_fuera_de_papel`). Viaja para que el forense del teléfono pueda leer la
      // cifra de la guarda, no solo la bandera.
      ...(typeof c.negro_banda === "number" ? { negro_banda: c.negro_banda } : {}),
      ...(c.rect_muestra ? { rect_muestra: c.rect_muestra } : {}),
      // #74: el RECORTE con la palabra «Firma» dentro, el mismo que muestra la
      // tarjeta roja de Studio. Sale del motor con `previews: true` sobre la
      // fuente de tinta (el B/W de Tamiz). Desde 2026-12-07 viaja también en
      // campos de TEXTO: es la prueba visual que el diagnóstico de corrida
      // necesita para explicar un fallo («¿qué recortó?»). El motor ya lo genera.
      ...(c.crop
        ? { crop: c.crop, ...(c.crop_dims ? { crop_dims: c.crop_dims } : {}) }
        : {}),
      ...(c.candidatos && c.candidatos.length ? { candidatos: c.candidatos.length } : {}),
      ...(c.aproximada ? { aproximada: true } : {}),
      // FASE 4 (v3.2.0 — interfaz táctica): grupo/orden para la presentación
      // agrupada del checklist (Encabezado → Identificación → Cuerpo → Cierre).
      ...(def?.grupo ? { grupo: def.grupo } : {}),
      ...(def?.orden !== undefined ? { orden: def.orden } : {}),
      // Fase 3 (multipágina): página del campo — la UI filtra la verificación
      // a la página capturada (aditivo; sin declaración = una sola página).
      ...(def?.pagina !== undefined ? { pagina: def.pagina } : {}),
      // v3.4.0: procedencia del valor (lectura / respaldo / operador) — el
      // checklist puede marcar «derivado de …» sin confundirlo con OCR.
      ...(c.origen ? { origen: c.origen } : {}),
      ...(c.respaldo_de && c.respaldo_de.length > 0 ? { respaldo_de: c.respaldo_de } : {}),
      // v3.7.0 (plan de autonomía, fila #110): evidencia ajustada a la palabra,
      // DERIVADA del acta (módulo puro `evidenciaDeCampo`): qué palabra(s) se
      // usaron, su unión y si la lectura vino de la pasada global o de una
      // segunda pasada. Cero medición nueva: se ordena lo que ya viaja.
      evidencia: evidenciaDeCampo(c),
    };
  });
  volcarTinta(filas);
  return filas;
}

/** MEDICIÓN de los campos de tinta por consola (Fase 2, plan `stoic-lake-swan`).
 *  No es un canal de datos: `ui/forense.ts` escribe la línea legible que ninguna
 *  pantalla consume todavía (#49), así que en el dispositivo no había dónde leer
 *  `recorteDelta` ni qué señal movió la caja. Efímero y de solo lectura: no se
 *  persiste ni alimenta ningún veredicto (regla 6). */
function volcarTinta(filas: ResumenMoldeCampo[]): void {
  if (typeof window === 'undefined') return;
  for (const f of filas) {
    if (f.tipo === 'texto') continue;
    logger.info('[molde] tinta', {
      id: f.id,
      estado: f.estado,
      fuente: f.fuente ?? null,
      rect: f.rect
        ? `${f.rect.x.toFixed(3)},${f.rect.y.toFixed(3)},${f.rect.w.toFixed(3)},${f.rect.h.toFixed(3)}`
        : null,
      ...(typeof f.recorteDelta === 'number' ? { delta: f.recorteDelta } : {}),
      ...(typeof f.ratio === 'number' ? { ratio: f.ratio, umbral: f.umbral ?? null } : {}),
      banderas: f.banderas ?? [],
    });
  }
}

/**
 * GEOMETRÍA de la página evaluada (ronda #37). Es la respuesta a la pregunta que
 * el informe de auditoría NO podía responder desde la app —«¿se está corrigiendo la
 * perspectiva?»— y que hasta hoy había que medir por CDP: el motor calcula arnés,
 * encuadre y recorte por página, y `resumir` los tiraba. Se copian SOLO
 * las claves declaradas en el contrato: el acta se persiste, y filtrar aquí es lo
 * que impide que un campo nuevo del motor se cuele en el almacén sin decidirlo.
 */
function geometriaDe(resultado: ResultadoUniversal): ResumenMoldeDocumento['geometria'] {
  const p = resultado.paginas[0];
  if (!p) return undefined;
  return {
    pagina: p.pagina,
    ...(p.encuadre
      ? { encuadre: { ex: p.encuadre.ex, ey: p.encuadre.ey, anclas: p.encuadre.anclas, origen: p.encuadre.origen } }
      : {}),
    ...(p.arnes
      ? {
          arnes: {
            anclas: p.arnes.anclas,
            confProyeccion: p.arnes.confProyeccion,
            rescatados: p.arnes.rescatados,
            ...(typeof p.arnes.residuo === 'number' ? { residuo: p.arnes.residuo } : {}),
            ...(typeof p.arnes.votosRef === 'number' ? { votosRef: p.arnes.votosRef } : {}),
            ...(typeof p.arnes.votosIden === 'number' ? { votosIden: p.arnes.votosIden } : {}),
            ...(p.arnes.fuera?.length ? { fuera: [...p.arnes.fuera] } : {}),
          },
        }
      : {}),
    ...(p.recorte
      ? { recorte: { recortada: p.recorte.recortada, ...(p.recorte.lados ? { lados: [...p.recorte.lados] } : {}) } }
      : {}),
    ...(resultado.motivo ? { motivo: resultado.motivo } : {}),
  };
}

/** Datos MEDIDOS de la corrida que antes se quedaban en variables locales.
 *  Aditivos y opcionales: sin ellos el resumen no inventa cifras. */
export interface ExtrasResumen {
  ocrLineas?: number;
  ocrConf?: number | null;
  dimensiones?: [number, number];
  ocrMuestra?: string[];
}

/** Resumen LIGERO (sin previews de página) para el Documento — ahora con filas.
 *  EXPORTADO solo para el test de proyección (`tests/proyeccion-forense.test.ts`):
 *  este es el punto exacto donde el puente decidía qué datos del motor sobrevivían
 *  hasta el acta, y donde la ronda #36 perdió el diagnóstico por tercera vez. */
export function resumir(
  molde: MoldeUniversal,
  resultado: ResultadoUniversal,
  extras?: ExtrasResumen,
): ResumenMoldeDocumento {
  const banderas = banderasAgregadas(resultado)
    .filter((b) => !b.startsWith('forma_fill_'));
  const identificadores = molde.campos.filter((c) => c.obligatorio && c.esIdentificadorDestino);
  const llave = identificadores.find((c) => c.normalizador === 'alfanumerico_mayus');
  const cliente = identificadores.find((c) => c.normalizador === 'solo_digitos');
  return {
    moldeNombre: molde.nombre,
    ...(molde.envioAutomatico && identificadores.length === 2 && llave && cliente
      ? { entregaAutomatica: { version: molde.version, llaveCampo: llave.id, clienteCampo: cliente.id } }
      : {}),
    total: resultado.total,
    ok: resultado.ok_count,
    score: resultado.score,
    requiereRevision: resultado.requiere_revision,
    obligatoriosFaltantes: resultado.obligatorios_faltantes,
    banderas,
    tiempos: resultado.tiempos,
    ...(extras?.ocrLineas !== undefined ? { ocrLineas: extras.ocrLineas } : {}),
    ...(extras && 'ocrConf' in extras ? { ocrConf: extras.ocrConf ?? null } : {}),
    ...(extras?.dimensiones ? { dimensiones: extras.dimensiones } : {}),
    ...(extras?.ocrMuestra ? { ocrMuestra: extras.ocrMuestra } : {}),
    campos: filasDeCampos(molde, resultado),
    geometria: geometriaDe(resultado),
    enrutado: false,
    ...(molde.meta?.politica ? { politica: molde.meta.politica } : {}),
  };
}

/**
 * FASE B2 — segunda opinión ONNX sobre casillas dudosas. Requiere:
 *   - flag `dlaOnnx` activa (Panel DEV),
 *   - URL del modelo configurada (NEXT_PUBLIC_DLA_MODELO_CASILLAS).
 * Confirmación con confianza ≥ 0.7: el estado del campo se ajusta con la
 * bandera `onnx_segunda_opinion`. Sin modelo/sin sesión → no-op silencioso.
 */
async function segundaOpinionCasillas(
  canvas: HTMLCanvasElement,
  resultado: ResultadoUniversal,
): Promise<void> {
  if (!leerFlags().dlaOnnx) return;
  const url = process.env.NEXT_PUBLIC_DLA_MODELO_CASILLAS;
  if (!url) return;
  const dudosas = resultado.paginas
    .flatMap((p) => p.campos)
    .filter(
      (c) =>
        c.tipo === 'checkbox' &&
        c.estado === 'requiere_revision' &&
        c.rect,
    ) as (ResultadoCampoUniversal & { rect: NonNullable<ResultadoCampoUniversal['rect']> })[];
  if (dudosas.length === 0) return;
  try {
    const dla = await import('@jg-stevan/dla-onnx');
    const detector = await dla.crearDetectorCasillas();
    if (!detector) return;
    for (const c of dudosas) {
      const x0 = Math.max(0, Math.floor(c.rect.x * canvas.width));
      const y0 = Math.max(0, Math.floor(c.rect.y * canvas.height));
      const w = Math.min(canvas.width - x0, Math.ceil(c.rect.w * canvas.width));
      const h = Math.min(canvas.height - y0, Math.ceil(c.rect.h * canvas.height));
      if (w < 12 || h < 12) continue;
      const zona = document.createElement('canvas');
      zona.width = w;
      zona.height = h;
      zona.getContext('2d', { willReadFrequently: true })!.drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
      const detecciones = await detector.detectar(zona);
      const mejor = detecciones.sort((a, b) => b.conf - a.conf)[0];
      if (!mejor || mejor.conf < 0.7) continue;
      c.banderas.push('onnx_segunda_opinion');
      c.estado = mejor.marcada ? 'ok' : 'no_encontrado';
      c.valor = mejor.marcada;
    }
  } catch (e) {
    // La segunda opinión es ADITIVA: su falta jamás rompe la evaluación.
    logger.warn('[molde] segunda opinión ONNX no disponible', { mensaje: (e as Error).message });
  }
}

/**
 * ETAPA B — evalúa el mejor molde sobre la foto procesada del acta.
 *  · AUTO siempre: el ROUTER elige de la biblioteca (prefiltro por anclas con
 *    UNA pasada de OCR compartida; evaluación completa solo al mejor). Con
 *    molde ACTIVO gana el activo ante empate de ratio y se usa como fallback
 *    si ningún candidato responde (ratio < UMBRAL_RUTA_ANCLAS).
 *  · Fase 4: esa pasada de OCR alimenta también al motor (`opts.lineas`) y,
 *    si la binarizada no lee nada, se mide un A/B contra `fotoOcr` (original).
 *  · #70 (paridad Studio): con `fotoOriginal` utilizable el OCR y el motor analizan
 *    el ORIGINAL y `fotoProcesada` (B/W) viaja como `canvasesBw` — la fuente de
 *    tinta de las firmas—, con `previews: true` para que el acta tenga el mismo
 *    recorte con «Firma» dentro que muestra Studio.
 *  · Devuelve null cuando no hay moldes ni activo — el pipeline no cambia
 *    nada (honesto).
 */
export async function evaluarMoldeEnActa(
  fotoProcesada: string,
  /**
   * RONDA #37 (#70, paridad con Molde Studio): la MISMA geometría sin binarizar
   * (`fotoOcr` del pipeline). Studio evalúa el ORIGINAL y pasa el filtro B/W al
   * motor como fuente de tinta (`opts.canvasesBw`); Tamiz hacía lo inverso —
   * evaluaba la B/W como si fuera el original—, así que el anclaje, las líneas y
   * la tinta del acta salían de píxeles distintos a los de la verificación del
   * dueño. Con `fotoOriginal` se invierte el sentido: se analiza el original y
   * `fotoProcesada` alimenta los recortes de tinta. Sin ella, comportamiento
   * idéntico al de siempre (se evalúa la binarizada).
   */
  opciones?: {
    fotoOriginal?: string;
    /** SEÑAL DE RECORTE del pipeline (`esquinasDeActa` sobre SU imagen): la misma
     *  que mide Studio en `normalizarPagina`. Alimenta el tope de escala del
     *  arnés (`arnes_escala_por_recorte`). Aditiva: ausente = topes históricos. */
    recorte?: { recortada: boolean; lados?: string[] };
  },
): Promise<ResumenMoldeDocumento | null> {
  if (!leerFlags().evaluacionMolde) return null;
  asegurarProveedor();
  // AUTO: la biblioteca empaquetada se siembra sola (una vez por
  // CATALOGO_VERSION); el demo «RECIBO DE LUZ» queda como respaldo si la
  // siembra no dejó nada (offline en el primer arranque).
  await sembrarCatalogo();
  await sembrarMoldeDemo();
  const moldes = await candidatosDeSesion();
  if (moldes.length === 0) return null;

  const t0 = performance.now();
  const canvas = await canvasDesdeDataUrl(fotoProcesada, { maxLado: LADO_EVALUACION });
  const renderMs = Math.round(performance.now() - t0);

  // PARIDAD Studio (#70): la imagen que se ANALIZA es la original; la binarizada
  // pasa como `canvasesBw`, la fuente de la que el motor recorta y mide la TINTA
  // (`fuenteParaTinta` exige las MISMAS dims en ambas, si no, degrada a original
  // — el comportamiento de siempre). `fotoProcesada` y `fotoOcr` salen del mismo
  // quad y del mismo ancho de salida, así que las dims coinciden; el check no es
  // ceremonia: con dims distintas el motor ignoraría el B/W y el recorte de la
  // firma volvería a medirse sobre píxeles de otra escala.
  let canvasAnalisis = canvas;
  let canvasTinta: HTMLCanvasElement | null = null;
  if (opciones?.fotoOriginal) {
    try {
      const original = await canvasDesdeDataUrl(opciones.fotoOriginal, { maxLado: LADO_EVALUACION });
      if (original.width === canvas.width && original.height === canvas.height) {
        canvasAnalisis = original;
        canvasTinta = canvas;
      } else {
        logger.warn('[molde] original y B/W no calzan de dims: se analiza la binarizada', {
          bw: `${canvas.width}x${canvas.height}`,
          original: `${original.width}x${original.height}`,
        });
      }
    } catch (e) {
      // Aditivo: sin original legible se evalúa la binarizada como siempre.
      logger.warn('[molde] no se pudo decodificar la foto original (se usa la binarizada)', {
        mensaje: (e as Error).message,
      });
    }
  }

  // El mapa OCR seleccionado por el router alimenta el prefiltro por
  // anclas, la telemetría de ratios y —vía opts.lineas— al motor, que ya NO
  // lanza un segundo Tesseract de página completa (Fase 4: menos latencia).
  // Plan 2026-11-29: el reuso de líneas del cascade RapidOCR se retiró con el
  // motor único — el router lee con SU Tesseract (mismo motor, worker caliente).
  const tOcr = performance.now();
  let ocr = await ocrLines(canvasAnalisis);
  // En escaneos ya binarizados el segundo filtrado puede borrar párrafos.
  // Comparar mapas completos sobre la misma página, sin mezclar lecturas.
  if (ocr.lines.length < 10 && moldes.length) {
    const elegir = (mapa: typeof ocr) =>
      elegirCandidato(moldes, mapa.lines, canvasAnalisis.width, canvasAnalisis.height);
    const base = elegir(ocr);
    try {
      const directo = await ocrLines(canvasAnalisis, { psm: '3' });
      const alterno = elegir(directo);
      if (alterno?.identificacion && (!base?.identificacion || base.molde === alterno.molde) &&
          alterno.identificacion.hits > (base?.identificacion?.hits ?? 0) &&
          directo.lines.length > ocr.lines.length) ocr = directo;
    } catch {
      logger.warn('[molde] no se pudo comparar el OCR directo, se conserva el mapa inicial');
    }
  }
  const ocrRouterMs = Math.round(performance.now() - tOcr);

  // Telemetría de ratios ANTES de elegir: así se ve por qué la identificación
  // elige un molde u otro (y dónde empatan dos plantillas del mismo papel).
  const activo = moldeActivo();
  const ratios = moldes.map((m) => ({
    nombre: m.nombre,
    ratio: ratioAnclasDe(m, ocr.lines, canvasAnalisis.width, canvasAnalisis.height),
  }));
  // Telemetría SIEMPRE (también con molde activo): así se ve por qué la
  // identificación da 0 % — el ratio de anclas de cada molde sobre el OCR real.
  logger.info('[molde] ratio de anclas por molde', {
    ocrMs: ocrRouterMs,
    lineas: ocr.lines.length,
    activo: activo?.nombre ?? null,
    ratios,
  });
  // AUTO siempre (2026-11-27): el ROUTER decide incluso habiendo molde activo.
  // El activo no se salta la identificación — `candidatosDeSesion` lo pone
  // primero y `elegirCandidato` compara con `>` estricto, así que DESEMPATA a
  // igual ratio; y si ningún candidato responde (ratio < UMBRAL_RUTA_ANCLAS) se
  // evalúa el activo igualmente, que es el comportamiento de siempre (el
  // escape hatch del difunto `public/moldes/LEEME.md`: usar una variante como molde
  // activo explícito).
  const candidato = elegirCandidato(moldes, ocr.lines, canvasAnalisis.width, canvasAnalisis.height);
  const molde = candidato?.molde ?? activo;
  if (!molde) return null; // biblioteca vacía: comportamiento de siempre
  const identificado = candidato != null;
  logger.info(identificado ? '[molde] candidato del router' : '[molde] sin candidato: se usa el molde activo', {
    nombre: molde.nombre,
    ratioAnclas: candidato ? Math.round(candidato.ratioAnclas * 100) / 100 : null,
    // v3.4.0: identificación por anclas EXCLUSIVAS del documento (contadas en
    // el OCR, no por ratio de campos). Con `null` el molde no declara
    // `identificacion` y se usó la ruta legacy.
    identificacion: candidato?.identificacion
      ? {
          hits: candidato.identificacion.hits,
          minimo: candidato.identificacion.minimo,
          encontradas: candidato.identificacion.encontradas,
        }
      : null,
  });

  // OPCIONES COMUNES a todas las evaluaciones de esta foto (#70):
  //  · `previews: true` → el motor emite `rect_muestra` y el `crop` con la palabra
  //    «Firma» dentro, que es EXACTAMENTE la tarjeta que el dueño ve en Studio.
  //    Con `false` el recorte era inalcanzable por contrato (`:1324 continue`).
  //  · `canvasesBw` → la tinta de firmas/manuscritos se mide sobre el filtro de
  //    Tamiz, no sobre el lienzo analizado.
  //  · `recortes` → la señal de `esquinasDeActa` (hoja cortada = escala legítima).
  const senalRecorte = opciones?.recorte
    ? { recortada: opciones.recorte.recortada, ...(opciones.recorte.lados ? { lados: opciones.recorte.lados } : {}) }
    : undefined;
  // VOTOS DE REFERENCIA del contrato (plan `stoic-lake-swan` F1): Studio derivó el OCR
  // de SU hoja de referencia y lo dejó dentro del molde como `geometriaRef`. Hasta hoy
  // Tamiz no los armaba nunca (`refPaginas` llegaba `undefined`), así que el arnés solo
  // podía votar con las anclas dibujadas — y en un pie de página sin rótulos a la
  // derecha eso es extrapolar: la tinta jamás se reubicaba en el teléfono.
  const refPaginas = votosRefPorPaginaDe(molde);
  const optsComunes = {
    leerManuscrito: leerFechaLocal,
    previews: true,
    ...(canvasTinta ? { canvasesBw: [canvasTinta] } : {}),
    ...(senalRecorte ? { recortes: [senalRecorte] } : {}),
    htrConfDictamen: leerFlags().htrConfDictamen,
    // r16: kill-switch de la guía de renglón (default OFF en flags.ts). Se pasa tal
    // cual al motor — sin la opción, la salida es byte-idéntica al baseline.
    guiaRenglones: leerFlags().guiaRenglones,
  };
  logger.info('[molde] condición de análisis (paridad Studio)', {
    analiza: canvasTinta ? 'original' : 'binarizada',
    dims: `${canvasAnalisis.width}x${canvasAnalisis.height}`,
    tinta_bw: Boolean(canvasTinta),
    recorte: senalRecorte ?? null,
    previews: true,
    votosRef: (refPaginas ?? []).reduce((n, v) => n + (v?.length ?? 0), 0),
  });

  let resultado = await evaluarDocumentoUniversal(
    [canvasAnalisis],
    molde,
    molde.nombre,
    undefined,
    renderMs,
    { ...optsComunes, lineas: ocr.lines, ocrConf: ocr.conf ?? undefined, refPaginas },
  );
  // Tiempos honestos del resumen: el OCR del router corre una sola vez; sus
  // ms suman al ocr_ms que el motor ya no mide (usó las líneas reutilizadas).
  resultado.tiempos.ocr_ms = Math.round(resultado.tiempos.ocr_ms + ocrRouterMs);

  // E14 (plan §5): entre HERMANOS del mismo `documento` (recibo impreso vs
  // variante htr A/B/C) las anclas empatan porque es el mismo papel — decide
  // la EVIDENCIA sobre el MISMO OCR: gana el molde que VERIFICA más
  // obligatorios. Una variante manuscrita pierde con texto impreso (sus
  // lecturas nacen «requiere revisión») y una impresa pierde con manuscrito.
  // Sin diferencia ESTRICTA se queda el del router (desempate del activo).
  // v3.4.0: un hermano también entra por IDENTIFICACIÓN EXCLUSIVA propia —
  // con la ruta nueva el ratio de anclas puede ser 0 y aun así ser el molde
  // correcto del mismo papel.
  let moldeFinal = molde;
  let ratioFinal = candidato?.ratioAnclas ?? null;
  if (identificado && molde.documento) {
    const hermanos = moldes
      .filter(
        (m) =>
          m.nombre !== molde.nombre &&
          m.documento === molde.documento &&
          ((ratios.find((r) => r.nombre === m.nombre)?.ratio ?? 0) >= UMBRAL_RUTA_ANCLAS ||
            evaluarIdentificacion(m, ocr.lines)?.identificado === true),
      )
      .sort(
        (a, b) =>
          (ratios.find((r) => r.nombre === b.nombre)?.ratio ?? 0) -
          (ratios.find((r) => r.nombre === a.nombre)?.ratio ?? 0),
      );
    const hermano = hermanos[0];
    if (hermano) {
      const obligatoriosOk = (m: MoldeUniversal, r: ResultadoUniversal): number => {
        const ids = new Set(m.campos.filter((c) => c.obligatorio === true).map((c) => c.id));
        return r.paginas
          .flatMap((p) => p.campos)
          .filter((c) => ids.has(c.id) && c.estado === 'ok').length;
      };
      try {
        const alt = await evaluarDocumentoUniversal(
          [canvasAnalisis],
          hermano,
          hermano.nombre,
          undefined,
          renderMs,
          { ...optsComunes, lineas: ocr.lines, ocrConf: ocr.conf ?? undefined, refPaginas: votosRefPorPaginaDe(hermano) },
        );
        alt.tiempos.ocr_ms = Math.round(alt.tiempos.ocr_ms + ocrRouterMs);
        const okA = obligatoriosOk(molde, resultado);
        const okB = obligatoriosOk(hermano, alt);
        logger.info('[molde] desempate por evidencia entre hermanos (multipágina)', {
          hermanos: [molde.nombre, hermano.nombre],
          obligatoriosOk: { [molde.nombre]: okA, [hermano.nombre]: okB },
          elegido: okB > okA ? hermano.nombre : molde.nombre,
        });
        if (okB > okA) {
          resultado = alt;
          moldeFinal = hermano;
          ratioFinal = ratios.find((r) => r.nombre === hermano.nombre)?.ratio ?? null;
        }
      } catch (e) {
        // El desempate es ADITIVO: su fallo jamás cambia el resultado del router.
        logger.warn('[molde] desempate entre hermanos falló (se conserva el del router)', {
          mensaje: (e as Error).message,
        });
      }
    }
  }

  // A/B MEDIDO (Fase 4): binarizada sin NINGUNA lectura → reintento sobre la
  // geometría original (`fotoOcr`). Solo se adopta si mejora; la comparación
  // queda en consola. Sin tocar umbrales de enrutado.
  // #70: con paridad activa el camino YA analiza el original (y la B/W va como
  // tinta), así que el reintento quedaría evaluando lo mismo dos veces — se
  // reserva para cuando no hubo original utilizable.
  let canvasFuente = canvasAnalisis;
  if (opciones?.fotoOriginal && canvasAnalisis === canvas && resultado.ok_count === 0) {
    try {
      const canvasAlt = await canvasDesdeDataUrl(opciones.fotoOriginal, { maxLado: LADO_EVALUACION });
      const alt = await evaluarDocumentoUniversal(
        [canvasAlt],
        moldeFinal,
        moldeFinal.nombre,
        undefined,
        renderMs,
        { ...optsComunes, refPaginas: votosRefPorPaginaDe(moldeFinal) },
      );
      const elegido = alt.ok_count > resultado.ok_count || alt.score > resultado.score ? 'original' : 'binarizada';
      logger.info('[molde] A/B binarizada vs original', {
        molde: moldeFinal.nombre,
        binarizada: { score: resultado.score, ok: resultado.ok_count, total: resultado.total },
        original: { score: alt.score, ok: alt.ok_count, total: alt.total },
        elegido,
      });
      if (elegido === 'original') {
        resultado = alt;
        canvasFuente = canvasAlt;
      }
    } catch (e) {
      // El A/B es aditivo: su fallo jamás cambia el resultado de la binarizada.
      logger.warn('[molde] A/B con la foto original falló (se conserva la binarizada)', {
        mensaje: (e as Error).message,
      });
    }
  }

  // SONDEO DE RESOLUCIÓN (2026-12-07): si quedaron obligatorios SIN verificar, la
  // página se vuelve a leer con un render mayor (2200) sobre la MISMA foto. La
  // captura real tiene resolución de sobra (lado 3000+) y la fila que Tesseract
  // pierde a 1600 —pie pegado al borde, contraste bajo— reaparece con glifos más
  // grandes. Es el mismo patrón que el A/B de arriba: UNA lectura por
  // configuración y se adopta la que MÁS verificó, nunca «se completa» el mapa de
  // otra pasada (doctrina de una sola pasada).
  // Sin faltantes no cuesta nada.
  let ocrUsado = ocr;
  // La binarización puede unir caracteres pequeños. Probar el original del
  // mismo cuadro solo si falla texto impreso. Mantener juntos mapa y lectura.
  const camposIniciales = resultado.paginas.flatMap(p => p.campos);
  if (canvasTinta && camposIniciales.some(c => c.estado !== 'ok' &&
      moldeFinal.campos.some(f => f.id === c.id && f.tipo === 'texto' && f.obligatorio && !f.htr))) {
    try {
      const directo = await ocrLines(canvasAnalisis, { psm: '3' });
      const ruta = elegirCandidato(moldes, directo.lines, canvasAnalisis.width, canvasAnalisis.height);
      if (ruta?.identificacion && ruta.molde === moldeFinal) {
        const alt = await evaluarDocumentoUniversal([canvasAnalisis], moldeFinal, moldeFinal.nombre,
          undefined, renderMs, { ...optsComunes, lineas: directo.lines, ocrConf: directo.conf ?? undefined,
            refPaginas: votosRefPorPaginaDe(moldeFinal) });
        const conservaDestino = moldeFinal.campos.filter(f => f.esIdentificadorDestino).every(f => {
          const anterior = camposIniciales.find(c => c.id === f.id);
          return anterior?.estado !== 'ok' || alt.paginas.flatMap(p => p.campos).some(c =>
            c.id === f.id && c.estado === 'ok' && c.valor === anterior.valor);
        });
        if (conservaDestino && alt.obligatorios_faltantes.length < resultado.obligatorios_faltantes.length &&
            alt.ok_count > resultado.ok_count) {
          resultado = alt;
          ocrUsado = directo;
        }
      }
    } catch {
      logger.warn('[molde] no se pudo verificar el texto del original');
    }
  }
  if (resultado.obligatorios_faltantes.length > 0) {
    const LADO_ALTA = 2200;
    try {
      const fuenteHi = opciones?.fotoOriginal ?? fotoProcesada;
      const canvasHi = await canvasDesdeDataUrl(fuenteHi, { maxLado: LADO_ALTA });
      const tHi = performance.now();
      const ocrHi = await ocrLines(canvasHi, { lado: LADO_ALTA });
      const ocrHiMs = Math.round(performance.now() - tHi);
      // La TINTA de la pasada alta se mide sobre su propio B/W (mismas dims que
      // canvasHi): reutilizar la binarizada de 1600 haría que el motor la ignore
      // por dims distintas y las firmas caerían a «sin medición» — medido en la
      // 03: la pasada alta leía forma_pago pero descalificaba firma_emisor.
      const tintaHi = binarizarConMargen(canvasHi, 0);
      const optsHi = { ...optsComunes };
      if (tintaHi) optsHi.canvasesBw = [tintaHi];
      else delete (optsHi as { canvasesBw?: HTMLCanvasElement[] }).canvasesBw;
      const alt = await evaluarDocumentoUniversal(
        [canvasHi],
        moldeFinal,
        moldeFinal.nombre,
        undefined,
        renderMs,
        { ...optsHi, lineas: ocrHi.lines, ocrConf: ocrHi.conf ?? undefined, refPaginas: votosRefPorPaginaDe(moldeFinal) },
      );
      alt.tiempos.ocr_ms = Math.round(alt.tiempos.ocr_ms + ocrHiMs);
      const faltanBase = resultado.obligatorios_faltantes.length;
      const faltanAlt = alt.obligatorios_faltantes.length;
      const elegidoHi =
        faltanAlt < faltanBase || (faltanAlt === faltanBase && alt.ok_count > resultado.ok_count);
      const noOk = (r: ResultadoUniversal): string =>
        r.paginas
          .flatMap((p) => p.campos)
          .filter((c) => c.estado !== 'ok')
          .map((c) => `${c.id}=${c.estado}${typeof c.valor === 'string' ? `(${c.valor})` : ''}`)
          .join(' ; ');
      logger.info('[molde] sondeo de resolución (1600 → 2200)', {
        molde: moldeFinal.nombre,
        base: `faltantes=${faltanBase} ok=${resultado.ok_count} lineas=${ocr.lines.length} · ${noOk(resultado)}`,
        alta: `faltantes=${faltanAlt} ok=${alt.ok_count} lineas=${ocrHi.lines.length} · ${noOk(alt)}`,
        elegido: elegidoHi ? 'alta' : 'base',
      });
      if (elegidoHi) {
        resultado = alt;
        canvasFuente = canvasHi;
        ocrUsado = ocrHi;
      }
    } catch (e) {
      // Aditivo: su fallo jamás cambia el resultado de la pasada de 1600.
      logger.warn('[molde] sondeo de resolución falló (se conserva la lectura de 1600)', {
        mensaje: (e as Error).message,
      });
    }
  }

  // REESCALADO DE ZONAS DE BAJA CONFIANZA (2026-12-08, medido en el A56): el techo
  // de 1600 deja bandas de texto de 26-160 px de ancho y cuatro campos salían
  // `no_encontrado` con el rótulo impreso perfectamente visible. El sondeo de
  // página de arriba es en bloque (gana el veredicto que más verifica), así que
  // aquí se amplía SOLO la banda dudosa a 1900 px y su lectura reemplaza las
  // palabras de esa zona en el mapa (conservando el rótulo de la línea): el
  // motor sigue viendo UN mapa coherente, medido a más píxeles en las partes
  // que lo pedían. Se adopta solo si no empeora (mismo criterio que el sondeo);
  // si la releída no trae texto, el mapa queda intacto.
  if (leerFlags().reescalaZonas) {
    const sospechosas = zonasReescalables(resultado, moldeFinal, { anchoPaginaPx: canvasFuente.width });
    if (sospechosas.length > 0) {
      try {
        const fuente = opciones?.fotoOriginal ?? fotoProcesada;
        const base = { faltantes: resultado.obligatorios_faltantes.length, ok: resultado.ok_count };
        const { relecturas, saltadas, ms } = await releerZonasEnAlta(canvasFuente, fuente, sospechosas, ocrUsado.lines);
        // Fusión QUIRÚRGICA: la releída de la palabra reemplaza solo las palabras
        // dentro de su caja y conserva el rótulo de la línea (reemplazar la línea
        // entera rompería las anclas de los otros campos impresos en ella).
        const fusion = fusionarPalabras(ocrUsado.lines, relecturas);
        let reescalado: { faltantes: number; ok: number } | 'sin fusión' = 'sin fusión';
        let intento: string[] = [];
        let gana = false;
        if (fusion !== ocrUsado.lines) {
          const alt = await evaluarDocumentoUniversal(
            [canvasFuente],
            moldeFinal,
            moldeFinal.nombre,
            undefined,
            renderMs,
            {
              ...optsComunes,
              lineas: fusion,
              ocrConf: ocrUsado.conf ?? undefined,
              refPaginas: votosRefPorPaginaDe(moldeFinal),
            },
          );
          alt.tiempos.ocr_ms = Math.round(alt.tiempos.ocr_ms + ms);
          // Cómo quedó CADA zona releída en la re-evaluación: sin esto, un
          // `adoptado:false` es indistinguible entre «no cambió nada» y «cambió
          // pero otra cosa empeoró» (regla 4 del diagnóstico).
          const porId = new Map(alt.paginas.flatMap((p) => p.campos).map((c) => [c.id, c]));
          intento = sospechosas.map((z) => {
            const c = porId.get(z.id);
            return `${z.etiqueta}=${c?.estado ?? '?'}:${c?.conf ?? 'null'}`;
          });
          const antesOk = new Map(resultado.paginas.flatMap((p) => p.campos).map((c) => [c.id, c]));
          for (const c of alt.paginas.flatMap((p) => p.campos)) {
            if (antesOk.get(c.id)?.estado === 'ok' && c.estado !== 'ok') {
              intento.push(`cayó ${c.etiqueta}=${c.estado}`);
            }
          }
          reescalado = { faltantes: alt.obligatorios_faltantes.length, ok: alt.ok_count };
          gana = reescalado.faltantes < base.faltantes || (reescalado.faltantes === base.faltantes && reescalado.ok > base.ok);
          if (gana) {
            const ids = new Set(sospechosas.map((z) => z.id));
            for (const c of alt.paginas.flatMap((p) => p.campos)) {
              if (ids.has(c.id)) c.banderas.push('zona_reescalada');
            }
            resultado = alt;
            ocrUsado = { ...ocrUsado, lines: fusion };
          }
        }
        // Se cuenta SIEMPRE que hubo sospechosos, también cuando la releída no
        // alcanzó a cambiar el mapa: sin este log el intento es invisible y la
        // zona queda dudosa sin explicación (regla 4).
        logger.info('[molde] reescalado de zonas (1900 px)', {
          molde: moldeFinal.nombre,
          sospechosas: sospechosas.map((z) => `${z.etiqueta}=${z.estado}:${Math.round(z.px ?? 0)}px`),
          relecturas: relecturas.length,
          saltadas,
          base,
          reescalado,
          intento,
          adoptado: gana,
          ms,
        });
      } catch (e) {
        // Aditivo: el reescalado jamás puede tumbar la lectura de la pasada base.
        logger.warn('[molde] reescalado de zonas no disponible (se conserva la lectura base)', {
          mensaje: (e as Error).message,
        });
      }
    }
  }

  await segundaOpinionCasillas(canvasFuente, resultado);
  const resumen = resumir(moldeFinal, resultado, {
    ocrLineas: ocrUsado.lines.length,
    ocrConf: ocrUsado.conf,
    dimensiones: [canvasFuente.width, canvasFuente.height],
    // La muestra viaja con el aire medido entre palabras: el motor leyó dos
    // etiquetas en un renglón y el diagnóstico debe poder ver el hueco del papel.
    ocrMuestra: lineasConHuecos(ocrUsado.lines.slice(0, 12)),
  });
  // AUTO: la IDENTIFICACIÓN es un hecho medido, independiente del VEREDICTO.
  // Vive aunque `debeEnrutar` diga false — es lo que autoriza a la
  // VERIFICACIÓN DOCUMENTAL listar los campos del molde y al banner nombrarlo.
  resumen.identificado = identificado;
  if (ratioFinal != null) resumen.ratioAnclas = ratioFinal;
  if (candidato?.identificacion) {
    resumen.identificacionAnclas = {
      hits: candidato.identificacion.hits,
      minimo: candidato.identificacion.minimo,
      encontradas: candidato.identificacion.encontradas,
      faltantes: candidato.identificacion.faltantes,
    };
  }
  resumen.paginasDelMolde = paginasEsperadasDe(moldeFinal);
  // Telemetría honesta del puente (visible en consola DEV): qué leyó el
  // motor universal y por qué estado va cada campo.
  logger.info('[molde] resumen del motor universal', {
    molde: moldeFinal.nombre,
    score: resultado.score,
    ok: resultado.ok_count,
    total: resultado.total,
    obligatoriosFaltantes: resultado.obligatorios_faltantes,
    campos: resultado.paginas
      .flatMap((p) => p.campos)
      .map(
        (c) =>
          `${c.etiqueta}=${c.estado}${typeof c.valor === 'string' && c.valor ? `(${c.valor})` : ''}${c.banderas.length > 0 ? `[${c.banderas.join('|')}]` : ''} rect=${c.rect ? `${c.rect.x.toFixed(3)},${c.rect.y.toFixed(3)},${c.rect.w.toFixed(3)},${c.rect.h.toFixed(3)}` : 'null'} fuente=${c.fuente ?? 'null'} ratio=${c.ratio != null ? c.ratio.toFixed(3) : 'null'} conf=${c.conf != null ? c.conf.toFixed(2) : 'null'}`,
      ),
  });

  // FASE B4 (blueprint DLA): PRESENCIA de manuscrito (D-FINE) — señal
  // agregada en el resumen, JAMÁS lectura de texto (el HTR sigue siendo
  // revisión humana). null detector = bandera ausente (Nivel 1).
  const banderaManuscrito = await banderaManuscritoSiDisponible(canvasFuente);
  if (banderaManuscrito) resumen.banderas.push(banderaManuscrito);

  // ETAPA B — ¿el molde se convierte en el VEREDICTO del acta? Lo decide
  // `debeEnrutar` (lectura de texto del motor).
  // Dueño 2026-12-04: se cuenta SOLO el texto leído. El `ok_count` del motor
  // incluye las firmas, y la tinta se decide por densidad — sobre una hoja sin
  // documento el speckle daba `ok` en una firma, eso autorizaba el ruteo y la
  // pantalla mostraba los campos del molde sobre una foto de la mesa vacía.
  const okTexto = resultado.paginas
    .flatMap((p) => p.campos)
    .filter((c) => c.estado === 'ok' && typeof c.valor === 'string' && c.valor.trim() !== '').length;
  if (debeEnrutar(okTexto)) {
    resumen.enrutado = true;
    logger.info('[molde] acta ENRUTADA al molde', {
      nombre: moldeFinal.nombre,
      score: resultado.score,
      ok: resultado.ok_count,
      okTexto,
      total: resultado.total,
    });
  }
  return resumen;
}

/**
 * Fase 3 (multipágina real): evalúa el molde contra TODAS las fotos del
 * documento en UNA pasada — el motor universal ya itera páginas
 * (`evaluarDocumentoUniversal(canvases[])`). Devuelve el resumen con
 * `enrutado: true` (el lote ES el veredicto del documento) o null sin molde /
 * con el flag apagado — el llamador conserva el veredicto de la página.
 *
 * AUTO: `moldeIdentificado` es el nombre del molde que eligió el router en la
 * primera página. Se busca en la biblioteca (`moldePorNombre`) y solo si no
 * está se cae al ACTIVO — si no, un documento de 1 página identificaría
 * «RECIBO DE PAGO» y el lote pediría las páginas del molde electoral.
 */
export async function evaluarMoldeMultipagina(
  fotosProcesadas: string[],
  moldeIdentificado?: string | null,
): Promise<ResumenMoldeDocumento | null> {
  if (!leerFlags().evaluacionMolde) return null;
  asegurarProveedor();
  const molde = (moldeIdentificado ? await moldePorNombre(moldeIdentificado) : null) ?? moldeActivo();
  if (!molde || fotosProcesadas.length === 0) return null;
  const t0 = performance.now();
  const canvases = await Promise.all(
    fotosProcesadas.map((foto) => canvasDesdeDataUrl(foto, { maxLado: LADO_EVALUACION })),
  );
  const renderMs = Math.round(performance.now() - t0);
  const resultado = await evaluarDocumentoUniversal(
    canvases,
    molde,
    molde.nombre,
    undefined,
    renderMs,
    {
      previews: false,
      htrConfDictamen: leerFlags().htrConfDictamen,
      refPaginas: votosRefPorPaginaDe(molde),
    },
  );
  const resumen = resumir(molde, resultado);
  resumen.enrutado = true;
  // El lote multipágina SIEMPRE va contra la plantilla que se declaró al
  // empezar el documento: es el molde del documento, identificado por definición.
  resumen.identificado = true;
  resumen.paginasDelMolde = paginasEsperadasDe(molde);
  logger.info('[molde] evaluación multipágina', {
    molde: molde.nombre,
    paginas: fotosProcesadas.length,
    score: resultado.score,
    ok: resultado.ok_count,
    total: resultado.total,
    obligatoriosFaltantes: resultado.obligatorios_faltantes,
  });
  return resumen;
}

/**
 * FASE B4 — bandera de presencia manuscrita con D-FINE. Requiere flag
 * `dlaOnnx` + NEXT_PUBLIC_DLA_MODELO_MANUSCRITO. Sin modelo → null.
 */
async function banderaManuscritoSiDisponible(canvas: HTMLCanvasElement): Promise<string | null> {
  if (!leerFlags().dlaOnnx) return null;
  if (!process.env.NEXT_PUBLIC_DLA_MODELO_MANUSCRITO) return null;
  try {
    const { regionesManuscritas } = await import('@jg-stevan/dla-onnx');
    const regiones = await regionesManuscritas(canvas);
    if (!regiones || regiones.length === 0) return null;
    return `region_manuscrita_${regiones.length}`;
  } catch {
    return null;
  }
}
