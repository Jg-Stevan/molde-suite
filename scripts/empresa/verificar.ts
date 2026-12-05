// Contraste de la extracción contra la verdad de terreno (`empresa.db`).
//
//   bun scripts/empresa/verificar.ts --json <salida de verificar-impresos.ts --json> \
//       [--molde recibo_pago] [--version 1.5.0] [--motor <etiqueta>] [--lado 1600]
//
// Necesita el JSON generado CON `--texto`: sin él el arnés no vuelca valores y no hay
// nada que comparar. Ese archivo vive solo en Temp (regla V6): contiene lo impreso.
//
// ESCRITURA: este script GUARDA la corrida (`corrida` + `lectura`) solo si se eligió
// destino a mano (`--db <ruta>` o `EMPRESA_DB=<ruta>`) o si se fuerza con
// `EMPRESA_ESCRIBIR=1`. Sin eso, la base del dueño (`scripts/empresa/empresa.db`) se abre
// en SOLO LECTURA y el informe sale igual: lo que se escribe es el registro de la corrida,
// nunca el cotejo. (Esto antes no era así y costó 10 corridas fantasma en la base del
// dueño: restauradas, ver docs/CAMBIOS.md.)
//
// Cuatro números, no uno:
//   clasificación  -> cuantos papeles reconoció su molde y con cuantas anclas
//   detección      -> por campo: acierto / mal / vacio / no-declarado
//   regla 7        -> `inventado`: dijo `ok` con un valor que no esta en la verdad.
//   H2             -> `ok sin verdad`: dijo `ok` y NO habia nada con que comprobarlo.
// Un campo INCERTIDO es admisible (REVISAR); un campo INVENTADO es un fallo de
// producto, y por eso se cuenta aparte y sale con codigo 1. Lo «sin verdad» NO es
// inventado (no sabemos), pero tampoco puede quedar invisible: se imprime con causa.
//
// Y el número de cotejados NO es el denominador publicable: cuenta LECTURAS, y el corpus
// fotografía el mismo papel varias veces. Por eso se imprime además `== denominador
// publicable ==` (hechos cotejados sobre papeles independientes, ver `papelPorHoja` en
// `cotejo.ts`) y la lista `campos que NUNCA se cotejan` con su porqué: lo que no entra en
// el cotejo no suma acierto ni suma fallo, así que infla el porcentaje por omisión.

import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DESTINO_EXPLICITO, RUTA_DB } from './base.ts';
import {
  ORIGEN_FOTO_REPETIDA, coincide, lineaDenominador, numeroDentro, papelPorHoja,
  resumenHechos, type Hoja,
} from './cotejo.ts';
import { controlDeTipo, destinoDeCampo, obligatoriosDelMolde } from './molde.ts';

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

/** Causa por la que una lectura `ok` no se pudo cotejar. Se nominaliza (H2) para que el
 *  informe distinga «no lo declaré» de «lo declaré en blanco a propósito». */
type CausaSinVeridad =
  | 'no declarado en GT'
  | 'valor esperado null (blanco a propósito)'
  | 'match=firma (la verdad no afirma texto)'
  | 'verdad no parseable para numero';
const ES_CAUSA = new Set<CausaSinVeridad>([
  'no declarado en GT', 'valor esperado null (blanco a propósito)',
  'match=firma (la verdad no afirma texto)', 'verdad no parseable para numero',
]);

/** `documento.archivo` dice `.jpg` y el escaneo real es `.png`: se casa sin extensión. */
const sinExt = (s: string): string => s.replace(/\.(jpe?g|png|webp)$/i, '');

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

