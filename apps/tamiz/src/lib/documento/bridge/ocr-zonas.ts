// Relectura de ZONAS a alta resolución (2026-12-08) — la mitad de píxel de
// `packages/scanner-core/molde/reescala-zonas.ts`.
//
// Por qué no basta el sondeo de página (evaluacion.ts:577): relee la hoja entera
// a 2200 y adopta un veredicto en bloque, así que cuatro bandas de 26-160 px no
// mejoran nada si el resto cae. Aquí se amplía SOLO la banda sospechosa y el
// resultado se funde en el mapa de líneas (una zona re-leída reemplaza sus
// líneas, no se agregan lecturas paralelas).
//
// Costo acotado a propósito: se dibuja el rectángulo de la zona directamente
// desde la foto decodificada (`drawImage` con sub-rectángulo de origen), nunca se
// monta un canvas de la página a 3000 px. En el teléfono la RAM es la que manda.

import { canvasCon, loadImageMemo } from '@molde-suite/scanner-core/dominio/image-utils';
import { binarizarConMargen } from '@molde-suite/scanner-core/molde/ocr-pagina';
import {
  LADO_ZONA_REESCALA,
  PX_MINIMO_ZONA,
  cajaDeLinea,
  cajaDePalabras,
  escalaDelRecorte,
  mapearLineasAlMapa,
  whitelistDePatron,
  type RelecturaZona,
  type ZonaReleible,
} from '@molde-suite/scanner-core/molde/reescala-zonas';
import { whitelistDeNormalizador } from '@molde-suite/scanner-core/molde/normalizadores';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { CONF_MIN } from '@molde-suite/scanner-core/molde/veredicto-campo';
import { logger } from '../../logger';
import { ocrLines, proveedorOcrTamiz } from '../molde/ocr-proveedor';

/** Alto mínimo de un recorte para que tenga sentido amplificarlo. */
const ALTO_MINIMO_PX = 8;

/** Holgura del recorte: 3 % del ancho y 35 % del alto de la zona. Sin holgura,
 *  el glifo que asoma por el borde del `rect` se corta y la releída sale peor
 *  que la base; con exceso, entra la línea vecina y el reemplazo de mapa se
 *  lleva por delante lecturas ajenas. */
const HOLGURA_X = 0.03;
const HOLGURA_Y = 0.35;

/** Holgura del recorte de la PALABRA: chica a propósito — solo cubre el
 *  antialiasing del glifo y el borde del bbox, sin arrastrar el rótulo. */
const HOLGURA_PALABRA_X = 0.1;
const HOLGURA_PALABRA_Y = 0.4;

export interface ResultadoRelectura {
  relecturas: RelecturaZona[];
  /** Zonas que se dejaron de releer, con el número por el que se dejaron. */
  saltadas: { id: string; etiqueta: string; motivo: string }[];
  ms: number;
}

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

/**
 * Relee cada zona en su propio recorte amplificado a `lado` (1900) px de lado
 * mayor, con PSM 6 (bloque uniforme: admite que la banda traiga dos líneas).
 *
 * `canvasPagina` es el lienzo cuyas dims definen el espacio del mapa de líneas
 * base; `fuente` es la MISMA hoja sin escalar (dataURL del pipeline) y
 * `lineasBase` el mapa de la pasada completa, para saber qué línea impresa
 * contiene cada zona. Las cajas normalizadas valen para los dos lienzos porque
 * salen del mismo warp.
 */
