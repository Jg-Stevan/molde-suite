/// <reference types="bun-types" />
// Tests de la GUARDA DE FONDO de las firmas (ronda #35, 2026-12-04).
//
// De dónde sale: el arnés cerraba `ok` con `firma_con_tinta` en dos cajas de un papel
// SIN rúbrica (`01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-03.jpg`). La causa
// no es un umbral mal calibrado: `binarizeNoLines` umbraliza CONTRA LA PROPIA ZONA, así que
// una caja a mitad papel / mitad sombra produce «trazo» sin tinta. Lo que separa los dos
// mundos es el NEGRO CRUDO de la banda (0,000–0,081 papel vs 0,553–1,000 sombra), no la
// densidad. Ficha: `lessons/recibo_pago/2026-12-04-tinta-fuera-de-papel-niega-ok.md`.
//
// Qué fija cada bloque:
//   1. Sobre papel, una rúbrica real sigue cerrando `ok` (la guarda no aplanó el motor).
//   2. Sobre sombra, la densidad SÍ afirma (ratio ≥ umbral) y el veredicto NO:
//      `requiere_revision` + `firma_fuera_de_papel`. Esa disparidad es toda la guarda.
//   3. La guarda es NEGATIVA: jamás convierte un vacío en ok, y un papel claro no se marca.
//   4. `medicionBruta:false` apaga la CLAVE (contrato #34) pero NO la decisión: una señal
//      de veredicto no puede depender de un interruptor de diagnóstico.
//   5. El escalón de tinta (`aplicarEscalonTinta`), que mueve la caja al trazo, cae del mismo
//      lado: una sombra también agrupa clústeres oscuros.
//
// Regla V6: fixture sintético — ningún dato ni píxel de papel real aquí.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { PISO_NO_PAPEL } from './imageproc';
import { aplicarEscalonTinta, evaluarDocumentoUniversal } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import { comoCanvas, lienzo, montarDomFalso, pincel, trazo } from './canvas-falso';
import type { CampoUniversal, MoldeUniversal, ResultadoCampoUniversal } from './universal-types';

const CW = 1000;
const CH = 1400;
const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

/** Rótulo impreso de la caja (glifos de 16 px: lo que sobrevive al filtro de líneas). */
const ROTULO = { texto: 'FIRMA', x: 0.3, y: 0.72, w: 0.1, h: 0.02 };

const molde = {
  version: '3.6.0',
  tipo_documento: 'recibo',
  campos: [
    {
      id: 'firma', etiqueta: 'Firma', pagina: 1,
      tipo: 'firma', estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
      ancla: { texto: ROTULO.texto, rect: ROTULO },
      // La BANDA es la franja por encima del rótulo: ahí va la rúbrica.
      zona: { x: -0.05, y: -0.14, w: 0.25, h: 0.14 },
    },
  ],
} as unknown as MoldeUniversal;

/** Rect normalizado → píxeles, para pintar la sombra del escritorio. */
function recto(c: ReturnType<typeof lienzo>, x: number, y: number, w: number, h: number, v: number): void {
  for (let j = Math.round(y * CH); j < Math.round((y + h) * CH); j++) {
    for (let i = Math.round(x * CW); i < Math.round((x + w) * CW); i++) pincel(c, i, j, 1, v);
  }
}

function palabra(c: ReturnType<typeof lienzo>, x: number, y: number, ancho: number, alto: number): void {
  const glifo = Math.max(4, Math.round(alto * 0.35));
  const paso = Math.max(glifo + 2, Math.round(ancho / 5));
  for (let g = 0; g < 5; g++) {
    const gx = x + g * paso;
    if (gx + glifo > x + ancho) break;
    recto(c, gx / CW, y / CH, glifo / CW, alto / CH, 0);
  }
}

/**
 * Hoja sintética. `sombra` pinta el FONDO de la banda en gris 90 (escritorio bajo el pie de
 * la hoja: más oscuro que el papel, menos que la tinta), que es exactamente la configuración
 * que engaña al binarizador adaptativo. `conTrazo` dibuja la rúbrica en negro (0).
 */
function hoja(opts: { sombra: boolean; conTrazo: boolean }): HTMLCanvasElement {
  const c = lienzo(CW, CH, 255);
  if (opts.sombra) recto(c, 0.2, 0.55, 0.25, 0.2, 90);
  palabra(c, Math.round(ROTULO.x * CW), Math.round(ROTULO.y * CH), Math.round(ROTULO.w * CW), 16);
  if (opts.conTrazo) {
    // Rúbrica de DOS TRAZOS separados y angostos (medido con sonda). Cada requisito es un
    // fallo que se pagó aquí: si son UN SOLO clúster fusionado el escalón lo frena con
    // `trazos_insuficientes` (`RUBRICA_FIRMA_MIN_TRAZOS = 2`); si el clúster cruza menos de
    // `anchoClusterFrac 0,18` del ancho de RASTREO —que es la página entera— no hay
    // candidato; si es ancha y tendida, `inkRatio` la cuenta como línea impresa
    // (`fraccion_ancho 0,5`) y el detector la descarta por gruesa (`esTrazoGrueso`).
    // Con esta forma: densidad de banda ≈ 0,041 (> 1,4× umbral ⇒ `ok` legítimo), clúster de
    // 213 px con `ratio` 0,061, `fill` 0,10 y `grosor/largo` 0,07.
    trazo(c, 0.25 * CW, 0.629 * CH, 0.1 * CW, 0.093 * CH, 3, 0, 1.2);
    trazo(c, 0.36 * CW, 0.664 * CH, 0.1 * CW, 0.093 * CH, 3, 0, 1.2);
  }
  return comoCanvas(c);
}

