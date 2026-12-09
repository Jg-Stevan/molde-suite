/// <reference types="bun-types" />
// Pruebas del builder «campo desde selección de palabras» (2026-12-08): la app
// deriva ancla, zona y lectura desde las palabras marcadas en la capa OCR.
// Textos genéricos: el campo NUNCA debe guardar valores del documento.

import { describe, expect, test } from 'bun:test';

import { propuestaCampoDesdeSeleccion, lecturaConRecorte } from '@/lib/molde/campo-desde-palabras';
import { compilarRecorte, aplicarRecorte } from '@/lib/molde/recorte-delimitadores';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

const DIMS = { w: 1000, h: 1600 };

function lineaCon(texto: string, x0: number, y0: number, anchoPalabra = 80, h = 18): LineaOcr {
  const palabras = texto.split(' ').map((t, i) => ({
    texto: t,
    conf: 0.99,
    bbox: [x0 + i * anchoPalabra, y0, x0 + (i + 1) * anchoPalabra, y0 + h] as [number, number, number, number],
  }));
  const x1 = x0 + palabras.length * anchoPalabra;
  return { texto, bbox: [x0, y0, x1, y0 + h], palabras };
}

const LINEAS: LineaOcr[] = [
  lineaCon('RÓTULO: <valor>', 100, 900), // 0
  lineaCon('RECIBO DE PAGO', 100, 400), // 1
  lineaCon('SIN PUNTOS AQUI', 100, 600), // 2
  lineaCon('TÍTULO', 100, 200), // 3 (una sola palabra)
  lineaCon('RÓTULO. uno dos,', 100, 700), // 4 (rótulo con punto + coma final)
  lineaCon('446. uno dos', 100, 800), // 5 (el «rótulo» lleva dígitos: es dato)
  lineaCon('RÓTULO: uno dos,', 100, 950), // 6 (rótulo con «:» y coma de cierre)
  lineaCon('RÓTULO: SRA. uno dos,', 100, 1000), // 7 (tratamiento entre ancla y valor)
];

// Capa alterna para la prueba del botón «Correr OCR»: ancla repetida y una
// segunda línea sin el rótulo.
const LINEAS_EXTRA: LineaOcr[] = [
  lineaCon('RÓTULO: uno RÓTULO: dos', 100, 300), // 0 (el ancla cae dos veces)
  lineaCon('OTRA: cosa', 100, 500), // 1
  lineaCon('RÓTULO: tres,', 100, 1200), // 2 (el mismo rótulo, más abajo)
];

