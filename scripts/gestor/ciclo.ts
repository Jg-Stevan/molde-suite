// Ciclo completo de la empresa simulada contra el gestor de tickets:
// documento → última lectura → si falla, ticket con evidencia → si la corrida
// siguiente ya no falla, el ticket pasa a resuelto → tabla final.
//
//   bun scripts/gestor/ciclo.ts [--db <ruta>]
//
// Arranca el shim en puerto EFÍMERO dentro del proceso (nada de servidores
// colgados) y le habla por HTTP con el cliente V1: el mismo camino que un GLPI
// real, que solo exigiría GLPI_URL + tokens. Idempotente por nombre de ticket
// (determinista: `tipo · documento · campo`): la segunda pasada no duplica.
//
// Si la BD no tiene corridas (estado fresco de base.ts), siembra una ronda
// DEMOSTRATIVA de lecturas que fallan y una segunda ronda que arregla el primer
// documento sembrado — sin eso no hay nada que ticketear, y la semilla se
// autodeclara (molde_id='ciclo-simulado') para no repetirse. Valores fictorios
// de muestra, como los clientes «Demo» de base.ts. Si ya hay corridas (las
// escribe scripts/empresa/verificar.ts), el ciclo trabaja sobre la verdad del
// motor y NO siembra ni fabrica arreglos.

import { Database } from 'bun:sqlite';
import { iniciarShim } from './glpi-shim.ts';
import { crearCliente } from './glpi-client.ts';

// 'no_encontrado' cuenta: obligatorio ausente también es evidencia de ticket.
const ESTADOS_FALLO = new Set(['requiere_revision', 'REVISAR', 'no_encontrado']);

interface Lectura {
  campo_id: string; valor: string | null; estado: string; conf: number | null;
  fuente: string | null; inventado: number | null;
}

/** Solo en BD sin corridas: deja demostrable el ciclo (fallo → ticket →
 *  arreglo → resuelto) sin tocar una BD que ya mide el motor de campo. */
function sembrarSiVacia(db: Database): void {
  const n = (db.prepare('SELECT COUNT(*) n FROM corrida').get() as { n: number }).n;
  if (n > 0) return;
  const docs = db.prepare('SELECT id, tipo FROM documento ORDER BY id').all() as { id: string; tipo: string }[];
  const insC = db.prepare(
    'INSERT INTO corrida (documento_id,molde_id,molde_version,motor,lado,score,requiere_revision) VALUES (?,?,?,?,?,?,?)',
  );
  const insL = db.prepare(
    'INSERT INTO lectura (corrida_id,campo_id,valor,estado,conf,fuente,coincide,inventado) VALUES (?,?,?,?,?,?,?,?)',
  );
  const camposDe = db.prepare('SELECT campo_id FROM campo_esperado WHERE documento_id = ? ORDER BY rowid');
  for (const d of docs) {
    const campos = (camposDe.all(d.id) as { campo_id: string }[]).map((c) => c.campo_id);
    if (!campos.length) continue;
    // Ronda 1: dos campos inventados (regla 7) y uno en revisión por documento.
    insC.run(d.id, 'ciclo-simulado', 'demo', 'seed-demo', null, null, 1);
    const cid = (db.prepare('SELECT last_insert_rowid() id').get() as { id: number }).id;
    const fallados = new Set(campos.slice(0, 2));
    const revisar = campos[2];
    for (const campo of campos) {
      if (fallados.has(campo)) insL.run(cid, campo, `VALOR-DE-MUESTRA-${campo}`, 'ok', 0.3, 'respaldo', 0, 1);
      else if (campo === revisar) insL.run(cid, campo, null, 'requiere_revision', 0.2, 'conf_baja', null, 0);
      else insL.run(cid, campo, 'según verdad de terreno', 'ok', 0.9, 'molde', 1, 0);
    }
  }
}

/** Ronda 2 que arregla el PRIMER documento sembrado: abre el tramo "resuelto"
 *  del ciclo. Nunca toca documentos con corridas reales del motor. */
function sembrarArreglo(db: Database): void {
  const doc = db.prepare(
    "SELECT documento_id AS id FROM corrida WHERE molde_id = 'ciclo-simulado' ORDER BY documento_id LIMIT 1",
  ).get() as { id: string } | undefined;
  if (!doc) return;
  const ya = db.prepare("SELECT 1 x FROM corrida WHERE documento_id = ? AND molde_id = 'ciclo-arreglo'")
    .get(doc.id);
  if (ya) return; // idempotencia: la pasada 2 no vuelve a sembrar el arreglo
  const campos = (db.prepare('SELECT campo_id FROM campo_esperado WHERE documento_id = ? ORDER BY rowid')
    .all(doc.id) as { campo_id: string }[]).map((c) => c.campo_id);
  db.prepare(
    'INSERT INTO corrida (documento_id,molde_id,molde_version,motor,lado,score,requiere_revision) VALUES (?,?,?,?,?,?,?)',
  ).run(doc.id, 'ciclo-arreglo', 'demo', 'seed-demo', null, 100, 0);
  const cid = (db.prepare('SELECT last_insert_rowid() id').get() as { id: number }).id;
  const insL = db.prepare(
    'INSERT INTO lectura (corrida_id,campo_id,valor,estado,conf,fuente,coincide,inventado) VALUES (?,?,?,?,?,?,?,?)',
  );
  for (const campo of campos) insL.run(cid, campo, 'según verdad de terreno', 'ok', 0.95, 'molde', 1, 0);
}

