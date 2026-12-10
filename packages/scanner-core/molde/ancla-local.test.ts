// FASE 2 (plan `stoic-lake-swan`) — pruebas del ancla local de tinta.
//
// Dos capas, cada una con su responsabilidad:
//   · `reglasHorizontales` (tabla-imagen.ts) — ver UNA raya impresa. `reticulaDesdeImagen`
//     exige ≥2 reglas porque busca una TABLA; la banda de firmas tiene UNA raya por
//     columna, así que el detector de tablas devolvía vacío justo en el caso que nos
//     importa. Aquí se fija que la soledad no es un motivo para ignorar una línea.
//   · `anclaLocal` (ancla-local.ts) — convertir esa raya en una caja: apoyo del canto
//     inferior, recuadro entre dos rayas, y los casos en que NO se toca el recorte.
//
// Los lienzo son de 800×1000: las franjas de firma reales miden ~0,08 de alto de página
// y `binarizarZona` pide ≥60 px por lado (ZONA_MIN_PX); a 1000 px de alto eso es 0,06.

import { describe, expect, test } from 'bun:test';
import { anclaLocal, ANCLA_INSIGNIA } from './ancla-local';
import { reglasHorizontales, reticulaDesdeImagen } from './tabla-imagen';
import { comoCanvas, lienzo, pincel, regla } from './canvas-falso';
import type { RectNorm } from './universal-types';

const W = 800;
const H = 1000;
const yPx = (f: number) => Math.round(f * H);
const xPx = (f: number) => Math.round(f * W);
const caja = (x: number, y: number, w: number, h: number): RectNorm => ({ x, y, w, h });

const ZONA: RectNorm = caja(0.1, 0.5, 0.4, 0.3);

describe('reglasHorizontales — la raya impresa se ve aunque no haya tabla', () => {
  test('UNA sola raya: la retícula dice «ninguno» y este detector la publica', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.65), 0, xPx(0.1), xPx(0.5));
    const reglas = reglasHorizontales(comoCanvas(p), ZONA);
    expect(reglas.length).toBe(1);
    expect(Math.abs(reglas[0].y - 0.65)).toBeLessThan(0.004);
    expect(reglas[0].h).toBeLessThanOrEqual(0.01);
    expect(reticulaDesdeImagen(comoCanvas(p), ZONA)!.senal).toBe('ninguno');
  });

  test('publica el EXTENTO de cada raya (x, w), no solo su y', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.65), 0, xPx(0.15), xPx(0.45));
    const [r] = reglasHorizontales(comoCanvas(p), ZONA);
    expect(Math.abs(r.x - 0.15)).toBeLessThan(0.005);
    expect(Math.abs(r.x + r.w - 0.45)).toBeLessThan(0.005);
  });

  test('dos rayas a distinta altura → dos bandas ordenadas', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.6), 0, xPx(0.1), xPx(0.5));
    regla(p, yPx(0.72), 0, xPx(0.1), xPx(0.5));
    const reglas = reglasHorizontales(comoCanvas(p), ZONA);
    expect(reglas.length).toBe(2);
    expect(Math.abs(reglas[0].y - 0.6)).toBeLessThan(0.004);
    expect(Math.abs(reglas[1].y - 0.72)).toBeLessThan(0.004);
  });

  test('papel limpio → ninguna raya', () => {
    const p = lienzo(W, H, 255);
    expect(reglasHorizontales(comoCanvas(p), ZONA)).toEqual([]);
  });

  test('un guion de texto no es línea impresa (no llega al kernel)', () => {
    const p = lienzo(W, H, 255);
    pincel(p, xPx(0.12), yPx(0.65), xPx(0.1), 3);
    expect(reglasHorizontales(comoCanvas(p), ZONA)).toEqual([]);
  });

  test('una rúbrica tocando la raya no la engrosa ni la desubica', () => {
    const p = lienzo(W, H, 255);
    const y = yPx(0.65);
    regla(p, y, 0, xPx(0.1), xPx(0.5));
    for (let k = 0; k <= 160; k++) {
      const yy = y + Math.round(12 * Math.sin((k / 160) * Math.PI * 2 * 2.5));
      pincel(p, xPx(0.16) + k, yy, 4, 0);
    }
    const reglas = reglasHorizontales(comoCanvas(p), ZONA);
    expect(reglas.length).toBe(1);
    expect(Math.abs(reglas[0].y - 0.65)).toBeLessThan(0.004);
    expect(reglas[0].h).toBeLessThanOrEqual(0.006);
  });
});

