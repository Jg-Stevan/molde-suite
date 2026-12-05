// Volcado CRUDO de la capa OCR para comprobación humana (pedido del dueño
// 2026-12-04: «necesito comprobarlo por mí mismo, ¿por qué salta la palabra a
// otro renglón?»).
//
// QUIÉN PARTE LA FILA: la capa del editor se mide con el motor ELEGIBLE
// (`useCapaOcr`), y cada uno reparte las líneas a su manera. PP-OCRv6-Small
// (`litert-ocr` 0.2.2, `ocr-client.ts`) saca UNA LÍNEA POR CAJA DETECTADA — la
// propia librería advierte que «a table row or a label and its value can come
// out as separate lines»; Tesseract 4.0.0_fast psm3 (`ocr-tesseract.ts`) hace
// análisis de layout y suele devolver el renglón visual UNIDO. No hay agrupación
// nuestra: `lineasDesdeBlocksTesseract` solo normaliza (confianza, bbox =
// min/máximo entre la caja de línea del motor y sus palabras, orden por y/x).
// Por eso con LiteRT el valor de un renglón rayado sale en línea OCR aparte
// aunque comparta fila visual («Fecha de pago:» es una línea y «05/02/2026» es la
// siguiente), y por eso `resto_linea` y `siguiente_linea` fallan y hay que leer
// por zona en delta.
//
// La cabecera del volcado declara el motor y su reparto: el dueño comprueba CON
// QUÉ se midió, no solo QUÉ se midió.
//
// Puro (sin DOM): consume `LineaOcr` con bboxes en px del espacio del OCR.

