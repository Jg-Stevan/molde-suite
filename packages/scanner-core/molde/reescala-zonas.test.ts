import { describe, expect, test } from 'bun:test';
import type { LineaOcr } from './ocr-tipos';
import type {
  CampoUniversal,
  MoldeUniversal,
  ResultadoCampoUniversal,
  ResultadoUniversal,
} from './universal-types';
import {
  ESCALA_MAX_ZONA,
  LADO_ZONA_REESCALA,
  MAX_ZONAS_REESCALA,
  cajaDeLinea,
  cajaDePalabras,
  escalaDelRecorte,
  fusionarLineas,
  fusionarPalabras,
  mapearLineasAlMapa,
  whitelistDePatron,
  zonasReescalables,
  type RelecturaZona,
} from './reescala-zonas';

const W_MAPA = 1289;
const H_MAPA = 1600;

function campo(id: string, extras: Partial<ResultadoCampoUniversal> = {}): ResultadoCampoUniversal {
  return {
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor: 'x',
    conf: 0.95,
    rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.02 },
    banderas: [],
    ...extras,
  } as ResultadoCampoUniversal;
}

function resultado(campos: ResultadoCampoUniversal[]): ResultadoUniversal {
  return { paginas: [{ pagina: 1, campos }] } as unknown as ResultadoUniversal;
}

function def(id: string, extras: Partial<CampoUniversal> = {}): CampoUniversal {
  return {
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    obligatorio: false,
    estrategia: 'ancla_relativa',
    ancla: { texto: `Rótulo ${id}`, rect: { x: 0.2, y: 0.5, w: 0.1, h: 0.02 } },
    zona: { x: 0.11, y: 0, w: 0.25, h: 0.02 },
    umbral: 0.8,
    ...extras,
  } as unknown as CampoUniversal;
}

function molde(campos: CampoUniversal[]): MoldeUniversal {
  return { nombre: 'M', version: '1', campos } as unknown as MoldeUniversal;
}

function linea(texto: string, bbox: [number, number, number, number]): LineaOcr {
  return {
    texto,
    bbox,
    palabras: [{ texto, conf: 0.9, bbox }],
  };
}

describe('escalaDelRecorte — a cuántos píxeles se amplifica una banda', () => {
  test('banda angosta: llega a 1900 de lado mayor', () => {
    expect(escalaDelRecorte(161, 34)).toBeCloseTo(LADO_ZONA_REESCALA / 161, 6);
  });

  test('banda ridícula (26 px): se corta en el tope, no se interpola al infinito', () => {
    expect(escalaDelRecorte(26, 34)).toBe(ESCALA_MAX_ZONA);
  });

  test('recorte ya mayor que el objetivo: escala 1 (nunca achica)', () => {
    expect(escalaDelRecorte(2000, 400)).toBe(1);
    expect(escalaDelRecorte(0, 0)).toBe(1);
  });
});

