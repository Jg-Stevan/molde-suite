/// <reference types="bun-types" />
// Ronda #34 (Studio): la tarjeta ROJA de una firma que no se identificó tiene que
// ENSEÑAR el recorte con el filtro B/W y las dos cifras del recuadro completo.
// Petición literal del dueño: «dejemos que se muestre en rojo cuando no se identifica
// una firma pero que muestre el recorte con el filtro para validar y ver que no hay
// firma donde está recortando».
//
// Qué fija:
//   1. `recorteVisible`: ausente + firma con crop SÍ se enseña; ausente sin crop no se
//      inventa; los demás veredictos conservan la regla histórica.
//   2. `filasMedicionBruta`: solo firmas, solo cuando el motor emitió las claves, y el
//      delta se calcula contra `ratio` (la cifra que manda el veredicto).
//   3. `pct`: `—` ante null/NaN — jamás un número inventado (G-3/N-9).
//   4. La tarjeta FALTA FIRMA lleva la cifra del fondo en el subtítulo.
//
// Ejecutar desde apps/molde-studio:
//   bun test tests/medicion-rect-tarjeta.test.ts

import { describe, expect, test } from 'bun:test';

import {
  detalleObligatorio,
  filasMedicionBruta,
  pct,
  recorteVisible,
} from '@/components/studio/verificacion-veredictos';
import type { CampoUniversal, ResultadoCampoUniversal } from '@/lib/molde/universal-types';

function campo(parcial: Partial<ResultadoCampoUniversal> & { id: string }): ResultadoCampoUniversal {
  return {
    etiqueta: parcial.id,
    pagina: 1,
    tipo: 'firma',
    valor: null,
    estado: 'ok',
    conf: 0.9,
    rect: { x: 0.5, y: 0.8, w: 0.3, h: 0.08 },
    banderas: [],
    crop: 'data:image/jpeg;base64,AAAA',
    ...parcial,
  } as ResultadoCampoUniversal;
}

const defFirma = {
  id: 'firma',
  etiqueta: 'Firma del acreedor',
  tipo: 'firma',
  obligatorio: true,
  umbral: 0.02,
} as unknown as CampoUniversal;

describe('recorteVisible — rojo con prueba, no rojo a ciegas', () => {
  test('firma FALTA (firma_pendiente) con crop: se enseña el recorte', () => {
    expect(recorteVisible(campo({ id: 'f', estado: 'firma_pendiente', valor: false }))).toBe(true);
  });

  test('firma no_encontrada con crop: también (es el caso «no hay nada donde recorto»)', () => {
    expect(recorteVisible(campo({ id: 'f', estado: 'no_encontrado' }))).toBe(true);
  });

  test('sin crop no se inventa un recorte', () => {
    expect(recorteVisible(campo({ id: 'f', estado: 'firma_pendiente', crop: null }))).toBe(false);
  });

  test('los veredictos que ya se enseñan no cambian de comportamiento', () => {
    expect(recorteVisible(campo({ id: 'f', estado: 'ok' }))).toBe(true);
    expect(recorteVisible(campo({ id: 'f', estado: 'requiere_revision' }))).toBe(true);
    expect(recorteVisible(campo({ id: 'f', estado: 'ok', crop: null }))).toBe(false);
    // Un campo de texto ausente NO estrena ventana: su evidencia es el par Clave:Valor.
    expect(recorteVisible(campo({ id: 'f', tipo: 'texto', estado: 'no_encontrado' }))).toBe(false);
  });

  test('sin resultado, nada', () => {
    expect(recorteVisible(null)).toBe(false);
    expect(recorteVisible(undefined)).toBe(false);
  });
});

describe('filasMedicionBruta — las dos cifras, cuando el motor las midió', () => {
  test('firma con ambas claves: dos filas, en orden, con delta contra la que manda', () => {
    const filas = filasMedicionBruta(
      campo({ id: 'f', estado: 'firma_pendiente', ratio: 0.001, ratio_rect: 0.0811, negro_rect: 0.043 }),
    );
    expect(filas.length).toBe(2);
    expect(filas[0].etiqueta).toBe('Caja completa');
    expect(filas[0].valor).toBe('8.1%');
    expect(filas[0].nota).toContain('delta +8.0%');
    expect(filas[1].etiqueta).toBe('Negro crudo');
    expect(filas[1].valor).toBe('4.3%');
  });

  test('delta NEGATIVO a la vista: caja trazada + caja completa = dilución, no 0.0%', () => {
    // Medido en las fotos reales del 2026-12-02 (recibo -03, Firma izquierda):
    // ratio 0.0811 / ratio_rect 0.0603. El Math.max(0, …) de la primera versión pintaba
    // «delta 0.0%» y borraba la única señal de que ahí hay tinta de verdad.
    const filas = filasMedicionBruta(
      campo({ id: 'f', estado: 'requiere_revision', ratio: 0.0811, ratio_rect: 0.0603 }),
    );
    expect(filas[0].nota).toContain('delta −2.1%');
  });

  test('ratio null: el delta se niega, no se resta contra cero', () => {
    const filas = filasMedicionBruta(campo({ id: 'f', ratio: null, ratio_rect: 0.05 }));
    expect(filas[0].nota).toContain('delta —');
  });

  test('corrida anterior a la ronda (claves ausentes): la tarjeta dice nada, no cero', () => {
    expect(filasMedicionBruta(campo({ id: 'f' }))).toEqual([]);
    expect(filasMedicionBruta(null)).toEqual([]);
  });

  test('solo firmas: un texto o una casilla no tienen caja de rótulo que descontar', () => {
    expect(filasMedicionBruta(campo({ id: 'f', tipo: 'texto', ratio_rect: 0.2, negro_rect: 0.2 }))).toEqual([]);
    expect(filasMedicionBruta(campo({ id: 'f', tipo: 'checkbox', ratio_rect: 0.2, negro_rect: 0.2 }))).toEqual([]);
  });
});

describe('pct — porcentaje legible o nada, jamás NaN', () => {
  test('cortes y ausencias', () => {
    expect(pct(0)).toBe('0.0%');
    expect(pct(0.0811)).toBe('8.1%');
    expect(pct(null)).toBe('—');
    expect(pct(undefined)).toBe('—');
    expect(pct(NaN)).toBe('—');
  });
});

describe('FALTA FIRMA con la cifra del fondo impresa', () => {
  const def = defFirma;

  test('el subtítulo lleva caja completa y negro crudo', () => {
    const d = detalleObligatorio({
      def,
      res: campo({
        id: 'firma',
        estado: 'firma_pendiente',
        valor: false,
        ratio: 0.001,
        ratio_rect: 0.0811,
        negro_rect: 0.043,
      }),
    });
    expect(d.badge).toBe('FALTA FIRMA');
    expect(d.sub).toBe('Obligatorio · Sin trazo de firma · caja 8.1% · negro 4.3%');
  });

  test('corrida vieja sin las claves: el subtítulo queda como estaba (sin ceros falsos)', () => {
    const d = detalleObligatorio({ def, res: campo({ id: 'firma', estado: 'firma_pendiente', valor: false }) });
    expect(d.sub).toBe('Obligatorio · Sin trazo de firma');
  });
});
