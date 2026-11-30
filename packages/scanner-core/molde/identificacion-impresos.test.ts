// v3.4.0 (plan §O fase 2) — IDENTIFICACIÓN de los impresos por sus anclas
// EXCLUSIVAS (especificaciones de recibo de pago y comprobante de entrega:
// «si aparecen ≥2 de estas frases, el documento es este papel»).
//
// Las anclas de los moldes de prueba ESPEJAN los v1.5.0 de
// apps/tamiz/public/moldes, retirados el 2026-11-29: al rehacer los moldes hay que
// volver a espejar sus anclas aquí (el test no lee los .json, reproduce su texto);
// aquí se prueba la lógica de conteo contra OCR sintético degradado, que es
// lo que el router ve en fotos reales: ordinales leídos como «N.9», tildes
// perdidas, frases cortadas entre líneas.

import { describe, expect, test } from 'bun:test';
import {
  anclaIdentificacionPresente,
  evaluarIdentificacion,
  moldesIdentificados,
} from './identificacion-molde';
import type { LineaOcr } from './ocr-tipos';
import type { MoldeUniversal } from './universal-types';

function linea(texto: string, y = 100): LineaOcr {
  return {
    texto,
    bbox: [50, y, 50 + texto.length * 10, y + 24],
    palabras: texto.split(' ').map((t, i) => ({
      texto: t,
      conf: 0.9,
      bbox: [50 + i * 60, y, 50 + (i + 1) * 60, y + 24],
    })),
  };
}

function molde(
  nombre: string,
  anclas: { texto: string; variantes?: string[] }[],
  minimo = 2,
): MoldeUniversal {
  return {
    tipo: 'universal',
    version: '1.5.0',
    nombre,
    documento: nombre,
    idioma: 'es',
    campos: [
      {
        id: 'titulo',
        etiqueta: 'Título',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'ancla_relativa',
        zona: { x: 0, y: 0, w: 0.2, h: 0.02 },
        obligatorio: true,
        ancla: { texto: 'TITULO' },
      },
    ],
    identificacion: { anclas, minimo, pagina: 1 },
  } as MoldeUniversal;
}

const MOLDE_RECIBO = molde('recibo_pago', [
  { texto: 'N.º Recibo', variantes: ['N.9 Recibo', 'Nº Recibo', 'No. Recibo'] },
  { texto: 'Recibí de', variantes: ['Recibi de'] },
  { texto: 'La suma de' },
  { texto: 'En concepto de' },
  { texto: 'Forma de pago' },
]);

const MOLDE_COMPROBANTE = molde('comprobante_entrega', [
  {
    texto: 'DATOS DEL COMPRADOR',
    variantes: [
      'DATOS DEL COMPRADOR (O PERSONA AUTORIZADA PARA RECIBIR LA MERCANCÍA)',
      'PERSONA AUTORIZADA PARA RECIBIR LA MERCANCÍA',
    ],
  },
  { texto: 'DATOS DE LA COMPRA' },
  { texto: 'N.º Operación', variantes: ['N.9 Operacion', 'Nº Operación', 'No. Operación', 'Operación'] },
  { texto: 'Firma del comprador o autorizado', variantes: ['Firma del comprador'] },
  { texto: 'Al firmar el comprobante declaro' },
  { texto: 'En caso de contracargos', variantes: ['IMPORTANTE: En caso de contracargos'] },
]);

const OCR_RECIBO: LineaOcr[] = [
  linea('RECIBO DE PAGO', 100),
  linea('Fecha: 02 de febrero de 2026', 160),
  linea('N.9 Recibo: REC-2026-0157', 200),
  linea('Recibi de: Empresa Ejemplo SL', 260),
  linea('La suma de: 1.250,00 EUR (mil doscientos cincuenta euros)', 320),
  linea('En concepto de: Servicios profesionales', 380),
  linea('Forma de pago: Transferencia bancaria', 460),
  linea('Fecha de pago: 05/02/2026', 500),
].map((l, i) => linea(l.texto, 100 + i * 40));

const OCR_COMPROBANTE: LineaOcr[] = [
  'COMPROBANTE DE ENTREGA DEL PRODUCTO',
  'DATOS DEL COMPRADOR (O PERSONA AUTORIZADA PARA RECIBIR LA MERCANCIA)',
  'Número de Documento: CC 1.098.234.567',
  'DATOS DE LA COMPRA',
  'Artículo: Nevera 320 L',
  'N.º Operación: OP-2026-000123',
  'Firma del comprador o autorizado',
  'Al firmar el comprobante declaro haber recibido la mercancía a satisfacción',
  'IMPORTANTE: En caso de contracargos, contacte con atención al cliente',
].map((t, i) => linea(t, 100 + i * 50));

