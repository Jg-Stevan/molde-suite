/// <reference types="bun-types" />
// Tests del ENCUADRE de los recortes de firma (plan 2026-11-30, petición del dueño:
// «que las zonas de los recortes de las firmas se adapte según el tamaño de la
// imagen… lo que cambia es cuánto ocupa la hoja en el encuadre», con la decisión
// explícita de que sea «SOLO LO VISUAL»).
//
// Qué fija cada bloque:
//   1. `escalaDeEncuadre`: el cociente rótulo-medido / rótulo-declarado es la escala de
//      la hoja en el marco. Mediana (un rótulo pegado a otro no arrastra la página),
//      mínimo 3 anclas, y banda [0,5, 1,8] — fuera de ella la señal no es encuadre.
//   2. `rectMuestaTinta`: el ancla MEDIDA es el punto fijo; la distancia a ella y el
//      tamaño se escalan, y el rect sigue dentro de la página.
//   3. Corrida completa con la hoja al 65 % del encuadre: el `crop_dims` del recorte
//      CAMBIA con `k` y `ratio` / `estado` / `score` NO se mueven. Esta es la regresión
//      que protege la decisión «solo lo visual».
//
// Bun no trae DOM: el arnés es el canvas en memoria compartido (`canvas-falso.ts`).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  encuadreDifiere,
  evaluarDocumentoUniversal,
  escalaDeEncuadre,
  rectMuestraTinta,
} from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import { comoCanvas, lienzo, montarDomFalso, pincel, trazo } from './canvas-falso';
import type { CampoUniversal, MoldeUniversal, RectNorm, ResultadoCampoUniversal, ResultadoUniversal } from './universal-types';

const CW = 1000;
const CH = 1400;

const res = (
  parcial: Partial<ResultadoCampoUniversal> & { id: string },
): ResultadoCampoUniversal =>
  ({
    etiqueta: parcial.id,
    tipo: 'firma',
    pagina: 1,
    estado: 'ok',
    valor: null,
    conf: 0.9,
    rect: { x: 0.1, y: 0.8, w: 0.3, h: 0.08 },
    banderas: [],
    ...parcial,
  }) as ResultadoCampoUniversal;

const def = (
  parcial: Partial<CampoUniversal> & { id: string },
): CampoUniversal =>
  ({
    etiqueta: parcial.id,
    tipo: 'firma',
    pagina: 1,
    estrategia: 'ancla_relativa',
    zona: { x: 0, y: 0.02, w: 0.3, h: 0.08 },
    ancla: { texto: 'FIRMA', rect: { x: 0.3, y: 0.9, w: 0.06, h: 0.012 } },
    ...parcial,
  }) as unknown as CampoUniversal;

/** `n` anclas cuya hoja mide `k` veces la referencia (mismo w/h escalados). */
function anclas(k: number, n = 4): { defs: CampoUniversal[]; res: ResultadoCampoUniversal[] } {
  const defs: CampoUniversal[] = [];
  const rs: ResultadoCampoUniversal[] = [];
  for (let i = 0; i < n; i++) {
    const id = `c${i}`;
    defs.push(def({ id }));
    rs.push(
      res({
        id,
        fuente: 'ancla',
        ancla_rect: { x: 0.3 * k, y: 0.9 * k, w: 0.06 * k, h: 0.012 * k },
      }),
    );
  }
  return { defs, res: rs };
}

