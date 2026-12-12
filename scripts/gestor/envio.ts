// Escaneo → clasificación → GLPI (2026-12-09). El eslabón que convierte una foto de
// papel en trabajo del gestor, y lo hace en tres pasos con dueño propio cada uno:
//
//   1. EL ARNÉS dice si el papel vale. Se invoca como subprocess (`Bun.spawnSync`)
//      sobre `scripts/verificar-impresos.ts`, que es WIP de otra mano: aquí no se
//      importa ni se le pide más de lo que ya publica (`--imagenes --molde --texto --json`).
//   2. EL DICCIÓNARIO dice a quién es. `resolverDestino(db, tipo, campos)` casa la
//      lectura con la empresa simulada y devuelve cliente + carpeta destino.
//   3. EL GESTOR recibe el ticket. Por defecto un shim local en puerto efímero, mismo
//      contrato V1 que un GLPI v10 real; con `GLPI_URL` + `GLPI_ACCESS_TOKEN` se envía a un
//      GLPI 12 real por su API HL. Idempotente por nombre (`tipo · número · cliente`), como
//      `ciclo.ts`, en ambos modos.
//
//   bun scripts/gestor/envio.ts --imagen <archivo|carpeta>
//                               [--tipo <recibo_pago|comprobante_entrega>]
//                               [--db <ruta>] [--escribir] [--simular]
//
// CIERRE (H4, 2026-12-11): el ticket de un papel `ENVIADA` ya no se «crea o actualiza» a
// secas — se CIERRA. Matriz por estado del ticket homónimo (`tipo · número · cliente`):
//   · abierto (`status < 5`)  → deduplica el adjunto por nombre de hoja y PATCH
//                              `{content, status: 5}` (Solved).
//   · cerrado (`status >= 5`) → no-op: reescanear un papel ya cerrado no lo reabre.
//   · ausente                 → AUTO-SANACIÓN (D2): crea el ticket ya `status: 5` y lo
//                              adjunta, contado aparte de los cerrados de un pedido previo.
// Así el flujo tolera correr `pedidos.ts` antes (cierra lo pre-creado) o sin él (auto-sana).
//
// `--simular` (2026-12-11): prepara el pipeline de GLPI SIN depender de que la foto pase el
// control de calidad del arnés. En vez de invocar `verificar-impresos.ts`, fabrica hojas
// `ENVIADA` a partir de los números del diccionario (`nota='generados 03-GENERADOS'`) y
// recorre la MISMA matriz de cierre. El contenido del ticket se marca SIMULACIÓN y solo se
// admite contra el shim (se rechaza con `GLPI_URL`+token) para no ensuciar un GLPI real con
// papel falso. La ruta real (arnés) no se toca: aquí no se fuerza ningún veredicto de papel
// genuino — eso está prohibido (regla del dueño). Sirve para verificar el cierre de punta a
// punta antes de pasar a Tamiz con fotos reales.
//
// LA REGLA DEL DUEÑO (2026-12-10): al gestor solo va papel `ENVIADA` — completo y legible.
// Un ticket vuelve humana una duda que aún no existe, así que cualquier otro veredicto, o un
// destino que no resuelve, se imprime y se acabó: nunca se toca el gestor. El veredicto se
// reporta TAL CUAL lo dio el arnés; aquí no se recomputa ni se fuerza.
//
// El gate de escritura es el de `ciclo.ts` (H5): la base tiene que llevar el sello de
// demo de `base.ts --crear`, o pedir `EMPRESA_DEMO=1`/`--escribir` a mano. Importa
// porque arrancar el shim NO es inocuo (añade columnas GLPI-nativas a `ticket`): en
// modo seco ni se arranca, y «se abriría/actualizaría» se responde leyendo la tabla en
// solo-lectura.
//
// El tipo del papel se INFIERE de la ruta porque el banco del dueño ya viene nombrado
// (`01-RECIBO-DE-PAGO/`, `03-GENERADOS/<tipo>/`): pedir `--tipo` para cada hoja sería
// pelear contra el orden de las carpetas, no a favor suyo.

