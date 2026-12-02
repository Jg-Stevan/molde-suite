// Ronda #34 — CAMPAÑA DE CONSTANTES DE TINTA EN FIRMAS.
//
// Pregunta del dueño (2026-12-02): «cuál es EN PROMEDIO la constante de cuánto mide
// este sistema solo con la palabra FIRMA, y cuánto cambia cuando de verdad hay una
// firma». El motor ya lo mide por campo y por corrida (`ratio_rect` = la caja COMPLETA
// con los mismos filtros, `negro_rect` = el negro crudo); este script agrega las
// corridas persistidas y responde con números.
//
// Uso (desde la raíz del repo):
//   bun run medir:tintas                          # todas las corridas con las claves
//   bun run medir:tintas --molde=recibo           # filtra por id o nombre de molde
//   bun run medir:tintas --campo=firma_izq        # fija un solo campo
//   bun run medir:tintas --sin=firmas-vacias --con=-02,-03   # grupos POR NOMBRE DE
//                                                 # ARCHIVO (el classificador por estado
//                                                 # se equivoca; el dueño nombra las fotos)
//
// Salidas: tabla por campo+archivo, constantes por grupo (media, σ, p50, p95), el delta
// con-firma menos sin-firma, DOS cortes sugeridos (`min(p95, media+3σ)` y el clustering
// del motor) y `scripts/resultados/medicion-tinta-firmas/resumen.json`.
//
// NADA de esto cambia un veredicto: el script LEE la BD, no ejecuta el motor.

import { Database } from 'bun:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sugerirUmbralClustering } from '../packages/scanner-core/molde/universal-engine';
import type { ResultadoUniversal } from '../packages/scanner-core/molde/universal-types';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DB = join(RAIZ, 'apps', 'molde-studio', 'prisma', 'db', 'custom.db');
const SALIDA = join(RAIZ, 'scripts', 'resultados', 'medicion-tinta-firmas', 'resumen.json');

// ---------------- argumentos ----------------

