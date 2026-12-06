'use client';

// «Resumen del documento» del EDITOR a partir de la imagen de referencia
// (plan §7, pedido del dueño 2026-11-30): mismo motor y mismas anclas que la
// corrida, pero sin subir ningún archivo — el OCR es el que la capa del editor
// ya calculó y guardó en el sidecar del documento (`/api/ocr`), o se calcula
// ahora con el MISMO motor del editor (LiteRT) si aún no existe.
//
// Extracción PURA: se inyectan las líneas OCR ya calculadas (`opts.lineas`,
// página 1) y se desactivan rescates y segundo pase. La corrida de Verificación
// (Tesseract fast PSM 3 sobre la imagen warpeada) sigue siendo la autoritativa:
// aquí solo se proyecta el molde contra el texto que ya hay, sin lanzar el
// motor de la corrida dentro del Editor.
//
// El canvas se crea con las dims EXACTAS del OCR persistido: las bboxes de las
// líneas viven en ese espacio de píxeles (las zonas del molde son relativas
// 0-1, así que la escala no altera las anclas).

import {
  configurarProveedorOcr,
  proveedorOcr,
  type LineaOcr,
  type ProveedorOcr,
} from '@molde-suite/scanner-core/molde/ocr-tipos';

import { evaluarDocumentoUniversal } from '@/lib/molde/universal-engine';
import { resumenDeCorrida, type ResumenCorrida } from '@/lib/molde/resumen-corrida';
import type { MoldeUniversal } from '@/lib/molde/universal-types';
import { canvasMotorDe } from '@/lib/molde/canvas-url';
import { ocrLines } from '@/lib/ocr/ocr-client';
import { MOTOR_LITERT } from '@/lib/ocr/ocr-motor';
import { cargarOcr, guardarOcr } from '@/lib/ocr/ocr-persistencia';
import { repo } from '@/lib/repo';

/** Identidad del motor en el sidecar: la MISMA constante que ejecuta la capa
 *  del editor (`MOTOR_LITERT` de ocr-motor.ts). Si cambia el motor del editor,
 *  este resumen no puede divergir en silencio. */
const MOTOR_OCR = MOTOR_LITERT;
const IDIOMA_OCR = 'es';

/**
 * Proveedor «sin rescates»: el motor lo invoca sólo si un campo pierde ancla o
 * valor y, en la corrida, eso dispara una 2.ª pasada OCR de página completa
 * (Tesseract en el Studio). En el preview eso es exactamente lo que NO debe
 * pasar — el motor ya captura estos rechazos y sigue sin rescate
 * (`mapaOcrRescate().catch(() => [])` y el try/catch de `rescateAntiTachon`).
 */
const PROVEEDOR_BLOQUEADO: ProveedorOcr = {
  ocrLines: () =>
    Promise.reject(new Error('resumen del editor: rescates OCR desactivados (vista previa)')),
  ocrTextoUnico: () =>
    Promise.reject(new Error('resumen del editor: rescates OCR desactivados (vista previa)')),
  ocrLinesPsm: () =>
    Promise.reject(new Error('resumen del editor: rescates OCR desactivados (vista previa)')),
};

/** Canvas de la imagen escalado a las dims EXACTAS del OCR persistido. */
async function canvasEnDims(imagen: string, dims: { w: number; h: number }): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = await repo.resolverUrl(imagen);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = dims.w;
  c.height = dims.h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, dims.w, dims.h);
  return c;
}

export interface OpcionesResumenEditor {
  /** Mensajes cortos de avance para la UI (spinner + texto). */
  onEstado?: (texto: string) => void;
}

/**
 * Arma el resumen del molde leyendo la imagen de REFERENCIA del editor.
 * Devuelve las filas del resumen (valores y estados salen del OCR, nunca de
 * zonas memorizadas). Lanza error con causa legible si no hay OCR utilizable.
 */
export async function resumirImagenEditor(
  molde: MoldeUniversal,
  imagenRef: string,
  opts?: OpcionesResumenEditor,
): Promise<ResumenCorrida> {
  // 1) OCR del documento: sidecar primero (lo que ya guardó la capa OCR).
  opts?.onEstado?.('Recuperando el OCR del documento…');
  let lineas: LineaOcr[];
  let conf: number | null;
  let dims: { w: number; h: number };
  const sidecar = await cargarOcr(imagenRef);
  if (sidecar) {
    lineas = sidecar.lineas;
    conf = sidecar.conf;
    dims = sidecar.dims;
  } else {
    opts?.onEstado?.('Reconociendo el texto del documento (motor del editor)…');
    const canvas = await canvasMotorDe(imagenRef);
    const r = await ocrLines(canvas);
    lineas = r.lines;
    conf = r.conf;
    dims = { w: canvas.width, h: canvas.height };
    // Best-effort: deja el OCR disponible para la capa y futuras lecturas.
    void guardarOcr(imagenRef, {
      motor: MOTOR_OCR,
      idioma: IDIOMA_OCR,
      conf,
      dims,
      lineas,
    });
  }
  if (lineas.length === 0) {
    throw new Error(
      'El OCR no reconoció texto en la imagen de referencia: sube un escaneo legible o revisa la capa OCR.',
    );
  }
  if (!(dims.w > 0) || !(dims.h > 0)) {
    throw new Error('El OCR guardado de esta imagen no tiene dimensiones válidas: vuelve a reconocer el texto.');
  }

  // 2) Evaluación del molde sobre el texto ya reconocido.
  opts?.onEstado?.('Cruzando anclas y líneas OCR…');
  const canvas = await canvasEnDims(imagenRef, dims);
  const proveedorPrevio = proveedorOcr();
  configurarProveedorOcr(PROVEEDOR_BLOQUEADO);
  try {
    const res = await evaluarDocumentoUniversal([canvas], molde, 'imagen de referencia', undefined, 0, {
      lineas,
      ocrConf: conf ?? undefined,
      previews: false,
      segundoPaseBanda: false,
      rescatePresupuesto: 0,
    });
    return resumenDeCorrida(res);
  } finally {
    configurarProveedorOcr(proveedorPrevio);
  }
}
