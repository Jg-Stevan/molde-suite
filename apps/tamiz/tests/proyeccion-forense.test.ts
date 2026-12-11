/// <reference types="bun-types" />
// Ronda #37 (F1.3): LA PROYECCIÓN DEL PUENTE.
//
// El informe de auditoría no pudo leer desde la app qué había decidido el motor
// porque `resumir`/`filasDeCampos` se quedaban con 11 claves y tiraban el resto: la
// corrida D/F emitió `fuente=tinta`, `ratio=0,047`, un rect de 0,800 de ancho y
// `ancla_no_encontrada` ×2, y nada de eso llegaba al acta. Este test fija el contrato
// de supervivencia: lo que el motor mide llega, lo que el acta no declaró NO se cuela,
// y ningún número se inventa cuando el motor no lo dio.
//
// Ejecutar desde apps/tamiz: bun test tests/proyeccion-forense.test.ts

import { describe, expect, test } from 'bun:test';

import { PISO_TINTA_FIRMA } from '@molde-suite/scanner-core/molde/universal-engine';
import { resumir } from '@/lib/documento/molde/evaluacion';
import type {
  MoldeUniversal,
  ResultadoCampoUniversal,
  ResultadoUniversal,
} from '@molde-suite/scanner-core/molde/universal-types';

function campo(p: Partial<ResultadoCampoUniversal> & { id: string }): ResultadoCampoUniversal {
  return {
    etiqueta: p.id,
    pagina: 1,
    tipo: 'firma',
    valor: null,
    estado: 'ok',
    conf: null,
    banderas: [],
    ...p,
  } as ResultadoCampoUniversal;
}

function corrida(
  campos: ResultadoCampoUniversal[],
  pagina: Partial<ResultadoUniversal['paginas'][number]> = {},
  extra: Partial<ResultadoUniversal> = {},
): ResultadoUniversal {
  return {
    total: campos.length,
    ok_count: campos.filter((c) => c.estado === 'ok').length,
    score: 0,
    requiere_revision: false,
    obligatorios_faltantes: [],
    tiempos: { render_ms: 10, ocr_ms: 20, motor_ms: 30 },
    paginas: [{ pagina: 1, ocr_conf: 0.8, campos, ...pagina }],
    ...extra,
  } as unknown as ResultadoUniversal;
}

const MOLDE = {
  nombre: 'Recibo de pago',
  campos: [
    { id: 'firma_izq', etiqueta: 'Firma izquierda', tipo: 'firma', umbral: 0.02 },
    { id: 'firma_der', etiqueta: 'Firma derecha', tipo: 'firma' },
    { id: 'concepto', etiqueta: 'Concepto', tipo: 'texto' },
  ],
  herencia: { firma: { umbral: 0.03 }, texto: { umbral: 0.04 } },
} as unknown as MoldeUniversal;

const fila = (res: ReturnType<typeof resumir>, id: string) =>
  res.campos?.find((c) => c.id === id);

