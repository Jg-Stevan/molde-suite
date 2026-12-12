// Visor local de solo lectura del gestor (Fase 4 del plan v2, 2026-12-11). Una vista de los
// tickets de GLPI de la empresa simulada: NO arranca servidor y NO escribe — abre `empresa.db`
// en solo-lectura y muestra los tickets agrupados por cliente (H9/D3), su estado y si llevan
// evidencia adjunta. Es puro consultorio: jamás toca un veredicto ni el papel.
//
//   bun scripts/gestor/visor.ts [--db <ruta>]
//
// El agrupamiento usa la columna `cliente_id` del ticket (que `envio.ts`/`pedidos.ts` crean
// con el cliente) y, si falta, la línea `Cliente:` del contenido — el shim no publica esa
// columna por REST, pero el visor lee la base directa, así que las dos fuentes están.

import { abrir, RUTA_DB } from '../empresa/base.ts';

/** Vocabulario de estados (mismo que el shim, verificado en src/Ticket.php). */
const ESTADO: Record<number, string> = { 1: 'new', 2: 'assign', 3: 'planned', 4: 'waiting', 5: 'solved', 6: 'closed' };

type FilaTicket = {
  glpi_id: number;
  name: string;
  status_int: number | null;
  status: string | null;
  content: string | null;
  cliente_id: string | null;
  tipo_documento: string | null;
};

function existeTabla(db: ReturnType<typeof abrir>, tabla: string): boolean {
  return !!db.prepare("SELECT 1 t FROM sqlite_master WHERE type='table' AND name=?").get(tabla);
}

/** Estado numérico del ticket: `status_int` (lo pone el shim) o el texto heredado `status`. */
function estadoDe(t: FilaTicket): { n: number | null; label: string } {
  const n = t.status_int != null ? Number(t.status_int) : Number(t.status);
  if (Number.isFinite(n) && ESTADO[n]) return { n, label: ESTADO[n] };
  return { n: Number.isFinite(n) ? n : null, label: t.status ?? '?' };
}

/** Cliente del ticket: columna `cliente_id` (primario) o la línea `Cliente:` del contenido. */
function clienteDe(t: FilaTicket, nombres: Map<string, string>): { id: string; nombre: string } {
  if (t.cliente_id) return { id: t.cliente_id, nombre: nombres.get(t.cliente_id) ?? t.cliente_id };
  const m = (t.content ?? '').match(/^Cliente:\s*([^\s—]+)\s*—\s*(.+)$/m);
  if (m) return { id: m[1]!, nombre: m[2]!.trim() };
  return { id: '(sin cliente)', nombre: '(sin cliente)' };
}

function main(): void {
  const db = abrir({ soloLectura: true });
  if (!existeTabla(db, 'ticket') || !existeTabla(db, 'cliente')) {
    console.error(`la base ${RUTA_DB} no tiene ticket/cliente — créala con \`base.ts --crear\`.`);
    process.exit(1);
  }
  const nombres = new Map<string, string>();
  for (const c of db.prepare('SELECT id, nombre FROM cliente').all() as { id: string; nombre: string }[]) {
    nombres.set(c.id, c.nombre);
  }

  const tickets = db
    .prepare('SELECT glpi_id, name, status_int, status, content, cliente_id, tipo_documento FROM ticket WHERE glpi_id IS NOT NULL AND is_deleted = 0 ORDER BY glpi_id')
    .all() as FilaTicket[];

  // Adjuntos por ticket (glpi_documento_item une el filename del Document). Las tablas GLPI
  // nativas sólo existen si el shim ya corrió; sin ellas, «sin evidencia».
  const adjuntos = new Map<number, string[]>();
  if (existeTabla(db, 'glpi_documento_item') && existeTabla(db, 'glpi_documento_adjunto')) {
    const filas = db
      .prepare(
        `SELECT di.items_id AS ticket, da.filename AS filename
         FROM glpi_documento_item di LEFT JOIN glpi_documento_adjunto da ON da.id = di.documents_id
         WHERE di.itemtype = 'Ticket'`,
      )
      .all() as { ticket: number; filename: string | null }[];
    for (const f of filas) {
      const arr = adjuntos.get(Number(f.ticket)) ?? [];
      arr.push(f.filename ?? '(sin nombre)');
      adjuntos.set(Number(f.ticket), arr);
    }
  }

  // Agrupar por cliente.
  const porCliente = new Map<string, { nombre: string; tickets: FilaTicket[] }>();
  for (const t of tickets) {
    const { id, nombre } = clienteDe(t, nombres);
    const grupo = porCliente.get(id) ?? { nombre, tickets: [] };
    grupo.tickets.push(t);
    porCliente.set(id, grupo);
  }

  console.log(`visor GLPI (solo lectura) · base ${RUTA_DB} · ${tickets.length} ticket(s) · ${porCliente.size} cliente(s)\n`);
  const ids = [...porCliente.keys()].sort();
  let abiertos = 0;
  for (const id of ids) {
    const grupo = porCliente.get(id)!;
    console.log(`== ${id} — ${grupo.nombre} (${grupo.tickets.length} ticket[s]) ==`);
    for (const t of grupo.tickets) {
      const { n, label } = estadoDe(t);
      if (n != null && n < 5) abiertos++;
      const ev = adjuntos.get(Number(t.glpi_id));
      const evidencia = ev?.length ? `evidencia: ${ev.join(', ')}` : 'evidencia: —';
      // El nombre del ticket ya empieza por el tipo (`nombreTicket`); solo se repite si difiere.
      const tipo = t.tipo_documento && !(t.name ?? '').startsWith(t.tipo_documento) ? ` · ${t.tipo_documento}` : '';
      console.log(`  #${t.glpi_id} [${label}${n != null ? ` (${n})` : ''}]${tipo} ${t.name || '(sin nombre)'}`);
      console.log(`      ${evidencia}`);
    }
    console.log('');
  }
  const cerrados = tickets.length - abiertos;
  console.log(`totales: ${tickets.length} tickets · abiertos (status<5): ${abiertos} · cerrados/solved: ${cerrados}`);
  db.close();
}

if (import.meta.main) {
  main();
}