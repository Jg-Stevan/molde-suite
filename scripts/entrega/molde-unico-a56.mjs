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

function prepararTendido() {
  if (SIN_ADB) return null;
  const lineas = adb(["devices"]).split("\n").slice(1).map((l) => l.trim().split(/\s+/)).filter((p) => p[1] === "device").map((p) => p[0]);
  if (!lineas.length) {
    progreso("SIN DISPOSITIVO: parear/conectar la depuración inalámbrica del A56 (ver cabecera).");
    process.exit(2);
  }
  const s = ["-s", lineas[0]];
  progreso(`serial ${lineas[0]}`);
  adb([...s, "reverse", "tcp:3100", `tcp:${PUERTO_DEV}`]);
  adb([...s, "forward", "tcp:9223", "localabstract:chrome_devtools_remote"]);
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
  async evaluar(expresion, { awaitPromise = true } = {}) {
    const r = await this.enviar("Runtime.evaluate", { expression: expresion, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  cerrar() { try { this.ws.close(); } catch { /* ya cerrado */ } }
}

async function paginaDeApp() {
  const diana = await (await fetch(`${CDP}/json`)).json();
  const app = diana.find((t) => t.type === "page" && (t.url || "").includes(PISTA));
  if (app?.webSocketDebuggerUrl) return app.webSocketDebuggerUrl;
  const version = await (await fetch(`${CDP}/json/version`)).json();
  const navegador = await Cdp.abrir(version.webSocketDebuggerUrl);
  const { targetId } = await navegador.enviar("Target.createTarget", { url: ORIGEN });
  navegador.cerrar();
  await new Promise((r) => setTimeout(r, 4000));
  const otra = await (await fetch(`${CDP}/json`)).json();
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
const clavePapel = (f) => slug(f.documento || f.nombre || "molde");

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
 *  pulsa APLICAR y luego GUARDAR: el mismo `guardarMolde` del operador. */
async function guardarPorElPanel(cdp, texto) {
  const si = await cdp.evaluar(
    `(async () => {
      const ta = document.querySelector('textarea[aria-label="Pegar JSON del molde"]');
      if (!ta) return 'SIN TEXTAREA';
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, ${JSON.stringify(texto)});
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 400));
      const aplicar = [...document.querySelectorAll('button')].find((b) => /APLICAR JSON/i.test(b.textContent || ''));
      if (!aplicar || aplicar.disabled) return 'SIN APLICAR';
      aplicar.click();
      await new Promise((r) => setTimeout(r, 2500));
      const guardar = [...document.querySelectorAll('button')].find((b) => /GUARDAR EN EL DISPOSITIVO/i.test(b.textContent || ''));
      if (!guardar) return 'SIN GUARDAR · ' + (document.querySelector('[role=alert]')?.innerText ?? 'sin previa').slice(0, 200);
      guardar.click();
      await new Promise((r) => setTimeout(r, 2000));
      return [...document.querySelectorAll('[role=status], p')]
        .map((p) => p.textContent || '').filter((t) => /Guardado|conserv|absorbido|RECHAZADO/i.test(t)).slice(0, 2).join(' | ') || 'sin mensaje';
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

  if (RUTA_MOLDE) {
    const crudo = readFileSync(resolve(RAIZ, RUTA_MOLDE), "utf8");
    const sobre = JSON.parse(crudo);
    const molde = bandera("crudo") ? sobre : (sobre.molde ?? sobre);
    const panel = await abrirPanel(cdp);
    progreso(`panel: ${JSON.stringify(panel)}`);
    if (!panel.listo) throw new Error("no se llegó al Panel MOLDES (tuerca en la vista PLANTILLAS)");
    for (let i = 0; i < REPETIR; i++) {
      const paso = await guardarPorElPanel(cdp, JSON.stringify(sobre));
      progreso(`guarda ${i + 1}/${REPETIR} por el panel → ${paso}`);
      informe.pasos.push({ n: i + 1, mensaje: paso });
      await abrirPanel(cdp);
    }
  }

  const nombresABorrar = (arg("borrar", "") || "").split(",").filter(Boolean);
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
  const papeles = new Map();
  for (const f of informe.despues) {
    const k = clavePapel(f);
    papeles.set(k, [...(papeles.get(k) ?? []), f.id]);
  }
  const duplicados = [...papeles.entries()].filter(([, ids]) => ids.length > 1);
  informe.duplicados = Object.fromEntries(duplicados);
  informe.veredicto = duplicados.length === 0 ? "UN MOLDE POR PAPEL" : `DOBLE MOLDE EN ${duplicados.map(([k]) => k).join(", ")}`;
  guardarInforme();
  progreso(`después: ${informe.despues.length} filas · ${informe.veredicto}`);
  progreso(`informe: ${archivo}${bandera("volcar") ? " (con el respaldo completo de la biblioteca)" : ""}`);
  cdp.cerrar();
}

await main();
