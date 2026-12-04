// v3.4.0 (plan §O fase 3) — tests de RESPALDOS entre campos.
// La regla de oro: nunca inventar. Si la transformación no deriva un valor
// VÁLIDO (checksum, gramática completa), el destino no se toca.

import { describe, expect, test } from 'bun:test';
import {
  aplicarRespaldos,
  equivalenRespaldo,
  numeroDeTexto,
} from './respaldos';
import type { RespaldoMolde, ResultadoCampoUniversal } from './universal-types';

function fila(
  id: string,
  parcial: Partial<ResultadoCampoUniversal> = {},
): ResultadoCampoUniversal {
  return {
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor: null,
    conf: 0.9,
    rect: null,
    crop: null,
    crop_dims: null,
    fuente: 'ancla',
    banderas: [],
    ...parcial,
  } as ResultadoCampoUniversal;
}

const respaldoImporte: RespaldoMolde = {
  id: 'importe_desde_letras',
  origen: ['importe_texto'],
  destino: 'importe',
  transformacion: 'importe_letras',
  modo: 'sustituir_si_falta',
};

describe('importe_letras — respaldo del importe (recibo real)', () => {
  test('línea MIXTA «1.250,00 € (mil doscientos cincuenta euros)» → 1250,00', () => {
    // La línea medida del recibo llega mezclada: numeroDeTexto exige el texto
    // COMPLETO como cifra o como letras y devuelve null con la mezcla.
    const campos = [
      fila('importe_texto', { valor: '1.250,00 € (mil doscientos cincuenta euros)', conf: 0.93 }),
      fila('importe', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    const traza = aplicarRespaldos([respaldoImporte], campos);
    expect(traza[0].aplicado).toBe(true);
    expect(campos[1].valor).toBe('1250,00');
    expect(campos[1].estado).toBe('ok');
    expect(campos[1].origen).toBe('respaldo');
    expect(campos[1].respaldo_de).toEqual(['importe_texto']);
    expect(campos[1].banderas).toContain('respaldo_sustituye');
  });

  test('importe SOLO en letras → 1250,00 con la confianza de la fuente', () => {
    const campos = [
      fila('importe_texto', { valor: 'mil doscientos cincuenta euros', conf: 0.8 }),
      fila('importe', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    aplicarRespaldos([respaldoImporte], campos);
    expect(campos[1].valor).toBe('1250,00');
    expect(campos[1].conf).toBe(0.8);
  });

  test('destino ya leído → NO se sustituye (motivo destino_ya_leido)', () => {
    const campos = [
      fila('importe_texto', { valor: 'mil doscientos cincuenta euros' }),
      fila('importe', { valor: '1250,00' }),
    ];
    const traza = aplicarRespaldos([respaldoImporte], campos);
    expect(traza[0].aplicado).toBe(false);
    expect(traza[0].motivo).toBe('destino_ya_leido');
    expect(campos[1].origen).toBeUndefined();
  });

  test('fuente sin valor transformable → no se inventa y la traza lo dice', () => {
    const campos = [
      fila('importe_texto', { valor: 'ilegible' }),
      fila('importe', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    const traza = aplicarRespaldos([respaldoImporte], campos);
    expect(traza[0].valor).toBeNull();
    expect(campos[1].valor).toBeNull();
  });

  test('origen que el motor NO afirmó → el derivado queda en revisión, no en `ok`', () => {
    // Medido en el lote del comprobante de entrega: `calle` en requiere_revision
    // (conf 0,21) alimentaba `numero_direccion`, que salía `ok` sin evidencia propia.
    const campos = [
      fila('calle', { valor: 'CALLE MAYOR Nº 15, 2ºB', estado: 'requiere_revision', conf: 0.21 }),
      fila('numero', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    const rb: RespaldoMolde = {
      id: 'nro', origen: ['calle'], destino: 'numero',
      transformacion: 'nro_desde_calle', modo: 'sustituir_si_falta', obligatorio: true,
    };
    aplicarRespaldos([rb], campos);
    expect(campos[1].valor).toBe('15');
    expect(campos[1].estado).toBe('requiere_revision');
    expect(campos[1].banderas).toContain('valor_de_respaldos');
  });

  test('origen `ok` → el derivado sí se afirma y NO carga la bandera de inferencia', () => {
    const campos = [
      fila('calle', { valor: 'CALLE MAYOR Nº 15, 2ºB', estado: 'ok', conf: 0.93 }),
      fila('numero', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    const rb: RespaldoMolde = {
      id: 'nro', origen: ['calle'], destino: 'numero',
      transformacion: 'nro_desde_calle', modo: 'sustituir_si_falta', obligatorio: true,
    };
    aplicarRespaldos([rb], campos);
    expect(campos[1].estado).toBe('ok');
    expect(campos[1].banderas).toContain('respaldo_sustituye');
    expect(campos[1].banderas).not.toContain('valor_de_respaldos');
  });
});

describe('modo corroborar — discrepancia jamás se resuelve en silencio', () => {
  const corroborar: RespaldoMolde = { ...respaldoImporte, modo: 'corroborar' };

  test('coincide → bandera respaldo_corroborado y estado intacto', () => {
    const campos = [
      fila('importe_texto', { valor: 'mil doscientos cincuenta euros' }),
      fila('importe', { valor: '1250,00' }),
    ];
    const traza = aplicarRespaldos([corroborar], campos);
    expect(traza[0].corroborado).toBe(true);
    expect(campos[1].banderas).toContain('respaldo_corroborado');
    expect(campos[1].estado).toBe('ok');
  });

  test('discrepa → respaldo_discrepa + requiere_revision (sin elegir un lado)', () => {
    const campos = [
      fila('importe_texto', { valor: 'mil doscientos cincuenta euros' }),
      fila('importe', { valor: '1350,00' }),
    ];
    const traza = aplicarRespaldos([corroborar], campos);
    expect(traza[0].corroborado).toBe(false);
    expect(campos[1].banderas).toContain('respaldo_discrepa');
    expect(campos[1].estado).toBe('requiere_revision');
    expect(campos[1].valor).toBe('1350,00'); // jamás pisa la lectura
  });
});

describe('transformaciones del contrato', () => {
  const aplicar = (transformacion: RespaldoMolde['transformacion'], textos: string[]) => {
    const campos = [
      fila('origen', { valor: textos[0] }),
      fila('destino', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    aplicarRespaldos(
      [{ id: 't', origen: ['origen'], destino: 'destino', transformacion, modo: 'sustituir_si_falta' }],
      campos,
    );
    return campos[1].valor as string | null;
  };

  test('iban válido (mod-97) se agrupa en bloques de 4; inválido → null', () => {
    expect(aplicar('iban', ['ES91 2100 0418 4502 0005 1332'])).toBe('ES91 2100 0418 4502 0005 1332');
    expect(aplicar('iban', ['ES00 1234 5678 9012 3456 7890'])).toBeNull();
  });

  test('fecha_mes_anio: DD/MM/AAAA y «D de mes de AAAA» → AAAA-MM', () => {
    expect(aplicar('fecha_mes_anio', ['05/02/2026'])).toBe('2026-02');
    expect(aplicar('fecha_mes_anio', ['02 de febrero de 2026'])).toBe('2026-02');
  });

  test('nro_desde_calle: «CALLE MAYOR Nº 15, 2ºB» → 15', () => {
    expect(aplicar('nro_desde_calle', ['CALLE MAYOR Nº 15, 2ºB'])).toBe('15');
  });

  test('nro_desde_calle: el par hifado es UN número (no la mitad)', () => {
    // «34» a secas es dato inventado: la mitad de la casa, presentada como valor.
    expect(aplicar('nro_desde_calle', ['Carrera 99 # 40-51'])).toBe('40-51');
    expect(aplicar('nro_desde_calle', ['Calle 7 B # 21-43'])).toBe('21-43');
    expect(aplicar('nro_desde_calle', ['CALLE 7 B NRO. 21-43'])).toBe('21-43');
  });

  test('nro_desde_calle: una fecha no se toma por número de casa', () => {
    expect(aplicar('nro_desde_calle', ['Calle 12 de 2026-01'])).toBe('12');
  });

  test('identidad_alterna: DNI con letra correcta sí, letra corrupta no', () => {
    expect(aplicar('identidad_alterna', ['12345678-Z'])).toBe('12345678Z');
    expect(aplicar('identidad_alterna', ['12345678-A'])).toBeNull();
  });

  test('documento_desde_texto: REC-2026-0157 se normaliza', () => {
    expect(aplicar('documento_desde_texto', ['REC/2026/0157'])).toBe('REC-2026-0157');
  });
});

describe('primitivas', () => {
  test('numeroDeTexto: cifra española, cifra simple y letras', () => {
    expect(numeroDeTexto('1.250,00')).toBe(1250);
    expect(numeroDeTexto('1350,50')).toBe(1350.5);
    expect(numeroDeTexto('mil doscientos cincuenta euros')).toBe(1250);
    expect(numeroDeTexto('ilegible')).toBeNull();
  });

  test('equivalenRespaldo: mismo número en letras y cifra es equivalencia', () => {
    expect(equivalenRespaldo('1250,00', 'mil doscientos cincuenta euros')).toBe(true);
    expect(equivalenRespaldo('1250,00', '1350,00')).toBe(false);
  });
});

describe('regla 7 — un destino que perdió SU ancla no cierra `ok`, por fiable que sea el origen', () => {
  // Medido el 2026-12-04 corriendo el arnés sobre el corpus: `numero_direccion` del
  // comprobante salía `ok` (conf 0,74) con `ancla_no_encontrada` + `respaldo_sustituye`.
  // La guarda de 2026-12-03 no lo tocaba porque su criterio es el estado del ORIGEN, y
  // el origen (`calle`) estaba `ok`. Lo que faltaba aquí no es evidencia del origen: es
  // la POSICIÓN del destino, que el motor nunca encontró. Un `ok` así afirma que el valor
  // está donde el papel no dice que esté.
  const rb: RespaldoMolde = {
    id: 'nro', origen: ['calle'], destino: 'numero',
    transformacion: 'nro_desde_calle', modo: 'sustituir_si_falta', obligatorio: true,
  };

  test('origen `ok` + destino sin ancla → `requiere_revision` con la bandera nombrada', () => {
    const campos = [
      fila('calle', { valor: 'CALLE MAYOR Nº 15, 2ºB', estado: 'ok', conf: 0.93 }),
      fila('numero', {
        estado: 'no_encontrado', valor: null, conf: null, banderas: ['ancla_no_encontrada'],
      }),
    ];
    const traza = aplicarRespaldos([rb], campos);
    expect(traza[0].aplicado).toBe(true);
    expect(campos[1].valor).toBe('15'); // la lectura se conserva: se revisa, no se borra
    expect(campos[1].estado).toBe('requiere_revision');
    expect(campos[1].banderas).toContain('respaldo_sin_ancla_propia');
    expect(campos[1].banderas).toContain('respaldo_sustituye');
    expect(campos[1].origen).toBe('respaldo');
  });

  test('coste cero en el camino normal: destino sin lectura pero con su rótulo hallado → `ok`', () => {
    // `no_encontrado` con banda vacía NO implica ancla perdida: ahí el respaldo sí afirma.
    const campos = [
      fila('calle', { valor: 'CALLE MAYOR Nº 15, 2ºB', estado: 'ok', conf: 0.93 }),
      fila('numero', { estado: 'no_encontrado', valor: null, conf: null, banderas: [] }),
    ];
    aplicarRespaldos([rb], campos);
    expect(campos[1].estado).toBe('ok');
    expect(campos[1].banderas).not.toContain('respaldo_sin_ancla_propia');
  });

  test('invariante de integración: ningún `ok` saliente carga `ancla_no_encontrada`', () => {
    const campos = [
      fila('calle', { valor: 'CALLE MAYOR Nº 15, 2ºB', estado: 'ok', conf: 0.93 }),
      fila('numero', { estado: 'no_encontrado', valor: null, conf: null, banderas: ['ancla_no_encontrada'] }),
      fila('piso', { estado: 'no_encontrado', valor: null, conf: null, banderas: ['ancla_no_encontrada'] }),
      fila('dpto', { estado: 'no_encontrado', valor: null, conf: null }),
    ];
    aplicarRespaldos(
      [rb, { ...rb, id: 'piso', destino: 'piso' }, { ...rb, id: 'dpto', destino: 'dpto' }],
      campos,
    );
    const sucios = campos.filter(
      (c) => c.estado === 'ok' && c.banderas.includes('ancla_no_encontrada'),
    );
    expect(sucios.map((c) => c.id)).toEqual([]);
  });
});