// Solo se escribe si quien ejecuta ELIGIÓ destino (`--db`/`EMPRESA_DB`) o lo fuerza con
// `EMPRESA_ESCRIBIR=1`. La base del dueño no es un cuaderno de pruebas: abrirla en
// escritura por omisión fue el fallo que metió 10 corridas que nadie pidieron.
const guardar = DESTINO_EXPLICITO || process.env.EMPRESA_ESCRIBIR === '1';
console.log(`destino: ${RUTA_DB} · escritura: ${guardar ? 'sí' : 'NO (solo lectura: pasa --db <ruta> o EMPRESA_ESCRIBIR=1)'}`);
// `new Database(p, {})` y `{ readonly: false }` revientan en Bun 1.4.2 con «bad parameter
// or other API misuse» (medido en Temp, 2026-12-04): la ruta de escritura estaba muerta
// desde que se agregó `--db`. `{ create: true }` abre en lectura+escritura sin tocar la
// base del dueño, que sigue cayendo en la rama de solo lectura.
const db = new Database(RUTA_DB, guardar ? { create: true } : { readonly: true });
db.exec('PRAGMA foreign_keys = ON;');
/** `origen` y `variante` entran en la lectura porque son lo único que distingue una
 *  hoja independiente de otra foto del MISMO papel (ver `papelPorHoja` en `cotejo.ts`):
 *  sin ellos el denominador publicable no se puede calcular desde la base. */
type DocVerdad = { id: string; tipo: string; origen: string | null; variante: string | null };
const docPorClave = new Map<string, DocVerdad>();
// `--imagenes` no conoce la ruta del corpus: su `carpeta` es una etiqueta del arnés.
// Se permite casar por nombre de archivo SOLO si el nombre es único en la base, para
// que `pag-01` (que existe en los dos formatos) no se adjudique a ciegas.
const docPorNombre = new Map<string, DocVerdad | null>();
for (const d of db.query('SELECT id, tipo, archivo, origen, variante FROM documento').all() as (DocVerdad & { archivo: string })[]) {
  docPorClave.set(sinExt(d.archivo), { id: d.id, tipo: d.tipo, origen: d.origen, variante: d.variante });
  docPorClave.set(d.archivo, { id: d.id, tipo: d.tipo, origen: d.origen, variante: d.variante });
  // La clave es el nombre sin extensión: `documento.archivo` dice `.jpg` y el
  // escaneo real es `.png`, y casarlos por cadena exacta perdía la hoja escaneada.
  const nombre = sinExt(d.archivo.split('/').pop()!);
  const doc: DocVerdad = { id: d.id, tipo: d.tipo, origen: d.origen, variante: d.variante };
  docPorNombre.set(nombre, docPorNombre.has(nombre) ? null : doc);
}
const esperadosDe = db.prepare('SELECT campo_id, valor, obligatorio, "match" FROM campo_esperado WHERE documento_id = ?');

// Identidad del control que se anota en `corrida`: `ciclo.ts` filtra por ella (H5), así
// que la etiqueta del molde y su versión tienen que salir de la misma fuente. Si quien
// ejecuta no pasa `--molde`/`--version`, se toma del fixture del tipo (no se inventa).
const motor = arg('--motor') ?? 'tesseract-fast-psm3';
const lado = Number(arg('--lado') ?? 1600);

let inventados = 0;
let cotejados = 0;
let aciertos = 0;
const porCampo = new Map<string, { ok: number; mal: number; vacio: number }>();
const sinDocumento: string[] = [];
/** H2: lecturas `ok` sobre las que no había verdad operativa. Se guardan como pares
 *  (documento, campo, causa) para imprimirlos, y se cuentan aparte de `inventados`. */
const sinVeridad: { doc: string; campo: string; causa: CausaSinVeridad }[] = [];
/** H4: filas de la verdad cuyo id no tiene destino en el molde (no las pregunta nadie). */
const verdadesHuerfanas = new Set<string>();
/** H3/H4: campos que el molde declara obligatorios sin fila en la verdad, por documento. */
const obligatoriosSinVeridad = new Set<string>();
const causasPorCampo = new Map<string, Map<CausaSinVeridad, number>>();

