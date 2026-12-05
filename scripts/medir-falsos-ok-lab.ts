// Cuántos `ok` del laboratorio violan la regla 2, medido sobre lo YA corrido.
//
// Por qué: el único número publicado de «falsos ok» venía de
// `scripts/verificar-impresos.ts::falsosOk`, que mira valor vacío y patrón pero
// NUNCA `banderas` ni `conf`. O sea midió menos de lo que la regla 2 del AGENTS
// prohíbe. Este script cuenta la regla real (importada del paquete, no copiada)
// sobre las corridas que Studio ya persistió en SQLite, así que la Fase A da un
// número sin volver a pasar una sola imagen por el OCR.
//
// READ-ONLY: abre la base con `{ readonly: true }`, no escribe, no borra, no
// migra. Sale siempre con código 0: es medición, no puerta.
//
// Uso:
//   bun scripts/medir-falsos-ok-lab.ts [--db <ruta.sqlite>] [--pruebas N] [--todo]

import { existsSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Database } from 'bun:sqlite';
import {
  motivosContraOk,
  nuncaOk,
  sinConfianza,
  BANDERAS_NO_LECTURA,
} from '@molde-suite/scanner-core/molde/veredicto-campo';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const STUDIO = path.join(RAIZ, 'apps', 'molde-studio');

const args = process.argv.slice(2);
function argValor(flag: string): string | null {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
}
const TOPE = Number(argValor('--pruebas'));
const INCLUIR_BUENAS = args.includes('--todo');

function candidatasDB(): string[] {
  const url = process.env.DATABASE_URL ?? 'file:./db/custom.db';
  const local = url.replace(/^file:/, '');
  return [
    argValor('--db'),
    path.isAbsolute(local) ? local : path.join(STUDIO, 'prisma', local),
    path.join(STUDIO, 'prisma', 'db', 'custom.db'),
    path.join(STUDIO, 'prisma', 'dev.db'),
  ].filter((p): p is string => !!p);
}

interface Campo {
  id: string;
  estado: string;
  banderas?: string[] | null;
  conf?: number | null;
  origen?: string | null;
  tipo?: string;
}

/** El reporte persistido trae `paginas[].campos` (multi-página) o `campos`.
 *  Mismo dualismo que ya maneja `normalizarCampos` en verificar-molde.ts. */
function camposDe(resultados: string): Campo[] | null {
  let j: unknown;
  try {
    j = JSON.parse(resultados);
  } catch {
    return null;
  }
  const r = j as { campos?: Campo[]; paginas?: { campos?: Campo[] }[] };
  if (Array.isArray(r.campos)) return r.campos;
  if (Array.isArray(r.paginas)) return r.paginas.flatMap((p) => p.campos ?? []);
  return null;
}

const ruta = candidatasDB().find(existsSync);
if (!ruta) {
  console.error(
    'No hay base de datos del Studio. Cándidas probadas:\n  ' +
      candidatasDB().join('\n  ') +
      '\n(Studio guarda las corridas en Prueba.resultados; sin base, corre el banco con `bun scripts/verificar-impresos.ts --corpus …`, que ahora imprime los mismos dos conteos.)',
  );
  process.exit(0);
}

const db = new Database(ruta, { readonly: true });
// `--pruebas` va interpolado: solo entra un entero validado, nunca texto.
const limite = Number.isFinite(TOPE) && TOPE > 0 ? Math.floor(TOPE) : 1000;
const filas = db
  .query(
    `select p.archivo as archivo, p.resultados as resultados, p.createdAt as createdAt, m.nombre as molde
       from Prueba p left join Molde m on m.id = p.moldeId
      order by p.createdAt desc
      limit ${limite}`,
  )
  .all() as { archivo: string; resultados: string; createdAt: string; molde: string | null }[];
db.close();

const porBandera = new Map<string, number>();
let totales = { pruebas: 0, ok: 0, regla2: 0, sinConf: 0, ilegibles: 0, campos: 0 };
const informadas: string[] = [];

for (const f of filas) {
  const campos = camposDe(f.resultados);
  if (!campos) {
    totales.ilegibles++;
    continue;
  }
  totales.pruebas++;
  const oks = campos.filter((c) => c.estado === 'ok');
  const sucias = oks.filter((c) => nuncaOk(c));
  const flojas = oks.filter((c) => sinConfianza(c));
  totales.ok += oks.length;
  totales.campos += campos.length;
  totales.regla2 += sucias.length;
  totales.sinConf += flojas.length;
  for (const c of sucias) {
    for (const b of motivosContraOk(c)) porBandera.set(b, (porBandera.get(b) ?? 0) + 1);
  }
  if (sucias.length || flojas.length || INCLUIR_BUENAS) {
    informadas.push(
      `  ${f.molde ?? '—'} · ${f.archivo} (${String(f.createdAt).slice(0, 10)}) · ` +
        `ok ${oks.length}/${campos.length} · regla 2: ${sucias.length} · sin conf: ${flojas.length}\n` +
        (sucias.length
          ? '      ' +
              sucias
                .map((c) => `${c.id} ← ${motivosContraOk(c).join('+')} (conf ${c.conf === null ? 'null' : c.conf?.toFixed(3)})`)
                .join('\n      ') +
              '\n'
          : ''),
    );
  }
}

console.log(`Base: ${path.relative(RAIZ, ruta)} · ${filas.length} pruebas leídas (solo lectura)`);
console.log(
  `OK totales: ${totales.ok} sobre ${totales.campos} campos en ${totales.pruebas} pruebas` +
    (totales.ilegibles ? ` · ${totales.ilegibles} JSON ilegibles` : ''),
);
console.log(`  ok con bandera de no-lectura (regla 2): ${totales.regla2}`);
console.log(`  ok sin confianza o bajo el umbral:      ${totales.sinConf}`);
if (informadas.length) console.log(informadas.join(''));

console.log('Banderas de la regla que aparecen en el laboratorio:');
for (const b of BANDERAS_NO_LECTURA) {
  console.log(`  ${b.padEnd(24)} ${porBandera.get(b) ?? 0}`);
}
console.log(
  totales.regla2 === 0
    ? '\nLectura: en lo persistido, el motor no dejó ningún ok con bandera de no-lectura. ' +
        'Esto NO demuestra la regla 2 del corpus: solo cubre las ' +
        `${filas.length} corridas guardadas. El número del banco sale de la corrida del dueño con ` +
        '`bun scripts/verificar-impresos.ts --corpus …` (ahora imprime los mismos dos conteos por imagen).'
    : '\nLectura: hay ok que la regla 2 prohíbe. Antes de tocar el motor, ver cuál bandera domina y si el caso es anclado-opcional (protegido por extraccion-relacional.test.ts:256).',
);
