// Shim del contrato REST V1 de GLPI (`apirest.php`) sobre `bun:sqlite`.
//
// Por qué existe: la máquina no tiene RAM ni Docker para un GLPI real (PHP 8.3 +
// MariaDB + Apache), y el ciclo empresa→ticket→arreglo necesita un gestor que
// HABLE el mismo contrato. Investigado de fuentes primarias (apirest.md +
// src/Glpi/Api/APIRest.php, informe 2026-12-04): apuntar a un GLPI real es solo
// cambiar la base-URL y los dos tokens.
//
// Superficie imitada (fiel al informe): ítemes Ticket/Document/Document_Item/
// Entity/Contact/User; cabeceras Session-Token/App-Token/Authorization
// (user_token y Basic); initSession→{"session_token"}; POST→201+Location+{"id":N};
// GET lista→range/206/Content-Range/Accept-Range; GET ítem→404
// ERROR_ITEM_NOT_FOUND; PUT/PATCH→[{"<id>":true,"message":""}]; DELETE→204;
// multipart con uploadManifest; search/:itemtype con criteria[] sobre el sobre
// {totalcount,count,range,data,rawdata}; GET raíz→texto de la doc.
//
// NO implementa (deliberado, ver reporte): massive actions, perfiles/entidades
// activos con efectos, SLA, notificaciones por correo y derechos por perfil
// (todo ítem es visible para quien tiene sesión).
//
// Uso:
//   bun scripts/gestor/glpi-shim.ts [--puerto 3210] [--db <ruta>]
//   importar iniciarShim() — ciclo.ts y los tests lo arrancan en puerto efímero
//
// Persiste en scripts/empresa/empresa.db COMPARTIENDO la tabla `ticket` que crea
// scripts/empresa/base.ts: no la reesquemo, le añado columnas GLPI-nativas con
// una migración idempotente leída de pragma_table_info.

import { Database } from 'bun:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const RUTA_DB_POR_DEFECTO = join(AQUI, '..', 'empresa', 'empresa.db');

// ── vocabularios GLPI (valores verificados en src/Ticket.php) ────────────────
// expand_dropdowns devuelve el nombre de la opción, no el entero.
const ESTADO_NOMBRE: Record<number, string> = {
  1: 'new', 2: 'assign', 3: 'planned', 4: 'waiting', 5: 'solved', 6: 'closed',
};
const PRIORIDAD_NOMBRE: Record<number, string> = {
  1: 'very low', 2: 'low', 3: 'medium', 4: 'high', 5: 'very high', 6: 'critical',
};

// Opciones de búsqueda numéricas de Ticket (informe §4: título=1, id=2,
// status=12, fecha=15, entidad=80). El valor es la clave del objeto JSON que
// devuelve listar() — para el resto de ítemes solo existen id y name.
const CAMPOS_TICKET: Record<string, string> = {
  '1': 'name', '2': 'id', '3': 'priority', '10': 'urgency', '11': 'impact',
  '12': 'status', '15': 'date', '16': 'closedate', '19': 'date_mod',
  '21': 'content', '80': 'entities_id',
};
const CAMPOS_GENERICO: Record<string, string> = { '1': 'name', '2': 'id' };
const ETIQUETAS_BUSQUEDA: Record<string, Record<string, string>> = {
  Ticket: CAMPOS_TICKET, Document: CAMPOS_GENERICO, Document_Item: CAMPOS_GENERICO,
  Entity: CAMPOS_GENERICO, Contact: CAMPOS_GENERICO, User: CAMPOS_GENERICO,
};

// Itemtypes que pasarían el `Toolbox::isCommonDBTM` del GLPI real: cualquier
// otro recurso se rechaza con el token de error correspondiente.
const ITEMTYPES = ['Ticket', 'Document', 'Document_Item', 'Entity', 'Contact', 'User'];

const TABLA_OTROS: Record<string, string> = {
  Document: 'glpi_documento_adjunto', Document_Item: 'glpi_documento_item',
  Entity: 'glpi_entidad', Contact: 'glpi_contacto', User: 'glpi_usuario',
};

const TEXTO_DOC = `GLPI <version>

This is the HTTP REST calls description.

Available entry points:
  initSession / killSession / fullSession / getFullSession
  getMyProfiles / getActiveProfile / getMyEntities / getActiveEntities
  getMultipleItems
  listSearchOptions/:itemtype
  search/:itemtype/
  :itemtype/            GET list, GET item, POST add, PUT/PATCH update,
                        DELETE to trashbin (?force_purge=true really deletes)

Special cases:
  Document/ accepts multipart/form-data with an "uploadManifest" parameter
  (JSON string) plus "filename[0]=@file"; link the result with Document_Item.

(shim local sobre bun:sqlite — contrato V1 de apirest.php)`;

interface FilaTicket {
  id: string; glpi_id: number; documento_id: string | null;
  cliente_id: string | null; title: string | null; content: string | null;
  status: string | null; priority: string | null; tipo_documento: string | null;
  creado_en: string | null; name: string | null; status_int: number | null;
  entities_id: number | null; itilcategories_id: number | null;
  urgency: number | null; impact: number | null; closedate: string | null;
  solvedate: string | null; date_mod: string | null; is_deleted: number | null;
  input_json: string | null;
}

