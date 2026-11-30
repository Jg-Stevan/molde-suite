/**
 * Tipos mínimos del entorno de ejecución del paquete.
 *
 * `@molde-suite/scanner-core` se consume como fuente TS directa (no tiene build
 * propio, ver AGENTS.md del paquete): cada app lo compila con SU tsconfig. Pero
 * cuando se typechequea el paquete por separado, `tsc` no ve los `@types/node`
 * de las apps —viven dentro de `node_modules` de cada app y Bun no los sube a la
 * raíz—, así que `process` y `Buffer` salían sin tipar.
 *
 * Se declaran aquí en lugar de añadir `@types/node` como dependencia, porque el
 * repo prohobe dependencias nuevas sin autorización explícita del dueño.
 *
 * IMPORTANTE: los accesos se dejan como `process.env.X` literales en el código a
 * propósito. Next sustituye esas cadenas durante el build; reescribirlos como
 * `globalThis.process?.env.X` rompería el inlining de `NEXT_PUBLIC_*` y el prefijo
 * de assets quedaría vacío en producción.
 */

declare const process: { env: Record<string, string | undefined> };

/** `Buffer` solo se usa tras un guard `typeof Buffer !== 'undefined'` (md5.ts):
 *  en el navegador entra la rama de `btoa`. Aquí interesa el tipo, no el runtime. */
interface BufferDelPaquete extends Uint8Array {
  toString(encoding?: string): string;
}

declare const Buffer: {
  from(d: Uint8Array | string, encoding?: string): BufferDelPaquete;
};