function proveedor(): void {
  configurarProveedorOcr({
    ocrLines: async (canvas: HTMLCanvasElement) => {
      const w = canvas.width;
      const h = canvas.height;
      const bbox: [number, number, number, number] = [
        ROTULO.x * w, ROTULO.y * h, (ROTULO.x + ROTULO.w) * w, (ROTULO.y + ROTULO.h) * h,
      ];
      const lines: LineaOcr[] = [{ texto: ROTULO.texto, bbox, palabras: [{ texto: ROTULO.texto, conf: 0.95, bbox }] }];
      return { lines, conf: 0.94 };
    },
    ocrTextoUnico: async () => ({ texto: '', conf: null }),
  });
}

const correr = async (
  opts: { sombra: boolean; conTrazo: boolean },
  extras: Record<string, unknown> = {},
): Promise<ResultadoCampoUniversal> => {
  proveedor();
  const res = await evaluarDocumentoUniversal([hoja(opts)], molde, 'fixture-fondo.png', undefined, 0, {
    previews: true, arnes: false, rubrica: false, encuadre: false, ...extras,
  });
  return res.paginas[0].campos.find((c) => c.id === 'firma')!;
};

describe('guarda de fondo — la caja puede estar sobre sombra', () => {
  test('papel + rúbrica: sigue `ok` y la guarda no dispara', async () => {
    const firma = await correr({ sombra: false, conTrazo: true });
    expect(firma.banderas).not.toContain('firma_fuera_de_papel');
    expect(firma.estado).toBe('ok');
    expect(firma.negro_banda!).toBeLessThanOrEqual(PISO_NO_PAPEL);
  }, 180_000);

  test('sombra + rúbrica: la densidad afirma y el veredicto niega (eso ES la guarda)', async () => {
    const firma = await correr({ sombra: true, conTrazo: true });
    // El binarizador local ve «trazo» en todo lo que contraste con el gris: la medida sola
    // diría firma. Si esta aserción cae, la guarda está tapando un hueco que no existe.
    expect(firma.ratio!).toBeGreaterThanOrEqual(0.02);
    expect(firma.negro_banda!).toBeGreaterThan(PISO_NO_PAPEL);
    expect(firma.banderas).toContain('firma_fuera_de_papel');
    expect(firma.estado).toBe('requiere_revision');
    // Regla 7: se muestra la lectura, no se afirma.
    expect(firma.estado).not.toBe('ok');
  }, 180_000);

  test('es NEGATIVA: un papel claro sin trazo no se marca ni se inventa', async () => {
    const firma = await correr({ sombra: false, conTrazo: false });
    expect(firma.banderas).not.toContain('firma_fuera_de_papel');
    expect(firma.negro_banda!).toBeLessThanOrEqual(PISO_NO_PAPEL);
    expect(['firma_pendiente', 'no_encontrado']).toContain(firma.estado);
  }, 180_000);

  test('sombra SIN trazo: tampoco cierra nada, y la caja queda nombrada', async () => {
    const firma = await correr({ sombra: true, conTrazo: false });
    expect(firma.estado).not.toBe('ok');
    expect(firma.banderas).toContain('firma_fuera_de_papel');
  }, 180_000);

  test('kill-switch #34: apagado no hay clave, pero la decisión es la MISMA', async () => {
    const con = await correr({ sombra: true, conTrazo: true }, { medicionBruta: true });
    const sin = await correr({ sombra: true, conTrazo: true }, { medicionBruta: false });
    expect('negro_banda' in sin).toBe(false);
    expect(typeof con.negro_banda).toBe('number');
    expect(sin.estado).toBe(con.estado);
    expect(sin.banderas).toEqual(con.banderas);
    expect(sin.ratio).toBe(con.ratio);
  }, 180_000);
});

describe('escalón de tinta — el mismo suelo bajo la caja movida', () => {
  const campoFirma = {
    id: 'firma', etiqueta: 'Firma del acreedor', pagina: 1, tipo: 'firma',
    estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
    ancla: { texto: 'FIRMA', rect: ROTULO },
    zona: { x: 0, y: -0.02, w: 0.3, h: 0.08 },
    zona_busqueda: { x: 0.2, y: 0.55, w: 0.3, h: 0.2 },
  } as unknown as CampoUniversal;

  const huerfana = (): ResultadoCampoUniversal =>
    ({
      id: 'firma', etiqueta: 'Firma del acreedor', tipo: 'firma', pagina: 1,
      estado: 'requiere_revision', valor: null, conf: null,
      rect: { x: 0.22, y: 0.56, w: 0.28, h: 0.18 },
      crop: null, crop_dims: null, fuente: 'referencia',
      banderas: ['ancla_no_encontrada', 'fallback_no_verificado'],
    }) as ResultadoCampoUniversal;

  test('trazo sobre papel: el escalón cierra `ok` (no lo apagamos por el camino)', () => {
    const c = hoja({ sombra: false, conTrazo: true });
    const r = huerfana();
    expect(aplicarEscalonTinta([campoFirma], [r], c, c)).toBe(1);
    expect(r.fuente).toBe('tinta');
    expect(r.banderas).not.toContain('firma_fuera_de_papel');
  }, 180_000);

  test('trazo sobre sombra: no cierra, y la marca nombrada queda en el acta', () => {
    const c = hoja({ sombra: true, conTrazo: true });
    const r = huerfana();
    aplicarEscalonTinta([campoFirma], [r], c, c);
    expect(r.negro_banda!).toBeGreaterThan(PISO_NO_PAPEL);
    expect(r.banderas).toContain('firma_fuera_de_papel');
    expect(r.estado).toBe('requiere_revision');
    expect(r.fuente).not.toBe('tinta');
  }, 180_000);
});
