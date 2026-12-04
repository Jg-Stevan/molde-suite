// Contraste de la extracción contra la verdad de terreno (`empresa.db`).
//
//   bun scripts/empresa/verificar.ts --json <salida de verificar-impresos.ts --json>
//
// Necesita el JSON generado CON `--texto`: sin él el arnés no vuelca valores y no hay
// nada que comparar. Ese archivo vive solo en Temp (regla V6): contiene lo impreso.
//
// Tres números, no uno:
//   clasificación  -> cuantos papeles reconoció su molde y con cuantas anclas
//   detección      -> por campo: acierto / mal / vacio / no-declarado
//   regla 7        -> `inventado`: dijo `ok` con un valor que no esta en la verdad.
// Un campo INCERTIDO es admisible (REVISAR); un campo INVENTADO es un fallo de
// producto, y por eso se cuenta aparte y sale con codigo 1.

import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RUTA_DB } from './base.ts';

type LecturaArn = {
  id: string;
  estado: string;
  conf: number | null;
  banderas?: string[];
  /** Los campos `firma` no devuelven texto sino tinta: `false`/`true`. */
  valor?: string | number | boolean | null;
};
type ImagenArn = {
  carpeta: string;
  /** Ruta del directorio relativa al corpus (arnés ≥ carpetaRel). */
  carpeta_rel?: string;
  archivo: string;
  identificado?: boolean;
  hits?: number | null;
  minimo?: number | null;
  otroHits?: number | null;
  veredicto?: string | null;
  campos?: LecturaArn[];
  error?: string | null;
};
type SalidaArn = { totales?: Record<string, number>; imagenes: ImagenArn[] };

const norm = (s: string | null | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** `documento.archivo` dice `.jpg` y el escaneo real es `.png`: se casa sin extensión. */
const sinExt = (s: string): string => s.replace(/\.(jpe?g|png|webp)$/i, '');

/** Solo los dígitos: «1.250,00 €» y «1250.00» son el mismo numero. */
const soloDigitos = (s: string | null | undefined): string => (s ?? '').replace(/[^\d]/g, '');

function coincide(match: string, esperado: string | null, obtenido: string | null | undefined): boolean | null {
  if (esperado === null) return null; // nada que exigir (p. ej. firma en blanco)
  const e = norm(esperado);
  const o = norm(obtenido);
  if (!o) return false;
  switch (match) {
    case 'exacto':
      return e === o;
    case 'contiene':
      return e.split(' ').filter((t) => t.length > 2).every((t) => o.includes(t));
    case 'numero': {
      const en = soloDigitos(e);
      const on = soloDigitos(o);
      return !!en && !!on && (on.startsWith(en) || en.startsWith(on) || on === en);
    }
    case 'fecha': {
      const dia = e.match(/\b(\d{1,2})\b/)?.[1];
      const anio = e.match(/\b(20\d{2})\b/)?.[1];
      const om = norm(o);
      return !!dia && !!anio ? om.includes(dia) && om.includes(anio) : e === om;
    }
    case 'firma':
      return false;
    default:
      return e === o;
  }
}

/** El GT curado es más fino que el molde: `datos_emisor` lleva dentro nombre, DNI,
 *  cargo, empresa y CIF, que la verdad de terreno declara por separado. Sin este
 *  mapa el campo agrupado cae en «no-declarado» y la precisión que se informa es
 *  un vacío aparente, no un fallo real. Un grupo acierta si CADA valor fino
 *  declarado aparece en la lectura, cada uno con su propia regla de cotejo. */
const GRUPO_FINO: Record<string, string[]> = {
  datos_emisor: ['emisor_nombre', 'emisor_dni', 'emisor_cargo', 'emisor_empresa', 'emisor_cif'],
  datos_pagador: ['pagador_nombre', 'pagador_dni', 'pagador_cargo', 'pagador_empresa', 'pagador_cif'],
  importe_texto: ['importe_letras'],
};

/** Dentro de un campo agrupado el número está RODÉADO de texto: `numero` no puede
 *  exigir el arranque de la secuencia, tiene que encontrarla dentro. */
function numeroDentro(esperado: string, obtenido: string): boolean {
  const e = soloDigitos(esperado);
  const o = soloDigitos(obtenido);
  return !!e && !!o && o.includes(e);
}

function claveDe(r: ImagenArn): string {
  return `${r.carpeta_rel ?? r.carpeta}/${sinExt(r.archivo ?? '')}`;
}

const arg = (nombre: string): string | undefined => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
};

const rutaJson = arg('--json');
if (!rutaJson) {
  console.error('Falta --json "<ruta del informe de verificar-impresos.ts>"');
  process.exit(2);
}
const datos = JSON.parse(readFileSync(resolve(rutaJson), 'utf8')) as SalidaArn;

const db = new Database(RUTA_DB);
db.exec('PRAGMA foreign_keys = ON;');
const docPorClave = new Map<string, { id: string; tipo: string }>();
// `--imagenes` no conoce la ruta del corpus: su `carpeta` es una etiqueta del arnés.
// Se permite casar por nombre de archivo SOLO si el nombre es único en la base, para
// que `pag-01` (que existe en los dos formatos) no se adjudique a ciegas.
const docPorNombre = new Map<string, { id: string; tipo: string } | null>();
for (const d of db.query('SELECT id, tipo, archivo FROM documento').all() as { id: string; tipo: string; archivo: string }[]) {
  docPorClave.set(sinExt(d.archivo), { id: d.id, tipo: d.tipo });
  docPorClave.set(d.archivo, { id: d.id, tipo: d.tipo });
  // La clave es el nombre sin extensión: `documento.archivo` dice `.jpg` y el
  // escaneo real es `.png`, y casarlos por cadena exacta perdía la hoja escaneada.
  const nombre = sinExt(d.archivo.split('/').pop()!);
  docPorNombre.set(nombre, docPorNombre.has(nombre) ? null : { id: d.id, tipo: d.tipo });
}
const esperadosDe = db.prepare('SELECT campo_id, valor, match FROM campo_esperado WHERE documento_id = ?');

