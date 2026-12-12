// Tests de los manejadores del proxy GLPI (fila #112) — cliente FALSO, sin red.
// La búsqueda une tickets que responden a varios identificadores y el envío es
// honesto: sin bytes + solo HL lanza (adjunto imposible MEDIDO), con V1 adjunta.

import { describe, expect, test } from 'bun:test';
import { crearManejadores, type ClienteEnvio } from './handlers';

function clienteFalso(respuestas: Record<string, any[]> = {}): ClienteEnvio & { llamadas: string[]; adjuntos: { id: number; nombre: string; bytes: number }[]; actualizaciones: unknown[] } {
  const llamadas: string[] = [];
  const adjuntos: { id: number; nombre: string; bytes: number }[] = [];
  const actualizaciones: unknown[] = [];
  return {
    llamadas,
    adjuntos,
    actualizaciones,
    async search(itemtype, criteria) {
      llamadas.push(`search ${itemtype} ${JSON.stringify(criteria)}`);
      const clave = String(criteria[0]?.value);
      return respuestas[clave] ?? [];
    },
    async updateTicket(id, input) {
      llamadas.push(`update ${id}`);
      actualizaciones.push({ id, input });
      return { id };
    },
    async attachDocument(ticketId, nombre, bytes) {
      llamadas.push(`attach ${ticketId}`);
      adjuntos.push({ id: ticketId, nombre, bytes: (bytes as Uint8Array).byteLength });
      return 77;
    },
  };
}

describe('buscar — unión de tickets por id y llaves por rol', () => {
  test('un ticket que contiene la llave primaria sale con su rol', async () => {
    const cliente = clienteFalso({
      REC2024000007: [{ id: 12, name: 'Recibo · REC2024000007 · cliente', content: '...' }],
    });
    const m = crearManejadores({ cliente, modo: 'v1' });
    const registros = await m.buscar({
      identificadores: [{ rol: 'llave_primaria', valorNormalizado: 'REC2024000007' }],
    });
    expect(registros).toHaveLength(1);
    expect(registros[0].ticketId).toBe('12');
    expect(registros[0].llavePrimaria).toBe('REC2024000007');
    expect(registros[0].documentoCliente).toBeUndefined();
  });

  test('un ticket que responde a DOS identificadores se une (no se duplica) y lleva ambos roles', async () => {
    const cliente = clienteFalso({
      REC2024000007: [{ id: 12, name: 'Recibo · REC2024000007', content: 'Cliente CC 12345678' }],
      '12345678': [{ id: 12, name: 'Recibo · REC2024000007', content: 'Cliente CC 12345678' }],
    });
    const m = crearManejadores({ cliente, modo: 'v1' });
    const registros = await m.buscar({
      identificadores: [
        { rol: 'llave_primaria', valorNormalizado: 'REC2024000007' },
        { rol: 'documento_cliente', valorNormalizado: '12345678' },
      ],
    });
    expect(registros).toHaveLength(1);
    expect(registros[0].llavePrimaria).toBe('REC2024000007');
    expect(registros[0].documentoCliente).toBe('12345678');
  });

  test('la subcadena dentro de un número MÁS LARGO no asigna rol (bordes)', async () => {
    const cliente = clienteFalso({
      '12345678': [{ id: 30, name: 'Ticket 123456789', content: 'referencia interna 123456789' }],
    });
    const m = crearManejadores({ cliente, modo: 'v1' });
    const registros = await m.buscar({
      identificadores: [{ rol: 'documento_cliente', valorNormalizado: '12345678' }],
    });
    // El ticket CONTIENE la subcadena (por eso entró como candidato), pero el rol
    // no se asigna: puntuarlo sería el falso positivo que el plan prohibe.
    expect(registros).toHaveLength(1);
    expect(registros[0].documentoCliente).toBeUndefined();
  });

  test('sin identificadores útiles ⇒ lista vacía (jamás un barrido)', async () => {
    const cliente = clienteFalso();
    const m = crearManejadores({ cliente, modo: 'hl' });
    expect(await m.buscar({ identificadores: [] })).toEqual([]);
    expect(await m.buscar({ identificadores: [{ rol: 'tipo_documento', valorNormalizado: '  ' }] })).toEqual([]);
    expect(cliente.llamadas).toHaveLength(0);
  });
});

describe('enviar — adjunto y actualización honestos', () => {
  test('con credenciales V1: adjunta y devuelve el id del documento', async () => {
    const cliente = clienteFalso();
    const m = crearManejadores({ cliente, modo: 'v1' });
    const res = await m.enviar({
      ticketId: 12,
      nombre: 'recibo.pdf',
      bytesBase64: Buffer.from('PDF').toString('base64'),
    });
    expect(res).toEqual({ ticketId: 12, documentoId: 77 });
    expect(cliente.adjuntos).toHaveLength(1);
    expect(cliente.adjuntos[0].bytes).toBe(3);
  });

  test('actualización opcional del ticket va por updateTicket', async () => {
    const cliente = clienteFalso();
    const m = crearManejadores({ cliente, modo: 'v1' });
    const res = await m.enviar({
      ticketId: 12,
      nombre: 'recibo.pdf',
      bytesBase64: 'UERG',
      actualizacion: { status: 4 },
    });
    expect(res.actualizado).toBe(true);
    expect(cliente.actualizaciones).toEqual([{ id: 12, input: { status: 4 } }]);
  });

  test('sin bytes y solo HL ⇒ error honesto (el adjunto HL es imposible medido)', async () => {
    const cliente = clienteFalso();
    const m = crearManejadores({ cliente, modo: 'hl' });
    expect(
      m.enviar({ ticketId: 12, nombre: 'recibo.pdf', bytesBase64: '' }),
    ).rejects.toThrow('imposible medido');
    expect(cliente.adjuntos).toHaveLength(0);
  });

  test('ticketId sin número o sin nombre se rechazan sin llamar al cliente', async () => {
    const cliente = clienteFalso();
    const m = crearManejadores({ cliente, modo: 'v1' });
    expect(m.enviar({ ticketId: Number.NaN, nombre: 'x', bytesBase64: '' })).rejects.toThrow();
    expect(m.enviar({ ticketId: 12, nombre: '', bytesBase64: '' })).rejects.toThrow();
    expect(cliente.llamadas).toHaveLength(0);
  });
});
