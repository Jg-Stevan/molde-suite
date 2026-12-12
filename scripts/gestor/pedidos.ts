// Pre-creación de tickets de GLPI para el banco de papel GENERADO (Fase 1 del plan v2,
// 2026-12-11). El flujo inverso al de `envio.ts`: aquí NO hay foto ni arnés — se leen los
// números del diccionario (`nota='generados 03-GENERADOS'`, sembrados por
// `base.ts --semillar-generados`) y se abren sus tickets en estado `New` (status 1), para
// que cuando Tamiz escanee el papel real `envio.ts` lo ENCUENTRE y lo CIERRE (status 5) en
// vez de auto-sanar. Así se prueba el ciclo completo «pedido → cierre» de punta a punta.
//
//   bun scripts/gestor/pedidos.ts [--db <ruta>] [--escribir]
//
// Idempotencia: el nombre del ticket es EXACTAMENTE el de `envio.ts` (`nombreTicket`), así
// que correr `pedidos.ts` dos veces no duplica, y un pedido ya cerrado por `envio.ts` no se
// reabre. Mismo gate de escritura (H5) y mismo patrón shim/GLPI-real que `envio.ts`.
//
// Regla del dueño: un pedido `New` es trabajo pendiente REAL del gestor (un papel que aún no
// se escanea). No se fuerza ningún veredicto ni se adjunta evidencia: el adjunto lo pone
// `envio.ts` al cerrar. Este script solo deja el ticket abierto con su `Cliente:` y su
// identificador, que es lo que lee el visor (H9/D3) para agrupar.

import type { Database } from 'bun:sqlite';
import { iniciarShim } from './glpi-shim.ts';
import { crearCliente, type ClienteGlpi } from './glpi-client.ts';
import * as glpiCliente from './glpi-client.ts';
import { nombreTicket } from './envio.ts';
import { RUTA_DB, abrir, esBaseDemo } from '../empresa/base.ts';

const bandera = (nombre: string): boolean => process.argv.includes(nombre);

// ── helper puro (lo fija `pedidos.test.ts`): del diccionario a los pedidos, sin db ni red ──

export type Pedido = { tipo: string; numero: string; clienteId: string; destino: string };
type FilaDic = { tipo: string; campo_id: string; valor: string; cliente_id: string | null; destino: string | null };

/** De las filas del diccionario (ya filtradas a las generadas) a la lista de pedidos a
 *  pre-crear. Deduplica por `(tipo, número)`: la misma hoja A/F gemela comparte número y no
 *  debe generar dos pedidos. Devuelve el `destino` de archivo que declara la fila (o un
 *  destino por defecto) para el contenido del ticket. */
