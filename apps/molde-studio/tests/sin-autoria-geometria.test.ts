/// <reference types="bun-types" />
// El exporte de Studio lleva geometría, no papel. `paginasRef` guarda punteros locales
// (`/api/upload/…`, `idb:…`, el sidecar `/api/ocr/…`) que jamás deben salir de la máquina,
// pero SU capa derivada (`votosRef`: rótulos de la plantilla con centro normalizado) es
// justo lo que el arnés de Tamiz necesita para no extrapolar. Plan `stoic-lake-swan` F1.
// Ejecutar desde apps/molde-studio:  bun test tests/sin-autoria-geometria.test.ts

import { describe, expect, test } from 'bun:test';

import { votosRefPorPaginaDe, type MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';

import { sinAutoria, type MoldeDeAutoria } from '@/lib/molde/autoría';

const BASE = {
  tipo: 'universal' as const,
  version: '3.4.0',
  nombre: 'Recibo de pago',
  campos: [],
};

const CON_VOTOS: MoldeDeAutoria = {
  ...BASE,
  paginasRef: [
    {
      pagina: 1,
      imagen: '/api/upload/11111111-2222-3333-4444-555555555555.png',
      imagenHash: 'a'.repeat(64),
      ocrRef: '/api/ocr/11111111-2222-3333-4444-555555555555',
      votosRef: [
        { texto: 'Recibí de', x: 0.13, y: 0.8 },
        { texto: 'Forma de pago', x: 0.22, y: 0.86, senalada: true },
      ],
    },
    { pagina: 2, imagen: 'idb:9999/hoja-2.png', ocrRef: '/api/ocr/9999' },
  ],
};

describe('sinAutoria: viaja la geometría derivada, no los punteros', () => {
  test('proyecta `paginasRef[].votosRef` a `geometriaRef` por página', () => {
    const r = sinAutoria(CON_VOTOS) as MoldeUniversal & { geometriaRef?: unknown };
    expect(r.geometriaRef).toEqual([
      { pagina: 1, votos: [{ texto: 'Recibí de', x: 0.13, y: 0.8 }, { texto: 'Forma de pago', x: 0.22, y: 0.86, senalada: true }] },
    ]);
  });

  test('cero punteros locales en el exporte: ni rutas de subida, ni sidecars, ni hashes', () => {
    const json = JSON.stringify(sinAutoria(CON_VOTOS));
    expect(json).not.toContain('/api/upload');
    expect(json).not.toContain('/api/ocr');
    expect(json).not.toContain('idb:');
    expect(json).not.toContain('imagenHash');
    expect(json).not.toContain('paginasRef');
    expect(json).not.toContain('votosRef');
  });

  test('molde recién creado (sin votos derivados) → solo se quita la autoría', () => {
    const r = sinAutoria({ ...BASE, paginasRef: [{ pagina: 1, imagen: '/api/upload/x.png' }] } as MoldeDeAutoria);
    expect('paginasRef' in r).toBe(false);
    expect(r.geometriaRef).toBeUndefined();
  });

  test('el exporte es determinista: mismo contenido, mismos bytes (el checksum lo exige)', () => {
    expect(JSON.stringify(sinAutoria(CON_VOTOS))).toBe(JSON.stringify(sinAutoria(CON_VOTOS)));
  });

  test('lo que sale de Studio es lo que el arnés puede leer en el teléfono', () => {
    const viajero = sinAutoria(CON_VOTOS);
    const ref = votosRefPorPaginaDe(viajero);
    expect(ref?.[0]?.length).toBe(2);
    expect(ref?.[1]).toBeUndefined();
  });
});
