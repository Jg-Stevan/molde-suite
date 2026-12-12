// Tests del helper puro de `scripts/gestor/pedidos.ts`. Sin db ni red: solo
// «fila del diccionario → pedido a pre-crear», con el dedupe por `(tipo, número)` que
// hace que las gemelas A/F (comparten número) no generen dos pedidos.

import { expect, test } from 'bun:test';
import { pedidosDelDiccionario } from './pedidos.ts';

test('pedidosDelDiccionario: un pedido por (tipo, número), con el destino de la fila', () => {
  const pedidos = pedidosDelDiccionario([
    { tipo: 'recibo_pago', campo_id: 'numero_recibo', valor: 'GEN-REC-0001', cliente_id: 'A1', destino: 'clientes/A1' },
    { tipo: 'comprobante_entrega', campo_id: 'numero_operacion', valor: 'GEN-ENT-0001', cliente_id: 'A2', destino: 'clientes/A2/entregas' },
  ]);
  expect(pedidos.length).toBe(2);
  expect(pedidos[0]).toEqual({ tipo: 'recibo_pago', numero: 'GEN-REC-0001', clienteId: 'A1', destino: 'clientes/A1' });
  expect(pedidos[1]).toEqual({ tipo: 'comprobante_entrega', numero: 'GEN-ENT-0001', clienteId: 'A2', destino: 'clientes/A2/entregas' });
});

test('pedidosDelDiccionario: las gemelas A/F comparten número → un solo pedido (dedupe tipo+numero)', () => {
  const pedidos = pedidosDelDiccionario([
    { tipo: 'recibo_pago', campo_id: 'numero_recibo', valor: 'GEN-REC-0001', cliente_id: 'A1', destino: 'clientes/A1' },
    { tipo: 'recibo_pago', campo_id: 'numero_recibo', valor: 'GEN-REC-0001', cliente_id: 'A1', destino: 'clientes/A1' },
  ]);
  expect(pedidos.length).toBe(1);
});

test('pedidosDelDiccionario: destino NULL → cae al destino derivado clientes/<id>', () => {
  const pedidos = pedidosDelDiccionario([
    { tipo: 'recibo_pago', campo_id: 'numero_recibo', valor: 'GEN-REC-0002', cliente_id: 'A3', destino: null },
  ]);
  expect(pedidos[0]!.destino).toBe('clientes/A3');
});

test('pedidosDelDiccionario: fila sin número o sin cliente → se omite (no se pide a nombre de nadie)', () => {
  const pedidos = pedidosDelDiccionario([
    { tipo: 'recibo_pago', campo_id: 'numero_recibo', valor: '', cliente_id: 'A1', destino: 'clientes/A1' },
    { tipo: 'recibo_pago', campo_id: 'numero_recibo', valor: 'GEN-REC-0003', cliente_id: null, destino: null },
  ]);
  expect(pedidos).toEqual([]);
});