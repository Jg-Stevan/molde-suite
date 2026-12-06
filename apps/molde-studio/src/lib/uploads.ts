import path from 'path';

/** Directorio de storage (UPLOADS_DIR o <cwd>/uploads). Resuelto a ruta absoluta.
 *  Fuente única (plan 2026-12-06 P0): vivía duplicada en las dos rutas API que
 *  tocan el disco (POST/GET de /api/upload y el sidecar de /api/ocr).
 *  SERVER-ONLY — no importar desde código cliente (usa `path` de Node). */
export function dirUploads(): string {
  return process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(process.cwd(), 'uploads');
}
