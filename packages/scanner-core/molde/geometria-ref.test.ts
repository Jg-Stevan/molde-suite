// `geometriaRef`: la capa numérica que Studio derivó de su hoja de referencia y que
// viaja DENTRO del contrato para que el arnés vote en el teléfono (plan
// `stoic-lake-swan`, Fase 1). Se filtra por lectura: un bloque ilegible no invalida el
// molde, simplemente no vota — así un exporte viejo o roto equivale a «no hay
// referencia», que es el comportamiento histórico medido (votosRef 0 en Tamiz).

import { test, expect, describe } from 'bun:test';
import type { VotoReferencia } from './universal-engine';
import {
  GEOMETRIA_REF_VOTOS_MAX,
  votosRefPorPaginaDe,
  type MoldeUniversal,
} from './universal-types';

function moldeCon(geometriaRef: unknown): MoldeUniversal {
  return {
    tipo: 'universal',
    version: '3.4.0',
    nombre: 'Recibo de prueba',
    campos: [],
    geometriaRef,
  } as unknown as MoldeUniversal;
}

describe('votosRefPorPaginaDe — la referencia llega al motor', () => {
  test('molde sin la clave → undefined: idéntico a hoy', () => {
    expect(votosRefPorPaginaDe({} as MoldeUniversal)).toBeUndefined();
    expect(votosRefPorPaginaDe(moldeCon(undefined))).toBeUndefined();
  });

  test('bloque válido de la página 1 → votos indexados por página (0-based)', () => {
    const ref = votosRefPorPaginaDe(
      moldeCon([{ pagina: 1, votos: [{ texto: 'Forma de pago', x: 0.2, y: 0.86, senalada: true }] }]),
    );
    expect(ref).toBeDefined();
    expect(ref?.[0]).toEqual([{ texto: 'Forma de pago', x: 0.2, y: 0.86, senalada: true }]);
  });

  test('huecos: solo la página 3 deja las dos primeras SIN votos (no desalineadas)', () => {
    const ref = votosRefPorPaginaDe(
      moldeCon([{ pagina: 3, votos: [{ texto: 'Total', x: 0.5, y: 0.9 }] }]),
    );
    expect(ref?.length).toBe(3);
    expect(ref?.[0]).toBeUndefined();
    expect(ref?.[1]).toBeUndefined();
    expect(ref?.[2]?.[0]?.texto).toBe('Total');
  });

  test('dos bloques de la misma página se unen (Studio puede traerla duplicada)', () => {
    const ref = votosRefPorPaginaDe(
      moldeCon([
        { pagina: 1, votos: [{ texto: 'Recibí de', x: 0.1, y: 0.8 }] },
        { pagina: 1, votos: [{ texto: 'C.C.', x: 0.3, y: 0.82 }] },
      ]),
    );
    expect(ref?.[0]?.map((v) => v.texto)).toEqual(['Recibí de', 'C.C.']);
  });

  test('basura estructural se ignora y el molde sigue siendo válido (undefined, no error)', () => {
    const basura = moldeCon([
      { pagina: 1, votos: [
        { texto: '  ', x: 0.1, y: 0.1 },          // sin rótulo
        { texto: 'FECHA', x: 1.4, y: 0.1 },       // fuera de la hoja
        { texto: 'NIT', x: Number.NaN, y: 0.2 },  // no numérico
        { texto: 'Total', x: 0.5, y: '0,9' },     // tipo equivocado
      ] },
      { pagina: 0, votos: [{ texto: 'debajo de la hoja', x: 0.5, y: 0.5 }] },
      { pagina: 'dos', votos: 'no es arreglo' },
    ]);
    expect(votosRefPorPaginaDe(basura)).toBeUndefined();
  });

  test('lo utilizable sobrevive aunque lo demás sea basura', () => {
    const ref = votosRefPorPaginaDe(
      moldeCon([{ pagina: 1, votos: [
        { texto: 'BARATO', x: 2, y: 0 },
        { texto: 'Forma de pago', x: 0.22, y: 0.86 },
      ] }]),
    );
    expect(ref?.[0]).toEqual([{ texto: 'Forma de pago', x: 0.22, y: 0.86 }]);
  });

  test('tope por página: un bloque desbocado se recorta, no revienta el arnés', () => {
    const muchos = Array.from({ length: GEOMETRIA_REF_VOTOS_MAX + 50 }, (_, i) => ({
      texto: `ROTULO${i}`,
      x: 0.1,
      y: 0.5,
    }));
    const ref = votosRefPorPaginaDe(moldeCon([{ pagina: 1, votos: muchos }]));
    expect(ref?.[0]?.length).toBe(GEOMETRIA_REF_VOTOS_MAX);
  });

  test('arreglo vacío y clave ausente son lo mismo: cero votos', () => {
    expect(votosRefPorPaginaDe(moldeCon([]))).toBeUndefined();
    expect(votosRefPorPaginaDe(moldeCon([{ pagina: 1, votos: [] }]))).toBeUndefined();
  });

  test('la forma del contrato ES la forma que consume el motor (seam Studio→arnés)', () => {
    const ref = votosRefPorPaginaDe(
      moldeCon([{ pagina: 1, votos: [{ texto: 'Forma de pago', x: 0.22, y: 0.86, senalada: true }] }]),
    );
    // Asignación TYPE-ONLY: si el motor cambia su voto, esto deja de compilar.
    const votos: VotoReferencia[] = ref?.[0] ?? [];
    expect(votos).toEqual([{ texto: 'Forma de pago', x: 0.22, y: 0.86, senalada: true }]);
  });
});
