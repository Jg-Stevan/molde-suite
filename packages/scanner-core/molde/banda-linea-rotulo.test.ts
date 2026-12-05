// FASE F3a (2026-12-04) — LA BANDA LA COTA EL RÓTULO, NO EL FARO.
//
// Medido en `docs/CAMBIOS.md` #47 sobre el lote del dueño: de 40 pares rótulo×hoja, 22
// bandas tenían contenido IMPRESO a la derecha del rótulo y SOLO 1 estaba contaminada por
// otro rótulo pegado. La caída «una línea abajo» se descartó como causa (18 de 19 líneas
// inferiores empiezan ANTES de que termine el rótulo: son otra columna de la misma fila).
// O sea: la cota que sobrevive entre instancias del mismo papel es la LÍNEA del rótulo y su
// vecino declarado — el `rect` dibujado sobre un fotograma no (#44/#45: ±0,28 en y entre un
// escaneo plano y una foto del MISMO papel).
//
// Lo que fija este archivo (y nada más):
//   1. `relacion.que = 'linea_del_rotulo'` construye la banda EN la línea OCR del rótulo:
//      desde su borde derecho hasta el siguiente rótulo declarado de esa línea, o el borde
//      de la línea si no hay ninguno.
//   2. La holgura declarada (`campo.zona`) puede mover y estirar la banda, NUNCA cruzar el
//      corte (cruzarlo es leer el rótulo vecino: la trampa R12).
//   3. Fila vacía a la derecha ⇒ `banda_de_linea_vacia` y caída a referencia: sin lectura
//      fiable no se afirma nada (regla 7).
//   4. Con el ancla RESCATADA (#46 C9) la banda sigue la línea del rótulo rescatado, que es
//      justo lo que impide que el `rect` viejo —fuera de la página— arrastre la banda a la
//      fila del vecino.
//
// Valores SINTÉTICOS (regla 6): cero dato de papel real.

import { describe, expect, test } from 'bun:test';

import {
  BANDERA_RESCATE_ANCLA,
  finBandaLineaDelRotulo,
  lineaQueContiene,
  resolverRectRelacional,
} from './universal-engine';
import type { LineaOcr } from './ocr-tipos';
import { erroresMolde, type CampoUniversal, type RectNorm } from './universal-types';

const W = 1000;
const H = 1400;

/** Fila sintética: `texto` partido en palabras de 90 px comenzando en x0. */
function fila(texto: string, x0: number, cy: number, conf = 0.95): LineaOcr {
  const pals = texto.split(' ');
  const palabras = pals.map((t, i) => {
    const a = (x0 + (i * 90) / W) * W;
    return { texto: t, conf, bbox: [a, cy * H - 18, a + 90, cy * H + 18] as [number, number, number, number] };
  });
  const x1 = x0 + (pals.length * 90) / W;
  return { texto, bbox: [x0 * W, cy * H - 18, x1 * W, cy * H + 18], palabras };
}

const rect = (x: number, y: number, w: number, h: number): RectNorm => ({ x, y, w, h });

function campo(parche: Partial<CampoUniversal> = {}): CampoUniversal {
  return {
    id: 'fecha',
    etiqueta: 'Fecha',
    tipo: 'texto',
    pagina: 1,
    obligatorio: true,
    umbral: 0.8,
    estrategia: 'ancla_relacional',
    zona: rect(0, 0, 0, 0),
    zona_busqueda: rect(0.05, 0.5, 0.9, 0.25),
    // El `rect` declarado CAE en la fila del rótulo: en el camino normal (sin rescate)
    // `buscarAncla` penaliza la posición contra él, y sin eso el hit no llega al mínimo.
    ancla: { texto: 'FECHA:', rect: rect(0.1, (0.62 * H - 18) / H, 0.09, 36 / H) },
    relacion: { direccion: 'derecha', que: 'linea_del_rotulo', orden: 'mas_cercano' },
    ...parche,
  } as CampoUniversal;
}

// La fila del rótulo, con valor y con un rótulo vecino declarado pegado al final.
const HOJA = [
  fila('Membrete comercial', 0.1, 0.1),
  fila('FECHA: 12/07 VALOR EXTRA FORMA DE PAGO', 0.1, 0.62),
  fila('OTRA FILA 99', 0.1, 0.78),
];
const ROTULOS = ['FECHA:', 'FORMA DE PAGO', 'OTRA FILA'];
// x medidas: FECHA: [100,190] · 12/07 [190,280] · VALOR [280,370] · EXTRA [370,460] ·
// FORMA [460,550] DE [550,640] PAGO [640,730]

