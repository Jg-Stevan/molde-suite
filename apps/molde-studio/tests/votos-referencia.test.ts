/// <reference types="bun-types" />
// El empaquetado de votos de Studio, que hasta hoy no tenía NI UN test.
//
// Qué fija: los votos que Studio escribe en `paginasRef[].votosRef` son los
// RÓTULOS DECLARADOS del molde, colocados donde el OCR de la hoja de referencia los
// encontró. Nada de lo que el papel lleva escrito (nombres, importes, fechas) puede
// acabar ahí: es memoria de documento conduciendo la geometría de todos los papeles
// del formato (regla 6 del criterio de AGENTS.md; orden del dueño 2026-12-03).
//
// Ejecutar desde apps/molde-studio: bun test tests/votos-referencia.test.ts

import { describe, expect, mock, test } from 'bun:test';
import { votosDesdeSidecar } from '@/lib/molde/votos-referencia';
import type { CampoUniversal, MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';
import type { LineaOcr, PalabraOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

const W = 1200;
const H = 1600;

function linea(texto: string, x0: number, y: number): LineaOcr {
  const pals = texto.split(' ');
  const palabras: PalabraOcr[] = pals.map((t, i) => ({
    texto: t,
    conf: 0.95,
    bbox: [x0 + i * 90, y - 13, x0 + (i + 1) * 90, y + 13],
  }));
  return { texto, bbox: [x0, y - 13, x0 + pals.length * 90, y + 13], palabras };
}

// La hoja de referencia REAL de Studio: el recibo impreso ya con sus datos.
const sidecar = {
  dims: { w: W, h: H },
  lineas: [
    linea('RECIBO DE PAGO', 480, 60),
    linea('Numero de recibo', 640, 140),
    linea('R-0001', 1000, 140),
    linea('Recibi de', 120, 300),
    linea('Doña Fulana De Tal', 330, 300),
    linea('La suma de', 120, 520),
    linea('4.321,00 euros', 330, 520),
    linea('Forma de pago', 120, 1180),
    linea('Giro bancario', 450, 1180),
  ],
};

const moldeCon = (rotulos: string[]): MoldeUniversal =>
  ({
    tipo: 'universal',
    version: '3.4.0',
    nombre: 'recibo',
    campos: rotulos.map(
      (t) => ({ id: t, etiqueta: t, pagina: 1, ancla: { texto: t } }) as CampoUniversal,
    ),
    paginasRef: [{ pagina: 1, imagen: '/api/upload/abc12345.png' }],
  }) as unknown as MoldeUniversal;

describe('votosDesdeSidecar: Studio empaqueta anclas, no el contenido del papel', () => {
  const votos = votosDesdeSidecar(
    moldeCon(['RECIBO DE PAGO', 'Numero de recibo', 'Recibi de', 'La suma de', 'Forma de pago']),
    1,
    sidecar,
  );

  test('cada voto es un rótulo declarado por el molde', () => {
    expect(votos.length).toBeGreaterThan(0);
    for (const v of votos) expect(v.texto).not.toMatch(/R-0001|Doña|Fulana|4\.321|Giro|bancario/);
  });

  test('el dato variable del papel queda fuera', () => {
    expect(votos.map((v) => v.texto)).toEqual([
      'RECIBO DE PAGO',
      'Numero de recibo',
      'Recibi de',
      'La suma de',
      'Forma de pago',
    ]);
  });

  test('la posición sale del OCR de la referencia', () => {
    const firma = votos.find((v) => v.texto === 'La suma de');
    // «La suma de» son 3 palabras de 90 px desde x=120 ⇒ de 120 a 390.
    expect(firma!.x).toBeCloseTo((120 + 390) / 2 / W, 3);
    expect(firma!.y).toBeCloseTo(520 / H, 3);
  });

  test('todos los votos construidos son de peso fuerte', () => {
    for (const v of votos) expect(v.senalada).toBe(true);
  });

  test('una línea potada en el Editor se lleva su rótulo por delante', () => {
    const sinForma = votosDesdeSidecar(
      moldeCon(['RECIBO DE PAGO', 'Forma de pago']),
      1,
      { ...sidecar, excluidas: [7] },
    );
    expect(sinForma.map((v) => v.texto)).toEqual(['RECIBO DE PAGO']);
  });

  test('un molde sin rótulos declarados no empaqueta nada', () => {
    expect(votosDesdeSidecar(moldeCon([]), 1, sidecar)).toEqual([]);
  });

  test('dims inválidos (hoja sin medir) no producen votos', () => {
    expect(votosDesdeSidecar(moldeCon(['Forma de pago']), 1, { ...sidecar, dims: { w: 0, h: 0 } })).toEqual([]);
  });
});

describe('empaquetarVotosRef: lo que queda escrito dentro del JSON del molde', () => {
  test('sin sidecar resuelto la entrada se deja SIN `votosRef` (ausente ≠ vacío)', async () => {
    const { empaquetarVotosRef } = await import('@/lib/molde/votos-referencia');
    const m = moldeCon(['Forma de pago', 'RECIBO DE PAGO']);
    const sal = await empaquetarVotosRef(m);
    expect(sal.paginasRef?.[0]?.votosRef).toBeUndefined();
    const sinRef = { ...m, paginasRef: [] } as unknown as typeof m;
    expect(await empaquetarVotosRef(sinRef)).toBe(sinRef);
  });

  test('con sidecar, el paquete que viaja son los rótulos con su posición medida', async () => {
    mock.module('@/lib/ocr/ocr-persistencia', () => ({
      cargarOcr: async () => sidecar,
    }));
    const { empaquetarVotosRef } = await import('@/lib/molde/votos-referencia');
    const m = {
      ...moldeCon(['Forma de pago', 'RECIBO DE PAGO']),
      paginasRef: [{ pagina: 1, imagen: '/api/upload/abc12345.png', ocrRef: 'abc12345' }],
    } as unknown as MoldeUniversal;
    const sal = await empaquetarVotosRef(m);
    const paquete = sal.paginasRef?.[0]?.votosRef ?? [];
    expect(paquete.map((v) => v.texto).sort()).toEqual(['RECIBO DE PAGO', 'Forma de pago'].sort());
    for (const v of paquete) {
      expect(Object.keys(v).sort()).toEqual(['senalada', 'texto', 'x', 'y']);
      expect(v.senalada).toBe(true);
      expect(v.x).toBeGreaterThan(0);
      expect(v.x).toBeLessThan(1);
    }
    // El molde de entrada no se muta: lo que se guarda es una copia.
    expect(m.paginasRef?.[0]?.votosRef).toBeUndefined();
  });
});
