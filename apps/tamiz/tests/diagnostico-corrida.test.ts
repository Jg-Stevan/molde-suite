/// <reference types="bun-types" />
// DIAGNÓSTICO DE CORRIDA (2026-12-07) — la pantalla que deja verificar el fallo.
//
// Fixture = la corrida real del recibo en el A56 (identificación 7/7, geometría
// sólida, 6/12 campos ok). Reglas que fija esta prueba:
//   · cada cifra sale de una clave del acta, nunca de una estimación;
//   · `null` se imprime «sin medición», jamás 0;
//   · las banderas viajan crudas COMPLETAS además de traducidas;
//   · el texto para el agente es determinista (sin reloj) y copiable.
//
// Los valores que el informe publicado no incluyó (conf de Forma/Fecha, nitidez
// y brillo) van como `null` cuando el contrato lo permite; nitidez/brillo son
// números porque `MetricasActa` los exige, pero ninguna prueba los afirma.
//
// Ejecutar desde apps/tamiz: bun test tests/diagnostico-corrida.test.ts

import { describe, expect, test } from 'bun:test';

import type {
  Documento,
  ResumenMoldeCampo,
  ResumenMoldeDocumento,
} from '@molde-suite/scanner-core/dominio/types';
import {
  cajasDelMapa,
  construirInforme,
  textoParaAgente,
} from '@/lib/documento/diagnostico/corrida';

const fila = (p: Partial<ResumenMoldeCampo> & { id: string }): ResumenMoldeCampo => ({
  etiqueta: p.id,
  tipo: 'texto',
  estado: 'ok',
  valor: null,
  conf: null,
  ...p,
});

const RECT_FORMA = { x: 0.239, y: 0.774, w: 0.1, h: 0.016 };

const CAMPOS: ResumenMoldeCampo[] = [
  fila({
    id: 'numero_recibo',
    etiqueta: 'N.º de recibo',
    tipo: 'texto',
    obligatorio: true,
    estado: 'requiere_revision',
    valor: 'REC-2026-0157',
    conf: 0.88,
    ratio: 0.212,
    fuente: 'ancla',
    rect: { x: 0.748, y: 0.178, w: 0.118, h: 0.009 },
    banderas: ['ancla_fuera_de_zona', 'rescate_sin_corroborar'],
  }),
  fila({
    id: 'datos_pagador',
    etiqueta: 'Datos del pagador',
    tipo: 'texto',
    obligatorio: true,
    estado: 'requiere_revision',
    // Medido: leyó la línea del EMISOR, no el pagador.
    valor: 'en calidad de Administradora. de la empresa Suministros',
    conf: 0.93,
    ratio: 0.041,
    fuente: 'arnes',
    rect: { x: 0.434, y: 0.195, w: 0.566, h: 0.048 },
    ancla_rect: { x: 0.16, y: 0.19, w: 0.2, h: 0.02 },
    banderas: ['ancla_no_encontrada', 'ancla_inferida'],
  }),
  fila({
    id: 'forma_pago',
    etiqueta: 'Forma de pago',
    tipo: 'texto',
    obligatorio: true,
    estado: 'requiere_revision',
    valor: '_ 05/02/2026',
    fuente: 'ancla',
    rect: RECT_FORMA,
    banderas: ['ancla_colision'],
  }),
  fila({
    id: 'fecha_pago',
    etiqueta: 'Fecha de pago',
    tipo: 'texto',
    obligatorio: true,
    estado: 'requiere_revision',
    valor: '05/02/2026',
    fuente: 'ancla',
    // El defecto medido: misma caja que Forma de pago.
    rect: RECT_FORMA,
    banderas: ['ancla_colision'],
  }),
  fila({
    id: 'firma_emisor',
    etiqueta: 'Firma emisor',
    tipo: 'firma',
    obligatorio: true,
    estado: 'requiere_revision',
    conf: null,
    fuente: 'tinta',
    rect: { x: 0.123, y: 0.506, w: 0.375, h: 0.05 },
    banderas: [
      'ancla_solo_textual',
      'forma_borrosa',
      'forma_sin_caja',
      'encuadre_ajustado',
      'ancla_colision',
    ],
  }),
  fila({
    id: 'firma_pagador',
    etiqueta: 'Firma pagador',
    tipo: 'firma',
    obligatorio: true,
    estado: 'requiere_revision',
    conf: null,
    fuente: 'tinta',
    rect: { x: 0.506, y: 0.34, w: 0.375, h: 0.05 },
    banderas: [
      'ancla_solo_textual',
      'forma_borrosa',
      'forma_sin_caja',
      'encuadre_ajustado',
      'ancla_colision',
    ],
  }),
  fila({
    id: 'fecha_emision',
    etiqueta: 'Fecha de emisión',
    valor: '02/02/2026',
    conf: 0.95,
    fuente: 'ancla',
    rect: { x: 0.6, y: 0.12, w: 0.2, h: 0.02 },
    crop: 'data:image/jpeg;base64,TEXTOCROP',
    crop_dims: [300, 28],
  }),
  fila({
    id: 'nombre_emisor',
    etiqueta: 'Nombre del emisor',
    valor: 'Suministros S.A.S.',
    conf: 0.94,
    fuente: 'ancla',
    rect: { x: 0.12, y: 0.1, w: 0.4, h: 0.02 },
  }),
  fila({
    id: 'concepto',
    etiqueta: 'Concepto',
    valor: 'Arriendo de equipos',
    conf: 0.92,
    fuente: 'ancla',
    rect: { x: 0.12, y: 0.3, w: 0.6, h: 0.03 },
  }),
  fila({
    id: 'valor',
    etiqueta: 'Valor',
    valor: '$ 1.450.000',
    conf: 0.9,
    fuente: 'ancla',
    rect: { x: 0.6, y: 0.7, w: 0.25, h: 0.02 },
  }),
  fila({
    id: 'ciudad',
    etiqueta: 'Ciudad',
    valor: 'Bogotá',
    conf: 0.91,
    fuente: 'ancla',
    rect: { x: 0.12, y: 0.9, w: 0.2, h: 0.02 },
  }),
  fila({
    id: 'telefono',
    etiqueta: 'Teléfono',
    valor: '601 742 8899',
    conf: 0.89,
    fuente: 'ancla',
    rect: { x: 0.6, y: 0.9, w: 0.2, h: 0.02 },
  }),
];

