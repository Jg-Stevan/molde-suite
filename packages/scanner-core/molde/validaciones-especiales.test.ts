// v2.7.0 — validaciones `iban` e `identidad` + contrato + severidad.
// Regla de oro: sin dato verificable → ok:null/aplicable:false (no se castiga
// lo que el papel no permite comprobar); con dato verificable que no cuadra →
// ok:false con el motivo medido.

import { describe, expect, test } from 'bun:test';
import {
  cifValido,
  controlCif,
  dniValido,
  evaluarValidacionIban,
  evaluarValidacionIdentidad,
  formatearIban,
  ibanValido,
  identidadesEnTexto,
  letraDni,
  nieValido,
} from './validaciones-especiales';
import { evaluarValidaciones } from './universal-engine';
import { erroresMolde, type MoldeUniversal, type ResultadoCampoUniversal } from './universal-types';

function fila(id: string, valor: string | boolean | null): ResultadoCampoUniversal {
  return {
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor,
    conf: 0.9,
    rect: null,
    crop: null,
    crop_dims: null,
    fuente: 'ancla',
    banderas: [],
  } as ResultadoCampoUniversal;
}

const VALIDACION_IBAN = {
  id: 'pago_iban',
  regla: 'iban' as const,
  expresion: 'forma_pago',
};
const VALIDACION_IDENTIDAD = {
  id: 'identidad_emisor',
  regla: 'identidad' as const,
  expresion: 'datos_emisor',
};

describe('IBAN — extracción y mod-97', () => {
  test('IBAN con espacios se compacta y supera mod-97', () => {
    expect(ibanValido('ES9121000418450200051332')).toBe(true);
    expect(ibanValido('DE89370400440532013000')).toBe(true);
    expect(formatearIban('ES9121000418450200051332')).toBe('ES91 2100 0418 4502 0005 1332');
  });

  test('un dígito de control alterado no supera mod-97', () => {
    expect(ibanValido('ES9221000418450200051332')).toBe(false);
  });

  test('OCR roto («ES9]») NO se repara: se reporta como IBAN ilegible', () => {
    const texto = 'Transferencia bancaria — cuenta ES9] 2100 0418 4502 0005 1332';
    const r = evaluarValidacionIban(
      VALIDACION_IBAN,
      new Map([['forma_pago', fila('forma_pago', texto)]]),
    );
    expect(r.ok).toBe(false);
    expect(r.aplicable).not.toBe(false);
    expect(r.detalle).toContain('no hay un IBAN legible');
  });

  test('IBAN válido dentro de la línea → ok con el IBAN formateado', () => {
    const r = evaluarValidacionIban(
      VALIDACION_IBAN,
      new Map([
        ['forma_pago', fila('forma_pago', 'Transferencia a ES91 2100 0418 4502 0005 1332')],
      ]),
    );
    expect(r.ok).toBe(true);
    expect(r.detalle).toContain('ES91 2100 0418 4502 0005 1332');
  });

  test('sin mención de cuenta/IBAN → no aplicable (ni fallo ni revisión)', () => {
    const r = evaluarValidacionIban(
      VALIDACION_IBAN,
      new Map([['forma_pago', fila('forma_pago', 'Efectivo en mano')]]),
    );
    expect(r.ok).toBeNull();
    expect(r.aplicable).toBe(false);
  });

  test('campo sin lectura → no aplicable', () => {
    const r = evaluarValidacionIban(VALIDACION_IBAN, new Map());
    expect(r.ok).toBeNull();
    expect(r.aplicable).toBe(false);
  });
});