import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Database } from 'bun:sqlite';
import { iniciarShim } from './glpi-shim.ts';
import { crearCliente, type ClienteGlpi } from './glpi-client.ts';
// `crearClienteHl` (API HL de GLPI 12, `/api.php/v2.3`, Bearer) se toma DEL MÓDULO y no con
// un import nombrado, a propósito: mientras ese export no exista, `import { crearClienteHl }`
// rompe el ENLACE del módulo entero y `bun test` de los helpers puros cae con SyntaxError.
// Enlazado por namespace el enlace pasa, `tsc` sigue denunciando el export ausente (señal
// debida) y el fallo solo aparece si de verdad se pide un GLPI real. Mismo contrato
// `ClienteGlpi`, así que el bloque de ticketeo no sabe a cuál de los dos llama.
import * as glpiCliente from './glpi-client.ts';
import { RUTA_DB, abrir, esBaseDemo } from '../empresa/base.ts';
import { IDENTIFICADORES_POR_TIPO, MOLDE_POR_TIPO, RUTA_FIXTURES } from '../empresa/molde.ts';
import { resolverDestino, contextoDelCliente, type Resolved, type ContextoCliente } from '../empresa/diccionario.ts';

const ARNES = join(import.meta.dir, '..', 'verificar-impresos.ts');

// ── helpers puros (los fija `envio.test.ts`; nada de subprocess ni de base aquí) ──

/** De qué papel hablamos, por el NOMBRE DE LA CARPETA. `--tipo` gana (lo resuelve el
 *  main); esto es el camino por defecto, y devuelve `null` antes que adivinar: un tipo
 *  inventado clasifica el papel contra el molde equivocado y ticketea a otro cliente. */
export function inferirTipo(ruta: string): string | null {
  // Separadores normalizados y minúsculas: el banco del dueño usa mayúsculas en las
  // carpetas raíz (`01-RECIBO-DE-PAGO`) y minúsculas bajo `03-GENERADOS/<tipo>/`.
  const p = ruta.replace(/\\/g, '/').toLowerCase();
  if (p.includes('01-recibo-de-pago')) return 'recibo_pago';
  if (p.includes('02-recibo-de-entrega')) return 'comprobante_entrega';
  const ancla = '03-generados/';
  const i = p.lastIndexOf(ancla);
  if (i >= 0) {
    const segmento = p.slice(i + ancla.length).split('/')[0];
    // La clave es la del MOLDE, no la de la carpeta: si el nombre no es un tipo que
    // tengamos (p. ej. un acta), no hay molde con el que clasificar.
    const tipo = Object.keys(MOLDE_POR_TIPO).find((k) => k.toLowerCase() === segmento);
    if (tipo) return tipo;
  }
  return null;
}

/** Nombre determinista del ticket (mismo patrón que `ciclo.ts`: `<tipo> · <id> · <campo>`).
 *  Es la clave de idempotencia: reescanear el mismo papel actualiza, no duplica. */
export function nombreTicket(tipo: string, numero: string, clienteId: string): string {
  return `${tipo} · ${numero} · ${clienteId}`;
}

/** De la acta del arnés a un mapa `id → valor`. Solo sobreviven los strings con
 *  contenido: las firmas vienen como `true`/`false` y los campos sin lectura como
 *  `null`, y ninguno de los dos es un dato que se pueda guardar en el diccionario ni
 *  escribir en el ticket como si fuera leído. */
export function extraerCampos(filas: { id: string; valor: unknown }[]): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const f of filas) {
    if (!f || typeof f.valor !== 'string') continue;
    if (f.valor.trim() === '') continue;
    campos[f.id] = f.valor;
  }
  return campos;
}

/** ¿Merece ticket? Solo el veredicto `ENVIADA`, que es el estado que `veredictoDeResumen`
 *  reserva para el papel completo y legible. A propósito NO se usa `archivable`: esa bandera
 *  es `procedeArchivadoAutomatico` (`status !== 'ENVIADA'`), la política de Tamiz para no
 *  perder la FOTO cuando el documento NO se guardó solo — como admisión dejaba fuera justo el
 *  documento válido. `undefined` (JSON viejo u hoja con `error`) tampoco cuele. */
export function esValida(salida: { veredicto?: string; archivable?: boolean }): boolean {
  return salida.veredicto === 'ENVIADA';
}

// ── lo que de verdad escribe el arnés en `--json` ──────────────────────────────

/** `verificar-impresos.ts` publica un OBJETO `{ totales, imagenes }` con claves
 *  snake_case, y `campos[].valor` solo aparece con `--texto` (por eso se lo pasa). Se
 *  declara aquí lo que se consume; el resto del informe se ignora. */
type ArnJson = {
  carpeta?: string;
  carpeta_rel?: string;
  archivo?: string;
  veredicto?: string | null;
  archivable?: boolean;
  desenlace?: {
    regla?: string[];
    ausentes?: { id?: string }[];
    inciertos?: { id?: string }[];
    firmasPendientes?: { id?: string }[];
  } | null;
  fallos?: string[];
  campos?: { id?: string; estado?: string; valor?: unknown }[];
};