const OBLIGATORIOS_FALTANTES = [
  'N.º de recibo',
  'Datos del pagador',
  'Forma de pago',
  'Fecha de pago',
  'Firma emisor',
  'Firma pagador',
];

const EVALUACION: ResumenMoldeDocumento = {
  moldeNombre: 'Recibo de pago',
  total: 12,
  ok: 6,
  score: 50,
  requiereRevision: true,
  obligatoriosFaltantes: OBLIGATORIOS_FALTANTES,
  banderas: [
    'ancla_colision',
    'ancla_fuera_de_zona',
    'ancla_inferida',
    'ancla_no_encontrada',
    'ancla_solo_textual',
    'encuadre_ajustado',
    'forma_borrosa',
    'forma_sin_caja',
    'rescate_sin_corroborar',
  ],
  // Cifras de tiempos solo para satisfacer el contrato; ninguna prueba las afirma.
  tiempos: { render_ms: 214, ocr_ms: 1320, motor_ms: 402 },
  ocrLineas: 22,
  ocrConf: 0.86,
  dimensiones: [1227, 1600],
  ocrMuestra: ['RECIBO DE PAGO', 'N.º REC-2026-0157', 'Recibí de:'],
  identificado: true,
  ratioAnclas: 1,
  identificacionAnclas: {
    hits: 7,
    minimo: 3,
    encontradas: ['RECIBO', 'PAGO', 'RECIBÍ DE', 'N.º', 'FECHA', 'FIRMA', 'C.C.'],
    faltantes: [],
  },
  paginasDelMolde: 1,
  geometria: {
    pagina: 1,
    encuadre: { ex: 1.109, ey: 1.121, anclas: 8, origen: 'afin' },
    arnes: {
      anclas: 8,
      confProyeccion: 0.875,
      rescatados: 1,
      residuo: 0.00158,
      votosRef: 7,
    },
    recorte: { recortada: false },
  },
  campos: CAMPOS,
};