describe('Identidad — DNI/NIE mod-23 y CIF', () => {
  test('tabla de letras DNI y NIE', () => {
    expect(letraDni(12345678)).toBe('Z');
    expect(dniValido('12345678', 'Z')).toBe(true);
    expect(dniValido('12345678', 'A')).toBe(false);
    expect(nieValido('X', '1234567', 'L')).toBe(true);
  });

  test('CIF: control calculado; sintéticos B-87654321 y B-12345678 NO cuadran', () => {
    expect(controlCif('1234567')).toEqual({ digito: '4', letra: 'D' });
    expect(cifValido('B12345674')).toBe(true);
    expect(cifValido('B87654321')).toBe(false);
    expect(cifValido('B12345678')).toBe(false);
  });

  test('detecta DNI sin letra (no verificable) y CIF etiquetados en un bloque', () => {
    const texto =
      'D. Lucía Torres Medina, con DNI 48.221.907, en calidad de Administradora, ' +
      'de la empresa Suministros Delta S.L., con CIF B-87654321.';
    const ids = identidadesEnTexto(texto);
    const dni = ids.find((x) => x.tipo === 'dni');
    const cif = ids.find((x) => x.tipo === 'cif');
    expect(dni?.compacto).toBe('48221907');
    expect(dni?.valido).toBeNull();
    expect(cif?.compacto).toBe('B87654321');
    expect(cif?.valido).toBe(false);
  });

  test('CIF inválido → ok:false con el control esperado; severidad se propaga', () => {
    const r = evaluarValidacionIdentidad(
      { ...VALIDACION_IDENTIDAD, severidad: 'advertencia' },
      new Map([
        [
          'datos_emisor',
          fila('datos_emisor', 'D. Lucía, con DNI 48.221.907, CIF B-87654321.'),
        ],
      ]),
    );
    expect(r.ok).toBe(false);
    expect(r.severidad).toBe('advertencia');
    expect(r.detalle).toContain('control impreso 1 ≠ 3/C');
  });

  test('solo DNI sin letra → no aplicable (el papel no permite comprobar)', () => {
    const r = evaluarValidacionIdentidad(
      VALIDACION_IDENTIDAD,
      new Map([['datos_emisor', fila('datos_emisor', 'D. Lucía, con DNI 48.221.907.')]]),
    );
    expect(r.ok).toBeNull();
    expect(r.aplicable).toBe(false);
  });

  test('DNI completo válido → ok:true', () => {
    const r = evaluarValidacionIdentidad(
      VALIDACION_IDENTIDAD,
      new Map([['datos_emisor', fila('datos_emisor', 'D. Prueba, con DNI 12345678Z.')]]),
    );
    expect(r.ok).toBe(true);
  });
});

describe('evaluarValidaciones — despacho de las reglas nuevas', () => {
  test('iban e identidad se despachan y respetan aplicable/severidad', () => {
    const molde = {
      validaciones: [
        { id: 'v1', regla: 'iban', expresion: 'forma_pago', severidad: 'advertencia' },
        { id: 'v2', regla: 'identidad', expresion: 'datos_emisor' },
      ],
    } as unknown as MoldeUniversal;
    const porId = new Map([
      ['forma_pago', fila('forma_pago', 'Efectivo')],
      ['datos_emisor', fila('datos_emisor', 'con CIF B-87654321')],
    ]);
    const [v1, v2] = evaluarValidaciones(molde, porId);
    expect(v1.id).toBe('v1');
    expect(v1.ok).toBeNull();
    expect(v1.aplicable).toBe(false);
    expect(v1.severidad).toBe('advertencia');
    expect(v2.ok).toBe(false);
    expect(v2.severidad).toBe('bloqueante');
  });
});

describe('contrato — validaciones', () => {
  const base = { tipo: 'universal', nombre: 'prueba', campos: [] };

  test('regla desconocida y expresion huérfana se rechazan', () => {
    const errores = erroresMolde({
      ...base,
      validaciones: [
        { id: 'a', regla: 'magia', expresion: 'x' },
        { id: 'b', regla: 'iban', expresion: 'no_existe' },
      ],
    });
    expect(errores.some((e) => e.includes('regla debe ser'))).toBe(true);
    expect(errores.some((e) => e.includes('no corresponde a ningún campo'))).toBe(true);
  });

  test('severidad inválida se rechaza', () => {
    const errores = erroresMolde({
      ...base,
      validaciones: [{ id: 'a', regla: 'identidad', expresion: 'x', severidad: 'media' }],
    });
    expect(errores.some((e) => e.includes('severidad debe ser'))).toBe(true);
  });
});
