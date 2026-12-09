// §4 (REGLA DE ORO — plan cierre 2 agentes, 2026-11-26) — DECISIÓN PURA de
// auto-guardado. La regla recalcada por el dueño:
//
//   «Si un documento es LEGIBLE y cuenta con TODOS los datos obligatorios,
//    SE GUARDA AUTOMÁTICAMENTE. Sin toque del operador.»
//
// F3 (2026-12-05, 3 estados): la decisión deja de comparar literales de
// estado. Recibe los DATOS que el productor calcula junto al veredicto —
// `legible`, `requiereRevision`, `procesadaVacia` y el resumen del molde — y
// el estado mostrado (`DATOS_FALTANTES` / `ENVIADA` / `DOCUMENTO_NO_RECONOCIDO`)
// es una proyección de esos mismos datos:
//
//   legible=false                        → DOCUMENTO_NO_RECONOCIDO
//   legible=true + requiereRevision=true → DATOS_FALTANTES
//   legible=true + requiereRevision=false→ ENVIADA (auto-guardado)
//
// Esta función es PURA (sin store, sin bridge, sin window) para que los tests
// del plan §4 corran en bun test sin navegador:
//  (1) documento legible sin pendientes → guarda solo;
//  (2) legible pero con UN obligatorio faltante → NO guarda solo;
//  (3) ilegible o con revisión pendiente → NO guarda solo;
//  (4) multipágina: lote 2/2 válido → auto-guardado (una sola vez — el
//      llamador del store garantiza el «una sola fila»).

import { ocrTextIsValid } from '@molde-suite/scanner-core/core/ocr';
import type {
  Documento,
  EstadoDocumento,
  ResumenMoldeDocumento,
  ResumenMoldeCampo,
} from '@molde-suite/scanner-core/dominio/types';

/** Motivos HONESTOS de NO auto-guardado (telemetría/aviso del operador). */
type MotivoNoAutoGuardado =
  | 'FLAG_APAGADA'
  | 'NO_LEGIBLE'
  | 'REQUIERE_REVISION'
  | 'OBLIGATORIO_FALTANTE'
  | 'RELACION_AMBIGUA'
  | 'SIN_TINTA'
  | 'SIN_EVIDENCIA_DE_CAMPOS'
  // v2.7.0 — estándares declarados por el molde (`meta.politica`).
  | 'AUTO_GUARDADO_DESHABILITADO'
  | 'SCORE_BAJO';

/** Los DATOS que deciden el auto-guardado (el productor los calcula y luego
 *  proyecta el estado — `real-core-bridge.ts` → `construirActa`). */
export interface EntradaAutoGuardado {
  /** El OCR devolvió una lectura utilizable. */
  legible: boolean;
  /** El veredicto pide revisión visible aunque haya lectura. */
  requiereRevision: boolean;
  /** Foto procesada sin tinta (warp degenerado) — acta «sin tinta». */
  procesadaVacia?: boolean;
  /** Resumen del motor universal (presente cuando un molde evaluó el acta).
   *  OJO: si `enrutado !== true` el resumen es ADITIVO — sus obligatorios NO
   *  son los del veredicto y NO bloquean la regla. */
  evaluacionMolde?: ResumenMoldeDocumento | null;
}

/** Proyecta un acta a los datos de la decisión. Los hosts viejos sin los
 *  campos calculados caen a la lectura del OCR y al estado. */
export function datosDeActa(acta: Documento): EntradaAutoGuardado {
  return {
    legible: acta.legible ?? ocrTextIsValid(acta.ocrTexto),
    requiereRevision: acta.requiereRevision ?? acta.status !== 'ENVIADA',
    procesadaVacia: acta.procesadaVacia,
    evaluacionMolde: acta.evaluacionMolde,
  };
}

export interface DecisionAutoGuardado {
  /** true = el llamador debe correr registrarEnvio + banner ENVIADA. */
  autoEnviar: boolean;
  /** Por qué NO (null cuando autoEnviar). Motivo honesto para el log/UI. */
  motivo: MotivoNoAutoGuardado | null;
}

/** ¿El campo obligatorio está PRESENTE y VÁLIDO (definición §4)?
 *  · estado 'ok' → válido (lectura verificada).
 *  · Manuscrito (firma/htr) con TINTA medida (`tinta === true`, semáforo
 *    v1.5.1) → válido por evidencia de trazo: un manuscrito jamás queda
 *    'ok' por diseño (P4 en `lessons/INDEX.md`), pero su PRESENCIA está medida —
 *    «sin obligatorios vacíos» se cumple.
 *  · Banda `relacion_ambigua` → NUNCA válido (excepción explícita §4:
 *    el motor no pudo escoger — requiere humano).
 *  · Resto (no_encontrado / requiere_revision sin tinta) → NO válido. */
