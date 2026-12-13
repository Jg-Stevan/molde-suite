// Tipos de dominio del documento (D8 opción B: contrato mínimo del paquete
// scanner-core). Estos son los tipos que consume la capa UI de Tamiz; la
// implementación del análisis vive en apps/tamiz (bridge) y delega al motor
// universal v3 de Molde Studio.

import type { Quad } from '../core/types';
import type { PoliticaMolde } from '../molde/universal-types';
import type { EvidenciaCampo } from '../molde/evidencia';

export type { Quad, PoliticaMolde };
export type { EvidenciaCampo };

export type EstadoDocumento =
  | "DATOS_FALTANTES"
  | "ENVIADA"
  | "DOCUMENTO_NO_RECONOCIDO";

export type FuenteCaptura = "CAMARA" | "ARCHIVO" | "SIMULACION";

export interface ActaFirma {
  nombre: string;
  estado: "OK" | "TENUE" | "NO_DETECTADO";
}

export interface RechazoActa {
  tipo: "ILEGIBLE" | "INCOMPLETA" | "BAJO" | "TIMEOUT" | (string & {});
  detalle: string | null;
}

export interface MetricasActa {
  sharpness: number;
  brightness: number;
  contrast: number;
}

/** Diagnóstico forense del gate (qué señal condicionó el desenlace). */
export interface DiagnosticoActa {
  gate: {
    completa: boolean;
    ladoEsquina: string | null;
    fondo: boolean;
    votos: { skipPag2: boolean; ok: boolean; densidadPct?: number | null };
  };
  metricas: { sharpnessHi: number; sharpness: number; brightness: number; contrasteEfectivo: number };
  tiempos: Record<string, number>;
  envioRedTipo?: string | null;
  envioDownlinkMbps?: number | null;
}

export interface PaginaActa {
  index: number;
  total: number;
}

/**
 * FASE 0 (blueprint DLA): resumen de la evaluación del MOLDE activo sobre el
 * acta — Tamiz ejecuta `evaluarDocumentoUniversal` tras el gate cuando hay un
 * molde registrado. Resumen LIGERO (sin crops ni previews: la memoria del
 * móvil manda); el detalle por campo queda en el store de la sesión.
 */
