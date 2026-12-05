import { describe, expect, test } from 'bun:test';

import type { MoldeUniversal } from '../../molde/universal-types';
import { crearSobreMolde, esSobreConMolde, verificarSobreMolde } from './sobre';

// Tests del sobre con checksum (F2-002, auditoría): el checksum solo amarra el
// cuerpo, así que la metainformación declarada (version/nombre/tipo) debe
// validarse contra el cuerpo — antes un sobre alterado verificaba `ok`.

const MOLDE = {
  tipo: 'universal',
  version: '1.3.0',
  nombre: 'Comprobante de prueba',
  campos: [
    {
      id: 'numero',
      etiqueta: 'Nº',
      pagina: 1,
      tipo: 'texto',
      estrategia: 'ancla',
      zona: { x: 0.5, y: 0.1, w: 0.4, h: 0.06 },
      umbral: 0.6,
      anclas: [{ texto: 'Nº' }],
      obligatorio: true,
    },
  ],
} as unknown as MoldeUniversal;

describe('verificarSobreMolde — metadatos vs cuerpo (F2-002)', () => {
  test('sobre bien formado → ok', async () => {
    const sobre = await crearSobreMolde(MOLDE);
    expect(sobre).not.toBeNull();
    const v = await verificarSobreMolde(sobre!);
    expect(v.ok).toBe(true);
  });

  test('sobre con version alterada → metadata_inconsistente (repro F2-001 §C)', async () => {
    const sobre = await crearSobreMolde(MOLDE);
    const alterado = { ...sobre!, version: '9.9.9' };
    const v = await verificarSobreMolde(alterado);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toBe('metadata_inconsistente');
  });

  test('sobre con nombre alterado → metadata_inconsistente', async () => {
    const sobre = await crearSobreMolde(MOLDE);
    const alterado = { ...sobre!, nombre: 'Otro documento' };
    const v = await verificarSobreMolde(alterado);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toBe('metadata_inconsistente');
  });

  test('sobre con tipo ajeno → metadata_inconsistente', async () => {
    const sobre = await crearSobreMolde(MOLDE);
    const alterado = { ...sobre!, tipo: 'otro' };
    const v = await verificarSobreMolde(alterado);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toBe('metadata_inconsistente');
  });

  test('cuerpo manipulado → checksum_invalido (el diagnóstico primario es el cuerpo)', async () => {
    const sobre = await crearSobreMolde(MOLDE);
    const cuerpoAlterado = { ...MOLDE, nombre: 'Manipulado' };
    const v = await verificarSobreMolde({ ...sobre!, molde: cuerpoAlterado });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toBe('checksum_invalido');
  });

  test('esSobreConMolde no cambia: solo exige checksum string y molde objeto', () => {
    expect(esSobreConMolde({ checksum: 'abc', molde: {} })).toBe(true);
    expect(esSobreConMolde({ checksum: '', molde: {} })).toBe(false);
    expect(esSobreConMolde({ checksum: 'abc', molde: null })).toBe(false);
  });
});
