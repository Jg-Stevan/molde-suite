/**
 * La guarda de CONTRATO ya tiene consumidor real (F2-001, auditoría): el
 * importador de Tamiz rechaza moldes fuera de política (`version` no-semver,
 * `campos: []`) que antes se importaban sin aviso — el motor con 0 campos
 * produce score 0/total 0 y pct_* null, sin explicación. Y la metainformación
 * alterada del sobre (F2-002) ahora también se rechaza aquí. Criterio de
 * pureza: sin DOM, sin IndexedDB, sin red.
 */
import { describe, expect, test } from 'bun:test';

import { crearSobreMolde } from '@molde-suite/scanner-core/contract/sobre';
import type { MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';

import { importarMoldeDesdeTexto } from '../src/lib/documento/molde/importar';

const BASE = {
  tipo: 'universal' as const,
  version: '3.4.0',
  nombre: 'Recibo de prueba',
  campos: [
    {
      id: 'numero_recibo',
      etiqueta: 'Nº de recibo',
      pagina: 1,
      tipo: 'texto' as const,
      estrategia: 'ancla' as const,
      zona: { x: 0.5, y: 0.1, w: 0.4, h: 0.06 },
      umbral: 0.6,
      anclas: [{ texto: 'Recibo' }, { texto: 'Nº' }],
      obligatorio: true,
    },
  ],
};

describe('importarMoldeDesdeTexto: guarda de contrato (F2-001)', () => {
  test('molde válido → ok (la guarda no rechaza lo que siempre fue válido)', async () => {
    const r = await importarMoldeDesdeTexto(JSON.stringify(BASE));
    expect(r.ok).toBe(true);
  });

  test('version NO-semver ("tres") → rechazo con mensaje de semver (repro F2-001)', async () => {
    const r = await importarMoldeDesdeTexto(JSON.stringify({ ...BASE, version: 'tres' }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.join(' ')).toContain('semver');
    }
  });

  test('campos: [] (molde que no valida nada) → rechazo duro (repro F2-001)', async () => {
    const r = await importarMoldeDesdeTexto(JSON.stringify({ ...BASE, campos: [] }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.join(' ')).toContain('campos no puede estar vacío');
    }
  });
});

describe('importarMoldeDesdeTexto: metadatos del sobre (F2-002)', () => {
  test('sobre con version alterada → rechazo "no coincide con el molde firmado"', async () => {
    const sobre = await crearSobreMolde(BASE as unknown as MoldeUniversal);
    expect(sobre).not.toBeNull();
    const r = await importarMoldeDesdeTexto(JSON.stringify({ ...sobre!, version: '9.9.9' }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.join(' ')).toContain('no coincide con el molde firmado');
    }
  });

  test('sobre bien formado → ok con checksum', async () => {
    const sobre = await crearSobreMolde(BASE as unknown as MoldeUniversal);
    const r = await importarMoldeDesdeTexto(JSON.stringify(sobre));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.checksum).toBeTypeOf('string');
  });
});