/** La hoja ya legible para este script: lo del arnés, con sus nombres normalizados. */
type Hoja = {
  archivo: string;
  carpeta: string;
  veredicto: string;
  archivable: boolean;
  desenlace: string;
  fallos: string[];
  campos: { id: string; estado: string; valor: unknown }[];
};

function etiquetaDesenlace(d: ArnJson['desenlace']): string {
  if (!d) return '—';
  const partes: string[] = [];
  if (d.regla?.length) partes.push(`regla: ${d.regla.join(', ')}`);
  if (d.ausentes?.length) partes.push(`ausentes ${d.ausentes.length}`);
  if (d.inciertos?.length) partes.push(`inciertos ${d.inciertos.length}`);
  if (d.firmasPendientes?.length) partes.push(`firmas pendientes ${d.firmasPendientes.length}`);
  return partes.length ? partes.join(' · ') : 'sin desenlace';
}

/** `null` si el JSON no se puede leer como lista de hojas. Un array pelado también se
 *  acepta: el arnés ha cambiado de forma antes y no queremos romper el flujo por eso. */
function hojasDelArnes(texto: string): Hoja[] | null {
  let dato: unknown;
  try {
    dato = JSON.parse(texto);
  } catch {
    return null;
  }
  const lista = Array.isArray(dato) ? dato : (dato as { imagenes?: unknown }).imagenes;
  if (!Array.isArray(lista)) return null;
  const hojas: Hoja[] = [];
  for (const crudo of lista) {
    const h = (crudo ?? {}) as ArnJson;
    hojas.push({
      archivo: String(h.archivo ?? ''),
      // Con `--imagenes` el arnés fija `carpeta` a «agente» (no dice nada); el tramo
      // relativo del directorio sí distingue dos papeles con el mismo nombre de archivo.
      carpeta: String(h.carpeta_rel ?? h.carpeta ?? ''),
      veredicto: String(h.veredicto ?? (h.archivable === true ? 'ARCHIVABLE' : '—')),
      archivable: h.archivable === true,
      desenlace: etiquetaDesenlace(h.desenlace),
      fallos: Array.isArray(h.fallos) ? h.fallos.map(String) : [],
      campos: (Array.isArray(h.campos) ? h.campos : [])
        .map((c) => ({ id: String(c?.id ?? ''), estado: String(c?.estado ?? ''), valor: c?.valor }))
        .filter((c) => c.id !== ''),
    });
  }
  return hojas;
}

// ── subprocess del arnés ────────────────────────────────────────────────────────

/** Corre el arnés sobre UNA carpeta y devuelve sus hojas.
 *
 *  El código de salida del arnés NO decide nada aquí: sale 1 cuando alguna hoja trae
 *  `fallos`, y eso es justo el reporte válido de este flujo (papel inválido = reporte).
 *  El fallo real es no tener JSON que parsear, y se dice con la cola de stderr. */
function hojasDeCarpeta(dir: string, rutaMolde: string, rutaJson: string): Hoja[] {
  const r = Bun.spawnSync({
    cmd: [process.execPath, ARNES, '--imagenes', dir, '--molde', rutaMolde, '--texto', '--json', rutaJson],
  });
  const texto = existsSync(rutaJson) ? readFileSync(rutaJson, 'utf8') : '';
  const hojas = texto ? hojasDelArnes(texto) : null;
  if (!hojas) {
    const cola = (r.stderr.toString('utf8').trim() || r.stdout.toString('utf8').trim()).split('\n').slice(-6).join('\n');
    throw new Error(
      `el arnés no devolvió JSON en ${rutaJson} (exit ${r.exitCode})\n${cola ? `${cola}\n` : ''}` +
        `  ábrelo a mano: bun ${ARNES} --imagenes "${dir}" --molde "${rutaMolde}" --texto`,
    );
  }
  return hojas;
}

// ── simulación (--simular): hojas que NO pasan por el arnés ──────────────────────

/** Hojas simuladas para preparar el pipeline de GLPI sin depender del control de calidad.
 *  Cada hoja lleva el veredicto `ENVIADA` y su identificador toma el valor de una fila del
 *  diccionario (`nota='generados 03-GENERADOS'`), así `resolverDestino` casa el cliente y la
 *  matriz de cierre corre igual que con papel real. PURA: no abre la base, no ejecuta OCR,
 *  no toca el arnés. `filas` cicla cuando hay más imágenes que números. El contenido del
 *  ticket se marca SIMULACIÓN en `contenidoTicket` (aquí solo se arma la hoja). */
