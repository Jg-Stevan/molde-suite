// Tests del DETECTOR DE RÚBRICA POR TINTA (`rubrica.ts`, plan 2026-11-30 §3).
//
// Lo que fijan, en el orden de la escalera de firma:
//   1. El detector ENCUENTRA el trazo donde el dueño dijo que va (banda) y su bbox
//      cae sobre lo dibujado — evidencia medida, no plantilla.
//   2. NO se traga lo que no es firma: renglón impreso, papel en blanco, un palo
//      suelto (`min_trazos`), y el propio rótulo impreso «Firma» (criterio 4).
//   3. De dos candidatos dentro de la banda gana el AISLADO (puntaje con halo).
//   4. El escalón del motor (`aplicarEscalonTinta`): dentro de banda cierra OK con
//      `fuente:'tinta'` + `rubrica_detectada`; fuera de banda publica candidato con
//      `rubrica_fuera_de_banda` + `requiere_revision` y NUNCA OK; en una página sin
//      ninguna ancla (`sinAnclas`) tampoco cierra, aunque haya tinta válida.
//
// Escala de calibración: canvas de 1000 px de ANCHO (la del molde v2, ver
// `normalizar.ts`), porque los pisos de `RUBRICA_DEFECTO` están en px de esa escala.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { RUBRICA_FIRMA_MIN_TRAZOS, buscarRubrica } from './rubrica';
import { aplicarEscalonTinta } from './universal-engine';
import { lecturaVerificada } from './veredicto-campo';
import type { CampoUniversal, RectNorm, ResultadoCampoUniversal } from './universal-types';
import { comoCanvas, lienzo, montarDomFalso, pincel, regla, trazo } from './canvas-falso';

const W = 1000;
const H = 1400;

/** Banda de firma en el tercio inferior: la que declararía el molde. */
const banda: RectNorm = { x: 0.55, y: 0.70, w: 0.35, h: 0.10 };

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

/** PAREJA de trazos de una rúbrica real: hueco de 30 px en x — suficiente para que
 *  `connectedComponents` los vea como DOS componentes (el detector exige
 *  `min_trazos` 2) y corto para que la agrupación por proximidad los funda en un
 *  solo clúster (hueco < 1,5 × alto mediano ≈ 96 px). */
function pareja(c: ReturnType<typeof lienzo>, x0: number, yc: number, alto = 60): void {
  trazo(c, x0, yc, 130, alto, 4);
  trazo(c, x0 + 160, yc + 45, 130, alto, 4);
}

