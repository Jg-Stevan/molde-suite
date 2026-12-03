/// <reference types="bun-types" />
// Segunda ronda del ciclo del chat: el texto que Tamiz entrega para pegar en el
// chat que autoró el molde.

import { describe, expect, test } from 'bun:test';

import type { ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import { textoDiagnosticoChat } from '@/lib/documento/molde/diagnostico-chat';

function campo(p: Partial<ResumenMoldeCampo> & { id: string; etiqueta: string }): ResumenMoldeCampo {
  return {
    tipo: 'texto',
    estado: 'requiere_revision',
    valor: null,
    conf: null,
    ...p,
  } as ResumenMoldeCampo;
}

describe('textoDiagnosticoChat', () => {
  const filas: ResumenMoldeCampo[] = [
    campo({
      id: 'numero_recibo',
      etiqueta: 'Número de recibo',
      estado: 'requiere_revision',
      valor: 'PAGO',
      conf: 0.95,
      obligatorio: true,
      banderas: ['patron_no_cumple', 'extraccion_relacional'],
    }),
    campo({
      id: 'fecha_emision',
      etiqueta: 'Fecha',
      estado: 'no_encontrado',
      banderas: ['ancla_no_encontrada'],
    }),
    campo({ id: 'concepto', etiqueta: 'Concepto', estado: 'ok', valor: 'Anticipo del 30 %', conf: 0.94 }),
  ];

  test('encabeza con el molde y el conteo, y lista solo lo accionable', () => {
    const t = textoDiagnosticoChat({ moldeNombre: 'Recibo de pago', ok: 1, total: 3 }, filas);
    expect(t).toContain('MOLDE: Recibo de pago · 1/3 campos ok');
    expect(t).toContain('numero_recibo (Número de recibo) · requiere_revision · OBLIGATORIO · conf 95%');
    expect(t).toContain('patron_no_cumple,extraccion_relacional');
    expect(t).toContain('mostraste: "PAGO"');
    expect(t).toContain('fecha_emision');
    expect(t).toContain('ancla_no_encontrada');
    expect(t).toContain('sin valor');
  });

  test('los campos ok no se repiten como problema', () => {
    const t = textoDiagnosticoChat({ moldeNombre: 'Recibo', ok: 1, total: 3 }, filas);
    expect(t.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(2);
    expect(t).toContain('Sin problemas: concepto');
  });

  test('trunca valores largos para que el mensaje quepa', () => {
    const largo = 'x'.repeat(300);
    const t = textoDiagnosticoChat(
      { moldeNombre: 'Recibo', ok: 0, total: 1 },
      [campo({ id: 'a', etiqueta: 'A', valor: largo, conf: 0.9 })],
    );
    expect(t).toContain('…"');
    expect(t.length).toBeLessThan(400);
  });

  test('sin filas no inventa nada', () => {
    const t = textoDiagnosticoChat({ moldeNombre: 'Recibo', ok: 0, total: 0 }, []);
    expect(t).toContain('MOLDE: Recibo · 0/0 campos ok');
    expect(t).not.toContain('- ');
    // Sin `origenQuad` medido no se estampa una cabecera vacía.
    expect(t).not.toContain('CUADRO:');
  });
});

// RONDA #37 (F1.5): el diagnóstico tenía estado, confianza y banderas, pero NO lo
// que decide la corrección del molde — de dónde salió la caja y qué midió el motor.
// Con esas tres cifras el chat puede decir «el faro quedó en la plantilla» en vez de
// reconstruirlo por CDP como hizo el informe de auditoría.
describe('diagnóstico copiable: la ubicación y la medición viajan', () => {
  const firmaIzq = campo({
    id: 'firma_izq',
    etiqueta: 'Firma izquierda',
    tipo: 'firma',
    estado: 'requiere_revision',
    fuente: 'tinta',
    rect: { x: 0.095, y: 0.751, w: 0.8, h: 0.138 },
    ratio: 0.047,
    umbral: 0.02,
    banderas: ['ancla_no_encontrada', 'rubrica_detectada'],
  });
  const t = textoDiagnosticoChat(
    { moldeNombre: 'Recibo de pago', ok: 3, total: 9, origenQuad: 'identidad' },
    [firmaIzq],
  );

  test('la cabecera dice si la perspectiva se rectificó', () => {
    expect(t).toContain('CUADRO: identidad — la foto entró SIN rectificar la perspectiva');
  });

  test('cada fila problemática lleva fuente, rect normalizado y tinta/umbral', () => {
    const fila = t.split('\n').find((l) => l.startsWith('- firma_izq')) ?? '';
    expect(fila).toContain('fuente: tinta');
    expect(fila).toContain('rect: 0.10,0.75 · 0.80×0.14');
    expect(fila).toContain('tinta: 0.047 / umbral 0.020');
    expect(fila).toContain('ancla_no_encontrada,rubrica_detectada');
  });

  test('un origen distinto no se etiqueta con el comentario de identidad', () => {
    const otro = textoDiagnosticoChat(
      { moldeNombre: 'Recibo', ok: 0, total: 1, origenQuad: 'detector' },
      [firmaIzq],
    );
    expect(otro).toContain('CUADRO: detector\n');
    expect(otro).not.toContain('SIN rectificar');
  });

  test('fila sin medición: ni ceros ni llaves sueltas', () => {
    const viejo = textoDiagnosticoChat(
      { moldeNombre: 'Recibo', ok: 0, total: 1 },
      [campo({ id: 'fecha', etiqueta: 'Fecha', estado: 'no_encontrado', banderas: [] })],
    );
    const fila = viejo.split('\n').find((l) => l.startsWith('- fecha')) ?? '';
    expect(fila).not.toContain('fuente:');
    expect(fila).not.toContain('rect:');
    expect(fila).not.toContain('tinta:');
    expect(fila.endsWith('· sin valor')).toBe(true);
  });

  test('la ubicación aproximada se nombra (es lo que el overlay NO pinta)', () => {
    const plantilla = textoDiagnosticoChat(
      { moldeNombre: 'Recibo', ok: 0, total: 1 },
      [
        campo({
          id: 'firma_der',
          etiqueta: 'Firma derecha',
          tipo: 'firma',
          estado: 'requiere_revision',
          fuente: 'referencia',
          aproximada: true,
          rect: { x: 0.499, y: 0.816, w: 0.381, h: 0.086 },
        }),
      ],
    );
    expect(plantilla).toContain('fuente: referencia · rect: 0.50,0.82 · 0.38×0.09');
    expect(plantilla).toContain('ubicación: aproximada (plantilla)');
  });
});
