// Ciclo completo de la empresa simulada contra el gestor de tickets:
// documento → última lectura DEL CONTROL → si falla, ticket con evidencia → si la
// corrida siguiente ya no falla, el ticket pasa a resuelto → tabla final.
//
//   bun scripts/gestor/ciclo.ts [--db <ruta>] [--molde recibo_pago] [--version 1.5.0]
//                               [--motor <etiqueta>] [--demo] [--escribir]
//
// Arranca el shim en puerto EFÍMERO dentro del proceso (nada de servidores colgados) y
// le habla por HTTP con el cliente V1: el mismo camino que un GLPI real, que solo
// exigiría GLPI_URL + tokens. Idempotente por nombre de ticket (determinista:
// `tipo · documento · campo`): la segunda pasada no duplica.
//
// La SIEMBRA también tiene que ser idempotente, y por la misma columna: las corridas
// fabricadas se marcan en `motor` — `ciclo-demo` la ronda 1 (fallida) y `ciclo-arreglo`
// la ronda 2 (sana) — y cada guarda comprueba el valor que su propio `INSERT` escribe.
// Medido el 2026-12-04 con la guarda del arreglo mirando `molde_id` (donde nunca fue el
// rótulo): 3 pasadas sobre una base `--crear` limpia daban 14 corridas y 196 lecturas en
// vez de 12 y 172. Con las guardas corregidas, la pasada 2 y la 3 no mueven ni un conteo
// (lo fija `scripts/gestor/ciclo.test.ts`).
//
// Dos cercas que faltaban (hallazgo H5, medido 2026-12-04 sobre una COPIA de
// `empresa.db` con 31 corridas y 84 tickets):
//
//  1. LA CORRIDA TIENE QUE SER DEL CONTROL QUE SE EVALÚA. Antes se tomaba la última fila
//     del documento sin `molde_id` ni `molde_version`: metidas en la misma tabla las
//     corridas del baseline (`tesseract-fast-psm3`) y las del molde ya retocado, el ciclo
//     ticketeaba —y declaraba sanas— salidas que no describen el control actual. Medido:
//     la pasada sin filtro dejaba 45 tickets en `solved` de un plumazo.
//  2. LA SIEMBRA NO TOCA UNA BASE AJENA. Solo se siembra si la base lleva el sello que
//     escribe `scripts/empresa/base.ts --crear` (tabla `sello_demo`) o si se declara a
//     mano `EMPRESA_DEMO=1`. Sin sello y sin corridas del control: se niega y sale ANTES
//     de abrir el shim, porque abrir el shim no es inocuo (añade columnas y seeds a la
//     base). Y escribir tickets en una base sin sello pide `--escribir` explícito: sin
//     esa bandera el ciclo corre en seco y dice qué habría hecho. `--crear` sigue siendo
//     la única forma de pisar una base.

import { Database } from 'bun:sqlite';
import { existsSync } from 'node:fs';
import { iniciarShim } from './glpi-shim.ts';
import { crearCliente } from './glpi-client.ts';
import { RUTA_DB, esBaseDemo } from '../empresa/base.ts';
import { controlDeTipo } from '../empresa/molde.ts';

// 'no_encontrado' cuenta: obligatorio ausente también es evidencia de ticket.
const ESTADOS_FALLO = new Set(['requiere_revision', 'REVISAR', 'no_encontrado']);
/** `motor` de las corridas sembradas: se reconoce a simple vista (no es una medida del
 *  motor de campo) y es la marca con la que el ciclo decide «esto ya está sembrado». */
const MOTOR_SEMILLA = 'ciclo-demo';
/** `motor` de la ronda 2 (el arreglo): va en la MISMA columna que escribe el `INSERT`, que
 *  es lo único que la guarda de `sembrarArreglo` puede comprobar. No es un molde nuevo:
 *  `molde_id`/`molde_version` de esa corrida siguen siendo los del control evaluado, y el
 *  discriminante vive en `motor` para no mentar un molde que no existe. */
const MOTOR_ARREGLO = 'ciclo-arreglo';

