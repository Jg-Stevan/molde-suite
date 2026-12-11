// Comando único de verificación autónoma — PENDIENTES §4, piezas 1 y 4.
//
// Por qué: los gates viven en `.github/workflows/quality.yml`, el banco en
// `scripts/verificar-impresos.ts` y la regla 2 del laboratorio en
// `scripts/medir-falsos-ok-lab.ts`. Un agente tenía que leer tres archivos, correr
// nueve comandos a mano y leer dos formatos para saber si terminó. Aquí corren los
// MISMOS comandos del gate, en secuencia, y salen en UNA sola forma:
//
//   BLOQUE · COMANDO · RESULTADO · falsos ok: N · revisados: N
//
// Reglas que este archivo respeta a propósito:
//  · No reimplementa conteos. PASS/FAIL es el código de salida del comando; los
//    números se LEEN de la salida o del JSON del arnés, solo para mostrarlos.
//  · Los comandos son los del workflow, citados literalmente en `yml`. El test
//    `verificar-autonomo.test.ts` comprueba que esos literales siguen apareciendo
//    tal cual en `quality.yml`: si el gate cambia, este archivo no puede derivar
//    en silencio (es la lección de la fila #55 de docs/CAMBIOS.md).
//  · Opcionales de verdad: el bloque `banco` exige `--corpus` + `--molde` y el
//    bloque `falsos-ok` exige el script en `package.json`; sin precondición
//    quedan OMITIDO y NO hacen fallar el comando.
//  · Preparación ≠ medición: `bun install --frozen-lockfile` muta node_modules y
//    `cd apps/molde-studio && bun run db:generate` escribe el cliente Prisma. Los
//    dos están declarados (`PASOS_PREPARACION`) para que ningún `run:` del gate
//    quede sin dueño, pero salen OMITIDO con su motivo salvo `--preparar`.
//  · Artefactos: el JSON del arnés va a `os.tmpdir()`, nunca al repo (regla 6).
//    `--texto` es depuración local de quien mide; su salida no se versiona.
//
// Uso:
//   bun scripts/verificar-autonomo.ts
//   bun scripts/verificar-autonomo.ts --corpus "<dir con fotos>" --molde "<ruta.molde.json>"
//   bun scripts/verificar-autonomo.ts --solo=scripts,guardas   # muestra: solo esos bloques
//   bun scripts/verificar-autonomo.ts --preparar               # además corre los pasos
//                # de preparación del entorno (bun install, prisma generate) primero
//
// La paridad con el gate se comprueba en las DOS direcciones: cada bloque declarado
// tiene su `run:` literal en el workflow (test) y cada `run:` del workflow está
// cubierto por un bloque o por `PASOS_PREPARACION` (`pasosSinBloque`, también test).
// Solo una dirección dejaba el hueco abierto: un paso NUEVO del gate quedaba atrás
// en silencio.
//
// Salida: una línea por bloque, el detalle de los bloques que fallan y los cuatro
// puntos de la regla 8 (criterio de terminado) con su estado medido/omitido.
// Exit 1 si algún bloque EJECUTADO falla; 0 si todos los ejecutados pasan (aunque
// haya bloques OMITIDO); 2 si la invocación es inválida.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export type Resultado = 'PASS' | 'FAIL' | 'OMITIDO';

/** Lo que el bloque MIDIÓ, sin inventar: `null` = ese número no aplica a este bloque. */
export interface Medicion {
  falsosOk: number | null;
  revisados: number | null;
  firmasPendientes: number | null;
}

export const SIN_MEDICION: Medicion = { falsosOk: null, revisados: null, firmasPendientes: null };

