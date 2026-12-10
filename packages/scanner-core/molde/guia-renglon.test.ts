// r16 (plan `eager-lagoon-lamprey`, paso 2) — pruebas de la guía de renglón.
//
// Dos piezas puras, cada una con su propia pregunta:
//   · `guiaRenglon` — ¿la caja de lectura debe mover SOLO su `y` a la banda de
//     renglón impresa más próxima? Aquí se fijan los cuatro estados, el tope de
//     desplazamiento (K2/I7) y la conservación exacta de x/w/h del molde.
//   · `zonasDeGrupo` — ¿el grupo «Datos del comprador» tiene papel anclado? K1
//     exige consistencia: ≥2 miembros anclados, o 1 con |Δ| ≤ 0,12; si no, el
//     grupo NO entra al Map (no se adivina la zona de los demás).
//
// Geometría sintética de 1000×1000 px: un píxel = 0,001 normalizado, así que las
// cotas de abajo se leen directo del bbox (la banda de un renglón en
// `bbox=[200,335,600,395]` mide y0=0,335 · h=0,06 · cy=0,365).
//
// Nota de cota: el movimiento se acota a [0, 1−h] (D2): la caja entera queda
// dentro de la página. El límite inferior (0) es el alcanzable en la práctica;
// el superior (`cy - h/2 > 1 - h`) no puede dispararse con `cy ≤ 1`, pero la
// cota se mantiene por contrato. El test 8 fija el inferior.

import { describe, it, expect } from 'bun:test';
import { guiaRenglon, zonasDeGrupo } from './guia-renglon';
import type { ResueltoParaZona } from './guia-renglon';
import type { LineaOcr } from './ocr-tipos';
import type { CampoUniversal, RectNorm } from './universal-types';
import { ANCLA_INSIGNIA, RECORTE_INCOHERENCIA } from './ancla-local';

const dims = { w: 1000, h: 1000 };

/** Línea OCR con bbox en px. `guiaRenglon` solo lee `bbox` (el centro de la línea
    decide la zona y el alto decide el tope de desplazamiento). */
const linea = (x0: number, y0: number, x1: number, y1: number, texto = 'dato'): LineaOcr => ({
  texto,
  bbox: [x0, y0, x1, y1],
  palabras: [],
});

const caja = (x: number, y: number, w: number, h: number): RectNorm => ({ x, y, w, h });

/** Zona amplia y centrada: recibe cualquier renglón del medio de la página. */
const ZONA_MEDIA: RectNorm = caja(0.05, 0.3, 0.9, 0.3);