describe('lineaQueContiene — la línea de un rect', () => {
  test('devuelve la línea cuyo bbox cubre el centro del rect', () => {
    expect(lineaQueContiene(rect(0.2, 0.62 - 18 / H, 0.1, 36 / H), HOJA, H)).toBe(1);
    expect(lineaQueContiene(rect(0.1, 0.1 - 18 / H, 0.3, 36 / H), HOJA, H)).toBe(0);
  });

  test('rect entre líneas: -1 (no se adivina a cuál pertenece)', () => {
    expect(lineaQueContiene(rect(0.2, 0.4, 0.1, 0.01), HOJA, H)).toBe(-1);
  });
});

describe('finBandaLineaDelRotulo — la cota la pone el rótulo vecino', () => {
  test('corta en el borde IZQUIERDO del siguiente rótulo declarado de la línea', () => {
    expect(finBandaLineaDelRotulo(HOJA[1], 190, ROTULOS, 'FECHA:')).toBeCloseTo(460, 6);
  });

  test('sin rótulo vecino en la línea: llega al borde de la línea', () => {
    const sinVecino = fila('FECHA: 12/07 VALOR EXTRA', 0.1, 0.62);
    expect(finBandaLineaDelRotulo(sinVecino, 190, ROTULOS, 'FECHA:')).toBeCloseTo(sinVecino.bbox[2], 6);
  });

  test('un rótulo de OTRA línea no cotiza (la banda no persigue vecinos por la página)', () => {
    expect(finBandaLineaDelRotulo(HOJA[1], 190, ['OTRA FILA'], 'FECHA:')).toBeCloseTo(HOJA[1].bbox[2], 6);
  });

  test('el propio rótulo no se corta a sí mismo cuando se repite en la fila', () => {
    // «FECHA:» puede volver a aparecer en la misma línea (dos fechas declaradas con el
    // mismo rótulo): excluir el propio es lo que deja la banda abierta hasta el vecino.
    const l = fila('FECHA: 12/07 FECHA: 13/07 FORMA DE PAGO', 0.1, 0.62);
    // FECHA:[100,190] 12/07:[190,280] FECHA:[280,370] 13/07:[370,460] FORMA:[460,550]
    expect(finBandaLineaDelRotulo(l, 190, ['FECHA:', 'FORMA DE PAGO'], 'FECHA:')).toBeCloseTo(460, 6);
  });

  test('rótulo partido en tokens por un glifo inestable: sigue cotizando', () => {
    // #47: «N.º» sale del OCR como «N» + «º», y `normTxt` vacía el «º». La comparación es
    // por TOKENES normalizados de la VENTANA, no palabra a palabra, así que el corte no se
    // mueve aunque el rótulo declarado y lo leído tengan cortes distintos.
    const l = fila('PAGO N º DE RECIBO 0042', 0.1, 0.3);
    // PAGO:[100,190] N:[190,280] º:[280,370] DE:[370,460] RECIBO:[460,550] 0042:[550,640]
    expect(finBandaLineaDelRotulo(l, 190, ['N.º DE RECIBO'], 'PAGO')).toBeCloseTo(190, 6);
    // Y con el glifo estable («N.º» en una sola palabra) el corte es el MISMO píxel.
    const entera = fila('PAGO N.º DE RECIBO 0042', 0.1, 0.3);
    expect(finBandaLineaDelRotulo(entera, 190, ['N.º DE RECIBO'], 'PAGO')).toBeCloseTo(190, 6);
  });
});

