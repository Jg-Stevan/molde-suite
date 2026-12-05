// Dónde vive el OCR persistido de cada MOTOR. Un sidecar por motor para que
// cambiar de motor en el editor NO pise la calibración del otro: la capa
// LiteRT (la elección del dueño 2026-11-29, y la que apunta `paginasRef[].ocrRef`)
// sigue en `<uuid>.ocr.json`, exacta como siempre; cualquier otro motor escribe
// `<uuid>.ocr.<slug>.json`.
//
// Puro y sin dependencias de Next: lo consumen la API /api/ocr y el cliente.

/** Motor que ejecuta la capa del editor por defecto (nombre histórico del sidecar). */
export const MOTOR_LITERT = 'litert-ppocrv6-small@1600';

/** Motor de Tamiz y de la pestaña Verificación: tesseract.js 4.0.0_fast, PSM 3, lado 1600. */
export const MOTOR_TESSERACT = 'tesseract-4.0.0_fast@psm3-1600';

/** Motores elegibles en el editor, con la etiqueta corta que ve el dueño. */
export const MOTORES_EDITOR = [
  {
    id: MOTOR_LITERT,
    etiqueta: 'PP-OCRv6',
    detalle: 'LiteRT PP-OCRv6-Small, lado 1600 — una línea OCR por caja detectada',
  },
  {
    id: MOTOR_TESSERACT,
    etiqueta: 'Tesseract',
    detalle: 'Tesseract 4.0.0_fast, PSM 3, lado 1600 — el mismo motor de Tamiz',
  },
] as const;

/** Caracteres admitidos en el slug del archivo: nada de `/`, `\` ni `..`. */
const SLUG = /^[a-zA-Z0-9._-]{1,40}$/;

/** Un slug es usable como nombre de archivo solo si además evita los puntos. */
function slugSeguro(s: string): boolean {
  return SLUG.test(s) && !s.includes('..') && !s.startsWith('.');
}

/** `tesseract-4.0.0_fast@psm3-1600` → `tesseract-4.0.0_fast-psm3-1600`. */
export function slugDeMotor(motor: string): string {
  const s = motor.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40);
  return slugSeguro(s) ? s : '';
}

/** Slug procedente de la query (`?motor=`): null si falta o no es un nombre sano. */
export function slugDeQuery(q: string | null): string | null {
  return q && slugSeguro(q) ? q : null;
}

/**
 * Slug del sidecar para un motor: null = archivo histórico `<uuid>.ocr.json`.
 * El motor por defecto NO lleva slug a propósito: mantiene intactos los sidecars
 * y los `ocrRef` ya escritos.
 */
export function slugEfectivo(motor?: string | null): string | null {
  if (!motor || motor === MOTOR_LITERT) return null;
  return slugDeMotor(motor) || null;
}

/** Nombre del archivo sidecar (con extensión) para uuid + slug. */
export function nombreSidecar(uuid: string, slug: string | null): string {
  return slug ? `${uuid}.ocr.${slug}.json` : `${uuid}.ocr.json`;
}

/** URL de lectura de la capa de ese motor (es lo que devuelve la API al guardar). */
export function urlSidecar(uuid: string, motor?: string | null): string {
  const slug = slugEfectivo(motor);
  return slug ? `/api/ocr/${uuid}?motor=${slug}` : `/api/ocr/${uuid}`;
}
