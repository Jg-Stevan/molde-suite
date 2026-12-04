// Tests del ciclo empresa→ticket→arreglo (`scripts/gestor/ciclo.ts`).
//
//   bun test scripts/gestor
//
// No importan el script: `ciclo.ts` ejecuta al cargar (abre la BD, arranca el shim y
// llama a `process.exit`), así que se corre como proceso hijo sobre una base de DEMO
// generada en `tmpdir()` — cero artefactos en el repo y cero riesgo para la base viva.
//
// Qué fija, y por qué puede fallar:
//
//  1. IDEMPOTENCIA DE LA SIEMBRA (bug medido 2026-12-04). La guarda de `sembrarArreglo`
//     consultaba `molde_id = 'ciclo-arreglo'` y el `INSERT` escribía
//     `molde_id = control.moldeId` + `motor = 'ciclo-demo'`: nunca acertaba y cada pasada
//     sembraba una corrida arreglo nueva (medido con la guarda vieja: 3 pasadas → 14
//     corridas y 196 lecturas sobre una base `--crear` limpia, frente a 12 y 172). Aquí se
//     compara la pasada 3 contra la 2: mismo conteo o el test se pone rojo.
//  2. LA MARCA NO MIENTE sobre el molde: la corrida arreglo lleva el `molde_id`/
//     `molde_version` del control y se distingue por `motor`.
//  3. El filtro por motor explícito (`--motor ciclo-demo`) sigue cerrando el tramo
//     resuelto: sin el alias de la familia de siembra, esa corrida quedaría fuera del
//     `WHERE` y los tickets no se cerrarían (0 resueltos sin un solo aviso).
//  4. HONESTIDAD del «resuelto»: todo ticket cerrado de esta tanda pertenece al ÚNICO
//     documento al que la siembra le plantó una corrida arreglo. Es construcción de la
//     siembra, no una lectura real del motor que haya dejado de fallar.

import { expect, test, afterAll } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Database } from 'bun:sqlite';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Carpetas de `tmpdir()` creadas por este archivo: nada de artefactos en el repo. */
const hechas: string[] = [];

afterAll(async () => {
  while (hechas.length) {
    const dir = hechas.pop()!;
    // Windows libera el manejo de SQLite con retraso tras cerrar el proceso hijo: sin
    // reintento el `rmSync` da EBUSY. Si aun así queda, se avisa (es `tmpdir()`, no el
    // repo) en vez de poner el suite en rojo por una limpieza.
    for (const pausa of [0, 100, 400, 1200]) {
      if (pausa) await new Promise((listo) => setTimeout(listo, pausa));
      try {
        rmSync(dir, { recursive: true, force: true });
        break;
      } catch { /* reintenta */ }
    }
    if (existsSync(dir)) console.log(`(temporal sin borrar: ${dir})`);
  }
}, 120_000);

type Medidas = {
  corridas: number; lecturas: number; tickets: number;
  abiertos: number; resueltos: number;
  porMotor: Record<string, number>;
  docsArreglo: string[]; docsResueltos: string[];
};

/** Corre el script hijo y exige salida 0 (si el ciclo se cae, el test falla con su stderr). */
function correr(argutos: string[]): string {
  const r = Bun.spawnSync([process.execPath, ...argutos], { cwd: RAIZ, env: process.env });
  const stdout = r.stdout.toString();
  if (r.exitCode !== 0) {
    throw new Error(`\`bun ${argutos.join(' ')}\` salió con ${r.exitCode}\n${stdout}\n${r.stderr.toString()}`);
  }
  return stdout;
}

const nuevaBase = (nombre: string): string => {
  const carpeta = mkdtempSync(join(tmpdir(), 'ciclo-test-'));
  hechas.push(carpeta);
  const ruta = join(carpeta, `${nombre}.db`);
  correr(['scripts/empresa/base.ts', '--crear', '--db', ruta]);
  return ruta;
};

const pasada = (ruta: string, extra: string[] = []): string =>
  correr(['scripts/gestor/ciclo.ts', '--db', ruta, '--demo', ...extra]);

function medir(ruta: string): Medidas {
  const db = new Database(ruta, { readonly: true });
  try {
    const n = (sql: string): number => Number((db.prepare(sql).get() as { n: number }).n);
    const porMotor: Record<string, number> = {};
    for (const g of db.prepare('SELECT motor, COUNT(*) n FROM corrida GROUP BY 1 ORDER BY 1').all() as { motor: string; n: number }[]) {
      porMotor[g.motor] = g.n;
    }
    return {
      corridas: n('SELECT COUNT(*) n FROM corrida'),
      lecturas: n('SELECT COUNT(*) n FROM lectura'),
      tickets: n('SELECT COUNT(*) n FROM ticket'),
      abiertos: n('SELECT COUNT(*) n FROM ticket WHERE COALESCE(status_int,1) < 5'),
      resueltos: n('SELECT COUNT(*) n FROM ticket WHERE COALESCE(status_int,1) >= 5'),
      porMotor,
      docsArreglo: (db.prepare("SELECT documento_id d FROM corrida WHERE motor = 'ciclo-arreglo' ORDER BY 1")
        .all() as { d: string }[]).map((r) => r.d),
      docsResueltos: (db.prepare('SELECT DISTINCT documento_id d FROM ticket WHERE COALESCE(status_int,1) >= 5 ORDER BY 1')
        .all() as { d: string }[]).map((r) => r.d),
    };
  } finally {
    db.close();
  }
}

