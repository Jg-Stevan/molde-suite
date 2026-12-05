'use client';

// NORMALIZACIÓN de páginas del verificador — MISMA condición de imagen que
// Tamiz aplica en campo (plan warp+OCR 2026-11-30):
//   1. QUAD con el detector real (worker OpenCV → Sobel → identidad, con
//      guardia «ya es la página») — `deteccion-quad.ts`.
//   2. WARP + DESKEW + FILTRO en UNA sola pasada: `processImageDual`
//      (scanner-core) devuelve el warp `original` y su `bw` derivado
//      (unsharp + sombras + Bradley-Roth + despeckle).
//   3. El OCR del texto IMPRESO y las anclas reciben SIEMPRE el `original`
//      (doctrina medida de Tamiz). El `bw` se usa para dos cosas: el preview del
//      visor y —desde la petición del dueño 2026-11-30— el RECORTE DE TINTA del
//      motor: firmas, checks, presencia y manuscritos (`canvasesBw`), que salen
//      del filtro B/W a las mismas dims de análisis que el original.
//      MATIZ medido el mismo día: lo que entra al proveedor es el `original`, pero
//      el PASE DE PÁGINA de Tesseract lo binariza por su cuenta (`aplicarFiltroBw`,
//      la misma del `bw`), le monta margen blanco y declara DPI 300 antes de
//      reconocer —`ocr-geometria.ts`—. Sin eso el pie nunca se leía (52 palabras,
//      nada bajo y ≈ 0,88); con eso, 98–104 y «Firma» en y = 0,977. No es cambiar
//      la imagen del OCR: es lo que el motor de campo ya hace, y las bboxes vuelven
//      a las dims del canvas recibido. Los pases de recorte NO lo hacen.
//   4. Escala a 1000 px de ancho: la escala de calibración de los umbrales
//      del molde v2 (blockSize 31, tinta) — el warp no la altera.
//   5. ENDEREZADO DE EJE antes de todo lo demás (2026-11-30): `gradosDeEje`
//      (perfil de proyección, `molde/perfil.ts`) gira 90° la hoja que llegó
//      tumbada. `processImageDual` se llamaba con rotación FIJA 0 y una foto con
//      el papel de lado sobre la mesa no leía ni una línea: 0 anclas, 0 votos,
//      score 0 (medido con comprobante-b-todo-mano-02.jpg). El SENTIDO (180) lo
//      sondea el motor con OCR, sobre su propio canvas.
//   6. SEÑAL DE RECORTE (`esquinasDeActa` de Tamiz, que Studio no llamaba): el
//      pie cortado dejaba de ser silencioso — sin metadato, el warp comprimía
//      todas las `y` y el arnés no podía saber que la escala era legítima.
//
// Sin matemática nueva: solo composición de funciones de scanner-core
// (processImageDual, quadSesgado, anguloDeskew) + el detector de Tamiz.

import { defaultQuad, type Quad } from '@molde-suite/scanner-core/core/types';
import { canvasDesdeDataUrl, rotarCanvas90 } from '@molde-suite/scanner-core/core/canvas-imagen';
import { esquinasDeActa } from '@molde-suite/scanner-core/core/calidad';
import { processImageDual } from '@molde-suite/scanner-core/core/image-processor';
import type { OrigenQuad } from '@molde-suite/scanner-core/core/image-processor';
import { anguloDeskew, corregirDeskew, quadSesgado } from '@molde-suite/scanner-core/molde/homografia';
import { gradosDeEje } from '@molde-suite/scanner-core/molde/perfil';
import { canvasJpeg } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { escalarCanvas } from '@/lib/ocr/pdf-client';
import { detectarQuadDeFoto } from './deteccion-quad';

export interface SenalRecorte {
  /** true = hay tinta cortada tocando el filo: el papel NO cabe en el encuadre. */
  recortada: boolean;
  /** Esquinas cortadas (`inf-izq`, `inf-der`, …) — vacío si la hoja va entera. */
  lados: string[];
}

