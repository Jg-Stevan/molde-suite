/**
 * perfil-a56.mjs — ¿DÓNDE se van los ~35 s de un escaneo en el Galaxy A56?
 *
 * No adivina: toma el SAMPLEING PROFILER de Chrome (CDP `Profiler`) durante un
 * escaneo real y agrega el tiempo propio por función, más `Performance.getMetrics`
 * (script vs layout vs task) y muestras de CPU/RSS del proceso de Chrome por adb.
 *
 * Cero cambios en la app: todo se mide desde fuera (CDP + adb), el estado del
 * dispositivo no se toca (no se borran cachés ni IndexedDB).
 *
 * Uso:
 *   adb reverse tcp:3100 tcp:3100
 *   adb forward tcp:9223 localabstract:chrome_devtools_remote
 *   node scripts/entrega/perfil-a56.mjs [fixture.jpg]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RESULTADOS = join(RAIZ, "scripts", "resultados", "perfil-a56");
const CDP = process.env.TAMIZ_CDP ?? "http://127.0.0.1:9223";
const URL_APP = "http://localhost:3100/";
const FIXTURE = process.argv[2] ?? "imp-recibo-impreso-01.jpg";
const ESTADOS = /ÓPTIMA|ADVERTENCIA|RECHAZADA|NO SE PUDO VERIFICAR|REVISIÓN HUMANA/;

const ADB = (() => {
  for (const c of [process.env.TAMIZ_ADB, "C:\\platform-tools\\adb.exe", "adb"].filter(Boolean)) {
    try {
      execFileSync(c, ["version"], { stdio: "ignore" });
      return c;
    } catch {
      /* siguiente candidato */
    }
  }
  return "adb";
})();
const SERIAL = (() => {
  try {
    const lineas = execFileSync(ADB, ["devices"], { encoding: "utf-8" })
      .split("\n")
      .slice(1)
      .map((l) => l.trim().split(/\s+/))
      .filter((p) => p[1] === "device")
      .map((p) => p[0]);
    return lineas.length === 1 ? lineas[0] : null;
  } catch {
    return null;
  }
})();
const adbBase = () => (SERIAL ? ["-s", SERIAL] : []);

function adbText(args) {
  try {
    return execFileSync(ADB, [...adbBase(), ...args], { encoding: "utf-8", timeout: 20000 });
  } catch {
    return "";
  }
}

/** CPU/RSS del renderer de Chrome (el proceso que ejecuta el WASM de OCR). */
function muestraSistema() {
  const cpu = adbText(["shell", "dumpsys", "cpuinfo"]);
  const rend = cpu
    .split("\n")
    .filter((l) => /com\.android\.chrome(:|\/)/.test(l) && /%/.test(l))
    .slice(0, 4)
    .map((l) => l.trim().slice(0, 150));
  const mem = adbText(["shell", "dumpsys", "meminfo", "com.android.chrome"]);
  const total = mem.split("\n").find((l) => /^\s*TOTAL\s+\d/.test(l)) ?? "";
  return { cpu: rend, rss: total.trim().slice(0, 120) };
}

const lista = await (await fetch(`${CDP}/json/list`)).json();
const objetivo = lista.find((t) => t.type === "page" && (t.url ?? "").includes("3100"));
if (!objetivo) {
  console.error("sin pestaña de :3100 en el teléfono");
  process.exit(1);
}

const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
let seq = 0;
const pendientes = new Map();
const eventos = [];
const consola = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pendientes.has(m.id)) {
    const { res, rej } = pendientes.get(m.id);
    pendientes.delete(m.id);
    m.error ? rej(new Error(m.error.message)) : res(m.result);
    return;
  }
  if (m.method === "Runtime.consoleAPICalled") {
    consola.push(
      (m.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 400),
    );
  } else if (m.method === "Profiler.propector") {
    /* nunca */
  }
  eventos.push(m.method);
};
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = () => rej(new Error("no se pudo abrir el websocket"));
});
const enviar = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = ++seq;
    pendientes.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

async function evalJs(cuerpo, timeout = 280000) {
  const r = await enviar("Runtime.evaluate", {
    expression: `(async () => { ${cuerpo} })()`,
    awaitPromise: true,
    returnByValue: true,
    timeout,
  });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  }
  return r.result?.value;
}

async function metricas() {
  const r = await enviar("Performance.getMetrics").catch((e) => {
    console.log(`(Performance.getMetrics falló: ${e.message})`);
    return {};
  });
  const salida = {};
  for (const m of r.metrics ?? []) salida[m.name] = Math.round(m.value * 1000) / 1000;
  return salida;
}

mkdirSync(RESULTADOS, { recursive: true });
await enviar("Runtime.enable");
await enviar("Page.enable");
await enviar("Performance.enable").catch(() => {});
await enviar("Profiler.enable").catch(() => {});
await enviar("Profiler.setSamplingInterval", { interval: 500 }).catch(() => {});

