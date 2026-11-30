// Precalentamiento del ÚNICO motor del escaneo (Tesseract fast PSM 3,
// plan motor único 2026-11-29): worker compartido `ocr-worker`.

let caliente = false;

/** Idempotente y silencioso. */
export function tessPrecalentar(): void {
  if (caliente) return;
  caliente = true;
  void import('../bridge/ocr-worker')
    .then(async ({ getWorker }) => {
      // Mismo criterio P7a: el singleton compartido es el que se calienta.
      await getWorker();
    })
    .catch(() => {
      /* silencioso por diseño (kill-switch del mantenedor) */
    });
}
