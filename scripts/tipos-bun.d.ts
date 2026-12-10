/**
 * tipos-bun.d.ts — tipos MÍNIMOS del entorno en que corren los scripts (Bun +
 * Node-builtins), declarados a propósito en lugar de instalar `@types/node` o
 * `@types/bun`: el repo prohíbe dependencias nuevas sin autorización del dueño
 * (AGENTS.md raíz, «Restricciones duras»), y `node_modules` de la raíz no tiene
 * ningún `@types` (Bun no los sube desde las apps). Mismo criterio que
 * `packages/scanner-core/tipos-entorno.d.ts`.
 *
 * Regla de tamaño: SOLO lo que los scripts usan, ni un método de más. Si un
 * script nuevo necesita otro acceso, se añade aquí (o se tipa en el propio
 * archivo), nunca se instala nada.
 *
 * `Buffer`, `process` e `ImportMeta` son augmentation del lib de TS: se combinan
 * con lo que ya aporta `lib: ["ES2022","DOM"]` (URL, TextEncoder, WebSocket,
 * fetch, timers vienen de DOM).
 */

// ── proceso ─────────────────────────────────────────────────────────────────
interface ScriptProcess {
  argv: string[];
  env: Record<string, string | undefined>;
  /** `never`: tras `process.exit(2)` el flujo no sigue — los scripts lo asumen. */
  exit(code?: number): never;
  exitCode: number;
  cwd(): string;
  execPath: string;
  memoryUsage(): { rss: number };
  stdout: { write(s: string): void };
  stderr: { write(s: string): void };
}
declare var process: ScriptProcess;

// ── Buffer (solo lo que usa generar-sidecar-campo.ts) ────
// `Uint8Array<ArrayBuffer>`: con la lib genérica de TS 5.7+ un Buffer es SIEMPRE
// no-shared; extender `Uint8Array` a secas (ArrayBufferLike) lo hacía no-asignable
// a los parámetros `Uint8Array` de zlib/Bun.write y rompía el typecheck en cada paso.
// (medir-pagina.ts, el otro consumidor, salió del repo el 2026-12-06 — sin referencias.)
interface Buffer extends Uint8Array<ArrayBuffer> {
  toString(encoding?: string, start?: number, end?: number): string;
  readUInt32BE(offset: number): number;
  readUInt32LE(offset: number): number;
  readUInt16BE(offset: number): number;
  readUInt16LE(offset: number): number;
  subarray(begin?: number, end?: number): Buffer;
  slice(begin?: number, end?: number): Buffer;
  copy(target: Buffer, targetStart?: number, sourceStart?: number, sourceEnd?: number): number;
}
declare var Buffer: {
  alloc(size: number): Buffer;
  concat(list: readonly Uint8Array[]): Buffer;
  from(data: Uint8Array | ArrayBufferLike | string, encodingOrOffset?: string | number, length?: number): Buffer;
};

// ── import.meta de Bun (además del `url` estándar) ─────────────────────────
interface ImportMeta {
  /** true solo en el archivo entrante del proceso (Bun). */
  main: boolean;
  /** directorio del archivo, equivalente a `dirname(fileURLToPath(import.meta.url))`. */
  dir: string;
}

// ── runtime Bun: lo justo para no mentir (los scripts lo usan puntual) ──────
declare var Bun: {
  file(path: string): { readonly size: number; arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string>; bytes(): Promise<Uint8Array> };
  write(path: string, data: string | Uint8Array): Promise<number>;
  serve(opts: any): { port: number; stop(options?: boolean | { closeAll?: boolean }): void; fetch(req: any): Promise<Response> };
  spawnSync(cmd: string[] | { cmd: string[]; cwd?: string; env?: Record<string, string | undefined> }, opts?: any): { stdout: Buffer; stderr: Buffer; exitCode: number };
};

