/**
 * visor-a56.mjs — verifica en el A56 el chip «VER LO LEÍDO» SIEMPRE visible:
 * importa UN fixture impreso desde /dev-fixtures, espera el veredicto, palpa
 * el chip (debe existir sin modo dev y en el estado que sea), lo pulsa y
 * captura el documento del visor: HTML renderizado + .md/.json/html-fuente en
 * texto plano — «lo que el motor leyó en crudo».
 *
 * Cero dependencias: conductor CDP crudo (WebSocket global de Node 24), igual
 * que impresos-a56.mjs. NO borra cachés ni IndexedDB: el service worker se
 * BYPASEA solo para esta sesión (Network.setBypassServiceWorker) y se recarga.
 *
 * Uso: node scripts/entrega/visor-a56.mjs [fixture]
 *   fixture default: imp-recibo-impreso-01.jpg
 *
 * Requisitos: Chrome abierto en http://localhost:3100 y
 *   adb reverse tcp:3100 tcp:3100
 *   adb forward tcp:9223 localabstract:chrome_devtools_remote
 *
 * Deja en scripts/resultados/:
 *   visor-a56-<fixture>-<ts>.md   (meta + markdown crudo)
 *   visor-a56-<fixture>-<ts>.json (json datalab-convert crudo)
 *   a56-visor-chip-<ts>.png · a56-visor-doc-<ts>.png
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "..", "..");
const RESULTADOS = join(RAIZ, "scripts", "resultados");
const CDP = (() => {
  const i = process.argv.indexOf("--cdp");
  return i > -1 ? process.argv[i + 1] : "http://127.0.0.1:9223";
})();
const URL_APP = "http://localhost:3100/";
const FIXTURE = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "imp-recibo-impreso-01.jpg";
const ESTADOS_RE = "ÓPTIMA|ADVERTENCIA|RECHAZADA|NO SE PUDO VERIFICAR|REVISIÓN HUMANA";

mkdirSync(RESULTADOS, { recursive: true });
const log = (l) => console.log(l);

/* ───────────────────────── adb (despertar + captura) ─────────────────────── */
const ADB = (() => {
  for (const c of [process.env.TAMIZ_ADB, "C:\\platform-tools\\adb.exe", "adb"].filter(Boolean)) {
    try {
      execFileSync(c, ["version"], { stdio: "ignore" });
      return c;
    } catch {
      /* siguiente */
    }
  }
  return "adb";
})();
const SERIAL = (() => {
  try {
    const out = execFileSync(ADB, ["devices"], { encoding: "utf-8" });
    const s = out
      .split("\n")
      .slice(1)
      .map((l) => l.trim().split(/\s+/))
      .filter((p) => p[1] === "device")
      .map((p) => p[0]);
    return s.length === 1 ? s[0] : null;
  } catch {
    return null;
  }
})();
const baseAdb = () => (SERIAL ? ["-s", SERIAL] : []);
function captura(nombre) {
  try {
    const png = execFileSync(ADB, [...baseAdb(), "exec-out", "screencap", "-p"], {
      maxBuffer: 30 * 1024 * 1024,
    });
    writeFileSync(join(RESULTADOS, nombre), png);
    return nombre;
  } catch {
    return null;
  }
}

/* ─────────────────────────── sesión CDP mínima ───────────────────────────── */
class Pagina {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pend = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pend.has(m.id)) {
        const p = this.pend.get(m.id);
        this.pend.delete(m.id);
        p(m);
      }
    };
  }
  enviar(method, params = {}) {
    return new Promise((res, rej) => {
      const n = ++this.id;
      this.pend.set(n, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
      this.ws.send(JSON.stringify({ id: n, method, params }));
    });
  }
  async eval(cuerpo, timeout = 120000) {
    const r = await this.enviar("Runtime.evaluate", {
      expression: `(async () => { ${cuerpo} })()`,
      awaitPromise: true,
      returnByValue: true,
      timeout,
    });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails.exception?.description ?? r.exceptionDetails.text;
      throw new Error(`página: ${String(d).slice(0, 400)}`);
    }
    return r.result?.value;
  }
  async evalRe(cuerpo, { intentos = 6, espera = 2500 } = {}) {
    let ultimo = null;
    for (let i = 0; i < intentos; i++) {
      try {
        return await this.eval(cuerpo);
      } catch (e) {
        ultimo = e;
        if (!/navigated or closed|Cannot find context|not attached|target closed|Execution context/i.test(String(e))) throw e;
        await this.dormir(espera);
      }
    }
    throw ultimo;
  }
  dormir(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
}

async function listarTargets() {
  return (await fetch(`${CDP}/json/list`)).json();
}

async function conectar(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = () => rej(new Error("CDP: no se pudo abrir el websocket"));
  });
  return new Pagina(ws);
}

