#!/usr/bin/env node
// Guarda de privacidad V6 (regla en AGENTS.md).
//
// El repo es público. Sobre los archivos RASTREADOS comprueba cinco cosas y sale
// con código 1 si alguna falla:
//   1. Rutas prohibidas: cualquier archivo que nazca del dataset real.
//   2. Blobs prohibidos: el contenido exacto del material retirado (2026-11-29
//      y 2026-11-30)
//   3. Cédulas reales: las 4 cédulas de los jurados publicados por error. Se
//      comparan por sha256, nunca por el número, así que esta lista no filtra.
//   4. Memoria de documento: el anillo derogado de la ronda #37 y cualquier
//      almacén nuevo que persista lecturas (regla 6 del criterio autónomo).
//   5. Moldes del índice sin autoría de Studio (`paginasRef`/`votosRef`): el
//      molde que viaja a un teléfono no puede llevar el papel dentro.
//
// Uso: bun run privacidad   ·   node scripts/verificar-dato-personal.mjs
// Límite honesto: la lista de blobs y cédulas es la que se conozca; un documento
// real nuevo con otros datos no se detecta aquí, lo detecta la revisión de V6.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Ancladas a la raíz: FIX F2 enseña que un patrón suelto caza código ajeno.
const RUTAS_PROHIBIDAS = [
  /^apps\/molde-studio\/public\/actas-e14\//,
  /^apps\/molde-studio\/templates\/e14\/referencia-p\d+\.png$/,
  /^docs\/benchmark-v3\/salidas\/(bruto|md)\/04-ACTA-E14-2PAG\//,
  /^upload\//,
  /^dev-fixtures\//,
  /^apps\/tamiz\/public\/dev-fixtures\//,
  /^scripts\/resultados\/fixtures-reales\//,
  /^herramientas\/informe-calibracion\.json$/,
  // Retirados el 2026-11-30 (decisión del dueño: ni imágenes ni moldes
  // versionados). No son el dato de una persona concreta: son DERIVADOS de un
  // documento real, así que tampoco vuelven al índice.
  /^apps\/molde-studio\/scripts\/prueba-nairobi\.json$/,
  /^docs\/investigacion\/pp-doclayout\/results-banco\.jsonl$/,
];

// core.autocrlf=true: el blob se guarda con \n y el working tree puede traer
// \r\n. Se comparan las dos formas para no dar falsos limpios en Windows.
const sha1Blob = (b) =>
  createHash('sha1').update(`blob ${b.length}\0`, 'binary').update(b).digest('hex');
const blobId = (buf) =>
  new Set([buf, Buffer.from(buf.toString('binary').replace(/\r\n/g, '\n'), 'binary')].map(sha1Blob));

// Contenido exacto de lo retirado: las 4 imágenes del acta real, sus 24
// salidas OCR (2026-11-29) y prueba-nairobi.json (2026-11-30). Los blob id se
// sacaron de `git ls-tree HEAD`, no del disco.
const BLOBS_PROHIBIDOS = new Set([
  '9e068d12b1c9806c2b3a62c1656e8927bf064af9',
  '96f2dea5a8c292ac42ab340871eec97f284ff932',
  '0e01c1bd9ccc99973e12e56a19cbfa7390529c22',
  'c24466d1dc9dd7d12a197dd7ee44544b2417cbc5',
  '128b2fe13aa2070b6a7644a212e3c9317dd656cc',
  'f96b381cd5c6d428e3382950df8e973319bfbde5',
  '2e49a0c9e26da671b7d0eed8434250ddf5fc9858',
  '674adee8773a7c253e833659ce8c39b8f80459c1',
  'bd85b32c675e4afca85e437397b768fd6bd3cd21',
  '47f4d69cc45b12d91ca2a978049a603bb1b6915d',
  'b6b449f10565be1ea5945ddda8c614088075bef4',
  'b205c6ad9ddd469b56e2ea24184a41941b815dc4',
  '26fb260fefbf7b83e46c8e50e549d63e0f564aef',
  '939482b7d665be374c4d1fa8a4eba4e9bd1d3354',
  '963337f69f9c90d7a41e0fc4e782fb6bd5272607',
  '18d27277604d10ff99cfa15ac03ac089cf7d3856',
  '3ddc213768c5a914246cd12f05f72c057ba25ccd',
  'f36aff5a2021cfc60d239297d34059cefe28929d',
  '384a99c64e7358d0518f695ed89673a0be49809f',
  'a96518ebf85597af257ad4fd3af3f366fd645814',
  'e63c031c1ca20c087bc4a5757f5d00586ba467ee',
  'bde00e8e2ac5527de25eb6b45659bc822500265f',
  '6e78642be36a778831523968dcb44cdf11077f35',
  'af3774511402a89aed6323ec324c9816faea0d12',
  '0a5ac57d2ca84795062084d3ba7e8a7c93dc0d01',
  'ec07c3176fad697aa754778992d1112723ca84b8',
  // prueba-nairobi.json (2026-11-30): JPEG base64 de un acta real escaneada.
  'a42a3e4b1a5390362a0104b6b9d3dd615a1b430d',
]);

