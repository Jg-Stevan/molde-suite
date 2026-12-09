'use client';

// Autoría por selección de palabras (2026-12-08, pedido del dueño): el usuario
// marca PALABRAS reconocidas por el OCR en el editor y este módulo deriva el
// campo completo (ancla, zona y modo de lectura). Nunca se memorizan valores
// del documento: el campo solo guarda el texto del rótulo impreso y geometría;
// la lectura sale siempre del OCR global de la página evaluada.

import { aplicarRecorte, compilarRecorte } from '@/lib/molde/recorte-delimitadores';
import type { RectNorm } from '@/lib/molde/universal-types';
import { nuevoIdCampo, type CampoUniversal } from '@/lib/molde/universal-types';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

/** Cómo se lee el valor a partir del ancla. */
export type ModoLecturaCampo = 'resto_linea' | 'linea_ancla';

/** Par de delimitadores que acota el valor dentro de la línea leída. */
export interface RecorteDelimitadores {
  desde: string;
  hasta: string;
}

export interface PalabraSeleccion {
  /** Id de la capa OCR: `linea:palabra`. */
  id: string;
  texto: string;
}

export interface PalabraConBbox {
  i: number;
  j: number;
  texto: string;
  bbox: [number, number, number, number];
}

/** Resuelve las marcas de la capa OCR a palabras con bbox real; descarta ids viejos. */
export function palabrasConBbox(lineas: LineaOcr[], palabras: PalabraSeleccion[]): PalabraConBbox[] {
  return palabras
    .map((p) => {
      const [i, j] = p.id.split(':').map(Number);
      const w = lineas[i]?.palabras[j];
      return w ? { i, j, texto: w.texto.trim(), bbox: w.bbox } : null;
    })
    .filter((x): x is PalabraConBbox => Boolean(x))
    .sort((a, b) => a.i - b.i || a.j - b.j);
}