export interface PaginaNormalizada {
  /** Canvas normalizado (warp + deskew, ancho de calibración 1000 px). */
  canvas: HTMLCanvasElement;
  /** Ángulo de inclinación corregido en grados (0 = no había inclinación). */
  deskewGrados: number;
  /** true si el quad aplicado no es identidad (warp de perspectiva real). */
  warped: boolean;
  /** De dónde salió el quad: worker OpenCV, Sobel del core o identidad. */
  origenQuad: OrigenQuad;
  /** Esquinas del quad aplicado (coords 0-1): identidad = sin perspectiva. */
  quad: Quad;
  /** Dims de la salida warpeada (cambio de dims = warp realmente aplicado). */
  dimsWarp: { w: number; h: number } | null;
  /** Preview B/W (filtro de Tamiz) — SOLO visor; el OCR leyó el original. */
  bwPreview: string | null;
  /**
   * Canvas B/W COMPLETO del filtro de Tamiz, escalado a las MISMAS dims de
   * análisis que `canvas` (1000 px de ancho). Es la fuente de la que el motor
   * recorta los campos de TINTA (firma / presencia / checkbox) y los
   * MANUSCRITOS (`opts.canvasesBw` de `evaluarDocumentoUniversal`): lo que se
   * ve en el recorte es lo que se midió. `null` = no se produjo B/W (página
   * normalizada por el fallback) ⇒ el motor mide el original, como siempre.
   */
  canvasBw: HTMLCanvasElement | null;
  /**
   * RECORTE medido sobre la página normalizada (`esquinasDeActa` de Tamiz, que
   * Studio nunca llamaba). Sin este metadato el pie cortado era SILENCIOSO:
   * `perimetroEsPapel()` da quad de identidad cuando el papel toca el filo y el
   * warp normaliza el bbox del quad a 0-1, así que la hoja recortada comprime
   * todas las `y` sin dejar rastro. Lo consume el arnés (banda de escala más
   * ancha, `arnes_escala_por_recorte`) y la huella forense de Verificación.
   */
  recorte: SenalRecorte;
  /** Grados enderezados por el PERFIL DE PROYECCIÓN antes del warp (0 o 90).
   *  El SENTIDO (180) lo sigue sondeando el motor con OCR sobre su propio canvas. */
  ejesGrados: number;
}

/**
 * Normaliza UNA página para que el Studio calibre y pruebe sobre la MISMA
 * condición de imagen que Tamiz verá en campo (warp + deskew + filtro).
 *
 * Acepta un canvas ya renderizado (el camino de Verificación: renderArchivos /
 * renderDocumento a 1000 px) o un dataURL. El fallback (decode/HEIC raro)
 * compone `anguloDeskew` + `corregirDeskew` del mismo paquete — degradación
 * honesta, sin invención.
 */
