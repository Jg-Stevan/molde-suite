// Ronda #53 — MEDICIÓN DE TINTA DE FIRMAS sobre el informe del arnés.
//
// Pregunta del dueño (2026-12-02): «cuál es EN PROMEDIO la constante de cuánto mide este
// sistema solo con la palabra FIRMA, y cuánto cambia cuando de verdad hay una firma».
// Ronda #34 respondió desde la BD de Studio; esa BD ya no existe (y leer corridas
// persistidas no calibra nada: lo que hay que mirar es lo que mide el papel de hoy).
// Este script lee el `--json` de `scripts/verificar-impresos.ts`, que es el que ejecuta el
// motor sobre las fotos del corpus y volcó la sonda de tinta por caja de firma.
//
// Uso (desde la raíz del repo):
//   bun scripts/verificar-impresos.ts --corpus "<ruta>" --json "<temp>/s.json"   # medir
//   bun scripts/medir-tinta-firmas.ts --informe "<temp>/s.json"                  # agregar
//   bun scripts/medir-tinta-firmas.ts                          # informe del Temp por defecto
//   … [--campo=firma_pagador] [--sin=<patrones>] [--con=<patrones>] [--salida <json>]
//
// Los grupos salen PRIMERO de la geometría medida (`fuera_de_papel`), no del veredicto del
// motor: agrupar por estado sería circular (el umbral decide el estado y el estado sugeriría
// el umbral — el aviso que ya estaba en la ronda #34). `--sin`/`--con` añaden el grupo por
// NOMBRE DE ARCHIVO, que es lo que el dueño controla.
//
// NADA de esto cambia un veredicto: el script LEE un informe, no ejecuta el motor. Ni el
// informe ni su agregado van al repo por defecto (V6): se escriben solo con `--salida`.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PISO_NO_PAPEL } from '@molde-suite/scanner-core/molde/imageproc';
import type { ResultadoCampoUniversal } from '@molde-suite/scanner-core/molde/universal-types';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------- argumentos ----------------

const argOpt = (nombre: string): string | null => {
  const i = process.argv.indexOf(`--${nombre}`);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1];
  const prefijo = `--${nombre}=`;
  const hit = process.argv.find((a) => a.startsWith(prefijo));
  return hit ? hit.slice(prefijo.length) : null;
};
const LISTA = (nombre: string): string[] =>
  (argOpt(nombre) ?? '').split(',').map((s) => s.trim()).filter(Boolean);

const INFORME = argOpt('informe') ?? join(process.env.TEMP ?? RAIZ, 'arnes-impresos.json');
const FILTRO_CAMPO = argOpt('campo');
const SIN = LISTA('sin');
const CON = LISTA('con');
const SALIDA = argOpt('salida');

// ---------------- lo que volcó el arnés ----------------

/** Espejo de `SondaFirma` (una caja de firma medida sobre el papel decodificado). */
interface Sonda {
  id: string;
  estado: ResultadoCampoUniversal['estado'];
  banderas: string[];
  ratio: number | null;
  umbral: number | null;
  fuente: string | null;
  /** Luminancia MEDIANA del rect: el FONDO sobre el que se midió la tinta. */
  fondo: number | null;
  /** Luminancia del PAPEL de la hoja (p90). */
  papel: number | null;
  /** Fracción de área del rect fuera de la caja de papel detectada. */
  fuera: number | null;
  /** Densidad de trazo descontando el rótulo impreso de su propia banda. */
  ratio_sin_rotulo: number | null;
  /** Negro CRUDO de esa banda: lo que dice si el fondo es papel o sombra. */
  negro: number | null;
}

interface Hoja {
  carpeta: string;
  carpeta_rel?: string;
  archivo: string;
  firmas?: Sonda[];
}

let hojas: Hoja[];
try {
  const j = JSON.parse(readFileSync(INFORME, 'utf8')) as { imagenes?: Hoja[] };
  hojas = j.imagenes ?? [];
} catch (e) {
  console.error(`no pude leer el informe del arnés en ${INFORME}`);
  console.error(`genéralo con: bun scripts/verificar-impresos.ts --corpus "<ruta>" --json "<ruta>"`);
  console.error(String((e as Error).message));
  process.exit(2);
}
if (!hojas.length) {
  console.error(`el informe ${INFORME} no tiene hojas`);
  process.exit(2);
}

// ---------------- mediciones ----------------

type Grupo = 'sobre-papel' | 'fuera-de-papel' | 'sin-firma' | 'con-firma' | 'indeterminado';

/** Clasificador PRIMERO por geometría medida y luego por nombre de archivo (el dueño nombra
 *  sus fotos). `fuera_de_papel` es la bandera que el arnés pone cuando el fondo de la caja no
 *  es papel: no depende del umbral de tinta, así que agrupar por ella no es circular. */