export interface Salida {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface Bloque {
  id: string;
  /** Literal EXACTO del paso en `.github/workflows/quality.yml` (lo fija el test).
   *  Ausente en los bloques que NO son del gate (banco, falsos-ok). */
  yml?: string;
  /** Lo que se imprime en la línea del bloque. Igual a `yml`, salvo los bloques
   *  fuera del gate (banco, falsos-ok), que no están en el workflow. */
  comando: string;
  cmd: string[];
  cwd: string;
  /** Precondición medida al construir los bloques: si falta, OMITIDO con esta nota. */
  omitir?: string;
  /** Lectura de la salida (solo para MOSTRAR números; nunca decide PASS/FAIL). */
  interpretar?: (salida: Salida) => { medicion?: Medicion; nota?: string };
}

export interface ResultadoBloque {
  id: string;
  comando: string;
  resultado: Resultado;
  medicion: Medicion;
  nota?: string;
  /** Lo que se puede publicar en consola si el bloque falla (sin valores leídos). */
  rastro?: string;
}

export type Runner = (cmd: string[], cwd: string) => Salida;

// ─── composición de bloques ─────────────────────────────────────────────────

function cwdDe(raiz: string, rel: string): string {
  return rel ? path.join(raiz, ...rel.split('/')) : raiz;
}

/** Los comandos del gate, en el orden en que este comando los corre.
 *  `yml` es el literal del workflow; `cmd` es cómo se lanza (misma semántica,
 *  con `cwd` en lugar de `cd … &&` para no depender de un shell). */
export function bloquesDeGate(raiz: string = RAIZ): Bloque[] {
  const b = (
    id: string,
    yml: string,
    cmd: string[],
    dir: string,
    interpretar?: Bloque['interpretar'],
  ): Bloque => ({ id, yml, comando: yml, cmd, cwd: cwdDe(raiz, dir), interpretar });

  return [
    b('guarda-privacidad', 'node scripts/verificar-dato-personal.mjs', ['node', 'scripts/verificar-dato-personal.mjs'], ''),
    b('guarda-notas', 'node scripts/verificar-estado-notas.mjs', ['node', 'scripts/verificar-estado-notas.mjs'], ''),
    b('guarda-numeracion', 'node scripts/verificar-numeracion-cambios.mjs', ['node', 'scripts/verificar-numeracion-cambios.mjs'], ''),
    b('scripts-tsc', 'bunx tsc -p scripts/tsconfig.json --noEmit', ['bunx', 'tsc', '-p', 'scripts/tsconfig.json', '--noEmit'], ''),
    b('scripts-test', 'bun test scripts', ['bun', 'test', 'scripts'], ''),
    b('scanner-core-test', 'cd packages/scanner-core && bun test', ['bun', 'test'], 'packages/scanner-core'),
    b('scanner-core-tsc', 'cd packages/scanner-core && bun run typecheck', ['bun', 'run', 'typecheck'], 'packages/scanner-core'),
    b('layout-core-test', 'cd packages/layout-core && bun test', ['bun', 'test'], 'packages/layout-core'),
    b('layout-core-tsc', 'cd packages/layout-core && bunx tsc -p tsconfig.json --noEmit', ['bunx', 'tsc', '-p', 'tsconfig.json', '--noEmit'], 'packages/layout-core'),
    b('dla-onnx-test', 'cd packages/dla-onnx && bun test', ['bun', 'test'], 'packages/dla-onnx'),
    b('dla-onnx-tsc', 'cd packages/dla-onnx && bunx tsc -p tsconfig.json --noEmit', ['bunx', 'tsc', '-p', 'tsconfig.json', '--noEmit'], 'packages/dla-onnx'),
    b('tamiz-test', 'cd apps/tamiz && bun run test', ['bun', 'run', 'test'], 'apps/tamiz'),
    b('tamiz-tsc', 'cd apps/tamiz && bun run typecheck', ['bun', 'run', 'typecheck'], 'apps/tamiz'),
    b('tamiz-lint', 'cd apps/tamiz && bun run lint', ['bun', 'run', 'lint'], 'apps/tamiz'),
    b('studio-tsc', 'cd apps/molde-studio && bun run typecheck', ['bun', 'run', 'typecheck'], 'apps/molde-studio'),
    b('studio-lint', 'cd apps/molde-studio && bun run lint', ['bun', 'run', 'lint'], 'apps/molde-studio'),
    // `--isolate`: `mock.module` es global al proceso en Bun; sin aislamiento el
    // resultado depende del orden de `readdir` (medido en CI, ver quality.yml).
    b('studio-test', 'cd apps/molde-studio && bun test --isolate', ['bun', 'test', '--isolate'], 'apps/molde-studio'),
    b('tests-raiz', 'bun test tests/fases-v330.test.ts tests/g11-valor-es-rotulo.test.ts', ['bun', 'test', 'tests/fases-v330.test.ts', 'tests/g11-valor-es-rotulo.test.ts'], ''),
  ];
}

/** Pasos del workflow que NO miden el repo: preparan el entorno. Se declaran aquí
 *  para que `pasosSinBloque` quede vacío (los 20 `run:` del gate están cubiertos) y
 *  para que el hueco sea VISIBLE: sin `--preparar` salen OMITIDO con su motivo, así
 *  que no se infla el criterio de terminado fingiendo que corrieron. */
export interface PasoPreparacion {
  id: string;
  /** Literal EXACTO del paso en `.github/workflows/quality.yml`. */
  yml: string;
  /** Por qué no corre por defecto. */
  motivo: string;
}

/** En el orden del yml: `bun install` (quality.yml:54) antes que `db:generate`
 *  (quality.yml:60). */
export const PASOS_PREPARACION: PasoPreparacion[] = [
  {
    id: 'preparar-install',
    yml: 'bun install --frozen-lockfile',
    motivo:
      'muta las dependencias locales (node_modules): es preparación del entorno, no medición del repo. Corre con `--preparar`',
  },
  {
    id: 'preparar-prisma',
    yml: 'cd apps/molde-studio && bun run db:generate',
    motivo:
      'escribe el cliente Prisma en el repo (bun no lo genera por trustedDependencies): sin él `cd apps/molde-studio && bun run typecheck` falla en un checkout fresco. Corre con `--preparar`',
  },
];

/** Convierte el literal `cd <dir> && <cmd…>` del workflow en `cmd` + `cwd`, sin
 *  depender de un shell (misma semántica que `bloquesDeGate`). */
export function cmdDelLiteral(literal: string, raiz: string = RAIZ): { cmd: string[]; cwd: string } {
  const m = literal.trim().match(/^cd\s+(\S+)\s+&&\s+(.+)$/);
  if (!m) return { cmd: normalizaEspacios(literal).split(' '), cwd: raiz };
  return { cmd: normalizaEspacios(m[2]).split(' '), cwd: cwdDe(raiz, m[1]) };
}

/** Bloques de preparación: OMITIDOS por defecto, ejecutados si se pidió `--preparar`. */
export function bloquesDePreparacion(raiz: string = RAIZ, preparar = false): Bloque[] {
  return PASOS_PREPARACION.map((p) => {
    const { cmd, cwd } = cmdDelLiteral(p.yml, raiz);
    const base: Bloque = { id: p.id, yml: p.yml, comando: p.yml, cmd, cwd };
    return preparar ? base : { ...base, omitir: p.motivo };
  });
}

export function esPasoPreparacion(id: string): boolean {
  return PASOS_PREPARACION.some((p) => p.id === id);
}

const RUTA_WORKFLOW = path.join('.github', 'workflows', 'quality.yml');

function normalizaEspacios(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function indentacion(l: string): number {
  return l.length - l.trimStart().length;
}

/** Los pasos `run:` de `.github/workflows/quality.yml`, en orden y con los espacios
 *  normalizados. Se leen del yml, no se transcriben: si el gate añade un paso,
 *  `pasosSinBloque` lo nombra. Devuelve `[]` si no hay archivo (el test lo pilla). */
export function pasosDelWorkflow(raiz: string = RAIZ): string[] {
  let texto: string;
  try {
    texto = fs.readFileSync(path.join(raiz, RUTA_WORKFLOW), 'utf8');
  } catch {
    return [];
  }
  const lineas = texto.split(/\r?\n/);
  const pasos: string[] = [];
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const m = l.match(/^\s*(?:-\s+)?run:\s*(.*)$/);
    if (!m) continue;
    const valor = m[1].trim();
    if (/^[|>][-+]?$/.test(valor)) {
      // Bloque escalar: las líneas del cuerpo van más indentadas que la clave.
      const cuerpo: string[] = [];
      for (let j = i + 1; j < lineas.length; j++) {
        if (!lineas[j].trim()) continue;
        if (indentacion(lineas[j]) <= indentacion(l)) break;
        cuerpo.push(lineas[j].trim());
      }
      if (cuerpo.length) pasos.push(normalizaEspacios(cuerpo.join(' ')));
      continue;
    }
    if (valor) pasos.push(normalizaEspacios(valor));
  }
  return pasos;
}

/** `run:` del gate que no está ni en `bloquesDeGate()` ni en `PASOS_PREPARACION`.
 *  Debe quedar vacío: si el workflow crece, esto nombra el paso huérfano. */
export function pasosSinBloque(raiz: string = RAIZ): string[] {
  const cubiertos = new Set<string>([
    ...bloquesDeGate(raiz).map((b) => normalizaEspacios(b.yml ?? '\u0000')),
    ...PASOS_PREPARACION.map((p) => p.yml),
  ]);
  return pasosDelWorkflow(raiz).filter((p) => !cubiertos.has(p));
}

/** La corrida completa, en el orden en que se corre: los dos pasos de preparación
 *  van AL INICIO (en el orden del yml), luego los bloques que MIDEN el repo. */
export function bloquesDeCorrida(opciones: {
  raiz?: string;
  preparar?: boolean;
  corpus?: string | null;
  molde?: string | null;
} = {}): Bloque[] {
  const raiz = opciones.raiz ?? RAIZ;
  return [
    ...bloquesDePreparacion(raiz, !!opciones.preparar),
    ...bloquesDeGate(raiz),
    bloqueBanco(raiz, opciones.corpus ?? null, opciones.molde ?? null),
    bloqueFalsosOk(raiz, leerPackageJson(path.join(raiz, 'package.json'))),
  ];
}

/** Lee la salida del laboratorio de la regla 2. Solo extrae los números que el
 *  propio script ya publica; si no hay base, el script lo dice y no hay número. */
export function leerFalsosOkLab(salida: Salida): { medicion: Medicion; nota?: string } {
  const texto = `${salida.stdout}\n${salida.stderr}`;
  if (/No hay base de datos del Studio/.test(texto)) {
    return { medicion: SIN_MEDICION, nota: 'sin base de Studio: la regla 2 no se puede medir sobre lo persistido' };
  }
  const regla2 = texto.match(/ok con bandera de no-lectura \(regla 2\):\s*(\d+)/);
  const pruebas = texto.match(/campos en (\d+) pruebas/);
  const falsosOk = regla2 ? Number(regla2[1]) : null;
  const revisados = pruebas ? Number(pruebas[1]) : null;
  return { medicion: { falsosOk, revisados, firmasPendientes: null } };
}

/** Totales del JSON del arnés (`--json`): `{ totales: { falsosOk, firmasPendientes,
 *  enRevision }, imagenes: [...] }`. Devuelve `null` si el archivo no es el JSON
 *  del arnés — no se inventa un 0 cuando no se midió. */
export function leerTotalesArnes(texto: string): Medicion | null {
  let j: unknown;
  try {
    j = JSON.parse(texto);
  } catch {
    return null;
  }
  const t = (j as { totales?: Record<string, unknown> }).totales;
  if (!t || typeof t !== 'object') return null;
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  if (num(t.falsosOk) === null) return null;
  return {
    falsosOk: num(t.falsosOk),
    revisados: num(t.enRevision),
    firmasPendientes: num(t.firmasPendientes),
  };
}

/** Bloque opcional del banco: exige las dos flags y escribe SOLO en %TEMP% (regla 6). */
export function bloqueBanco(
  raiz: string,
  corpus: string | null,
  molde: string | null,
  tmp: string = os.tmpdir(),
): Bloque {
  const json = path.join(tmp, 'verificar-autonomo-arnes.json');
  const base: Bloque = {
    id: 'banco',
    comando: 'bun scripts/verificar-impresos.ts --imagenes <corpus> --molde <molde> --json %TEMP%/verificar-autonomo-arnes.json --texto',
    cmd: [
      'bun',
      'scripts/verificar-impresos.ts',
      '--imagenes',
      corpus ?? '',
      '--molde',
      molde ?? '',
      '--json',
      json,
      '--texto',
    ],
    cwd: raiz,
  };
  if (!corpus || !molde) {
    // Sin las dos flags no hay comando: `--imagenes ""` solo produciría un exit 2
    // del arnés, que se leería como FAIL de un bloque que es opcional.
    return { ...base, cmd: [], omitir: 'sin --corpus <dir> y --molde <json>; el banco es opcional y no falla' };
  }
  return {
    ...base,
    comando: `bun scripts/verificar-impresos.ts --imagenes <corpus> --molde <molde> --json ${json} --texto`,
    interpretar: () => {
      let medicion: Medicion | null = null;
      try {
        medicion = leerTotalesArnes(fs.readFileSync(json, 'utf8'));
      } catch {
        medicion = null;
      }
      return medicion
        ? { medicion }
        : { medicion: SIN_MEDICION, nota: `el arnés no dejó totales legibles en ${json}` };
    },
  };
}

/** Bloque del laboratorio de la regla 2: solo si el script existe en package.json. */
export function bloqueFalsosOk(raiz: string, pkgJson: string): Bloque {
  const base: Bloque = {
    id: 'falsos-ok',
    comando: 'bun run falsos-ok',
    cmd: ['bun', 'run', 'falsos-ok'],
    cwd: raiz,
  };
  if (!scriptEnPackageJson(pkgJson, 'falsos-ok')) {
    return { ...base, omitir: 'package.json no declara el script `falsos-ok`; se omite sin fallar' };
  }
  return { ...base, interpretar: leerFalsosOkLab };
}

/** `scripts` del package.json raíz, sin inventar scripts: si no está, no se corre. */
export function scriptEnPackageJson(pkgJson: string, nombre: string): boolean {
  let j: unknown;
  try {
    j = JSON.parse(pkgJson);
  } catch {
    return false;
  }
  const scripts = (j as { scripts?: Record<string, unknown> }).scripts;
  return !!scripts && typeof scripts[nombre] === 'string';
}

/** `--solo=<prefijo>[,<prefijo>]`: prefijo del id (`scripts`, `guarda`, `tamiz`…). */
export function seleccionar(bloques: Bloque[], solo: string | null): Bloque[] {
  if (solo === null) return bloques;
  const prefijos = solo
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!prefijos.length) return [];
  return bloques.filter((b) => prefijos.some((p) => b.id.startsWith(p)));
}