interface Lectura {
  campo_id: string; valor: string | null; estado: string; conf: number | null;
  fuente: string | null; inventado: number | null;
}

type Control = { moldeId: string | null; version: string | null; motor: string | null };
type Doc = { id: string; tipo: string };

const arg = (nombre: string): string | undefined => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
};
const bandera = (nombre: string): boolean => process.argv.includes(nombre);

/** Identidad del control por tipo de documento: sale del fixture del molde (misma
 *  fuente que `verificar.ts`, que la anota en cada corrida) y solo lo pisa un argumento. */
function controlDe(tipo: string): Control {
  const c = controlDeTipo(tipo);
  return {
    moldeId: arg('--molde') ?? c.moldeId,
    version: arg('--version') ?? c.version,
    motor: arg('--motor') ?? null, // sin filtro de motor salvo que se pida explicitamente
  };
}

/** H5.1 — por qué el WHERE lleva identidad de control: una fila de `corrida` es la
 *  huella de UN experimento (molde, versión, motor). `ORDER BY id DESC LIMIT 1` a secas
 *  devuelve la última, aunque la escribiera otro molde o el motor del baseline, y sobre
 *  eso se abren y se CIERRAN tickets. Eso es afirmar un veredicto que nadie midió.
 *
 *  Excepción medida en `motor`: la siembra escribe DOS marcas de la misma tanda
 *  (`ciclo-demo` = ronda 1 fallida, `ciclo-arreglo` = ronda 2 sana). Si se filtra por
 *  una de las dos se admiten las dos, porque si no `--motor ciclo-demo` dejaría fuera la
 *  corrida arreglo, `ultimaLectura` volvería a la ronda fallida y el tramo «resuelto»
 *  moriría en silencio (0 tickets cerrados sin un solo aviso). El alias solo se aplica a
 *  las marcas de la siembra: con un motor real el filtro sigue siendo exacto. */
function filtro(control: Control): { sql: string; params: (string | number)[] } {
  const partes: string[] = [];
  const params: (string | number)[] = [];
  if (control.moldeId) { partes.push('molde_id = ?'); params.push(control.moldeId); }
  if (control.version) { partes.push('molde_version = ?'); params.push(control.version); }
  if (control.motor) {
    if (control.motor === MOTOR_SEMILLA || control.motor === MOTOR_ARREGLO) {
      partes.push('motor IN (?,?)'); params.push(MOTOR_SEMILLA, MOTOR_ARREGLO);
    } else {
      partes.push('motor = ?'); params.push(control.motor);
    }
  }
  return { sql: partes.length ? ` AND ${partes.join(' AND ')}` : '', params };
}

function ultimaLectura(db: Database, docId: string, control: Control): Lectura[] {
  const f = filtro(control);
  const c = db.prepare(`SELECT id FROM corrida WHERE documento_id = ?${f.sql} ORDER BY id DESC LIMIT 1`)
    .get(docId, ...f.params) as { id: number } | undefined;
  if (!c) return [];
  return db.prepare(
    'SELECT campo_id, valor, estado, conf, fuente, inventado FROM lectura WHERE corrida_id = ?',
  ).all(c.id) as Lectura[];
}

const countCorridas = (db: Database, docId: string, control: Control): number => {
  const f = filtro(control);
  return (db.prepare(`SELECT COUNT(*) n FROM corrida WHERE documento_id = ?${f.sql}`)
    .get(docId, ...f.params) as { n: number }).n;
};

/** H5.2 — la siembra solo en base marcada. SeAutodeclara con `motor = ciclo-demo` para
 *  no repetirse y para que nadie confunda una fila sembrada con una medida. */
