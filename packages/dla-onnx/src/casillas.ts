// FASE B2 (blueprint DLA): segunda opinión de CASILLAS con checkbox-detector
// (YOLO12n ONNX). Consumidor típico: campos checkbox que el motor universal
// dejó en `requiere_revision` (banda indeterminada del ratio de tinta).
// Señal, no veredicto: los consumidores aplican su política de honestidad.

import { crearDetector, configuracionLista } from './runtime';
import { PRESETS, type Deteccion } from './tipos';

export interface DeteccionCasilla extends Deteccion {
  /** Clase dominante interpretada: ¿la casilla está marcada? */
  marcada: boolean;
  /** F3-008 (auditoría): la clase del detector NO está en el vocabulario
   *  conocido — la señal no es fiable y se interpreta conservadora. */
  claseDesconocida?: boolean;
}

/** Vocabulario POSITIVO (afirma marca) del detector de casillas. */
const CLASES_MARCADA = new Set(['marcada', 'marked', 'checked', 'si']);
/** Vocabulario NEGATIVO (afirma blanco). */
const CLASES_VACIA = new Set(['vacia', 'empty', 'unchecked', 'no']);

/**
 * Interpreta la clase dominante del detector. F3-008 (auditoría): default
 * CONSERVADOR — antes, cualquier clase fuera de vocabulario (`clase_0`,
 * nombres de otro modelo) caía en el `!includes('vacia')` y contaba como
 * MARCADA, y con conf ≥ 0.7 el consumidor cambiaba el campo a `ok`. Ahora
 * solo el vocabulario positivo afirma marca; lo desconocido NO afirma nada
 * (`marcada=false` + `claseDesconocida=true`), que es la única dirección
 * que jamás convierte una revisión en veredicto por sorpresa.
 */
export function interpretarCasilla(clase: string): { marcada: boolean; claseDesconocida: boolean } {
  const c = clase.toLowerCase();
  if (CLASES_MARCADA.has(c)) return { marcada: true, claseDesconocida: false };
  if (CLASES_VACIA.has(c) || c.includes('vacia') || c.includes('empty') || c.includes('unchecked')) {
    return { marcada: false, claseDesconocida: false };
  }
  return { marcada: false, claseDesconocida: true };
}

/** Detector de casillas (null = sin modelo configurado → señal apagada). */
export async function crearDetectorCasillas(): Promise<{
  detectar: (canvas: HTMLCanvasElement, confMin?: number) => Promise<DeteccionCasilla[]>;
} | null> {
  if (!configuracionLista('casillas')) return null;
  const d = await crearDetector('casillas');
  return {
    detectar: async (canvas, confMin) => {
      const lista = await d.detectar(canvas, confMin ?? PRESETS.casillas.confMin);
      return lista.map((det) => ({ ...det, ...interpretarCasilla(det.clase) }));
    },
  };
}