describe('guiaRenglon — mover solo la y a la banda impresa más próxima', () => {
  it('1. renglón desplazado → guiado: y al centro de la banda, x/w/h intactos', () => {
    const rect = caja(0.15, 0.4, 0.5, 0.04);
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)], // cy = 0,365 · h = 0,06
      zona: ZONA_MEDIA,
      dims,
      rect,
    });

    expect(r.estado).toBe('guiado');
    expect(r.rect.y).toBeCloseTo(0.365 - 0.02, 9); // cy − h/2
    expect(Math.abs(r.delta - 0.055)).toBeLessThan(1e-9);
    expect(r.rect.x).toBe(0.15);
    expect(r.rect.w).toBe(0.5);
    expect(r.rect.h).toBe(0.04);
    // La banda se publica para diagnóstico/diff.
    expect(r.banda).toEqual({ x: 0, y: 0.326, w: 1, h: 0.078 });
    // El rect de entrada no se muta: la guía devuelve otra caja.
    expect(rect.y).toBe(0.4);
  });

  it('2. K2 — dos filas vecinas (empate) → incoherente, no mueve', () => {
    // Rect centrado EXACTAMENTE entre las dos filas: las dos bandas quedan a
    // 0,035, y 0,035 < 1,5 × 0,035 → no hay banda única.
    const rect = caja(0.15, 0.38, 0.5, 0.04); // centro-y = 0,40
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395), linea(200, 405, 600, 465)], // cy 0,365 y 0,435
      zona: ZONA_MEDIA,
      dims,
      rect,
    });

    expect(r.estado).toBe('incoherente');
    expect(r.rect).toEqual(rect); // byte a byte el mismo recorte
    expect(r.delta).toBe(0);
    expect(r.banda).toBeDefined(); // la materia prima SÍ existe (a diferencia de sin_renglon)
  });

  it('3. una sola línea → esa banda (no hay segunda candidata)', () => {
    const rect = caja(0.15, 0.4, 0.5, 0.04);
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect,
    });

    // Con `segunda` indefinida el filtro K2 no puede dispararse: el estado sale
    // del tope de desplazamiento y del delta, no del empate.
    expect(r.estado).toBe('guiado');
    expect(r.banda).toEqual({ x: 0, y: 0.326, w: 1, h: 0.078 });
    expect(r.rect.y).toBeCloseTo(0.345, 9);
  });

  it('4. ruido — varias líneas en la zona, gana la banda claramente más próxima', () => {
    const rect = caja(0.15, 0.4, 0.5, 0.04); // centro-y = 0,42
    const r = guiaRenglon({
      lineas: [
        linea(200, 500, 600, 540), // cy 0,520 → d 0,100 (≥ 1,5 × 0,055)
        linea(200, 335, 600, 395), // cy 0,365 → d 0,055  ← la correcta
        linea(200, 600, 600, 650), // cy 0,625 → d 0,205
      ],
      zona: caja(0.05, 0.3, 0.9, 0.5),
      dims,
      rect,
    });

    expect(r.estado).toBe('guiado');
    expect(r.banda).toEqual({ x: 0, y: 0.326, w: 1, h: 0.078 });
    expect(r.rect.y).toBeCloseTo(0.345, 9);
  });

  it('5. zona sin líneas → sin_renglon, delta 0 y rect intacto', () => {
    const rect = caja(0.15, 0.4, 0.5, 0.04);
    const fueraDeZona = guiaRenglon({
      lineas: [linea(200, 5, 600, 45), linea(200, 900, 600, 940)], // cy fuera de [300,600]
      zona: ZONA_MEDIA,
      dims,
      rect,
    });
    expect(fueraDeZona.estado).toBe('sin_renglon');
    expect(fueraDeZona.delta).toBe(0);
    expect(fueraDeZona.rect).toEqual(rect);
    expect(fueraDeZona.banda).toBeUndefined();

    const sinLineas = guiaRenglon({ lineas: [], zona: ZONA_MEDIA, dims, rect });
    expect(sinLineas.estado).toBe('sin_renglon');
    expect(sinLineas.rect).toEqual(rect);
  });

  it('6. delta insignificante (< ANCLA_INSIGNIA) → confirmado, rect intacto', () => {
    const rect = caja(0.15, 0.342, 0.5, 0.04); // la banda (cy 0,365) lo confirma a 0,003
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect,
    });

    expect(r.estado).toBe('confirmado');
    expect(r.delta).toBeGreaterThan(0);
    expect(r.delta).toBeLessThan(ANCLA_INSIGNIA);
    expect(r.rect).toEqual(rect); // NO se mueve: da testigo y nada más
  });

  it('7a. delta incoherente por tope (mejor.d > maxDesplazamiento) → incoherente, delta 0', () => {
    const rect = caja(0.15, 0.45, 0.5, 0.04); // centro-y 0,47; banda cy 0,365 → d 0,105
    // maxDesp por defecto = min(0,08, max(0,02, 1,2·0,078)) = 0,08 < 0,105
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect,
    });

    expect(r.estado).toBe('incoherente');
    expect(r.delta).toBe(0);
    expect(r.rect).toEqual(rect);
  });

  it('7b. tope explícito más generoso pero delta > RECORTE_INCOHERENCIA → incoherente', () => {
    const rect = caja(0.15, 0.55, 0.5, 0.04); // d = 0,205
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect,
      maxDesplazamiento: 0.25, // deja pasar el tope…
    });

    expect(r.estado).toBe('incoherente'); // …pero el delta se come la coherencia
    expect(Math.abs(r.delta - 0.205)).toBeLessThan(1e-9);
    expect(r.delta).toBeGreaterThan(RECORTE_INCOHERENCIA);
    expect(r.rect).toEqual(rect);
  });

  it('7c. tope explícito más estricto que el default también recorta', () => {
    const rect = caja(0.15, 0.4, 0.5, 0.04); // d = 0,055 (dentro del default 0,072)
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect,
      maxDesplazamiento: 0.01,
    });
    expect(r.estado).toBe('incoherente');
    expect(r.rect).toEqual(rect);
  });

  it('8. clamp — cy − h/2 cae sobre el borde superior: y acotada a 0', () => {
    const rect = caja(0.15, 0.05, 0.5, 0.2); // caja alta: cy − h/2 = 0,015 − 0,1 < 0
    const r = guiaRenglon({
      lineas: [linea(200, 5, 600, 25)], // cy = 0,015
      zona: caja(0, 0, 1, 0.2),
      dims,
      rect,
      maxDesplazamiento: 0.2, // sin esto el tope (0,031) recortaría antes del clamp
    });

    expect(r.estado).toBe('guiado');
    expect(r.rect.y).toBe(0); // clamp01: jamás y < 0
    expect(r.rect.y).toBeGreaterThanOrEqual(0);
    expect(Math.abs(r.delta - 0.05)).toBeLessThan(1e-9); // |0 − 0,05|
    expect(r.rect.h).toBe(0.2); // el h declarado NO se ajusta al borde
  });

  it('9. conservación exacta de x/w/h en guiado (valores no redondos)', () => {
    const rect = caja(0.137, 0.401, 0.611, 0.043);
    const r = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect,
    });

    expect(r.estado).toBe('guiado');
    expect(r.rect.x).toBe(0.137);
    expect(r.rect.w).toBe(0.611);
    expect(r.rect.h).toBe(0.043);
    expect(r.rect.y).not.toBe(0.401); // lo único que cambió es la y
    expect(Object.keys(r.rect).sort()).toEqual(['h', 'w', 'x', 'y']);
  });

  it('10. I7/M2 — rect.h > alto de la banda NO bloquea: la caja declarada se conserva', () => {
    // Caja declarada más alta que el renglón (etiqueta + valor apilados).
    const alto = caja(0.15, 0.3, 0.5, 0.14); // h 0,14 vs banda h 0,078
    const confirmado = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect: alto,
    });
    expect(confirmado.estado).toBe('confirmado'); // centro dentro de la banda, delta 0,005
    expect(confirmado.rect).toEqual(alto); // el h declarado NO se recorta a la banda
    expect(confirmado.rect.h).toBe(0.14);

    // Y si además está desplazada, mueve la y igual que con una caja baja.
    const desplazada = caja(0.15, 0.34, 0.5, 0.14); // centro-y 0,41 → d 0,045
    const guiada = guiaRenglon({
      lineas: [linea(200, 335, 600, 395)],
      zona: ZONA_MEDIA,
      dims,
      rect: desplazada,
    });
    expect(guiada.estado).toBe('guiado');
    expect(guiada.rect.h).toBe(0.14);
    expect(guiada.rect.y).toBeCloseTo(0.365 - 0.07, 9);
  });
});

