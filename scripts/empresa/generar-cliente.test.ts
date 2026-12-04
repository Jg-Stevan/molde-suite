// Tests del lote atado a cliente (tarea #40): `generar.ts --cliente` y `--podar`.
//
//   bun test scripts/empresa/generar-cliente.test.ts
//
// No importa el script (solo `huecosDePlantilla`, que es pura): `generar.ts` ejecuta al cargar,
// abre la base y escribe disco, así que se corre como proceso hijo sobre una base de DEMO en
// `tmpdir()` — cero artefactos en el repo y cero riesgo para `scripts/empresa/empresa.db` (el
// mismo criterio de `scripts/gestor/ciclo.test.ts`).
//
// Qué fija cada bloque, y por qué puede fallar sin que nada más se ponga rojo:
//
//  1. EL VÍNCULO ES COMPROBABLE, no declarado. `documento.cliente_id` relleno no prueba nada si el
//     papel no nombra al cliente (medido en #40: las 60 hojas del lote #39 no mencionaban a ninguno
//     de los 5). Aquí se exige además que el nombre esté DENTRO del `.html` escrito en disco.
//  2. La rotación depende del índice de la hoja, no del tamaño del lote (`A2,A5` con `--n 4`).
//  3. El manifiesto cuenta lo mismo que la base (el defecto de #39: 792 filas vs 36 hojas).
//  4. La guarda anti-historia sigue negándose con `--cliente` puesto y sin tocar una fila.
//  5. `--podar` borra filas sin generar hoja, no deja verdad huérfana, no toca `DEMO-*`/`GT-*`, no
//     toca un PNG y saca del manifiesto las hojas que ya no existen.
//  6. Las banderas mal dichas se niegan (`--podar` contradictorio, `--cliente` inexistente) y una
//     base sin sello no se siembra ni para leer clientes.
//
// El banco de plantillas vive FUERA del repo (§9): si no está en esta máquina, los bloques que
// necesitan papel se saltan con aviso en vez de fallar.

import { afterAll, expect, test } from 'bun:test';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Database } from 'bun:sqlite';

import { CLIENTES } from './base.ts';
import { huecosDePlantilla } from './generar.ts';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BANCO_REAL = resolve(process.env.BANCO_IMAGENES ?? join(RAIZ, '..', 'BANCO-IMAGENES'));
/** Mismas rutas relativas que calcula `PLANTILLA` en `generar.ts` (directiva §9c: el `.html` es el
 *  activo, y sin él no hay papel que diligenciar). */
const PLANTILLAS: [string[], string][] = [
  [['01-RECIBO-DE-PAGO', 'escaneado', 'entrega de dinero', 'Editor pagina.html'], 'recibo_pago'],
  [['02-RECIBO-DE-ENTREGA', 'escaneado', 'comprobante entrega', 'Comprobante de entrega molde.html'], 'comprobante_entrega'],
];
const HAY_BANCO = PLANTILLAS.every(([tramos]) => existsSync(join(BANCO_REAL, ...tramos)));

const hechas: string[] = [];
afterAll(async () => {
  while (hechas.length) {
    const dir = hechas.pop()!;
    // Windows libera el manejo de SQLite con retraso tras cerrar el proceso hijo: sin reintento el
    // `rmSync` da EBUSY. Si aun así queda se avisa (es `tmpdir()`, no el repo).
    for (const pausa of [0, 100, 400, 1200]) {
      if (pausa) await new Promise((listo) => setTimeout(listo, pausa));
      try {
        rmSync(dir, { recursive: true, force: true });
        break;
      } catch { /* reintenta */ }
    }
    if (existsSync(dir)) console.log(`(temporal sin borrar: ${dir})`);
  }
}, 180_000);

function correr(argutos: string[], esperarFallo = false): { salida: string; code: number } {
  const r = Bun.spawnSync([process.execPath, ...argutos], { cwd: RAIZ, env: process.env });
  const salida = `${r.stdout.toString()}${r.stderr.toString()}`;
  if (!esperarFallo && r.exitCode !== 0) {
    throw new Error(`\`bun ${argutos.join(' ')}\` salió con ${r.exitCode}\n${salida}`);
  }
  return { salida, code: r.exitCode };
}

const CARPETA = mkdtempSync(join(tmpdir(), 'generar-cliente-'));
hechas.push(CARPETA);
const LAB_DB = join(CARPETA, 'demo.db');
const LAB_BANCO = join(CARPETA, 'banco');
correr(['scripts/empresa/base.ts', '--crear', '--db', LAB_DB]);
for (const [tramos] of PLANTILLAS) {
  const destino = join(LAB_BANCO, ...tramos);
  mkdirSync(dirname(destino), { recursive: true });
  copyFileSync(join(BANCO_REAL, ...tramos), destino);
}