describe('zonasReescalables — qué bandas merecen gastar píxeles', () => {
  test('un ok con confianza alta NO se relee', () => {
    expect(zonasReescalables(resultado([campo('alto')]), molde([def('alto')]))).toEqual([]);
  });

  test('un ok con confianza baja o sin confianza SÍ', () => {
    const r = resultado([campo('baja', { conf: 0.31 }), campo('nula', { conf: null })]);
    const ids = zonasReescalables(r, molde([def('baja'), def('nula')])).map((z) => z.id);
    expect(ids.sort()).toEqual(['baja', 'nula']);
  });

  test('no_encontrado sin caja medida usa la zona DECLARADA por el molde', () => {
    // Es el caso que motivó el cambio: sin lectura no hay `rect`, y sin esa
    // segunda fuente la banda dudosa jamás se reelige.
    const z = zonasReescalables(
      resultado([campo('sinrect', { estado: 'no_encontrado', rect: null, conf: null })]),
      molde([def('sinrect')]),
    );
    expect(z).toHaveLength(1);
    // rectEditor: ancla.rect + zona (offset) → 0.2+0.11, 0.5+0
    expect(z[0].rect).toEqual({ x: 0.31, y: 0.5, w: 0.25, h: 0.02 });
  });

  test('checkbox, presencia y firma quedan fuera: se deciden por tinta u ONNX', () => {
    const r = resultado([
      campo('chk', { tipo: 'checkbox', estado: 'no_encontrado', valor: null }),
      campo('pres', { tipo: 'presencia', estado: 'no_encontrado', valor: null }),
      campo('firm', { tipo: 'firma', estado: 'no_encontrado', valor: null }),
    ]);
    expect(zonasReescalables(r, molde([def('chk'), def('pres'), def('firm')]))).toEqual([]);
  });

  test('el tope corta por gravedad: las peores confianzas sobreviven', () => {
    const campos = Array.from({ length: MAX_ZONAS_REESCALA + 3 }, (_, i) =>
      campo(`c${i}`, { conf: 0.1 + i * 0.05, estado: 'requiere_revision' }),
    );
    const sel = zonasReescalables(resultado(campos), molde(campos.map((c) => def(c.id))));
    expect(sel).toHaveLength(MAX_ZONAS_REESCALA);
    expect(sel.map((z) => z.id)).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5']);
  });

  test('una zona fuera del encuadre se recorta a la página, no se relee a negativo', () => {
    const z = zonasReescalables(
      resultado([campo('borde', { estado: 'no_encontrado', rect: { x: 0.9, y: 0.95, w: 0.3, h: 0.1 }, conf: null })]),
      molde([def('borde')]),
    );
    const r = z[0].rect;
    expect(r.x).toBeCloseTo(0.9, 12);
    expect(r.y).toBeCloseTo(0.95, 12);
    expect(r.w).toBeCloseTo(0.1, 12);
    expect(r.h).toBeCloseTo(0.05, 12);
  });

  test('sin caja medida NI declarada no hay nada que ampliar', () => {
    const z = zonasReescalables(
      resultado([campo('fantasma', { estado: 'no_encontrado', rect: null, conf: null })]),
      molde([def('fantasma', { ancla: { texto: 'x' } as never })]),
    );
    expect(z).toEqual([]);
  });

  test('propaga el patrón del molde a la zona (de él sale la whitelist)', () => {
    const z = zonasReescalables(
      resultado([campo('f', { estado: 'requiere_revision', conf: 0.1 })]),
      molde([def('f', { patron: '\\d{1,2}/\\d{1,2}/\\d{4}' })]),
    );
    expect(z[0].patron).toBe('\\d{1,2}/\\d{1,2}/\\d{4}');
  });

  test('`px` reporta el ancho real de la banda sobre el mapa', () => {
    const z = zonasReescalables(
      resultado([campo('angosta', { estado: 'no_encontrado', rect: { x: 0.1, y: 0.2, w: 0.02, h: 0.02 }, conf: null })]),
      molde([def('angosta')]),
      { anchoPaginaPx: W_MAPA },
    );
    expect(z[0].px).toBeCloseTo(0.02 * W_MAPA, 6);
  });
});

describe('fusionarLineas — releer una banda REPLAZA sus líneas', () => {
  const base = [
    linea('Rótulo emisor: xxxx', [100, 200, 400, 224]),
    linea('Forma de pago: Tarjeta de crédito', [100, 400, 700, 424]),
    linea('Pie de página', [100, 1500, 300, 1524]),
  ];
  const cajaForma: [number, number, number, number] = [260, 396, 720, 430];

  test('sin releídas devuelve la base MISMA referencia (cero deriva)', () => {
    expect(fusionarLineas(base, [])).toBe(base);
  });

  test('la releída vacía NO borra la lectura base', () => {
    // Regla de honestidad: si la pasada alta no vio texto, quedarse con lo que
    // había es el resultado correcto; borrarlo sería empeorar por intentar.
    const f = fusionarLineas(base, [{ rectPx: cajaForma, lineas: [] }]);
    expect(f).toBe(base);
  });

  test('la releída en blanco (solo espacios) tampoco borra', () => {
    const f = fusionarLineas(base, [
      { rectPx: cajaForma, lineas: [linea('   ', [0, 0, 500, 30])] },
    ]);
    expect(f).toBe(base);
  });

  test('con texto nuevo: sale la línea base de esa banda y entra la releída', () => {
    const releída = linea('Forma de pago: Tarjeta de crédito Visa', [270, 400, 700, 424]);
    const f = fusionarLineas(base, [{ rectPx: cajaForma, lineas: [releída] }]);
    expect(f.map((l) => l.texto)).toEqual([
      'Rótulo emisor: xxxx',
      'Forma de pago: Tarjeta de crédito Visa',
      'Pie de página',
    ]);
    expect(f[1]).toBe(releída);
  });

  test('las líneas de otras bandas quedan intactas', () => {
    const f = fusionarLineas(base, [
      { rectPx: cajaForma, lineas: [linea('nueva', [270, 400, 700, 424])] },
    ]);
    expect(f.some((l) => l.texto === 'Rótulo emisor: xxxx')).toBe(true);
    expect(f.some((l) => l.texto === 'Pie de página')).toBe(true);
  });

  test('una línea cuyo centro cae justo encima de la caja también se reemplaza (holgura)', () => {
    // bbox 380-404 → centro 392, caja empieza en 396: sin holgura se salvaría
    // y quedarían DOS lecturas de la misma línea impresa.
    const base2 = [linea('Forma de pago duplicada', [100, 380, 700, 404])];
    const f = fusionarLineas(base2, [{ rectPx: cajaForma, lineas: [linea('limpia', [0, 0, 400, 24])] }]);
    expect(f.map((l) => l.texto)).toEqual(['limpia']);
  });

  test('el mapa fusionado sale ordenado por posición (mapa coherente)', () => {
    const f = fusionarLineas(base, [
      { rectPx: cajaForma, lineas: [linea('arriba del todo', [100, 40, 400, 64])] },
    ]);
    const ys = f.map((l) => l.bbox[1]);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });
});

