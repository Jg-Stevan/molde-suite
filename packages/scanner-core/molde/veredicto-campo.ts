// Una sola verdad sobre qué hace imposible un `ok` (regla 2 del AGENTS.md raíz).
//
// Por qué existe este archivo: la regla 2 vivía solo en prosa, y alrededor de ella
// crecieron CUATRO listas de banderas que no coincidían entre sí —
//   · AGENTS.md (regla 2, prosa)     → 7 banderas (no ejecutable)
//   · scripts/verificar-molde.ts     → 5 (le faltaban lectura_degenerada, conf_baja,
//                                      ancla_sin_geometria; agregaba forma_sin_caja a
//                                      propósito, §9.3 de docs/historial/2026-11-24)
//   · Studio verificacion-veredictos.ts → 2 (umbral_al_borde, zona_vacia)
//   · Tamiz molde/edicion.ts         → 3, todas de validación
// `ResultadoCampoUniversal.banderas` es `string[]` sin tipo (universal-types.ts),
// así que el compilador no podía protestar nunca. Inventariado con script sobre los
// .ts/.tsx versionados: 62 literales estáticos + 2 familias dinámicas
// (`si_no_diferencial_*` en el motor, `region_manuscrita_*` en la evaluación de Tamiz).
//
// Límites deliberados: NO se tipa `banderas` como unión (tocaría todo el motor y los
// fixtures golden, y la regla 2 se cumple igual con el predicado); NO se cambia ninguna
// salida del motor aquí. `veredicto-campo.test.ts` falla si alguien empuja una bandera
// nueva y no la declara aquí, que es lo que la prosa no podía garantizar.

import type { ResultadoValidacion } from './universal-types';

/** Una advertencia incumplida y una regla no aplicable no bloquean el documento. */
export function validacionBloquea(v: Pick<ResultadoValidacion, 'ok' | 'aplicable' | 'severidad'>): boolean {
  if (v.ok === false) return (v.severidad ?? 'bloqueante') === 'bloqueante';
  return v.ok === null && v.aplicable !== false;
}

/**
 * Umbral de confianza. Ocho literales `0.5` vivían en el motor con tres
 * tratamientos distintos del `null`: `confFinal === null || confFinal < 0.5`,
 * `(r.conf ?? 1) < 0.5` (que lee «sin confianza» como confianza máxima) y
 * `conf >= 0.5` (el inverso exacto del segundo). El valor sigue donde está —
 * unificar los tratamientos cambia salidas y va en la fase de motor, con conteo
 * delante — pero el NÚMERO ya tiene nombre. Precedente: `CONF_MIN_BANDA`
 * (el módulo de bandas por OCR que se borró con la lectura de una sola pasada).
 */
export const CONF_MIN = 0.5;

/**
 * Banderas que anulan la lectura: si alguna está presente, un `estado === 'ok'` es
 * falso. Son la regla 2 (7) más dos que la prosa no nombra y el código ya emitía:
 *
 * · `sin_confianza_ocr` (motor) — el OCR entregó valor sin reportar confianza. Es
 *   literalmente «no sé cuánto confío en esto»; la regla 2 la describe como `conf_baja`
 *   y el motor las emite por separado, así que la laguna es de documentación.
 * · `forma_sin_caja` (motor) — firma «sí» medida sin caja impresa detectada: la tinta
 *   puede ser texto vecino. No es de la regla 2 sino del arnés (§9.3, CAMBIOS 2026-11-24),
 *   y la decisión era explícitamente «descuenta el SCORE sin tocar veredictos». Entra
 *   porque es la misma afirmación: sin caja no se puede afirmar el estado de la casilla.
 *
 * `ancla_no_encontrada` / `ocr_vacio` / `zona_vacia` / `fallback_no_verificado` las
 * empuja el endurecedor real de la regla (`endurecerFallbackNoVerificado`, llamado
 * desde el pipeline del documento) — el motor ya cumple la regla; lo que faltaba era que el
 * display y la medición la consultaran.
 */
export const BANDERAS_NO_LECTURA: readonly string[] = [
  'ancla_no_encontrada',
  'ocr_vacio',
  'zona_vacia',
  'fallback_no_verificado',
  'lectura_degenerada',
  'conf_baja',
  'ancla_sin_geometria',
  'sin_confianza_ocr',
  'forma_sin_caja',
];

/** La edición del operador marcó el campo. Es a la vez la prueba de que un humano
 *  verificó el valor y la razón por la que las banderas de lectura se perdonan. */
