// Criterio de rotularía del saneador (regla 6): lo que se ancla tiene que ser
// palabra de formulario, no texto del papel. Los casos que corrían el saneador
// sobre los moldes de acta versionados salieron del repo el 2026-12-05 con los
// fixtures E-14.

import { describe, expect, test } from 'bun:test';
import { esRotulo } from './sanear-molde';

describe('rotularía como criterio de regla 6 (esRotulo)', () => {
  test('palabra de formulario pasa, texto inventado no', () => {
    expect(esRotulo('SECRETARIO(S) DE LA COMISION ESCRUTADORA')).toBe(true);
    expect(esRotulo('ESCRUTINIO DE LOS VOTOS')).toBe(true);
    // Cadena sin relación con ningún rótulo: es lo que devolvería un nombre de candidato
    // impreso en mayúsculas, que la guarda de forma de V6 no ve precisamente por eso.
    expect(esRotulo('XQPLVKW ZTRMBN')).toBe(false);
    expect(esRotulo('')).toBe(false);
    expect(esRotulo('1234')).toBe(false); // solo dígitos es contenido, no etiqueta
  });
});