/** Los conteos que definen «la pasada no añadió nada». Se compara el objeto entero: si el
 *  bug vuelve, cambia `corridas`, `lecturas` y `porMotor` a la vez y el diff lo muestra. */
const conteo = (m: Medidas) => ({
  corridas: m.corridas, lecturas: m.lecturas, tickets: m.tickets,
  abiertos: m.abiertos, resueltos: m.resueltos, porMotor: m.porMotor,
});

// ── 1 · idempotencia: 3 pasadas == 2 pasadas ──────────────────────────────────────
test('ciclo · la pasada 3 no siembra nada nuevo: mismas corridas, lecturas y tickets que la 2', () => {
  const ruta = nuevaBase('idem');
  pasada(ruta);
  const tras2 = pasada(ruta);
  const m2 = medir(ruta);
  const tras3 = pasada(ruta);
  const m3 = medir(ruta);

  // No vacuo: si la siembra no hiciera nada, la igualdad de abajo sería trivial y el
  // test verde sin poder fallar. Se exige que el ciclo realmente dejó mesa.
  expect(m2.tickets).toBeGreaterThan(0);
  expect(m2.resueltos).toBeGreaterThan(0);
  expect(m2.corridas).toBeGreaterThan(0);

  expect(conteo(m3)).toEqual(conteo(m2));

  // Y lo que dice el propio script por stdout, para que el conteo de tabla no se
  // contradiga con la métrica publicada (la pasada 2 y la 3 no crean ni cierran nada).
  for (const salida of [tras2, tras3]) {
    expect(salida).toContain('creados esta pasada: 0');
    expect(salida).toContain('resueltos esta pasada: 0');
    expect(salida.includes('sembrada ronda de demo')).toBe(false);
  }
}, 180_000);

// ── 2 · la marca de la siembra no miente sobre el molde ───────────────────────────
test('ciclo · la corrida arreglo se distingue por motor y conserva el molde del control', () => {
  const ruta = nuevaBase('marca');
  pasada(ruta);
  const db = new Database(ruta, { readonly: true });
  try {
    const arreglo = db.prepare("SELECT * FROM corrida WHERE motor = 'ciclo-arreglo'").all() as
      { documento_id: string; molde_id: string; molde_version: string; motor: string }[];
    expect(arreglo.length).toBe(1); // una sola, y con la guarda vieja eran N por pasada
    const a = arreglo[0]!;
    // La marca vive en `motor` (lo que escribe el INSERT), no en `molde_id`: si alguien
    // vuelve a poner el rótulo ahí, el `molde_id` deja de ser el del control y esto salta.
    expect(a.molde_id).not.toBe('ciclo-arreglo');
    const ronda1 = db.prepare(
      'SELECT molde_id, molde_version FROM corrida WHERE documento_id = ? AND motor = ?',
    ).get(a.documento_id, 'ciclo-demo') as { molde_id: string; molde_version: string } | undefined;
    expect(ronda1).toBeDefined();
    expect(a.molde_id).toBe(ronda1!.molde_id);
    expect(a.molde_version).toBe(ronda1!.molde_version);
    // El arreglo no se siembra sobre un documento con corridas reales del motor.
    const reales = db.prepare("SELECT COUNT(*) n FROM corrida WHERE motor NOT IN ('ciclo-demo','ciclo-arreglo')").get() as { n: number };
    expect(reales.n).toBe(0);
  } finally {
    db.close();
  }
}, 180_000);

// ── 3 · filtrar por motor no apaga el tramo resuelto ──────────────────────────────
test('ciclo · con --motor ciclo-demo el arreglo sigue cerrando tickets y sigue siendo idempotente', () => {
  const ruta = nuevaBase('motor');
  const p1 = pasada(ruta, ['--motor', 'ciclo-demo']);
  const m1 = medir(ruta);
  const p2 = pasada(ruta, ['--motor', 'ciclo-demo']);
  const m2 = medir(ruta);

  expect(p1).toContain('resueltos esta pasada: ' + m1.resueltos);
  expect(m1.resueltos).toBeGreaterThan(0); // sin el alias de la familia, esto cae a 0
  expect(conteo(m2)).toEqual(conteo(m1));  // la segunda pasada con filtro tampoco siembra
  expect(p2).toContain('creados esta pasada: 0');
}, 180_000);

// ── 4 · qué hay detrás de cada «resuelto» ─────────────────────────────────────────
test('ciclo · todo ticket resuelto de la siembra pertenece al documento con corrida arreglo', () => {
  const ruta = nuevaBase('honesto');
  pasada(ruta);
  const m = medir(ruta);
  expect(m.docsArreglo.length).toBe(1);
  expect(m.docsResueltos).toEqual(m.docsArreglo);
  // Un resolver «real» necesitaría una corrida del motor que ya no falla. Aquí no hay
  // ninguna corrida de motor real (ver test 2), así que el tramo cerrado es 100 %
  // construcción de la siembra y este aserto lo deja por escrito.
  expect(m.resueltos).toBeGreaterThan(0);
}, 180_000);