export const BANDERA_EDICION = 'valor_editado_operador';

/**
 * Banderas que afirman algo sobre LA LECTURA MÁQUINA de este valor. Cuando el operador
 * escribe el valor a mano, la lectura ya no existe: la afirmación queda huérfana y hay
 * que retirarla (`apps/tamiz/.../molde/edicion.ts`, fase C).
 */
export const BANDERAS_DE_VALOR: readonly string[] = [
  'ocr_vacio',
  'lectura_degenerada',
  'conf_baja',
  'sin_confianza_ocr',
  'fallback_no_verificado',
  'patron_no_cumple',
  'patron_invalido',
  'valor_es_rotulo',
  'valor_limpiado',
  'valor_cortado',
  'auto_reparado_numero',
  'limpiar_invalido',
  'si_no_ambiguo',
  'desambiguacion_fallida',
  'htr_conf_alta',
  'htr_manual',
  'onnx_segunda_opinion',
  'extraccion_relacional',
  'relacion_ambigua',
  'relacion_sin_candidato',
  'validacion_fallida',
  'validacion_no_evaluable',
  'validacion_advertencia',
  'respaldo_sustituye',
  'respaldo_corroborado',
  'respaldo_discrepa',
  'respaldo_obligatorio_ausente',
  'ancla_respaldo',
];

/**
 * Banderas que afirman algo sobre LA CAJA, la tinta o la página. Sobreviven a la
 * edición: siguen siendo verdad sobre el papel aunque el valor sea humano, y la
 * regla 4 (toda revisión explicable) las necesita para decir POR QUÉ la zona es
 * dudosa. `ancla_no_encontrada` y `zona_vacia` están en esta lista y en
 * BANDERAS_NO_LECTURA a propósito: preguntan cosas distintas (una anula un `ok`,
 * la otra sobrevive a una corrección).
 */
export const BANDERAS_DE_EVIDENCIA: readonly string[] = [
  'ancla_no_encontrada',
  'ancla_solo_textual',
  'ancla_sin_geometria',
  'ancla_colision',
  'ancla_inferida',
  'ancla_consensuada',
  'ancla_fuera_de_zona',
  'anclas_discrepantes',
  'etiqueta_compartida',
  'zona_vacia',
  'zona_invalida',
  'sin_rect',
  'forma_sin_caja',
  'forma_borrosa',
  'forma_discrepa',
  'marca_forma',
  'trazos_insuficientes',
  'umbral_al_borde',
  'firma_ausente',
  'firma_dudosa',
  // El pie de la hoja quedó fuera de la foto (§C, 2026-12-04) o la caja declarada y la
  // raya impresa no describen la misma franja (#3). Afirmaciones sobre la CAJA: el motor
  // ya dicta `requiere_revision` / rechazo al emitirlas, así que no entran en
  // `BANDERAS_NO_LECTURA` — declaradas para que el censo del paquete sea cerrado.
  'recorte_fuera_de_encuadre',
  'recorte_declarado_incoherente',
  'pagina_faltante',
  'posible_pagina_equivocada',
];

/** Banderas de PROCEDENCIA: dicen de dónde salió la lectura (proyectada, respaldada,
 *  rescatada, inferida por geometría), no que falte. No anulan un `ok` — eso lo hace
 *  `BANDERAS_NO_LECTURA` — pero tienen que estar declaradas para que el censo del
 *  paquete sea cerrado y un informe pueda exigir la prueba. Censo del juntado
 *  2026-12-04: las 21 vivían en el motor de la receta sin pasar por aquí.
 *
 *  DEUDA que deja esta lista, medida pero no resuelta: `lectura_inferida`,
 *  `lectura_inferida_patron`, `lectura_repetida` y `rescate_sin_corroborar` describen
 *  un valor que nadie leyó del papel, y la regla del dueño dice que eso es
 *  `requiere_revision`, nunca `ok`. Moverlas a `BANDERAS_NO_LECTURA` cambia veredictos
 *  y las cifras publicadas del corpus: va como tarea propia, no colada en un merge. */