let inventados = 0;
let cotejados = 0;
let aciertos = 0;
const porCampo = new Map<string, { ok: number; mal: number; vacio: number }>();
const sinDocumento: string[] = [];

for (const r of datos.imagenes) {
  const doc = docPorClave.get(claveDe(r)) ?? docPorNombre.get(sinExt(r.archivo ?? ''));
  if (!doc) {
    sinDocumento.push(claveDe(r));
    continue;
  }
  const esperado = new Map<string, { valor: string | null; match: string }>();
  for (const e of esperadosDe.all(doc.id) as { campo_id: string; valor: string | null; match: string }[]) {
    esperado.set(e.campo_id, { valor: e.valor, match: e.match });
  }
  db.prepare('INSERT INTO corrida (documento_id,molde_id,molde_version,motor,lado,score,requiere_revision,json) VALUES (?,?,?,?,?,?,?,?)').run(
    doc.id, arg('--molde') ?? '?', arg('--version') ?? '?', 'tesseract-fast-psm3', Number(arg('--lado') ?? 1600), null,
    r.veredicto === 'EN_REVISION_HUMANA' ? 1 : 0, rutaJson,
  );
  const corridaId = Number((db.prepare('SELECT last_insert_rowid() id').get() as { id: number }).id);
  const insLectura = db.prepare('INSERT INTO lectura (corrida_id,campo_id,valor,estado,conf,fuente,coincide,inventado) VALUES (?,?,?,?,?,?,?,?)');

  for (const c of r.campos ?? []) {
    const exp = esperado.get(c.id);
    // `firma_*` no trae texto sino tinta (booleano): se serializa para poder
    // registrar la lectura, y nunca se coteja (su `match` es `firma` → null).
    const dijo = typeof c.valor === 'string' ? c.valor.trim() : c.valor === null || c.valor === undefined ? '' : String(c.valor);
    const finos = exp === undefined ? (GRUPO_FINO[c.id] ?? []).map((f) => esperado.get(f)) : [];
    const declarados = finos.filter((e): e is { valor: string | null; match: string } => e !== undefined);
    const declarado = exp !== undefined || declarados.length > 0;
    const esOk = c.estado === 'ok';
    let match: boolean | null = null;
    let inventado = 0;
    if (declarado && esOk) {
      if (exp) {
        match = exp.valor === null ? null : exp.match === 'firma' ? null : coincide(exp.match, exp.valor, dijo);
      } else {
        // Cada valor fino tiene su propio veredicto; basta uno ausente para que el
        // campo agrupado no pueda dar `ok` con autoridad.
        const parcial = declarados.map((e) =>
          e.valor === null ? null : e.match === 'numero' ? numeroDentro(e.valor, dijo) : coincide(e.match, e.valor, dijo),
        );
        match = parcial.includes(false) ? false : parcial.includes(true) ? true : null;
      }
      if (match === false) inventado = 1;
    }
    const bucket = porCampo.get(c.id) ?? { ok: 0, mal: 0, vacio: 0 };
    if (!esOk) bucket.vacio += 1;
    else if (match === false) bucket.mal += 1;
    else bucket.ok += 1;
    porCampo.set(c.id, bucket);
    if (esOk && declarado) {
      cotejados += 1;
      if (match === true) aciertos += 1;
    }
    inventados += inventado;
    insLectura.run(corridaId, c.id, dijo || null, c.estado, c.conf ?? null, (c.banderas ?? []).join('|'), match === null ? null : match ? 1 : 0, inventado);
  }
  console.log(
    `${claveDe(r)} -> ${doc.id} · identificada=${r.identificado ? 'si' : 'NO'} (${r.hits ?? '—'}/${r.minimo ?? '—'}) · ${r.veredicto ?? '—'}`,
  );
}

console.log('\n== deteccion contra la verdad de terreno ==');
console.log(`campos cotejados con valor: ${cotejados} · aciertos: ${aciertos} · precision: ${cotejados ? ((aciertos / cotejados) * 100).toFixed(1) : '—'}%`);
console.log(`REGLA 7 — valores inventados (dijo ok y no esta en la verdad): ${inventados}`);
const tabla = [...porCampo.entries()].sort((a, b) => b[1].vacio + b[1].mal - (a[1].vacio + a[1].mal));
console.log('\ncampo                  ok  mal  vacio');
for (const [id, n] of tabla) {
  console.log(`${id.padEnd(22)} ${String(n.ok).padStart(2)}  ${String(n.mal).padStart(3)}  ${String(n.vacio).padStart(4)}`);
}
if (sinDocumento.length) {
  console.log(`\nsin documento en la base (falta GT): ${sinDocumento.join(', ')}`);
}
console.log(`\ntotales del arnes: ${JSON.stringify(datos.totales ?? {})}`);
process.exit(inventados > 0 ? 1 : 0);
