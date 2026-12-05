/**
 * ancla-local-a56.mjs — banco de la FASE 2 (ancla local) en el Galaxy A56 real.
 *
 * Por qué existe si ya está `verificar-a56.mjs`: ese banco necesita `playwright`
 * y en esta máquina no está instalado (ni global ni en el repo). Aquí solo hay
 * CDP sobre el WebSocket NATIVO de Node ≥22, así que corre con `node` pelado
 * contra el `adb forward tcp:9223 localabstract:chrome_devtools_remote`.
 *
 * Tendido (una vez por sesión, lo hace el dueño desde el teléfono):
 *   adb pair 192.168.1.X:<puerto-de-pairing> <código-de-6-dígitos>
 *   adb connect 192.168.1.X:<puerto-de-wireless-debugging>
 * y luego este script hace solo:
 *   adb reverse  tcp:3100 tcp:3120          # localhost:3100 del cel -> dev del PC
 *   adb forward  tcp:9223 localabstract:chrome_devtools_remote
 *
 * Qué mide por fixture: el veredicto de pantalla, las líneas `[molde] tinta`
 * (id, estado, fuente, rect, delta, ratio/umbral, banderas) y capturas del
 * teléfono. NO guarda texto leído ni OCR: `scripts/resultados/` es scratch
 * gitignored y la regla 6 de AGENTS.md sigue aplicando.
 *
 * Uso:
 *   node scripts/entrega/ancla-local-a56.mjs [--cdp http://127.0.0.1:9223]
 *     [--puerto 3120] [--molde apps/tamiz/public/dev-fixtures/Recibo_de_pago.molde.json]
 *     [--fixtures recibo-limpia3.jpg,recibo-orig3.jpg]
 *     [--crudo]  (no reempaqueta: siembra el JSON tal cual, para moldes crudos)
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
const RUTA_MOLDE = arg("molde", join("apps", "tamiz", "public", "dev-fixtures", "Recibo_de_pago.molde.json"));
const SIN_ADB = bandera("sin-adb");
// En el cel el dev server del PC se ve como `localhost:3100` (adb reverse);
// sin adb se apunta directo al puerto del PC.
const ORIGEN = SIN_ADB ? `http://localhost:${PUERTO_DEV}/` : "http://localhost:3100/";
const PISTA = new URL(ORIGEN).host;
// MEDIDO 2026-12-05 en el banco de escritorio: `recibo-limpia3.jpg` tardó 5 min
// entre el import y la primera línea de tinta. 300 s se quedaban cortos.
const ESPERA_MS = Number(arg("espera", "600000"));
// El veredicto en pantalla se lee del `innerText`, pero la frase exacta depende de
// qué rama del banner tomó el acta («NO SE PUDO VERIFICAR», «DATOS INCOMPLETOS»,
// «REVISIÓN HUMANA»…). Se busca SIN distinción de mayúsculas y, sobre todo, se
// prefiere el `status` que el store vuelca en consola: es la palabra del motor, no
// la del CSS.
const VEREDICTO =
  /ÓPTIMA|ADVERTENCIA|RECHAZADA|REVISIÓN HUMANA|NO SE PUDO VERIFICAR|DATOS INCOMPLETOS|DOCUMENTO NO RECONOCIDO/i;

const FIXTURES = (
  arg("fixtures", "") ||
  [
    "recibo-limpia3.jpg",
    "recibo-orig3.jpg",
    "recibo-en-mesa.png",
    "imp-recibo-a-impreso-firmas-vacias-01.jpg",
    "comprobante-limpia4.jpg",
  ].join(",")
).split(",").filter(Boolean);

const progreso = (linea) => console.log(new Date().toISOString().slice(11, 19), linea);

/* ── adb ─────────────────────────────────────────────────────────────────── */

function adb(args, opt = {}) {
  return execFileSync(ADB, args, { encoding: opt.bin ? "buffer" : "utf-8", maxBuffer: 64 * 1024 * 1024, ...opt });
}

function serialUnico() {
  const lineas = adb(["devices"])
    .split("\n")
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p[1] === "device")
    .map((p) => p[0]);
  return lineas.length === 1 ? lineas[0] : lineas[0] ?? null;
}

