// Motor universal v3: evalúa un molde (zona_fija / ancla_relativa) sobre
// páginas renderizadas (foto o PDF). Todo en el navegador con Tesseract.js.
//
// Pipeline por página:
//   1. OCR completo (líneas con palabras y bbox) — una sola pasada (el MAPA
//      OCR GLOBAL, ya pagado por el pipeline).
//   2. Para cada campo de esa página:
//      - Resolver el rect final (fijo, ancla fuzzy, respaldo o fallback).
//      - Recortar y binarizar sin líneas impresas -> densidad de tinta.
//      - tipo presencia/firma/checkbox: diligenciado si ratio >= umbral, con
//        banda de indeterminación (0.6x–1.4x del umbral) en requiere_revision.
//      - tipo texto impreso: lectura ÚNICA desde el MAPA OCR GLOBAL
//        (textoEnRect / extraccion / relacion). Cero re-OCR de recortes: una
//        página = una pasada. Sin ancla o sin lectura ⇒ revisión honesta.
//        Regex anclado + limpieza intactos.
//      - Generar la captura JPEG de la zona (crop) como EVIDENCIA (nunca se
//        re-OCRa; en firmas/manuscrito es además la fuente de la medición).
//   3. Validaciones aritméticas de cierre entre campos (Fase 2.2).
//   4. (FASE 1b) ningún obligatorio termina 'ok' con posición no verificada:
//      fuente 'referencia' + ancla_no_encontrada → requiere_revision.
//
// Principio rector (Fase 2 del plan): los datos que importan se leen o se
// rechazan con razón — NUNCA se inventan. Ningún campo termina "ok" con
// confianza inexistente; los manuscritos (HTR) siempre pasan por revisión.

import {
  binarizeNoLines,
  canvasGrayscale,
  fraccionNegro,
  inkRatio,
  PISO_NO_PAPEL,
} from './imageproc';
import { canvasJpeg, proveedorOcr, type LineaOcr } from './ocr-tipos';
import { votosIdentificacion } from './identificacion-molde';
import { ocrTextIsValid } from '../core/ocr';
import { clasificarMarcaSobreCrop, diferencialSiNo, detectarCajasHuecas, metricasFirma } from './marca';
import { anclaLocal, RECORTE_INCOHERENCIA } from './ancla-local';
import {
  esFragmentoDeRotulo,
  lineaDelAncla,
  valorRelacionalDe,
  type ValorRelacional,
} from './valor-relacional';
import { aplicarRespaldos } from './respaldos';
import {
  evaluarValidacionIban,
  evaluarValidacionIdentidad,
} from './validaciones-especiales';
import { ajustarAfin, aplicarAfin, type Afin6 } from './homografia';
import { RUBRICA_FIRMA_MIN_TRAZOS, buscarRubrica } from './rubrica';
import { bandasDeTinta } from './perfil';
import { letrasANumero, repararNumeroAmbiguo } from './letras-numero';
import { parsearNumeroEs } from './numero';
import { normalizarSimbolo, plegarDiacriticos } from './texto';
import { lecturaVerificada, validacionBloquea, type EvidenciaDeCampo } from './veredicto-campo';
// r16 (K3): la zona del grupo y la reubicación por renglón viven en UNA función
// pura compartida con los arneses (`puntaje-fotos.ts`, `verificar-impresos.ts`);
// el motor solo la llama. Lógica duplicada aquí = deriva en el diff on/off.
import { guiaRenglon, zonasDeGrupo } from './guia-renglon';

/**
 * F2-004 (auditoría) — métricas de lectura del resumen contando LECTURAS
 * VERIFICADAS (regla 2 del paquete: `veredicto-campo.lecturaVerificada`) y no
 * el estado crudo. Antes un `ok` con `conf_baja` / `sin_confianza_ocr` /
 * `forma_sin_caja` (todas en BANDERAS_NO_LECTURA) inflaba `ok_count`, `score`
 * y `pct_lectura`: el propio paquete lo define como lectura NO verificada.
 * Los OBLIGATORIOS contradictorios ya iban a revisión por su ruta propia
 * (Tamiz, desenlaces/enrutamiento); el hueco era el campo opcional. Exportada
 * para test: `universal-engine-metricas.test.ts`.
 */
export function metricasDeLectura(
  filas: readonly (EvidenciaDeCampo & { tipo: string })[],
): { okCount: number; total: number; score: number; pctLectura: number | null } {
  const verificadas = filas.filter((r) => lecturaVerificada(r));
  const textos = filas.filter((r) => r.tipo === 'texto');
  return {
    okCount: verificadas.length,
    total: filas.length,
    score: filas.length ? Math.round((verificadas.length / filas.length) * 1000) / 10 : 0,
    pctLectura: textos.length
      ? Math.round((textos.filter((r) => lecturaVerificada(r)).length / textos.length) * 1000) / 10
      : null,
  };
}
import {
  ARNES_ANCLAS_MIN,
  ARNES_BANDA_Y,
  ARNES_ESCALA_ANISOTROPIA_MIN,
  ARNES_ESCALA_CORTE_MIN,
  hexTipo,
  VOTO_CONSENSO_DIST,
  TOLERANCIA_GRUPO_DEFAULT,
  type CampoUniversal,
  type DiagnosticoArnes,
  type EncuadrePagina,
  type FixtureMolde,
  type GrupoMolde,
  type HerenciaMolde,
  type HuellaMolde,
  type IdentificacionMolde,
  type MoldeUniversal,
  type MotivoDocumento,
  type PalabraResultado,
  type RectNorm,
  type RelacionAncla,
  type ResultadoCampoUniversal,
  type ResultadoPaginaUniversal,
  type ResultadoUniversal,
  type ResultadoValidacion,
  type SenalRecortePagina,
  type ValidacionMolde,
} from './universal-types';

// ---- utilidades ----

export function normTxt(s: string): string {
  return normalizarSimbolo(s);
}

export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array<number>(n + 1);
  let cur = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

/**
 * F1 (variante 1.3 — conversación de mejora): los DÍGITOS pesan más que las
 * letras en la distancia de edición. Las etiquetas vecinas de un formulario
 * suelen diferir SOLO en un dígito ("FIRMA JURADO 2" ↔ "FIRMA JURADO 4"):
 * con costo unitario el matcher difuso las acepta como casi idénticas
 * (score 0.92) y desplaza la zona en silencio — el falso positivo electoral
 * de la auditoría. Con la ponderación, ese mismo match puntúa por debajo del
 * corte ANCLA_SCORE_MIN cuando además está lejos del rect esperado, y el campo
 * cae al rect de referencia (la zona correcta).
 *
 * Costos: sustituir dígito→dígito distinto = 3; insertar/borrar un dígito = 2
 * (si no, el camino insert+borrar (1+1=2) evadiría la penalización de la
 * sustitución y el efecto se diluiría); letras conservan costo 1 en toda
 * operación — un error de OCR en una letra sigue tolerado igual que antes.
 */
const COSTE_SUBSTITUCION_DIGITO = 3;
const COSTE_INDEL_DIGITO = 2;

function esDigito(c: string): boolean {
  return c >= '0' && c <= '9';
}

function costeSubstitucion(a: string, b: string): number {
  if (a === b) return 0;
  // Dígitos distintos = identidad casi segura de OTRA etiqueta vecina.
  if (esDigito(a) && esDigito(b)) return COSTE_SUBSTITUCION_DIGITO;
  return 1;
}

function costeIndel(c: string): number {
  return esDigito(c) ? COSTE_INDEL_DIGITO : 1;
}

/**
 * Levenshtein con costo asimétrico (opción 1.3 de la conversación): misma
 * programación dinámica que `editDistance`, pero las operaciones sobre
 * DÍGITOS pesan más (sustitución 3, insert/delete 2). `editDistance` se
 * mantiene exportada sin cambios (los scripts de calibración/benchmark la usan).
 */