describe('propuestaCampoDesdeSeleccion — heurística ancla/lectura', () => {
  test('marcando el valor: ancla = rótulo con «:» y lectura = resto de línea', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '0:1', texto: '<valor>' }],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r).not.toBeNull();
    expect(r.anclaTexto).toBe('RÓTULO:');
    expect(r.modoLectura).toBe('resto_linea');
    expect(r.campo.etiqueta).toBe('RÓTULO');
    expect(r.campo.estrategia).toBe('ancla_relativa');
    expect(r.campo.tipo).toBe('texto');
    expect(r.campo.extraccion).toEqual({ modo: 'resto_linea' });
    expect(r.campo.ancla?.texto).toBe('RÓTULO:');
    // Ancla: 100..180 px en x, bandas 900..918 px en y.
    expect(r.campo.ancla?.rect?.x).toBeCloseTo(0.1, 6);
    expect(r.campo.ancla?.rect?.w).toBeCloseTo(0.08, 6);
    // Zona = offset del valor respecto del ancla.
    expect(r.campo.zona.x).toBeCloseTo(0.08, 6);
    expect(r.campo.zona.y).toBeCloseTo(0, 6);
    expect(r.campo.zona.w).toBeCloseTo(0.08, 6);
    expect(r.campo.zona.h).toBeCloseTo(18 / 1600, 6);
    expect(r.valorPreview).toBe('<valor>');
  });

  test('marcando el rótulo: mismo resultado (resto de línea)', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '0:0', texto: 'RÓTULO:' }],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.anclaTexto).toBe('RÓTULO:');
    expect(r.modoLectura).toBe('resto_linea');
    expect(r.valorPreview).toBe('<valor>');
  });

  test('renglón completo sin «:»: lectura de la línea completa', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '1:0', texto: 'RECIBO' },
        { id: '1:1', texto: 'DE' },
        { id: '1:2', texto: 'PAGO' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.modoLectura).toBe('linea_ancla');
    expect(r.anclaTexto).toBe('RECIBO DE PAGO');
    expect(r.campo.extraccion).toEqual({ modo: 'linea_ancla' });
    // Offset cero: la caja de lectura ES la del ancla (zona relativa al ancla).
    expect(r.campo.zona.x).toBe(0);
    expect(r.campo.zona.y).toBe(0);
    expect(r.campo.zona.w).toBeCloseTo(r.campo.ancla!.rect!.w, 6);
    expect(r.campo.zona.h).toBeCloseTo(r.campo.ancla!.rect!.h, 6);
    expect(r.aviso).toBeUndefined();
  });

  test('selección parcial sin «:»: avisa que se leerá la línea completa', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '1:2', texto: 'PAGO' }],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.modoLectura).toBe('linea_ancla');
    expect(r.anclaTexto).toBe('PAGO');
    expect(r.aviso).toContain('línea completa');
    expect(r.valorPreview).toBe('RECIBO DE PAGO');
  });

  test('selección en varias líneas: usa la de más palabras marcadas y avisa', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '0:0', texto: 'RÓTULO:' },
        { id: '1:0', texto: 'RECIBO' },
        { id: '1:1', texto: 'DE' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.aviso).toContain('varias líneas');
    expect(r.anclaTexto).toBe('RECIBO DE');
    expect(r.modoLectura).toBe('linea_ancla');
  });

  test('override linea_ancla: ancla = selección y valor = línea completa', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '0:1', texto: '<valor>' }],
      dims: DIMS,
      pagina: 1,
      modo: 'linea_ancla',
    })!;
    expect(r.modoLectura).toBe('linea_ancla');
    expect(r.anclaTexto).toBe('<valor>');
    expect(r.valorPreview).toBe('RÓTULO: <valor>');
    expect(r.campo.extraccion).toEqual({ modo: 'linea_ancla' });
  });

  test('override resto_linea sin texto a la derecha: cae a línea completa con aviso', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '3:0', texto: 'TÍTULO' }],
      dims: DIMS,
      pagina: 1,
      modo: 'resto_linea',
    })!;
    expect(r.modoLectura).toBe('linea_ancla');
    expect(r.anclaTexto).toBe('TÍTULO');
    expect(r.aviso).toContain('línea completa');
  });

  test('sin palabras válidas o dims inválidas → null (no inventa campo)', () => {
    const base = { lineas: LINEAS, dims: DIMS, pagina: 1 };
    expect(propuestaCampoDesdeSeleccion({ ...base, palabras: [] })).toBeNull();
    expect(
      propuestaCampoDesdeSeleccion({ ...base, dims: { w: 0, h: 0 }, palabras: [{ id: '0:0', texto: 'RÓTULO:' }] }),
    ).toBeNull();
    expect(
      propuestaCampoDesdeSeleccion({ ...base, palabras: [{ id: '9:9', texto: 'X' }] }),
    ).toBeNull();
  });

  test('el campo serializado no guarda valores del documento ni bboxes', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '0:1', texto: '<valor>' }],
      dims: DIMS,
      pagina: 1,
    })!;
    const json = JSON.stringify(r.campo);
    expect(json).not.toContain('<valor>');
    expect(json).not.toContain('bbox');
    expect(json).not.toContain('"palabras"');
    expect(r.campo.obligatorio).toBe(false);
    expect(r.campo.umbral).toBe(0.03);
  });
});