// ─── ejecución y formato ────────────────────────────────────────────────────

export function ejecutar(bloques: Bloque[], runner: Runner): ResultadoBloque[] {
  return bloques.map((b) => {
    if (b.omitir) {
      return { id: b.id, comando: b.comando, resultado: 'OMITIDO', medicion: SIN_MEDICION, nota: b.omitir };
    }
    const salida = runner(b.cmd, b.cwd);
    const leido = b.interpretar ? b.interpretar(salida) : {};
    return {
      id: b.id,
      comando: b.comando,
      resultado: salida.exitCode === 0 ? 'PASS' : 'FAIL',
      medicion: leido.medicion ?? SIN_MEDICION,
      ...(leido.nota ? { nota: leido.nota } : {}),
      ...(salida.exitCode === 0 ? {} : { rastro: colaDeFallo(b.id, salida) }),
    };
  });
}

/** Últimas líneas de un fallo, sin valores leídos. En `banco` la salida trae texto
 *  del papel (`--texto`): se filtra a las líneas de conteo (regla 6). */
export function colaDeFallo(id: string, salida: Salida, max = 12): string {
  const lineas = `${salida.stdout}\n${salida.stderr}`
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.length > 0);
  const utiles =
    id === 'banco'
      ? lineas.filter((l) => /falsos ok|RESUMEN|FALLOS|error|Error|arnés/i.test(l) && !/^\s{5,}\S+ = "/.test(l))
      : lineas;
  return utiles.slice(-max).join('\n');
}