describe('proyección del puente: las cifras del motor sobreviven', () => {
  const res = resumir(
    MOLDE,
    corrida([
      campo({
        id: 'firma_izq',
        estado: 'ok',
        fuente: 'tinta',
        ratio: 0.047,
        ratio_rect: 0.031,
        negro_rect: 0.08,
        negro_banda: 0.971,
        rect: { x: 0.095, y: 0.751, w: 0.8, h: 0.138 },
        rect_muestra: { x: 0.1, y: 0.76, w: 0.4, h: 0.12 },
        candidatos: [{ x: 0.2, y: 0.8, w: 0.1, h: 0.05, area: 0.001 }],
        banderas: ['rubrica_detectada', 'ancla_no_encontrada'],
      }),
      campo({
        id: 'firma_der',
        estado: 'requiere_revision',
        fuente: 'referencia',
        aproximada: true,
        conf: 0.6,
        rect: { x: 0.499, y: 0.816, w: 0.381, h: 0.086 },
        banderas: ['ancla_no_encontrada', 'arnes_geometria_insuficiente'],
      }),
      campo({ id: 'concepto', tipo: 'texto', estado: 'ok', valor: 'Anticipo', conf: 0.94 }),
    ]),
  );

  test('`fuente:tinta` no se pierde en el cast (era el caso que cegaba el diagnóstico)', () => {
    expect(fila(res, 'firma_izq')?.fuente).toBe('tinta');
  });

  test('ratio medido + umbral EFECTIVO r23: la firma publica el piso del motor, no el del molde', () => {
    expect(fila(res, 'firma_izq')?.ratio).toBe(0.047);
    expect(fila(res, 'firma_izq')?.umbral).toBe(PISO_TINTA_FIRMA);
    expect(fila(res, 'firma_izq')?.umbral).not.toBe(0.02);
    expect(fila(res, 'firma_der')?.umbral ?? null).toBeNull();
    // `tinta` (booleano) sigue siendo lo que pinta el overlay: convive con `ratio`.
    expect(fila(res, 'firma_izq')?.tinta).toBe(true);
  });

  test('la medición bruta y la ubicación aproximada viajan al acta', () => {
    expect(fila(res, 'firma_izq')?.ratio_rect).toBe(0.031);
    expect(fila(res, 'firma_izq')?.negro_rect).toBe(0.08);
    // Ronda #35: el negro de la BANDA es LA cifra que negó el `ok`. Si el puente la
    // tira, en el teléfono solo se ve la bandera y no qué la superó (ronda #36, #74).
    expect(fila(res, 'firma_izq')?.negro_banda).toBe(0.971);
    expect(fila(res, 'firma_izq')?.rect_muestra).toEqual({ x: 0.1, y: 0.76, w: 0.4, h: 0.12 });
    expect(fila(res, 'firma_der')?.aproximada).toBe(true);
  });

  test('los candidatos se resumen a CUÁNTOS hay, no al array (el acta se persiste)', () => {
    expect(fila(res, 'firma_izq')?.candidatos).toBe(1);
  });

  test('#74 / diagnóstico 2026-12-07: el recorte viaja en tinta Y en texto', () => {
    const res2 = resumir(
      MOLDE,
      corrida([
        campo({ id: 'firma_izq', ratio: 0.07, crop: 'data:image/jpeg;base64,AAAA', crop_dims: [467, 147] }),
        campo({ id: 'concepto', tipo: 'texto', crop: 'data:image/jpeg;base64,BBBB', crop_dims: [600, 30] }),
      ]),
    );
    expect(fila(res2, 'firma_izq')?.crop).toBe('data:image/jpeg;base64,AAAA');
    expect(fila(res2, 'firma_izq')?.crop_dims).toEqual([467, 147]);
    // El diagnóstico de corrida necesita ver QUÉ recortó el motor para explicar
    // un fallo de texto («¿leyó la línea del emisor?»): el crop de texto ya no
    // se descarta, viaja con sus dimensiones reales.
    expect(fila(res2, 'concepto')?.crop).toBe('data:image/jpeg;base64,BBBB');
    expect(fila(res2, 'concepto')?.crop_dims).toEqual([600, 30]);
  });

  test('sin ratio no se inventan cifras: las claves ausentes quedan ausentes', () => {
    const concepto = fila(res, 'concepto');
    expect(concepto?.ratio).toBeUndefined();
    expect(concepto?.umbral).toBeUndefined();
    expect(concepto?.tinta).toBeUndefined();
    expect(concepto?.negro_banda).toBeUndefined();
    // Y sin candidatos / sin rect_muestra la clave se OMITE (no se escribe un
    // `null` que la UI tendría que distinguir de «medido y salió cero»).
    expect(fila(res, 'firma_der')?.candidatos).toBeUndefined();
    expect(fila(res, 'firma_der')?.rect_muestra).toBeUndefined();
  });

  test('un campo no-firma sin umbral hereda el del tipo; la firma ya no hereda (r23)', () => {
    const res2 = resumir(
      MOLDE,
      corrida([
        campo({ id: 'firma_der', ratio: 0.05, fuente: 'tinta' }),
        campo({ id: 'concepto', tipo: 'texto', ratio: 0.05, fuente: 'tinta' }),
      ]),
    );
    expect(fila(res2, 'firma_der')?.umbral).toBe(PISO_TINTA_FIRMA);
    expect(fila(res2, 'concepto')?.umbral).toBe(0.04);
  });
});

