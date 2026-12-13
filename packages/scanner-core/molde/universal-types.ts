// Formato universal de molde (v3): sirve para CUALQUIER documento con zonas
// de interés sobre una referencia escaneada. No está acoplado al documento.
//
// Conceptos:
// - Coordenadas normalizadas 0-1 (independientes de la resolución de la foto).
// - Estrategia "zona_fija": el rectángulo es absoluto sobre la página.
// - Estrategia "ancla_relativa": se busca el texto del ancla por OCR (fuzzy) y
//   la zona se posiciona como offset (dx, dy) desde la esquina superior
//   izquierda del ancla encontrado. `ancla.rect` guarda la posición esperada
//   en el escaneo de referencia (para dibujar y para el fallback).
// - Estrategia "ancla_relacional" (v3.2.0 — corrección del dueño #2, «EL MOLDE
//   ES EL MAPA»): el molde declara `zona_busqueda` (EL FARO, OBLIGATORIA) y el
//   motor busca el ancla SOLO dentro de esa zona; la caja final se resuelve
//   RELATIVAMENTE al contexto local (banda adyacente, línea OCR o caja impresa
//   del faro) por direccion + orden + distancia. Cero búsquedas globales: lo
//   que queda fuera del faro NO existe para el campo (el «El abajo firmante
//   acepta…» de un párrafo legal jamás compite).
// - `validaciones` (opcional): igualdades aritméticas de cierre entre campos
//   (p. ej. la suma total == suma de componentes). Si una validación falla,
//   los campos implicados quedan en `requiere_revision` (Fase 2.2 del plan).

import type { CandidatoRubrica } from './rubrica';
import { esNormalizadorValido, type NormalizadorIdentificador } from './normalizadores';

export interface RectNorm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type TipoCampo = 'texto' | 'presencia' | 'firma' | 'checkbox';
/** v3.2.0 agrega `ancla_relacional` (ADITIVO: zona_fija y ancla_relativa
 *  conservan su semántica exacta — retrocompatibilidad de los moldes v3.0/3.1). */
export type EstrategiaCampo = 'zona_fija' | 'ancla_relativa' | 'ancla_relacional';

/**
 * FASE 2 (v3.2.0 — corrección del dueño #2): relación que resuelve la caja
 * final a partir del CONTEXTO LOCAL del ancla, siempre DENTRO de
 * `zona_busqueda`. Nunca sobre la página completa.
 */
export interface RelacionAncla {
  /** Dirección del candidato respecto al ancla encontrada (o de referencia). */
  direccion: 'arriba' | 'abajo' | 'izquierda' | 'derecha';
  /**
   * Qué candidato se resuelve dentro del faro:
   *  - 'zona': la banda adyacente al ancla en la dirección pedida (del borde
   *    del ancla hasta el borde del faro) — el caso calibrado de firmas
   *    («la línea de firma es la banda ARRIBA de la etiqueta») y de valores
   *    «al lado» de la etiqueta. Default recomendado.
   *  - 'linea': una línea OCR del faro en la dirección pedida (valores en la
   *    línea vecina, no en la misma línea del ancla).
   *  - 'caja': un recuadro impreso hueco detectado dentro del faro (cuyo
   *    centro cae en la dirección pedida). Para cajas que CONTIENEN al ancla
   *    usa 'zona' con faro = la caja.
   *  - 'linea_del_rotulo': la MISMA línea OCR donde cayó el rótulo, desde su
   *    borde derecho hasta donde empieza OTRO rótulo declarado del molde (o el
   *    borde de la línea si no hay ninguno). MEDIDO en el papel del dueño
   *    (#47/#48): sobre 40 pares rótulo×hoja, 22 tienen el valor a la derecha
   *    del rótulo y SOLO 1 es otro rótulo; de las 19 líneas inferiores
   *    candidatas a «el valor va debajo», 18 empiezan antes de que termine el
   *    rótulo (son otra columna de la misma fila). Es la única banda que
   *    sobrevive al encuadre: su cota es el texto del papel, no un
   *    `rect.absolute`. Solo admite `direccion: 'derecha'`.
   */
  que: 'linea' | 'caja' | 'zona' | 'linea_del_rotulo';
  /** 'mas_cercano' (default) o 'indice' (el N-ésimo más cercano). */
  orden: 'mas_cercano' | 'indice';
  /** Índice 1-indexado del candidato cuando `orden` = 'indice'. Si excede los
   *  candidatos encontrados NO se toma el último: cae a referencia con
   *  bandera `relacion_sin_candidato` (honesto, no se inventa). */
  indice?: number;
}

/**
 * FASE F2d (v3.5.0 — «aquí el RÓTULO MANDA y el faro solo DESAMBIGUA»): rescate
 * DECLARATIVO del ancla cuando NO cae dentro de `zona_busqueda`.
 *
 * Por qué existe (medido 2026-12-04, `docs/CAMBIOS.md` #44 y #45): dos capturas del
 * MISMO papel no comparten fotograma — el hueco impreso entre «En concepto de» y
 * «Forma de pago» mide 181 px en el escaneo y 660 px en la foto (3,6×), y la deriva
 * normalizada del centro de un rótulo entre ambas llega a ~0,28 en y. Ninguna
 * re-base de coordenadas (marco crudo, caja del OCR, resta del título, escala
 * calibrada con anclas) baja la dispersión del lote por debajo del corte que usa el
 * motor, así que un faro dibujado como COTA ABSOLUTA devuelve 0 campos leídos sobre
 * el escaneo (`ancla_fuera_de_zona` → fallback de referencia). Lo único que sobrevive
 * entre instancias del mismo documento es la RELACIÓN LOCAL: el valor vive en la misma
 * línea que su rótulo o en la contigua.
 *
 * Lo que hace el motor con este flag (y SOLO esto): cuando la ancla no aparece dentro
 * del faro, reintenta en TODA la página con las garantías que ya estaban cerradas —
 * (1) match textual PERFECTO, (2) UNA sola aparición en la página, o DOS pero con una
 * sola en la columna esperada (el desempate existente `ANCLA_COLUMNA_DX_MAX`), (3) los
 * `desambiguadores` declarados presentes alrededor del hit — y, si lo recupera, MUEVE el
 * faro CON EL RÓTULO: la misma forma trasladada a la posición leída y ESCALADA por el
 * bbox del propio rótulo (topada a `RESCATE_ESCALA_MAX`), porque está medido que entre el
 * escaneo y la foto cambia también el tamaño del rótulo (~1,3×), no solo su posición. La
 * banda de lectura sigue saliendo de la geometría local declarada en el molde. Nunca abre
 * una búsqueda global sin flag: sin `rescate_ancla` el comportamiento es exactamente el
 * de v3.4.0 (`ancla_fuera_de_zona` + fallback de referencia).
 *
 * Honestidad (reglas 2, 4 y 7 del criterio): la recuperación se marca SIEMPRE con la
 * bandera `ancla_rescatada_fuera_de_faro` y `ancla_solo_textual` (no hay confirmación
 * geométrica del molde). Con `veredicto: 'revision'` (el default) el campo jamás cierra
 * `ok`: va a `requiere_revision` con su recorte. Con `'ok_si_corroborado'` puede cerrar
 * `ok` SOLO si algo INDEPENDIENTE corrobora que el valor está en su sitio — un `respaldo`
 * del molde que cuadra (`respaldo_corroborado`) o una `validacion` que cierre `ok === true`
 * sobre el campo (barrido `endurecerRescateSinCorroborar`, bandera `rescate_sin_corroborar`).
 * Sin corroboración va a revisión CON la lectura intacta. Medido por qué hace falta: con
 * esta opción puesta, `forma_pago` cerró `ok` a conf 0,96 con «05/12/2026» en el escaneo
 * plano del dueño — era el valor de `fecha_pago`, la banda escalada había caído en la fila
 * de al lado. Y NO BASTA CON LA VALIDACIÓN: probado por el auditor (C9), `fecha_pago` cerró
 * `ok` en papel sintético con la fecha de emisión porque la validación de rango se alimenta
 * de esa misma banda. Si la banda cayó fuera de la línea del rótulo (`
 * `rescate_banda_fuera_de_fila`) la corroboración queda anulada. Los campos de TINTA siguen
 * topados por `ancla_sin_geometria` en ambos casos.
 * Si el rótulo no está en la página no se rescata NADA.
 */
export interface RescateAnclaDeclarado {
  /**
   * Causa legible de la autorización (obligatoria): por qué EN ESTE documento el
   * rótulo manda y el faro solo desambigua. Es requisito de contrato porque un flag
   * que amplía el radio de búsqueda sin causa escrita es exactamente cómo se cuela
   * un falso positivo «porque sí».
   */
  causa: string;
  /**
   * Veredicto que puede producir el rescate. Default `'revision'` (el más estricto:
   * toda recuperación fuera del faro va a revisión humana con su bandera).
   * `'ok_si_corroborado'` autoriza el cierre `ok` SOLO CON corroboración independiente:
   * un `respaldo` declarado que cuadre o una `validacion` que cierre bien sobre el campo.
   * Es la diferencia con el bypass `solo_textual` de `ancla_relativa` (que cierra sin
   * cruce): aquí la banda se movió, así que el nombre obliga y el motor lo comprueba.
   */
  veredicto?: 'revision' | 'ok_si_corroborado';
}

/** Valores legales de `rescate_ancla.veredicto` (guarda de contrato). */
export const VEREDICTOS_RESCATE_ANCLA = ['revision', 'ok_si_corroborado'] as const;

export interface AnclaUniversal {
  /** Texto a buscar por OCR (se normaliza: mayúsculas, sin acentos ni signos). */
  texto: string;
  /** Posición esperada del ancla en el escaneo de referencia (opcional pero recomendada). */
  rect?: RectNorm;
  /**
   * FASE 3 del plan (v3.3.0 — voto): desambiguadores PROPIOS de esta ancla
   * cuando el campo declara `anclas[]` (voto). Cada ancla vota SOLO si SU
   * contexto aparece cerca del hit; sin contexto declarado, la ancla vota
   * por texto + posición esperada. Si la ancla no declara los suyos aplica
   * `campo.desambiguadores` (compartidos). Opcional y retrocompatible.
   */
  desambiguadores?: string[];
  /**
   * FASE 3 del plan (v3.3.0 — voto): offset {x,y} + {w,h} DE ESTA ancla hacia
   * la zona del campo. Las anclas[] pueden vivir en BANDAS DISTINTAS de la
   * página (cabecera + pie): cada una necesita SU geometry para llegar al
   * MISMO rect final (eso es lo que hace que el consenso funcione). Si falta,
   * la ancla usa `campo.zona` (misma geometría que la ancla principal).
   */
  zona?: RectNorm;
}

/** FASE 3 del plan (v3.3.0 — múltiples anclas con voto): umbral de consenso.
 *  Dos votos "coinciden" si sus rects resueltos tienen centros a distancia
 *  normalizada ≤ VOTO_CONSENSO_DIST (o IoU ≥ 0.5). El valor tolera el jitter
 *  del OCR en la línea de la etiqueta (±2% de la página) sin aceptar etiquetas
 *  de otra banda del documento. */
export const VOTO_CONSENSO_DIST = 0.02;
/** FASE 3: límite sanitario de anclas por campo (el editor y el validador
 *  rechazan listas más largas — un campo con más de 6 anclas es un error de
 *  modelado, no una robustez). */
export const MAX_ANCLAS_VOTO = 6;

// ---- v3.4.0 (2026-11-28, plan §O): extracción relacional, identificación
// por anclas exclusivas y respaldos entre campos — TODO aditivo sobre 3.3.0.

/**
 * Cómo se resuelve el VALOR de un campo de texto a partir de las líneas OCR.
 * Sin `extraccion` (default) manda el rect resuelto: comportamiento histórico.
 *  - 'linea_ancla': la línea OCR COMPLETA donde cayó el ancla (el valor puede
 *    ir antes del rótulo, p. ej. «REC-2026-0157  N.º Recibo:»).
 *  - 'resto_linea': desde el final del texto del ancla hacia la derecha en su
 *    MISMA línea (el caso «N.º Recibo: REC-2026-0157»).
 *  - 'siguiente_linea': la línea OCR más cercana DEBAJO del ancla con solape
 *    horizontal (formularios donde el valor vive en la línea siguiente).
 */
export type ModoExtraccion = 'rect' | 'linea_ancla' | 'resto_linea' | 'siguiente_linea';

export interface ExtraccionCampo {
  modo: ModoExtraccion;
  /** 'siguiente_linea': distancia vertical máxima (fracción de página, default
   *  0.08). 'linea_ancla': tolerancia vertical para aceptar la línea como la
   *  del ancla (default 0.02). */
  radio?: number;
}

/** v3.4.0: ancla EXCLUSIVA del documento (frase de la especificación que sólo
 *  este papel imprime). `variantes` son grafías alternativas del mismo rótulo
 *  (p. ej. «N.º Recibo» / «N.9 Recibo» / «No. Recibo»). */
export interface AnclaIdentificacion {
  texto: string;
  variantes?: string[];
  /** Posición del rótulo en la HOJA DE REFERENCIA (coords normalizadas). Con ella,
   *  el rótulo hallado en la imagen aporta un VOTO GEOMÉTRICO al arnés igual que
   *  el ancla de un campo — y sin depender de `paginasRef`, que Tamiz no conserva.
   *  Lo rellena el autor (Studio lo toma del OCR de la referencia); ausente, el
   *  rótulo sigue contando para identificar pero no vota. */
  rect?: RectNorm;
}

/**
 * v3.4.0: identificación por CONTEO de anclas exclusivas (plan §O, fiel a las
 * especificaciones: ≥2 anclas presentes ⇒ el documento es de este molde).
 * Independiente del ratio de anclas de CAMPO: un recibo con una zona de
 * importe ilegible sigue identificándose por su cabecera.
 */
export interface IdentificacionMolde {
  anclas: AnclaIdentificacion[];
  /** Anclas distintas que deben aparecer (default 2 — con 1 cualquier papel
   *  que mencione la frase se identifica). */
  minimo?: number;
  /** Página donde buscar (default 1: el escaneo es de una página). */
  pagina?: number;
}

/** v3.4.0: transformaciones de respaldo entre campos (plan §O). Cada una es
 *  una función PURA y determinista sobre las lecturas ya obtenidas. */
export type TransformacionRespaldo =
  | 'iban'
  | 'importe_letras'
  | 'fecha_mes_anio'
  | 'nro_desde_calle'
  | 'identidad_alterna'
  | 'documento_desde_texto';

/**
 * v3.4.0: cruce de respaldo. `sustituir_si_falta` completa el destino cuando
 * su lectura no fue válida (queda `origen:'respaldo'` + `respaldo_de` — se
 * muestra de dónde salió). `corroborar` NO sustituye: si el destino y el
 * derivado discrepan, el destino cae a `requiere_revision` con bandera
 * `respaldo_discrepa` (jamás se escoge un lado en silencio).
 */
export interface RespaldoMolde {
  id: string;
  /** IDs de campo de donde se deriva (≥1). */
  origen: string[];
  /** ID del campo que recibe el valor derivado. */
  destino: string;
  transformacion: TransformacionRespaldo;
  modo: 'sustituir_si_falta' | 'corroborar';
  /** Si es obligatorio y el respaldo es `sustituir_si_falta`, un destino sin
   *  lectura NI respaldo se reporta como ausente comprobado (no incierto). */
  obligatorio?: boolean;
}