export function editDistancePonderada(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return b.split('').reduce((acc, ch) => acc + costeIndel(ch), 0);
  if (!n) return a.split('').reduce((acc, ch) => acc + costeIndel(ch), 0);
  let prev = new Array<number>(n + 1);
  let cur = new Array<number>(n + 1);
  // Fila/columna base: insertar/borrar b[0..j] / a[0..i] con su costo ponderado.
  prev[0] = 0;
  for (let j = 1; j <= n; j++) prev[j] = prev[j - 1] + costeIndel(b[j - 1]);
  for (let i = 1; i <= m; i++) {
    cur[0] = prev[0] + costeIndel(a[i - 1]);
    for (let j = 1; j <= n; j++) {
      const cost = costeSubstitucion(a[i - 1], b[j - 1]);
      // Insertar b[j] / borrar a[i] también pondera dígitos — si no, la ruta
      // insert+delete eludiría la penalización de sustitución de dígitos.
      cur[j] = Math.min(
        prev[j] + costeIndel(a[i - 1]),
        cur[j - 1] + costeIndel(b[j - 1]),
        prev[j - 1] + cost,
      );
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

export interface HitAncla {
  rect: RectNorm;
  score: number;
  /**
   * CORRECCIÓN post-verificación (recibo tachado 1700×1519): el hit se aceptó
   * por MATCH TEXTUAL PERFECTO Y ÚNICO en toda la página, saltándose la
   * penalización de posición. Ocurre en documentos recortados/escala distinta
   * de la referencia: la geometría normalizada del ancla queda desplazada
   * (dy≥0.16 → penalización 1/(1+3d) < 0.72) y un match textual perfecto era
   * RECHAZADO por posición, condenando el campo al fallback de referencia
   * (el diagnóstico real: concepto/forma_pago/fecha_pago con dy 0.16-0.21).
   * El bypass SOLO dispara cuando existe EXACTAMENTE UNA ventana con score
   * textual 1.0 (match en orden estricto, d=0): ambigüedad → la posición
   * sigue mandando. La bandera hace el juicio auditable en el forense.
   */
  solo_textual?: boolean;
}

/**
 * Busca un texto (fuzzy) en las líneas OCR. Prioriza cercanía a rect esperado.
 *
 * Robustez para FOTOS rotadas (celulares): en fotos con leve inclinación el OCR
 * agrupa las palabras de una misma línea en orden invertido o revuelto
 * ("NULOS VOTOS", "ESPRIELLA DE LA ABELARDO"). Además del match en orden
 * estricto, se intenta un fallback anagrama-invariante (palabras ordenadas
 * alfabéticamente) con una pequeña penalización de score, de modo que la ancla
 * se encuentra igualmente y el rect sigue siendo correcto (el bbox cubre
 * exactamente las mismas palabras).
 */
/** Una ventana OCR que casó (difusamente) contra el texto del ancla, con todo
 *  lo que la selección necesita para decidir. Exportada porque el rescate
 *  declarativo de FASE F2d (`rescatarAnclaPorTexto`) cuenta APARICIONES de un
 *  rótulo en la página y necesita la identidad de cada una, no solo la mejor. */
export interface CandidatoAncla {
  hit: HitAncla;
  /** Score puramente textual (sin penalizar posición): 1 = match exacto. */
  scoreTextual: number;
  /** Score con la penalización de posición aplicada (0 si no hay rect esperado). */
  score: number;
  /** |dx|+|dy| respecto del centro esperado. */
  desplazamiento: number;
  /** Distancia horizontal al centro esperado (0 sin rectEsperado). */
  dx: number;
  /** Distancia vertical al centro esperado (0 sin rectEsperado). */
  dy: number;
  /** Índice de la línea OCR donde cayó la ventana. */
  linea: number;
  /** Índice de la palabra inicial de la ventana dentro de esa línea. */
  inicio: number;
}

/**
 * Enumeración de candidatos de `buscarAncla` (misma fuzzy, mismo orden de
 * generación):
 * todas las ventanas de todas las líneas cuyo texto casa contra el objetivo con
 * distancia editada ≤ tol, puntuadas en texto y en posición. Separado de la
 * ELECCIÓN para que el rescate F2d pueda juzgar unicidad sobre la página completa
 * sin cambiar ni un bit de lo que `buscarAncla` decide hoy.
 */
export function candidatosDeAncla(
  texto: string,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  rectEsperado?: RectNorm,
): CandidatoAncla[] {
  const objetivo = normTxt(texto);
  const candidatos: CandidatoAncla[] = [];
  if (!objetivo) return candidatos;
  const objetivoPals = objetivo.split(' ');
  const tol = Math.max(1, Math.floor(objetivo.length * 0.35));
  // Objetivo orden-invariante: mismas palabras sin importar el orden (para fotos rotadas).
  const objetivoOrdenado = normTxt([...objetivoPals].sort((a, b) => a.localeCompare(b)).join(' '));
  for (let li = 0; li < lineas.length; li++) {
    const l = lineas[li];
    const palabras = l.palabras;
    const n = palabras.length;
    for (let i = 0; i < n; i++) {
      for (let j = i; j < Math.min(n, i + objetivoPals.length + 1); j++) {
        const ventana = palabras.slice(i, j + 1);
        const frase = normTxt(ventana.map((p) => p.texto).join(' '));
        const fraseOrdenada = normTxt(ventana.map((p) => p.texto).sort((a, b) => a.localeCompare(b)).join(' '));
        if (!frase) continue;
        let scoreTextual = -1;
        // F1 (variante 1.2): distancia PONDERADA — la sustitución de un dígito
        // por otro cuesta 3x, así las etiquetas vecinas que difieren en un
        // dígito dejan de puntuar como casi idénticas.
        const d = editDistancePonderada(objetivo, frase);
        if (d <= tol) scoreTextual = 1 - d / objetivo.length;
        if (fraseOrdenada && scoreTextual < 0.95) {
          const dOrd = editDistancePonderada(objetivoOrdenado, fraseOrdenada);
          if (dOrd <= tol) {
            // Penalización leve: el match en orden correcto siempre gana si existe.
            scoreTextual = Math.max(scoreTextual, (1 - dOrd / objetivo.length) * 0.95);
          }
        }
        if (scoreTextual < 0) continue;
        let score = scoreTextual;
        let desplazamiento = 0;
        let dxCand = 0;
        let dyCand = 0;
        if (rectEsperado) {
          const cx = (palabras[i].bbox[0] + palabras[j].bbox[2]) / 2 / canvasW;
          const cy = (palabras[i].bbox[1] + palabras[j].bbox[3]) / 2 / canvasH;
          const dx = Math.abs(cx - (rectEsperado.x + rectEsperado.w / 2));
          const dy = Math.abs(cy - (rectEsperado.y + rectEsperado.h / 2));
          dxCand = dx;
          dyCand = dy;
          // Matiz 1 (Fase 2.6): penalización de posición SUAVIZADA. Antes
          // `score *= max(0.1, 1 - (dx+dy)*4)` hacía caer un match textual
          // PERFECTO (1.000) a 0.692 con un desplazamiento de solo 0.077
          // (caso recuento_marca de Transmisión pág. 2) — por debajo del corte
          // 0.72 y caía al fallback. La curva 1/(1+3d) mantiene 0.812 con
          // d=0.077 y sigue separando etiquetas lejanas (d=0.25 → 0.57).
          score *= 1 / (1 + 3 * (dx + dy));
          desplazamiento = dx + dy;
        }
        const hit: HitAncla = {
          rect: {
            x: palabras[i].bbox[0] / canvasW,
            y: palabras[i].bbox[1] / canvasH,
            w: (palabras[j].bbox[2] - palabras[i].bbox[0]) / canvasW,
            h: (palabras[j].bbox[3] - palabras[i].bbox[1]) / canvasH,
          },
          score,
        };
        candidatos.push({
          hit,
          scoreTextual,
          score,
          desplazamiento,
          dx: dxCand,
          dy: dyCand,
          linea: li,
          inicio: i,
        });
      }
    }
  }
  return candidatos;
}

/**
 * FASE F2d (v3.5.0) — recuperación del fotograma: el ancla NO cayó dentro del
 * faro, ¿aparece en la página con las garantías que el motor ya tenía?
 *
 * El faro es indispensable para DESAMBIGUAR (dos rótulos iguales, columna
 * equivocada, etiqueta en otra banda), pero como COTA ABSOLUTA ata el molde al
 * fotograma contra el que se dibujó: medido (#44/#45), el mismo papel en un
 * escaneo plano y en una foto difiere ~0,28 en y porque la impresora deja un
 * hueco de 181 px en un lado y 660 px en el otro. Ninguna re-base baja de ahí.
 * Este rescate deja de depender del fotograma usando SOLO garantías de contenido,
 * las mismas que ya justifican el bypass `solo_textual` de `buscarAncla`:
 *
 *  1. match textual PERFECTO (`scoreTextual ≥ ANCLA_TEXUAL_PERFECTO_MIN`),
 *  2. UNA sola APARICIÓN en toda la página — se agrupan por (línea, palabra
 *     inicial) porque dos ventanas que empiezan en la misma palabra son la MISMA
 *     impresión (la segunda solo arrastra un token que `normTxt` vacía, p. ej.
 *     los dos puntos de «Fecha:»), o, si hay varias, EXACTAMENTE UNA en la
 *     columna esperada (|dx| ≤ `ANCLA_COLUMNA_DX_MAX`): el desempate existente de
 *     :296. Dos apariciones en la misma columna siguen siendo ambiguas y se
 *     devuelven null — jamás pick silencioso,
 *  3. y el llamador exige además los `desambiguadores` del campo alrededor del hit.
 *
 * A PROPÓSITO no se aplica `ANCLA_TEXUAL_DESPLAZAMIENTO_MAX`: esa cota es la
 * dependencia del fotograma que hay que escaparse, y lo que la sustituye aquí es
 * la UNICIDAD (una etiqueta que solo se imprime una vez en la hoja no puede
 * estar en otro sitio). El constante del bypass clásico NO se toca: sigue en 0,3
 * y sigue siendo < 0,42 (`extraccion-relacional.test.ts:56`).
 *
 * NO es una búsqueda global sin red: devuelve null si el rótulo no está, si está
 * repetido sin desempate posible o si el molde no declaró el rescate.
 */
export function rescatarAnclaPorTexto(
  texto: string,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  rectEsperado?: RectNorm,
): { hit: HitAncla; linea: number; garantia: 'texto_unico' | 'columna'; apariciones: number } | null {
  const perfectas = new Map<string, CandidatoAncla>();
  for (const c of candidatosDeAncla(texto, lineas, canvasW, canvasH, rectEsperado)) {
    if (c.scoreTextual < ANCLA_TEXUAL_PERFECTO_MIN) continue;
    const clave = `${c.linea}:${c.inicio}`;
    const previa = perfectas.get(clave);
    if (!previa || c.score > previa.score) perfectas.set(clave, c);
  }
  const apariciones = [...perfectas.values()];
  if (!apariciones.length) return null;
  const elegir = (c: CandidatoAncla, garantia: 'texto_unico' | 'columna') => ({
    hit: { ...c.hit, score: c.scoreTextual, solo_textual: true } as HitAncla,
    /** Línea de la página donde apareció el rótulo recuperado: es la única pista de
     *  qué fila es LA SUYA cuando el `rect` declarado ya no vale (#48 C9: la banda
     *  escalada leyó la fila vecina y `fecha_pago` cerró `ok` con la fecha de emisión). */
    linea: c.linea,
    garantia,
    apariciones: apariciones.length,
  });
  if (apariciones.length === 1) return elegir(apariciones[0], 'texto_unico');
  // Ambigüedad textual resuelta por COLUMNA (mismo desempate que :296): sin rect
  // esperado todos los dx valen 0, así que varias apariciones nunca ganan aquí.
  const enColumna = apariciones.filter((c) => c.dx <= ANCLA_COLUMNA_DX_MAX);
  if (enColumna.length !== 1) return null;
  return elegir(enColumna[0], 'columna');
}

export function buscarAncla(
  texto: string,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  rectEsperado?: RectNorm,
): HitAncla | null {
  const candidatos = candidatosDeAncla(texto, lineas, canvasW, canvasH, rectEsperado);
  if (!candidatos.length) return null;
  // CORRECCIÓN post-verificación: bypass posicional para match textual PERFECTO
  // y ÚNICO (d=0 en orden estricto en EXACTAMENTE UNA ventana de la página).
  // La penalización de posición existe para DESAMBIGUAR entre candidatos; con
  // un único candidato textual perfecto no hay nada que desambiguar, y en un
  // canvas recortado (proporción ≠ referencia) la geometría esperada no aplica:
  // rechazar el match por posición condena el campo al fallback silencioso.
  if (rectEsperado) {
    // La ambigüedad se JUZGA SOBRE TODOS los perfectos: si hay dos ventanas
    // perfectas (p. ej. las etiquetas «Firma» de ambas firmas) la posición debe
    // decidir como siempre, sin conceder el bypass a la que caiga dentro de la
    // cota. Filtrar por cota ANTES de contar convertía un caso ambiguo en
    // «único» y reabriendo el falso positivo (medido: 2 firmas 'ok' otra vez).
    // OJO: aquí se cuentan VENTANAS (comportamiento cerrado desde la corrección
    // post-verificación); el rescate F2d cuenta APARICIONES y es una ruta distinta.
    const perfectos = candidatos.filter((c) => c.scoreTextual >= 0.999);
    if (perfectos.length === 1 && perfectos[0].desplazamiento <= ANCLA_TEXUAL_DESPLAZAMIENTO_MAX) {
      return { ...perfectos[0].hit, score: perfectos[0].scoreTextual, solo_textual: true };
    }
    // Ambigüedad textual resuelta por COLUMNA (2026-11-25e, recorte-66 medido):
    // dos «Firma» perfectas —una por columna de firma— y el recorte vertical
    // (dy ≈ 0.27) hunde el score posicional por debajo del corte aunque cada
    // campo espere SU columna. Si la posición sola no alcanza el corte y
    // EXACTAMENTE UN perfecto cae en la columna esperada (dx ≤ 0.1), ese es el
    // hit: la x desambigua lo que el texto no puede. La unicidad se juzga por
    // dx sobre TODOS los perfectos — dos copias en la MISMA columna (p. ej.
    // «Firma» arriba y al pie) siguen siendo ambiguas y jamás ganan el bypass.
    // Queda `solo_textual` (un campo de tinta nunca pasa a 'ok' por aquí —
    // ver endurecerFallbackNoVerificado).
    if (perfectos.length >= 2) {
      const mejorPos = candidatos.reduce((a, b) => (b.score > a.score ? b : a));
      if (mejorPos.score < ANCLA_SCORE_MIN) {
        const enColumna = perfectos.filter((c) => c.dx <= ANCLA_COLUMNA_DX_MAX);
        if (enColumna.length === 1 && enColumna[0].dy <= ANCLA_TEXUAL_DESPLAZAMIENTO_MAX) {
          return { ...enColumna[0].hit, score: enColumna[0].scoreTextual, solo_textual: true };
        }
        // Ambigüedad textual resuelta por FILA (2026-12-08, recibo recalibrado):
        // el rótulo puede repetirse (emisor y receptor comparten «empresa») y su
        // x moverse con el recorte/wrap de la línea —medido: el mismo texto en
        // x 0.16 o 0.78 según variante—, así que la columna no siempre desempata.
        // La FILA sí conserva el orden del formulario: si la posición no alcanzó
        // el corte y EXACTAMENTE UNO de los perfectos cae en la banda vertical
        // declarada, ese es el hit. Dos en la MISMA fila siguen ambiguos (p. ej.
        // dos columnas con la misma etiqueta) y jamás ganan este bypass. Queda
        // `solo_textual`: un campo de tinta no cierra por aquí.
        const enFila = perfectos.filter((c) => c.dy <= ANCLA_FILA_DY_MAX);
        if (enFila.length === 1) {
          return { ...enFila[0].hit, score: enFila[0].scoreTextual, solo_textual: true };
        }
      }
    }
  }
  let mejor = candidatos[0];
  for (const c of candidatos) {
    if (c.score > mejor.score) mejor = c;
  }
  return mejor.hit;
}

export interface RectResuelto {
  rect: RectNorm;
  /**
   * Overlay (azul): rect normalizado DONDE el OCR encontró el texto del ancla
   * (no la referencia del molde). Solo presente cuando `ancla_encontrada` es
   * true; ausente en fija/referencia/arnés (no hubo hit real que señalar).
   */
  ancla_rect?: RectNorm;
  /**
   * r19 (2026-12-10, «varias anclas fijas para intuir dónde va la tinta»): rects
   * de TODAS las anclas que votaton la caja, no solo de la principal. `ancla_rect`
   * sigue siendo el rótulo PROPIO cuando se leyó (lo que se descuenta al medir y
   * lo que semilla el ancla local); esta lista es la que permite descontar del
   * recorte la impresión de cualquier rótulo vecino que caiga dentro de la banda.
   */
  anclas_rects?: RectNorm[];
  fuente: 'ancla' | 'respaldo' | 'referencia' | 'fija';
  ancla_encontrada: boolean;
  score?: number;
  /**
   * Opción 1.2 (conversación): hubo match textual aceptable pero el CONTEXTO
   * exigido por `desambiguadores` no apareció cerca — el hit se rechazó y se
   * cayó a respaldo/referencia. Bandera para la verificación forense.
   */
  desambiguacion_fallida?: boolean;
  /**
   * FASE 2 (v3.2.0 — faro): banderas del modo relacional para el forense:
   * `ancla_fuera_de_zona` (el texto existe PERO fuera del faro — el mapa está
   * mal puesto o el documento es otra variante), `relacion_sin_candidato`
   * (nada en la dirección pedida → fallback de referencia).
   * FASE F2d (v3.5.0): `ancla_rescatada_fuera_de_faro` — el molde declaró
   * `rescate_ancla`, el rótulo no cayó en el faro pero apareció en la página con match
   * perfecto y aparición única (o única en la columna esperada), y el faro viajó con él.
   * NO requiere `ancla_fuera_de_zona`: esa bandera solo se levanta si el corrimiento
   * queda dentro de la cota del bypass (medido: 6 rescates con 4 banderas en `pag-01`).
   * Va siempre acompañada de `ancla_solo_textual` y, salvo veredicto declarado, el
   * campo termina en `requiere_revision`.
   */
  banderasRelacionales?: string[];
  /**
   * FASE 2: empate ambiguo entre candidatos relacionales (2 a <10% de
   * distancia) — el motor NUNCA escoge en silencio: `relacion_ambigua` y el
   * campo termina en requiere_revision.
   */
  ambiguo?: boolean;
  /**
   * CORRECCIÓN post-verificación: la ancla se aceptó por bypass posicional
   * (match textual perfecto y único — ver HitAncla.solo_textual). El campo
   * lee sobre la posición REAL encontrada; la posición esperada del molde no
   * coincidía (documento recortado o escala distinta de la referencia).
   */
  ancla_solo_textual?: boolean;
  /**
   * FASE 3 (v3.3.0 — voto): la caja salió del CONSENSO de ≥2 anclas que
   * coincidieron en posición (bandera forense `ancla_consensuada`).
   */
  ancla_consensuada?: boolean;
  /**
   * FASE 3 (v3.3.0 — voto): TODOS los votos presentes discrepan entre sí —
   * el campo cayó a referencia y el endurecedor lo baja a requiere_revision
   * (bandera forense `anclas_discrepantes`).
   */
  anclas_discrepantes?: boolean;
}

/**
 * Score mínimo para aceptar un hit de ancla. Por debajo, el match casi seguro
 * corresponde a OTRA etiqueta del documento (p.ej. "FIRMA JURADO 4" difusa contra
 * la etiqueta impresa del jurado 2) y conviene caer al rect de referencia del
 * molde, que siempre apunta a la zona correcta.
 *
 * Exportado para que la auditoría de robustez (auditoria.ts) simule fallos y
 * cuente ambigüedades con EXACTAMENTE el mismo corte que corre en producción.
 */
export const ANCLA_SCORE_MIN = 0.72;

/**
 * FASE F2d (v3.5.0): umbral de «match textual PERFECTO» para el rescate fuera del
 * faro. Mismo valor que ya usa `buscarAncla` para conceder el bypass
 * `solo_textual` (0.999: d=0 en orden estricto), declarado aparte porque el
 * rescate lo exige sobre la UNICIDAD de la aparición, no sobre la posición.
 */
export const ANCLA_TEXUAL_PERFECTO_MIN = 0.999;

/**
 * FASE F2d: bandera que deja AUDITABLE la recuperación. Se levanta solo cuando el
 * molde declaró `rescate_ancla` y el motor recuperó el ancla fuera del faro por
 * texto único (o único en columna). Va acompañada de `ancla_solo_textual` (no hay
 * confirmación geométrica del molde); `ancla_fuera_de_zona` aparece SOLO cuando el
 * rótulo fuera del faro caía además dentro de la cota del bypass clásico — medido
 * 2026-12-04, por eso el desencadenante NO puede ser esa bandera (ver el bloque de
 * `resolverRectRelacional`). Con `rescate_ancla.veredicto` ausente o `'revision'`
 * el campo JAMÁS cierra `ok` — ver `endurecerFallbackNoVerificado`.
 */
export const BANDERA_RESCATE_ANCLA = 'ancla_rescatada_fuera_de_faro';
/** La banda del ancla rescatada cayó FUERA de la línea donde está el rótulo. Con el
 *  `rect` abandonado (#45) ya no hay cota que garantice la fila, así que el valor puede
 *  ser el de un vecino. Refutación C9 del auditor (2026-12-04): en papel sintético con
 *  `dy` declarado 0,16 y k > 1, `fecha_pago` cerró `ok` con la fecha de emisión de la
 *  fila de arriba y la validación de rango la corroboró — la evidencia no era
 *  independiente del error de banda. Esta bandera anula la corroboración. */
export const BANDERA_RESCATE_FUERA_DE_FILA = 'rescate_banda_fuera_de_fila';
/** Holgura, en ALTO de línea del rótulo, con la que se acepta la banda de un ancla
 *  rescatada. Una fila entera de distancia (1,0) ya es la fila del vecino, así que el
 *  corte va por debajo: 0,75 deja pasar la banda centrada en su propio rótulo con el
 *  sesgo normal del ajuste fino y topa la que saltó de fila. */
export const RESCATE_FILA_HOLGURA = 0.75;

/**
 * Desplazamiento máximo (|dx|+|dy| normalizado) que tolera el bypass textual
 * `solo_textual`. El bypass existe porque en un canvas recortado la geometría
 * esperada se desplaza (el caso medido: dy 0.16-0.21), NO porque la posición
 * deje de importar: sin cota, una etiqueta que aparezca una sola vez en otra
 * zona (membrete, pie, anverso) anclaría el campo allí y leería un vecino
 * plausible con `fuente: 'ancla'` y conf alta — datos falsos con aspecto de
 * válidos. 0.30 cubre el recorte medido y sigue rechazando la esquina opuesta
 * de la página (dx+dy ≈ 1).
 */
export const ANCLA_TEXUAL_DESPLAZAMIENTO_MAX = 0.3;

/**
 * Ventana horizontal (normalizada) para desambiguar POR COLUMNA cuando el
 * ancla es textualmente perfecta pero repetida (p. ej. las dos etiquetas
 * «Firma» del recibo). Con ≥2 perfectos, un candidato cuenta como «en su
 * columna» si |dx| ≤ 0.1 respecto del centro esperado; solo se concede el
 * bypass si es el ÚNICO en columna (el par de firmas queda a ≥ 0.3 de
 * separación). Medido: recorte-66pct dx 0.02/0.07, etiquetas a 0.38.
 */
export const ANCLA_COLUMNA_DX_MAX = 0.1;

/**
 * Banda vertical (normalizada) del bypass por FILA: un match textual perfecto
 * cuenta como «en la fila declarada» si |dy| ≤ 0.05 respecto del centro del
 * ancla — media fila de un formulario impreso (medido 2026-12-08 en el recibo
 * recalibrado: filas del bloque receptor a ~0.08 de paso, rótulo leído a
 * dy 0.003). Es la dimensión que MANTIENE el formulario cuando la x del
 * rótulo se mueve con el recorte o el wrap de la línea (el mismo «empresa»
 * cae en x 0.16 o 0.78 según la variante).
 */
export const ANCLA_FILA_DY_MAX = 0.05;

/** Radio normalizado (0-1) en el que debe aparecer cada texto de un
 * `desambiguador` respecto al centro del ancla encontrada (opción 1.2).
 * Exportado para que las pruebas de geometría del molde usen el MISMO valor. */
export const RADIO_DESAMBIGUACION = 0.3;

/**
 * Opción 1.2 (conversación de mejora): un hit de ancla SOLO es válido si cada
 * texto declarado en `campo.desambiguadores` aparece por OCR dentro de un radio
 * normalizado alrededor del hit. Ejemplo: el ancla "FIRMA JURADO 4" puede exigir
 * "JURADO 3" en un radio de 0.3 — si el match de texto alto fue en realidad la
 * etiqueta del jurado 2 al otro lado de la página, el contexto no aparece y el
 * hit se rechaza aunque el score textual sea alto.
 */
function desambiguado(
  campo: CampoUniversal,
  hit: HitAncla,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): boolean {
  return contextoPresente(campo.desambiguadores ?? [], hit, lineas, canvasW, canvasH);
}

/**
 * FASE 3 (v3.3.0 — voto): verificación de CONTEXTO para una lista de textos
 * desambiguadores (propios de una ancla o compartidos del campo). Todo texto
 * exigido debe aparecer por OCR a ≤ RADIO_DESAMBIGUACION del centro del hit.
 * Extraída de `desambiguado` para reutilizarla en la resolución POR ANCLA del
 * voto (cada ancla puede declarar su propio contexto).
 */
function contextoPresente(
  textos: string[],
  hit: HitAncla,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): boolean {
  if (!textos.length) return true;
  const cx = hit.rect.x + hit.rect.w / 2;
  const cy = hit.rect.y + hit.rect.h / 2;
  for (const t of textos) {
    const h2 = buscarAncla(t, lineas, canvasW, canvasH);
    if (!h2) return false;
    const dx = Math.abs(h2.rect.x + h2.rect.w / 2 - cx);
    const dy = Math.abs(h2.rect.y + h2.rect.h / 2 - cy);
    if (Math.hypot(dx, dy) > RADIO_DESAMBIGUACION) return false;
  }
  return true;
}

// ---- FASE 3 del plan (v3.3.0) — múltiples anclas con VOTO -----------------
// Opción 1.1 de la conversación de mejora: el campo declara `anclas[]` y el
// motor resuelve POR CONSENSO (2 anclas coinciden → acepta; discrepan →
// requiere_revision). Un documento con varias etiquetas estables en bandas
// distintas (cabecera + cuerpo + pie) deja de depender de UNA sola: si una
// se pierde por el tachón/luz, la otra sostiene el anclaje; si las dos
// aparecen pero NO coinciden, el documento cambió de forma y el motor se
// niega a escoger un lado en silencio.

/** Un voto: una ancla del campo encontró su etiqueta (y pasó su contexto). */
interface VotoAncla {
  referencia?: RectNorm;
  objetivo?: RectNorm;
  /** Rect FINAL del campo (zona offseteada desde el hit de esta ancla). */
  rect: RectNorm;
  /** Rect del HIT del ancla (overlay azul). */
  anclaRect: RectNorm;
  /** Score textual del hit (el mismo que se reporta en resolución simple). */
  score: number;
  /** Texto de la ancla que votó (forense). */
  texto: string;
  /** El hit fue por bypass solo-textual (sin confirmación geométrica). */
  solo_textual: boolean;
}

function centroDe(r: RectNorm): { cx: number; cy: number } {
  return { cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
}

/** ¿Dos rects resueltos representan la MISMA etiqueta? Centros a ≤
 *  VOTO_CONSENSO_DIST (jitter del OCR) o solape fuerte (IoU ≥ 0.5). */
function votosCoinciden(a: RectNorm, b: RectNorm): boolean {
  const ca = centroDe(a);
  const cb = centroDe(b);
  const dist = Math.hypot(ca.cx - cb.cx, ca.cy - cb.cy);
  if (dist <= VOTO_CONSENSO_DIST) return true;
  return iou(a, b) >= 0.5;
}

/** Media de rects de un clúster de votos (consenso geométrico estable). */
function rectConsensuado(votos: VotoAncla[]): RectNorm {
  const n = votos.length;
  const media = votos.reduce(
    (acc, v) => ({
      x: acc.x + v.rect.x / n,
      y: acc.y + v.rect.y / n,
      w: acc.w + v.rect.w / n,
      h: acc.h + v.rect.h / n,
    }),
    { x: 0, y: 0, w: 0, h: 0 },
  );
  return media;
}

// Al perder el pie de página cambian las escalas normalizadas de los dos
// ejes de manera distinta. Tres puntos definen la transformación afín y
// un cuarto debe confirmarla. El contrato limita la búsqueda a 20 ternas.
function ajustarPorAnclasDispersas(votos: VotoAncla[], zona: RectNorm): boolean {
  if (votos.length < 4) return false;
  const pts = votos.map(v => ({ ...v.referencia!, u: v.anclaRect.x, v: v.anclaRect.y }));
  let mejor: { rect: RectNorm; indices: number[]; error: number } | undefined;
  for (let i = 0; i < pts.length - 2; i++) {
    for (let j = i + 1; j < pts.length - 1; j++) {
      for (let k = j + 1; k < pts.length; k++) {
        const p = pts[i], q = pts[j], r = pts[k];
        const dx = q.x-p.x, dy = q.y-p.y, ex = r.x-p.x, ey = r.y-p.y;
        const det = dx*ey - dy*ex;
        if (Math.abs(det) < 0.035) continue;
        const a = ((q.u-p.u)*ey - (r.u-p.u)*dy)/det;
        const b = ((r.u-p.u)*dx - (q.u-p.u)*ex)/det;
        const c = ((q.v-p.v)*ey - (r.v-p.v)*dy)/det;
        const d = ((r.v-p.v)*dx - (q.v-p.v)*ex)/det;
        if (a < 0.6 || d < 0.6 || a > 2.2 || d > 2.2 || Math.abs(b) > 0.2 || Math.abs(c) > 0.2) continue;
        const X = (x: number,y: number) => p.u + a*(x-p.x) + b*(y-p.y);
        const Y = (x: number,y: number) => p.v + c*(x-p.x) + d*(y-p.y);
        const indices: number[] = [];
        let error = 0;
        for (const [l, t] of pts.entries()) {
          const distancia = Math.hypot(X(t.x,t.y)-t.u,Y(t.x,t.y)-t.v);
          if (distancia > 0.012) continue;
          indices.push(l);
          error += distancia;
        }
        if (indices.length < 4 || indices.length * 2 <= pts.length) continue;
        if (!indices.some(l => Math.abs(pts[l].y - zona.y - zona.h/2) < 0.15)) continue;
        if (mejor && (indices.length < mejor.indices.length ||
            (indices.length === mejor.indices.length && error >= mejor.error))) continue;
        const { cx, cy } = centroDe(zona);
        const w = a*zona.w + Math.abs(b)*zona.h, h = Math.abs(c)*zona.w + d*zona.h;
        const x = X(cx,cy)-w/2, y = Y(cx,cy)-h/2;
        if (x < 0 || y < 0 || x+w > 1 || y+h > 1) continue;
        mejor = { rect: {x,y,w,h}, indices, error };
      }
    }
  }
  if (!mejor) return false;
  const { rect, indices } = mejor;
  const aceptados = indices.map(i => ({...votos[i], rect}));
  votos.splice(0, votos.length, ...aceptados);
  return true;
}

/** Ajuste de semejanza en píxeles. Las anclas declaran la misma caja en
 * referencia. La tercera comprueba el giro y la escala de las otras dos.
 * Solo ubica el recorte, el veredicto sigue requiriendo lectura de tinta. */
function transformarVotos(votos: VotoAncla[], w: number, h: number) {
  if (votos.length < 3 || new Set(votos.map(v => normTxt(v.texto))).size !== votos.length) return;
  const zona = votos[0].objetivo;
  if (!zona || w <= 0 || h <= 0) return;
  const puntos: { x: number; y: number; u: number; v: number }[] = [];
  for (const v of votos) {
    const r = v.referencia;
    const z = v.objetivo;
    if (!r || !z || Math.max(Math.abs(z.x-zona.x), Math.abs(z.y-zona.y),
      Math.abs(z.w-zona.w), Math.abs(z.h-zona.h)) > 0.002) return;
    puntos.push({ x: r.x*w, y: r.y*h, u: v.anclaRect.x*w, v: v.anclaRect.y*h });
  }
  if (ajustarPorAnclasDispersas(votos, zona)) return;
  const n = puntos.length;
  const media = (k: keyof typeof puntos[number]) => puntos.reduce((s,p) => s+p[k],0)/n;
  const x = media('x'), y = media('y'), u = media('u'), v = media('v');
  let d = 0, a = 0, b = 0;
  for (const p of puntos) {
    const dx = p.x-x, dy = p.y-y;
    d += dx*dx + dy*dy;
    a += dx*(p.u-u) + dy*(p.v-v);
    b += dx*(p.v-v) - dy*(p.u-u);
  }
  // Rótulos muy próximos o discrepantes no justifican extrapolar el giro.
  if (d < (0.1*Math.min(w,h))**2) return;
  a /= d;
  b /= d;
  if (a < 0.8 || a > 1.2 || Math.abs(b) > 0.15) return;
  const X = (px: number, py: number) => u + a*(px-x) - b*(py-y);
  const Y = (px: number, py: number) => v + b*(px-x) + a*(py-y);
  if (puntos.some(p => Math.hypot(X(p.x,p.y)-p.u,Y(p.x,p.y)-p.v) > 0.006*Math.min(w,h))) return;
  const {cx,cy} = centroDe(zona);
  const ancho = Math.abs(a)*zona.w + Math.abs(b)*zona.h*h/w;
  const alto = Math.abs(a)*zona.h + Math.abs(b)*zona.w*w/h;
  const rect = { x: X(cx*w,cy*h)/w-ancho/2, y: Y(cx*w,cy*h)/h-alto/2, w: ancho, h: alto };
  if (rect.x < 0 || rect.y < 0 || rect.x+ancho > 1 || rect.y+alto > 1) return;
  for (const voto of votos) voto.rect = rect;
}

/**
 * Resolución del campo por VOTO sobre `campo.anclas[]`. Devuelve:
 *  - consenso (clúster con ≥2 votos): rect medio, bandera `ancla_consensuada`.
 *  - un solo voto: EXACTAMENTE el comportamiento de la ancla única.
 *  - votos TODOS discrepantes: referencia + bandera `anclas_discrepantes`
 *    (el endurecedor lo baja a requiere_revision — jamás un lado elegido).
 *  - cero votos: null (el caller cae a respaldo global / referencia).
 */
function resolverPorVoto(
  campo: CampoUniversal,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): RectResuelto | null {
  // FASE 3 (voto): el offset puede ser PROPIO de cada ancla (las anclas de
  // bandas distintas necesitan su propia geometría para llegar al MISMO rect
  // final) — sin zona propia, la ancla usa la del campo (comportamiento de la
  // principal).
  const aplicarOffset = (base: RectNorm, zona: RectNorm): RectNorm => ({
    x: campo.x_absoluto ? zona.x : base.x + zona.x,
    y: base.y + zona.y,
    w: zona.w,
    h: zona.h,
  });
  const votos: VotoAncla[] = [];
  let desambiguacionFallida = false;
  for (const a of campo.anclas ?? []) {
    let hit = buscarAncla(a.texto, lineas, canvasW, canvasH, a.rect);
    // r19 (2026-12-10): en el canvas RE-ESCALADO (hoja recortada contra una
    // referencia de otra proporción) el match textual perfecto puede quedar
    // más allá de la cota del bypass (medido en el comprobante recortado:
    // dx+dy 0,318–0,340 con las tres frases leídas PERFECTAS). Para TINTA la
    // unicidad sustituye la cota (misma garantía que el rescate F2d): un
    // rótulo impreso una sola vez en la hoja no puede estar en otro sitio.
    // Los campos de texto NO entran aquí: su bypass sí puede cerrar `ok` y la
    // cota sigue protegiendo contra la etiqueta única en otra zona.
    if ((!hit || hit.score < ANCLA_SCORE_MIN) && campo.tipo !== 'texto') {
      const rescate = rescatarAnclaPorTexto(a.texto, lineas, canvasW, canvasH, a.rect);
      if (rescate) hit = rescate.hit;
    }
    if (!hit || hit.score < ANCLA_SCORE_MIN) continue;
    // Contexto: el PROPIO de la ancla; sin él, el compartido del campo.
    const ctx = a.desambiguadores ?? campo.desambiguadores ?? [];
    if (!contextoPresente(ctx, hit, lineas, canvasW, canvasH)) {
      desambiguacionFallida = true;
      continue;
    }
    votos.push({
      rect: aplicarOffset(hit.rect, a.zona ?? campo.zona),
      referencia: a.rect,
      objetivo: a.rect && a.zona ? aplicarOffset(a.rect, a.zona) : undefined,
      anclaRect: hit.rect,
      score: hit.score,
      texto: a.texto,
      solo_textual: hit.solo_textual === true,
    });
  }
  if (votos.length >= 2) {
    if (!campo.x_absoluto && (campo.tipo === 'firma' || campo.htr)) transformarVotos(votos, canvasW, canvasH);
    // r19 (2026-12-10): el rótulo PROPIO (`campo.ancla`) manda sobre el mejor
    // voto cuando está entre los que coincidieron — es el que se descuenta al
    // medir tinta y el que semilla el ancla local. Sin él, el mejor del clúster.
    const textoPropio = campo.ancla?.texto ? normTxt(campo.ancla.texto) : '';
    const votoPropio = (vs: VotoAncla[]) =>
      textoPropio ? vs.find((v) => normTxt(v.texto) === textoPropio) : undefined;
    // Clústering voraz por score descendente: el clúster del mejor voto arrastra
    // a todos los que coinciden con él (transitivamente vía el centroide NO —
    // solo pares, para que un tercer voto alejado no ensanche el consenso).
    const orden = [...votos].sort((a, b) => b.score - a.score);
    const usados = new Set<number>();
    let mejorCluster: VotoAncla[] = [];
    for (let i = 0; i < orden.length; i++) {
      if (usados.has(i)) continue;
      const cluster = [orden[i]];
      usados.add(i);
      for (let j = i + 1; j < orden.length; j++) {
        if (usados.has(j)) continue;
        if (votosCoinciden(orden[i].rect, orden[j].rect)) {
          cluster.push(orden[j]);
          usados.add(j);
        }
      }
      if (cluster.length > mejorCluster.length) mejorCluster = cluster;
    }
    if (mejorCluster.length >= 2) {
      return {
        rect: rectConsensuado(mejorCluster),
        ancla_rect: (votoPropio(mejorCluster) ?? mejorCluster[0]).anclaRect,
        anclas_rects: mejorCluster.map((v) => v.anclaRect),
        fuente: 'ancla',
        ancla_encontrada: true,
        ancla_consensuada: true,
        // El score reportado es el del MEJOR voto del clúster (conservador:
        // la calidad del anclaje es la de su eslabón más débil NO, la del
        // mejor NO — se reporta la mejor evidencia disponible).
        score: Math.max(...mejorCluster.map((v) => v.score)),
        // Solo si TODO el clúster llegó por bypass (ninguna confirmación
        // geométrica) la caja sigue sin estar probada por posición.
        ancla_solo_textual: mejorCluster.every((v) => v.solo_textual) || undefined,
      };
    }
    // Todos los votos discrepantes (cada clúster es un singleton): el campo
    // cae a la referencia con la bandera explicable — el endurecedor baja un
    // 'ok' así a requiere_revision (jamás se escoge un lado en silencio).
    const rectRef = campo.ancla?.rect ?? campo.anclas?.[0]?.rect;
    if (rectRef) {
      return {
        rect: aplicarOffset(rectRef, campo.zona),
        fuente: 'referencia',
        ancla_encontrada: false,
        anclas_discrepantes: true,
        desambiguacion_fallida: desambiguacionFallida || undefined,
      };
    }
    return null;
  }
  if (votos.length === 1) {
    // Un único voto = ancla única de siempre (retrocompatibilidad total).
    return {
      rect: votos[0].rect,
      ancla_rect: votos[0].anclaRect,
      anclas_rects: [votos[0].anclaRect],
      fuente: 'ancla',
      ancla_encontrada: true,
      score: votos[0].score,
      ancla_solo_textual: votos[0].solo_textual || undefined,
      desambiguacion_fallida: desambiguacionFallida || undefined,
    };
  }
  // Cero votos: sin decisión propia — el caller sigue con respaldo/referencia.
  return null;
}

// ---- FASE 2 (v3.2.0 — corrección del dueño #2, «EL MOLDE ES EL MAPA») ----
// Anclas RELACIONALES: el molde declara `zona_busqueda` (EL FARO) y la relación
// con el contexto local. El motor busca el ancla SOLO dentro del faro y resuelve
// la caja final DENTRO de ese contexto pequeño. Fuera del faro no hay nada —
// jamás una búsqueda global (la palabra "firmante" de un párrafo legal no puede
// robarle el hit a la etiqueta impresa "FIRMA DEL COMPRADOR").

/** Margen de tolerancia del faro (fracción de página): los centros al borde
 * (±1%) cuentan como dentro — tolera el edge del OCR y el pequeño desplazamiento
 * de la etiqueta entre variantes del mismo documento. Exportado para el editor
 * (previsualización del faro con EXACTAMENTE la misma regla que el motor). */
export const FARO_MARGEN = 0.01;

/** ¿El punto (cx, cy) cae dentro del rect (+ margen)? */
function puntoEnRect(cx: number, cy: number, r: RectNorm, margen: number): boolean {
  return (
    cx >= r.x - margen && cx <= r.x + r.w + margen &&
    cy >= r.y - margen && cy <= r.y + r.h + margen
  );
}

/**
 * EL FARO: filtra las líneas OCR al contexto declarado en el molde. Solo las
 * líneas cuyo CENTRO cae dentro de `zona_busqueda` (+ FARO_MARGEN) existen para
 * el campo. Exportado para que el editor filtre sus sugerencias de ancla con la
 * MISMA regla que corre en producción.
 */
export function lineasEnFaro(
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  faro: RectNorm,
): LineaOcr[] {
  return lineas.filter((l) => {
    const cx = (l.bbox[0] + l.bbox[2]) / 2 / canvasW;
    const cy = (l.bbox[1] + l.bbox[3]) / 2 / canvasH;
    return puntoEnRect(cx, cy, faro, FARO_MARGEN);
  });
}

/** Banda adyacente al ancla dentro del faro (relacion.que = 'zona'): del borde
 * del ancla hacia el borde del faro en la dirección pedida. Geometría pura del
 * MAPA declarado — no inventa nada que el molde no haya definido. */
function bandaAdyacente(ancla: RectNorm, faro: RectNorm, direccion: RelacionAncla['direccion']): RectNorm {
  switch (direccion) {
    case 'arriba':
      return { x: faro.x, y: faro.y, w: faro.w, h: Math.max(0.004, ancla.y - faro.y) };
    case 'abajo':
      return {
        x: faro.x,
        y: Math.min(0.999, ancla.y + ancla.h),
        w: faro.w,
        h: Math.max(0.004, faro.y + faro.h - (ancla.y + ancla.h)),
      };
    case 'izquierda':
      return { x: faro.x, y: ancla.y, w: Math.max(0.004, ancla.x - faro.x), h: ancla.h };
    case 'derecha':
      return {
        x: Math.min(0.999, ancla.x + ancla.w),
        y: ancla.y,
        w: Math.max(0.004, faro.x + faro.w - (ancla.x + ancla.w)),
        h: ancla.h,
      };
  }
}

/** Distancia (gap entre caras) del candidato al ancla según la dirección, o
 * null si su centro NO cae en el lado pedido (no es candidato válido). */
function distanciaRelacional(
  cand: RectNorm,
  ancla: RectNorm,
  direccion: RelacionAncla['direccion'],
): number | null {
  const cyCand = cand.y + cand.h / 2;
  const cxCand = cand.x + cand.w / 2;
  switch (direccion) {
    case 'arriba':
      if (cyCand >= ancla.y) return null;
      return Math.max(0, ancla.y - (cand.y + cand.h));
    case 'abajo':
      if (cyCand <= ancla.y + ancla.h) return null;
      return Math.max(0, cand.y - (ancla.y + ancla.h));
    case 'izquierda':
      if (cxCand >= ancla.x) return null;
      return Math.max(0, ancla.x - (cand.x + cand.w));
    case 'derecha':
      if (cxCand <= ancla.x + ancla.w) return null;
      return Math.max(0, cand.x - (ancla.x + ancla.w));
  }
}

/** ¿Los dos rects se solapan? (para excluir la propia línea del ancla como
 * candidata relacional). */
function rectsSeSolapan(a: RectNorm, b: RectNorm): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

interface CandidatoRelacional {
  rect: RectNorm;
  distancia: number;
}

/** Umbral de empate ambiguo (10% de la distancia del elegido, con piso
 * absoluto para distancias ~0). Exportado para la auditoría. */
const UMBRAL_EMPATE_RELACIONAL = 0.1;

/**
 * Elección del candidato por `orden` + distancia. Honestidad (regla del
 * dueño): un empate ambiguo NO se resuelve en silencio — se marca y el campo
 * va a revisión. Con orden='indice' que excede los candidatos → null (honesto:
 * no se toma "el último que haya").
 */
function elegirCandidatoRelacional(
  candidatos: CandidatoRelacional[],
  relacion: RelacionAncla,
): { elegido: RectNorm; ambiguo: boolean } | null {
  if (!candidatos.length) return null;
  const ordenados = [...candidatos].sort((a, b) => a.distancia - b.distancia);
  if (relacion.orden === 'indice') {
    const idx = Math.max(1, Math.round(relacion.indice ?? 1)) - 1;
    if (idx >= ordenados.length) return null; // el N-ésimo pedido NO existe
    return { elegido: ordenados[idx].rect, ambiguo: false };
  }
  const elegido = ordenados[0];
  const piso = elegido.distancia * (1 + UMBRAL_EMPATE_RELACIONAL) + 0.001;
  const ambiguo = ordenados.length > 1 && ordenados[1].distancia <= piso;
  return { elegido: elegido.rect, ambiguo };
}

/** Ajuste fino del candidato con `zona` (finura sobre el candidato, semántica
 * del plan v2 §3.1): x/y = offset; w/h = tamaño FINAL — 0 = heredar el del
 * candidato (así el molde puede solo ensanchar una banda sin recalcular todo). */
function aplicarFinura(candidato: RectNorm, zona: RectNorm): RectNorm {
  return {
    x: candidato.x + zona.x,
    y: candidato.y + zona.y,
    w: zona.w > 0 ? zona.w : candidato.w,
    h: zona.h > 0 ? zona.h : candidato.h,
  };
}

/**
 * FASE F2d (v3.5.0): MISMA semántica que `aplicarFinura` pero con el ajuste fino
 * EXPRESADO EN EL FOTOGRAMA DEL RÓTULO. Cuando el ancla se recuperó fuera del faro,
 * `zona` (offset + tamaño final de la caja de lectura) son cotas normalizadas medidas
 * contra la hoja de referencia: sin escalarlas, un molde calibrado en foto pide
 * `w:0.2` sobre un escaneo donde ese trozo de papel mide otro tanto y la banda cae al
 * vacío (medido en `pag-01`: `forma_pago`/`fecha_pago` rescatados con `ocr_vacio`+
 * `zona_vacia` mientras `concepto`/`importe` sí leían). Se reutilizan kx/ky del propio
 * rótulo (topados), así que la caja viaja con la impresión y no con el fotograma.
 * 0 = heredar el candidato (que ya viene del faro efectivo escalado) — idéntico a la
 * finura clásica cuando kx = ky = 1.
 */
export function aplicarFinuraEscalada(candidato: RectNorm, zona: RectNorm, kx: number, ky: number): RectNorm {
  return {
    x: candidato.x + zona.x * kx,
    y: candidato.y + zona.y * ky,
    w: zona.w > 0 ? zona.w * kx : candidato.w,
    h: zona.h > 0 ? zona.h * ky : candidato.h,
  };
}

/** Clamp del rect final a la página (defensivo — rectAPx ya tolera degenerados,
 * pero el rect del overlay no debe salir del 0-1). */
function clampRect(r: RectNorm): RectNorm {
  const x = Math.min(Math.max(r.x, 0), 0.999);
  const y = Math.min(Math.max(r.y, 0), 0.999);
  return {
    x,
    y,
    w: Math.min(Math.max(r.w, 0.002), 1 - x),
    h: Math.min(Math.max(r.h, 0.002), 1 - y),
  };
}

/**
 * FASE F2d: escala del faro que viaja con su rótulo = (ancho hallado / ancho
 * declarado), TOPADA a [1/RESCATE_ESCALA_MAX, RESCATE_ESCALA_MAX]. El techo no es
 * cosmética: sin él, un bbox del OCR que se duplique (línea fusionada, tachón)
 * duplicaría también la banda de lectura y se tragaría el rótulo vecino — la trampa
 * T4/R11 que el auditor caza. Fuera de ese rango el faro se traslada sin escalar.
 * Exportado porque el test del rescate lo exige explícito.
 */
export const RESCATE_ESCALA_MAX = 2;
export function escalarRescate(declared: number, hallado: number): number {
  if (!(declared > 0) || !(hallado > 0)) return 1;
  return Math.min(RESCATE_ESCALA_MAX, Math.max(1 / RESCATE_ESCALA_MAX, hallado / declared));
}

/**
 * Resuelve el rect de un campo `ancla_relacional` (v3.2.0). Pipeline:
 *
 *  1. FILTRAR EL MUNDO POR EL FARO: solo líneas OCR con centro dentro de
 *     `zona_busqueda` (+1%). El resto de la página NO existe para este campo.
 *  2. BUSCAR EL ANCLA SOLO EN EL FARO: `buscarAncla()` (el fuzzy existente,
 *     con penalización de dígitos y desambiguadores) sobre las líneas filtradas.
 *     Si el texto aparece dos veces en el documento, el faro desambigua por
 *     posición sin necesitar `desambiguadores`.
 *  3. RESOLVER LA CAJA RELATIVA EN EL CONTEXTO PEQUEÑO: candidatos SIEMPRE
 *     dentro del faro (linea = líneas OCR del faro; caja = recuadros huecos
 *     impresos detectados con la detección existente de marca.ts; zona = banda
 *     adyacente geométrica), elegidos por `direccion` + `orden` + distancia.
 *  4. RECT FINAL = candidato + ajuste fino de `zona`.
 *  5. HONESTIDAD: ancla no aparece DENTRO del faro → bandera
 *     `ancla_fuera_de_zona` si aparece fuera (diagnóstico: el faro está mal
 *     puesto o el documento es otra variante) → cae a `ancla.rect` de
 *     referencia (fallback, nunca inventa). Sin candidato en la dirección
 *     pedida → `relacion_sin_candidato` + fallback. Empate ambiguo →
 *     `relacion_ambigua` → requiere_revision, jamás pick silencioso.
 *  6. FASE F2d (v3.5.0) — RECUPERACIÓN DEL FOTOGRAMA: si el MOLDE declaró
 *     `rescate_ancla` (con causa escrita), el paso 5 no cierra la resolución: el
 *     ancla se reintenta en la página completa con las garantías de contenido que
 *     ya existían (`rescatarAnclaPorTexto`: texto perfecto + aparición única, o
 *     única en la columna esperada + `desambiguadores` alrededor del hit) y el
 *     FARO VIAJA con el rótulo (`faroEfectivo`: misma forma, posición anclada al
 *     texto encontrado). El campo sale con `ancla_rescatada_fuera_de_faro` +
 *     `ancla_solo_textual`; con el veredicto por defecto del rescate
 *     (`'revision'`) `endurecerFallbackNoVerificado` lo baja a `requiere_revision`
 *     y jamás cierra `ok`. Sin la clave declarada, el paso 5 es idéntico a v3.4.0.
 *
 * `canvas` (opcional) solo se necesita con relacion.que = 'caja'.
 */
/**
 * FASE F3a (#40 / #47): índice de la línea OCR que CONTIENE el rect dado — la línea del
 * rótulo, que es la cota invariante del encuadre. Se elige por solape vertical del centro
 * (un rótulo puede partirse en dos líneas con el mismo centro).
 */
export function lineaQueContiene(rect: RectNorm, lineas: LineaOcr[], canvasH: number): number {
  const centro = (rect.y + rect.h / 2) * canvasH;
  let mejor = -1;
  let mejorSolape = -1;
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (!l?.bbox) continue;
    if (centro < l.bbox[1] || centro > l.bbox[3]) continue;
    const solape = Math.min(l.bbox[3], (rect.y + rect.h) * canvasH) - Math.max(l.bbox[1], rect.y * canvasH);
    if (solape > mejorSolape) {
      mejorSolape = solape;
      mejor = i;
    }
  }
  return mejor;
}

/**
 * FASE F3a: borde IZQUIERDO del siguiente rótulo declarado que empieza a la derecha de
 * `desdeX` dentro de la línea, o el borde de la línea si no hay ninguno. Esa es la cota de
 * `linea_del_rotulo`: la cierra el texto del papel, no un rect dibujado sobre un fotograma.
 * Medido en el lote del dueño (#47): de 22 bandas con contenido a la derecha del rótulo, SOLO
 * 1 tenía otro rótulo declarado pegado — y es precisamente la que esta función recorta.
 * Compara por TOKENES normalizados (`normTxt`), no por palabras: un glifo inestable parte
 * «N.º» en dos tokens, y el rótulo puede caer en una sola palabra del OCR o al revés.
 */
export function finBandaLineaDelRotulo(
  linea: LineaOcr,
  desdeX: number,
  rotulos: string[],
  propio: string,
): number {
  // Ordenadas por x: el corte es el primer rótulo que APARECE yendo hacia la derecha, y un
  // OCR que entrega las palabras en otro orden no puede mover la cota.
  const pals = (linea.palabras ?? [])
    .filter((p) => p.bbox[2] > desdeX - 1 && p.bbox[0] >= desdeX - 1)
    .sort((a, b) => a.bbox[0] - b.bbox[0]);
  if (!pals.length) return linea.bbox[2];
  const etiquetas = rotulos
    .map((r) => normTxt(r).split(' ').filter(Boolean))
    .filter((t) => t.length && t.join(' ') !== normTxt(propio).split(' ').filter(Boolean).join(' '));
  const largoMax = Math.max(1, ...etiquetas.map((t) => t.length));
  for (let i = 0; i < pals.length; i++) {
    const ventana = normTxt(pals.slice(i, i + largoMax + 1).map((p) => p.texto).join(' '))
      .split(' ')
      .filter(Boolean);
    if (etiquetas.some((t) => ventana.slice(0, t.length).join(' ') === t.join(' '))) {
      return pals[i].bbox[0];
    }
  }
  // Sin rótulo vecino: el borde de la línea (y el borde del último token si el bbox de la
  // línea se queda corto, que pasa con líneas recortadas por el OCR).
  return Math.max(linea.bbox[2], ...pals.map((p) => p.bbox[2]));
}

export function resolverRectRelacional(
  campo: CampoUniversal,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  canvas?: HTMLCanvasElement,
  /** Vocabulario de rótulos DECLARADOS del molde (el texto de cada ancla). Lo consume
   *  solo `relacion.que = 'linea_del_rotulo'`, que necesita saber dónde empieza el rótulo
   *  siguiente para cerrar ahí la banda. Ausente = la banda llega al borde de la línea. */
  rotulos?: string[],
): RectResuelto | null {
  const faro = campo.zona_busqueda;
  const ancla = campo.ancla;
  if (!faro || !ancla?.texto) return null; // sin faro no hay estrategia (validador lo rechaza antes)
  const relacion: RelacionAncla = campo.relacion ?? { direccion: 'arriba', que: 'zona', orden: 'mas_cercano' };
  const banderas: string[] = [];

  // 1+2. Faro primero: la búsqueda nunca ve la página completa (la única
  // excepción es el rescate DECLARADO de FASE F2d, más abajo).
  const lineasFaro = lineasEnFaro(lineas, canvasW, canvasH, faro);

  /** FARO EFECTIVO: el declarado, o EL MISMO RECT TRASLADADO hasta el rótulo
   *  encontrado cuando el rescate de FASE F2d lo autorizó. La FORMA del faro (la
   *  celda impresa, la fila) es geometría del papel y viaja con su rótulo; lo que
   *  se abandona es su posición absoluta, que es justo lo que ataba el molde al
   *  fotograma contra el que se dibujó (#44/#45: ~0,28 de deriva en y entre el
   *  escaneo y la foto del mismo papel). `lineasContexto` son las líneas que caen
   *  dentro del faro efectivo — con ancla dentro del faro son las mismas de
   *  siempre, así que el camino viejo no cambia ni un bit. */
  let faroEfectivo: RectNorm = faro;
  let lineasContexto: LineaOcr[] = lineasFaro;
  /** Escala (kx, ky) aplicada al rótulo recuperado, o null si el ancla cayó en el
   *  faro declarado. El ajuste fino (`zona`) se escala con ella SOLO en el camino del
   *  rescate: son cotas del fotograma de referencia (ver `aplicarFinuraEscalada`). */
  let rescateK: [number, number] | null = null;
  /** Línea de la página donde apareció el rótulo recuperado (null si el ancla cayó en el
   *  faro declarado). Es la referencia de FILA que queda cuando el `rect` se abandonó. */
  let lineaDelRotulo: number | null = null;
  const finura = (candidato: RectNorm): RectNorm => {
    const salida = rescateK
      ? aplicarFinuraEscalada(candidato, campo.zona, rescateK[0], rescateK[1])
      : aplicarFinura(candidato, campo.zona);
    // FASE F2d / refutación C9: un ancla rescatada trae VALOR pero no FILA. Si la banda
    // resuelta cae fuera de la línea donde está el rótulo, lo que se leyó puede ser de un
    // vecino — y entonces NINGUNA corroboración cuenta, porque la validación que la apoya
    // se alimenta de esa misma banda. Coste cero en el camino normal: sin rescate,
    // `lineaDelRotulo` es null.
    if (lineaDelRotulo === null || !salida.h) return salida;
    const l = lineas[lineaDelRotulo];
    if (!l) return salida;
    const centro = (l.bbox[1] + l.bbox[3]) / 2 / canvasH;
    const alto = (l.bbox[3] - l.bbox[1]) / canvasH;
    const bandaCentro = salida.y + salida.h / 2;
    if (Math.abs(bandaCentro - centro) > RESCATE_FILA_HOLGURA * alto) {
      banderas.push(BANDERA_RESCATE_FUERA_DE_FILA);
    }
    return salida;
  };

  /** Fallback de referencia (la posición guardada del escaneo de referencia).
   *  Con que='zona' la banda ES computable desde la referencia (geometría del
   *  mapa); con linea/caja sin candidato, semántica ancla_relativa (offset). */
  const fallbackReferencia = (): RectResuelto | null => {
    if (!ancla.rect) return null;
    const base = relacion.que === 'zona'
      ? bandaAdyacente(ancla.rect, faro, relacion.direccion)
      : ancla.rect;
    return {
      rect: clampRect(aplicarFinura(base, campo.zona)),
      fuente: 'referencia',
      ancla_encontrada: hitUsado !== null,
      banderasRelacionales: banderas.length ? [...banderas] : undefined,
    };
  };

  let hitUsado: HitAncla | null = null;
  let fuenteAncla: 'ancla' | 'respaldo' = 'ancla';
  const hit = buscarAncla(ancla.texto, lineasFaro, canvasW, canvasH, ancla.rect);
  if (hit && hit.score >= ANCLA_SCORE_MIN && desambiguado(campo, hit, lineasFaro, canvasW, canvasH)) {
    hitUsado = hit;
  } else if (campo.ancla_respaldo) {
    const hit2 = buscarAncla(campo.ancla_respaldo, lineasFaro, canvasW, canvasH, ancla.rect);
    if (hit2 && hit2.score >= ANCLA_SCORE_MIN && desambiguado(campo, hit2, lineasFaro, canvasW, canvasH)) {
      hitUsado = hit2;
      fuenteAncla = 'respaldo';
      banderas.push('ancla_respaldo');
    }
  }

  // Diagnóstico honesto: ¿el texto del ancla existe FUERA del faro?
  if (!hitUsado) {
    const hitFuera = buscarAncla(ancla.texto, lineas, canvasW, canvasH, ancla.rect);
    if (hitFuera && hitFuera.score >= ANCLA_SCORE_MIN) banderas.push('ancla_fuera_de_zona');
    // FASE F2d (v3.5.0) — RECUPERACIÓN DEL FOTOGRAMA, DECLARATIVA. El reintento solo
    // corre si el MOLDE lo autorizó con causa escrita (`rescate_ancla`): un documento
    // puede decir «aquí el rótulo manda y el faro solo desambigua» y el de al lado no.
    // Sin la clave —todos los moldes publicados hoy— el comportamiento es EXACTAMENTE
    // el de v3.4.0: bandera + fallback de referencia, búsqueda global NO.
    //
    // DECISIÓN MEDIDA sobre `ancla_fuera_de_zona`: se queda como DIAGNÓSTICO, NO es el
    // desencadenante. Levantarla exige que el rótulo fuera del faro supere
    // `buscarAncla`, y ese filtro aplica la penalización de posición con la cota
    // `ANCLA_TEXUAL_DESPLAZAMIENTO_MAX` (0,3): en el escaneo del dueño los rótulos
    // llegan a dy ~0,32–0,56, así que usar la bandera como llave habría apagado el
    // rescate justo en los corrimientos grandes — el caso que hay que salvar. (Medido
    // en el lote: 4 hojas con `ancla_fuera_de_zona` ×4 y `ancla_rescatada_fuera_de_faro`
    // ×6 sobre `pag-01`; fijado en `rescate-ancla.test.ts`.) El DESENCADENANTE es, por
    // tanto, «el ancla no cayó en el faro» (`!hitUsado`) + la declaración del molde.
    //
    // El reintento no añade garantías nuevas ni quita las existentes: exige match
    // textual PERFECTO con UNA aparición en la página (o una sola en la columna
    // esperada) y los `desambiguadores` declarados alrededor del hit. La posición
    // declarada del ancla SÍ se abandona (es la dependencia del fotograma), por eso el
    // campo sale con `ancla_rescatada_fuera_de_faro` + `ancla_solo_textual` y, salvo
    // que el molde autorice `veredicto: 'ok_si_corroborado'`, `endurecerFallbackNoVerificado`
    // lo baja a `requiere_revision`. Un campo de TINTA no puede cerrar `ok` por aquí
    // (su veredicto ES geometría): `ancla_solo_textual` lo topa con `ancla_sin_geometria`.
    const anclaRef = ancla.rect;
    const rescate =
      campo.rescate_ancla && anclaRef
        ? rescatarAnclaPorTexto(ancla.texto, lineas, canvasW, canvasH, anclaRef)
        : null;
    if (!rescate || !anclaRef || !desambiguado(campo, rescate.hit, lineas, canvasW, canvasH)) {
      return fallbackReferencia();
    }
    banderas.push(BANDERA_RESCATE_ANCLA);
    hitUsado = rescate.hit;
    fuenteAncla = 'ancla';
    // El faro VIAJA CON EL RÓTULO: el afín que lleva el rect declarado del ancla al
    // rect realmente encontrado (traslación + escala del bbox del rótulo). Se traslada
    // porque el encuadre cambia, se escala porque está MEDIDO que la hoja no llega con
    // la misma escala (#45: paso de línea 66–70 px en el escaneo contra ~50 px en la
    // foto, escala uniforme 0,75; y el ancho del propio rótulo varía ~1,3× entre las dos
    // impresiones). La FORMA del faro —la celda impresa, la fila, el hueco hasta el
    // rótulo vecino— sigue siendo geometría declarada en el molde (R8/R12): lo único que
    // deja de valer es su posición y su tamaño absolutos, que son lo que ataba el molde
    // al fotograma. Con w/h declarados 0 no hay escala que aplicar (se traslada solo).
    const kx = escalarRescate(anclaRef.w, rescate.hit.rect.w);
    const ky = escalarRescate(anclaRef.h, rescate.hit.rect.h);
    rescateK = [kx, ky];
    lineaDelRotulo = rescate.linea;
    faroEfectivo = {
      x: rescate.hit.rect.x + (faro.x - anclaRef.x) * kx,
      y: rescate.hit.rect.y + (faro.y - anclaRef.y) * ky,
      w: faro.w * kx,
      h: faro.h * ky,
    };
    lineasContexto = lineasEnFaro(lineas, canvasW, canvasH, faroEfectivo);
  }

  const rectAncla = hitUsado.rect;
  const score = hitUsado.score;
  // El hit salió del rescate F2d (rótulo fuera del faro, recuperado por texto único):
  // se marca como ancla SOLO textual — no hay confirmación geométrica del molde en la
  // posición leída. Es lo que topa los campos de tinta en `ancla_sin_geometria`.
  const rescatada = banderas.includes(BANDERA_RESCATE_ANCLA) || undefined;

  // 2b. FASE F3a (#40) — LA BANDA LA DERIVA EL RÓTULO, NO EL FARO. El valor vive en la
  // MISMA línea OCR del rótulo, desde su borde derecho hasta donde empieza el siguiente
  // rótulo declarado (o el borde de la línea). Es la única cota que sobrevive entre
  // instancias del mismo documento: #47 midió 22 bandas con contenido a la derecha y 1
  // contaminada por otro rótulo sobre 40 pares rótulo×hoja, y descartó la caída «una
  // línea abajo» (18 de 19 líneas inferiores empiezan ANTES de que termine el rótulo, o
  // sea son otra columna de la misma fila). Con `rect` abandonado (#45) ya no hay nada
  // más que poder cotear.
  if (relacion.que === 'linea_del_rotulo') {
    const idx = lineaDelRotulo ?? lineaQueContiene(rectAncla, lineas, canvasH);
    const l = idx >= 0 && idx < lineas.length ? lineas[idx] : null;
    const x0px = (rectAncla.x + rectAncla.w) * canvasW;
    const finPx = l ? finBandaLineaDelRotulo(l, x0px, rotulos ?? [], ancla.texto) : x0px;
    // La banda está vacía si NINGUNA palabra tiene su centro dentro: es la MISMA
    // regla con la que `textoEnRect` decide qué se lee. Medido en Recibo julian.jpg
    // (2026-12-07): «Fecha de pago:» y «01/12/2026» llegan como dos líneas OCR de
    // la misma fila; la cola de los dos puntos daba 2 px de banda y el motor
    // intentaba leerla (ocr_vacio) en vez de caer a la banda de respaldo del molde.
    const hayPalabraEnBanda =
      l !== null &&
      l.palabras.some((p) => {
        const centro = (p.bbox[0] + p.bbox[2]) / 2;
        return centro > x0px && centro < finPx;
      });
    if (!l || finPx - x0px <= 1 || !hayPalabraEnBanda) {
      // Diagnóstico y regla 7 a la vez: si la línea del rótulo está vacía a la derecha,
      // el valor NO es de esta banda (va manuscrito debajo, o no está). No se inventa:
      // se cae a la referencia, que por contrato nunca cierra un obligatorio.
      banderas.push('banda_de_linea_vacia');
      return fallbackReferencia();
    }
    const cruda: RectNorm = {
      x: rectAncla.x + rectAncla.w,
      y: l.bbox[1] / canvasH,
      w: (finPx - x0px) / canvasW,
      h: (l.bbox[3] - l.bbox[1]) / canvasH,
    };
    const salida = clampRect(finura(cruda));
    // La holgura declarada (`zona`) puede RECORTAR la banda de la fila — mover el corte a
    // la izquierda o achicar— pero NUNCA sacarla de ella: cruzar el borde derecho es leer
    // el rótulo vecino (trampa R12) y cruzar el borde inferior es la fila ajena del C9.
    // La contención es lo que hace que `linea_del_rotulo` sobreviva entre fotogramas.
    const x0n = rectAncla.x + rectAncla.w;
    const x1n = finPx / canvasW;
    const y0n = l.bbox[1] / canvasH;
    const y1n = l.bbox[3] / canvasH;
    const anchoMax = Math.max(0.002, x1n - x0n);
    const w = Math.max(0.002, Math.min(salida.w, anchoMax));
    const altoMax = Math.max(0.002, y1n - y0n);
    const h = Math.max(0.002, Math.min(salida.h, altoMax));
    const x = Math.min(Math.max(salida.x, x0n), x1n - w);
    const y = Math.min(Math.max(salida.y, y0n), y1n - h);
    if (x !== salida.x || y !== salida.y || w !== salida.w || h !== salida.h) {
      // Auditable: el molde pidió holgura fuera de la fila y la relación la devolvió.
      banderas.push('banda_recortada_a_la_fila');
    }
    salida.x = x;
    salida.y = y;
    salida.w = w;
    salida.h = h;
    return {
      rect: salida,
      ancla_rect: rectAncla,
      fuente: fuenteAncla,
      ancla_encontrada: true,
      score,
      banderasRelacionales: banderas.length ? [...banderas] : undefined,
      ancla_solo_textual: rescatada,
    };
  }

  // 3. Candidatos SIEMPRE dentro del faro (efectivo: el declarado, o el que viajó
  // con el rótulo cuando el molde autorizó el rescate).
  if (relacion.que === 'zona') {
    // Banda adyacente: geometría pura del mapa (ancla → borde del faro).
    const banda = bandaAdyacente(rectAncla, faroEfectivo, relacion.direccion);
    return {
      rect: clampRect(finura(banda)),
      ancla_rect: rectAncla,
      fuente: fuenteAncla,
      ancla_encontrada: true,
      score,
      banderasRelacionales: banderas.length ? [...banderas] : undefined,
      ancla_solo_textual: rescatada,
    };
  }

  if (relacion.que === 'linea') {
    const candidatos: CandidatoRelacional[] = [];
    for (const l of lineasContexto) {
      const r: RectNorm = {
        x: l.bbox[0] / canvasW,
        y: l.bbox[1] / canvasH,
        w: (l.bbox[2] - l.bbox[0]) / canvasW,
        h: (l.bbox[3] - l.bbox[1]) / canvasH,
      };
      if (rectsSeSolapan(r, rectAncla)) continue; // la propia línea del ancla no es candidata
      const d = distanciaRelacional(r, rectAncla, relacion.direccion);
      if (d === null) continue;
      candidatos.push({ rect: r, distancia: d });
    }
    const sel = elegirCandidatoRelacional(candidatos, relacion);
    if (!sel) {
      banderas.push('relacion_sin_candidato');
      return fallbackReferencia();
    }
    return {
      rect: clampRect(finura(sel.elegido)),
      ancla_rect: rectAncla,
      fuente: fuenteAncla,
      ancla_encontrada: true,
      score,
      banderasRelacionales: banderas.length ? [...banderas] : undefined,
      ambiguo: sel.ambiguo || undefined,
      ancla_solo_textual: rescatada,
    };
  }

  // relacion.que === 'caja': recuadros huecos del faro (detección existente de
  // marca.ts, expuesta — cero detección nueva). Sin canvas no hay candidatos:
  // degradación honesta a referencia (jamás se inventa la caja).
  if (!canvas) {
    banderas.push('relacion_sin_candidato');
    return fallbackReferencia();
  }
  const cajas = detectarCajasHuecas(canvas, faroEfectivo);
  const candidatos: CandidatoRelacional[] = [];
  for (const c of cajas) {
    if (rectsSeSolapan(c, rectAncla)) continue;
    const d = distanciaRelacional(c, rectAncla, relacion.direccion);
    if (d === null) continue;
    candidatos.push({ rect: c, distancia: d });
  }
  const selCaja = elegirCandidatoRelacional(candidatos, relacion);
  if (!selCaja) {
    banderas.push('relacion_sin_candidato');
    return fallbackReferencia();
  }
  return {
    rect: clampRect(finura(selCaja.elegido)),
    ancla_rect: rectAncla,
    fuente: fuenteAncla,
    ancla_encontrada: true,
    score,
    banderasRelacionales: banderas.length ? [...banderas] : undefined,
    ambiguo: selCaja.ambiguo || undefined,
    ancla_solo_textual: rescatada,
  };
}

/** Resuelve el rectángulo final de un campo sobre una página OCR-izada. */
export function resolverRectCampo(
  campo: CampoUniversal,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  /**
   * FASE 2: canvas de la página (opcional) — solo lo consume la estrategia
   * `ancla_relacional` con relacion.que = 'caja' (detección de recuadros).
   * Los caminos existentes (zona_fija / ancla_relativa) NO lo tocan.
   */
  canvas?: HTMLCanvasElement,
  /** FASE F3a: vocabulario de rótulos del molde (ver `resolverRectRelacional`). */
  rotulos?: string[],
): RectResuelto | null {
  if (campo.estrategia === 'zona_fija') {
    return { rect: { ...campo.zona }, fuente: 'fija', ancla_encontrada: true };
  }
  if (campo.estrategia === 'ancla_relacional') {
    return resolverRectRelacional(campo, lineas, canvasW, canvasH, canvas, rotulos);
  }
  const ancla = campo.ancla;
  if (!ancla?.texto) return null;

  const aplicarOffset = (base: RectNorm): RectNorm => ({
    x: campo.x_absoluto ? campo.zona.x : base.x + campo.zona.x,
    y: base.y + campo.zona.y,
    w: campo.zona.w,
    h: campo.zona.h,
  });

  // FASE 3 (v3.3.0 — voto): con `anclas[]` declaradas la resolución es POR
  // CONSENSO (nunca global). El path solo entra con ≥2 anclas válidas (el
  // validador rechaza listas de 1 — para eso está `ancla`). Un único voto
  // dentro de resolverPorVoto replica EXACTAMENTE la semántica de la ancla
  // única; cero votos cae al respaldo global / referencia de abajo.
  if (campo.anclas && campo.anclas.length >= 2) {
    const voto = resolverPorVoto(campo, lineas, canvasW, canvasH);
    if (voto) return voto;
    // Voto sin decisión (0 votos): seguir con respaldo/referencia.
  }

  let desambiguacionFallida = false;
  const hit = buscarAncla(ancla.texto, lineas, canvasW, canvasH, ancla.rect);
  if (hit && hit.score >= ANCLA_SCORE_MIN) {
    if (desambiguado(campo, hit, lineas, canvasW, canvasH)) {
      return {
        rect: aplicarOffset(hit.rect),
        ancla_rect: hit.rect,
        fuente: 'ancla',
        ancla_encontrada: true,
        score: hit.score,
        ancla_solo_textual: hit.solo_textual || undefined,
      };
    }
    desambiguacionFallida = true;
  }
  if (campo.tipo !== 'texto') {
    // r19: tinta en canvas re-escalado — el match perfecto y ÚNICO del rótulo
    // vale aunque el desplazamiento supere la cota del bypass (ver
    // `resolverPorVoto`). Queda `ancla_solo_textual`; un campo de tinta nunca
    // cierra `ok` sin `ancla_rect` (endurecerFallbackNoVerificado).
    const rescate = rescatarAnclaPorTexto(ancla.texto, lineas, canvasW, canvasH, ancla.rect);
    if (rescate && desambiguado(campo, rescate.hit, lineas, canvasW, canvasH)) {
      return {
        rect: aplicarOffset(rescate.hit.rect),
        ancla_rect: rescate.hit.rect,
        fuente: 'ancla',
        ancla_encontrada: true,
        score: rescate.hit.score,
        ancla_solo_textual: true,
      };
    }
  }
  if (campo.ancla_respaldo) {
    const hit2 = buscarAncla(campo.ancla_respaldo, lineas, canvasW, canvasH, ancla.rect);
    if (hit2 && hit2.score >= ANCLA_SCORE_MIN) {
      if (desambiguado(campo, hit2, lineas, canvasW, canvasH)) {
        return {
          rect: aplicarOffset(hit2.rect),
          ancla_rect: hit2.rect,
          fuente: 'respaldo',
          ancla_encontrada: true,
          score: hit2.score,
          ancla_solo_textual: hit2.solo_textual || undefined,
        };
      }
      desambiguacionFallida = true;
    }
  }
  // Fallback: usar la posición de referencia guardada en el molde.
  if (ancla.rect) {
    return {
      rect: aplicarOffset(ancla.rect),
      fuente: 'referencia',
      ancla_encontrada: false,
      desambiguacion_fallida: desambiguacionFallida || undefined,
    };
  }
  return null;
}

/** Rect resuelto SIN OCR (para dibujar en el editor): usa la referencia guardada. */
export function rectEditor(campo: CampoUniversal): RectNorm | null {
  if (campo.estrategia === 'zona_fija') return { ...campo.zona };
  // FASE 3 (voto): el editor dibuja la ancla PRINCIPAL; si el campo solo
  // declara `anclas[]`, la primera de la lista es la principal de dibujo.
  const anclaDibujo = campo.ancla ?? (campo.anclas?.length ? campo.anclas[0] : undefined);
  // FASE 2 (v3.2.0): el relacional dibuja la resolución DE REFERENCIA — con
  // que='zona' la banda es geometría del mapa (ancla.rect → borde del faro);
  // con linea/caja sin OCR, semántica de offset sobre ancla.rect (igual que
  // ancla_relativa). Sin ancla.rect → null (el lienzo lo marca NO EVALUABLE).
  if (campo.estrategia === 'ancla_relacional') {
    if (!anclaDibujo?.rect || !campo.zona_busqueda) return null;
    const relacion = campo.relacion ?? { direccion: 'arriba' as const, que: 'zona' as const, orden: 'mas_cercano' as const };
    const base = relacion.que === 'zona'
      ? bandaAdyacente(anclaDibujo.rect, campo.zona_busqueda, relacion.direccion)
      : anclaDibujo.rect;
    return aplicarFinura(base, campo.zona);
  }
  if (!anclaDibujo?.rect) return anclaDibujo?.texto ? null : { ...campo.zona };
  return {
    x: campo.x_absoluto ? campo.zona.x : anclaDibujo.rect.x + campo.zona.x,
    y: anclaDibujo.rect.y + campo.zona.y,
    w: campo.zona.w,
    h: campo.zona.h,
  };
}

/**
 * Rect normalizado → píxeles. N-4: si el rect trae componentes no finitos o
 * degenerados (molde malformado), devuelve null en vez de NaN/IndexSizeError —
 * la corrida sobrevive con bandera `zona_invalida`.
 */
function rectAPx(
  rect: RectNorm,
  w: number,
  h: number,
  margen = 0.004,
): [number, number, number, number] | null {
  if (
    !Number.isFinite(rect.x) || !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.w) || !Number.isFinite(rect.h) ||
    rect.w <= 0 || rect.h <= 0
  ) {
    return null;
  }
  const mx = rect.w * margen + 0.002;
  const my = rect.h * margen + 0.002;
  const x0 = Math.max(0, Math.floor((rect.x - mx) * w));
  const y0 = Math.max(0, Math.floor((rect.y - my) * h));
  const x1 = Math.min(w, Math.ceil((rect.x + rect.w + mx) * w));
  const y1 = Math.min(h, Math.ceil((rect.y + rect.h + my) * h));
  const cw = x1 - x0;
  const ch = y1 - y0;
  if (cw <= 2 || ch <= 2) return null;
  return [x0, y0, cw, ch];
}

function recortar(
  canvas: HTMLCanvasElement,
  rect: RectNorm,
): { crop: HTMLCanvasElement; dims: [number, number] } | null {
  const px = rectAPx(rect, canvas.width, canvas.height);
  if (!px) return null;
  const [x, y, cw, ch] = px;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, x, y, cw, ch, 0, 0, cw, ch);
  return { crop: c, dims: [cw, ch] };
}

function cropDataUrl(
  canvas: HTMLCanvasElement,
  rect: RectNorm,
  maxPx = 420,
  q = 0.72,
): { crop: string; dims: [number, number] } | null {
  const r = recortar(canvas, rect);
  if (!r) return null;
  const { crop } = r;
  let src = crop;
  if (crop.width > maxPx) {
    src = document.createElement('canvas');
    src.width = maxPx;
    src.height = Math.max(1, Math.round((crop.height * maxPx) / crop.width));
    const ctx = src.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(crop, 0, 0, src.width, src.height);
  }
  return { crop: src.toDataURL('image/jpeg', q), dims: [crop.width, crop.height] };
}

function medirTinta(crop: HTMLCanvasElement): number {
  const gray = canvasGrayscale(crop);
  const ctx = gray.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, gray.width, gray.height);
  const g = new Uint8Array(gray.width * gray.height);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = img.data[p];
  const bin = binarizeNoLines(g, gray.width, gray.height, 0.083);
  return inkRatio(bin, [0, 0, gray.width, gray.height], { fraccion_ancho: 0.5, grosor_max: 6 });
}