function sembrarDemo(db: Database, docs: Doc[]): number {
  const insC = db.prepare(
    'INSERT INTO corrida (documento_id,molde_id,molde_version,motor,lado,score,requiere_revision) VALUES (?,?,?,?,?,?,?)',
  );
  const insL = db.prepare(
    'INSERT INTO lectura (corrida_id,campo_id,valor,estado,conf,fuente,coincide,inventado) VALUES (?,?,?,?,?,?,?,?)',
  );
  const camposDe = db.prepare('SELECT campo_id FROM campo_esperado WHERE documento_id = ? ORDER BY rowid');
  let sembradas = 0;
  for (const d of docs) {
    const control = controlDe(d.tipo);
    const ya = (db.prepare('SELECT COUNT(*) n FROM corrida WHERE documento_id = ? AND motor = ?')
      .get(d.id, MOTOR_SEMILLA) as { n: number }).n;
    if (ya > 0 || countCorridas(db, d.id, control) > 0) continue;
    const campos = (camposDe.all(d.id) as { campo_id: string }[]).map((c) => c.campo_id);
    if (!campos.length) continue;
    // Ronda 1: dos campos inventados (regla 7) y uno en revisión por documento.
    insC.run(d.id, control.moldeId ?? '?', control.version ?? '?', MOTOR_SEMILLA, null, null, 1);
    const cid = (db.prepare('SELECT last_insert_rowid() id').get() as { id: number }).id;
    const fallados = new Set(campos.slice(0, 2));
    const revisar = campos[2];
    for (const campo of campos) {
      if (fallados.has(campo)) insL.run(cid, campo, `VALOR-DE-MUESTRA-${campo}`, 'ok', 0.3, 'respaldo', 0, 1);
      else if (campo === revisar) insL.run(cid, campo, null, 'requiere_revision', 0.2, 'conf_baja', null, 0);
      else insL.run(cid, campo, 'según verdad de terreno', 'ok', 0.9, 'molde', 1, 0);
    }
    sembradas += 1;
  }
  return sembradas;
}

/** Ronda 2 que arregla el PRIMER documento sembrado: abre el tramo "resuelto" del ciclo.
 *  Nunca toca documentos con corridas reales del motor: la selección del documento va por
 *  `motor = ciclo-demo` (la marca de la siembra), que es lo que decía querer la nota
 *  original; lo que estaba roto era la GUARDA, que buscaba `molde_id = 'ciclo-arreglo'`
 *  mientras el `INSERT` escribía `molde_id = control.moldeId` y `motor = 'ciclo-demo'`.
 *  Medido sobre una base `--crear` limpia: esa guarda no acertaba NUNCA y cada pasada
 *  sembraba un arreglo nuevo (3 pasadas → 14 corridas y 196 lecturas, cuando con una sola
 *  pasada ya eran 12 y 172). Ahora la guarda comprueba `motor = MOTOR_ARREGLO`, que es
 *  exactamente el valor que se escribe, y el `molde_id` sigue declarando el molde real
 *  (procedencia honesta: no inventamos un molde que no existe). */
function sembrarArreglo(db: Database): void {
  const doc = db.prepare(
    'SELECT documento_id AS id FROM corrida WHERE motor = ? ORDER BY documento_id LIMIT 1',
  ).get(MOTOR_SEMILLA) as { id: string } | undefined;
  if (!doc) return;
  const ya = db.prepare('SELECT 1 x FROM corrida WHERE documento_id = ? AND motor = ?')
    .get(doc.id, MOTOR_ARREGLO);
  if (ya) return; // idempotencia: la pasada 2 no vuelve a sembrar el arreglo
  const tipo = (db.prepare('SELECT tipo FROM documento WHERE id = ?').get(doc.id) as { tipo: string }).tipo;
  const control = controlDe(tipo);
  const campos = (db.prepare('SELECT campo_id FROM campo_esperado WHERE documento_id = ? ORDER BY rowid')
    .all(doc.id) as { campo_id: string }[]).map((c) => c.campo_id);
  db.prepare(
    'INSERT INTO corrida (documento_id,molde_id,molde_version,motor,lado,score,requiere_revision) VALUES (?,?,?,?,?,?,?)',
  ).run(doc.id, control.moldeId ?? '?', control.version ?? '?', MOTOR_ARREGLO, null, 100, 0);
  const cid = (db.prepare('SELECT last_insert_rowid() id').get() as { id: number }).id;
  const insL = db.prepare(
    'INSERT INTO lectura (corrida_id,campo_id,valor,estado,conf,fuente,coincide,inventado) VALUES (?,?,?,?,?,?,?,?)',
  );
  for (const campo of campos) insL.run(cid, campo, 'según verdad de terreno', 'ok', 0.95, 'molde', 1, 0);
}