/** El `--sin-png` es deliberado en todo el archivo: se prueba el enlace papel↔base, y Chrome añadiría
 *  ~40 s y una dependencia de la máquina. El raster real se mide al correr el lote (#40). */
const generar = (extra: string[], esperarFallo = false): { salida: string; code: number } =>
  correr(['scripts/empresa/generar.ts', '--db', LAB_DB, '--banco', LAB_BANCO, '--sin-png', ...extra], esperarFallo);

const htmlDe = (tipo: string, variante: string, id: string): string =>
  readFileSync(join(LAB_BANCO, '03-GENERADOS', tipo, variante, `${id}.html`), 'utf8');

function sondear<T>(sql: string, ...params: unknown[]): T[] {
  const db = new Database(LAB_DB, { readonly: true });
  try {
    return db.prepare(sql).all(...params) as T[];
  } finally {
    db.close();
  }
}
const conta = (sql: string, ...params: unknown[]): number => Number(sondear<{ n: number }>(sql, ...params)[0]?.n ?? 0);
const verdad = (doc: string, campo: string): string | null =>
  sondear<{ valor: string | null }>('SELECT valor FROM campo_esperado WHERE documento_id = ? AND campo_id = ?', doc, campo)[0]?.valor ?? null;

const SALTO = 'no hay banco de plantillas en esta máquina (§9): se salta el enlace cliente↔papel';
const docsGen = (): { id: string; cliente_id: string | null }[] =>
  sondear<{ id: string; cliente_id: string | null }>(
    "SELECT id, cliente_id FROM documento WHERE origen = 'generado-banco' ORDER BY id",
  );
function cuentaPng(): number {
  const raiz = join(LAB_BANCO, '03-GENERADOS');
  if (!existsSync(raiz)) return 0;
  let n = 0;
  for (const t of readdirSync(raiz, { withFileTypes: true })) {
    if (!t.isDirectory()) continue;
    for (const v of readdirSync(join(raiz, t.name), { withFileTypes: true })) {
      if (!v.isDirectory()) continue;
      n += readdirSync(join(raiz, t.name, v.name)).filter((f) => f.endsWith('.png')).length;
    }
  }
  return n;
}