export interface CampoUniversal {
  id: string;
  etiqueta: string;
  /** Página 1-indexada. */
  pagina: number;
  tipo: TipoCampo;
  estrategia: EstrategiaCampo;
  /**
   * zona_fija: rectángulo absoluto {x,y,w,h}.
   * ancla_relativa: {x,y} = offset desde el ancla; {w,h} = tamaño de la zona.
   */
  zona: RectNorm;
  ancla?: AnclaUniversal;
  /** Márgenes de contexto [izquierda, arriba, derecha, abajo] en fracciones
   * del ancho/alto de la zona medida. No aportan tinta ni texto al dictamen. */
  margen_muestra?: [number, number, number, number];
  /** Texto de ancla alternativo si la principal no aparece por OCR. */
  ancla_respaldo?: string;
  /**
   * FASE 3 del plan (v3.3.0 — múltiples anclas con voto, opción 1.1 de la
   * conversación de mejora): anclas ADICIONALES que votan por consenso. El
   * motor resuelve CADA una (texto → fuzzy + desambiguadores propios o
   * compartidos) y acepta el campo solo cuando ≥2 votos coinciden en posición
   * (centros a ≤ VOTO_CONSENSO_DIST o IoU ≥ 0.5); la caja final es la media de
   * los rects del grupo ganador (bandera `ancla_consensuada`). Si TODOS los
   * votos presentes discrepan entre sí, el campo cae a la referencia con
   * bandera `anclas_discrepantes` (requiere_revision — jamás se escoge un
   * lado en silencio). Un único voto se comporta EXACTAMENTE como la ancla
   * única de siempre (retrocompatible). `ancla` sigue siendo la principal:
   * el editor la dibuja y el respaldo global (`ancla_respaldo`) solo se
   * consulta cuando NO hubo NINGÚN voto.
   */
  anclas?: AnclaUniversal[];
  /**
   * Solo para ancla_relativa: si es true, zona.x es ABSOLUTO (0-1 de la página)
   * y solo y se offsetea desde el ancla. Útil para bandas horizontales que
   * ocupan columnas fijas del documento (semántica del documento fila/banda).
   */
  x_absoluto?: boolean;
  /**
   * Umbral de densidad de tinta para presencia/firma/checkbox (0-1).
   * FASE 9 (v3.3.0, §7 — herencia): OPCIONAL — si falta, hereda de
   * `molde.herencia[tipo].umbral`; si tampoco hay herencia, el validador
   * exige declararlo (un campo de tinta sin umbral ni herencia es un molde
   * incompleto — jamás un default silencioso en tinta).
   */
  umbral?: number;
  /**
   * Regex opcional que debe cumplir el texto leído. Se evalúa ANCLADO: el
   * motor lo envuelve con ^(?:...)$ si el patrón no trae sus propios anclajes
   * (G-8: "ZONA: 05" ya no pasa contra \d{2}). Para capturar un subgrupo usa
   * `limpiar_valor`.
   */
  patron?: string;
  /**
   * Regex de extracción opcional (solo tipo texto): si el OCR devuelve basura
   * con etiqueta pegada ("ZONA: 05"), se extrae el primer grupo de captura
   * ("(\d{2})" -> "05") ANTES de validar contra `patron`.
   */
  limpiar_valor?: string;
  /** Whitelist de caracteres para el OCR del recorte (solo tipo texto). Ej: '0123456789'. */
  whitelist?: string;
  /**
   * Campo MANUSCRITO (HTR): Tesseract no es motor de escritura a mano, así que
   * la lectura nunca se considera definitiva — si el campo es obligatorio
   * SIEMPRE queda en revisión humana (opción C de la Fase 2.5: honestidad por
   * encima de invención). En opcionales solo marca la bandera `htr_manual`.
   */
  htr?: boolean;
  /**
   * Presentación (G-7): el valor de este campo se resalta en la lista de
   * Datos Variables. Sustituye a la heurística /total|pagar|valor|…/ de facturas.
   */
  destacado?: boolean;
  /**
   * Opción 1.2 (conversación de mejora — desambiguadores de ancla): textos que
   * deben aparecer por OCR DENTRO de un radio normalizado (~0.3) del ancla
   * encontrada para que el hit sea aceptado. Ejemplo: el ancla "FIRMA JURADO 4"
   * puede declarar ["JURADO 3"] — si el match difuso alto fue en realidad la
   * etiqueta del jurado 2 en otra banda de la página, el contexto exigido no
   * aparece cerca y el hit se rechaza (cae a respaldo/referencia, con bandera
   * `desambiguacion_fallida`). Opcional y backward-compatible.
   */
  desambiguadores?: string[];
  /**
   * Fase A2 (blueprint DLA — diferencial SÍ/NO de la v2 B3 recuperado en v3):
   * ventanas IGUALES sobre el rect resuelto del campo (rects normalizados
   * RELATIVOS al crop). La tinta de la ventana SÍ menos la de la NO decide el
   * lado; las etiquetas impresas ("SÍ"/"NO") aparecen en ambas ventanas y se
   * cancelan entre sí. Opcional y backward-compatible: sin `si_no`, el campo
   * checkbox se comporta exactamente como siempre (ratio >= umbral).
   */
  si_no?: {
    ventana_si: RectNorm;
    ventana_no: RectNorm;
  };
  /**
   * FASE 2 (v3.2.0 — corrección del dueño #2, «EL MOLDE ES EL MAPA»): SOLO
   * para `ancla_relacional`. EL FARO (obligatoria en esa estrategia): zona
   * aproximada 0-1 donde vive el ancla. El motor busca el ancla SOLO dentro
   * del faro (+ margen de tolerancia ~1%) y resuelve la caja relativa dentro
   * de ese contexto pequeño. Sin faro NO hay estrategia: el validador rechaza
   * el molde (no existen búsquedas globales de anclas, por diseño).
   */
  zona_busqueda?: RectNorm;
  /** FASE 2: relación con el contexto local que produce el rect final
   *  (ver RelacionAncla). Requerida en `ancla_relacional` (validada). */
  relacion?: RelacionAncla;
  /**
   * FASE F2d (v3.5.0): rescate DECLARATIVO del ancla cuando cae FUERA del faro
   * (ver RescateAnclaDeclarado). Solo tiene efecto en `ancla_relacional` — el
   * validador lo rechaza en cualquier otra estrategia, porque fuera del faro no
   * hay nada que rescatar: `ancla_relativa` ya busca en toda la página.
   * Opcional y retrocompatible: sin él, el motor no amplía la búsqueda.
   */
  rescate_ancla?: RescateAnclaDeclarado;
  /**
   * FASE 3 (v3.2.0 — endurecimiento de firmas): mínimo de TRAZOS (componentes
   * conexos de tinta, medidos con `metricasFirma` — la misma factorización que
   * ya usaba `clasificarMarcaSobreCrop`) esperados en un campo de tinta
   * (firma/presencia). Si el medidor encuentra MENOS, bandera
   * `trazos_insuficientes` + requiere_revision (jamás un ok silencioso).
   * Opcional; sin él el motor no añade exigencia nueva.
   */
  min_trazos?: number;
  /**
   * FASE 3: el campo declara esperar FIRMA (trazo humano). Con `obligatorio`
   * y cero trazos medidos el motor añade la bandera diagnóstica
   * `firma_ausente` (la zona se resolvió pero no hay rúbrica). Opcional: con
   * `tipo: 'firma'` el motor ya la aplica por defecto.
   */
  firma_esperada?: boolean;
  /**
   * FASE 4 (importador Chandra — interfaz táctica): grupo de lectura del
   * campo (Encabezado → Identificación → Cuerpo económico → Cierre/firmas).
   * Opcional y retrocompatible: moldes sin `grupo` se presentan igual que
   * siempre (lista plana). Solo presentación — cero lógica de negocio.
   */
  grupo?: string;
  /** FASE 4: índice de lectura (1-based) del campo dentro del documento,
   * derivado del orden de bloques de la salida Chandra. Opcional. */
  orden?: number;
  /** v3.4.0 (plan §O): resolución RELACIONAL del valor sobre el OCR global
   *  (ver ExtraccionCampo). Sin él, manda el rect resuelto. */
  extraccion?: ExtraccionCampo;
  /**
   * v3.7.0 (plan de autonomía, fila #110): piso de confianza OCR PROPIO del campo
   * (0-1) para campos `tipo: 'texto'`: por debajo, el campo entra al canal de
   * rescate de palabra clave (`zonasReescalables`, con prioridad si también declara
   * `esIdentificadorDestino`). Default de la casa cuando falta: `CONF_MIN` (0.5) —
   * el mismo piso del veredicto; declararlo más alto (p. ej. 0.70) solo AMPLÍA el
   * rescate, jamás cambia un veredicto por sí solo.
   */
  confianzaOcrMinima?: number;
  /**
   * v3.7.0 (plan de autonomía): el valor de este campo es una LLAVE para confirmar
   * el DESTINO del documento (ticket en la BD de tickets). La BD jamás completa
   * campos: solo confirma a dónde va. Los campos marcados se normalizan según
   * `normalizador` y viajan al adaptador de destino; reciben prioridad en el
   * rescate de palabra clave. Opcional (default false).
   */
  esIdentificadorDestino?: boolean;
  /**
   * v3.7.0 (plan de autonomía): normalización de TRIANGULACIÓN del valor — lo que
   * se consulta a la BD, distinto de la limpieza de lectura (`patron`/`limpiar_valor`,
   * que sigue mandando para lo que muestra el acta). Ver `normalizadores.ts`:
   * 'solo_digitos' exige longitud mínima `LONGITUD_MINIMA_IDENTIFICADOR` (bajo ella,
   * rescate o inválido — jamás consulta); 'alfanumerico_mayus' quita guiones/espacios
   * y sube a mayúsculas. Deriva whitelist para el re-OCR como fallback de
   * `whitelistDePatron`. Opcional (default 'ninguno').
   */
  normalizador?: NormalizadorIdentificador;
  obligatorio: boolean;
  nota?: string;
}

/** Validación de cierre entre campos (Fase 2.2 igualdad; FASE 3 del plan
 * extracción relacional añade `rango`, ADITIVO). */
/**
 * v2.7.0 — POLÍTICA del molde: los estándares que el dueño define para dar un
 * documento por válido. Tamiz la aplica al veredicto y al auto-guardado; el
 * kill-switch global de la app sigue mandando por encima.
 */
export interface PoliticaMolde {
  /** Score mínimo 0..100 (misma escala del motor). Default de Tamiz: 85. */
  scoreMinimo?: number;
  /** false = este molde no se auto-guarda aunque cumpla todo lo demás. */
  autoGuardado?: boolean;
}

export interface ValidacionMolde {
  id: string;
  /**
   * igualdad: sumas entre IDs y números ("a == b + c + 5").
   * rango (FASE 3 — plan extracción relacional): comparación de FECHAS entre
   * dos campos de texto ("fecha_pago >= fecha_emision"). Los valores se
   * parsean en los formatos del contrato español (dd/mm/aaaa, dd-mm-aaaa,
   * «12 de noviembre de 2026», ISO aaaa-mm-dd); un operando sin fecha legible
   * deja la validación "no evaluable" (ok: null) — nunca inventa.
   * iban (v2.7.0): la expresión es el ID del campo que debe contener un IBAN
   * que supere mod-97. Sin mención de cuenta/IBAN → no aplicable.
   * identidad (v2.7.0): la expresión es el ID del campo con DNI/NIE/CIF
   * etiquetados; checksum mod-23 (DNI/NIE) y control CIF. Sin letra de
   * control → no verificable (no aplicable), jamás un veredicto inventado.
   */
  regla: 'igualdad' | 'rango' | 'iban' | 'identidad';
  /**
   * Severidad de un fallo (ok: false). `bloqueante` (por defecto) demueve los
   * campos implicados a revisión; `advertencia` deja bandera
   * `validacion_advertencia` sin demover (checks de datos que la muestra
   * puede no cumplir, p. ej. CIF sintéticos de un formulario de práctica).
   */
  severidad?: 'bloqueante' | 'advertencia';
  /**
   * Igualdad de sumas entre IDs de campos y números, p. ej.:
   *   "suma_total == votos_candidato_1 + votos_candidato_2 + votos_blanco + 1"
   * Parser seguro (IDs + '+' + '==' + números), NO un evaluador JS genérico.
   * Un campo de tinta (presencia/firma/checkbox) cuenta como 1 si hay trazo y
   * 0 si no; un campo de texto se convierte a número (se normalizan espacios
   * y separadores de miles). Si algún operando no se pudo leer, la validación
   * queda "no evaluable" y la corrida requiere revisión.
   */
  expresion: string;
  /** Tolerancia absoluta de la igualdad (por defecto 0). */
  tolerancia?: number;
  descripcion?: string;
}

// ---- FASE 4 del plan (v3.3.0): grupos de campos con restricciones espaciales ----
// §7 de la conversación de mejora: hace IMPOSIBLE por construcción que dos
// campos de una misma columna vertical resuelvan el mismo rect (J1/J3 de la
// auditoría de Frankfurt). Un grupo declara TIPO (semántica de default) y
// restricciones explícitas (override). El motor evalúa los grupos DESPUÉS de
// resolver los campos de cada página: una restricción violada NUNCA se
// calla — los campos implicados que estén 'ok' caen a `requiere_revision` con
// bandera `grupo_*` (explicable, evidencia geométrica).

/** Restricciones espaciales declaradas del grupo. */
export interface RestriccionesGrupo {
  /** Eje que los miembros COMPARTEN: 'y' (fila: centros a la misma altura) o
   *  'x' (columna: centros en la misma vertical). */
  alineacion?: 'x' | 'y';
  /** Orden requerido a lo largo del eje del grupo (columna → eje y;
   *  fila → eje x): los miembros EN EL ORDEN DECLARADO deben ser crecientes
   *  ('asc') o decrecientes ('desc') por centro. */
  orden?: 'asc' | 'desc';
  /** 'uniforme': los huecos entre centros consecutivos a lo largo del eje
   *  difieren a lo sumo `tolerancia`. 'libre' (default): sin exigencia. */
  espaciado?: 'uniforme' | 'libre';
  /** Tolerancia (fracción de la página) para alineación y espaciado. Default 0.02. */
  tolerancia?: number;
}

export interface GrupoMolde {
  id: string;
  /**
   * Semántica del default (restricciones explícitas SIEMPRE ganan):
   *  - 'fila': alineación 'y', espaciado libre.
   *  - 'columna': alineación 'x', espaciado libre.
   *  - 'repetidor' (FASE 9 §7 — tablas/facturas): alineación 'x' +
   *    espaciado 'uniforme' (los miembros son la MISMA celda repetida N
   *    veces; un hueco irregular delata una fila perdida o duplicada).
   *  - 'seccion': SIN restricciones espaciales (solo agrupa para
   *    presentación y auditoría — `campo.grupo` ya cubría presentación).
   */
  tipo: 'fila' | 'columna' | 'repetidor' | 'seccion';
  /** IDs de campo miembros (≥2 para evaluar geometría; con <2 el grupo es
   *  declarativo y el motor no opina). Todos los miembros DEBEN vivir en la
   *  MISMA página (validado en `erroresMolde`). */
  miembros: string[];
  /** Override de las restricciones del default del tipo. */
  restricciones?: RestriccionesGrupo;
  nota?: string;
}

/** Tolerancia default de los grupos (fracción de página — misma escala que
 *  las zonas; ±2% absorbe el jitter del OCR sin aceptar otras bandas). */
export const TOLERANCIA_GRUPO_DEFAULT = 0.02;