// ── contadores del denominador publicable: HECHOS sobre PAPELES, no fotos ─────────
// `cotejados` (arriba) sigue contando lecturas porque es lo que ya se publica y lo que
// alguien parsea. Aquí se mide lo que ese número NO dice: de cuántos papeles independientes
// sale. Dos hojas son el mismo papel cuando la base las marca `ORIGEN_FOTO_REPETIDA` y
// comparten (tipo, variante) con la fila del GT que las origina.
/** Hoja vista en esta corrida, con lo que la base dice de ella. */
const hojasVistas = new Map<string, Hoja>();
/** Un voto por lectura cotejada con veredicto firme (`match !== null`). */
const votos: { doc: string; campo: string; acierto: boolean }[] = [];
/** Todo lo que se sabe de un (tipo, campo) para poder explicar por qué NO se cotejó. */
type ClaveEstado = {
  tipo: string; campo: string;
  /** hay fila en `campo_esperado` para este id */
  filaVerdad: boolean;
  /** al menos una de esas filas espera un texto (no `null`) */
  filaConTexto: boolean;
  /** alguna fila lo declara con `match = firma` */
  matchFirma: boolean;
  /** id de la verdad sin destino en el molde (motivo) */
  huerfano: string | null;
  /** el molde lo declara obligatorio y ninguna hoja del tipo trajo fila */
  obligatorioSinFila: boolean;
  lecturas: number;
  lecturasOk: number;
  cotejado: boolean;
};
const claves = new Map<string, ClaveEstado>();
const claveEstado = (tipo: string, campo: string): ClaveEstado => {
  const k = `${tipo} · ${campo}`;
  const existente = claves.get(k);
  if (existente) return existente;
  const nueva: ClaveEstado = {
    tipo, campo, filaVerdad: false, filaConTexto: false, matchFirma: false,
    huerfano: null, obligatorioSinFila: false, lecturas: 0, lecturasOk: 0, cotejado: false,
  };
  claves.set(k, nueva);
  return nueva;
};

/** Por que un (tipo, campo) declarado NUNCA llego a cotejarse. Devuelve [categoria, porqué].
 *  Orden de prioridad: primero la omisión ESTRUCTURAL (no hay con qué comprobarlo, ni en este
 *  lote ni en ninguno), después la de esta corrida (no hubo lectura utilizable). Las
 *  estructurales son las que inflan el porcentaje por omisión y las que el informe publicable
 *  tiene que nombrar. */
function motivoNoCotejado(k: ClaveEstado): [string, string] {
  if (k.huerfano) return ['no declarado por el molde', k.huerfano];
  if (k.matchFirma && !k.filaConTexto) {
    return ['match no aplicable', 'match=firma: la verdad no afirma texto (el campo llega tinta, no cadena)'];
  }
  if (!k.filaVerdad) {
    return ['sin fila en el GT', k.obligatorioSinFila
      ? 'obligatorio en el molde y sin fila en campo_esperado'
      : 'el molde lo declara pero la verdad no tiene fila'];
  }
  if (!k.filaConTexto) {
    return ['sin fila en el GT', 'fila con valor esperado null: el papel lo lleva en blanco a propósito'];
  }
  if (k.lecturas === 0) return ['sin lectura del motor', 'el campo no aparece en ninguna hoja del lote'];
  if (k.lecturasOk === 0) {
    return ['sin lectura utilizable', `${k.lecturas} lectura${k.lecturas === 1 ? '' : 's'} y ninguna en estado ok: nada que comparar`];
  }
  return ['verdad no concluyente', 'cotejado pero el veredicto salio null (verdad no parseable con esta regla)'];
}