export async function normalizarPagina(
  entrada: HTMLCanvasElement | string,
  opts?: { lado?: number },
): Promise<PaginaNormalizada> {
  const canvasBruto =
    typeof entrada === 'string' ? await canvasDesdeDataUrl(entrada) : entrada;

  // ENDEREZADO DE EJE por perfil de proyección (2026-11-30). `processImageDual`
  // recibía rotación FIJA 0: una hoja tumbada sobre la mesa llegaba al OCR de
  // lado, no leía ni una línea y todo el verificador se desplomaba a
  // `referencia` (score 0 con el papel perfecto). Aquí se decide el EJE sin OCR
  // (`gradosDeEje`: cebra vertical ⇒ girar 90°) y sobre la imagen ya en su eje
  // trabajan el detector de quad, el warp y el deskew — un marco único, que es
  // lo que no podía hacerse dentro del proveedor OCR. El SENTIDO (página del revés)
  // lo sondea el motor con OCR sobre su propio canvas (Fase 3.3 ampliada).
  let ejesGrados = 0;
  try {
    ejesGrados = gradosDeEje(canvasBruto);
  } catch {
    ejesGrados = 0; // sin medición: no se toca la imagen (comportamiento previo)
  }
  const canvasEntrada = ejesGrados === 90 ? rotarCanvas90(canvasBruto) : canvasBruto;

  // Métrica informativa: el ángulo se mide sobre la ENTRADA YA EN EJE.
  let deskewGrados = 0;
  try {
    deskewGrados = anguloDeskew(canvasEntrada);
  } catch {
    deskewGrados = 0; // sin medición: 0 honesto, el pipeline sigue
  }

  try {
    // PNG sin pérdida: mismos píxeles que mide el detector y el chip de deskew
    // (un re-encode JPEG antes de la rotación degradaba el OCR del valor).
    const foto = canvasEntrada.toDataURL('image/png');
    const { quad, origen, papel } = await detectarQuadDeFoto(foto);
    const { bw, original } = await processImageDual(foto, quad, 0, { deskew: true });
    const canvas = escalarCanvas(await canvasDesdeDataUrl(original.processed), 1000);
    // Una sola decodificación del B/W: alimenta el preview del visor (900 px)
    // y el canvas de análisis (1000 px, las MISMAS dims que `canvas` — la
    // ventana de 31 px del umbral adaptativo del motor lo exige).
    let bwPreview: string | null = null;
    let canvasBw: HTMLCanvasElement | null = null;
    try {
      const bwCompleto = await canvasDesdeDataUrl(bw.processed);
      canvasBw = escalarCanvas(bwCompleto, 1000);
      bwPreview = canvasJpeg(bwCompleto, 900, 0.72);
    } catch {
      bwPreview = null; // preview opcional: su ausencia no bloquea la corrida
      canvasBw = null; // sin B/W el motor mide el original (degradación honesta)
    }
    // Recorte sobre la página normalizada (el detector de Tamiz, que Studio no
    // usaba) MÁS los lados del encuadre por donde el papel toca el filo
    // (`papelPorLado`, la medición del dueño 2026-11-30: `identidad` no distingue
    // «hoja entera» de «pie cortado» y el arnés se quedaba sin señal). Señal
    // ADITIVA — si falla, «no declarado» y el arnés conserva sus topes de escala.
    const ladosCuadro = papel.map((l) => `cuadro-${l}`);
    let recorte: SenalRecorte = { recortada: ladosCuadro.length > 0, lados: ladosCuadro };
    try {
      const esq = await esquinasDeActa(original.processed);
      const lados = [...new Set([...(esq.lados ?? []), ...ladosCuadro])];
      recorte = { recortada: lados.length > 0, lados };
    } catch {
      recorte = { recortada: ladosCuadro.length > 0, lados: ladosCuadro };
    }
    return {
      canvas,
      deskewGrados,
      warped: origen !== 'identidad' || quadSesgado(quad),
      origenQuad: origen,
      quad,
      dimsWarp: { w: original.width, h: original.height },
      bwPreview,
      canvasBw,
      recorte,
      ejesGrados,
    };
  } catch {
    // Fallback directo con las primitivas del mismo paquete: misma corrección,
    // sin el paso de re-encode de processImage. Aquí NO hay filtro B/W que
    // pasar: el motor medirá la tinta sobre el original (comportamiento previo).
    const corregido = deskewGrados !== 0 ? corregirDeskew(canvasEntrada, deskewGrados) : canvasEntrada;
    return {
      canvas: escalarCanvas(corregido, 1000),
      deskewGrados,
      warped: false,
      origenQuad: 'identidad',
      quad: defaultQuad(),
      dimsWarp: null,
      bwPreview: null,
      canvasBw: null,
      recorte: { recortada: false, lados: [] },
      ejesGrados,
    };
  }
}