// Diagnóstico de corrida (2026-12-07): el puente medía las cifras del OCR y las
// dimensiones del lienzo y las tiraba. Sin ellas la pantalla no puede decir
// «leyó N líneas con confianza C» ni dibujar el mapa de cajas a escala.
describe('proyección del puente: extras del OCR y del lienzo', () => {
  test('ocrLineas/ocrConf/dimensiones/ocrMuestra llegan tal cual cuando hay medición', () => {
    const res = resumir(MOLDE, corrida([]), {
      ocrLineas: 22,
      ocrConf: 0.83,
      dimensiones: [1227, 1600],
      ocrMuestra: ['RECIBO DE PAGO', 'N.º REC-2026-0157'],
    });
    expect(res.ocrLineas).toBe(22);
    expect(res.ocrConf).toBe(0.83);
    expect(res.dimensiones).toEqual([1227, 1600]);
    expect(res.ocrMuestra).toEqual(['RECIBO DE PAGO', 'N.º REC-2026-0157']);
  });

  test('sin extras las claves se OMITEN: una acta vieja no se rellena con ceros', () => {
    const res = resumir(MOLDE, corrida([]));
    expect(res.ocrLineas).toBeUndefined();
    expect(res.ocrConf).toBeUndefined();
    expect(res.dimensiones).toBeUndefined();
    expect(res.ocrMuestra).toBeUndefined();
  });

  test('`ocrConf: null` es una MEDICIÓN del OCR (no reportó confianza), no ausencia', () => {
    const res = resumir(MOLDE, corrida([]), { ocrConf: null });
    expect('ocrConf' in res).toBe(true);
    expect(res.ocrConf).toBeNull();
  });
});

describe('proyección del puente: geometría de página', () => {
  const res = resumir(
    MOLDE,
    corrida([campo({ id: 'firma_izq', ratio: 0.05 })], {
      encuadre: { ex: 0.9, ey: 0.88, anclas: 4, origen: 'ratios' },
      arnes: {
        anclas: 5,
        confProyeccion: 0.72,
        rescatados: 2,
        residuo: 0.011,
        votosRef: 9,
        // Claves del motor que el contrato NO declara: no deben colarse en el acta.
        pesoTot: 12,
        pesoIn: 9,
        escala: { ex: 0.9, ey: 0.88 },
      },
      recorte: { recortada: true, lados: ['cuadro-inferior', 'inf-der'] },
    }, {
      motivo: {
        paginas: [1],
        buscadas: ['Firma', 'Recibo'],
        anclas_lectoras: { declaradas: 2, encontradas: 0 },
      },
    }),
  );

  test('encuadre, arnés y recorte llegan al acta', () => {
    expect(res.geometria?.encuadre).toEqual({ ex: 0.9, ey: 0.88, anclas: 4, origen: 'ratios' });
    expect(res.geometria?.arnes).toEqual({
      anclas: 5,
      confProyeccion: 0.72,
      rescatados: 2,
      residuo: 0.011,
      votosRef: 9,
    });
    expect(res.geometria?.recorte).toEqual({ recortada: true, lados: ['cuadro-inferior', 'inf-der'] });
    expect(res.geometria?.pagina).toBe(1);
  });

  test('lo que el contrato no declara NO se persiste (pesoTot/escala se quedan fuera)', () => {
    expect((res.geometria?.arnes as Record<string, unknown> | undefined)?.pesoTot).toBeUndefined();
    expect((res.geometria?.arnes as Record<string, unknown> | undefined)?.escala).toBeUndefined();
  });

  test('el motivo de «documento no identificado» viaja para poder nombrarlo en pantalla', () => {
    expect(res.geometria?.motivo?.buscadas).toEqual(['Firma', 'Recibo']);
    expect(res.geometria?.motivo?.anclas_lectoras).toEqual({ declaradas: 2, encontradas: 0 });
  });

  test('corrida sin geometría de página: geometria queda ausente, no vacía con ceros', () => {
    const limpio = resumir(MOLDE, {
      ...corrida([campo({ id: 'firma_izq', ratio: 0.05 })]),
      paginas: [{ pagina: 1, ocr_conf: null, campos: [campo({ id: 'firma_izq', ratio: 0.05 })] }],
    } as unknown as ResultadoUniversal);
    expect(limpio.geometria).toEqual({ pagina: 1 });
    expect(limpio.geometria?.encuadre).toBeUndefined();
    expect(limpio.geometria?.arnes).toBeUndefined();
  });
});
