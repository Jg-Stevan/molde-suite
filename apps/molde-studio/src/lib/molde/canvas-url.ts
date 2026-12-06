'use client';

// Cachés de decodificación de la imagen de referencia del Editor.
//
// Extraídos de EditorTab.tsx sin cambio de comportamiento: siguen siendo
// singletons de módulo, así que la cachá vive lo que vive la pestaña.
//
// DOS escalas deliberadamente distintas, y así deben quedarse:
//   - `canvasDe`   → render de CALIBRACIÓN (1000 px): el sistema de coordenadas
//                    en el que el usuario dibuja las zonas.
//   - `canvasMotorDe` → render del MOTOR de OCR (lado mayor COMO MAXIMO 1600 px,
//                    sin agrandar — Fase E-1): solo alimenta `ocrLines`, no al lienzo.
// Las URLs de /uploads son UUID únicos e inmutables, y las claves `idb:`
// tampoco cambian de bytes, por eso cachear por URL es seguro.

import { canvasMotor } from '@/lib/ocr/ocr-client';
import { escalarCanvas } from '@/lib/ocr/pdf-client';
import { repo } from '@/lib/repo';

/** Decodificación ÚNICA de la imagen de referencia (las tres escalas la
 *  consumen; la escala la aplica el llamador sobre el naturalSize). El
 *  `crossOrigin='anonymous'` es inofensivo en same-origin y evita el canvas
 *  manchado si una referencia viniera de otra ruta servida. */
export async function decodificarImagen(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  // En modo estático la URL puede ser una clave IndexedDB: se resuelve a object URL.
  img.src = await repo.resolverUrl(url);
  await img.decode();
  return img;
}

async function imagenACanvas(url: string): Promise<HTMLCanvasElement> {
  const img = await decodificarImagen(url);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  // Matiz 2 (Fase 2.6): el editor calibra y alinea sobre el MISMO render de
  // 1000 px que usa el motor en la verificación (antes usaba la resolución
  // natural de la foto y los rects capturados quedaban en otra escala).
  return escalarCanvas(c, 1000);
}

// FIX (rendimiento): caché de canvases decodificados por URL. Antes, el recorte
// del panel derecho re-decodificaba la imagen de referencia COMPLETA en cada
// render (al arrastrar una zona se disparaban decenas de decodificaciones de
// ~1000x3028 px -> tirones visibles).
const canvasCache = new Map<string, Promise<HTMLCanvasElement>>();
export function canvasDe(url: string): Promise<HTMLCanvasElement> {
  let p = canvasCache.get(url);
  if (!p) {
    p = imagenACanvas(url);
    canvasCache.set(url, p);
    p.catch(() => canvasCache.delete(url));
  }
  return p;
}

// Render del MOTOR de OCR: se decodifica el ORIGINAL y se aplica la regla
// compartida con Tamiz (`@molde-suite/scanner-core/molde/escala-ocr`): lado mayor
// COMO MAXIMO 1600 px — reduce si es mayor, devuelve intacto si es menor. Antes
// de E-1 AGRANDABA hasta 1600 exactos, así que el laboratorio OCRueaba píxeles
// interpolados que la cámara del operador no produce. El editor sigue calibrando
// sobre el render de 1000 px; este canvas solo alimenta el motor OCR.
async function imagenACanvasMotor(url: string): Promise<HTMLCanvasElement> {
  const img = await decodificarImagen(url);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  return canvasMotor(c);
}

const canvasMotorCache = new Map<string, Promise<HTMLCanvasElement>>();
export function canvasMotorDe(url: string): Promise<HTMLCanvasElement> {
  let p = canvasMotorCache.get(url);
  if (!p) {
    p = imagenACanvasMotor(url);
    canvasMotorCache.set(url, p);
    p.catch(() => canvasMotorCache.delete(url));
  }
  return p;
}