// ---- FASE 6 del plan (v3.3.0): "Cartero en cascada" — huella del documento ----
// Identificación BARATA del tipo de documento ANTES del análisis completo
// (1-2 s vs 10-40 s): frases clave siempre presentes en la cabecera + nº de
// páginas esperado. La cascada completa (QR → frases → esqueleto → duda)
// orquesta por app; el motor comparte la MÉTRICA (ver `identificarDocumento`).

export interface HuellaMolde {
  /** 3-5 frases SIEMPRE presentes en la cabecera de la página 1 ("RECIBO DE
   *  PAGO", "N.º Recibo"...). Se normalizan igual que las anclas. */
  frasesClave: string[];
  /** Nº de páginas esperado del documento (opcional). */
  paginas?: number;
  /** Franja de la página 1 donde viven las frases (0-1). Default: banda
   *  superior {x:0, y:0, w:1, h:0.2} — la cabecera vive arriba. */
  franja?: RectNorm;
  /** Frases mínimas para aceptar la identificación (default 2). */
  minFrases?: number;
}

// ---- FASE 9 del plan (v3.3.0): extras del modelo §7 ----

/** Herencia por TIPO de campo (§7): umbral/patrón por defecto que los campos
 *  de ese tipo heredan cuando no los declaran. ADDITIVO: `campo.umbral` pasa
 *  a ser OPCIONAL en el contrato (los moldes existentes lo declaran y ganan
 *  siempre sobre la herencia). `patron` ya era opcional. */
export type HerenciaMolde = Partial<
  Record<TipoCampo, { umbral?: number; patron?: string }>
>;

/** Fase 9 (§7): versión del ESQUEMA del contrato (independiente de la
 *  `version` de calibración del molde). 1 = el esquema vigente. Un número
 *  mayor al actual NO se carga (futuro-proofing honesto — el validador lo
 *  rechaza con mensaje claro en vez de adivinar). */
export const SCHEMA_VERSION_MOLDE = 1;

/** Fase 9 (§7): fixture embebido de "verdad de terreno" para «Probar
 *  Plantilla»: el molde declara lo que DEBE salir de un caso de prueba
 *  conocido y el Studio lo confronta contra la última corrida real. La
 *  imagen es OPCIONAL y por URL/ruta relativa (NUNCA dataURL embebido: un molde
 *  distribuido no carga con el papel dentro). */
export interface FixtureMolde {
  id: string;
  /** Nombre del caso (p. ej. 'limpia', 'sin-firmas', 'campos-faltantes'). */
  nombre: string;
  /** Imagen de prueba (ruta relativa al repo/host del Studio; opcional). */
  imagen?: string;
  /** Valor esperado por campoId ('texto' exacto sin espacios extremos;
   *  boolean para tinta; number acepta el parseo numérico del motor). */
  esperado: Record<string, string | boolean | number>;
  /** Estado esperado por campoId (opcional — p. ej. 'no_encontrado' en un
   *  caso negativo donde el campo NO debe salir). */
  estadosEsperados?: Record<string, string>;
}

// ---- Layout estructural (PLAN-AGENTE-LAYOUT §4.1 — extensión retrocompatible) ----
// Reglas DECLARATIVAS sobre la estructura conocida del documento: zonas donde
// el detector de layout (PP-DocLayout) debe encontrar N bloques de ciertas
// clases. Un molde SIN `layout` se comporta exactamente como siempre (Tamiz
// se salta la etapa); un molde CON `layout` agrega un gate estructural ANTES
// del OCR ("un documento equivocado no debe gastar un OCR completo").
// ADR-0001 (docs/adr/0001-reglas-layout-aditivas.md): `pagina` y las
// restricciones de tamaño (minW/maxW/minH/maxH) son campos ADITIVOS sobre el
// contrato del plan — necesarios para expresar las reglas del documento validadas.

/** Clases canónicas del detector de layout (semántica compartida S/plus-L).
 *  Los alias de otros exportes (p. ej. "Picture", "Table") se NORMALIZAN a
 *  estas clases antes de evaluar reglas — jamás se comparan índices numéricos
 *  (los índices cambian entre exportaciones del ONNX). */
export type ClaseLayout =
  | 'text'
  | 'image'
  | 'table'
  | 'doc_title'
  | 'paragraph_title'
  | 'figure_title'
  | 'number'
  | 'header'
  | 'footer'
  | 'seal'
  | 'formula';

/** Una regla estructural: zona de la página + qué debe haber dentro. */
export interface ReglaLayout {
  id: string;
  etiqueta: string;
  /** Página 1-indexada a la que aplica la regla (default 1). */
  pagina?: number;
  /** Rectángulo normalizado 0-1 sobre la página. */
  zona: RectNorm;
  /** Margen de pertenencia (fracción de W/H que se agranda la zona). Default 0.02. */
  tolerancia?: number;
  /** Clases canónicas aceptadas dentro de la zona. */
  clases: ClaseLayout[];
  /** Score mínimo del pool de detecciones. Default 0.2. */
  minScore?: number;
  /** Restricciones de tamaño de la caja (fracciones 0-1 de la página). */
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  /** Conteo esperado de bloques (defaults: 1 y 1). */
  minimo?: number;
  maximo?: number;
  /** Modo ESTRICTO: con candidatos fuertes sobrantes en la zona (tras NMS
   *  interno, no duplicados) el estado pasa a 'sobrante'. Default false — el
   *  prototipo validado (19/19) IGNORA los sobrantes y toma el top-N por
   *  score (las zonas con títulos contienen ruido extra que no es fallo). */
  estricto?: boolean;
  /** Regla obligatoria: si falta, el gate estructural RECHAZA temprano. */
  obligatorio: boolean;
  /** Enlace opcional con CampoUniversal para el OCR de la zona. */
  campoId?: string;
  /** Parte un contenedor fusionado (títulos en una sola caja, tablas juntas)
   *  por cortes relativos DENTRO del contenedor (fracciones 0-1 del eje y).
   *  N cortes → N+1 partes. */
  dividir?: {
    eje: 'y';
    cortes: number[];
    /** Una etiqueta por parte (opcional). */
    etiquetas?: string[];
    /** Un campo por parte (opcional). */
    campoIds?: string[];
  };
  nota?: string;
}

/** Extensión opcional del molde con reglas estructurales (v3.1.0). */
export interface LayoutMolde {
  version: 1;
  /** Modelo preferido para evaluar el gate ('s' rápido / 'plusL' fino).
   *  La decisión S vs plus-L quedó en la Fase 0 del plan (spike con métricas).
   *  F3-005 (auditoría): campo DECLARATIVO — hoy solo S está cableado en el
   *  worker y el veredicto reporta el modelo REAL usado (`ResultadoEstructura
   *  .modelo`, que el llamador pasa vía `OpcionesEstructura.modelo`); no
   *  cambia lo que corre. */
  modeloPreferido: 's' | 'plusL';
  reglas: ReglaLayout[];
  /** Huella opcional para identificación rápida (clases mínimas esperadas). */
  firma?: { clases: ClaseLayout[]; minCoincidencias: number };
}

/**
 * Configuración de PRESENTACIÓN del resumen «Lo importante» (Studio). Solo
 * afecta a cómo se pinta el resumen de una corrida: no toca valores ni la
 * evaluación. El motor y Tamiz la ignoran.
 */
export interface ConfigResumen {
  /** Rótulo por CLAVE de fila del resumen (id del campo, o `id:dni`). */
  etiquetas?: Record<string, string>;
  /** Ids de campo cuyas filas NO se muestran en el resumen. */
  ocultos?: string[];
  /** Declaración EXPLÍCITA de las filas del resumen, en orden (ids de campo).
   *  Presente ⇒ el resumen muestra SOLO estos campos (y solo en este orden);
   *  ausente ⇒ heurística histórica («lo importante» + «Otros campos»). */
  campos?: string[];
}

/** Voto geométrico de la hoja de referencia: un rótulo IMPRESO de la PLANTILLA con su
 *  centro normalizado (0-1). Estructuralmente idéntico a `VotoReferencia` del motor, que
 *  es quien lo consume. */
export interface VotoGeometriaRef {
  texto: string;
  x: number;
  y: number;
  /** La palabra fue señalada por el autor en el Editor: pesa el doble en el arnés. */
  senalada?: boolean;
}

/** Geometría derivada de UNA hoja de referencia (1-based, como `campo.pagina`). */
export interface GeometriaRefPagina {
  pagina: number;
  votos: VotoGeometriaRef[];
}

/** Tope de votos de referencia por página. Con ~100 palabras por hoja la cifra real
 *  nunca se acerca; un número desbocado es un archivo corrupto, no geometría. */
export const GEOMETRIA_REF_VOTOS_MAX = 400;

/** Votos de `geometriaRef` por índice de página (0-based), listos para
 *  `opts.refPaginas` del motor. Devuelve `undefined` cuando el molde no trae nada
 *  utilizable — así el arnés se comporta EXACTAMENTE como antes de la clave.
 *  El filtrado es por lectura (no por validación): un bloque ilegible no invalida el
 *  molde, simplemente no vota. */
export function votosRefPorPaginaDe(molde: MoldeUniversal): (VotoGeometriaRef[] | undefined)[] | undefined {
  const bloques = molde.geometriaRef;
  if (!Array.isArray(bloques) || bloques.length === 0) return undefined;
  const porPagina: (VotoGeometriaRef[] | undefined)[] = [];
  for (const b of bloques) {
    const pagina = Math.floor(Number(b?.pagina));
    if (!Number.isInteger(pagina) || pagina < 1 || !Array.isArray(b?.votos)) continue;
    const utiles = b.votos.filter(
      (v) =>
        typeof v?.texto === 'string' &&
        v.texto.trim().length > 0 &&
        Number.isFinite(v.x) &&
        Number.isFinite(v.y) &&
        v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1,
    );
    if (utiles.length === 0) continue;
    while (porPagina.length < pagina - 1) porPagina.push(undefined);
    const previos = porPagina[pagina - 1] ?? [];
    porPagina[pagina - 1] = [...previos, ...utiles.slice(0, GEOMETRIA_REF_VOTOS_MAX)];
  }
  return porPagina.some((v) => v && v.length > 0) ? porPagina : undefined;
}

export interface MoldeUniversal {
  tipo: 'universal';
  version: string;
  nombre: string;
  descripcion?: string;
  /** Tipo de documento libre (informativo): 'acta_e14', 'solicitud', 'contrato'... */
  documento?: string;
  idioma?: string;
  /** Imagen de referencia por página (escaneo limpio sobre el que se dibuja el molde).
   *  `ocrRef` apunta al OCR YA calculado de esa imagen (sidecar fuera del repo:
   *  `/api/ocr/<uuid>`), con `imagenHash` (sha256 de la imagen) como sello de
   *  procedencia. Opcionales: sin `ocrRef` el host recalcula el OCR.
   *
   *  `votosRef` (ronda #37 #75; restringido 2026-12-03) son los RÓTULOS DECLARADOS
   *  del molde — `ancla.texto`, `anclas[]`, `etiqueta`, `identificacion.anclas` con
   *  sus `variantes` (o sea `vocabDeRotulos`) — con el centro 0-1 MEDIDO en el OCR
   *  de esa hoja de referencia. Es el puntero local de Studio resuelto y
   *  empaquetado, para que el arnés de Tamiz triangule sin abrir `/api/ocr/…`.
   *
   *  NO son palabras leídas del papel. Un paquete de palabras mete en la geometría
   *  los nombres, importes y fechas de UN documento (regla 6 del criterio: cero
   *  memoria) y además no generaliza — medido sobre el sidecar real: de 103 palabras,
   *  97 no son ningún rótulo declarado. `votosDeArnés` admite únicamente cadenas
   *  declaradas, y lo hace igual con este paquete del JSON que con el que un host
   *  inyecte por `opts.refPaginas`, así que un JSON ajeno o anterior a esta regla no
   *  consigue votar datos: entra menos, nunca nada prohibido. */
  paginasRef?: {
    pagina: number;
    imagen: string;
    imagenHash?: string;
    ocrRef?: string;
    votosRef?: { texto: string; x: number; y: number; senalada?: boolean }[];
  }[];
  campos: CampoUniversal[];
  /** Validaciones aritméticas de cierre entre campos (Fase 2.2). */
  validaciones?: ValidacionMolde[];
  /** FASE 4 del plan (v3.3.0): grupos de campos con restricciones espaciales
   *  (opcional y retrocompatible — sin grupos el motor no cambia nada). */
  grupos?: GrupoMolde[];
  /** FASE 6 del plan (v3.3.0): huella para la identificación en cascada del
   *  documento (frases clave de cabecera + nº de páginas). Opcional. */
  huella?: HuellaMolde;
  /** v3.4.0 (plan §O): anclas EXCLUSIVAS del documento para identificarlo por
   *  CONTEO (≥2 presentes), fieles a la especificación de cada papel. */
  identificacion?: IdentificacionMolde;
  /** v3.4.0 (plan §O): cruces de respaldo entre campos (cifra↔letras,
   *  DNI/CIF, fechas, IBAN↔forma de pago, CALLE↔NRO). Opcional. */
  respaldos?: RespaldoMolde[];
  /** FASE 9 del plan (v3.3.0, §7): herencia por TIPO de campo (umbral/patrón
   *  default que los campos heredan si no los declaran). Opcional. */
  herencia?: HerenciaMolde;
  /**
   * v3.7.0 (plan de autonomía, filas #110–#112): umbrales de TRIANGULACIÓN de
   * destino. El score del adaptador es determinista:
   * `0.75 · llave_primaria + 0.15 · documento_cliente + 0.10 · tipo_documento`.
   * Un candidato confirma destino con `score >= umbralTriangulacion`; con varios,
   * se exige la separación `score1 - score2 >= margenDesempate` o se RETIENE
   * (`destino_ambiguo`) — jamás se escoge en silencio. Opcionales: sin ellos,
   * `UMBRAL_TRIANGULACION_DEFAULT` (0.75) y `MARGEN_DESEMPATE_DEFAULT` (0.05).
   */
  umbralTriangulacion?: number;
  margenDesempate?: number;
  /**
   * v3.7.0 (plan de autonomía): presupuesto PROPIO del canal de rescate de los
   * campos `esIdentificadorDestino` (peor confianza primero), SEPARADO del tope
   * de zonas `MAX_ZONAS_REESCALA`. Opcional — default DOCUMENTADO `3`
   * (`MAX_PALABRAS_CLAVE_DEFAULT` de facto en `zonasReescalables`); sin claves
   * nuevas en el molde el comportamiento es el de v3.6.0.
   */
  maxPalabrasClaveRescate?: number;
  /**
   * v3.7.0 (plan de autonomía): `false` (default) = modo asistido — la triangulación
   * pre-asigna el ticket y espera confirmación de 1 clic; `true` = el documento
   * confirmado se ENVÍA solo (decisión del dueño 2026-12-12; la activación manual
   * por molde es responsabilidad del operador).
   */
  envioAutomatico?: boolean;
  /** FASE 9 del plan (v3.3.0): fixtures de verdad de terreno para «Probar
   *  Plantilla». Opcional. */
  fixtures?: FixtureMolde[];
  /** 2026-12-05 (plan `stoic-lake-swan` F1): la geometría de la hoja de referencia que
   *  Studio YA derivó de su OCR al guardar, reducida a rótulos y números. Es dato de
   *  PLANTILLA (como `identificacion.anclas[].texto`), no de documento: viaja al teléfono
   *  para que el arnés vote interpolando en lugar de extrapolando sobre columnas sin
   *  rótulos. Los punteros locales (`paginasRef.imagen` / `ocrRef`) siguen sin salir de
   *  Studio. Ausente ⇒ comportamiento idéntico al histórico. */
  geometriaRef?: GeometriaRefPagina[];
  /** FASE 9 del plan (v3.3.0): versión del ESQUEMA del contrato. Opcional
   *  (ausente = 1, el esquema vigente). Un número mayor NO carga. */
  schemaVersion?: number;
  /** Reglas estructurales opcionales (v3.1.0 — retrocompatible: sin layout,
   *  el motor y Tamiz se comportan exactamente como en v3.0.0). */
  layout?: LayoutMolde;
  /**
   * Metadatos de PRESENTACIÓN de la tarjeta en la Biblioteca (diseño Stitch).
   * G-1: `precision` fue eliminado — el score mostrado es SIEMPRE el calculado
   * de la última corrida real; `precision_declarada` es solo informativa.
   */
  meta?: {
    precision_declarada?: number;
    docs?: number;
    unidadDocs?: string;
    estado?: 'activo' | 'validando' | 'ninguno';
    /** v2.7.0 — estándares de aceptación del documento por molde. */
    politica?: PoliticaMolde;
    validacion?: string;
    etiquetas?: Partial<Record<TipoCampo, string>>;
    /** Etiqueta del conteo de campos: 'Campos Mapeados', 'Zonas Auditables'... */
    etiquetaCampos?: string;
    /** Orden de aparición en la Biblioteca (menor = primero; diseño Stitch). */
    orden?: number;
    /**
     * v3.4.0 (plan §O fase 4): procedencia de la fila en la biblioteca del
     * dispositivo. `catalogo` = sembrado por la app (se actualiza al subir
     * CATALOGO_VERSION); `operador` = importado/editado por el humano (NUNCA
     * se pisa). Ausente = fila heredada sin marca (se trata como catálogo).
     */
    origen?: 'catalogo' | 'operador';
    /** Configuración del resumen «Lo importante» del Studio (rótulos de fila y
     *  filas ocultas). Solo presentación; el motor la ignora. */
    resumen?: ConfigResumen;
    /** El documento tiene un clasificador ESTRUCTURAL propio fuera del molde
     *  (hoy el gate electoral de Tamiz). Declararlo aquí es lo que hace que su
     *  veredicto mande sobre el del molde: sin la marca, ningún papel cede. */
    electoral?: boolean;
  };
}

