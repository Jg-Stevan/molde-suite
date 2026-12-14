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

// sha256 de los seriales impresos del acta E-14 real (las dos páginas). Como las cédulas, por
// hash: la lista no revela el número. Por qué están aparte (2026-12-05): tienen 15 dígitos y el
// patrón de cédulas mira rachas de 8 a 10, así que la guarda NO podía verlos ni antes ni con la
// lista antigua —el agujero era la ventana de longitud, no el inventario.
const DOCUMENTOS_PROHIBIDOS = new Set([
  '3a4510fe94b11a8e2499c16b79bed7985d43989588d11dbab3525b9da82abeda',
  'f3bb273a1801da51c742609bbd1c94248cd89048e8b119ef5c42382655a3f5b5',
]);

// Candidatos de un texto: racha de dígitos suelta O grupo con puntos/espacios de miles,
// siempre reducido a dígitos puros antes de hashear. Por qué (2026-12-03): el patrón
// `(?<![\d.])\d{8,10}(?![\d.])` no ve NUNCA una cédula escrita `1.098.234.567` — los
// puntos de miles rompen la racha y el lookbehind la descarta. Medido: así pasó la
// guarda por encima de un documento impreso en un fixture durante semanas.
//
// LO QUE A PROPOSITO NO SE BLACKLISTEA: los valores del LOTE DE PRUEBAS del dueño
// (nombre, documento, teléfono impresos en las hojas VAR A/B/C). Comprobado el 2026-12-03
// contra los valores leídos por el motor: son datos DE MUESTRA inventados para el papel de
// ensayo (documento correlativo de 10 dígitos, teléfono de prefijo reserva, nombre
// genérico), no datos de un particular. Meterlos en la lista roja rompería el CI con los
// `gt-campos.mjs` y los tests del arnés, que son precisamente sintéticos. La regla sigue
// siendo no transcribir lo que dice el papel —por eso este comentario describe la FORMA y no
// copia los números—; la guarda solo castiga lo que se sabe real.
function candidatosDe(texto) {
  const out = new Set();
  for (const m of texto.matchAll(/(?<![\d.])\d{8,10}(?![\d.])/g)) out.add(m[0]);
  for (const m of texto.matchAll(/(?<!\d)\d{11,20}(?!\d)/g)) out.add(m[0]);
  for (const m of texto.matchAll(/\d{1,3}(?:[ .]\d{2,4}){1,4}/g)) {
    const d = m[0].replace(/[ .]/g, '');
    if (d.length >= 7) out.add(d);
  }
  return out;
}

const TEXTO = /\.(md|json|jsonc|ts|tsx|js|jsx|mjs|cjs|txt|html|yml|yaml|css|py|sql|diff|csv)$/i;

// Anclada a la RAÍZ del repo (auditoría F6-001): `git ls-files` respeta el cwd,
// y desde `apps/<app>` (predev/prebuild) solo vería esa app. Resolvemos la raíz
// y corremos ahí, para que la guarda sea idéntica en CI y en local.
const RAIZ_REPO = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
}).trim();

// Las rutas de `git ls-files` son relativas a la raíz: todo el resto del script
// lee con esas rutas, así que nos movemos a la raíz una sola vez.
process.chdir(RAIZ_REPO);