export interface OpcionesShim {
  puerto?: number;
  dbPath?: string;
  // Si se fija (o GLPI_APP_TOKEN en el entorno), toda petición debe traerlo,
  // igual que la configuración de API de un GLPI real con app token activo.
  appToken?: string;
}

export interface Shim {
  port: number;
  db: Database;
  parada(): void;
}

/** Esquema mínimo: la tabla `ticket` TAL CUAL la de base.ts (mismo DDL, misma
 *  BD) más las tablas que el contrato GLPI exige y la empresa no tenía. */
function prepararEsquema(db: Database): void {
  db.exec(`
-- Stubs para el FK de ticket (documento_id/cliente_id) cuando la BD no es la de
-- la empresa (tests en memoria). IF NOT EXISTS: en empresa.db ya existen con su
-- esquema completo y esto no las toca.
CREATE TABLE IF NOT EXISTS cliente (id TEXT PRIMARY KEY, nombre TEXT);
CREATE TABLE IF NOT EXISTS documento (id TEXT PRIMARY KEY, tipo TEXT);
CREATE TABLE IF NOT EXISTS ticket (
  id TEXT PRIMARY KEY, glpi_id INTEGER, documento_id TEXT REFERENCES documento(id),
  cliente_id TEXT REFERENCES cliente(id), title TEXT, content TEXT,
  status TEXT, priority TEXT, tipo_documento TEXT, creado_en TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS glpi_documento_adjunto (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, filename TEXT,
  mime TEXT, datos BLOB, entities_id INTEGER DEFAULT 0,
  date_mod TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS glpi_documento_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT, documents_id INTEGER NOT NULL,
  itemtype TEXT NOT NULL, items_id INTEGER NOT NULL,
  entities_id INTEGER DEFAULT 0, use_notification INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS glpi_actor (
  id INTEGER PRIMARY KEY AUTOINCREMENT, glpi_id INTEGER NOT NULL,
  itemtype TEXT NOT NULL DEFAULT 'Ticket', users_id INTEGER NOT NULL,
  tipo INTEGER NOT NULL -- CommonITILActor: 1 requester, 2 assign, 3 observer
);
CREATE TABLE IF NOT EXISTS glpi_usuario (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS glpi_contacto (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, firstname TEXT,
  email TEXT, entities_id INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS glpi_entidad (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, completename TEXT,
  entities_id INTEGER DEFAULT 0
);
`);
  // Migración idempotente: title/status/priority TEXT siguen intactas y se
  // mantienen sincronizadas para quien ya las leía; aquí solo entran las
  // columnas GLPI-nativas (status entero 1..6 es el del contrato).
  const columnas = new Set(
    (db.prepare("SELECT name FROM pragma_table_info('ticket')").all() as { name: string }[])
      .map((c) => c.name),
  );
  const nuevos: [string, string][] = [
    ['name', 'TEXT'], ['status_int', 'INTEGER'], ['entities_id', 'INTEGER DEFAULT 0'],
    ['itilcategories_id', 'INTEGER DEFAULT 0'], ['urgency', 'INTEGER DEFAULT 1'],
    ['impact', 'INTEGER DEFAULT 1'], ['closedate', 'TEXT'], ['solvedate', 'TEXT'],
    ['date_mod', 'TEXT'], ['is_deleted', 'INTEGER DEFAULT 0'], ['input_json', 'TEXT'],
  ];
  for (const [col, tipo] of nuevos) {
    if (!columnas.has(col)) db.exec(`ALTER TABLE ticket ADD COLUMN ${col} ${tipo};`);
  }
  // Seeds: la entidad raíz (id 0 — el caso especial que APIRest::getId permite),
  // la entidad de la empresa y usuarios para los actores mágicos.
  const insEnt = db.prepare('INSERT OR IGNORE INTO glpi_entidad VALUES (?,?,?,?)');
  insEnt.run(0, 'Root Entity', 'Root Entity', -1);
  insEnt.run(1, 'Grupo Demo', 'Root Entity/Grupo Demo', 0);
  const insUsr = db.prepare('INSERT OR IGNORE INTO glpi_usuario VALUES (?,?)');
  insUsr.run(2, 'Técnico Demo');
  insUsr.run(4, 'Mesa de Ayuda Demo');
}

// La PK TEXT de `ticket` sigue siendo local; el id REST es glpi_id (columna que
// base.ts ya preveía para esto mismo).
function siguienteGlpiId(db: Database): number {
  const r = db.prepare('SELECT COALESCE(MAX(glpi_id),0)+1 n FROM ticket WHERE glpi_id IS NOT NULL')
    .get() as { n: number };
  return Number(r.n);
}

function ultimoRowid(db: Database): number {
  return Number((db.prepare('SELECT last_insert_rowid() n').get() as { n: number }).n);
}

