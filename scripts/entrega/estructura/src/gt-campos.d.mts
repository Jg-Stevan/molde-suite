/**
 * gt-campos.d.mts — forma del GT curado, declarada para que `bunx tsc -p scripts`
 * lo vea tipado. El GT vive en `.mjs` y el repo NO instala `@types` (regla de
 * dependencias del dueño), así que la alternativa era dejar `scripts/empresa/base.ts`
 * consumiendo `any` implícito — TS7016 — o declarar la forma a mano, que es esto.
 * Solo la estructura: ningún valor del curado se copia aquí.
 */
export declare const GT_CAMPOS: Record<string, Record<string, string>>;
export declare const ANCLAS: Record<'recibo' | 'comprobante', string[]>;
