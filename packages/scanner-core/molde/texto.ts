// Plegado de diacríticos: la ÚNICA implementación del par NFD + marca
// combinante del monorepo. Antes estaba copiado en 8 sitios (motor, respaldos,
// letras-número, identificación, señal de lectura y dos apps).
//
// A propósito NO hay aquí versiones «completas» (con mayúsculas, con limpieza
// de alfanuméricos). `normTxt` (universal-engine) y `norm`
// (dominio/senal-lectura) parecen gemelas pero no: una colapsa espacios
// múltiples y la otra no, y eso cambia qué anclas coinciden. Fusionarlas es
// cambiar veredictos, y AGENTS.md lo prohíbe sin re-corrida del banco. Quedan
// separadas y cada una declara su orden.

/** `Árbol` → `Arbol`. Conserva el resto del texto tal cual, incluido el caso. */
export function plegarDiacriticos(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