export function formatearBloque(r: ResultadoBloque): string {
  const n = (v: number | null): string => (v === null ? '—' : String(v));
  return (
    `${r.id} · ${r.comando} · ${r.resultado} · falsos ok: ${n(r.medicion.falsosOk)} · ` +
    `revisados: ${n(r.medicion.revisados)}`
  );
}

export interface PuntoCriterio {
  id: string;
  texto: string;
  estado: 'CUMPLE' | 'NO CUMPLE' | 'OMITIDO';
  detalle: string;
}

/** Los cuatro puntos de la regla 8, con su estado MEDIDO u OMITIDO — nunca supuesto. */
export function criterio(resultados: ResultadoBloque[]): PuntoCriterio[] {
  const banco = resultados.find((r) => r.id === 'banco');
  const corrio = !!banco && banco.resultado !== 'OMITIDO';
  const medido = corrio && banco!.medicion.falsosOk !== null;
  const falsosOk = medido ? banco!.medicion.falsosOk! : null;
  const revisados = medido ? banco!.medicion.revisados : null;

  const puntos: PuntoCriterio[] = [];

  puntos.push(
    falsosOk === null
      ? {
          id: 'a',
          texto: '0 falsos ok',
          estado: 'OMITIDO',
          detalle: corrio
            ? 'el arnés corrió pero no dejó totales legibles: no hay falso ok que afirmar ni que negar'
            : 'sin --corpus/--molde no hay banco: el conteo de falsos ok necesita los papeles reales',
        }
      : {
          id: 'a',
          texto: '0 falsos ok',
          estado: falsosOk === 0 ? 'CUMPLE' : 'NO CUMPLE',
          detalle: `medido por el arnés sobre el corpus: ${falsosOk} falso(s) ok`,
        },
  );

  puntos.push({
    id: 'b',
    texto: '0 revisiones sobre documentos completos y legibles del banco',
    estado: 'OMITIDO',
    detalle:
      revisados === null
        ? 'sin banco no hay revisiones que medir'
        : `el arnés informa ${revisados} en revisión, pero no sabe si ese papel estaba completo y legible: exige banco etiquetado (pieza 2, arnés A56)`,
  });

  puntos.push(
    medido
      ? {
          id: 'c',
          texto: 'los números del banco se reproducen, no se transcriben',
          estado: 'CUMPLE',
          detalle: 'los totales salen de esta corrida del arnés (JSON en %TEMP%), no de una transcripción',
        }
      : {
          id: 'c',
          texto: 'los números del banco se reproducen, no se transcriben',
          estado: 'OMITIDO',
          detalle: 'sin banco no hay números que reproducir',
        },
  );

  puntos.push({
    id: 'd',
    texto: '0 bytes de documento persistidos al cerrar la app',
    estado: 'OMITIDO',
    detalle:
      'este comando no abre la app; la persistencia se mide por CDP en el dispositivo (pieza 2). Aquí el único artefacto es el JSON del arnés en %TEMP% (regla 6)',
  });

  return puntos;
}