export interface ResumenMoldeDocumento {
  moldeNombre: string;
  entregaAutomatica?: { version: string; llaveCampo: string; clienteCampo: string };
  total: number;
  ok: number;
  /** Score 0-100 del motor (campos ok / total). */
  score: number;
  requiereRevision: boolean;
  obligatoriosFaltantes: string[];
  /** Banderas agregadas del motor (sin duplicar): forma_discrepa, umbral_al_borde, … */
  banderas: string[];
  tiempos: { render_ms: number; ocr_ms: number; motor_ms: number };
  /**
   * OCR que ALIMENTÓ la corrida (aditivo 2026-12-07). El puente medía estas
   * cifras y las tiraba: sin ellas el diagnóstico de pantalla no puede decir
   * «leyó N líneas con confianza C». `null/undefined` = corrida anterior o sin
   * medición; nunca se rellena con 0.
   */
  ocrLineas?: number;
  ocrConf?: number | null;
  /** Píxeles de la imagen realmente evaluada (tras el A/B original/binarizada). */
  dimensiones?: [number, number];
  /** Primeras líneas del OCR (muestra para el informe; no el papel entero). */
  ocrMuestra?: string[];
  /**
   * ETAPA B (enrutamiento universal): filas por campo para la VERIFICACIÓN
   * DOCUMENTAL — opcional y aditivo (hosts viejos no lo consumen).
   */
  campos?: ResumenMoldeCampo[];
  /** v2.7.0 — estándares declarados por el molde (`meta.politica`). */
  politica?: PoliticaMolde;
  /**
   * ETAPA B — true cuando este resultado MOLDE es el veredicto del acta
   * (documento NO identificado como documento que la biblioteca reconoció): el
   * score/estado/banner del acta derivan de aquí. false/ausente = evaluación
   * ADITIVA de siempre (el documento manda).
   */
  enrutado?: boolean;
  /**
   * AUTO (2026-11-27): true cuando la BIBLIOTECA identificó este documento por
   * sus anclas — sin depender de que el veredicto del molde haya sustituido al
   * del gate (`enrutado`). Es lo que autoriza a pintar las filas del molde en
   * la VERIFICACIÓN DOCUMENTAL y a nombrar el documento en el banner.
   */
  identificado?: boolean;
  /** Ratio de anclas del prefiltro (0-1) con el que el router ganó el molde. */
  ratioAnclas?: number;
  /**
   * v3.4.0: identificación por anclas EXCLUSIVAS del documento
   * (`molde.identificacion`). `null/undefined` = el molde no la declara y se
   * usó la ruta legacy por ratio de anclas de campo.
   */
  identificacionAnclas?: {
    hits: number;
    minimo: number;
    encontradas: string[];
    faltantes: string[];
  } | null;
  /** Páginas que DECLARA el molde identificado (huella.paginas / máx campo.pagina). */
  paginasDelMolde?: number;
  /**
   * RONDA #37 (visibilidad): la GEOMETRÍA de la página evaluada, que el motor ya
   * calculaba y el puente de Tamiz tiraba en `resumir`. Responde en pantalla, sin
   * consola y sin CDP, las tres preguntas del informe de auditoría: ¿se corrigió
   * la perspectiva? (`origenQuad`; `identidad` = NO se rectificó), ¿cuánto sostiene
   * el arnés? (`arnes`) y ¿cuánto ocupa la hoja? (`encuadre`). Aditivo y opcional:
   * Aditivo y opcional: hosts y fixtures anteriores a la ronda no lo leen.
   */
  geometria?: {
    /** Página a la que corresponde (1-indexada; `undefined` = la evaluada). */
    pagina?: number;
    /** Mismos valores conocidos que `OrigenQuad` de `core/image-processor`, más
     *  cualquier string que emita el bridge: `'identidad' | 'detector' | 'auto' | …`. */
    origenQuad?: "identidad" | "detector" | "auto" | "manual" | (string & {});
    /** Cuánto ocupa la hoja el encuadre respecto a la hoja de referencia. */
    encuadre?: { ex: number; ey: number; anclas: number; origen: "afin" | "ratios" };
    /** Diagnóstico del arnés geométrico de la página (ausente con < umbral de votos). */
    arnes?: {
      anclas: number;
      confProyeccion: number;
      rescatados: number;
      /** Raíz del error medio del modelo sobre sus inliers (fracciones). */
      residuo?: number;
      /** Votos que aportó el texto de la hoja de referencia. */
      votosRef?: number;
      /** Votos que aportaron los rótulos de identificación con `rect` (plan
       *  2026-12-04 §A). */
      votosIden?: number;
      /** Lados del encuadre que se comen una caja de tinta proyectada (§C). */
      fuera?: string[];
    };
    /** Recorte medido por el host sobre esta página (tinta tocando el filo). */
    recorte?: { recortada: boolean; lados?: string[] };
    /** Frase de «documento no identificado»: cuántas anclas se buscaron y cuántas se leyeron. */
    motivo?: {
      paginas: number[];
      buscadas: string[];
      anclas_lectoras: { declaradas: number; encontradas: number };
    };
  };
}

/** Alias retrocompatible (renombre Acta→Documento, inventario P3): el nombre
 *  histórico sigue exportado para consumidores externos. */
export type ResumenMoldeActa = ResumenMoldeDocumento;

