/** La imagen referenciada DEBE ser un upload de esta API (uuid + extensión).
 *  Fuente única (plan 2026-12-06 P0): vivía duplicada en ocr-persistencia
 *  (lado cliente) y en la ruta /api/ocr. Módulo SIN dependencias de Node:
 *  lo importan la frontera HTTP y el cliente por igual. */
export const IMAGEN_UPLOAD = /^\/api\/upload\/([a-zA-Z0-9-]{8,})\.(png|jpe?g|webp|heic|heif)$/i;