// ── 1 · el vínculo se comprueba en el papel ───────────────────────────────────────
test('lote con cliente: 5 hojas, 5 usuarios y el nombre IMPRESO en el .html', { timeout: 180_000 }, () => {
  if (!HAY_BANCO) return console.log(`(salto: ${SALTO})`);
  expect(huecosDePlantilla('recibo_pago'), 'el .html del banco no tiene huecos reconocidos').not.toBeNull();
  const r = generar(['--tipos', 'recibo_pago', '--variantes', 'A', '--n', '5', '--cliente', 'auto']);
  expect(r.salida).toMatch(/cliente: auto/);

  const filas = docsGen();
  expect(filas.map((f) => f.id)).toEqual([1, 2, 3, 4, 5].map((i) => `GEN-REC-A-0${i}`));
  expect(filas.map((f) => f.cliente_id)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
  expect(conta('SELECT COUNT(*) n FROM documento WHERE origen = ? AND cliente_id IS NULL', 'generado-banco')).toBe(0);

  for (const f of filas) {
    const c = CLIENTES.find((x) => x.id === f.cliente_id)!;
    expect(verdad(f.id!, 'pagador_nombre'), `${f.id}: la verdad no nombra al cliente`).toBe(c.nombre);
    expect(verdad(f.id!, 'pagador_dni')).toBe(c.documento.replace(/^CC /, ''));
    // Lo impreso. Si `aplicarCliente` mutara solo la verdad, la fila existiría sobre un papel que
    // dice otra cosa — exactamente el defecto que hay que impedir.
    const papel = htmlDe('recibo_pago', 'A', f.id!);
    expect(papel.includes(c.nombre), `${f.id}: el .html no imprime a ${c.nombre}`).toBe(true);
    expect(papel.includes(c.cif), `${f.id}: el .html no imprime el CIF del cliente`).toBe(true);
  }

  // El cliente es el PAGADOR, no el emisor (la otra parte del recibo sigue saliendo de `ficcion.ts`).
  const emisor = verdad('GEN-REC-A-01', 'emisor_nombre');
  expect(emisor).toBeTruthy();
  expect(CLIENTES.some((c) => c.nombre === emisor)).toBe(false);
});

// ── 2 · la rotación va por índice de hoja ─────────────────────────────────────────
test('--cliente A2,A5: solo esos dos, rotando por índice (no por posición de lote)', { timeout: 120_000 }, () => {
  if (!HAY_BANCO) return;
  generar(['--tipos', 'recibo_pago', '--variantes', 'F', '--n', '4', '--cliente', 'A2,A5']);
  expect(docsGen().filter((f) => f.id!.startsWith('GEN-REC-F-')).map((f) => f.cliente_id))
    .toEqual(['A2', 'A5', 'A2', 'A5']);
  // A-01..05 no se movieron: un lote parcial no reetiqueta lo que no generó.
  expect(docsGen().filter((f) => f.id!.startsWith('GEN-REC-A-')).map((f) => f.cliente_id))
    .toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
  // Cada nombre impreso es el de SU fila: `cliente_id` y papel tienen que concordar hoja por hoja.
  for (const f of docsGen().filter((x) => x.id!.startsWith('GEN-REC-F-'))) {
    expect(verdad(f.id!, 'pagador_nombre'), `${f.id}: el papel no nombra a su cliente`)
      .toBe(CLIENTES.find((c) => c.id === f.cliente_id)!.nombre);
  }
  // La rotación depende del índice, no del lote: la hoja 1 y la 3 de la MISMA lista comparten papel
  // de usuario. (El par gemelo A↔F de #39 se comprueba en `verdad-hueco.test.ts`; compararlas aquí
  // sería mentir, porque cada lote usó una lista de clientes distinta.)
  expect(verdad('GEN-REC-F-03', 'pagador_nombre')).toBe(verdad('GEN-REC-F-01', 'pagador_nombre'));
  expect(verdad('GEN-REC-F-02', 'pagador_nombre')).not.toBe(verdad('GEN-REC-F-01', 'pagador_nombre'));
});

// ── 3 · el manifiesto cuenta la base ──────────────────────────────────────────────
test('MANIFIESTO.json: hoja por hoja dice su cliente y coincide con la base', { timeout: 120_000 }, () => {
  if (!HAY_BANCO) return;
  const m = JSON.parse(readFileSync(join(LAB_BANCO, '03-GENERADOS', 'MANIFIESTO.json'), 'utf8')) as {
    lote: { cliente: string; cliente_rotacion: string[]; podar: string[] };
    totales: { hojas_con_usuario: number; hojas: number };
    no_sembrado: Record<string, string>;
    filas: { documento_id: string; tipo: string; cliente_id?: string | null; cliente_nombre?: string | null }[];
  };
  expect(m.lote.cliente).toBe('A2,A5');
  expect(m.lote.cliente_rotacion).toEqual(['A2 Luis Demo Márquez', 'A5 Nora Demo Peña']);
  expect(m.lote.podar).toEqual([]);
  const enBase = new Map(docsGen().map((f) => [f.id, f.cliente_id]));
  const delBanco = m.filas.filter((f) => f.documento_id.startsWith('GEN-'));
  expect(delBanco).toHaveLength(9); // 5 de la letra A + 4 de la F: las del lote anterior se conservan
  for (const f of delBanco) {
    expect(f.cliente_id, `${f.documento_id}: manifiesto vs base`).toBe(enBase.get(f.documento_id));
    expect(f.cliente_nombre).toBe(CLIENTES.find((c) => c.id === f.cliente_id)?.nombre ?? null);
  }
  expect(m.totales.hojas_con_usuario).toBe(9);
  // La deuda honesta, por escrito: dirección y cargo del cliente no salen en el papel.
  expect(Object.keys(m.no_sembrado)).toContain('direccion_cliente');
  expect(Object.keys(m.no_sembrado)).toContain('cargo_cliente');
});

// ── 4 · gate anti-historia con el lote atado a cliente ────────────────────────────
test('una hoja con corrida medida bloquea la re-siembra y no deja la base a medias', { timeout: 120_000 }, () => {
  if (!HAY_BANCO) return;
  const antes = { docs: conta('SELECT COUNT(*) n FROM documento'), campos: conta('SELECT COUNT(*) n FROM campo_esperado'), nombre: verdad('GEN-REC-A-02', 'pagador_nombre') };
  const db = new Database(LAB_DB);
  db.exec("INSERT INTO corrida (documento_id,molde_id,molde_version,motor,score,json) VALUES ('GEN-REC-A-02','m','1','sonda',1,'{}')");
  db.close();

  const r = generar(['--tipos', 'recibo_pago', '--variantes', 'A', '--n', '5', '--cliente', 'auto'], true);
  expect(r.code).not.toBe(0);
  expect(r.salida).toMatch(/tienen corridas medidas/);
  expect(conta('SELECT COUNT(*) n FROM documento')).toBe(antes.docs);
  expect(conta('SELECT COUNT(*) n FROM campo_esperado')).toBe(antes.campos);
  // La verdad de la hoja ocupada sigue siendo la del lote anterior: no se reescribió ni una fila.
  expect(verdad('GEN-REC-A-02', 'pagador_nombre')).toBe(antes.nombre);

  const limpia = new Database(LAB_DB);
  limpia.exec("DELETE FROM corrida WHERE motor = 'sonda'");
  limpia.close();
});

// ── 5 · `--podar` ─────────────────────────────────────────────────────────────────
test('--podar quita letras sin generar hoja y sin tocar DEMO/GT ni un PNG', { timeout: 120_000 }, () => {
  if (!HAY_BANCO) return;
  const demo = conta("SELECT COUNT(*) n FROM documento WHERE id LIKE 'DEMO-%'");
  const gt = conta("SELECT COUNT(*) n FROM documento WHERE id LIKE 'GT-%'");
  const pngAntes = cuentaPng();
  expect(demo).toBe(5);
  expect(pngAntes).toBe(0); // todo el archivo corre con --sin-png: no hay raster que perder

  const r = generar(['--tipos', 'recibo_pago', '--variantes', 'F', '--n', '1', '--podar', 'A', '--cliente', 'auto']);
  expect(r.salida).toMatch(/podados \(--podar\)/);
  expect(docsGen().map((f) => f.id)).toEqual(['GEN-REC-F-01']); // `A` fuera, el lote nuevo dentro
  expect(conta("SELECT COUNT(*) n FROM campo_esperado WHERE documento_id NOT IN (SELECT id FROM documento)")).toBe(0);
  expect(conta("SELECT COUNT(*) n FROM documento WHERE id LIKE 'DEMO-%'")).toBe(demo);
  expect(conta("SELECT COUNT(*) n FROM documento WHERE id LIKE 'GT-%'")).toBe(gt);
  expect(cuentaPng()).toBe(pngAntes);

  // El manifiesto ya no anuncia las hojas podadas (si las conservara, contaría papel que no existe).
  const m = JSON.parse(readFileSync(join(LAB_BANCO, '03-GENERADOS', 'MANIFIESTO.json'), 'utf8')) as {
    lote: { podar: string[] }; filas: { documento_id: string }[];
  };
  expect(m.lote.podar).toEqual(['A']);
  expect(m.filas.filter((f) => f.documento_id.startsWith('GEN-REC-A-'))).toEqual([]);
});

// ── 6 · las banderas mal dichas se niegan ─────────────────────────────────────────
test('--podar y --variantes sobre la misma letra se niegan antes de tocar nada', { timeout: 120_000 }, () => {
  if (!HAY_BANCO) return;
  const antes = conta('SELECT COUNT(*) n FROM documento');
  const r = generar(['--tipos', 'recibo_pago', '--variantes', 'A', '--podar', 'A,B'], true);
  expect(r.code).not.toBe(0);
  expect(r.salida).toMatch(/se contradicen/);
  expect(conta('SELECT COUNT(*) n FROM documento')).toBe(antes);
});

test('--cliente con un id que no está en la base se niega y lista los sembrados', { timeout: 120_000 }, () => {
  const r = generar(['--tipos', 'recibo_pago', '--variantes', 'C', '--n', '1', '--cliente', 'A9'], true);
  expect(r.code).not.toBe(0);
  expect(r.salida).toMatch(/no existe «A9»/);
  expect(r.salida).toMatch(/A1, A2, A3, A4, A5/);
});

// El sello es lo que autoriza a escribir: se comprueba ANTES de leer plantillas y de rasterizar
// (antes de #40 estaba al final, y una base sin sello tiraba el lote después de 20 Chromes).
test('una base sin sello de DEMO no se siembra, ni siquiera para leer clientes', { timeout: 120_000 }, () => {
  const ruta = join(CARPETA, 'sin-sello.db');
  new Database(ruta).close(); // archivo vacío: `abrir()` le pone el esquema, pero no el sello
  const r = correr(
    ['scripts/empresa/generar.ts', '--db', ruta, '--banco', LAB_BANCO, '--sin-png', '--tipos', 'recibo_pago', '--variantes', 'A', '--n', '1', '--cliente', 'auto'],
    true,
  );
  expect(r.code).not.toBe(0);
  expect(r.salida).toMatch(/no lleva el sello de DEMO/);
});