// sha256 de las cédulas tal como se escriben (dígitos sueltos, sin puntos).
const CEDULAS_PROHIBIDAS = new Set([
  '463c43064379ad886e51c2d057f020c51b1ae0d3a6d4630b3905d04145d87f8b',
  '15586fec4ee47b4f49b61694d3244e60efaaea129b8b0fba69198ea31ae99adf',
  '37c7e4d4b94b3997c24702b32e022665d6ca8614a193f3efa51f10c3d9d01fc7',
  '032536b377e1d8aa376cc4883bb822f7b3ce080554eb0988cecec46f56a5dd1e',
]);

const TEXTO = /\.(md|json|jsonc|ts|tsx|js|jsx|mjs|cjs|txt|html|yml|yaml|css|py|sql|diff|csv)$/i;

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const fallos = [];
let leidos = 0;

for (const ruta of tracked) {
  if (RUTAS_PROHIBIDAS.some((re) => re.test(ruta))) {
    fallos.push(`ruta derivada de documento real: ${ruta}`);
    continue;
  }
  let buf;
  try {
    buf = readFileSync(ruta);
  } catch {
    continue; // ruta listada pero ilegible (submódulo, symlink roto)
  }
  const ids = blobId(buf);
  if ([...ids].some((id) => BLOBS_PROHIBIDOS.has(id))) {
    fallos.push(`contenido idéntico al material retirado del acta E-14 real: ${ruta}`);
    continue;
  }
  if (!TEXTO.test(ruta)) continue;
  leidos++;
  const texto = buf.toString('utf8');
  if (!/\d{8}/.test(texto)) continue;
  const encontradas = new Set();
  for (const m of texto.matchAll(/(?<![\d.])\d{8,10}(?![\d.])/g)) {
    const h = createHash('sha256').update(m[0]).digest('hex');
    if (CEDULAS_PROHIBIDAS.has(h)) encontradas.add(m[0]);
  }
  for (const c of encontradas) {
    fallos.push(`cédula real de un jurado publicada en ${ruta}`);
  }
}