import type { LineaOcr, PalabraOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { MOTOR_LITERT } from './ocr-motor';

export interface VecinaMismaFila {
  /** Índice de línea OCR (0-based) de la palabra vecina. */
  linea: number;
  palabra: number;
  texto: string;
  /** Píxeles libres entre el borde derecho de la vecina y el inicio de esta línea. */
  huecoPx: number;
  /** Espaciado mediano entre palabras de la línea vecina (el «normal» de esa fila). */
  espaciadoNormalPx: number;
  /** alto de esta línea / alto de la línea vecina (1 = mismo tamaño de caja). */
  ratioAltura: number;
}

export function solapeVertical(a: [number, number, number, number], b: [number, number, number, number]): number {
  return Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
}

/** Mediana de los huecos entre palabras consecutivas de una línea (0 si tiene ≤1). */
export function espaciadoMediano(linea: LineaOcr): number {
  const huecos: number[] = [];
  for (let j = 1; j < linea.palabras.length; j += 1) {
    huecos.push(linea.palabras[j].bbox[0] - linea.palabras[j - 1].bbox[2]);
  }
  if (huecos.length === 0) return 0;
  const ordenados = [...huecos].sort((x, y) => x - y);
  const mid = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 ? ordenados[mid] : Math.round((ordenados[mid - 1] + ordenados[mid]) / 2);
}

/**
 * Borde izquierdo REAL del texto: la caja de línea del motor puede arrancar
 * antes que su primera palabra (mide 297 contra 325 en el valor del renglón
 * rayado), y ese recorte falsearía el hueco hasta la vecina.
 */
function inicioTexto(linea: LineaOcr): number {
  for (const w of linea.palabras) {
    if (w.texto.trim()) return w.bbox[0];
  }
  return linea.bbox[0];
}

/**
 * La palabra que TERMINA antes de empezar esta línea y comparte su fila visual
 * (solape vertical > 50 % de la altura de esta línea). Es la evidencia de que
 * el motor partió una fila visual en dos líneas OCR: el hueco hasta esa vecina
 * suele ser varias veces el espaciado normal y la caja de esta línea, más baja.
 */
export function vecinaMismaFila(lineas: LineaOcr[], i: number): VecinaMismaFila | null {
  const l = lineas[i];
  if (!l || l.palabras.length === 0) return null;
  const alto = Math.max(1, l.bbox[3] - l.bbox[1]);
  const x0 = inicioTexto(l);
  let mejor: { j: number; k: number; fin: number } | null = null;
  for (let j = 0; j < lineas.length; j += 1) {
    if (j === i) continue;
    const otra = lineas[j];
    if (solapeVertical(otra.bbox, l.bbox) <= alto * 0.5) continue;
    for (let k = 0; k < otra.palabras.length; k += 1) {
      const fin = otra.palabras[k].bbox[2];
      if (fin > x0) continue;
      if (!mejor || fin > mejor.fin) mejor = { j, k, fin };
    }
  }
  if (!mejor) return null;
  const vecina = lineas[mejor.j].palabras[mejor.k];
  const altoVecina = Math.max(1, lineas[mejor.j].bbox[3] - lineas[mejor.j].bbox[1]);
  return {
    linea: mejor.j,
    palabra: mejor.k,
    texto: vecina.texto,
    huecoPx: x0 - mejor.fin,
    espaciadoNormalPx: espaciadoMediano(lineas[mejor.j]),
    ratioAltura: Math.round((alto / altoVecina) * 100) / 100,
  };
}

const px = (v: number): string => String(Math.round(v));

/** Cómo reparte las líneas el motor de la capa (lo que el volcado está mostrando). */
function repartoDelMotor(motor?: string | null): string {
  if (motor && motor.includes('tesseract')) return 'psm3 agrupa el renglón por análisis de layout';
  if (!motor || motor === MOTOR_LITERT) return 'una línea OCR por caja detectada';
  return 'reparto en líneas: el de este motor';
}

function filaPalabras(l: LineaOcr): string {
  return l.palabras
    .map((w: PalabraOcr, j: number) => {
      const hueco = j > 0 ? w.bbox[0] - l.palabras[j - 1].bbox[2] : null;
      const alto = w.bbox[3] - w.bbox[1];
      return `      ${w.texto.padEnd(16)} x ${px(w.bbox[0])}..${px(w.bbox[2])}  y ${px(w.bbox[1])}..${px(w.bbox[3])}  alto ${px(alto)}  conf ${(w.conf * 100).toFixed(0)}%${hueco === null ? '' : `  hueco ${px(hueco)}`}`;
    })
    .join('\n');
}

/**
 * Texto monoespaciado: una cabecera que declara el motor, y una sección por
 * línea OCR con su vecina de fila. `motor` es la identidad del sidecar
 * (`litert-ppocrv6-small@1600` en el editor) — el dueño comprueba CON QUÉ se
 * midió, no solo QUÉ se midió.
 */
export function volcadoCrudo(lineas: LineaOcr[], motor?: string | null): string {
  const partes: string[] = [];
  for (let i = 0; i < lineas.length; i += 1) {
    const l = lineas[i];
    const alto = l.bbox[3] - l.bbox[1];
    const conf =
      l.palabras.length > 0
        ? (l.palabras.reduce((a, w) => a + (w.conf >= 0 ? w.conf : 0), 0) / l.palabras.length) * 100
        : null;
    const cab = `#${i + 1}  x ${px(l.bbox[0])}..${px(l.bbox[2])}  y ${px(l.bbox[1])}..${px(l.bbox[3])}  alto ${px(alto)}  ${l.palabras.length} palabra(s)${conf === null ? '' : `  conf ${conf.toFixed(0)}%`}`;
    const v = vecinaMismaFila(lineas, i);
    const aviso = v
      ? `\n     ⟵ MISMA FILA VISUAL QUE #${v.linea + 1} («${v.texto}»): hueco ${px(v.huecoPx)} px` +
        ` · espaciado normal de esa línea ${px(v.espaciadoNormalPx)} px` +
        ` (${v.espaciadoNormalPx > 0 ? (v.huecoPx / v.espaciadoNormalPx).toFixed(1) : '∞'}×)` +
        ` · caja ${v.ratioAltura}× su altura → el motor la sacó a otra línea`
      : '';
    partes.push(`${cab}  ${JSON.stringify(l.texto)}${aviso}\n${filaPalabras(l)}`);
  }
  const encabezado =
    `motor ${motor || 'sin declarar'} · ${repartoDelMotor(motor)}` +
    ` · ${lineas.length} líneas · cajas en px del espacio del OCR\n\n`;
  return lineas.length === 0 ? '' : `${encabezado}${partes.join('\n\n')}`;
}