function prepararTendido() {
  // `--sin-adb` = banco contra un Chrome de escritorio ya expuesto en --cdp.
  // Sirve para probar el arnés (siembra, import, lectura de `[molde] tinta`)
  // antes de tener el teléfono delante; los números NO son del A56.
  if (bandera("sin-adb")) {
    progreso("sin adb: banco en el Chrome de escritorio (no es medición del A56)");
    return null;
  }
  const serial = serialUnico();
  if (!serial) {
    progreso(
      "SIN DISPOSITIVO. En el A56: Opciones de desarrollador → Depuración inalámbrica → " +
        "«Parear dispositivo con código de emparejamiento» y desde la PC:\n" +
        "  adb pair <ip>:<puerto-par> <código>\n  adb connect <ip>:<puerto>\n" +
        "(el puerto de `connect` es el que aparece en la pantalla de Depuración inalámbrica)",
    );
    process.exit(2);
  }
  const s = ["-s", serial];
  progreso(`serial ${serial}`);
  adb([...s, "reverse", "tcp:3100", `tcp:${PUERTO_DEV}`]);
  adb([...s, "forward", "tcp:9223", "localabstract:chrome_devtools_remote"]);
  return serial;
}

/* ── cliente CDP mínimo (WebSocket nativo de Node) ───────────────────────── */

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
      ws.addEventListener("open", () => {
        clearTimeout(t);
        res(new Cdp(ws));
      });
      ws.addEventListener("error", (e) => {
        clearTimeout(t);
        rej(e);
      });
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
    const lista = this.oyentes.get(evento) ?? [];
    lista.push(fn);
    this.oyentes.set(evento, lista);
  }

  async evaluar(expresion, { awaitPromise = true } = {}) {
    const r = await this.enviar("Runtime.evaluate", {
      expression: expresion,
      awaitPromise,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    }
    return r.result.value;
  }

  cerrar() {
    try {
      this.ws.close();
    } catch {
      /* ya cerrado */
    }
  }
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

/* ── la corrida ──────────────────────────────────────────────────────────── */

const IMPORTAR = (nombre) => `(async () => {
  const r = await fetch('/dev-fixtures/${nombre}');
  if (!r.ok) return 'FETCH ' + r.status;
  const b = await r.blob();
  const dt = new DataTransfer();
  dt.items.add(new File([b], '${nombre}', { type: b.type || 'image/jpeg' }));
  const i = document.querySelector('input[type=file]:not([capture])');
  if (!i) return 'SIN INPUT';
  i.files = dt.files;
  i.dispatchEvent(new Event('change', { bubbles: true }));
  return 'OK ' + b.size;
})()`;

/** El status que el store anunció en consola (`[store] sin auto-guardado
 *  {"motivo":"EN_REVISION_HUMANA",...}`): la palabra del motor. */
function statusDeConsola(lineas) {
  for (let i = lineas.length - 1; i >= 0; i--) {
    const m = lineas[i].match(/"status":"([A-Z_]+)"/);
    if (m) return m[1];
  }
  return null;
}

async function esperarVeredicto(cdp, consola, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const status = statusDeConsola(consola);
    if (status) return { veredicto: status, via: "store" };
    const texto = await cdp
      .evaluar(`document.body ? document.body.innerText.slice(0, 4000) : ''`, { awaitPromise: false })
      .catch(() => "");
    const m = String(texto).match(VEREDICTO);
    if (m) return { veredicto: m[0].toUpperCase(), via: "pantalla" };
    await new Promise((r) => setTimeout(r, 3000));
    await cdp.enviar("Runtime.evaluate", { expression: "1", returnByValue: true }).catch(() => {});
  }
  return { veredicto: null, via: null, texto: "" };
}

function capturarTinta(lineas) {
  const campos = [];
  for (const l of lineas) {
    const i = l.indexOf("[molde] tinta");
    if (i < 0) continue;
    try {
      campos.push(JSON.parse(l.slice(i + "[molde] tinta".length).trim()));
    } catch {
      /* línea truncada: se descarta, no se inventa */
    }
  }
  return campos;
}