describe('resolverRectRelacional — relacion.que = "linea_del_rotulo"', () => {
  test('banda = línea del rótulo, del borde derecho del ancla al vecino declarado', () => {
    const r = resolverRectRelacional(campo(), HOJA, W, H, undefined, ROTULOS);
    expect(r).not.toBeNull();
    expect(r!.ancla_encontrada).toBe(true);
    expect(r!.fuente).toBe('ancla');
    const b = r!.rect;
    // Borde izquierdo pegado al rótulo (190 px) y corte en el vecino (460 px).
    expect(b.x * W).toBeCloseTo(190, 1);
    expect((b.x + b.w) * W).toBeCloseTo(460, 1);
    // Altura = la línea del rótulo entera: ni una fila arriba ni una abajo.
    expect(b.y * H).toBeCloseTo(0.62 * H - 18, 1);
    expect((b.y + b.h) * H).toBeCloseTo(0.62 * H + 18, 1);
  });

  test('sin el vocabulario la banda llega al borde de la línea (degradación honesta)', () => {
    const r = resolverRectRelacional(campo(), HOJA, W, H);
    expect((r!.rect.x + r!.rect.w) * W).toBeCloseTo(HOJA[1].bbox[2], 1);
    expect(r!.rect.x * W).toBeCloseTo(190, 1);
  });

  test('la holgura declarada puede RECORTAR pero nunca salir de la fila', () => {
    // `zona` agresiva: medio cuadro a la derecha, 3,5 veces el ancho y una fila entera
    // abajo. La contención la devuelve dentro de [borde derecho del rótulo, corte] × fila.
    const r = resolverRectRelacional(campo({ zona: rect(0.5, 0.05, 3.5, 3) }), HOJA, W, H, undefined, ROTULOS);
    const b = r!.rect;
    expect(b.x * W).toBeGreaterThanOrEqual(190 - 1);
    expect((b.x + b.w) * W).toBeLessThanOrEqual(460 + 1);
    expect(b.y * H).toBeGreaterThanOrEqual(0.62 * H - 18 - 1);
    expect((b.y + b.h) * H).toBeLessThanOrEqual(0.62 * H + 18 + 1);
    expect(r!.banderasRelacionales ?? []).toContain('banda_recortada_a_la_fila');
  });

  test('holgura neutra (0,0,0,0): la banda es la fila sin recortar y sin bandera', () => {
    const r = resolverRectRelacional(campo(), HOJA, W, H, undefined, ROTULOS);
    expect(r!.banderasRelacionales ?? []).not.toContain('banda_recortada_a_la_fila');
  });

  test('fila vacía a la derecha del rótulo: `banda_de_linea_vacia` y caída a referencia', () => {
    // El valor NO vive en la fila del rótulo (va manuscrito debajo, o no está): la banda
    // derivada no existe y no se inventa.
    const hoja = [fila('FECHA:', 0.1, 0.62), fila('12/07 suelta', 0.1, 0.8)];
    const r = resolverRectRelacional(campo(), hoja, W, H, undefined, ['FECHA:']);
    expect(r!.banderasRelacionales ?? []).toContain('banda_de_linea_vacia');
    expect(r!.fuente).toBe('referencia');
  });

  test('ancla RESCATADA: la banda sigue la línea del rótulo recuperado, no el rect viejo', () => {
    // #46 C9 era exactamente esto: el rótulo viajó a otra fila y el `rect` declarado se
    // quedó atrás. Con la cota derivada de la línea, la banda nace en la fila correcta.
    const hoja = [
      fila('Membrete comercial', 0.1, 0.1),
      fila('FECHA: 12/07 FORMA DE PAGO', 0.1, 0.9), // rótulo lejos del faro (0,5–0,75)
    ];
    const c = campo({
      zona_busqueda: rect(0.05, 0.2, 0.9, 0.25),
      ancla: { texto: 'FECHA:', rect: rect(0.1, 0.25, 0.09, 0.026) },
      rescate_ancla: { causa: 'rótulo que viaja entre plantillas del mismo formato' },
    });
    const r = resolverRectRelacional(c, hoja, W, H, undefined, ['FECHA:', 'FORMA DE PAGO']);
    expect(r!.banderasRelacionales ?? []).toContain(BANDERA_RESCATE_ANCLA);
    const b = r!.rect;
    expect(b.y * H).toBeCloseTo(0.9 * H - 18, 1);
    expect((b.y + b.h) * H).toBeCloseTo(0.9 * H + 18, 1);
    expect(b.x * W).toBeCloseTo(190, 1);
    expect((b.x + b.w) * W).toBeCloseTo(280, 1); // FECHA:[100,190] 12/07:[190,280] FORMA:[280,…]
  });
});

describe('contrato del molde — `linea_del_rotulo` solo con direccion derecha', () => {
  const molde = (campos: CampoUniversal[]) => ({ tipo: 'universal', nombre: 'prueba', campos });

  test('válida con `derecha`', () => {
    expect(erroresMolde(molde([campo()]))).toEqual([]);
  });

  test('rechazada con cualquier otra dirección (el motor no tiene hacia dónde cotear)', () => {
    const mala = campo({ relacion: { direccion: 'abajo', que: 'linea_del_rotulo', orden: 'mas_cercano' } });
    const errs = erroresMolde(molde([mala]));
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.join(' ')).toContain('linea_del_rotulo');
  });
});