export function hojasSimuladas(
  imagenes: string[],
  filas: { campo_id: string; valor: string }[],
): Hoja[] {
  if (!filas.length) return [];
  return imagenes.map((img, i) => {
    const fila = filas[i % filas.length]!;
    return {
      archivo: basename(img),
      carpeta: 'SIMULACIÓN',
      veredicto: 'ENVIADA',
      archivable: false,
      desenlace: 'simulada — no pasó por el arnés (preparación del pipeline GLPI)',
      fallos: [],
      campos: [
        { id: fila.campo_id, estado: 'ok', valor: fila.valor },
        { id: 'titulo', estado: 'ok', valor: 'Papel de prueba (simulado)' },
        { id: 'importe', estado: 'ok', valor: '0,00 € (simulado)' },
      ],
    };
  });
}

// ── contenido del ticket ────────────────────────────────────────────────────────

/** La fecha se busca por nombre porque no todos los moldes la llaman igual
 *  (`fecha_pago`/`fecha_emision`), y un ticket fechado con el campo equivocado es peor
 *  que un ticket sin fecha: parece dato leído y no lo es. */
function fechaDe(campos: Record<string, string>): string | undefined {
  for (const clave of ['fecha_pago', 'fecha_emision', 'fecha']) {
    if (campos[clave]) return `${clave}=${campos[clave]}`;
  }
  const clave = Object.keys(campos).find((c) => c.includes('fecha'));
  return clave ? `${clave}=${campos[clave]}` : undefined;
}

/** El ticket lleva la LECTURA COMPLETA, no un resumen: la evidencia es lo que el motor
 *  midió campo por campo, y sin ella el ticket pide una revisión que nadie puede hacer.
 *  Cada campo declara su ORIGEN: `ocr` (lo leyó el arnés), `diccionario` (lo completó el
 *  maestro tras el veredicto — H6) o `simulación` (hoja de `--simular`). Un dato del
 *  diccionario jamás se disfraza de lectura. */
function contenidoTicket(
  hoja: Hoja,
  campos: Record<string, string>,
  destino: Resolved,
  numero: string,
  contexto?: ContextoCliente,
  simulacion?: boolean,
): string {
  const lineas: string[] = [];
  if (simulacion) {
    lineas.push(
      '*** SIMULACIÓN — esta hoja NO pasó por el arnés ni por el control de calidad. ***',
      'Veredicto y lectura sintéticos: preparación del pipeline de GLPI sobre el shim.',
      '',
    );
  }
  lineas.push(
    `Papel: ${hoja.archivo} (${hoja.carpeta || 'sin carpeta'})`,
    `Veredicto del arnés: ${hoja.veredicto}`,
    `Desenlace: ${hoja.desenlace}`,
    `Archivable: ${hoja.archivable ? 'sí' : 'no'}`,
    `Cliente: ${destino.cliente_id} — ${destino.nombre}`,
    `Destino de archivo: ${destino.destino}`,
    `Identificador: ${numero}`,
  );
  const importe = campos['importe'];
  if (importe) lineas.push(`Importe: ${importe}`);
  const fecha = fechaDe(campos);
  if (fecha) lineas.push(`Fecha: ${fecha}`);
  lineas.push('', 'Lectura (evidencia):');
  const origenLectura = simulacion ? 'simulación' : 'ocr';
  const vistos = new Set<string>();
  for (const c of hoja.campos) {
    const valor = typeof c.valor === 'string' ? c.valor : c.valor == null ? '—' : String(c.valor);
    lineas.push(`  ${c.id} [${c.estado}] = ${valor} [origen: ${origenLectura}]`);
    vistos.add(c.id);
  }
  // Campos completados desde el maestro (no leídos): aparecen como evidencia pero con su
  // origen a la vista — nunca como si el OCR los hubiera traído.
  for (const [id, { valor }] of Object.entries(contexto?.completados ?? {})) {
    if (vistos.has(id)) continue;
    lineas.push(`  ${id} [completado] = ${valor} [origen: diccionario]`);
  }
  const conflictos = contexto?.conflictos ?? [];
  if (conflictos.length) {
    lineas.push('', 'Conflicts (lectura ≠ maestro):');
    for (const c of conflictos) lineas.push(`  ${c}`);
  }
  if (hoja.fallos.length) lineas.push('', `Fallos: ${hoja.fallos.join(', ')}`);
  lineas.push(
    '',
    simulacion
      ? 'Simulado por scripts/gestor/envio.ts --simular (independiente del control de calidad de la imagen).'
      : 'Abierto por scripts/gestor/envio.ts desde la imagen escaneada.',
  );
  return lineas.join('\n');
}

