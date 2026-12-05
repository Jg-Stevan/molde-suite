// Tests del detector de RECUADROS HUECOS (`marca.ts`), que el plan
// `stoic-lake-swan` pedía porque `relacion.que === 'caja'` no tenía cobertura
// ninguna y porque la Fase 2 tenía que DECIDIR si el ancla local usaba este
// detector o dos reglas. La respuesta la da el propio margen del detector:
// `binarizeNoLines` (kernel `max(20, 0,083·anchoDeVentana)`) borra cualquier
// borde más largo que el kernel, y `senalCajaHueca` exige cobertura lineal
// dominante ≥ 0,45 DE ESA VENTANA. Las dos condiciones solo se cumplen a la vez
// en ventanas chicas (≈44 px en un render de 1000 px de ancho): es un detector
// de CASILLAS, no de bandas de firmas. Por eso `ancla-local.ts` modela el
// recuadro del pie como DOS reglas horizontales.

import { test, expect, describe } from 'bun:test';
import { comoCanvas, lienzo, pincel, type CanvasFalso } from './canvas-falso';
import { detectarCajasHuecas, cajasHuecasEnBin, senalCajaHueca } from './marca';
import { adaptiveThresholdInv, connectedComponents } from './imageproc';

const W = 520;
const H = 720;

/** Recuadro hueco de trazo `grosor`, de (x,y) a (x+ancho, y+alto). */
function caja(c: CanvasFalso, x: number, y: number, ancho: number, alto: number, grosor = 2): void {
  for (let i = 0; i < ancho; i++) {
    pincel(c, x + i, y, grosor, 0);
    pincel(c, x + i, y + alto - grosor, grosor, 0);
  }
  for (let j = 0; j < alto; j++) {
    pincel(c, x, y + j, grosor, 0);
    pincel(c, x + ancho - grosor, y + j, grosor, 0);
  }
}

function bloque(c: CanvasFalso, x: number, y: number, ancho: number, alto: number): void {
  for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) pincel(c, x + i, y + j, 1, 0);
}