export function obligatorioValido(c: ResumenMoldeCampo): boolean {
  if ((c.banderas ?? []).includes('relacion_ambigua')) return false;
  if (c.estado === 'ok') return true;
  const esManuscrito = c.tipo === 'firma' || c.htr === true;
  return esManuscrito && c.tinta === true;
}

/** ¿La acta es LEGIBLE según §4? (todos los obligatorios presentes/válidos
 *  + sin tinta vacía). Exportada para que la edición §5 reúsa la MISMA
 *  definición al decidir el auto-guardado tras corregir un campo. */
export function esLegible(entrada: EntradaAutoGuardado): boolean {
  return decidirAutoGuardado(entrada, true).autoEnviar;
}

/**
 * T3 (matiz V5, plan PLAN-AGENTE-V6 2026-11-26) — ¿procede el ARCHIVADO
 * automático de la captura cuando el auto-guardado NO se ejecuta?
 *  · ENVIADA → NO: el envío ya estampa su propia fila; duplicar la evidencia
 *    crearía dos filas para el mismo documento.
 *  · Cualquier otro estado → SÍ («aceptar y guardar automáticamente las
 *    imágenes», doctrina del dueño 2026-11-26: la evidencia no se pierde).
 *    Con 3 estados, la antigua `EN_REVISION_HUMANA` vive dentro de
 *    `DATOS_FALTANTES`: el operador decide repetir/revisar, pero la foto ya
 *    no se pierde. Función PURA: el store la consulta en ambos flujos.
 */
export function procedeArchivadoAutomatico(status: EstadoDocumento): boolean {
  return status !== 'ENVIADA';
}

/**
 * DECISIÓN §4 — ¿esta acta SE GUARDA SOLA (registrarEnvio → ENVIADA)?
 * · Excepciones (jamás): ilegible, revisión pendiente, `relacion_ambigua`,
 *   actas sin tinta, flag apagado.
 * · Con el molde como VEREDICTO (`enrutado: true`): los obligatorios del
 *   resumen son la autoridad — faltantes o algún obligatorio sin lectura o
 *   tinta → NO legible.
 * · Con resumen ADITIVO o sin molde: la lectura manda — legible y sin
 *   revisión pendiente → auto-envío.
 */
export function decidirAutoGuardado(
  entrada: EntradaAutoGuardado,
  autoGuardado: boolean,
): DecisionAutoGuardado {
  if (!autoGuardado) return { autoEnviar: false, motivo: 'FLAG_APAGADA' };
  if (!entrada.legible) return { autoEnviar: false, motivo: 'NO_LEGIBLE' };
  if (entrada.procesadaVacia === true) return { autoEnviar: false, motivo: 'SIN_TINTA' };

  const resumen = entrada.evaluacionMolde ?? null;
  const esVeredictoDelMolde = resumen?.enrutado === true;

  if (!esVeredictoDelMolde) {
    return entrada.requiereRevision
      ? { autoEnviar: false, motivo: 'SIN_EVIDENCIA_DE_CAMPOS' }
      : { autoEnviar: true, motivo: null };
  }

  // Veredicto del MOLDE: los campos del resumen son la autoridad.
  // v2.7.0 — la política del molde manda dentro de su propio veredicto.
  if (resumen.politica?.autoGuardado === false)
    return { autoEnviar: false, motivo: 'AUTO_GUARDADO_DESHABILITADO' };
  if (
    typeof resumen.politica?.scoreMinimo === 'number' &&
    resumen.score < resumen.politica.scoreMinimo
  )
    return { autoEnviar: false, motivo: 'SCORE_BAJO' };
  const campos = resumen.campos ?? [];
  for (const c of campos) {
    if (!c.obligatorio) continue;
    if ((c.banderas ?? []).includes('relacion_ambigua'))
      return { autoEnviar: false, motivo: 'RELACION_AMBIGUA' };
    if (!obligatorioValido(c)) return { autoEnviar: false, motivo: 'OBLIGATORIO_FALTANTE' };
  }
  if (resumen.obligatoriosFaltantes.length > 0)
    return { autoEnviar: false, motivo: 'OBLIGATORIO_FALTANTE' };
  if (entrada.requiereRevision) return { autoEnviar: false, motivo: 'REQUIERE_REVISION' };
  return { autoEnviar: true, motivo: null };
}