for (const r of datos.imagenes) {
  const doc = docPorClave.get(claveDe(r)) ?? docPorNombre.get(sinExt(r.archivo ?? ''));
  if (!doc) {
    sinDocumento.push(claveDe(r));
    continue;
  }
  hojasVistas.set(doc.id, { doc: doc.id, tipo: doc.tipo, variante: doc.variante, origen: doc.origen });
  // La verdad habla en ids del GT; el motor, en ids del molde. El puente (H4) traduce y
  // lo que no casa se cuenta: `huerfano` = fila de la verdad que ningún control pregunta.
  const directo = new Map<string, { valor: string | null; match: string; obligatorio: number }>();
  const finos = new Map<string, { valor: string | null; match: string }[]>();
  for (const e of esperadosDe.all(doc.id) as { campo_id: string; valor: string | null; obligatorio: number; match: string }[]) {
    const d = destinoDeCampo(e.campo_id, doc.tipo);
    if (d.via === 'huerfano') {
      verdadesHuerfanas.add(`${doc.id} · ${e.campo_id} — ${d.motivo}`);
      const estado = claveEstado(doc.tipo, e.campo_id);
      estado.filaVerdad = true;
      if (e.valor !== null) estado.filaConTexto = true;
      if (e.match === 'firma') estado.matchFirma = true;
      estado.huerfano = d.motivo;
      continue;
    }
    const estado = claveEstado(doc.tipo, d.campo);
    estado.filaVerdad = true;
    if (e.valor !== null) estado.filaConTexto = true;
    if (e.match === 'firma') estado.matchFirma = true;
    if (d.via === 'grupo') finos.set(d.campo, [...(finos.get(d.campo) ?? []), { valor: e.valor, match: e.match }]);
    else directo.set(d.campo, { valor: e.valor, match: e.match, obligatorio: e.obligatorio });
  }
  for (const campo of obligatoriosDelMolde(doc.tipo)) {
    if (!directo.has(campo) && !(finos.get(campo)?.length)) {
      obligatoriosSinVeridad.add(`${doc.tipo} · ${campo}`);
      claveEstado(doc.tipo, campo).obligatorioSinFila = true;
    }
  }

  const control = controlDeTipo(doc.tipo);
  // En solo lectura no hay `corrida` donde colgar las lecturas: el cotejo se calcula y se
  // imprime igual, simplemente no queda registro.
  const insCorrida = guardar
    ? db.prepare('INSERT INTO corrida (documento_id,molde_id,molde_version,motor,lado,score,requiere_revision,json) VALUES (?,?,?,?,?,?,?,?)')
    : null;
  insCorrida?.run(
    doc.id, arg('--molde') ?? control.moldeId ?? '?', arg('--version') ?? control.version ?? '?', motor, lado, null,
    r.veredicto === 'EN_REVISION_HUMANA' ? 1 : 0, rutaJson,
  );
  const corridaId = Number((db.prepare('SELECT last_insert_rowid() id').get() as { id: number }).id);
  const insLectura = guardar
    ? db.prepare('INSERT INTO lectura (corrida_id,campo_id,valor,estado,conf,fuente,coincide,inventado) VALUES (?,?,?,?,?,?,?,?)')
    : null;

  for (const c of r.campos ?? []) {
    const exp = directo.get(c.id);
    // `firma_*` no trae texto sino tinta (booleano): se serializa para poder
    // registrar la lectura, y nunca se coteja (su `match` es `firma` → null).
    const dijo = typeof c.valor === 'string' ? c.valor.trim() : c.valor === null || c.valor === undefined ? '' : String(c.valor);
    const declarados = finos.get(c.id) ?? [];
    const declarado = exp !== undefined || declarados.length > 0;
    const esOk = c.estado === 'ok';
    let match: boolean | null = null;
    let inventado = 0;
    let causa: CausaSinVeridad | null = null;
    if (declarado && esOk) {
      if (exp) {
        // `valor === null` es una decisión, no un olvido: el papel de muestra lleva las
        // firmas EN BLANCO a propósito. Se nombra aparte de «no lo declaré» (H2).
        if (exp.valor === null) causa = 'valor esperado null (blanco a propósito)';
        else if (exp.match === 'firma') causa = 'match=firma (la verdad no afirma texto)';
        else {
          match = coincide(exp.match, exp.valor, dijo);
          if (match === null) causa = 'verdad no parseable para numero';
        }
      } else {
        // Cada valor fino tiene su propio veredicto; basta uno ausente para que el
        // campo agrupado no pueda dar `ok` con autoridad.
        const parcial = declarados.map((e) =>
          e.valor === null ? null : e.match === 'numero' ? numeroDentro(e.valor, dijo) : coincide(e.match, e.valor, dijo),
        );
        match = parcial.includes(false) ? false : parcial.includes(true) ? true : null;
        if (match === null) causa = 'verdad no parseable para numero';
      }
      if (match === false) inventado = 1;
    } else if (esOk) {
      causa = 'no declarado en GT';
    }
    if (causa) {
      sinVeridad.push({ doc: doc.id, campo: c.id, causa });
      const porCausa = causasPorCampo.get(c.id) ?? new Map<CausaSinVeridad, number>();
      porCausa.set(causa, (porCausa.get(causa) ?? 0) + 1);
      causasPorCampo.set(c.id, porCausa);
    }
    const bucket = porCampo.get(c.id) ?? { ok: 0, mal: 0, vacio: 0 };
    if (!esOk) bucket.vacio += 1;
    else if (match === false) bucket.mal += 1;
    else bucket.ok += 1;
    porCampo.set(c.id, bucket);
    const estadoClave = claveEstado(doc.tipo, c.id);
    estadoClave.lecturas += 1;
    if (esOk) estadoClave.lecturasOk += 1;
    if (esOk && declarado && match !== null) {
      cotejados += 1;
      // Voto firme: hay verdad operativa y el cotejo respondió sí o no. Es lo que,
      // deduplicado por papel, pasa a ser un HECHO del denominador publicable.
      estadoClave.cotejado = true;
      votos.push({ doc: doc.id, campo: c.id, acierto: match === true });
      if (match === true) aciertos += 1;
    }
    inventados += inventado;
    // En solo lectura `insLectura` es null a propósito (no hay `corrida` donde colgar
    // nada): el cotejo se imprime igual. Llamado sin el encadenado, `--json` sin `--db`
    // reventaba con «null is not an object» justo al registrar la primera lectura.
    insLectura?.run(corridaId, c.id, dijo || null, c.estado, c.conf ?? null, (c.banderas ?? []).join('|'), match === null ? null : match ? 1 : 0, inventado);
  }
  console.log(
    `${claveDe(r)} -> ${doc.id} · identificada=${r.identificado ? 'si' : 'NO'} (${r.hits ?? '—'}/${r.minimo ?? '—'}) · ${r.veredicto ?? '—'}`,
  );
}