/** Escala de grises plana de un canvas con sus dims (null si es degenerado). */
function grisesDe(src: HTMLCanvasElement): { g: Uint8Array; w: number; h: number } | null {
  if (src.width < 4 || src.height < 4) return null;
  const gray = canvasGrayscale(src);
  const ctx = gray.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, gray.width, gray.height);
  const g = new Uint8Array(gray.width * gray.height);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = img.data[p];
  return { g, w: gray.width, h: gray.height };
}

/**
 * Ronda #34 — MEDICIÓN INFORMATIVA del recuadro COMPLETO de una firma (la caja
 * tal como la dibujó el dueño, con la palabra «Firma» y sus líneas dentro): la
 * misma cadena de filtros que `medirTinta`, pero sin descontar la franja del
 * rótulo, más la fracción de negro crudo.
 *
 * Sirve para separar la constante de fondo (solo imprenta) del salto que
 * produce una rúbrica real. NO interviene en el veredicto: `ratio` sigue mandando.
 * `ratioDelRect` lo reutiliza cuando la zona medida ya es el rect completo.
 */
function medirRectCompleto(
  crop: HTMLCanvasElement,
  ratioDelRect?: number,
): { ratio_rect: number; negro_rect: number } | null {
  const gr = grisesDe(crop);
  if (!gr) return null;
  let ratio = ratioDelRect;
  if (ratio === undefined) {
    const bin = binarizeNoLines(gr.g, gr.w, gr.h, 0.083);
    ratio = inkRatio(bin, [0, 0, gr.w, gr.h], { fraccion_ancho: 0.5, grosor_max: 6 });
  }
  return { ratio_rect: ratio, negro_rect: fraccionNegro(gr.g) };
}

/** Margen (normalizado) a cada lado del bbox del ancla al descontar su franja. */
const TINTA_ANCLA_MARGEN = 0.003;

/**
 * Ronda #35 (2026-12-04) — negro CRUDO de la ZONA QUE SE MIDIÓ, es decir el rect ya
 * descontada la franja del rótulo (`rectTintaEfectivo`), y si pasa el piso de «esto no es
 * papel». El corte y su porqué viven con la primitiva: `PISO_NO_PAPEL` en `imageproc`.
 * `negro === null` = zona degenerada: la guarda NO dispara (no se afirma nada en ningún
 * sentido) y `zona_invalida`/el veredicto de tinta siguen su camino.
 */
function medirFondoZona(crop: HTMLCanvasElement): { negro: number | null; fueraDePapel: boolean } {
  const gr = grisesDe(crop);
  const negro = gr ? fraccionNegro(gr.g) : null;
  return { negro, fueraDePapel: negro !== null && negro > PISO_NO_PAPEL };
}

/**
 * Rect efectivo para MEDIR tinta cuando el recuadro de una firma contiene su
 * propio rótulo impreso («Firma»): el recuadro se conserva como lo dibujó el
 * dueño (overlay y recorte forense con la palabra dentro), pero la medición
 * descarta la franja horizontal del rótulo para no contar la impresión como
 * rúbrica. `ancla` es el bbox del texto hallado por OCR, así que la franja sigue
 * a la palabra en cada imagen.
 *
 * Sin solape devuelve el rect intacto; si la franja restante es demasiado
 * pequeña devuelve null para no confundir el rótulo con una firma.
 */
export function rectTintaEfectivo(rect: RectNorm, ancla?: RectNorm | null): RectNorm | null {
  if (!ancla) return rect;
  const solapeX = Math.min(rect.x + rect.w, ancla.x + ancla.w) - Math.max(rect.x, ancla.x);
  if (solapeX <= 0) return rect;
  const b0 = ancla.y - TINTA_ANCLA_MARGEN;
  const b1 = ancla.y + ancla.h + TINTA_ANCLA_MARGEN;
  const solapeY = Math.min(rect.y + rect.h, b1) - Math.max(rect.y, b0);
  if (solapeY <= 0) return rect;
  const arriba = { ...rect, h: Math.max(0, Math.min(rect.y + rect.h, b0) - rect.y) };
  const abajo = {
    ...rect,
    y: Math.max(rect.y, b1),
    h: Math.max(0, rect.y + rect.h - Math.max(rect.y, b1)),
  };
  const mejor = arriba.h >= abajo.h ? arriba : abajo;
  return mejor.h >= Math.min(0.01, rect.h * 0.25) ? mejor : null;
}

/**
 * r19 (2026-12-10): la MISMA regla con VARIAS anclas. Cuando un campo de tinta
 * vota con anclas fijas vecinas (el rótulo propio, el de la fila de al lado, el
 * párrafo impreso de abajo), cualquiera de ellas puede caer dentro del recorte,
 * y la impresión de una palabra NO es rúbrica. Se descuenta cada franja en
 * cadena; si alguna deja la banda demasiado pequeña, `null` — sin medición, y
 * el campo va a revisión (jamás un `ok` por texto impreso).
 */
export function rectTintaEfectivoMultiple(
  rect: RectNorm,
  anclas: (RectNorm | null | undefined)[],
): RectNorm | null {
  let actual: RectNorm | null = rect;
  for (const a of anclas) {
    if (!actual) return null;
    if (!a) continue;
    actual = rectTintaEfectivo(actual, a);
  }
  return actual;
}

/** r20 (2026-12-10, pedido del dueño: «podemos guiarnos con la línea pero que el
 *  recorte salga con el texto»). La guía de la raya (r18) apoya la caja en la
 *  línea y deja el rótulo impreso afuera; el recorte forense y el overlay deben
 *  conservar la etiqueta para saber a qué pertenece el trazo. Se UNEN las dos
 *  cajas solo cuando el rótulo comparte columna (≥50% de su ancho) y está pegado
 *  (hueco vertical ≤ 0,05) — un rótulo lejano o de otra columna no agranda el
 *  recorte. La MEDICIÓN no cambia: sigue sobre `rectTintaEfectivoMultiple`. */
export const ROTULO_EXHIBICION_HUECO = 0.05;
export function rectExhibicionConRotulo(rect: RectNorm, rotulo?: RectNorm | null): RectNorm {
  if (!rotulo || rotulo.w <= 0 || rotulo.h <= 0) return rect;
  const solapeX = Math.min(rect.x + rect.w, rotulo.x + rotulo.w) - Math.max(rect.x, rotulo.x);
  if (solapeX < Math.min(rotulo.w, rect.w) * 0.5) return rect;
  const hueco = Math.max(rect.y - (rotulo.y + rotulo.h), rotulo.y - (rect.y + rect.h), 0);
  if (hueco > ROTULO_EXHIBICION_HUECO) return rect;
  const x = Math.max(0, Math.min(rect.x, rotulo.x));
  const y = Math.max(0, Math.min(rect.y, rotulo.y));
  const x2 = Math.min(1, Math.max(rect.x + rect.w, rotulo.x + rotulo.w));
  const y2 = Math.min(1, Math.max(rect.y + rect.h, rotulo.y + rotulo.h));
  return { x, y, w: x2 - x, h: y2 - y };
}

/**
 * Banda de escala de encuadre admitida: son las MISMAS franjas que ya rigen el afín
 * cuando la página viene recortada (`ARNES_ESCALA_RECORTE_MIN`/`ARNES_ESCALA_RECORTE`).
 * Fuera de ellas la señal ya no es «la hoja ocupa menos/más del encuadre» — es otro
 * papel o un OCR fallando — y el recorte no se mueve.
 */
const ENCUADRE_MIN = 0.5;
const ENCUADRE_MAX = 1.8;
/** Con menos de TRES anclas no hay mediana defendible: con dos, un rótulo pegado a otro
 *  (bbox inflado) arrastra la escala de toda la página. */
const ENCUADRE_ANCLAS_MIN = 3;
/** Desviación a partir de la cual el cambio de tamaño se señala (por debajo, el
 *  recorte se queda EXACTAMENTE como estaba: ruido de bbox no es encuadre). */
const ENCUADRE_INSIGNIA_MIN = 0.08;

const medianaDe = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const encuadreEnBanda = (k: { ex: number; ey: number }): boolean =>
  Number.isFinite(k.ex) &&
  Number.isFinite(k.ey) &&
  k.ex >= ENCUADRE_MIN &&
  k.ex <= ENCUADRE_MAX &&
  k.ey >= ENCUADRE_MIN &&
  k.ey <= ENCUADRE_MAX;

/** ¿La señal de encuadre justifica mover el recorte? (mismo tope que la insignia). */
export function encuadreDifiere(k: { ex: number; ey: number }): boolean {
  return (
    Math.abs(k.ex - 1) > ENCUADRE_INSIGNIA_MIN || Math.abs(k.ey - 1) > ENCUADRE_INSIGNIA_MIN
  );
}

/**
 * CUÁNTO ocupa la hoja el encuadre de ESTA imagen frente a la hoja de referencia donde
 * se calibró el molde. Medido, no supuesto: el OCR devuelve el bbox del rótulo en esta
 * foto (`r.ancla_rect`) y el molde declara el suyo (`ancla.rect`); el cociente ES la
 * escala de la hoja dentro del marco. Cuando el arnés ya ajustó un afín
 * referencia→imagen se usan SUS diagonales (regresión robusta por inliers, `origen:
 * 'afin'`); si no, la mediana de cocientes por ancla (`'ratios'`).
 * `null` = menos de 3 muestras, o escala fuera de banda ⇒ comportamiento idéntico a hoy.
 */
export function escalaDeEncuadre(
  defs: readonly CampoUniversal[],
  resultados: readonly ResultadoCampoUniversal[],
  arnes?: DiagnosticoArnes | null,
): EncuadrePagina | null {
  if (arnes?.escala && encuadreEnBanda(arnes.escala)) {
    return { ex: arnes.escala.ex, ey: arnes.escala.ey, anclas: arnes.anclas, origen: 'afin' };
  }
  const porId = new Map(defs.map((d) => [d.id, d]));
  const xs: number[] = [];
  const ys: number[] = [];
  for (const r of resultados) {
    if (r.fuente !== 'ancla' && r.fuente !== 'respaldo') continue;
    const med = r.ancla_rect;
    const ref = porId.get(r.id)?.ancla?.rect;
    if (!med || !ref || med.w <= 0 || med.h <= 0 || ref.w <= 0 || ref.h <= 0) continue;
    const rx = med.w / ref.w;
    const ry = med.h / ref.h;
    if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
    xs.push(rx);
    ys.push(ry);
  }
  if (xs.length < ENCUADRE_ANCLAS_MIN) return null;
  const k = { ex: medianaDe(xs), ey: medianaDe(ys) };
  if (!encuadreEnBanda(k)) return null;
  return { ...k, anclas: xs.length, origen: 'ratios' };
}

/**
 * Rect del RECORTE: la zona de plantilla MAPEADA ALREDEDOR del ancla medida y escalada
 * por `k`. El ancla es el punto fijo —es evidencia de esta imagen, no coordenadas de
 * memoria—; lo que se reescala es la distancia a ella y el tamaño de la franja, que es
 * justo lo que deja de corresponder cuando la hoja ocupa otra fracción del encuadre.
 */
export function rectMuestraTinta(
  rect: RectNorm,
  ancla: RectNorm,
  k: { ex: number; ey: number },
): RectNorm | null {
  if (
    !Number.isFinite(rect.x) || !Number.isFinite(rect.y) ||
    rect.w <= 0 || rect.h <= 0 ||
    !Number.isFinite(ancla.x) || !Number.isFinite(ancla.y) ||
    ancla.w <= 0 || ancla.h <= 0
  ) {
    return null;
  }
  const cx = ancla.x + ancla.w / 2;
  const cy = ancla.y + ancla.h / 2;
  const w = rect.w * k.ex;
  const h = rect.h * k.ey;
  if (w <= 0 || h <= 0) return null;
  return clampRect({
    x: cx + (rect.x + rect.w / 2 - cx) * k.ex - w / 2,
    y: cy + (rect.y + rect.h / 2 - cy) * k.ey - h / 2,
    w,
    h,
  });
}

/**
 * PASO VISUAL (plan 2026-11-30): NO cambia una medición. Corre DESPUÉS del ancla, del
 * arnés y del escalón de tinta —cuando `rect` ya es definitivo— y reencuadra solo el
 * recorte que se muestra (`crop`/`crop_dims`), que es lo que el dueño inspecciona en la
 * tarjeta. Se salta a propósito:
 *  * `fuente:'arnes'` o `rotulo_hermanado`: su rect ya salió del afín, que INCLUDE la
 *    escala; escalarlo otra vez sería doble.
 *  * campos sin `ancla_rect` (zona_fija, plantilla): sin punto fijo medido no hay a qué
 *    anclar la escala ⇒ mismo recorte de siempre.
 *  * texto impreso: su evidencia es el par Clave : Valor, no el recorte.
 * `fuente:'tinta'` es el caso aparte: su `rect` es el clúster MEDIDO en esta foto, así
 *  que escalarlo sería deformar una medición. Ahí el recorte es la UNIÓN del clúster con
 *  la zona escalada — la firma entera dentro, aunque el trazo pase de largo.
 */
function aplicarEncuadreVisual(
  campos: readonly CampoUniversal[],
  resultados: ResultadoCampoUniversal[],
  canvas: HTMLCanvasElement,
  canvasTinta: HTMLCanvasElement | null | undefined,
  previews: boolean,
  k: EncuadrePagina | null,
): void {
  const porId = new Map(campos.map((c) => [c.id, c]));
  for (const r of resultados) {
    const def = porId.get(r.id);
    if (!def || !r.rect || !r.ancla_rect || !campoEsDeTinta(def)) continue;
    if (r.fuente === 'arnes' || r.banderas.includes('rotulo_hermanado')) continue;
    if (def.margen_muestra && r.fuente === 'ancla') {
      // Las anclas ya desplazaron y escalaron la zona. Una segunda escala
      // respecto del rótulo movería la celda vecina una segunda vez.
      const [iz, ar, de, ab] = def.margen_muestra;
      const { x, y, w, h } = r.rect;
      const x0 = Math.max(0, x - iz*w), y0 = Math.max(0, y - ar*h);
      r.rect_muestra = { x: x0, y: y0, w: Math.min(1, x+(1+de)*w)-x0, h: Math.min(1, y+(1+ab)*h)-y0 };
      if (previews) {
        const cap = cropDataUrl(def.htr ? canvas : fuenteParaTinta(canvas, canvasTinta, def), r.rect_muestra);
        r.crop = cap?.crop ?? null;
        r.crop_dims = cap?.dims ?? null;
      }
      continue;
    }
    if (!k || !encuadreDifiere(k)) continue;
    const plantilla = def.ancla?.rect && def.zona
      ? { x: def.ancla.rect.x + def.zona.x, y: def.ancla.rect.y + def.zona.y, w: def.zona.w, h: def.zona.h }
      : null;
    // `tinta`: se escala la ZONA DECLARADA y se une al clúster medido (el clúster es
    // evidencia de esta foto, deformarlo sería medir dos veces). Los demás: el rect que ya
    // sigue al ancla, que lo único heredado de la plantilla es el TAMAÑO.
    const escalado = rectMuestraTinta(r.fuente === 'tinta' ? plantilla ?? r.rect : r.rect, r.ancla_rect, k);
    if (!escalado) continue;
    const muestra = r.fuente === 'tinta'
      ? clampRect({
          x: Math.min(escalado.x, r.rect.x),
          y: Math.min(escalado.y, r.rect.y),
          w: Math.max(escalado.x + escalado.w, r.rect.x + r.rect.w) - Math.min(escalado.x, r.rect.x),
          h: Math.max(escalado.y + escalado.h, r.rect.y + r.rect.h) - Math.min(escalado.y, r.rect.y),
        })
      : escalado;
    if (muestra.w <= 0.005 || muestra.h <= 0.005) continue;
    r.rect_muestra = muestra;
    if (!r.banderas.includes('encuadre_ajustado')) r.banderas.push('encuadre_ajustado');
    if (!previews) continue;
    const cap = cropDataUrl(fuenteParaTinta(canvas, canvasTinta, def), muestra);
    if (cap) {
      r.crop = cap.crop;
      r.crop_dims = cap.dims;
    }
  }
}

/**
 * ¿El campo se mide sobre TINTA? Los tres tipos cuya señal ES la marca del
 * papel (rúbrica, check, «diligenciado») más todo manuscrito (`htr`), cuyo
 * recorte se ve —y se midió— con la misma condición de imagen. El texto
 * IMPRESO queda fuera: su lectura viene del mapa OCR del `original` y su
 * preview debe ser lo que el OCR miró.
 */
export function campoEsDeTinta(campo: CampoUniversal): boolean {
  return (
    campo.tipo === 'firma' ||
    campo.tipo === 'presencia' ||
    campo.tipo === 'checkbox' ||
    campo.htr === true
  );
}

/**
 * Canvas del que se recorta un campo de tinta/manuscrito: el B/W del filtro de
 * Tamiz si la app lo pasó, si no el canvas de siempre (comportamiento
 * histórico idéntico).
 *
 * DOCTRINA DE MEDICIÓN (no es un adorno): `medirTinta` umbraliza con umbral
 * ADAPTATIVO de ventana 31 px sobre lo que recorte. El B/W de página ya viene
 * de un Bradley-Roth de ventana grande: pasarlo es umbralizar sobre lo ya
 * umbralizado, así que SOLO es válido si las dos imágenes están a las MISMAS
 * dims de análisis (la ventana de 31 px tiene que significar los mismos
 * milímetros de papel).Dims distintas ⇒ se IGNORA el B/W y se mide el
 * original — degradación honesta, no medición en una escala fantasma.
 */
function fuenteParaTinta(
  canvas: HTMLCanvasElement,
  canvasTinta: HTMLCanvasElement | null | undefined,
  campo: CampoUniversal,
): HTMLCanvasElement {
  if (!canvasTinta || !campoEsDeTinta(campo)) return canvas;
  if (canvasTinta.width !== canvas.width || canvasTinta.height !== canvas.height) return canvas;
  return canvasTinta;
}

function confPresencia(ratio: number, umbral: number): number {
  const margen = Math.abs(ratio - umbral) / Math.max(umbral, 0.02);
  return Math.min(0.97, 0.55 + 0.42 * Math.min(1, margen));
}

// ---- FASE 1 (plan extracción relacional): lectura desde el mapa OCR global ----

/**
 * Extrae el texto de un campo desde el MAPA OCR GLOBAL de la página (la pasada
 * única de `ocrLines`, ya pagada) en vez de re-OCrear el recorte de cada
 * campo (12 campos = 12 pasadas extra que además leían recortes encogidos:
 * Causa B del diagnóstico — la altura de banda relativa al alto del canvas
 * adelgazaba el recorte y degradaba el OCR en un ciclo de realimentación).
 *
 * Reglas de inclusión (plan FASE 1a):
 * - Se incluyen las PALABRAS cuyo CENTRO cae dentro del rect resuelto (recorte
 *   fino: la etiqueta impresa vecina queda fuera aunque su línea cruce).
 * - Orden de lectura natural: filas arriba→abajo agrupadas por cercanía
 *   vertical, palabras izquierda→derecha dentro de cada fila.
 * - Confianza: media de las confianzas de las palabras incluidas; si ninguna
 *   palabra reporta confianza → null ("sin señal", N-9/G-3 — jamás inventado).
 *
 * El texto que no quedó en el mapa global (OCR global falló) NO se recupera
 * con una segunda pasada ni con recortes: el campo queda sin lectura y el
 * motor lo reporta honestamente (`ocr_vacio` / `ancla_no_encontrada`).
 */
export interface PiezaTextoEnRect {
  texto: string;
  conf: number | null;
  bbox: [number, number, number, number];
  cx: number;
  cy: number;
  alto: number;
}