async function main() {
  mkdirSync(RESULTADOS, { recursive: true });
  const serial = prepararTendido();

  const crudo = readFileSync(resolve(RAIZ, RUTA_MOLDE), "utf8");
  const sobre = JSON.parse(crudo);
  const molde = bandera("crudo") ? sobre : (sobre.molde ?? sobre);
  progreso(`molde ${basename(RUTA_MOLDE)} · ${molde.campos?.length ?? "?"} campos · ${molde.version ?? "?"}`);

  const cdp = await Cdp.abrir(await paginaDeApp());
  const consola = [];
  await cdp.enviar("Runtime.enable");
  await cdp.enviar("Page.enable");
  cdp.escuchar("Runtime.consoleAPICalled", (p) => {
    const txt = (p.args ?? [])
      .map((a) => (typeof a.value === "string" ? a.value : a.description ?? JSON.stringify(a.value ?? "")))
      .join(" ");
    if (/\[molde\]|\[store\]|NO RECONOCIDO/.test(txt)) consola.push(txt);
  });

  // SW limpio (si no, el cel corre el bundle viejo) + molde sembrado + recarga.
  await cdp.evaluar(`(async () => {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    localStorage.setItem('tamiz.moldeActivo.v1', ${JSON.stringify(JSON.stringify(molde))});
    localStorage.setItem('e14-ayuda-vista', '1');
    localStorage.setItem('tamiz.dev', '1');
    return 'sembrado';
  })()`);
  await cdp.enviar("Page.navigate", { url: ORIGEN });
  await new Promise((r) => setTimeout(r, 9000));
  await cdp.evaluar(
    `(() => { const b=[...document.querySelectorAll('button')].find(x=>/Entendido|Cerrar|Empezar/i.test(x.textContent)); if(b) b.click(); return !!b; })()`,
    { awaitPromise: false },
  );

  const informe = {
    fecha: new Date().toISOString(),
    serial,
    molde: { nombre: molde.nombre, campos: molde.campos?.length ?? 0, geometriaRef: (molde.geometriaRef ?? []).length },
    corridas: [],
  };

  for (const nombre of FIXTURES) {
    consola.length = 0;
    progreso(`--- ${nombre}`);
    await cdp.enviar("Page.navigate", { url: ORIGEN });
    await new Promise((r) => setTimeout(r, 6000));
    const entrega = await cdp.evaluar(IMPORTAR(nombre));
    progreso(`    import: ${entrega}`);
    if (String(entrega).startsWith("SIN INPUT")) {
      informe.corridas.push({ archivo: nombre, error: String(entrega) });
      continue;
    }
    const { veredicto, via } = await esperarVeredicto(cdp, consola, ESPERA_MS);
    const tinta = capturarTinta(consola);
    const png = await cdp.enviar("Page.captureScreenshot", { format: "png" }).catch(() => null);
    const archivoPng = join(RESULTADOS, `a56-tinta-${nombre.replace(/[^a-z0-9.]/gi, "_")}.png`);
    if (png?.data) writeFileSync(archivoPng, Buffer.from(png.data, "base64"));
    try {
      if (serial) writeFileSync(join(RESULTADOS, `a56-pantalla-${nombre.replace(/[^a-z0-9.]/gi, "_")}.png`), adb(["-s", serial, "exec-out", "screencap", "-p"], { bin: true }));
    } catch {
      /* screencap puede pedir desbloqueo de pantalla */
    }
    progreso(
      `    veredicto: ${veredicto ?? "NINGUNO (timeout)"} (${via ?? "—"}) · campos de tinta medidos: ${tinta.length}`,
    );
    for (const t of tinta) {
      progreso(
        `      ${t.id}: ${t.estado} · fuente ${t.fuente} · rect ${t.rect}${
          typeof t.delta === "number" ? ` · delta ${t.delta.toFixed(4)}` : ""
        }${typeof t.ratio === "number" ? ` · ratio ${t.ratio} / umbral ${t.umbral}` : ""} · ${t.banderas.join(",")}`,
      );
    }
    informe.corridas.push({
      archivo: nombre,
      veredicto,
      captura: png?.data ? archivoPng : null,
      tinta,
      consola: consola.filter((l) => /\[molde\] condición|\[store\]|NO RECONOCIDO/.test(l)).slice(0, 20),
    });
  }

  const salida = join(RESULTADOS, `ancla-local-a56-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(salida, JSON.stringify(informe, null, 2));
  progreso(`informe: ${salida}`);
  cdp.cerrar();
}

main().catch((e) => {
  console.error("FALLÓ:", e.message);
  process.exit(1);
});