function ticketJson(db: Database, f: FilaTicket, expand: boolean, hateoas: boolean, base: string): any {
  const extras = f.input_json ? (JSON.parse(f.input_json) as Record<string, unknown>) : {};
  const obj: any = {
    ...extras,
    id: f.glpi_id,
    entities_id: f.entities_id ?? 0,
    name: f.name ?? f.title ?? '',
    date: f.creado_en,
    date_mod: f.date_mod ?? f.creado_en,
    closedate: f.closedate ?? 'NULL',
    solvedate: f.solvedate ?? 'NULL',
    content: f.content ?? '',
    status: f.status_int ?? 1,
    priority: Number(f.priority) || 1,
    urgency: f.urgency ?? 1,
    impact: f.impact ?? 1,
    itilcategories_id: f.itilcategories_id ?? 0,
  };
  if (expand) {
    obj.status = ESTADO_NOMBRE[obj.status] ?? obj.status;
    obj.priority = PRIORIDAD_NOMBRE[obj.priority] ?? obj.priority;
    const ent = db.prepare('SELECT completename FROM glpi_entidad WHERE id = ?')
      .get(obj.entities_id) as { completename: string } | null;
    if (ent) obj.entities_id = ent.completename;
  }
  const actores = db.prepare(
    'SELECT users_id, tipo FROM glpi_actor WHERE glpi_id = ? AND itemtype = ?',
  ).all(f.glpi_id, 'Ticket') as { users_id: number; tipo: number }[];
  const porTipo = (t: number) => actores.filter((a) => a.tipo === t).map((a) => a.users_id);
  if (porTipo(1).length) obj._users_id_requester = porTipo(1);
  if (porTipo(2).length) obj._users_id_assign = porTipo(2);
  if (porTipo(3).length) obj._users_id_observer = porTipo(3);
  if (hateoas) obj.links = [{ rel: 'Ticket', href: `${base}/Ticket/${f.glpi_id}` }];
  return obj;
}

function leerItem(db: Database, itemtype: string, id: number, params: URLSearchParams, base: string): any | null {
  const expand = params.get('expand_dropdowns') === 'true';
  const hateoas = params.get('get_hateoas') !== 'false';
  if (itemtype === 'Ticket') {
    const f = db.prepare('SELECT * FROM ticket WHERE glpi_id = ?').get(id) as FilaTicket | undefined;
    return f && !f.is_deleted ? ticketJson(db, f, expand, hateoas, base) : null;
  }
  const tabla = TABLA_OTROS[itemtype];
  if (!tabla) return null;
  return (db.prepare(`SELECT * FROM ${tabla} WHERE id = ?`).get(id) as any) ?? null;
}

function listar(db: Database, itemtype: string, params: URLSearchParams, base: string): any[] {
  const expand = params.get('expand_dropdowns') === 'true';
  const hateoas = params.get('get_hateoas') !== 'false';
  let items: any[];
  if (itemtype === 'Ticket') {
    items = (db.prepare(
      'SELECT * FROM ticket WHERE glpi_id IS NOT NULL AND is_deleted = 0 ORDER BY glpi_id',
    ).all() as FilaTicket[]).map((f) => ticketJson(db, f, expand, hateoas, base));
  } else {
    const tabla = TABLA_OTROS[itemtype];
    items = tabla ? (db.prepare(`SELECT * FROM ${tabla} ORDER BY id`).all() as any[]) : [];
  }
  // sort acepta nombre de campo O id de searchoption — el doc de GLPI se
  // contradice ahí (issue glpi#7266) y el shim admite las dos lecturas.
  const sort = params.get('sort');
  if (sort) {
    const col = (ETIQUETAS_BUSQUEDA[itemtype] ?? {})[sort] ?? sort;
    const dir = params.get('order') === 'DESC' ? -1 : 1;
    items = [...items].sort((a, b) => (a[col] > b[col] ? dir : -dir));
  }
  if (params.get('only_id') === 'true') items = items.map((i) => i.id);
  return items;
}