/** Los tickets abiertos se reconocen por su nombre determinista. En seco se leen de la
 *  tabla (donde el shim los persiste); escribiendo, del REST, que es la fuente real.
 *  Las columnas GLPI-nativas (`status_int`, `is_deleted`) las añade el shim: si la base
 *  no ha sido abierta por nadie todavía, se usa el estado heredado (`status` texto). */
function abiertosDesdeTabla(db: Database): Map<string, number> {
  const columnas = new Set((db.prepare("SELECT name FROM pragma_table_info('ticket')").all() as { name: string }[]).map((c) => c.name));
  if (!columnas.has('glpi_id')) return new Map();
  const estado = columnas.has('status_int') ? 'COALESCE(status_int,1)' : "CASE COALESCE(status,'new') WHEN 'solved' THEN 5 WHEN 'closed' THEN 6 ELSE 1 END";
  const borrado = columnas.has('is_deleted') ? 'AND COALESCE(is_deleted,0)=0' : '';
  const filas = db.prepare(
    `SELECT name, glpi_id FROM ticket WHERE glpi_id IS NOT NULL ${borrado} AND ${estado} < 5`,
  ).all() as { name: string | null; glpi_id: number }[];
  return new Map(filas.filter((t) => t.name).map((t) => [t.name as string, t.glpi_id]));
}

type Plan = { abrir: { nombre: string; doc: Doc; l: Lectura }[]; resolver: { nombre: string; id: number }[] };

function calcularPlan(db: Database, docs: Doc[], abiertos: Map<string, number>): Plan {
  const plan: Plan = { abrir: [], resolver: [] };
  for (const d of docs) {
    const lecturas = ultimaLectura(db, d.id, controlDe(d.tipo));
    for (const l of lecturas) {
      const nombre = `${d.tipo} · ${d.id} · campo ${l.campo_id}`;
      const falla = l.inventado === 1 || ESTADOS_FALLO.has(l.estado);
      if (falla && !abiertos.has(nombre)) plan.abrir.push({ nombre, doc: d, l });
    }
    const sanos = new Set(
      lecturas.filter((l) => l.inventado !== 1 && !ESTADOS_FALLO.has(l.estado)).map((l) => l.campo_id),
    );
    for (const [nombre, id] of abiertos) {
      if (!nombre.includes(` · ${d.id} · campo `)) continue;
      if (sanos.has(nombre.split(' campo ')[1])) plan.resolver.push({ nombre, id });
    }
  }
  return plan;
}

/** Qué hay en la base ANTES de tocarla (H5.3). Se imprime siempre: sin este número no
 *  se puede decir despues que no se borró nada. */
function inventario(db: Database, docs: Doc[]): void {
  const n = (sql: string): number => (db.prepare(sql).get() as { n: number }).n;
  const utiles = docs.reduce((a, d) => a + countCorridas(db, d.id, controlDe(d.tipo)), 0);
  console.log(`base: ${rutaDb}`);
  console.log(` SELLADO demo: ${demo ? 'SI' : 'no'} (sin sello no se siembra y no se escribe salvo --escribir)`);
  console.log(`  documentos ${docs.length} · campo_esperado ${n('SELECT COUNT(*) n FROM campo_esperado')} · corridas ${n('SELECT COUNT(*) n FROM corrida')} · lecturas ${n('SELECT COUNT(*) n FROM lectura')} · tickets ${n('SELECT COUNT(*) n FROM ticket')}`);
  console.log(`  corridas DEL CONTROL (molde_id/molde_version filtrados): ${utiles}`);
  for (const g of db.prepare('SELECT molde_id, molde_version, motor, COUNT(*) n FROM corrida GROUP BY 1,2,3 ORDER BY 4 DESC').all() as { molde_id: string; molde_version: string; motor: string; n: number }[]) {
    console.log(`    ${g.molde_id} v${g.molde_version} · ${g.motor}: ${g.n}`);
  }
  for (const d of docs.slice(0, 40)) {
    const c = controlDe(d.tipo);
    console.log(`    ${d.id} (${d.tipo}) control=${c.moldeId} v${c.version}${c.motor ? ' motor=' + c.motor : ''} → ${countCorridas(db, d.id, c)} corrida(s)`);
  }
}

