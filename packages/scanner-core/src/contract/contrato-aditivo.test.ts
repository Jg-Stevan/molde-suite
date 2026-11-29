// v3.4.0 (plan §O fase 0) — guardas del contrato ADITIVO.
// Los moldes v3.0-3.3 deben seguir pasando (retrocompatibilidad byte a byte);
// las claves nuevas (extraccion / identificacion / respaldos / firma_esperada)
// se validan con mensajes accionables — un molde mal modelado NO se acepta
// en silencio.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { erroresContrato, esMoldeUniversal } from './contrato';

function fixture(): Record<string, any> {
  return JSON.parse(
    readFileSync(join(import.meta.dir, '__fixtures__', 'e14_acta.molde.json'), 'utf8'),
  );
}

/** Clon con las claves v3.4.0 aplicadas — sin tocar el fixture original. */
function molde34(): Record<string, any> {
  const m = structuredClone(fixture());
  m.version = '3.4.0';
  m.campos[0].extraccion = { modo: 'resto_linea' };
  m.campos[1].firma_esperada = true;
  m.identificacion = {
    anclas: [{ texto: 'DIVIPOL' }, { texto: 'ACTA', variantes: ['Acta de escrutinio'] }],
    minimo: 2,
    pagina: 1,
  };
  m.respaldos = [
    {
      id: 'codigo_desde_texto',
      origen: ['divipol_pais'],
      destino: 'divipol_consulado',
      transformacion: 'documento_desde_texto',
      modo: 'sustituir_si_falta',
      obligatorio: false,
    },
  ];
  return m;
}

describe('contrato aditivo v3.4.0', () => {
  test('un molde con TODAS las claves nuevas pasa el validador y las guardas', () => {
    const m = molde34();
    expect(esMoldeUniversal(m)).toBe(true);
    expect(erroresContrato(m)).toEqual([]);
  });

  test('retrocompatibilidad: el fixture v3.0.0 sin claves nuevas sigue pasando', () => {
    expect(erroresContrato(fixture())).toEqual([]);
  });
});

describe('extraccion — el modo y el radio se validan', () => {
  test('modo desconocido → error accionable', () => {
    const m = molde34();
    m.campos[0].extraccion = { modo: 'por_arte_de_magia' };
    expect(esMoldeUniversal(m)).toBe(false);
    expect(erroresContrato(m).some((e) => e.includes('extraccion.modo'))).toBe(true);
  });

  test('radio fuera de (0, 0.5] → error', () => {
    for (const radio of [0, -0.1, 0.6]) {
      const m = molde34();
      m.campos[0].extraccion = { modo: 'siguiente_linea', radio };
      expect(erroresContrato(m).some((e) => e.includes('extraccion.radio'))).toBe(true);
    }
  });
});

describe('identificacion — anclas exclusivas con exclusividad real', () => {
  test('con 1 ancla no hay exclusividad → error', () => {
    const m = molde34();
    m.identificacion.anclas = [{ texto: 'DIVIPOL' }];
    m.identificacion.minimo = 1;
    expect(erroresContrato(m).some((e) => e.includes('al menos 2 anclas'))).toBe(true);
  });

  test('ancla con texto vacío → error', () => {
    const m = molde34();
    m.identificacion.anclas = [{ texto: '  ' }, { texto: 'ACTA' }];
    expect(erroresContrato(m).some((e) => e.includes('texto no vacío'))).toBe(true);
  });

  test('minimo mayor que el número de anclas → error', () => {
    const m = molde34();
    m.identificacion.minimo = 5;
    expect(erroresContrato(m).some((e) => e.includes('identificacion.minimo'))).toBe(true);
  });

  test('variantes que no son textos → error', () => {
    const m = molde34();
    m.identificacion.anclas[1].variantes = ['ok', 42];
    expect(erroresContrato(m).some((e) => e.includes('variantes'))).toBe(true);
  });
});

describe('respaldos — cruces declarados sin inventar', () => {
  test('origen inexistente → error con el id', () => {
    const m = molde34();
    m.respaldos[0].origen = ['campo_fantasma'];
    expect(erroresContrato(m).some((e) => e.includes('campo_fantasma'))).toBe(true);
  });

  test('destino fuera de molde.campos → error', () => {
    const m = molde34();
    m.respaldos[0].destino = 'no_existe';
    expect(erroresContrato(m).some((e) => e.includes('no_existe'))).toBe(true);
  });

  test('destino igual al origen (cruce circular) → error', () => {
    const m = molde34();
    m.respaldos[0].destino = 'divipol_pais';
    expect(erroresContrato(m).some((e) => e.includes('circular'))).toBe(true);
  });

  test('transformación o modo desconocidos → error', () => {
    const m1 = molde34();
    m1.respaldos[0].transformacion = 'adivinar';
    expect(erroresContrato(m1).some((e) => e.includes('transformacion'))).toBe(true);

    const m2 = molde34();
    m2.respaldos[0].modo = 'siempre';
    expect(erroresContrato(m2).some((e) => e.includes('modo debe ser'))).toBe(true);
  });

  test('ids duplicados → error', () => {
    const m = molde34();
    m.respaldos = [m.respaldos[0], { ...m.respaldos[0] }];
    expect(erroresContrato(m).some((e) => e.includes('id duplicado'))).toBe(true);
  });
});