describe('buscarRubrica — el trazo manuscrito como canal de evidencia', () => {
  test('rúbrica sintética dentro de la banda: clúster medido con bbox en su sitio', () => {
    const c = lienzo(W, H, 255);
    pareja(c, 580, 1010);
    const res = buscarRubrica(comoCanvas(c), banda);
    expect(res.candidatos.length).toBeGreaterThan(0);
    const mejor = res.mejorEnBanda;
    expect(mejor).not.toBeNull();
    expect(mejor!.dentroDeBanda).toBe(true);
    expect(mejor!.trazos).toBeGreaterThanOrEqual(RUBRICA_FIRMA_MIN_TRAZOS);
    // El bbox envuelve lo dibujado (580..870 px, 979..1093 px) — medido, no plantillado.
    expect(mejor!.rect.x * W).toBeGreaterThanOrEqual(570);
    expect(mejor!.rect.x * W).toBeLessThanOrEqual(590);
    expect((mejor!.rect.x + mejor!.rect.w) * W).toBeGreaterThanOrEqual(860);
    expect(mejor!.rect.y * H).toBeGreaterThanOrEqual(970);
    expect((mejor!.rect.y + mejor!.rect.h) * H).toBeLessThanOrEqual(1100);
    // Ventana de rastreo = banda ensanchada y estirada, no la página entera.
    expect(res.ventana.y).toBeLessThan(banda.y);
    expect(res.ventana.y + res.ventana.h).toBeGreaterThan(banda.y + banda.h);
  });

  test('renglón de TEXTO IMPRESO no dispara: alto de trazo y grosor relativo', () => {
    const c = lienzo(W, H, 255);
    // Glifos de 14 px (una letra impresa a 1000 px de ancho mide 12-20 px) llenos.
    for (let i = 0; i < 22; i++) pincel(c, 560 + i * 18, 1000, 14, 0);
    const res = buscarRubrica(comoCanvas(c), banda, { altoRenglonPx: 12 });
    expect(res.candidatos.length).toBe(0);
    expect(res.mejor).toBeNull();
  });

  test('papel en blanco no dispara (y el halo sin píxeles no inventa nada)', () => {
    const res = buscarRubrica(comoCanvas(lienzo(W, H, 255)), banda);
    expect(res.candidatos).toEqual([]);
    expect(res.mejor).toBeNull();
    expect(res.mejorEnBanda).toBeNull();
  });

  test('gana el clúster AISLADO: la rúbrica pegada a una regla pierde por halo', () => {
    const c = lienzo(W, H, 255);
    // Banda extendida para que los DOS clústeres sean candidatos válidos y compitan
    // solo por aislamiento (no por posición).
    const bandaAncha: RectNorm = { x: 0.5, y: 0.6, w: 0.45, h: 0.3 };
    // A: rúbrica con una regla impresa 8 px debajo de su bbox → halo sucio.
    pareja(c, 560, 900, 55);
    regla(c, 985, 0);
    // B: la misma rúbrica, sola, 150 px más abajo (fuera del gapMax: no se funde).
    pareja(c, 560, 1150, 55);
    const res = buscarRubrica(comoCanvas(c), bandaAncha);
    expect(res.candidatos.length).toBeGreaterThanOrEqual(2);
    const aislado = res.candidatos.find((x) => x.rect.y * H > 1030)!;
    const pegada = res.candidatos.find((x) => x.rect.y * H < 1000)!;
    expect(aislado).toBeDefined();
    expect(pegada).toBeDefined();
    expect(aislado.aislamiento).toBeGreaterThan(pegada.aislamiento);
    expect(res.mejorEnBanda!.rect.y).toBe(aislado.rect.y);
    expect(res.candidatos[0]!.rect.y).toBe(aislado.rect.y);
  });

  test('UN SOLO PALO no es firma: se publica como candidato pero no cumple min_trazos', () => {
    const c = lienzo(W, H, 255);
    trazo(c, 590, 1045, 320, 40, 4); // un trazo continuo, ancho y poco alto
    const suelto = buscarRubrica(comoCanvas(c), banda);
    expect(suelto.candidatos.length).toBeGreaterThan(0);
    expect(suelto.candidatos[0]!.trazos).toBeLessThan(RUBRICA_FIRMA_MIN_TRAZOS);
    // Con el piso de la casa (2 trazos) el mismo clúster NO se llama firma.
    const exigente = buscarRubrica(comoCanvas(c), banda, {
      cfg: { minTrazos: RUBRICA_FIRMA_MIN_TRAZOS },
    });
    expect(exigente.candidatos.length).toBe(0);
  });

  test('ENCIMA del rótulo impreso «Firma» no es rúbrica, es la imprenta', () => {
    const c = lienzo(W, H, 255);
    // La palabra impresa (dos grupos de glifos de 16 px) y la rúbrica ENCIMA.
    for (let i = 0; i < 5; i++) pincel(c, 600 + i * 20, 1040, 16, 0);
    for (let i = 0; i < 5; i++) pincel(c, 720 + i * 20, 1040, 16, 0);
    trazo(c, 590, 1045, 320, 40, 4);
    const rotulo: RectNorm = { x: 590 / W, y: 1035 / H, w: 340 / W, h: 26 / H };
    const sinRotulo = buscarRubrica(comoCanvas(c), banda);
    expect(sinRotulo.candidatos.length).toBeGreaterThan(0);
    const conRotulo = buscarRubrica(comoCanvas(c), banda, { rotulo });
    expect(conRotulo.candidatos.length).toBe(0);
  });

  test('la RAYA impresa que atraviesa la rúbrica no secuestra la caja (supresión H)', () => {
    // 1) Sobre una pareja LIMPIA la supresión es transparente: misma caja.
    const limpio = lienzo(W, H, 255);
    pareja(limpio, 580, 1010);
    const a = buscarRubrica(comoCanvas(limpio), banda);
    const b = buscarRubrica(comoCanvas(limpio), banda, { quitarRayaHorizPx: 100 });
    expect(b.mejorEnBanda).not.toBeNull();
    expect(b.mejor!.rect).toEqual(a.mejor!.rect);

    // 2) Con la regla impresa CRUZANDO la tinta, sin supresión el componente
    //    fusionado se publica con el ancho de la VENTANA (la firma «mide» la
    //    raya); con supresión ninguna caja puede volver a ser una raya.
    const c = lienzo(W, H, 255);
    regla(c, 1035);
    trazo(c, 560, 1030, 150, 60, 8);
    trazo(c, 760, 1050, 150, 60, 8);
    const sin = buscarRubrica(comoCanvas(c), banda);
    expect(sin.candidatos.length).toBeGreaterThan(0);
    expect(sin.candidatos[0]!.rect.w).toBeGreaterThan(0.8);
    const con = buscarRubrica(comoCanvas(c), banda, { quitarRayaHorizPx: 100 });
    for (const x of con.candidatos) expect(x.rect.w).toBeLessThan(0.5);
  });
});

