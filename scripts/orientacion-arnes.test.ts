// Test del arnés impreso: QUÉ orientación gana. Se fijan aquí porque el giro incorrecto
// pasó desapercibido justo por no estar escrito en ningún lado — el banco generado (24 hojas
// verticales, papel a pié) salió `0/12 ok` y `rechazos: 4` con el criterio viejo:
// `ORIENTACIONES = [90,270,0,180]` cortaba en la primera orientación con `hits ≥ 3`, y las
// anclas (rótulos preimpuestos) sobreviven al giro mientras los VALORES no.
//
// Ejecutar: bun test scripts/orientacion-arnes.test.ts

import { describe, expect, test } from 'bun:test';

import { bastaParaCortar, decidirOrientacion, ganaLectura } from './verificar-impresos.ts';

const c = (hits: number, conf: number | null, exclusivo = true) => ({ hits, conf, exclusivo });

describe('bastaParaCortar — dejar de girar exige texto legible, no solo anclas', () => {
  test('≥3 anclas y conf ≥ 0,7 ⇒ se corta (no se pagan las cuatro pasadas por nada)', () => {
    expect(bastaParaCortar(c(3, 0.7))).toBe(true);
    expect(bastaParaCortar(c(7, 0.93))).toBe(true);
  });

  test('≥3 anclas con el texto flojo ⇒ NO se corta: es exactamente el bug del banco generado', () => {
    expect(bastaParaCortar(c(7, 0.35))).toBe(false);
    expect(bastaParaCortar(c(7, null))).toBe(false);
  });

  test('pocas anclas o identificación no exclusiva ⇒ se sigue probando orientaciones', () => {
    expect(bastaParaCortar(c(2, 0.99))).toBe(false);
    expect(bastaParaCortar(c(9, 0.99, false))).toBe(false);
  });

  test('el umbral es parámetro: `--lado`-estilo de réplicas no cambia la regla, pero poder subirlo sí', () => {
    expect(bastaParaCortar(c(4, 0.66), 0.6)).toBe(true);
    expect(bastaParaCortar(c(4, 0.66), 0.8)).toBe(false);
  });
});

// `decidirOrientacion` es el bucle entero del giro, menos el OCR: aquí se prueba lo que en el
// arnés costaba 27 s por hoja. El bug que buscamos no era el orden `[90,270,0,180]` — arreglado
// eso, la hoja seguía dictaminándose girada: `mejor` pedía `exclusivo` y comparaba por ANCLAS, así
// que una 0° legible (conf 0,9) pero no exclusiva perdía contra una 90° ilegible (conf 0,35).
const v = (i: number, hits: number, conf: number | null, exclusivo = true, reconocido = hits >= 2) => ({
  i,
  hits,
  conf,
  exclusivo,
  reconocido,
});

describe('ganaLectura — el plan B reconoce el molde primero y luego lee', () => {
  test('más confianza gana aunque tenga menos anclas', () => {
    expect(ganaLectura({ hits: 3, conf: 0.9 }, { hits: 7, conf: 0.35 })).toBe(true);
  });

  test('empate de confianza ⇒ mandan las anclas; sin confianza medida no se gana', () => {
    expect(ganaLectura({ hits: 6, conf: 0.8 }, { hits: 4, conf: 0.8 })).toBe(true);
    expect(ganaLectura({ hits: 9, conf: null }, { hits: 2, conf: 0.1 })).toBe(false);
  });

  test('una orientación que SÍ encuentra el molde gana por 0,03 de confianza (medido en el corpus)', () => {
    // `comprobante-a-impreso-firmas-vacias-04.jpg`: 90° con 2 anclas y conf 0,87 contra 180° con 1
    // ancla y conf 0,9. Solo legibilidad ⇒ la hoja deja de reconocerse (21/21 → 20/21).
    expect(ganaLectura({ hits: 2, conf: 0.87, reconocido: true }, { hits: 1, conf: 0.9, reconocido: false })).toBe(true);
    expect(decidirOrientacion([v(0, 1, 0.9, false, false), v(1, 2, 0.87, true)])).toEqual({ i: 1, corta: false });
  });
});

describe('decidirOrientacion — el corte manda, y si no hay corte gana la lectura', () => {
  test('la primera que basta corta y sentenciar con 0° no exige mirar las demás', () => {
    const d = decidirOrientacion([v(0, 7, 0.93), v(1, 9, 0.99)]);
    expect(d).toEqual({ i: 0, corta: true });
  });

  test('0° con las anclas pero ilegible NO corta: hay que seguir girando', () => {
    expect(decidirOrientacion([v(0, 7, 0.35)]).corta).toBe(false);
  });

  test('el caso del bug: 0° legible y no exclusiva contra 90° girada ⇒ dicta la 0°', () => {
    const d = decidirOrientacion([v(0, 7, 0.9, false), v(1, 5, 0.35, true)]);
    expect(d).toEqual({ i: 0, corta: false });
  });

  test('una orientación exclusiva y legible sí sentencia por encima de la legibilidad', () => {
    const d = decidirOrientacion([v(0, 7, 0.9, false), v(2, 4, 0.8, true)]);
    expect(d).toEqual({ i: 2, corta: true });
  });

  test('papel AP AISADO del corpus: 0° no encuentra nada y 90° basta ⇒ dicta 90° y corta', () => {
    // El orden nuevo no puede cambiarle el resultado a una foto girada; esto es lo que estaba
    // detrás del `[90,270,0,180]` histórico y es lo que hay que conservar.
    const d = decidirOrientacion([v(0, 0, 0.31), v(1, 6, 0.88, true)]);
    expect(d).toEqual({ i: 1, corta: true });
  });

  test('sin ninguna lectura utilizable no se inventa un ganador: dicta la menos mala y no corta', () => {
    const d = decidirOrientacion([v(0, 0, null), v(1, 1, 0.2), v(2, 0, 0.1)]);
    expect(d).toEqual({ i: 1, corta: false });
  });
});