/** v3.4.0 (plan §O, 2026-11-28): extracción relacional (`campo.extraccion`),
 *  identificación por anclas exclusivas (`molde.identificacion`) y respaldos
 *  entre campos (`molde.respaldos`) — TODO aditivo sobre 3.3.0; los moldes
 *  v3.0/3.1/3.2/3.3 quedan intactos y SCHEMA_VERSION_MOLDE no cambia. */
/** v3.5.0 (FASE F2d, 2026-12-04): `campo.rescate_ancla` — rescate DECLARATIVO del
 *  ancla cuando cae fuera del faro (ver RescateAnclaDeclarado). Aditivo sobre 3.4.0:
 *  ningún molde publicado lo declara y, cuando falta la clave, el motor corre EXACTO
 *  como antes (`ancla_fuera_de_zona` + fallback de referencia). SCHEMA_VERSION_MOLDE
 *  no cambia: es una clave nueva, no una redefinición de las viejas. */
/** v3.6.0 (ronda #35, 2026-12-04): GUARDA DE FONDO en firmas — el motor niega el `ok`
 *  cuando el negro crudo de la banda medida pasa `PISO_NO_PAPEL` (bandera
 *  `firma_fuera_de_papel` + clave de medición `negro_banda`). NO añade clave declarable al
 *  molde: es una decisión nueva sobre medición que ya existía, así que los moldes v3.0…3.5
 *  corren igual y solo cambian de veredicto los casos que hoy mienten (caja sobre sombra).
 *  SCHEMA_VERSION_MOLDE no cambia. */
/** v3.7.0 (plan de autonomía, 2026-12-12, fila #110): las SIETE claves declarables de
 *  triangulación de destino — `campo.confianzaOcrMinima`, `campo.esIdentificadorDestino`,
 *  `campo.normalizador`, `molde.umbralTriangulacion`, `molde.margenDesempate`,
 *  `molde.maxPalabrasClaveRescate`, `molde.envioAutomatico`. TODO aditivo sobre 3.6.0:
 *  un molde sin las claves nuevas corre EXACTO como en 3.6.0 (sin cuota de rescate extra,
 *  sin triangulación, veredictos intactos); las claves presentes se VALIDAN con rango
 *  (ver `erroresMolde`) y el motor de destino vive fuera del veredicto de campo
 *  (`molde/destino.ts`), así que ningún `ok`/`requiere_revision` existente cambia.
 *  SCHEMA_VERSION_MOLDE no cambia: son claves nuevas, no redefiniciones. */
export const MOLDE_UNIVERSAL_VERSION = '3.7.0';

export function hexTipo(tipo: string): string {
  switch (tipo) {
    case 'texto':
      return '#0ea5e9'; // Manuscrito / texto OCR (detection-text)
    case 'firma':
      return '#8b5cf6'; // Firma y sellos (detection-signature)
    case 'checkbox':
      return '#f59e0b'; // OMR / checkbox
    default:
      return '#10b981'; // Dato variable / presencia
  }
}

// ---- Resultados ----

/**
 * Palabra del OCR usada por un campo (overlay por palabra del verificador,
 * ADITIVO 2026-12-08). El bbox va normalizado 0-1 respecto del canvas
 * procesado — el mismo del `preview` de la página. `rol` distingue las
 * palabras del ancla de las del valor leído.
 */
export interface PalabraResultado {
  texto: string;
  x: number;
  y: number;
  w: number;
  h: number;
  conf: number | null;
  rol: 'ancla' | 'valor';
}

export interface ResultadoCampoUniversal {
  id: string;
  etiqueta: string;
  tipo: TipoCampo;
  pagina: number;
  /**
   * ok: leído y dentro de reglas. no_encontrado: sin lectura válida.
   * requiere_revision: lectura dudosa (umbral al borde, confianza baja en
   * obligatorio, HTR manuscrito o validación aritmética fallida) — el valor
   * se muestra pero un humano debe confirmarlo.
   * firma_pendiente (v3.4.0): firma OBLIGATORIA sin tinta en un formulario
   * por lo demás válido — el papel se entrega para firmar, no es un documento
   * falsificado. Cuenta como advertencia archivable, nunca como ausencia.
   */
  estado: 'ok' | 'no_encontrado' | 'requiere_revision' | 'firma_pendiente';
  /** Texto leído (tipo texto) o booleano de diligenciamiento (presencia/firma/checkbox). */
  valor: string | boolean | null;
  /** Densidad de tinta medida en la zona. */
  ratio?: number | null;
  /** Ronda #34 — señal INFORMATIVA, nunca veredicto. Densidad del recuadro COMPLETO
   *  (`rect`, con el rótulo dentro): la misma cadena de filtros que `ratio` pero sin
   *  descontar la franja del rótulo. Se emite solo en campos de firma y SOLO si hay
   *  un rect medible; apagado con `opts.medicionBruta:false`. `rectTintaEfectivo` no
   *  descuenta nada (sin ancla o sin solape) ⇒ `ratio_rect === ratio`. */
  ratio_rect?: number | null;
  /** Ronda #34 — fracción de píxeles oscuros (<128) del recuadro completo, SIN filtros
   *  ni umbral adaptativo: el «cuánto negro hay aquí» crudo. Corte absoluto ⇒ una foto
   *  oscura lo infla. Diagnóstico, nunca veredicto. */
  negro_rect?: number | null;
  /** Plan 2026-12-04 §C: escala del eje ESTIRADO del afín (X o Y según el lienzo de
   *  cada app) que prueba que el PIE de la hoja está fuera del encuadre cuando la
   *  (`ARNES_ESCALA_CORTE_MIN`). Viaja con el campo para que el rechazo nombre el
   *  número: sin él, «recorte» suena a opinión. */
  recorteEscala?: number;
  /** FASE 2 (plan `stoic-lake-swan`, 2026-12-05): cuánto se movió el centro del
   *  recorte de tinta respecto de la caja que el molde declaró, en unidades de
   *  página (0-1). Viaja con el campo para que el aviso «el papel manda» tenga
   *  número al lado: sin delta, un recorte reubicado es una opinión. Presente
   *  solo con `recorte_guiado_por_regla` / `recorte_guiado_por_caja`; por encima de
   *  `RECORTE_INCOHERENCIA` (0,12) además `recorte_declarado_incoherente` + revisión.
   *  r16 (guía de renglón): la MISMA clave se reutiliza para el |Δy| de la
   *  reubicación de un campo de TEXTO cuando la `y` la fija la banda de renglón
   *  impresa (`recorte_guiado_por_renglon`; ver `guia-renglon.ts`). No hay umbral
   *  de invalidez en ningún consumidor — todos son display/diagnóstico —, así que
   *  no se mezcla semántica con el recorte de tinta. */
  recorteDelta?: number;
  /** r19 (2026-12-10, «varias anclas fijas para intuir dónde va la tinta»): cuántas
   *  anclas del campo coincidieron en la caja. Solo se publica cuando el campo
   *  declara `anclas[]` (voto); con ancla única no hay nada que contar. Es la
   *  confianza de la UBICACIÓN — dónde se recorta —, nunca del veredicto: el
   *  estado lo siguen decidiendo la lectura y la tinta medida. */
  anclasVotos?: number;
  /** r19: dónde leyó el OCR CADA ancla que votó la caja (mismo marco que `rect` y
   *  `ancla_rect`). Display y calibración: es lo que permite al autor ver que la
   *  palabra impresa cayó donde el molde la declaró — y lo que el motor descuenta
   *  de la banda de tinta. Geometría de rótulos FIJOS del formato, no dato del
   *  documento. */
  anclas_rects?: RectNorm[];
  /**
   * Ronda #35 (2026-12-04) — negro CRUDO (<128) de la BANDA QUE SE MIDIÓ, es decir el
   * `rect` ya descontada la franja del rótulo (`rectTintaEfectivo`). A diferencia de
   * `negro_rect`, este SÍ decide: es la señal con la que el motor niega el `ok` de una
   * firma cuyo FONDO no es papel (bandera `firma_fuera_de_papel`, corte
   * `PISO_NO_PAPEL`). Por qué la banda y no el rect: el binarizador umbraliza contra la
   * propia zona, así que media caja de papel + media caja de sombra sale con «trazo»
   * denso; el negro crudo de ESA zona es lo que delata que la densidad es fondo.
   * La clave se emite solo con `medicionBruta` prendida (contrato #34: apagada, las
   * claves de medición están AUSENTES), pero la guarda corre SIEMPRE — apagar el
   * diagnóstico no puede mover un veredicto.
   */
  negro_banda?: number | null;
  /** Confianza 0-1 (null = el OCR no reportó confianza: "sin confianza reportada"). */
  conf: number | null;
  /** Rectángulo resuelto final (normalizado) — para el overlay. */
  rect: RectNorm | null;
  /**
   * Overlay (azul): dónde el OCR encontró el texto del ANCLA (normalizado).
   * null cuando no hubo hit real (zona_fija, referencia, arnés). Aditivo.
   */
  ancla_rect?: RectNorm | null;
  /**
   * Palabras OCR reales del campo (ancla + valor), aditivo 2026-12-08. Ausente
   * cuando la posición no salió de OCR (proyección/arnés) o no es texto: el
   * verificador cae al recuadro clásico.
   */
  palabras?: PalabraResultado[];
  /** Captura JPEG (dataURL) de la zona resuelta. */
  crop?: string | null;
  /** Dimensiones reales en px del crop generado (G-6: nunca hardcodear DPI). */
  crop_dims?: [number, number] | null;
  /**
   * De dónde salió el rect resuelto. `'tinta'` (2026-11-30): el rótulo nunca se
   * leyó y la posición la dio el DETECTOR DE RÚBRICA (`molde/rubrica.ts`) —
   * evidencia directa sobre el trazo, no coordenadas de plantilla. Ver `rect`.
   */
  fuente?: 'ancla' | 'respaldo' | 'referencia' | 'fija' | 'arnes' | 'tinta' | null;
  /** v3.4.0 (plan §O): procedencia del VALOR — 'lectura' (OCR del campo),
   *  'respaldo' (derivado de otro campo) u 'operador' (corrección humana). */
  origen?: 'lectura' | 'respaldo' | 'operador';
  /** v3.4.0: IDs de los campos fuente cuando `origen: 'respaldo'`. */
  respaldo_de?: string[];
  banderas: string[];
  /**
   * Fase A2 (blueprint DLA — port checkbox-extractor): clasificación de la
   * marca por forma/topología (caja impresa hueca + componente interior).
   * SEÑAL, no veredicto: si la forma discrepa del ratio de tinta, el motor
   * marca `forma_discrepa` + requiere_revision. Ausente en campos de texto.
   */
  marca?: {
    estado: 'vacia' | 'marcada' | 'borrosa';
    fillInterior: number | null;
    nInterior: number;
    cajaEncontrada: boolean;
  } | null;
  /**
   * FASE 3 (v3.2.0): métricas de firma (factorización `metricasFirma` de
   * marca.ts — densidad de tinta, Nº de trazos/componentes conexos y
   * extensión relativa del trazo). Presente SOLO en campos de tinta con
   * firma esperada (`tipo: 'firma'` o `firma_esperada: true`). Para la
   * verificación forense y el diagnóstico `firma_ausente`.
   */
  firma?: {
    trazos: number;
    densidad: number;
    extension: number;
    /** v2.7.0 — bbox normalizado de los trazos dentro del crop (null sin trazos). */
    bbox?: { x: number; y: number; w: number; h: number } | null;
  } | null;
  /**
   * CANDIDATOS de rúbrica (detector de tinta, 2026-11-30): clústeres de trazo
   * manuscrito que el motor ENCONTRÓ en la banda de búsqueda del campo pero NO
   * pudo cerrar. Se publican con su posición real para que el operador vea DÓNDE
   * hay tinta aunque el rótulo no apareciera:
   *  * `fuente:'tinta'` + OK ⇒ `candidatos[0]` es el clúster elegido (dentro de banda).
   *  * `rubrica_fuera_de_banda` ⇒ ninguno cae en la banda declarada: se muestra
   *    en ámbar punteado y NUNCA es OK (decisión del dueño 2026-11-30).
   * Ausente = no se buscó rúbrica (canal de anclas sano, o `rubrica:false`).
   */
  candidatos?: CandidatoRubrica[];
  /**
   * UBICACIÓN APROXIMADA (tabla aprobada 2026-11-30, cuarto estado): campo de TINTA
   * cuyo `rect` es la PLANTILLA porque no hubo ancla localizada ni trazo medido. La
   * caja puede pintarse —el hueco lo dibujó el dueño sobre esta referencia— pero
   * punteada y con `conf ≤ 0,6` (techo `CONF_APROXIMADA_MAX` en el motor), nunca
   * como posición verificada. El texto impreso NUNCA lleva este flag: su regla
   * («sin ancla localizada no hay caja», ronda #31) sigue intacta.
   */
  aproximada?: boolean;
  /**
   * Rect del recorte QUE SE MUESTRA (plan 2026-11-30: «la zona del recorte sigue al
   * encuadre de la hoja»). Es `rect` mapeado alrededor del ancla MEDIDA en esta imagen
   * y escalado por `encuadre` — cuando la hoja ocupa menos (o más) del encuadre que la
   * hoja de referencia, la franja declarada cubriría papel de sobra y partiría el
   * trazo. **SOLO VISUAL**: `rect` sigue siendo lo que se midió (`medirTinta`,
   * `umbral`, `min_trazos`, `estado` y el veredicto no lo leen), y ausencia = mismo
   * recorte de siempre. `crop`/`crop_dims` salen de este rect.
   */
  rect_muestra?: RectNorm | null;
}