function crearItem(db: Database, itemtype: string, input: any): number {
  if (itemtype === 'Ticket') {
    const n = siguienteGlpiId(db);
    // Los campos "mágicos" del payload no son columnas: van a su tabla
    // relacional, como los consume CommonITILObject en el GLPI real.
    const resto: any = { ...input };
    const actores: [string, number][] = [
      ['_users_id_requester', 1], ['_users_id_assign', 2], ['_users_id_observer', 3],
    ];
    for (const [clave, tipo] of actores) {
      const v = resto[clave];
      delete resto[clave];
      if (v === undefined || v === null) continue;
      for (const u of Array.isArray(v) ? v : [v]) {
        if (typeof u === 'number') {
          db.prepare('INSERT INTO glpi_actor (glpi_id, itemtype, users_id, tipo) VALUES (?,?,?,?)')
            .run(n, 'Ticket', u, tipo);
        }
      }
    }
    delete resto._users_id_requester_notif;
    const est = Number.isInteger(resto.status) ? resto.status : 1;
    const pri = Number.isInteger(resto.priority) ? resto.priority : 1;
    db.prepare(`INSERT INTO ticket (id, glpi_id, documento_id, cliente_id, title, content,
        status, priority, tipo_documento, name, status_int, entities_id,
        itilcategories_id, urgency, impact, closedate, solvedate, date_mod, is_deleted, input_json)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?)`)
      .run(
        `GLPI-${n}`, n, resto.documento_id ?? null, resto.cliente_id ?? null,
        resto.name ?? '', resto.content ?? '', String(est), String(pri),
        resto.tipo_documento ?? null, resto.name ?? '', est,
        Number(resto.entities_id) || 0, Number(resto.itilcategories_id) || 0,
        Number(resto.urgency) || 1, Number(resto.impact) || 1,
        resto.closedate ?? null, resto.solvedate ?? null, null,
        JSON.stringify({
          type: resto.type ?? 1, requesttypes_id: resto.requesttypes_id ?? 1,
          ...(resto.externalid !== undefined ? { externalid: resto.externalid } : {}),
        }),
      );
    return n;
  }
  if (itemtype === 'Document') {
    db.prepare(
      'INSERT INTO glpi_documento_adjunto (name, filename, mime, datos, entities_id) VALUES (?,?,?,?,?)',
    ).run(input.name ?? 'documento', input.filename ?? input._filename?.[0] ?? null,
      input.mime ?? null, input.datos ?? null, Number(input.entities_id) || 0);
    return ultimoRowid(db);
  }
  if (itemtype === 'Document_Item') {
    // Document_Item::prepareInputForAdd rechaza itemtype/documents_id vacíos
    // (items_id solo se exime para Entity); -1 = ERROR_GLPI_ADD en el llamador.
    if (!input.itemtype || !input.documents_id) return -1;
    if (input.itemtype !== 'Entity' && !input.items_id) return -1;
    db.prepare(
      'INSERT INTO glpi_documento_item (documents_id, itemtype, items_id, entities_id, use_notification) VALUES (?,?,?,?,?)',
    ).run(input.documents_id, input.itemtype, input.items_id ?? 0,
      Number(input.entities_id) || 0, Number(input.use_notification) || 0);
    return ultimoRowid(db);
  }
  if (itemtype === 'Entity') {
    const n = input.id ?? ultimoMax(db, 'glpi_entidad') + 1;
    db.prepare('INSERT INTO glpi_entidad (id, name, completename, entities_id) VALUES (?,?,?,?)')
      .run(n, input.name ?? `Entidad ${n}`, input.completename ?? input.name ?? `Entidad ${n}`,
        Number(input.entities_id) || 0);
    return n;
  }
  if (itemtype === 'Contact') {
    db.prepare('INSERT INTO glpi_contacto (name, firstname, email, entities_id) VALUES (?,?,?,?)')
      .run(input.name ?? '', input.firstname ?? null, input.email ?? null, Number(input.entities_id) || 0);
    return ultimoRowid(db);
  }
  if (itemtype === 'User') {
    const n = input.id ?? ultimoMax(db, 'glpi_usuario') + 1;
    db.prepare('INSERT INTO glpi_usuario (id, name) VALUES (?,?)').run(n, input.name ?? `user${n}`);
    return n;
  }
  return -1;
}

function ultimoMax(db: Database, tabla: string): number {
  return Number((db.prepare(`SELECT COALESCE(MAX(id),0) n FROM ${tabla}`).get() as { n: number }).n);
}

function actualizarItem(db: Database, itemtype: string, id: number, input: any): boolean {
  if (itemtype === 'Ticket') {
    const f = db.prepare('SELECT * FROM ticket WHERE glpi_id = ?').get(id) as FilaTicket | undefined;
    if (!f) return false;
    const set: string[] = [];
    const vals: any[] = [];
    for (const col of ['name', 'content', 'entities_id', 'itilcategories_id', 'closedate', 'solvedate'] as const) {
      if (input[col] !== undefined) { set.push(`${col} = ?`); vals.push(input[col]); }
    }
    if (Number.isInteger(input.status)) {
      set.push('status_int = ?', 'status = ?'); vals.push(input.status, String(input.status));
    }
    if (Number.isInteger(input.priority)) {
      // La prioridad int vive en la columna TEXT heredada: el JSON la re-serializa.
      set.push('priority = ?'); vals.push(String(input.priority));
    }
    if (Number.isInteger(input.urgency)) { set.push('urgency = ?'); vals.push(input.urgency); }
    if (Number.isInteger(input.impact)) { set.push('impact = ?'); vals.push(input.impact); }
    if (input.name !== undefined) { set.push('title = ?'); vals.push(input.name); } // sync columna legacy
    // Reemplazo de actores por tipo (CommonITILObject::updateActors, en chichito).
    for (const [clave, tipo] of [['_users_id_requester', 1], ['_users_id_assign', 2], ['_users_id_observer', 3]] as [string, number][]) {
      const v = input[clave];
      if (v === undefined) continue;
      db.prepare('DELETE FROM glpi_actor WHERE glpi_id = ? AND itemtype = ? AND tipo = ?').run(id, 'Ticket', tipo);
      for (const u of Array.isArray(v) ? v : [v]) {
        if (typeof u === 'number') {
          db.prepare('INSERT INTO glpi_actor (glpi_id, itemtype, users_id, tipo) VALUES (?,?,?,?)').run(id, 'Ticket', u, tipo);
        }
      }
    }
    set.push("date_mod = datetime('now')");
    db.prepare(`UPDATE ticket SET ${set.join(', ')} WHERE glpi_id = ?`).run(...vals, id);
    return true;
  }
  const tabla = TABLA_OTROS[itemtype];
  if (!tabla || tabla === 'glpi_documento_item' || input.name === undefined) return false;
  db.prepare(`UPDATE ${tabla} SET name = ? WHERE id = ?`).run(input.name, id);
  return true;
}