console.log('\n== deteccion contra la verdad de terreno ==');
console.log(`control: molde=${arg('--molde') ?? 'por tipo'} motor=${motor} lado=${lado}`);
console.log(`campos cotejados con valor: ${cotejados} · aciertos: ${aciertos} · precision: ${cotejados ? ((aciertos / cotejados) * 100).toFixed(1) : '—'}%`);
console.log(`REGLA 7 — valores inventados (dijo ok y no esta en la verdad): ${inventados}`);
const paresSinVeridad = new Set(sinVeridad.map((s) => `${s.doc} · ${s.campo}`));
console.log(`OK SIN VERDAD (no cuenta como inventado, no cuenta como acierto): ${sinVeridad.length} lecturas · ${paresSinVeridad.size} pares (documento, campo)`);

// ── el denominador que SI se puede publicar ────────────────────────────────────────
// Lo de arriba cuenta LECTURAS cotejadas. Medido 2026-12-04 sobre el corpus real: las
// tres fotos del recibo son el MISMO papel (`GT_ALIAS`), así que cuatro pares se votan
// tres veces contra la misma verdad y el «11 cotejados, 10 aciertos» sale de 2 papeles.
// Aquí se deduplica por (papel, campo) y se dice la base real del número.
const hojas = [...hojasVistas.values()];
const agrupacion = papelPorHoja(hojas);
const resumen = resumenHechos(votos.map((v) => ({
  papel: agrupacion.papel.get(v.doc) ?? v.doc, campo: v.campo, acierto: v.acierto,
})));
const fotosRepetidas = hojas.filter((h) => h.origen === ORIGEN_FOTO_REPETIDA).length;
console.log('\n== denominador publicable (hechos sobre papeles, no fotos) ==');
console.log(lineaDenominador(resumen, fotosRepetidas));
const precisionHecho = resumen.hechos ? ((resumen.hechosCorrectos / resumen.hechos) * 100).toFixed(1) : '—';
console.log(`hojas con documento en la base: ${hojas.length} · votos emitidos: ${resumen.votos} · hechos correctos: ${resumen.hechosCorrectos}/${resumen.hechos} · precision por hecho: ${precisionHecho}%`);
if (resumen.votos !== resumen.hechos) {
  console.log(`  repeticion descontada: ${resumen.votos - resumen.hechos} votos eran otra foto de un hecho ya contado`);
}
if (resumen.desacuerdos) {
  console.log(`  hechos en desacuerdo entre fotos del mismo papel: ${resumen.desacuerdos} (una foto lo acierta y otra lo falla: no cuenta como acierto limpio)`);
}
if (agrupacion.ambiguo.length) {
  console.log(`  variante compartida por hojas independientes (no se fusionan, se avisa): ${agrupacion.ambiguo.join(' · ')}`);
}
if (agrupacion.sinVariante.length) {
  console.log(`  fotos repetidas SIN variante en la base (cuentan como papel propio, el recuento queda inflado): ${agrupacion.sinVariante.length}`);
}
if (hojas.length && !fotosRepetidas) {
  console.log(`  aviso: en ESTA corrida no entró ninguna hoja marcada con origen '${ORIGEN_FOTO_REPETIDA}'.`);
  console.log('  Si el corpus trae varias fotos del mismo papel, la base no lo declara (se sembró antes de GT_ALIAS) y');
  console.log('  «hechos» coincide con «votos»: resiembra sobre una copia con `bun scripts/empresa/base.ts --crear --db <ruta>`.');
}
const tabla = [...porCampo.entries()].sort((a, b) => b[1].vacio + b[1].mal - (a[1].vacio + a[1].mal));
console.log('\ncampo                  ok  mal  vacio  sinVerdad');
for (const [id, n] of tabla) {
  const sv = sinVeridad.filter((s) => s.campo === id).length;
  console.log(`${id.padEnd(22)} ${String(n.ok).padStart(2)}  ${String(n.mal).padStart(3)}  ${String(n.vacio).padStart(4)}  ${String(sv).padStart(8)}`);
}
if (sinVeridad.length) {
  console.log('\n== ok sin verdad, por causa ==');
  for (const causa of ES_CAUSA) {
    const filas = sinVeridad.filter((s) => s.causa === causa);
    if (!filas.length) continue;
    console.log(`  ${causa}: ${filas.length} lecturas`);
    for (const f of filas) console.log(`    ${f.doc} · ${f.campo}`);
  }
}
if (verdadesHuerfanas.size) {
  console.log(`\nverdad sin destino en el molde (H4, nunca preguntada por el motor): ${verdadesHuerfanas.size}`);
  for (const v of verdadesHuerfanas) console.log(`  ${v}`);
}
if (obligatoriosSinVeridad.size) {
  console.log(`\nobligatorio en el molde sin fila en la verdad (H3): ${obligatoriosSinVeridad.size}`);
  for (const o of obligatoriosSinVeridad) console.log(`  ${o}`);
}