/**
 * CUÁNTO ocupa la hoja el encuadre de ESTA imagen respecto a la hoja de referencia
 * donde se calibró el molde (plan 2026-11-30). Se mide, no se supone: el OCR devuelve
 * el bbox del rótulo en esta foto y el molde declara el suyo — el cociente es la
 * escala. `origen:'afin'` = las diagonales del afín que ajustó el arnés (robusto por
 * inliers); `'ratios'` = mediana de cocientes por ancla (≥ 3 muestras). `null` cuando
 * hay menos de 3 anclas con referencia, o la escala cae fuera de [0,5, 1,8]: sin señal
 * fiable el recorte se queda exactamente como estaba.
 */
export interface EncuadrePagina {
  ex: number;
  ey: number;
  /** Muestras que la sostienen (anclas con `rect` declarado y medido). */
  anclas: number;
  origen: 'afin' | 'ratios';
}

/** Diagnóstico del arnés geométrico de la página (FASE 5): con cuántas anclas
 *  se ajustó el modelo, qué fracción lo soportó (inliers) y cuántos campos
 *  reubicó. Ausente en corridas anteriores al diagnóstico persistido y en
 *  páginas con < ARNES_ANCLAS_MIN votos. */
export interface DiagnosticoArnes {
  anclas: number;
  confProyeccion: number;
  rescatados: number;
  /** Votos que aportó el texto de la hoja de referencia (ronda 2026-11-30). */
  votosRef?: number;
  /** Votos que aportaron los rótulos de `identificacion` con `rect` (plan
   *  2026-12-04 §A): rótulos que no son campo de ningún dato pero sostienen
   *  geometría. */
  votosIden?: number;
  /** Lados del encuadre que SE COMEN una caja de tinta proyectada (plan
   *  2026-12-04 §C): `superior`/`inferior`/`izquierdo`/`derecho`. Sale del modelo
   *  geométrico, no de la foto — por eso puede nombrar un recorte que el detector
   *  fotométrico no vio (hoja completa pero encuadre justo). */
  fuera?: string[];
  /** Σ peso de los votos y de los inliers: `confProyeccion` es pesoIn/pesoTot. */
  pesoTot?: number;
  pesoIn?: number;
  /** Raíz del error medio del modelo final sobre sus inliers (fracciones). */
  residuo?: number;
  /** Diagonales del afín final = escala real de la hoja en el encuadre
   *  (2026-11-30). Las consume `encuadre` de la página para el recorte visual. */
  escala?: { ex: number; ey: number };
}

/**
 * SEÑAL DE RECORTE que el host mide sobre su propia imagen (`esquinasDeActa` de
 * `core/calidad.ts`): hay tinta cortada tocando el filo del encuadre. Llega al
 * motor porque el recorte es GEOMETRÍA LEGÍTIMA y el arnés no puede saberlo por
 * sí solo — el warp normaliza el bbox del quad a 0-1, así que una hoja cuyo pie
 * se sale comprime todas las `y` sin dejar rastro. Con `recortada` el tope de
 * escala del afín sube (`arnes_escala_por_recorte`); sin ella, los topes
 * históricos no se mueven.
 */
export interface SenalRecortePagina {
  recortada: boolean;
  /** Esquinas/lados cortados (`inf-izq`, `inferior`, …) — informativo. */
  lados?: string[];
}

export interface ResultadoPaginaUniversal {
  pagina: number;
  /** Confianza global del OCR de la página (null = sin confianza reportada). */
  ocr_conf: number | null;
  /** Vista previa JPEG (dataURL) de la página para el overlay de verificación. */
  preview?: string;
  /**
   * Ninguna ancla del molde apareció en esta página ⇒ el papel NO es (o no se
   * reconoce como) el documento del molde. Distingue «no es este documento» de
   * «no se lee»: ver `motivo` del total.
   */
  documento_no_identificado?: boolean;
  /** Recorte medido por el host sobre ESTA página (ver `SenalRecortePagina`). */
  recorte?: SenalRecortePagina;
  campos: ResultadoCampoUniversal[];
  /** Arnés geométrico de esta página (solo si hubo votos suficientes). */
  arnes?: DiagnosticoArnes;
  /** Cuánto ocupa la hoja el encuadre respecto a la referencia (ver `EncuadrePagina`).
   *  Solo alimenta el recorte visual (`rect_muestra`); ausencia = sin señal fiable. */
  encuadre?: EncuadrePagina;
}

/** Detalle del `motivo` de «documento no identificado» (ver `ResultadoUniversal`). */
export interface MotivoDocumento {
  /** Páginas (1-based) donde ni una ancla apareció. */
  paginas: number[];
  /** Rótulos que se buscaron: los que el dueño escribió en el editor. */
  buscadas: string[];
  /** Anclas que el molde declara legibles vs las que se leyeron. Con
   *  `encontradas: 0` y `declaradas > 0` el papel no es el documento del molde. */
  anclas_lectoras: { declaradas: number; encontradas: number };
}

export interface ResultadoValidacion {
  id: string;
  expresion: string;
  /** true = igualdad satisfecha. null = no evaluable (campo sin lectura). */
  ok: boolean | null;
  detalle: string;
  /** Campos implicados en la expresión. */
  campos: string[];
  /**
   * v2.7.0 — false = la regla no se puede aplicar a ESTE documento (valor
   * ausente, DNI sin letra, campo sin mención de IBAN). No cuenta como fallo
   * ni como no-evaluable en `requiere_revision`.
   */
  aplicable?: boolean;
  /** Severidad del fallo declarada por el molde (default 'bloqueante'). */
  severidad?: 'bloqueante' | 'advertencia';
}

export interface ResultadoUniversal {
  archivo: string;
  paginas: ResultadoPaginaUniversal[];
  total: number;
  ok_count: number;
  /**
   * MOTIVO DE LA FALLA DE IDENTIFICACIÓN (2026-11-30): presente SOLO cuando alguna
   * página no leyó NI UNA ancla del molde. Convierte un «score 0» mudo en algo
   * legible y accionable: dice QUÉ rótulos se buscaban, en QUÉ orientaciones y
   * cuántas anclas de las declaradas aparecieron. Con `declaradas > 0` y
   * `encontradas = 0` el papel NO es (o no se reconoce como) el documento del molde;
   * con `ocr_conf` alta y 0 líneas el problema es la foto.
   */
  motivo?: MotivoDocumento;
  /**
   * Score global 0-100 = campos en estado 'ok' / total (G-2: 'requiere_revision'
   * NO cuenta como ok). Conceptos separados: `pct_diligenciado` (campos de
   * tinta con trazo / total de tinta) y `pct_lectura` (campos de texto con
   * valor válido / total de texto). Documentado en docs/FORMATO-MOLDE.md.
   */
  score: number;
  pct_diligenciado: number | null;
  pct_lectura: number | null;
  obligatorios_faltantes: string[];
  validaciones: ResultadoValidacion[];
  requiere_revision: boolean;
  tiempos: {
    render_ms: number;
    ocr_ms: number;
    motor_ms: number;
  };
}

// ---- Validación de estructura (N-4: endurecida) ----

function esRectValido(z: unknown): z is RectNorm {
  if (typeof z !== 'object' || z === null) return false;
  const r = z as Record<string, unknown>;
  return (
    typeof r.x === 'number' && Number.isFinite(r.x) &&
    typeof r.y === 'number' && Number.isFinite(r.y) &&
    typeof r.w === 'number' && Number.isFinite(r.w) &&
    typeof r.h === 'number' && Number.isFinite(r.h)
  );
}

const CLASES_LAYOUT_VALIDAS = new Set<string>([
  'text', 'image', 'table', 'doc_title', 'paragraph_title', 'figure_title',
  'number', 'header', 'footer', 'seal', 'formula',
]);

/** Validación de `relacion` (v3.2.0 — solo estrategia ancla_relacional). */
function esRelacionValida(r: unknown): boolean {
  if (typeof r !== 'object' || r === null) return false;
  const q = r as Record<string, unknown>;
  if (
    q.direccion !== 'arriba' && q.direccion !== 'abajo' &&
    q.direccion !== 'izquierda' && q.direccion !== 'derecha'
  ) {
    return false;
  }
  if (q.que !== 'linea' && q.que !== 'caja' && q.que !== 'zona' && q.que !== 'linea_del_rotulo') return false;
  // `linea_del_rotulo` no admite otra dirección: la banda ES el resto de la línea del
  // rótulo hacia la derecha; lo de arriba o abajo es otra relación ('linea' o 'zona').
  if (q.que === 'linea_del_rotulo' && q.direccion !== 'derecha') return false;
  if (q.orden !== 'mas_cercano' && q.orden !== 'indice') return false;
  if (
    q.orden === 'indice' &&
    (typeof q.indice !== 'number' || !Number.isFinite(q.indice) || q.indice < 1)
  ) {
    return false;
  }
  return true;
}

/** Rect finito y dentro de la página (0-1) — el faro no puede vivir fuera. */
function esRectEnPagina(z: unknown): z is RectNorm {
  if (!esRectValido(z)) return false;
  const r = z as RectNorm;
  return (
    r.w > 0 && r.h > 0 &&
    r.x >= 0 && r.y >= 0 &&
    r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9
  );
}

/** Validación de la extensión opcional `layout` (v3.1.0 — PLAN-AGENTE-LAYOUT
 *  §4.1): zonas finitas en 0-1, cortes crecientes en (0,1), minimo <= maximo,
 *  clases canónicas y `campoId` que exista en molde.campos. Un layout
 *  malformado NO invalida el molde completo: se reporta en `erroresMolde`. */
function erroresLayout(l: unknown, idsCampos: Set<string>): string[] {
  const errores: string[] = [];
  if (typeof l !== 'object' || l === null) {
    errores.push('layout debe ser un objeto');
    return errores;
  }
  const ly = l as Record<string, unknown>;
  if (ly.version !== 1) errores.push('layout.version debe ser 1');
  if (ly.modeloPreferido !== 's' && ly.modeloPreferido !== 'plusL') {
    errores.push('layout.modeloPreferido debe ser "s" o "plusL"');
  }
  if (!Array.isArray(ly.reglas)) {
    errores.push('layout.reglas debe ser un arreglo');
    return errores;
  }
  ly.reglas.forEach((r, i) => {
    const donde = `layout.reglas #${i + 1}${typeof (r as Record<string, unknown>).id === 'string' ? ` (${(r as Record<string, unknown>).id})` : ''}`;
    if (typeof r !== 'object' || r === null) {
      errores.push(`${donde}: debe ser un objeto`);
      return;
    }
    const g = r as Record<string, unknown>;
    if (typeof g.id !== 'string' || !g.id.trim()) errores.push(`${donde}: id requerido`);
    if (typeof g.etiqueta !== 'string' || !g.etiqueta.trim()) errores.push(`${donde}: etiqueta requerida`);
    if (g.pagina !== undefined && (typeof g.pagina !== 'number' || !Number.isInteger(g.pagina) || g.pagina < 1)) {
      errores.push(`${donde}: pagina debe ser entero >= 1`);
    }
    if (!esRectValido(g.zona)) {
      errores.push(`${donde}: zona inválida (x/y/w/h finitos)`);
    } else {
      const z = g.zona as RectNorm;
      const fuera =
        z.x < 0 || z.y < 0 || z.w <= 0 || z.h <= 0 ||
        z.x + z.w > 1 + 1e-9 || z.y + z.h > 1 + 1e-9;
      if (fuera) errores.push(`${donde}: zona fuera de la página (0-1)`);
    }
    if (
      !Array.isArray(g.clases) || g.clases.length === 0 ||
      !g.clases.every((c) => typeof c === 'string' && CLASES_LAYOUT_VALIDAS.has(c))
    ) {
      errores.push(`${donde}: clases debe incluir clases canónicas válidas`);
    }
    if (
      g.minScore !== undefined &&
      (typeof g.minScore !== 'number' || !Number.isFinite(g.minScore) || g.minScore < 0 || g.minScore > 1)
    ) {
      errores.push(`${donde}: minScore debe ser número en [0,1]`);
    }
    for (const k of ['minW', 'maxW', 'minH', 'maxH'] as const) {
      const v = g[k];
      if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1)) {
        errores.push(`${donde}: ${k} debe ser número en [0,1]`);
      }
    }
    const minimo = typeof g.minimo === 'number' ? g.minimo : 1;
    const maximo = typeof g.maximo === 'number' ? g.maximo : 1;
    if (minimo < 0 || maximo < 0 || minimo > maximo) {
      errores.push(`${donde}: minimo <= maximo requerido (${minimo} vs ${maximo})`);
    }
    if (g.obligatorio !== undefined && typeof g.obligatorio !== 'boolean') {
      errores.push(`${donde}: obligatorio debe ser booleano`);
    }
    if (g.estricto !== undefined && typeof g.estricto !== 'boolean') {
      errores.push(`${donde}: estricto debe ser booleano`);
    }
    if (g.campoId !== undefined && (typeof g.campoId !== 'string' || !idsCampos.has(g.campoId))) {
      errores.push(`${donde}: campoId "${String(g.campoId)}" no existe en molde.campos`);
    }
    if (g.dividir !== undefined) {
      const d = g.dividir as Record<string, unknown>;
      if (typeof d !== 'object' || d === null || d.eje !== 'y') {
        errores.push(`${donde}: dividir.eje debe ser "y"`);
      } else {
        const cortes = d.cortes;
        if (
          !Array.isArray(cortes) || cortes.length === 0 ||
          !cortes.every((c) => typeof c === 'number' && Number.isFinite(c) && c > 0 && c < 1)
        ) {
          errores.push(`${donde}: dividir.cortes debe ser cortes finitos en (0,1)`);
        } else {
          for (let k = 1; k < cortes.length; k++) {
            if (cortes[k] <= cortes[k - 1]) {
              errores.push(`${donde}: dividir.cortes debe ser creciente`);
              break;
            }
          }
          const partes = cortes.length + 1;
          for (const k of ['etiquetas', 'campoIds'] as const) {
            const v = d[k];
            if (v !== undefined && (!Array.isArray(v) || v.length !== partes)) {
              errores.push(`${donde}: dividir.${k} debe tener ${partes} elementos (una por parte)`);
            }
          }
          if (Array.isArray(d.campoIds)) {
            for (const cid of d.campoIds) {
              if (typeof cid === 'string' && cid && !idsCampos.has(cid)) {
                errores.push(`${donde}: dividir.campoIds "${cid}" no existe en molde.campos`);
              }
            }
          }
        }
      }
    }
  });
  const firma = ly.firma;
  if (firma !== undefined) {
    const f = firma as Record<string, unknown>;
    if (
      typeof f !== 'object' || f === null ||
      !Array.isArray(f.clases) || !f.clases.every((c) => typeof c === 'string' && CLASES_LAYOUT_VALIDAS.has(c)) ||
      typeof f.minCoincidencias !== 'number' || !Number.isFinite(f.minCoincidencias) || f.minCoincidencias < 1
    ) {
      errores.push('layout.firma inválida (clases canónicas + minCoincidencias >= 1)');
    }
  }
  return errores;
}

/**
 * Validación de estructura de un molde universal. Endurecida (N-4): además de
 * la forma, valida por campo que `zona` sea un rect finito, `umbral` un número
 * finito en [0,1], `pagina >= 1` y — en estrategia `ancla_relativa` — que
 * `ancla.texto` no esté vacío. Un molde malformado se rechaza aquí (API 400 /
 * editor) en vez de tumbar la corrida con IndexSizeError en runtime.
 */
