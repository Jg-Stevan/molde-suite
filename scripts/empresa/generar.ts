// Banco de papel GENERADO desde las plantillas del banco (tarea #60).
//
//   bun scripts/empresa/generar.ts                          2 tipos × 6 variantes × 4 hojas
//   bun scripts/empresa/generar.ts --n 2 --variantes A,C    lote pequeño
//   bun scripts/empresa/generar.ts --sin-png                solo HTML + base (Chrome no entra)
//   bun scripts/empresa/generar.ts --tipos comprobante --firmas vacias --semilla lote2
//   bun scripts/empresa/generar.ts --db <ruta>              sembrar en otra base
//   bun scripts/empresa/generar.ts --variantes A,F --n 5 --cliente auto
//        una hoja por cliente de la tabla `cliente`: el MISMO formulario impreso, datos
//        distintos, y el nombre/cédula del cliente salen DENTRO del papel (no solo la FK),
//        para que un molde pueda leerlos y el vínculo sea comprobable (tarea #40)
//   bun scripts/empresa/generar.ts --podar B,C,D,E --variantes A,F --n 5
//        además quita de la base las filas de esas letras sin generarles hoja (solo toca
//        filas: los PNG los decide el dueño del banco, `barrer` no recibe la poda)
//
// Qué se hace con la plantilla del banco y qué NO: se leen sus huecos (`plantilla.ts`),
// se rellenan con datos ficticios (`ficcion.ts`) y se rasteriza con Chrome headless. El
// CSS, la caja, los márgenes y los RÓTULOS siguen siendo los del papel del banco — no se
// reescribe el documento, se diligencia. Lo único que se toca fuera de los huecos es el
// envoltorio del raster (`.aviso` y el fondo gris de mesa se ocultan, y se quita el
// comentario `saved from url` con la ruta local del dueño); todo queda anotado en el
// manifiesto.
//
// Dónde cae: `BANCO-IMAGENES/03-GENERADOS/**`, FUERA del repo (regla V6: ningún raster
// versionado). Cada hoja deja cuatro cosas:
//   .html   la plantilla diligenciada
//   .png    la hoja rasterizada (1632×2112: carta a 96dpi × escala 2)
//   fila `documento` + `campo_esperado` con los ids del GT curado (verdad de terreno)
//   fila del `MANIFIESTO.json` (semilla, huecos, manuscrito, digest)
//
// La semilla lo es todo: la misma `--semilla` reproduce el mismo papel byte a byte, así
// que el PNG, el manifiesto y las filas `campo_esperado` hablan siempre de la misma hoja.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Database } from 'bun:sqlite';

import { MATCH_POR_CAMPO, RUTA_DB, abrir, esBaseDemo } from './base.ts';
import { esObligatorio } from './molde.ts';
import {
  comprobanteFicticio, reciboFicticio, rngDe, trazoDeFirma,
  type ComprobanteFicticio, type ReciboFicticio,
} from './ficcion.ts';
import {
  ESTILO_POR_VARIANTE, FIRMA_POR_VARIANTE, GEMELO_POR_VARIANTE, VARIANTES,
  firmasDe, manuscritoDe, rellenar, rotuloVariante, semillaDeContenido, slotsDeHoja,
  sobrevivientesDePlantilla, valoresDelComprobante, valoresDelRecibo,
  type Slot, type Tipo, type Variante,
} from './plantilla.ts';

const RAIZ = resolve(import.meta.dir, '../..');
/** El banco vive JUNTO al repo (no dentro): es dato de documento, no código (V6). */
const BANCO = resolve(bandera('banco') ?? process.env.BANCO_IMAGENES ?? join(RAIZ, '..', 'BANCO-IMAGENES'));
const SALIDA = join(BANCO, '03-GENERADOS');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Perfil de Chrome aparte: compartir el perfil del dueño cuelga el modo headless.
const PERFIL = join(process.env.TEMP ?? 'C:/Users/JG/AppData/Local/Temp', 'qoder-banco-perfil');

/** Las dos plantillas canónicas del banco (directiva §9c: el `.html` ES el activo). */
const PLANTILLA: Record<Tipo, string> = {
  recibo_pago: join(BANCO, '01-RECIBO-DE-PAGO/escaneado/entrega de dinero/Editor pagina.html'),
  comprobante_entrega: join(BANCO, '02-RECIBO-DE-ENTREGA/escaneado/comprobante entrega/Comprobante de entrega molde.html'),
};
const ID_DOC: Record<Tipo, string> = { recibo_pago: 'REC', comprobante_entrega: 'CMP' };
/** Los ids de hueco que REALMENTE tiene el `.html` del banco, o `null` si el corpus no está en esta
 *  máquina (vive fuera del repo, §9). Exportado para el test de la ronda #39: mientras la verdad se
 *  contraste solo contra `valoresDel*`, borrar un hueco del `.html` deja sembrando verdad sin papel y
 *  todo verde — `rellenar` itera los slots y un id que no está en el papel se ignora en silencio.
 *  Se devuelven IDS, nunca valores ni el texto de la plantilla (V6). */
