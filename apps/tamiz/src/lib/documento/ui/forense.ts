// FORENSE de las FILAS y de la PÁGINA (ronda #37, F1.4) — módulo PURO: tipos del
// dominio y strings, cero `window`, cero React (el mismo criterio de `banner.ts`,
// así se prueba sin DOM).
//
// Aquí vive lo que Tamiz sabía y callaba: el informe de auditoría tuvo que leer
// `fuente`, `ratio` y `origenQuad` conectando el teléfono por CDP porque la
// pantalla no los decía. Las REGLAS (qué se pinta, qué delta, qué insignia) están
// en `scanner-core/molde/presentacion.ts` y se comparten con Molde Studio; lo que
// se añade acá son solo las PALABRAS con las que Tamiz las nombra.

import type {
  ResumenMoldeDocumento,
  ResumenMoldeCampo,
} from '@molde-suite/scanner-core/dominio/types';
import {
  chipEncuadre,
  filasMedicionBruta,
  insigniaUbicacion,
  pct,
  rotuloRecorte,
} from '@molde-suite/scanner-core/molde/presentacion';
import { fuenteEvidenciaLegible } from '@molde-suite/scanner-core/molde/evidencia';

/** Nombre legible de la FUENTE del rect (la tabla del overlay, 2026-11-30). Se
 *  necesita PODER NOMBRAR «posición de plantilla»: es justo la que jamás se pinta
 *  y la que el dueño tenía que adivinar porque Tamiz no la decía. */
const FUENTE_LEIBLE: Record<NonNullable<ResumenMoldeCampo['fuente']>, string> = {
  ancla: 'ancla leída',
  respaldo: 'ancla de respaldo',
  fija: 'zona fija',
  tinta: 'rúbrica medida',
  arnes: 'proyectada por arnés',
  referencia: 'posición de plantilla',
};

/** Fuente del rect en palabras del dueño; `null` si el campo no la declara.
 *  Expuesto para el diagnóstico de corrida (2026-12-07). */
export function fuenteLegible(fuente: ResumenMoldeCampo['fuente']): string | null {
  return fuente ? FUENTE_LEIBLE[fuente] : null;
}

/** Banderas del motor que explican un veredicto. Solo se escriben las que el
 *  motor EMITIÓ (nunca se inventa una); las no listadas salen tal cual. */