/** Fila de un campo del molde para el checklist universal (Etapa B). */
export interface ResumenMoldeCampo {
  id: string;
  etiqueta: string;
  tipo: "texto" | "presencia" | "firma" | "checkbox";
  /**
   * `firma_pendiente` (v3.4.0): firma obligatoria SIN tinta en un formulario
   * válido — advertencia archivable, jamás ausencia/rechazo.
   */
  estado: "ok" | "no_encontrado" | "requiere_revision" | "firma_pendiente";
  /** Texto leído (texto) o booleano de diligenciamiento (presencia/firma/checkbox). */
  valor: string | boolean | null;
  /** Confianza 0-1 (null = el OCR no reportó confianza). */
  conf: number | null;
  /** Rectángulo normalizado resuelto (para el overlay). */
  rect?: { x: number; y: number; w: number; h: number } | null;
  /**
   * Overlay: dónde el OCR encontró el texto del ANCLA (normalizado). null si
   * no hubo hit real (zona_fija / referencia / arnés). Aditivo.
   */
  ancla_rect?: { x: number; y: number; w: number; h: number } | null;
  /** Procedencia del rect resuelto — el overlay la usa para el color del ancla.
   *  `'tinta'` (2026-11-30): la posición la dio el DETECTOR DE RÚBRICA sobre el
   *  B/W de esta foto, no el OCR del rótulo. Sin este valor en la unión, el
   *  puente lo perdía en el cast y Tamiz no podía distinguir «medido» de
   *  «plantilla» (ronda #37). */
  fuente?: "ancla" | "respaldo" | "referencia" | "fija" | "arnes" | "tinta" | null;
  /**
   * El molde declara el campo como MANUSCRITO (`htr: true` en la definición).
   * Aditivo (v1.4.2): la UI lo necesita porque un manuscrito jamás puede
   * quedar `ok` — el color del overlay decide «hay trazo / no hay trazo»,
   * no «leyó bien / leyó mal».
   */
  htr?: boolean;
  /**
   * TINTA medida en la zona (ratio de píxeles oscuros del motor sobre la
   * canónica; el mismo que alimenta `firma_ausente`/`zona_vacia`). Aditivo
   * (v1.5.1): el overlay de manuscritos pinta por ESTO, no por la lectura —
   * una rúbrica con trazo y sin texto legible es «hay trazo» (verde), y un
   * campo en blanco es «no hay trazo» (rojo). `undefined` = zona sin resolver.
   */
  tinta?: boolean;
  /** Banderas del motor para este campo (forense / tooltip del overlay). */
  banderas?: string[];
  /** Presentación (G-7): el valor se resalta en la lista. */
  destacado?: boolean;
  obligatorio?: boolean;
  /**
   * FASE 4 (v3.2.0 — interfaz táctica): grupo de lectura + índice de orden
   * del campo en el documento (derivados del importador Chandra). Opcionales
   * y retrocompatibles: sin ellos el checklist se presenta como siempre.
   */
  grupo?: string;
  orden?: number;
  /**
   * Página del documento a la que pertenece el campo (1-indexada; viene de
   * `campo.pagina` de la definición). Aditivo (fase 3 multipágina): la UI
   * filtra la verificación a la página capturada. `undefined` = molde de
   * una sola página / campo sin declaración.
   */
  pagina?: number;
  /**
   * v3.4.0: procedencia del VALOR de la fila. `lectura` = OCR del campo;
   * `respaldo` = derivado por `molde.respaldos` (cruce cifra↔letras, etc.)
   * y `respaldo_de` lista los campos de los que salió. `operador` = editado a
   * mano en revisión. Aditivo: sin el campo, la fila es lectura por defecto.
   */
  origen?: "lectura" | "respaldo" | "operador";
  respaldo_de?: string[];
  /**
   * RONDA #37 (visibilidad): la MEDICIÓN que hizo el motor, no su colapso
   * booleano. `tinta` sigue siendo lo que pinta el overlay; `ratio` es lo que
   * hay que leer para entender por qué un campo cayó de este lado del umbral.
   * `null`/ausente = zona sin resolver (corrida vieja, o campo de texto).
   */
  ratio?: number | null;
  /** Umbral contra el que se comparó `ratio` (declarado por el molde o heredado). */
  umbral?: number | null;
  /** Densidad del recuadro COMPLETO sin descontar la franja del rótulo (diagnóstico). */
  ratio_rect?: number | null;
  /** Fracción de píxeles <128 del recuadro completo, sin filtros (diagnóstico). */
  negro_rect?: number | null;
  /** Escala X que prueba el pie de la hoja fuera del encuadre (§C, plan 2026-12-04):
   *  viaja para que el rechazo cite el número, no una opinión. */
  recorteEscala?: number;
  /** FASE 2 (plan `stoic-lake-swan`, 2026-12-05): desplazamiento 0-1 de página entre
   *  la caja que el molde declaró y la que puso la IMPRESIÓN del papel (la raya de
   *  firmar o su recuadro). Acompaña a `recorte_guiado_por_regla`/`_por_caja`; por
   *  encima de 0,12 el motor añade `recorte_declarado_incoherente` y el campo no se
   *  certifica. */
  recorteDelta?: number;
  /**
   * Ronda #35 — fracción de píxeles <128 de la BANDA QUE SE MIDIÓ (el rect menos la franja
   * del rótulo). Es la cifra que sostiene la guarda `firma_fuera_de_papel`: si el fondo no es
   * papel, la densidad de «tinta» no afirma rúbrica y el campo no cierra `ok`.
   */
  negro_banda?: number | null;
  /** Rect del recorte QUE SE MUESTRA (ajustado por el encuadre de la hoja). */
  rect_muestra?: { x: number; y: number; w: number; h: number } | null;
  /**
   * RECORTE que el motor muestra (JPEG dataURL), el mismo de la tarjeta de
   * Molde Studio (#74). RONDA #37: `resumir` lo tiraba y el acta jamás tuvo
   * prueba visual — sin esto la pregunta «¿el recorte incluye la palabra
   * «Firma»?» no la respondía la app, sino el motor por CDP. Desde 2026-12-07
   * viaja también en los campos de TEXTO: el diagnóstico de corrida necesita
   * ver qué recortó para explicar un fallo. (El motor ya lo generaba.)
   */
  crop?: string | null;
  /** Dimensiones reales en px del `crop` (nunca hardcodear DPI). */
  crop_dims?: [number, number] | null;
  /** CUÁNTOS clústeres de trazo encontró el detector y no pudo cerrar (no el array). */
  candidatos?: number;
  /** El rect es la PLANTILLA: ni ancla localizada ni trazo medido, con conf topada. */
  aproximada?: boolean;
  /**
   * v3.7.0 (plan de autonomía, fila #110): evidencia AJUSTADA A LA PALABRA,
   * derivada del acta por `evidenciaDeCampo` (`molde/evidencia.ts`) — qué palabra(s)
   * se usaron, su unión, si la lectura vino de la pasada global o de una segunda
   * pasada, y el crop mostrado. Opcional: ausente en corridas anteriores.
   */
  evidencia?: EvidenciaCampo;
}