export function huecosDePlantilla(tipo: Tipo): string[] | null {
  const ruta = PLANTILLA[tipo];
  if (!existsSync(ruta)) return null;
  return [...new Set(slotsDeHoja(tipo, readFileSync(ruta, 'utf8')).map((s) => s.id))];
}
/** Formas cortas de `--tipos` (`recibo`, `comprobante`) además del id canónico. */
const ALIAS_TIPO: Record<string, Tipo> = {
  recibo: 'recibo_pago', recibo_pago: 'recibo_pago',
  comprobante: 'comprobante_entrega', comprobante_entrega: 'comprobante_entrega',
};

// Carta 8,5×11in a 96dpi = 816×1056 css; con escala 2 el PNG sale 1632×2112. El arnés de
// medición reduce al lado mayor a 1600 y NUNCA inventa píxeles, así que hay que renderizar
// grande (mismo criterio que `papel.ts`, que bajaba a 760×1080 porque su hoja era sintética).
const ANCHO = 816;
const ALTO = 1056;
const ESCALA = 2;
const LADO_MINIMO = 700;

/** Fuentes manuscritas INSTALADAS en la máquina (nada de descargar): se sortea por
 *  semilla para que el banco no tenga 24 hojas con la misma letra. */
const FUENTES = ['Ink Free', 'Segoe Script', 'Lucida Handwriting', 'French Script MT', 'Script MT Bold'];

const ORIGEN_BANCO = 'generado-banco';

function bandera(nombre: string): string | null {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? (process.argv[i + 1] ?? '').trim() : null;
}

const tiene = (nombre: string): boolean => process.argv.includes(`--${nombre}`);

function listar<T extends string>(valor: string | null, todos: readonly T[], nombres: Record<string, string>): T[] {
  if (!valor) return [...todos];
  const out: T[] = [];
  for (const crudo of valor.split(',')) {
    const k = crudo.trim().toLowerCase();
    if (!k) continue;
    const encontrado = todos.find((t) => t.toLowerCase() === k) ?? (nombres[k] as T | undefined);
    if (!encontrado) throw new Error(`--valores: «${crudo}» no existe (opciones: ${todos.join(', ')})`);
    if (!out.includes(encontrado)) out.push(encontrado);
  }
  if (!out.length) throw new Error('lista vacía en el flag');
  return out;
}

