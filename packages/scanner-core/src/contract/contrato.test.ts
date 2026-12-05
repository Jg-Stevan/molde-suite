// Tests golden del contrato del molde (Fase 2b) — fixtures REALES del repo
// (moldes-finales/). Verifican: el validador estructural acepta los moldes
// vivos (retrocompatibilidad v1.x y v3.x), las guardas de contrato son
// aditivas y el sobre con checksum hace round-trip y detecta alteraciones.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLAVES_TOP_LEVEL, erroresContrato, esMoldeUniversal, MOLDE_UNIVERSAL_VERSION } from './contrato';
import { crearSobreMolde, esSobreConMolde, verificarSobreMolde, type SobreMolde } from './sobre';
import { sospechaDeDatoVariable, vocabDeRotulos } from '../../molde/universal-engine';
import type { MoldeUniversal } from '../../molde/universal-types';

function fixture(nombre: string): unknown {
  return JSON.parse(readFileSync(join(import.meta.dir, '__fixtures__', nombre), 'utf8'));
}

describe('contrato del molde .json (golden fixtures)', () => {
  test('fixture real e14_acta (v4.0.0, saneado con scripts/recetas/sanear-molde.ts) pasa el validador y las guardas', () => {
    const molde = fixture('e14_acta.molde.json');
    expect(esMoldeUniversal(molde)).toBe(true);
    expect(erroresContrato(molde)).toEqual([]);
  });

  // El acta E26 entra al repo por la misma puerta que la E14: saneada por la receta, sin
  // anclar ninguna firma en el nombre del firmante. El gate de privacidad/rotularía vive en
  // `scripts/recetas/sanear-molde.test.ts` (es la receta la que declara su vocabulario).
  test('fixture e26_acta_parcial (v2.0.0, saneado) pasa el contrato y viaja en sobre', async () => {
    const molde = fixture('e26_acta_parcial.molde.json') as MoldeUniversal;
    expect(esMoldeUniversal(molde)).toBe(true);
    expect(erroresContrato(molde)).toEqual([]);
    const sobre = await crearSobreMolde(molde);
    expect((await verificarSobreMolde(sobre!)).ok).toBe(true);
  });

  test('fixture real comprobante_entrega (v1.3.x) pasa (retrocompatibilidad v1.x)', () => {
    const molde = fixture('comprobante_entrega.molde.json');
    expect(esMoldeUniversal(molde)).toBe(true);
    expect(erroresContrato(molde)).toEqual([]);
  });

  // El molde del comprobante ya no se dibuja a mano: lo produce
  // `scripts/nuevo-molde.ts` desde `scripts/recetas/comprobante-entrega.spec.json`
  // midiendo la hoja de referencia. Este test es la parte del contrato que puede
  // comprobarse sin el sidecar OCR (T1/T8 viven en scripts/trampas-molde.test.ts).
  test('fixture comprobante_entrega_v2 (autorado por receta) pasa el contrato y viaja en sobre', async () => {
    const molde = fixture('comprobante_entrega_v2.molde.json') as MoldeUniversal;
    expect(esMoldeUniversal(molde)).toBe(true);
    expect(erroresContrato(molde)).toEqual([]);
    const sobre = await crearSobreMolde(molde);
    expect(esSobreConMolde(sobre)).toBe(true);
    const v = await verificarSobreMolde(sobre!);
    expect(v.ok).toBe(true);
  });

  // El checksum canónico es LA identidad del artefacto: lo citan docs/RECETA-MOLDE.md,
  // el front-matter del lesson (`version_motor`) y la comparación Studio↔repo que se hizo
  // el 2026-12-03 sobre la app viva. Sin esta aserción, cualquiera puede mover una cota y
  // dejar los documentos afirmando un checksum que ya no existe (refutado por el auditor
  // externo: el test del sobre probaba el round-trip, pero no el VALOR publicado).
  test('fixture comprobante_entrega_v2: el checksum publicado es el que viaja en el sobre', async () => {
    const molde = fixture('comprobante_entrega_v2.molde.json') as MoldeUniversal;
    const sobre = await crearSobreMolde(molde);
    expect(sobre?.checksum).toBe('48417f9b2e5e8f748af1e0d61e58225a69d48929f3e2a5aad61a3dd97b9fc47b');
  });

  test('fixture comprobante_entrega_v2: cero memoria de documento (regla 6)', () => {
    const molde = fixture('comprobante_entrega_v2.molde.json') as MoldeUniversal;
    const vocab = vocabDeRotulos(molde, 1);
    const variables = vocab.filter((t) => sospechaDeDatoVariable(t));
    expect(variables).toEqual([]);
    const votos = (molde.paginasRef as { pagina: number; votosRef?: { texto: string }[] }[])[0]?.votosRef ?? [];
    expect(votos.length).toBeGreaterThan(0);
    expect(votos.filter((v) => !vocab.includes(v.texto)).map((v) => v.texto)).toEqual([]);
  });

  // El recibo publicado hasta el 2026-12-04 era v1.5.0 dibujado a mano; la receta
  // v2.3.0 lo genera `scripts/nuevo-molde.ts` desde
  // `scripts/recetas/recibo-pago.spec.json`. Estos dos asertos son la parte del
  // contrato comprobable sin sidecar: el mismo criterio que blinda al comprobante y
  // la decisión de `paginasRef` (votos declarados SÍ, punteros de la hoja del dueño NO).
  test('fixture recibo_pago (receta v2.x) pasa el contrato y viaja en sobre', async () => {
    const molde = fixture('recibo_pago.molde.json') as MoldeUniversal;
    expect(esMoldeUniversal(molde)).toBe(true);
    expect(erroresContrato(molde)).toEqual([]);
    const sobre = await crearSobreMolde(molde);
    expect((await verificarSobreMolde(sobre!)).ok).toBe(true);
    expect(sobre?.checksum).toBe('3496ddcf4eecafc67b483f689e50d82f17a84f8334dfbe941c0c9c4e7483d485');
  });

  test('fixture recibo_pago: cero memoria de documento (regla 6) y cero procedencia (V6)', () => {
    const molde = fixture('recibo_pago.molde.json') as MoldeUniversal;
    const vocab = vocabDeRotulos(molde, 1);
    expect(vocab.filter((t) => sospechaDeDatoVariable(t))).toEqual([]);
    const ref = (molde.paginasRef as Record<string, unknown>[])[0];
    const votos = (ref?.votosRef as { texto: string }[] | undefined) ?? [];
    expect(votos.length).toBeGreaterThan(0);
    expect(votos.filter((v) => !vocab.includes(v.texto)).map((v) => v.texto)).toEqual([]);
    // `sin_punteros` en la receta: la referencia viaja como rótulos, nunca como imagen,
    // hash ni nombre del papel — eso es procedencia de una máquina concreta (regla 6 y V6).
    expect(Object.keys(ref ?? {}).sort()).toEqual(['pagina', 'votosRef']);
  });

  test('MOLDE_UNIVERSAL_VERSION es semver y las claves del contrato están documentadas', () => {
    expect(MOLDE_UNIVERSAL_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(CLAVES_TOP_LEVEL).toContain('campos');
    expect(CLAVES_TOP_LEVEL).toContain('layout');
  });

  test('las guardas son ADITIVAS: version no-semver y campos vacíos se rechazan', () => {
    const molde = fixture('e14_acta.molde.json') as Record<string, unknown>;
    const malaVersion = { ...molde, version: 'tres-punto-cero' };
    expect(esMoldeUniversal(malaVersion)).toBe(true); // el motor aún lo acepta
    expect(erroresContrato(malaVersion).some((e) => e.startsWith('version'))).toBe(true);

    const camposVacios = { ...molde, campos: [] };
    expect(erroresContrato(camposVacios).some((e) => e.startsWith('campos'))).toBe(true);
  });
});

describe('sobre con checksum (protocolo Studio -> Tamiz)', () => {
  test('round-trip: crear -> esSobreConMolde -> verificar ok', async () => {
    const molde = fixture('e14_acta.molde.json');
    if (!esMoldeUniversal(molde)) throw new Error('El fixture debe ser un molde universal');
    const sobre = await crearSobreMolde(molde);
    expect(sobre).not.toBeNull();
    expect(esSobreConMolde(sobre)).toBe(true);
    const v = await verificarSobreMolde(sobre!);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.checksum).toBe(sobre!.checksum);
  });

  test('el checksum es el SHA-256 de JSON.stringify(molde) (protocolo byte a byte)', async () => {
    const molde = fixture('comprobante_entrega.molde.json');
    const sobre = await crearSobreMolde(molde);
    const esperado = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify(molde)),
    );
    const hex = Array.from(new Uint8Array(esperado))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    expect(sobre!.checksum).toBe(hex);
  });

  test('detecta alteración del cuerpo (checksum_invalido)', async () => {
    const molde = fixture('e14_acta.molde.json');
    const sobre = (await crearSobreMolde(molde))!;
    const alterado = {
      ...sobre,
      molde: { ...(sobre.molde as object), nombre: 'MOLDE ALTERADO' },
    };
    const v = await verificarSobreMolde(alterado);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toBe('checksum_invalido');
  });

  test('acepta checksum en mayúsculas (comparación case-insensitive como tamiz)', async () => {
    const molde = fixture('e14_acta.molde.json');
    const sobre = (await crearSobreMolde(molde))!;
    const v = await verificarSobreMolde({ checksum: sobre.checksum.toUpperCase(), molde });
    expect(v.ok).toBe(true);
  });
});