const BANDERA_LEIBLE: Record<string, string> = {
  ancla_no_encontrada: 'ancla no encontrada',
  umbral_al_borde: 'umbral al borde',
  zona_vacia: 'zona vacía',
  rubrica_detectada: 'rúbrica detectada',
  firma_dudosa: 'firma dudosa',
  arnes_geometria_insuficiente: 'geometría insuficiente',
  // Plan 2026-12-04 §C: la caja de tinta proyectada pide hoja que la foto no
  // tiene. No es «firma ausente»: es un encuadre que no llega al pie.
  recorte_fuera_de_encuadre: 'fuera de encuadre (hoja cortada)',
  // ...y cuando el corte lo afirma la ESCALA del afín (arnés poco confiable), no la
  // proyección de la caja. El operador necesita saber qué evidencia hay detrás.
  recorte_por_escala: 'hoja cortada (medida por escala del papel)',
  // FASE 2 (plan `stoic-lake-swan`): la caja la puso la IMPRESIÓN del propio papel —
  // la raya sobre la que se firma (una sola línea) o el recuadro entre dos rayas.
  // Es la evidencia más fuerte que hay y por eso manda sobre la proyección global.
  recorte_guiado_por_regla: 'recorte apoyado en la raya impresa del papel',
  recorte_guiado_por_caja: 'recorte encuadrado por el recuadro impreso',
  // El recuadro impreso cae donde el molde ya ponía la caja: no se movió nada, pero la
  // franja tiene testigo del papel y por eso se midió (2026-12-09).
  recorte_confirmado_por_papel: 'el recorte declarado lo confirma el papel',
  // El papel y el molde no describen la misma franja (|delta| > 0,12): se sigue el
  // papel, pero el mapa está mal puesto y hay que mirarlo. Nunca se certifica solo.
  recorte_declarado_incoherente: 'el recorte declarado no coincide con el papel',
  // r16 — la `y` de un campo de TEXTO la fija la banda de renglón IMPRESA del grupo
  // (guía de renglón). Procedencia, no veredicto: la lectura sigue sujeta a patrón y
  // confianza, y `ancla_no_encontrada` no se retira (regla 7).
  recorte_guiado_por_renglon: 'recorte guiado por el renglón impreso del papel',
  recorte_confirmado_por_renglon: 'el recorte declarado lo confirma el renglón impreso',
  rotulo_hermanado: 'rótulo hermanado',
  zona_proyectada: 'zona proyectada',
  // REGLA 7 de AGENTS.md: lo inferido se nombra como inferido. Estas cuatro
  // banderas son las que el motor ponía en un campo que aún cerraba 'ok' con
  // chip verde (medido: `datos_receptor` = «N2 Recibo: REC-2026-0187», el rótulo
  // vecino leído como valor). Hoy llegan como `requiere_revision` y la fila tiene
  // que decir POR QUÉ, no solo que falta.
  ancla_inferida: 'posición inferida (arnés) — no se leyó el rótulo',
  lectura_inferida_patron: 'lectura rescatada por patrón — no es lectura directa',
  // El motor lee texto impreso con UNA sola pasada de OCR: si la banda cortó la
  // línea, el valor es un fragmento y no se certifica.
  valor_cortado: 'la banda cortó la línea: el valor puede estar incompleto',
  etiqueta_compartida: 'etiqueta repetida en el papel: cada campo midió su propia zona',
  lectura_repetida: 'el OCR repitió el mismo trozo — el valor no es limpio',
  lectura_inferida: 'NO LEÍDO: el motor lo infirió, hay que confirmarlo',
  // ---- El resto de señales que el motor EMITE y que llegaban en crudo (:snake)
  // `rotulo_hermano` y `valor_de_respaldos` no las emite hoy el motor
  // (`universal-engine.ts:2579-2580` las lista por si una pasada futura las
  // escribe); van nombradas ya para que no salgan en crudo si aparecen.
  rotulo_hermano: 'el valor es el rótulo hermano',
  valor_de_respaldos: 'valor tomado de las anclas de respaldo',
  conf_baja: 'confianza por debajo del piso',
  sin_confianza_ocr: 'el OCR no reportó confianza',
  ocr_vacio: 'el OCR no devolvió texto',
  patron_no_cumple: 'el valor no cumple el patrón del campo',
  patron_invalido: 'patrón del molde ilegible',
  limpiar_invalido: 'la limpieza del valor falló',
  valor_limpiado: 'valor normalizado (se quitó ruido)',
  valor_es_rotulo: 'se leyó el rótulo en lugar del valor',
  auto_reparado_numero: 'número reparado por coincidencia con el escrito',
  ancla_respaldo: 'ancla de respaldo, no la principal',
  ancla_solo_textual: 'ubicado solo por texto, sin geometría',
  ancla_colision: 'dos anclas reclamaron la misma zona',
  ancla_fuera_de_zona: 'el ancla cayó fuera de su zona',
  // FASE F2d (v3.5.0): rescate del ancla FUERA del faro. La primera la pone el resolver
  // (hay lectura, no hay posición confirmada); la segunda la pone la pasada final que
  // niega el `ok` cuando nada independente corrobora el valor — el falso positivo medido
  // en `pag-01`: `forma_pago` devolvía el valor de la fila vecina (`<fecha_pago>`) a conf 0,96.
  ancla_rescatada_fuera_de_faro: 'rótulo recuperado fuera del faro: lectura sin posición confirmada',
  rescate_sin_corroborar: 'el valor rescatado no lo corrobora nada: podría ser el de la fila vecina',
  rescate_banda_fuera_de_fila: 'la banda del rótulo rescatado cayó en otra fila: la corroboración no vale aquí',
  ancla_consensuada: 'ancla acordada por votación',
  anclas_discrepantes: 'las anclas no coinciden entre sí',
  anclas_de_la_pagina_ausentes: 'faltan las anclas de esta página',
  respaldo_sustituye: 'el valor viene de un respaldo',
  respaldo_sin_ancla_propia: 'el campo no encontró su propio rótulo: el valor llega derivado de otro y su posición no está confirmada',
  respaldo_obligatorio_ausente: 'falta el ancla de respaldo obligatoria',
  fallback_no_verificado: 'posición de plantilla sin verificar',
  sin_rect: 'no se pudo resolver la caja',
  zona_invalida: 'zona inválida',
  franja_rotulo_invalida: 'la franja del rótulo no es válida',
  relacion_ambigua: 'la relación entre anclas es ambigua',
  relacion_sin_candidato: 'ningún candidato para la relación',
  extraccion_relacional: 'valor tomado por relación con otra ancla',
  desambiguacion_fallida: 'no se pudo desambiguar el ancla',
  // Ronda #44 (banda de la fila) y F2d (v3.5.0): las cuatro se emitían desde el
  // 2026-12-03 y salían crudas a la pantalla. El escáner de `forense-fila.test.ts`
  // las tenía que haber cazado el día que se escribieron; no lo hizo porque la
  // suite de Tamiz no estaba en el gate que se corría (fila #55 de `docs/CAMBIOS.md`).
  ancla_sin_geometria: 'el ancla es solo texto: no hay caja que respalde el trazo',
  banda_de_linea_vacia: 'la fila del rótulo está vacía a su derecha: ahí no se lee el valor',
  banda_recortada_a_la_fila: 'la holgura declarada salía de la fila y se recortó a su ancho',
  lectura_degenerada: 'lectura de uno o dos caracteres: ruido de OCR, no un valor',
  encuadre_ajustado: 'caja ajustada al encuadre',
  arnes_escala_por_recorte: 'escala del arnés estimada por recorte',
  trazos_insuficientes: 'menos trazo del que pide la firma',
  rubrica_sin_anclas: 'sin anclas para ubicar la rúbrica',
  rubrica_poco_aislada: 'la rúbrica no está aislada',
  // ---- Firmas y formas (medición de tinta)
  firma_con_tinta: 'la caja tiene trazo por encima del umbral',
  firma_pendiente: 'firma obligatoria aún sin firmar',
  firma_ausente_opcional: 'firma opcional ausente',
  // Medido 2026-12-04: las dos cajas que cerraban `firma_con_tinta` estaban sobre sombra de
  // hoja y escritorio (negro del fondo 0,55 y 0,97), no sobre papel. La densidad de tinta no
  // significa nada si el fondo no es papel, así que la caja va a revisión y se nombra aquí.
  firma_fuera_de_papel: 'la caja no cayó sobre papel: la «tinta» es sombra o fondo',
  rubrica_fuera_de_banda: 'la rúbrica cayó fuera de su banda',
  forma_borrosa: 'trazo borroso, no decide firma',
  forma_sin_caja: 'trazo sin recuadro que lo acote',
  forma_discrepa: 'la casilla contradice lo leído',
  marca_forma: 'casilla marcada',
  firma_ausente: 'firma ausente',
  si_no_ambiguo: 'sí/no ambiguo',
  htr_manual: 'manuscrito: siempre va a humano',
  validacion_fallida: 'la validación aritmética no cuadra',
  validacion_no_evaluable: 'no se puede validar (faltan piezas)',
  validacion_advertencia: 'la validación adicional no cuadra (advertencia, no bloqueante)',
  posible_pagina_equivocada: 'quizá pertenece a otra página',
  ubicacion_aproximada: 'ubicación aproximada',
};

