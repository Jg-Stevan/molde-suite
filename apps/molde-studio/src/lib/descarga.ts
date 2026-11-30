'use client';

// Descarga de blobs (Fase F-3 del plan de lógica). Las tres salidas de JSON del
// Studio (MoldesTab, TabJson plano y TabJson con sobre) hacían cada una su
// `createObjectURL` + `click()` + `revokeObjectURL` INMEDIATO. Tamiz acierta en
// `core/pdf-export.ts` y revoca a los 5 s: revocar en el mismo tick deja al
// navegador un URL que ya no apunta a nada antes de que empiece a leer el blob.

const REVOCAR_MS = 5000;

/** Descarga `blob` como `nombre`. El nombre llega ya saneado: `slugMolde` y el
 *  `replace(/\s+/g, '_')` de cada pestaña tienen propósitos distintos y se quedan
 *  donde están. */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOCAR_MS);
}

/** JSON pretty-printed (2 espacios) como archivo. Se llama `descargarArchivo`,
 *  no `descargarJson`, para no superponerse con los handlers locales de las
 *  pestañas (que así se siguen nombrando igual que el botón que atienden). */
export function descargarArchivo(valor: unknown, nombre: string): void {
  descargarBlob(new Blob([JSON.stringify(valor, null, 2)], { type: 'application/json' }), nombre);
}