describe('propuestaCampoDesdeSeleccion — recorte «leer desde / hasta»', () => {
  test('línea completa: propone el rótulo impreso de delante y la coma de detrás', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '4:1', texto: 'uno' },
        { id: '4:2', texto: 'dos,' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.modoLectura).toBe('linea_ancla');
    expect(r.sugerenciaRecorte).toEqual({ desde: 'RÓTULO.', hasta: ',' });
  });

  test('resto de línea: no propone «desde» (lo hace el ancla), sí la coma de cierre', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '6:1', texto: 'uno' },
        { id: '6:2', texto: 'dos,' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.modoLectura).toBe('resto_linea');
    expect(r.anclaTexto).toBe('RÓTULO:');
    expect(r.sugerenciaRecorte).toEqual({ desde: '', hasta: ',' });
  });

  test('tratamiento impreso ENTRE el ancla y el valor: sí se propone como «desde»', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '7:2', texto: 'uno' },
        { id: '7:3', texto: 'dos,' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.anclaTexto).toBe('RÓTULO:');
    expect(r.sugerenciaRecorte).toEqual({ desde: 'SRA.', hasta: ',' });
    // Y la prueba del diálogo lo aplica a lo que se leería: «SRA. uno dos,» →
    // «uno dos», sin el tratamiento ni la coma.
    const p = aplicarRecorte(
      compilarRecorte(r.sugerenciaRecorte!.desde, r.sugerenciaRecorte!.hasta)!,
      r.valorPreview,
    );
    expect(p.valor).toBe('uno dos');
  });

  test('sin delimitador reconocible alrededor: no propone nada', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '0:1', texto: '<valor>' }],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.sugerenciaRecorte).toBeUndefined();
  });

  test('V6: un candidato con dígitos no se propone como delimitador', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '5:1', texto: 'uno' },
        { id: '5:2', texto: 'dos' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    expect(r.sugerenciaRecorte).toBeUndefined();
  });

  test('el recorte confirmado se guarda como limpiar_valor canónico', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '4:1', texto: 'uno' },
        { id: '4:2', texto: 'dos,' },
      ],
      dims: DIMS,
      pagina: 1,
      recorte: { desde: 'RÓTULO.', hasta: ',' },
    })!;
    expect(r.campo.limpiar_valor).toBe(compilarRecorte('RÓTULO.', ','));
    // Redondo: el inspector relee la regex como los mismos dos delimitadores.
    expect(r.campo.limpiar_valor).toBe('(?:^|\\s)RÓTULO\\.\\s*(.+?)(?:\\s*,|\\s*$)');
  });

  test('delimitadores vacíos ⇒ sin limpiar_valor (la línea tal cual)', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [{ id: '1:0', texto: 'RECIBO' }],
      dims: DIMS,
      pagina: 1,
      recorte: { desde: '', hasta: '' },
    })!;
    expect(r.campo.limpiar_valor).toBeUndefined();
  });

  test('prueba del diálogo: la sugerencia aplicada a lo que se leería lo acorta (línea completa)', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '4:1', texto: 'uno' },
        { id: '4:2', texto: 'dos,' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    const s = r.sugerenciaRecorte!;
    const p = aplicarRecorte(compilarRecorte(s.desde, s.hasta)!, r.valorPreview);
    expect(p.casa).toBe(true);
    expect(p.valor).toBe('uno dos');
    expect(p.valor.length).toBeLessThan(r.valorPreview.length);
  });

  test('prueba del diálogo: con «resto de línea» la coma de cierre también acorta', () => {
    const r = propuestaCampoDesdeSeleccion({
      lineas: LINEAS,
      palabras: [
        { id: '6:1', texto: 'uno' },
        { id: '6:2', texto: 'dos,' },
      ],
      dims: DIMS,
      pagina: 1,
    })!;
    const s = r.sugerenciaRecorte!;
    expect(r.valorPreview).toBe('uno dos,');
    const p = aplicarRecorte(compilarRecorte(s.desde, s.hasta)!, r.valorPreview);
    expect(p.valor).toBe('uno dos');
  });
});

