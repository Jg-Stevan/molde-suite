// Canal `rescatePalabraClave` sobre `zonasReescalables` (plan de autonomía F2b,
// fila #111): piso por campo (`confianzaOcrMinima`), cuota PROPIA para los
// identificadores de destino (`maxPalabrasClaveRescate`) con prioridad, y
// retrocompatibilidad EXACTA con los moldes que no declaran las claves nuevas.

import { describe, expect, test } from 'bun:test';
import { zonasReescalables, type ZonaReleible } from './reescala-zonas';
import type {
  CampoUniversal,
  MoldeUniversal,
  ResultadoCampoUniversal,
  ResultadoUniversal,
} from './universal-types';

function campoResultado(
  id: string,
  conf: number | null,
  estado: ResultadoCampoUniversal['estado'] = 'ok',
): ResultadoCampoUniversal {
  return {
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    estado,
    valor: estado === 'ok' ? 'X' : null,
    conf,
    rect: { x: 0.1, y: 0.2, w: 0.2, h: 0.02 },
    banderas: [],
  };
}

function campoDef(id: string, props: Partial<CampoUniversal> = {}): CampoUniversal {
  return {
    id,
    etiqueta: id,
    pagina: 1,
    tipo: 'texto',
    estrategia: 'zona_fija',
    zona: { x: 0.1, y: 0.2, w: 0.2, h: 0.02 },
    umbral: 0.03,
    obligatorio: true,
    ...props,
  };
}

function corrida(campos: ResultadoCampoUniversal[]): ResultadoUniversal {
  return {
    archivo: 'sintetico',
    paginas: [{ pagina: 1, ocr_conf: 0.8, campos }],
    total: campos.length,
    ok_count: campos.filter((c) => c.estado === 'ok').length,
    score: 0,
    pct_diligenciado: null,
    pct_lectura: null,
    obligatorios_faltantes: [],
    validaciones: [],
    requiere_revision: false,
    tiempos: { render_ms: 0, ocr_ms: 0, motor_ms: 0 },
  };
}

function molde(defs: CampoUniversal[], props: Partial<MoldeUniversal> = {}): MoldeUniversal {
  return {
    tipo: 'universal',
    version: '3.7.0',
    nombre: 'molde rescate',
    campos: defs,
    ...props,
  };
}

const ids = (...n: number[]): ResultadoCampoUniversal[] => n.map((i) => campoResultado(`c${i}`, 0.3));

describe('zonasReescalables — canal palabra clave (v3.7.0)', () => {
  test('retrocompat: molde sin claves nuevas ⇒ mismo resultado de siempre (tope 6, peor conf primero)', () => {
    const r = corrida(ids(1, 2, 3, 4, 5, 6, 7, 8));
    const m = molde(ids(1, 2, 3, 4, 5, 6, 7, 8).map((c) => campoDef(c.id)));
    const zonas = zonasReescalables(r, m);
    expect(zonas).toHaveLength(6);
    expect(zonas.every((z) => z.esIdentificadorDestino === undefined)).toBe(true);
  });

  test('piso por campo: conf 0.55 con confianzaOcrMinima 0.7 entra; 0.6 sin declaración no', () => {
    const r = corrida([campoResultado('alto', 0.55), campoResultado('medio', 0.6)]);
    const m = molde([
      campoDef('alto', { confianzaOcrMinima: 0.7 }),
      campoDef('medio'),
    ]);
    const zonasIds = zonasReescalables(r, m).map((z) => z.id);
    expect(zonasIds).toEqual(['alto']);
  });

  test('cuota propia: los identificadores entran AUNQUE seis zonas peores llenen el tope general', () => {
    const r = corrida([...ids(1, 2, 3, 4, 5, 6, 7, 8), campoResultado('numero_recibo', 0.6)]);
    const m = molde(
      [
        ...ids(1, 2, 3, 4, 5, 6, 7, 8).map((c) => campoDef(c.id)),
        campoDef('numero_recibo', {
          esIdentificadorDestino: true,
          normalizador: 'alfanumerico_mayus',
          confianzaOcrMinima: 0.7,
        }),
      ],
      { maxPalabrasClaveRescate: 1 },
    );
    const zonas = zonasReescalables(r, m);
    expect(zonas[0].id).toBe('numero_recibo');
    expect(zonas[0].esIdentificadorDestino).toBe(true);
    expect(zonas[0].normalizador).toBe('alfanumerico_mayus');
    expect(zonas).toHaveLength(1 + 6); // cuota propia + tope general intacto
  });

  test('la cuota corta por necesidad: peor confianza primero ENTRE los identificadores', () => {
    const r = corrida([
      campoResultado('clave_a', 0.55),
      campoResultado('clave_b', 0.4),
      campoResultado('clave_c', 0.62),
    ]);
    const m = molde(
      [
        campoDef('clave_a', { esIdentificadorDestino: true, confianzaOcrMinima: 0.7 }),
        campoDef('clave_b', { esIdentificadorDestino: true, confianzaOcrMinima: 0.7 }),
        campoDef('clave_c', { esIdentificadorDestino: true, confianzaOcrMinima: 0.7 }),
      ],
      { maxPalabrasClaveRescate: 2 },
    );
    // La cuota RESERVA cupos (b y a entran primero por gravedad ENTRE claves);
    // el identificador excedente (c) no se excluye: compite por el tope general
    // como cualquier zona (semántica de cuota reservada, no de veto).
    expect(zonasReescalables(r, m).map((z) => z.id)).toEqual(['clave_b', 'clave_a', 'clave_c']);
  });

  test('identificador SIN cuota declarada obtiene la cuota DOCUMENTADA (3)', () => {
    // El default del contrato es 3: el molde marca el identificador sin declarar
    // cuota y aún así entra por su cuota reservada, por encima del tope general.
    const r = corrida([...ids(1, 2, 3, 4, 5, 6, 7, 8), campoResultado('clave', 0.4)]);
    const m = molde([
      ...ids(1, 2, 3, 4, 5, 6, 7, 8).map((c) => campoDef(c.id)),
      campoDef('clave', { esIdentificadorDestino: true, confianzaOcrMinima: 0.5 }),
    ]);
    const zonas = zonasReescalables(r, m);
    expect(zonas[0].id).toBe('clave');
    expect(zonas[0].esIdentificadorDestino).toBe(true);
    expect(zonas).toHaveLength(1 + 6);
  });

  test('estado no-ok entra sin importar la conf, como siempre', () => {
    const r = corrida([campoResultado('roto', null, 'no_encontrado')]);
    const m = molde([campoDef('roto')]);
    expect(zonasReescalables(r, m).map((z) => z.id)).toEqual(['roto']);
  });
});
