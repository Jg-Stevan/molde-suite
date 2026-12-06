// Logger de la app: RE-EXPORT del logger con política ÚNICA del proyecto
// (packages/scanner-core/dominio/logger.ts — overnight 2026-10-22).
//
// Inventario P1 (2026-12-06): el duplicado local divergía del paquete —
// logueaba SIEMPRE info/debug a consola y perdía el transporte obs de
// warn/error (buffer IndexedDB `tamiz-obs`). Los callers no cambian: ya
// llevan su prefijo en el mensaje (`[store] …`); lo que desaparece es el
// estampado `[tamiz:nivel]` del duplicado y el log SIEMPRE de info/debug
// (dev-only por NODE_ENV, política del motor). warn/error ahora SIEMPRE
// salen y TRANSPORTAN a obs (lazy, silencioso, anti-recursivo).
export { logger } from '@molde-suite/scanner-core/dominio/logger';
