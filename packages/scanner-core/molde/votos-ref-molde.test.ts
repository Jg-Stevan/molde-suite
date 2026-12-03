/// <reference types="bun-types" />
// VOTOS DE REFERENCIA EMPAQUETADOS EN EL MOLDE (ronda #37, #75).
//
// La brecha que queda entre la verificación de Studio y la corrida de Tamiz no
// es el motor ni el lienzo: es `arnes.votosRef`. Studio los saca del sidecar
// `/api/ocr/<uuid>` de su hoja de referencia —ruta local, INALCANZABLE desde el
// teléfono— y Tamiz vota solo con las anclas declaradas (medido: 6 anclas y
// `votosRef: 0` frente a 46-48 votos en Studio). El arreglo es de DATOS: que el
// molde lleve las palabras dentro.
//
// Este archivo fija el contrato de lectura de esos datos: qué se acepta, qué se
// descarta y qué pasa cuando no hay nada empaquetado (comportamiento histórico,
// idéntico). La prueba de que el arnés LOS USA se mide en la app real.
//
// Ejecutar desde packages/scanner-core: bun test molde/votos-ref-molde.test.ts

import { describe, expect, test } from 'bun:test';
import { votosRefDelMolde } from './universal-engine';
import type { MoldeUniversal } from './universal-types';

const moldeCon = (
  paginasRef: MoldeUniversal['paginasRef'],
): MoldeUniversal => ({ tipo: 'universal', version: '3.4.0', nombre: 'x', campos: [], paginasRef }) as MoldeUniversal;

describe('votosRefDelMolde: el molde puede viajar con sus votos', () => {
  test('sin paginasRef, o sin votos empaquetados, devuelve null (no [] )', () => {
    expect(votosRefDelMolde(moldeCon(undefined), 1)).toBeNull();
    expect(votosRefDelMolde(moldeCon([{ pagina: 1, imagen: '/api/upload/a.png' }]), 1)).toBeNull();
    expect(
      votosRefDelMolde(moldeCon([{ pagina: 1, imagen: 'a', votosRef: [] }]), 1),
    ).toBeNull();
  });

  test('toma la entrada de la PÁGINA pedida, no la primera', () => {
    const m = moldeCon([
      { pagina: 1, imagen: 'a', votosRef: [{ texto: 'Recibo', x: 0.1, y: 0.2 }] },
      { pagina: 2, imagen: 'b', votosRef: [{ texto: 'Pagina', x: 0.3, y: 0.4 }] },
    ]);
    expect(votosRefDelMolde(m, 2)).toEqual([{ texto: 'Pagina', x: 0.3, y: 0.4 }]);
    expect(votosRefDelMolde(m, 3)).toBeNull();
  });

  test('el peso doble de la palabra señalada sobrevive; la no señalada no lo inventa', () => {
    const v = votosRefDelMolde(
      moldeCon([
        {
          pagina: 1,
          imagen: 'a',
          votosRef: [
            { texto: 'Firma', x: 0.29, y: 0.85, senalada: true },
            { texto: 'Recibo', x: 0.6, y: 0.1 },
          ],
        },
      ]),
      1,
    );
    expect(v?.[0]).toEqual({ texto: 'Firma', x: 0.29, y: 0.85, senalada: true });
    expect(v?.[1]).toEqual({ texto: 'Recibo', x: 0.6, y: 0.1 });
    expect('senalada' in (v?.[1] ?? {})).toBe(false);
  });

  test('basura fuera de 0-1, sin texto o con centro NaN se DESCARTA (no se proyecta con ella)', () => {
    const basura = [
      { texto: 'ok', x: 0.5, y: 0.5 },
      { texto: '', x: 0.1, y: 0.1 },
      { texto: 'fuera', x: 1.4, y: 0.2 },
      { texto: 'negativo', x: 0.2, y: -0.3 },
      { texto: 'nan', x: Number.NaN, y: 0.2 },
    ];
    const v = votosRefDelMolde(
      moldeCon([{ pagina: 1, imagen: 'a', votosRef: basura } as unknown as NonNullable<MoldeUniversal['paginasRef']>[number]]),
      1,
    );
    expect(v).toEqual([{ texto: 'ok', x: 0.5, y: 0.5 }]);
  });

  test('si TODOS los votos son basura, el resultado es null (el arnés queda como siempre)', () => {
    expect(
      votosRefDelMolde(
        moldeCon([{ pagina: 1, imagen: 'a', votosRef: [{ texto: 'x', x: 9, y: 9 }] }]),
        1,
      ),
    ).toBeNull();
  });
});