describe('anclaLocal — la caja se apoya en el papel, no en la plantilla', () => {
  const ESPERADA = caja(0.15, 0.63, 0.4, 0.08); // canto inferior en 0,71

  test('regla debajo de la caja: el canto inferior CAE sobre la raya y se conserva x/w', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.8), 0, xPx(0.1), xPx(0.6));
    const out = anclaLocal(comoCanvas(p), ESPERADA, 'firma')!;
    expect(out.senal).toBe('regla');
    expect(out.caja.x).toBeCloseTo(0.15, 6);
    expect(out.caja.w).toBeCloseTo(0.4, 6);
    expect(out.caja.h).toBeCloseTo(0.08, 6);
    expect(Math.abs(out.caja.y + out.caja.h - 0.8)).toBeLessThan(0.006);
    expect(out.delta).toBeGreaterThan(ANCLA_INSIGNIA);
  });

  test('dos rayas que encuadran la franja → recuadro: la caja queda ENTRE las dos', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.6), 0, xPx(0.1), xPx(0.6));
    regla(p, yPx(0.8), 0, xPx(0.1), xPx(0.6));
    const out = anclaLocal(comoCanvas(p), ESPERADA, 'firma')!;
    expect(out.senal).toBe('caja');
    expect(out.caja.x).toBeCloseTo(0.15, 6);
    expect(out.caja.w).toBeCloseTo(0.4, 6);
    expect(Math.abs(out.caja.y - 0.606)).toBeLessThan(0.006);
    expect(Math.abs(out.caja.y + out.caja.h - 0.8)).toBeLessThan(0.006);
  });

  test('sin raya no hay ancla: el recorte queda como lo dibujó el molde', () => {
    const p = lienzo(W, H, 255);
    expect(anclaLocal(comoCanvas(p), ESPERADA, 'firma')).toBeNull();
  });

  test('la raya ya está en el canto declarado: el papel CONFIRMA la caja sin moverla', () => {
    // 2026-12-09: antes esto devolvía `null` y el llamador no podía distinguir
    // «el papel coincide» de «el papel no dice nada» — el campo se quedaba sin medir.
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.701), 0, xPx(0.1), xPx(0.6));
    const out = anclaLocal(comoCanvas(p), ESPERADA, 'firma')!;
    expect(out.confirmada).toBe(true);
    expect(out.delta).toBeLessThan(ANCLA_INSIGNIA);
    // La caja sigue siendo la del canto sobre la raya: el llamador decide no tocarla.
    expect(Math.abs(out.caja.y + out.caja.h - 0.701)).toBeLessThan(0.006);
  });

  test('la raya fuera de la ventana de búsqueda no se usa (no es SU franja)', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.9), 0, xPx(0.1), xPx(0.6));
    expect(anclaLocal(comoCanvas(p), ESPERADA, 'firma')).toBeNull();
  });

  test('cada firma toma SU raya: la de la columna vecina no vale', () => {
    // Los datos reales del molde del dueño: firma_receptor en x 0,52 w 0,33.
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.86), 0, xPx(0.13), xPx(0.47)); // raya IZQUIERDA, más cerca del canto
    regla(p, yPx(0.895), 0, xPx(0.52), xPx(0.865)); // raya DERECHA: la que le toca
    const out = anclaLocal(comoCanvas(p), caja(0.52, 0.745, 0.33, 0.11), 'firma')!;
    expect(out.senal).toBe('regla');
    expect(out.caja.x).toBeCloseTo(0.52, 6);
    expect(Math.abs(out.caja.y + out.caja.h - 0.895)).toBeLessThan(0.006);
    expect(out.delta).toBeGreaterThan(0.02);
    expect(out.delta).toBeLessThan(0.08);
  });

  test('casilla (celda): una sola raya es un separador de fila, no ubica la marca', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.8), 0, xPx(0.1), xPx(0.6));
    expect(anclaLocal(comoCanvas(p), ESPERADA, 'celda')).toBeNull();
    regla(p, yPx(0.6), 0, xPx(0.1), xPx(0.6));
    const conRecuadro = anclaLocal(comoCanvas(p), ESPERADA, 'celda')!;
    expect(conRecuadro.senal).toBe('caja');
  });

  test('caja degenerada (h ≤ 0): no inventa un recorte', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.8), 0, xPx(0.1), xPx(0.6));
    expect(anclaLocal(comoCanvas(p), caja(0.15, 0.63, 0.4, 0), 'firma')).toBeNull();
  });
});

