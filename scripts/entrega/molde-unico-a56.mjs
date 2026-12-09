/**
 * molde-unico-a56.mjs — banco de la guarda «UN PAPEL, UN MOLDE» en el Galaxy A56.
 *
 * Por qué existe: el defecto medido (docs/auditoria/2026-12-05-ancla-local-a56.md)
 * no era del OCR sino de la BIBLIOTECA — dos filas del mismo recibo conviviendo
 * (la buena con `geometriaRef` y una copia de Studio sin ella) y `candidatosDeSesion`
 * mandando las dos a competir. Los tests de `apps/tamiz/tests/molde-unico.test.ts`
 * prueban la regla PURA; aquí se prueba el camino real: el botón
 * «GUARDAR EN EL DISPOSITIVO» del Panel MOLDES, que es lo que invoca `guardarMolde`.
 *
 * Qué hace, en orden:
 *   1. VOLCAR  — lectura cruda de IndexedDB `tamiz-moldes-v1` + `tamiz.moldeActivo.v1`
 *      a `scripts/resultados/biblioteca-<ts>.json`. Es el RESPALDO: sin este paso no
 *      se borra nada del cel (los moldes del teléfono no están en el repo).
 *   2. SEMBRAR (opcional, `--molde <ruta>`) — guarda el molde por el panel, N veces
 *      (`--repetir`), para ver si la segunda guarda absorbe en vez de acumular.
 *   3. MEDIR  — cuenta filas del PAPEL sembrado y compara antes/después.
 *
 * NO toca los actas ni borra filas por su cuenta: `--borrar` exige ids concretos y
 * siempre después de haber volcado.
 *
 * Tendido (igual que ancla-local-a56.mjs, lo hace el dueño desde el teléfono):
 *   adb pair 192.168.1.X:<puerto-par> <código>       adb connect 192.168.1.X:<puerto>
 * y este script hace solo: adb reverse tcp:3100 tcp:<puerto> · adb forward tcp:9223 …
 *
 * Uso:
 *   node scripts/entrega/molde-unico-a56.mjs --volcar
 *   node scripts/entrega/molde-unico-a56.mjs --volcar --molde apps/tamiz/public/dev-fixtures/Recibo_de_pago.molde.json --repetir 2
 *   node scripts/entrega/molde-unico-a56.mjs --volcar --borrar "Recibo de pago — real (A/B/C);Recibo de pago"
 *   node scripts/entrega/molde-unico-a56.mjs --sin-adb --cdp http://127.0.0.1:9222   (arnés en escritorio)
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(fileURLToPath(import.meta.url), "..", "..", "..");
const ADB = process.env.TAMIZ_ADB ?? "C:\\platform-tools\\adb.exe";
const RESULTADOS = join(RAIZ, "scripts", "resultados");
const arg = (nombre, defecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > -1 ? process.argv[i + 1] : defecto;
};
const bandera = (nombre) => process.argv.includes(`--${nombre}`);

const CDP = arg("cdp", "http://127.0.0.1:9223");
const PUERTO_DEV = arg("puerto", "3120");
const SIN_ADB = bandera("sin-adb");
const ORIGEN = SIN_ADB ? `http://localhost:${PUERTO_DEV}/` : "http://localhost:3100/";
const PISTA = new URL(ORIGEN).host;
const RUTA_MOLDE = arg("molde", "");
const REPETIR = Number(arg("repetir", "1"));
// El panel vive SOLO en la vista RESUMEN (`ResumenView.tsx:286`), que en la barra
// se llama «PLANTILLAS» (`items-nav.ts:31`) — no «RESUMEN». Se busca en BOTONES:
// el `h1` del header dice lo mismo y no es clicable.
const IR_RESUMEN = `(() => {
  if (document.querySelector('button[aria-label="Abrir panel de diagnóstico"]')) return 'YA EN PLANTILLAS';
  const b = [...document.querySelectorAll('button')].find((x) => /^\\s*(PLANTILLAS|RESUMEN|RESÚMEN)/i.test((x.textContent || '').trim()));
  if (b) { b.click(); return b.textContent.trim().slice(0, 24); }
  return null;
})()`;
const ABRIR_PANEL = `(() => {
  const g = document.querySelector('button[aria-label="Abrir panel de diagnóstico"]');
  if (!g) return 'SIN TUERCA';
  g.click();
  return 'PANEL';
})()`;

const progreso = (linea) => console.log(new Date().toISOString().slice(11, 19), linea);

function adb(args, opt = {}) {
  return execFileSync(ADB, args, { encoding: opt.bin ? "buffer" : "utf-8", maxBuffer: 64 * 1024 * 1024, ...opt });
}

let SERIAL = null;

/** Despierta y descruza la pantalla. MEDIDO: con el A56 dormido
 *  (`dumpsys power` → mInteractive=false) el Chrome del teléfono se congela y
 *  `Runtime.evaluate` NO devuelve nunca — la corrida se queda muda hasta el plazo.
 *  Se llama al armar el tendido y antes de cada paso que toca la UI. */