// ---------------------------------------------------------------------------
// zonasDeGrupo
// ---------------------------------------------------------------------------

const ANCLA_PAD = { texto: 'NOMBRE', rect: caja(0.1, 0.2, 0.2, 0.03) };

/** Campo texto de `ancla_relativa` con huella de plantilla: caja declarada =
    `ancla.rect` + `zona` = (0,35 · 0,25+zona.y) por defecto. */
const campo = (id: string, zona: RectNorm, extra: Partial<CampoUniversal> = {}): CampoUniversal => ({
  id,
  etiqueta: id,
  pagina: 1,
  tipo: 'texto',
  estrategia: 'ancla_relativa',
  zona,
  ancla: ANCLA_PAD,
  ...extra,
});

const resuelto = (rect: RectNorm, fuente = 'ancla', ancla_encontrada = true): ResueltoParaZona => ({
  rect,
  fuente,
  ancla_encontrada,
});

const Z1 = { x: 0.25, y: 0.05, w: 0.3, h: 0.04 }; // declarada {0,35 · 0,25}
const Z2 = { x: 0.25, y: 0.1, w: 0.3, h: 0.04 }; // declarada {0,35 · 0,30}
const Z3 = { x: 0.25, y: 0.15, w: 0.3, h: 0.04 }; // declarada {0,35 · 0,35}
const GRUPO = 'Datos del comprador';

