'use client';

// Declaración de datos del resumen a partir de PALABRAS MARCADAS en la capa
// OCR del Editor (plan §8, pedido del dueño 2026-11-30). Puro (sin DOM ni
// estado): el diálogo y EditorTab solo recogen las marcas y el rótulo.
//
// Regla de oro: se marca el RÓTULO impreso (no el valor). El campo generado
// localiza el dato por ese ancla y su lectura sale del texto OCR ya
// reconocido — nunca de una ROI memorizada.

import type { ConfigResumen, RectNorm } from '@/lib/molde/universal-types';
import { nuevoIdCampo, type CampoUniversal } from '@/lib/molde/universal-types';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { faroDesdeRect } from '@/lib/molde/geometria-editor';

/** Cómo se lee el valor respecto del rótulo marcado. */
export type ModoLectura = 'mismo_renglon' | 'abajo' | 'arriba';

export interface PalabraMarcada {
  /** Id de la capa OCR: `linea:palabra`. */
  id: string;
  texto: string;
}

export interface DatosDeclaracion {
  lineas: LineaOcr[];
  palabras: PalabraMarcada[];
  dims: { w: number; h: number };
  pagina: number;
  rotulo: string;
  modo: ModoLectura;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Faro (zona_busqueda) ampliado hacia el lado por el que se lee el valor. */
export function faroDeDeclaracion(rect: RectNorm, modo: ModoLectura): RectNorm {
  const base = faroDesdeRect(rect);
  if (modo === 'mismo_renglon') {
    const x = clamp01(rect.x - 0.01);
    return {
      x,
      y: base.y,
      w: Math.max(0.25, Math.min(1 - x, 1 - x - 0.02)),
      h: base.h,
    };
  }
  if (modo === 'abajo') {
    const y = base.y;
    return {
      x: base.x,
      y,
      w: base.w,
      h: Math.max(0.16, Math.min(1 - y, rect.h + 0.24)),
    };
  }
  const y = clamp01(rect.y - 0.26);
  return {
    x: base.x,
    y,
    w: base.w,
    h: Math.max(0.16, Math.min(1 - y, rect.h + 0.28)),
  };
}

/**
 * Construye el campo `ancla_relacional` para la declaración. Devuelve null si
 * ninguna palabra marcada pertenece a las líneas OCR (índices viejos).
 */
export function campoDeclaradoDesdePalabras(
  args: DatosDeclaracion,
): { campo: CampoUniversal; rotulo: string } | null {
  const { lineas, palabras, dims, pagina, modo } = args;
  if (!(dims.w > 0) || !(dims.h > 0) || palabras.length === 0) return null;

  const conBbox = palabras
    .map((p) => {
      const [i, j] = p.id.split(':').map(Number);
      const w = lineas[i]?.palabras[j];
      return w ? { i, j, texto: w.texto.trim(), bbox: w.bbox } : null;
    })
    .filter((x): x is { i: number; j: number; texto: string; bbox: [number, number, number, number] } => Boolean(x))
    .sort((a, b) => a.i - b.i || a.j - b.j);
  if (conBbox.length === 0) return null;

  const textoAncla = conBbox.map((p) => p.texto).filter(Boolean).join(' ').trim();
  if (!textoAncla) return null;

  const x0 = Math.min(...conBbox.map((p) => p.bbox[0]));
  const y0 = Math.min(...conBbox.map((p) => p.bbox[1]));
  const x1 = Math.max(...conBbox.map((p) => p.bbox[2]));
  const y1 = Math.max(...conBbox.map((p) => p.bbox[3]));
  const rect: RectNorm = {
    x: clamp01(x0 / dims.w),
    y: clamp01(y0 / dims.h),
    w: clamp01((x1 - x0) / dims.w),
    h: clamp01((y1 - y0) / dims.h),
  };

  const rotulo = args.rotulo.trim() || textoAncla;
  const campo: CampoUniversal = {
    id: nuevoIdCampo(),
    etiqueta: rotulo,
    pagina,
    tipo: 'texto',
    estrategia: 'ancla_relacional',
    zona: rect,
    ancla: { texto: textoAncla, rect },
    zona_busqueda: faroDeDeclaracion(rect, modo),
    relacion:
      modo === 'mismo_renglon'
        ? { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' }
        : { direccion: modo, que: 'linea', orden: 'mas_cercano' },
    ...(modo === 'mismo_renglon' ? { extraccion: { modo: 'resto_linea' as const } } : {}),
    obligatorio: false,
    nota: `Dato «${rotulo}» declarado marcando el rótulo «${textoAncla}» en la capa OCR (el valor se lee del texto reconocido).`,
  };
  return { campo, rotulo };
}

/** Añade la declaración a la config del molde (append al final). La lista
 *  `campos` desde la primera declaración pasa a ser EXPLÍCITA. */
export function agregarDeclaracion(
  config: ConfigResumen | null | undefined,
  campoId: string,
  rotulo: string,
): ConfigResumen {
  const prev = config ?? {};
  const campos = [...(prev.campos ?? []).filter((id) => id !== campoId), campoId];
  const etiquetas = { ...(prev.etiquetas ?? {}) };
  const limpio = rotulo.trim();
  if (limpio) etiquetas[campoId] = limpio;
  else delete etiquetas[campoId];
  const ocultos = (prev.ocultos ?? []).filter((id) => id !== campoId);
  return {
    ...prev,
    campos,
    etiquetas: Object.keys(etiquetas).length ? etiquetas : undefined,
    ocultos: ocultos.length ? ocultos : undefined,
  };
}

/** Quita un campo de la declaración (NO borra el campo del molde). La lista
 *  se conserva (aunque quede vacía): vacía = resumen sin datos declarados. */
export function quitarDeclaracion(
  config: ConfigResumen | null | undefined,
  campoId: string,
): ConfigResumen {
  const prev = config ?? {};
  const campos = (prev.campos ?? []).filter((id) => id !== campoId);
  const etiquetas = { ...(prev.etiquetas ?? {}) };
  delete etiquetas[campoId];
  const ocultos = (prev.ocultos ?? []).filter((id) => id !== campoId);
  return {
    ...prev,
    campos,
    etiquetas: Object.keys(etiquetas).length ? etiquetas : undefined,
    ocultos: ocultos.length ? ocultos : undefined,
  };
}