function despertar() {
  if (!SERIAL) return;
  const s = ["-s", SERIAL];
  try {
    adb([...s, "shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
    adb([...s, "shell", "wm", "dismiss-keyguard"]);
  } catch {
    /* --sin-adb, o pantalla ya despierta: no es un fallo de la medición */
  }
}

function prepararTendido() {
  if (SIN_ADB) return null;
  const lineas = adb(["devices"]).split("\n").slice(1).map((l) => l.trim().split(/\s+/)).filter((p) => p[1] === "device").map((p) => p[0]);
  if (!lineas.length) {
    progreso("SIN DISPOSITIVO: parear/conectar la depuración inalámbrica del A56 (ver cabecera).");
    process.exit(2);
  }
  const s = ["-s", lineas[0]];
  progreso(`serial ${lineas[0]}`);
  despertar();
  adb([...s, "shell", "settings", "put", "system", "screen_timeout", "300000"]);
  adb([...s, "shell", "svc", "power", "stayon", "true"]);
  adb([...s, "reverse", "tcp:3100", `tcp:${PUERTO_DEV}`]);
  adb([...s, "forward", "tcp:9223", "localabstract:chrome_devtools_remote"]);
  SERIAL = lineas[0];
  despertar();
  return lineas[0];
}

/* ── cliente CDP mínimo (WebSocket nativo de Node), igual que ancla-local ─── */

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.n = 0;
    this.esperas = new Map();
    this.oyentes = new Map();
    ws.addEventListener("message", (ev) => this._recibir(String(ev.data)));
  }
  static abrir(url) {
    return new Promise((res, rej) => {
      const ws = new WebSocket(url);
      const t = setTimeout(() => rej(new Error(`timeout abriendo ${url}`)), 20000);
      ws.addEventListener("open", () => { clearTimeout(t); res(new Cdp(ws)); });
      ws.addEventListener("error", (e) => { clearTimeout(t); rej(e); });
    });
  }
  _recibir(texto) {
    const msg = JSON.parse(texto);
    if (msg.id && this.esperas.has(msg.id)) {
      const { res, rej } = this.esperas.get(msg.id);
      this.esperas.delete(msg.id);
      if (msg.error) rej(new Error(`${msg.error.message} (${JSON.stringify(msg.params ?? {})})`));
      else res(msg.result);
      return;
    }
    const lista = this.oyentes.get(msg.method);
    if (lista) for (const f of lista) f(msg.params);
  }
  enviar(method, params = {}) {
    const id = ++this.n;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.esperas.set(id, { res, rej }));
  }
  escuchar(evento, fn) {
    (this.oyentes.get(evento) ?? this.oyentes.set(evento, []).get(evento)).push(fn);
  }
  // PLAZO: si la página no responde (pantalla apagada, navegación a mitad,
  // Chrome congelado), 'Runtime.evaluate' NUNCA devuelve. Sin reloj la corrida se
  // queda muda hasta el timeout del arnés; con él dice dónde se colgó.
  async evaluar(expresion, { awaitPromise = true, plazo = 120000 } = {}) {
    const r = await Promise.race([
      this.enviar("Runtime.evaluate", { expression: expresion, awaitPromise, returnByValue: true }),
      new Promise((_, rej) => setTimeout(() => rej(new Error("CDP: la página no respondió en " + plazo / 1000 + " s (¿pantalla del cel apagada?)")), plazo)),
    ]);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  cerrar() { try { this.ws.close(); } catch { /* ya cerrado */ } }
}