const tracked = execFileSync('git', ['ls-files', '-z'], {
  encoding: 'utf8',
  cwd: RAIZ_REPO,
})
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
  const encontradas = new Set();
  for (const cand of candidatosDe(texto)) {
    const h = createHash('sha256').update(cand).digest('hex');
    if (CEDULAS_PROHIBIDAS.has(h)) encontradas.add('cédula real de un jurado');
    if (DOCUMENTOS_PROHIBIDOS.has(h)) encontradas.add('serial del acta E-14 real');
  }
  for (const c of encontradas) {
    fallos.push(`${c} publicado en ${ruta}`);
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
  'e14-jornada-v1',  // (LEGADA — inventario P1) nombre viejo del turno: la migración la lee,
                     // copia sus registros y la borra; jamás se crea nueva
  'tamiz-jornada-v1', // archivo del turno: SALIDA consultable, jamás fuente de verdad
                      // (renombrada desde e14-jornada-v1, misma causa)
  'tamiz-entregas-pendientes-v1', // salida de entrega GLPI aprobada para la demo, nunca leída por el motor
  'keyval-store',    // caché de tesseract.js (./spa.traineddata): modelo, no documento
  'molde-studio',    // laboratorio de autoría: el papel fuente se necesita PARA calibrar;
                     // `pruebas.resultadoJson` es salida histórica, no alimenta un veredicto nuevo
  'e14-obs',         // (LEGADA — inventario P2) nombre viejo del buffer obs; ya no se crea
  'tamiz-obs',       // métricas y errores (tope 500, TTL 30 d). Riesgo residual: el tipo
                     // `datos` admite Record<string, unknown> — por eso el texto leído no
                     // puede añadirse aquí, lo corteja esta misma guarda al revisar diffs
                     // (renombrada desde e14-obs, misma causa)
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
    if (n === 'tamiz-entregas-pendientes-v1' && ruta !== 'apps/tamiz/src/lib/documento/destino/cola.ts') {
      fallos.push(`acceso fuera de la frontera de entrega GLPI: ${ruta}`);
    }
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

// --- 5. MOLDE DISTRIBUIDO, SIN PUNTEROS DE LA MÁQUINA DE AUTORÍA (regla 6 y V6) ---
// `paginasRef` viaja SOLO en su forma portable: `{pagina, votosRef}` de rótulos
// declarados del propio molde. `imagen`, `imagenHash` y `ocrRef` atan el JSON a un
// disco concreto y a la hoja del dueño, y Tamiz los rechaza al importar. El criterio
// es ESTRUCTURAL (la clave presente), porque ESCRITURA_LECTURAS casa solo contra
// identificadores `resumen|campos|lecturas?|ocr` y un `JSON.stringify(molde)`
// genónico le pasa desapercibido. Mismo criterio que `importar.ts` (`traeAutoria`).
// Límite: se itera `git ls-files`; los moldes de `apps/tamiz/public/dev-fixtures/`
// están gitignoreados (.gitignore:104,114) y quedan fuera de esta pata.
const PUNTERO_DE_AUTORIA = /"(imagen|imagenHash|ocrRef)"\s*:/;
for (const ruta of tracked) {
  if (!/\.molde\.json$/.test(ruta)) continue;
  let texto;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    continue;
  }
  const m = PUNTERO_DE_AUTORIA.exec(texto);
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
  // Plantilla del contrato autorada sobre la hoja de firmas VACÍAS (-03): sus 9 votos son
  // rótulos DECLARADOS del formato (título, etiquetas, firmas), sin lectura de dato
  // personal. El arnés del A56 la necesita para no extrapolar (plan v2.7, Fase C).
  'packages/scanner-core/src/contract/__fixtures__/recibo_pago.molde.json',
  // Catálogo empaquetado (2026-12-09): sus 7 votos son rótulos impresos del recibo
  // («N.º Recibo:», «Forma de pago:», «La suma de:»…), leídos de la hoja de referencia con
  // las firmas vacías. Viajan porque `votosRefPorPaginaDe` solo mira `geometriaRef`: sin la
  // clave, el arnés del teléfono queda ciego de votos y no reubica el pie de página.
  'apps/tamiz/public/moldes/recibo_pago_copia.molde.json',
  // Biblioteca demo del Studio estático (2026-12-13): copia exacta del anterior,
  // sembrada por `demo-estatico.ts` en Pages. Mismos 9 rótulos declarados, cero
  // lecturas de documento.
  'apps/molde-studio/public/moldes/recibo_pago.molde.json',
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
// --- 6. MEMORIA DEL PAPEL EN PROSA Y MOLDES (medido 2026-12-04, auditoría #42) ---
// La lista negra por sha256 solo castiga lo que YA se sabe real; el lote de pruebas del
// dueño está excluido a propósito (comentario de `candidatosDe`). Pero la regla del dueño
// es más estricta que la lista: «nada de escribir números de cédula ni nombres de
// particulares, NI COMO EJEMPLO». Medido: un `nota` de molde con el documento impreso
// («Acepta CC 1.098.234.567 / 79.884.120») y ocho líneas del log copiando lo que decía la
// hoja pasaron por encima de la guarda durante semanas, porque ningún patrón de FORMA es
// usable — 29 coincidencias en 96 markdown y casi todas eran sha, timestamps o bytes.
//
// La versión precisa cuesta cero falsos: el GT curado es la lista canónica de lo que dice
// el papel, así que sus VALORES no pueden aparecer en un `.md` ni en un `.molde.json`. El
// código y los tests sí pueden usarlos (son fixtures declarados), la prosa y la definición
// de un molde no: ahí el valor se transcribe PARA que lo lea una persona, que es justo lo
// prohibido. Los marcadores `<campo>` son la forma correcta de referirse al dato.
const PROSA = /\.(md|markdown)$/i;
const MOLDE = /(\.molde|\.spec)\.json$/i;
try {
  const { GT_CAMPOS } = await import(new URL('./entrega/estructura/src/gt-campos.mjs', import.meta.url).href);
  const valores = new Set();
  for (const campos of Object.values(GT_CAMPOS)) {
    for (const v of Object.values(campos)) {
      if (typeof v !== 'string') continue;
      // Nombres de 2+ palabras y números de documento/IBAN: lo identificable. Los rótulos
      // de plantilla («RECIBO DE PAGO») no son dato de una persona.
      for (const m of v.matchAll(/[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}(?:\s+(?:de\s+|del\s+|la\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}){1,4}/g)) {
        if (m[0].length >= 6) valores.add(m[0]);
      }
      for (const m of v.matchAll(/\d{1,3}(?:[ .]\d{2,4}){1,4}|\d{7,11}\b/g)) {
        const d = m[0].replace(/\D/g, '');
        if (d.length < 7 || d.length > 12) continue;
        // Secuencias triviales NO son dato identificante: `123456789` es el valor de relleno
        // del lote y también lo que escribe cualquiera en una whitelist de dígitos. Medido:
        // sin esta exclusión la guarda marcaba `"whitelist": "0123456789"` del acta y su
        // mención en el plan, dos falsos positivos que enseñan a ignorar el gate.
        if (/^(\d)\1+$/.test(d)) continue;
        let asc = true; let desc = true;
        for (let i = 1; i < d.length; i++) {
          const a = +d[i - 1]; const b = +d[i];
          if ((b - a + 10) % 10 !== 1) asc = false;
          if ((a - b + 10) % 10 !== 1) desc = false;
        }
        if (asc || desc) continue;
        valores.add(m[0]); valores.add(d);
      }
      for (const m of v.matchAll(/\bES\d{2}[ ]?\d{4}[ ]?\d{4}[ ]?\d{2}[ ]?\d{10}\b/gi)) {
        valores.add(m[0]); valores.add(m[0].replace(/[ ]/g, ''));
      }
      // FORMAS que el corte de 7 dígitos NO ve y que son dato del papel (medido
      // 2026-12-04): «1.250,00 €» son 6 dígitos y la cantidad en letras no tiene ningún
      // dígito. Sin esto la guarda pasaba por encima del `nota` de un molde versionado y
      // de cuatro `.md` que citaban el importe de la hoja.
      for (const m of v.matchAll(/\d{1,3}(?:\.\d{3})+,\d{2}/g)) {
        valores.add(m[0]); valores.add(m[0].replace(/\D/g, ''));
      }
      for (const m of v.matchAll(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g)) valores.add(m[0]);
      for (const m of v.matchAll(/\b\d{1,2} de [A-Za-záéíóúñ]+ de \d{4}\b/gi)) valores.add(m[0]);
      if (/\b(euros?|céntimos?|centavos?)\b/i.test(v)) {
        // Ventanas de TRES palabras: «mil doscientos cincuenta» es la transcripción, y una
        // ventana corta evita que un giro común del idioma («de la empresa») se cuele.
        const pals = v.split(/\s+/).filter((p) => /^[A-Za-záéíóúñÁÉÍÓÚÑ]+$/.test(p));
        for (let i = 0; i + 3 <= pals.length; i++) valores.add(pals.slice(i, i + 3).join(' '));
      }
    }
  }
  for (const ruta of tracked) {
    if (!PROSA.test(ruta) && !MOLDE.test(ruta)) continue;
    let textoArchivo;
    try { textoArchivo = readFileSync(ruta, 'utf8'); } catch { continue; }
    // Se cuenta y se clasifica, NUNCA se imprime el valor: una guarda que escribe el
    // nombre en el log del CI replica la infracción que viene a cazar.
    let nombres = 0; let numeros = 0; let texto = 0;
    for (const v of valores) {
      if (v.length < 6 || !textoArchivo.includes(v)) continue;
      // Un IBAN tiene letras pero no es un nombre: se clasifica por la forma, no por el
      // primer carácter. Y la cantidad en letras («mil doscientos cincuenta») no es ni lo
      // uno ni lo otro: es TEXTO del papel, que es la clase que esta ronda se colaba.
      if (/\d/.test(v) && !/[A-Za-z]{3}/.test(v)) numeros++;
      else if (/^[a-záéíóúñ]/.test(v)) texto++;
      else nombres++;
    }
    if (nombres || numeros || texto) {
      fallos.push(
        `dato del papel transcrito en ${ruta}: ${nombres} nombre(s), ${numeros} numero(s) y ${texto} fragmento(s) de texto del lote impreso. ` +
        `Regla del dueño: ni cédulas ni nombres en docs «ni como ejemplo»; se describe la FORMA o se usa el marcador \`<id_de_campo>\`.`,
      );
    }
  }
} catch (e) {
  fallos.push(`guarda de prosa no pudo cargar el GT curado (${e.message}) — el gate deja de ser señal, revisar ruta`);
}

if (fallos.length) {
  console.error(`\n✗ Privacidad V6: ${fallos.length} infracción(es) sobre ${tracked.length} archivos rastreados\n`);
  for (const f of fallos) console.error('  · ' + f);
  console.error('\nSolución: sacar el archivo del repo y trabajar con un documento SINTÉTICO');
  console.error('(nombres, cédulas y fechas inventados). Regla y contexto: AGENTS.md, regla V6.\n');
  process.exit(1);
}

console.log(`✓ Privacidad V6: ${tracked.length} archivos rastreados, ${leidos} de texto revisados, 0 infracciones`);