const arg = (nombre: string): string | null => {
  const prefijo = `--${nombre}=`;
  const hit = process.argv.find((a) => a.startsWith(prefijo));
  return hit ? hit.slice(prefijo.length) : null;
};
const FILTRO_MOLDE = arg('molde');
const FILTRO_CAMPO = arg('campo');
const SIN = (arg('sin') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const CON = (arg('con') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

// ---------------- lectura de la BD ----------------

interface Fila {
  pruebaId: string;
  archivo: string;
  moldeId: string;
  molde: string;
  moldeJson: string;
  actualizado: string;
  res: ResultadoUniversal;
}

const db = new Database(DB, { readonly: true });
db.exec('PRAGMA busy_timeout = 4000;');
const crudos = db
  .query<Record<string, unknown>, unknown[]>(
    `SELECT p.id AS pruebaId, p.archivo AS archivo, p.moldeId AS moldeId,
            m.nombre AS molde, m.json AS moldeJson, p.updatedAt AS actualizado, p.resultados AS resultados
       FROM Prueba p JOIN Molde m ON m.id = p.moldeId
      ORDER BY p.updatedAt DESC`,
  )
  .all();

const filas: Fila[] = [];
let rotas = 0;
for (const r of crudos) {
  const molde = String(r.molde ?? '');
  const moldeId = String(r.moldeId ?? '');
  if (
    FILTRO_MOLDE &&
    !molde.toLowerCase().includes(FILTRO_MOLDE.toLowerCase()) &&
    moldeId !== FILTRO_MOLDE
  ) {
    continue;
  }
  try {
    const res = JSON.parse(String(r.resultados)) as ResultadoUniversal;
    if (res?.paginas?.length) {
      filas.push({
        pruebaId: String(r.pruebaId),
        archivo: String(r.archivo ?? '—'),
        moldeId,
        molde,
        moldeJson: String(r.moldeJson ?? ''),
        actualizado: String(r.actualizado ?? ''),
        res,
      });
    } else rotas++;
  } catch {
    rotas++; // `resultados` de una corrida incompleta o de otro formato
  }
}
db.close();

// ---------------- mediciones ----------------

type Grupo = 'sin' | 'con' | 'indeterminado';

/** Classificador por nombre de archivo (el dueño nombra sus fotos) y, si no hay
 *  patrón, por lo que dijo el motor: `firma_pendiente`/`valor:false` = sin firma. */
function grupoDe(archivo: string, estado: string, valor: unknown, trazos: number | null): Grupo {
  const a = archivo.toLowerCase();
  if (CON.some((p) => a.includes(p.toLowerCase()))) return 'con';
  if (SIN.some((p) => a.includes(p.toLowerCase()))) return 'sin';
  if (valor === true || estado === 'ok') return 'con';
  if (estado === 'firma_pendiente' || valor === false) return 'sin';
  if (trazos !== null && trazos >= 2) return 'con';
  return 'indeterminado';
}

interface Medicion {
  campo: string;
  etiqueta: string;
  pagina: number;
  archivo: string;
  molde: string;
  estado: string;
  grupo: Grupo;
  ratio: number | null;
  ratio_rect: number | null;
  negro_rect: number | null;
  trazos: number | null;
  umbral: number | null;
}

const mediciones: Medicion[] = [];
let camposFirma = 0;
let sinClaves = 0;
const umbralesPorCampo = new Map<string, number>();

/** El umbral DECLARADO por el molde, leído de `Molde.json` (con sobre o sin él). La
 *  corrida persistida NO lo guarda: hay que ir a la definición, porque es justamente el
 *  número contra el que se compara lo que miden las fotos. */
function umbralesDelMolde(moldeJson: string): Map<string, number> {
  const out = new Map<string, number>();
  let j: unknown;
  try {
    j = JSON.parse(moldeJson);
  } catch {
    return out;
  }
  const raiz = j as { molde?: { campos?: unknown[] }; campos?: unknown[] };
  const campos = (raiz.molde?.campos ?? raiz.campos ?? []) as { id?: string; umbral?: number }[];
  for (const c of campos) if (typeof c?.id === 'string' && typeof c.umbral === 'number') out.set(c.id, c.umbral);
  return out;
}

for (const f of filas) {
  // Umbral DECLARADO por el molde (no el heredado): es el que la tarjeta muestra.
  for (const [id, u] of umbralesDelMolde(f.moldeJson)) if (!umbralesPorCampo.has(id)) umbralesPorCampo.set(id, u);
  for (const pg of f.res.paginas) {
    for (const c of pg.campos) {
      if (c.tipo !== 'firma') continue;
      camposFirma++;
      const tiene = typeof c.ratio_rect === 'number';
      if (!tiene) sinClaves++;
      const trazos = typeof c.firma?.trazos === 'number' ? c.firma.trazos : null;
      if (FILTRO_CAMPO && c.id !== FILTRO_CAMPO) continue;
      mediciones.push({
        campo: c.id,
        etiqueta: c.etiqueta ?? c.id,
        pagina: pg.pagina ?? f.res.paginas.indexOf(pg) + 1,
        archivo: f.archivo,
        molde: f.molde,
        estado: c.estado,
        grupo: grupoDe(f.archivo, c.estado, c.valor, trazos),
        ratio: typeof c.ratio === 'number' ? c.ratio : null,
        ratio_rect: typeof c.ratio_rect === 'number' ? c.ratio_rect : null,
        negro_rect: typeof c.negro_rect === 'number' ? c.negro_rect : null,
        trazos,
        umbral: umbralesPorCampo.get(c.id) ?? null,
      });
    }
  }
}

// ---------------- estadísticos ----------------

const nums = (v: (number | null)[]): number[] => v.filter((x): x is number => typeof x === 'number');
const media = (v: number[]): number | null =>
  v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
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
const f3 = (v: number | null): string => (v === null ? '  —  ' : v.toFixed(3).padStart(6));
const fmt = (x: number): string => x.toFixed(3);

const resumen = (m: Medicion[], clave: 'ratio' | 'ratio_rect' | 'negro_rect') => {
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

console.log(`\nMEDICIÓN DE TINTA EN FIRMAS — ronda #34`);
console.log(`BD: apps/molde-studio/prisma/db/custom.db`);
console.log(
  `corridas leídas ${filas.length}${rotas ? ` (${rotas} sin resultados utilizables)` : ''} · ` +
    `campos de firma ${camposFirma} · mediciones sin ratio_rect ${sinClaves} ` +
    `(corridas ANTERIORES a la ronda: hay que re-correrlas)`,
);
if (!mediciones.length) {
  console.log('\nNo hay ninguna medición con las claves de la ronda #34. Re-ejecuta las fotos en Verificación.');
  process.exit(0);
}
if (!SIN.length && !CON.length) {
  console.log(
    '\nAVISO: los grupos salen del ESTADO que dictaminó el motor (circularidad: el umbral decide ' +
      'el grupo y el grupo sugiere el umbral). Para medir en limpio, nombra los grupos tú: ' +
      '--sin=<patron> --con=<patron>',
  );
} else {
  const grupos = new Set(mediciones.map((m) => m.grupo));
  if (grupos.size === 1) {
    console.log(
      `\nAVISO: el patrón de nombre dejó TODAS las cajas en el mismo grupo (${[...grupos][0]}). ` +
        'El nombre clasifica el ARCHIVO, pero una hoja puede tener una firma trazada y la otra ' +
        'vacía — es el caso de las fotos "firmas-vacias" del 2026-12-02, donde 3 de 6 cajas sí ' +
        'tienen rúbrica. Mira los recortes (o usa --campo=) antes de creerle a una constante ' +
        'de grupo único.',
    );
  }
}

console.log('\n── tabla por campo y archivo ──');
for (const campoId of porCampo) {
  const ms = mediciones.filter((m) => m.campo === campoId);
  const u = ms[0].umbral;
  console.log(
    `\n${campoId} · ${ms[0].etiqueta} · página ${ms[0].pagina}${u !== null ? ` · umbral del molde ${fmt(u)}` : ''}`,
  );
  console.log(`  ${'archivo'.padEnd(34)} ${'grupo'.padEnd(14)} ${'ratio'.padStart(7)} ${'ratio_rect'.padStart(11)} ${'negro_rect'.padStart(11)}  trazos`);
  for (const m of ms) {
    console.log(
      `  ${m.archivo.slice(0, 34).padEnd(34)} ${m.grupo.padEnd(14)} ${f3(m.ratio)} ${f3(m.ratio_rect)} ${f3(m.negro_rect)}` +
        `  ${m.trazos ?? '—'}`,
    );
  }
}

console.log('\n── constantes por grupo ──');
const informe: Record<string, unknown> = {
  ruidos: { corridas: filas.length, camposFirma, sinClaves, ilegibles: rotas },
  grupos: {},
  cortes: {},
};
console.log(
  `  ${'campo'.padEnd(22)} ${'grupo'.padEnd(14)} ${'n'.padStart(3)}  ${'media'.padStart(6)} ${'σ'.padStart(7)} ${'p50'.padStart(6)} ${'p95'.padStart(6)} ${'max'.padStart(6)}`,
);
for (const campoId of porCampo) {
  const ms = mediciones.filter((m) => m.campo === campoId);
  const grupos: Record<string, unknown> = {};
  for (const g of ['sin', 'con', 'indeterminado'] as Grupo[]) {
    const sub = ms.filter((m) => m.grupo === g);
    if (!sub.length) continue;
    const r = resumen(sub, 'ratio_rect');
    const n = resumen(sub, 'negro_rect');
    grupos[g] = { ratio_rect: r, negro_rect: n, n: sub.length };
    console.log(
      `  ${campoId.padEnd(22)} ${(g + ' · caja').padEnd(14)} ${String(r.n).padStart(3)}  ` +
        `${f3(r.media)}${f3(r.desviacion).padStart(8)}${f3(r.p50)}${f3(r.p95)}${f3(r.max)}`,
    );
    console.log(
      `  ${''.padEnd(22)} ${''.padEnd(14)} ${''.padEnd(3)}  ${'negro:'.padStart(6)} ` +
        `${f3(n.media)}${f3(n.desviacion).padStart(8)}${f3(n.p50)}${f3(n.p95)}${f3(n.max)}`,
    );
  }
  const sinG = ms.filter((m) => m.grupo === 'sin');
  const conG = ms.filter((m) => m.grupo === 'con');
  const cajaSin = media(nums(sinG.map((m) => m.ratio_rect)));
  const cajaCon = media(nums(conG.map((m) => m.ratio_rect)));
  const negroSin = media(nums(sinG.map((m) => m.negro_rect)));
  const negroCon = media(nums(conG.map((m) => m.negro_rect)));
  if (cajaSin !== null && cajaCon !== null) {
    console.log(
      `  → DELTA caja completa: ${fmt(cajaCon - cajaSin)} (+${((cajaCon / Math.max(cajaSin, 1e-9)) - 1) * 100 > 999 ? '>999' : (((cajaCon / Math.max(cajaSin, 1e-9)) - 1) * 100).toFixed(0)} %) · negro crudo: ${fmt((negroCon ?? 0) - (negroSin ?? 0))}`,
    );
  }
  (informe.grupos as Record<string, unknown>)[campoId] = { ...grupos, delta: { caja: cajaSin !== null && cajaCon !== null ? cajaCon - cajaSin : null, negro: negroSin !== null && negroCon !== null ? negroCon - negroSin : null } };

  // DOS cortes sugeridos, uno al lado del otro (no se promedian: son metodologías).
  const p95 = percentil(nums(sinG.map((m) => m.ratio_rect)), 0.95);
  const mu = media(nums(sinG.map((m) => m.ratio_rect)));
  const sd = desv(nums(sinG.map((m) => m.ratio_rect)));
  const corteSigma = mu !== null && sd !== null && p95 !== null ? Math.min(p95, mu + 3 * sd) : null;
  const cluster = sugerirUmbralClustering(
    filas.filter((f) => f.res.paginas.some((p) => p.campos.some((c) => c.id === campoId))).map((f) => f.res),
    campoId,
  );
  const actual = umbralesPorCampo.get(campoId) ?? null;
  console.log(
    `  → CORTE sugerido: min(p95, media+3σ) = ${f3(corteSigma)} · clustering del motor = ${f3(cluster.sugerido)} ` +
      `(${cluster.metodo}${cluster.motivo ? `, motivo: ${cluster.motivo}` : ''}) · vigente = ${f3(actual)}`,
  );
  (informe.cortes as Record<string, unknown>)[campoId] = {
    actual,
    corte_tres_sigma: corteSigma,
    clustering: cluster,
    n_sin: sinG.length,
    n_con: conG.length,
  };
}

mkdirSync(dirname(SALIDA), { recursive: true });
writeFileSync(
  SALIDA,
  JSON.stringify({ generado: new Date().toISOString(), filtros: { molde: FILTRO_MOLDE, campo: FILTRO_CAMPO, sin: SIN, con: CON }, mediciones, ...informe }, null, 2),
);
console.log(`\nJSON: scripts/resultados/medicion-tinta-firmas/resumen.json (${mediciones.length} mediciones)\n`);