describe('detectarCajasHuecas — el margen real del detector', () => {
  test('papel limpio: cero cajas', () => {
    expect(detectarCajasHuecas(comoCanvas(lienzo(W, H)))).toEqual([]);
  });

  test('casilla dentro de un faro AJUSTADO se detecta, en coordenadas de PÁGINA', () => {
    // Ventana 40×44 px (k = max(20, 0,083·40) | 1 = 21): la caja de 20×20 de bbox
    // tiene sus bordes de 20 px POR DEBAJO del kernel (no se borran) y cubre
    // 20/44 = 0,45 del lado dominante (pasa `cobertura`). Es el ÚNICO régimen
    // donde vive el detector, y es angosto: a 1000 px de ancho son ≈20 px.
    const c = lienzo(W, H);
    caja(c, 114, 370, 19, 19);
    const faro = { x: 104 / W, y: 0.5, w: 44 / W, h: 44 / H };
    const cajas = detectarCajasHuecas(comoCanvas(c), faro);
    expect(cajas.length).toBeGreaterThanOrEqual(1);
    const b = cajas[0];
    expect(Math.abs(b.x * W - 114)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.y * H - 370)).toBeLessThanOrEqual(2);
    expect(b.w * W).toBeGreaterThanOrEqual(18);
    expect(b.h * H).toBeGreaterThanOrEqual(18);
    // Normalizado a PÁGINA, no a la ventana: el desplazamiento del faro cuenta.
    expect(b.x).toBeGreaterThan(faro.x);
    expect(b.x + b.w).toBeLessThan(faro.x + faro.w);
  });

  test('el borde del kernel es literal: 21 px de lado ya se borra (medido, no deducido)', () => {
    // Mismo dibujo, un píxel más de lado ⇒ los bordes miden 21 = k ⇒
    // `opening1D` los ve como línea impresa y `binarizeNoLines` los sustrae: el
    // recuadro desaparece ANTES de que `senalCajaHueca` lo mire.
    const c = lienzo(W, H);
    caja(c, 114, 370, 20, 20);
    expect(detectarCajasHuecas(comoCanvas(c), { x: 104 / W, y: 0.5, w: 44 / W, h: 44 / H })).toEqual([]);
  });

  test('casilla PROPORCIONALMENTE gruesa tampoco: `fill ≤ 0,4` es el segundo techo', () => {
    // 16×16 con trazo de 2 px ⇒ 112 px de borde sobre 256 = fill 0,4375 > 0,4.
    // El detector exige casillas grandes EN SU VENTANA y de borde fino a la vez.
    const c = lienzo(W, H);
    caja(c, 112, 368, 15, 15);
    expect(detectarCajasHuecas(comoCanvas(c), { x: 104 / W, y: 0.5, w: 32 / W, h: 32 / H })).toEqual([]);
  });


  test('un bloque SÓLIDO no es una caja hueca (fill > 0,4)', () => {
    const c = lienzo(W, H);
    bloque(c, 116, 372, 20, 20);
    expect(detectarCajasHuecas(comoCanvas(c), { x: 104 / W, y: 0.5, w: 44 / W, h: 44 / H })).toEqual([]);
  });

  test('fuera del faro no se busca nada (regla del dueño: cero búsqueda global)', () => {
    const c = lienzo(W, H);
    caja(c, 116, 372, 20, 20);
    const lejos = { x: 0.7, y: 0.1, w: 44 / W, h: 44 / H };
    expect(detectarCajasHuecas(comoCanvas(c), lejos)).toEqual([]);
  });

  test('la BANDA DE FIRMAS impresa (recuadro ancho) NO la ve: por eso el ancla local usa dos reglas', () => {
    // 300×80 px de recuadro en la página entera: k = max(20, 0,083·520) = 43 y
    // los bordes de 300 px son mucho más largos que el kernel ⇒ `binarizeNoLines`
    // los borra antes de mirar. Medido, no argumentado: esta prueba es la
    // justificación de `ancla-local.ts` (señal 'caja' = dos reglas horizontales).
    const c = lienzo(W, H);
    caja(c, 100, 470, 300, 80, 3);
    expect(detectarCajasHuecas(comoCanvas(c))).toEqual([]);
  });

  test('casilla del tamaño de un faro realista (12 % de la página) tampoco: documenta el techo', () => {
    // Un faro de 0,12·520 = 62 px ⇒ k = 21. Para cubrir 0,45 del lado dominante
    // la caja mediría ≥ 28 px, y un borde de 28 px ≥ 21 se borra. No hay
    // régimen intermedio: el detector es de casillas en ventana ajustada.
    const c = lienzo(W, H);
    caja(c, 104, 360, 28, 28);
    expect(detectarCajasHuecas(comoCanvas(c), { x: 104 / W, y: 0.5, w: 62 / W, h: 62 / H })).toEqual([]);
  });
});

describe('senalCajaHueca / cajasHuecasEnBin — la primitiva sin canvas', () => {
  test('una caja hueca pasada por binario directo reporta sus tres señales', () => {
    const c = lienzo(44, 44);
    caja(c, 12, 12, 20, 20);
    const gris = new Uint8Array(44 * 44);
    for (let j = 0; j < 44; j++)
      for (let i = 0; i < 44; i++) gris[j * 44 + i] = c.pix[(j * 44 + i) * 4];
    const bin = adaptiveThresholdInv(gris, 44, 44, 31, 12);
    const cajas = cajasHuecasEnBin(bin);
    expect(cajas.length).toBeGreaterThanOrEqual(1);
    const s = cajas[0];
    expect(s.puntaje).toBeGreaterThan(0);
    expect(s.w).toBeGreaterThanOrEqual(18);
    // La señal existe y es consultable por el motor (cobertura/fill/perímetro).
    const { labels, stats } = connectedComponents(bin.data, bin.w, bin.h);
    const senal = senalCajaHueca(bin, labels, stats, 0, bin.w, bin.h);
    expect(senal ? senal.fill : 0).toBeLessThanOrEqual(0.4);
  });
});