function margenValido(m: unknown): boolean {
  return m === undefined || (Array.isArray(m) && m.length === 4 &&
    m.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1));
}

export function esMoldeUniversal(obj: unknown): obj is MoldeUniversal {
  if (typeof obj !== 'object' || obj === null) return false;
  const m = obj as Record<string, unknown>;
  if (m.tipo !== 'universal') return false;
  if (typeof m.nombre !== 'string' || !Array.isArray(m.campos)) return false;
  // FASE 9: schemaVersion (opcional) — presente y mayor al esquema vigente NO
  // se carga (futuro-proofing honesto).
  if (m.schemaVersion !== undefined) {
    if (typeof m.schemaVersion !== 'number' || !Number.isInteger(m.schemaVersion) || m.schemaVersion < 1) return false;
    if (m.schemaVersion > SCHEMA_VERSION_MOLDE) return false;
  }
  if (m.grupos !== undefined && erroresGrupos(m.grupos, m.campos).length > 0) return false;
  if (m.herencia !== undefined && erroresHerencia(m.herencia).length > 0) return false;
  if (m.huella !== undefined && erroresHuella(m.huella).length > 0) return false;
  if (m.fixtures !== undefined && erroresFixtures(m.fixtures, idsCamposDe(m.campos)).length > 0) return false;
  if (m.layout !== undefined && erroresLayout(m.layout, idsCamposDe(m.campos)).length > 0) return false;
  if (m.identificacion !== undefined && erroresIdentificacion(m.identificacion).length > 0) return false;
  if (m.respaldos !== undefined && erroresRespaldos(m.respaldos, idsCamposDe(m.campos)).length > 0) return false;
  // v3.7.0 (plan de autonomía): umbrales de triangulación con rango — los mismos
  // cortes que `erroresMolde` explica abajo, aquí en forma booleana.
  if (
    m.umbralTriangulacion !== undefined &&
    (typeof m.umbralTriangulacion !== 'number' || !Number.isFinite(m.umbralTriangulacion) || m.umbralTriangulacion <= 0 || m.umbralTriangulacion > 1)
  ) {
    return false;
  }
  if (
    m.margenDesempate !== undefined &&
    (typeof m.margenDesempate !== 'number' || !Number.isFinite(m.margenDesempate) || m.margenDesempate < 0)
  ) {
    return false;
  }
  if (
    m.maxPalabrasClaveRescate !== undefined &&
    (typeof m.maxPalabrasClaveRescate !== 'number' || !Number.isInteger(m.maxPalabrasClaveRescate) || m.maxPalabrasClaveRescate < 0)
  ) {
    return false;
  }
  if (m.envioAutomatico !== undefined && typeof m.envioAutomatico !== 'boolean') return false;
  return m.campos.every((c) => {
    const f = c as Record<string, unknown>;
    if (
      typeof f.id !== 'string' ||
      typeof f.etiqueta !== 'string' ||
      typeof f.pagina !== 'number' ||
      !Number.isInteger(f.pagina) ||
      f.pagina < 1 ||
      typeof f.tipo !== 'string' ||
      typeof f.estrategia !== 'string'
    ) {
      return false;
    }
    if (!esRectValido(f.zona)) return false;
    if (!margenValido(f.margen_muestra)) return false;
    // FASE 9 (herencia): umbral opcional — presente debe ser finito en [0,1];
    // ausente solo es válido si la herencia del tipo lo cubre (validado aquí
    // contra m.herencia; sin herencia, esMoldeUniversal lo rechaza).
    if (f.umbral !== undefined) {
      if (typeof f.umbral !== 'number' || !Number.isFinite(f.umbral) || f.umbral < 0 || f.umbral > 1) return false;
    } else {
      const h = m.herencia as Record<string, Record<string, unknown>> | undefined;
      const hu = h?.[f.tipo as string]?.umbral;
      if (typeof hu !== 'number' || !Number.isFinite(hu) || hu < 0 || hu > 1) return false;
    }
    if (
      f.desambiguadores !== undefined &&
      (!Array.isArray(f.desambiguadores) || !f.desambiguadores.every((d) => typeof d === 'string' && d.trim()))
    ) {
      return false;
    }
    // FASE 3 (voto): anclas[] opcional — cada entrada exige texto y rect
    // opcional válido; desambiguadores y zona propios válidos.
    if (f.anclas !== undefined) {
      if (!Array.isArray(f.anclas) || f.anclas.length < 2 || f.anclas.length > MAX_ANCLAS_VOTO) return false;
      const todasValidas = f.anclas.every((a) => {
        const an = a as Record<string, unknown>;
        if (!an || typeof an.texto !== 'string' || !an.texto.trim()) return false;
        if (an.rect !== undefined && !esRectValido(an.rect)) return false;
        if (an.zona !== undefined && !esRectValido(an.zona)) return false;
        if (
          an.desambiguadores !== undefined &&
          (!Array.isArray(an.desambiguadores) || !an.desambiguadores.every((d) => typeof d === 'string' && d.trim()))
        ) {
          return false;
        }
        return true;
      });
      if (!todasValidas) return false;
    }
    if (f.estrategia === 'ancla_relativa') {
      const ancla = f.ancla as Record<string, unknown> | undefined;
      if (!ancla || typeof ancla.texto !== 'string' || !ancla.texto.trim()) return false;
      if (ancla.rect !== undefined && !esRectValido(ancla.rect)) return false;
    }
    // v3.2.0 (regla del dueño #2): ancla_relacional SIN faro = molde inválido.
    if (f.estrategia === 'ancla_relacional') {
      const ancla = f.ancla as Record<string, unknown> | undefined;
      if (!ancla || typeof ancla.texto !== 'string' || !ancla.texto.trim()) return false;
      if (ancla.rect !== undefined && !esRectValido(ancla.rect)) return false;
      if (!esRectEnPagina(f.zona_busqueda)) return false;
      if (f.relacion !== undefined && !esRelacionValida(f.relacion)) return false;
    }
    // v3.5.0 (FASE F2d): el rescate SOLO tiene sentido donde existe el faro.
    if (f.rescate_ancla !== undefined) {
      if (f.estrategia !== 'ancla_relacional') return false;
      if (erroresRescateAncla(f.rescate_ancla).length > 0) return false;
    }
    // v3.7.0 (plan de autonomía): las tres claves de triangulación por campo.
    if (
      f.confianzaOcrMinima !== undefined &&
      (typeof f.confianzaOcrMinima !== 'number' || !Number.isFinite(f.confianzaOcrMinima) || f.confianzaOcrMinima < 0 || f.confianzaOcrMinima > 1)
    ) {
      return false;
    }
    if (f.esIdentificadorDestino !== undefined && typeof f.esIdentificadorDestino !== 'boolean') return false;
    if (f.normalizador !== undefined && !esNormalizadorValido(f.normalizador)) return false;
    if (f.obligatorio !== undefined && typeof f.obligatorio !== 'boolean') return false;
    if (f.extraccion !== undefined && erroresExtraccion(f.extraccion).length > 0) return false;
    return true;
  });
}

/**
 * Votos de ancla que NECESITA el arnés para existir (plan 2026-12-04 §E). Vive aquí,
 * y no en el motor, porque el validador de moldes tiene que exigir el MISMO número que
 * `proyectarPorArnes` va a pedir en tiempo de corrida: un molde declarado con menos
 * anclas jamás reubica su tinta, y eso es un error de modelado, no de OCR.
 */
export const ARNES_ANCLAS_MIN = 3;
/** Banda de Y (fracción de página) dentro de la cual los votos sostienen una caja de
 *  tinta: el pie de página no lo legitiman los rótulos de la cabecera. */
export const ARNES_BANDA_Y = 0.25;
/** Escala del afín (en CUALQUIERA de sus dos ejes) desde la cual la hoja está
 *  CORTADA por el pie (plan §C). MEDIDO 2026-12-04 en las DOS apps sobre el mismo
 *  recibo: completa ex 0,956–0,974 / ey 0,953–0,972; conservando el 85 % del alto
 *  ex 1,242 (Studio) y el 70 % ey 1,477 (Tamiz, tras `rotacion_90`) o ex 1,409
 *  (Studio). Qué eje se infla depende de cómo cada app arma el lienzo y de si la
 *  foto se horneó girada, así que se mira el MAYOR de los dos y se confirma con
 *  `ARNES_ESCALA_ANISOTROPIA_MIN`. El warp normaliza solo el papel visible, así que
 *  con el pie cortado la zona declarada de la firma cae sobre texto impreso y el
 *  motor certificaba «TRAZO VÁLIDO» con densidad 6 %. Es el único discriminante que
 *  queda cuando la confianza del arnés no llega a `ARNES_CONF_PROY_MIN`, y NO puede
 *  exigir la señal fotométrica: sobre un corte real Tamiz reportó `recortada:false`
 *  (medido) y las hojas completas también la sacan a veces. */
export const ARNES_ESCALA_CORTE_MIN = 1.15;
/** Cociente entre el eje estirado y el perpendicular que separa un CORTE de una
 *  foto torcida. MEDIDO: corte 30 % en Tamiz ey 1,477 / ex 0,8265 ⇒ 1,79; corte
 *  30 % en Studio ex 1,409 / ey 0,957 ⇒ 1,47; corte 15 % en Studio 1,242 / 1,005 ⇒
 *  1,24. Hojas completas: 0,9739/0,9534 ⇒ 1,02 (Tamiz) y 1,012–1,017 (Studio).
 *  Se mide por COCIENTE y no por banda absoluta del perpendicular porque el eje no
 *  cortado también se mueve (0,83 en el corte de Tamiz: el papel no llena el ancho
 *  del lienzo tras la rotación) — exigirle 0,85–1,15 a un corte real lo volvía
 *  inalcanzable. Un encogimiento uniforme (papel lejos, mal enfocado) da 1,0. */
export const ARNES_ESCALA_ANISOTROPIA_MIN = 1.2;
/** Tipos cuyo recorte es GEOMETRÍA (se reubica y redimensiona con el arnés); el resto
 *  lee texto del OCR y su caja no necesita soporte local. */
const TIPOS_TINTA: readonly string[] = ['presencia', 'firma', 'checkbox'];

type CamposDeMolde = MoldeUniversal['campos'];
type IdentificacionDeMolde = MoldeUniversal['identificacion'];

function centroDe(r: RectNorm | undefined | null): { x: number; y: number } | null {
  if (!esRectValido(r)) return null;
  return { x: (r as RectNorm).x + (r as RectNorm).w / 2, y: (r as RectNorm).y + (r as RectNorm).h / 2 };
}

/**
 * Anclas que PUEDEN votar geometría en este molde, en unidades del documento (plan §E).
 * Repite EXACTAMENTE los filtros de la pasada de votos del motor (`proyectarPorArnes`):
 *  · la ancla de un campo de FIRMA no vota (es lo que hay que reubicar);
 *  · un campo con `anclas[]` (voto interno) o de línea relacional no aporta;
 *  · la ancla tiene que llevar `rect` declarado — sin posición de origen no hay par;
 *  · los rótulos de `identificacion` con `rect` votan igual (plan §A).
 * Es una cota SUPERIOR: en la corrida cada ancla además tiene que leerse.
 */
export function anclasGeometricasDe(
  molde: {
    campos: CamposDeMolde;
    identificacion?: IdentificacionDeMolde;
  },
  pagina?: number,
): { x: number; y: number }[] {
  const centros: { x: number; y: number }[] = [];
  const agregar = (c: { x: number; y: number } | null) => {
    if (!c) return;
    // Misma tolerancia de duplicado del motor (`yaVotado`): un rótulo que ya aportó
    // el campo que lo usa como ancla no cuenta dos veces.
    if (centros.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 0.005)) return;
    centros.push(c);
  };
  for (const c of molde.campos ?? []) {
    // El arnés corre POR PÁGINA: las anclas de la 1 no sostienen la firma de la 2.
    if (pagina !== undefined && c.pagina !== pagina) continue;
    if (c.tipo === 'firma' || c.anclas?.length) continue;
    if (c.estrategia === 'ancla_relacional' && c.relacion?.que === 'linea') continue;
    agregar(centroDe(c.ancla?.rect));
  }
  const iden = molde.identificacion;
  if (iden && (pagina === undefined || (iden.pagina ?? 1) === pagina)) {
    for (const a of iden.anclas ?? []) agregar(centroDe(a.rect));
  }
  return centros;
}

/** Centro de la caja de tinta del campo en unidades del documento: `zona` absoluta en
 *  `zona_fija`, delta desde el ancla en `ancla_relativa`. null = sin OCR no se sabe. */
function centroTintaDe(c: CamposDeMolde[number]): { x: number; y: number } | null {
  const zona = centroDe(c.zona);
  if (!zona) return null;
  if (c.estrategia === 'zona_fija') return zona;
  const ancla = centroDe(c.ancla?.rect);
  return ancla ? { x: ancla.x + zona.x, y: ancla.y + zona.y } : null;
}

/**
 * Avisos de geometría del molde (plan §E): NO bloquean, son la advertencia honesta de
 * que el recorte de tinta se va a quedar en `arnes_geometria_insuficiente` para algún
 * campo. Se devuelven aparte de `erroresMolde` porque un molde puede ser correcto y aun
 * así no tener un solo rótulo cerca de su franja de firmas.
 */
export function avisosGeometricosDe(molde: {
  campos: CamposDeMolde;
  identificacion?: IdentificacionDeMolde;
}): string[] {
  const tinta = (molde.campos ?? []).filter((c) => TIPOS_TINTA.includes(c.tipo));
  if (tinta.length === 0) return [];
  const avisos: string[] = [];
  // 1) Página con tinta donde el arnés directamente no arranca (< ARNES_ANCLAS_MIN votos
  //    en ESA hoja). No bloquea: en esa página los recortes quedan en su zona declarada.
  const paginasSinArn = new Set<number>();
  const paginas = [...new Set(tinta.map((c) => Number(c.pagina) || 1))].sort((a, b) => a - b);
  if (paginas.length > 1) {
    for (const p of paginas) {
      const n = anclasGeometricasDe(molde, p).length;
      if (n >= ARNES_ANCLAS_MIN) continue;
      paginasSinArn.add(p);
      const campos = tinta
        .filter((c) => (Number(c.pagina) || 1) === p)
        .map((c) => c.etiqueta || c.id)
        .join(', ');
      avisos.push(
        `página ${p}: ${n} ancla(s) votante(s) de ${ARNES_ANCLAS_MIN} — ahí el recorte no se proyecta y queda en la zona declarada (${campos})`,
      );
    }
  }
  // 2) Un aviso POR PÁGINA, no por campo: doce firmas huérfanas son el MISMO problema y
  //    doce líneas idénticas en el toast de Studio tapan la señal. Las páginas ya
  //    nombradas arriba se omiten: sin arnés no hay banda que medir, sería repetir el
  //    mismo defecto con otras palabras.
  const huerfanas = new Map<number | undefined, string[]>();
  for (const c of tinta) {
    if (paginasSinArn.has(Number(c.pagina) || 1)) continue;
    const centro = centroTintaDe(c);
    if (!centro) continue;
    const votos = anclasGeometricasDe(molde, c.pagina);
    if (votos.some((v) => Math.abs(v.y - centro.y) <= ARNES_BANDA_Y)) continue;
    huerfanas.set(c.pagina, [...(huerfanas.get(c.pagina) ?? []), c.etiqueta || c.id]);
  }
  for (const [pagina, etiquetas] of huerfanas) {
    avisos.push(
      `${pagina === undefined ? '' : `página ${pagina}: `}${etiquetas.join(', ')}: ninguna ancla cae en la banda de su zona de tinta (±${ARNES_BANDA_Y} de página) — el recorte no tendrá soporte local y quedará en revisión`,
    );
  }
  return avisos;
}

