'use client';

// FASE 1 (plan v2 — corrección del dueño #1 «REUTILIZAR, NO REINVENTAR»):
// facade fino de NORMALIZACIÓN de páginas para el Studio (Verificación).
//
// NO hay matemática nueva aquí. Este archivo SOLO COMPONE funciones que ya
// existen y funcionan en scanner-core (homografia.ts e image-processor.ts
// quedan INTACTOS):
//   - `processImage(foto, defaultQuad(), 'original', 0, { deskew: true })`
//     → el MISMO camino que Tamiz ejecuta en campo: warp de perspectiva si el
//     quad está sesgado + deskew residual por perfil de proyección
//     (`anguloDeskew` ±10° + `corregirDeskew`) ya dentro de processImage.
//   - Fallback directo (mismo paquete): `anguloDeskew()` + `corregirDeskew()`.
//
// Doctrina del quad (idéntica al pipeline de Tamiz): para ARCHIVOS SUBIDOS
// (escaneos ya recortados) el quad es IDENTIDAD + deskew — NO se re-recorta
// con el detector de bordes (lección del repo: el detector engancha recuadros
// internos del formulario). El detector solo es relevante en cámara, donde
// Tamiz ya lo usa. Este facade respeta exactamente eso.
//
// Salida: el canvas normalizado + métricas INFORMATIVAS (ángulo aplicado)
// para el chip forense de Verificación. El tamaño lo decide el llamador:
//   - sin `lado`  -> ancho de calibración del editor (1000 px, `escalarCanvas`);
//   - con `lado`  -> techo del motor (E-3: 1600 sin agrandar, `reducirALado`),
//                    que es la imagen que Tamiz evalúa en campo.

import { defaultQuad, type PageFilter, type Quad } from '@molde-suite/scanner-core/core/types';
import { canvasDesdeDataUrl } from '@molde-suite/scanner-core/core/canvas-imagen';
import { processImage } from '@molde-suite/scanner-core/core/image-processor';
import { anguloDeskew, corregirDeskew, quadSesgado } from '@molde-suite/scanner-core/molde/homografia';
import { escalarCanvas, reducirALado } from '@/lib/ocr/pdf-client';

export interface PaginaNormalizada {
  /** Canvas normalizado (deskew aplicado, al tamaño pedido por el llamador). */
  canvas: HTMLCanvasElement;
  /** Ángulo de inclinación corregido en grados (0 = no había inclinación). */
  deskewGrados: number;
  /** true si processImage aplicó warp de perspectiva (quad sesgado). */
  warped: boolean;
}

/** Decodifica un dataURL a canvas (decode del navegador, sin manipulación). */

/**
 * Normaliza UNA página para que el Studio calibre y pruebe sobre la MISMA
 * condición de imagen que Tamiz verá en campo (warp + deskew residuales).
 *
 * Acepta un canvas ya renderizado (el camino de Verificación: renderArchivos /
 * renderDocumento) o un dataURL. En ambos casos mide el ángulo de
 * ENTRADA con la MISMA función que processImage usa internamente
 * (`anguloDeskew`, solo lectura) para reportar la métrica honesta del chip.
 *
 * El camino primario es `processImage` (la función de producción); el fallback
 * directo compone `anguloDeskew` + `corregirDeskew` del mismo paquete si
 * processImage falla (decode/HEIC) — degradación honesta, sin invención.
 */
export async function normalizarPagina(
  entrada: HTMLCanvasElement | string,
  opts?: { lado?: number },
): Promise<PaginaNormalizada> {
  const canvasEntrada =
    typeof entrada === 'string' ? await canvasDesdeDataUrl(entrada) : entrada;

  // Métrica informativa: el ángulo se mide con la función EXISTENTE sobre la
  // entrada (con quad identidad el canvas interno de processImage es el mismo
  // contenido, así que el ángulo reportado es el que se corrige).
  let deskewGrados = 0;
  try {
    deskewGrados = anguloDeskew(canvasEntrada);
  } catch {
    deskewGrados = 0; // sin medición: 0 honesto, el pipeline sigue
  }

  // Doctrina de archivos subidos: quad identidad (sin re-recorte del detector)
  // + filtro 'original' (sin revelado — la calibración fue sobre render limpio)
  // + deskew ON (flag del dueño; el kill-switch vive en la UI de Verificación).
  const quad: Quad = defaultQuad();
  const filtro: PageFilter = 'original';
  // E-3: con `lado` la página sale con el TECHO del motor (1600, sin agrandar)
  // — los píxeles que Tamiz mide en campo. Sin `lado` queda el ancho de
  // calibración del editor (1000). Las zonas se guardan normalizadas (0..1), así
  // que cambiar el bitmap no mueve ninguna coordenada del molde.
  const ajustar = (c: HTMLCanvasElement): HTMLCanvasElement =>
    opts?.lado !== undefined ? reducirALado(c, opts.lado) : escalarCanvas(c, 1000);
  try {
    // F-E1 (E2E Chromium): el re-encode JPEG 0.92 ANTES de la rotación degradaba
    // el OCR del valor (articulo conf 0.4 < 0.5 → revisión falsa a 5°, score 90).
    // PNG es sin pérdida: mismos píxeles que midió el chip de deskew. Sin
    // matemática nueva — cambia solo el transporte de entrada a processImage
    // (la función de producción, intacta).
    const foto = canvasEntrada.toDataURL('image/png');
    const procesada = await processImage(foto, quad, filtro, 0, { deskew: true });
    const canvas = ajustar(await canvasDesdeDataUrl(procesada.processed));
    return { canvas, deskewGrados, warped: quadSesgado(quad) };
  } catch {
    // Fallback directo con las primitivas del mismo paquete (0 matemática
    // nueva): misma corrección, sin el paso de re-encode de processImage.
    const corregido = deskewGrados !== 0 ? corregirDeskew(canvasEntrada, deskewGrados) : canvasEntrada;
    return { canvas: ajustar(corregido), deskewGrados, warped: false };
  }
}