// 1) recarga y espera del input de importación
await enviar("Page.navigate", { url: URL_APP });
const montada = await evalJs(`
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    if (document.querySelector('input[type=file]')) {
      const g = [...document.querySelectorAll('button')].find((b) => /Entendido|Cerrar|Empezar/i.test(b.textContent || ''));
      if (g) g.click();
      return true;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
`);
if (!montada) {
  console.error("la app no montó el input");
  process.exit(1);
}
await evalJs(`return document.body.innerText.match(${ESTADOS}) ? false : true;`, 20000)
  .then(async (limpia) => {
    if (limpia) return;
    for (let i = 0; i < 3; i++) {
      await evalJs(`
        const b = [...document.querySelectorAll('button')].find((x) => /Volver a la vista anterior|REPETIR|ESCANEAR/i.test(x.textContent||''));
        if (b) b.click();
        return true;
      `, 20000).catch(() => {});
      await new Promise((r) => setTimeout(r, 3000));
      if (await evalJs(`return document.body.innerText.match(${ESTADOS}) ? false : true;`, 20000).catch(() => true))
        break;
    }
  });

const antes = await metricas();
const tInicio = Date.now();

// 2) profiler + escaneo real
await enviar("Profiler.start");
const muestreo = [];
const temporizador = setInterval(() => muestreo.push({ ms: Date.now() - tInicio, ...muestraSistema() }), 4000);
const inyectado = await evalJs(`
  const resp = await fetch('/dev-fixtures/' + ${JSON.stringify(FIXTURE)});
  if (!resp.ok) return 'fetch HTTP ' + resp.status;
  const blob = await resp.blob();
  const file = new File([blob], ${JSON.stringify(FIXTURE)}, { type: blob.type || 'image/jpeg' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const i = document.querySelector('input[type=file]:not([capture])');
  if (!i) return 'sin input';
  i.files = dt.files;
  i.dispatchEvent(new Event('change', { bubbles: true }));
  return null;
`, 60000);
if (inyectado) {
  console.error(`inyección: ${inyectado}`);
  process.exit(1);
}

let veredicto = null;
while (Date.now() - tInicio < 360000) {
  await new Promise((r) => setTimeout(r, 3000));
  const t = await evalJs(`return document.body.innerText.replace(/\\n{2,}/g,'\\n');`, 20000).catch(() => "");
  if (ESTADOS.test(t)) {
    veredicto = t.match(ESTADOS)?.[0] ?? "?";
    break;
  }
}
const segundos = Math.round((Date.now() - tInicio) / 1000);
clearInterval(temporizador);
const perfil = await enviar("Profiler.stop").catch((e) => {
  console.error(`Profiler.stop falló: ${e.message}`);
  return null;
});
const despues = await metricas();

/* ────────────────────────── agregación del perfil ────────────────────────── */

let top = [];
let muestras = 0;
let durMs = 0;
if (perfil?.profile) {
  const { nodes, samples, timeDeltas } = perfil.profile;
  muestras = samples.length;
  durMs = Math.round(timeDeltas.reduce((a, b) => a + b, 0) / 1000);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const porNodo = new Map();
  for (let i = 0; i < samples.length; i++) {
    const n = byId.get(samples[i]);
    if (!n) continue;
    const cf = n.callFrame;
    const clave = `${cf.functionName || "(anónima)"} @ ${(cf.url ?? "").split("/").pop()}:${cf.lineNumber + 1}`;
    porNodo.set(clave, (porNodo.get(clave) ?? 0) + (timeDeltas[i] ?? 0));
  }
  top = [...porNodo.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([k, us]) => ({ funcion: k, ms: Math.round(us / 1000), pct: Math.round((us / (durMs * 1000)) * 1000) / 10 }));
}

const deltas = {};
for (const k of Object.keys(despues)) {
  if (typeof despues[k] === "number" && typeof antes[k] === "number") {
    const d = despues[k] - antes[k];
    if (d > 0.001) deltas[k] = Math.round(d * 1000) / 1000;
  }
}

const salida = {
  fixture: FIXTURE,
  medidoEn: new Date().toISOString(),
  segundos,
  veredicto,
  deltasRendimiento: deltas,
  perfil: { muestras, durMs, top },
  sistema: muestreo,
  consola: consola.filter((c) => /\[e14\]|\[molde\]|ocr|tess|rapid|render|banda/i.test(c)).slice(-40),
};
const archivo = join(RESULTADOS, `perfil-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(archivo, JSON.stringify(salida, null, 2));

console.log(`escaneo ${segundos}s · veredicto ${veredicto ?? "sin"} · ${archivo}`);
console.log("métricas CDP (delta):", JSON.stringify(deltas));
console.log("top tiempo propio del renderer:");
for (const t of top.slice(0, 18)) console.log(`  ${String(t.ms).padStart(6)} ms  ${String(t.pct).padStart(5)}%  ${t.funcion}`);
console.log("CPU/RSS durante el escaneo:");
for (const m of muestreo) console.log(`  ${String(m.ms).padStart(6)} ms  ${m.rss || "-"}  ${(m.cpu ?? []).join(" | ").slice(0, 180)}`);
ws.close();
process.exit(veredicto ? 0 : 1);