/** Banderas con un DATO INSERTO en el nombre (`si_no_diferencial_${lado}` del motor):
 *  no se enumeran, se nombran por patrón — el valor es parte del mensaje. */
const BANDERA_PATRON: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^si_no_diferencial_(si|no)$/, (m) => `sí/no por delta de tinta: ganó ${m[1] === 'si' ? 'SÍ' : 'NO'}`],
];

function nombreBandera(b: string): string {
  if (BANDERA_LEIBLE[b]) return BANDERA_LEIBLE[b];
  for (const [re, f] of BANDERA_PATRON) {
    const m = b.match(re);
    if (m) return f(m);
  }
  return b;
}

/** Banderas → palabras, en el MISMO orden recibido y sin inventar las ausentes
 *  (una desconocida sale cruda). Expuesto para el diagnóstico de corrida
 *  (2026-12-07). */
export function banderasLegibles(banderas: readonly string[] | null | undefined): string[] {
  return (banderas ?? []).map(nombreBandera);
}

/** EVIDENCIA AJUSTADA A LA PALABRA (v3.7.0, plan de autonomía fila #110): la línea
 *  que dice de dónde salió la lectura — pasada global, segunda pasada o sin
 *  lectura — y cuántas palabras la sostienen. `null` en corridas anteriores
 *  (acta sin `evidencia`): la fila no se ensucia con un «sin dato». */
export function evidenciaLegible(c: ResumenMoldeCampo): string | null {
  const e = c.evidencia;
  if (!e) return null;
  const partes = [fuenteEvidenciaLegible(e.fuenteEvidencia)];
  if (e.bboxesPalabras.length > 0) {
    partes.push(e.bboxesPalabras.length === 1 ? '1 palabra' : `${e.bboxesPalabras.length} palabras`);
  }
  return partes.join(' · ');
}