function ultimaLectura(db: Database, docId: string): Lectura[] {
  const c = db.prepare('SELECT MAX(id) id FROM corrida WHERE documento_id = ?')
    .get(docId) as { id: number | null };
  if (!c?.id) return [];
  return db.prepare(
    'SELECT campo_id, valor, estado, conf, fuente, inventado FROM lectura WHERE corrida_id = ?',
  ).all(c.id) as Lectura[];
}

async function main(): Promise<void> {
  const idx = process.argv.indexOf('--db');
  const shim = iniciarShim({ puerto: 0, dbPath: idx >= 0 ? process.argv[idx + 1] : undefined });
  const db = shim.db; // una sola conexión: el shim y el ciclo ven la misma BD
  const glpi = crearCliente({ baseUrl: `http://127.0.0.1:${shim.port}/apirest.php`, userToken: 'token-demo-ciclo' });
  await glpi.initSession();

  sembrarSiVacia(db);

  const docs = db.prepare('SELECT id, tipo FROM documento ORDER BY id').all() as { id: string; tipo: string }[];
  // Dedupe idempotente: los tickets abiertos se reconocen por su nombre, que es
  // determinista — segunda pasada, mismo recuento.
  const abiertos = new Map<string, number>();
  for (const t of await glpi.list('Ticket')) {
    if (Number(t.status) < 5) abiertos.set(t.name, Number(t.id));
  }

  let creados = 0;
  let resueltos = 0;
  for (const d of docs) {
    for (const l of ultimaLectura(db, d.id)) {
      const falla = l.inventado === 1 || ESTADOS_FALLO.has(l.estado);
      const nombre = `${d.tipo} · ${d.id} · campo ${l.campo_id}`;
      if (falla && !abiertos.has(nombre)) {
        const id = await glpi.createTicket({
          name: nombre,
          content:
            `Documento ${d.id} (${d.tipo}), campo ${l.campo_id}. ` +
            `estado=${l.estado} inventado=${l.inventado ?? 0} conf=${l.conf ?? '—'} fuente=${l.fuente ?? '—'}. ` +
            'Abierto por scripts/gestor/ciclo.ts contra la verdad de terreno de empresa.db.',
          entities_id: 1,
          status: 1,
          priority: l.inventado === 1 ? 5 : 3,
          urgency: 3, impact: 2,
          _users_id_requester: 4,
          _users_id_assign: 2,
          documento_id: d.id,
          tipo_documento: d.tipo,
        });
        abiertos.set(nombre, id);
        // Evidencia adjunta por el caso especial del contrato: Document
        // multipart (uploadManifest) + Document_Item.
        const evidencia = `ultima corrida · ${d.id} · ${l.campo_id}\nestado: ${l.estado}\ninventado: ${l.inventado ?? 0}\nconf: ${l.conf ?? '—'}\nfuente: ${l.fuente ?? '—'}\n`;
        await glpi.attachDocument(id, `evidencia-${l.campo_id}.txt`, evidencia);
        creados++;
      }
    }
  }

  // Tramo de resolución: si tras el ticket llegó una corrida que ya no falla
  // ese campo, el ticket pasa a status 5 (solved) — PATCH del contrato V1.
  if (process.argv.includes('--demo')) sembrarArreglo(db);
  for (const d of docs) {
    const sanos = new Set(
      ultimaLectura(db, d.id)
        .filter((l) => l.inventado !== 1 && !ESTADOS_FALLO.has(l.estado))
        .map((l) => l.campo_id),
    );
    for (const [nombre, id] of abiertos) {
      const campo = nombre.split(' campo ')[1];
      if (!nombre.includes(` · ${d.id} · campo `) || !sanos.has(campo)) continue;
      await glpi.updateTicket(id, { status: 5 });
      resueltos++;
    }
  }

  // Verificación del search por status (campo 12, equals) — puerta del informe.
  const abiertosAhora = await glpi.search('Ticket', [{ field: 12, searchtype: 'equals', value: 1 }]);
  console.log(`search status=1 (new): totalcount=${abiertosAhora.totalcount}`);

  const tabla = db.prepare(
    'SELECT glpi_id, name, status_int, priority, creado_en FROM ticket WHERE glpi_id IS NOT NULL ORDER BY glpi_id',
  ).all() as { glpi_id: number; name: string; status_int: number | null; priority: string | null; creado_en: string }[];
  const ETIQUETA: Record<number, string> = { 1: 'new', 2: 'assign', 3: 'planned', 4: 'waiting', 5: 'solved', 6: 'closed' };
  console.log('\n== tickets en el gestor (id · estado · prioridad · creación) ==');
  console.log('id    estado   pri  creado_en           ticket');
  for (const t of tabla) {
    console.log(
      `${String(t.glpi_id).padEnd(6)} ${(ETIQUETA[t.status_int ?? 1] ?? '?').padEnd(9)} ${String(t.priority ?? '—').padEnd(4)} ${t.creado_en}  ${t.name}`,
    );
  }
  console.log(`\ntickets: ${tabla.length} · creados esta pasada: ${creados} · resueltos esta pasada: ${resueltos}`);

  await glpi.killSession();
  shim.parada();
}

if (import.meta.main) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