function grupoDe(archivo: string, s: Sonda): Grupo {
  const a = archivo.toLowerCase();
  if (CON.some((p) => a.includes(p.toLowerCase()))) return 'con-firma';
  if (SIN.some((p) => a.includes(p.toLowerCase()))) return 'sin-firma';
  if ((s.banderas ?? []).includes('firma_fuera_de_papel')) return 'fuera-de-papel';
  if (s.negro !== null && s.negro <= PISO_NO_PAPEL) return 'sobre-papel';
  // Caja sin veredicto y con el fondo oscuro (sombra de hoja o escritorio): no es papel ni
  // tampoco una firma — queda fuera del cálculo del corte, que se decide con las medidas.
  return 'indeterminado';
}

/** El corte que ejecuta el producto: se IMPORTA de `imageproc` (misma fuente que usa el motor
 *  y el arnés) para que este informe mida contra el número vigente y no contra una copia. Si
 *  mañana el corte sube o baja, lo que cambia aquí es la etiqueta «vigente», no la medición. */

interface Medicion {
  campo: string;
  archivo: string;
  papel: string;
  estado: string;
  grupo: Grupo;
  ratio: number | null;
  ratio_sin_rotulo: number | null;
  negro: number | null;
  fondo: number | null;
  luz_papel: number | null;
  fuera: number | null;
  umbral: number | null;
  banderas: string[];
}

const mediciones: Medicion[] = [];
let cajas = 0;
for (const h of hojas) {
  for (const s of h.firmas ?? []) {
    cajas++;
    if (FILTRO_CAMPO && s.id !== FILTRO_CAMPO) continue;
    const papel = h.carpeta_rel ?? h.carpeta;
    mediciones.push({
      campo: s.id,
      archivo: `${papel}/${h.archivo}`,
      papel,
      estado: s.estado,
      grupo: grupoDe(h.archivo, s),
      ratio: s.ratio,
      ratio_sin_rotulo: s.ratio_sin_rotulo,
      negro: s.negro,
      fondo: s.fondo,
      luz_papel: s.papel,
      fuera: s.fuera,
      umbral: s.umbral,
      banderas: s.banderas ?? [],
    });
  }
}
console.log(`\nMEDICIÓN DE TINTA EN FIRMAS — ronda #53 (fuente: informe del arnés)`);
console.log(`informe: ${INFORME}`);
console.log(`hojas ${hojas.length} · cajas de firma ${cajas} · con sonda aprovechable ${mediciones.length}`);
if (!mediciones.length) {
  console.log('\nEl informe no trae `firmas[]`: correr el arnés de esta ronda (la sonda se añadió ahora).');
  process.exit(0);
}

// ---------------- estadísticos ----------------

const nums = (v: (number | null)[]): number[] => v.filter((x): x is number => typeof x === 'number');
const media = (v: number[]): number | null => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
const desv = (v: number[]): number | null => {
  if (v.length < 2) return null;
  const m = media(v)!;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
};
const percentil = (v: number[], q: number): number | null => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};
const f3 = (v: number | null): string => (v === null || Number.isNaN(v) ? '   —  ' : v.toFixed(3).padStart(7));
const fmt = (x: number): string => x.toFixed(3);
/** Luminancias (0–255) y fracciones geométricas: no son ratios de tinta, se leen enteros. */
const f0 = (v: number | null | undefined): string => (v === null || v === undefined || Number.isNaN(v) ? '  —' : String(Math.round(v)).padStart(3));
const f2 = (v: number | null): string => (v === null || Number.isNaN(v) ? '   —' : v.toFixed(2).padStart(5));

const resumen = (m: Medicion[], clave: 'ratio' | 'ratio_sin_rotulo' | 'negro'): Record<string, number | null> => {
  const v = nums(m.map((x) => x[clave]));
  return {
    n: v.length,
    media: media(v),
    desviacion: desv(v),
    min: v.length ? Math.min(...v) : null,
    p50: percentil(v, 0.5),
    p95: percentil(v, 0.95),
    max: v.length ? Math.max(...v) : null,
  };
};

// ---------------- informe ----------------

const porCampo = [...new Set(mediciones.map((m) => m.campo))].sort();
const GRUPOS: Grupo[] = ['sobre-papel', 'fuera-de-papel', 'sin-firma', 'con-firma', 'indeterminado'];

console.log('\n── tabla por campo y hoja ──');
for (const campoId of porCampo) {
  const ms = mediciones.filter((m) => m.campo === campoId);
  const u = nums(ms.map((m) => m.umbral))[0] ?? null;
  console.log(`\n${campoId}${u !== null ? ` · umbral del molde ${fmt(u)}` : ''}`);
  console.log(
    `  ${'hoja'.padEnd(52)} ${'grupo'.padEnd(14)} ${'estado'.padEnd(17)}` +
      ` ${'banda'.padStart(7)} ${'negro'.padStart(7)} ${'fondo'.padStart(6)} ${'papel'.padStart(6)} ${'fuera'.padStart(6)}  banderas`,
  );
  for (const m of ms) {
    console.log(
    `  ${m.archivo.slice(0, 52).padEnd(52)} ${m.grupo.padEnd(14)} ${m.estado.padEnd(17)}` +
        ` ${f3(m.ratio)} ${f3(m.negro)} ${f0(m.fondo).padStart(6)} ${f0(m.luz_papel).padStart(6)}` +
        ` ${f2(m.fuera)}  ${m.banderas.join(',') || '—'}`,
  );
  }
}

