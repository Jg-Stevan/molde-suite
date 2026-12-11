// Tests del comando único de verificación autónoma. NO corren los gates: el
// runner es inyectable y las lecturas de números son funciones puras sobre la
// salida que el gate ya imprimiría. Lo que sí se fija aquí es el contrato que se
// puede romper sin que nadie lo note: que los comandos sigan siendo los de
// `.github/workflows/quality.yml` (la unión real del gate, no un atajo) y que la
// línea de salida conserve su forma. La paridad con el gate se fija en las dos
// direcciones: cada bloque declarado aparece literal en el yml Y cada `run:` del yml
// tiene bloque o paso de preparación declarado.
//
// Ejecutar: bun test scripts/verificar-autonomo.test.ts

import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';

import {
  RAIZ,
  PASOS_PREPARACION,
  bloqueBanco,
  bloqueFalsosOk,
  bloquesDeCorrida,
  bloquesDeGate,
  bloquesDePreparacion,
  cmdDelLiteral,
  colaDeFallo,
  criterio,
  decidirExit,
  esPasoPreparacion,
  ejecutar,
  formatearBloque,
  formatearCriterio,
  leerFalsosOkLab,
  leerTotalesArnes,
  pasosDelWorkflow,
  pasosSinBloque,
  scriptEnPackageJson,
  seleccionar,
  type Bloque,
  type Runner,
  type Salida,
} from './verificar-autonomo.ts';

const corrida = (exitCode: number, stdout = '', stderr = ''): Salida => ({ exitCode, stdout, stderr });
const runnerFalso =
  (salida: Salida): Runner =>
  () =>
    salida;

