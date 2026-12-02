'use client';

// Detección del quad (esquinas del papel) para el warp del verificador — port
// fiel de apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts, la MISMA vía
// que Tamiz usa en cámara:
//   worker OpenCV (`detector-client`) → heurística Sobel del core → identidad.
//
// Cordura «ya es la página»: en escaneos a sangre (sin fondo visible) el
// detector engancha una caja INTERNA del formulario — caso real pag-01:
// 1700×2200 → recorte 575×892 y el OCR pierde el documento. Si el perímetro
// de la imagen ya es papel, se devuelve identidad sin recortar lo que ya es la
// página (lección del repo, ver docs de normalizar.ts).
//
// Assets: /scanner/detection-worker.js + /vendor/opencv-4.5.5.js →
// /vendor/opencv-4.12.0-core.js, materializados por scripts/preparar-ocr.mjs.

import { getScannerWorker } from '@molde-suite/scanner-core/core/detector-client';
import { loadImageMemo } from '@molde-suite/scanner-core/dominio/image-utils';
import { detectDocumentEdgesDetail } from '@molde-suite/scanner-core/core/image-processor';
import type { OrigenQuad } from '@molde-suite/scanner-core/core/image-processor';
import { defaultQuad, type Quad } from '@molde-suite/scanner-core/core/types';

/** Tope por etapa: un worker colgado no puede frenar la corrida (el Sobel
 *  local es el respaldo y siempre responde). El arranque en frío se midió en
 *  2.7–6.7 s en móvil (A56). */
const ESPERA_WORKER_MS = 8000;
const DETECCION_TIMEOUT_MS = 3000;

/** Área mínima del quad del worker para creerle (fracción de la imagen). */
const AREA_MINIMA = 0.05;
/** Área máxima: un quad que cubre casi todo no aporta warp (identidad). */
const AREA_MAXIMA = 0.98;
/** Perímetro considerado papel: luminancia mínima y fracción del anillo. */
const LUZ_PAPEL = 190;
const FRACCION_PAPEL = 0.97;
/** Lado del encuadre CON PAPEL HASTA EL FILO: el papel continúa fuera de la foto.
 *  Es la señal de recorte que la guardia de identidad no daba (medición del dueño
 *  2026-11-30: `comprobante-b-todo-mano-01.jpg`, hoja entera visible, y
 *  `…-02.jpg`, pie cortado — ambas con `origenQuad: identidad`, indistinguibles
 *  para el arnés). Solo se usa como DIAGNÓSTICO y para relajar la escala del
 *  re-encuadre; NO cambia el warp ni las dims de salida. */
const PAPELO_PERIMETRO_MAX = 0.98;

function conTimeout<T>(p: Promise<T>, valor: T, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((resolve) => window.setTimeout(() => resolve(valor), ms)),
  ]);
}

function areaDeQuad(q: Quad): number {
  const [tl, tr, br, bl] = q;
  const tri = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) =>
    Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
  return tri(tl!, tr!, br!) + tri(tl!, br!, bl!);
}

/** true cuando el anillo exterior es casi todo papel: la imagen ya es la
 *  página (escaneo a sangre) y no hay fondo que recortar. */
function perimetroEsPapel(img: HTMLImageElement): boolean {
  return papelPorLado(img).global >= FRACCION_PAPEL;
}

/**
 * Fracción de PAPEL por lado del encuadre (y global), medida sobre el anillo
 * exterior. `global >= FRACCION_PAPEL` es la guardia «ya es la página» de siempre;
 * el desglose por lado añade lo que la guardia no decía (medición del dueño
 * 2026-11-30): con la hoja tocando el filo el detector devuelve identidad y el warp
 * normaliza el bbox del quad a 0-1, así que un pie fuera de encuadre era
 * GEOMÉTRICAMENTE INVISIBLE — `areaDeQuad` no lo nota y `quadSesgado(quad)` sigue
 * siendo false porque el quad ES identidad. Un lado con papel > `PAPELO_PERIMETRO_MAX`
 * significa
 * que el papel continúa más allá del foto: recorte legítimo, escala > 1.
 */