// --- 4. MEMORIA DE DOCUMENTO (regla 6 del criterio autónomo, 2026-12-02) ---
// El anillo de evidencia de la ronda #37 F2 quedó DEROGADO: medido sobre el A56
// guardaba 5 corridas con las lecturas del OCR y el JPEG del papel, y encima
// mezclaba salidas de un build muerto. Esta pata evita que vuelva, en este o en
// cualquier otro almacén nuevo, sin necesidad de abrir el teléfono.
const CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const DEROGADO = [
  'e14-diag-v1',
  'guardarCorridaEvidencia',
  'listarCorridasEvidencia',
  'mereceEvidencia',
  'cabeceraEvidencia',
  'PanelEvidencia',
  'TOPE_EVIDENCIA',
];
const DBS_PERMITIDAS = new Set([
  'tamiz-moldes-v1', // biblioteca de moldes: definición de reglas, sin dato de documento
  'e14-jornada-v1',  // archivo del turno: SALIDA consultable, jamás fuente de verdad
  'keyval-store',    // caché de tesseract.js (./spa.traineddata): modelo, no documento
  'molde-studio',    // laboratorio de autoría: el papel fuente se necesita PARA calibrar;
                     // `pruebas.resultadoJson` es salida histórica, no alimenta un veredicto nuevo
  'e14-obs',         // métricas y errores (tope 500, TTL 30 d). Riesgo residual: el tipo
                     // `datos` admite Record<string, unknown> — por eso el texto leído no
                     // puede añadirse aquí, lo corteja esta misma guarda al revisar diffs
]);
// Escritura de lecturas/campos/OCR a localStorage: la forma exacta que tendría una
// caché que sustituye una lectura. Se ancla al patrón, no al archivo, para que una
// app nueva no se salte la regla por renombrada.
const ESCRITURA_LECTURAS = /\.setItem\(\s*[^,)]+,\s*JSON\.stringify\(\s*[\w.$[\]]*(resumen|campos|lecturas?|ocr)/i;

for (const ruta of tracked) {
  if (!CODIGO.test(ruta)) continue;
  if (/(\.next|node_modules|[/\\]dist[/\\]|\.d\.ts$)/.test(ruta)) continue;
  let texto;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    continue;
  }
  for (const ident of DEROGADO) {
    // La lista vive en este archivo: sin esta exclusión la guarda se caza a sí
    // misma y el gate deja de ser señal.
    if (ruta === 'scripts/verificar-dato-personal.mjs') break;
    if (texto.includes(ident)) {
      fallos.push(`memoria de documento derogada (regla 6 de AGENTS.md): '${ident}' en ${ruta}`);
    }
  }
  if (!/indexedDB\.open\(/.test(texto)) continue;
  // El nombre del almacén suele vivir en una constante (`DB_NOMBRE`), no en el
  // literal de `open`, así que se recogen las dos formas.
  const nombres = new Set();
  for (const m of texto.matchAll(/indexedDB\.open\(\s*['"`]([^'"`]+)['"`]/g)) nombres.add(m[1]);
  for (const m of texto.matchAll(/const\s+(?:DB_NOMBRE|DB_NAME|NOMBRE_DB)\s*=\s*['"`]([^'"`]+)['"`]/g)) nombres.add(m[1]);
  for (const n of nombres) {
    if (!DBS_PERMITIDAS.has(n)) {
      fallos.push(
        `almacén IndexedDB nuevo sin autorizar: '${n}' en ${ruta}. Regla 6: si guarda dato de documento, no se hace; ` +
          `si es legítimo (molde/configuración), se añade a DBS_PERMITIDAS con su causa escrita.`,
      );
    }
  }
  if (ESCRITURA_LECTURAS.test(texto)) {
    fallos.push(`persistencia de lecturas del OCR (regla 6 — memoria que sustituye una lectura): ${ruta}`);
  }
}

// --- 5. MOLDE DISTRIBUIDO, SIN PAPEL DENTRO (regla 6 del criterio) ---
// `paginasRef` —y su `votosRef`— es autoría de Studio: punteros a imágenes del
// documento, rutas a sidecars de OCR locales y palabras literales del papel.
// No forma parte del contrato compartido, así que ningún `.molde.json` del
// índice puede traerla. El criterio es ESTRUCTURAL (la clave presente), porque
// ESCRITURA_LECTURAS casa solo contra identificadores `resumen|campos|lecturas?|ocr`
// y un `JSON.stringify(molde)` genónico le pasa desapercibido. Mismo criterio que
// `herramientas/validar_finales.ts` (`sinPaginasRef`) y `calibrar_finales.py`.
// Límite: se itera `git ls-files`; los moldes de `apps/tamiz/public/dev-fixtures/`
// están gitignoreados (.gitignore:104,114) y quedan fuera de esta pata.
const CLAVE_AUTORIA = /"(paginasRef|votosRef)"\s*:/;
for (const ruta of tracked) {
  if (!/\.molde\.json$/.test(ruta)) continue;
  let texto;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    continue;
  }
  const m = CLAVE_AUTORIA.exec(texto);
  if (m) {
    fallos.push(
      `molde distribuido con autoría de Studio ('${m[1]}' en ${ruta}): re-exporta el molde saneado desde Studio.`,
    );
  }
}

// --- 5b. GEOMETRÍA DE REFERENCIA, AUDITADA (excepción de 2026-12-05) ---
// `geometriaRef` (plan `stoic-lake-swan` F1) es la EXCEPCIÓN deliberada a la pata 5:
// los rótulos de la PLANTILLA que Studio derivó de su hoja de referencia, ya sin
// punteros a imagen ni sidecar. Distribuida SÍ puede ir (el arnés del teléfono la
// necesita para no extrapolar); commiteada en el índice es un riesgo distinto — si la
// hoja de referencia se fotografió rellena, ahí dentro hay nombres y cifras reales.
// Por eso la clave no pasa desapercibida: solo pueden traerla los archivos listados,
// con su causa escrita al lado.
const CLAVE_GEOMETRIA_REF = /"geometriaRef"\s*:/;
const GEOMETRIA_REF_PERMITIDA = new Set([
  // vacío a 2026-12-05: ningún `.molde.json` del índice trae geometría de referencia.
]);
for (const ruta of tracked) {
  if (!/\.molde\.json$/.test(ruta)) continue;
  let texto;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    continue;
  }
  if (CLAVE_GEOMETRIA_REF.test(texto) && !GEOMETRIA_REF_PERMITIDA.has(ruta)) {
    fallos.push(
      `molde commiteado con 'geometriaRef' (${ruta}): el OCR de la referencia solo viaja en moldes importados por el operario; si este archivo es plantilla limpia, añade la ruta a GEOMETRIA_REF_PERMITIDA con su causa.`,
    );
  }
}

if (fallos.length) {
  console.error(`\n✗ Privacidad V6: ${fallos.length} infracción(es) sobre ${tracked.length} archivos rastreados\n`);
  for (const f of fallos) console.error('  · ' + f);
  console.error('\nSolución: sacar el archivo del repo y trabajar con un documento SINTÉTICO');
  console.error('(nombres, cédulas y fechas inventados). Regla y contexto: AGENTS.md, regla V6.\n');
  process.exit(1);
}

console.log(`✓ Privacidad V6: ${tracked.length} archivos rastreados, ${leidos} de texto revisados, 0 infracciones`);