console.log('\n── constantes por grupo ──');
const informe: Record<string, unknown> = { fuente: INFORME, ruido: { hojas: hojas.length, cajas, filtradas: cajas - mediciones.length }, grupos: {}, cortes: {} };
console.log(
  `  ${'campo'.padEnd(18)} ${'grupo'.padEnd(15)} ${'n'.padStart(3)}  ${'media'.padStart(7)} ${'σ'.padStart(7)} ${'p50'.padStart(7)} ${'p95'.padStart(7)} ${'max'.padStart(7)}`,
);
for (const campoId of porCampo) {
  const ms = mediciones.filter((m) => m.campo === campoId);
  const grupos: Record<string, unknown> = {};
  for (const g of GRUPOS) {
    const sub = ms.filter((m) => m.grupo === g);
    if (!sub.length) continue;
    const banda = resumen(sub, 'ratio');
    const negro = resumen(sub, 'negro');
    grupos[g] = { ratio_banda: banda, negro_fondo: negro };
    console.log(
      `  ${campoId.padEnd(18)} ${(g + ' · banda').padEnd(15)} ${String(banda.n).padStart(3)}  ` +
        `${f3(banda.media)}${f3(banda.desviacion).padStart(8)}${f3(banda.p50)}${f3(banda.p95)}${f3(banda.max)}`,
    );
    console.log(
      `  ${''.padEnd(18)} ${''.padEnd(15)} ${''.padStart(3)}  ${'negro:'.padStart(7)} ` +
        `${f3(negro.media)}${f3(negro.desviacion).padStart(8)}${f3(negro.p50)}${f3(negro.p95)}${f3(negro.max)}`,
    );
  }

  // CORTE del fondo: el número que puede justificar `PISO_NO_PAPEL`. Se publican los dos
  // extremos y el margen, no un umbral mágico — si se solapan, la guarda no tiene base.
  const pap = nums(ms.filter((m) => m.grupo === 'sobre-papel').map((m) => m.negro));
  const noPap = nums(ms.filter((m) => m.grupo === 'fuera-de-papel').map((m) => m.negro));
  const arriba = noPap.length ? Math.min(...noPap) : null;
  const abajo = pap.length ? Math.max(...pap) : null;
  const margen = arriba !== null && abajo !== null && abajo > 0 ? arriba / abajo : null;
  console.log(
    `  → CORTE del fondo: papel ≤ ${f3(abajo).trim()} · no-papel ≥ ${f3(arriba).trim()}` +
      ` · margen ${margen === null ? '—' : `${margen.toFixed(1)}×`} (vigente ${fmt(PISO_NO_PAPEL)})`,
  );
  if (arriba !== null && abajo !== null && arriba <= abajo) {
    console.log('  OJO: los grupos se SOLAPAN en el negro del fondo: el corte no separa, no lo uses de guarda.');
  }
  (informe.cortes as Record<string, unknown>)[campoId] = { papel_max: abajo, no_papel_min: arriba, margen: margen, vigente: PISO_NO_PAPEL };
  (informe.grupos as Record<string, unknown>)[campoId] = grupos;
}

// El agregado del lote entero (los campos individuales van a n tan pequeño que una hoja
// mueve la media sola; el corte se decide con todas las cajas a la vez).
const todas = mediciones.filter((m) => m.negro !== null);
const papTodas = nums(todas.filter((m) => m.grupo === 'sobre-papel').map((m) => m.negro));
const noPapTodas = nums(todas.filter((m) => m.grupo === 'fuera-de-papel').map((m) => m.negro));
console.log(
  `\n── lote completo · negro del fondo de la banda (${todas.length} cajas con medición) ──\n` +
    `  sobre papel: n ${papTodas.length} · máx ${f3(papTodas.length ? Math.max(...papTodas) : null).trim()} · p95 ${f3(percentil(papTodas, 0.95)).trim()}\n` +
    `  fuera papel: n ${noPapTodas.length} · mín ${f3(noPapTodas.length ? Math.min(...noPapTodas) : null).trim()} · p50 ${f3(percentil(noPapTodas, 0.5)).trim()}`,
);
informe.lote = {
  n: todas.length,
  papel: { n: papTodas.length, max: papTodas.length ? Math.max(...papTodas) : null, p95: percentil(papTodas, 0.95) },
  no_papel: { n: noPapTodas.length, min: noPapTodas.length ? Math.min(...noPapTodas) : null, p50: percentil(noPapTodas, 0.5) },
};

if (SALIDA) {
  mkdirSync(dirname(SALIDA), { recursive: true });
  writeFileSync(SALIDA, JSON.stringify({ generado: new Date().toISOString(), filtros: { campo: FILTRO_CAMPO, sin: SIN, con: CON }, mediciones, ...informe }, null, 2));
  console.log(`\nJSON: ${SALIDA} (${mediciones.length} mediciones)`);
} else {
  console.log('\n(sin JSON: pasa --salida "<ruta en Temp>" para guardar el agregado; al repo no se escribe)');
}
console.log('');
