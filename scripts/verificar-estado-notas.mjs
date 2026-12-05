#!/usr/bin/env node
// Guarda de estado de notas (regla del índice docs/NOTAS.md).
//
// El inventario del 2026-12-05 midió 103 archivos de nota con 102 declarados con riesgo de mala
// lectura, y concluyó que el problema era de ESTADO, no de carpeta. Un índice escrito a mano se
// oxida solo; esta guarda lo convierte en contrato: toda nota rastreada tiene que declarar su clase.
//
// Comprueba cuatro cosas y sale con código 1 si alguna falla:
//   1. Cobertura: cada .md/.txt rastreado aparece en el índice (una nota nueva sin clase rompe).
//   2. Verdad: cada ruta del índice existe en el árbol (el índice tampoco puede mentir por fuera).
//   3. Vocabulario: la clase pertenece a las nueve cerradas; no se inventan estados.
//   4. Sin literales: el índice no fija versiones de motor, se consultan en el código.
//
// Uso: bun run verificar-notas  ·  node scripts/verificar-estado-notas.mjs

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const CLASES = ['contrato', 'vigente', 'leccion', 'decisión', 'referencia', 'histórico', 'público', 'generado', 'plantilla'];

// NO son notas aunque sean .txt: lo que instala dependencias, no lo que informa.
const NO_NOTA = [/^apps\/molde-studio\/public\/robots\.txt$/, /^services\/sidecar-dla\/requirements\.txt$/];

const rastreadas = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
  .filter((f) => /\.(md|txt)$/.test(f) && !NO_NOTA.some((r) => r.test(f)));

const md = readFileSync('docs/NOTAS.md', 'utf8');
const inicio = md.indexOf('\n## Índice');
const fin = md.indexOf('\n## ', inicio + 1);
if (inicio < 0) {
  console.error('docs/NOTAS.md no tiene la sección "## Índice"');
  process.exit(1);
}
const seccion = md.slice(inicio, fin < 0 ? md.length : fin);

const filas = [...seccion.matchAll(/^\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|/gm)].map((m) => ({ ruta: m[1], clase: m[2] }));
const indexadas = new Map(filas.map((f) => [f.ruta, f.clase]));

const errores = [];

for (const ruta of rastreadas) if (!indexadas.has(ruta)) errores.push(`sin clase en el índice: ${ruta}`);
for (const f of filas) if (!rastreadas.includes(f.ruta)) errores.push(`ruta del índice inexistente: ${f.ruta}`);
for (const f of filas) if (!CLASES.includes(f.clase)) errores.push(`clase fuera del vocabulario: ${f.ruta} → "${f.clase}"`);

const vistos = new Set();
for (const f of filas) {
  if (vistos.has(f.ruta)) errores.push(`ruta duplicada en el índice: ${f.ruta}`);
  vistos.add(f.ruta);
}

const versiones = [...seccion.matchAll(/\b\d+\.\d+\.\d+\b/g)].map((m) => m[0]);
if (versiones.length) errores.push(`versiones literales en el índice (mándolas al código): ${versiones.join(', ')}`);

const conteo = {};
for (const f of filas) conteo[f.clase] = (conteo[f.clase] || 0) + 1;

if (errores.length) {
  console.error(`\nverificar-estado-notas: ${errores.length} fallo(s)`);
  errores.slice(0, 25).forEach((e) => console.error('  ! ' + e));
  if (errores.length > 25) console.error(`  … y ${errores.length - 25} más`);
  console.error('\nAñade la fila a la sección "## Índice" de docs/NOTAS.md con una clase de: ' + CLASES.join(', '));
  process.exit(1);
}

console.log(`verificar-estado-notas: OK — ${rastreadas.length} notas rastreadas, todas con clase`);
console.log('  ' + CLASES.filter((c) => conteo[c]).map((c) => `${c}=${conteo[c]}`).join('  '));