async function elegirApp() {
  for (let i = 0; i < 20; i++) {
    const lista = await listarTargets().catch(() => []);
    const c = lista.find((p) => p.type === "page" && (p.url ?? "").includes("localhost:3100"));
    if (c) return c;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("sin pestaña de la app en Chrome del teléfono");
}

/* ───────────────────────────────── flujo ─────────────────────────────────── */

log(`[visor] fixture=${FIXTURE} · cdp=${CDP}`);
// Los visores blob ya abiertos (selección del operador) se respetan: solo se
// captura la pestaña NUEVA que abra esta corrida.
const existentes = new Set(
  (await listarTargets().catch(() => []))
    .filter((t) => t.type === "page" && (t.url ?? "").startsWith("blob:"))
    .map((t) => t.id),
);
const app = await conectar(await elegirApp());
await app.enviar("Runtime.enable").catch(() => {});
await app.enviar("Page.enable").catch(() => {});
await app.enviar("Network.enable").catch(() => {});
// Bypass SOLO de sesión: SW fuera del camino sin borrar caches ni IndexedDB.
await app.enviar("Network.setCacheDisabled", { cacheDisabled: true }).catch(() => {});
await app.enviar("Network.setBypassServiceWorker", { bypass: true }).catch(() => {});

await app.enviar("Page.bringToFront").catch(() => {});
await app.enviar("Page.navigate", { url: URL_APP }).catch(() => {});
const montada = await app.evalRe(`
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    if (document.querySelector('input[type=file]')) {
      const g = [...document.querySelectorAll('button')].find((b) => /Entendido|Cerrar|Empezar/i.test(b.textContent || ''));
      if (g) g.click();
      return true;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
`);
if (!montada) throw new Error("la app no montó el input de importación");

const t0 = Date.now();
const iny = await app.evalRe(`
  const resp = await fetch('/dev-fixtures/' + ${JSON.stringify(FIXTURE)});
  if (!resp.ok) return 'fetch HTTP ' + resp.status;
  const blob = await resp.blob();
  const file = new File([blob], ${JSON.stringify(FIXTURE)}, { type: blob.type || 'image/jpeg' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const i = document.querySelector('input[type=file]:not([capture])');
  if (!i) return 'sin input de importación';
  i.files = dt.files;
  i.dispatchEvent(new Event('change', { bubbles: true }));
  return null;
`);
if (iny) throw new Error(`inyección: ${iny}`);

let veredicto = null;
while (Date.now() - t0 < 300000) {
  await app.dormir(3000);
  const cuerpo = await app.eval(`return document.body.innerText.replace(/\\n{2,}/g, '\\n');`).catch(() => "");
  if (new RegExp(ESTADOS_RE).test(cuerpo)) {
    veredicto = cuerpo;
    break;
  }
}
if (!veredicto) throw new Error("sin veredicto en 300 s");
const segundos = Math.round((Date.now() - t0) / 1000);

const chip = await app.eval(`
  const b = document.querySelector('[data-testid="conversion-dev"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { texto: b.textContent.trim(), dis: b.disabled, x: r.x + r.width / 2, y: r.y + r.height / 2 };
`);
log(`[visor] veredicto en ${segundos}s · chip=${chip ? `«${chip.texto}» (${Math.round(chip.x)},${Math.round(chip.y)})` : "AUSENTE"}`);
if (!chip) throw new Error("el chip NO está visible sobre el acta (regresión del cambio)");
captura(`a56-visor-chip-${Date.now()}.png`);

let blob = null;
for (let intento = 1; intento <= 3 && !blob; intento++) {
  const c = await app.eval(`
    const b = document.querySelector('[data-testid="conversion-dev"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  `);
  if (!c) throw new Error("el chip desapareció antes del toque");
  await app.enviar("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: c.x, y: c.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }],
  });
  await app.dormir(80);
  await app.enviar("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  log(`[visor] toque ${intento} sobre el chip`);
  const espera = Date.now();
  while (Date.now() - espera < 90000 && !blob) {
    await app.dormir(3000);
    const lista = await listarTargets().catch(() => []);
    blob =
      lista.find(
        (p) => p.type === "page" && (p.url ?? "").startsWith("blob:") && !existentes.has(p.id),
      ) ?? null;
  }
  if (!blob) {
    const est = await app.eval(`const b=document.querySelector('[data-testid="conversion-dev"]'); return b?b.textContent.trim():'?';`).catch(() => "?");
    log(`[visor] intento ${intento}: sin pestaña aún (chip «${est}») — reintento`);
  }
}
if (!blob) throw new Error("el visor no abrió pestaña tras 3 gestos");

const visor = await conectar(blob);
await visor.enviar("Runtime.enable").catch(() => {});
const ts = new Date().toISOString().replace(/[:.]/g, "-");
const base = join(RESULTADOS, `visor-a56-${FIXTURE.replace(/\.[a-z]+$/i, "")}-${ts}`);
let meta = "";
let md = "";
let json = "";
let resumen = [];
for (let i = 0; i < 15; i++) {
  try {
    const datos = await visor.eval(`
      const pre = [...document.querySelectorAll('#fuente details pre')].map((p) => p.textContent);
      return {
        meta: document.querySelector('dl.meta')?.innerText ?? '',
        resumen: [...document.querySelectorAll('.resumen .fila')].map((f) => ({
          et: f.querySelector('dt')?.textContent?.trim() ?? '',
          valor: f.querySelector('dd')?.innerText?.trim() ?? '',
          imagen: Boolean(f.querySelector('dd img')),
          estado: f.querySelector('dd .estado')?.textContent?.trim() ?? '',
        })),
        md: pre[0] ?? '',
        json: pre[1] ?? '',
        htmlFuente: pre[2] ?? '',
      };
    `);
    if (datos.md) {
      meta = datos.meta;
      md = datos.md;
      json = datos.json;
      resumen = datos.resumen;
      writeFileSync(`${base}.html-fuente.html`, datos.htmlFuente, "utf8");
      break;
    }
  } catch {
    /* el blob aún no cargó */
  }
  await visor.dormir(2000);
}
if (!md) throw new Error("el visor abrió pero el markdown vino vacío");

// Resumen «lo importante» del inicio (fecha, receptor, DNI, firmas).
const resumenTexto = resumen.length
  ? resumen
      .map(
        (f) =>
          `${f.et} = ${f.imagen ? "[imagen]" : f.valor || "—"}${f.estado ? ` (${f.estado})` : ""}`,
      )
      .join(" · ")
  : "(sin campos de molde)";
log(`[visor] resumen: ${resumenTexto}`);
await visor
  .eval(`
    const s = document.querySelector('.resumen');
    if (s) s.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -10);
    return null;
  `)
  .catch(() => {});
await visor.dormir(400);
captura(`a56-visor-top-${Date.now()}.png`);

// Selección por TOQUE sobre las cajas de palabras del OCR (3 primeras).
const cajas = await visor.eval(`
  const w = [...document.querySelectorAll('.wc')].slice(0, 3);
  if (w[0]) { w[0].scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 400)); }
  return w.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
`);
for (const c of cajas) {
  await visor.enviar("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: c.x, y: c.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }],
  });
  await visor.dormir(60);
  await visor.enviar("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await visor.dormir(150);
}
const marcadasDe = () =>
  visor.eval(`
    return [...document.querySelectorAll('.sel-item')]
      .filter((s) => getComputedStyle(s).display !== 'none')
      .map((s) => s.textContent);
  `);
let marcadas = await marcadasDe();
if (marcadas.length === 0) {
  // Cajas de 2-5 px en pantalla: si el gesto sintético no las alcanzó, clic DOM.
  await visor.eval(`
    [...document.querySelectorAll('.wc')].slice(0, 3).forEach((el) => el.click());
    return null;
  `);
  marcadas = await marcadasDe();
}
log(`[visor] selección: ${marcadas.length} palabra(s) marcadas · ${marcadas.slice(0, 3).join(" · ") || "(ninguna)"}`);
captura(`a56-visor-doc-${Date.now()}.png`);

writeFileSync(
  `${base}.md`,
  `# Visor «VER LO LEÍDO» en A56 — ${FIXTURE}\n\n- Fecha: ${new Date().toISOString()}\n- Veredicto alcanzado en ${segundos} s\n- Chip visible sin modo dev: sí («${chip.texto}»)\n- Palabras marcadas por toque: ${marcadas.length}\n\n## Lo importante (resumen del inicio)\n\n${
    resumen.length
      ? resumen
          .map(
            (f) =>
              `- **${f.et}**: ${f.imagen ? "[imagen]" : f.valor || "—"}${f.estado ? ` (${f.estado})` : ""}`,
          )
          .join("\n")
      : "(sin campos de molde)"
  }\n\n## Meta\n\n\`\`\`\n${meta}\n\`\`\`\n\n## Palabras marcadas\n\n${marcadas.length ? marcadas.join("\n") : "(ninguna)"}\n\n## Markdown crudo del motor\n\n${md}\n`,
  "utf8",
);
writeFileSync(`${base}.json`, json, "utf8");

const kb = (s) => (Buffer.byteLength(s, "utf8") / 1024).toFixed(1);
log(`[visor] abierto · md ${kb(md)} KB · json ${kb(json)} KB`);
log(`[visor] evidencia: ${base}.md / .json`);
log(`[visor] primeras líneas del md:\n${md.split("\n").slice(0, 14).join("\n")}`);
try {
  visor.ws.close();
} catch {
  /* best-effort */
}
try {
  app.ws.close();
} catch {
  /* la pestaña de la app queda viva */ 
}