// ── modo seco ───────────────────────────────────────────────────────────────────

/** ¿Hay ya un ticket con este nombre? En seco se responde leyendo la tabla en solo
 *  lectura: arrancar el shim para poder PREGUNTAR sería justo lo que el gate prohíbe.
 *  `name` lo añade el shim con su ALTER: una base que nadie ha abierto por el gestor
 *  no tiene la columna y no hay nada que reportar (`glpi_id` sí existe desde el
 *  esquema, así que comprobar esa columna dejaría el modo seco consultando `name` a
 *  ciegas — «no such column»). */
function ticketEnTabla(db: Database, nombre: string): number | null {
  const columnas = new Set(
    (db.prepare("SELECT name FROM pragma_table_info('ticket')").all() as { name: string }[]).map((c) => c.name),
  );
  if (!columnas.has('name') || !columnas.has('glpi_id')) return null;
  const fila = db
    .prepare('SELECT glpi_id FROM ticket WHERE name = ? AND glpi_id IS NOT NULL ORDER BY glpi_id DESC LIMIT 1')
    .get(nombre) as { glpi_id: number } | null;
  return fila ? Number(fila.glpi_id) : null;
}

// ── CLI ─────────────────────────────────────────────────────────────────────────

const arg = (nombre: string): string | undefined => {
  const i = process.argv.indexOf(nombre);
  const v = i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
  // Un valor que empieza por `--` no es un valor (mismo criterio que el arnés).
  return v && !v.startsWith('--') ? v : undefined;
};
const bandera = (nombre: string): boolean => process.argv.includes(nombre);

type Fila = {
  archivo: string;
  hoja: Hoja;
  destino: string;
  ticket: string;
};