describe('escalaDeEncuadre — cuánto ocupa la hoja el encuadre, medido', () => {
  test('hoja al 70 %: cociente por ancla con ≥3 muestras', () => {
    const { defs, res: rs } = anclas(0.7);
    const k = escalaDeEncuadre(defs, rs)!;
    expect(k.ey).toBeCloseTo(0.7, 6);
    expect(k.ex).toBeCloseTo(0.7, 6);
    expect(k.anclas).toBe(4);
    expect(k.origen).toBe('ratios');
    expect(encuadreDifiere(k)).toBe(true);
  });

  test('un outlier NO arrastra: la mediana gana (3 anclas a 0,7 + 1 inflada a 2)', () => {
    const { defs, res: rs } = anclas(0.7, 3);
    defs.push(def({ id: 'x' }));
    rs.push(res({ id: 'x', fuente: 'ancla', ancla_rect: { x: 0.3, y: 0.9, w: 0.12, h: 0.024 } }));
    const k = escalaDeEncuadre(defs, rs)!;
    expect(k.ey).toBeCloseTo(0.7, 6); // mediana de [0,7, 0,7, 0,7, 2] = 0,7
    expect(k.ex).toBeCloseTo(0.7, 6);
    expect(k.anclas).toBe(4);
  });

  test('con menos de 3 anclas NO se inventa escala', () => {
    const { defs, res: rs } = anclas(0.7, 2);
    expect(escalaDeEncuadre(defs, rs)).toBeNull();
  });

  test('fuera de la banda [0,5, 1,8] no es encuadre (es otro papel o un OCR roto)', () => {
    const lejos = anclas(3.5);
    expect(escalaDeEncuadre(lejos.defs, lejos.res)).toBeNull();
    const diminuta = anclas(0.2);
    expect(escalaDeEncuadre(diminuta.defs, diminuta.res)).toBeNull();
  });

  test('solo cuentan anclas LEÍDAS con referencia declarada', () => {
    const { defs, res: rs } = anclas(0.7, 3);
    defs.push(def({ id: 'sinref', ancla: { texto: 'FIRMA' } }));
    rs.push(res({ id: 'sinref', fuente: 'ancla', ancla_rect: { x: 0.3, y: 0.9, w: 0.06, h: 0.012 } }));
    defs.push(def({ id: 'plantilla' }));
    rs.push(res({ id: 'plantilla', fuente: 'referencia', ancla_rect: null }));
    const k = escalaDeEncuadre(defs, rs)!;
    expect(k.anclas).toBe(3);
    expect(k.ey).toBeCloseTo(0.7, 6);
  });

  test('el afín del arnés manda cuando existe (origen «afin», robusto por inliers)', () => {
    const { defs, res: rs } = anclas(1.0, 4);
    const k = escalaDeEncuadre(defs, rs, { anclas: 9, confProyeccion: 0.9, rescatados: 2, escala: { ex: 0.62, ey: 0.62 } })!;
    expect(k.origen).toBe('afin');
    expect(k.ex).toBeCloseTo(0.62, 6);
    expect(k.anclas).toBe(9);
    // Afín fuera de banda ⇒ se ignora y cae a los cocientes (acá: 1,0 ⇒ sin cambio).
    const k2 = escalaDeEncuadre(defs, rs, { anclas: 9, confProyeccion: 0.9, rescatados: 0, escala: { ex: 4, ey: 4 } })!;
    expect(k2.origen).toBe('ratios');
    expect(k2.ex).toBeCloseTo(1, 6);
  });

  test('escala ≈ 1 no se señala: `encuadreDifiere` es el mismo tope que el ajuste', () => {
    expect(encuadreDifiere({ ex: 1, ey: 1 })).toBe(false);
    expect(encuadreDifiere({ ex: 1.05, ey: 0.96 })).toBe(false);
    expect(encuadreDifiere({ ex: 1.09, ey: 1 })).toBe(true);
  });
});

