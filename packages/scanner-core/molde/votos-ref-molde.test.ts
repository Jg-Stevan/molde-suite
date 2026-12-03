/// <reference types="bun-types" />
// VOTOS DE REFERENCIA EMPAQUETADOS EN EL MOLDE (ronda #37 #75 + admisión 2026-12-03).
//
// La brecha que queda entre la verificación de Studio y la corrida de Tamiz no
// es el motor ni el lienzo: es `arnes.votosRef`. Studio los saca del sidecar
// `/api/ocr/<uuid>` de su hoja de referencia —ruta local, INALCANZABLE desde el
// teléfono— y Tamiz vota solo con las anclas declaradas (medido: 6 anclas y
// `votosRef: 0` frente a 46-48 votos en Studio). El arreglo es de DATOS: que el
// molde lleve los votos dentro.
//
// PERO NO CUALQUIER DATO. Medido 2026-12-03 sobre el molde real del recibo: 103
// votos empaquetados, de los cuales 84 eran contenido del papel (nombres, números
// de identidad, importes, IBAN) y los 43 `senalada` —peso fuerte— eran casi todos
// valor, no rótulo. El arnés se enderezaba con la memoria de UN recibo. Desde
// aquí, `votosRefDelMolde` solo admite cadenas declaradas como ancla
// (`vocabDeRotulos`): el JSON no decide qué vota.
//
// Ejecutar desde packages/scanner-core: bun test molde/votos-ref-molde.test.ts

import { describe, expect, test } from 'bun:test';
import { votosRefDelMolde } from './universal-engine';
import type { CampoUniversal, MoldeUniversal } from './universal-types';

/** Campo mínimo que DECLARA un rótulo impreso: eso es lo que autoriza a votar. */
const anclaDe = (texto: string, pagina = 1): CampoUniversal =>
  ({ id: `c_${texto}`, etiqueta: texto, pagina, ancla: { texto } }) as CampoUniversal;

const moldeCon = (
  paginasRef: MoldeUniversal['paginasRef'],
  rotulos: string[] = [],
): MoldeUniversal =>
  ({
    tipo: 'universal',
    version: '3.4.0',
    nombre: 'x',
    campos: rotulos.map((t) => anclaDe(t)),
    paginasRef,
  }) as MoldeUniversal;

describe('votosRefDelMolde: el molde puede viajar con sus votos', () => {
  test('sin paginasRef, o sin votos empaquetados, devuelve null (no [] )', () => {
    expect(votosRefDelMolde(moldeCon(undefined), 1)).toBeNull();
    expect(votosRefDelMolde(moldeCon([{ pagina: 1, imagen: '/api/upload/a.png' }]), 1)).toBeNull();
    expect(
      votosRefDelMolde(moldeCon([{ pagina: 1, imagen: 'a', votosRef: [] }]), 1),
    ).toBeNull();
  });

  test('toma la entrada de la PÁGINA pedida, no la primera', () => {
    const m = moldeCon(
      [
        { pagina: 1, imagen: 'a', votosRef: [{ texto: 'Recibo', x: 0.1, y: 0.2 }] },
        { pagina: 2, imagen: 'b', votosRef: [{ texto: 'Pagina', x: 0.3, y: 0.4 }] },
      ],
      // El vocabulario es POR PÁGINA: un rótulo declarado en la 1 no autoriza la 2.
      [],
    );
    expect(votosRefDelMolde(m, 1)).toBeNull();
    const conPaginas = {
      ...m,
      campos: [anclaDe('Recibo', 1), anclaDe('Pagina', 2)],
    } as MoldeUniversal;
    expect(votosRefDelMolde(conPaginas, 2)).toEqual([{ texto: 'Pagina', x: 0.3, y: 0.4 }]);
    expect(votosRefDelMolde(conPaginas, 3)).toBeNull();
  });

  test('el peso doble de la palabra señalada sobrevive; la no señalada no lo inventa', () => {
    const v = votosRefDelMolde(
      moldeCon(
        [
          {
            pagina: 1,
            imagen: 'a',
            votosRef: [
              { texto: 'Firma', x: 0.29, y: 0.85, senalada: true },
              { texto: 'Recibo', x: 0.6, y: 0.1 },
            ],
          },
        ],
        ['Firma', 'Recibo'],
      ),
      1,
    );
    expect(v?.[0]).toEqual({ texto: 'Firma', x: 0.29, y: 0.85, senalada: true });
    expect(v?.[1]).toEqual({ texto: 'Recibo', x: 0.6, y: 0.1 });
    expect('senalada' in (v?.[1] ?? {})).toBe(false);
  });

  test('basura fuera de 0-1, sin texto o con centro NaN se DESCARTA (no se proyecta con ella)', () => {
    const basura = [
      { texto: 'Voto', x: 0.5, y: 0.5 },
      { texto: '', x: 0.1, y: 0.1 },
      { texto: 'fuera', x: 1.4, y: 0.2 },
      { texto: 'negativo', x: 0.2, y: -0.3 },
      { texto: 'nan', x: Number.NaN, y: 0.2 },
    ];
    const v = votosRefDelMolde(
      moldeCon(
        [{ pagina: 1, imagen: 'a', votosRef: basura } as unknown as NonNullable<MoldeUniversal['paginasRef']>[number]],
        ['Voto', 'fuera', 'negativo', 'nan'],
      ),
      1,
    );
    expect(v).toEqual([{ texto: 'Voto', x: 0.5, y: 0.5 }]);
  });

  test('si TODOS los votos son basura, el resultado es null (el arnés queda como siempre)', () => {
    expect(
      votosRefDelMolde(
        moldeCon([{ pagina: 1, imagen: 'a', votosRef: [{ texto: 'x', x: 9, y: 9 }] }], ['x']),
        1,
      ),
    ).toBeNull();
  });
});