async function main(): Promise<void> {
  const imagen = arg('--imagen');
  if (!imagen) {
    console.error('Falta --imagen "<archivo|carpeta>"');
    console.error('  bun scripts/gestor/envio.ts --imagen "…/01-RECIBO-DE-PAGO/real" [--tipo recibo_pago] [--escribir]');
    process.exit(1);
  }
  if (!existsSync(imagen)) {
    console.error(`no existe la ruta: ${imagen}`);
    process.exit(1);
  }

  // El tipo lo manda el argumento; si no, la carpeta. Sin tipo no hay molde y no hay
  // identificadores: clasificar sin él sería adivinar a quién pertenece el papel.
  const tipoArg = arg('--tipo');
  const tipo = tipoArg ?? inferirTipo(imagen);
  if (!tipo || !MOLDE_POR_TIPO[tipo]) {
    console.error(
      tipo
        ? `el tipo '${tipo}' no tiene molde en MOLDE_POR_TIPO (ruta: ${imagen})`
        : `no se puede inferir el tipo de ${imagen}`,
    );
    console.error(`  tipos con molde: ${Object.keys(MOLDE_POR_TIPO).join(', ')} — pásalo con --tipo`);
    process.exit(1);
  }
  const rutaMolde = join(RUTA_FIXTURES, MOLDE_POR_TIPO[tipo].archivo);
  if (!existsSync(rutaMolde)) {
    console.error(`no existe el molde del tipo ${tipo}: ${rutaMolde}`);
    process.exit(1);
  }

  // El arnés solo lee CARPETAS, así que un archivo se resuelve por su directorio padre y
  // su hoja se casa después por nombre (`archivo`).
  const esArchivo = statSync(imagen).isFile();
  const dir = esArchivo ? dirname(imagen) : imagen;
  const hojaPedida = esArchivo ? basename(imagen) : null;

  if (!existsSync(RUTA_DB)) {
    console.error(`no existe la base ${RUTA_DB}`);
    console.error('  créala de DEMO (clientes A1..A5, cero papel real) con:');
    console.error('    bun scripts/empresa/base.ts --crear');
    console.error('  sin base no hay diccionario y ningún papel resuelve destino → todo sería reporte.');
    process.exit(1);
  }
  const db = abrir({ soloLectura: true });
  const simular = bandera('--simular');

  let hojas: Hoja[];
  if (simular) {
    // SIMULACIÓN: el arnés NO se invoca. Las hojas se fabrican `ENVIADA` a partir de los
    // números del diccionario (`generados 03-GENERADOS`) para que el destino resuelva y la
    // matriz de cierre corra igual que con papel real — así el pipeline de GLPI se prepara
    // y verifica SIN depender de que la foto pase el control de calidad.
    let filas = db
      .prepare("SELECT campo_id, valor FROM diccionario WHERE tipo = ? AND nota = 'generados 03-GENERADOS' ORDER BY id")
      .all(tipo) as { campo_id: string; valor: string }[];
    if (!filas.length) {
      // Sin números GEN no se resolvería destino: se intenta con todo el diccionario del tipo
      // (cualquier número registrado) antes que rendirse.
      filas = db.prepare('SELECT campo_id, valor FROM diccionario WHERE tipo = ? ORDER BY id').all(tipo) as
        { campo_id: string; valor: string }[];
    }
    const imagenes = readdirSync(dir)
      .filter((f) => /\.(png|jpe?g)$/i.test(f))
      .sort()
      .map((f) => join(dir, f));
    if (hojaPedida) {
      const idx = imagenes.findIndex((p) => basename(p) === hojaPedida);
      hojas = idx >= 0 ? hojasSimuladas([imagenes[idx]!], filas) : [];
    } else {
      hojas = hojasSimuladas(imagenes, filas);
    }
    if (!hojas.length) {
      console.error(`simulación: no hay imágenes en ${dir} ni filas en el diccionario para ${tipo}`);
      db.close();
      process.exit(1);
    }
    console.log(
      `SIMULACIÓN sobre ${dir} · ${hojas.length} hoja(s) · ${filas.length} número(s) del diccionario — el arnés NO se ejecuta (independiente del control de calidad).`,
    );
  } else {
    // El `--json` del arnés va a un temporal del sistema y se borra al terminar: ningún
    // artefacto del papel se queda dentro del repo (regla V6). El nombre lleva tiempo +
    // azar: dos corridas concurrentes sobre la misma carpeta no pisan el JSON de la otra.
    const rutaJson = join(tmpdir(), `envio-arnes-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
    try {
      console.log(`arnés sobre ${dir} (Tesseract: segundos por hoja)…`);
      hojas = hojasDeCarpeta(dir, rutaMolde, rutaJson);
    } finally {
      rmSync(rutaJson, { force: true });
    }
    if (hojaPedida) {
      // El arnés no sabe leer un archivo suelto: se casa su hoja por nombre.
      hojas = hojas.filter((h) => h.archivo === hojaPedida);
      if (!hojas.length) {
        console.error(`el arnés no devolvió la hoja ${hojaPedida}`);
        process.exit(1);
      }
    }
    if (!hojas.length) {
      console.error(`el arnés no devolvió ninguna hoja de ${dir}`);
      process.exit(1);
    }
  }

  // Gate de escritura (H5, patrón `ciclo.ts`). Sin él: modo seco, se dice qué se
  // habría hecho y no se arranca el shim.
  const puedeEscribir = esBaseDemo(db) || process.env.EMPRESA_DEMO === '1' || bandera('--escribir');
  console.log(
    `base: ${RUTA_DB} · tipo ${tipo} · ${hojas.length} hoja(s) · escritura: ${puedeEscribir ? 'SÍ' : 'NO (seco)'}`,
  );

  type Ticketeable = {
    hoja: Hoja;
    numero: string;
    destino: Resolved;
    imagen: string;
    campos: Record<string, string>;
    contexto: ContextoCliente;
  };
  const filas: Fila[] = [];
  const ticketeables: Ticketeable[] = [];
  // Hojas que VALEN y resuelvan destino, haya gate o no: el resumen final las distingue
  // de «todo quedó en reporte» (medido por el verificador: en seco el mensaje decía que
  // no había nada que ticketear cuando sí lo había, solo cerrado el gate).
  let validasConDestino = 0;

  for (const hoja of hojas) {
    const campos = extraerCampos(hoja.campos);
    const destino = resolverDestino(db, tipo, campos);
    const imagen = join(dir, hoja.archivo);
    const identificador = (IDENTIFICADORES_POR_TIPO[tipo] ?? [])
      .map((id) => (campos[id] ?? '').trim())
      .find((v) => v !== '');

    if (!esValida(hoja)) {
      // Regla del dueño: solo `ENVIADA` llega al gestor; lo demás es reporte y nada más.
      const porQue = `veredicto=${hoja.veredicto || '—'}`
        + (hoja.fallos.length ? ` · fallos: ${hoja.fallos.join(', ')}` : '');
      filas.push({ archivo: hoja.archivo, hoja, destino: `no resuelve (${porQue})`, ticket: 'no ticketea' });
      continue;
    }
    if (!('cliente_id' in destino)) {
      // El papel vale pero nadie sabe a quién es: un ticket a un cliente adivinado es
      // peor que la revisión.
      filas.push({
        archivo: hoja.archivo,
        hoja,
        destino: `no resuelve (${destino.motivo}: ${destino.detalle})`,
        ticket: 'no ticketea',
      });
      continue;
    }

    const nombre = nombreTicket(tipo, identificador ?? '?', destino.cliente_id);
    validasConDestino++;
    if (!puedeEscribir) {
      const previo = ticketEnTabla(db, nombre);
      filas.push({
        archivo: hoja.archivo,
        hoja,
        destino: `${destino.cliente_id} ${destino.nombre} → ${destino.destino}`,
        ticket: previo
          ? `seco (se cerraría el ticket #${previo} «${nombre}») — reejecuta con --escribir`
          : `seco (se abriría y cerraría el ticket «${nombre}») — reejecuta con --escribir`,
      });
      continue;
    }
    const contexto = contextoDelCliente(db, tipo, destino.cliente_id, campos);
    ticketeables.push({ hoja, numero: identificador ?? '?', destino, imagen, campos, contexto });
    filas.push({ archivo: hoja.archivo, hoja, destino: `${destino.cliente_id} ${destino.nombre} → ${destino.destino}`, ticket: '—' });
  }
  db.close();

  if (!validasConDestino) {
    imprimir(filas);
    console.log('\nnada que ticketear: todo el lote quedó en reporte (inválido o sin destino).');
    return;
  }
  if (!puedeEscribir) {
    // Con hojas válidas y destino resuelto pero el gate cerrado: el reporte ya dice
    // «se abriría/actualizaría» hoja por hoja; el resumen no puede llamarlas tocadas.
    imprimir(filas);
    console.log(`\n${validasConDestino} hoja(s) válidas con destino resuelto · en seco NO se toca el gestor (sella la base o reejecuta con --escribir).`);
    return;
  }

  // Rama GLPI: dos destinos posibles, mismo contrato `ClienteGlpi` por debajo.
  //
  // DEFAULT OFFLINE — el SHIM: puerto efímero sobre la MISMA empresa.db (los tickets viven
  // en su tabla `ticket`, como en `ciclo.ts`). El shim abre su propia conexión con escritura:
  // la sonda de arriba ya se cerró para no dejar dos conexiones abiertas. Se queda en el shim
  // también cuando falta SOLO el token: media configuración del entorno no puede mandar
  // tickets a un servidor que quizá no es el que se piensa.
  //
  // GLPI REAL 12 — por entorno: `GLPI_URL` (p. ej. http://localhost:8080/api.php, sin la
  // versión: el cliente añade `/v2.3`) + `GLPI_ACCESS_TOKEN`. Hace falta explícitamente el
  // token porque GLPI 12 ELIMINÓ `apirest.php` y su API nueva HL no admite el viejo
  // `user_token`: solo Bearer. Con los dos, NO se levanta el shim — nada escribe en la
  // empresa.db local en ese modo.
  const urlReal = (process.env.GLPI_URL ?? '').replace(/\/+$/, '');
  const tokenReal = process.env.GLPI_ACCESS_TOKEN ?? '';
  if (simular && urlReal && tokenReal) {
    console.error('--simular sólo contra el shim: no se permite ensuciar un GLPI real con papel sintético.');
    console.error('  Quita GLPI_URL/GLPI_ACCESS_TOKEN para simular sobre la base local, o corre sin --simular contra el real.');
    process.exit(1);
  }
  let shim: ReturnType<typeof iniciarShim> | undefined;
  let glpi: ClienteGlpi;
  if (urlReal && tokenReal) {
    console.log(`\ngestor real en ${urlReal} (API HL)…`);
    glpi = glpiCliente.crearClienteHl({ baseUrl: urlReal, accessToken: tokenReal });
  } else {
    console.log(`\nshim del gestor en puerto efímero sobre ${RUTA_DB}…`);
    shim = iniciarShim({ puerto: 0, dbPath: RUTA_DB });
    glpi = crearCliente({
      baseUrl: `http://127.0.0.1:${shim.port}/apirest.php`,
      userToken: 'token-demo-envio',
    });
  }
  try {
    await glpi.initSession();
    // Idempotencia + CIERRE por nombre (H4). Se lista y se filtra en JS (no se depende del
    // número de opción de búsqueda de cada gestor): `list` existe en el shim y en un GLPI
    // real. Se guarda `status` para la matriz: abierto → cerrar; cerrado → no-op; ausente →
    // auto-sanar. `status` viaja numérico (el shim publica `status_int` sin `expand_dropdowns`).
    const porNombre = new Map<string, { id: number; status: number }>();
    for (const t of (await glpi.list('Ticket')) as { name?: string; id?: number; status?: number }[]) {
      if (t.name != null && t.id != null) {
        const st = Number(t.status);
        porNombre.set(String(t.name), { id: Number(t.id), status: Number.isFinite(st) ? st : 1 });
      }
    }
    // Adjuntar con tolerancia: en el gestor real (HL) no hay endpoint de binarios (medido
    // 2026-12-10), así que el fallo se degrada a aviso; fuera del modo real (shim) NO se
    // perdona — la evidencia binaria es parte del contrato.
    const adjuntar = async (id: number, imagen: string): Promise<void> => {
      try {
        await glpi.attachDocument(id, basename(imagen), readFileSync(imagen));
      } catch (e) {
        if (!(urlReal && tokenReal)) throw e;
        console.warn(`aviso: sin adjunto en el gestor real — ${String((e as Error).message).split('\n')[0]}`);
      }
    };
    for (const t of ticketeables) {
      const nombre = nombreTicket(tipo, t.numero, t.destino.cliente_id);
      const contenido = contenidoTicket(t.hoja, t.campos, t.destino, t.numero, t.contexto, simular);
      const previo = porNombre.get(nombre);
      let accion: string;
      if (previo && previo.status < 5) {
        // ABIERTO → CERRAR. Deduplica el adjunto por nombre de hoja (reescanear el mismo
        // papel no duplica la evidencia) y PATCH `{content, status: 5}` = Solved.
        let yaAdjunto = false;
        try {
          const sub = await glpi.listSubItems(previo.id, 'Document_Item');
          yaAdjunto = sub.some((d) => d && d.filename === basename(t.imagen));
        } catch {
          // Si no se pueden listar los sub-ítems, se intenta adjuntar y el `adjuntar` decide.
        }
        if (!yaAdjunto) await adjuntar(previo.id, t.imagen);
        await glpi.updateTicket(previo.id, { content: contenido, status: 5 });
        accion = `cerrado #${previo.id}${yaAdjunto ? ' · adjunto ya estaba' : ''}`;
      } else if (previo) {
        // CERRADO → no-op: reescanear un papel ya cerrado no lo reabre ni lo duplica.
        accion = `ya cerrado #${previo.id} — sin cambios`;
      } else {
        // AUSENTE → AUTO-SANACIÓN (D2): crear ya `status: 5` (Solved) y adjuntar. Se cuenta
        // aparte de los cerrados de un pedido previo (`pedidos.ts`).
        const id = await glpi.createTicket({
          name: nombre,
          content: contenido,
          // El shim sembró entidades 0/1; un GLPI real recién instalado suele tener SOLO
          // la raíz (id 0) — crear contra una entidad inexistente revienta el envío.
          entities_id: urlReal && tokenReal ? Number(process.env.GLPI_ENTITY_ID ?? 0) : 1,
          status: 5,
          priority: 3,
          urgency: 3,
          impact: 2,
          _users_id_requester: 4,
          _users_id_assign: 2,
          cliente_id: t.destino.cliente_id,
          tipo_documento: tipo,
        });
        await adjuntar(id, t.imagen);
        porNombre.set(nombre, { id, status: 5 });
        accion = `auto-sanado #${id} (creado y cerrado)`;
      }
      const fila = filas.find((f) => f.hoja === t.hoja);
      if (fila) fila.ticket = accion;
    }
    await glpi.killSession();
  } finally {
    // Solo en modo shim: con GLPI real nunca se levantó servidor ni conexión extra que cerrar.
    shim?.parada();
  }

  imprimir(filas);
}

function imprimir(filas: Fila[]): void {
  console.log('\n== envío (archivo · veredicto · destino · ticket) ==');
  for (const f of filas) {
    console.log(`${f.archivo} · ${f.hoja.veredicto} · ${f.destino} · ${f.ticket}`);
  }
  // Solo cuentan las filas que el gestor TOCÓ de verdad: las «seco (…)» son anuncio y las
  // «ya cerrado …» son no-op, ni una ni otra son escritura (el verificador midió el resumen
  // mintiendo en modo seco). Tocadas = cerrado o auto-sanado.
  const ticketeados = filas.filter(
    (f) => f.ticket.startsWith('cerrado') || f.ticket.startsWith('auto-sanado'),
  ).length;
  console.log(`\nhojas: ${filas.length} · tocadas en el gestor: ${ticketeados}`);
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  });
}