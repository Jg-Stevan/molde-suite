/// <reference types="bun-types" />
// r18 (2026-12-10) — ESCALÓN 1 (ancla local) para firmas resueltas por ANCLA.
//
// El dueño pidió «ubicar la firma como en recibo de pago»: en el recibo la caja la pone la
// raya impresa (`recorte_guiado_por_regla` / `recorte_confirmado_por_papel`), pero eso vivía
// solo en el bloque del arnés (`universal-engine.ts:3983+`), que atiende HUÉRFANOS
// (`fuente:'referencia'` + `ancla_no_encontrada`). Un rótulo que SÍ se lee dejaba la caja FIJA
// a la plantilla. Este bloque fija los tres contratos de `anclaLocal` aplicados dentro de
// `evaluarCampo`: coincidente ⇒ testimonio sin mover; desplazada ⇒ canto sobre la raya;
// contradictoria ⇒ caja intacta, bandera nombrada y revisión (decisión del dueño 2026-12-05).
//
// Regla V6: fixture sintético — ningún dato ni píxel de papel real aquí.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { evaluarDocumentoUniversal } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import { ANCLA_INSIGNIA, RECORTE_INCOHERENCIA } from './ancla-local';
import { comoCanvas, lienzo, montarDomFalso, pincel, regla } from './canvas-falso';
import type { MoldeUniversal, ResultadoCampoUniversal } from './universal-types';

const CW = 1000;
const CH = 1400;
const yPx = (f: number) => Math.round(f * CH);
const xPx = (f: number) => Math.round(f * CW);
const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

const ROTULO = { texto: 'FIRMA', x: 0.3, y: 0.72, w: 0.1, h: 0.02 };

const molde = {
  version: '3.6.0',
  tipo_documento: 'comprobante',
  campos: [
    {
      id: 'firma', etiqueta: 'Firma del comprador', pagina: 1,
      tipo: 'firma', estrategia: 'ancla_relativa', obligatorio: true, umbral: 0.02,
      ancla: { texto: ROTULO.texto, rect: ROTULO },
      // Caja declarada 0,58–0,72 (ancla + offset negativo), como el comprobante del dueño:
      // el rótulo se imprime DEBAJO de la raya y la caja cubre la raya por dentro.
      zona: { x: -0.05, y: -0.14, w: 0.25, h: 0.14 },
    },
  ],
} as unknown as MoldeUniversal;

/** Hoja limpia con el rótulo impreso y, si `raya` viene, una raya impresa a esa altura. */
function hoja(raya: number | null): HTMLCanvasElement {
  const c = lienzo(CW, CH, 255);
  if (raya !== null) regla(c, yPx(raya), 0, xPx(0.1), xPx(0.6));
  const gy = yPx(ROTULO.y);
  for (let g = 0; g < 5; g++) pincel(c, xPx(ROTULO.x) + g * 18, gy, 16, 0);
  return comoCanvas(c);
}

async function correr(
  raya: number | null,
  m: MoldeUniversal = molde,
): Promise<ResultadoCampoUniversal> {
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
  const res = await evaluarDocumentoUniversal([hoja(raya)], m, 'fixture-ancla-local.png', undefined, 0, {
    previews: false, arnes: false, rubrica: false, encuadre: false, medicionBruta: false,
  });
  return res.paginas[0].campos.find((c) => c.id === 'firma')!;
}

describe('r18 — ancla local en la pasada normal de la firma anclada', () => {
  test('raya dentro de la caja (como el comprobante): canto SE APOYA en ella y x/w se conservan', async () => {
    const r = await correr(0.685);
    expect(r.banderas).toContain('recorte_guiado_por_regla');
    expect(r.recorteDelta).toBeGreaterThan(ANCLA_INSIGNIA);
    expect(r.recorteDelta).toBeLessThanOrEqual(RECORTE_INCOHERENCIA);
    // La caja guiada: mismo ancho del molde, canto inferior SOBRE la raya (0,545–0,685).
    // r20: la caja PUBLICADA además abraza el rótulo pegado (0,72–0,74) para que el
    // recorte diga de qué es el trazo; la medición sigue sobre la caja guiada.
    expect(r.rect!.y).toBeCloseTo(0.545, 2);
    expect(r.rect!.y + r.rect!.h).toBeCloseTo(0.74, 2);
    expect(r.rect!.x).toBeCloseTo(0.25, 6);
    expect(r.rect!.w).toBeCloseTo(0.25, 6);
    expect(r.ratio).toBeLessThan(0.01);
  }, 180_000);

  test('raya en el canto declarado: el papel CONFIRMA sin mover un píxel', async () => {
    const r = await correr(0.7195);
    expect(r.banderas).toContain('recorte_confirmado_por_papel');
    expect(r.banderas).not.toContain('recorte_guiado_por_regla');
    // r20: el tope de la caja no se mueve (0,58); la caja publicada abraza el
    // rótulo pegado por abajo (0,72–0,74) para el recorte forense.
    expect(r.rect!.y).toBeCloseTo(0.58, 6);
    expect(r.rect!.y + r.rect!.h).toBeCloseTo(0.74, 2);
  }, 180_000);

  // r18 (2026-12-10, medido en Studio hoja 01): una raya NO contigua al rótulo es
  // renglón de otro campo — el papel calla y la caja queda como la dibujó el molde.
  test('raya lejana al rótulo (borde de tabla): el papel no habla, caja intacta sin bandera', async () => {
    const r = await correr(0.54);
    expect(r.banderas).not.toContain('recorte_guiado_por_regla');
    expect(r.banderas).not.toContain('recorte_guiado_por_caja');
    expect(r.banderas).not.toContain('recorte_declarado_incoherente');
    expect(r.rect!.y).toBeCloseTo(0.58, 6);
  }, 180_000);

  // Y el desacuerdo se paga con revisión CUANDO la raya es del campo: caja declarada
  // media franja más arriba del par rótulo-raya (autoría corrida) ⇒ `recorte_declarado_incoherente`.
  const moldeCorrido = {
    ...molde,
    campos: [{ ...molde.campos[0], zona: { x: -0.05, y: -0.3, w: 0.25, h: 0.14 } }],
  } as unknown as MoldeUniversal;
  test('raya contigua al rótulo pero caja declarada media franja más arriba: bandera nombrada y revisión', async () => {
    const r = await correr(0.715, moldeCorrido);
    expect(r.banderas).toContain('recorte_declarado_incoherente');
    expect(r.recorteDelta!).toBeGreaterThan(RECORTE_INCOHERENCIA);
    expect(r.rect!.y).toBeCloseTo(0.42, 6);
    expect(r.estado).toBe('requiere_revision');
  }, 180_000);

  test('papel sin raya: conducta idéntica a la plantilla (ninguna bandera recorte nueva)', async () => {
    const r = await correr(null);
    expect(r.banderas).not.toContain('recorte_guiado_por_regla');
    expect(r.banderas).not.toContain('recorte_guiado_por_caja');
    expect(r.banderas).not.toContain('recorte_confirmado_por_papel');
    expect(r.banderas).not.toContain('recorte_declarado_incoherente');
    expect(r.rect!.y).toBeCloseTo(0.58, 6);
  }, 180_000);
});