// ── raster ──────────────────────────────────────────────────────────────────────
/** Dimensiones del PNG leídas del IHDR (sin librería nueva). */
function pxPng(ruta: string): { w: number; h: number } | null {
  const b = readFileSync(ruta);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function rasterizar(html: string, png: string): { ok: boolean; salida: string } {
  const r = spawnSync(
    CHROME,
    [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--no-crash-upload',
      `--user-data-dir=${PERFIL}`,
      `--force-device-scale-factor=${ESCALA}`, `--window-size=${ANCHO},${ALTO}`,
      '--virtual-time-budget=2500',
      `--screenshot=${png}`, `file:///${html.replace(/\\/g, '/')}`,
    ],
    { encoding: 'utf8', timeout: 90_000 },
  );
  const texto = [r.status === null ? 'sin codigo de salida' : `exit ${r.status}`, r.stdout, r.stderr, r.error?.message]
    .filter(Boolean)
    .join('\n');
  return { ok: r.status === 0 && existsSync(png), salida: texto.trim() };
}

/** Lo que se cambia FUERA de los huecos, y solo para el raster: la barra de aviso sobre
 *  fondo gris y el comentario que guarda la ruta local del dueño. El papel en sí no se toca. */
function envoltorio(doc: string): string {
  let out = doc.replace(/<!--\s*saved from url[\s\S]*?-->\s*/gi, '');
  const extra = `<style>/* 03-GENERADOS: el raster es SOLO la hoja */
.aviso{display:none!important}
html,body{background:#fff!important}
.hoja{margin:0!important;box-shadow:none!important}
</style>`;
  return out.includes('</head>') ? out.replace('</head>', `${extra}\n</head>`) : `${out}\n${extra}`;
}

// ── verdad de terreno (ids del GT curado, no ids de hueco) ──────────────────────
/** El hueco se llama `emisor_documento`; la verdad, `emisor_dni` (como `gt-campos.mjs`).
 *  Son nombres distintos a propósito y `molde.ts` es el puente: si aquí se pusieran los
 *  ids del hueco, el cotejo del banco no diría nada del cotejo del papel real. */
export function verdadDe(x: ReciboFicticio | ComprobanteFicticio): Record<string, string | null> {
  if (x.tipo === 'recibo_pago') {
    const parte = (p: ReciboFicticio['emisor'], k: 'emisor' | 'pagador'): Record<string, string> => ({
      [`${k}_nombre`]: p.nombre,
      [`${k}_dni`]: p.documento,
      [`${k}_cargo`]: p.cargo,
      [`${k}_empresa`]: p.empresa,
      [`${k}_cif`]: p.cif,
    });
    return {
      titulo: x.titulo,
      numero_recibo: x.numero_recibo,
      fecha_emision: x.fecha.largo,
      ...parte(x.emisor, 'emisor'),
      ...parte(x.pagador, 'pagador'),
      importe: x.importe.texto,
      importe_letras: x.importe.letras,
      concepto: x.concepto,
      forma_pago: x.forma_pago,
      fecha_pago: x.fecha_pago.corta,
      // `iban`: NO se siembra. La plantilla del banco no tiene hueco de IBAN, y una fila
      // de verdad sin papel detrás exigiría un dato que ninguna hoja puede dar.
      // La firma no es un valor: `match: 'firma'` nunca afirma (ver `cotejo.ts`), y la
      // presencia de tinta se mide en el estado de la lectura, no en la verdad.
      firma_emisor: null,
      firma_pagador: null,
    };
  }
  return {
    titulo: x.titulo,
    nombre_comprador: x.comprador.nombre,
    documento_comprador: `${x.docEtiqueta} ${x.comprador.documento}`,
    telefono: x.comprador.telefono,
    calle: x.direccion.calle,
    nro: x.direccion.nro,
    piso: x.direccion.piso,
    dpto: x.direccion.dpto,
    articulo: x.articulo,
    numero_operacion: x.numero_operacion,
    descripcion: x.descripcion,
    fecha_entrega: x.fecha_entrega.largo,
    firma_comprador: null,
  };
}

const matchDe = (tipo: Tipo, campo: string): string =>
  MATCH_POR_CAMPO[campo] ?? (tipo === 'recibo_pago' ? 'contiene' : campo === 'fecha_entrega' ? 'fecha' : 'contiene');

// ── cliente de la base (tarea #40) ────────────────────────────────────────────────
export type FilaCliente = {
  id: string; nombre: string; documento: string | null;
  empresa: string | null; cif: string | null; telefono: string | null;
};

/** `cliente.documento` llega rotulado («CC 9100000001»). El recibo lleva el rótulo PREIMPRESO
 *  antes del hueco («con DNI …»), así que ahí va solo el número; el comprobante compone
 *  etiqueta + número dentro del hueco (`valoresDelComprobante`). No se re-agrupa con puntos:
 *  lo impreso tiene que ser exactamente lo que dice la fila, si no la verdad se escribe a
 *  medida de lo que se quiere leer (regla 7 al revés). */
export function documentoDelCliente(v: string | null): { etiqueta: string | null; numero: string } {
  const t = (v ?? '').trim();
  const m = /^([A-Za-z.]{1,5})[ ./:_-]*(.+)$/.exec(t);
  return m ? { etiqueta: m[1], numero: m[2].trim() } : { etiqueta: null, numero: t };
}

/** Escribe al cliente en la parte del papel que lo representa: `pagador` en el recibo y
 *  `comprador` en el comprobante — la misma convención de `base.ts` con los `DEMO-*`
 *  (`datos_pagador` lleva el nombre del cliente), que es la que da sentido a
 *  `ticket.cliente_id`. Se MUTA el objeto y no las dos listas de valores: `valoresDel*` y
 *  `verdadDe` derivan de aquí, así que lo impreso y lo sembrado salen del mismo dato (si se
 *  tocaran las dos por separado, el test de huérfanos dejaría de mirar el papel). `cargo` no
 *  existe en la tabla `cliente` y se queda sortado; `direccion` NO se fuerza: repartir
 *  «Calle Falsa 123» en calle/nro/piso/dpto sería inventar. */
export function aplicarCliente(papel: ReciboFicticio | ComprobanteFicticio, c: FilaCliente): void {
  const { etiqueta, numero } = documentoDelCliente(c.documento);
  const parte = papel.tipo === 'recibo_pago' ? papel.pagador : papel.comprador;
  parte.nombre = c.nombre;
  if (numero) parte.documento = numero;
  if (c.empresa) parte.empresa = c.empresa;
  if (c.cif) parte.cif = c.cif;
  if (papel.tipo === 'comprobante_entrega') {
    // Por `papel.comprador` y no por `parte`: el hueco de teléfono solo existe en el
    // comprobante, y `parte` viene tipado en la unión `Parte | Persona`.
    if (etiqueta) papel.docEtiqueta = etiqueta;
    if (c.telefono) papel.comprador.telefono = c.telefono;
  }
}

/** Los clientes de la rotación. `auto` = toda la tabla; `A1,A3` = esas filas; `ninguno` = NULL,
 *  que es lo que hacía este generador antes de #40 (y lo que reproduce el lote publicado en #39).
 *  El `ORDER BY id` no es cosmético: sin él SQLite no garantiza orden y la rotación `(n-1) % k`
 *  pasaría a depender del plan de ejecución del query. */
export function leerClientes(db: Database, opcion: string): FilaCliente[] {
  if (opcion === 'ninguno') return [];
  const filas = db.prepare('SELECT id, nombre, documento, empresa, cif, telefono FROM cliente ORDER BY id').all() as FilaCliente[];
  if (opcion === 'auto') {
    if (!filas.length) throw new Error('--cliente auto: la tabla cliente está vacía (siémbrala con `bun scripts/empresa/base.ts --crear`)');
    return filas;
  }
  const ids = opcion.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!ids.length) throw new Error(`--cliente: «${opcion}» no dice ningún cliente`);
  const faltan = ids.filter((i) => !filas.some((f) => f.id === i));
  if (faltan.length) {
    throw new Error(`--cliente: no existe «${faltan.join('», «')}» en la tabla cliente (los sembrados: ${filas.map((f) => f.id).join(', ') || 'ninguno'})`);
  }
  return filas.filter((f) => ids.includes(f.id));
}