describe('zonasDeGrupo — la zona del grupo solo sale si el papel la ancla (K1)', () => {
  it('11. K1(a) — ≥2 miembros anclados → zona presente, trasladada por la mediana', () => {
    const campos = [campo('a', Z1, { grupo: GRUPO }), campo('b', Z2, { grupo: GRUPO })];
    const resolver = (c: CampoUniversal) =>
      c.id === 'a' ? resuelto(caja(0.37, 0.26, 0.3, 0.04)) : resuelto(caja(0.37, 0.31, 0.3, 0.04));

    const map = zonasDeGrupo(campos, resolver);
    expect(map.size).toBe(1);
    const z = map.get(GRUPO)!;
    // Unión trasladada por (dx 0,02 · dy 0,01) y expandida ±0,02 en y.
    expect(z.x).toBeCloseTo(0.37, 9);
    expect(z.y).toBeCloseTo(0.24, 9); // 0,25 + 0,01 − 0,02
    expect(z.w).toBeCloseTo(0.3, 9);
    expect(z.h).toBeCloseTo(0.13, 9); // (0,35 − 0,24) + 2 × 0,02
  });

  it('11b. K1(a) — la mediana ignora al miembro outlier', () => {
    const campos = [
      campo('a', Z1, { grupo: GRUPO }),
      campo('b', Z2, { grupo: GRUPO }),
      campo('c', Z3, { grupo: GRUPO }),
    ];
    const resolver = (c: CampoUniversal) => {
      if (c.id === 'a') return resuelto(caja(0.35, 0.26, 0.3, 0.04)); // dy 0,01
      if (c.id === 'b') return resuelto(caja(0.35, 0.31, 0.3, 0.04)); // dy 0,01
      return resuelto(caja(0.35, 0.44, 0.3, 0.04)); // dy 0,09 — outlier
    };

    const z = zonasDeGrupo(campos, resolver).get(GRUPO)!;
    expect(z.y).toBeCloseTo(0.24, 9); // mediana dy = 0,01, no 0,09
    expect(z.h).toBeCloseTo(0.18, 9); // la unión SÍ incluye la caja declarada de c
  });

  it('12a. K1(b) — 1 miembro anclado con |Δ| ≤ 0,12 → zona presente', () => {
    const campos = [campo('a', Z1, { grupo: GRUPO }), campo('b', Z2, { grupo: GRUPO })];
    const resolver = (c: CampoUniversal) =>
      c.id === 'a' ? resuelto(caja(0.36, 0.26, 0.3, 0.04)) : resuelto(caja(0.35, 0.3, 0.3, 0.04), 'referencia', false);

    const map = zonasDeGrupo(campos, resolver);
    expect(map.has(GRUPO)).toBe(true);
    const z = map.get(GRUPO)!;
    expect(z.y).toBeCloseTo(0.24, 9); // trasladada por el único Δ (0,01)
  });

  it('12b. K1(b) — 1 miembro anclado con |Δ| > 0,12 → el grupo NO entra', () => {
    const campos = [campo('a', Z1, { grupo: GRUPO }), campo('b', Z2, { grupo: GRUPO })];
    const resolver = (c: CampoUniversal) =>
      c.id === 'a' ? resuelto(caja(0.65, 0.26, 0.3, 0.04)) : resuelto(caja(0.35, 0.3, 0.3, 0.04), 'referencia', false);

    // dx = 0,30 > RECORTE_INCOHERENCIA: voto único sin contra-testigo → no se adivina.
    expect(zonasDeGrupo(campos, resolver).size).toBe(0);
  });

  it('13. M2 — dos grupos en la misma página: el Map los separa por clave', () => {
    const comprador = [campo('c1', Z1, { grupo: GRUPO }), campo('c2', Z2, { grupo: GRUPO })];
    const anclaTotales = { texto: 'TOTAL', rect: caja(0.3, 0.6, 0.2, 0.03) };
    const totales = [
      campo('t1', Z1, { grupo: 'Totales', ancla: anclaTotales }), // declarada {0,55 · 0,65}
      campo('t2', Z2, { grupo: 'Totales', ancla: anclaTotales }), // declarada {0,55 · 0,70}
    ];
    // Cada grupo se desplaza (dx 0,02 · dy 0,01) desde SU propia huella.
    const resolver = (c: CampoUniversal) => {
      if (c.id === 'c1') return resuelto(caja(0.37, 0.26, 0.3, 0.04));
      if (c.id === 'c2') return resuelto(caja(0.37, 0.31, 0.3, 0.04));
      if (c.id === 't1') return resuelto(caja(0.57, 0.66, 0.3, 0.04));
      return resuelto(caja(0.57, 0.71, 0.3, 0.04));
    };

    const map = zonasDeGrupo([...comprador, ...totales], resolver);
    expect(map.size).toBe(2);
    expect([...map.keys()].sort()).toEqual([GRUPO, 'Totales']);
    const zc = map.get(GRUPO)!;
    const zt = map.get('Totales')!;
    expect(zc.x).toBeCloseTo(0.37, 9);
    expect(zc.y).toBeCloseTo(0.24, 9);
    expect(zt.x).toBeCloseTo(0.57, 9);
    expect(zt.y).toBeCloseTo(0.64, 9); // 0,65 + 0,01 − 0,02
    expect(zt.h).toBeCloseTo(0.13, 9);
    expect(zc.y).not.toBeCloseTo(zt.y, 3);
  });

  it('14. ningún miembro anclado → el grupo NO entra al Map', () => {
    const campos = [campo('a', Z1, { grupo: GRUPO }), campo('b', Z2, { grupo: GRUPO })];
    const resolver = () => resuelto(caja(0.35, 0.25, 0.3, 0.04), 'referencia', false);
    expect(zonasDeGrupo(campos, resolver).size).toBe(0);

    const conNull = zonasDeGrupo(campos, () => null);
    expect(conNull.size).toBe(0);
  });

  it('14b. fuente "ancla" con ancla_encontrada=false tampoco vota', () => {
    const campos = [campo('a', Z1, { grupo: GRUPO }), campo('b', Z2, { grupo: GRUPO })];
    const resolver = () => resuelto(caja(0.37, 0.26, 0.3, 0.04), 'ancla', false);
    // La fuente basta pero el ancla NO se encontró: cero desplazamientos.
    expect(zonasDeGrupo(campos, resolver).size).toBe(0);
  });

  it('15. grupo con < 2 miembros → no entra', () => {
    const solo = [campo('a', Z1, { grupo: GRUPO })];
    const map = zonasDeGrupo(solo, () => resuelto(caja(0.37, 0.26, 0.3, 0.04)));
    expect(map.size).toBe(0);
  });

  it('15b. fuente "respaldo" sí cuenta como anclado (mismo voto que "ancla")', () => {
    const campos = [campo('a', Z1, { grupo: GRUPO }), campo('b', Z2, { grupo: GRUPO })];
    const resolver = (c: CampoUniversal) =>
      c.id === 'a'
        ? resuelto(caja(0.37, 0.26, 0.3, 0.04), 'respaldo')
        : resuelto(caja(0.37, 0.31, 0.3, 0.04), 'respaldo');
    const z = zonasDeGrupo(campos, resolver).get(GRUPO)!;
    expect(z.y).toBeCloseTo(0.24, 9);
  });

  it('16a. fuente "referencia" NO vota (aunque el ancla se haya encontrado)', () => {
    const campos = [
      campo('a', Z1, { grupo: GRUPO }),
      campo('b', Z2, { grupo: GRUPO }),
      campo('c', Z3, { grupo: GRUPO }),
    ];
    const resolver = (c: CampoUniversal) => {
      if (c.id === 'a') return resuelto(caja(0.35, 0.26, 0.3, 0.04)); // dy 0,01
      if (c.id === 'b') return resuelto(caja(0.35, 0.33, 0.3, 0.04)); // dy 0,03
      // Cae a plantilla: mediana de [0,01 · 0,03] = 0,02, NO 0,03.
      return resuelto(caja(0.35, 0.85, 0.3, 0.04), 'referencia', true);
    };

    const z = zonasDeGrupo(campos, resolver).get(GRUPO)!;
    expect(z.y).toBeCloseTo(0.25, 9); // 0,25 + 0,02 − 0,02
    expect(Math.abs(z.y - 0.26)).toBeGreaterThan(0.009); // el voto de plantilla no entró
  });

  it('16b. miembro HTR se excluye del grupo (no vota ni cuenta como miembro)', () => {
    const campos = [
      campo('a', Z1, { grupo: GRUPO }),
      campo('b', Z2, { grupo: GRUPO }),
      campo('h', Z3, { grupo: GRUPO, htr: true }),
    ];
    const resolver = (c: CampoUniversal) => {
      if (c.id === 'a') return resuelto(caja(0.35, 0.26, 0.3, 0.04)); // dy 0,01
      if (c.id === 'b') return resuelto(caja(0.35, 0.33, 0.3, 0.04)); // dy 0,03
      return resuelto(caja(0.35, 0.85, 0.3, 0.04)); // dy 0,5 — jamás vota
    };

    const z = zonasDeGrupo(campos, resolver).get(GRUPO)!;
    expect(z.y).toBeCloseTo(0.25, 9); // mediana de los 2 impressos: 0,02
    // La unión de cajas declaradas tampoco ve al HTR: maxY = 0,30 + 0,04.
    expect(z.h).toBeCloseTo(0.13, 9); // (0,34 + 0,02 + 0,02) − 0,25
  });

  it('16c. miembro que no es texto (firma) se excluye del grupo', () => {
    const campos = [
      campo('a', Z1, { grupo: GRUPO }),
      campo('b', Z2, { grupo: GRUPO }),
      campo('f', Z3, { grupo: GRUPO, tipo: 'firma', umbral: 0.4 }),
    ];
    const resolver = (c: CampoUniversal) => {
      if (c.id === 'a') return resuelto(caja(0.35, 0.26, 0.3, 0.04));
      if (c.id === 'b') return resuelto(caja(0.35, 0.33, 0.3, 0.04));
      return resuelto(caja(0.35, 0.85, 0.3, 0.04));
    };

    const z = zonasDeGrupo(campos, resolver).get(GRUPO)!;
    expect(z.y).toBeCloseTo(0.25, 9);
    expect(z.h).toBeCloseTo(0.13, 9);
  });

  it('16d. excluir el HTR deja el grupo en < 2 miembros → no entra', () => {
    const campos = [
      campo('a', Z1, { grupo: GRUPO }),
      campo('h', Z2, { grupo: GRUPO, htr: true }),
    ];
    expect(zonasDeGrupo(campos, () => resuelto(caja(0.37, 0.26, 0.3, 0.04))).size).toBe(0);
  });

  it('sin grupo o sin huella de plantilla → el campo se ignora', () => {
    const sinGrupo = [campo('a', Z1), campo('b', Z2)];
    expect(zonasDeGrupo(sinGrupo, () => resuelto(caja(0.37, 0.26, 0.3, 0.04))).size).toBe(0);

    const sinAncla = [
      campo('a', Z1, { grupo: GRUPO, ancla: undefined }),
      campo('b', Z2, { grupo: GRUPO, ancla: undefined }),
    ];
    expect(zonasDeGrupo(sinAncla, () => resuelto(caja(0.37, 0.26, 0.3, 0.04))).size).toBe(0);
  });

  it('zona_fija usa su propia caja declarada (no offsetea desde el ancla)', () => {
    const fijos: CampoUniversal[] = [
      {
        id: 'f1',
        etiqueta: 'f1',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'zona_fija',
        grupo: GRUPO,
        zona: caja(0.2, 0.5, 0.3, 0.04),
      },
      {
        id: 'f2',
        etiqueta: 'f2',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'zona_fija',
        grupo: GRUPO,
        zona: caja(0.2, 0.56, 0.3, 0.04),
      },
    ];
    const resolver = (c: CampoUniversal) =>
      resuelto(c.id === 'f1' ? caja(0.21, 0.51, 0.3, 0.04) : caja(0.21, 0.57, 0.3, 0.04));

    const z = zonasDeGrupo(fijos, resolver).get(GRUPO)!;
    expect(z.x).toBeCloseTo(0.21, 9);
    expect(z.y).toBeCloseTo(0.49, 9); // 0,5 + 0,01 − 0,02
    expect(z.h).toBeCloseTo(0.14, 9);
  });

  it('x_absoluto: la caja declarada no offsetea x desde el ancla', () => {
    const campos = [
      campo('a', { ...Z1, x: 0.6 }, { grupo: GRUPO, x_absoluto: true }), // declarada x 0,60
      campo('b', { ...Z2, x: 0.6 }, { grupo: GRUPO, x_absoluto: true }), // declarada x 0,60
    ];
    const resolver = (c: CampoUniversal) =>
      c.id === 'a' ? resuelto(caja(0.61, 0.26, 0.3, 0.04)) : resuelto(caja(0.61, 0.31, 0.3, 0.04));
    const z = zonasDeGrupo(campos, resolver).get(GRUPO)!;
    expect(z.x).toBeCloseTo(0.61, 9); // dx = 0,61 − 0,60 = 0,01 (y NO se suma el ancla)
    expect(z.y).toBeCloseTo(0.24, 9); // la y SÍ offsetea: 0,20 + 0,05 + 0,01 − 0,02
  });

  it('grupo disperso: h ≤ 0,4 entra y h > 0,4 NO (ZONA_GRUPO_MAX_H)', () => {
    const anclaAlta = { texto: 'RÓTULO', rect: caja(0.1, 0.1, 0.2, 0.03) };
    // Dos cajas declaradas a 0,15 y 0,45: unión 0,15 → 0,49 → h = 0,38 tras la expansión.
    const cerca = [
      campo('a', Z1, { grupo: GRUPO, ancla: anclaAlta }), // zona y 0,05 → declarada 0,15
      campo('b', { x: 0.25, y: 0.35, w: 0.3, h: 0.04 }, { grupo: GRUPO, ancla: anclaAlta }), // 0,45
    ];
    const resolverCerca = (c: CampoUniversal) =>
      c.id === 'a' ? resuelto(caja(0.35, 0.16, 0.3, 0.04)) : resuelto(caja(0.35, 0.46, 0.3, 0.04));
    expect(zonasDeGrupo(cerca, resolverCerca).get(GRUPO)!.h).toBeCloseTo(0.38, 9);

    // La misma pareja pero separada 0,40: h = 0,48 > 0,4 → grupo disperso, fuera.
    const lejos = [
      campo('a', Z1, { grupo: GRUPO, ancla: anclaAlta }),
      campo('b', { x: 0.25, y: 0.65, w: 0.3, h: 0.04 }, { grupo: GRUPO, ancla: anclaAlta }),
    ];
    const resolverLejos = (c: CampoUniversal) =>
      c.id === 'a' ? resuelto(caja(0.35, 0.16, 0.3, 0.04)) : resuelto(caja(0.35, 0.76, 0.3, 0.04));
    expect(zonasDeGrupo(lejos, resolverLejos).size).toBe(0);
  });
});