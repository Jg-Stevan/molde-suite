// La base de la empresa simulada: la VERDAD de terreno contra la que se mide la
// extracción, en vez de mirarla a ojo. `bun:sqlite` (nativo del runtime): el repo
// no admite dependencias nuevas (AGENTS.md:398) y aquí no hay Docker/PHP/MySQL.
//
// Uso:
//   bun scripts/empresa/base.ts --crear          (re)crea scripts/empresa/empresa.db
//   bun scripts/empresa/base.ts --info           resume el contenido
//
// El archivo queda fuera del índice: `.gitignore:38` cubre `*.db`. Los datos de los
// documentos impresos NO se retranscriben: se importan de `gt-campos.mjs`, que es el
// único GT curado del repo (una fuente, no dos versiones de la verdad). Los clientes
// sintéticos llevan nombres visiblemente de prueba (el token «Demo») y documentos con
// prefijo 9100, para que nadie confunda esta semilla con un particular.

import { Database } from 'bun:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { GT_CAMPOS } from '../entrega/estructura/src/gt-campos.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const RUTA_DB = join(AQUI, 'empresa.db');

/** Los 12 campos que declara el molde vivo del recibo (`recibo_pago.molde.json`). */
export const CAMPOS_RECIBO = [
  'titulo', 'fecha_emision', 'numero_recibo', 'datos_emisor', 'datos_pagador',
  'importe', 'importe_texto', 'concepto', 'forma_pago', 'fecha_pago',
  'firma_emisor', 'firma_pagador',
] as const;

/** Cómo se compara cada campo esperado contra lo que devuelve el motor.
 *  `contiene` porque el molde agrupa (un solo `datos_emisor` lleva nombre, DNI,
 *  cargo, empresa y CIF): el GT es más fino que el molde a propósito. */
type Match = 'exacto' | 'contiene' | 'numero' | 'fecha' | 'firma';
const MATCH_POR_CAMPO: Record<string, Match> = {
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
 *  verificación automática (no hay que adivinar qué decía la hoja). */
const CLIENTES: {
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

export function abrir(): Database {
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
  const oblig = new Set(['titulo', 'fecha_emision', 'numero_recibo', 'datos_emisor', 'datos_pagador', 'importe', 'concepto', 'forma_pago', 'fecha_pago', 'firma_emisor', 'firma_pagador']);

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
      insCampo.run(id, campo, valor, oblig.has(campo) ? 1 : 0, MATCH_POR_CAMPO[campo] ?? 'exacto');
    }
  });

  // -- los reales: el GT curado del repo, sin retranscribir nada --
  const DOC_REAL: Record<string, [string, string, string]> = {
    '01-RECIBO-DE-PAGO/escaneado/pag-01': ['recibo_pago', 'GT-REC-ESC', 'banco-escaneado'],
    '01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-01': ['recibo_pago', 'GT-REC-REAL-01', 'foto-real'],
    '02-RECIBO-DE-ENTREGA/escaneado/pag-01': ['comprobante_entrega', 'GT-COMP-ESC', 'banco-escaneado'],
    '02-RECIBO-DE-ENTREGA/real/comprobante-a-impreso-firmas-vacias-01': ['comprobante_entrega', 'GT-COMP-REAL-01', 'foto-real'],
  };
  for (const [clave, esperado] of Object.entries(GT_CAMPOS as Record<string, Record<string, string | null>>)) {
    const meta = DOC_REAL[clave];
    if (!meta) continue;
    const [tipo, id, origen] = meta;
    insDoc.run(id, tipo, null, `${clave}.jpg`, esperado.variante ?? null, origen);
    for (const [campo, valor] of Object.entries(esperado)) {
      if (campo === 'variante') continue;
      insCampo.run(id, campo, valor, 1, tipo === 'recibo_pago' ? (MATCH_POR_CAMPO[campo] ?? 'contiene') : (campo === 'fecha_entrega' ? 'fecha' : 'contiene'));
    }
  }
  return db;
}

function info(db: Database): void {
  const uno = (sql: string): unknown => db.prepare(sql).get();
  console.log(`empresa: ${JSON.stringify(uno('SELECT nombre FROM empresa'))}`);
  console.log(`clientes: ${JSON.stringify(uno('SELECT COUNT(*) n FROM cliente'))}`);
  console.log(`documentos: ${JSON.stringify(uno('SELECT origen, COUNT(*) n FROM documento GROUP BY origen'))}`);
  console.log(`campos esperados: ${JSON.stringify(uno('SELECT COUNT(*) n FROM campo_esperado'))}`);
  console.log(`corridas: ${JSON.stringify(uno('SELECT COUNT(*) n FROM corrida'))}`);
  console.log(`tickets: ${JSON.stringify(uno('SELECT COUNT(*) n FROM ticket'))}`);
}

if (import.meta.main) {
  const db = abrir();
  if (process.argv.includes('--crear')) {
    const nuevo = crear();
    info(nuevo);
    console.log(`DB escrita en ${RUTA_DB}`);
  } else {
    info(db);
  }
}