describe('admisión: solo votan las anclas declaradas (regla 6, cero memoria)', () => {
  const votados = (v: { texto: string }[] | null) => (v ?? []).map((x) => x.texto);

  test('un voto cuyo texto no está declarado como rótulo NO entra', () => {
    const m = moldeCon(
      [{ pagina: 1, imagen: 'a', votosRef: [{ texto: 'Forma de pago', x: 0.13, y: 0.76 }] }],
      ['Forma de pago'],
    );
    expect(votosRefDelMolde(m, 1)).toHaveLength(1);
  });

  test('el paquete de un papel relleno queda reducido a sus rótulos', () => {
    // Así llega hoy un molde autorado sobre la hoja ya impresa con datos: los 4
    // primeros son rótulos del formato; el resto es contenido de UN documento.
    const paquete = [
      { texto: 'RECIBO DE PAGO', x: 0.5, y: 0.04 },
      { texto: 'Forma de pago', x: 0.13, y: 0.76 },
      { texto: 'Fecha de pago', x: 0.13, y: 0.79 },
      { texto: 'Firma', x: 0.29, y: 0.87 },
      { texto: 'Doña Fulana De Tal', x: 0.31, y: 0.34 },
      { texto: '1.250,00', x: 0.44, y: 0.36 },
      { texto: 'ES91', x: 0.5, y: 0.8 },
      { texto: 'febrero', x: 0.7, y: 0.13 },
    ];
    const m = moldeCon([{ pagina: 1, imagen: 'a', votosRef: paquete }], [
      'RECIBO DE PAGO',
      'Forma de pago',
      'Fecha de pago',
      'Firma',
    ]);
    expect(votados(votosRefDelMolde(m, 1))).toEqual([
      'RECIBO DE PAGO',
      'Forma de pago',
      'Fecha de pago',
      'Firma',
    ]);
  });

  test('la admisión normaliza igual que el vocabulario: mayúsculas, acentos y puntuación', () => {
    const m = moldeCon(
      [{ pagina: 1, imagen: 'a', votosRef: [{ texto: 'FORMA DE PAGO', x: 0.1, y: 0.2 }] }],
      ['Forma de pago'],
    );
    expect(votosRefDelMolde(m, 1)).toEqual([{ texto: 'FORMA DE PAGO', x: 0.1, y: 0.2 }]);
  });

  test('un molde que declara el dato como ancla sigue votándolo: la frontera es la autoría', () => {
    // No es un bug, es el límite honesto del diseño: `vocabDeRotulos` es lo que el
    // autor declaró. Autorar un valor como rótulo es responsabilidad de Studio.
    const m = moldeCon(
      [{ pagina: 1, imagen: 'a', votosRef: [{ texto: 'Doña Fulana De Tal', x: 0.31, y: 0.34 }] }],
      ['Doña Fulana De Tal'],
    );
    expect(votosRefDelMolde(m, 1)).toHaveLength(1);
  });
});