/** Rotación fija: la hoja `nn`-ésima se lleva el cliente `(nn-1) % k`. No depende del tamaño del
 *  lote ni del orden de `tipos`/`variantes` a propósito: si dependiera, re-correr solo
 *  `--variantes F` cambiaría el nombre impreso de `GEN-*-F-01` y su gemela `A-01` dejaría de ser el
 *  mismo papel, que es justo el par que mide la ronda #39. */
export function clientePara(indices: readonly FilaCliente[], n: number): FilaCliente | null {
  return indices.length ? indices[(n - 1) % indices.length] ?? null : null;
}

// ── una hoja ────────────────────────────────────────────────────────────────────
type FilaManifiesto = {
  documento_id: string;
  tipo: Tipo;
  variante: Variante;
  rotulo: string;
  semilla: string;
  /** Letra de la que se reimprimen los DATOS (`GEMELO_POR_VARIANTE` en `plantilla.ts`). Es
   *  opcional porque las filas de los lotes anteriores a #66 no eran hojas gemelas. */
  contenido_de?: Variante;
  semilla_contenido?: string;
  fuente: string;
  /** Usuario de la base al que se ata esta hoja (`documento.cliente_id`). Opcional en el tipo
   *  porque `filasConservadas` reescribe las filas de los manifiestos anteriores a #40, que no
   *  lo tienen: sin `?` el manifiesto del lote publicaría 40 hojas con `cliente_id: undefined`. */
  cliente_id?: string | null;
  cliente_nombre?: string | null;
  html: string;
  png: string;
  px: string;
  bytes: number | null;
  md5_html: string;
  huecos: number;
  rellenos: number;
  manuscrito: string[];
  con_tinta: string[];
  verdad: Record<string, string | null>;
};

/** Las dos semillas de una hoja, en un solo sitio a propósito: la de **estilo** (trazo de la
 *  rúbrica) y la de **contenido** (papel, valores y letra manuscrita, que es la de la letra gemela).
 *  Si cada hoja calculara sus semillas por su cuenta, el test de las gemelas solo comprobaría la
 *  tabla de `plantilla.ts` y seguiría verde aunque `nuevaHoja` empezara a sortear el contenido con la
 *  semilla de estilo — que es exactamente el defecto que rompe el experimento. */
export function semillasDeHoja(semillaBase: string, tipo: Tipo, variante: Variante, n: number | string) {
  const sufijo = String(n).padStart(2, '0');
  return {
    id: `GEN-${ID_DOC[tipo]}-${variante}-${sufijo}`,
    estilo: `${semillaBase}|${tipo}|${variante}|${sufijo}`,
    contenido: semillaDeContenido(semillaBase, tipo, variante, sufijo),
    contenidoDe: GEMELO_POR_VARIANTE[variante],
  };
}