describe('cajaDeLinea — la banda que se relee es la línea impresa, no el rect', () => {
  const zona: [number, number, number, number] = [200, 400, 320, 424];

  test('sin líneas del mapa, la caja es la zona tal cual', () => {
    expect(cajaDeLinea(zona, [])).toEqual(zona);
  });

  test('la línea que contiene la zona la extiende hasta su borde derecho', () => {
    const l = linea('Concepto: Alquiler diciembre', [120, 398, 700, 426]);
    expect(cajaDeLinea(zona, [l])).toEqual([120, 398, 700, 426]);
  });

  test('una línea de OTRA columna no se arrastra (no solapa en ancho)', () => {
    const lejana = linea('N.º 0042', [900, 400, 1000, 424]);
    expect(cajaDeLinea(zona, [lejana])).toEqual(zona);
  });

  test('una línea de otra fila (centro fuera de la banda) tampoco', () => {
    const arriba = linea('Fecha del recibo: 05/02/2026', [100, 300, 800, 326]);
    expect(cajaDeLinea(zona, [arriba])).toEqual(zona);
  });

  test('la banda vertical absorbe el glifo que asoma por arriba del rect', () => {
    // centro y = 392, zona empieza en 400 y su altura es 24 → pad 12 → dentro.
    const alta = linea('Concepto: Alquiler', [150, 380, 640, 404]);
    expect(cajaDeLinea(zona, [alta])).toEqual([150, 380, 640, 424]);
  });
});

describe('cajaDePalabras — el recorte del valor, sin rótulo', () => {
  const zona: [number, number, number, number] = [200, 400, 320, 424];

  test('une las palabras cuyo centro cae en la zona', () => {
    const l: LineaOcr = {
      texto: 'Fecha de pago: 03/02/2026',
      bbox: [60, 396, 310, 424],
      palabras: [
        { texto: 'Fecha', conf: 0.9, bbox: [60, 396, 110, 424] },
        { texto: 'de', conf: 0.9, bbox: [116, 396, 136, 424] },
        { texto: 'pago:', conf: 0.9, bbox: [142, 396, 186, 424] },
        { texto: '03/02/2026', conf: 0, bbox: [196, 400, 310, 424] },
      ],
    };
    expect(cajaDePalabras(zona, [l])).toEqual([196, 400, 310, 424]);
  });

  test('sin palabras en la zona → null (no hay recorte de palabra)', () => {
    expect(cajaDePalabras(zona, [linea('Rótulo', [60, 396, 180, 424])])).toBeNull();
  });

  test('una palabra de otra fila no entra', () => {
    expect(cajaDePalabras(zona, [linea('xx', [200, 300, 300, 326])])).toBeNull();
  });
});

describe('whitelistDePatron — de la regex del molde a la whitelist de Tesseract', () => {
  test('patrón de fecha', () => {
    expect(whitelistDePatron('\\d{1,2}/\\d{1,2}/\\d{4}')).toBe('0123456789/');
  });

  test('clase [0-9] y guion literal', () => {
    expect(whitelistDePatron('[0-9]{4}-[0-9]{2}')).toBe('0123456789-');
  });

  test('patrón textual → null: nunca se borran letras legítimas', () => {
    expect(whitelistDePatron('[A-Z]{3}\\w+')).toBeNull();
  });

  test('sin patrón → null', () => {
    expect(whitelistDePatron(undefined)).toBeNull();
    expect(whitelistDePatron('')).toBeNull();
  });
});