describe('recibo de pago — identificación con OCR real degradado', () => {
  test('las 5 anclas exclusivas presentes (N.9 + sin tilde) → identificado con 5 hits', () => {
    const h = evaluarIdentificacion(MOLDE_RECIBO, OCR_RECIBO)!;
    expect(h.hits).toBe(5);
    expect(h.minimo).toBe(2);
    expect(h.identificado).toBe(true);
    expect(h.faltantes).toEqual([]);
  });

  test('sin la cabecera del cuerpo pero con ≥2 anclas de cabecera → sigue identificado', () => {
    // El caso medido: zonas del pie ilegibles; el papel se reconoce por su
    // cabecera («N.º Recibo» + «Recibí de»), no por el ratio de campos.
    const lineas = [linea('RECIBO DE PAGO'), linea('N.º Recibo: REC-2026-0157'), linea('Recibí de: Juan')];
    const h = evaluarIdentificacion(MOLDE_RECIBO, lineas)!;
    expect(h.identificado).toBe(true);
    expect(h.hits).toBe(2);
  });

  test('frase cortada entre dos líneas («La suma» / «de: 1.250,00») → cuenta', () => {
    const lineas = [linea('N.9 Recibo: REC-2026-0157'), linea('La suma'), linea('de: 1.250,00 EUR')];
    const h = evaluarIdentificacion(MOLDE_RECIBO, lineas)!;
    expect(h.encontradas).toContain('La suma de');
    expect(h.identificado).toBe(true);
  });

  test('una sola ancla NO identifica (con 1 no hay exclusividad)', () => {
    const h = evaluarIdentificacion(MOLDE_RECIBO, [linea('RECIBO DE PAGO'), linea('N.º Recibo: REC-1')])!;
    expect(h.hits).toBe(1);
    expect(h.identificado).toBe(false);
  });

  test('ancla repetida cuenta UNA vez', () => {
    const lineas = [linea('Forma de pago: efectivo'), linea('Forma de pago: tarjeta')];
    const h = evaluarIdentificacion(MOLDE_RECIBO, lineas)!;
    expect(h.hits).toBe(1);
  });
});

describe('comprobante de entrega — identificación con OCR real degradado', () => {
  test('las 6 anclas presentes → identificado con 6 hits', () => {
    const h = evaluarIdentificacion(MOLDE_COMPROBANTE, OCR_COMPROBANTE)!;
    expect(h.hits).toBe(6);
    expect(h.identificado).toBe(true);
  });

  test('frase larga partida en 3 líneas (≥80 % de tokens) → cuenta', () => {
    const lineas = [
      linea('DATOS DEL COMPRADOR'),
      linea('(O PERSONA AUTORIZADA PARA RECIBIR'),
      linea('LA MERCANCIA)'),
      linea('DATOS DE LA COMPRA'),
    ];
    const h = evaluarIdentificacion(MOLDE_COMPROBANTE, lineas)!;
    expect(h.encontradas).toContain('DATOS DEL COMPRADOR');
    expect(h.identificado).toBe(true);
  });

  test('«Firma del comprador» (variante corta) y «N.9 Operacion» cuentan', () => {
    const lineas = [linea('Firma del comprador'), linea('N.9 Operacion: OP-2026-000123')];
    const h = evaluarIdentificacion(MOLDE_COMPROBANTE, lineas)!;
    expect(h.hits).toBe(2);
    expect(h.identificado).toBe(true);
  });
});

describe('exclusividad entre los dos papeles', () => {
  test('el recibo identificado NO activa el molde del comprobante', () => {
    const h = evaluarIdentificacion(MOLDE_COMPROBANTE, OCR_RECIBO)!;
    expect(h.hits).toBe(0);
    expect(h.identificado).toBe(false);
  });

  test('el comprobante identificado NO activa el molde del recibo', () => {
    const h = evaluarIdentificacion(MOLDE_RECIBO, OCR_COMPROBANTE)!;
    expect(h.hits).toBe(0);
    expect(h.identificado).toBe(false);
  });

  test('moldesIdentificados devuelve solo el papel correcto y ordena por hits', () => {
    const soloRecibo = moldesIdentificados([MOLDE_RECIBO, MOLDE_COMPROBANTE], OCR_RECIBO);
    expect(soloRecibo.map((h) => h.molde.nombre)).toEqual(['recibo_pago']);
    // Con ambos papeles identificados (anclas cruzadas artificiales) manda el
    // de más hits.
    const ambos = moldesIdentificados([MOLDE_COMPROBANTE, MOLDE_RECIBO], [...OCR_RECIBO, ...OCR_COMPROBANTE]);
    expect(ambos[0].molde.nombre).toBe('comprobante_entrega'); // 6 > 5
  });

  test('molde sin `identificacion` no opina (null, camino legacy intacto)', () => {
    const legacy = { ...MOLDE_RECIBO, identificacion: undefined } as MoldeUniversal;
    expect(evaluarIdentificacion(legacy, OCR_RECIBO)).toBeNull();
  });

  test('anclaIdentificacionPresente normaliza acentos, mayúsculas y puntuación', () => {
    const lineas = [linea('RECIBI DE: JUAN PÉREZ')];
    expect(anclaIdentificacionPresente('Recibí de', ['Recibi de'], lineas)).toBe(true);
    expect(anclaIdentificacionPresente('Recibí de', undefined, lineas)).toBe(true);
    expect(anclaIdentificacionPresente('Forma de pago', undefined, lineas)).toBe(false);
  });
});