// ── search: el sobre {totalcount,count,range,data,rawdata} del motor ─────────
function buscar(db: Database, itemtype: string, params: URLSearchParams): Response {
  const mapa = ETIQUETAS_BUSQUEDA[itemtype] ?? {};
  const criterios: { field: string; searchtype: string; value: string }[] = [];
  for (let i = 0; i < 20; i++) {
    const field = params.get(`criteria[${i}][field]`);
    if (!field) break;
    criterios.push({
      field,
      searchtype: params.get(`criteria[${i}][searchtype]`) ?? 'contains',
      value: params.get(`criteria[${i}][value]`) ?? '',
    });
  }
  let filas = listar(db, itemtype, new URLSearchParams(), '');
  for (const c of criterios) {
    const col = mapa[c.field] ?? 'name';
    filas = filas.filter((f: any) => {
      const real = String(f[col] ?? '');
      if (c.searchtype === 'equals') return real === c.value;
      if (c.searchtype === 'notequals') return real !== c.value;
      if (c.searchtype === 'morethan') return Number(real) > Number(c.value);
      if (c.searchtype === 'lessthan') return Number(real) < Number(c.value);
      return real.toLowerCase().includes(c.value.toLowerCase()); // contains, sin anclas
    });
  }
  const total = filas.length;
  const [ini, fin] = rangoDe(params);
  const pagina = filas.slice(ini, fin + 1);
  // GLPI always shows 1, 2, 12, 15, 80 on Ticket (verificado en la fuente, no
  // en el párrafo contradictorio de apirest.md) + lo que pidan criteria/forcedisplay.
  const visibles = new Set<string>(itemtype === 'Ticket' ? ['1', '2', '12', '15', '80'] : ['1', '2']);
  for (const c of criterios) visibles.add(c.field);
  for (let i = 0; params.get(`forcedisplay[${i}]`); i++) visibles.add(params.get(`forcedisplay[${i}]`)!);
  const data = pagina.map((f: any) => {
    const fila: Record<string, unknown> = {};
    for (const k of visibles) fila[k] = f[mapa[k] ?? 'name'];
    return fila;
  });
  const rawdata = pagina.map((f: any) => {
    const fila: Record<string, unknown> = {};
    for (const k of visibles) fila[mapa[k] ?? 'name'] = f[mapa[k] ?? 'name'];
    return fila;
  });
  // 206 solo si el range deja coincidencias sin devolver (contrato de lista).
  return listaResponse(pagina, fin + 1 < total ? 206 : 200, params, total, ini, itemtype, data, rawdata);
}

function rangoDe(params: URLSearchParams): [number, number] {
  const [a, b] = (params.get('range') ?? '0-49').split('-');
  // `Number('0') || def` trataba el 0 como ausente: comprobar finita, no verdad.
  const ini = Number.isFinite(Number(a)) ? Math.max(0, Number(a)) : 0;
  const fin = Number.isFinite(Number(b)) ? Math.max(ini, Number(b)) : ini + 49;
  return [ini, fin];
}

// ── utilidades de respuesta ──────────────────────────────────────────────────
function jsonHeaders(): Record<string, string> {
  return { 'Content-Type': 'application/json' };
}
function json(obj: unknown): Response {
  return new Response(JSON.stringify(obj), { headers: jsonHeaders() });
}
function error(codigo: number, mensaje: string): Response {
  return new Response(JSON.stringify({ message: mensaje }), { status: codigo, headers: jsonHeaders() });
}
// Listas: Content-Range/Accept-Range siempre y 206 solo si el range trunca
// (contrato "206 Partial Content collection").
function listaResponse(
  pagina: unknown, status: number, params: URLSearchParams, total: number,
  ini: number, itemtype: string, data?: unknown, rawdata?: unknown,
): Response {
  const esSearch = data !== undefined;
  const cuerpo = esSearch ? { totalcount: total, count: (pagina as any[]).length, range: `${ini}-${ini + (pagina as any[]).length - 1}`, data, rawdata } : pagina;
  const headers: Record<string, string> = {
    ...jsonHeaders(),
    'Content-Range': `${ini}-${ini + (pagina as any[]).length - 1}/${total}`,
    'Accept-Range': `${itemtype} 5000`,
  };
  return new Response(JSON.stringify(cuerpo), { status, headers });
}