/**
 * PLAN-AGENTE-LAYOUT F4: resultado del gate estructural (etapa LAYOUT entre
 * CALIDAD y OCR). Tamiz ejecuta `evaluarEstructura` (@jg-stevan/layout-core)
 * sobre las regiones de PP-DocLayout cuando el molde activo declara `layout`;
 * el veredicto viaja ADITIVO en `acta.estructura` (el rechazo temprano usa su
 * contenido: regla obligatoria faltante → RECHAZADA/INCOMPLETA antes del OCR).
 */
export interface EstructuraActa {
  modelo: "s" | "plusL";
  ms: number;
  ok: boolean;
  requiere_revision: boolean;
  obligatorias_faltantes: string[];
  /** Resumen por regla para el overlay y el diagnóstico. */
  reglas: {
    reglaId: string;
    etiqueta: string;
    estado: "ok" | "faltante" | "sobrante" | "baja_confianza";
    motivo?: string;
    /** Cajas normalizadas 0-1 de la página para el overlay. */
    cajas: { x: number; y: number; w: number; h: number }[];
  }[];
}

/** El documento escaneado: foto + calidad + OCR + clasificación + desenlace. */
export interface Documento {
  id: string;
  titulo: string;
  tipo: string;
  pagina: PaginaActa | null;
  candidatos: unknown[];
  firmas: ActaFirma[];
  score: number;
  scoreVisual?: number;
  status: EstadoDocumento;
  rechazo: RechazoActa | null;
  /**
   * F3 (3 estados) — la lectura del OCR fue utilizable. Insumo de la decisión
   * de auto-guardado: sin lectura no se afirma nada y el acta no se envía sola.
   * `undefined` = acta de un host viejo que no lo calculó.
   */
  legible?: boolean;
  /**
   * F3 — el veredicto pide revisión visible aunque haya lectura (campos
   * dudosos, score bajo el umbral admisible o firmas pendientes). Es lo que
   * impide el auto-envío; el estado que la UI muestra sigue siendo `status`.
   */
  requiereRevision?: boolean;
  intento: number;
  maxIntentos: number;
  fuente: FuenteCaptura;
  fotoOriginal?: string;
  fotoProcesada?: string;
  procesadaVacia?: boolean;
  recortada?: boolean;
  recorteLado?: string | null;
  recorteManualSinTinta?: boolean;
  ocrTexto?: string;
  metricas?: MetricasActa;
  motor?: "worker" | "canvas";
  quadDetectado?: Quad;
  rotation?: number | null;
  filtro?: string;
  diagnostico?: DiagnosticoActa | null;
  /** FASE 0 (blueprint DLA): evaluación por molde tras el gate (opcional). */
  evaluacionMolde?: ResumenMoldeDocumento | null;
  /** PLAN-AGENTE-LAYOUT F4: veredicto del gate estructural (opcional —
   *  null/ausente = molde sin layout o modelo no configurado, etapa saltada). */
  estructura?: EstructuraActa | null;
  hashSha256?: string;
  enviadoAutomaticamente?: string | null;
  /**
   * GUARDADO_CRUDO (fase 2): la foto ORIGINAL del acta quedó archivada cruda
   * (IDB «crudas», sin OCR/verificación — «NO VERIFICADA»). Aditivo: hosts
   * viejos lo ignoran; `undefined` = acta normal.
   */
  guardadaCruda?: boolean;
  /**
   * 2026-11-26 (aceptar y guardar automáticamente): la CAPTURA quedó
   * archivada sola en el historial/libro con su veredicto real (incluye
   * RECHAZADA/ADVERTENCIA). Evita re-archivar la misma acta; `undefined` =
   * acta sin archivar.
   */
  capturaArchivada?: boolean;
  /**
   * §5 (plan cierre 2 agentes, 2026-11-26) — VERIFICACIÓN Y ACTUALIZACIÓN
   * DE DATOS: valores CORREGIDOS por el operador desde el panel de
   * verificación (`campoId → valor nuevo`). Aditivo: hosts viejos lo
   * ignoran; el hash de la foto cruda NO cambia (la edición es de DATOS,
   * nunca de imagen); el JSON del acta sí.
   */
  valoresEditados?: Record<string, string | boolean>;
  /**
   * §5 — true cuando al menos un valor fue corregido por el operador
   * (marca EDITADO en historial/fila). `undefined` = acta sin editar.
   */
  corregidoPorOperador?: boolean;
  /**
   * §5 — hora ISO de la ÚLTIMA corrección del operador (display EDITADO).
   */
  editadoEn?: string | null;
  /**
   * §5 — id de la FILA de historial que archivó/envió esta acta
   * (registrarEnvio / archivarCaptura la estampan). La edición del
   * operador ACTUALIZA esa fila en lugar de crear otra (una sola fila,
   * estado EDITADO). `undefined` = acta sin fila propia.
   */
  historialFilaId?: string;
}