describe('rectMuestraTinta — el ancla medida es el punto fijo', () => {
  const ancla: RectNorm = { x: 0.47, y: 0.9, w: 0.06, h: 0.012 };
  const rect: RectNorm = { x: 0.1, y: 0.78, w: 0.4, h: 0.1 };

  test('escala 0,5: tamaño a la mitad y distancia al ancla a la mitad', () => {
    const m = rectMuestraTinta(rect, ancla, { ex: 0.5, ey: 0.5 })!;
    expect(m.w).toBeCloseTo(0.2, 9);
    expect(m.h).toBeCloseTo(0.05, 9);
    // El centro del rect estaba a dx = 0.3 − 0.5 = −0.2 del ancla ⇒ ahora −0.1.
    expect(m.x + m.w / 2).toBeCloseTo(0.5 - 0.1, 9);
    expect(m.y + m.h / 2).toBeCloseTo(0.906 + (0.83 - 0.906) * 0.5, 9);
  });

  test('k = 1 devuelve el mismo rect (cero deriva cuando no hay encuadre que ajustar)', () => {
    const m = rectMuestraTinta(rect, ancla, { ex: 1, ey: 1 })!;
    // Comparación tolerante: la aritmética del centro introduce ruido de ~1e-17 y un
    // recorte mal alineado se nota en la décima, no en la diecisieteava.
    expect(m.x).toBeCloseTo(rect.x, 9);
    expect(m.y).toBeCloseTo(rect.y, 9);
    expect(m.w).toBeCloseTo(rect.w, 9);
    expect(m.h).toBeCloseTo(rect.h, 9);
  });

  test('el resultante queda dentro de la página (clampRect)', () => {
    const pegada = rectMuestraTinta({ x: 0.9, y: 0.95, w: 0.3, h: 0.2 }, { x: 0.95, y: 0.9, w: 0.04, h: 0.01 }, { ex: 1.7, ey: 1.7 })!;
    expect(pegada.x).toBeGreaterThanOrEqual(0);
    expect(pegada.y).toBeGreaterThanOrEqual(0);
    expect(pegada.x + pegada.w).toBeLessThanOrEqual(1);
    expect(pegada.y + pegada.h).toBeLessThanOrEqual(1);
  });

  test('rect o ancla degenerados ⇒ null (no se inventa recorte)', () => {
    expect(rectMuestraTinta({ x: 0.1, y: 0.1, w: 0, h: 0.05 }, ancla, { ex: 0.7, ey: 0.7 })).toBeNull();
    expect(rectMuestraTinta(rect, { x: 0.1, y: 0.1, w: 0.2, h: 0 }, { ex: 0.7, ey: 0.7 })).toBeNull();
    expect(rectMuestraTinta({ x: NaN, y: 0.1, w: 0.2, h: 0.1 }, ancla, { ex: 0.7, ey: 0.7 })).toBeNull();
  });
});

// ---------------- corrida completa: visual SÍ, medición NO ----------------

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

/** Rótulos del molde, declarados en la hoja de referencia (la que se calibró entera). */
const ROTULOS: { texto: string; x: number; y: number }[] = [
  { texto: 'FECHA', x: 0.22, y: 0.12 },
  { texto: 'IMPORTE', x: 0.62, y: 0.34 },
  { texto: 'FIRMA', x: 0.3, y: 0.62 },
  { texto: 'PAGO', x: 0.66, y: 0.7 },
];

const ROTULO_W = 0.1;
const ROTULO_H = 0.02;

const molde = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'firma_izq', etiqueta: 'Firma izquierda', pagina: 1, tipo: 'firma',
      estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
      ancla: { texto: 'FIRMA', rect: { x: 0.3, y: 0.62, w: ROTULO_W, h: ROTULO_H } },
      zona: { x: -0.12, y: -0.12, w: 0.34, h: 0.1 },
    },
    {
      id: 'fecha', etiqueta: 'Fecha', pagina: 1, tipo: 'texto',
      estrategia: 'ancla_relativa',
      ancla: { texto: 'FECHA', rect: { x: 0.22, y: 0.12, w: ROTULO_W, h: ROTULO_H } },
      zona: { x: 0.11, y: 0, w: 0.16, h: 0.02 },
    },
    {
      id: 'importe', etiqueta: 'Importe', pagina: 1, tipo: 'texto',
      estrategia: 'ancla_relativa',
      ancla: { texto: 'IMPORTE', rect: { x: 0.62, y: 0.34, w: ROTULO_W, h: ROTULO_H } },
      zona: { x: 0.11, y: 0, w: 0.16, h: 0.02 },
    },
    {
      id: 'pago', etiqueta: 'Forma de pago', pagina: 1, tipo: 'texto',
      estrategia: 'ancla_relativa',
      ancla: { texto: 'PAGO', rect: { x: 0.66, y: 0.7, w: ROTULO_W, h: ROTULO_H } },
      zona: { x: 0.11, y: 0, w: 0.16, h: 0.02 },
    },
  ],
} as unknown as MoldeUniversal;

