/**
 * dependencias-ausentes.d.ts — stubs `any` para los paquetes que los scripts
 * importan pero que NO están instalados en este checkout.
 *
 * Por qué no se instalan: la regla del dueño (AGENTS.md raíz) prohíbe
 * dependencias nuevas sin autorización explícita. Y no hacen falta para el
 * typecheck de la lógica: son el entorno del SUBPROYECTO
 * `scripts/entrega/bench-ocr/` (tiene su propio `package.json` y `bun.lock`, y su
 * `node_modules` se materializa al correr `bun install` allí dentro — medido 2026-12:
 * no está instalado en este worktree) o son opcionales en tiempo de ejecución
 * (`playwright`, que `verificar-molde.ts` importa dinámicamente dentro de un
 * try/catch precisamente porque puede no estar).
 *
 * Qué se pierde con el stub: el tipo de las superficies deesos paquetes (nada
 * interno de los scripts: los argumentos, los flujos y los retornos propios sí se
 * comprueban). Qué se gana: que `tsc -p scripts` pueda existir sin pedir permiso
 * para instalar, y que un TS2304 como el del auditor (`RectNorm` sin importar)
 * vuelva a ser visible.
 *
 * Si el día de mañana se instala el subproyecto, este archivo se puede borrar:
 * los tipos reales ganan por resolución de nodo.
 */

// Subproyecto bench-ocr (entry.ts, motores.ts): motores OCR del benchmark.
// `tesseract.js` merece algo más que el any suelto: los scripts usan `psm as PSM`,
// que en el paquete real es un enum (valor Y tipo). El stub replica ambas caras.
declare module 'tesseract.js' {
  export const PSM: Record<string, number>;
  export type PSM = number;
  export function createWorker(lang: string, oem?: number, opts?: Record<string, unknown>): Promise<any>;
}
declare module 'onnxruntime-web';
declare module 'onnxruntime-web/wasm';
declare module '@zxing/library';
declare module 'litert-ocr';
declare module 'ppu-paddle-ocr/web';
declare module 'ppu-indra-ocr/web';
declare module 'ffocr';

// Arnés de verificación en navegador (verificar-molde.ts): import dinámico con
// try/catch — sin Playwright el script AVISA y sale, no revienta por tipos.
declare module 'playwright';
declare module 'playwright-core';