function nuevaHoja(
  tipo: Tipo,
  variante: Variante,
  n: number,
  plantilla: string,
  slots: readonly Slot[],
  semillaBase: string,
  tinta: boolean,
  cliente: FilaCliente | null,
): { fila: FilaManifiesto } {
  const { id, estilo: semilla, contenido: semillaContenido, contenidoDe } = semillasDeHoja(semillaBase, tipo, variante, n);
  /** Las dos hojas de un par llevan los MISMOS datos y la MISMA letra manuscrita y solo difieren en
   *  el eje que se quiere medir. El trazo de firma NO: cada hoja firma distinto, como dos personas. */
  const fuente = FUENTES[Math.floor(rngDe(`${semillaContenido}|fuente`)() * FUENTES.length) % FUENTES.length];

  const papel: ReciboFicticio | ComprobanteFicticio =
    tipo === 'recibo_pago' ? reciboFicticio(semillaContenido) : comprobanteFicticio(semillaContenido);
  // El cliente entra ANTES de derivar valores y verdad: es lo que hace que el nombre impreso en el
  // papel y la fila `campo_esperado` sean el mismo dato, y no una FK declarada sobre un papel que
  // no lo menciona (medido en #40: las 60 hojas del banco no nombraban a ningún cliente).
  if (cliente) aplicarCliente(papel, cliente);
  const fecha = papel.tipo === 'recibo_pago' ? papel.fecha : papel.fecha_entrega;
  const valores = papel.tipo === 'recibo_pago' ? valoresDelRecibo(papel) : valoresDelComprobante(papel);
  const manuscrito = manuscritoDe(tipo, variante);
  // VAR A = firmas vacías (el papel que hoy fotografía el banco); B y C llevan tinta.
  // `--firmas vacias` desactiva la tinta en todas: sirve para medir el «sin firma» sin
  // cambiar de variante.
  const conTinta = tinta ? firmasDe(variante) : [];
  const trazos: Record<string, string> = {};
  for (const f of conTinta) trazos[f] = trazoDeFirma(`${semilla}|${f}`, 200, 62);

  const { hoja, aplicados } = rellenar(plantilla, slots, valores, {
    manuscrito,
    fuente,
    trazos,
    fechaEntrega: papel.tipo === 'comprobante_entrega' ? papel.fecha_entrega.largo : undefined,
  });

  // Guarda V6: ni un valor de la muestra puede sobrevivir al relleno. Si uno queda, el
  // hueco estaba mal clasificado o la plantilla tiene dato fuera de hueco — en los dos
  // casos hay que parar, no publicar la hoja.
  const vivos = sobrevivientesDePlantilla(slots, hoja, Object.values(valores));
  if (vivos.length) throw new Error(`${id}: datos de la plantilla sobrevivieron → ${vivos.join(' · ')}`);

  const doc = envoltorio(hoja);
  const carpeta = join(SALIDA, tipo, variante);
  mkdirSync(carpeta, { recursive: true });
  const rutaHtml = join(carpeta, `${id}.html`);
  writeFileSync(rutaHtml, doc, 'utf8');

  return {
    fila: {
      documento_id: id,
      tipo,
      variante,
      rotulo: rotuloVariante(tipo, variante, fecha),
      semilla,
      contenido_de: contenidoDe,
      semilla_contenido: semillaContenido,
      fuente,
      cliente_id: cliente?.id ?? null,
      cliente_nombre: cliente?.nombre ?? null,
      html: rutaHtml,
      png: join(carpeta, `${id}.png`),
      px: '—',
      bytes: null,
      md5_html: createHash('md5').update(doc).digest('hex'),
      huecos: slots.length,
      rellenos: aplicados.length,
      manuscrito: slots.filter((s) => manuscrito.has(s.id)).map((s) => s.id),
      con_tinta: conTinta.filter((f) => aplicados.includes(f)),
      verdad: verdadDe(papel),
    },
  };
}

// ── base de datos ───────────────────────────────────────────────────────────────
function sembrar(
  db: Database,
  filas: FilaManifiesto[],
  tipos: Tipo[],
  variantes: Variante[],
  podar: Variante[],
): { borradas: number; podadas: number } {
  const insDoc = db.prepare('INSERT OR REPLACE INTO documento (id,tipo,cliente_id,archivo,variante,origen) VALUES (?,?,?,?,?,?)');
  const insCampo = db.prepare('INSERT OR REPLACE INTO campo_esperado VALUES (?,?,?,?,?)');
  // Se barren solo las hojas de los (tipo, variante) que se acaban de generar: un lote parcial no
  // borra lo que generó otro. Por PREFIJO DE ID, no por la etiqueta de `documento.variante`: la
  // etiqueta empieza por «REC »/«VAR » (`rotuloVariante`), así que el `LIKE 'D —%'` anterior no
  // casaba NUNCA y un re-lote más pequeño (`--n 2`) dejaba en la base documentos cuya hoja ya no
  // estaba en disco. Borrar por id no puede fallar el casamiento.
  const idsConPrefijo = (vs: Variante[]): string[] => tipos.flatMap((t) =>
    vs.flatMap((v) =>
      (db
        .prepare('SELECT id FROM documento WHERE origen = ? AND id LIKE ?')
        .all(ORIGEN_BANCO, `GEN-${ID_DOC[t]}-${v}-%`) as { id: string }[]).map((r) => r.id)));
  // `--podar` entra por la MISMA lista, la misma guarda y la misma transacción que el re-sembrado:
  // un `DELETE` suelto fuera de aquí recupera el defecto que cerró el auditor de #39 (base a medias
  // y manifiesto sin escribir). Las podadas no generan hoja, así que su efecto es DELETE puro.
  const idsViejas = idsConPrefijo(variantes.concat(podar));
  const podadas = new Set(idsConPrefijo(podar));
  // `INSERT OR REPLACE INTO documento` es DELETE + INSERT, y `corrida.documento_id` es
  // `ON DELETE NO ACTION` con `PRAGMA foreign_keys = ON` (`base.ts`). Dejarlo correr al medio del
  // barrido no «corta el borrado en seco» como decía este comentario: revienta DEJA la base a
  // medias — los documentos ya procesados sin verdad y con la fila viva, los demás con la verdad
  // vieja, el manifiesto sin escribir y los PNG nuevos en disco. Se comprueba antes de tocar nada y
  // todo el cambio va en una transacción: o se re-siembra entero, o no se toca la base.
  const conCorridas = db.prepare('SELECT COUNT(*) n FROM corrida WHERE documento_id = ?');
  const ocupadas = idsViejas.filter((id) => (conCorridas.get(id) as { n: number }).n > 0);
  if (ocupadas.length) {
    throw new Error(
      `${ocupadas.length} documentos del banco tienen corridas medidas (${ocupadas.slice(0, 6).join(', ')}` +
      `${ocupadas.length > 6 ? ' …' : ''}): no se re-siembra encima de historia. ` +
      ' Para experimentar, créate una copia con `bun scripts/empresa/base.ts --crear --db <ruta>`. ' +
      'Las hojas de este lote ya están en disco; la base no se tocó.',
    );
  }
  db.transaction(() => {
    for (const id of idsViejas) {
      db.prepare('DELETE FROM campo_esperado WHERE documento_id = ?').run(id);
      db.prepare('DELETE FROM documento WHERE id = ?').run(id);
    }
    for (const f of filas) {
      const archivo = `03-GENERADOS/${f.tipo}/${f.variante}/${f.documento_id}.png`;
      insDoc.run(f.documento_id, f.tipo, f.cliente_id ?? null, archivo, f.rotulo, ORIGEN_BANCO);
      for (const [campo, valor] of Object.entries(f.verdad)) {
        insCampo.run(f.documento_id, campo, valor, esObligatorio(campo, f.tipo) ? 1 : 0, matchDe(f.tipo, campo));
      }
    }
  })();
  return { borradas: idsViejas.length, podadas: [...podadas].filter((id) => idsViejas.includes(id)).length };
}