/** `GET /json` del Chrome del cel. MEDIDO: con la pantalla apagada el socket del
 *  `adb forward` queda vivo pero el servidor no responde, y `fetch` sin reloj se
 *  cuelga del HeadersTimeout de undici (80 s) o no termina. Se reintenta con
 *  Agent() propio (así no mata el fetch global de Node 24) y se despierta el
 *  teléfono entre intentos. */
async function diana({ reintentos = 6, ms = 6000 } = {}) {
  const Http = await import("node:http");
  const agent = new Http.Agent({ keepAlive: false, headersTimeout: ms, bodyTimeout: ms });
  let ultimo = null;
  for (let i = 0; i < reintentos; i++) {
    try {
      const r = await fetch(`${CDP}/json`, { agent, signal: AbortSignal.timeout(ms) });
      return await r.json();
    } catch (e) {
      ultimo = e;
      progreso(`/json sin respuesta (${e.name ?? e.code ?? e.message}), despierto y reintento ${i + 1}/${reintentos}`);
      despertar();
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  throw new Error(`CDP mudo en ${CDP}: ${ultimo?.message ?? ultimo} — ¿el Chrome del cel está abierto y la pantalla despierta?`);
}

async function paginaDeApp() {
  const dianaLista = await diana();
  const app = dianaLista.find((t) => t.type === "page" && (t.url || "").includes(PISTA));
  if (app?.webSocketDebuggerUrl) return app.webSocketDebuggerUrl;
  const version = await (await fetch(`${CDP}/json/version`)).json();
  const navegador = await Cdp.abrir(version.webSocketDebuggerUrl);
  const { targetId } = await navegador.enviar("Target.createTarget", { url: ORIGEN });
  navegador.cerrar();
  await new Promise((r) => setTimeout(r, 4000));
  const otra = await diana();
  const nueva = otra.find((t) => t.id === targetId) ?? otra.find((t) => t.type === "page");
  if (!nueva?.webSocketDebuggerUrl) throw new Error("sin target de página en el Chrome del teléfono");
  return nueva.webSocketDebuggerUrl;
}

/* ── la biblioteca, leída como la lee `almacen.ts` ────────────────────────── */

const LEER_BIBLIOTECA = `(async () => {
  const out = { activo: null, filas: [], error: null };
  try { out.activo = JSON.parse(localStorage.getItem('tamiz.moldeActivo.v1') || 'null'); } catch (e) { out.error = 'activo: ' + e.message; }
  try {
    const dbs = (await indexedDB.databases?.()) ?? [];
    if (!dbs.some((d) => d.name === 'tamiz-moldes-v1')) return { ...out, sinDb: true };
    const db = await new Promise((res, rej) => { const q = indexedDB.open('tamiz-moldes-v1'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    if (!db.objectStoreNames.contains('moldes')) { db.close(); return { ...out, sinStore: true }; }
    out.filas = await new Promise((res, rej) => {
      const q = db.transaction('moldes', 'readonly').objectStore('moldes').getAll();
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
    db.close();
  } catch (e) { out.error = (out.error ?? '') + ' biblioteca: ' + e.message; }
  return out;
})()`;

/** Resumen SIN texto del documento: id, nombre, `documento`, autoría, versión,
 *  campos y las señales que deciden cuál de dos filas del mismo papel conviene
 *  conservar. Las anclas viven en `identificacion.anclas` (`almacen.ts` las guarda
 *  dentro de `json`), y solo cuentan las que traen `rect`: sin recto no hay ancla
 *  local (medido: la fila `molde_rig_a56` declara 5 anclas y 0 con coordenada). */
function resumenDe(filas) {
  return filas.map((f) => {
    const anclas = f.json?.identificacion?.anclas ?? [];
    return {
      id: f.id,
      nombre: f.nombre,
      documento: f.json?.documento ?? null,
      origen: f.json?.meta?.origen ?? null,
      version: f.version ?? f.json?.version ?? null,
      guardadoEn: f.guardadoEn,
      campos: f.json?.campos?.length ?? 0,
      anclas: anclas.length,
      anclasConRect: anclas.filter((a) => a?.rect).length,
      geometriaRef: (f.json?.geometriaRef ?? []).length,
    };
  });
}

/** Clave de PAPEL replicada del motor (`almacen.ts:claveDocumentoDe` + `slug`). */
function slug(v) {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
/** Mismo criterio que el motor desde 2026-12-05: ÚLTIMO segmento del `documento`
 *  (el catálogo siembra `generico/recibo_pago`, el molde del dueño dice
 *  `recibo_pago`: la familia es anaquel, no papel). */
const clavePapel = (f) =>
  slug(String(f.documento ?? "").split("/").pop() || f.nombre || "molde");

/* ── correr el guardado REAL por el Panel MOLDES ─────────────────────────── */

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrirPanel(cdp) {
  // SW y caches fuera: sin esto el cel corre el bundle VIEJO y mediría la guarda
  // anterior (sin absorción), que es exactamente el bug que se quiere ver morir.
  await cdp.evaluar(`(async () => {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    return 'sw limpio';
  })()`).catch(() => "sw no disponible");
  await cdp.enviar("Page.navigate", { url: ORIGEN });
  await espera(9000);
  await cdp.evaluar(
    `(() => { const b=[...document.querySelectorAll('button')].find(x=>/Entendido|Cerrar|Empezar/i.test(x.textContent)); if(b) b.click(); return !!b; })()`,
    { awaitPromise: false },
  ).catch(() => false);
  const nav = await cdp.evaluar(IR_RESUMEN, { awaitPromise: false });
  await espera(2500);
  const panel = await cdp.evaluar(ABRIR_PANEL, { awaitPromise: false });
  await espera(1500);
  const listo = await cdp.evaluar(
    `!!document.querySelector('textarea[aria-label="Pegar JSON del molde"]')`,
    { awaitPromise: false },
  );
  // Diagnóstico honesto si no se llegó: qué botones hay en pantalla.
  const botones = listo
    ? null
    : await cdp.evaluar(
        `[...document.querySelectorAll('button')].map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 22)).filter(Boolean).slice(0, 24)`,
        { awaitPromise: false },
      );
  return { nav, panel, listo, botones };
}

/** Escribe en el textarea con el setter nativo (React ignora `value=` directo),
 *  pulsa APLICAR y luego GUARDAR: el mismo `guardarMolde` del operador.
 *  Si algo no está, el mensaje dice QUÉ: sin diagnóstico el banco reportaba
 *  «SIN APLICAR» sin distinguir botón ausente, botón deshabilitado o textarea
 *  fantasma (medido en el A56: el setter no siempre prende). */
async function guardarPorElPanel(cdp, texto, options = {}) {
  const si = await cdp.evaluar(
    `(async () => {
      const tas = [...document.querySelectorAll('textarea[aria-label="Pegar JSON del molde"]')];
      if (tas.length === 0) return 'SIN TEXTAREA';
      const ver = [];
      const aplicarDe = (ta) => {
        const raiz = ta.closest('div') ?? document;
        const enRaiz = [...raiz.querySelectorAll('button')]
          .find((b) => /APLICAR JSON|USAR JSON PEGADO/i.test(b.textContent || ''));
        return enRaiz ?? [...document.querySelectorAll('button')]
          .find((b) => /APLICAR JSON|USAR JSON PEGADO/i.test(b.textContent || '')) ?? null;
      };
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      for (let i = 0; i < tas.length; i++) {
        const ta = tas[i];
        setter.call(ta, ${JSON.stringify(texto)});
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 600));
        const a = aplicarDe(ta);
        ver.push('#' + i + (ta.offsetParent ? '' : ':oculto') + ':len=' + ta.value.length +
                 '/btn=' + (a ? (a.disabled ? 'disabled' : 'activo') : 'ausente'));
        if (a && !a.disabled) break;
      }
      const activo = tas.findIndex((t) => { const b = aplicarDe(t); return b && !b.disabled; });
      if (activo < 0) return 'NINGUN PANEL TOMA EL JSON · ' + ver.join(' ') + ' · textareas=' + tas.length;
      const aplicar = aplicarDe(tas[activo]);
      aplicar.click();
      await new Promise((r) => setTimeout(r, 2500));
      const raiz = tas[activo].closest('div');
      if (${options.soloActivar ? "true" : "false"}) {
        // Solo el gesto ACTIVAR (sin GUARDAR): prueba de la autoguarda añadida a
        // PanelMoldes.onActivarPrevia.
        const activar = [...(raiz ?? document).querySelectorAll('button')]
          .find((b) => /^\s*ACTIVAR\s*$/i.test(b.textContent || ''));
        if (!activar) return 'SIN ACTIVAR · ' + (document.querySelector('[role=alert]')?.innerText ?? 'sin previa').slice(0, 200);
        activar.click();
        await new Promise((r) => setTimeout(r, 2000));
        return [...document.querySelectorAll('[role=status], p')]
          .map((p) => p.textContent || '').filter((t) => /MOLDE ACTIVO|Guardado|conserv|absorbido|RECHAZADO/i.test(t)).slice(0, 2).join(' | ') || 'sin mensaje';
      }
      const guardar = [...(raiz ?? document).querySelectorAll('button')]
        .find((b) => /GUARDAR EN EL DISPOSITIVO/i.test(b.textContent || ''))
        ?? [...document.querySelectorAll('button')]
          .find((b) => /GUARDAR EN EL DISPOSITIVO/i.test(b.textContent || ''));
      // Flujo 2026-12: «Usar JSON pegado» ya importa y guarda en un solo gesto;
      // sin botón GUARDAR se acepta el resultado del propio registrarPegado.
      if (guardar) {
        guardar.click();
        await new Promise((r) => setTimeout(r, 2000));
      }
      return [...document.querySelectorAll('[role=status], p')]
        .map((p) => p.textContent || '').filter((t) => /MOLDE ACTIVO|Guardado|conserv|absorbido|RECHAZADO|error|inválid/i.test(t)).slice(0, 2).join(' | ')
        || (guardar ? 'sin mensaje' : 'SIN BOTÓN GUARDAR NI MENSAJE');
    })()`,
  );
  return si;
}

/** Borra filas por NOMBRE VISIBLE con el botón «BORRAR» del panel (el mismo
 *  `borrarMolde` que usa el operador). Se usa solo después de `--volcar`: el respaldo
 *  es condición, no opcional — el molde del cel no está en el repo. */
async function borrarPorElPanel(cdp, nombres) {
  const salida = [];
  for (const nombre of nombres) {
    const r = await cdp.evaluar(
      `(async () => {
        const b = document.querySelector('button[aria-label=' + JSON.stringify('Borrar ' + ${JSON.stringify(nombre)}) + ']');
        if (!b) return 'SIN BOTÓN';
        b.click();
        await new Promise((res) => setTimeout(res, 1200));
        return 'BORRADO';
      })()`,
    );
    progreso(`borrar «${nombre}» → ${r}`);
    salida.push({ nombre, r });
    if (r === "SIN BOTÓN") await abrirPanel(cdp);
  }
  return salida;
}

async function main() {
  mkdirSync(RESULTADOS, { recursive: true });
  const serial = prepararTendido();
  const cdp = await Cdp.abrir(await paginaDeApp());
  await cdp.enviar("Runtime.enable");
  await cdp.enviar("Page.enable");
  const errores = [];
  cdp.escuchar("Runtime.exceptionThrown", (p) => errores.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
  const consola = [];
  cdp.escuchar("Runtime.consoleAPICalled", (p) => {
    const txt = (p.args ?? []).map((a) => (typeof a.value === "string" ? a.value : a.description ?? JSON.stringify(a.value ?? ""))).join(" ");
    if (/\[catalogo\]|\[almacen\]|duplicada absorbida/.test(txt)) consola.push(txt);
  });

  const antes = await cdp.evaluar(LEER_BIBLIOTECA);
  const informe = {
    fecha: new Date().toISOString(),
    serial,
    origen: ORIGEN,
    antes: resumenDe(antes.filas ?? []),
    activoAntes: antes.activo ? { nombre: antes.activo.nombre, documento: antes.activo.documento ?? null, campos: antes.activo.campos?.length ?? 0 } : null,
    pasos: [],
    despues: null,
    veredicto: null,
  };
  progreso(`antes: ${(antes.filas ?? []).length} filas · ${JSON.stringify(informe.antes.map((f) => `${f.id}(${f.documento ?? "-"})`))}`);
  // El informe se escribe ANTES de tocar nada: si el panel no se alcanza (o el
  // WebSocket cae a mitad), el respaldo del estado inicial ya está en disco.
  const archivo = join(RESULTADOS, `molde-unico-a56-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`);
  const guardarInforme = () => {
    if (bandera("volcar")) informe.volcado = { activo: antes.activo, filas: antes.filas };
    writeFileSync(archivo, JSON.stringify(informe, null, 2), "utf8");
  };
  guardarInforme();
  progreso(`informe (parcial, con el respaldo): ${archivo}`);

  let canonico = null;
  if (RUTA_MOLDE) {
    const crudo = readFileSync(resolve(RAIZ, RUTA_MOLDE), "utf8");
    const sobre = JSON.parse(crudo);
    const molde = bandera("crudo") ? sobre : (sobre.molde ?? sobre);
    canonico = {
      nombre: molde.nombre,
      clave: clavePapel({ documento: molde.documento, nombre: molde.nombre }),
      campos: molde.campos?.length ?? 0,
      anclasConRect: (molde.identificacion?.anclas ?? []).filter((a) => a?.rect).length,
    };
    const panel = await abrirPanel(cdp);
    progreso(`panel: ${JSON.stringify(panel)}`);
    if (!panel.listo) throw new Error("no se llegó al Panel MOLDES (tuerca en la vista PLANTILLAS)");
    for (let i = 0; i < REPETIR; i++) {
      const paso = await guardarPorElPanel(cdp, JSON.stringify(sobre), {
        soloActivar: bandera("solo-activar"),
      });
      progreso(`guarda ${i + 1}/${REPETIR} por el panel${bandera("solo-activar") ? " (solo ACTIVAR)" : ""} → ${paso}`);
      informe.pasos.push({ n: i + 1, mensaje: paso });
      await abrirPanel(cdp);
    }
  }

  // Separador `;": los NOMBRES de molde llevan coma («Recibo de pago (REC A · impreso, firmas
  // vacías)») y no pueden ser la coma lo que separa la lista.
  const nombresABorrar = (arg("borrar", "") || "").split(";").filter(Boolean);
  if (nombresABorrar.length) {
    if (!bandera("volcar")) {
      throw new Error("--borrar exige --volcar: primero se respalda la biblioteca (los moldes del cel no están en el repo).");
    }
    if (!RUTA_MOLDE) await abrirPanel(cdp);
    informe.borrados = await borrarPorElPanel(cdp, nombresABorrar);
  }

  const despues = await cdp.evaluar(LEER_BIBLIOTECA);
  informe.despues = resumenDe(despues.filas ?? []);
  informe.consola = consola.slice(-20);
  informe.excepciones = errores.slice(-5);

  // Criterio: UNA fila por papel. Se evalúa sobre el papel del molde sembrado si
  // lo hay, y sobre TODA la biblioteca siempre (un duplicado heredado también cuenta).
  // Un grupo NO es defecto cuando lo que sobra es una fila del OPERADOR: la regla
  // histórica («el catálogo jamás pisa lo tuyo») la mantiene a propósito, y el
  // router ya la colapsa con `dedupPapel`. Se reporta aparte, no como fallo.
  const papeles = new Map();
  for (const f of informe.despues) {
    const k = clavePapel(f);
    papeles.set(k, [...(papeles.get(k) ?? []), f]);
  }
  const grupos = [...papeles.entries()].filter(([, filas]) => filas.length > 1);
  informe.duplicados = Object.fromEntries(
    grupos.map(([k, filas]) => [k, filas.map((f) => `${f.id}(${f.origen ?? "-"})`)]),
  );
  const reales = grupos.filter(([, filas]) => filas.filter((f) => f.origen !== "operador").length > 1);
  const protegidos = grupos.filter(([, filas]) => filas.some((f) => f.origen === "operador"));
  informe.veredicto =
    reales.length === 0
      ? "UN MOLDE POR PAPEL"
      : `DOBLE MOLDE EN ${reales.map(([k]) => k).join(", ")}`;
  // Contar filas no basta: hay que decir CUÁL quedó. Medido el 2026-12-05 — el
  // barrido dejó UNA sola fila de `recibo_pago` (veredicto verde) y era la rig, 9
  // campos y 0 anclas: el canónico del dueño, con 21 campos y 6 anclas con `rect`,
  // estaba borrado. El veredicto contó bien y el resultado estaba mal.
  if (canonico) {
    const viva = informe.despues.find((f) => clavePapel(f) === canonico.clave) ?? null;
    informe.canonico = {
      esperado: `${canonico.nombre} · ${canonico.campos} campos · ${canonico.anclasConRect} anclas con rect`,
      quedoViva: viva ? `${viva.nombre} · ${viva.campos} campos · ${viva.anclasConRect} anclas con rect` : "NINGUNA",
      intacta: !!viva && viva.nombre === canonico.nombre,
      guardadoEn: viva?.guardadoEn ?? null,
      // Con `--solo-activar` esto es la prueba de la autoguarda: la fila se escribió
      // DURANTE esta corrida sin tocar el botón GUARDAR (`PanelMoldes.onActivarPrevia`).
      autoguardada: !!viva && String(viva.guardadoEn ?? "") >= String(informe.fecha ?? ""),
    };
    if (!informe.canonico.intacta) {
      informe.veredicto = `SE ABSORBIÓ EL CANÓNICO (${canonico.clave})`;
    }
  }
  informe.protegidosPorOperador = protegidos.map(([k]) => k);
  guardarInforme();
  progreso(
    `después: ${informe.despues.length} filas · ${informe.veredicto}` +
      (informe.canonico ? ` · canónica viva: ${informe.canonico.quedoViva}` : "") +
      (informe.protegidosPorOperador.length
        ? ` · protegidas por el operador: ${informe.protegidosPorOperador.join(", ")}`
        : ""),
  );
  progreso(`informe: ${archivo}${bandera("volcar") ? " (con el respaldo completo de la biblioteca)" : ""}`);
  cdp.cerrar();
}

/* El informe parcial ya lo escribe `main()` ANTES de cualquier mutación, así que
   un fallo de CDP o de la red no deja la corrida sin registro. */
await main().catch((e) => {
  progreso("FALLO: " + ((e && e.message) || String(e)));
  if (e && e.stack) console.error(e.stack);
  process.exitCode = 1;
});