/** ORIGEN del quad de recorte (ronda #37, defecto 1 del informe): «identidad» es
 *  la respuesta a «¿se corrigió la perspectiva?» — NO se corrigió. */
const ORIGEN_QUAD_LEIBLE: Record<string, string> = {
  identidad: 'cuadro SIN rectificar (la foto entera)',
  detector: 'cuadro detectado (bordes)',
  auto: 'cuadro rectificado',
  manual: 'cuadro trazado a mano',
};

/** Línea FORENSE de una fila del molde: cómo se ubicó y qué midió el motor. `null`
 *  = corrida anterior a la ronda #37 (acta sin ninguna de estas claves): la fila
 *  no se ensucia con un «sin dato» en cada campo. */
export function detalleForense(c: ResumenMoldeCampo): string | null {
  const banderas = (c.banderas ?? []).map(nombreBandera);
  if (!c.fuente && !c.rect && typeof c.ratio !== 'number' && !banderas.length) return null;
  const partes: string[] = [
    c.fuente ? FUENTE_LEIBLE[c.fuente] : 'ubicación sin resolver',
  ];
  if (typeof c.ratio === 'number') {
    // El UMBRAL solo significa algo en FIRMAS: es la densidad que decide si hay
    // trazo. En texto/presencia `ratio` es densidad informativa, y decir «vs
    // umbral» le daría al dueño un criterio de veredicto que el motor no aplica.
    partes.push(
      c.tipo === 'firma' && typeof c.umbral === 'number'
        ? `tinta ${pct(c.ratio)} vs umbral ${pct(c.umbral)}`
        : `tinta ${pct(c.ratio)}`,
    );
  }
  for (const f of filasMedicionBruta(c)) {
    // De la nota de Studio («Mismos filtros, sin descontar el rótulo · delta …»)
    // se toma solo el DELTA: es el número, y la frase completa no cabe en una
    // fila de teléfono.
    const delta = f.nota.match(/delta \S+/)?.[0];
    partes.push(`${f.etiqueta.toLowerCase()} ${f.valor}${delta ? ` · ${delta}` : ''}`);
  }
  if (typeof c.candidatos === 'number') partes.push(`${c.candidatos} trazo(s)`);
  if (c.rect) partes.push(`caja ${c.rect.w.toFixed(2)}×${c.rect.h.toFixed(2)}`);
  const ins = insigniaUbicacion(c);
  if (ins) partes.push(ins.toLowerCase());
  // v3.7.0 (plan de autonomía): la procedencia de la lectura entra en la línea
  // forense SOLO cuando no es la pasada global — lo normal no ensucia la fila
  // (mismo criterio de las banderas: se nombra la excepción, no el ruido).
  // Decisión por la fuente TIPADA, no por substring del texto legible.
  if (c.evidencia && c.evidencia.fuenteEvidencia !== 'ocr_global') {
    partes.push(evidenciaLegible(c) ?? '');
  }
  if (banderas.length) partes.push(banderas.join(' · '));
  return partes.filter((p) => p.length > 0).join(' · ');
}

/** Líneas de la FRANGA GEOMÉTRICA de la página — equivalente Tamiz de
 *  `lineasArnes` de Studio. Cada línea es UNA señal medida; ausencia de señal =
 *  ninguna línea (silencio, no ceros). */
export function lineasGeometria(
  g: NonNullable<ResumenMoldeDocumento['geometria']>,
): string[] {
  const out: string[] = [];
  if (g.origenQuad) out.push(ORIGEN_QUAD_LEIBLE[g.origenQuad] ?? `cuadro: ${g.origenQuad}`);
  const chip = chipEncuadre(g.encuadre);
  if (chip) out.push(chip);
  if (g.arnes) {
    const a = g.arnes;
    const partes = [
      `${a.anclas} anclas`,
      typeof a.confProyeccion === 'number' ? `conf ${a.confProyeccion.toFixed(2)}` : null,
      typeof a.rescatados === 'number' ? `rescatados ${a.rescatados}` : null,
      typeof a.residuo === 'number' ? `residuo ${a.residuo.toFixed(3)}` : null,
      typeof a.votosRef === 'number' ? `votos ${a.votosRef}` : null,
    ].filter((x): x is string => Boolean(x));
    out.push(`arnés: ${partes.join(' · ')}`);
  }
  if (g.recorte?.recortada) {
    const rec = rotuloRecorte(g.recorte.lados);
    if (rec) out.push(rec);
  }
  return out;
}