/** Barrido de huérfanos en disco: si el lote anterior era más grande, no quedan hojas
 *  sin fila en la base. Solo toca las carpetas de este lote. Con `--sin-png` NO borra los
 *  PNG (son del lote publicado y borrarlos sería perder el activo) pero los cuenta: si son más
 *  viejos que su `.html`, `documento.archivo` apunta a una hoja cuya verdad ya no es la sembrada,
 *  y el arnés mediría imagen vieja contra verdad nueva. Eso hay que decirlo, no taparlo. */
function barrer(
  filas: FilaManifiesto[],
  tipos: Tipo[],
  variantes: Variante[],
  sinPng: boolean,
): { borrados: string[]; pngViejos: string[] } {
  const vigentes = new Set(filas.flatMap((f) => [f.html, f.png]));
  const borrados: string[] = [];
  const pngViejos: string[] = [];
  for (const t of tipos) {
    for (const v of variantes) {
      const carpeta = join(SALIDA, t, v);
      if (!existsSync(carpeta)) continue;
      for (const f of readdirSync(carpeta)) {
        const abs = join(carpeta, f);
        if (/\.(html|png)$/.test(f) && !vigentes.has(abs)) {
          if (sinPng && f.endsWith('.png')) continue;
          rmSync(abs);
          borrados.push(abs);
        } else if (sinPng && f.endsWith('.png') && existsSync(abs.replace(/\.png$/, '.html'))) {
          const html = abs.replace(/\.png$/, '.html');
          if (statSync(html).mtimeMs > statSync(abs).mtimeMs) pngViejos.push(abs);
        }
      }
    }
  }
  return { borrados, pngViejos };
}

/** El manifiesto describe el BANCO, no el último lote. Se leen las filas de las hojas que este
 *  lote NO toca y se vuelven a escribir: sin esto, correr `--variantes D,E,F` reescribía el
 *  archivo con las 12 filas del lote y borraba el registro del papel que sigue en disco.
 *
 *  La clave es (tipo, variante): medido 2026-12-04, filtrar SOLO por variante hizo que el lote
 *  del comprobante se comiera las filas D/E/F del recibo que había escrito la corrida anterior
 *  — la base tenía 792 filas y el manifiesto contaba 36 hojas. */
function filasConservadas(ruta: string, tipos: Tipo[], variantes: Variante[]): FilaManifiesto[] {
  if (!existsSync(ruta)) return [];
  let leido: { filas?: FilaManifiesto[] };
  try {
    leido = JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    return []; // manifiesto ilegible: no se inventa, se reescribe con lo de este lote
  }
  const enElLote = (f: FilaManifiesto): boolean => variantes.includes(f.variante) && tipos.includes(f.tipo);
  return (leido.filas ?? []).filter((f) => f?.documento_id && f?.tipo && !enElLote(f));
}