const rutaDb = arg('--db') ?? RUTA_DB;
let demo = false;

if (!existsSync(rutaDb)) {
  console.error(`no existe la base ${rutaDb}`);
  console.error('  creala de DEMO (clientes A1..A5, cero papel real) con:');
  console.error('    EMPRESA_DB="<ruta>" bun scripts/empresa/base.ts --crear');
  console.error('  y despues mide el motor con scripts/empresa/verificar.ts antes de ciclar.');
  process.exit(2);
}

const sonda = new Database(rutaDb, { readonly: true });
try {
  const tablas = new Set((sonda.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name));
  if (!tablas.has('campo_esperado') || !tablas.has('corrida') || !tablas.has('documento')) {
    console.error(`la base ${rutaDb} no tiene el esquema de empresa (falta campo_esperado/corrida/documento).`);
    console.error('  no se siembra ni se adapta: usa una base de demo -> EMPRESA_DB="<ruta>" bun scripts/empresa/base.ts --crear');
    process.exit(2);
  }
  demo = esBaseDemo(sonda) || process.env.EMPRESA_DEMO === '1';
  const docs = sonda.prepare('SELECT id, tipo FROM documento ORDER BY id').all() as Doc[];
  inventario(sonda, docs);

  const sinControl = docs.filter((d) => countCorridas(sonda, d.id, controlDe(d.tipo)) === 0);
  if (sinControl.length === docs.length) {
    // No hay nada del control: o es base de demo (se siembra) o se niega (H5.2).
    if (!demo) {
      console.error('\nME NIEGO A SEMBRAR: la base no está sellada como demo.');
      console.error('  sembrar fabrica lecturas que el motor no produjo, y sobre una base');
      console.error('  ajena eso es exactamente la memoria de documento que prohíbe la regla 7.');
      console.error('  opciones:');
      console.error('    1) base de demo aparte -> EMPRESA_DB="<ruta-temp>" bun scripts/empresa/base.ts --crear && bun scripts/gestor/ciclo.ts --db "<ruta-temp>"');
      console.error('    2) medir de verdad -> bun scripts/empresa/verificar.ts --json "<informe del arnés>"');
      console.error('    3) declarar a mano que sabes qué haces -> EMPRESA_DEMO=1 (NO escribe si no hay nada que sembrar)');
      console.error('  no se ha tocado el archivo: el shim no llegó a abrirse (abrir añade columnas).');
      process.exit(2);
    }
  }
} finally {
  sonda.close();
}

const escribir = demo || bandera('--escribir');
if (!escribir) {
  // Una base sin sello sí tiene corridas (si no, ya salimos arriba): se puede planificar
  // pero no escribir. El ciclo en seco abre el plan y no toca el archivo.
  const db = new Database(rutaDb, { readonly: true });
  const docs = db.prepare('SELECT id, tipo FROM documento ORDER BY id').all() as Doc[];
  const plan = calcularPlan(db, docs, abiertosDesdeTabla(db));
  console.log('\n== SECO (base sin sello demo y sin --escribir): no se escribe nada ==');
  console.log(`  abriría ${plan.abrir.length} ticket(s) · resolvería ${plan.resolver.length} ticket(s)`);
  for (const a of plan.abrir.slice(0, 10)) console.log(`    abrir: ${a.nombre} (estado=${a.l.estado} inventado=${a.l.inventado ?? 0})`);
  for (const r of plan.resolver.slice(0, 10)) console.log(`    resolver: #${r.id} ${r.nombre}`);
  if (plan.abrir.length > 10 || plan.resolver.length > 10) console.log('    … (troncado a 10 por lista)');
  console.log('  si es lo que quieres: reejecuta con --escribir');
  db.close();
  process.exit(0);
}

