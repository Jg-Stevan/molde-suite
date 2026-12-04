// La base de la empresa simulada: la VERDAD de terreno contra la que se mide la
// extracción, en vez de mirarla a ojo. `bun:sqlite` (nativo del runtime): el repo
// no admite dependencias nuevas (AGENTS.md:398) y aquí no hay Docker/PHP/MySQL.
//
// Uso:
//   bun scripts/empresa/base.ts --crear          (re)crea la base de DEMO
//   bun scripts/empresa/base.ts --sellar         pone el sello a una base ya de demo
//   bun scripts/empresa/base.ts --info           resume el contenido (SIN escribir)
//   bun scripts/empresa/base.ts --mapa           puente verdad↔molde (H3/H4)
//   bun scripts/empresa/base.ts --info --db <ruta>
//
// La ruta es `scripts/empresa/empresa.db` SALVO que se ponga `EMPRESA_DB=<ruta>` o
// `--db <ruta>`. Existen porque medir contra la base del dueño es tocarle el archivo:
// el shim ALTER-a tablas y `--crear` BORRA filas, y correrlos por defecto sobre
// `empresa.db` era un permiso que nadie pidió (hallazgo H5).
//
// El archivo queda fuera del índice: `.gitignore:38` cubre `*.db`. Los datos de los
// documentos impresos NO se retranscriben: se importan de `gt-campos.mjs`, que es el
// único GT curado del repo (una fuente, no dos versiones de la verdad). Los clientes
// sintéticos llevan nombres visiblemente de prueba (el token «Demo») y documentos con
// prefijo 9100, para que nadie confunda esta semilla con un particular.

import { Database } from 'bun:sqlite';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync } from 'node:fs';
import { GT_CAMPOS } from '../entrega/estructura/src/gt-campos.mjs';
import {
  GRUPO_FINO, MAPA_ID_GT_A_MOLDE, MOLDE_POR_TIPO, controlDeTipo, destinoDeCampo,
  esObligatorio, leerMolde, moldeDeTipo, obligatoriosDelMolde, resumenMapa,
} from './molde.ts';
import { ORIGEN_FOTO_REPETIDA, type Match } from './cotejo.ts';

const AQUI = dirname(fileURLToPath(import.meta.url));
// Ruta alternativa: `--db <ruta>` (para no tener que exportar nada al medir) o `EMPRESA_DB`.
// El flag se lee aquí y no en cada script: así `verificar.ts --db` y `ciclo.ts --db` apuntan
// a lo mismo, y ninguna llamada distraída acaba escribiendo en la base del dueño.
const iDb = process.argv.indexOf('--db');
const alternativa = (iDb >= 0 && process.argv[iDb + 1] ? process.argv[iDb + 1].trim() : '') || process.env.EMPRESA_DB?.trim();
/** Si la ruta viene del todo a mano (`--db`/`EMPRESA_DB`), alguien eligió destino. */
export const DESTINO_EXPLICITO = Boolean(alternativa);
// `isAbsolute` no está en el shim de tipos de Node del repo (`tipos-bun.d.ts`): la
// prueba de ruta absoluta se hace a mano, con las dos formas que admite Windows.
const absoluta = alternativa ? /^([a-z]:[\\/]|[\\/])/i.test(alternativa) : false;
export const RUTA_DB = alternativa ? (absoluta ? alternativa : resolve(AQUI, alternativa)) : join(AQUI, 'empresa.db');

/** Lista de los campos del molde del recibo, SOLO para documentación del script: la
 *  fuente canónica es `moldeDeTipo('recibo_pago')` (H3 — no duplicar la verdad). Ningún
 *  consumidor lee esta constante; si alguien la usa, que use el molde. */
export const CAMPOS_RECIBO = [
  'titulo', 'fecha_emision', 'numero_recibo', 'datos_emisor', 'datos_pagador',
  'importe', 'importe_texto', 'concepto', 'forma_pago', 'fecha_pago',
  'firma_emisor', 'firma_pagador',
] as const;

/** Cómo se compara cada campo esperado contra lo que devuelve el motor.
 *  `contiene` porque el molde agrupa (un solo `datos_emisor` lleva nombre, DNI,
 *  cargo, empresa y CIF): el GT es más fino que el molde a propósito. Exportado porque
 *  `generar.ts` siembra el banco con las MISMAS reglas de cotejo que `--crear`: dos
 *  tablas de `match` serían dos verdades del mismo hecho. */
