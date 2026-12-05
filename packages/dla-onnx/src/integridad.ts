// Verificación de integridad de los modelos ONNX (F3-001, auditoría).
//
// El worker cachea el modelo en Cache Storage tras la descarga. Antes de
// entrar a la caché, los bytes se verifican contra el contrato declarado
// (MODELOS_LAYOUT: bytes exactos + SHA-256 del dossier) — la misma fuente de
// verdad que la PWA usa para la descarga opcional de plus-L. Así:
//  · un modelo corrupto/alterado en tránsito NO llega a crear sesión,
//  · la caché solo puede contener bytes verificados.
//
// Límite honesto: los HITS de caché (y del SW cache-first de /models/) no se
// re-verifican en cada carga — costaría hashear 5-130 MB por sesión. La
// verificación en la descarga + la clave canónica del SW son la defensa.
//
// El caso positivo (modelo real, 4.9 MB S / 129.7 MB plus-L) se valida en el
// banco con el modelo en mano; aquí se prueba el negativo (bytes que NO
// cumplen el contrato se rechazan) y el hex del digest.

import { verificarContratoModelo, type ModeloLayout } from '@jg-stevan/layout-core';

/** SHA-256 hex de un buffer (WebCrypto puro — disponible en worker y PWA). */
export async function sha256HexDeBuffer(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Verifica bytes de un modelo contra el contrato (bytes + SHA-256). Lanza con
 * mensaje accionable si no cumple — el worker jamás crea sesión con bytes que
 * no coinciden con MODELOS_LAYOUT.
 */
export async function verificarBytesModelo(id: ModeloLayout, buf: ArrayBuffer): Promise<void> {
  const sha256Real = await sha256HexDeBuffer(buf);
  if (!verificarContratoModelo(id, buf.byteLength, sha256Real)) {
    throw new Error(
      `El modelo '${id}' no cumple el contrato (bytes: ${buf.byteLength}, sha256: ${sha256Real.slice(0, 12)}…): descarga corrupta o alterada. Borrá la caché de modelos y volvé a descargar.`,
    );
  }
}
