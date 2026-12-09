/// <reference types="bun-types" />
// Gate de lectura (plan 2026-12-07 §4): estructura del molde y dry-run. Lo que
// este test impide es que vuelva a pasar lo de la v2.4: dos firmas con el mismo
// ancla indistinguibles y campos obligatorios que «pasan» sin leer nada.

import { describe, expect, test } from 'bun:test';

import { estaExento, gateLectura, problemasEstructurales } from '@/lib/molde/gate-lectura';
import type {
  CampoUniversal,
  MoldeUniversal,
  RectNorm,
  ResultadoCampoUniversal,
} from '@/lib/molde/universal-types';

const r = (x: number, y: number, w: number, h: number): RectNorm => ({ x, y, w, h });

function firma(id: string, rect: RectNorm | undefined, nota?: string): CampoUniversal {
  return {
    id,
    etiqueta: id,
    pagina: 1,
    tipo: 'firma',
    estrategia: 'ancla_relativa',
    zona: r(0, 0, 0.4, 0.1),
    ancla: { texto: 'Firma', ...(rect ? { rect } : {}) },
    obligatorio: true,
    ...(nota ? { nota } : {}),
  } as CampoUniversal;
}

function texto(id: string, cambios: Partial<CampoUniversal> = {}): CampoUniversal {
  return {
    id,
    etiqueta: id,
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    zona: r(0, 0, 0.3, 0.04),
    ancla: { texto: 'Importe' },
    patron: '\\d+',
    obligatorio: true,
    ...cambios,
  } as CampoUniversal;
}

const molde = (...campos: CampoUniversal[]): MoldeUniversal =>
  ({ version: '2.5.0', tipo_documento: 'recibo', campos }) as unknown as MoldeUniversal;

const res = (id: string, estado: ResultadoCampoUniversal['estado'], extra: Partial<ResultadoCampoUniversal> = {}) =>
  ({
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    estado,
    valor: null,
    conf: 0.9,
    rect: null,
    banderas: [],
    ...extra,
  }) as ResultadoCampoUniversal;

describe('problemasEstructurales', () => {
  test('dos firmas con el mismo rótulo y cajas solapadas: bloqueante en ambas', () => {
    const b = problemasEstructurales(
      molde(firma('firma_emisor', r(0.27, 0.868, 0.045, 0.012)), firma('firma_pagador', r(0.27, 0.868, 0.045, 0.012))),
    ).filter((x) => x.motivo === 'ancla_compartida');
    expect(b.map((x) => x.campoId).sort()).toEqual(['firma_emisor', 'firma_pagador']);
    expect(b.every((x) => x.bloqueante)).toBe(true);
  });

  test('dos firmas con el mismo rótulo pero cajas disjuntas: no bloquea', () => {
    const b = problemasEstructurales(
      molde(firma('firma_emisor', r(0.27, 0.868, 0.045, 0.012)), firma('firma_pagador', r(0.682, 0.868, 0.045, 0.012))),
    );
    expect(b.some((x) => x.motivo === 'ancla_compartida')).toBe(false);
  });

  test('firma sin rect de ancla junto a otra: bloqueante (no se distinguen)', () => {
    const b = problemasEstructurales(
      molde(firma('firma_emisor', undefined), firma('firma_pagador', r(0.682, 0.868, 0.045, 0.012))),
    ).filter((x) => x.motivo === 'ancla_compartida');
    expect(b.length).toBe(2);
  });

  test('texto obligatorio sin ancla impresa: bloqueante', () => {
    const b = problemasEstructurales(
      molde(texto('importe', { ancla: { texto: '  ' } })),
    ).filter((x) => x.motivo === 'sin_ancla');
    expect(b).toHaveLength(1);
    expect(b[0].bloqueante).toBe(true);
  });

  test('texto obligatorio sin patrón ni limpiar_valor: aviso, no bloqueo', () => {
    const b = problemasEstructurales(
      molde(texto('concepto', { patron: undefined })),
    ).filter((x) => x.motivo === 'sin_contrato');
    expect(b).toHaveLength(1);
    expect(b[0].bloqueante).toBe(false);
  });

  test('zona_fija y campos no obligatorios no generan bloqueos', () => {
    expect(
      problemasEstructurales(
        molde(
          texto('numero', { estrategia: 'zona_fija', ancla: undefined }),
          texto('extra', { obligatorio: false, patron: undefined }),
        ),
      ),
    ).toEqual([]);
  });
});

describe('gateLectura', () => {
  test('obligatorio no leído: bloquea y muestra valor y banderas', () => {
    const b = gateLectura(molde(texto('importe')), [
      res('importe', 'no_encontrado', { banderas: ['ancla_no_encontrada', 'valor_cortado'] }),
    ]);
    expect(b).toHaveLength(1);
    expect(b[0].motivo).toBe('no_leido');
    expect(b[0].banderas).toEqual(['ancla_no_encontrada', 'valor_cortado']);
  });

  test('obligatorio con lectura dudosa: bloquea como revisión con el valor leído', () => {
    const b = gateLectura(molde(texto('importe')), [
      res('importe', 'requiere_revision', { valor: '250' }),
    ]);
    expect(b[0].motivo).toBe('revision');
    expect(b[0].valor).toBe('250');
  });

  test('la exención escrita en la nota se respeta', () => {
    const c = texto('importe', { nota: '[exento] este dato solo vive en el PDF' });
    expect(estaExento(c)).toBe(true);
    expect(gateLectura(molde(c), [res('importe', 'no_encontrado')])).toEqual([]);
  });

  test('«exento de IVA» en la nota NO es la palabra de exención', () => {
    const c = texto('importe', { nota: 'importe exento de IVA' });
    expect(estaExento(c)).toBe(false);
    expect(gateLectura(molde(c), [res('importe', 'no_encontrado')])).toHaveLength(1);
  });

  test('no obligatorio y campos ok no bloquean', () => {
    expect(
      gateLectura(molde(texto('importe', { obligatorio: false }), texto('fecha')), [
        res('importe', 'no_encontrado'),
        res('fecha', 'ok', { valor: '05/02/2026' }),
      ]),
    ).toEqual([]);
  });

  test('una firma obligatoria sin tinta en la referencia bloquea', () => {
    const b = gateLectura(molde(firma('firma_emisor', r(0.27, 0.868, 0.045, 0.012))), [
      res('firma_emisor', 'firma_pendiente', { tipo: 'firma' }),
    ]);
    expect(b).toHaveLength(1);
  });
});