export function textoEnRect(
  lineas: LineaOcr[],
  rect: RectNorm,
  canvasW: number,
  canvasH: number,
): { texto: string; conf: number | null; palabras: number; piezas: PiezaTextoEnRect[] } {
  const x0 = rect.x * canvasW;
  const y0 = rect.y * canvasH;
  const x1 = (rect.x + rect.w) * canvasW;
  const y1 = (rect.y + rect.h) * canvasH;
  type Pieza = PiezaTextoEnRect;
  const piezas: Pieza[] = [];
  for (const l of lineas) {
    const [lx0, ly0, lx1, ly1] = l.bbox;
    // La línea debe INTERSECTAR el rect (plan: IoU > 0 o centro dentro).
    const ix0 = Math.max(lx0, x0);
    const iy0 = Math.max(ly0, y0);
    const ix1 = Math.min(lx1, x1);
    const iy1 = Math.min(ly1, y1);
    if (ix1 - ix0 <= 0 || iy1 - iy0 <= 0) continue;
    for (const p of l.palabras) {
      const cx = (p.bbox[0] + p.bbox[2]) / 2;
      const cy = (p.bbox[1] + p.bbox[3]) / 2;
      if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
      const conf = Number.isFinite(p.conf) ? p.conf : null;
      piezas.push({
        texto: p.texto,
        conf,
        bbox: p.bbox,
        cx,
        cy,
        alto: Math.max(1, p.bbox[3] - p.bbox[1]),
      });
    }
  }
  if (!piezas.length) return { texto: '', conf: null, palabras: 0, piezas: [] };
  // Agrupación en filas: piezas ordenadas por cy; una pieza entra a la fila
  // actual si su centro vertical está cerca del promedio de la fila (tolerancia
  // = 60% del alto de palabra, piso 6 px). Determinista y estable.
  piezas.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const filas: Pieza[][] = [];
  for (const p of piezas) {
    const fila = filas[filas.length - 1];
    if (fila) {
      const promCy = fila.reduce((s, q) => s + q.cy, 0) / fila.length;
      const tol = Math.max(6, fila[0].alto * 0.6);
      if (Math.abs(p.cy - promCy) <= tol) {
        fila.push(p);
        continue;
      }
    }
    filas.push([p]);
  }
  const texto = filas
    .map((f) => f.sort((a, b) => a.cx - b.cx).map((p) => p.texto).join(' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const conConf = piezas.filter((p) => p.conf !== null);
  const conf = conConf.length ? conConf.reduce((s, p) => s + (p.conf as number), 0) / conConf.length : null;
  return { texto, conf, palabras: piezas.length, piezas };
}

/**
 * ¿La lectura por `rect` quedó CORTADA? Una línea que intersecta el rect y aporta
 * palabras DENTRO pero cuyo bbox sobresale por izquierda o derecha más de medio
 * ancho de palabra significa que la banda parte la línea: el valor leído es un
 * fragmento del que hay en el papel. Cierra el falso ok del `concepto` del
 * recibo (banda de 0.64 que certificó «…suministro de . .» mientras el OCR
 * global tenía la línea entera). No aplica cuando el molde declara `extraccion`
 * (sufijo intencional de la línea).
 */
export function lineasCortadasEnRect(
  lineas: LineaOcr[],
  rect: RectNorm,
  canvasW: number,
  canvasH: number,
  vecinas: RectNorm[] = [],
): boolean {
  const x0 = rect.x * canvasW;
  const y0 = rect.y * canvasH;
  const x1 = (rect.x + rect.w) * canvasW;
  const y1 = (rect.y + rect.h) * canvasH;
  for (const l of lineas) {
    if (!l.palabras.length) continue;
    const [lx0, ly0, lx1, ly1] = l.bbox;
    const ix0 = Math.max(lx0, x0);
    const iy0 = Math.max(ly0, y0);
    const ix1 = Math.min(lx1, x1);
    const iy1 = Math.min(ly1, y1);
    if (ix1 - ix0 <= 0 || iy1 - iy0 <= 0) continue;
    let dentro = 0;
    let fuera = 0;
    let anchoMedio = 0;
    for (const p of l.palabras) {
      const cx = (p.bbox[0] + p.bbox[2]) / 2;
      const cy = (p.bbox[1] + p.bbox[3]) / 2;
      anchoMedio += p.bbox[2] - p.bbox[0];
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) dentro++;
      else if (cy >= y0 && cy <= y1) fuera++;
    }
    if (dentro === 0 || fuera === 0) continue;
    const medioAncho = anchoMedio / l.palabras.length / 2;
    if (x0 - lx0 <= medioAncho && lx1 - x1 <= medioAncho) continue;
    if (!vecinas.length) return true;
    // Una fila OCR puede abarcar varias celdas. Solo separar palabras completas
    // con espacio visible y una segunda celda corroborada por su propio rótulo.
    const fila = l.palabras.filter(({ bbox: [, a, , b] }) => (a+b)/2 >= y0 && (a+b)/2 <= y1);
    const propias = fila.filter(({ bbox: [a, , b] }) => (a+b)/2 >= x0 && (a+b)/2 <= x1);
    const izquierda = Math.min(...propias.map(p => p.bbox[0]));
    const derecha = Math.max(...propias.map(p => p.bbox[2]));
    if (izquierda < x0 || derecha > x1) return true;
    for (const p of fila) {
      if (propias.includes(p)) continue;
      const [a, t, b, d] = p.bbox;
      if (Math.max(izquierda - b, a - derecha) < 1.5 * (d - t)) return true;
      const cy = (t + d) / (2 * canvasH);
      if (vecinas.filter(v => cy >= v.y && cy <= v.y + v.h &&
        a >= v.x * canvasW && b <= (v.x + v.w) * canvasW &&
        (v.x * canvasW >= derecha || (v.x + v.w) * canvasW <= izquierda)).length !== 1) return true;
    }
  }
  return false;
}

export function celdasVecinas(campo: CampoUniversal, campos: CampoUniversal[], lineas: LineaOcr[],
  w: number, h: number, rotulos?: string[]): RectNorm[] {
  if (campo.estrategia !== 'ancla_relacional' || campo.relacion?.que !== 'zona' ||
      campo.relacion.direccion !== 'abajo') return [];
  const celdas: RectNorm[] = [];
  for (const otro of campos) {
    if (otro.id === campo.id || otro.pagina !== campo.pagina || otro.tipo !== 'texto' ||
        otro.estrategia !== 'ancla_relacional' || otro.relacion?.que !== 'zona' ||
        otro.relacion.direccion !== 'abajo' || otro.ancla?.texto === campo.ancla?.texto) continue;
    const r = resolverRectCampo(otro, lineas, w, h, undefined, rotulos);
    if (r?.ancla_encontrada && r.ancla_rect && r.rect && r.fuente === 'ancla' &&
        (!r.ancla_solo_textual || otro.rescate_ancla?.veredicto === 'ok_si_corroborado') &&
        !r.ambiguo && !r.desambiguacion_fallida) celdas.push(r.rect);
  }
  return celdas;
}

/** Compila el patrón del campo ANCLADO a la cadena completa (G-8).
 *  FASE 9 (herencia): el patrón puede venir heredado del tipo
 *  (`molde.herencia[tipo].patron`) cuando el campo no lo declara. */
function compilarPatron(patron: string | undefined, banderas: string[]): RegExp | null {
  if (!patron) return null;
  const yaAnclado = patron.startsWith('^') && patron.endsWith('$');
  const fuente = yaAnclado ? patron : `^(?:${patron})$`;
  try {
    return new RegExp(fuente, 'i');
  } catch {
    banderas.push('patron_invalido');
    return null;
  }
}

/**
 * `limpiar_valor` (G-8): extrae el primer grupo de captura cuando el OCR
 * devuelve basura con etiqueta pegada ("ZONA: 05" con limpiar_valor "(\d{2})").
 */
export function limpiarValor(valor: string, campo: CampoUniversal, banderas: string[]): string {
  if (!campo.limpiar_valor) return valor;
  try {
    const m = new RegExp(campo.limpiar_valor, 'i').exec(valor);
    if (!m) return valor;
    const extraido = m[1] ?? m[0];
    if (extraido !== valor) banderas.push('valor_limpiado');
    return extraido;
  } catch {
    banderas.push('limpiar_invalido');
    return valor;
  }
}

// ---- evaluación de un campo ----

/**
 * FASE 9 (v3.3.0, §7 — herencia por TIPO): umbral EFECTIVO del campo.
 * Prioridad: campo.umbral → herencia[tipo].umbral → `UMBRAL_TINTA_DEFAULT`.
 *
 * 2026-12-04 §D: el default deja de ser un literal anónimo. Con la caja de tinta
 * proyectada por geometría (posición Y TAMAÑO reales, no la plantilla estirada),
 * el ratio medido es comparable entre fotos y entre moldes — así que el umbral
 * puede ser UNA decisión del producto en un solo sitio en vez de repetirse campo
 * por campo. MEDIDO 2026-12-04 en Studio con tres fotos reales del mismo recibo
 * (`recibo-a-impreso-firmas-vacias-01..03`): zonas de firma SIN tinta 0,0010 /
 * 0,0025 / 0,0027 y CON tinta 0,0628 / 0,0838 / 0,0843. 0,02 deja 7× de margen
 * sobre lo más alto vaciado y 3× por debajo de lo más bajo firmado, así que se
 * confirma como default; cada molde que necesite otro lo declara en `umbral`.
 */
export const UMBRAL_TINTA_DEFAULT = 0.02;

export function umbralEfectivo(campo: CampoUniversal, herencia?: HerenciaMolde): number {
  if (typeof campo.umbral === 'number') return campo.umbral;
  const h = herencia?.[campo.tipo]?.umbral;
  if (typeof h === 'number' && Number.isFinite(h)) return h;
  return UMBRAL_TINTA_DEFAULT;
}

/**
 * r23 (dueño 2026-12-11): piso de tinta de una FIRMA, binario.
 *
 * «definir el mínimo de tinta que tiene el recorte (el texto y la línea), de ahí
 * dejamos un espacio para que un simple trazo no cuente como firma; después de ese
 * espacio se declara firma. Una firma no entra a revisión: o hay trazo o no hay trazo.»
 * Para una firma este piso SUSTITUYE al umbral del molde en la decisión; el molde
 * sigue mandando en `min_trazos` (cuántos componentes).
 *
 * Medido 2026-12-11 sobre cajas resueltas: vacías con texto+línea 0,000545–0,00152
 * (Studio, tres hojas) y 0,000667 (arnés, hoja 02 con ancla y orientación correcta);
 * firmas reales: la más pequeña 0,00677 (GEN-CMP-F-05 con el molde v1.7.7, ancla
 * localizada, negro 0,0064 = papel), bolígrafo 0,020–0,0276 (Studio r22 y molde
 * 1.7.6) e impresas 0,0416–0,0574. 0,003 es la media geométrica entre el vacío más
 * alto y la firma real más baja: 2× sobre aquel y 2,26× bajo esta.
 */
export const PISO_TINTA_FIRMA = 0.003;

/** Umbral de tinta que decide un campo. Para firma manda el piso binario r23;
 *  presencia/checkbox siguen con el umbral del molde. */
export function umbralTinta(campo: CampoUniversal, herencia?: HerenciaMolde): number {
  return campo.tipo === 'firma' || campo.firma_esperada === true
    ? PISO_TINTA_FIRMA
    : umbralEfectivo(campo, herencia);
}

/** FASE 9: patrón EFECTIVO del campo (campo.patron → herencia[tipo].patron). */
export function patronEfectivo(campo: CampoUniversal, herencia?: HerenciaMolde): string | undefined {
  return campo.patron ?? herencia?.[campo.tipo]?.patron;
}

/**
 * Decisión final de un campo ya leído y con patrón cumplido (pura, testeable).
 * Histórico: `htr && obligatorio` → SIEMPRE revisión (Fase 2.5 opción C).
 * Con `htrConfDictamen` > 0 y conf de lectura >= umbral, la lectura es
 * dictaminable como `ok` (bandera `htr_conf_alta`): cumple el patrón anclado
 * estricto, así que es un valor LEÍDO, no inventado. `relacion_ambigua`
 * (empate relacional) siempre gana: nunca pick silencioso. `valor_es_rotulo`
 * (G-11) igual: un texto sin patrón que es resto de una línea-rótulo en
 * mayúsculas jamás se aprueba.
 */
export function dictaminarCampo(
  htr: boolean,
  obligatorio: boolean,
  confFinal: number | null,
  banderas: readonly string[],
  htrConfDictamen?: number | null,
): { estado: 'ok' | 'requiere_revision'; bandera?: 'htr_conf_alta' } {
  if (obligatorio && (confFinal === null || confFinal < 0.5)) {
    return { estado: 'requiere_revision' };
  }
  if (banderas.includes('relacion_ambigua') || banderas.includes('valor_cortado')) {
    return { estado: 'requiere_revision' };
  }
  if (banderas.includes('valor_es_rotulo')) {
    return { estado: 'requiere_revision' };
  }
  if (htr && obligatorio) {
    const confAlta =
      typeof htrConfDictamen === 'number' &&
      htrConfDictamen > 0 &&
      confFinal !== null &&
      confFinal >= htrConfDictamen;
    if (!confAlta) return { estado: 'requiere_revision' };
    return { estado: 'ok', bandera: 'htr_conf_alta' };
  }
  return { estado: 'ok' };
}

type LectorManuscrito = (canvas: HTMLCanvasElement, rect: RectNorm) =>
  Promise<{ texto: string; conf: number } | null>;

async function evaluarCampo(
  campo: CampoUniversal,
  canvas: HTMLCanvasElement,
  lineas: LineaOcr[],
  previews: boolean,
  /** FASE 9 (herencia): umbral/patrón por tipo cuando el campo no los declara. */
  herencia?: HerenciaMolde,
  /**
   * Dictamen HTR por confianza: con umbral >= 0 y conf de lectura >= umbral,
   * un campo `htr && obligatorio` que ya cumple patrón puede ser `ok`
   * (bandera `htr_conf_alta`). null/ausente = regla histórica (siempre
   * revisión). `relacion_ambigua` sigue forzando revisión.
   */
  htrConfDictamen?: number | null,
  /**
   * RECORTE DE TINTA (petición del dueño, 2026-11-30): canvas B/W del filtro de
   * Tamiz de la MISMA página, a las MISMAS dims de análisis que `canvas`. Solo
   * se usa para los campos de tinta/manuscrito (`campoEsDeTinta`) y SOLO para
   * recortar/medir/pintar el preview: la resolución del rect, el mapa OCR y el
   * deskew siguen mirando el `original` (las coordenadas de las anclas son del
   * original). Ausente o con dims distintas = comportamiento histórico.
   */
  canvasTinta?: HTMLCanvasElement | null,
  /** Ronda #34: `false` apaga la medición informativa del rect completo
   *  (`ratio_rect` / `negro_rect`). Ausente o `true` = se emiten. Nunca afecta
   *  al veredicto: `rectMedicion`, `ratio`, `estado`, `valor` y `score` son los
   *  mismos con el paso encendido que con él apagado. */
  medicionBruta?: boolean,
  /** FASE F3a: vocabulario de rótulos declarados del molde, para las bandas
   *  `linea_del_rotulo`. Ver `resolverRectRelacional`. */
  rotulos?: string[],
  /**
   * r16 — zona de RENGLÓN del grupo de este campo en ESTA página (`zonasDeGrupo`
   * del pre-pase, coordenadas normalizadas). Solo la pasa el motor con la guía
   * encendida (`opts.guiaRenglones !== false`, default tras el gate r16);
   * `undefined`/`null` = no hay guía y la salida es idéntica al baseline r15.
   * Llega aquí después de resolver y ANTES de publicar
   * `base.rect` para que la lectura lea la `y` guiada (I2: ningún lector de
   * decisión geométrica corre en ese tramo).
   */
  zonaRenglon?: RectNorm | null,
  camposPagina: CampoUniversal[] = [],
  leerManuscrito?: LectorManuscrito,
): Promise<ResultadoCampoUniversal> {
  const base: ResultadoCampoUniversal = {
    id: campo.id,
    etiqueta: campo.etiqueta,
    tipo: campo.tipo,
    pagina: campo.pagina,
    estado: 'no_encontrado',
    valor: null,
    conf: null,
    rect: null,
    ancla_rect: null,
    crop: null,
    crop_dims: null,
    fuente: null,
    banderas: [],
  };
  // FASE 9 (herencia): umbral y patrón EFECTIVOS (campo → herencia del tipo).
  const umbralCampo = umbralEfectivo(campo, herencia);
  const patronRe = compilarPatron(patronEfectivo(campo, herencia), base.banderas);
  const resuelto = resolverRectCampo(campo, lineas, canvas.width, canvas.height, canvas, rotulos);
  // r16 (D3): GUÍA DE RENGLÓN. Solo texto impreso del grupo que cayó a PLANTILLA
  // (`fuente: 'referencia'`): la impresión del papel da la `y`, el molde da
  // x/w/h. Muta SOLO la `y` de `resuelto.rect` antes de publicarla (de ahí leen
  // `textoEnRect`/`valorRelacionalDe`) y se publica como PROCEDENCIA con
  // `recorteDelta`. `incoherente`/`sin_renglon` no mueven ni marcan: esa salida
  // es byte-idéntica al baseline. `ancla_no_encontrada` NO se retira (regla 7):
  // la geometría no afirma un `ok`.
  if (resuelto && zonaRenglon && campo.grupo && campo.tipo === 'texto' && !campo.htr &&
      resuelto.fuente === 'referencia') {
    // Mismo marco que `resolverRectCampo`: las líneas son px del canvas de
    // análisis y `dims` su tamaño (rect normalizado 0–1 sobre esa página).
    const guia = guiaRenglon({
      lineas,
      zona: zonaRenglon,
      dims: { w: canvas.width, h: canvas.height },
      rect: resuelto.rect,
    });
    if (guia.estado === 'guiado') {
      resuelto.rect.y = guia.rect.y;
      base.recorteDelta = guia.delta;
      base.banderas.push('recorte_guiado_por_renglon');
    } else if (guia.estado === 'confirmado') {
      // El papel COINCIDE con la caja declarada: no se mueve nada, pero queda el
      // testigo de que la impresión respalda la franja (procedencia, no veredicto).
      base.banderas.push('recorte_confirmado_por_renglon');
    }
  }
  if (!resuelto) {
    base.banderas.push('sin_rect');
    if (campo.estrategia === 'ancla_relativa' || campo.estrategia === 'ancla_relacional') {
      base.banderas.push('ancla_no_encontrada');
    }
    if (campo.tipo === 'firma' && campo.estrategia === 'ancla_relativa') {
      base.estado = 'requiere_revision';
      base.banderas.push('fallback_no_verificado');
    }
    return base;
  }
  base.rect = resuelto.rect;
  base.ancla_rect = resuelto.ancla_rect ?? null;
  // r19 (2026-12-10): cuántas anclas fijas coincidieron en la caja — la
  // confianza de la ubicación hecha visible. Solo con `anclas[]` declaradas.
  if (resuelto.anclas_rects) base.anclasVotos = resuelto.anclas_rects.length;
  if (resuelto.anclas_rects?.length) base.anclas_rects = resuelto.anclas_rects;
  base.fuente = resuelto.fuente;
  if (!resuelto.ancla_encontrada) base.banderas.push('ancla_no_encontrada');
  if (resuelto.fuente === 'respaldo') base.banderas.push('ancla_respaldo');
  // Opción 1.2: el match textual existió pero el contexto exigido no apareció.
  if (resuelto.desambiguacion_fallida) base.banderas.push('desambiguacion_fallida');
  // CORRECCIÓN: ancla aceptada por match textual perfecto y único (bypass de
  // posición — documento recortado/escala distinta de la referencia).
  if (resuelto.ancla_solo_textual) base.banderas.push('ancla_solo_textual');
  // FASE 3 (v3.3.0 — voto): consenso alcanzado o discrepancia total.
  if (resuelto.ancla_consensuada) base.banderas.push('ancla_consensuada');
  if (resuelto.anclas_discrepantes) base.banderas.push('anclas_discrepantes');
  // FASE 2 (v3.2.0 — faro): banderas del modo relacional + empate ambiguo.
  if (resuelto.banderasRelacionales?.length) base.banderas.push(...resuelto.banderasRelacionales);
  if (resuelto.ambiguo) base.banderas.push('relacion_ambigua');

  // Dueño 2026-12-07: una FIRMA cuyo rect sale de la PLANTILLA (fuente
  // 'referencia') NO se recorta ni se mide. La guarda histórica solo cubría
  // `ancla_relativa` sin hit; en `ancla_relacional` el fallback puede llegar
  // con `ancla_encontrada:true` (rótulo visto, relación sin candidato) y
  // recortaba la banda de plantilla — allí el impreso/raya se contaba como
  // tinta y podía cerrar un falso positivo. Sin ubicación anclada no hay
  // evidencia de trazo: se devuelve sin `crop` ni `ratio`.
  const firmaSinUbicacionAnclada =
    campo.tipo === 'firma' &&
    (resuelto.fuente === 'referencia' ||
      (campo.estrategia === 'ancla_relativa' && !resuelto.ancla_encontrada));
  if (firmaSinUbicacionAnclada) {
    base.estado = 'requiere_revision';
    base.banderas.push('fallback_no_verificado');
    return base;
  }

  // El recorte de tinta/manuscrito sale del B/W cuando la app lo pasó (y trae
  // las mismas dims); para el texto impreso `tintaFuente` ES `canvas`.
  const tintaFuente = fuenteParaTinta(canvas, canvasTinta, campo);
  // r18 (2026-12-10, «ubicar la firma como en recibo de pago»): ESCALÓN 1 también para la
  // firma cuyo rótulo SÍ se leyó. El ancla local del bloque del arnés (:3983) solo corre para
  // huérfanos (`referencia` + `ancla_no_encontrada`), así que con `fuente: 'ancla'` la caja
  // quedaba FIJA al rótulo. Manda el mismo papel: raya coincidente ⇒ testimonio sin mover
  // (`confirmada`); raya desplazada ⇒ el canto se apoya EN ella (misma autoridad que el recorte
  // del arnés, decisión del dueño 2026-12-05); desacuerdo > `RECORTE_INCOHERENCIA` ⇒ la caja
  // no se mueve, se nombra y se paga con revisión (:4350).
  let anclaLocalIncoherente = false;
  if (campo.tipo === 'firma' && campo.estrategia === 'ancla_relativa' && resuelto.ancla_rect) {
    // Una etiqueta externa ubica la celda por desplazamiento. Las reglas
    // que rodean esa etiqueta pertenecen a otra fila o a otra columna.
    const ancla = resuelto.ancla_rect;
    const zona = resuelto.rect;
    const externa = ancla.x + ancla.w <= zona.x || ancla.x >= zona.x + zona.w ||
      ancla.y + ancla.h <= zona.y || ancla.y >= zona.y + zona.h;
    const propuesta = externa && resuelto.ancla_consensuada
      ? null : anclaLocal(tintaFuente, zona, 'firma', ancla);
    // Un marco de la fila de referencia puede rodear al propio rótulo.
    // No sustituir una banda consensuada por una sin superficie para medir.
    const local = propuesta && resuelto.ancla_consensuada && !propuesta.confirmada &&
      !rectTintaEfectivoMultiple(propuesta.caja, resuelto.anclas_rects ?? [resuelto.ancla_rect])
      ? null : propuesta;
    if (local) {
      base.recorteDelta = local.delta;
      if (local.confirmada) {
        base.banderas.push('recorte_confirmado_por_papel');
      } else if (local.delta <= RECORTE_INCOHERENCIA) {
        Object.assign(resuelto.rect, local.caja);
        const nombrePapel =
          local.senal === 'regla' ? 'recorte_guiado_por_regla' : 'recorte_guiado_por_caja';
        base.banderas.push(nombrePapel);
      } else {
        base.banderas.push('recorte_declarado_incoherente');
        anclaLocalIncoherente = true;
      }
    }
  }
  // Firma anclada a su rótulo: el recuadro —overlay y recorte forense— conserva
  // la palabra «Firma» dentro, como lo dibujó el dueño; solo la MEDICIÓN
  // descarta su franja para no contar la impresión como rúbrica. La franja
  // sigue al ancla hallada en ESTA imagen.
  // r20 (2026-12-10): la guía de la raya deja la etiqueta FUERA de la caja
  // (se apoya en la línea, que va pegada ARRIBA del rótulo). Para que el
  // recorte diga de qué es el trazo, la caja publicada une la caja guiada con
  // el rótulo propio cuando están pegados; la medición sigue sobre la caja
  // guiada (sin la impresión).
  const rectExhibicion =
    campo.tipo === 'firma' && campo.estrategia === 'ancla_relativa' && !campo.margen_muestra
      ? rectExhibicionConRotulo(resuelto.rect, resuelto.ancla_rect)
      : resuelto.rect;
  if (rectExhibicion !== resuelto.rect) base.rect = rectExhibicion;
  const rectMedicion =
    campo.tipo === 'firma' && campo.estrategia === 'ancla_relativa'
      ? rectTintaEfectivoMultiple(resuelto.rect, resuelto.anclas_rects ?? [resuelto.ancla_rect])
      : resuelto.rect;
  if (!rectMedicion) {
    base.estado = 'requiere_revision';
    base.banderas.push('franja_rotulo_invalida');
    return base;
  }
  const rec = recortar(tintaFuente, rectMedicion);
  if (!rec) {
    // N-4: zona degenerada/NaN — la corrida sobrevive, el campo queda marcado.
    base.banderas.push('zona_invalida');
    return base;
  }

  const ratio = medirTinta(rec.crop);
  base.ratio = ratio;
  // Ronda #34 — constante de fondo de la caja: densidad del recuadro COMPLETO
  // (rótulo dentro) y negro crudo. Solo `firma`, solo diagnóstico; el veredicto
  // sigue siendo `ratio` contra `umbralEfectivo`.
  if (medicionBruta !== false && campo.tipo === 'firma') {
    const mismoRect = rectMedicion === resuelto.rect;
    const rectFull = mismoRect ? rec : recortar(tintaFuente, resuelto.rect);
    const bruto = rectFull
      ? medirRectCompleto(rectFull.crop, mismoRect ? ratio : undefined)
      : null;
    if (bruto) {
      base.ratio_rect = bruto.ratio_rect;
      base.negro_rect = bruto.negro_rect;
    }
  }

  if (campo.tipo === 'presencia' || campo.tipo === 'firma' || campo.tipo === 'checkbox') {
    // Fase 2.1 — banda de indeterminación: un binario frío en el borde del
    // umbral (0.6x–1.4x) miente por cualquiera de los dos lados. Dentro de la
    // banda se reporta la lectura provisional + `requiere_revision`.
    //
    // Fase A2 (blueprint DLA — port checkbox-extractor): clasificación de la
    // MARCA por forma/topología de componentes (caja impresa hueca + marca
    // interior). La forma es SEÑAL, no veredicto: si la forma discrepa de la
    // tinta, el campo va a revisión en vez de inventar un lado.
    const esFirma = campo.tipo === 'firma' || campo.firma_esperada === true;
    const marca = clasificarMarcaSobreCrop(rec.crop);
    // v2.7.0 (firma con tinta sin caja): la falta de recuadro solo es
    // no-lectura si NO hay trazo medido. Una rúbrica con tinta sobre el
    // umbral y componentes conexos es firma aunque el papel no la acote.
    const mfFirma = esFirma ? metricasFirma(rec.crop) : null;
    // r23: en firma manda el piso binario (`umbralTinta`); el molde sigue mandando
    // en `min_trazos`; presencia/checkbox conservan el umbral del molde.
    const umbralTintaCampo = umbralTinta(campo, herencia);
    // Métrica estructural para la verificación forense y la calibración
    // (sugerirUmbral / clustering): estado de forma + llenado interior.
    base.marca = {
      estado: marca.estado,
      fillInterior: marca.fillInterior,
      nInterior: marca.nInterior,
      cajaEncontrada: marca.cajaEncontrada,
    };
    if (marca.estado === 'marcada') base.banderas.push('marca_forma');
    if (marca.estado === 'borrosa') base.banderas.push('forma_borrosa');
    if (marca.cajaEncontrada === false && marca.estado === 'borrosa') {
      const trazoMedido =
        mfFirma !== null && mfFirma.trazos > 0 && mfFirma.densidad >= umbralTintaCampo;
      if (!trazoMedido) base.banderas.push('forma_sin_caja');
    }
    // Diferencial SÍ/NO (v2 B3 recuperado en v3): ventanas IGUALES declaradas
    // en el molde — la etiqueta impresa se cancela entre ventanas y el delta
    // de tinta decide el lado. `null` = indistinguible (no se inventa).
    let valorSiNo: boolean | null = null;
    if (campo.si_no) {
      const lado = diferencialSiNo(rec.crop, campo.si_no);
      if (lado === null) base.banderas.push('si_no_ambiguo');
      else {
        valorSiNo = lado === 'si';
        base.banderas.push(`si_no_diferencial_${lado}`);
      }
    }
    const diligenciado = valorSiNo !== null ? valorSiNo : ratio >= umbralTintaCampo;
    base.valor = diligenciado;
    base.origen = 'lectura';
    base.conf = confPresencia(ratio, umbralTintaCampo);
    const captura = previews ? cropDataUrl(tintaFuente, rectExhibicion) : null;
    base.crop = captura?.crop ?? null;
    base.crop_dims = captura?.dims ?? null;
    // r23: binario para firma — la banda de indeterminación queda solo para
    // presencia/checkbox; una firma nunca se detiene por tinta.
    const enBandaAlta = !esFirma && diligenciado && ratio <= umbralTintaCampo * 1.4;
    const enBandaBaja = !esFirma && !diligenciado && ratio >= umbralTintaCampo * 0.6;
    // Discordancia tinta ↔ forma: la señal más barata contra el falso
    // positivo (umbral mal calibrado, flash, etiqueta impresa contada).
    const formaDiscrepa =
      (diligenciado && marca.estado === 'vacia') || (!diligenciado && marca.estado === 'marcada');
    if (formaDiscrepa) base.banderas.push('forma_discrepa');
    if (enBandaAlta || enBandaBaja) base.banderas.push('umbral_al_borde');

    // ---- FASE 3 (v3.2.0 — endurecimiento de firmas) ----
    // Métricas de firma = FACTORIZACIÓN de lo existente (metricasFirma en
    // marca.ts, mismo pre-proceso que clasificarMarcaSobreCrop). Solo en
    // campos con firma esperada (costo cero para presencia/checkbox). La
    // señal es DIAGNÓSTICO, no veredicto: el estado sigue decidido por tinta
    // + forma; las banderas nuevas solo endurecen (ok → revisión), jamás
    // convierten un no_encontrado en ok.
    let trazosInsuficientes = false;
    // r22 (dueño 2026-12-10): CERO trazos no es «insuficiente», es VACÍO. La
    // bandera `trazos_insuficientes` (0 < min_trazos) lo mandaba a revisión
    // ámbar y tapaba el rojo «falta la firma» que el dueño ordenó el
    // 2026-11-30. Un trazo parcial (1 < 2) SÍ sigue siendo revisión.
    const firmaVacia = esFirma && mfFirma !== null && mfFirma.trazos === 0;
    // Corrección de la auditoría con variantes reales (v3.2.0, prueba pag-01..
    // 03 + variantes sintéticas): rúbrica PRESENTE con trazos detectados pero
    // ratio de tinta por debajo del umbral (rúbrica plana que el filtro de
    // líneas combinadas elimina, o trazo ultrafino antialiaseado). r23 conserva
    // la bandera como DIAGNÓSTICO (rúbrica vista con tinta baja), pero ya no
    // fuerza revisión: la firma es binaria por el piso de tinta. Piso de ratio
    // ≥ 0.001 (≈20 px de tinta en la canónica): evita disparar la bandera por
    // 1-2 specks de polvo (trazos aislados sin tinta real).
    // Ronda #35: ¿la zona medida está SOBRE PAPEL? La guarda corre SIEMPRE —no depende del
    // kill-switch `medicionBruta`, que apaga DIAGNÓSTICO, no decisiones— y jamás convierte un
    // `no_encontrado` en ok: solo quita el `ok` (regla 7, misma bandera nombrada que el arnés).
    let fondoNoEsPapel = false;
    if (esFirma) {
      const fondo = medirFondoZona(rec.crop);
      if (fondo.negro !== null && medicionBruta !== false) base.negro_banda = fondo.negro;
      if (fondo.fueraDePapel) {
        base.banderas.push('firma_fuera_de_papel');
        fondoNoEsPapel = true;
      }
      const mf = mfFirma ?? metricasFirma(rec.crop);
      base.firma = {
        trazos: mf.trazos,
        densidad: mf.densidad,
        extension: mf.extension,
        bbox: mf.bbox,
      };
      if (mf.trazos === 0) {
        // Firma esperada sin NINGÚN trazo: la zona se resolvió pero no hay
        // rúbrica (diagnóstico forense; si es obligatoria ya cae en
        // obligatorios_faltantes por el estado).
        base.banderas.push('firma_ausente');
      }
      if (campo.min_trazos !== undefined && mf.trazos < campo.min_trazos) {
        // Exigencia declarada por el molde: menos trazos de los mínimos.
        // Jamás un ok silencioso (mismo principio del empate relacional).
        base.banderas.push('trazos_insuficientes');
        trazosInsuficientes = true;
      }
      if (mf.trazos > 0 && !diligenciado && ratio >= 0.001 && ratio < PISO_TINTA_FIRMA * 0.6) {
        base.banderas.push('firma_dudosa');
      }
    }

    if (
      enBandaAlta ||
      enBandaBaja ||
      formaDiscrepa ||
      (trazosInsuficientes && !firmaVacia) ||
      fondoNoEsPapel ||
      anclaLocalIncoherente
    ) {
      base.estado = 'requiere_revision';
    } else if (diligenciado) {
      base.estado = 'ok';
    } else if (campo.tipo === 'firma' && campo.obligatorio === true && resuelto.ancla_encontrada) {
      // v3.4.0 (plan §O fase 3): firma OBLIGATORIA sin trazos en un formulario
      // por lo demás válido → `firma_pendiente` (advertencia archivable: el
      // papel se entrega para firmar). Los casos dudosos (trazos al borde,
      // forma contradictoria) ya cayeron arriba en revisión; sin ancla
      // localizada la zona no es segura y se queda como incertidumbre.
      base.estado = 'firma_pendiente';
    } else {
      base.estado = 'no_encontrado';
    }
    // FASE 2 (v3.2.0): empate relacional ambiguo — la tinta se midió sobre una
    // zona que el motor NO escogió con certeza. Jamás permanece en 'ok'.
    if (base.estado === 'ok' && base.banderas.includes('relacion_ambigua')) {
      base.estado = 'requiere_revision';
    }
    return base;
  }

  // tipo texto — lectura ÚNICA desde el MAPA OCR GLOBAL de la página (una sola
  // pasada por página, ya pagada). No hay re-OCR de recortes para texto
  // impreso: sin ancla o sin lectura el campo se reporta honestamente.
  // El preview usa `tintaFuente`: idéntico a `canvas` para texto IMPRESO; B/W
  // cuando el campo es manuscrito (`htr`) — lo que se ve es lo que se midió.
  const captura = previews ? cropDataUrl(tintaFuente, resuelto.rect) : null;
  base.crop = captura?.crop ?? null;
  base.crop_dims = captura?.dims ?? null;
  // FASE 9: patronRe ya compilado al inicio de evaluarCampo (con herencia).
  const cumplePatron = (v: string): boolean => {
    if (!patronRe) return true;
    return patronRe.test(v);
  };
  const global = textoEnRect(lineas, resuelto.rect, canvas.width, canvas.height);
  let valorFinal = global.texto;
  let confFinal = global.conf;
  let rel: ValorRelacional | null = null;
  let valorDeRel = false;
  const norm = (s: string): string =>
    plegarDiacriticos(s.toLowerCase()).replace(/[^a-z0-9]+/g, ' ').trim();
  // 2026-12-08 (medido en el recibo): el rect de un campo con extracción
  // relacional nace pegado al ancla (zona 0,0), así que leerlo es leer la
  // ETIQUETA. Esa lectura no es un valor y no compite con la relacional:
  // hacerlo marcaba `relacion_ambigua` (etiqueta y dato cumplen el patrón) o,
  // peor, certificaba la etiqueta como lectura cuando el dato real no cumplía.
  if (campo.extraccion && campo.extraccion.modo !== 'rect' && valorFinal) {
    const etiquetas = [campo.ancla?.texto ?? '', campo.ancla_respaldo ?? ''].filter(Boolean);
    if (etiquetas.some((t) => norm(valorFinal) === norm(t))) {
      valorFinal = '';
      confFinal = null;
    }
  }
  // v3.4.0 (plan §O): EXTRACCIÓN RELACIONAL — el valor se lee respecto al
  // ANCLA encontrada (resto de su línea, línea siguiente o línea completa;
  // ver valor-relacional.ts), no de coordenadas memorizadas. Patrón +
  // confianza primero: la zona resuelta sólo gana si la lectura relacional no
  // cumple o si el empate es estadístico (bandera relacion_ambigua — nunca un
  // pick silencioso entre dos lecturas válidas que discrepan).
  if (campo.extraccion && campo.extraccion.modo !== 'rect' && resuelto.ancla_rect) {
    rel = valorRelacionalDe(
      campo, lineas, resuelto.ancla_rect, canvas.width, canvas.height, resuelto.rect,
    );
    if (rel?.texto) {
      // 2026-12-08 (medido con campos de nombre/rol/empresa del recibo): el
      // patrón describe el VALOR FINAL, y limpiar_valor se aplica antes de
      // validarlo (G-8). Desambiguar con el texto crudo impedía elegir la
      // lectura relacional cuando la línea traía relleno tras el dato
      // («<dato>, y» no cumplía el patrón estricto aunque su valor limpio sí).
      // La comparación y el voto de patrón se hacen sobre el valor recortado.
      const limpioRect = limpiarValor(valorFinal, campo, []);
      const limpioRel = limpiarValor(rel.texto, campo, []);
      const normRect = norm(limpioRect);
      const normRel = norm(limpioRel);
      const mismaLectura = normRel === normRect;
      const rectCumple = limpioRect ? cumplePatron(limpioRect) : false;
      const relCumple = cumplePatron(limpioRel);
      const confRect = confFinal ?? -1;
      const confRel = rel.conf ?? -1;
      // 2026-12-08 (medido en GEN-REC-A-01): la `zona` de un campo con
      // extracción relacional es un RECORTE sobre la misma línea — si corta la
      // fila, su lectura es un prefijo/sufijo de la lectura completa. Eso no es
      // una segunda lectura que discrepa (no es `relacion_ambigua`): gana la
      // que trae la línea entera, sea cual sea la confianza. Sin esta regla la
      // forma de pago quedaba «Tarjeta de» del recorte y en revisión.
      const relCompletaRect =
        !mismaLectura &&
        !!normRect &&
        (normRel.startsWith(normRect + ' ') || normRel.endsWith(' ' + normRect));
      const rectCompletaRel =
        !mismaLectura &&
        !!normRel &&
        (normRect.startsWith(normRel + ' ') || normRect.endsWith(' ' + normRel));
      if (
        !valorFinal ||
        (!rectCumple && relCumple) ||
        relCompletaRect ||
        (rectCumple === relCumple && !mismaLectura && !relCompletaRect && !rectCompletaRel && confRel > confRect + 0.15)
      ) {
        valorFinal = rel.texto;
        confFinal = rel.conf;
        valorDeRel = true;
        base.banderas.push('extraccion_relacional');
      } else if (
        rectCumple && relCumple && !mismaLectura &&
        !relCompletaRect && !rectCompletaRel &&
        Math.abs(confRel - confRect) <= 0.15
      ) {
        base.banderas.push('relacion_ambigua');
      }
    }
  }
  // Guard de honestidad: si la banda deja palabras de la MISMA línea fuera del
  // rect, el valor leído es un fragmento. Con `extraccion` declarada el sufijo
  // de la línea es intencional y el guard no aplica.
  let consenso = false;
  if (campo.htr && patronRe && leerManuscrito && resuelto.ancla_encontrada &&
      resuelto.fuente === 'ancla' && (!campo.extraccion || campo.extraccion.modo === 'rect')) {
    const lectura = await leerManuscrito(canvas, resuelto.rect);
    if (lectura && lectura.conf >= 0.93 && lectura.conf <= 1 && cumplePatron(lectura.texto)) {
      if (valorFinal && cumplePatron(valorFinal) && norm(valorFinal) !== norm(lectura.texto)) {
        base.banderas.push('relacion_ambigua');
      } else {
        consenso = true;
        valorFinal = lectura.texto;
        confFinal = lectura.conf;
        const evidencia = previews ? cropDataUrl(canvas, resuelto.rect) : null;
        base.crop = evidencia?.crop ?? null;
        base.crop_dims = evidencia?.dims ?? null;
      }
    }
  }
  const valorCortado =
    !!valorFinal &&
    (!campo.extraccion || campo.extraccion.modo === 'rect') &&
    lineasCortadasEnRect(lineas, resuelto.rect, canvas.width, canvas.height,
      resuelto.ancla_encontrada && resuelto.ancla_rect
        ? celdasVecinas(campo, camposPagina, lineas, canvas.width, canvas.height, rotulos) : []);
  if (valorCortado) base.banderas.push('valor_cortado');
  base.conf = confFinal;
  // Overlay por palabra (ADITIVO 2026-12-08): publica las palabras OCR reales
  // del ancla y del valor con bbox normalizado. Solo con un ancla/respaldo
  // hallado en el OCR real (nunca con proyección/arnés) y solo para texto.
  // No toca lectura ni dictamen: es evidencia visual para el verificador.
  if (
    campo.tipo === 'texto' &&
    resuelto.ancla_rect &&
    (resuelto.fuente === 'ancla' || resuelto.fuente === 'respaldo')
  ) {
    const aPalabra = (
      p: { texto: string; conf: number | null; bbox: [number, number, number, number] },
      rol: 'ancla' | 'valor',
    ): PalabraResultado => ({
      texto: p.texto,
      x: Math.min(Math.max(p.bbox[0] / canvas.width, 0), 1),
      y: Math.min(Math.max(p.bbox[1] / canvas.height, 0), 1),
      w: Math.min(Math.max((p.bbox[2] - p.bbox[0]) / canvas.width, 0), 1),
      h: Math.min(Math.max((p.bbox[3] - p.bbox[1]) / canvas.height, 0), 1),
      conf: Number.isFinite(p.conf) ? p.conf : null,
      rol,
    });
    const piezasAncla = textoEnRect(
      lineas, resuelto.ancla_rect, canvas.width, canvas.height,
    ).piezas;
    const piezasValor = consenso ? [] : valorDeRel && rel ? rel.palabras : global.piezas;
    const palabras = [
      ...piezasAncla.map((p) => aPalabra(p, 'ancla')),
      ...piezasValor.map((p) => aPalabra(p, 'valor')),
    ];
    if (palabras.length) base.palabras = palabras;
  }
  // N-9/G-3: el OCR puede no reportar confianza (null). Ese caso es "sin
  // señal", NO un 50-60% inventado: se registra como sin_confianza_ocr.
  if (valorFinal && confFinal === null) base.banderas.push('sin_confianza_ocr');
  if (!valorFinal) {
    base.banderas.push('ocr_vacio');
    if (ratio < umbralCampo * 0.6) base.banderas.push('zona_vacia');
  }
  if (!valorFinal) return base;
  // G-8: extraer subvalor y validar el patrón ANCLADO.
  valorFinal = limpiarValor(valorFinal, campo, base.banderas);
  base.valor = valorFinal;
  base.origen = 'lectura';
  base.conf = confFinal;
  const confBaja = confFinal === null || confFinal < 0.5;
  if (confBaja) base.banderas.push('conf_baja');
  if (!cumplePatron(valorFinal)) {
    base.banderas.push('patron_no_cumple');
    // G-3: un valor que ni siquiera cumple el patrón no puede ser ok; si el
    // campo es obligatorio exige revisión explícita.
    if (campo.obligatorio) base.estado = 'requiere_revision';
    return base;
  }
  // G-11: sin evidencia de forma, un texto que es el resto de una línea-rótulo
  // en mayúsculas NO es un dato leído (ver esFragmentoDeRotulo). Con `patron`
  // (propio o heredado) o `limpiar_valor` el patrón ya responde por la forma.
  if (
    campo.tipo === 'texto' &&
    !patronRe &&
    !campo.limpiar_valor &&
    resuelto.ancla_rect &&
    valorFinal &&
    campo.extraccion &&
    campo.extraccion.modo !== 'rect' &&
    esFragmentoDeRotulo(
      valorFinal,
      lineaDelAncla(lineas, resuelto.ancla_rect, canvas.width, canvas.height),
    )
  ) {
    base.banderas.push('valor_es_rotulo');
  }
  if (campo.htr && !consenso) base.banderas.push('htr_manual');
  const dictamen = dictaminarCampo(
    campo.htr === true,
    campo.obligatorio === true,
    confFinal,
    base.banderas,
    consenso ? Math.max(0.93, htrConfDictamen ?? 0) : htrConfDictamen,
  );
  if (dictamen.bandera) base.banderas.push(dictamen.bandera);
  base.estado = dictamen.estado;
  return base;
}


// ---- validaciones aritméticas de cierre (Fase 2.2) ----

/**
 * Piso de comparación para sumas: distingue «no cuadra» de ruido binario.
 *
 * Los importes llegan con decimales y la suma flotante deja restos del orden de
 * 1e-14 («0,01 + 0,05» da 0.060000000000000005). Con `tolerancia: 0` —el default
 * cuando el molde no declara ninguna— eso volvía «no cuadra» a ~21,6% de las
 * sumas medidas correctamente, es decir: rechazar un documento válido y legible,
 * prohibido por el criterio de verificación autónoma (AGENTS.md).
 *
 * Es RELATIVO a la magnitud para cubrir importes grandes sin abrir la puerta a
 * un centavo de diferencia real (a 1.000.000 el piso sigue siendo 0,001).
 */
const SUMA_EPS_REL = 1e-9;

/**
 * Convierte el valor de un campo a número. Presencia/firma/checkbox: true → 1,
 * false → 0. Devuelve null si no hay lectura numérico-compatible.
 *
 * El parseo de texto vive en `molde/numero.ts` (fuente única compartida con
 * `respaldos`). Ahora acepta el importe canónico español «1.234,56», que antes
 * se rechazaba aquí mientras `numeroDeTexto` lo aceptaba: el mismo dato quedaba
 * validado por dos caminos inconciliables según llegara por el campo o por su
 * respaldo.
 */
export function valorNumerico(r: ResultadoCampoUniversal): number | null {
  if (typeof r.valor === 'boolean') return r.valor ? 1 : 0;
  if (typeof r.valor !== 'string') return null;
  return parsearNumeroEs(r.valor);
}

/**
 * FASE 6b: número de un operando de validación con FALLBACK a letras
 * («ciento cincuenta mil» → 150000). Solo se usa dentro de
 * `evaluarValidaciones` — `valorNumerico` (exportado, fixtures golden) no
 * cambia. Un texto que no parsea como letras devuelve null como siempre.
 */
function numeroConLetras(r: ResultadoCampoUniversal): number | null {
  const n = valorNumerico(r);
  if (n !== null) return n;
  if (typeof r.valor !== 'string') return null;
  return letrasANumero(r.valor);
}

/**
 * FASE 6b: repara dígitos ambiguos por OCR («15O.000») SOLO cuando otro
 * operando de la misma validación dice el mismo valor EN LETRAS. La
 * reparación es unívoca (cada carácter ambiguo tiene un único dígito) y
 * queda verificada por una fuente independiente: auto-reparación con
 * evidencia, bandera `auto_reparado_numero`. Sin cruce en letras no se toca
 * nada. Devuelve true si reparó algún operando.
 */
function repararCruceNumeroLetras(
  ids: string[],
  porId: Map<string, ResultadoCampoUniversal>,
  campos: CampoUniversal[],
  tolerancia: number,
): boolean {
  const letras: number[] = [];
  for (const id of ids) {
    const r = porId.get(id);
    if (!r || typeof r.valor !== 'string') continue;
    if (valorNumerico(r) !== null) continue;
    const L = letrasANumero(r.valor);
    if (L !== null) letras.push(L);
  }
  if (!letras.length) return false;
  const camposPorId = new Map(campos.map((c) => [c.id, c]));
  let reparo = false;
  for (const id of ids) {
    const r = porId.get(id);
    if (!r || typeof r.valor !== 'string') continue;
    if (numeroConLetras(r) !== null) continue; // ya parseaba (cifras o letras)
    const rep = repararNumeroAmbiguo(r.valor);
    if (!rep) continue;
    if (!letras.some((L) => Math.abs(L - rep.valor) <= tolerancia)) continue;
    r.valor = rep.texto;
    r.banderas.push('auto_reparado_numero');
    const campo = camposPorId.get(id);
    if (campo && r.conf !== null && r.conf >= 0.5) {
      const re = compilarPatron(patronEfectivo(campo), r.banderas);
      if ((!re || re.test(rep.texto)) && r.estado !== 'ok') {
        r.estado = 'ok';
        // El cruce con letras verificó la lectura: las banderas que anulan
        // la lectura por el valor viejo dejan de aplicar (se retiran las del
        // patrón/confianza, nunca `ancla_*` — la POSITION sigue sin ancla).
        for (const b of ['patron_no_cumple', 'conf_baja']) {
          const i = r.banderas.indexOf(b);
          if (i >= 0) r.banderas.splice(i, 1);
        }
      }
    }
    reparo = true;
  }
  return reparo;
}

/**
 * Parser seguro de igualdades de sumas: `id1 == id2 + id3 + 5`.
 * Tokeniza IDs ([a-z_][a-z0-9_]*) y números; NO evalúa JS genérico.
 * Devuelve [ladoIzq, [operandosDer]] o null si la expresión es inválida.
 */
export function parsearIgualdad(
  expresion: string,
): { izq: string; der: Array<{ tipo: 'id' | 'num'; valor: string }> } | null {
  const sinEspacios = expresion.replace(/\s+/g, ' ').trim();
  const m = /^([a-z_][a-z0-9_]*)\s*==\s*(.+)$/i.exec(sinEspacios);
  if (!m) return null;
  const izq = m[1];
  const partes = m[2].split('+').map((p) => p.trim()).filter(Boolean);
  if (!partes.length) return null;
  const der: Array<{ tipo: 'id' | 'num'; valor: string }> = [];
  for (const p of partes) {
    if (/^[a-z_][a-z0-9_]*$/i.test(p)) der.push({ tipo: 'id', valor: p });
    else if (/^-?\d+(\.\d+)?$/.test(p)) der.push({ tipo: 'num', valor: p });
    else return null; // token inválido: expresión completa rechazada
  }
  return { izq, der };
}

/**
 * FASE 3 (plan extracción relacional): parser seguro de rangos de FECHAS
 * `idA >= idB` / `idA <= idB`. Tokeniza IDs y el operador; NO evalúa JS.
 * Exportado para las pruebas unitarias del parser.
 */
export function parsearRango(
  expresion: string,
): { izq: string; op: '>=' | '<='; der: string } | null {
  const sinEspacios = expresion.replace(/\s+/g, ' ').trim();
  const m = /^([a-z_][a-z0-9_]*)\s*(>=|<=)\s*([a-z_][a-z0-9_]*)$/i.exec(sinEspacios);
  if (!m) return null;
  return { izq: m[1], op: m[2] as '>=' | '<=', der: m[3] };
}

/**
 * Parseo de FECHAS en los formatos que produce el OCR de documentos en
 * español (FASE 3 — plan extracción relacional). Devuelve timestamp UTC
 * (milisegundos) o null si no hay fecha legible — NUNCA inventa una fecha.
 * Formatos soportados:
 * - ISO:        2026-11-24
 * - Numéricos:  24/11/2026 · 24-11-2026 · 24.11.2026 (también d/m/aa)
 * - Español:    «24 de noviembre de 2026» (con/sin «de», meses completos
 *               y abreviaturas «ene., feb., …»), insensible a acentos/mayús.
 * Rechaza deliberadamente combos ambiguos (11-24-2026 estilo US): dd/mm es
 * el formato del contrato (recibos y actas del dominio).
 */
export function parsearFechaTexto(valor: string): number | null {
  if (typeof valor !== 'string') return null;
  const s = valor.toLowerCase().trim();
  if (!s) return null;
  // ISO aaaa-mm-dd
  let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return fechaUtc(Number(m[1]), Number(m[2]), Number(m[3]));
  // dd/mm/aaaa · dd-mm-aaaa · dd.mm.aaaa (incluye aa de 2 dígitos → 20aa).
  // La alternancia prueba PRIMERO 4 dígitos: con \d{2}|\d{4}, "2026" quedaba
  // capturado como "20" (→ año 2020).
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})/.exec(s);
  if (m) {
    const anio = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return fechaUtc(anio, Number(m[2]), Number(m[1]));
  }
  // «24 de noviembre de 2026» / «24 noviembre 2026» / «24 nov 2026»
  const MESES = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
  ];
  // «02 de febrero de 2026» / «24 noviembre 2026» / «24 nov 2026» y la variante
  // medida en la referencia limpia del dueño (2026-12-07): el OCR pega «de» al
  // año («de2026»). El espacio perdido no cambia la fecha; sin esta tolerancia
  // el acta quedaba NO EVALUABLE con el dato legible en el papel.
  m = /(\d{1,2})\s+(?:de\s*)?([a-záéíóúñ]{3,12}?)\s*(?:de\s*)?(\d{4})/.exec(s);
  if (m) {
    const mesTxt = plegarDiacriticos(m[2]).slice(0, 3);
    // Alias del dominio: «setiembre» (variante hispana de septiembre).
    const idx = mesTxt === 'set' ? 8 : MESES.indexOf(mesTxt);
    if (idx >= 0) return fechaUtc(Number(m[3]), idx + 1, Number(m[1]));
    return null;
  }
  return null;
}