export async function releerZonasEnAlta(
  canvasPagina: HTMLCanvasElement,
  fuente: string,
  zonas: ZonaReleible[],
  lineasBase: LineaOcr[],
  opts?: { lado?: number },
): Promise<ResultadoRelectura> {
  const t0 = performance.now();
  const lado = opts?.lado ?? LADO_ZONA_REESCALA;
  const relecturas: RelecturaZona[] = [];
  const saltadas: ResultadoRelectura['saltadas'] = [];
  if (zonas.length === 0) return { relecturas, saltadas, ms: 0 };
  let img: HTMLImageElement;
  try {
    img = await loadImageMemo(fuente);
  } catch (e) {
    // Aditivo: sin fuente decodificable no hay releída y la corrida sigue igual.
    logger.warn('[molde] sin fuente para reescalar zonas', { mensaje: (e as Error).message });
    return { relecturas, saltadas: zonas.map((z) => ({ id: z.id, etiqueta: z.etiqueta, motivo: 'fuente' })), ms: 0 };
  }
  const FW = img.naturalWidth;
  const FH = img.naturalHeight;
  const W = canvasPagina.width;
  const H = canvasPagina.height;
  for (const z of zonas) {
    const zonaPx: [number, number, number, number] = [
      z.rect.x * W,
      z.rect.y * H,
      (z.rect.x + z.rect.w) * W,
      (z.rect.y + z.rect.h) * H,
    ];
    // El recorte depende de lo que el motor HAYA LEÍDO. Si reconoció palabras
    // dentro de la zona (fecha con conf 0 incluida), se relee SOLO el valor —
    // sin rótulo ni línea vecina — en modo una línea, que es lo que evita que
    // PSM 6 parta la fecha. Sin palabras (`no_encontrado`) no existe recorte de
    // palabra: se relee la LÍNEA COMPLETA como hasta ahora (con `zona.x = 0` el
    // rect es el propio rótulo y recortarlo devolvería una línea mutilada).
    const cajaPal = cajaDePalabras(zonaPx, lineasBase);
    const modo: 'palabra' | 'linea' = cajaPal ? 'palabra' : 'linea';
    const banda = cajaPal ?? cajaDeLinea(zonaPx, lineasBase);
    const padX = Math.max(2, (banda[2] - banda[0]) * (cajaPal ? HOLGURA_PALABRA_X : HOLGURA_X));
    const padY = Math.max(2, (banda[3] - banda[1]) * (cajaPal ? HOLGURA_PALABRA_Y : HOLGURA_Y));
    const nx0 = clamp01((banda[0] - padX) / W);
    const ny0 = clamp01((banda[1] - padY) / H);
    const nx1 = clamp01((banda[2] + padX) / W);
    const ny1 = clamp01((banda[3] + padY) / H);
    const sx = Math.floor(nx0 * FW);
    const sy = Math.floor(ny0 * FH);
    // El recorte se describe con sus DOS bordes (no con ancho menos origen): la
    // primera versión restaba `sx` al ANCHO y entregaba franjas de 1 px.
    const ex = Math.min(FW, Math.ceil(nx1 * FW));
    const ey = Math.min(FH, Math.ceil(ny1 * FH));
    const sw = Math.max(1, ex - sx);
    const sh = Math.max(1, ey - sy);
    if (sw < PX_MINIMO_ZONA || sh < ALTO_MINIMO_PX) {
      saltadas.push({ id: z.id, etiqueta: z.etiqueta, motivo: `recorte ${sw}x${sh}` });
      continue;
    }
    const k = escalaDelRecorte(sw, sh, lado);
    const cw = Math.max(1, Math.round(sw * k));
    const ch = Math.max(1, Math.round(sh * k));
    const recorte = canvasCon(cw, ch);
    const ctx = recorte.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      saltadas.push({ id: z.id, etiqueta: z.etiqueta, motivo: 'sin contexto 2D' });
      continue;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    // B/N del core (unsharp + sombras + Bradley-Roth + despeckle) SIN marco: con
    // marco las dims del OCR ya no serían las del rectángulo y el mapeo de vuelta
    // al mapa de la página desplazaría las cajas.
    const preparado = binarizarConMargen(recorte, 0) ?? recorte;
    const cajaRecorte: [number, number, number, number] = [nx0 * W, ny0 * H, nx1 * W, ny1 * H];
    // En modo palabra la caja de la línea/fusión es la unión EXACTA de las
    // palabras detectadas, no el recorte con holgura: con la holgura el bbox
    // sintético crecía ~12 px y la línea reconstruida se comía la vecina
    // (medido: «Forma de pago» caía en A-04). La holgura es solo para el píxel.
    const caja: [number, number, number, number] = cajaPal ?? cajaRecorte;
    try {
      if (modo === 'palabra') {
        // Whitelist derivada del molde: primero del `patron` (con `\d{1,2}/\d{1,2}/\d{4}`
        // Tesseract no puede devolver `O` por `0` ni `l` por `1`); si el patrón no
        // derivó nada, del `normalizador` declarado (v3.7.0, plan de autonomía:
        // `solo_digitos` → dígitos, `alfanumerico_mayus` → A-Z0-9). Sin ninguno no
        // se restringe nada (→ null).
        const whitelist = whitelistDePatron(z.patron) ?? whitelistDeNormalizador(z.normalizador ?? 'ninguno');
        const lee = (psm: '7' | '8') =>
          proveedorOcrTamiz.ocrTextoUnico(preparado, { psm, ...(whitelist ? { whitelist } : {}) });
        let r = await lee('7');
        // Segundo intento SOLO si el primero no dio texto o lo dio con confianza
        // bajo CONF_MIN; una palabra sola a veces gana en PSM 8. Máximo 2 vuelos.
        if (!r.texto.trim() || r.conf === null || r.conf < CONF_MIN) {
          const r8 = await lee('8');
          if (r8.texto.trim() && (r.conf === null || (r8.conf ?? 0) > r.conf)) r = r8;
        }
        const texto = r.texto.replace(/\s+/g, ' ').trim();
        relecturas.push({
          rectPx: caja,
          lineas: texto ? [{ texto, bbox: caja, palabras: [{ texto, conf: r.conf ?? 0, bbox: caja }] }] : [],
        });
        logger.info('[molde] zona releída a alta resolución', {
          campo: z.etiqueta,
          estado: z.estado,
          modo,
          whitelist: whitelist ?? '',
          basePx: Math.round(banda[2] - banda[0]),
          escala: Number(k.toFixed(2)),
          conf: r.conf,
          conTexto: Boolean(texto),
        });
      } else {
        const { lines } = await ocrLines(preparado, { psm: '6' });
        relecturas.push({
          rectPx: caja,
          lineas: mapearLineasAlMapa(lines, caja, { w: preparado.width, h: preparado.height }),
        });
        logger.info('[molde] zona releída a alta resolución', {
          campo: z.etiqueta,
          estado: z.estado,
          modo,
          basePx: Math.round(banda[2] - banda[0]),
          escala: Number(k.toFixed(2)),
          lineas: lines.length,
        });
      }
    } catch (e) {
      // Una zona que revienta no puede tumbar la corrida: se queda su lectura base.
      saltadas.push({ id: z.id, etiqueta: z.etiqueta, motivo: (e as Error).message.slice(0, 60) });
    }
  }
  return { relecturas, saltadas, ms: Math.round(performance.now() - t0) };
}