// ---------------- el escalón dentro del motor ----------------

const campoFirma = {
  id: 'firma',
  etiqueta: 'Firma del acreedor',
  pagina: 1,
  tipo: 'firma',
  estrategia: 'ancla_relativa',
  ancla: { texto: 'Firma', rect: { x: 0.58, y: 0.78, w: 0.12, h: 0.02 } },
  zona: { x: 0, y: 0.01, w: 0.3, h: 0.08 },
  zona_busqueda: { x: 0.5, y: 0.62, w: 0.45, h: 0.24 },
  obligatorio: true,
  umbral: 0.02,
} as unknown as CampoUniversal;

/** Resultado de una firma huérfana (ancla no encontrada → posición de plantilla). */
const huerfana = (): ResultadoCampoUniversal => ({
  id: 'firma',
  etiqueta: 'Firma del acreedor',
  tipo: 'firma',
  pagina: 1,
  estado: 'requiere_revision',
  valor: null,
  conf: null,
  rect: { x: 0.58, y: 0.79, w: 0.3, h: 0.08 },
  crop: null,
  crop_dims: null,
  fuente: 'referencia',
  banderas: ['ancla_no_encontrada', 'fallback_no_verificado'],
});

describe('aplicarEscalonTinta — la rúbrica cierra o señala, nunca calla', () => {
  test('trazo DENTRO de la banda: OK con fuente tinta y métricas medidas', () => {
    const c = lienzo(W, H, 255);
    trazo(c, 560, 1000, 150, 60, 5);
    trazo(c, 760, 1050, 150, 60, 5);
    const r = huerfana();
    const tocados = aplicarEscalonTinta([campoFirma], [r], comoCanvas(c), comoCanvas(c));
    expect(tocados).toBe(1);
    expect(r.fuente).toBe('tinta');
    expect(r.estado).toBe('ok');
    expect(r.valor).toBe(true);
    expect(r.banderas).toContain('rubrica_detectada');
    expect(r.banderas).not.toContain('fallback_no_verificado');
    // El trazo es la evidencia de ubicación: la bandera de ancla ausente queda
    // superada, o `nuncaOk` degradaría este cierre (lista «NO VERIFICADA» contra
    // diagnóstico «ok», regla 5).
    expect(r.banderas).not.toContain('ancla_no_encontrada');
    expect(lecturaVerificada(r)).toBe(true);
    expect(r.candidatos!.length).toBeGreaterThan(0);
    expect(r.firma!.trazos).toBeGreaterThanOrEqual(RUBRICA_FIRMA_MIN_TRAZOS);
    // La caja pintada es el trazo medido, no la plantilla.
    expect(r.rect!.x).not.toBe(0.58);
  });

  test('trazo FUERA de la banda: candidato publicado, requiere_revision, jamás OK', () => {
    const c = lienzo(W, H, 255);
    // Zona media de la hoja: dentro de la VENTANA de rastreo (la banda estirada,
    // 0.44–1.0) pero fuera de la BANDA que declaró el molde (0.62–0.86). Ahí puede
    // haber una rúbrica de otro campo — se muestra, no se aprueba.
    trazo(c, 560, 720, 150, 60, 5);
    trazo(c, 760, 770, 150, 60, 5);
    const r = huerfana();
    const tocados = aplicarEscalonTinta([campoFirma], [r], comoCanvas(c), comoCanvas(c));
    expect(tocados).toBe(1);
    expect(r.banderas).toContain('rubrica_fuera_de_banda');
    expect(r.estado).toBe('requiere_revision');
    expect(r.fuente).toBe('referencia');
    expect(r.candidatos!.length).toBeGreaterThan(0);
    expect(r.banderas).not.toContain('rubrica_detectada');
  });

  test('página sin NINGUNA ancla: hay tinta pero el escalón no cierra OK', () => {
    const c = lienzo(W, H, 255);
    trazo(c, 560, 1000, 150, 60, 5);
    trazo(c, 760, 1050, 150, 60, 5);
    const r = huerfana();
    aplicarEscalonTinta([campoFirma], [r], comoCanvas(c), comoCanvas(c), { sinAnclas: true });
    expect(r.banderas).toContain('rubrica_sin_anclas');
    expect(r.estado).toBe('requiere_revision');
    expect(r.fuente).toBe('referencia');
  });
});