function principal(): void {
  const tipos = listar<Tipo>(bandera('tipos'), ['recibo_pago', 'comprobante_entrega'], ALIAS_TIPO);
  const variantes = listar<Variante>(bandera('variantes'), VARIANTES, {});
  const n = Number(bandera('n') ?? '4');
  if (!Number.isInteger(n) || n < 1 || n > 99) throw new Error(`--n tiene que ser 1..99 (llegó «${bandera('n')}»)`);
  const semillaBase = bandera('semilla') ?? 'banco-2026-12';
  const sinPng = tiene('sin-png') || tiene('solo-html');
  const tinta = !tiene('firmas') || bandera('firmas') !== 'vacias';
  const podarCrudo = bandera('podar');
  const podar = podarCrudo === null ? [] : listar<Variante>(podarCrudo, VARIANTES, {});
  const chocan = podar.filter((v) => variantes.includes(v));
  if (chocan.length) {
    throw new Error(`--podar y --variantes se contradicen en ${chocan.join(', ')}: una letra no se puede generar y podar en la misma corrida`);
  }
  /** `--cliente` ausente = `ninguno` (lo que hacía el generador hasta #40 y lo que reproduce el
   *  lote publicado); `--cliente` sin valor = `auto` (los 5 clientes sembrados por `--crear`). */
  const opcionCliente = bandera('cliente') === null ? 'ninguno' : bandera('cliente') || 'auto';

  // La base se abre y se comprueba ANTES de leer plantillas y rasterizar. Estaba al final del todo,
  // y una base sin sello tiraba el lote después de 20 Chromes y 20 `.html` ya escritos en disco.
  const db = abrir();
  if (!esBaseDemo(db)) {
    db.close();
    throw new Error(`${RUTA_DB} no lleva el sello de DEMO: no se siembra el banco aquí (usa --db con una base de demo)`);
  }
  const indices = leerClientes(db, opcionCliente);
  console.log(`cliente: ${opcionCliente}${indices.length ? ` → ${indices.map((c) => `${c.id} ${c.nombre}`).join(' · ')}` : ' → hojas sin usuario'}`);

  const leidas = new Map<Tipo, { plantilla: string; slots: Slot[] }>();
  for (const t of tipos) {
    const ruta = PLANTILLA[t];
    if (!existsSync(ruta)) throw new Error(`falta la plantilla del banco: ${ruta}`);
    const plantilla = readFileSync(ruta, 'utf8');
    const slots = slotsDeHoja(t, plantilla);
    leidas.set(t, { plantilla, slots });
    console.log(`${t}: ${plantilla.length} chars, ${slots.length} huecos clasificados por rótulo impreso`);
  }

  mkdirSync(SALIDA, { recursive: true });
  if (!sinPng) {
    if (!existsSync(CHROME)) throw new Error(`no hay Chrome en ${CHROME} (o pon CHROME=<ruta>, o corre con --sin-png)`);
    mkdirSync(PERFIL, { recursive: true });
  }

  const filas: FilaManifiesto[] = [];
  for (const t of tipos) {
    const { plantilla, slots } = leidas.get(t)!;
    for (const v of variantes) {
      for (let i = 1; i <= n; i += 1) {
        const { fila } = nuevaHoja(t, v, i, plantilla, slots, semillaBase, tinta, clientePara(indices, i));
        if (!sinPng) {
          if (existsSync(fila.png)) rmSync(fila.png);
          const r = rasterizar(fila.html, fila.png);
          if (!r.ok) {
            console.error(`Chrome NO produjo ${fila.png}\n${r.salida || '(sin salida)'}`);
            throw new Error('rasterizacion fallida (se reporta la salida literal de Chrome)');
          }
          const dims = pxPng(fila.png);
          if (!dims) throw new Error(`${fila.png} no es un PNG legible`);
          const mayor = Math.max(dims.w, dims.h);
          if (mayor < LADO_MINIMO) throw new Error(`${fila.png}: lado mayor ${mayor}px < ${LADO_MINIMO}px — el arnés no inventa píxeles`);
          fila.px = `${dims.w}x${dims.h}`;
          fila.bytes = statSync(fila.png).size;
        }
        filas.push(fila);
        console.log(`  ${fila.documento_id} · ${fila.rotulo} · cliente ${fila.cliente_id ?? '—'} · ${fila.rellenos}/${fila.huecos} huecos · ${fila.px}${fila.bytes ? ` · ${(fila.bytes / 1024).toFixed(0)} KB` : ''}`);
      }
    }
  }

  const antes = (db.prepare('SELECT COUNT(*) n FROM campo_esperado').get() as { n: number }).n;
  const { borradas, podadas } = sembrar(db, filas, tipos, variantes, podar);
  const despues = (db.prepare('SELECT COUNT(*) n FROM campo_esperado').get() as { n: number }).n;
  /** No `despues - antes`: sobre `INSERT OR REPLACE` el delta es 0 en toda re-siembra, y el
   *  manifiesto del lote publicado decía «0 filas sembradas» teniendo 396 en la base. */
  const sembradas = (db.prepare(
    'SELECT COUNT(*) n FROM campo_esperado WHERE documento_id IN (SELECT id FROM documento WHERE origen = ?)',
  ).get(ORIGEN_BANCO) as { n: number }).n;
  const docs = (db.prepare("SELECT COUNT(*) n FROM documento WHERE origen = ?").get(ORIGEN_BANCO) as { n: number }).n;
  const conCliente = (db.prepare(
    'SELECT COUNT(*) n FROM documento WHERE origen = ? AND cliente_id IS NOT NULL',
  ).get(ORIGEN_BANCO) as { n: number }).n;
  db.close();

  const { borrados, pngViejos } = barrer(filas, tipos, variantes, sinPng);
  const rutaManifiesto = join(SALIDA, 'MANIFIESTO.json');
  // Las variantes podadas salen del manifiesto junto con sus filas: si no, el archivo seguiría
  // anunciando las hojas B/C/D/E con su `verdad` mientras la base ya no las tiene — el mismo
  // defecto de #39 («la base tenía 792 filas y el manifiesto contaba 36 hojas») por otra causa.
  const guardadas = filasConservadas(rutaManifiesto, tipos, variantes.concat(podar));
  const todas = [...guardadas, ...filas].sort((a, b) => (a.documento_id < b.documento_id ? -1 : 1));
  const manifiesto = {
    generado: new Date().toISOString(),
    banco: BANCO,
    origen: ORIGEN_BANCO,
    /** Lo que este lote generó. El resto del banco queda intacto: la misma `--semilla`
     *  reproduce A/B/C byte a byte, así que re-correr todo no mueve lo publicado. */
    lote: {
      tipos, variantes, n, semilla_base: semillaBase,
      /** `ninguno` = las hojas quedan sin usuario (como hasta #40). Con `auto` o una lista, la
       *  hoja `nn`-ésima se ata al cliente `(nn-1) % k` y SUS datos salen impresos en el papel. */
      cliente: opcionCliente,
      cliente_rotacion: indices.map((c) => `${c.id} ${c.nombre}`),
      podar,
    },
    hoja_por: { tipos, variantes, n },
    semilla_base: semillaBase,
    matriz: Object.fromEntries(VARIANTES.map((v) => [
      v,
      { relleno: ESTILO_POR_VARIANTE[v], firma: FIRMA_POR_VARIANTE[v] ? 'tinta en las casillas' : 'casillas en blanco' },
    ])),
    raster: sinPng ? 'no (solo HTML)' : `Chrome headless ${ANCHO}x${ALTO} css × ${ESCALA}`,
    depurado_de_la_plantilla: ['comentario <!-- saved from url -->', '.aviso y fondo de mesa (solo para el raster)'],
    no_sembrado: {
      iban: 'la plantilla del recibo no tiene hueco de IBAN: el respaldo cruzado (regla 4 de la especificación) no se ejercita en el papel generado',
      firma: 'la tinta no es un valor: `match: firma` nunca afirma; se mide por estado de la lectura',
      direccion_cliente: 'la tabla `cliente` guarda la dirección en una columna y el comprobante tiene cuatro huecos (calle/nro/piso/dpto): repartirla sería deducir, así que el papel sigue con la dirección sortada. Del cliente se imprimen nombre, cédula, empresa y CIF (y el teléfono SOLO en el comprobante, que es el papel que tiene ese hueco)',
      cargo_cliente: '`cliente` no tiene cargo: el del pagador/comprador sigue sortado de `ficcion.ts`',
    },
    totales: {
      hojas: todas.length,
      huecos: todas.reduce((a, f) => a + f.huecos, 0),
      rellenos: todas.reduce((a, f) => a + f.rellenos, 0),
      png: todas.filter((f) => f.bytes).length,
      filas_campo_esperado: sembradas,
      documentos_banco: docs,
      huerfanos_borrados: borrados.length,
      png_mas_viejos_que_su_html: pngViejos.length,
      hojas_de_este_lote: filas.length,
      hojas_conservadas: guardadas.length,
      hojas_con_usuario: conCliente,
      documentos_borrados: borradas,
      documentos_podados: podadas,
    },
    filas: todas,
  };
  writeFileSync(rutaManifiesto, `${JSON.stringify(manifiesto, null, 2)}\n`, 'utf8');
  console.log(`\n${filas.length} hojas de este lote (${guardadas.length} conservadas de otros lotes, ${todas.length} en el banco) · ${manifiesto.totales.rellenos} huecos rellenados · V6: cero valor de plantilla sobreviviente`);
  console.log(`base: ${RUTA_DB} (${sembradas} filas campo_esperado del banco, ${despues - antes} nuevas en esta corrida, ${docs} documentos «${ORIGEN_BANCO}», ${conCliente} con usuario${podadas ? ` · ${podadas} podados (--podar)` : ''})${borrados.length ? ` · ${borrados.length} hojas huérfanas borradas` : ''}`);
  if (pngViejos.length) {
    console.warn(`AVISO: ${pngViejos.length} PNG son más viejos que su .html (lote con --sin-png): la base describe datos nuevos sobre imagen del lote anterior, y el arnés mediría eso. Rerasteriza sin --sin-png.`);
  }
  console.log(`manifiesto: ${rutaManifiesto}`);
  if (!sinPng) {
    try { rmSync(PERFIL, { recursive: true, force: true }); } catch { /* Chrome aún lo tiene: no es un fallo del papel */ }
  }
}

if (import.meta.main) principal();