/** Fila del historial de envíos. */
export interface HistorialRow {
  id: string;
  titulo: string;
  /**
   * GUARDADO_CRUDO (fase 2 — guardar cruda): la foto ORIGINAL quedó archivada
   * SIN verificación (auto-recorte mal / rechazo persistente) — NO cuenta como
   * envío verificado; la UI la marca «CRUDA · NO VERIFICADA».
   */
  estado:
    | "GUARDADO_LOCAL" // envio.ts:143 — foto archivada verificada, sin envío
    | "REVISION_HUMANA" // envio.ts:386 — la revisión humana guardó la fila
    | "GUARDADO_CRUDO" // envio.ts:367 — foto archivada SIN verificación
    | (string & {});
  hora: string | null;
  nota?: string | null;
  /** v2.7.0 — id del documento durable (store IDB «documentos») que respalda
   *  esta fila; permite releer la imagen/PDF tras recargar. */
  documentoId?: string;
}

/** PLAN-AGENTE-LAYOUT F4: etapa LAYOUT (gate estructural) entre CALIDAD y OCR. */
export type EtapaAnalisis =
  | "DETECTANDO"
  | "RECORTANDO"
  | "REALZANDO"
  | "CALIDAD"
  | "LAYOUT"
  | "OCR";

export interface ProgresoAnalisis {
  etapa: EtapaAnalisis;
  /** 0..1 */
  progreso: number;
}

/**
 * Estado por score (escala 0..10): ≥ 8.5 → ENVIADA, si no DATOS_FALTANTES.
 * `legible=false` (el OCR no devolvió una lectura utilizable) → DOCUMENTO_NO_
 * RECONOCIDO: no se puede afirmar nada sobre un papel que no se leyó.
 *
 * Sin lectura no hay veredicto posible: el estado negativo por contenido se
 * decide ANTES del score, nunca por geometría de captura (regla 3).
 */
export const UMBRAL_ADMISIBLE_SCORE = 8.5;

export function estadoDeScore(score: number, legible: boolean): EstadoDocumento {
  if (!legible) return "DOCUMENTO_NO_RECONOCIDO";
  if (score >= UMBRAL_ADMISIBLE_SCORE) return "ENVIADA";
  return "DATOS_FALTANTES";
}
