/// <reference types="bun-types" />
// Fase F — los primitivos de presentación que Studio y Tamiz tenían copiados.
//
// Se pinnear el comportamiento ANTES de borrar las dos copias: si alguno de los
// tres se movía (p. ej. `dniDe` aceptando una letra separada por coma, o la
// guarda del data URL aflojándose a cualquier `image/*`), el acta exportada de
// Tamiz y el panel del laboratorio empezarían a decir cosas distintas del mismo
// papel.

import { describe, expect, test } from 'bun:test';

import { dniDe, RE_DATA_JPEG, valorTexto } from './valores-leidos';

describe('valorTexto', () => {
  test('booleanos a texto del documento', () => {
    expect(valorTexto(true)).toBe('sí');
    expect(valorTexto(false)).toBe('no');
  });

  test('vacío, espacios y nulos se muestran como raya, nunca como texto vacío', () => {
    expect(valorTexto('')).toBe('—');
    expect(valorTexto('   ')).toBe('—');
    expect(valorTexto(null)).toBe('—');
    expect(valorTexto(undefined)).toBe('—');
  });

  test('recorta sin tocar el contenido', () => {
    expect(valorTexto('  1.234,56 ')).toBe('1.234,56');
  });
});

describe('dniDe', () => {
  test('DNI/NIF/NIE con separadores opcionales', () => {
    expect(dniDe('DNI: 48.221.907')).toBe('48221907');
    expect(dniDe('NIF 48221907')).toBe('48221907');
    expect(dniDe('NIE: 48,221,907')).toBe('48221907');
  });

  test('letra solo si va pegada al número', () => {
    expect(dniDe('DNI 48.221.907J')).toBe('48221907J');
    // El caso que motivó la guarda: la «e» de «en» NO es la letra del DNI.
    expect(dniDe('DNI 48.221.907, en calidad de')).toBe('48221907');
  });

  test('letra a mayúscula y ocho cifras exactas', () => {
    expect(dniDe('DNI 12345678b')).toBe('12345678B');
    expect(dniDe('DNI 1234567')).toBeNull();
    expect(dniDe('sin documento')).toBeNull();
    // La rótula es sensible a mayúsculas (DNI/NIF/NIE): así la copió siempre el
    // laboratorio y así queda fijada.
    expect(dniDe('dni 12345678')).toBeNull();
  });
});

describe('RE_DATA_JPEG (guarda del src de una firma)', () => {
  test('acepta un data URL JPEG canónico, con y sin padding', () => {
    expect(RE_DATA_JPEG.test('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(RE_DATA_JPEG.test('data:image/jpeg;base64,AAAA')).toBe(true);
  });

  test('rechaza cualquier otra cosa: png, webp, charset o espacios', () => {
    expect(RE_DATA_JPEG.test('data:image/png;base64,AAAA')).toBe(false);
    expect(RE_DATA_JPEG.test('data:image/jpeg;charset=utf-8;base64,AAAA')).toBe(false);
    expect(RE_DATA_JPEG.test('data:image/jpeg;base64, AAAA')).toBe(false);
    expect(RE_DATA_JPEG.test('https://example.com/firma.jpg')).toBe(false);
    expect(RE_DATA_JPEG.test('')).toBe(false);
  });
});