describe('lecturaConRecorte — prueba del botón «Correr OCR»', () => {
  test('resto de línea: base = lo que sigue al ancla y el «hasta» cierra el valor', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS,
      anclaTexto: 'RÓTULO: SRA.',
      modo: 'resto_linea',
      desde: '',
      hasta: ',',
    });
    expect(r.encontrada).toBe(true);
    expect(r.lineaIdx).toBe(7);
    expect(r.base).toBe('uno dos,');
    expect(r.valor).toBe('uno dos');
    expect(r.casa).toBe(true);
    expect(r.sinEfecto).toBe(false);
  });

  test('línea completa: el «desde» se come el rótulo impreso', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS,
      anclaTexto: 'uno dos',
      modo: 'linea_ancla',
      desde: 'RÓTULO.',
      hasta: ',',
    });
    expect(r.lineaIdx).toBe(4);
    expect(r.base).toBe('RÓTULO. uno dos,');
    expect(r.valor).toBe('uno dos');
  });

  test('resto de línea: con el ancla repetida manda la ÚLTIMA ocurrencia', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS_EXTRA,
      anclaTexto: 'RÓTULO:',
      modo: 'resto_linea',
      desde: '',
      hasta: '',
    });
    expect(r.lineaIdx).toBe(0);
    expect(r.base).toBe('dos');
  });

  test('sin delimitadores: el valor es la lectura entera y casa=false (crudo)', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS_EXTRA,
      anclaTexto: 'OTRA:',
      modo: 'resto_linea',
      desde: '',
      hasta: '',
    });
    expect(r.base).toBe('cosa');
    expect(r.valor).toBe('cosa');
    expect(r.casa).toBe(false);
    expect(r.sinEfecto).toBe(false);
  });

  test('el ancla se busca sin distinguir mayúsculas', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS,
      anclaTexto: 'rótulo: sra.',
      modo: 'resto_linea',
      desde: '',
      hasta: ',',
    });
    expect(r.encontrada).toBe(true);
    expect(r.lineaIdx).toBe(7);
    expect(r.valor).toBe('uno dos');
  });

  test('rótulo repetido en dos renglones: manda el marcado cuando hay geometría', () => {
    const sin = lecturaConRecorte({
      lineas: LINEAS_EXTRA,
      anclaTexto: 'RÓTULO:',
      modo: 'resto_linea',
      desde: '',
      hasta: '',
    });
    expect(sin.lineaIdx).toBe(0);
    const con = lecturaConRecorte({
      lineas: LINEAS_EXTRA,
      dims: DIMS,
      anclaRect: { x: 0.1, y: 1200 / 1600, w: 0.08, h: 18 / 1600 },
      anclaTexto: 'RÓTULO:',
      modo: 'resto_linea',
      desde: '',
      hasta: ',',
    });
    expect(con.lineaIdx).toBe(2);
    expect(con.base).toBe('tres,');
    expect(con.valor).toBe('tres');
  });

  test('ancla ausente en la capa: encontrada=false (el campo no resolvería)', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS_EXTRA,
      anclaTexto: 'RÓTULO. uno',
      modo: 'resto_linea',
      desde: '',
      hasta: ',',
    });
    expect(r).toEqual({
      encontrada: false,
      lineaIdx: null,
      base: '',
      valor: '',
      casa: false,
      sinEfecto: false,
      invalida: false,
    });
  });

  test('recorte que no casa en la línea leída: devuelve el CRUDO y lo avisa', () => {
    const r = lecturaConRecorte({
      lineas: LINEAS_EXTRA,
      anclaTexto: 'OTRA:',
      modo: 'resto_linea',
      desde: 'RÓTULO.',
      hasta: ',',
    });
    expect(r.base).toBe('cosa');
    expect(r.valor).toBe('cosa');
    expect(r.casa).toBe(false);
    expect(r.invalida).toBe(false);
  });
});