/**
 * Motivos legibles por los que un molde NO pasa `esMoldeUniversal` (para el
 * toast/400 con detalle, G-9: aplicarJson y la API los muestran al usuario).
 */
/** Guardas del contrato para `validaciones` (v2.7.0: iban/identidad). */
function erroresValidaciones(validaciones: unknown, ids: Set<string>): string[] {
  const errores: string[] = [];
  if (!Array.isArray(validaciones)) return ['validaciones debe ser un arreglo'];
  validaciones.forEach((v, i) => {
    const cual = `validación #${i + 1}`;
    if (typeof v !== 'object' || v === null) {
      errores.push(`${cual}: debe ser un objeto`);
      return;
    }
    const x = v as Record<string, unknown>;
    if (typeof x.id !== 'string' || !x.id.trim()) errores.push(`${cual}: falta id`);
    if (typeof x.expresion !== 'string' || !x.expresion.trim()) {
      errores.push(`${cual}: falta expresion`);
    }
    if (
      x.regla !== 'igualdad' &&
      x.regla !== 'rango' &&
      x.regla !== 'iban' &&
      x.regla !== 'identidad'
    ) {
      errores.push(`${cual}: regla debe ser igualdad | rango | iban | identidad`);
    }
    if (x.severidad !== undefined && x.severidad !== 'bloqueante' && x.severidad !== 'advertencia') {
      errores.push(`${cual}: severidad debe ser bloqueante | advertencia`);
    }
    if (x.tolerancia !== undefined && (typeof x.tolerancia !== 'number' || !Number.isFinite(x.tolerancia) || x.tolerancia < 0)) {
      errores.push(`${cual}: tolerancia debe ser un número >= 0`);
    }
    if (x.regla === 'iban' || x.regla === 'identidad') {
      const expresion = typeof x.expresion === 'string' ? x.expresion.trim() : '';
      if (expresion && !ids.has(expresion)) {
        errores.push(`${cual}: expresion "${expresion}" no corresponde a ningún campo (regla ${x.regla})`);
      }
    }
  });
  return errores;
}

export function erroresMolde(obj: unknown): string[] {
  const errores: string[] = [];
  if (typeof obj !== 'object' || obj === null) return ['El JSON no es un objeto'];
  const m = obj as Record<string, unknown>;
  if (m.tipo !== 'universal') errores.push('tipo debe ser "universal"');
  if (typeof m.nombre !== 'string' || !m.nombre) errores.push('falta nombre');
  if (!Array.isArray(m.campos)) {
    errores.push('falta el arreglo campos');
    return errores;
  }
  // FASE 9: schemaVersion — solo entero >= 1 y <= el esquema que este motor
  // entiende (un molde DEL FUTURO se rechaza con motivo, no se adivina).
  if (m.schemaVersion !== undefined) {
    if (typeof m.schemaVersion !== 'number' || !Number.isInteger(m.schemaVersion) || m.schemaVersion < 1) {
      errores.push('schemaVersion debe ser un entero >= 1');
    } else if (m.schemaVersion > SCHEMA_VERSION_MOLDE) {
      errores.push(
        `schemaVersion ${m.schemaVersion} no soportada (este motor entiende hasta la ${SCHEMA_VERSION_MOLDE}) — actualiza el motor`,
      );
    }
  }
  const ids = idsCamposDe(m.campos);
  if (m.grupos !== undefined) errores.push(...erroresGrupos(m.grupos, m.campos));
  if (m.herencia !== undefined) errores.push(...erroresHerencia(m.herencia));
  if (m.huella !== undefined) errores.push(...erroresHuella(m.huella));
  if (m.fixtures !== undefined) errores.push(...erroresFixtures(m.fixtures, ids));
  if (m.layout !== undefined) errores.push(...erroresLayout(m.layout, ids));
  if (m.identificacion !== undefined) errores.push(...erroresIdentificacion(m.identificacion));
  if (m.respaldos !== undefined) errores.push(...erroresRespaldos(m.respaldos, ids));
  if (m.validaciones !== undefined) errores.push(...erroresValidaciones(m.validaciones, ids));
  const meta = m.meta as Record<string, unknown> | undefined;
  if (meta?.politica !== undefined) {
    const p = meta.politica as Record<string, unknown>;
    if (typeof p !== 'object' || p === null) {
      errores.push('meta.politica debe ser un objeto { scoreMinimo?, autoGuardado? }');
    } else {
      if (
        p.scoreMinimo !== undefined &&
        (typeof p.scoreMinimo !== 'number' || !Number.isFinite(p.scoreMinimo) || p.scoreMinimo < 0 || p.scoreMinimo > 100)
      ) {
        errores.push('meta.politica.scoreMinimo debe ser un número en [0,100] (misma escala del motor)');
      }
      if (p.autoGuardado !== undefined && typeof p.autoGuardado !== 'boolean') {
        errores.push('meta.politica.autoGuardado debe ser booleano');
      }
    }
  }
  m.campos.forEach((c, i) => {
    const f = c as Record<string, unknown>;
    const donde = `campo #${i + 1}${typeof f.id === 'string' ? ` (${f.id})` : ''}`;
    // v3.7.0 (plan de autonomía): las cuatro claves de triangulación a NIVEL MOLDE.
    if (
      m.umbralTriangulacion !== undefined &&
      (typeof m.umbralTriangulacion !== 'number' || !Number.isFinite(m.umbralTriangulacion) || m.umbralTriangulacion <= 0 || m.umbralTriangulacion > 1)
    ) {
      errores.push('umbralTriangulacion debe ser un número en (0,1] — score mínimo que confirma destino');
    }
    if (
      m.margenDesempate !== undefined &&
      (typeof m.margenDesempate !== 'number' || !Number.isFinite(m.margenDesempate) || m.margenDesempate < 0)
    ) {
      errores.push('margenDesempate debe ser un número >= 0 — separación mínima entre el top 1 y el top 2');
    }
    if (
      m.maxPalabrasClaveRescate !== undefined &&
      (typeof m.maxPalabrasClaveRescate !== 'number' || !Number.isInteger(m.maxPalabrasClaveRescate) || m.maxPalabrasClaveRescate < 0)
    ) {
      errores.push('maxPalabrasClaveRescate debe ser un entero >= 0 (cuota propia del canal identificador, separada de las zonas de relectura)');
    }
    if (m.envioAutomatico !== undefined && typeof m.envioAutomatico !== 'boolean') {
      errores.push('envioAutomatico debe ser booleano (false = modo asistido con pre-asignación de 1 clic)');
    }
    if (!esRectValido(f.zona)) errores.push(`${donde}: zona inválida (x/y/w/h finitos)`);
    if (!margenValido(f.margen_muestra)) errores.push(`${donde}: margen_muestra requiere cuatro fracciones entre 0 y 1`);
    // FASE 9 (herencia): umbral presente ∈ [0,1]; ausente exige herencia del
    // tipo (mensaje accionable, sin default silencioso en tinta).
    if (f.umbral !== undefined) {
      if (typeof f.umbral !== 'number' || !Number.isFinite(f.umbral) || f.umbral < 0 || f.umbral > 1) {
        errores.push(`${donde}: umbral debe ser un número en [0,1]`);
      }
    } else {
      const h = m.herencia as Record<string, Record<string, unknown>> | undefined;
      const hu = h?.[f.tipo as string]?.umbral;
      if (typeof hu !== 'number' || !Number.isFinite(hu) || hu < 0 || hu > 1) {
        errores.push(
          `${donde}: umbral ausente y sin herencia para el tipo "${String(f.tipo)}" — declara el umbral del campo o herencia.${f.tipo} con umbral (jamás un default silencioso en tinta)`,
        );
      }
    }
    if (typeof f.pagina !== 'number' || !Number.isInteger(f.pagina) || f.pagina < 1) {
      errores.push(`${donde}: pagina debe ser entero >= 1`);
    }
    if (
      f.desambiguadores !== undefined &&
      (!Array.isArray(f.desambiguadores) || !f.desambiguadores.every((d) => typeof d === 'string' && d.trim()))
    ) {
      errores.push(`${donde}: desambiguadores debe ser un arreglo de textos no vacíos`);
    }
    // v3.7.0 (plan de autonomía): las tres claves de triangulación POR CAMPO.
    if (
      f.confianzaOcrMinima !== undefined &&
      (typeof f.confianzaOcrMinima !== 'number' || !Number.isFinite(f.confianzaOcrMinima) || f.confianzaOcrMinima < 0 || f.confianzaOcrMinima > 1)
    ) {
      errores.push(`${donde}: confianzaOcrMinima debe ser un número en [0,1] (piso de rescate del campo; bajo el piso global CONF_MIN no añade nada)`);
    }
    if (f.esIdentificadorDestino !== undefined && typeof f.esIdentificadorDestino !== 'boolean') {
      errores.push(`${donde}: esIdentificadorDestino debe ser booleano — marca la LLAVE con la que se confirma el destino (la BD jamás completa campos)`);
    }
    if (f.normalizador !== undefined && !esNormalizadorValido(f.normalizador)) {
      errores.push(`${donde}: normalizador debe ser 'ninguno' | 'solo_digitos' | 'alfanumerico_mayus'`);
    }
    // FASE 3 (voto): anclas[] válida — array con 2..MAX_ANCLAS_VOTO entradas,
    // cada una con texto y (opcional) rect/desambiguadores propios.
    if (f.anclas !== undefined) {
      if (!Array.isArray(f.anclas)) {
        errores.push(`${donde}: anclas debe ser un arreglo`);
      } else if (f.anclas.length < 2) {
        errores.push(
          `${donde}: anclas debe tener al menos 2 anclas para votar (una sola usa "ancla"; el voto necesita consenso)`,
        );
      } else if (f.anclas.length > MAX_ANCLAS_VOTO) {
        errores.push(`${donde}: anclas supera el máximo de ${MAX_ANCLAS_VOTO} (un campo con más anclas es un error de modelado)`);
      } else {
        f.anclas.forEach((a, j) => {
          const an = a as Record<string, unknown>;
          const cual = `${donde}.anclas[${j + 1}]`;
          if (!an || typeof an.texto !== 'string' || !an.texto.trim()) {
            errores.push(`${cual}: texto de ancla no vacío`);
          }
          if (an?.rect !== undefined && !esRectValido(an.rect)) {
            errores.push(`${cual}: rect inválido (x/y/w/h finitos)`);
          }
          if (an?.zona !== undefined && !esRectValido(an.zona)) {
            errores.push(`${cual}: zona (offset de la ancla) inválida (x/y/w/h finitos)`);
          }
          if (
            an?.desambiguadores !== undefined &&
            (!Array.isArray(an.desambiguadores) || !an.desambiguadores.every((d) => typeof d === 'string' && d.trim()))
          ) {
            errores.push(`${cual}: desambiguadores debe ser un arreglo de textos no vacíos`);
          }
        });
      }
    }
    if (f.estrategia === 'ancla_relativa') {
      const ancla = f.ancla as Record<string, unknown> | undefined;
      if (!ancla || typeof ancla.texto !== 'string' || !ancla.texto.trim()) {
        errores.push(`${donde}: estrategia ancla_relativa exige ancla.texto no vacío`);
      }
    }
    if (f.estrategia === 'ancla_relacional') {
      const ancla = f.ancla as Record<string, unknown> | undefined;
      if (!ancla || typeof ancla.texto !== 'string' || !ancla.texto.trim()) {
        errores.push(`${donde}: estrategia ancla_relacional exige ancla.texto no vacío`);
      }
      // Regla del dueño #2 («EL MOLDE ES EL MAPA»): sin faro no hay búsqueda.
      if (!esRectEnPagina(f.zona_busqueda)) {
        errores.push(
          `${donde}: estrategia ancla_relacional exige zona_busqueda (el faro) válida y dentro de la página — sin faro NO hay búsqueda (nunca global)`,
        );
      }
      if (f.relacion !== undefined && !esRelacionValida(f.relacion)) {
        errores.push(
          `${donde}: relacion inválida (direccion arriba|abajo|izquierda|derecha · que linea|caja|zona|linea_del_rotulo —esta solo con direccion derecha— · orden mas_cercano|indice · indice >= 1)`,
        );
      }
    }
    // FASE F2d (v3.5.0): `rescate_ancla` — solo en estrategia con faro, con causa
    // escrita y veredicto del enum (`esMoldeUniversal` rechaza lo mismo, N-4).
    if (f.rescate_ancla !== undefined) {
      if (f.estrategia !== 'ancla_relacional') {
        errores.push(
          `${donde}: rescate_ancla solo es válido en estrategia ancla_relacional — fuera del faro no hay nada que rescatar (ancla_relativa ya busca en toda la página)`,
        );
      }
      for (const e of erroresRescateAncla(f.rescate_ancla)) errores.push(`${donde}: ${e}`);
    }
    if (f.extraccion !== undefined) {
      for (const e of erroresExtraccion(f.extraccion)) errores.push(`${donde}: ${e}`);
    }
  });
  // PLAN 2026-12-04 §E: los recortes de tinta se guían SIEMPRE por la geometría del
  // documento, y sin `ARNES_ANCLAS_MIN` votos no hay modelo (el motor devolvería null
  // y el campo quedaría en `arnes_geometria_insuficiente` en cada foto). Eso es un error
  // de modelado del molde, no del OCR — se exige aquí, antes de fotografiar nada.
  const tinta = m.campos.filter((c) =>
    TIPOS_TINTA.includes(String((c as Record<string, unknown>)?.tipo)),
  );
  if (tinta.length > 0) {
    // El BLOQUEO es por molde (letra del plan §E). Medido el 2026-12-04: el acta real
    // un documento multipágina tiene 6 zonas de tinta en la página 2 y solo 2 anclas votantes ahí — bloquear
    // por página volvería inguardables moldes que hoy funcionan. Lo por-página se AVISA
    // (`avisosGeometricosDe`) y el motor lo tolera con `arnes_geometria_insuficiente`.
    const votos = anclasGeometricasDe(
      m as unknown as { campos: CamposDeMolde; identificacion?: IdentificacionDeMolde },
    );
    if (votos.length < ARNES_ANCLAS_MIN) {
      errores.push(
        `${tinta.length} campo(s) de tinta (firma/presencia/checkbox) con ${votos.length} ancla(s) que pueden votar geometría: el arnés necesita ${ARNES_ANCLAS_MIN} — declara 'rect' en las anclas de campo o en molde.identificacion.anclas (las anclas de un campo de firma no votan: son lo que hay que reubicar)`,
      );
    }
  }
  return errores;
}

// ---- Validación de las extensiones v3.3.0 (Fases 3/4/6/9) ----

const TIPOS_GRUPO_VALIDOS = new Set(['fila', 'columna', 'repetidor', 'seccion']);

/** FASE 4: grupos con miembros existentes, únicos, misma página y
 *  restricciones coherentes. Un grupo malformado NO invalida silenciosamente:
 se reporta con motivo accionable (los grupos son una exigencia NUEVA del
 *  motor — mejor rechazar en el editor que degradar la corrida). */