export const BANDERAS_DE_PROCEDENCIA: readonly string[] = [
  // Dónde se buscó (geometría del recorte y de la banda).
  'zona_proyectada',
  'ubicacion_aproximada',
  'encuadre_ajustado',
  'banda_recortada_a_la_fila',
  'banda_de_linea_vacia',
  'franja_rotulo_invalida',
  'anclas_de_la_pagina_ausentes',
  'arnes_geometria_insuficiente',
  'arnes_escala_por_recorte',
  'recorte_por_escala',
  // Rótulo compartido con un campo vecino o tomado de otra fuente.
  'rotulo_hermanado',
  'valor_de_respaldos',
  'respaldo_sin_ancla_propia',
  // Lectura no directa.
  'lectura_inferida',
  'lectura_inferida_patron',
  'lectura_repetida',
  'rescate_sin_corroborar',
  // Tinta y rúbrica.
  'rubrica_detectada',
  'rubrica_sin_anclas',
  'rubrica_fuera_de_banda',
  'rubrica_poco_aislada',
  'firma_fuera_de_papel',
  // Ancla local de tinta (plan `stoic-lake-swan`): la caja la afirmó la impresión del
  // propio papel. `confirmado` = el papel COINCIDE con la caja del molde (no se movió
  // nada, pero ya no es plantilla y se puede medir).
  'recorte_confirmado_por_papel',
  'recorte_guiado_por_regla',
  'recorte_guiado_por_caja',
  // Guía de renglón (r16, default off hasta el gate): la `y` de un campo de texto que
  // cayó a plantilla la fijó la BANDA DE RENGLÓN impresa del grupo (`guia-renglon.ts`).
  // `confirmado` = el renglón coincide con la caja declarada (no se movió, hay testigo);
  // `guiado` = la caja se movió solo en `y` (|Δ| en `recorteDelta`). Procedencia: la
  // geometría no afirma `ok` (`ancla_no_encontrada` se queda, regla 7).
  'recorte_confirmado_por_renglon',
  'recorte_guiado_por_renglon',
  // Reescalado de zonas (2026-12-08): la lectura salió del recorte de ESTA zona
  // amplificado a 1900 px, no del mapa de la página. Es procedencia, no duda:
  // informa de dónde salió el valor y no anula un `ok`.
  'zona_reescalada',
];

/** Lo mínimo que necesita el predicado. Estructural a propósito: `ResultadoCampoUniversal`
 *  y `ResumenMoldeCampo` (dominio/types.ts) son tipos distintos con los mismos campos, y
 *  este archivo no debe importar el motor para poder testearse solo. */
export interface EvidenciaDeCampo {
  estado: string;
  banderas?: readonly string[] | null;
  conf?: number | null;
  origen?: string | null;
}

function presentes(banderas: readonly string[] | null | undefined, lista: readonly string[]): string[] {
  if (!banderas) return [];
  // Se itera la lista, no el campo: el orden canónico hace que dos corridas del
  // mismo documento produzcan el mismo texto, sin depender de en qué orden el
  // motor empujó sus banderas (diff medible, regla 5c).
  return lista.filter((b) => banderas.includes(b));
}

/** ¿Un humano verificó y corrigió el valor? v3.4.0 lo señala de dos formas: la
 *  bandera de edición y `origen === 'operador'` (universal-types.ts:664). */
export function corregidoPorOperador(c: EvidenciaDeCampo): boolean {
  return c.origen === 'operador' || (c.banderas ?? []).includes(BANDERA_EDICION);
}

/** Las banderas que contradicen un `ok`, en el orden de BANDERAS_NO_LECTURA. */
export function motivosContraOk(c: EvidenciaDeCampo): string[] {
  return presentes(c.banderas, BANDERAS_NO_LECTURA);
}

/** ¿Se puede AFIRMAR `ok`? Un valor corregido por el operador deja de ser una
 *  lectura del motor: perdonar sus banderas es lo que impide que un documento ya
 *  revisado quede atrapado en revisión (regla 5b). */
export function nuncaOk(c: EvidenciaDeCampo): boolean {
  return !corregidoPorOperador(c) && motivosContraOk(c).length > 0;
}

/** `ok` genuino: estado afirmativo, sin bandera de no-lectura y sin corrección
 *  humana pendiente de explicar. Es lo que debe contar un harness de medición. */
export function lecturaVerificada(c: EvidenciaDeCampo): boolean {
  return c.estado === 'ok' && !nuncaOk(c);
}

/** Campo `ok` cuya confianza no llegó (null) o se quedó bajo `CONF_MIN`. Va aparte
 *  del conteo de banderas porque `conf_baja` no siempre acompaña a
 *  `sin_confianza_ocr` (:1640 se emite con valor, :1745 con confianza medida). */
export function sinConfianza(c: EvidenciaDeCampo): boolean {
  return c.conf === null || c.conf === undefined || c.conf < CONF_MIN;
}
