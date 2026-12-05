/// <reference types="bun-types" />
// Fase F — los primitivos de presentación que Studio y Tamiz tenían copiados.
//
// Se pinna el comportamiento ANTES de borrar las copias: si alguno de los cuatro
// se movía (p. ej. `dniDe` aceptando una letra separada por coma, o la guarda del
// data URL aflojándose a cualquier `image/*`), el acta exportada de Tamiz y el
// panel del laboratorio empezarían a decir cosas distintas del mismo papel.

import { describe, expect, test } from 'bun:test';

import { dniDe, nombreDe, RE_DATA_JPEG, valorTexto } from './valores-leidos';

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

describe('nombreDe — LAS DOS salidas reales, fijadas antes de borrar las copias', () => {
  // El acta de Tamiz (sin `quitarRotulo`) y el panel del laboratorio (con él) son
  // dos exhibiciones distintas del mismo papel por diseño: el rótulo forma parte
  // del HTML exportado hoy. Cambiar una de las dos debe romper este test.
  const papel = 'D. Lucía Torres Medina, con DNI 48.221.907, en calidad de Administradora';
  const lab = { quitarRotulo: true } as const;

  test('acta (Tamiz): tratamiento y cola fuera, el resto queda intacto', () => {
    expect(nombreDe(papel)).toBe('Lucía Torres Medina');
    expect(nombreDe('Doña Ana Ruiz')).toBe('Ana Ruiz');
    expect(nombreDe('Juan Pérez')).toBe('Juan Pérez');
    // Y el rótulo NO se cae: es literal lo que dice el papel.
    expect(nombreDe('Recibe: Pedro Salas')).toBe('Recibe: Pedro Salas');
  });

  test('laboratorio (Studio): además cae el rótulo de la frase', () => {
    expect(nombreDe(papel, lab)).toBe('Lucía Torres Medina');
    expect(nombreDe('Recibí de: D. Ana Ruiz, con DNI 12345678', lab)).toBe('Ana Ruiz');
    expect(nombreDe('Recibe: Pedro Salas', lab)).toBe('Pedro Salas');
    expect(nombreDe('Recibí de: Ana Ruiz', lab)).toBe('Ana Ruiz');
  });

  test('los dos rótulos se caen en cadena (no se puede alternar en un solo regex)', () => {
    expect(nombreDe('Recibí de: entrega el portador', lab)).toBe('el portador');
  });

  test('la cola «con DNI» exige coma: sin coma la frase sigue siendo el nombre', () => {
    // Medido sobre las dos copias originales: idéntico comportamiento.
    expect(nombreDe('Entrega: Marta Gil con DNI 12345678', lab)).toBe('Marta Gil con DNI 12345678');
  });

  test('el corte ancho (el del laboratorio) caza cargo y otros documentos de identidad', () => {
    // Decisión del merge C: una sola cola, la más ancha, porque sobre las entradas
    // fijadas arriba la salida es idéntica (`split()[0]` corta en la primera
    // coincidencia y «, con DNI» precede a «, en calidad» en el papel).
    expect(nombreDe('D. Ana Ruiz, en calidad de Administradora', lab)).toBe('Ana Ruiz');
    expect(nombreDe('D. Ana Ruiz, CIF B12345678', lab)).toBe('Ana Ruiz');
    expect(nombreDe('D. Ana Ruiz; NIE X1234567', lab)).toBe('Ana Ruiz');
    // Tamiz (sin `quitarRotulo`): solo cae la cola; rótulo y tratamiento siguen
    // siendo papel — el tratamiento se quita de CABEZA, no cuando va tras el rótulo.
    expect(nombreDe('Recibe: D. Ana Ruiz, en calidad de Jueza')).toBe('Recibe: D. Ana Ruiz');
  });

  test('entradas de borde: la fundición no movió NI UN carácter', () => {
    // Cada par es [entrada, salida-acta, salida-laboratorio], copiada de las DOS
    // funciones locales antes de borrarlas. Si la fundición cambia alguna, revienta.
    const BORDE: [string, string, string][] = [
      ['D. ', 'D.', 'D.'],
      ['Don ', 'Don', 'Don'],
      ['D., con DNI 48.221.907', 'D.', 'D.'],
      [', con DNI 12345678', ', con DNI 12345678', ', con DNI 12345678'],
      ['Recibe:  ', 'Recibe:', 'Recibe:'],
      ['', '', ''],
      ['   ', '   ', '   '],
      ['No hay nombre, con DNI 1', 'No hay nombre', 'No hay nombre'],
    ];
    for (const [texto, acta, taller] of BORDE) {
      expect(nombreDe(texto)).toBe(acta);
      expect(nombreDe(texto, lab)).toBe(taller);
    }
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
