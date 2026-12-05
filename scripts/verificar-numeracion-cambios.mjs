#!/usr/bin/env node
// Guarda de numeración del log (docs/CAMBIOS.md).
//
// Medido el 2026-12-05: 17 números aparecen dos veces (22, 23 y 38–52) porque dos lotes de trabajo
// avanzaron en paralelo y se autoasignaron el mismo número. El log es append-only, así que las filas
// viejas NO se renumeran: renumerar rompería las citas que ya viven en lessons/ y docs/historial/.
// Lo que sí se puede garantir es que la colisión no crezca.
//
// Reglas (fallan con código 1):
//   1. Fuera de la zona helada {22, 23, 38–52}, ningún número puede repetirse.
//   2. La primera fila del índice tiene que ser el máximo: el log asciende, no reinicia series.
//   3. Tiene que existir la leyenda que explica la colisión (sin ella, el lector desconfía del log).
//
// Uso: node scripts/verificar-numeracion-cambios.mjs

import { readFileSync } from 'node:fs';

const ZONA_HELADA = new Set([22, 23, ...Array.from({ length: 15 }, (_, i) => 38 + i)]);

const texto = readFileSync('docs/CAMBIOS.md', 'utf8');

// Solo el ÍNDICE (la tabla que abre el archivo). Las secciones `# Cambios — …` de cada entrega traen
// sus propias tablas con filas que empiezan por número (medido: `| 1600 | 1 240 | 9/9 |` es una
// resolución, no una fila del log), y barselas inventaba un máximo falso.
const corte = texto.search(/^# Cambios —/m);
const indice = corte < 0 ? texto : texto.slice(0, corte);

const filas = [];
for (const linea of indice.split('\n')) {
  const m = linea.match(/^\|\s*(\d+)\s*\|/);
  if (m) filas.push(+m[1]);
}

if (!filas.length) {
  console.error('verificar-numeracion-cambios: no encuentro ninguna fila "| N |" en docs/CAMBIOS.md');
  process.exit(1);
}

const errores = [];
const vistos = new Set();
for (const n of filas) {
  if (vistos.has(n) && !ZONA_HELADA.has(n)) {
    errores.push(`número #${n} repetido fuera de la zona helada (22, 23 y 38–52)`);
  }
  vistos.add(n);
}

const max = Math.max(...filas);
if (filas[0] !== max) {
  errores.push(`la primera fila es #${filas[0]} pero el máximo es #${max}: la entrega nueva va ARRIBA (log-append)`);
}

if (!/Leyenda de numeración/.test(texto)) {
  errores.push('falta la leyenda que explica los números duplicados: sin ella, citar `#40` es ambiguo');
}

if (errores.length) {
  console.error(`\nverificar-numeracion-cambios: ${errores.length} fallo(s)`);
  errores.forEach((e) => console.error('  ! ' + e));
  console.error('\nZona helada (histórica, no se renumeran): ' + [...ZONA_HELADA].join(', '));
  process.exit(1);
}

console.log(`verificar-numeracion-cambios: OK — ${filas.length} filas, máximo #${max}, sin colisiones nuevas`);
console.log('  colisión histórica tolerada: ' + [...ZONA_HELADA].filter((n) => filas.includes(n)).length + ' números congelados');