export const MATCH_POR_CAMPO: Record<string, Match> = {
  titulo: 'exacto',
  importe: 'numero',
  importe_texto: 'contiene',
  numero_recibo: 'contiene',
  fecha_emision: 'fecha',
  fecha_pago: 'fecha',
  datos_emisor: 'contiene',
  datos_pagador: 'contiene',
  concepto: 'contiene',
  forma_pago: 'contiene',
  firma_emisor: 'firma',
  firma_pagador: 'firma',
};

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS empresa (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, cif TEXT, direccion TEXT
);
CREATE TABLE IF NOT EXISTS cliente (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, documento TEXT, empresa TEXT,
  cif TEXT, telefono TEXT, direccion TEXT, ficticio INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS documento (
  id TEXT PRIMARY KEY, tipo TEXT NOT NULL, cliente_id TEXT REFERENCES cliente(id),
  archivo TEXT, variante TEXT, origen TEXT NOT NULL, pagina INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS campo_esperado (
  documento_id TEXT NOT NULL REFERENCES documento(id) ON DELETE CASCADE,
  campo_id TEXT NOT NULL, valor TEXT, obligatorio INTEGER NOT NULL DEFAULT 0,
  match TEXT NOT NULL DEFAULT 'exacto', PRIMARY KEY (documento_id, campo_id)
);
CREATE TABLE IF NOT EXISTS corrida (
  id INTEGER PRIMARY KEY AUTOINCREMENT, documento_id TEXT REFERENCES documento(id),
  molde_id TEXT, molde_version TEXT, motor TEXT, lado INTEGER,
  score REAL, requiere_revision INTEGER, json TEXT, hecha_en TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS lectura (
  corrida_id INTEGER NOT NULL REFERENCES corrida(id) ON DELETE CASCADE,
  campo_id TEXT NOT NULL, valor TEXT, estado TEXT, conf REAL, fuente TEXT,
  coincide INTEGER, inventado INTEGER
);
CREATE TABLE IF NOT EXISTS ticket (
  id TEXT PRIMARY KEY, glpi_id INTEGER, documento_id TEXT REFERENCES documento(id),
  cliente_id TEXT REFERENCES cliente(id), title TEXT, content TEXT,
  status TEXT, priority TEXT, tipo_documento TEXT, creado_en TEXT DEFAULT (datetime('now'))
);
`;

/** Semilla sintética: 5 clientes y sus recibos, con la verdad declarada ANTES de
 *  que el OCR opine. Generar el papel desde estos datos es lo que hace la
 *  verificación automática (no hay que adivinar qué decía la hoja).
 *  Exportado desde #40 porque `generar.ts` y sus tests tienen que atar las hojas del
 *  banco a ESTOS ids: si cada uno mantiene su lista de clientes, el vínculo deja de ser
 *  comprobable. Son datos inventados con el token « Demo » obligatorio (`sellar` lo exige). */
export const CLIENTES: {
  id: string; nombre: string; documento: string; empresa: string; cif: string;
  telefono: string; direccion: string;
}[] = [
  ['A1', 'Ana Demo Fuentes', 'CC 9100000001', 'Comercial Aurora S.L.', 'B-99000001', '310 999 0001', 'Calle Falsa 123'],
  ['A2', 'Luis Demo Márquez', 'CC 9100000002', 'Distribuciones Norte S.A.', 'A-99000002', '310 999 0002', 'Avenida Prueba 456'],
  ['A3', 'Rosa Demo Ibarra', 'CC 9100000003', 'Transportes Sur Ltda.', 'B-99000003', '310 999 0003', 'Camino Demo 7'],
  ['A4', 'Iván Demo Castro', 'CC 9100000004', 'Almacenes Verdes S.L.', 'B-99000004', '310 999 0004', 'Plaza Sintética 8'],
  ['A5', 'Nora Demo Peña', 'CC 9100000005', 'Servicios Azules S.A.', 'A-99000005', '310 999 0005', 'Calle Modelo 9'],
].map(([id, nombre, documento, empresa, cif, telefono, direccion]) => ({
  id, nombre, documento, empresa, cif, telefono, direccion,
}));

const NUMEROS_RECIBO = ['REC-DEMO-0001', 'REC-DEMO-0002', 'REC-DEMO-0003', 'REC-DEMO-0004', 'REC-DEMO-0005'];
const IMPORTES = ['1.250,00 €', '3.480,75 €', '990,40 €', '12.000,00 €', '475,60 €'];
const LETRAS = [
  'mil doscientos cincuenta euros',
  'tres mil cuatrocientos ochenta euros con setenta y cinco céntimos',
  'novecientos noventa euros con cuarenta céntimos',
  'doce mil euros',
  'cuatrocientos setenta y cinco euros con sesenta céntimos',
];

/** Tabla SELLO: la única prueba de que esta base es la DEMO que sembró `--crear`.
 *  No está en `ESQUEMA` a propósito: si estuviera, cualquier `abrir()` (por ejemplo un
 *  `--info`) la crearía en una base ajena y el sello se volvería meaningless. La escribe
 *  SOLO `crear()`. Quien levanta `scripts/gestor/ciclo.ts` la lee antes de sembrar nada
 *  (H5): sobre una base sin sello, el ciclo se niega y no toca el archivo. */
const SELLO = `CREATE TABLE sello_demo (
  origen TEXT PRIMARY KEY, nota TEXT, creado_en TEXT DEFAULT (datetime('now'))
);`;

export function esBaseDemo(db: Database): boolean {
  const tabla = db
    .prepare("SELECT 1 t FROM sqlite_master WHERE type='table' AND name='sello_demo'")
    .get();
  if (!tabla) return false;
  return !!db.prepare("SELECT 1 t FROM sello_demo WHERE origen = 'demo'").get();
}

export function abrir(opts: { soloLectura?: boolean } = {}): Database {
  if (opts.soloLectura) {
    if (!existsSync(RUTA_DB)) throw new Error(`no existe la base ${RUTA_DB} (crea una de demo con \`bun scripts/empresa/base.ts --crear\`)`);
    const solo = new Database(RUTA_DB, { readonly: true });
    solo.exec('PRAGMA foreign_keys = ON;');
    return solo;
  }
  mkdirSync(dirname(RUTA_DB), { recursive: true });
  const db = new Database(RUTA_DB);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(ESQUEMA);
  return db;
}

export function crear(): Database {
  const db = abrir();
  for (const t of ['lectura', 'corrida', 'ticket', 'campo_esperado', 'documento', 'cliente', 'empresa']) {
    db.exec(`DELETE FROM ${t};`);
    db.exec(`DELETE FROM sqlite_sequence WHERE name='${t}';`);
  }
  db.prepare('INSERT INTO empresa VALUES (?,?,?,?)').run(
    'E1', 'Grupo Demo Corporativo S.A.', 'A-99000000', 'Polígono Prueba, nave 0',
  );
  const insCli = db.prepare('INSERT INTO cliente VALUES (?,?,?,?,?,?,?,1)');
  for (const c of CLIENTES) {
    insCli.run(c.id, c.nombre, c.documento, c.empresa, c.cif, c.telefono, c.direccion);
  }

  const insDoc = db.prepare(
    'INSERT INTO documento (id,tipo,cliente_id,archivo,variante,origen) VALUES (?,?,?,?,?,?)',
  );
  const insCampo = db.prepare('INSERT INTO campo_esperado VALUES (?,?,?,?,?)');
  // H3 — la obligatoriedad sale del MOLDE (`campos[].obligatorio`), no de una lista a
  // mano. Para el recibo el conjunto derivado es idéntico al que estaba escrito (11 de
  // 12: solo `importe_texto` es opcional), así que los sintéticos no mueven números; lo
  // que sí cambia son las filas del GT real, que entraban todas con `obligatorio = 1`.
  const obligRecibo = obligatoriosDelMolde('recibo_pago');

  // -- los sintéticos: la verdad la conocemos porque nosotros la escribimos --
  CLIENTES.forEach((c, i) => {
    const id = `DEMO-${c.id}`;
    insDoc.run(id, 'recibo_pago', c.id, `demo-${c.id.toLowerCase()}.png`, `variante ${i + 1}`, 'sintetico');
    const emisor = 'Ana Demo Fuentes (CC 9100000001), Administradora, Comercial Aurora S.L., CIF B-99000001';
    const filas: [string, string | null][] = [
      ['titulo', 'RECIBO DE PAGO'],
      ['fecha_emision', `0${i + 1} de marzo de 2026`],
      ['numero_recibo', NUMEROS_RECIBO[i]],
      ['datos_emisor', emisor],
      ['datos_pagador', `${c.nombre} (${c.documento}), Representante, ${c.empresa}, CIF ${c.cif}`],
      ['importe', IMPORTES[i]],
      ['importe_texto', LETRAS[i]],
      ['concepto', `Pago de la factura FAC-DEMO-000${i + 1}, por suministro de material.`],
      ['forma_pago', 'Transferencia bancaria'],
      ['fecha_pago', `2026-03-1${i}`],
      ['firma_emisor', null],
      ['firma_pagador', null],
    ];
    for (const [campo, valor] of filas) {
      insCampo.run(id, campo, valor, obligRecibo.has(campo) ? 1 : 0, MATCH_POR_CAMPO[campo] ?? 'exacto');
    }
  });

  // -- los reales: el GT curado del repo, sin retranscribir nada --
  const DOC_REAL: Record<string, [string, string, string]> = {
    '01-RECIBO-DE-PAGO/escaneado/pag-01': ['recibo_pago', 'GT-REC-ESC', 'banco-escaneado'],
    '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-01': ['recibo_pago', 'GT-REC-REAL-01', 'foto-real'],
    '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-02': ['recibo_pago', 'GT-REC-REAL-02', 'foto-real'],
    '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-03': ['recibo_pago', 'GT-REC-REAL-03', 'foto-real'],
    '02-RECIBO-DE-ENTREGA/escaneado/pag-01': ['comprobante_entrega', 'GT-COMP-ESC', 'banco-escaneado'],
    '02-RECIBO-DE-ENTREGA/real/comprobante-a-impreso-firmas-vacias-01': ['comprobante_entrega', 'GT-COMP-REAL-01', 'foto-real'],
  };
  // A-02 y A-03 son el MISMO papel fotografiado dos veces más (medido 2026-12-04 con el
  // arnés sobre el corpus: `numero_recibo` REC-2026-0157, `fecha_emision` 02/02/2026 y
  // `fecha_pago` 05/02/2026 idénticos en las tres hojas). El GT curado solo tiene la fila
  // de a-01, y sin alias el cotejo devolvía «sin documento» para las otras dos: la verdad
  // compartida no inventa dato, declara que las tres fotos tienen el mismo papel delante.
  const GT_ALIAS: Record<string, string[]> = {
    '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-01': [
      '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-02',
      '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-03',
    ],
  };
  for (const [clave, esperado] of Object.entries(GT_CAMPOS as Record<string, Record<string, string | null>>)) {
    for (const hoja of [clave, ...(GT_ALIAS[clave] ?? [])]) {
      const meta = DOC_REAL[hoja];
      if (!meta) continue;
      const [tipo, id, origen] = meta;
      // La fila del ALIAS entra con origen propio (`ORIGEN_FOTO_REPETIDA`), no con el de
      // `DOC_REAL`: medido 2026-12-04, ponerle `'foto-real'` la dejaba idéntica a la hoja
      // original y el cotejo no podía distinguir *papel nuevo* de *otra foto del mismo
      // papel*, así que contaba 4 hechos tres veces. La columna `documento.origen` ya
      // existe desde el esquema original (verificado con `pragma_table_info` sobre una
      // copia de la base viva): no hace falta migración, solo sembrar de nuevo.
      insDoc.run(id, tipo, null, `${hoja}.jpg`, esperado.variante ?? null, origenDeFilaGT(hoja, clave, origen));
      for (const [campo, valor] of Object.entries(esperado)) {
        if (campo === 'variante') continue;
        // H3 otra vez: antes esta fila entraba con `obligatorio = 1` fijo, que es una
        // afirmación sobre el papel que el molde no respalda (medido: `telefono`, `piso`,
        // `dpto` y `descripcion` son OPCIONALES en el molde del comprobante, y `iban` no
        // lo declara el molde del recibo → no es exigible, es un extra de la verdad).
        insCampo.run(id, campo, valor, esObligatorio(campo, tipo) ? 1 : 0, tipo === 'recibo_pago' ? (MATCH_POR_CAMPO[campo] ?? 'contiene') : (campo === 'fecha_entrega' ? 'fecha' : 'contiene'));
      }
    }
  }

  // Sello de demo: se escribe al FINAL, cuando la base ya es la nuestra. Es lo único
  // que autoriza a `scripts/gestor/ciclo.ts` a sembrar lecturas fabricadas aquí dentro.
  db.exec(SELLO);
  db.prepare('INSERT OR REPLACE INTO sello_demo (origen,nota) VALUES (?,?)').run(
    'demo', 'base sembrada por scripts/empresa/base.ts --crear (clientes A1..A5, documentos 9100)',
  );
  return db;
}

/** Qué `origen` le toca a una fila del GT real. La hoja declarada en `GT_CAMPOS` lleva el
 *  suyo (el que dice `DOC_REAL`); las que entran por `GT_ALIAS` NO son un papel nuevo: son
 *  otra foto del mismo, y se marcan con `ORIGEN_FOTO_REPETIDA` para que `verificar.ts`
 *  pueda deduplicar los hechos por papel en vez de contar fotos. Fijado en
 *  `scripts/empresa/cotejo.test.ts`: si esto vuelve a devolver el origen de `DOC_REAL` para
 *  un alias, el denominador publicable se infla en silencio (otra foto sumó tres veces). */
export function origenDeFilaGT(hoja: string, clave: string, origenDocReal: string): string {
  return hoja === clave ? origenDocReal : ORIGEN_FOTO_REPETIDA;
}

/** #60 — `scripts/empresa/generar.ts` se niega a escribir donde no hay sello, y esta base
 *  se sembró ANTES de que `sello_demo` existiera: contenido de demo, papeleta de demo.
 *  `--sellar` no siembra ni borra nada; comprueba la HUELLA (empresa E1, clientes con el
 *  token «Demo», documentos reconocibles de esta semilla) y solo entonces escribe el sello.
 *  Si la huella no cuadra se niega: un sello regalado sería peor que ninguno, porque es lo
 *  que autoriza a `ciclo.ts` y a `generar.ts` a escribir dentro. */
export function sellar(db: Database): string[] {
  const fallos: string[] = [];
  const empresa = db.prepare("SELECT nombre FROM empresa WHERE id = 'E1'").get() as { nombre: string } | null;
  if (empresa?.nombre !== 'Grupo Demo Corporativo S.A.') {
    fallos.push(`empresa E1 no es la de demo (${JSON.stringify(empresa?.nombre ?? null)})`);
  }
  const ajenos = (db
    .prepare("SELECT COUNT(*) n FROM cliente WHERE ficticio = 0 OR nombre NOT LIKE '% Demo %'")
    .get() as { n: number }).n;
  if (ajenos) fallos.push(`${ajenos} clientes sin el token «Demo» o marcados como reales`);
  const sueltos = (db
    .prepare("SELECT COUNT(*) n FROM documento WHERE id NOT LIKE 'DEMO-%' AND id NOT LIKE 'GT-%' AND id NOT LIKE 'GEN-%'")
    .get() as { n: number }).n;
  if (sueltos) fallos.push(`${sueltos} documentos que no salen de esta semilla (DEMO-*/GT-*/GEN-*)`);
  if (fallos.length) return fallos;
  db.exec(SELLO);
  db.prepare('INSERT OR REPLACE INTO sello_demo (origen,nota) VALUES (?,?)').run(
    'demo', 'sello añadido con `base.ts --sellar` sobre la base ya sembrada (huella verificada: E1, clientes Demo, documentos DEMO/GT/GEN)',
  );
  return [];
}

function info(db: Database): void {
  const uno = (sql: string): unknown => db.prepare(sql).get();
  console.log(`empresa: ${JSON.stringify(uno('SELECT nombre FROM empresa'))}`);
  console.log(`clientes: ${JSON.stringify(uno('SELECT COUNT(*) n FROM cliente'))}`);
  console.log(`documentos: ${JSON.stringify(uno('SELECT origen, COUNT(*) n FROM documento GROUP BY origen'))}`);
  console.log(`campos esperados: ${JSON.stringify(uno('SELECT COUNT(*) n FROM campo_esperado'))}`);
  // Las DOS filas del GROUP BY: con `uno()` solo salía la última y el número se leía mal.
  const oblig = db.prepare('SELECT obligatorio, COUNT(*) n FROM campo_esperado GROUP BY obligatorio ORDER BY obligatorio DESC').all() as { obligatorio: number; n: number }[];
  console.log(`  obligatorio en la verdad: ${oblig.map((r) => `${r.obligatorio ? 'sí' : 'no'} ${r.n}`).join(' · ')}`);
  for (const tipo of Object.keys(MOLDE_POR_TIPO)) {
    console.log(`  ${tipo}: el molde declara ${obligatoriosDelMolde(tipo).size} campos obligatorios de ${moldeDeTipo(tipo)!.campos.length}`);
  }
  console.log(`corridas: ${JSON.stringify(uno('SELECT COUNT(*) n FROM corrida'))}`);
  console.log(`  corridas por (molde, versión, motor): ${JSON.stringify(db.prepare('SELECT molde_id, molde_version, motor, COUNT(*) n FROM corrida GROUP BY 1,2,3 ORDER BY 4 DESC').all())}`);
  console.log(`tickets: ${JSON.stringify(uno('SELECT COUNT(*) n FROM ticket'))}`);
  console.log(`base de DEMO (sello): ${esBaseDemo(db) ? 'sí' : 'NO (nadie debe sembrar aquí)'}`);
}

/** H3 + H4: qué casa con el molde, qué no, y qué exige el molde sin tener fila en la
 *  verdad. Se imprime para que el número esté en el informe y no en la cabeza de nadie. */
function mapa(db: Database): void {
  for (const tipo of Object.keys(MOLDE_POR_TIPO)) {
    const control = controlDeTipo(tipo);
    const m = moldeDeTipo(tipo)!;
    const ids = (db.prepare('SELECT DISTINCT campo_id FROM campo_esperado WHERE documento_id IN (SELECT id FROM documento WHERE tipo = ?) ORDER BY campo_id')
      .all(tipo) as { campo_id: string }[]).map((r) => r.campo_id);
    // Sin filas de verdad no hay cotejo que resumir: decir «0 huérfanos» sobre las actas
    // sería un denominador inventado. Se informa el porqué y se pasa.
    if (!ids.length) {
      console.log(`\n== ${tipo} · control ${control.moldeId} v${control.version} (${m.campos.length} campos) == sin documentos de este tipo en la verdad: no se coteja`);
      continue;
    }
    const r = resumenMapa(ids, tipo);
    console.log(`\n== ${tipo} · control ${control.moldeId} v${control.version} (${m.campos.length} campos declarados) ==`);
    console.log(`  ids de la verdad: ${r.total} → directo ${r.porVia.directo} · renombrado ${r.porVia.renombrado} · dentro de grupo ${r.porVia.grupo} · HUÉRFANOS ${r.porVia.huerfano}`);
    for (const h of r.huerfanos) console.log(`    huérfano: ${h.campo} — ${h.motivo}`);
    // Lo inverso: el molde pide, la verdad no tiene con qué comprobarlo.
    const oblig = [...obligatoriosDelMolde(tipo)];
    const cubiertos = new Set<string>();
    for (const id of ids) {
      const d = destinoDeCampo(id, tipo);
      if (d.via !== 'huerfano') cubiertos.add(d.campo);
    }
    const huecos = oblig.filter((c) => !cubiertos.has(c));
    console.log(`  obligatorio en el molde SIN fila en la verdad: ${huecos.length}${huecos.length ? ' → ' + huecos.join(', ') : ''}`);
    console.log(`  (esos campos no pueden dar ACIERTO ni INVENTADO: quedan como «ok sin verdad» en scripts/empresa/verificar.ts)`);
  }
  const grupos = Object.entries(GRUPO_FINO).map(([g, f]) => `${g}←${f.length}`).join(' ');
  console.log(`\ncampos agrupados cotejados por valores finos: ${grupos}`);
  console.log(`renombres declarados: ${Object.entries(MAPA_ID_GT_A_MOLDE).map(([k, v]) => `${k}→${v}`).join(' ')}`);
  console.log(`molde del comprobante usado como control: ${MOLDE_POR_TIPO.comprobante_entrega.archivo} — ${MOLDE_POR_TIPO.comprobante_entrega.porQue}`);
}

if (import.meta.main) {
  // `--info`/`--mapa` NO abren en escritura: leer la base del dueño no debe crear
  // tablas ni columnas (era un efecto lateral del `abrir()` sin opciones).
  const crearPrimero = process.argv.includes('--crear');
  const sellarPrimero = process.argv.includes('--sellar');
  const db = crearPrimero || sellarPrimero ? abrir() : abrir({ soloLectura: existsSync(RUTA_DB) });
  if (crearPrimero) {
    const nuevo = crear();
    info(nuevo);
    mapa(nuevo);
    console.log(`DB escrita en ${RUTA_DB}`);
  } else if (sellarPrimero) {
    const fallos = sellar(db);
    for (const f of fallos) console.log(`no se sella: ${f}`);
    if (fallos.length) process.exitCode = 2;
    info(db);
    console.log(`DB en ${RUTA_DB}${fallos.length ? '' : ' · sello de demo escrito'}`);
  } else {
    info(db);
    if (process.argv.includes('--mapa')) mapa(db);
  }
}