const ACTA: Documento = {
  id: 'acta-fixture',
  titulo: 'Recibo de pago',
  tipo: 'documento',
  pagina: null,
  candidatos: [],
  firmas: [],
  score: 50,
  status: 'DATOS_FALTANTES',
  rechazo: null,
  intento: 1,
  maxIntentos: 3,
  fuente: 'CAMARA',
  ocrTexto: 'RECIBO DE PAGO\nN.º REC-2026-0157\nRecibí de:',
  // Contraste 32/100 medido; nitidez/brillo son relleno del contrato.
  metricas: { sharpness: 61, brightness: 54, contrast: 32 },
  recortada: false,
  evaluacionMolde: EVALUACION,
};

const informe = construirInforme(ACTA, { versionMolde: '2.4.0' });
const campo = (id: string) => informe.campos.find((c) => c.id === id);

describe('resumen e identificación', () => {
  test('6/12, score 50 y los seis obligatorios faltantes tal como los emitió el motor', () => {
    expect(informe.hayMolde).toBe(true);
    expect(informe.versionMolde).toBe('2.4.0');
    expect(informe.resumen?.score).toBe(50);
    expect(informe.resumen?.ok).toBe(6);
    expect(informe.resumen?.total).toBe(12);
    expect(informe.resumen?.requiereRevision).toBe(true);
    expect(informe.resumen?.obligatoriosFaltantes).toEqual(OBLIGATORIOS_FALTANTES);
  });

  test('identificación 7/7 con mínimo 3 y ratio 1 (el papel SÍ se reconoció)', () => {
    expect(informe.identificacion).toEqual({
      identificado: true,
      ratioAnclas: 1,
      hits: 7,
      minimo: 3,
      encontradas: ['RECIBO', 'PAGO', 'RECIBÍ DE', 'N.º', 'FECHA', 'FIRMA', 'C.C.'],
      faltantes: [],
      ruta: 'anclas',
    });
  });
});

describe('captura, geometría y OCR medidos', () => {
  test('geometría y arnés conservan las cifras de la corrida', () => {
    const lineas = informe.captura.geometria.join(' | ');
    expect(lineas).toContain('×1.11 · la hoja ocupa 111 % del encuadre');
    expect(lineas).toContain('arnés: 8 anclas · conf 0.88 · rescatados 1 · residuo 0.002 · votos 7');
  });

  test('dimensiones, contraste y OCR salen del resumen, no de una estimación', () => {
    expect(informe.captura.dimensiones).toEqual([1227, 1600]);
    expect(informe.captura.metricas?.contrast).toBe(32);
    expect(informe.ocr.lineas).toBe(22);
    expect(informe.ocr.conf).toBe(0.86);
    expect(informe.ocr.ms).toBe(1320);
    expect(informe.ocr.muestra).toEqual(['RECIBO DE PAGO', 'N.º REC-2026-0157', 'Recibí de:']);
    expect(informe.ocr.muestraFuente).toBe('resumen');
    // El texto completo sale del acta tal cual: la UI no lo recompone.
    expect(informe.ocr.textoCompleto).toBe(ACTA.ocrTexto);
  });

  test('no falta ninguna procedencia en esta acta', () => {
    expect(informe.faltantes).toEqual([]);
  });
});

