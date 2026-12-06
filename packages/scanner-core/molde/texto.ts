// Plegado de diacríticos: la ÚNICA implementación del par NFD + marca
// combinante del monorepo. Antes estaba copiado en 8 sitios (motor, respaldos,
// letras-número, identificación, señal de lectura y dos apps).
//
// Corrección (2026-11-30): este archivo decía lo contrario, y era falso. Se
// afirmó que `normTxt` (universal-engine) y `norm` (dominio/senal-lectura) no
// eran fusionables porque «una colapsa espacios y la otra no». Fuzz de 200.000
// cadenas (acentos compuestos y descompuestos, tab, salto de línea, —–·º½,
// espacios sin columna) entre las dos implementaciones: **0 divergencias**.
// Colapsar `[^A-Z0-9]`→' ' y luego `\s+`→' ' da lo mismo que `[^A-Z0-9]+`→' '
// de una vez. Las dos sí eran gemelas, y ahora comparten `normalizarSimbolo`.

/**
 * El símbolo canónico con el que comparan las anclas: `Árbol  — 12` → `ARBOL 12`.
 * Orden fijado y único: mayúsculas → plegado de diacríticos → todo lo que no es
 * letra o dígito es un espacio → recorta. `normTxt` del motor y `norm` de la
 * señal de lectura son wrappers de esta función; si alguien necesita otra
 * orden, va aquí y no copiado en el llamador. NOTA (2026-12-06): NO añadir un
 * 2º parámetro (p. ej. `minusculas`) — esta función va descalza en
 * `.map(normalizarSimbolo)` y map pasa el ÍNDICE como 2º arg (trampa de
 * aridad; el caso de identificación se resuelve con `.toLowerCase()` en su
 * wrapper, ver identificacion-molde).
 */
export function normalizarSimbolo(s: string): string {
  return plegarDiacriticos(s.toUpperCase()).replace(/[^A-Z0-9]+/g, ' ').trim();
}

/** `Árbol` → `Arbol`. Conserva el resto del texto tal cual, incluido el caso. */
export function plegarDiacriticos(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