async function main(): Promise<void> {
  const shim = iniciarShim({ puerto: 0, dbPath: rutaDb });
  const db = shim.db; // una sola conexión: el shim y el ciclo ven la misma BD
  const glpi = crearCliente({ baseUrl: `http://127.0.0.1:${shim.port}/apirest.php`, userToken: 'token-demo-ciclo' });
  try {
    await glpi.initSession();

    const docs = db.prepare('SELECT id, tipo FROM documento ORDER BY id').all() as Doc[];
    // H5.2 — la siembra es SOLO en base sellada. Antes el guard era «¿hay corridas?» y
    // bastaba que UN documento tuviera alguna para colar filas fabricadas sobre los
    // demás (medido: sobre una copia de la base del dueño sembraba 2 documentos del
    // comprobante y abría 6 tickets inventados).
    const sinControl = docs.filter((d) => countCorridas(db, d.id, controlDe(d.tipo)) === 0);
    const sembradas = demo ? sembrarDemo(db, docs) : 0;
    if (sembradas) console.log(`\nsembrada ronda de demo en ${sembradas} documento(s) (base sellada)`);
    if (!demo && sinControl.length) {
      console.log(`\n${sinControl.length} documento(s) sin corrida del control: NO se siembra (base sin sello demo).`);
      for (const d of sinControl) console.log(`  ${d.id} (${d.tipo}) control=${controlDe(d.tipo).moldeId} v${controlDe(d.tipo).version}`);
    }

    const abiertos = new Map<string, number>();
    for (const t of await glpi.list('Ticket')) {
      if (Number(t.status) < 5) abiertos.set(t.name, Number(t.id));
    }
    let plan = calcularPlan(db, docs, abiertos);

    let creados = 0;
    for (const a of plan.abrir) {
      const id = await glpi.createTicket({
        name: a.nombre,
        content:
          `Documento ${a.doc.id} (${a.doc.tipo}), campo ${a.l.campo_id}. ` +
          `estado=${a.l.estado} inventado=${a.l.inventado ?? 0} conf=${a.l.conf ?? '—'} fuente=${a.l.fuente ?? '—'}. ` +
          'Abierto por scripts/gestor/ciclo.ts contra la verdad de terreno de empresa.db.',
        entities_id: 1,
        status: 1,
        priority: a.l.inventado === 1 ? 5 : 3,
        urgency: 3, impact: 2,
        _users_id_requester: 4,
        _users_id_assign: 2,
        documento_id: a.doc.id,
        tipo_documento: a.doc.tipo,
      });
      abiertos.set(a.nombre, id);
      // Evidencia adjunta por el caso especial del contrato: Document
      // multipart (uploadManifest) + Document_Item.
      const evidencia = `ultima corrida del control · ${a.doc.id} · ${a.l.campo_id}\nestado: ${a.l.estado}\ninventado: ${a.l.inventado ?? 0}\nconf: ${a.l.conf ?? '—'}\nfuente: ${a.l.fuente ?? '—'}\n`;
      await glpi.attachDocument(id, `evidencia-${a.l.campo_id}.txt`, evidencia);
      creados++;
    }

    // Tramo de resolución: si tras el ticket llegó una corrida DEL MISMO CONTROL que ya
    // no falla ese campo, el ticket pasa a status 5 (solved) — PATCH del contrato V1.
    if (bandera('--demo')) {
      if (demo) sembrarArreglo(db);
      else console.log('\n(--demo ignorado: la base no está sellada, no se fabrica el arreglo)');
    }
    plan = calcularPlan(db, docs, abiertos);
    let resueltos = 0;
    for (const r of plan.resolver) {
      await glpi.updateTicket(r.id, { status: 5 });
      resueltos++;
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
  } finally {
    shim.parada();
  }
}

if (import.meta.main) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