describe('campos fallones: los datos llegan completos y crudos', () => {
  test('N.º de recibo conserva valor, banderas, rect, conf y ratio', () => {
    const c = campo('numero_recibo');
    expect(c?.valorTexto).toBe('REC-2026-0157');
    expect(c?.banderas).toEqual(['ancla_fuera_de_zona', 'rescate_sin_corroborar']);
    expect(c?.rect).toEqual({ x: 0.748, y: 0.178, w: 0.118, h: 0.009 });
    expect(c?.conf).toBe(0.88);
    expect(c?.ratio).toBe(0.212);
    // La bandera se traduce sin ocultar el identificador crudo.
    expect(c?.banderasLegibles).toContain('el ancla cayó fuera de su zona');
    expect(c?.causa).toContain('el valor rescatado no lo corrobora');
  });

  test('Datos del pagador expone que se leyó la línea del emisor', () => {
    const c = campo('datos_pagador');
    expect(c?.valorTexto).toBe('en calidad de Administradora. de la empresa Suministros');
    expect(c?.fuente).toBe('arnes');
    expect(c?.fuenteLegible).toBe('proyectada por arnés');
    expect(c?.motivos).toEqual(['ancla_no_encontrada']);
    expect(c?.causa).toBe('ancla no encontrada');
  });

  test('Forma y Fecha de pago conservan su rect compartido y su confianza sin medir', () => {
    for (const id of ['forma_pago', 'fecha_pago']) {
      const c = campo(id);
      expect(c?.rect).toEqual(RECT_FORMA);
      expect(c?.conf).toBeNull();
      expect(c?.banderas).toEqual(['ancla_colision']);
    }
    expect(campo('forma_pago')?.valorTexto).toBe('_ 05/02/2026');
    expect(campo('fecha_pago')?.valorTexto).toBe('05/02/2026');
  });

  test('las banderas repetidas del motor no se colapsan (el acta las emitió dos veces)', () => {
    // Medido 2026-12-07: `patron_no_cumple` llegó duplicada y el visor reventaba
    // por keys React. El dato se conserva completo; el render usa índice.
    const mini = construirInforme({
      ...ACTA,
      evaluacionMolde: {
        ...EVALUACION,
        campos: [
          fila({
            id: 'dup',
            etiqueta: 'Campo duplicado',
            estado: 'requiere_revision',
            conf: 0.4,
            banderas: ['patron_no_cumple', 'patron_no_cumple'],
            rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.02 },
          }),
        ],
      },
    });
    expect(mini.campos[0]?.banderas).toEqual(['patron_no_cumple', 'patron_no_cumple']);
    expect(mini.textoAgente).toContain('banderas=patron_no_cumple|patron_no_cumple');
  });
});

describe('verificaciones automáticas (derivadas)', () => {
  test('detecta el rect duplicado de Forma/Fecha con las claves exactas', () => {
    const dup = informe.verificaciones.find((v) => v.codigo === 'RECT_DUPLICADO');
    expect(dup).toBeDefined();
    expect(dup?.detalle).toContain('Forma de pago, Fecha de pago');
    expect(dup?.detalle).toContain('0.239,0.774,0.100,0.016');
    expect(dup?.campos).toEqual(['forma_pago', 'fecha_pago']);
  });

  test('las firmas sin crop producen aviso de falta de prueba visual', () => {
    const sin = informe.verificaciones.filter((v) => v.codigo === 'TINTA_SIN_RECORTE');
    expect(sin.map((v) => v.campos?.[0]).sort()).toEqual(['firma_emisor', 'firma_pagador']);
  });

  test('las seis filas fallonas aparecen en CAUSAS, con motivos crudos', () => {
    expect(informe.causas.map((c) => c.id).sort()).toEqual([
      'datos_pagador',
      'fecha_pago',
      'firma_emisor',
      'firma_pagador',
      'forma_pago',
      'numero_recibo',
    ]);
    const firma = informe.causas.find((c) => c.id === 'firma_emisor');
    expect(firma?.motivos).toEqual(['forma_sin_caja']);
    expect(firma?.causa).toBe('trazo sin recuadro que lo acote');
  });

  test('un obligatorio faltante sin fila se señala en vez de silenciarse', () => {
    const mini = construirInforme({
      ...ACTA,
      evaluacionMolde: {
        ...EVALUACION,
        campos: CAMPOS,
        obligatoriosFaltantes: ['Rótulo inexistente'],
      },
    });
    expect(mini.verificaciones.some((v) => v.codigo === 'FALTANTE_SIN_FILA')).toBe(true);
  });
});

