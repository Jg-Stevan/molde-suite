// Tests del diccionario (puente LECTURA → DESTINO). Sin papel y sin DB en disco:
// `:memory:` con EL esquema exportado de `base.ts` y filas sintéticas (token «Demo»,
// prefijos 9100/DEMO) — regla V6, ni un valor de un papel real aquí.

import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { ESQUEMA, filasGT, nombreSinteticoGT } from './base.ts';
import { IDENTIFICADORES_POR_TIPO } from './molde.ts';
import { resolverDestino, contextoDelCliente, type SinResolver } from './diccionario.ts';

function dbDemo(): Database {
  const db = new Database(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(ESQUEMA);
  const insCli = db.prepare(
    'INSERT INTO cliente (id, nombre, documento, ficticio) VALUES (?,?,?,1)',
  );
  insCli.run('A1', 'Ana Demo Fuentes', 'CC 9100000001');
  insCli.run('A2', 'Luis Demo Márquez', 'CC 9100000002');
  insCli.run('A3', 'Rosa Demo Ibarra', 'CC 9100000003');
  const insDic = db.prepare(
    'INSERT INTO diccionario (tipo, campo_id, valor, cliente_id, destino) VALUES (?,?,?,?,?)',
  );
  insDic.run('recibo_pago', 'numero_recibo', 'REC-DEMO-0001', 'A1', 'clientes/A1');
  insDic.run('recibo_pago', 'numero_recibo', 'REC-DEMO-0003', 'A3', 'clientes/A3');
  insDic.run('comprobante_entrega', 'numero_operacion', 'ENT-DEMO-0002', 'A2', 'clientes/A2/entregas');
  return db;
}

function motivoDe(r: ReturnType<typeof resolverDestino>): string {
  return 'cliente_id' in r ? 'RESUELVE' : (r as SinResolver).motivo;
}

test('recibo registrado → su cliente y su destino', () => {
  const db = dbDemo();
  expect(resolverDestino(db, 'recibo_pago', { numero_recibo: 'REC-DEMO-0003' })).toEqual({
    cliente_id: 'A3',
    nombre: 'Rosa Demo Ibarra',
    destino: 'clientes/A3',
  });
});

test('la normalización manda: minúsculas y espacios casan igual', () => {
  const db = dbDemo();
  expect(resolverDestino(db, 'comprobante_entrega', { numero_operacion: '  ent-demo-0002 ' })).toEqual({
    cliente_id: 'A2',
    nombre: 'Luis Demo Márquez',
    destino: 'clientes/A2/entregas',
  });
});

test('papel no registrado → NO resuelve (jamás un cliente por defecto)', () => {
  const db = dbDemo();
  expect(motivoDe(resolverDestino(db, 'recibo_pago', { numero_recibo: 'REC-DEMO-0099' }))).toBe('papel_no_registrado');
});

test('tipo fuera de IDENTIFICADORES_POR_TIPO → tipo_desconocido', () => {
  const db = dbDemo();
  expect(motivoDe(resolverDestino(db, 'acta_inventada', { numero_cosa: 'X-1' }))).toBe('tipo_desconocido');
});

test('lectura sin ninguno de los identificadores → sin_claves', () => {
  const db = dbDemo();
  expect(motivoDe(resolverDestino(db, 'recibo_pago', { importe: '1.250,00 €' }))).toBe('sin_claves');
});

test('identificador presente pero vacío → clave_sin_valor', () => {
  const db = dbDemo();
  expect(motivoDe(resolverDestino(db, 'recibo_pago', { numero_recibo: '   ' }))).toBe('clave_sin_valor');
});

test('fila del diccionario sin cliente → no resuelve', () => {
  const db = dbDemo();
  db.prepare(
    "INSERT INTO diccionario (tipo, campo_id, valor, cliente_id, destino) VALUES ('recibo_pago', 'numero_recibo', 'REC-DEMO-0007', NULL, NULL)",
  ).run();
  expect(motivoDe(resolverDestino(db, 'recibo_pago', { numero_recibo: 'REC-DEMO-0007' }))).toBe('papel_no_registrado');
});

test('destino NULL cae al destino derivado clientes/<id>', () => {
  const db = dbDemo();
  db.prepare(
    "INSERT INTO diccionario (tipo, campo_id, valor, cliente_id, destino) VALUES ('recibo_pago', 'numero_recibo', 'REC-DEMO-0008', 'A1', NULL)",
  ).run();
  expect(resolverDestino(db, 'recibo_pago', { numero_recibo: 'REC-DEMO-0008' })).toEqual({
    cliente_id: 'A1',
    nombre: 'Ana Demo Fuentes',
    destino: 'clientes/A1',
  });
});

test('base sin la tabla diccionario → papel_no_registrado, no revienta', () => {
  const db = new Database(':memory:');
  expect(motivoDe(resolverDestino(db, 'recibo_pago', { numero_recibo: 'REC-DEMO-0001' }))).toBe('papel_no_registrado');
});

// La semilla GT del papel real (2026-12-09): el dueño decidió que cada papel GT tenga
// un cliente sintético PARA ESA PERSONA. Aquí no se escribe ni un valor del papel real
// (regla V6 de este archivo): la expectativa se DERIVA de `filasGT()`, así que el test
// fija el contrato (semilla → resolución) sin retranscribir el GT en el índice.
test('filasGT: 4 papeles, deduplicados, con token Demo y destino por tipo', () => {
  const filas = filasGT();
  expect(filas.length).toBe(4);
  const claves = new Set(filas.map((f) => `${f.tipo}|${f.numero}`));
  expect(claves.size).toBe(4);
  for (const f of filas) {
    expect(f.clienteId.startsWith('GT-')).toBe(true);
    expect(f.nombre.includes(' Demo ')).toBe(true);
    expect(f.destino).toBe(
      f.tipo === 'recibo_pago' ? `clientes/${f.clienteId}` : `clientes/${f.clienteId}/entregas`,
    );
  }
});

test('papel GT sembrado → resuelve a su cliente sintético (no a un Demo A1..A5)', () => {
  const db = dbDemo();
  const insCli = db.prepare('INSERT INTO cliente (id, nombre, documento, ficticio) VALUES (?,?,?,1)');
  const insDic = db.prepare(
    'INSERT INTO diccionario (tipo, campo_id, valor, cliente_id, destino) VALUES (?,?,?,?,?)',
  );
  for (const f of filasGT()) {
    insCli.run(f.clienteId, f.nombre, 'CC 9200000009');
    insDic.run(f.tipo, IDENTIFICADORES_POR_TIPO[f.tipo][0], f.numero, f.clienteId, f.destino);
  }
  const recibo = filasGT().find((f) => f.tipo === 'recibo_pago');
  expect(recibo).toBeTruthy();
  expect(resolverDestino(db, 'recibo_pago', { numero_recibo: recibo!.numero })).toEqual({
    cliente_id: recibo!.clienteId,
    nombre: recibo!.nombre,
    destino: recibo!.destino,
  });
});

test('nombreSinteticoGT deja el token « Demo » rodeado de espacios (la huella de sellar lo exige)', () => {
  expect(nombreSinteticoGT('Nombre Apellido')).toBe('Nombre Demo Apellido');
  // Una sola palabra: «X Demo» a secas NO contiene « Demo » y rompería `sellar()`.
  expect(nombreSinteticoGT('Solo')).toBe('Solo Demo GT');
  expect(nombreSinteticoGT('Solo').includes(' Demo ')).toBe(true);
});

// ── contextoDelCliente (completación post-veredicto, H6/D1) ──────────────────────
// El maestro (cliente) tiene teléfono; el comprobante lo declara OPCIONAL. Estos tests
// fijan que solo eso se completa, que los obligatorios/firmas jamás se tocan y que una
// lectura que contradice al maestro se reporta como conflicto (nunca se sobreescribe).

function dbConTelefono(): Database {
  const db = dbDemo();
  db.prepare("UPDATE cliente SET telefono = '310 999 0002', empresa = 'Demo SL' WHERE id = 'A2'").run();
  return db;
}

test('contextoDelCliente: opcional ausente → completado desde el maestro con origen diccionario', () => {
  const db = dbConTelefono();
  const ctx = contextoDelCliente(db, 'comprobante_entrega', 'A2', {
    numero_operacion: 'ENT-DEMO-0002',
    nombre_comprador: 'Luis Demo Márquez',
    documento_comprador: 'CC 9100000002',
  });
  expect(ctx.completados.telefono).toEqual({ valor: '310 999 0002', origen: 'diccionario' });
  expect(ctx.conflictos).toEqual([]);
});

test('contextoDelCliente: opcional ya leído → no se completa (la lectura manda)', () => {
  const db = dbConTelefono();
  const ctx = contextoDelCliente(db, 'comprobante_entrega', 'A2', { telefono: '310 999 0002' });
  expect(ctx.completados.telefono).toBeUndefined();
  expect(ctx.conflictos).toEqual([]);
});

test('contextoDelCliente: lectura ≠ maestro → conflicto, y el obligatorio NO se sobreescribe', () => {
  const db = dbConTelefono();
  const ctx = contextoDelCliente(db, 'comprobante_entrega', 'A2', { nombre_comprador: 'Otro Nombre Distinto' });
  expect(ctx.conflictos.length).toBe(1);
  expect(ctx.conflictos[0]).toContain('nombre_comprador');
  // `nombre_comprador` es obligatorio en el molde: jamás se completa desde el maestro.
  expect(ctx.completados.nombre_comprador).toBeUndefined();
});

test('contextoDelCliente: obligatorios y firmas nunca se completan (solo el opcional telefono)', () => {
  const db = dbConTelefono();
  const ctx = contextoDelCliente(db, 'comprobante_entrega', 'A2', {});
  expect(ctx.completados.nombre_comprador).toBeUndefined();
  expect(ctx.completados.documento_comprador).toBeUndefined();
  expect(Object.keys(ctx.completados)).toEqual(['telefono']);
  expect(ctx.conflictos).toEqual([]);
});

test('contextoDelCliente: recibo → vacío (D1: el maestro no enriquece el recibo)', () => {
  const db = dbDemo();
  const ctx = contextoDelCliente(db, 'recibo_pago', 'A1', { numero_recibo: 'REC-DEMO-0001' });
  expect(ctx.completados).toEqual({});
  expect(ctx.conflictos).toEqual([]);
});

test('contextoDelCliente: cliente inexistente → vacío, no revienta', () => {
  const db = dbDemo();
  expect(contextoDelCliente(db, 'comprobante_entrega', 'NOEXISTE', {})).toEqual({
    completados: {},
    conflictos: [],
  });
});