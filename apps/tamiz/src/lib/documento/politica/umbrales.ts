// Política de umbrales del gate (7.1 — C3: ÚNICA fuente de verdad de los
// números del producto). Escala del mantenedor: score 0..10.

/** Score mínimo para NO rechazar directo (≤ esto → RECHAZADA/BAJO). */
export const UMBRAL_RECHAZO_SCORE = 6.5;

/** Techo de score cuando no hay señal de contenido (solo foto bonita). */
export const TECHO_SIN_SENAL = 6.9;

/** Techo de score cuando el escudo de fondo tapa el documento (flash/sombra). */
export const TECHO_ESCUDO_FONDO = 7.2;

/** Timeout por tier de dispositivo (adaptacion/plan.ts). */
export const TIMEOUT_ALTO_MS = 120_000;
export const TIMEOUT_MEDIO_MS = 240_000;
export const TIMEOUT_BAJO_MS = 480_000;

/** Tope de espera del worker OpenCV (waitReady), UNICA fuente tras fundir los
 *  dos duplicados de bridge/: captura.ts usaba 10_000 y deteccion-quad.ts
 *  8_000 cubriendo el MISMO arranque en frío medido (2.7–6.7 s, A56) — sin
 *  razón documentada para la diferencia, se toma la mayor para no acortar
 *  ningún timeout. */
export const ESPERA_WORKER_MS = 10_000;