/** Cuadrado oscuro de `alto`×`ancho` px en (x,y): el sustituto de un rótulo impreso. */
function barra(c: ReturnType<typeof lienzo>, x: number, y: number, ancho: number, alto: number): void {
  for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) pincel(c, x + i, y + j, 1, 0);
}

/**
 * `k` = cuánto ocupa la hoja el encuadre. Los rótulos se dibujan ESCALADOS (eso es lo
 * que ve el OCR) y el trazo de la firma queda a la misma escala respecto a su rótulo.
 */
function hoja(k: number): HTMLCanvasElement {
  const c = lienzo(CW, CH, 255);
  for (const r of ROTULOS) {
    barra(c, Math.round(r.x * CW), Math.round(r.y * CH), Math.round(ROTULO_W * k * CW), Math.round(ROTULO_H * k * CH));
  }
  // Firma REAL trazada arriba de su rótulo (el caso que el recorte debe cubrir entera).
  trazo(c, 0.2 * CW, (0.62 - 0.06 * k) * CH, 0.16 * CW * k, 0.05 * CH * k, 5);
  trazo(c, 0.34 * CW, (0.62 - 0.04 * k) * CH, 0.14 * CW * k, 0.045 * CH * k, 5);
  return comoCanvas(c);
}

/** El proveedor devuelve los rótulos a las dims que le toca (mismo `k` que el lienzo). */
function proveedor(k: number): void {
  configurarProveedorOcr({
    ocrLines: async (canvas: HTMLCanvasElement) => {
      const w = canvas.width;
      const h = canvas.height;
      const lines: LineaOcr[] = ROTULOS.map((r) => {
        const bbox: [number, number, number, number] = [
          r.x * w,
          r.y * h,
          (r.x + ROTULO_W * k) * w,
          (r.y + ROTULO_H * k) * h,
        ];
        return { texto: r.texto, bbox, palabras: [{ texto: r.texto, conf: 0.95, bbox }] };
      });
      return { lines, conf: 0.94 };
    },
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
}

const correr = async (
  k: number,
  extras: Parameters<typeof evaluarDocumentoUniversal>[5] = {},
): Promise<ResultadoUniversal> =>
  evaluarDocumentoUniversal([hoja(k)], molde, `fixture-encuadre-${k}.png`, undefined, 0, {
    previews: true,
    arnes: false,
    rubrica: false,
    ...extras,
  });

describe('encuadre en corrida completa — el recorte se adapta, la medición no', () => {
  test('hoja entera (k = 1): se mide ≈1 pero NO se señala ni se mueve el recorte', async () => {
    proveedor(1);
    const res = await correr(1);
    const pg = res.paginas[0];
    // La señal se persiste SIEMPRE que sea medible (es la evidencia de que la hoja va
    // entera, y el chip del Studio la pide); lo que no existe es el AJUSTE.
    expect(pg.encuadre).not.toBeUndefined();
    expect(pg.encuadre!.ex).toBeCloseTo(1, 2);
    expect(pg.encuadre!.origen).toBe('ratios');
    expect(encuadreDifiere(pg.encuadre!)).toBe(false);
    const firma = pg.campos.find((c) => c.id === 'firma_izq')!;
    expect(firma.rect_muestra ?? null).toBeNull();
    expect(firma.banderas).not.toContain('encuadre_ajustado');
    expect(firma.fuente).toBe('ancla');
  }, 120_000);

  test('hoja al 65 %: `encuadre` ≈ 0,65, el rect del recorte escala y el crop cambia', async () => {
    proveedor(0.65);
    const res = await correr(0.65);
    const pg = res.paginas[0];
    expect(pg.encuadre).not.toBeUndefined();
    expect(pg.encuadre!.ex).toBeCloseTo(0.65, 2);
    expect(pg.encuadre!.anclas).toBeGreaterThanOrEqual(3);
    const firma = pg.campos.find((c) => c.id === 'firma_izq')!;
    expect(firma.banderas).toContain('encuadre_ajustado');
    expect(firma.rect_muestra).not.toBeNull();
    const m = firma.rect_muestra!;
    // Tamaño escalado desde el rect de plantilla…
    expect(m.w).toBeLessThan(firma.rect!.w * 0.85);
    expect(m.h).toBeLessThan(firma.rect!.h * 0.85);
    // … anclado al centro del rótulo MEDIDO en esta imagen (el punto fijo). El fixture
    //   dibuja la barra en x = 0,3 sin escalar la POSICIÓN (solo el tamaño), así que el
    //   centro medido es 0,3 + ancho·k/2 — no 0,3·k.
    const cxAncla = firma.ancla_rect!.x + firma.ancla_rect!.w / 2;
    expect(cxAncla).toBeCloseTo(0.3 + (ROTULO_W * 0.65) / 2, 3);
    expect(m.x + m.w / 2).toBeCloseTo(
      cxAncla + (firma.rect!.x + firma.rect!.w / 2 - cxAncla) * pg.encuadre!.ex,
      3,
    );
    // La tarjeta muestra `crop_dims`: tiene que ser EL rect escalado, no el de plantilla.
    expect(Math.abs(firma.crop_dims![0] - m.w * CW)).toBeLessThan(60);
    expect(Math.abs(firma.crop_dims![1] - m.h * CH)).toBeLessThan(60);
  }, 120_000);

  test('REGRESIÓN «solo lo visual»: la MISMA imagen, ajuste apagado vs prendido, mide idéntico', async () => {
    // Dos IMÁGENES distintas no prueban invariancia (cambia hasta el OCR): el control es
    // la misma hoja con `opts.encuadre` apagado y prendido. Si el paso moviera un número
    // de la medición, esta prueba lo atrapa.
    proveedor(0.65);
    const apagado = await correr(0.65, { encuadre: false });
    proveedor(0.65);
    const prendido = await correr(0.65, { encuadre: true });
    expect(apagado.paginas[0].encuadre).toBeUndefined();
    expect(prendido.score).toBe(apagado.score);
    const base = new Map(apagado.paginas[0].campos.map((c) => [c.id, c]));
    let ajustados = 0;
    for (const c of prendido.paginas[0].campos) {
      const b = base.get(c.id)!;
      expect(c.estado).toBe(b.estado);
      expect(c.valor).toEqual(b.valor);
      expect(c.fuente).toBe(b.fuente);
      // `ratio` puede ser null en ambos; cuando hay medición, igual byte a byte.
      expect(c.ratio).toBe(b.ratio);
      // LO QUE SE MIDE no se mueve: el rect de medición es idéntico.
      expect(c.rect).toEqual(b.rect ?? c.rect);
      if (!c.rect_muestra) continue;
      ajustados++;
      expect(c.banderas).toContain('encuadre_ajustado');
      // Lo único que cambia es el recorte que se enseña: más chica la hoja, más chica la
      // franja (y con ella `crop_dims`).
      expect(c.crop_dims![0]).toBeLessThan(b.crop_dims![0]);
      expect(c.crop_dims![1]).toBeLessThan(b.crop_dims![1]);
    }
    expect(ajustados).toBeGreaterThanOrEqual(1);
    // Con el paso apagado, ningún campo recibe señal visual.
    for (const c of apagado.paginas[0].campos) {
      expect(c.rect_muestra ?? null).toBeNull();
      expect(c.banderas).not.toContain('encuadre_ajustado');
    }
  }, 240_000);
});