describe('fusionarPalabras — reemplazo quirúrgico dentro de la línea', () => {
  const lineaBase = (): LineaOcr => ({
    texto: 'Fecha de pago: 03/02/2026',
    bbox: [60, 396, 310, 424],
    palabras: [
      { texto: 'Fecha', conf: 0.9, bbox: [60, 396, 110, 424] },
      { texto: 'de', conf: 0.9, bbox: [116, 396, 136, 424] },
      { texto: 'pago:', conf: 0.9, bbox: [142, 396, 186, 424] },
      { texto: '03/02/2026', conf: 0, bbox: [196, 400, 310, 424] },
    ],
  });
  const caja: [number, number, number, number] = [190, 396, 316, 428];
  const relectura = (texto: string, conf: number): RelecturaZona => ({
    rectPx: caja,
    lineas: [{ texto, bbox: caja, palabras: [{ texto, conf, bbox: caja }] }],
  });

  test('conserva el rótulo y reemplaza el valor (la confianza viene de la releída)', () => {
    const f = fusionarPalabras([lineaBase()], [relectura('04/02/2026', 0.93)]);
    expect(f).toHaveLength(1);
    expect(f[0].texto).toBe('Fecha de pago: 04/02/2026');
    expect(f[0].palabras.map((p) => p.conf)).toEqual([0.9, 0.9, 0.9, 0.93]);
  });

  test('sin texto releído la base es la MISMA referencia', () => {
    const base = [lineaBase()];
    expect(fusionarPalabras(base, [{ rectPx: caja, lineas: [] }])).toBe(base);
    expect(fusionarPalabras(base, [relectura('   ', 0)])).toBe(base);
  });

  test('una releída de varias palabras reemplaza al valor anterior, ordenada por x', () => {
    const dos: LineaOcr = {
      texto: '03 / 02',
      bbox: [190, 398, 300, 426],
      palabras: [
        { texto: '02', conf: 0.9, bbox: [250, 398, 300, 426] },
        { texto: '03', conf: 0.9, bbox: [190, 398, 240, 426] },
      ],
    };
    const f = fusionarPalabras([lineaBase()], [{ rectPx: caja, lineas: [dos] }]);
    expect(f[0].palabras.map((p) => p.texto)).toEqual(['Fecha', 'de', 'pago:', '03', '02']);
  });

  test('las líneas ajenas quedan intactas (misma referencia)', () => {
    const base = [lineaBase(), linea('Pie de página', [60, 1500, 300, 1524])];
    const f = fusionarPalabras(base, [relectura('04/02/2026', 0.93)]);
    expect(f[1]).toBe(base[1]);
  });

  test('una releída que no encaja en ninguna línea se agrega aparte', () => {
    const lejos: [number, number, number, number] = [700, 900, 800, 924];
    const f = fusionarPalabras([lineaBase()], [
      { rectPx: lejos, lineas: [{ texto: 'x', bbox: lejos, palabras: [{ texto: 'x', conf: 0.8, bbox: lejos }] }] },
    ]);
    expect(f).toHaveLength(2);
    expect(f[1].texto).toBe('x');
  });
});

describe('mapearLineasAlMapa — del recorte amplificado al espacio del mapa', () => {
  test('escala líneas y palabras con la caja de la página', () => {
    const caja: [number, number, number, number] = [260, 396, 720, 430]; // 460 x 34 de página
    const recorte = { w: 920, h: 68 }; // ×2 sobre la caja
    const [out] = mapearLineasAlMapa([linea('Tarjeta', [460, 34, 920, 68])], caja, recorte);
    expect(out.bbox).toEqual([490, 413, 720, 430]);
    expect(out.palabras[0].bbox).toEqual([490, 413, 720, 430]);
    expect(out.palabras[0].conf).toBe(0.9);
  });

  test('dims degeneradas: no inventa coordenadas', () => {
    expect(mapearLineasAlMapa([linea('x', [0, 0, 10, 10])], [0, 0, 0, 0], { w: 10, h: 10 })).toEqual([]);
    expect(mapearLineasAlMapa([linea('x', [0, 0, 10, 10])], [0, 0, 10, 10], { w: 0, h: 0 })).toEqual([]);
  });
});