describe('texto para el agente', () => {
  test('es idéntico en dos corridas: sin reloj ni orden inestable', () => {
    const a = textoParaAgente(informe);
    const b = textoParaAgente(construirInforme(ACTA, { versionMolde: '2.4.0' }));
    expect(a).toBe(b);
    expect(a).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  test('cada cifra publicada se puede rastrear a un campo del acta', () => {
    const texto = informe.textoAgente;
    expect(texto).toContain('rect=(0.748, 0.178, 0.118, 0.009)');
    expect(texto).toContain('conf=0.88 ratio=0.212');
    expect(texto).toContain('conf=0.93 ratio=0.041');
    expect(texto).toContain('N.º de recibo');
    expect(texto).toContain('REC-2026-0157');
  });

  test('una firma sin confianza dice «sin medición» y no fabrica un 0', () => {
    const texto = informe.textoAgente;
    const firma = campo('firma_emisor');
    expect(firma?.conf).toBeNull();
    expect(firma?.crop).toBeNull();
    expect(texto).toContain('conf=sin medición ratio=sin medición');
    expect(texto).toContain('crop=sin recorte');
    expect(texto).not.toContain('conf=0.00');
  });

  test('una bandera desconocida sale cruda (no se inventa traducción)', () => {
    const mini = construirInforme({
      ...ACTA,
      evaluacionMolde: {
        ...EVALUACION,
        campos: [
          fila({
            id: 'raro',
            etiqueta: 'Campo raro',
            estado: 'requiere_revision',
            banderas: ['bandera_misteriosa'],
            rect: { x: 0.1, y: 0.1, w: 0.1, h: 0.1 },
          }),
        ],
      },
    });
    expect(mini.campos[0]?.banderasLegibles).toEqual(['bandera_misteriosa']);
    expect(mini.textoAgente).toContain('bandera_misteriosa');
  });
});

describe('acta sin corrida de molde', () => {
  test('no lanza, no inventa filas y lo dice en el texto', () => {
    const vacio = construirInforme({
      status: 'DATOS_FALTANTES',
      evaluacionMolde: null,
      recortada: false,
    });
    expect(vacio.hayMolde).toBe(false);
    expect(vacio.resumen).toBeNull();
    expect(vacio.campos).toEqual([]);
    expect(vacio.causas).toEqual([]);
    expect(vacio.verificaciones).toEqual([]);
    expect(vacio.textoAgente).toContain('SIN CORRIDA DE MOLDE');
    expect(cajasDelMapa(vacio)).toEqual([]);
  });
});

describe('v2.7.0 — veredicto de aceptación explicable', () => {
  const ev = (extra: Partial<ResumenMoldeDocumento> = {}): ResumenMoldeDocumento => ({
    moldeNombre: 'RECIBO DE PAGO',
    total: 2,
    ok: 2,
    score: 100,
    requiereRevision: false,
    obligatoriosFaltantes: [],
    banderas: [],
    tiempos: { render_ms: 0, ocr_ms: 0, motor_ms: 0 },
    campos: [
      fila({ id: 'a', etiqueta: 'A', obligatorio: true, estado: 'ok', valor: '1' }),
      fila({ id: 'b', etiqueta: 'B', obligatorio: true, estado: 'ok', valor: '2' }),
    ],
    politica: { scoreMinimo: 85, autoGuardado: true },
    ...extra,
  });

  test('ENVIADA + score sobre el mínimo del molde → APTO', () => {
    const inf = construirInforme({ status: 'ENVIADA', evaluacionMolde: ev(), recortada: false });
    expect(inf.aceptacion?.apto).toBe(true);
    expect(inf.aceptacion?.scoreMinimo).toBe(85);
    expect(inf.textoAgente).toContain('veredicto=APTO');
  });

  test('no ENVIADA → REVISAR con razones medidas', () => {
    const inf = construirInforme({
      status: 'DATOS_FALTANTES',
      evaluacionMolde: ev({ score: 75, requiereRevision: true, obligatoriosFaltantes: ['Firma pagador'] }),
      recortada: false,
    });
    expect(inf.aceptacion?.apto).toBe(false);
    expect(inf.aceptacion?.razones.join(' | ')).toContain('Firma pagador');
    expect(inf.aceptacion?.razones.join(' | ')).toContain('score 75%');
    expect(inf.textoAgente).toContain('veredicto=REVISAR');
  });

  test('advertencia (validación no bloqueante) se lista sin bloquear', () => {
    const inf = construirInforme({
      status: 'ENVIADA',
      evaluacionMolde: ev({
        campos: [
          fila({
            id: 'a',
            etiqueta: 'A',
            obligatorio: true,
            estado: 'ok',
            valor: '1',
            banderas: ['validacion_advertencia'],
          }),
        ],
        total: 1,
        ok: 1,
      }),
      recortada: false,
    });
    expect(inf.aceptacion?.apto).toBe(true);
    expect(inf.aceptacion?.advertencias.length).toBe(1);
  });
});