// ── arranque ─────────────────────────────────────────────────────────────────
export function iniciarShim(opts: OpcionesShim = {}): Shim {
  const rutaDb = opts.dbPath ?? RUTA_DB_POR_DEFECTO;
  // `:memory:` (los tests) no tiene carpeta que crear; en Windows mkdirSync
  // recursivo sobre un directorio existente lanza EEXIST.
  if (rutaDb !== ':memory:' && !existsSync(dirname(rutaDb))) mkdirSync(dirname(rutaDb), { recursive: true });
  const db = new Database(rutaDb);
  db.exec('PRAGMA foreign_keys = ON;');
  prepararEsquema(db);
  const appToken = opts.appToken ?? process.env.GLPI_APP_TOKEN ?? '';
  // Sesiones en memoria: el contrato V1 también — solo initSession/killSession
  // escriben, nada de esto viaja a la BD.
  const sesiones = new Map<string, { login: string }>();

  const server = Bun.serve({
    port: opts.puerto ?? 3210,
    hostname: '127.0.0.1',
    // Un fallo interno nunca devuelven la página de error de Bun (rompería al
    // cliente que parsea JSON): el contrato responde token de error.
    fetch: (req: Request) =>
      manejar(req, db, appToken, sesiones).catch((e: unknown) => error(500, 'ERROR_SQL')),
  });
  return {
    port: server.port,
    db,
    parada: () => { server.stop({ closeAll: true } as any); db.close(); },
  };
}