describe('anclaLocal — el RÓTULO impreso («Firma») encuadra la caja', () => {
  // Recorte real del dueño (741×931, medido 2026-12-09): la caja declarada termina en
  // 0,8958 pero el recuadro impreso quedó en 0,8711..0,9689 — el pie se fue abajo con
  // el recorte. Sin el rótulo como semilla, el canto elegía la raya de «Forma de pago»
  // como borde de arriba, el delta salía insignificante y el campo NO se medía.
  const ESPERADA = caja(0.1238, 0.8087, 0.3762, 0.0871);
  const ROTULO = caja(0.2923, 0.8745, 0.0398, 0.008);
  const hojaRecorte = () => {
    const p = lienzo(W, H, 255);
    for (const [y, x0, x1] of [
      [0.8067, 0.0729, 0.5506],
      [0.8314, 0.1916, 0.5506],
      [0.8389, 0.0729, 0.5506],
      [0.8636, 0.1849, 0.5506],
      [0.8711, 0.0729, 0.5506],
      [0.9689, 0.0729, 0.5506],
    ] as [number, number, number][]) {
      regla(p, yPx(y), 0, xPx(x0), xPx(x1));
    }
    return p;
  };

  test('sin rótulo el canto elige la raya de arriba: solo CONFIRMA, no reubica', () => {
    // El caso que motivó la semilla: 0,8711 (raya de «Forma de pago») contra el canto
    // declarado 0,8958 queda a delta < insignia, así que el recorte no se mueve.
    const out = anclaLocal(comoCanvas(hojaRecorte()), ESPERADA, 'firma')!;
    expect(out.confirmada).toBe(true);
    expect(out.delta).toBeLessThan(ANCLA_INSIGNIA);
  });

  test('con rótulo: la caja es el par de reglas que lo ENCUADRA, no la raya de arriba', () => {
    const out = anclaLocal(comoCanvas(hojaRecorte()), ESPERADA, 'firma', ROTULO)!;
    expect(out.senal).toBe('caja');
    expect(Math.abs(out.caja.y - 0.8722)).toBeLessThan(0.006);
    expect(Math.abs(out.caja.y + out.caja.h - 0.9689)).toBeLessThan(0.006);
    expect(out.caja.x).toBeCloseTo(0.1238, 6);
    expect(out.caja.w).toBeCloseTo(0.3762, 6);
    expect(out.delta).toBeGreaterThan(ANCLA_INSIGNIA);
    expect(out.delta).toBeLessThan(0.12);
  });

  test('rótulo por debajo de la última raya: la raya contigua ubica el apoyo (regla), la lejana no encuadra', () => {
    // r18 (2026-12-10): con rótulo declarado SOLO habla la raya contigua a él. Aquí la
    // de 0,8 lo es (|0,8−0,858| ≤ ANCLA_ROTULO_CONTIGUO) y la de 0,6 está a 0,26: era
    // renglón ajeno y el par falso (borde de tabla + raya) se tragó texto impreso — el
    // `ok` medido en la hoja 01 del comprobante.
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.6), 0, xPx(0.1), xPx(0.6));
    regla(p, yPx(0.8), 0, xPx(0.1), xPx(0.6));
    const out = anclaLocal(comoCanvas(p), caja(0.15, 0.63, 0.4, 0.08), 'firma', caja(0.15, 0.85, 0.04, 0.008))!;
    expect(out.senal).toBe('regla');
    expect(Math.abs(out.caja.y + out.caja.h - 0.8)).toBeLessThan(0.006);
    expect(Math.abs(out.caja.y - 0.72)).toBeLessThan(0.006);
  });

  test('un encuadre desproporcionado (3,5× la caja declarada) no se acepta', () => {
    const p = lienzo(W, H, 255);
    regla(p, yPx(0.6), 0, xPx(0.1), xPx(0.6));
    regla(p, yPx(0.9), 0, xPx(0.1), xPx(0.6));
    // r18 (2026-12-10): las dos rayas están a ≥0,10 del rótulo (0,704) — ninguna es
    // contigua a la etiqueta, así que el papel NO habla de este campo y la caja queda
    // intacta sin bandera (antes el canto confirmaba 0,9 por puro accidente de window).
    expect(anclaLocal(comoCanvas(p), ESPERADA, 'firma', caja(0.15, 0.7, 0.04, 0.008))).toBeNull();
  });
});