function erroresGrupos(grupos: unknown, campos: unknown): string[] {
  const errores: string[] = [];
  if (!Array.isArray(grupos)) {
    errores.push('grupos debe ser un arreglo');
    return errores;
  }
  const paginasPorId = new Map<string, number>();
  for (const c of Array.isArray(campos) ? campos : []) {
    const f = c as Record<string, unknown>;
    if (typeof f?.id === 'string' && typeof f?.pagina === 'number') paginasPorId.set(f.id, f.pagina);
  }
  const idsVistosGrupo = new Set<string>();
  grupos.forEach((g, i) => {
    const donde = `grupos #${i + 1}${(g as Record<string, unknown>)?.id ? ` (${(g as Record<string, unknown>).id})` : ''}`;
    const r = g as Record<string, unknown>;
    if (typeof r !== 'object' || r === null) {
      errores.push(`${donde}: debe ser un objeto`);
      return;
    }
    if (typeof r.id !== 'string' || !r.id) errores.push(`${donde}: falta id`);
    else if (idsVistosGrupo.has(r.id)) errores.push(`${donde}: id de grupo duplicado`);
    else idsVistosGrupo.add(r.id);
    if (typeof r.tipo !== 'string' || !TIPOS_GRUPO_VALIDOS.has(r.tipo)) {
      errores.push(`${donde}: tipo debe ser fila|columna|repetidor|seccion`);
    }
    if (!Array.isArray(r.miembros) || r.miembros.length === 0) {
      errores.push(`${donde}: miembros debe ser un arreglo con al menos 1 campo`);
    } else {
      const vistos = new Set<string>();
      let paginaRef: number | null = null;
      r.miembros.forEach((mi, j) => {
        if (typeof mi !== 'string' || !mi) {
          errores.push(`${donde}: miembros[${j + 1}] debe ser un id de campo`);
          return;
        }
        if (!paginasPorId.has(mi)) errores.push(`${donde}: miembro "${mi}" no existe en molde.campos`);
        if (vistos.has(mi)) errores.push(`${donde}: miembro "${mi}" repetido dentro del grupo`);
        vistos.add(mi);
        const pg = paginasPorId.get(mi);
        if (pg !== undefined) {
          if (paginaRef === null) paginaRef = pg;
          else if (pg !== paginaRef) {
            errores.push(`${donde}: el miembro "${mi}" (pág. ${pg}) vive en otra página que el resto del grupo (pág. ${paginaRef}) — las restricciones espaciales son por página`);
          }
        }
      });
    }
    if (r.restricciones !== undefined) {
      const res = r.restricciones as Record<string, unknown>;
      if (typeof res !== 'object' || res === null) {
        errores.push(`${donde}: restricciones debe ser un objeto`);
      } else {
        if (
          res.alineacion !== undefined &&
          res.alineacion !== 'x' && res.alineacion !== 'y'
        ) {
          errores.push(`${donde}: restricciones.alineacion debe ser 'x' o 'y'`);
        }
        if (res.orden !== undefined && res.orden !== 'asc' && res.orden !== 'desc') {
          errores.push(`${donde}: restricciones.orden debe ser 'asc' o 'desc'`);
        }
        if (
          res.espaciado !== undefined &&
          res.espaciado !== 'uniforme' && res.espaciado !== 'libre'
        ) {
          errores.push(`${donde}: restricciones.espaciado debe ser 'uniforme' o 'libre'`);
        }
        if (
          res.tolerancia !== undefined &&
          (typeof res.tolerancia !== 'number' || !Number.isFinite(res.tolerancia) || res.tolerancia <= 0)
        ) {
          errores.push(`${donde}: restricciones.tolerancia debe ser un número > 0`);
        }
      }
    }
  });
  return errores;
}

/** FASE 9: herencia por tipo — solo tipos válidos con umbral/patrón finitos. */
function erroresHerencia(herencia: unknown): string[] {
  const errores: string[] = [];
  if (typeof herencia !== 'object' || herencia === null || Array.isArray(herencia)) {
    errores.push('herencia debe ser un objeto { tipo: { umbral?, patron? } }');
    return errores;
  }
  const TIPOS = new Set(['texto', 'presencia', 'firma', 'checkbox']);
  for (const [tipo, v] of Object.entries(herencia as Record<string, unknown>)) {
    if (!TIPOS.has(tipo)) {
      errores.push(`herencia: tipo "${tipo}" no es válido (texto|presencia|firma|checkbox)`);
      continue;
    }
    if (typeof v !== 'object' || v === null) {
      errores.push(`herencia.${tipo}: debe ser un objeto`);
      continue;
    }
    const h = v as Record<string, unknown>;
    if (
      h.umbral !== undefined &&
      (typeof h.umbral !== 'number' || !Number.isFinite(h.umbral) || h.umbral < 0 || h.umbral > 1)
    ) {
      errores.push(`herencia.${tipo}.umbral debe ser un número en [0,1]`);
    }
    if (h.patron !== undefined && (typeof h.patron !== 'string' || !h.patron)) {
      errores.push(`herencia.${tipo}.patron debe ser una regex no vacía`);
    }
  }
  return errores;
}

/** FASE 6: huella — 3-5 frases clave no vacías, minFrases ≥ 1 y franja válida. */
function erroresHuella(huella: unknown): string[] {
  const errores: string[] = [];
  if (typeof huella !== 'object' || huella === null || Array.isArray(huella)) {
    errores.push('huella debe ser un objeto');
    return errores;
  }
  const h = huella as Record<string, unknown>;
  if (!Array.isArray(h.frasesClave) || h.frasesClave.length < 3 || h.frasesClave.length > 5) {
    errores.push('huella.frasesClave debe tener entre 3 y 5 frases (menos de 3 no identifica; más de 5 frágil)');
  } else if (!h.frasesClave.every((f) => typeof f === 'string' && f.trim())) {
    errores.push('huella.frasesClave: todas las frases deben ser texto no vacío');
  }
  if (h.paginas !== undefined && (typeof h.paginas !== 'number' || !Number.isInteger(h.paginas) || h.paginas < 1)) {
    errores.push('huella.paginas debe ser un entero >= 1');
  }
  if (h.franja !== undefined && !esRectValido(h.franja)) {
    errores.push('huella.franja inválida (x/y/w/h finitos)');
  }
  if (h.minFrases !== undefined && (typeof h.minFrases !== 'number' || !Number.isInteger(h.minFrases) || h.minFrases < 1)) {
    errores.push('huella.minFrases debe ser un entero >= 1');
  }
  return errores;
}

/** FASE 9: fixtures de verdad de terreno — esperado con ids de campo reales. */
function erroresFixtures(fixtures: unknown, idsCampos: Set<string>): string[] {
  const errores: string[] = [];
  if (!Array.isArray(fixtures)) {
    errores.push('fixtures debe ser un arreglo');
    return errores;
  }
  const idsVistos = new Set<string>();
  fixtures.forEach((fx, i) => {
    const donde = `fixtures #${i + 1}`;
    const r = fx as Record<string, unknown>;
    if (typeof r !== 'object' || r === null) {
      errores.push(`${donde}: debe ser un objeto`);
      return;
    }
    if (typeof r.id !== 'string' || !r.id) errores.push(`${donde}: falta id`);
    else if (idsVistos.has(r.id)) errores.push(`${donde}: id duplicado`);
    else idsVistos.add(r.id);
    if (typeof r.nombre !== 'string' || !r.nombre) errores.push(`${donde}: falta nombre`);
    if (
      typeof r.esperado !== 'object' ||
      r.esperado === null ||
      Array.isArray(r.esperado) ||
      Object.keys(r.esperado as Record<string, unknown>).length === 0
    ) {
      errores.push(`${donde}: esperado debe ser un objeto con al menos un campoId → valor (verdad de terreno vacía no verifica nada)`);
    } else {
      for (const cid of Object.keys(r.esperado as Record<string, unknown>)) {
        if (!idsCampos.has(cid)) errores.push(`${donde}: esperado."${cid}" no existe en molde.campos`);
      }
    }
    if (r.estadosEsperados !== undefined) {
      if (typeof r.estadosEsperados !== 'object' || r.estadosEsperados === null || Array.isArray(r.estadosEsperados)) {
        errores.push(`${donde}: estadosEsperados debe ser un objeto`);
      } else {
        for (const cid of Object.keys(r.estadosEsperados as Record<string, unknown>)) {
          if (!idsCampos.has(cid)) errores.push(`${donde}: estadosEsperados."${cid}" no existe en molde.campos`);
        }
      }
    }
    if (r.imagen !== undefined && (typeof r.imagen !== 'string' || !r.imagen)) {
      errores.push(`${donde}: imagen debe ser una ruta/URL no vacía`);
    }
  });
  return errores;
}

const MODOS_EXTRACCION = new Set(['rect', 'linea_ancla', 'resto_linea', 'siguiente_linea']);

/** v3.5.0 (FASE F2d): guarda de `rescate_ancla`. La `causa` es OBLIGATORIA por
 *  contrato: autorizar una búsqueda más allá del faro sin escribir por qué es
 *  exactamente como se cuela un falso positivo «porque sí» (y como se tapa una
 *  coordenada mal dibujada). `veredicto` solo acepta los dos valores del enum. */
function erroresRescateAncla(rescate: unknown): string[] {
  const errores: string[] = [];
  if (typeof rescate !== 'object' || rescate === null || Array.isArray(rescate)) {
    errores.push('rescate_ancla debe ser un objeto { causa, veredicto? }');
    return errores;
  }
  const r = rescate as Record<string, unknown>;
  if (typeof r.causa !== 'string' || !r.causa.trim()) {
    errores.push(
      'rescate_ancla.causa es obligatoria (texto no vacío): por qué aquí el rótulo manda y el faro solo desambigua',
    );
  }
  if (r.veredicto !== undefined && !(VEREDICTOS_RESCATE_ANCLA as readonly string[]).includes(r.veredicto as string)) {
    errores.push('rescate_ancla.veredicto debe ser revision|ok_si_corroborado');
  }
  return errores;
}

/** v3.4.0: extracción relacional — modo válido y radio (si viene) > 0. */
function erroresExtraccion(extraccion: unknown): string[] {
  const errores: string[] = [];
  if (typeof extraccion !== 'object' || extraccion === null) {
    errores.push('extraccion debe ser un objeto { modo, radio? }');
    return errores;
  }
  const e = extraccion as Record<string, unknown>;
  if (typeof e.modo !== 'string' || !MODOS_EXTRACCION.has(e.modo)) {
    errores.push('extraccion.modo debe ser rect|linea_ancla|resto_linea|siguiente_linea');
  }
  if (
    e.radio !== undefined &&
    (typeof e.radio !== 'number' || !Number.isFinite(e.radio) || e.radio <= 0 || e.radio > 0.5)
  ) {
    errores.push('extraccion.radio debe ser un número en (0, 0.5]');
  }
  return errores;
}

/** v3.4.0: identificación — ≥2 anclas exclusivas con texto; variantes válidas. */
function erroresIdentificacion(identificacion: unknown): string[] {
  const errores: string[] = [];
  if (typeof identificacion !== 'object' || identificacion === null) {
    errores.push('identificacion debe ser un objeto');
    return errores;
  }
  const id = identificacion as Record<string, unknown>;
  if (!Array.isArray(id.anclas) || id.anclas.length < 2) {
    errores.push('identificacion.anclas debe tener al menos 2 anclas (con 1 no hay exclusividad)');
  } else {
    id.anclas.forEach((a, i) => {
      const an = a as Record<string, unknown>;
      if (typeof an !== 'object' || an === null || typeof an.texto !== 'string' || !an.texto.trim()) {
        errores.push(`identificacion.anclas[${i + 1}]: texto no vacío requerido`);
      }
      if (
        an?.variantes !== undefined &&
        (!Array.isArray(an.variantes) || !an.variantes.every((v) => typeof v === 'string' && v.trim()))
      ) {
        errores.push(`identificacion.anclas[${i + 1}]: variantes debe ser un arreglo de textos no vacíos`);
      }
      if (an?.rect !== undefined && !esRectValido(an.rect)) {
        errores.push(`identificacion.anclas[${i + 1}]: rect debe ser {x,y,w,h} normalizados`);
      }
    });
  }
  const minimo = id.minimo;
  if (
    minimo !== undefined &&
    (typeof minimo !== 'number' || !Number.isInteger(minimo) || minimo < 1 ||
      (Array.isArray(id.anclas) && minimo > id.anclas.length))
  ) {
    errores.push('identificacion.minimo debe ser un entero entre 1 y el número de anclas');
  }
  if (id.pagina !== undefined && (typeof id.pagina !== 'number' || !Number.isInteger(id.pagina) || id.pagina < 1)) {
    errores.push('identificacion.pagina debe ser un entero >= 1');
  }
  return errores;
}

const TRANSFORMACIONES_RESPALDO = new Set<string>([
  'iban', 'importe_letras', 'fecha_mes_anio', 'nro_desde_calle',
  'identidad_alterna', 'documento_desde_texto',
]);

/** v3.4.0: respaldos — ids existentes, destino distinto del origen, modo y
 *  transformación válidos, sin deps circulares ni ids duplicados. */
function erroresRespaldos(respaldos: unknown, idsCampos: Set<string>): string[] {
  const errores: string[] = [];
  if (!Array.isArray(respaldos)) {
    errores.push('respaldos debe ser un arreglo');
    return errores;
  }
  const idsVistos = new Set<string>();
  respaldos.forEach((r, i) => {
    const donde = `respaldos #${i + 1}`;
    const g = r as Record<string, unknown>;
    if (typeof g !== 'object' || g === null) {
      errores.push(`${donde}: debe ser un objeto`);
      return;
    }
    if (typeof g.id !== 'string' || !g.id) errores.push(`${donde}: falta id`);
    else if (idsVistos.has(g.id)) errores.push(`${donde}: id duplicado`);
    else idsVistos.add(g.id);
    if (!Array.isArray(g.origen) || g.origen.length === 0) {
      errores.push(`${donde}: origen debe ser un arreglo con al menos un campo`);
    } else {
      for (const o of g.origen) {
        if (typeof o !== 'string' || !idsCampos.has(o)) {
          errores.push(`${donde}: origen "${String(o)}" no existe en molde.campos`);
        }
      }
    }
    if (typeof g.destino !== 'string' || !idsCampos.has(g.destino)) {
      errores.push(`${donde}: destino "${String(g.destino)}" no existe en molde.campos`);
    } else if (Array.isArray(g.origen) && g.origen.includes(g.destino)) {
      errores.push(`${donde}: destino no puede ser también origen (cruce circular)`);
    }
    if (typeof g.transformacion !== 'string' || !TRANSFORMACIONES_RESPALDO.has(g.transformacion)) {
      errores.push(`${donde}: transformacion debe ser iban|importe_letras|fecha_mes_anio|nro_desde_calle|identidad_alterna|documento_desde_texto`);
    }
    if (g.modo !== 'sustituir_si_falta' && g.modo !== 'corroborar') {
      errores.push(`${donde}: modo debe ser sustituir_si_falta|corroborar`);
    }
    if (g.obligatorio !== undefined && typeof g.obligatorio !== 'boolean') {
      errores.push(`${donde}: obligatorio debe ser booleano`);
    }
  });
  return errores;
}

/** IDs de campos del molde (para validar campoId/campoIds de las reglas). */
function idsCamposDe(campos: unknown[]): Set<string> {
  const ids = new Set<string>();
  for (const c of campos) {
    const id = (c as Record<string, unknown> | null)?.id;
    if (typeof id === 'string') ids.add(id);
  }
  return ids;
}

/** ID corto y legible para nuevos campos: 'campo_ab12cd'. */
export function nuevoIdCampo(): string {
  return `campo_${Math.random().toString(36).slice(2, 8)}`;
}

/** Umbral único de score "Preciso/Aprobado" (N-6: antes 80 / ≥98 / >98 según la vista). */
export const UMBRAL_APROBADO = 98;