/** Fecha UTC desde año/mes/día con validación de rango (sin Date locals). */
function fechaUtc(anio: number, mes: number, dia: number): number | null {
  if (!Number.isInteger(anio) || !Number.isInteger(mes) || !Number.isInteger(dia)) return null;
  if (anio < 1900 || anio > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  // Rechazar desbordes (31/02 → 03/03): los componentes deben coincidir.
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return d.getTime();
}

/** Exportado para las pruebas de reparación número↔letras (FASE 6b). */
export function evaluarValidaciones(
  molde: MoldeUniversal,
  porId: Map<string, ResultadoCampoUniversal>,
): ResultadoValidacion[] {
  const salidas: ResultadoValidacion[] = [];
  for (const v of molde.validaciones ?? []) {
    if (v.regla === 'rango') {
      salidas.push(evaluarValidacionRango(v, porId));
      continue;
    }
    if (v.regla === 'iban') {
      salidas.push(evaluarValidacionIban(v, porId));
      continue;
    }
    if (v.regla === 'identidad') {
      salidas.push(evaluarValidacionIdentidad(v, porId));
      continue;
    }
    const parseado = parsearIgualdad(v.expresion);
    const implicados = new Set<string>();
    if (!parseado) {
      salidas.push({
        id: v.id,
        expresion: v.expresion,
        ok: null,
        detalle: 'Expresión inválida (se espera: id == id + id + … + números)',
        campos: [],
        severidad: v.severidad ?? 'bloqueante',
      });
      continue;
    }
    implicados.add(parseado.izq);
    for (const t of parseado.der) if (t.tipo === 'id') implicados.add(t.valor);
    const tolerancia = typeof v.tolerancia === 'number' && Number.isFinite(v.tolerancia) ? v.tolerancia : 0;
    // FASE 6b (plan extracción relacional): cruce número↔letras ANTES de
    // parsear. Si un operando numérico tiene dígitos ambiguos por OCR
    // («15O.000») y otro operando es su versión en letras («ciento cincuenta
    // mil»), la lectura en letras VALIDA la reparación: el valor se corrige
    // de forma unívoca con bandera auditable. Sin cruce verificable no se
    // toca nada (prohibido inventar).
    repararCruceNumeroLetras([...implicados], porId, molde.campos, tolerancia);
    const operandos: Array<{ id?: string; num?: number }> = [];
    let faltantes: string[] = [];
    for (const t of parseado.der) {
      if (t.tipo === 'num') {
        operandos.push({ num: Number(t.valor) });
        continue;
      }
      implicados.add(t.valor);
      const r = porId.get(t.valor);
      const n = r ? numeroConLetras(r) : null;
      if (n === null) faltantes.push(t.valor);
      operandos.push({ id: t.valor, num: n ?? undefined });
    }
    const rIzq = porId.get(parseado.izq);
    const nIzq = rIzq ? numeroConLetras(rIzq) : null;
    if (nIzq === null) faltantes = [parseado.izq, ...faltantes];
    if (faltantes.length) {
      salidas.push({
        id: v.id,
        expresion: v.expresion,
        ok: null,
        detalle: `No evaluable: sin lectura de ${[...new Set(faltantes)].join(', ')}`,
        campos: [...implicados],
        severidad: v.severidad ?? 'bloqueante',
      });
      continue;
    }
    const sumaDer = operandos.reduce((acc, o) => acc + (o.num ?? 0), 0);
    const izq = nIzq as number;
    const escala = Math.max(1, Math.abs(izq), Math.abs(sumaDer));
    // El piso cubre el ruido de la suma flotante; `tolerancia` del molde manda
    // cuando es mayor. Ver SUMA_EPS_REL.
    const cumple = Math.abs(izq - sumaDer) <= Math.max(tolerancia, SUMA_EPS_REL * escala);
    salidas.push({
      id: v.id,
      expresion: v.expresion,
      ok: cumple,
      detalle: cumple
        ? `${nIzq} == ${sumaDer}${tolerancia ? ` (tol ±${tolerancia})` : ''}`
        : `${nIzq} ≠ ${sumaDer} — la lectura de cierre no cuadra con los componentes`,
      campos: [...implicados],
      severidad: v.severidad ?? 'bloqueante',
    });
  }
  return salidas;
}

/**
 * FASE 3 (plan extracción relacional): validación de RANGO entre dos campos
 * de fecha. Ambos valores se parsean con `parsearFechaTexto` (ISO, dd/mm/aaaa,
 * «24 de noviembre de 2026»); un operando sin fecha legible deja la validación
 * NO EVALUABLE (ok: null, como en la igualdad) — jamás un veredicto inventado.
 * `fecha_pago >= fecha_emision` exige que el pago no preceda a la emisión.
 */
function evaluarValidacionRango(
  v: ValidacionMolde,
  porId: Map<string, ResultadoCampoUniversal>,
): ResultadoValidacion {
  const parseado = parsearRango(v.expresion);
  if (!parseado) {
    return {
      id: v.id,
      expresion: v.expresion,
      ok: null,
      detalle: 'Expresión inválida (se espera: fecha_id >= fecha_id | fecha_id <= fecha_id)',
      campos: [],
      severidad: v.severidad ?? 'bloqueante',
    };
  }
  const rIzq = porId.get(parseado.izq);
  const rDer = porId.get(parseado.der);
  const tIzq = rIzq && typeof rIzq.valor === 'string' ? parsearFechaTexto(rIzq.valor) : null;
  const tDer = rDer && typeof rDer.valor === 'string' ? parsearFechaTexto(rDer.valor) : null;
  const campos = [parseado.izq, parseado.der];
  if (tIzq === null || tDer === null) {
    const ilegibles = [tIzq === null ? parseado.izq : null, tDer === null ? parseado.der : null]
      .filter((x): x is string => x !== null);
    return {
      id: v.id,
      expresion: v.expresion,
      ok: null,
      detalle: `No evaluable: fecha ilegible en ${ilegibles.join(', ')}`,
      campos,
      severidad: v.severidad ?? 'bloqueante',
    };
  }
  const cumple = parseado.op === '>=' ? tIzq >= tDer : tIzq <= tDer;
  const f1 = fechaLegible(tIzq);
  const f2 = fechaLegible(tDer);
  return {
    id: v.id,
    expresion: v.expresion,
    ok: cumple,
    detalle: cumple
      ? `${f1} ${parseado.op} ${f2} — coherentes`
      : `${f1} ${parseado.op === '>=' ? '<' : '>'} ${f2} — incoherencia de fechas (revisar el documento)`,
    campos,
    severidad: v.severidad ?? 'bloqueante',
  };
}

/** Formatea un timestamp para el detalle del reporte (ISO corto). */
function fechaLegible(t: number): string {
  const d = new Date(t);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

// ---- evaluación de un documento completo ----

/** Intersección-sobre-unión de dos rects normalizados. */
function iou(a: RectNorm, b: RectNorm): number {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

/** Umbral de solapamiento a partir del cual dos campos distintos que resuelven
 * el MISMO rect denotan confusión de anclas (F1 — Frankfurt J1≡J3 midieron
 * el mismo pedazo de papel pixel a pixel; IoU = 1). */
const IOU_COLISION = 0.8;

/**
 * FASE 1 (plan extracción relacional — fin del falso positivo de firmas):
 * ningún campo OBLIGATORIO termina 'ok' si su POSICIÓN no fue verificada.
 * `fuente: 'referencia'` + `ancla_no_encontrada` significa que el ancla
 * textual no apareció y el motor midió/leyó sobre la banda de referencia del
 * molde — NO sobre la zona real del documento (diagnóstico real: 2 firmas
 * 'ok' conf 0.97 en el MISMO rect de referencia y=0.548, con valores leídos
 * de una banda que no contenía ninguna firma). El rect de referencia sigue
 * siendo el mejor estimado disponible y se reporta, pero el VEREDICTO ahora
 * lo dice: requiere_revision + bandera `fallback_no_verificado`.
 * Aditivo al contrato: `banderas` es un array libre.
 */
export function endurecerFallbackNoVerificado(
  campo: CampoUniversal,
  r: ResultadoCampoUniversal,
): void {
  if (r.estado !== 'ok') return;
  const desdeReferencia = r.fuente === 'referencia';
  const sinAncla = desdeReferencia && r.banderas.includes('ancla_no_encontrada');
  // Lectura degenerada: el repo ya considera 1-2 caracteres ruido de OCR
  // (`core/ocr.ts` → ocrTextIsValid). Una banda vacía o una letra suelta no
  // puede terminar 'ok' sea el campo obligatorio u opcional; sin esto el score
  // premia el ruido (medido: `importe_texto` = "o", conf 0.14, ocr_vacio +
  // zona_vacia contaba como acierto y sumaba 8.3 al score).
  const ruido =
    desdeReferencia &&
    campo.tipo === 'texto' &&
    typeof r.valor === 'string' &&
    !ocrTextIsValid(r.valor) &&
    (r.banderas.includes('ocr_vacio') ||
      r.banderas.includes('zona_vacia') ||
      (r.conf ?? 1) < 0.5);
  // Campo de TINTA (firma / presencia / checkbox): su veredicto ES geometría —
  // que haya caja y rúbrica. Un ancla obtenida por el bypass solo-textual no lo
  // prueba: es literalmente el falso positivo del diagnóstico (dos firmas 'ok'
  // conf 0.97 con `forma_sin_caja`, valor "true"), que volvería a entrar por
  // esta puerta al pasar `fuente` de 'referencia' a 'ancla'.
  // EXCEPCIÓN (petición del dueño, 2026-11-30): una firma ANCLADA a su rótulo
  // SÍ tiene geometría — el rect sale del bbox de la palabra encontrada (se
  // reporta en `ancla_rect`) y la medición descuenta su franja; no es la banda
  // de referencia sin verificar. Dos firmas que colapsen al mismo ancla ya las
  // marca `ancla_colision`.
  const firmaAnclada =
    campo.tipo === 'firma' && campo.estrategia === 'ancla_relativa' && Boolean(r.ancla_rect);
  const tintaSinGeometria =
    campo.tipo !== 'texto' &&
    r.banderas.includes('ancla_solo_textual') &&
    !firmaAnclada;
  // FASE F2d (v3.5.0): ancla RECUPERADA fuera del faro. El molde declaró el rescate
  // y autorizó a optar al cierre `ok` (`veredicto: 'ok_si_corroborado'`) o no. Sin esa
  // autorización explícita la recuperación solo explica el campo: va a revisión.
  // OJO: autorizar NO es cerrar — la corroboración la exige después
  // `endurecerRescateSinCorroborar`, que corre cuando ya se conocen validaciones y
  // respaldos. Un campo de TINTA no se salva en ningún caso: su veredicto ES geometría y
  // arriba lo topa `tintaSinGeometria`.
  const rescateEstricto =
    r.banderas.includes(BANDERA_RESCATE_ANCLA) &&
    (campo.rescate_ancla?.veredicto ?? 'revision') === 'revision';
  if (!sinAncla && !ruido && !tintaSinGeometria && !rescateEstricto) return;
  if (sinAncla) r.banderas.push('fallback_no_verificado');
  else if (tintaSinGeometria) r.banderas.push('ancla_sin_geometria');
  else if (ruido) r.banderas.push('lectura_degenerada');
  // El rescate no añade bandera en este punto: `ancla_rescatada_fuera_de_faro` ya la
  // puso el resolver (regla 4 del criterio: toda revisión es explicable con la bandera
  // que la produce, no con una duplicada).
  // Un opcional sin posición verificada no es un error del documento: honestamente
  // no se encontró — SALVO por el camino del rescate, donde SÍ hay lectura (lo que no
  // hay es posición confirmada), así que ese campo va a revisión aunque sea opcional.
  r.estado = campo.obligatorio || rescateEstricto ? 'requiere_revision' : 'no_encontrado';
}

/**
 * FASE F2d (v3.5.0) — el nombre `ok_si_corroborado` OBLIGA.
 *
 * Un ancla recuperada fuera del faro trae un VALOR, no una POSICIÓN: la banda escalada
 * puede caer en la línea de al lado y leer el vecino como propio. Medido sobre el sidecar
 * real `pag-01.ocr.json` (recibo del dueño, 2026-12-04) con un molde que declaraba
 * `rescate_ancla.veredicto:'ok_si_corroborado'`: `forma_pago` cerró `ok` a conf 0,96 con
 * «05/12/2026» — el MISMO valor de `fecha_pago`, es decir la fila vecina. Regla 7: eso
 * jamás es `ok`.
 *
 * Aquí la corroboración es EVIDENCIA INDEPENDIENTE de que el valor está en su sitio, no
 * de que existe en la página: un `respaldo` del molde que cuadra (`respaldo_corroborado`)
 * o una `validacion` que cierre `ok === true` sobre el campo. Sin una de las dos, el
 * campo rescatado va a revisión CON su lectura intacta (se ve y se corrige, no se pierde).
 *
 * Y la evidencia solo cuenta si la banda NO se salió de la fila del rótulo: probado por el
 * auditor (C9), una validación de rango corrobora la fecha de la fila de arriba «con tal
 * de que caiga en rango», o sea que se alimenta del mismo error de banda que se quería
 * descartar. Eso es `rescate_banda_fuera_de_fila` y anula ambas vías de corroboración.
 *
 * Aditivo y de coste cero hoy: ningún molde versionado declara `rescate_ancla` (medido:
 * `grep -l rescate_ancla packages/**` = 0), así que ningún veredicto actual cambia.
 */
export function endurecerRescateSinCorroborar(
  resultados: ResultadoCampoUniversal[],
  corroborados: Set<string>,
): number {
  let endurecidos = 0;
  for (const r of resultados) {
    if (r.estado !== 'ok' || !r.banderas.includes(BANDERA_RESCATE_ANCLA)) continue;
    // C9: con la banda fuera de la fila del rótulo, la validación que «corrobora» leyó
    // esa misma banda — no es evidencia independiente. Va a revisión aunque cuadre, y la
    // razón ya la dice `rescate_banda_fuera_de_fila`.
    const fueraDeFila = r.banderas.includes(BANDERA_RESCATE_FUERA_DE_FILA);
    if (!fueraDeFila && (r.banderas.includes('respaldo_corroborado') || corroborados.has(r.id))) continue;
    r.banderas.push('rescate_sin_corroborar');
    r.estado = 'requiere_revision';
    endurecidos++;
  }
  return endurecidos;
}

/**
 * REGLA 7 de AGENTS.md (2026-12-02): «lo que se muestra es lo que se leyó».
 *
 * Un campo cuya POSICIÓN se proyectó (arnés), cuyo TEXTO se rescató por patrón o
 * por anti-tachón, o cuyo respaldo cayó por debajo del piso de confianza, NO es
 * una lectura: es una hipótesis del motor. Medido en el banco real con el acta
 * al revés — `datos_receptor` en `fuente:'arnes'` devolvió «N2 Recibo:
 * REC-2026-0187», o sea el RÓTULO vecino leído como valor, con chip verde
 * pintándolo, y `numero_recibo` en `fuente:'respaldo'` a conf 0,39 cerrando 'ok'.
 *
 * Esta barrido convierte esos 'ok' en `requiere_revision` conservando la EVIDENCIA
 * (la `rect` se pinta sobre la foto de revisión; el `crop` se produjo con
 * `previews:true` y viaja en el resultado, aunque el acta guarda el resumen LIGERO
 * sin recortes) y no inventa valores nuevos. También barre el 'ok' cuyo valor trae
 * tokens duplicados (`lectura_repetida`): basura del OCR que el umbral de confianza
 * dejó pasar — medido con la foto 02 del banco: «Forma de pago» realzaba
 * `Transferencia bancaria — cuenta ES91 2100…` y el OCR devolvió
 * `—ensterencia _Transferen…`, que salía con chip verde a conf 0,58.
 * Corre DESPUÉS de todas las pasadas (ancla
 * → arnés → tinta → rúbrica → grupos), que es cuando `fuente`/banderas son
 * definitivas. Documento limpio: ningún campo llega aquí con bandera inferida, así
 * que el coste en revisiones es cero — solo revisa lo que el motor no leyó.
 */
export const BANDERAS_INFERIDAS = [
  'ancla_inferida',
  'lectura_inferida_patron',
  'rotulo_hermano',
  'valor_de_respaldos',
] as const;

/** Piso de confianza compartido con el disparador de `conf_baja` (:3796) y con
 *  `ARNES_TEXTO_CONF_MIN`: por debajo, la lectura no se afirma sola. */
export const CONF_LECTURA_MIN = 0.7;

/** Repeticiones ADYACENTES de un token (≥3 caracteres) dentro del valor leído.
 *
 *  Medido en el banco real (recibo 01 vertical y girado 180°, 2026-12-02):
 *  «Forma de pago» cerró `ok` a conf 0,60 con
 *  `transferencia bancaria bancaria — — cuenta cuenta es91 es91 1332 1332`.
 *  La duplicación es firma de la segmentación anti-tachón tragándose el mismo
 *  ítem dos veces, no de un texto real: ningún valor legible repite dos tokens
 *  seguidos. Se exigen ≥2 para no marcar un tropiezo aislado del OCR. */
export function tokensRepetidos(valor: string): number {
  const toks = valor
    .toLowerCase()
    .split(/[^0-9a-záéíóúñü]+/)
    .filter((t) => t.length >= 3);
  let rep = 0;
  for (let i = 1; i < toks.length; i++) if (toks[i] === toks[i - 1]) rep++;
  return rep;
}

/** Pasa a revisión todo 'ok' cuya lectura no se obtuvo en su sitio. Devuelve
 *  cuántos campos endureció (el test lo exige > 0 y la telemetría lo loguea). */
export function endurecerLecturaInferida(
  resultados: ResultadoCampoUniversal[],
  confMin: number = CONF_LECTURA_MIN,
): number {
  let endurecidos = 0;
  for (const r of resultados) {
    if (r.estado !== 'ok') continue;
    // OJO al alcance: `fuente:'referencia'` y `ancla_solo_textual` ya tienen su
    // propio endurecido (`endurecerFallbackNoVerificado`) y el escalón de tinta
    // cierra 'ok' midiendo trazo REAL en la banda de plantilla — barrerlos aquí
    // convertiría cada firma legible en revisión, que no es honestidad sino ruido.
    const inferida =
      r.fuente === 'arnes' ||
      (r.fuente === 'respaldo' && (r.conf ?? 0) < confMin) ||
      BANDERAS_INFERIDAS.some((b) => r.banderas.includes(b));
    // La lectura repetida no es «inferida»: es basura del OCR que cerró bien.
    // Se barre aquí porque es el único punto del pipeline donde NADIE afirma
    // nada sin haberlo leído (REGLA 7), y este caso lo pidió el banco real.
    const repetida =
      typeof r.valor === 'string' && r.tipo !== 'firma' && tokensRepetidos(r.valor) >= 2;
    if (!inferida && !repetida) continue;
    if (repetida && !r.banderas.includes('lectura_repetida')) r.banderas.push('lectura_repetida');
    if (!r.banderas.includes('lectura_inferida')) r.banderas.push('lectura_inferida');
    r.estado = 'requiere_revision';
    endurecidos++;
  }
  return endurecidos;
}

// ---- FASE 5 (plan extracción relacional): ARNÉS GEOMÉTRICO ----------------
// El ancla textual falló (el tachón/recorte/barra rompió esa línea del OCR)
// pero el resto del documento SÍ ancló. Con ≥3 anclas encontradas se ajusta
// un afín (rotación+escala+traslación) entre la posición de REFERENCIA del
// molde y la posición REAL, y se PROYECTA la zona de los campos huérfanos.
// El valor se busca en el mapa OCR global en la posición proyectada: si hay
// lectura, la posición queda verificada por GEOMETRÍA (no por coordenadas
// estáticas) — fuente 'arnes', bandera 'ancla_inferida'. Si no hay lectura,
// el campo queda exactamente igual que antes (referencia + revisión): el
// arnés jamás inventa. Las cajas de layout (PP-DocLayout, cuando la app las
// provee) se usan solo para SEPARAR firmas: la caja `seal` más cercana a la
// posición proyectada da a cada firma su propio rect (fin del falso positivo
// de dos firmas midiendo la misma banda).

/**
 * TODO (decidido 2026-11-29: se documenta, no se cablea todavía): NINGUNA app
 * alimenta `cajasLayout`. Solo lo pasa un test (arnes-geometrico.test.ts:195), así
 * que la separación de firmas por sello está implementada en el motor pero muerta
 * en producción: dos firmas de la misma acta siguen midiendo la misma banda, que
 * es exactamente el falso positivo que este bloque quería eliminar (criterio no
 * negociable de AGENTS.md: 0 falsos `ok`). Para activarla, Tamiz/Studio deben
 * convertir sus detecciones ONNX a `CajaLayout` (coords 0-1) en la llamada a
 * `evaluarDocumentoUniversal`.
 *
 * Caja de layout neutral (la app la produce desde ONNX; el motor NO importa
 * dla-onnx — invariante de arquitectura). Coordenadas normales 0-1.
 */
export interface CajaLayout {
  clase: string;
  rect: RectNorm;
  conf?: number | null;
}

/** Señal «geometría» de la votación 2/3 (FASE 6a): residuo LOO por voto que
 *  sigue contando como evidencia (unidades de página normalizadas). */
export const ARNES_VOTO_TOL = 0.02;
/** Fracción mínima de votos soportados para proyectar (≥3 anclas + 0.8). */
export const ARNES_CONF_PROY_MIN = 0.8;
/** Segunda puerta de la proyección (medido 2026-12-05, fotos reales del dueño): el
 *  consenso NO llega a 0,8 ni en la hoja mejor leída — 0,698 / 0,714 / 0,725 en las
 *  tres del recibo y 0,778 en un recibo firmado — porque las anclas se reparten entre
 *  variantes del mismo papel. Lo que SÍ es bueno es el ajuste: residuo rms
 *  0,0048-0,0094, menos del 1 % de la página. Con consenso medio, ajuste ceñido y
 *  votos de sobra la geometría está documentada, y proyectar deja de ser fe. */
export const ARNES_CONF_PROY_SOPORTE = 0.65;
/** Residuo rms máximo (fracciones de página) para aceptar el modelo con consenso
 *  medio. El banco real mide ≤ 0,0094; 0,012 deja margen sin admitir un ajuste suelto. */
export const ARNES_RESIDUO_MAX = 0.012;
/** Votos que sostienen el modelo cuando el consenso no pasa el piso histórico. Con
 *  tres (el mínimo) un trío cómplice bastaría; con cinco el plano está sobredeterminado. */
export const ARNES_VOTOS_SOPORTE = 5;
/** Señal «patrón+confianza»: lectura que cumple el patrón con conf ≥ este piso. */
export const ARNES_TEXTO_CONF_MIN = 0.7;
/** Margen normalizado alrededor del rect proyectado donde se busca la línea
 *  que cumple el patrón (la proyección puede caer a unos píxeles del bbox). */
export const ARNES_RESCATE_MARGEN = 0.02;
/** Desplazamiento mínimo (normalizado) para mover una zona_fija de tinta:
 *  por debajo la posición estática ya es correcta (identidad → no se toca). */
export const ARNES_DESPLAZAMIENTO_MIN = 0.02;

/** Distancia normalizada (unidades de página) de un centro a otro. */
function distCentros(a: RectNorm, b: RectNorm): number {
  return Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));
}

export type ResultadoArn = DiagnosticoArnes;

/**
 * Voto geométrico tomado de la HOJA DE REFERENCIA: un **rótulo declarado por el
 * molde** con su centro normalizado (0-1) medido sobre el OCR de esa hoja. Lo
 * construye el host al hacer la autoría (`votosAnclasRef`); Tamiz no lo produce y el arnés
 * vota entonces solo con las anclas de los campos — comportamiento histórico.
 *
 * Para qué: las anclas del molde son rects DIBUJADOS A MANO y, en el recibo
 * medido, los únicos rótulos del tercio inferior estaban en la columna
 * izquierda (x ≈ 0,11–0,12). Proyectar la firma derecha era extrapolar. Estos
 * votos aportan posiciones MEDIDAS en la hoja de referencia sin pedirle al
 * operador que dibuje coordenadas.
 *
 * Qué NO puede ser: texto del papel. Medido 2026-12-03, un paquete construido
 * sobre todas las palabras del OCR de la referencia metía en la geometría los
 * nombres, los documentos de identidad, el importe y el IBAN de UN recibo
 * concreto — que además no casaban en otro del mismo formato (26 de 103 votos).
 * Eso es memoria prohibida (regla 6 del criterio), así que `texto` es SIEMPRE
 * una cadena de `vocabDeRotulos`.
 */
export interface VotoReferencia {
  /** Rótulo fijo declarado por el molde (`vocabDeRotulos`), jamás una palabra leída. */
  texto: string;
  x: number;
  y: number;
  /** true = vota con peso fuerte. En los votos construidos desde anclas declaradas
   *  lo son todos por definición; la bandera queda para el marcado del Editor. */
  senalada?: boolean;
}

/** Peso de los votos: el rótulo declarado y la palabra señalada valen el doble
 *  que el resto del texto impreso (decisión del dueño, 2026-11-30). */
const ARNES_PESO_FUERTE = 2;
const ARNES_PESO_DEBIL = 1;
/** «DE», «N», fichas sueltas… son ambiguas donde estén: no votan. */
const ARNES_REF_LONG_MIN = 3;
/** Techo de votos de referencia por página. Los rótulos declarados de un formato
 *  realista caben holgadamente por debajo; el tope es cota de coste, no de calidad
 *  (el enumerado de tríos ya está acotado por `ARNES_TRIO_TOPE`). */
export const ARNES_REF_MAX = 24;
/** Hasta este nº de votos se enumeran TODOS los tríos como modelos candidatos
 *  (régimen histórico de 3-7 anclas). Con el texto de la referencia son ~100 y
 *  enumerar todos costaría C(100,3) ≈ 160k ajustes: se muestrea. */
const ARNES_TRIO_TOPE = 14;
/** Cuánto puede sobresalir de los votos de su banda el CENTRO proyectado de una
 *  firma huérfana (fracción de ancho de página). Medido sobre los casos que
 *  deben pasar (0,05 la traslación pura, 0,057 el encuadre afín) y los que no
 *  (0,18 con dos anclas vecinas fuera de la columna; 0,55 con todos los soportes
 *  de la izquierda): por encima de 0,08 la geometría no sabe nada de esa zona. */
const ARNES_EXTRAP_MAX = 0.08;
/** Techo de escala Y que el arnés admite para REUBICAR cuando la página llega
 *  RECORTADA (§2 de la ronda 2026-11-30). El recorte no es un papel torcido: el
 *  warp normaliza siempre el quad a 0-1, así que un pie fuera de encuadre
 *  comprime todas las `y` y el afín mide escala ≠ 1 legítima. Medido en las fotos
 *  del dueño: aspecto 0,996 contra plantilla 1,33 ⇒ ey ≈ 1,33, que la banda
 *  histórica (0,7-1,3) rechazaba con `arnes_geometria_insuficiente`.
 *  SOLO para `afinAplicable`; la admisión de modelos (`afinDecente`) sigue en
 *  0,5-1,5 porque el dueño quiere dureza, no permisividad. */
const ARNES_ESCALA_RECORTE = 1.8;
/** Piso simétrico relajado con recorte declarado. */
const ARNES_ESCALA_RECORTE_MIN = 0.5;

/** OCR de la hoja de referencia (sidecar `paginasRef[].ocrRef`) → votos CRUDOS,
 *  una entrada por palabra leída. El host solo tiene que pasar `lineas`, `dims` y
 *  las anotaciones del editor: `señaladas` (id `línea:palabra`) sube el peso y
 *  `excluidas` (índices de línea potados al mapear) saca la línea entera del
 *  conjunto.
 *
 *  ⚠ No es el empaquetador del molde: sobre una hoja ya rellenada emite también el
 *  contenido del papel (nombres, importes, fechas) y eso es memoria de documento
 *  conduciendo la geometría. Para hacer la autoría de un molde va por `votosAnclasRef`; esta
 *  función queda para los tests del emparejador y para hosts que garanticen que su
 *  hoja de referencia está en blanco. */
export function votosDesdeOcrRef(ref: {
  lineas: LineaOcr[];
  dims: { w: number; h: number };
  señaladas?: { id: string; texto: string }[];
  excluidas?: number[];
}): VotoReferencia[] {
  const { w, h } = ref.dims;
  if (!(w > 0) || !(h > 0)) return [];
  const sen = new Set(
    (ref.señaladas ?? [])
      .filter((s) => {
        const [i, j] = s.id.split(':').map(Number);
        return ref.lineas[i]?.palabras[j]?.texto === s.texto;
      })
      .map((s) => s.id),
  );
  const fuera = new Set(ref.excluidas ?? []);
  const votos: VotoReferencia[] = [];
  ref.lineas.forEach((l, i) => {
    if (fuera.has(i)) return;
    l.palabras.forEach((p, j) => {
      const x = (p.bbox[0] + p.bbox[2]) / 2 / w;
      const y = (p.bbox[1] + p.bbox[3]) / 2 / h;
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
      votos.push({ texto: p.texto, x, y, senalada: sen.has(`${i}:${j}`) });
    });
  });
  return votos;
}

/**
 * Votos LEGÍTIMOS de la hoja de referencia: SOLO los rótulos que el molde declara.
 *
 * El TEXTO lo elige la autoría (`vocabDeRotulos`: `ancla.texto`, `anclas[]`,
 * `desambiguadores`, `ancla_respaldo`, `etiqueta`, `identificacion.anclas` con sus
 * `variantes`); la POSICIÓN la mide el OCR de la hoja (`ocurrenciasDeFrase`, sobre los
 * bbox de las palabras). Así el arnés se endereza contra la estructura del formato y
 * no contra el contenido de un papel: regla 6 del criterio, cero memoria de documento.
 *
 * Dos condiciones más, medidas 2026-12-03 en la referencia real del recibo (16 líneas,
 * 22 rótulos declarados → 12 votos con `buscarAncla`, 7 honestos con estas reglas):
 *
 * 1. **Aparición única.** Un rótulo impreso dos veces en la hoja («Firma», una por
 *    firma; «Fecha:», en la cabecera y en «Fecha de pago:») no puede decir DÓNDE
 *    está: `buscarAncla` devolvía una de las dos y el voto salía con peso fuerte
 *    sobre una posición arbitraria. Lo que `votosDesdeReferencia` exige al lado de la
 *    foto (`n === 1`) se exige aquí al de la referencia. Por eso la búsqueda es
 *    EXACTA palabra a palabra y no difusa: el fuzzing de `buscarAncla` (umbral 0,72)
 *    aceptaba el rótulo vecino —patrón P1 de `lessons/INDEX.md`— y metía votos
 *    fantasma anclados al título («Recibo:», «N.º de recibo» y «N.9 Recibo» caían los
 *    tres sobre «RECIBO DE PAGO»).
 * 2. **Un voto por línea física.** «La suma de» y su `ancla_respaldo` «suma de» son el
 *    mismo soporte geométrico: vota el rótulo más específico (más largo tras `normTxt`).
 *
 * Un rótulo declarado que no está impreso en la referencia no vota (el autor lo
 * declaró para otro caso, o el OCR no lo lee). `votosDesdeOcrRef` es el emisor
 * crudo de palabras y se queda solo para tests: alimentarlo al molde es lo que
 * metía nombres e importes en la geometría.
 */
export function votosAnclasRef(
  molde: MoldeUniversal,
  pagina: number,
  ref: { lineas: LineaOcr[]; dims: { w: number; h: number } },
): VotoReferencia[] {
  const { w, h } = ref.dims;
  if (!(w > 0) || !(h > 0)) return [];
  const porLinea = new Map<number, { texto: string; x: number; y: number; largo: number }>();
  for (const texto of vocabDeRotulos(molde, pagina)) {
    const pals = normTxt(texto).split(' ').filter(Boolean);
    if (!pals.length) continue;
    const oc = ocurrenciasDeFrase(pals, ref.lineas, w, h);
    if (oc.length !== 1) continue;
    const { i, x, y } = oc[0];
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) continue;
    const largo = normTxt(texto).length;
    const previa = porLinea.get(i);
    if (previa && previa.largo >= largo) continue;
    porLinea.set(i, { texto, x, y, largo });
  }
  const orden = [...porLinea.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, c]) => c);
  // El cupo no puede cortar por arriba: el tercio inferior de la hoja (firmas) es
  // justo el que se quedaría sin soporte, así que se muestrea con paso uniforme.
  const paso = orden.length > ARNES_REF_MAX ? (orden.length - 1) / (ARNES_REF_MAX - 1) : 0;
  const elegidos = paso
    ? Array.from({ length: ARNES_REF_MAX }, (_, i) => orden[Math.round(i * paso)])
    : orden;
  return elegidos.map((c) => ({ texto: c.texto, x: c.x, y: c.y, senalada: true }));
}

/**
 * VOTOS DE REFERENCIA EMPAQUETADOS en el molde (#75). El host que NO produce el
 * sidecar de la hoja de referencia (Tamiz: `paginasRef[].ocrRef` es una ruta
 * local de Studio) recibe así los mismos votos que calibran la proyección en el
 * Studio, sin plumbing propio: el molde viaja con sus datos.
 * `null` = el molde no los declara ⇒ el arnés vota solo con sus anclas
 * (comportamiento histórico, idéntico).
 */
export function votosRefDelMolde(
  molde: MoldeUniversal,
  pagina: number,
): VotoReferencia[] | null {
  const votos = molde.paginasRef?.find((e) => e.pagina === pagina)?.votosRef;
  if (!votos?.length) return null;
  const out = admitirRotulosDeclarados(molde, pagina, votos);
  return out.length ? out : null;
}

/** La puerta única del arnés (regla 6): un paquete de votos —venga del JSON del
 *  molde o de la opción `refPaginas` del host— solo vota si cada texto es un
 *  rótulo DECLARADO. Sin esto, cualquier host puede inyectar el contenido del
 *  papel por `refPaginas` y enderezar la geometría con memoria de documento. */
function admitirRotulosDeclarados(
  molde: MoldeUniversal,
  pagina: number,
  votos: readonly VotoReferencia[],
): VotoReferencia[] {
  // ADMISIÓN: el JSON no decide qué vota. Los moldes empaquetados antes de este
  // filtro llevan el texto completo del papel — nombres, documentos de identidad,
  // importes — y no pueden gobernar la geometría de todos los documentos del
  // formato. Solo pasan cadenas declaradas como rótulo.
  const autorizadas = new Set(vocabDeRotulos(molde, pagina).map(normTxt));
  const out: VotoReferencia[] = [];
  for (const v of votos) {
    if (typeof v?.texto !== 'string' || !v.texto) continue;
    if (!autorizadas.has(normTxt(v.texto))) continue;
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
    if (v.x < 0 || v.x > 1 || v.y < 0 || v.y > 1) continue;
    out.push({ texto: v.texto, x: v.x, y: v.y, ...(v.senalada ? { senalada: true } : {}) });
  }
  return out;
}

/** Lo que ve `proyectarPorArnes` para una página: el paquete del host si lo hay,
 *  si no el del molde, y en ambos casos pasado por la puerta de admisión. Un
 *  paquete de host que no admite ni un rótulo da `null` (no se recae en el JSON:
 *  el host pidió votar, y lo que pidió votar no es votable). */
export function votosDeArnés(
  molde: MoldeUniversal,
  pagina: number,
  delHost?: VotoReferencia[] | null,
): VotoReferencia[] | null {
  const fuente = delHost?.length
    ? admitirRotulosDeclarados(molde, pagina, delHost)
    : votosRefDelMolde(molde, pagina);
  return fuente?.length ? fuente : null;
}