// ── node:fs ─────────────────────────────────────────────────────────────────
declare module 'node:fs' {
  export function readFileSync(path: string, options: { encoding: 'utf8' } | 'utf8'): string;
  export function readFileSync(path: string): Buffer;
  export function writeFileSync(path: string, data: string | Uint8Array, options?: string | { encoding?: string }): void;
  export function appendFileSync(path: string, data: string | Uint8Array, options?: string | { encoding?: string }): void;
  export function copyFileSync(de: string, a: string): void;
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
  /** Lo que usa `scripts/gestor/ciclo.test.ts` para sacar las bases de prueba fuera
   *  del repo (regla del dueño: cero artefactos versionados). */
  export function mkdtempSync(prefix: string): string;
  /** Con `withFileTypes` (agent-map, inventario, analyze-exports) el runtime devuelve
   *  entradas, no nombres: se tipa el `Dirent` mínimo que esos scripts usan. */
  export interface Dirent {
    name: string;
    isDirectory(): boolean;
    isFile(): boolean;
  }
  export function readdirSync(path: string): string[];
  export function readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
  export function statSync(path: string): { isDirectory(): boolean; isFile(): boolean; size: number; mtimeMs: number; mtime: Date };
}
declare module 'node:zlib' {
  export function inflateSync(data: Uint8Array): Buffer;
}
declare module 'node:os' {
  /** Carpeta temporal del sistema: el destino de las bases de prueba de
   *  `scripts/gestor/ciclo.test.ts` (no se escribe dentro del repo). */
  export function tmpdir(): string;
  /** Carpeta personal de quien ejecuta: `scripts/entrega/medicion-reticula.ts` la usa para localizar
   *  el banco de fotos reales SIN escribir la ruta de nadie en el archivo versionado. */
  export function homedir(): string;
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
  export function relative(from: string, to: string): string;
  export function basename(path: string, ext?: string): string;
  export function dirname(path: string): string;
  export function extname(path: string): string;
  export function isAbsolute(path: string): boolean;
  export const sep: string;
}
declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
  export function pathToFileURL(path: string): URL;
}
declare module 'node:module' {
  export function createRequire(filename: string | URL): (id: string) => any;
}
declare module 'node:crypto' {
  /** Lo que usa `scripts/empresa/generar.ts` para fijar el digest de cada hoja del banco. */
  export function createHash(algoritmo: string): { update(d: string | Uint8Array): ReturnType<typeof createHash>; digest(codificacion: string): string };
}
declare module 'node:child_process' {
  /** Superficie usada por bench-ocr.ts (arrancar Chrome con stdio pipe). */
  export function spawn(
    command: string,
    args?: string[],
    options?: { stdio?: string[]; env?: Record<string, string | undefined> },
  ): {
    pid: number;
    stdout: { on(ev: string, cb: (chunk: Buffer) => void): void; setEncoding(enc: string): void } | null;
    stderr: { on(ev: string, cb: (chunk: Buffer | string) => void): void } | null;
    kill(signal?: string): void;
    on(ev: 'exit', cb: (code: number | null) => void): void;
    exitCode: number | null;
  };
  /** Superficie usada por `empresa/papel.ts`: rasterizar una hoja con Chrome y esperar. */
  export function spawnSync(
    command: string,
    args?: string[],
    options?: { encoding?: string; timeout?: number },
  ): {
    status: number | null;
    signal: string | null;
    stdout: string;
    stderr: string;
    error?: Error;
  };
}

// ── bun:sqlite (scripts/empresa/*, scripts/gestor/*, resultados/export-sobre.ts) ──
declare module 'bun:sqlite' {
  // `prepare` faltaba declarado y `run` tampoco existía: scripts/empresa/base.ts
  // ya los usaba (el typecheck de scripts lo denunciaba rojo desde siempre).
  interface Statement<Row = unknown> {
    all(...params: unknown[]): Row[];
    get(...params: unknown[]): Row | null;
    run(...params: unknown[]): { changes: number };
    finalize(): void;
  }
  export class Database {
    constructor(path: string, opts?: { readonly?: boolean; create?: boolean });
    exec(sql: string): void;
    query<Row = unknown, Params extends unknown[] = unknown[]>(
      sql: string,
    ): { all(...params: Params): Row[]; get(...params: Params): Row | null };
    prepare<Row = any>(sql: string): Statement<Row>;
    /** `empresa/generar.ts` la necesita: re-siembra es borrar N documentos e insertar N, y a mitad
     *  de camino no puede quedar una base sin verdad. Bun devuelve la misma función envuelta. */
    transaction<R, A extends unknown[]>(fn: (...args: A) => R): (...args: A) => R;
    close(): void;
  }
}

// ── bun:test (trampas-molde.test.ts) ────────────────────────────────────────
declare module 'bun:test' {
  interface Expectacion {
    toBe(esperado: unknown): void;
    toEqual(esperado: unknown): void;
    toBeCloseTo(n: number, digitos?: number): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toBeNull(): void;
    toBeUndefined(): void;
    toBeDefined(): void;
    toContain(x: unknown): void;
    toMatch(patron: RegExp | string): void;
    toHaveLength(n: number): void;
    toHaveProperty(clave: string | number): void;
    toBeGreaterThan(n: number): void;
    toBeGreaterThanOrEqual(n: number): void;
    toBeLessThan(n: number): void;
    toBeLessThanOrEqual(n: number): void;
    toThrow(mensaje?: string | RegExp): void;
    readonly not: Expectacion;
  }
  function expect(actual: unknown, mensaje?: string): Expectacion;
  function describe(nombre: string, fn: () => void): void;
  // `timeout` (ms) es lo que separa un test de script-hijo — cada pasada de `ciclo.ts`
  // arranca Bun + shim + REST, ~3 s por pasada — del corte por defecto de `bun test`.
  // Las dos posiciones del timeout (después de `fn` o en medio) son válidas: medido en Bun
  // 1.4.2, `test(n, fn, 3000)`, `test(n, {timeout}, fn)` y `test(n, fn, {timeout})` corren.
  interface OpcionesTest {
    timeout?: number;
  }
  function test(nombre: string, fn: () => void | Promise<void>, opciones?: number | OpcionesTest): void;
  function test(nombre: string, opciones: OpcionesTest, fn: () => void | Promise<void>): void;
  const it: typeof test;
  function beforeAll(fn: () => void | Promise<void>): void;
  function afterAll(fn: () => void | Promise<void>, timeout?: number): void;
  function beforeEach(fn: () => void | Promise<void>): void;
  export { beforeAll, afterAll, beforeEach, describe, expect, it, test };
}