async function manejar(req: Request, db: Database, appToken: string, sesiones: Map<string, { login: string }>): Promise<Response> {
  const url = new URL(req.url);
  const base = `${url.protocol}//${url.host}`;
  const api = `${base}/apirest.php`;
  let resto = url.pathname;
  // `/api/...` es alias documentado del `.htaccess` de GLPI: lo atiendo para
  // que el Location de un 201 (`<base>/api/Ticket/N`) apunte a algo vivo.
  if (resto === '/apirest.php' || resto === '/apirest.php/') resto = '';
  else if (resto.startsWith('/apirest.php/')) resto = resto.slice('/apirest.php/'.length);
  else if (resto === '/api' || resto === '/api/') resto = '';
  else if (resto.startsWith('/api/')) resto = resto.slice('/api/'.length);
  else return error(404, 'recurso fuera del shim: usa /apirest.php/...');

  // GET /apirest.php → texto de la doc: señal de autenticidad (§1 del informe).
  if (resto === '') return new Response(TEXTO_DOC, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

  if (appToken) {
    const dado = req.headers.get('App-Token') ?? url.searchParams.get('app_token') ?? '';
    if (!dado) return error(400, 'ERROR_APP_TOKEN_PARAMETERS_MISSING');
    if (dado !== appToken) return error(400, 'ERROR_WRONG_APP_TOKEN_PARAMETER');
  }

  const partes = resto.split('/').filter((p) => p.length);
  const cabecera = partes[0];

  // initSession funciona sin sesión; exige credenciales (informe §1).
  if (cabecera === 'initSession') {
    if (req.method !== 'GET') return error(400, 'ERROR_METHOD_NOT_ALLOWED');
    const auth = req.headers.get('Authorization') ?? '';
    const ut = auth.match(/^user_token\s+(\S+)/i);
    const bas = auth.match(/^Basic\s+(\S+)/i);
    if (!ut && !bas) return error(401, 'ERROR_LOGIN_PARAMETERS_MISSING');
    if (bas) {
      const dec = atob(bas[1]);
      if (!dec.includes(':') || !dec.split(':')[0]) return error(401, 'ERROR_LOGIN_PARAMETERS_MISSING');
      // Sin usuarios reales: Basic solo demuestra el handshake; un GLPI real
      // respondería ERROR_GLPI_LOGIN con credenciales falsas.
    }
    const token = crypto.randomUUID().replace(/-/g, '');
    sesiones.set(token, { login: ut ? 'usuario-token' : atob(bas![1]).split(':')[0] });
    const cuerpo: any = { session_token: token };
    if (url.searchParams.get('get_full_session') === 'true') {
      cuerpo.session = { glpi: { version: '11.0.0 (shim)', currentlogin: sesiones.get(token)!.login } };
    }
    return json(cuerpo);
  }

  // Todo lo demás exige sesión (cabecera o query string, como GLPI).
  const sessionToken = req.headers.get('Session-Token') ?? url.searchParams.get('session_token') ?? '';
  if (!sessionToken) return error(400, 'ERROR_SESSION_TOKEN_MISSING');
  if (!sesiones.has(sessionToken)) return error(400, 'ERROR_SESSION_TOKEN_INVALID');
  if (req.method === 'GET' && req.headers.get('content-length') && req.headers.get('content-length') !== '0') {
    return error(400, 'GET requests must have an empty body');
  }

  if (cabecera === 'killSession') {
    sesiones.delete(sessionToken);
    return json({ session_token: false });
  }
  if (cabecera === 'fullSession' || cabecera === 'getFullSession') {
    return json({ session: { glpi: { version: '11.0.0 (shim)', currentlogin: sesiones.get(sessionToken)!.login } } });
  }
  if (cabecera === 'getMyProfiles' || cabecera === 'getActiveProfile') {
    return json([{ id: 4, name: 'Super-Admin', is_default: 1 }]);
  }
  if (cabecera === 'getMyEntities' || cabecera === 'getActiveEntities') {
    return json({ entities: [{ id: 0, name: 'Root Entity', active: true }, { id: 1, name: 'Grupo Demo', active: false }] });
  }
  if (cabecera === 'changeActiveEntities' || cabecera === 'changeActiveProfile') {
    return json({ message: 'OK' });
  }
  if (cabecera === 'getMultipleItems') {
    const items: any[] = [];
    for (let i = 0; url.searchParams.get(`items[${i}][itemtype]`); i++) {
      const it = url.searchParams.get(`items[${i}][itemtype]`)!;
      const id = Number(url.searchParams.get(`items[${i}][items_id]`) ?? url.searchParams.get(`items[${i}][id]`) ?? -1);
      const obj = leerItem(db, it, id, url.searchParams, api);
      if (obj) items.push(obj);
    }
    return json(items);
  }
  if (cabecera === 'listSearchOptions') {
    const mapa = ETIQUETAS_BUSQUEDA[partes[1] ?? ''] ?? {};
    return json(Object.entries(mapa).map(([id, campo]) => ({
      id: Number(id), table: '', field: campo, name: campo, type: 'text', key: `${id}_1`,
    })));
  }
  if (cabecera === 'search') return buscar(db, partes[1] ?? 'Ticket', url.searchParams);

  // ── CRUD sobre itemtype ────────────────────────────────────────────────────
  const itemtype = cabecera;
  if (!ITEMTYPES.includes(itemtype)) return error(400, 'ERROR_RESOURCE_NOT_FOUND_NOR_COMMONDBTM');
  const idStr = partes[1];
  const sub = partes[2];

  if (req.method === 'GET') {
    if (idStr === undefined) {
      const items = listar(db, itemtype, url.searchParams, api);
      const [ini, fin] = rangoDe(url.searchParams);
      const pagina = items.slice(ini, fin + 1);
      return listaResponse(pagina, pagina.length < items.length ? 206 : 200, url.searchParams, items.length, ini, itemtype);
    }
    if (sub) {
      // Sub-ítems: solo el caso que consume el ciclo (adjuntos de un ticket).
      if (itemtype === 'Ticket' && sub === 'Document_Item') {
        // `filename`/`name`/`mime` salen por JOIN desde `glpi_documento_adjunto`: quien
        // deduplica por nombre de hoja (`envio.ts`, al cerrar un ticket) los necesita, y
        // `glpi_documento_item` solo guarda el vínculo `documents_id`.
        return json(db.prepare(
          `SELECT di.id, di.documents_id, di.itemtype, di.items_id, di.entities_id, di.use_notification,
                  da.name, da.filename, da.mime
           FROM glpi_documento_item di
           LEFT JOIN glpi_documento_adjunto da ON da.id = di.documents_id
           WHERE di.itemtype = ? AND di.items_id = ?`,
        ).all('Ticket', Number(idStr)) as any[]);
      }
      return json([]);
    }
    if (Number.isNaN(Number(idStr))) return error(400, 'ERROR_BAD_ARRAY');
    // Documento descargable: `Accept: application/octet-stream` o `?alt=media`
    // (APIRest.php L296-297); sin eso, metadatos JSON.
    const quiereBytes = itemtype === 'Document'
      && (url.searchParams.get('alt') === 'media'
        || (req.headers.get('Accept') ?? '').includes('application/octet-stream'));
    if (quiereBytes) {
      const f = db.prepare('SELECT * FROM glpi_documento_adjunto WHERE id = ?')
        .get(Number(idStr)) as { name: string; filename: string | null; mime: string | null; datos: Uint8Array | null } | undefined;
      if (!f || !f.datos) return error(404, 'ERROR_ITEM_NOT_FOUND');
      // El BLOB sale como Uint8Array<ArrayBufferLike>; BodyInit exige buffer no
      // compartido: el cast es por la lib de TS, no por el runtime.
      return new Response(f.datos as unknown as BodyInit, {
        headers: {
          'Content-Type': f.mime ?? 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${f.filename ?? f.name}"`,
        },
      });
    }
    const obj = leerItem(db, itemtype, Number(idStr), url.searchParams, api);
    if (obj === null) return error(404, 'ERROR_ITEM_NOT_FOUND');
    return new Response(JSON.stringify(obj), { headers: { ...jsonHeaders(), 'Last-Modified': 'now' } });
  }

  if (req.method === 'POST') {
    let cuerpo: any;
    try {
      const ct = req.headers.get('Content-Type') ?? '';
      if (ct.includes('multipart/form-data')) {
        // Informe §2: en multipart los parámetros viajan serializados dentro de
        // `uploadManifest` (APIRest.php decodifica ahí y rellena _filename[]).
        const form = await req.formData();
        const man = form.get('uploadManifest');
        if (typeof man !== 'string' || !man) return error(400, 'ERROR_BAD_ARRAY');
        cuerpo = JSON.parse(man);
        if (!cuerpo?.input || typeof cuerpo.input !== 'object') return error(400, 'ERROR_BAD_ARRAY');
        const fichero = form.get('filename[0]');
        if (fichero && typeof fichero !== 'string') {
          const f = fichero as File;
          cuerpo.input.datos = new Uint8Array(await f.arrayBuffer());
          cuerpo.input.filename = cuerpo.input._filename?.[0] ?? f.name;
          cuerpo.input.name = cuerpo.input.name ?? f.name;
          cuerpo.input.mime = f.type || 'application/octet-stream';
        }
      } else {
        cuerpo = await req.json();
      }
    } catch {
      return error(400, 'ERROR_BAD_ARRAY');
    }
    if (!cuerpo || cuerpo.input === undefined) return error(400, 'ERROR_BAD_ARRAY');
    const input = Array.isArray(cuerpo.input) ? null : cuerpo.input;

    if (input !== null) {
      const n = crearItem(db, itemtype, input);
      if (n < 0) return error(500, 'ERROR_GLPI_ADD');
      const esUpload = itemtype === 'Document' && input.datos !== undefined;
      return new Response(
        JSON.stringify(esUpload
          ? { id: n, message: 'Document move succeeded.', upload_result: {} }
          : { id: n }),
        { status: 201, headers: { ...jsonHeaders(), Location: `${base}/api/${itemtype}/${n}` } },
      );
    }
    // Bulk (informe §8.5): 207 con Link y por cada ítem su id o el mensaje.
    const resultados = (cuerpo.input as any[]).map((inp) => {
      const n = crearItem(db, itemtype, inp);
      return n < 0
        ? { id: false, message: "You don't have permission to perform this action." }
        : { id: n, message: '' };
    });
    return new Response(JSON.stringify(resultados), {
      status: 207,
      headers: { ...jsonHeaders(), Link: resultados.map((r) => `<${base}/api/${itemtype}/${r.id}>; rel=item`).join(',') },
    });
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    let cuerpo: any;
    try { cuerpo = await req.json(); } catch { return error(400, 'ERROR_BAD_ARRAY'); }
    if (cuerpo?.input === undefined) return error(400, 'ERROR_BAD_ARRAY');
    const lista = Array.isArray(cuerpo.input) ? cuerpo.input : [cuerpo.input];
    const ok: any[] = [];
    const mal: any[] = [];
    for (const inp of lista) {
      const id = idStr !== undefined ? Number(idStr) : Number(inp.id);
      if (Number.isNaN(id)) return error(400, 'ERROR_BAD_ARRAY');
      if (actualizarItem(db, itemtype, id, inp)) ok.push({ [id]: true, message: '' });
      else mal.push({ [id]: false, message: 'ERROR_ITEM_NOT_FOUND' });
    }
    if (mal.length && !ok.length) return error(404, 'ERROR_ITEM_NOT_FOUND');
    return new Response(JSON.stringify([...ok, ...mal]), { status: mal.length ? 207 : 200, headers: jsonHeaders() });
  }

  if (req.method === 'DELETE') {
    if (idStr === undefined || Number.isNaN(Number(idStr))) return error(400, 'ERROR_BAD_ARRAY');
    const id = Number(idStr);
    if (itemtype === 'Ticket') {
      const f = db.prepare('SELECT glpi_id FROM ticket WHERE glpi_id = ?').get(id);
      if (!f) return error(404, 'ERROR_ITEM_NOT_FOUND');
      if (url.searchParams.get('force_purge') === 'true') {
        db.prepare('DELETE FROM ticket WHERE glpi_id = ?').run(id);
        db.prepare('DELETE FROM glpi_actor WHERE glpi_id = ? AND itemtype = ?').run(id, 'Ticket');
      } else {
        db.prepare('UPDATE ticket SET is_deleted = 1 WHERE glpi_id = ?').run(id); // a la papelera
      }
      return new Response(null, { status: 204 });
    }
    const tabla = TABLA_OTROS[itemtype];
    if (!tabla || itemtype === 'Entity') return error(400, 'ERROR_METHOD_NOT_ALLOWED');
    db.prepare(`DELETE FROM ${tabla} WHERE id = ?`).run(id);
    return new Response(null, { status: 204 });
  }

  return error(400, 'ERROR_METHOD_NOT_ALLOWED');
}

// ── CLI ──────────────────────────────────────────────────────────────────────
if (import.meta.main) {
  const idx = process.argv.indexOf('--puerto');
  const puerto = idx >= 0 ? Number(process.argv[idx + 1]) : 3210;
  const idxDb = process.argv.indexOf('--db');
  const dbPath = idxDb >= 0 ? process.argv[idxDb + 1] : undefined;
  const shim = iniciarShim({ puerto, dbPath });
  console.log(`shim GLPI V1 en http://127.0.0.1:${shim.port}/apirest.php (db: ${dbPath ?? RUTA_DB_POR_DEFECTO})`);
  console.log('App-Token exigido solo si GLPI_APP_TOKEN está definido en el entorno.');
}