/** Ocurrencias (0-1) de una secuencia de palabras en el mapa OCR, con el índice de
 *  la línea que las llevó. Comparación EXACTA palabra a palabra tras `normTxt` — sin
 *  fuzzing: si el rótulo se lee mal, esa aparición no cuenta. Mide la
 *  posición sobre los bbox de las palabras, que es de donde `buscarAncla` saca el suyo.
 *  Sin solapamientos.
 *
 *  Un token de OCR puede normalizarse a VARIAS palabras («N.ºRecibo:» → «n recibo»),
 *  así que la secuencia se arma token a token y el bbox del span es el de los tokens
 *  primero y último: la puntuación pegada no puede costar un voto. */
function ocurrenciasDeFrase(
  pals: string[],
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): { i: number; x: number; y: number }[] {
  const out: { i: number; x: number; y: number }[] = [];
  if (!pals.length) return out;
  for (let i = 0; i < lineas.length; i++) {
    const toks = lineas[i].palabras ?? [];
    const seq: string[] = [];
    const tokenDe: number[] = [];
    toks.forEach((p, t) => {
      for (const wd of normTxt(p.texto).split(' ')) {
        if (!wd) continue;
        seq.push(wd);
        tokenDe.push(t);
      }
    });
    for (let k = 0; k + pals.length <= seq.length; k++) {
      let ok = true;
      for (let j = 0; j < pals.length; j++) {
        if (seq[k + j] !== pals[j]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const primera = toks[tokenDe[k]];
      const ultima = toks[tokenDe[k + pals.length - 1]];
      out.push({
        i,
        x: (primera.bbox[0] + ultima.bbox[2]) / 2 / canvasW,
        y: (primera.bbox[1] + ultima.bbox[3]) / 2 / canvasH,
      });
      k += pals.length - 1;
    }
  }
  return out;
}

/** Rótulos de la referencia emparejados con los de la foto (texto normalizado
 *  idéntico y ÚNICO en ambos lados). Numéricos fuera: un «2026» escrito a mano
 *  en otro sitio sería un voto falso. Un rótulo declarado en varias palabras
 *  («Forma de pago») se busca como secuencia contigua y exige una sola aparición.
 *  Devuelve pares ya en fracciones 0-1. Exportado para el contrato de tests y el
 *  diagnóstico del host: lo consume `proyectarPorArnes`. */
export function votosDesdeReferencia(
  ref: VotoReferencia[],
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): { origen: { x: number; y: number }; encontrado: { x: number; y: number }; peso: number }[] {
  if (!ref.length || !(canvasW > 0) || !(canvasH > 0)) return [];
  // Lado foto: centro por palabra + nº de apariciones (repetida ⇒ no vota).
  const fotos = new Map<string, { x: number; y: number; n: number }>();
  for (const l of lineas) {
    for (const w of l.palabras ?? []) {
      const t = normTxt(w.texto);
      if (t.length < ARNES_REF_LONG_MIN || /^\d+([.,]\d+)?$/.test(t)) continue;
      const previa = fotos.get(t);
      if (previa) {
        previa.n++;
        continue;
      }
      fotos.set(t, {
        x: (w.bbox[0] + w.bbox[2]) / 2 / canvasW,
        y: (w.bbox[1] + w.bbox[3]) / 2 / canvasH,
        n: 1,
      });
    }
  }
  // Lado referencia: misma regla de unicidad sobre el texto normalizado.
  const cuentas = new Map<string, number>();
  for (const p of ref) {
    const t = normTxt(p.texto);
    cuentas.set(t, (cuentas.get(t) ?? 0) + 1);
  }
  const pares: { origen: { x: number; y: number }; encontrado: { x: number; y: number }; peso: number }[] = [];
  for (const p of ref) {
    const t = normTxt(p.texto);
    if (t.length < ARNES_REF_LONG_MIN || /^\d+([.,]\d+)?$/.test(t)) continue;
    if ((cuentas.get(t) ?? 0) !== 1) continue;
    if (!(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) continue;
    let encontrado: { x: number; y: number } | null = null;
    if (t.includes(' ')) {
      const hits = ocurrenciasDeFrase(t.split(' '), lineas, canvasW, canvasH);
      if (hits.length === 1) encontrado = { x: hits[0].x, y: hits[0].y };
    } else {
      const f = fotos.get(t);
      if (f && f.n === 1) encontrado = f;
    }
    if (!encontrado) continue;
    pares.push({
      origen: { x: p.x, y: p.y },
      encontrado,
      peso: p.senalada ? ARNES_PESO_FUERTE : ARNES_PESO_DEBIL,
    });
  }
  return pares;
}

/**
 * Rótulo hermano de una firma huérfana. Las etiquetas de un mismo par de
 * firmas («Firma» izquierda y «Firma» derecha) van impresas a un reparto
 * constante, declarado en el molde por sus `ancla.rect`. Si en ESTA imagen se
 * leyó la del otro lado y la de aquí no, la caja se coloca trasladando el
 * rótulo encontrado por esa distancia de plantilla: la evidencia es una palabra
 * REAL de la foto, no la posición de referencia de la hoja.
 *
 * El traslado pasa por la PARTE LINEAL del modelo del arnés, así una hoja con
 * el encuadre estirado (quad ceñido, perspectiva) no desplaza la caja a la
 * mitad de la firma. Exige hermano fiable (hallado por OCR, sin colisión ni
 * ambigüedad), reparto horizontal de par (0,02–0,6) y misma fila (|dy| ≤ 0,05).
 * El rótulo proyectado debe caer dentro de la página; la caja puede rebasar el
 * borde (el recorte ya se ajusta al lienzo), igual que cuando el rótulo sí se
 * lee.
 */
function rotuloHermano(
  campo: CampoUniversal,
  resultados: ResultadoCampoUniversal[],
  porId: Map<string, CampoUniversal>,
  modelo: { afin: Afin6 | null },
): { rotulo: RectNorm; caja: RectNorm } | null {
  if (campo.tipo !== 'firma' || campo.estrategia !== 'ancla_relativa') return null;
  const ar = campo.ancla?.rect;
  if (!ar || !campo.zona) return null;
  const objetivo = campo.ancla!.texto.trim().toLowerCase();
  if (!objetivo) return null;
  for (const r of resultados) {
    if (r.id === campo.id || r.fuente !== 'ancla' || !r.ancla_rect) continue;
    if (r.banderas.some((b) => ['ancla_colision', 'desambiguacion_fallida', 'anclas_discrepantes'].includes(b))) continue;
    const hermano = porId.get(r.id);
    if (!hermano || hermano.tipo !== 'firma' || hermano.estrategia !== 'ancla_relativa') continue;
    const hr = hermano.ancla?.rect;
    if (!hr || hermano.ancla!.texto.trim().toLowerCase() !== objetivo) continue;
    // Reparto de plantilla entre los centros de ambos rótulos.
    const vx = ar.x + ar.w / 2 - (hr.x + hr.w / 2);
    const vy = ar.y + ar.h / 2 - (hr.y + hr.h / 2);
    const t = modelo.afin
      ? { x: modelo.afin[0] * vx + modelo.afin[1] * vy, y: modelo.afin[3] * vx + modelo.afin[4] * vy }
      : { x: vx, y: vy };
    if (Math.abs(t.x) < 0.02 || Math.abs(t.x) > 0.6 || Math.abs(t.y) > 0.05) return null;
    const cx = r.ancla_rect.x + r.ancla_rect.w / 2 + t.x;
    const cy = r.ancla_rect.y + r.ancla_rect.h / 2 + t.y;
    const rotulo: RectNorm = { x: cx - ar.w / 2, y: cy - ar.h / 2, w: ar.w, h: ar.h };
    if (rotulo.x < 0 || rotulo.y < 0 || rotulo.x + rotulo.w > 1 || rotulo.y + rotulo.h > 1) return null;
    return {
      rotulo,
      caja: { x: rotulo.x + campo.zona.x, y: rotulo.y + campo.zona.y, w: campo.zona.w, h: campo.zona.h },
    };
  }
  return null;
}

/**
 * Corre el arnés geométrico sobre los resultados de UNA página ya evaluada.
 * Muta in-place los campos en fallback (`referencia` + `ancla_no_encontrada`)
 * que logran reubicarse. Devuelve null si no hay suficientes anclas (<3) —
 * en ese caso NO toca nada (comportamiento idéntico a FASE 1b).
 */
export function proyectarPorArnes(
  campos: CampoUniversal[],
  resultados: ResultadoCampoUniversal[],
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
  opts?: {
    canvas?: HTMLCanvasElement;
    /** Recorte de TINTA (B/W del filtro de Tamiz) de la misma página y las
     *  mismas dims que `canvas`: los campos de firma/presencia/checkbox y los
     *  manuscritos se re-miden aquí, igual que en la pasada normal
     *  (`evaluarCampo`). Sin él, o con dims distintas, se mide `canvas`. */
    canvasTinta?: HTMLCanvasElement | null;
    cajasLayout?: CajaLayout[];
    herencia?: HerenciaMolde;
    previews?: boolean;
    /** Votos del texto de la hoja de referencia: el
     *  host los construye con `VotoReferencia`. Ausente ⇒ solo votan las anclas
     *  declaradas, como hasta ahora. Ver el tipo. */
    ref?: VotoReferencia[];
    /** Rótulos de IDENTIFICACIÓN del molde (plan 2026-12-04 §A). Los que declaran
     *  `rect` y se leen como span de una sola línea votan con el mismo peso que el
     *  ancla de un campo: un papel puede sostener así la geometría de su pie de
     *  página con etiquetas que no son campo de ningún dato (las firmas no votan).
     *  Ausente ⇒ no aportan nada, comportamiento histórico. */
    identificacion?: IdentificacionMolde;
    /** SEÑAL DE RECORTE de ESTA página (ver `evaluarDocumentoUniversal.opts.recortes`):
     *  relaja solo la guarda de REUBICACIÓN del eje Y, nunca la de admisión. */
    recorte?: boolean;
    /** Ronda #34: `false` apaga `ratio_rect` / `negro_rect` en la tinta proyectada
     *  (ver `evaluarDocumentoUniversal.opts.medicionBruta`). */
    medicionBruta?: boolean;
  },
): ResultadoArn | null {
  const recorte = opts?.recorte === true;
  const porId = new Map(campos.map((c) => [c.id, c]));
  // La geometría del rótulo es independiente de la calidad del valor leído.
  const src: { x: number; y: number }[] = [];
  const dst: { x: number; y: number }[] = [];
  const pesos: number[] = [];
  const yaVotado = (origen: { x: number; y: number }, encontrado: { x: number; y: number }) =>
    src.some((p, i) =>
      Math.hypot(p.x - origen.x, p.y - origen.y) < 0.005 ||
      Math.hypot(dst[i].x - encontrado.x, dst[i].y - encontrado.y) < 0.005,
    );
  for (const r of resultados) {
    if (r.fuente !== 'ancla' && r.fuente !== 'respaldo') continue;
    const campo = porId.get(r.id);
    if (!campo || campo.tipo === 'firma' || !campo.ancla?.rect || !r.ancla_rect) continue;
    // Las bandas que cotean de la LÍNEA (`linea`, `linea_del_rotulo`) no dependen de la
    // cota del faro para su geometría: votar con su ancla sería corregir el fotograma con
    // un campo a quien el fotograma no le sirve de nada.
    if (campo.anclas?.length || (campo.estrategia === 'ancla_relacional'
      && (campo.relacion?.que === 'linea' || campo.relacion?.que === 'linea_del_rotulo'))) continue;
    if (r.banderas.some((b) => ['anclas_discrepantes', 'desambiguacion_fallida', 'ancla_colision'].includes(b))) continue;
    const ref = campo.ancla.rect;
    const real = r.ancla_rect;
    const origen = { x: ref.x + ref.w / 2, y: ref.y + ref.h / 2 };
    const encontrado = { x: real.x + real.w / 2, y: real.y + real.h / 2 };
    if (yaVotado(origen, encontrado)) continue;
    src.push(origen);
    dst.push(encontrado);
    pesos.push(ARNES_PESO_FUERTE);
  }
  // Votos de los rótulos de IDENTIFICACIÓN (plan 2026-12-04 §A): votan después de
  // las anclas de campo y con su mismo peso. `yaVotado` descarta el rótulo que ya
  // aportó el campo que lo usa como ancla (misma posición declarada y medida).
  let votosIden = 0;
  for (const par of votosIdentificacion(opts?.identificacion, lineas, canvasW, canvasH)) {
    if (yaVotado(par.origen, par.encontrado)) continue;
    src.push(par.origen);
    dst.push(par.encontrado);
    pesos.push(ARNES_PESO_FUERTE);
    votosIden++;
  }
  // Votos del texto completo de la referencia (ronda 2026-11-30): palabras
  // medidas en ambos lados, repartidas por todo el ancho. Sin `opts.ref` esta
  // pasada no existe y el arnés se comporta EXACTAMENTE como antes.
  const refPares = opts?.ref?.length
    ? votosDesdeReferencia(opts.ref, lineas, canvasW, canvasH)
    : [];
  let votosRef = 0;
  for (const par of refPares) {
    if (yaVotado(par.origen, par.encontrado)) continue;
    src.push(par.origen);
    dst.push(par.encontrado);
    pesos.push(par.peso);
    votosRef++;
  }
  if (src.length < ARNES_ANCLAS_MIN) return null;
  // Confianza por CONSENSO DE INLIERS: se prueban modelos candidatos
  // (traslación por mediana y, con ≥4 votos, un afín ajustado sobre cada trío)
  // y se cuenta cuántos votos predice cada uno con residuo ≤ ARNES_VOTO_TOL.
  // Gana el modelo con más inliers: un voto errático ya no arrastra la
  // proyección de los huérfanos (el LOO anterior lo penalizaba dos veces).
  // Con 3 votos el afín sobre el trío ajusta exacto SIEMPRE (subdeterminado):
  // solo se usa la traslación por mediana, el mismo criterio del LOO histórico.
  const mediana = (v: number[]): number => {
    const a = [...v].sort((x, y) => x - y);
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };
  interface ModeloProy {
    afin: Afin6 | null;
    mdx: number;
    mdy: number;
  }
  const proyectar = (m: ModeloProy, x: number, y: number): { x: number; y: number } =>
    m.afin ? aplicarAfin(m.afin, x, y) : { x: x + m.mdx, y: y + m.mdy };
  /** Guardas de geometría de papel, en dos niveles MEDIDOS (2026-11-30):
   *  - `afinDecente`: puede CANDIDATEAR. Orientation conservada y escala razonable.
   *    Sin esto, un trío de anclas casi colineales (en el recibo real casi todos los
   *    anclas caen en la misma columna x) más un voto que miente se ajusta EXACTO
   *    dando un afín degenerado (d = −6) que gana el consenso por peso y proyecta la
   *    firma fuera del mapa: un modelo absurdo no puede ser el ganador, prediga lo
   *    que prediga.
   *  - `afinAplicable`: puede REUBICAR tinta. Más estrecho: un encogimiento o
   *    cizallamiento fuera de estas bandas no es un papel fotografiado, y proyectar
   *    una caja de firma con ese modelo taparía datos. Aquí NO se calla el
   *    rechazo: se señala con `arnes_geometria_insuficiente`. */
  const afinDecente = (a: Afin6): boolean => {
    const ex = Math.hypot(a[0], a[3]);
    const ey = Math.hypot(a[1], a[4]);
    return a[0] * a[4] - a[1] * a[3] > 0 && ex >= 0.5 && ex <= 1.5 && ey >= 0.5 && ey <= 1.5;
  };
  const afinAplicable = (a: Afin6): boolean => {
    const ex = Math.hypot(a[0], a[3]);
    const ey = Math.hypot(a[1], a[4]);
    // Con recorte declarado la banda de Y es la relajada (§2): el achatamiento es
    // geometría legítima del encuadre, no un papel torcido. La cizalla y X no se
    // mueven, y `afinDecente` (arriba, intacto) sigue poniendo el techo real.
    const eyMin = recorte ? ARNES_ESCALA_RECORTE_MIN : 0.7;
    const eyMax = recorte ? ARNES_ESCALA_RECORTE : 1.3;
    return (
      afinDecente(a) &&
      ex >= 0.7 && ex <= 1.3 && ey >= eyMin && ey <= eyMax &&
      Math.abs(a[1]) <= 0.2 && Math.abs(a[3]) <= 0.2
    );
  };
  /** Cuándo la relajación por recorte es la que DECIDIÓ: si la escala Y cae fuera
   *  de la banda histórica, la proyección no habría existido sin la señal. */
  const escalaPorRecorte = (a: Afin6 | null): boolean => {
    if (!recorte || !a) return false;
    const ey = Math.hypot(a[1], a[4]);
    return ey < 0.7 || ey > 1.3;
  };
  const afinViable = (indices: number[]): Afin6 | null => {
    const a = ajustarAfin(indices.map((i) => src[i]), indices.map((i) => dst[i]), indices.map((i) => pesos[i]));
    return a && afinDecente(a) ? a : null;
  };
  const modeloTraslacion = (indices: number[], permitirAfin: boolean): ModeloProy => ({
    // Con 3 votos el afín ajusta exacto SIEMPRE (subdeterminado): solo traslación.
    afin: permitirAfin && indices.length >= 4 ? afinViable(indices) : null,
    mdx: mediana(indices.map((i) => dst[i].x - src[i].x)),
    mdy: mediana(indices.map((i) => dst[i].y - src[i].y)),
  });
  const todos = src.map((_, i) => i);
  const candidatos: ModeloProy[] = [modeloTraslacion(todos, true)];
  // Semilleros de trío: con pocos votos se prueban TODOS (régimen histórico de
  // 3-7 anclas). Con la lista de referencia son ~100: enumerar todos costaría
  // C(100,3) ≈ 160k ajustes, así que se muestrean los pesos fuertes y, si hacen
  // falta, votos repartidos por el índice — el refino por recorte de abajo
  // recupera el resto de inliers.
  const semilleros =
    src.length <= ARNES_TRIO_TOPE
      ? todos
      : (() => {
        const fuertes = todos.filter((i) => pesos[i] >= ARNES_PESO_FUERTE).slice(0, 8);
        const resto = todos.filter((i) => !fuertes.includes(i));
        const paso = Math.max(1, Math.ceil(resto.length / Math.max(1, ARNES_TRIO_TOPE - fuertes.length)));
        const debiles = resto.filter((_, k) => k % paso === 0).slice(0, ARNES_TRIO_TOPE - fuertes.length);
        return [...fuertes, ...debiles];
      })();
  if (semilleros.length >= 4) {
    for (let a = 0; a < semilleros.length - 2; a++) {
      for (let b = a + 1; b < semilleros.length - 1; b++) {
        for (let c = b + 1; c < semilleros.length; c++) {
          const idx = [semilleros[a], semilleros[b], semilleros[c]];
          const afinTrio = afinViable(idx);
          if (afinTrio) candidatos.push({ afin: afinTrio, mdx: 0, mdy: 0 });
        }
      }
    }
  }
  const inliersDe = (m: ModeloProy): number[] => {
    const dentro: number[] = [];
    for (let i = 0; i < src.length; i++) {
      const p = proyectar(m, src[i].x, src[i].y);
      if (Math.hypot(p.x - dst[i].x, p.y - dst[i].y) <= ARNES_VOTO_TOL) dentro.push(i);
    }
    return dentro;
  };
  const pesoDe = (idx: number[]): number => idx.reduce((s, i) => s + pesos[i], 0);
  let mejor: ModeloProy = candidatos[0];
  let inliers = inliersDe(candidatos[0]);
  let pesoIn = pesoDe(inliers);
  for (const m of candidatos.slice(1)) {
    const dentro = inliersDe(m);
    const pw = pesoDe(dentro);
    // Gana por PESO soportado; empate de peso → más votos (criterio histórico).
    if (pw > pesoIn || (pw === pesoIn && dentro.length > inliers.length)) {
      mejor = m;
      inliers = dentro;
      pesoIn = pw;
    }
  }
  // Refino por recorte: el modelo ganador pudo ajustarse sobre votos que un
  // outlier arrastró. Re-ajustar solo con inliers y re-contar, hasta 2 pasadas.
  for (let it = 0; it < 2; it++) {
    if (inliers.length < 4) break;
    const afinIn = afinViable(inliers);
    if (!afinIn) break;
    const cand: ModeloProy = { afin: afinIn, mdx: 0, mdy: 0 };
    const dentro = inliersDe(cand);
    const pw = pesoDe(dentro);
    if (pw <= pesoIn) break;
    mejor = cand;
    inliers = dentro;
    pesoIn = pw;
  }
  const pesoTot = pesoDe(todos);
  const confProy = pesoTot ? pesoIn / pesoTot : 0;
  // Modelo final: se re-ajusta SOLO con los inliers (el ganador pudo ajustarse
  // sobre un trío que incluía un voto no soportado).
  const sOk = inliers.map((i) => src[i]);
  const dOk = inliers.map((i) => dst[i]);
  const afin: Afin6 | null = sOk.length >= 4 ? (afinViable(inliers) ?? mejor.afin) : mejor.afin;
  const mdx = sOk.length ? mediana(sOk.map((s, i) => dOk[i].x - s.x)) : mejor.mdx;
  const mdy = sOk.length ? mediana(sOk.map((s, i) => dOk[i].y - s.y)) : mejor.mdy;
  // Residuo rms del modelo final sobre sus inliers (fracciones de la página):
  // es el número que dice si la proyección de la firma es geometría o fe.
  let sumaSq = 0;
  for (let k = 0; k < sOk.length; k++) {
    const q = proyectar({ afin, mdx, mdy }, sOk[k].x, sOk[k].y);
    const dx = q.x - dOk[k].x;
    const dy = q.y - dOk[k].y;
    sumaSq += dx * dx + dy * dy;
  }
  const residuo = sOk.length ? Math.sqrt(sumaSq / sOk.length) : 0;
  // Puerta de la proyección: consenso ALTO (doctrina de la casa) o consenso MEDIO con
  // el ajuste CEÑIDO y votos de sobra. Necesita el residuo del modelo final, por eso va
  // después del re-ajuste y no junto a `confProy`.
  const geometriaSolida =
    inliers.length >= ARNES_ANCLAS_MIN &&
    (confProy >= ARNES_CONF_PROY_MIN ||
      (confProy >= ARNES_CONF_PROY_SOPORTE &&
        residuo <= ARNES_RESIDUO_MAX &&
        inliers.length >= ARNES_VOTOS_SOPORTE));

  // §C — SEÑAL DE CORTE DEL MODELO, no del ramo. El warp ajusta solo el papel visible, así que
  // el eje del corte se ESTIRA (medido 1,24 / 1,41 / 1,48) mientras una hoja completa queda en
  // ~0,96 en los dos ejes y un papel torcido mueve ambos parejo (anisotropía ≈ 1,0). Qué eje se
  // infla cambia entre apps y con la rotación horneada, por eso se mira el mayor. Vive AQUÍ y no
  // dentro de `!geometriaSolida` porque la puerta de proyección se abre con el modelo, no con el
  // corte: medido el 2026-12-05, al abrir la puerta una hoja cortada al 30 % entraba por el ramo
  // sólido, se saltaba la regla y Tamiz devolvía `firma_recibe ok ratio 0,054` — texto impreso
  // certificado como trazo en una foto donde la banda de firmas no estaba.
  const exAfin = afin ? Math.hypot(afin[0], afin[3]) : 1;
  const eyAfin = afin ? Math.hypot(afin[1], afin[4]) : 1;
  const estiradoAfin = Math.max(exAfin, eyAfin);
  const perpendicularAfin = Math.min(exAfin, eyAfin);
  const anisotropiaAfin =
    perpendicularAfin > 0.3 ? estiradoAfin / perpendicularAfin : 0;
  const escalaDenunciaCorte =
    !!afin &&
    inliers.length >= ARNES_ANCLAS_MIN &&
    estiradoAfin >= ARNES_ESCALA_CORTE_MIN &&
    anisotropiaAfin >= ARNES_ESCALA_ANISOTROPIA_MIN;

  // 2. Huérfanos (texto caído a referencia porque el ancla no apareció) y
  //    zonas FIJAS de tinta cuando la página está desplazada (identidad → la
  //    posición estática ya es correcta y no se toca nada).
  let rescatados = 0;
  const previews = opts?.previews ?? false;
  const usedSeal = new Set<CajaLayout>();
  // Lados del encuadre que se comen una caja de tinta proyectada (§C): se reportan
  // en el diagnóstico para nombrar el recorte, no solo señalarlo.
  const fueraLados = new Set<string>();
  for (const r of resultados) {
    const campo = porId.get(r.id);
    if (!campo) continue;
    const huerfanoTexto =
      campo.tipo === 'texto' &&
      r.fuente === 'referencia' &&
      r.banderas.includes('ancla_no_encontrada');
    // Tinta proyectable: zona fija (siempre estática) o una firma anclada a su
    // rótulo cuyo ancla no apareció (fuente referencia) — el arnés puede
    // reubicarla y re-medirla sin el rótulo proyectado.
    const tintaProyectable =
      campo.tipo !== 'texto' &&
      ((campo.estrategia === 'zona_fija' && r.fuente === 'fija') ||
        (campo.estrategia === 'ancla_relativa' &&
          r.fuente === 'referencia' &&
          r.banderas.includes('ancla_no_encontrada')));
    if (!huerfanoTexto && !tintaProyectable) continue;
    const ref = rectEditor(campo);
    if (!ref) continue;
    // Movido arriba del todo del bucle: la ancla local necesita la caja ESPERADA
    // (la que el modelo sólido pondría en esta foto) y la puerta de geometría
    // necesita saber si hay ancla local. `proyectarRect` y `rectTinta` son puros.
    const centroRef = { x: ref.x + ref.w / 2, y: ref.y + ref.h / 2 };
    const firmaHuerfana = campo.tipo === 'firma' && campo.estrategia === 'ancla_relativa';
    const afinSeguro = !afin || afinAplicable(afin);
    const p = afin
      ? aplicarAfin(afin, centroRef.x, centroRef.y)
      : { x: centroRef.x + mdx, y: centroRef.y + mdy };
    const proyectarRect = (rect: RectNorm): RectNorm | null => {
      const puntos = [
        proyectar({ afin, mdx, mdy }, rect.x, rect.y),
        proyectar({ afin, mdx, mdy }, rect.x + rect.w, rect.y),
        proyectar({ afin, mdx, mdy }, rect.x, rect.y + rect.h),
        proyectar({ afin, mdx, mdy }, rect.x + rect.w, rect.y + rect.h),
      ];
      if (puntos.some((punto) => punto.x < 0 || punto.x > 1 || punto.y < 0 || punto.y > 1)) return null;
      const xs = puntos.map((punto) => punto.x);
      const ys = puntos.map((punto) => punto.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    };
    const rectTinta = tintaProyectable ? proyectarRect(ref) : null;
    // Zona de tinta en el pie + modelo estirado = el pie no está en la foto. Se decide ANTES de
    // la puerta de proyección, porque un modelo no proyectable no deja de denunciar el corte.
    // Y ANTES que la ancla local: una hoja físicamente cortada es un rechazo, no una
    // discusión de coordenadas, y ahí la raya impresa ya no está en la foto.
    if (tintaProyectable && escalaDenunciaCorte && ref.y + ref.h >= 1 - ARNES_BANDA_Y) {
      if (!r.banderas.includes('recorte_fuera_de_encuadre'))
        r.banderas.push('recorte_fuera_de_encuadre');
      if (!r.banderas.includes('recorte_por_escala')) r.banderas.push('recorte_por_escala');
      // Fuera de encuadre no es firma en blanco ni firma dudosa: la caja medida ya no
      // es esa zona. Se retira la afirmación y se anula la medida (no vale como lectura).
      r.banderas = r.banderas.filter((b) => b !== 'firma_ausente' && b !== 'firma_dudosa');
      r.recorteEscala = estiradoAfin;
      r.valor = null;
      r.conf = null;
      r.ratio = null;
      r.firma = null;
      r.estado = 'requiere_revision';
      fueraLados.add('inferior');
      continue;
    }
    // FASE 2 · ANCLA LOCAL (plan `stoic-lake-swan`, decisión del dueño 2026-12-05):
    // el orden de autoridad del recorte de tinta es 1) ancla local 2) proyección por
    // afín 3) zona declarada + aviso. Se resuelve ANTES de la puerta de
    // `geometriaSolida` porque esa puerta es justo el caso del celular: el modelo de
    // toda la hoja no se sostiene (conf 0,50-0,61) y el papel, en cambio, tiene la
    // raya impresa dónde firmar — evidencia LOCAL que no necesita el modelo global.
    const fuenteTinta = opts?.canvas ? fuenteParaTinta(opts.canvas, opts.canvasTinta, campo) : null;
    const esperadoTinta = geometriaSolida && afinSeguro ? rectTinta ?? ref : ref;
    // El rótulo se pasa en el MISMO cuadro que `esperadoTinta`: si la caja viene
    // proyectada, la palabra también. `r.ancla_rect` ya es real (frame de la foto).
    const anclaDeclarada = campo.tipo === 'firma' ? campo.ancla?.rect : undefined;
    const rotuloLocal =
      r.ancla_rect ??
      (anclaDeclarada && esperadoTinta !== ref ? proyectarRect(anclaDeclarada) ?? anclaDeclarada : anclaDeclarada);
    const local =
      tintaProyectable && fuenteTinta
        ? anclaLocal(
            fuenteTinta,
            esperadoTinta,
            campo.tipo === 'firma' ? 'firma' : 'celda',
            rotuloLocal,
          )
        : null;
    if (!geometriaSolida) {
      // Sin modelo que se sostenga Y sin ancla local, la caja queda en la zona
      // DECLARADA (lo histórico) y la proyección no puede afirmar nada de ella — ni
      // firma ni corte (regla 5 del plan). MEDIDO: aquí caen las fotos reales del
      // dueño (conf 0,50-0,61 en Tamiz, 0,70-0,73 en Studio antes de la segunda vía
      // de la puerta). Con ancla local sí se actúa: la bandera describe el MODELO, no
      // el recorte, y decir «insuficiente» mientras el rect viene de la raya impresa
      // sería mentir (`aplicarEscalonTinta` además toma esto como señal de huérfano).
      if (tintaProyectable && !local && !r.banderas.includes('arnes_geometria_insuficiente'))
        r.banderas.push('arnes_geometria_insuficiente');
      if (!local) continue;
    }
    // «Firma» es un par impreso a reparto conocido: si el rótulo de ESTA
    // columna no se leyó pero el de la otra sí, la caja se coloca desde esa
    // palabra REAL trasladando el reparto del molde CON el modelo geométrico
    // (escala e inclinación incluidas), nunca desde la posición fija. Es el
    // escalón 2 de la autoridad: cede ante la raya impresa del propio campo.
    const hermana =
      firmaHuerfana && afinSeguro && !local
        ? rotuloHermano(campo, resultados, porId, { afin })
        : null;
    if (
      tintaProyectable && !firmaHuerfana && !local &&
      Math.hypot(p.x - centroRef.x, p.y - centroRef.y) < ARNES_DESPLAZAMIENTO_MIN
    ) {
      continue; // identidad: la posición de plantilla ya es correcta, no hay nada que corregir
    }
    if (tintaProyectable && !hermana && !local) {
      // Soporte LOCAL (medido 2026-11-30, extendido a TODA tinta en 2026-12-04 §B):
      // una lista larga de votos no legitima una extrapolación. En el recibo probado
      // los rótulos de la franja inferior estaban TODOS en la columna izquierda
      // (x ≈ 0,11–0,12) y la firma derecha (x ≈ 0,69) salía con ~50 px de error: el
      // modelo global era bueno y el soporte en su banda, nulo. El centro proyectado
      // tiene que caer dentro del rango x de los votos detectados en SU propia banda
      // de y. Se exige ANTES de hablar de recorte: con un modelo que no se sostiene
      // no se puede afirmar que la hoja esté cortada (regla 5 del plan) — se pediría
      // «otra foto» basándose en una geometría inventada.
      if (!afinSeguro) {
        if (!r.banderas.includes('arnes_geometria_insuficiente')) r.banderas.push('arnes_geometria_insuficiente');
        continue;
      }
      const banda = dOk.filter((v) => Math.abs(v.y - p.y) <= ARNES_BANDA_Y);
      const xsV = banda.map((v) => v.x);
      const fuera = xsV.length
        ? Math.max(Math.min(...xsV) - p.x, p.x - Math.max(...xsV), 0)
        : 1;
      if (banda.length < 2 || fuera > ARNES_EXTRAP_MAX) {
        if (!r.banderas.includes('arnes_geometria_insuficiente')) r.banderas.push('arnes_geometria_insuficiente');
        continue;
      }
      // Y la caja tiene que caber ENTERA en la página: `proyectarRect` dice null cuando
      // un canto se sale. Ahí no se recorta a la fuerza (§C) — se nombra el lado que
      // falta y se deja en revisión, porque el tamaño del recorte ya no es defendible.
      if (!rectTinta) {
        if (!r.banderas.includes('recorte_fuera_de_encuadre')) r.banderas.push('recorte_fuera_de_encuadre');
        // Fuera de encuadre NO es firma en blanco: la pasada previa midió una zona
        // de plantilla que ya no es esa zona. Se retira la afirmación de ausencia
        // (regla del dueño 2026-12-04) y queda revisión por recorte.
        r.banderas = r.banderas.filter((b) => b !== 'firma_ausente' && b !== 'firma_dudosa');
        // La medida de la pasada previa es de OTRA caja: no vale como lectura.
        r.valor = null;
        r.conf = null;
        r.ratio = null;
        r.firma = null;
        // QUÉ lado se salió: la caja proyectada pide más hoja de la que hay en la
        // foto. Es el nombre que necesita el operador («el PIE está fuera de
        // encuadre») y usa el mismo vocabulario que la señal fotométrica.
        const cantos = [
          proyectar({ afin, mdx, mdy }, ref.x, ref.y),
          proyectar({ afin, mdx, mdy }, ref.x + ref.w, ref.y + ref.h),
        ];
        if (cantos[0].y < 0) fueraLados.add('superior');
        if (cantos[1].y > 1) fueraLados.add('inferior');
        if (cantos[0].x < 0) fueraLados.add('izquierdo');
        if (cantos[1].x > 1) fueraLados.add('derecho');
        r.estado = 'requiere_revision';
        continue;
      }
    }
    let proyectado: RectNorm;
    let anclaProyectada: RectNorm | null = null;
    if (local) {
      // Escalón 1: la caja la pone la impresión del papel. Con `'regla'` se conserva
      // el alto de la caja esperada y el canto inferior cae SOBRE la raya (la firma
      // se escribe sobre su línea). Con `'caja'` el alto sale de las DOS reglas del
      // recuadro impreso, así que la caja puede quedar más alta que la declarada:
      // MEDIDO en el A56 con la foto del recibo impreso sin firmar, zona del molde
      // h=0,055 → caja impresa h=0,088 con delta 0,0162. El ancho siempre es el del
      // molde — el ancla reubica y encuadra la franja, nunca la ensancha.
      // `confirmada` es el otro extremo del mismo testimonio: las reglas del papel
      // caen DONDE LA GEOMETRÍA YA PONÍA la caja, así que no se mueve un píxel pero
      // la franja SÍ se mide. Medido 2026-12-09 en el recorte del dueño, el campo
      // esperaba 0,8746..0,9742 sobre las reglas impresas 0,8722..0,9689: el `null`
      // por insignificancia tiraba la evidencia y la firma quedaba sin verificar.
      proyectado = local.confirmada ? esperadoTinta : local.caja;
      r.recorteDelta = local.delta;
      const bandera = local.confirmada
        ? 'recorte_confirmado_por_papel'
        : local.senal === 'regla'
          ? 'recorte_guiado_por_regla'
          : 'recorte_guiado_por_caja';
      if (!r.banderas.includes(bandera)) r.banderas.push(bandera);
      // El rótulo que sembró la caja vive DENTRO de ella (la palabra «Firma» está
      // impresa en el recuadro donde se firma): se descuenta al medir como en la vía
      // de proyección, si no la propia etiqueta del papel contaría como trazo.
      if (campo.tipo === 'firma' && rotuloLocal) anclaProyectada = rotuloLocal;
      // 2026-12-09 — la caja la afirmó el PAPEL (sus reglas impresas), no la plantilla:
      // «no hubo ancla» queda superada, como hace `aplicarEscalonTinta`. Sin esto, un
      // recorte FIRMADO mediría bien pero `lecturaVerificada` lo contaría como no leído.
      const iAncla = r.banderas.indexOf('ancla_no_encontrada');
      if (iAncla >= 0) r.banderas.splice(iAncla, 1);
    } else if (hermana) {
      proyectado = hermana.caja;
      anclaProyectada = hermana.rotulo;
      if (!r.banderas.includes('rotulo_hermanado')) r.banderas.push('rotulo_hermanado');
    } else {
      // §B: la caja de tinta se proyecta COMPLETA — posición y tamaño con el mismo
      // modelo afín. `clampRect` queda solo para el texto huérfano, cuyo rect no es
      // una caja física que medir sino una ventana de lectura.
      proyectado = rectTinta ?? clampRect({ x: p.x - ref.w / 2, y: p.y - ref.h / 2, w: ref.w, h: ref.h });
      // Firma anclada: el rótulo de referencia se proyecta con el MISMO modelo
      // para poder descontar su franja al medir (nunca se inventa la palabra).
      if (campo.estrategia === 'ancla_relativa' && campo.ancla?.rect) {
        const ar = campo.ancla.rect;
        if (firmaHuerfana) {
          anclaProyectada = proyectarRect(ar);
          if (!anclaProyectada) {
            if (!r.banderas.includes('arnes_geometria_insuficiente')) r.banderas.push('arnes_geometria_insuficiente');
            continue;
          }
        } else {
          const ca = { x: ar.x + ar.w / 2, y: ar.y + ar.h / 2 };
          const pa = afin ? aplicarAfin(afin, ca.x, ca.y) : { x: ca.x + mdx, y: ca.y + mdy };
          anclaProyectada = clampRect({ x: pa.x - ar.w / 2, y: pa.y - ar.h / 2, w: ar.w, h: ar.h });
        }
      }
    }
    if (anclaProyectada) r.ancla_rect = anclaProyectada;
    r.rect = proyectado;
    r.fuente = 'arnes';
    // La proyección no leyó estas palabras del OCR real: el overlay por
    // palabra no aplica (fallback al recuadro clásico en el verificador).
    r.palabras = undefined;
    // La posición ya no es la banda estática: el flag de fallback sin
    // verificar deja de aplicar (la geometría la sustituyó). En texto se
    // conserva `ancla_no_encontrada` y se añade `ancla_inferida`.
    const iFb = r.banderas.indexOf('fallback_no_verificado');
    if (iFb >= 0) r.banderas.splice(iFb, 1);
    if (huerfanoTexto) {
      r.banderas.push('ancla_inferida');
    } else if (!local?.confirmada) {
      // Con `confirmada` la caja no viene de la proyección: viene del papel, que
      // coincide con ella. Decir «proyectada» taparía al testigo real.
      r.banderas.push('zona_proyectada');
    }
    if (escalaPorRecorte(afin) && !r.banderas.includes('arnes_escala_por_recorte')) {
      r.banderas.push('arnes_escala_por_recorte');
    }
    rescatados++;

    if (campo.tipo === 'texto') {
      const patronRe = compilarPatron(patronEfectivo(campo, opts?.herencia), r.banderas);
      // Rescate guiado por patrón: la proyección puede caer unos píxeles fuera
      // del bbox de la línea. Dentro del rect ampliado se busca la línea cuyo
      // texto (tras limpiar_valor) cumple el patrón: primero confianza alta,
      // luego cercanía al centro proyectado.
      let texto = '';
      let conf: number | null = null;
      let viaPatron = false;
      if (patronRe) {
        const ex0 = (proyectado.x - ARNES_RESCATE_MARGEN) * canvasW;
        const ey0 = (proyectado.y - ARNES_RESCATE_MARGEN) * canvasH;
        const ex1 = (proyectado.x + proyectado.w + ARNES_RESCATE_MARGEN) * canvasW;
        const ey1 = (proyectado.y + proyectado.h + ARNES_RESCATE_MARGEN) * canvasH;
        const cxp = (ex0 + ex1) / 2;
        const cyp = (ey0 + ey1) / 2;
        let mejorLinea: { texto: string; conf: number | null; dist: number; alta: boolean } | null =
          null;
        for (const l of lineas) {
          const lcx = (l.bbox[0] + l.bbox[2]) / 2;
          const lcy = (l.bbox[1] + l.bbox[3]) / 2;
          if (lcx < ex0 || lcx > ex1 || lcy < ey0 || lcy > ey1) continue;
          if (!patronRe.test(limpiarValor(l.texto, campo, []))) continue;
          const conConf = l.palabras.filter((w) => Number.isFinite(w.conf));
          const lconf = conConf.length
            ? conConf.reduce((s, w) => s + w.conf, 0) / conConf.length
            : null;
          const cand = {
            texto: l.texto,
            conf: lconf,
            dist: Math.hypot(lcx - cxp, lcy - cyp),
            alta: lconf !== null && lconf >= ARNES_TEXTO_CONF_MIN,
          };
          if (
            !mejorLinea ||
            (cand.alta && !mejorLinea.alta) ||
            (cand.alta === mejorLinea.alta && cand.dist < mejorLinea.dist)
          ) {
            mejorLinea = cand;
          }
        }
        if (mejorLinea) {
          texto = mejorLinea.texto;
          conf = mejorLinea.conf;
          viaPatron = true;
        }
      }
      if (!viaPatron) {
        const t = textoEnRect(lineas, proyectado, canvasW, canvasH);
        texto = t.texto;
        conf = t.conf;
      }
      if (!texto || conf === null || !ocrTextIsValid(texto)) continue; // sin lectura: revisión honesta
      const limpio = limpiarValor(texto, campo, r.banderas);
      r.valor = limpio;
      r.conf = conf;
      const cumple = !patronRe || patronRe.test(limpio);
      const senalPatron = cumple && conf >= ARNES_TEXTO_CONF_MIN;
      // Votación 2/3 de FASE 6a sobre un campo inferido: geometría (siempre
      // true aquí — se exige arriba) + patrón/confianza. Con una sola señal
      // jamás 'ok'.
      if (viaPatron) r.banderas.push('lectura_inferida_patron');
      if (!cumple) {
        r.banderas.push('patron_no_cumple');
        r.estado = 'requiere_revision';
      } else if (senalPatron) {
        r.estado = 'ok';
      } else {
        if (!r.banderas.includes('conf_baja')) r.banderas.push('conf_baja');
        r.estado = 'requiere_revision';
      }
      if (previews && opts?.canvas) {
        const cap = cropDataUrl(opts.canvas, proyectado);
        r.crop = cap?.crop ?? null;
        r.crop_dims = cap?.dims ?? null;
      }
      continue;
    }

    // Tinta (firma/presencia/checkbox): re-medir sobre la zona proyectada.
    // Una caja sellada no sustituye la zona anclada ni su rótulo proyectado.
    if (campo.tipo === 'firma' && !firmaHuerfana && !local && opts?.cajasLayout?.length) {
      const sellos = opts.cajasLayout
        .filter((c) => c.clase === 'seal' && !usedSeal.has(c))
        .filter((c) => distCentros(c.rect, proyectado) <= 0.35)
        .sort((a, b) => distCentros(a.rect, proyectado) - distCentros(b.rect, proyectado));
      if (sellos.length) {
        proyectado = clampRect(sellos[0].rect);
        usedSeal.add(sellos[0]);
        r.rect = proyectado;
        anclaProyectada = null;
        r.ancla_rect = null;
        r.palabras = undefined;
      }
    }
    if (!opts?.canvas) {
      // Sin bitmap no hay re-medición posible: la zona no queda verificada.
      if (tintaProyectable) r.estado = 'requiere_revision';
      continue;
    }
    // Tinta proyectada: misma regla que la pasada normal — el recorte sale del
    // B/W cuando existe y coincide de dims; la geometría (el `proyectado`) se
    // resolvió con las anclas del original y NO cambia aquí. Una firma anclada
    // mide sin la franja de su rótulo (proyectado con el mismo modelo).
    const tintaFuente = fuenteParaTinta(opts.canvas, opts.canvasTinta, campo);
    const rectMedicion =
      campo.tipo === 'firma'
        ? rectTintaEfectivo(proyectado, anclaProyectada)
        : proyectado;
    if (!rectMedicion) {
      r.estado = 'requiere_revision';
      r.valor = null;
      r.conf = null;
      r.ratio = null;
      r.firma = null;
      if (!r.banderas.includes('franja_rotulo_invalida')) r.banderas.push('franja_rotulo_invalida');
      continue;
    }
    const rec = recortar(tintaFuente, rectMedicion);
    if (!rec) {
      r.banderas.push('zona_invalida');
      continue;
    }
    const ratio = medirTinta(rec.crop);
    r.ratio = ratio;
    // Ronda #34 — misma medición informativa del recuadro completo que en la
    // pasada normal (`evaluarCampo`): señal, no veredicto.
    if (opts?.medicionBruta !== false && campo.tipo === 'firma') {
      const mismoRect = rectMedicion === proyectado;
      const rectFull = mismoRect ? rec : recortar(tintaFuente, proyectado);
      const bruto = rectFull
        ? medirRectCompleto(rectFull.crop, mismoRect ? ratio : undefined)
        : null;
      if (bruto) {
        r.ratio_rect = bruto.ratio_rect;
        r.negro_rect = bruto.negro_rect;
      }
    }
    const esFirmaCampo = campo.tipo === 'firma' || campo.firma_esperada === true;
    const umbral = umbralTinta(campo, opts?.herencia);
    const diligenciado = ratio >= umbral;
    r.valor = diligenciado;
    r.conf = confPresencia(ratio, umbral);
    if (previews) {
      const cap = cropDataUrl(tintaFuente, proyectado);
      r.crop = cap?.crop ?? null;
      r.crop_dims = cap?.dims ?? null;
    }
    // r23: la banda de indeterminación no aplica a firmas (binarias por tinta).
    const enBanda =
      !esFirmaCampo &&
      ((diligenciado && ratio <= umbral * 1.4) || (!diligenciado && ratio >= umbral * 0.6));
    if (enBanda) {
      if (!r.banderas.includes('umbral_al_borde')) r.banderas.push('umbral_al_borde');
      r.estado = 'requiere_revision';
    } else {
      r.estado = diligenciado ? 'ok' : 'no_encontrado';
    }
    // Misma doctrina que la pasada normal para firmas: métricas de trazo y la
    // exigencia `min_trazos` del molde. Una firma obligatoria sin trazos es
    // «falta firma» (advertencia archivable), no un ok silencioso.
    if (esFirmaCampo) {
      // Ronda #35 — la MISMA guarda de fondo que la pasada normal: la posición vino
      // proyectada, pero el negro se mide sobre el bitmap de ESTA imagen.
      const fondo = medirFondoZona(rec.crop);
      if (fondo.negro !== null && opts?.medicionBruta !== false) r.negro_banda = fondo.negro;
      if (fondo.fueraDePapel) {
        if (!r.banderas.includes('firma_fuera_de_papel')) r.banderas.push('firma_fuera_de_papel');
        r.estado = 'requiere_revision';
      }
      const mf = metricasFirma(rec.crop);
      r.firma = { trazos: mf.trazos, densidad: mf.densidad, extension: mf.extension };
      if (mf.trazos === 0 && !r.banderas.includes('firma_ausente')) {
        r.banderas.push('firma_ausente');
      }
      if (campo.min_trazos !== undefined && mf.trazos < campo.min_trazos) {
        if (!r.banderas.includes('trazos_insuficientes')) r.banderas.push('trazos_insuficientes');
        // r22: 0 trazos = firma VACÍA → `firma_pendiente` (rojo «falta la firma»),
        // no revisión; un trazo parcial sí queda en revisión.
        if (mf.trazos > 0) r.estado = 'requiere_revision';
      }
      if (r.estado === 'no_encontrado' && campo.obligatorio === true) {
        r.estado = 'firma_pendiente';
      }
    }
    // El papel manda, pero un desacuerdo GRAVE se paga con revisión (decisión del
    // dueño #3): si la raya impresa y el recorte declarado no describen la misma
    // franja, el mapa del molde está mal puesto y hay que mirarlo — la caja nueva
    // puede ser correcta, pero ya no hay dos testigos que lo confirmen.
    if (local && local.delta > RECORTE_INCOHERENCIA) {
      if (!r.banderas.includes('recorte_declarado_incoherente'))
        r.banderas.push('recorte_declarado_incoherente');
      r.estado = 'requiere_revision';
    }
  }
  return {
    anclas: src.length,
    confProyeccion: confProy,
    rescatados,
    votosRef,
    votosIden,
    fuera: fueraLados.size ? [...fueraLados] : undefined,
    pesoTot,
    pesoIn,
    residuo,
    // Escala del modelo final (diagonales del afín). Con modelo de traslación pura
    // no hay escala que reportar: `encuadre` cae a los cocientes por ancla.
    escala:
      afin && afinDecente(afin)
        ? { ex: Math.hypot(afin[0], afin[3]), ey: Math.hypot(afin[1], afin[4]) }
        : undefined,
  };
}

/**
 * ESCALÓN DE TINTA en la escalera de firma (2026-11-30, petición del dueño: «la
 * aplicación debe saber que ahí hay una firma aunque la foto venga recortada,
 * girada o sin el rótulo leído»). Corre DESPUÉS del arnés y solo para los campos
 * de firma cuya posición sigue siendo PLANTILLA (`fuente:'referencia'`) porque el
 * ancla no apareció o el arnés rechazó la geometría (`arnes_geometria_insuficiente`):
 * es exactamente el hueco que `endurecerFallbackNoVerificado` deja en revisión sin
 * decir DÓNDE está la tinta.
 *
 * Reglas del dueño, cableadas tal cual:
 *  * **Dentro de la banda** declarada + `min_trazos` del molde + tinta sobre el
 *    umbral ⇒ `rect` del clúster, `fuente:'tinta'`, `rubrica_detectada` y **OK**.
 *    La caja pintada es evidencia medida sobre el trazo, no coordenadas de plantilla.
 *  * **Fuera de la banda** (o banda no derivable) ⇒ se publica el candidato con su
 *    posición y `rubrica_fuera_de_banda`, estado `requiere_revision`. **Nunca OK.**
 *    `rect` NO se toca: la caja del campo sigue sin pintarse (regla #31 intacta).
 *  * Página **sin ninguna ancla** (`documento_no_identificado`) ⇒ no hay banda
 *    fiable: `rubrica_sin_anclas` y a revisión, jamás OK.
 *
 * Devuelve nº de campos tocados (0 = la corrida es idéntica a la ronda #31).
 */
export function aplicarEscalonTinta(
  campos: CampoUniversal[],
  resultados: ResultadoCampoUniversal[],
  canvas: HTMLCanvasElement,
  canvasTinta?: HTMLCanvasElement | null,
  opts?: {
    herencia?: HerenciaMolde;
    previews?: boolean;
    /** Página sin ninguna ancla reconocida: el escalón publica, nunca cierra OK. */
    sinAnclas?: boolean;
    /** Ronda #34: `false` apaga `ratio_rect` / `negro_rect` en la posición medida
     *  por trazo (ver `evaluarDocumentoUniversal.opts.medicionBruta`). */
    medicionBruta?: boolean;
  },
): number {
  const porId = new Map(campos.map((c) => [c.id, c]));
  const previews = opts?.previews ?? false;
  // PERFIL DE RENGLONES por canvas (canal estructural): `bandasDeTinta` cuesta un
  // `getImageData` de página completa, así que se mide UNA vez por fuente de tinta y
  // se reutiliza para todos los campos. `undefined` = señal insuficiente (papel casi
  // en blanco o canvas sin píxeles) ⇒ el criterio de altura queda apagado.
  let perfilCache: { clave: HTMLCanvasElement; alto?: number } | null = null;
  const altoRenglonDe = (fuente: HTMLCanvasElement): number | undefined => {
    if (perfilCache?.clave !== fuente) {
      const p = bandasDeTinta(fuente);
      perfilCache = {
        clave: fuente,
        alto: p.altoMedio && p.altoMedio > 0 ? p.altoMedio * fuente.height : undefined,
      };
    }
    return perfilCache.alto;
  };
  let tocados = 0;
  for (const r of resultados) {
    const campo = porId.get(r.id);
    if (!campo || campo.tipo !== 'firma') continue;
    const huerfana =
      r.fuente === 'referencia' &&
      (r.banderas.includes('ancla_no_encontrada') ||
        r.banderas.includes('arnes_geometria_insuficiente'));
    if (!huerfana) continue;
    // BANDA: la que el dueño declaró como zona de búsqueda; si no, la plantilla
    // (ancla + offset). `zona_busqueda` era inerte para `ancla_relativa` — aquí se
    // le da el uso que su nombre promete: BÚSQUEDA AMPLIADA de trazo.
    const banda = campo.zona_busqueda ? clampRect(campo.zona_busqueda) : r.rect;
    if (!banda || banda.w <= 0 || banda.h <= 0) continue;
    const fuente = fuenteParaTinta(canvas, canvasTinta, campo);
    // Criterio estructural (canal 1): el alto de un RENGLÓN IMPRESO de esta página.
    // Sin leer una palabra, un trazo que no supere 1,3× ese alto es texto, no rúbrica.
    // `altoRenglonDe` lo mide UNA vez por canvas (cuesta un getImageData de página, no
    // OCR); `undefined` apaga el criterio y el detector sigue con sus pisos absolutos.
    const altoRenglonPx = altoRenglonDe(fuente);
    // Rótulo IMPRESO conocido (criterio 4): un clúster pegado encima es la imprenta
    // misma. Se usa el rect REAL donde el OCR vio el ancla y, si no hubo lectura, el
    // rect de plantilla del ancla. NUNCA la caja del propio campo: ahí es donde va el
    // trazo, y excluirlo mataría el escalón.
    const rotulo = r.ancla_rect ?? campo.ancla?.rect;
    // 2026-12-08 — RAYAS IMPRESAS fuera ANTES de los componentes conexos: con la
    // rúbrica cruzando el rótulo/marco, tinta y raya forman UN componente y el
    // bbox medido era el marco entero (MEDIDO en la hoja del dueño: 0,82×0,26 de
    // página; en el A56 la firma del emisor salió «ok» con esa caja que se tragaba
    // las dos firmas). La supresión parte la fusión y deja los bucles del trazo
    // como candidatos; el resto de la cadena sigue midiendo sobre el crop con su
    // propia binarización (sin rayas), como siempre.
    const quitarRayaHorizPx = Math.max(24, Math.round(fuente.width * 0.1));
    const res = buscarRubrica(fuente, banda, {
      cfg: { minTrazos: 1 },
      altoRenglonPx,
      rotulo: rotulo && rotulo.w > 0 && rotulo.h > 0 ? rotulo : undefined,
      quitarRayaHorizPx,
    });
    if (!res.candidatos.length) continue;
    tocados++;
    r.candidatos = res.candidatos.slice(0, 3);
    const elegido = res.mejorEnBanda;
    if (!elegido) {
      // Hay tinta manuscrita en la página, pero no donde el molde dice que va la
      // firma: se muestra, no se afirma.
      if (!r.banderas.includes('rubrica_fuera_de_banda')) r.banderas.push('rubrica_fuera_de_banda');
      r.estado = 'requiere_revision';
      continue;
    }
    const rec = recortar(fuente, elegido.rect);
    if (!rec) {
      if (!r.banderas.includes('zona_invalida')) r.banderas.push('zona_invalida');
      continue;
    }
    const ratio = medirTinta(rec.crop);
    const mf = metricasFirma(rec.crop);
    // Ronda #35 — negro crudo de la ZONA DEL TRAZO: el escalón agrupa píxeles oscuros, y
    // una sombra de hoja agrupa tantos como una rúbrica. Si el fondo de la zona no es
    // papel, el «ok por tinta» no afirma nada (regla 7).
    const fondo = medirFondoZona(rec.crop);
    const umbral = umbralTinta(campo, opts?.herencia);
    // `min_trazos` del molde manda; si no lo declaró, el piso de la casa es DOS
    // (una rúbrica no es un palo: decisión del dueño 2026-11-30). El detector publica
    // candidatos con 1 trazo para que se VEAN, pero no los llama firma.
    const trazosMin = campo.min_trazos ?? RUBRICA_FIRMA_MIN_TRAZOS;
    // Cierre = banda + trazos del molde + tinta sobre el piso r23 + mínima geometría
    // de rúbrica (denso > 0 y aislamiento alto: una mancha pegada a texto no cierra).
    // La banda 1,4× ya no aplica: una firma con tinta sobre el piso no se detiene.
    const bloqueado =
      opts?.sinAnclas === true ||
      elegido.trazos < trazosMin ||
      mf.trazos < trazosMin ||
      ratio < umbral ||
      elegido.aislamiento < RUBRICA_AISLAMIENTO_MIN ||
      fondo.fueraDePapel;
    if (bloqueado) {
      if (opts?.sinAnclas) r.banderas.push('rubrica_sin_anclas');
      if (elegido.trazos < trazosMin || mf.trazos < trazosMin) {
        if (!r.banderas.includes('trazos_insuficientes')) r.banderas.push('trazos_insuficientes');
      }
      if (elegido.aislamiento < RUBRICA_AISLAMIENTO_MIN) {
        if (!r.banderas.includes('rubrica_poco_aislada')) r.banderas.push('rubrica_poco_aislada');
      }
      if (fondo.fueraDePapel && !r.banderas.includes('firma_fuera_de_papel')) {
        r.banderas.push('firma_fuera_de_papel');
      }
      if (fondo.negro !== null && opts?.medicionBruta !== false) r.negro_banda = fondo.negro;
      r.ratio = ratio;
      r.estado = 'requiere_revision';
      continue;
    }
    // OK por tinta: posición MEDIDA sobre el trazo.
    r.rect = elegido.rect;
    r.fuente = 'tinta';
    r.valor = true;
    r.origen = 'lectura';
    r.ratio = ratio;
    // Ronda #34 — el escalón MOVIÓ la caja al trazo: las cifras informativas
    // describen siempre el `rect` vigente, así que se recalculan sobre él (sin
    // descuento de rótulo: `elegido.rect` ya es la zona del trazo).
    if (opts?.medicionBruta !== false) {
      const bruto = medirRectCompleto(rec.crop, ratio);
      if (bruto) {
        r.ratio_rect = bruto.ratio_rect;
        r.negro_rect = bruto.negro_rect;
      }
      if (fondo.negro !== null) r.negro_banda = fondo.negro;
    }
    r.conf = confPresencia(ratio, umbral);
    r.firma = { trazos: mf.trazos, densidad: mf.densidad, extension: mf.extension };
    if (previews) {
      const cap = cropDataUrl(fuente, elegido.rect);
      r.crop = cap?.crop ?? null;
      r.crop_dims = cap?.dims ?? null;
    }
    // El trazo medido ES la evidencia de ubicación: las banderas que solo decían
    // «no hubo ancla / el respaldo no se verificó» quedan superadas. Dejarlas puestas
    // hace que `nuncaOk` degrade un cierre que la tinta sí probó (regla 5: los dos
    // cuadros —lista y diagnóstico— no pueden contradecirse).
    for (const superada of ['fallback_no_verificado', 'ancla_no_encontrada']) {
      const iB = r.banderas.indexOf(superada);
      if (iB >= 0) r.banderas.splice(iB, 1);
    }
    if (!r.banderas.includes('rubrica_detectada')) r.banderas.push('rubrica_detectada');
    r.estado = 'ok';
  }
  return tocados;
}

/** Fracción de blanco exigida en el halo del clúster para que un OK por tinta se
 *  cierre: una rúbrica va sola; una mancha o un garabato pegado a un párrafo no.
 *  Medido sobre los falsos positivos del set (pliegues y texto apretado). */
const RUBRICA_AISLAMIENTO_MIN = 0.55;

/** Techo de confianza de un campo de TINTA cuya posición es PLANTILLA (no hubo
 *  ancla localizada ni trazo medido): 0,6 = «aproximado». Medido y acordado con el
 *  dueño el 2026-11-30 («la confianza que le des ha de ser acorde»). */
const CONF_APROXIMADA_MAX = 0.6;

/**
 * UBICACIÓN APROXIMADA (§4 de la ronda 2026-11-30). El hueco para la rúbrica de una
 * firma existe porque el dueño lo dibujó sobre ESTA referencia: pintarlo es legítimo
 * MIENTRAS se diga que es aproximado. Aquí se marca el campo (`aproximada:true`) y se
 * topa su confianza a `CONF_APROXIMADA_MAX` para que jamás pueda presentarse como
 * posición verificada.
 *
 * NO toca el texto IMPRESO: su regla («sin ancla localizada no hay caja») sigue
 * exactamente igual que en la ronda #31.
 */
export function marcarAproximadoTinta(
  campos: CampoUniversal[],
  resultados: ResultadoCampoUniversal[],
): number {
  const porId = new Map(campos.map((c) => [c.id, c]));
  let marcados = 0;
  for (const r of resultados) {
    const campo = porId.get(r.id);
    if (!campo || campo.tipo === 'texto') continue;
    if (r.fuente !== 'referencia' || !r.rect) continue;
    r.aproximada = true;
    r.conf = Math.min(r.conf ?? CONF_APROXIMADA_MAX, CONF_APROXIMADA_MAX);
    if (!r.banderas.includes('ubicacion_aproximada')) r.banderas.push('ubicacion_aproximada');
    marcados++;
  }
  return marcados;
}

/**
 * F1 (variante 1.1 — la más barata de la conversación de mejora): dedupe de
 * rects EN RUNTIME. Tras resolver todos los campos de una página, dos campos
 * distintos con rects idénticos o IoU > 0.8 es casi seguro que dos anclas
 * matchearon la MISMA etiqueta impresa (o cayeron al mismo fallback). Se marcan
 * ambos con `ancla_colision` y NUNCA permanecen en estado 'ok' — el veredicto
 * va a `requiere_revision` para que un humano decida. No corrige la posición:
 * la IA del engaño desaparece (el falso positivo electoral ya no se reporta
 * como firma válida).
 */
function normalizarValorTexto(valor: string): string {
  return valor.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function marcarColisiones(resultados: ResultadoCampoUniversal[]): void {
  const conRect = resultados.filter((r) => r.rect);
  for (let i = 0; i < conRect.length; i++) {
    for (let j = i + 1; j < conRect.length; j++) {
      const a = conRect[i];
      const b = conRect[j];
      const rectsSePisan = iou(a.rect!, b.rect!) > IOU_COLISION;
      // Campos de TEXTO atómicos que comparten bloque (misma zona impresa) pero
      // extraen piezas distintas con patrones distintos NO son una colisión de
      // ancla: cada uno leyó su propio token del mismo párrafo. Si ambos
      // devolvieran el mismo texto, sí lo serían (dos anclas en una etiqueta).
      const textosDistintos =
        a.tipo === 'texto' &&
        b.tipo === 'texto' &&
        typeof a.valor === 'string' &&
        typeof b.valor === 'string' &&
        a.valor.trim() !== '' &&
        b.valor.trim() !== '' &&
        normalizarValorTexto(a.valor) !== normalizarValorTexto(b.valor);
      if (textosDistintos) continue;
      // Dos firmas con la MISMA etiqueta («Firma» izquierda y derecha) comparten
      // ancla_rect por calibración, pero si sus rects de medición no se pisan
      // son zonas distintas: no es colisión, es una etiqueta repetida.
      const mismaEtiqueta = a.tipo === 'firma' && b.tipo === 'firma' && a.ancla_rect && b.ancla_rect &&
        iou(a.ancla_rect, b.ancla_rect) > IOU_COLISION;
      if (mismaEtiqueta && !rectsSePisan) {
        for (const r of [a, b]) {
          if (!r.banderas.includes('etiqueta_compartida')) r.banderas.push('etiqueta_compartida');
        }
        continue;
      }
      if (!rectsSePisan && !mismaEtiqueta) continue;
      const colisionFirma = a.tipo === 'firma' && b.tipo === 'firma';
      for (const r of [a, b]) {
        if (!r.banderas.includes('ancla_colision')) r.banderas.push('ancla_colision');
        if (colisionFirma) {
          r.estado = 'requiere_revision';
          r.valor = null;
          r.conf = null;
          r.ratio = null;
          r.firma = null;
          r.marca = null;
          // La evidencia (crop) se conserva SIEMPRE: sin recorte no hay prueba
          // visual — el nulling de `crop` fue lo que dejó ciego al diagnóstico.
          r.banderas = r.banderas.filter((flag) => !['firma_ausente', 'firma_dudosa', 'trazos_insuficientes'].includes(flag));
        } else if (r.estado === 'ok') {
          r.estado = 'requiere_revision';
        }
      }
    }
  }
}

// ---- FASE 4 del plan (v3.3.0) — grupos de campos con restricciones espaciales ----

/**
 * Restricciones EFECTIVAS de un grupo: el default por TIPO sobreescrito por
 * lo que el molde declara explícitamente (restricciones ganan siempre).
 *  - fila:        alineación 'y' (misma altura), espaciado libre.
 *  - columna:     alineación 'x' (misma vertical), espaciado libre.
 *  - repetidor:   alineación 'x' + espaciado 'uniforme' (§7 FASE 9: la celda
 *                 se repite N veces; un hueco irregular delata fila perdida).
 *  - seccion:     sin restricciones espaciales (agrupación declarativa).
 */
function restriccionesEfectivas(g: GrupoMolde): {
  alineacion?: 'x' | 'y';
  orden?: 'asc' | 'desc';
  espaciado?: 'uniforme' | 'libre';
  tolerancia: number;
} {
  let d: { alineacion?: 'x' | 'y'; orden?: 'asc' | 'desc'; espaciado?: 'uniforme' | 'libre' };
  switch (g.tipo) {
    case 'fila':
      d = { alineacion: 'y' };
      break;
    case 'columna':
      d = { alineacion: 'x' };
      break;
    case 'repetidor':
      d = { alineacion: 'x', espaciado: 'uniforme' };
      break;
    case 'seccion':
      d = {};
      break;
  }
  const r = g.restricciones ?? {};
  return {
    alineacion: r.alineacion ?? d.alineacion,
    orden: r.orden ?? d.orden,
    espaciado: r.espaciado ?? d.espaciado,
    tolerancia: r.tolerancia ?? TOLERANCIA_GRUPO_DEFAULT,
  };
}

/** Democión honesta de un 'ok' por restricción de grupo violada: bandera +
 *  requiere_revision. Los estados ya negativos NO se tocan (no se agrava). */
function demotarPorGrupo(r: ResultadoCampoUniversal, bandera: string): void {
  if (!r.banderas.includes(bandera)) r.banderas.push(bandera);
  if (r.estado === 'ok') r.estado = 'requiere_revision';
}

/**
 * FASE 4 (v3.3.0 — la más potente del plan §7): evalúa las restricciones
 * espaciales de los grupos SOBRE los resultados ya resueltos de UNA página.
 * Hace imposible por construcción que J1 y J3 "resuelvan el mismo rect" de la
 * columna: dos centros en la misma vertical con orden violado o espaciado
 * irregular quedan señalados y los 'ok' caen a `requiere_revision`.
 * Solo opina con ≥2 miembros RESUELTOS y con rect (con menos evidencia el
 * grupo es declarativo y el motor no inventa violaciones que no vio).
 * Exportado para pruebas unitarias y para el editor (previsualización).
 */
export function evaluarGrupos(
  grupos: GrupoMolde[],
  campos: CampoUniversal[],
  resultados: ResultadoCampoUniversal[],
): void {
  const porId = new Map(resultados.map((r) => [r.id, r]));
  for (const g of grupos) {
    if (g.tipo === 'seccion') continue; // sin restricciones espaciales
    const res = restriccionesEfectivas(g);
    // Miembros RESUELTOS con rect, en el ORDEN declarado (para orden/espaciado).
    const miembros = g.miembros
      .map((id) => ({ id, campo: campos.find((c) => c.id === id), r: porId.get(id) }))
      .filter((m) => m.r && m.r.rect) as Array<{ id: string; campo?: CampoUniversal; r: ResultadoCampoUniversal }>;
    if (miembros.length < 2) continue; // evidencia insuficiente: no se opina
    const centros = miembros.map((m) => ({
      id: m.id,
      r: m.r,
      cx: m.r.rect!.x + m.r.rect!.w / 2,
      cy: m.r.rect!.y + m.r.rect!.h / 2,
    }));
    // Alineación: el eje declarado debe ser COMPARTIDO por los centros.
    if (res.alineacion) {
      const valores = centros.map((c) => (res.alineacion === 'y' ? c.cy : c.cx));
      const media = valores.reduce((s, v) => s + v, 0) / valores.length;
      const maxDesvio = Math.max(...valores.map((v) => Math.abs(v - media)));
      if (maxDesvio > res.tolerancia) {
        for (const c of centros) demotarPorGrupo(c.r, 'grupo_desalineado');
      }
    }
    // Orden: los centros EN EL ORDEN DECLARADO deben ser monótonos por el eje
    // del grupo (columna/repetidor → y; fila → x — el eje de la alineación es
    // el COMPARTIDO, así que el eje del ORDEN es el perpendicular).
    if (res.orden) {
      const ejeOrden = res.alineacion === 'y' ? 'x' : res.alineacion === 'x' ? 'y' : 'y';
      const serie = centros.map((c) => (ejeOrden === 'y' ? c.cy : c.cx));
      const violado = res.orden === 'asc'
        ? serie.some((v, i) => i > 0 && v < serie[i - 1] - 1e-9)
        : serie.some((v, i) => i > 0 && v > serie[i - 1] + 1e-9);
      if (violado) {
        for (const c of centros) demotarPorGrupo(c.r, 'grupo_orden_violado');
      }
    }
    // Espaciado uniforme: los huecos consecutivos a lo largo del eje del orden
    // difieren a lo sumo `tolerancia`. Con 2 miembros hay UN hueco: trivial.
    if (res.espaciado === 'uniforme' && centros.length >= 3) {
      const ejeOrden = res.alineacion === 'y' ? 'x' : res.alineacion === 'x' ? 'y' : 'y';
      const serie = centros.map((c) => (ejeOrden === 'y' ? c.cy : c.cx));
      const huecos: number[] = [];
      for (let i = 1; i < serie.length; i++) huecos.push(Math.abs(serie[i] - serie[i - 1]));
      const maxHueco = Math.max(...huecos);
      const minHueco = Math.min(...huecos);
      if (maxHueco - minHueco > res.tolerancia) {
        for (const c of centros) demotarPorGrupo(c.r, 'grupo_espaciado_irregular');
      }
    }
  }
}


export async function evaluarDocumentoUniversal(
  canvases: HTMLCanvasElement[],
  molde: MoldeUniversal,
  nombreArchivo: string,
  onProgreso?: (msg: string) => void,
  /**
   * F3 (telemetría honesta): total de ms de render medidos por el llamador
   * (`renderDocumento()` ya produce `renderMsPorPagina` — antes se descartaban
   * y `tiempos.render_ms` venía hardcodeado en 0). Opcional y backward-compatible.
   */
  renderMs?: number,
  /**
   * FASE 0 (blueprint DLA): modo LIGERO para Tamiz (fotos de cámara en móvil)
   * — sin previews de página ni crops por campo (el resumen en el Documento no los
   * consume y la memoria del dispositivo manda). Default true: el Studio
   * sigue recibiendo TODO (verificación visual con overlay).
   */
  opts?: {
    previews?: boolean;
    /** Plan primera ola (Fase 4): líneas OCR YA calculadas por el router
     *  sobre la MISMA imagen de la página 1 — se reutilizan en vez de lanzar
     *  un segundo Tesseract de página completa (una sola pasada, menos
     *  latencia). Las páginas N>1 siguen haciendo su propio OCR. */
    lineas?: LineaOcr[];
    /** Confianza media del OCR reutilizado (la del proveedor del router). */
    ocrConf?: number;
    /** FASE 5 (arnés geométrico): cajas de layout detectadas por la app
     *  (ONNX opcional). Con señal apagada se omite: el arnés funciona solo
     *  con anclas textuales; `seal` se usa únicamente para separar firmas. */
    cajasLayout?: CajaLayout[];
    /** FASE 5: desactiva el arnés (comportamiento idéntico a FASE 1b). */
    arnes?: boolean;
    /** Dictamen HTR por confianza (null = regla histórica: htr obligatorio
     *  siempre a revisión). Ver `evaluarCampo`. */
    htrConfDictamen?: number | null;
    leerManuscrito?: LectorManuscrito;
    /**
     * RECORTE DE TINTA EN B/W (petición del dueño, 2026-11-30): canvas del
     * filtro de Tamiz (unsharp + sombras + Bradley-Roth + despeckle) por
     * página, en el MISMO orden y con las MISMAS dims de análisis que
     * `canvases`. Los campos de TINTA (firma / presencia / checkbox) y los
     * MANUSCRITOS (`campo.htr`) se recortan y miden SOBRE ÉL; el texto impreso,
     * las anclas y el OCR siguen leyendo `canvases[p]` (el original).
     *
     * OPCIONAL: sin esta clave (o con una página ausente, o con dims
     * distintas) el resultado es IDÉNTICO al actual — `packages/scanner-core`
     * se comparte con Tamiz, que no produce B/W. Se admiten huecos por página
     * (`null`) para no desalinear el índice con `canvases`. Ver `fuenteParaTinta`.
     */
    canvasesBw?: (HTMLCanvasElement | null | undefined)[];
    /** VOTOS DE REFERENCIA del arnés geométrico, POR PÁGINA (mismo orden e
     *  índice que `canvases`): los rótulos que el molde DECLARA, con su centro
     *  medido en el OCR de la hoja de referencia (`paginasRef[].ocrRef`). Los
     *  produce `votosAnclasRef`. SEA DEL HOST SEA DEL JSON, el motor los readmite
     *  por `vocabDeRotulos` antes de ajustar el afín (regla 6): un paquete con
     *  palabras del papel no vota por ninguna de las dos entradas. SE OMITEN en
     *  Tamiz, que lee el paquete del molde. Con ref, la proyección de los
     *  huérfanos deja de extrapolar: votos MEDIDOS repartidos por la hoja. */
    refPaginas?: (VotoReferencia[] | null | undefined)[];
    /**
     * SEÑAL DE RECORTE por página (mismo orden e índice que `canvases`): lo que
     * el host mide con `esquinasDeActa` sobre SU imagen. Con `recortada` el tope
     * de escala del arnés sube a `ARNES_ESCALA_RECORTE` y la proyección queda
     * marcada `arnes_escala_por_recorte`; el recorte es una escala legítima (>1)
     * y sin esta señal era INVISIBLE (el warp normaliza el quad a 0-1). Ausente
     * ⇒ topes históricos idénticos.
     */
    recortes?: (SenalRecortePagina | null | undefined)[];
    /** Apaga el escalón de RÚBRICA por tinta (default ON). `false` ⇒ ninguna
     *  firma se reubica por trazo: comportamiento idéntico al de la ronda #31. */
    rubrica?: boolean;
    /** Apaga el AJUSTE VISUAL DE ENCUADRE (default ON). `false` ⇒ no se calcula `k`,
     *  no se persiste `paginas[].encuadre` y ningún recorte de tinta recibe
     *  `rect_muestra`: la salida es idéntica a la de la ronda #32. Es el control de la
     *  regresión «solo lo visual» — la MISMA imagen con el paso apagado y encendido no
     *  puede mover `rect`, `ratio`, `estado` ni `score`. */
    encuadre?: boolean;
    /** Apaga la MEDICIÓN INFORMATIVA del recuadro completo de las firmas (default ON).
     *  `false` ⇒ no se emiten `ratio_rect` ni `negro_rect` y las claves quedan AUSENTES
     *  en la salida. Es puramente diagnóstica: con el paso encendido o apagado `rect`,
     *  `ratio`, `estado`, `valor`, `banderas`, `crop` y `score` son idénticos — el
     *  veredicto no la mira. */
    medicionBruta?: boolean;
    /**
     * r16 — GUÍA DE RENGLÓN (default `true` desde el gate medido 2026-12-10:
     * banco v1.7.2/v1.4.0 on/off + smoke CDP 2/2 fotos, 0 falsos ok; `false` es
     * el kill-switch): para un
     * campo de texto del grupo que cayó a plantilla (`fuente: 'referencia'`, ancla
     * no encontrada) reubica SOLO la `y` a la banda de renglón impresa más próxima
     * (`guia-renglon.ts: guiaRenglon`, zona del grupo por `zonasDeGrupo`) y relee
     * desde ahí. Se publica como PROCEDENCIA (`recorteDelta` +
     * `recorte_guiado_por_renglon` / `recorte_confirmado_por_renglon`) y NUNCA
     * afirma un `ok`: `ancla_no_encontrada` se queda (regla 7) y el valor sigue
     * sujeto a patrón/confianza/validaciones. Apagado ⇒ salida byte-idéntica al
     * baseline (ninguna zona se construye, `zonaRenglon` llega `undefined`). */
    guiaRenglones?: boolean;
  },
): Promise<ResultadoUniversal> {
  const previews = opts?.previews ?? true;
  const medicionBruta = opts?.medicionBruta !== false;
  const paginas: ResultadoPaginaUniversal[] = [];
  let ocrMs = 0;
  const motorT0 = performance.now();
  const paginasEquivocadas: number[] = [];
  // MÉTRICA DE DIAGNÓSTICO (petición del dueño 2026-11-30): cuántas anclas
  // podían leerse y cuántas se leyeron de verdad. Sin este número el «documento no
  // identificado» y el «el OCR no pasó del título» son el mismo síntoma en el
  // historial. `noIdentificados` guarda los rótulos buscados: es lo que hay que ver
  // para distinguir «no es este documento» de «no se lee».
  const noIdentificados: { pagina: number; buscadas: string[] }[] = [];
  const anclasLectoras = { declaradas: 0, encontradas: 0 };
  const objetivosPorPagina: boolean[] = [];
  const vocabPagina: string[][] = [];

  // Primera pasada por página: OCR + campos.
  const anclasPorPagina: boolean[] = [];
  for (let p = 0; p < canvases.length; p++) {
    const canvas = canvases[p];
    // Recorte de tinta: el B/W de ESTA página si la app lo pasó (las dims
    // iguales las exige `fuenteParaTinta`); null = comportamiento histórico.
    const pageTinta: HTMLCanvasElement | null = opts?.canvasesBw?.[p] ?? null;
    onProgreso?.(`OCR página ${p + 1}/${canvases.length}...`);
    // Fase 4 (plan primera ola): la página 1 reutiliza las líneas del router
    // (misma imagen, mismo PSM de página completa) — un solo OCR de página.
    let ocr: { lines: LineaOcr[]; conf: number | null };
    if (p === 0 && opts?.lineas && opts.lineas.length > 0) {
      ocr = { lines: opts.lineas, conf: opts.ocrConf ?? null };
    } else {
      const tOcr = performance.now();
      ocr = await proveedorOcr().ocrLines(canvas);
      ocrMs += performance.now() - tOcr;
    }

    const camposPagina = molde.campos.filter((c) => c.pagina === p + 1);

    const conAnclas = camposPagina.filter(
      (c) =>
        (c.estrategia === 'ancla_relativa' || c.estrategia === 'ancla_relacional') &&
        c.ancla?.texto,
    );
    // Recuento de rótulos leídos: alimenta `anclasEnPagina` (evidencia de
    // identificación) y el `motivo` de «documento no identificado». El molde SIN
    // anclas declaradas (zona_fija pura) cuenta por el VOCABULARIO de rótulos que el
    // dueño escribió en el editor, no por texto del papel (regla 6).
    const vocab = conAnclas.length ? [] : vocabDeRotulos(molde, p + 1);
    // Rótulos que se buscaron (para el `motivo` de «documento no identificado»:
    // hay que poder decir QUÉ se buscaba, no solo «0 anclas»).
    const buscados = conAnclas.length
      ? [...new Set(conAnclas.map((c) => c.ancla!.texto))]
      : vocab;
    const medir = (lines: LineaOcr[], w: number, h: number): number =>
      conAnclas.length
        ? contarAnclas(lines, conAnclas, w, h, false)
        : contarRotulos(vocab, lines, w, h);
    const objetivo = conAnclas.length || vocab.length;
    const recortePagina: SenalRecortePagina | null = opts?.recortes?.[p] ?? null;
    objetivosPorPagina.push(objetivo > 0);
    vocabPagina.push(buscados);
    anclasLectoras.declaradas += objetivo;
    const hitsPagina = objetivo ? medir(ocr.lines, canvas.width, canvas.height) : 0;
    // Página ≥ 2 que no lee ni un rótulo: casi seguro es OTRA hoja del documento.
    if (objetivo > 0 && hitsPagina === 0 && p >= 1) paginasEquivocadas.push(p + 1);

    // FASE F3a: el vocabulario va a `evaluarCampo` tal cual lo produce el molde
    // (rótulos ESCRITOS por el dueño, regla 6 — nunca texto del papel). Es la cota
    // derecha de las bandas `linea_del_rotulo`; los moldes sin ninguna banda así lo
    // pagan en tiempo de Set y nada más.
    const rotulosPagina = vocabDeRotulos(molde, p + 1);
    // r16 (D3, K3): PRE-PASE por página. Con la guía encendida (`!== false`,
    // default desde el gate 2026-12-10), la zona de renglón de cada grupo se
    // construye UNA vez por página con `zonasDeGrupo` — la MISMA función pura que
    // usan los arneses (una sola verdad en el on/off del gate). `wrapperResolver`
    // es `resolverRectCampo` con el contexto de ESTA página (mismas líneas OCR,
    // mismas dims y mismo vocabulario que el bucle de abajo). `false` ⇒ el mapa ni
    // se construye y cada campo recibe `undefined` (byte-idéntico al baseline r15).
    let zonasRenglon: Map<string, RectNorm> | null = null;
    if (opts?.guiaRenglones !== false) {
      const wrapperResolver = (c: CampoUniversal) => {
        const r = resolverRectCampo(c, ocr.lines, canvas.width, canvas.height, canvas, rotulosPagina);
        return r ? { rect: r.rect, fuente: r.fuente, ancla_encontrada: r.ancla_encontrada } : null;
      };
      zonasRenglon = zonasDeGrupo(camposPagina, wrapperResolver);
    }
    const resultados: ResultadoCampoUniversal[] = [];
    // Una página = una pasada OCR. El mapa `ocr.lines` NO se toca ni se completa
    // después: sin re-OCR de texto impreso, sin fusión de líneas duplicadas.
    for (let i = 0; i < camposPagina.length; i++) {
      const c = camposPagina[i];
      onProgreso?.(`Página ${p + 1}: campo ${i + 1}/${camposPagina.length} — ${c.etiqueta}`);
      const r = await evaluarCampo(c, canvas, ocr.lines, previews,
        molde.herencia, opts?.htrConfDictamen ?? null, pageTinta,
        medicionBruta, rotulosPagina,
        zonasRenglon && c.grupo ? zonasRenglon.get(c.grupo) ?? null : undefined, camposPagina, opts?.leerManuscrito);
      // FASE 1b (plan extracción relacional): el fallback silencioso ya no
      // produce 'ok' en obligatorios (fin del falso positivo de firmas).
      endurecerFallbackNoVerificado(c, r);
      resultados.push(r);
    }
    // FASE 5 (arnés geométrico): con ≥3 anclas textuales resueltas, los
    // campos que cayeron a referencia se re-ubican por PROYECCIÓN (afín desde
    // las anclas fiables) y se releen del mapa OCR global. Revierte
    // parcialmente FASE 1b: un campo 'ok' inferido por arnés ya tiene posición
    // verificada (por geometría, no coordenadas estáticas). Sin anclas
    // suficientes no toca nada (se mantiene el endurecido de 1b).
    let arnesPagina: DiagnosticoArnes | undefined;
    if ((opts?.arnes ?? true) && camposPagina.length) {
      arnesPagina =
        proyectarPorArnes(camposPagina, resultados, ocr.lines, canvas.width, canvas.height, {
          canvas: canvas,
          canvasTinta: pageTinta,
          cajasLayout: opts?.cajasLayout,
          herencia: molde.herencia,
          previews,
          ref: votosDeArnés(molde, p + 1, opts?.refPaginas?.[p]) ?? undefined,
          identificacion:
            (molde.identificacion?.pagina ?? 1) === p + 1 ? molde.identificacion : undefined,
          recorte: recortePagina?.recortada === true,
          medicionBruta,
        }) ?? undefined;
    }
    // ESCALÓN DE TINTA (§3 de la ronda 2026-11-30): corre DESPUÉS del ancla y del
    // arnés y solo sobre las firmas cuya posición sigue siendo plantilla. La
    // escalera aprobada es: ancla → arnés → tinta. Con `documento_no_identificado`
    // (CERO anclas en la página, criterio literal del dueño) no hay banda fiable:
    // el escalón publica candidatos y jamás cierra OK.
    const anclasLeidas = resultados.filter(
      (r) => r.fuente === 'ancla' || r.fuente === 'respaldo',
    ).length;
    // EVIDENCIA DE IDENTIFICACIÓN = rótulos LEÍDOS en la página, no campos que
    // cerraron con `fuente:'ancla'`. `hitsPagina` cuenta el TEXTO del rótulo sin
    // penalizar la posición de plantilla; un molde cuyas etiquetas se leen pero cuyo
    // `rect` declarado no coincide (medición del dueño 2026-11-30, `recibo-a-…-01`:
    // arnés con 39 anclas y `rescatados: 7`, pero CERO campos en `fuente:'ancla'`)
    // NO es un documento ajeno. Usar `anclasLeidas` sola lo marcaba
    // `documento_no_identificado`, bloqueaba el escalón de tinta (`sinAnclas`) y
    // hundía el score a 11.
    const anclasEnPagina = Math.max(anclasLeidas, hitsPagina);
    // «DOCUMENTO NO IDENTIFICADO» (medición del dueño 2026-11-30): ni una sola
    // ancla del molde apareció en la página. NO cambia la geometría de las cajas (la
    // regla «`fuente:'referencia'` no se pinta» sigue viva para el texto): es la
    // SEÑAL que convierte un «score 0» mudo en un diagnóstico legible. Se mide aquí,
    // tras el arnés, que es cuando el recuento de anclas es definitivo.
    const noIdentificado = anclasEnPagina === 0 && objetivosPorPagina[p] === true;
    if ((opts?.rubrica ?? true) && camposPagina.length) {
      // Con arnés activo son su `zona_proyectada` / `rotulo_hermano` los que
      // mandan: el escalón solo entra donde el arnés NO corrigió la posición
      // (`arnes_geometria_insuficiente` o ni siquiera pudo correr por <3 anclas).
      aplicarEscalonTinta(camposPagina, resultados, canvas, pageTinta, {
        herencia: molde.herencia,
        previews,
        sinAnclas: noIdentificado,
        medicionBruta,
      });
      // UBICACIÓN APROXIMADA: la firma que quedó con el rect de PLANTILLA (ni ancla
      // localizada ni trazo medido) se MARCA y se le topa la confianza a 0,6 — el
      // dueño quiere poder distinguir «posición aproximada» de «verificada» sin mirar
      // el fuente. OJO: `fuente` sigue en 'referencia', así que `ubicacionVerificada`
      // NO pinta su caja: la regla de la ronda #31 (la plantilla jamás se dibuja) no
      // se toca, solo se etiqueta la tarjeta.
      marcarAproximadoTinta(camposPagina, resultados);
    }
    // ENCUADRE (plan 2026-11-30, decisión del dueño: «solo lo visual»): cuánto ocupa la
    // hoja el encuadre respecto a la hoja de referencia. NO toca `rect`, ni `ratio`, ni
    // el veredicto — reencuadra el RECORTE que se muestra, porque la franja declarada
    // tiene el tamaño calibrado en OTRA foto y con la hoja más chica (o más grande) dentro
    // del marco corta el trazo o sobra papel.
    const encuadre = opts?.encuadre === false
      ? null
      : escalaDeEncuadre(camposPagina, resultados, arnesPagina);
    aplicarEncuadreVisual(camposPagina, resultados, canvas, pageTinta, previews, encuadre);
    // F1 (variante 1.1): detección de colisión de rects — DOS campos que miran
    // el mismo pedazo de papel es la firma del falso positivo de la auditoría.
    marcarColisiones(resultados);
    // FASE 4 (v3.3.0): grupos con restricciones espaciales — los checks
    // geométricos corren DESPUÉS de resolver (y del dedupe de colisiones);
    // una restricción violada demueve los 'ok' implicados con bandera
    // `grupo_*` (explicable, evidencia geométrica).
    if (molde.grupos?.length) {
      evaluarGrupos(molde.grupos, molde.campos, resultados);
    }
    // REGLA 7 (barrido final): ningún 'ok' sobrevive si su lectura fue inferida.
    endurecerLecturaInferida(resultados);
    anclasPorPagina.push(anclasEnPagina > 0);
    if (noIdentificado) {
      noIdentificados.push({
        pagina: p + 1,
        buscadas: vocabPagina[p] ?? [],
      });
      for (const r of resultados) {
        if (!r.banderas.includes('anclas_de_la_pagina_ausentes')) r.banderas.push('anclas_de_la_pagina_ausentes');
      }
    }
    anclasLectoras.encontradas += anclasEnPagina;
    // §C del plan 2026-12-04: el arnés también descubre el recorte — cuando una caja
    // de tinta proyectada pide más hoja de la que hay en el encuadre. Se UNE a la
    // señal fotométrica (tinta en el filo) porque miden cosas distintas: una hoja
    // completa pero encuadrada justa no mancha el filo, y aun así firma fuera.
    const ladosArn = arnesPagina?.fuera ?? [];
    const recorteEcho: SenalRecortePagina | undefined =
      recortePagina || ladosArn.length
        ? {
            recortada: recortePagina?.recortada === true || ladosArn.length > 0,
            lados: [...new Set([...(recortePagina?.lados ?? []), ...ladosArn])],
          }
        : undefined;
    paginas.push({
      pagina: p + 1,
      ocr_conf: ocr.conf,
      preview: previews ? canvasJpeg(canvas, 900, 0.7) : undefined,
      campos: resultados,
      arnes: arnesPagina,
      documento_no_identificado: noIdentificado || undefined,
      recorte: recorteEcho,
      encuadre: encuadre ?? undefined,
    });
  }

  // Fase 3.3: página N>1 sin ninguna ancla mientras otras páginas sí anclaron
  // → casi seguro es OTRA página del documento (o una foto de la pág. 1).
  if (anclasPorPagina.some((v) => v) && paginasEquivocadas.length) {
    for (const num of paginasEquivocadas) {
      const pg = paginas.find((x) => x.pagina === num);
      if (!pg) continue;
      for (const c of pg.campos) c.banderas.push('posible_pagina_equivocada');
    }
  } else {
    paginasEquivocadas.length = 0;
  }

  // campos de páginas inexistentes
  const faltantes: ResultadoCampoUniversal[] = molde.campos
    .filter((c) => c.pagina > canvases.length)
    .map((c) => ({
      id: c.id,
      etiqueta: c.etiqueta,
      tipo: c.tipo,
      pagina: c.pagina,
      estado: 'no_encontrado' as const,
      valor: null,
      conf: null,
      rect: null,
      crop: null,
      crop_dims: null,
      fuente: null,
      banderas: ['pagina_faltante'],
    }));
  if (faltantes.length) {
    paginas.push({ pagina: -1, ocr_conf: 0, campos: faltantes });
  }

  // ---- validaciones aritméticas (Fase 2.2) ----
  const todos = paginas.flatMap((p) => p.campos);
  const porId = new Map(todos.map((r) => [r.id, r]));
  // v3.4.0 (plan §O fase 3): RESPALDOS declarados por el molde ANTES de las
  // validaciones — cruzan campos (cifra↔letras, IBAN, fecha, DNI/CIF) con
  // transformaciones deterministas; sustituyen solo si el destino falta y
  // corroboran dejando bandera/requiere_revision al discrepar.
  aplicarRespaldos(molde.respaldos, todos);
  const validaciones = evaluarValidaciones(molde, porId);
  // Campos que una validación del molde CERRÓ bien (no solo «no falló»): es la
  // corroboración independiente que exige `endurecerRescateSinCorroborar`.
  const corroborados = new Set<string>();
  for (const v of validaciones) {
    if (v.ok === true) {
      for (const id of v.campos) corroborados.add(id);
      continue;
    }
    // v2.7.0: la regla no aplica a ESTE documento (DNI sin letra, sin IBAN
    // mencionado). Ni fallo ni no-evaluable: no se marca nada.
    if (v.ok === null && v.aplicable === false) continue;
    for (const id of v.campos) {
      const r = porId.get(id);
      if (!r) continue;
      // CORRECCIÓN post-verificación (recibo tachado): `ok: null` significa NO
      // EVALUABLE (contrato: "jamás un veredicto inventado") — un operando
      // ilegible NO impone un veredicto sobre el campo que SÍ se leyó bien.
      // Caso real: fecha_pago "05/12/2026" leído con conf 0.95 quedaba
      // `requiere_revision` porque fecha_emision está bajo un revelado y la
      // validación de rango no pudo evaluarse. Con ok===false (cierre que NO
      // cuadra) la democión se mantiene: esa es la defensa principal.
      if (v.ok === false) {
        if ((v.severidad ?? 'bloqueante') === 'advertencia') {
          // v2.7.0: el molde declara que este control no bloquea (p. ej. CIF
          // sintéticos de un formulario de práctica). Bandera visible, sin
          // democión: el veredicto no se inventa en ninguna dirección.
          if (!r.banderas.includes('validacion_advertencia')) {
            r.banderas.push('validacion_advertencia');
          }
          continue;
        }
        r.banderas.push('validacion_fallida');
        // La defensa principal: una lectura de cierre que no cuadra jamás
        // permanece en "ok" (las "2"≠17 y "9"≠17 de la auditoría mueren aquí).
        if (r.estado === 'ok') r.estado = 'requiere_revision';
      } else {
        r.banderas.push('validacion_no_evaluable');
      }
    }
  }
  // FASE F2d: cierra el círculo del rescate DESPUÉS de las validaciones, que son las
  // que pueden corroborar (y las que ya demuecen un `ok:false`).
  endurecerRescateSinCorroborar(todos, corroborados);

  // ---- métricas (G-2: conceptos separados; G-13: telemetría honesta) ----
  // F2-004 (auditoría): las métricas de lectura usan `metricasDeLectura`
  // (regla 2: lecturaVerificada), no el estado crudo.
  const camposTinta = todos.filter((r) => r.tipo !== 'texto');
  const metricas = metricasDeLectura(todos);
  const pctDiligenciado = camposTinta.length
    ? Math.round((camposTinta.filter((r) => r.valor === true).length / camposTinta.length) * 1000) / 10
    : null;
  const obligatoriosFaltantes = molde.campos
    .filter((c) => c.obligatorio)
    .filter((c) => {
      const r = porId.get(c.id);
      return !r || r.estado !== 'ok';
    })
    .map((c) => c.etiqueta);
  const requiereRevision =
    obligatoriosFaltantes.length > 0 ||
    // v2.7.0: `ok:null` + `aplicable:false` no es un fallo; un `ok:false` de
    // severidad 'advertencia' tampoco bloquea (queda en banderas).
    validaciones.some(validacionBloquea) ||
    todos.some((r) => r.estado === 'requiere_revision') ||
    todos.some((r) => r.banderas.includes('respaldo_obligatorio_ausente')) ||
    paginasEquivocadas.length > 0;

  // G-13: antes `motor_ms = motorMs + (now - t0 - ocrMs - motorMs)` se
  // auto-cancelaba (los términos se restaban entre sí). El trabajo del motor
  // es el total del bucle MENOS el tiempo de OCR ya contado aparte.
  const motorMs = performance.now() - motorT0 - ocrMs;

  // MOTIVO (plan §4): si alguna página no leyó ni una ancla, el resultado tiene que
  // PODER DECIR por qué. Se agregan las páginas, la unión de los rótulos buscados y
  // el recuento anclas declaradas/encontradas — el número que separa «esto no es el
  // documento del molde» de «el OCR no pasó del título». Ausente cuando todo ancló:
  // un resultado sano no gana claves.
  const motivo: MotivoDocumento | undefined = noIdentificados.length
    ? {
        paginas: noIdentificados.map((n) => n.pagina),
        buscadas: [...new Set(noIdentificados.flatMap((n) => n.buscadas))].slice(0, 40),
        anclas_lectoras: { ...anclasLectoras },
      }
    : undefined;

  return {
    archivo: nombreArchivo,
    paginas,
    total: todos.length,
    ok_count: metricas.okCount,
    score: metricas.score,
    pct_diligenciado: pctDiligenciado,
    pct_lectura: metricas.pctLectura,
    obligatorios_faltantes: obligatoriosFaltantes,
    validaciones,
    requiere_revision: requiereRevision,
    motivo,
    tiempos: {
      // F3: el render lo mide el llamador (renderDocumento ya produce
      // renderMsPorPagina) — antes era un 0 fijo que sub-reportaba el costo real.
      render_ms: Math.round(renderMs ?? 0),
      ocr_ms: Math.round(ocrMs),
      motor_ms: Math.round(Math.max(0, motorMs)),
    },
  };
}

/** Recuento de anclas del molde que aparecen en un mapa OCR de página. Devuelve
 * NÚMERO porque `anclasEnPagina` lo suma al de campos resueltos, no porque sea un
 * sí/no.
 *
 * `conRect=false` puntúa solo el TEXTO: la penalización de posición (`1/(1+3d)`,
 * Matiz 1 de Fase 2.6) hundiría un rótulo perfectamente leído cuyo `rect` de
 * plantilla no coincide con esta foto. */
function contarAnclas(
  lines: LineaOcr[],
  campos: CampoUniversal[],
  canvasW: number,
  canvasH: number,
  conRect = true,
): number {
  let hits = 0;
  for (const c of campos) {
    const hit = buscarAncla(
      c.ancla!.texto,
      lines,
      canvasW,
      canvasH,
      conRect ? c.ancla!.rect : undefined,
    );
    if (hit && hit.score >= ANCLA_SCORE_MIN) hits++;
  }
  return hits;
}

/** ¿Pinta de CONTENIDO del papel y no de rótulo del formato? Devuelve el motivo o
 *  `null`. No es una prohibición — la frontera la decide la autoría, y declarar un
 *  dato como ancla siempre pudo votarse (el límite honesto de `votosDeArnés`)— es
 *  el detector que avisa EN EL MOMENTO de guardar, que es cuando se comete el
 *  error. Solo mira cifras y saludos: un nombre suelto («Lucía Torres») no se
 *  distingue de un rótulo titulado («Fecha De Pago») sin falso positivo, y un aviso
 *  que salta en cada guardado deja de leerse. */
export function sospechaDeDatoVariable(texto: string): string | null {
  const t = (texto ?? '').trim();
  if (!t) return null;
  if (/\b[A-Z]{2}\d{4,}/i.test(t)) return 'IBAN';
  if (/\b\d{8,}\b/.test(t)) return 'documento de identidad';
  if (/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/.test(t)) return 'fecha';
  if (/\b\d{1,3}([. ]\d{3})+,\d{2}\b|\b\d+,\d{2}\b/.test(t)) return 'importe';
  if (/\b(D|Dña|Doña|Don|Sra|Sr)\.?\s+[A-ZÁÉÍÓÚÑ]/.test(t)) return 'persona';
  return null;
}

/**
 * VOCABULARIO DE RÓTULOS de una página: lo que el dueño ESCRIBIÓ en el editor al
 * delimitar el campo. Un molde de `zona_fija` pura no declara NINGUNA ancla, y sin
 * vocabulario el recuento de rótulos leídos da 0 siempre: la página se declararía
 * ajena al molde aunque el OCR viera las etiquetas.
 * Fuentes (todas declaradas por el humano, nunca inventadas):
 *  * `campo.ancla.texto` (+ `desambiguadores`, `anclas[]`, `ancla_respaldo`),
 *  * `campo.etiqueta` — casi siempre es el rótulo impreso del campo,
 *  * `molde.identificacion.anclas` con sus `variantes` (grafías del mismo rótulo).
 * Se descartan los de < 3 caracteres: «N.º» lo imprime cualquier papel y no informa.
 */
export function vocabDeRotulos(molde: MoldeUniversal, pagina: number): string[] {
  const salida = new Set<string>();
  const sube = (t?: string | null): void => {
    const s = (t ?? '').trim();
    if (normTxt(s).length >= 3) salida.add(s);
  };
  for (const c of molde.campos) {
    if (c.pagina !== pagina) continue;
    sube(c.ancla?.texto);
    for (const d of c.ancla?.desambiguadores ?? []) sube(d);
    for (const a of c.anclas ?? []) {
      sube(a.texto);
      for (const d of a.desambiguadores ?? []) sube(d);
    }
    sube(c.ancla_respaldo);
    sube(c.etiqueta);
  }
  const id = molde.identificacion;
  if (id?.anclas?.length && (id.pagina ?? 1) === pagina) {
    for (const a of id.anclas) {
      sube(a.texto);
      for (const v of a.variantes ?? []) sube(v);
    }
  }
  return [...salida];
}

/** Cuántos rótulos del vocabulario aparecen en el mapa OCR (solo texto, sin rect:
 *  ver la nota de `conRect=false` en `contarAnclas`). */
function contarRotulos(vocab: string[], lines: LineaOcr[], w: number, h: number): number {
  let hits = 0;
  for (const t of vocab) {
    const hit = buscarAncla(t, lines, w, h);
    if (hit && hit.score >= ANCLA_SCORE_MIN) hits++;
  }
  return hits;
}


/**
 * Fase 2.1 (herramienta): sugiere un umbral de tinta por campo a partir de
 * los ratios MEDIDOS de una corrida (ya se guardan en los resultados).
 * Umbral sugerido = min(ratios con tinta) × 0.7 — por debajo del trazo más
 * fino visto y por encima del ruido de una celda vacía.
 *
 * Devuelve `sugerido: null` (con `motivo`) cuando NO hay evidencia suficiente
 * para calibrar — nunca un umbral por debajo del ruido.
 */
export function sugerirUmbral(
  resultados: ResultadoUniversal,
  campoId: string,
): {
  sugerido: number | null;
  minConTinta: number | null;
  maxSinTinta: number | null;
  /** F4-1: por qué NO se sugiere (solo presente cuando `sugerido` es null). */
  motivo?: 'sin_mediciones' | 'sin_tinta' | 'sin_celdas_vacias' | 'clases_entrelazadas';
} {
  const historial = resultados.paginas
    .flatMap((p) => p.campos)
    .filter((c) => c.id === campoId && typeof c.ratio === 'number')
    .map((c) => c.ratio as number);
  if (!historial.length) return { sugerido: null, minConTinta: null, maxSinTinta: null, motivo: 'sin_mediciones' };
  const conTinta = historial.filter((r) => r > 0.002);
  const sinTinta = historial.filter((r) => r <= 0.002);
  const minConTinta = conTinta.length ? Math.min(...conTinta) : null;
  const maxSinTinta = sinTinta.length ? Math.max(...sinTinta) : null;
  if (minConTinta === null) return { sugerido: null, minConTinta, maxSinTinta, motivo: 'sin_tinta' };
  // F4 (variante 4.1 — conversación de mejora): validación de separación de
  // clases. Una zona VACÍA con ruido de papel/flash midió 0.0139 en la
  // auditoría: el corte fijo 0.002 la clasifica como «trazo fino» y sugeriría
  // un umbral POR DEBAJO del ruido — esa firma vacía pasaría a «firmada» en
  // la próxima corrida. Si el ruido de las vacías no queda claramente por
  // debajo de la mitad del trazo más fino, NO se sugiere nada (null).
  if (maxSinTinta !== null && maxSinTinta >= 0.5 * minConTinta) {
    return { sugerido: null, minConTinta, maxSinTinta, motivo: 'clases_entrelazadas' };
  }
  // F4-1 (informe de verificación §6.1, severidad media — mitigación a):
  // si NINGUNA medición quedó en o bajo el corte 0.002, no hay celda vacía
  // medida: el piso de ruido real (papel/flash) es DESCONOCIDO y la separación
  // no se puede verificar. Es el caso exacto de la auditoría: ratios
  // [0.0139, 0.079, 0.138] — la vacía con flash entra como «con tinta», la
  // guarda 4.1 no dispara (maxSinTinta es null) y antes se sugería 0.0097,
  // el valor peligroso. Sin evidencia de separación no se calibra (null).
  // Matiz residual documentado: una vacía limpia pegada al corte JUNTO a una
  // vacía con flash encima del corte (p. ej. [0.002, 0.0139, 0.079]) aún pasa
  // la guarda relativa — ese caso solo lo resuelve el clustering sobre varias
  // corridas (PLAN Fase 8, variante 4.2), que es la solución de fondo.
  if (maxSinTinta === null) {
    return { sugerido: null, minConTinta, maxSinTinta, motivo: 'sin_celdas_vacias' };
  }
  const sugerido = Math.max(0.0015, Math.round(minConTinta * 0.7 * 10000) / 10000);
  return { sugerido, minConTinta, maxSinTinta };
}

// ---- Fase 8 (PLAN variante 4.2): umbral adaptativo por clustering ----
//
// La guarda F4/F4-1 clasifica las mediciones con el CORTE FIJO 0.002. Eso
// deja el matiz residual documentado: una vacía limpia pegada al corte JUNTO
// a una vacía con flash encima del corte (p. ej. [0.002, 0.0139, 0.079]) pasa
// la guarda relativa de una sola corrida, y el caso «todo por encima de
// 0.002» bloquea la calibración (sin_celdas_vacias) aunque el ruido real del
// papel SÍ haya sido medido en otras corridas.
//
// La solución de fondo (PLAN Fase 8, opción 4.1): acumular los ratios de
// TODAS las corridas del molde y separar las clases con clustering 1D
// (k-means k=2) en vez del corte fijo — el corte sale de los DATOS, no de la
// constante. Con < 3 corridas no hay estructura de clases fiable: se conserva
// el comportamiento anterior (primera corrida que sugiere, mismas guardas).

/**
 * Techo de ruido del corpus de la auditoría: la peor vacía con flash midió
 * 0.0139 y el trazo más fino real 0.045 (docs/historial/2026-11-21-correcciones-post-verificacion.md §2.3 — fuera del índice: git show 8ef337a:docs/historial/…).
 * 0.02 queda 1.4× por encima del ruido y 2.2× por debajo del trazo más fino:
 * sirve para validar que la clase BAJA del clustering es ruido de verdad (su
 * mínimo debe alcanzar valores de papel) y que la clase ALTA es tinta real
 * (su mínimo debe superar el techo). Exportado para que las pruebas usen el
 * MISMO valor que el motor. Si un molde futuro tuviera trazos por debajo de
 * este techo, recalibrar la constante con corpus propio y documentarlo.
 */
export const TECHO_RUIDO = 0.02;

/** Corridas mínimas para que el clustering sea fiable (PLAN Fase 8: ≥3-5). */
export const MIN_CORRIDAS_CLUSTERING = 3;

/** ε del dominio log: evita log(0) de celdas totalmente limpias (ratio 0)
 * sin distorsionar la separación a partir de 0.001. */
const LOG_EPS = 1e-4;

/**
 * k-means 1D DETERMINISTA (k=2) en espacio log10: los ratios abarcan órdenes
 * de magnitud (0.002 vs 0.138) y la distancia relativa es lo que separa las
 * clases. Inicialización en el mínimo y máximo (sin azar: misma entrada →
 * misma salida, requisito de reproducibilidad de la calibración). Devuelve
 * null cuando no hay varianza (todas las mediciones idénticas — no hay
 * estructura de clases que separar).
 */
function kmeans1D(valores: number[]): { bajos: number[]; altos: number[] } | null {
  if (valores.length < 2) return null;
  const logs = valores.map((v) => Math.log10(v + LOG_EPS));
  const min = Math.min(...logs);
  const max = Math.max(...logs);
  if (max - min < 1e-9) return null; // sin varianza: una sola "clase"
  let cBajo = min;
  let cAlto = max;
  let asignacion = new Array<number>(logs.length).fill(0);
  for (let iter = 0; iter < 50; iter++) {
    const nueva = logs.map((l) => (Math.abs(l - cBajo) <= Math.abs(l - cAlto) ? 0 : 1));
    const igual = nueva.every((v, i) => v === asignacion[i]);
    asignacion = nueva;
    const bajos = logs.filter((_, i) => asignacion[i] === 0);
    const altos = logs.filter((_, i) => asignacion[i] === 1);
    if (bajos.length) cBajo = bajos.reduce((a, b) => a + b, 0) / bajos.length;
    if (altos.length) cAlto = altos.reduce((a, b) => a + b, 0) / altos.length;
    if (igual) break;
  }
  const bajos: number[] = [];
  const altos: number[] = [];
  valores.forEach((v, i) => (asignacion[i] === 0 ? bajos : altos).push(v));
  // Sanidad: ambas clases no vacías (k-means k=2 con varianza siempre las
  // produce, pero el desempate por <= en la asignación puede colapsar si los
  // centros coinciden tras una iteración degenerada).
  if (!bajos.length || !altos.length) return null;
  return { bajos, altos };
}

/**
 * Candidato 2 de corte: separa por la BRECHA más grande en espacio log10
 * (máxima razón multiplicativa entre mediciones ordenadas consecutivas).
 * A diferencia del k-means (que minimiza varianza y puede arrastrar un flash
 * a la clase de tinta cuando hay muchas vacías limpias), la brecha máxima
 * parte SIEMPRE en el hueco de datos más ancho. Sometido a las mismas
 * guardas que el k-means: su defecto conocido (tinta bimodal sin vacías)
 * queda atrapado por el pre-gate y la guarda del techo.
 */
function brechaMaximaLog(valores: number[]): { bajos: number[]; altos: number[] } | null {
  if (valores.length < 2) return null;
  const orden = [...valores].sort((a, b) => a - b);
  let idxMejor = -1;
  let gapMejor = 0;
  for (let i = 0; i < orden.length - 1; i++) {
    const gap = Math.log10(orden[i + 1] + LOG_EPS) - Math.log10(orden[i] + LOG_EPS);
    if (gap > gapMejor) {
      gapMejor = gap;
      idxMejor = i;
    }
  }
  if (idxMejor < 0 || gapMejor <= 0) return null; // sin hueco: nada que separar
  const corte = (orden[idxMejor] + orden[idxMejor + 1]) / 2;
  const bajos = valores.filter((v) => v <= corte);
  const altos = valores.filter((v) => v > corte);
  if (!bajos.length || !altos.length) return null;
  return { bajos, altos };
}

/**
 * Fase 8: sugiere umbral acumulando los ratios del campo en TODAS las
 * corridas del molde y separando ruido/tinta por clustering 1D en vez del
 * corte fijo 0.002. Con menos de MIN_CORRIDAS_CLUSTERING corridas con
 * mediciones, conserva el comportamiento exacto de `sugerirUmbral` (primera
 * corrida que sugiere gana; mismas guardas F4/F4-1).
 *
 * Se evalúan DOS candidatos de corte y se acepta el PRIMERO que pase TODAS
 * las guardas de honestidad (si ninguno pasa, no se calibra):
 *   1. k-means k=2 (minimiza varianza intra-clase — el que prescribe el PLAN).
 *      Falla conocido: con vacías limpias + flash, la varianza arrastra el
 *      flash (0.0139) a la clase de tinta → lo detecta la guarda del techo.
 *   2. Brecha máxima en espacio log (máxima razón multiplicativa entre
 *      mediciones consecutivas). Falla conocido: con tinta bimodal sin
 *      vacías, parte entre los dos modos de tinta → lo detecta el pre-gate
 *      y la guarda del techo.
 * Los dos candidatos pasan por LAS MISMAS guardas, así que ninguna salida
 * peligrosa puede colarse: el defecto de cada candidato lo atrapa una guarda
 * distinta y el rechazo total es siempre el camino seguro.
 *
 * Guardas de honestidad (sobre las CLASES, ya no sobre el corte fijo):
 *   0. max(corridas) ≤ TECHO_RUIDO     → 'sin_tinta' (todo a nivel ruido)
 *   0. min(corridas) > TECHO_RUIDO     → 'sin_celdas_vacias' (todo a nivel trazo)
 *   1. clase alta: min(altos) > TECHO_RUIDO    → 'sin_tinta' (sin tinta demostrada)
 *   2. separación: max(bajos) < 0.5 × min(altos) → 'clases_entrelazadas' (guarda F4)
 *   3. defensiva: sugerido > max(bajos)        → 'clases_entrelazadas'
 *
 * El umbral sugerido mantiene el criterio del motor: trazo más fino × 0.7,
 * con piso absoluto 0.0015 (bajo él el OCR ya no discrimina nada fiable).
 */
export function sugerirUmbralClustering(
  corridas: ResultadoUniversal[],
  campoId: string,
): {
  sugerido: number | null;
  minConTinta: number | null;
  maxSinTinta: number | null;
  /** De dónde salió la clasificación de clases para ESTA sugerencia. */
  metodo: 'clustering' | 'corte_fijo';
  /** Cuántas corridas aportaron al menos una medición del campo. */
  corridasConMediciones: number;
  /** Por qué NO se sugiere (solo presente cuando `sugerido` es null). */
  motivo?: 'sin_mediciones' | 'sin_tinta' | 'sin_celdas_vacias' | 'clases_entrelazadas';
} {
  const medicionesPorCorrida = corridas.map((r) =>
    r.paginas
      .flatMap((p) => p.campos)
      .filter((c) => c.id === campoId && typeof c.ratio === 'number')
      .map((c) => c.ratio as number),
  );
  const corridasConMediciones = medicionesPorCorrida.filter((m) => m.length > 0).length;

  if (corridasConMediciones === 0) {
    return { sugerido: null, minConTinta: null, maxSinTinta: null, metodo: 'corte_fijo', corridasConMediciones, motivo: 'sin_mediciones' };
  }

  // Camino de compatibilidad (< 3 corridas): misma semántica que la UI tenía
  // antes de Fase 8 — iterar en el orden dado y quedarse con la PRIMERA
  // corrida que sugiere; si ninguna sugiere, el primer motivo bloqueante.
  if (corridasConMediciones < MIN_CORRIDAS_CLUSTERING) {
    let bloqueo: ReturnType<typeof sugerirUmbral> | null = null;
    for (const mediciones of medicionesPorCorrida) {
      if (!mediciones.length) continue;
      const corridaSintetica = {
        paginas: mediciones.map((r) => ({ pagina: 1, campos: [{ id: campoId, ratio: r }] })),
      } as unknown as ResultadoUniversal;
      const s = sugerirUmbral(corridaSintetica, campoId);
      if (s.sugerido !== null) {
        return { ...s, metodo: 'corte_fijo', corridasConMediciones };
      }
      if (s.motivo && s.motivo !== 'sin_mediciones' && !bloqueo) bloqueo = s;
    }
    return {
      sugerido: null,
      minConTinta: bloqueo?.minConTinta ?? null,
      maxSinTinta: bloqueo?.maxSinTinta ?? null,
      metodo: 'corte_fijo',
      corridasConMediciones,
      motivo: bloqueo?.motivo ?? 'sin_mediciones',
    };
  }

  // Camino Fase 8: pooling de TODAS las mediciones + clustering.
  const pooled = medicionesPorCorrida.flat();
  const maxPooled = Math.max(...pooled);
  const minPooled = Math.min(...pooled);

  // Pre-gates sobre el TECHO de ruido (ya NO sobre el corte fijo 0.002):
  // deciden si los datos siquiera tienen dos clases plausibles.
  if (maxPooled <= TECHO_RUIDO) {
    return { sugerido: null, minConTinta: null, maxSinTinta: maxPooled, metodo: 'clustering', corridasConMediciones, motivo: 'sin_tinta' };
  }
  if (minPooled > TECHO_RUIDO) {
    return { sugerido: null, minConTinta: minPooled, maxSinTinta: null, metodo: 'clustering', corridasConMediciones, motivo: 'sin_celdas_vacias' };
  }

  // Candidato 1 (PLAN): k-means k=2 determinista en log10.
  const clases = kmeans1D(pooled);
  // Candidato 2: brecha máxima log (máxima razón multiplicativa consecutiva).
  const brecha = brechaMaximaLog(pooled);

  const mediaLog = (arr: number[]) => arr.reduce((a, b) => a + Math.log10(b + LOG_EPS), 0) / arr.length;

  type Fallo = { minConTinta: number | null; maxSinTinta: number | null; motivo: 'sin_tinta' | 'clases_entrelazadas' };
  let primerFallo: Fallo | null = null;

  for (const candidato of [clases, brecha]) {
    if (!candidato) continue;
    // Orientación: clase baja = ruido, clase alta = tinta (por media log).
    const { bajos, altos } =
      mediaLog(candidato.bajos) <= mediaLog(candidato.altos) ? candidato : { bajos: candidato.altos, altos: candidato.bajos };
    const minConTinta = Math.min(...altos);
    const maxSinTinta = Math.max(...bajos);

    // Guarda 1: la clase alta debe superar el techo de ruido — si su mínimo
    // vive en territorio de papel/flash, no hay tinta demostrada (el defecto
    // conocido del k-means: la varianza arrastra el flash a la clase alta).
    if (minConTinta <= TECHO_RUIDO) {
      if (!primerFallo) primerFallo = { minConTinta, maxSinTinta, motivo: 'sin_tinta' };
      continue;
    }
    // Guarda 2 (F4 sobre clases reales, no sobre el corte fijo).
    if (maxSinTinta >= 0.5 * minConTinta) {
      if (!primerFallo) primerFallo = { minConTinta, maxSinTinta, motivo: 'clases_entrelazadas' };
      continue;
    }
    const sugerido = Math.max(0.0015, Math.round(minConTinta * 0.7 * 10000) / 10000);
    // Guarda 3 (defensiva): el sugerido SIEMPRE debe quedar por encima del
    // ruido máximo medido.
    if (sugerido <= maxSinTinta) {
      if (!primerFallo) primerFallo = { minConTinta, maxSinTinta, motivo: 'clases_entrelazadas' };
      continue;
    }
    return { sugerido, minConTinta, maxSinTinta, metodo: 'clustering', corridasConMediciones };
  }

  // Ningún candidato pasó las guardas: no se calibra (camino seguro).
  return {
    sugerido: null,
    minConTinta: primerFallo?.minConTinta ?? null,
    maxSinTinta: primerFallo?.maxSinTinta ?? null,
    metodo: 'clustering',
    corridasConMediciones,
    motivo: primerFallo?.motivo ?? 'clases_entrelazadas',
  };
}

export { hexTipo };