export function pedidosDelDiccionario(filas: FilaDic[]): Pedido[] {
  const vistos = new Set<string>();
  const pedidos: Pedido[] = [];
  for (const f of filas) {
    if (!f.tipo || !f.valor || !f.cliente_id) continue;
    const clave = `${f.tipo}|${f.valor}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    pedidos.push({
      tipo: f.tipo,
      numero: f.valor,
      clienteId: f.cliente_id,
      destino: f.destino ?? `clientes/${f.cliente_id}`,
    });
  }
  return pedidos;
}

/** Contenido del ticket `New`: lleva la línea `Cliente:` (agrupa el visor, D3) y el
 *  identificador, y deja claro que aún no hay papel escaneado detrás. */
function contenidoPedido(p: Pedido, nombreCliente: string): string {
  return [
    'Pedido pre-creado por scripts/gestor/pedidos.ts — todavía sin papel escaneado.',
    `Cliente: ${p.clienteId} — ${nombreCliente}`,
    `Destino de archivo: ${p.destino}`,
    `Identificador: ${p.numero}`,
    `Tipo de documento: ${p.tipo}`,
    '',
    'Estado: New. Cuando Tamiz escanee este papel, scripts/gestor/envio.ts lo encontrará por',
    'nombre y lo CERRARÁ (status 5 = Solved) adjuntando la evidencia; si no existe, se auto-sanará.',
  ].join('\n');
}

/** Nombre del cliente desde la tabla `cliente`; cae al id si no existe la fila. */
function nombreDeCliente(db: Database, clienteId: string): string {
  const fila = db.prepare('SELECT nombre FROM cliente WHERE id = ?').get(clienteId) as { nombre: string } | null;
  return fila?.nombre ?? clienteId;
}

/** ¿Hay ya un ticket con este nombre? Lectura en solo-lectura (no arranca el shim): en seco
 *  no se toca el gestor. Devuelve el `glpi_id` o `null`. */
function ticketExiste(db: Database, nombre: string): number | null {
  const columnas = new Set(
    (db.prepare("SELECT name FROM pragma_table_info('ticket')").all() as { name: string }[]).map((c) => c.name),
  );
  if (!columnas.has('name') || !columnas.has('glpi_id')) return null;
  const fila = db
    .prepare('SELECT glpi_id FROM ticket WHERE name = ? AND glpi_id IS NOT NULL ORDER BY glpi_id DESC LIMIT 1')
    .get(nombre) as { glpi_id: number } | null;
  return fila ? Number(fila.glpi_id) : null;
}

async function main(): Promise<void> {
  const db = abrir({ soloLectura: true });
  const filas = db
    .prepare("SELECT tipo, campo_id, valor, cliente_id, destino FROM diccionario WHERE nota = 'generados 03-GENERADOS' ORDER BY id")
    .all() as FilaDic[];
  const pedidos = pedidosDelDiccionario(filas);
  const puedeEscribir = esBaseDemo(db) || process.env.EMPRESA_DEMO === '1' || bandera('--escribir');

  console.log(
    `pedidos: ${pedidos.length} del diccionario (generados 03-GENERADOS) · base ${RUTA_DB} · escritura: ${puedeEscribir ? 'SÍ' : 'NO (seco)'}`,
  );
  if (!pedidos.length) {
    console.log('nada que pre-crear: siembra la base con `base.ts --semillar-generados <MANIFIESTO.json>` primero.');
    db.close();
    return;
  }

  if (!puedeEscribir) {
    let nuevos = 0;
    for (const p of pedidos) {
      const nombre = nombreTicket(p.tipo, p.numero, p.clienteId);
      const previo = ticketExiste(db, nombre);
      console.log(`  ${nombre} · ${previo ? `ya existe #${previo} — sin cambios` : 'se crearía (New)'}`);
      if (!previo) nuevos++;
    }
    console.log(`\nseco: ${nuevos} pedido(s) se crearían, ${pedidos.length - nuevos} ya existen — reejecuta con --escribir (o sella la base).`);
    db.close();
    return;
  }

  // Misma bootstrap que `envio.ts`: shim por defecto, GLPI real 12 por entorno.
  const urlReal = (process.env.GLPI_URL ?? '').replace(/\/+$/, '');
  const tokenReal = process.env.GLPI_ACCESS_TOKEN ?? '';
  // Los nombres de cliente se leen ANTES de cerrar la sonda (una vez, no por pedido).
  const nombres = new Map<string, string>();
  for (const p of pedidos) nombres.set(p.clienteId, nombreDeCliente(db, p.clienteId));
  db.close();

  let shim: ReturnType<typeof iniciarShim> | undefined;
  let glpi: ClienteGlpi;
  if (urlReal && tokenReal) {
    console.log(`\ngestor real en ${urlReal} (API HL)…`);
    glpi = glpiCliente.crearClienteHl({ baseUrl: urlReal, accessToken: tokenReal });
  } else {
    console.log(`\nshim del gestor en puerto efímero sobre ${RUTA_DB}…`);
    shim = iniciarShim({ puerto: 0, dbPath: RUTA_DB });
    glpi = crearCliente({ baseUrl: `http://127.0.0.1:${shim.port}/apirest.php`, userToken: 'token-demo-pedidos' });
  }

  let creados = 0;
  let yaExistian = 0;
  try {
    await glpi.initSession();
    const existentes = new Set<string>();
    for (const t of (await glpi.list('Ticket')) as { name?: string }[]) {
      if (t.name != null) existentes.add(String(t.name));
    }
    for (const p of pedidos) {
      const nombre = nombreTicket(p.tipo, p.numero, p.clienteId);
      if (existentes.has(nombre)) {
        yaExistian++;
        continue;
      }
      await glpi.createTicket({
        name: nombre,
        content: contenidoPedido(p, nombres.get(p.clienteId) ?? p.clienteId),
        entities_id: urlReal && tokenReal ? Number(process.env.GLPI_ENTITY_ID ?? 0) : 1,
        status: 1,
        priority: 3,
        urgency: 3,
        impact: 2,
        _users_id_requester: 4,
        _users_id_assign: 2,
        cliente_id: p.clienteId,
        tipo_documento: p.tipo,
      });
      creados++;
      console.log(`  creado (New): ${nombre}`);
    }
    await glpi.killSession();
  } finally {
    shim?.parada();
  }
  console.log(`\npedidos: ${creados} creados · ${yaExistian} ya existían · ${pedidos.length - creados - yaExistian} sin tocar`);
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  });
}