function papelPorLado(img: HTMLImageElement): { global: number; lados: string[] } {
  const W = 96;
  const H = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * W));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { global: 0, lados: [] };
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const banda = Math.max(1, Math.round(Math.min(W, H) * 0.02));
  const esPapel = (x: number, y: number): boolean => {
    const i = (y * W + x) * 4;
    return 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]! >= LUZ_PAPEL;
  };
  let total = 0;
  let papel = 0;
  const lados = new Map<string, { total: number; papel: number }>();
  const cuenta = (nombre: string, x: number, y: number): void => {
    const s = lados.get(nombre) ?? { total: 0, papel: 0 };
    s.total++;
    if (esPapel(x, y)) s.papel++;
    lados.set(nombre, s);
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const arriba = y < banda;
      const abajo = y >= H - banda;
      const izq = x < banda;
      const der = x >= W - banda;
      if (!(arriba || abajo || izq || der)) continue;
      total++;
      if (esPapel(x, y)) papel++;
      if (arriba) cuenta('superior', x, y);
      if (abajo) cuenta('inferior', x, y);
      if (izq) cuenta('izquierdo', x, y);
      if (der) cuenta('derecho', x, y);
    }
  }
  const fuera = [...lados.entries()]
    .filter(([, s]) => s.total > 0 && s.papel / s.total > PAPELO_PERIMETRO_MAX)
    .map(([nombre]) => nombre);
  return { global: total ? papel / total : 0, lados: fuera };
}

/** Quad de la página con degradación honesta: opencv → sobel → identidad.
 *  `papel` son los LADOS del encuadre por donde el papel se sale del foto
 *  (señal de recorte; vacío = la hoja entra entera o no se pudo medir). */
export async function detectarQuadDeFoto(
  foto: string,
): Promise<{ quad: Quad; origen: OrigenQuad; papel: string[] }> {
  let img: HTMLImageElement | null = null;
  const ladosDe = (i: HTMLImageElement | null): string[] => (i ? papelPorLado(i).lados : []);
  try {
    img = await loadImageMemo(foto);
    if (perimetroEsPapel(img)) return { quad: defaultQuad(), origen: 'identidad', papel: ladosDe(img) };
  } catch {
    /* decode inválido → el detector/Sobel deciden (o lanza HEIC aguas abajo) */
  }
  try {
    const worker = getScannerWorker();
    if (worker && (await conTimeout(worker.waitReady(), false, ESPERA_WORKER_MS))) {
      if (!img) img = await loadImageMemo(foto);
      const out = await conTimeout(
        worker.detect(img, img.naturalWidth, img.naturalHeight),
        null,
        DETECCION_TIMEOUT_MS,
      );
      const f = out?.corners;
      if (f && f.length === 8 && Array.from(f).every((v) => Number.isFinite(v))) {
        const punto = (i: number): { x: number; y: number } => ({
          x: Math.min(1, Math.max(0, f[2 * i]!)),
          y: Math.min(1, Math.max(0, f[2 * i + 1]!)),
        });
        const quad: Quad = [punto(0), punto(1), punto(2), punto(3)];
        const area = areaDeQuad(quad);
        if (area >= AREA_MINIMA && area <= AREA_MAXIMA) {
          return { quad, origen: 'detector', papel: ladosDe(img) };
        }
      }
    }
  } catch {
    /* worker roto o assets sin materializar → heurística del core */
  }
  const detalle = await detectDocumentEdgesDetail(foto);
  if (detalle.origen !== 'identidad') {
    const area = areaDeQuad(detalle.quad);
    if (area < AREA_MINIMA || area > AREA_MAXIMA) {
      return { quad: defaultQuad(), origen: 'identidad', papel: ladosDe(img) };
    }
  }
  return { ...detalle, papel: ladosDe(img) };
}