export function formatearCriterio(p: PuntoCriterio): string {
  return `CRITERIO · (${p.id}) ${p.texto} · ${p.estado} · ${p.detalle}`;
}

/** 1 solo si algo EJECUTADO falló: un OMITIDO no es un fallo. */
export function decidirExit(resultados: ResultadoBloque[]): 0 | 1 {
  return resultados.some((r) => r.resultado === 'FAIL') ? 1 : 0;
}

// ─── CLI ────────────────────────────────────────────────────────────────────

/** Como `argOpt` del arnés: una flag seguida de OTRA flag no es un valor. */
function valorFlag(args: string[], flag: string): string | null {
  const i = args.indexOf(flag);
  if (i < 0) return null;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : null;
}

function principal(): void {
  const args = process.argv.slice(2);
  // Las dos formas: `--solo=a,b` y `--solo a,b`.
  const inline = args.find((a) => a.startsWith('--solo='));
  const seleccion = inline !== undefined ? inline.slice('--solo='.length) : valorFlag(args, '--solo');
  const corpus = valorFlag(args, '--corpus');
  const molde = valorFlag(args, '--molde');
  const preparar = args.includes('--preparar');

  if (!!corpus !== !!molde) {
    console.error('--corpus y --molde van juntos: sin los dos, el bloque `banco` no corre');
    process.exit(2);
  }
  if (seleccion !== null && seleccion.trim() === '') {
    console.error('--solo=<prefijo>[,<prefijo>] no puede ir vacío');
    process.exit(2);
  }
  if (!fs.existsSync(path.join(RAIZ, 'node_modules'))) {
    // Con `--preparar` el missing node_modules es justo lo que `bun install` arregla,
    // así que ahí no es un error de invocación: se avisa y se corre el paso.
    if (!preparar) {
      console.error(
        'Falta node_modules en la raíz: corre `bun install` (o `bun scripts/verificar-autonomo.ts --preparar`) antes de verificar',
      );
      process.exit(2);
    }
    console.log('aviso: falta node_modules en la raíz; `--preparar` lo crea con `bun install --frozen-lockfile`');
  }

  const todos = bloquesDeCorrida({ preparar, corpus, molde });
  const elegidos = seleccionar(todos, seleccion);
  // `--preparar` fuerza los dos pasos de preparación aunque se filtre con `--solo`:
  // preparar el entorno no es parte de lo medido, es lo que permite medirlo.
  const bloques = preparar
    ? [...todos.filter((b) => esPasoPreparacion(b.id)), ...elegidos.filter((b) => !esPasoPreparacion(b.id))]
    : elegidos;
  if (!bloques.length) {
    console.error(
      `--solo=${seleccion} no casa con ningún bloque. Bloques: ${[...new Set(todos.map((b) => b.id))].join(', ')}`,
    );
    process.exit(2);
  }

  const t0 = performance.now();
  const runner: Runner = (cmd, cwd) => {
    console.log(`→ ${cwd === RAIZ ? '' : path.relative(RAIZ, cwd) + ' '}${cmd.join(' ')}`);
    const r = Bun.spawnSync({ cmd, cwd }, { stdout: 'pipe', stderr: 'pipe' });
    return { exitCode: r.exitCode, stdout: r.stdout.toString(), stderr: r.stderr.toString() };
  };
  const resultados = ejecutar(bloques, runner);

  console.log('');
  for (const r of resultados) {
    console.log(formatearBloque(r));
    if (r.nota) console.log(`    nota: ${r.nota}`);
    if (r.rastro) {
      for (const l of r.rastro.split('\n')) console.log(`    | ${l}`);
    }
  }

  const cuenta = (x: Resultado): number => resultados.filter((r) => r.resultado === x).length;
  console.log('');
  console.log(
    `RESUMEN · ${resultados.length} bloques · ${cuenta('PASS')} PASS · ${cuenta('FAIL')} FAIL · ` +
      `${cuenta('OMITIDO')} OMITIDO · ${((performance.now() - t0) / 1000).toFixed(1)} s` +
      (seleccion === null ? '' : ' (corrida PARCIAL: --solo)') +
      (preparar ? ' (preparación del entorno EJECUTADA: --preparar)' : ''),
  );
  for (const p of criterio(resultados)) console.log(formatearCriterio(p));

  process.exit(decidirExit(resultados));
}

function leerPackageJson(ruta: string): string {
  try {
    return fs.readFileSync(ruta, 'utf8');
  } catch {
    return '';
  }
}

if (import.meta.main) {
  principal();
}