describe('los comandos son los del gate real', () => {
  const workflow = fs.readFileSync(path.join(RAIZ, '.github/workflows/quality.yml'), 'utf8');

  test('cada `yml` del comando aparece LITERAL en quality.yml', () => {
    for (const b of bloquesDeGate(RAIZ)) {
      expect({ id: b.id, presente: workflow.includes(b.yml ?? '\u0000') }).toEqual({ id: b.id, presente: true });
    }
  });

  test('cada `run:` del workflow tiene bloque o paso de preparación (del yml al comando)', () => {
    // Dirección contraria a la del test literal de arriba: sin ella, un paso NUEVO
    // del gate se quedaba atrás en silencio — el riesgo que la fila #104 dice cerrar.
    const yml = bloquesDeGate(RAIZ).map((b) => b.yml);
    const preparacion = PASOS_PREPARACION.map((p) => p.yml);
    const huerfanos = pasosDelWorkflow(RAIZ).filter((p) => !yml.includes(p) && !preparacion.includes(p));
    expect({ pasosDelWorkflow: pasosDelWorkflow(RAIZ).length, huerfanos }).toEqual({
      pasosDelWorkflow: yml.length + preparacion.length,
      huerfanos: [],
    });
  });

  test('no queda ningún `run:` del gate sin cubrir (`pasosSinBloque` vacío)', () => {
    expect(pasosSinBloque(RAIZ)).toEqual([]);
  });

  test('los 20 `run:` del workflow se leen del yml: 18 bloques + 2 pasos de preparación', () => {
    expect(pasosDelWorkflow(RAIZ).length).toBe(bloquesDeGate(RAIZ).length + PASOS_PREPARACION.length);
  });

  test('los dos pasos de preparación citan su literal del yml y dicen por qué no corren', () => {
    for (const p of PASOS_PREPARACION) {
      expect({ id: p.id, presente: workflow.includes(p.yml) }).toEqual({ id: p.id, presente: true });
      expect(p.motivo.length).toBeGreaterThan(0);
    }
    expect(PASOS_PREPARACION.map((p) => p.yml)).toEqual([
      'bun install --frozen-lockfile',
      'cd apps/molde-studio && bun run db:generate',
    ]);
  });

  test('el `cd … &&` de la preparación se ejecuta como cwd, igual que los bloques del gate', () => {
    for (const b of bloquesDeGate(RAIZ)) {
      const derivado = cmdDelLiteral(b.yml!, RAIZ);
      expect({ id: b.id, ...derivado }).toEqual({ id: b.id, cmd: b.cmd, cwd: b.cwd });
    }
    const prisma = cmdDelLiteral('cd apps/molde-studio && bun run db:generate', RAIZ);
    expect(prisma.cmd).toEqual(['bun', 'run', 'db:generate']);
    expect(prisma.cwd.endsWith(path.join('apps', 'molde-studio'))).toBe(true);
  });

  test('--preparar convierte los dos pasos en bloques ejecutados, y van al inicio', () => {
    let llamados = 0;
    const runner: Runner = () => {
      llamados++;
      return corrida(0);
    };
    const sin = bloquesDeCorrida({ preparar: false });
    const con = bloquesDeCorrida({ preparar: true });
    expect(sin.length).toBe(con.length);
    expect(con.slice(0, 2).map((b) => b.id)).toEqual(PASOS_PREPARACION.map((p) => p.id));

    // Sin el flag: OMITIDO con su motivo (el hueco es visible, no se infla el criterio).
    const rSin = ejecutar(sin.filter((b) => esPasoPreparacion(b.id)), runner);
    expect(rSin.map((r) => r.resultado)).toEqual(['OMITIDO', 'OMITIDO']);
    expect(rSin[0].nota).toBe(PASOS_PREPARACION[0].motivo);
    expect(llamados).toBe(0);
    expect(formatearBloque(rSin[0]).split(' · ').length).toBe(5);

    // Con el flag: los dos se corren, en el orden del yml.
    const rCon = ejecutar(con.filter((b) => esPasoPreparacion(b.id)), runner);
    expect(rCon.map((r) => r.resultado)).toEqual(['PASS', 'PASS']);
    expect(llamados).toBe(2);
    expect(decidirExit(rCon)).toBe(0);
    // La medición del repo no cambia: los mismos bloques, más los dos de preparación.
    expect(con.filter((b) => !esPasoPreparacion(b.id)).map((b) => b.id)).toEqual(
      sin.filter((b) => !esPasoPreparacion(b.id)).map((b) => b.id),
    );
  });

  test('están los dieciocho bloques del gate: guardas, scripts, tres paquetes y dos apps + tests raíz', () => {
    const ids = bloquesDeGate(RAIZ).map((b) => b.id);
    for (const esperado of [
      'guarda-privacidad',
      'guarda-notas',
      'guarda-numeracion',
      'scripts-tsc',
      'scripts-test',
      'scanner-core-test',
      'scanner-core-tsc',
      'layout-core-test',
      'layout-core-tsc',
      'dla-onnx-test',
      'dla-onnx-tsc',
      'tamiz-test',
      'tamiz-tsc',
      'tamiz-lint',
      'studio-tsc',
      'studio-lint',
      'studio-test',
      'tests-raiz',
    ]) {
      expect(ids).toContain(esperado);
    }
    expect(ids.length).toBe(18);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('los tests de studio llevan `--isolate` (sin él el resultado depende del orden de readdir)', () => {
    const studio = bloquesDeGate(RAIZ).find((b) => b.id === 'studio-test')!;
    expect(studio.cmd).toContain('--isolate');
  });

  test('el `cd … &&` del workflow se ejecuta como `cwd`, no como shell', () => {
    const tamiz = bloquesDeGate(RAIZ).find((b) => b.id === 'tamiz-test')!;
    expect(tamiz.cwd.endsWith(path.join('apps', 'tamiz'))).toBe(true);
    expect(tamiz.cmd).toEqual(['bun', 'run', 'test']);
  });
});

describe('--solo filtra por prefijo de id', () => {
  const bloques = bloquesDeGate(RAIZ);

  test('un prefijo de workspace deja solo sus bloques', () => {
    expect(seleccionar(bloques, 'tamiz').map((b) => b.id)).toEqual([
      'tamiz-test',
      'tamiz-tsc',
      'tamiz-lint',
    ]);
  });

  test('varios prefijos y espacios sobrantes', () => {
    const ids = seleccionar(bloques, ' scripts , guarda ').map((b) => b.id);
    expect(ids).toEqual([
      'guarda-privacidad',
      'guarda-notas',
      'guarda-numeracion',
      'scripts-tsc',
      'scripts-test',
    ]);
  });

  test('un prefijo que no casa no selecciona nada (el CLI lo convierte en error de invocación)', () => {
    expect(seleccionar(bloques, 'inexistente').length).toBe(0);
    expect(seleccionar(bloques, '').length).toBe(0);
  });

  test('sin --solo no filtra nada', () => {
    expect(seleccionar(bloques, null).length).toBe(bloques.length);
  });
});

describe('formato de la línea: BLOQUE · COMANDO · RESULTADO · falsos ok · revisados', () => {
  test('cinco campos separados por « · », con guion largo cuando no hay número', () => {
    const linea = formatearBloque({
      id: 'tamiz-test',
      comando: 'cd apps/tamiz && bun run test',
      resultado: 'PASS',
      medicion: { falsosOk: null, revisados: null, firmasPendientes: null },
    });
    expect(linea).toBe('tamiz-test · cd apps/tamiz && bun run test · PASS · falsos ok: — · revisados: —');
    expect(linea.split(' · ').length).toBe(5);
  });

  test('los números medidos se muestran tal cual los dio la fuente', () => {
    const linea = formatearBloque({
      id: 'banco',
      comando: 'bun scripts/verificar-impresos.ts …',
      resultado: 'FAIL',
      medicion: { falsosOk: 2, revisados: 3, firmasPendientes: 1 },
    });
    expect(linea.endsWith('· FAIL · falsos ok: 2 · revisados: 3')).toBe(true);
  });

  test('OMITIDO es un resultado de primera clase, no un FAIL disfrazado', () => {
    expect(
      formatearBloque({
        id: 'banco',
        comando: 'x',
        resultado: 'OMITIDO',
        medicion: { falsosOk: null, revisados: null, firmasPendientes: null },
      }),
    ).toBe('banco · x · OMITIDO · falsos ok: — · revisados: —');
  });
});

describe('ejecutar — secuencial, PASS/FAIL por exit code y números solo para mostrar', () => {
  const bloque = (id: string, extra: Partial<Bloque> = {}): Bloque => ({
    id,
    yml: id,
    comando: id,
    cmd: ['x'],
    cwd: RAIZ,
    ...extra,
  });

  test('exit 0 ⇒ PASS; cualquier otro código ⇒ FAIL', () => {
    const r = ejecutar([bloque('a'), bloque('b'), bloque('c')], (cmd) =>
      cmd[0] === 'x' ? corrida(0) : corrida(0),
    );
    expect(r.map((x) => x.resultado)).toEqual(['PASS', 'PASS', 'PASS']);

    const f = ejecutar([bloque('a'), bloque('b')], () => corrida(1));
    expect(f.map((x) => x.resultado)).toEqual(['FAIL', 'FAIL']);
    expect(decidirExit(f)).toBe(1);
  });

  test('se ejecutan en el orden declarado (el gate no puede paralelizarse a ciegas)', () => {
    const vistos: string[] = [];
    ejecutar([bloque('uno'), bloque('dos'), bloque('tres')], (cmd) => {
      vistos.push(cmd[0]);
      return corrida(0);
    });
    expect(vistos).toEqual(['x', 'x', 'x']);
  });

  test('un bloque con precondición ausente NO se corre y sale OMITIDO', () => {
    let llamado = 0;
    const r = ejecutar(
      [bloque('banco', { omitir: 'faltan flags' })],
      () => {
        llamado++;
        return corrida(1);
      },
    );
    expect(llamado).toBe(0);
    expect(r[0].resultado).toBe('OMITIDO');
    expect(r[0].nota).toBe('faltan flags');
    expect(decidirExit(r)).toBe(0);
  });

  test('la medición del intérprete no cambia el resultado: un exit 0 con conteo > 0 sigue siendo PASS', () => {
    const r = ejecutar(
      [bloque('falsos-ok', { interpretar: () => ({ medicion: { falsosOk: 5, revisados: 9, firmasPendientes: null } }) })],
      runnerFalso(corrida(0)),
    );
    expect(r[0].resultado).toBe('PASS');
    expect(r[0].medicion.falsosOk).toBe(5);
  });

  test('un fallo deja rastro para consola', () => {
    const r = ejecutar([bloque('tamiz-test')], runnerFalso(corrida(1, 'boom\n')));
    expect(r[0].rastro).toBe('boom');
  });
});

describe('lectura de números (solo mostrar, nunca decidir)', () => {
  test('JSON del arnés: totales.falsosOk / firmasPendientes / enRevision', () => {
    const texto = JSON.stringify({
      totales: { falsosOk: 0, falsosOkHojas: 0, firmasPendientes: 2, enRevision: 3 },
      imagenes: [],
    });
    expect(leerTotalesArnes(texto)).toEqual({ falsosOk: 0, revisados: 3, firmasPendientes: 2 });
  });

  test('JSON sin `totales` o basura ⇒ null: no se inventa un 0 donde no hubo medición', () => {
    expect(leerTotalesArnes('no es json')).toBeNull();
    expect(leerTotalesArnes('{}')).toBeNull();
    expect(leerTotalesArnes(JSON.stringify({ totales: { enRevision: 1 } }))).toBeNull();
  });

  test('laboratorio de regla 2: extrae los conteos que el script ya publica', () => {
    const stdout =
      'Base: apps/molde-studio/prisma/db/custom.db · 12 pruebas leídas (solo lectura)\n' +
      'OK totales: 40 sobre 96 campos en 12 pruebas\n' +
      '  ok con bandera de no-lectura (regla 2): 0\n';
    expect(leerFalsosOkLab(corrida(0, stdout)).medicion).toEqual({
      falsosOk: 0,
      revisados: 12,
      firmasPendientes: null,
    });
  });

  test('laboratorio sin base de Studio: sin números y con nota (no se finge un 0)', () => {
    const r = leerFalsosOkLab(corrida(0, '', 'No hay base de datos del Studio. Cándidas probadas:'));
    expect(r.medicion.falsosOk).toBeNull();
    expect(r.nota).toContain('sin base de Studio');
  });

  test('el bloque falsos-ok solo existe si package.json declara el script', () => {
    const conScript = JSON.stringify({ scripts: { 'falsos-ok': 'bun scripts/medir-falsos-ok-lab.ts' } });
    expect(scriptEnPackageJson(conScript, 'falsos-ok')).toBe(true);
    expect(scriptEnPackageJson(JSON.stringify({ scripts: {} }), 'falsos-ok')).toBe(false);
    expect(scriptEnPackageJson('basura', 'falsos-ok')).toBe(false);
    expect(bloqueFalsosOk(RAIZ, JSON.stringify({ scripts: {} })).omitir).toContain('no declara el script');
    expect(bloqueFalsosOk(RAIZ, conScript).omitir).toBeUndefined();
  });

  test('el bloque banco es OMITIDO sin flags y lleva --json a %TEMP% con las dos flags', () => {
    const sin = bloqueBanco(RAIZ, null, null, 'C:/tmp-x');
    expect(sin.omitir).toContain('--corpus');
    expect(sin.cmd.filter((a) => a.startsWith('--')).join(' ')).not.toContain('--json');

    const con = bloqueBanco(RAIZ, 'C:/banco', 'C:/molde.json', 'C:/tmp-x');
    expect(con.omitir).toBeUndefined();
    expect(con.cmd).toContain('--texto');
    expect(con.cmd[con.cmd.indexOf('--json') + 1]).toBe(path.join('C:/tmp-x', 'verificar-autonomo-arnes.json'));
    expect(con.comando).toContain('verificar-autonomo-arnes.json');
  });

  test('la cola de un fallo del banco no publica los valores leídos por --texto', () => {
    const stdout = [
      '— recibos —',
      'RESUMEN: 3/3 identificadas · falsos ok: 0 campos en 0 hoja(s)',
      '     numero_recibo = "REC-2026-0187"',
      '   FALLOS: falso_ok',
    ].join('\n');
    const cola = colaDeFallo('banco', corrida(1, stdout));
    expect(cola).toContain('RESUMEN');
    expect(cola).toContain('FALLOS');
    expect(cola).not.toContain('REC-2026-0187');
  });
});

describe('criterio de terminado (regla 8): medido u omitido, nunca supuesto', () => {
  const banco = (falsosOk: number | null, revisados: number | null) => ({
    id: 'banco',
    comando: 'banco',
    resultado: (falsosOk === null ? 'OMITIDO' : 'PASS') as 'PASS' | 'OMITIDO',
    medicion: { falsosOk, revisados, firmasPendientes: null },
  });

  test('los cuatro puntos están siempre, en orden a–d', () => {
    expect(criterio([banco(null, null)]).map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  test('sin banco: (a) y (c) OMITIDO con el motivo, (b) y (d) siguen OMITIDO', () => {
    const p = criterio([banco(null, null)]);
    expect(p.map((x) => x.estado)).toEqual(['OMITIDO', 'OMITIDO', 'OMITIDO', 'OMITIDO']);
    expect(p[0].detalle).toContain('--corpus');
  });

  test('banco que corrió sin totales legibles: (a) sigue OMITIDO, pero por el motivo correcto', () => {
    const p = criterio([{ ...banco(null, null), resultado: 'PASS' as const }]);
    expect(p[0].estado).toBe('OMITIDO');
    expect(p[0].detalle).toContain('no dejó totales legibles');
  });

  test('banco medido con 0 falsos ok: (a) cumple y (c) también; (b) no se puede afirmar', () => {
    const p = criterio([banco(0, 2)]);
    expect(p[0].estado).toBe('CUMPLE');
    expect(p[1].estado).toBe('OMITIDO');
    expect(p[1].detalle).toContain('2 en revisión');
    expect(p[2].estado).toBe('CUMPLE');
    expect(p[3].estado).toBe('OMITIDO');
  });

  test('falsos ok > 0 ⇒ NO CUMPLE, y la línea lo dice con su número', () => {
    const p = criterio([banco(3, 0)]);
    expect(p[0].estado).toBe('NO CUMPLE');
    expect(formatearCriterio(p[0])).toContain('CRITERIO · (a) 0 falsos ok · NO CUMPLE · ');
    expect(formatearCriterio(p[0])).toContain('3 falso(s) ok');
  });
});

describe('exit code', () => {
  test('FAIL ⇒ 1; solo PASS/OMITIDO ⇒ 0', () => {
    expect(decidirExit([])).toBe(0);
    expect(
      decidirExit([
        { id: 'a', comando: 'a', resultado: 'PASS', medicion: { falsosOk: null, revisados: null, firmasPendientes: null } },
        { id: 'b', comando: 'b', resultado: 'OMITIDO', medicion: { falsosOk: null, revisados: null, firmasPendientes: null } },
      ]),
    ).toBe(0);
    expect(
      decidirExit([{ id: 'a', comando: 'a', resultado: 'FAIL', medicion: { falsosOk: null, revisados: null, firmasPendientes: null } }]),
    ).toBe(1);
  });
});