// ── lo que nunca llega al cotejo ───────────────────────────────────────────────────
// Un campo que no se coteja no suma acierto NI suma fallo: sale del denominator sin decir
// nada. Eso es exactamente lo que la regla 7 no permite afirmar, así que se nombra con su
// porqué (sin fila en el GT / no declarado por el molde / match no aplicable / sin lectura).
const nuncaCotejados = [...claves.values()].filter((k) => !k.cotejado);
if (nuncaCotejados.length) {
  const porCategoria = new Map<string, string[]>();
  for (const k of nuncaCotejados) {
    const [categoria, porque] = motivoNoCotejado(k);
    porCategoria.set(categoria, [...(porCategoria.get(categoria) ?? []), `${k.tipo} · ${k.campo} — ${porque}`]);
  }
  console.log(`\ncampos que NUNCA se cotejan: ${nuncaCotejados.length} de ${claves.size} declarados (no suman acierto ni inventado: inflan el porcentaje por omisión)`);
  for (const [categoria, filas] of porCategoria) {
    console.log(`  ${categoria}: ${filas.length}`);
    for (const f of filas) console.log(`    ${f}`);
  }
}
if (sinDocumento.length) {
  console.log(`\nsin documento en la base (falta GT): ${sinDocumento.join(', ')}`);
}
console.log(`\ntotales del arnes: ${JSON.stringify(datos.totales ?? {})}`);
process.exit(inventados > 0 ? 1 : 0);