/** Unión de bboxes [x0, y0, x1, y1] en px, o null si no hay palabras. */
export function bboxUnion(
  ps: { bbox: [number, number, number, number] }[],
): [number, number, number, number] | null {
  if (!ps.length) return null;
  return [
    Math.min(...ps.map((p) => p.bbox[0])),
    Math.min(...ps.map((p) => p.bbox[1])),
    Math.max(...ps.map((p) => p.bbox[2])),
    Math.max(...ps.map((p) => p.bbox[3])),
  ];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function textoDe(ps: { texto: string }[]): string {
  return ps
    .map((p) => p.texto)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function rectDe(
  bbox: [number, number, number, number],
  dims: { w: number; h: number },
): RectNorm {
  const [x0, y0, x1, y1] = bbox;
  return {
    x: clamp01(x0 / dims.w),
    y: clamp01(y0 / dims.h),
    w: clamp01((x1 - x0) / dims.w),
    h: clamp01((y1 - y0) / dims.h),
  };
}

export interface DatosCampoDesdeSeleccion {
  lineas: LineaOcr[];
  palabras: PalabraSeleccion[];
  dims: { w: number; h: number };
  pagina: number;
  etiqueta?: string;
  /** Override manual del modo de lectura; sin él manda la heurística. */
  modo?: ModoLecturaCampo;
  obligatorio?: boolean;
  /** Recorte por delimitadores elegido en el diálogo; se compila a
   *  `limpiar_valor`. Vacío ⇒ sin recorte. */
  recorte?: RecorteDelimitadores;
}

export interface PropuestaCampo {
  campo: CampoUniversal;
  anclaTexto: string;
  modoLectura: ModoLecturaCampo;
  /** Texto que se leerá del documento (solo para tests/diagnóstico; la UI no
   *  lo muestra en crudo: puede contener datos impresos del documento). */
  valorPreview: string;
  /** Delimitadores que la app propone para acotar el valor, si los hay. */
  sugerenciaRecorte?: RecorteDelimitadores;
  aviso?: string;
}

// Un candidato a delimitador solo vale si parece RÓTULO IMPRESO o puntuación:
// «D.», «Fecha:», «,». Un token con dígitos o largo es dato del documento y no
// debe acabar escrito en el molde (regla V6).
const ROTULO_CORTO = /^[^\s\d]{1,12}[:.]$/;
const PUNTUACION = /^[,;]$/;

/** Propuesta de «desde / hasta» a partir de lo que rodea a la selección.
 *  `anclaTexto` se pasa para NO proponer como «desde» el rótulo que el ancla ya
 *  corta: si no, el recorte duplicaría el trabajo del ancla. Un tratamiento
 *  impreso («D.», «SRA.») que quede ENTRE el ancla y el valor sí se propone. */
function sugerirRecorte(
  palabrasLinea: { texto: string }[],
  primeraMarcada: number,
  ultimaMarcada: number,
  anclaTexto: string,
): RecorteDelimitadores | undefined {
  const limpio = (k?: string) => (k ?? '').trim();
  const antes = limpio(palabrasLinea[primeraMarcada - 1]?.texto);
  const primero = limpio(palabrasLinea[primeraMarcada]?.texto);
  const ancla = limpio(anclaTexto);
  const desde =
    ROTULO_CORTO.test(antes) && antes !== ancla
      ? antes
      : ultimaMarcada > primeraMarcada && ROTULO_CORTO.test(primero) && primero !== ancla
        ? primero
        : '';

  const ultimo = limpio(palabrasLinea[ultimaMarcada]?.texto);
  const despues = limpio(palabrasLinea[ultimaMarcada + 1]?.texto);
  const cola = ultimo.match(/([,;])$/);
  const hasta = cola ? cola[1] : PUNTUACION.test(despues) ? despues : '';

  if (!desde && !hasta) return undefined;
  return { desde, hasta };
}

/**
 * Deriva un campo `ancla_relativa` desde las palabras marcadas. Reglas:
 *  1. Hay un rótulo con `:` hasta la última palabra marcada (en la misma
 *     línea) y algo a su derecha → ancla = rótulo, lectura = resto de línea.
 *  2. Sin rótulo `:` → ancla = lo marcado, lectura = línea completa (aviso si
 *     la selección no cubre el renglón entero).
 *  3. Selección de varias líneas → se usa la línea con más palabras marcadas.
 * Devuelve null cuando ningún id corresponde a la capa OCR vigente.
 */
export function propuestaCampoDesdeSeleccion(
  args: DatosCampoDesdeSeleccion,
): PropuestaCampo | null {
  const { lineas, palabras, dims, pagina } = args;
  if (!(dims.w > 0) || !(dims.h > 0) || palabras.length === 0) return null;
  const conBbox = palabrasConBbox(lineas, palabras);
  if (!conBbox.length) return null;

  let aviso: string | undefined;
  const porLinea = new Map<number, PalabraConBbox[]>();
  for (const p of conBbox) {
    const lista = porLinea.get(p.i);
    if (lista) lista.push(p);
    else porLinea.set(p.i, [p]);
  }
  if (porLinea.size > 1) {
    aviso = 'La selección abarca varias líneas: se usa la que tiene más palabras marcadas.';
  }
  const [iLinea, marcadas] = [...porLinea.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0] - b[0],
  )[0];
  const linea = lineas[iLinea];
  const palabrasLinea = linea.palabras;
  const ultimaMarcada = Math.max(...marcadas.map((p) => p.j));
  const primeraMarcada = Math.min(...marcadas.map((p) => p.j));

  // Último rótulo con ':' que quede a la izquierda del final de la selección y
  // tenga palabras a su derecha: es el ancla natural del valor.
  let idxRotulo = -1;
  for (let j = 0; j <= ultimaMarcada && j < palabrasLinea.length - 1; j++) {
    if (palabrasLinea[j].texto.trim().endsWith(':')) idxRotulo = j;
  }

  const hayRotulo = idxRotulo >= 0;
  const seleccionCompleta =
    marcadas.length === palabrasLinea.length &&
    primeraMarcada === 0 &&
    ultimaMarcada === palabrasLinea.length - 1;

  type PalabraRect = { texto: string; bbox: [number, number, number, number] };
  let anclaPs: PalabraRect[];
  let valorPs: PalabraRect[];
  let modoLectura: ModoLecturaCampo;

  if (args.modo === 'resto_linea') {
    modoLectura = 'resto_linea';
    anclaPs = hayRotulo ? palabrasLinea.slice(0, idxRotulo + 1) : marcadas;
    const resto = palabrasLinea.slice(hayRotulo ? idxRotulo + 1 : ultimaMarcada + 1);
    if (resto.length) valorPs = resto;
    else {
      modoLectura = 'linea_ancla';
      valorPs = palabrasLinea;
      aviso = aviso ?? 'No hay texto a la derecha del ancla: se leerá la línea completa.';
    }
  } else if (args.modo === 'linea_ancla') {
    modoLectura = 'linea_ancla';
    anclaPs = marcadas;
    valorPs = palabrasLinea;
    if (!seleccionCompleta) {
      aviso = aviso ?? 'Se leerá la línea completa donde caiga el ancla.';
    }
  } else if (hayRotulo) {
    modoLectura = 'resto_linea';
    anclaPs = palabrasLinea.slice(0, idxRotulo + 1);
    valorPs = palabrasLinea.slice(idxRotulo + 1);
  } else {
    modoLectura = 'linea_ancla';
    anclaPs = marcadas;
    valorPs = palabrasLinea;
    if (!seleccionCompleta) {
      aviso =
        aviso ??
        'Sin rótulo con «:»: se leerá la línea completa donde caiga lo marcado.';
    }
  }

  const anclaTexto = textoDe(anclaPs);
  const valorPreview = textoDe(valorPs);
  if (!anclaTexto) return null;

  const anclaBbox = bboxUnion(anclaPs);
  const valorBbox = modoLectura === 'resto_linea' ? bboxUnion(valorPs) : null;
  if (!anclaBbox) return null;
  const rectAncla = rectDe(anclaBbox, dims);
  const rectValor = valorBbox ? rectDe(valorBbox, dims) : rectAncla;

  const etiqueta =
    (args.etiqueta ?? '').trim() || anclaTexto.replace(/:\s*$/, '').trim() || 'Campo';

  // El «desde» aporta siempre que el token de la izquierda sea un rótulo
  // impreso que el ancla NO esté cortando ya; el «hasta» cierra el valor.
  const sugerenciaRecorte = sugerirRecorte(
    palabrasLinea,
    primeraMarcada,
    ultimaMarcada,
    anclaTexto,
  );
  const limpiar = args.recorte ? compilarRecorte(args.recorte.desde, args.recorte.hasta) : undefined;

  const campo: CampoUniversal = {
    id: nuevoIdCampo(),
    etiqueta,
    pagina,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    umbral: 0.03,
    obligatorio: args.obligatorio ?? false,
    ancla: { texto: anclaTexto, rect: rectAncla },
    // `zona` es un OFFSET respecto del ancla (el motor resuelve
    // x = ancla.x + zona.x); con la lectura de la línea completa la caja ES la
    // del ancla, o sea offset cero. Guardar aquí el rect absoluto duplicaba la
    // posición y la lectura por zona caía en otra palabra (medido 2026-12-08:
    // 0.407+0.407 = 0.814 leía el valor del margen derecho).
    zona:
      modoLectura === 'resto_linea'
        ? {
            x: clamp01(rectValor.x - rectAncla.x),
            y: clamp01(rectValor.y - rectAncla.y),
            w: rectValor.w,
            h: rectValor.h,
          }
        : { x: 0, y: 0, w: rectAncla.w, h: rectAncla.h },
    extraccion: { modo: modoLectura },
    ...(limpiar ? { limpiar_valor: limpiar } : {}),
    nota: 'Campo creado desde el texto reconocido; el valor se lee del OCR de la página.',
  };

  return {
    campo,
    anclaTexto,
    modoLectura,
    valorPreview,
    ...(sugerenciaRecorte ? { sugerenciaRecorte } : {}),
    ...(aviso ? { aviso } : {}),
  };
}

export interface PruebaLectura {
  encontrada: boolean;
  lineaIdx: number | null;
  /** Lo que el motor leería en esa línea antes de recortar. */
  base: string;
  /** Lo que queda tras el recorte (igual a `base` si no casa: crudo). */
  valor: string;
  casa: boolean;
  sinEfecto: boolean;
  invalida: boolean;
}

/**
 * Simula la lectura del motor sobre una capa OCR dada: busca la línea del ancla,
 * aplica el modo (resto de línea / línea completa) y DESPUÉS el recorte por
 * delimitadores. Devuelve textos; la UI solo pinta sus FORMAS (V6).
 *
 * Un rótulo impreso puede repetirse en varios renglones («Fecha:» en el cuerpo y
 * en el pie): si se pasa la geometría de la selección, la prueba juzga la línea
 * que el usuario marcó — la más cercana en vertical — y no la primera coincidencia.
 */
export function lecturaConRecorte(o: {
  lineas: LineaOcr[];
  anclaTexto: string;
  modo: ModoLecturaCampo;
  desde: string;
  hasta: string;
  /** Dims de la capa que se prueba (px), para normalizar el bbox de cada línea. */
  dims?: { w: number; h: number } | null;
  /** Caja normalizada del ancla marcada; sin ella manda la primera coincidencia. */
  anclaRect?: RectNorm | null;
}): PruebaLectura {
  const vacia: PruebaLectura = {
    encontrada: false,
    lineaIdx: null,
    base: '',
    valor: '',
    casa: false,
    sinEfecto: false,
    invalida: false,
  };
  const ancla = o.anclaTexto.replace(/\s+/g, ' ').trim();
  if (!ancla) return vacia;
  const bajo = ancla.toLowerCase();
  const candidatos: number[] = [];
  o.lineas.forEach((l, i) => {
    if (String(l.texto ?? '').replace(/\s+/g, ' ').trim().toLowerCase().includes(bajo)) {
      candidatos.push(i);
    }
  });
  if (!candidatos.length) return vacia;
  let idx = candidatos[0];
  if (candidatos.length > 1 && o.anclaRect && o.dims && o.dims.h > 0) {
    const centro = o.anclaRect.y + o.anclaRect.h / 2;
    let mejor = Infinity;
    for (const i of candidatos) {
      const b = o.lineas[i].bbox;
      if (!b) continue;
      const d = Math.abs((b[1] + b[3]) / 2 / o.dims.h - centro);
      if (d < mejor) {
        mejor = d;
        idx = i;
      }
    }
  }
  const texto = String(o.lineas[idx].texto ?? '').replace(/\s+/g, ' ').trim();
  let base = texto;
  if (o.modo === 'resto_linea') {
    const k = texto.toLowerCase().lastIndexOf(bajo);
    if (k >= 0) base = texto.slice(k + bajo.length).trim();
  }
  const r = aplicarRecorte(compilarRecorte(o.desde, o.hasta), base);
  return {
    encontrada: true,
    lineaIdx: idx,
    base,
    valor: r.valor,
    casa: r.casa,
    sinEfecto: r.casa && r.valor.trim() === base,
    invalida: r.invalida,
  };
}
