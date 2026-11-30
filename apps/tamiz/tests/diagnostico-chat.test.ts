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
  });
});
