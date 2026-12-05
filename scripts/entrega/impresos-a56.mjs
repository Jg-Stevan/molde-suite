/**
 * impresos-a56.mjs — banco E2E del corpus IMPRESO real en el Galaxy A56.
 *
 * Mide lo que el plan §O exige en el teléfono: identificación automática del
 * documento (5 recibos de pago + 4 comprobantes de entrega), veredicto honesto,
 * los campos que Tamiz leyó y si el autoguardado archivó o no. Solo LEE el
 * estado del dispositivo (IndexedDB `e14-jornada-v1`) antes/después de cada
 * corrida: no borra historial, cachés ni IndexedDB del operador.
 *
 * Cero dependencias: conductor CDP crudo (WebSocket global de Node 24) contra
 * el Chrome del teléfono, como scripts/entrega/bench-ocr. El Playwright del
 * arnés clásico ya no está instalado en el repo. Los JPG se sirven desde
 * /dev-fixtures/ (gitignored) y se inyectan como File real en el input de
 * importación — el mismo camino que el picker del operador.
 *
 * Requiere contexto seguro (crypto.subtle del catálogo y el decode):
 *   adb -s <serial> reverse tcp:3100 tcp:3100
 *   adb forward tcp:9223 localabstract:chrome_devtools_remote
 *
 * Uso:
 *   node scripts/entrega/impresos-a56.mjs [--solo <texto>] [--caliente] [--cdp URL]
 *
 * --solo     filtra fixtures por nombre o etiqueta
 * --caliente al final repite el PRIMER fixture sin recarga (número caliente,
 *            sin init en frío de Tesseract, para separar costes)
 *
 * Salida: consola + scripts/resultados/a56-impresos.log,
 * scripts/resultados/a56-impresos-<ts>.json y capturas a56-imp-<n>-<tag>.png.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "..", "..");
const RESULTADOS = join(RAIZ, "scripts", "resultados");
/** adb no está en el PATH del entorno Git Bash: se resuelve por candidatos
 *  (variable, instalación canónica, PATH) verificando que responda. */
const ADB = (() => {
  const candidatos = [process.env.TAMIZ_ADB, "C:\\platform-tools\\adb.exe", "adb"].filter(Boolean);
  for (const c of candidatos) {
    try {
      execFileSync(c, ["version"], { stdio: "ignore" });
      return c;
    } catch {
      /* siguiente candidato */
    }
  }
  return "adb";
})();

const arg = (nombre, porDefecto) => {
  const i = process.argv.indexOf(nombre);
  return i > -1 ? process.argv[i + 1] : porDefecto;
};
const CDP = arg("--cdp", "http://127.0.0.1:9223");
const SOLO = arg("--solo", null);
const CALIENTE = process.argv.includes("--caliente");
const URL_APP = "http://localhost:3100/";

/** Corpus impreso real (fuera del repo; copiado a public/dev-fixtures/). */
const FIXTURES = [
  { archivo: "imp-recibo-impreso-01.jpg", familia: "recibo", etiqueta: "recibo-impreso-01" },
  { archivo: "imp-recibo-impreso-02.jpg", familia: "recibo", etiqueta: "recibo-impreso-02" },
  { archivo: "imp-recibo-a-impreso-firmas-vacias-01.jpg", familia: "recibo", etiqueta: "recibo-firmas-vacias-01" },
  { archivo: "imp-recibo-a-impreso-firmas-vacias-02.jpg", familia: "recibo", etiqueta: "recibo-firmas-vacias-02" },
  { archivo: "imp-recibo-a-impreso-firmas-vacias-03.jpg", familia: "recibo", etiqueta: "recibo-firmas-vacias-03" },
  { archivo: "imp-comprobante-a-impreso-firmas-vacias-01.jpg", familia: "comprobante", etiqueta: "comprobante-firmas-vacias-01" },
  { archivo: "imp-comprobante-a-impreso-firmas-vacias-02.jpg", familia: "comprobante", etiqueta: "comprobante-firmas-vacias-02" },
  { archivo: "imp-comprobante-a-impreso-firmas-vacias-03.jpg", familia: "comprobante", etiqueta: "comprobante-firmas-vacias-03" },
  { archivo: "imp-comprobante-a-impreso-firmas-vacias-04.jpg", familia: "comprobante", etiqueta: "comprobante-firmas-vacias-04" },
];

const ESPERADO = {
  recibo: /RECIBO DE PAGO/i,
  comprobante: /COMPROBANTE DE ENTREGA/i,
};

/** Los tres desenlaces: «NO SE PUDO VERIFICAR» es el texto real del banner
 *  EN_REVISION_HUMANA (lib/documento/ui/banner.ts:tituloDelAviso). */
const ESTADOS_RE = "ÓPTIMA|ADVERTENCIA|RECHAZADA|NO SE PUDO VERIFICAR|REVISIÓN HUMANA";
const ESTADOS = new RegExp(ESTADOS_RE);

mkdirSync(RESULTADOS, { recursive: true });
const LOG = join(RESULTADOS, "a56-impresos.log");
function progreso(linea) {
  console.log(linea);
  try {
    appendFileSync(LOG, `${new Date().toISOString()} ${linea}\n`);
  } catch {
    /* evidencia best-effort */
  }
}

/* ─────────────────────────── adb (despertar + captura) ───────────────────── */

function serialAdb() {
  if (process.env.TAMIZ_ADB_SERIAL) return process.env.TAMIZ_ADB_SERIAL;
  try {
    const salida = execFileSync(ADB, ["devices"], { encoding: "utf-8" });
    const seriales = salida
      .split("\n")
      .slice(1)
      .map((l) => l.trim().split(/\s+/))
      .filter((p) => p[1] === "device")
      .map((p) => p[0]);
    return seriales.length === 1 ? seriales[0] : null;
  } catch {
    return null;
  }
}
const SERIAL = serialAdb();
const baseAdb = () => (SERIAL ? ["-s", SERIAL] : []);

function despertar() {
  try {
    execFileSync(ADB, [...baseAdb(), "shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
    execFileSync(ADB, [...baseAdb(), "shell", "input", "keyevent", "82"]);
    execFileSync(ADB, [
      ...baseAdb(),
      "shell",
      "am",
      "start",
      "-n",
      "com.android.chrome/com.google.android.apps.chrome.Main",
    ]);
  } catch {
    /* sin adb: se intenta igualmente por CDP */
  }
}

function capturaDispositivo(nombre) {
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

/* ───────────────────────────── sesión CDP mínima ─────────────────────────── */

async function elegirTarget() {
  const lista = await (await fetch(`${CDP}/json/list`)).json();
  const candidatas = lista.filter(
    (p) => p.type === "page" && (p.url ?? "").includes("localhost:3100"),
  );
  if (!candidatas.length) throw new Error(`sin pestaña de ${URL_APP} en ${CDP}`);
  if (candidatas.length > 1) {
    progreso(
      `AVISO: ${candidatas.length} pestañas de :3100 — se usa la primera (${candidatas
        .map((c) => c.id)
        .join(",")})`,
    );
  }
  return candidatas[0];
}

class Pagina {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pend = new Map();
    this.consola = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pend.has(m.id)) {
        const p = this.pend.get(m.id);
        this.pend.delete(m.id);
        p(m);
        return;
      }
      if (m.method === "Runtime.consoleAPICalled") {
        const t = (m.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ");
        if (/error|falló|fail|\[e14\]|\[molde\]|\[tamiz:/i.test(t)) this.consola.push(t.slice(0, 400));
      } else if (m.method === "Runtime.exceptionThrown") {
        const d =
          m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text;
        this.consola.push(`[pageerror] ${String(d).slice(0, 300)}`);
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
  /** Ejecuta un cuerpo de función (con `return`) dentro de la página. */
  async eval(cuerpo, timeout = 280000) {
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
  async traerAlFrente() {
    await this.enviar("Page.bringToFront").catch(() => {});
  }
  dormir(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
  /** `eval` con reintentos: navegar/cerrar el target tira el contexto de
   *  ejecución y Chrome Android recambia el target cuando la pestaña se
   *  congela. Sin reintento, un solo cambio de contexto mataba la corrida. */
  async evalRe(cuerpo, { intentos = 8, espera = 3000, timeout = 280000 } = {}) {
    let ultimo = null;
    for (let i = 0; i < intentos; i++) {
      try {
        return await this.eval(cuerpo, timeout);
      } catch (e) {
        ultimo = e;
        if (!/navigated or closed|Cannot find context|not attached|target closed|Execution context/i.test(String(e))) {
          throw e;
        }
        await this.dormir(espera);
        await this.reconectar().catch(() => {});
      }
    }
    throw ultimo;
  }
  /** Reactiva el dominio tras un cambio de contexto (el target sigue vivo). */
  async reconectar() {
    await this.enviar("Runtime.enable").catch(() => {});
    await this.enviar("Page.enable").catch(() => {});
  }
}

/* ───────────────────────────────── lecturas ──────────────────────────────── */

/** Estado persistido (SOLO lectura): archivadas, historial, biblioteca de
 *  moldes (versión y origen), service workers y marca del catálogo. */
function estadoDispositivo() {
  return pg.evalRe(`
    const abrir = (nombre, version) => new Promise((res, rej) => {
      const r = indexedDB.open(nombre, version);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const pedir = (req) => new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const salida = { archivadas: null, historial: null, moldes: null, sw: null, enRevision: null };
    try { salida.sw = (await navigator.serviceWorker.getRegistrations()).length; } catch (e) { console.warn('[a56] serviceWorker no legible:', String(e).slice(0, 60)); }
    try {
      const db = await abrir('e14-jornada-v1');
      const estado = await pedir(db.transaction('estado','readonly').objectStore('estado').get('jornada'));
      salida.archivadas = estado && estado.archivadas ? Object.keys(estado.archivadas).length : 0;
      salida.historial = Array.isArray(estado && estado.historial) ? estado.historial.length : 0;
      const acta = await pedir(db.transaction('acta','readonly').objectStore('acta').get('en-revision'));
      salida.enRevision = acta ? String(acta.evaluacionMolde && acta.evaluacionMolde.moldeNombre || acta.estado || 'acta') : null;
      db.close();
    } catch (e) {
      console.warn('[a56] jornada IDB no legible:', String(e).slice(0, 60));
    }
    try {
      const db = await abrir('tamiz-moldes-v1');
      const filas = await pedir(db.transaction('moldes','readonly').objectStore('moldes').getAll());
      salida.moldes = filas.map((f) => ({ nombre: f.nombre, version: f.version, origen: (f.json && f.json.meta) ? f.json.meta.origen : null }));
      db.close();
    } catch (e) {
      console.warn('[a56] catálogo de moldes no legible:', String(e).slice(0, 60));
    }
    salida.marcaCatalogo = localStorage.getItem('tamiz.catalogoMoldes.v1');
    salida.url = location.href;
    return salida;
  `);
}

/** Huella del resultado en pantalla. La app reanima el acta «en revisión» al
 *  recargar: sin huella no hay forma de distinguir el acta nueva de la vieja.
 *  En un poll, `undefined` = la página está cambiando de contexto (se ignora
 *  el tick), `null` = no hay tarjeta de verificación montada. */
async function huella() {
  try {
    return await pg.eval(
      `
      const c = document.querySelector('[data-testid="checklist-counter"]');
      if (!c) return null;
      const det = document.querySelector('[data-testid="verificacion-detalle"]');
      const d = det ? det.innerText : '';
      const est = document.body.innerText.match(/${ESTADOS_RE}/);
      return [c.getAttribute('aria-label'), c.textContent, est ? est[0] : '', d.length, d.slice(0, 400)].join('§');
    `,
      15000,
    );
  } catch {
    return undefined;
  }
}

async function cuerpoTexto() {
  try {
    return await pg.eval(`return document.body.innerText.replace(/\\n{2,}/g, '\\n');`, 15000);
  } catch {
    return "";
  }
}

/** Inyecta el JPG como File real en el input de importación (sin picker). */
function seleccionarArchivo(nombre) {
  return pg.evalRe(`
    const resp = await fetch('/dev-fixtures/' + ${JSON.stringify(nombre)});
    if (!resp.ok) return 'fetch HTTP ' + resp.status;
    const blob = await resp.blob();
    const file = new File([blob], ${JSON.stringify(nombre)}, { type: blob.type || 'image/jpeg' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const i = document.querySelector('input[type=file]:not([capture])');
    if (!i) return 'sin input de importación';
    i.files = dt.files;
    i.dispatchEvent(new Event('change', { bubbles: true }));
    return null;
  `);
}

/** Abre el acordeón de verificación, fuerza «todos los campos leídos» y lee. */
async function leerDetalle() {
  const resumen = await pg
    .evalRe(`
    const contra = document.querySelector('[data-testid="checklist-counter"]');
    const pista = document.querySelector('[data-testid="molde-pista"]');
    return {
      contador: contra ? (contra.getAttribute('aria-label') || contra.textContent) : null,
      pista: pista ? pista.textContent.trim() : null,
    };
  `)
    .catch(() => ({ contador: null, pista: null }));
  const detalle = await pg.evalRe(`
    const t = document.querySelector('[data-testid="verificacion-toggle"]');
    if (t) t.click();
    await new Promise((r) => setTimeout(r, 900));
    const todos = document.querySelector('[data-testid="toggle-mostrar-todos"]');
    if (todos && todos.getAttribute('aria-pressed') !== 'true') {
      todos.click();
      await new Promise((r) => setTimeout(r, 700));
    }
    const det = document.querySelector('[data-testid="verificacion-detalle"]');
    return det ? det.innerText.replace(/\\n{2,}/g, '\\n') : null;
  `);
  return { ...resumen, detalle };
}

const hayProceso = async () => {
  try {
    return await pg.eval(
      `return document.querySelectorAll('[data-testid="progreso-documento"]').length;`,
      15000,
    );
  } catch {
    return 0;
  }
};

/** Espera un veredicto DISTINTO de `h0` (la tarjeta anterior). */
async function esperarNuevoVeredicto(h0, ms = 360000) {
  const t0 = Date.now();
  let progresoVisto = false;
  while (Date.now() - t0 < ms) {
    await pg.dormir(3000);
    await pg.traerAlFrente();
    if (await hayProceso()) progresoVisto = true;
    const h = await huella();
    if (h === undefined) continue; // la página está cambiando de contexto
    if (h && h !== h0) {
      const texto = await cuerpoTexto();
      if (ESTADOS.test(texto)) return { texto, progresoVisto, ms: Date.now() - t0 };
    }
  }
  return null;
}

/** Corrida caliente (misma imagen, sin recarga): el resultado puede ser
 *  idéntico, así que se espera a ver el indicador de proceso y a que termine. */
async function esperarCaliente(h0, ms = 240000) {
  const t0 = Date.now();
  let arranco = false;
  while (Date.now() - t0 < ms) {
    await pg.dormir(2000);
    await pg.traerAlFrente();
    const proceso = await hayProceso();
    const h = await huella();
    if (h === undefined) continue;
    if (proceso) arranco = true;
    const termino = arranco ? !proceso : Boolean(h && h !== h0);
    if (termino && h) {
      const texto = await cuerpoTexto();
      if (ESTADOS.test(texto)) return { texto };
    }
  }
  return null;
}

/** Vuelve a la vista de escaneo (cierra la tarjeta de revisión). */
const volverAEscaneo = () =>
  pg
    .eval(`
    const b = [...document.querySelectorAll('button')].find((x) =>
      /Volver a la vista anterior|REPETIR|ESCANEAR/i.test(x.textContent || ''));
    if (b) b.click();
    return b ? 'clic' : 'sin botón';
  `)
    .catch(() => "error");

/** Tiempos por etapa del acta en revisión: el motor universal persiste
 *  `render_ms / ocr_ms / motor_ms` y el bridge del escaneo deja el resto. Es la
 *  única forma de decir DÓNDE se va el tiempo sin adivinar. */
async function tiemposActa() {
  try {
    return await pg.eval(
      `
      const abrir = (n) => new Promise((res, rej) => { const r = indexedDB.open(n); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const pedir = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      const db = await abrir('e14-jornada-v1');
      const acta = await pedir(db.transaction('acta','readonly').objectStore('acta').get('en-revision'));
      db.close();
      if (!acta) return null;
      return {
        id: acta.id ?? null,
        estado: acta.estado ?? acta.status ?? null,
        tiempos: acta.tiempos ?? acta.diagnostico?.tiempos ?? null,
        // peso de la entrada: el acta guarda las fotos como dataURL (NO se
        // devuelven — solo longitud, que es lo que manda al decoder y al OCR).
        fotos: Object.entries(acta)
          .filter(([, v]) => typeof v === 'string' && v.indexOf('data:image') === 0)
          .map((e) => e[0] + ':' + Math.round(e[1].length / 1024) + 'KB'),
        molde: acta.evaluacionMolde ? {
          nombre: acta.evaluacionMolde.moldeNombre,
          ok: acta.evaluacionMolde.ok,
          total: acta.evaluacionMolde.total,
          score: acta.evaluacionMolde.score,
          tiempos: acta.evaluacionMolde.tiempos,
        } : null,
      };
    `,
      20000,
    );
  } catch {
    return null;
  }
}

/** Muestra de CPU del Chrome (evidencia de QUÉ proceso se come el tiempo). */
function cpuChrome() {
  try {
    const salida = execFileSync(ADB, [...baseAdb(), "shell", "dumpsys", "cpuinfo"], {
      encoding: "utf-8",
      timeout: 15000,
    });
    const linea = salida
      .split("\n")
      .find((l) => /com\.android\.chrome(?!:)/.test(l) || /com\.android\.chrome:/.test(l));
    return (linea ?? "").trim().slice(0, 160);
  } catch {
    return null;
  }
}

/** Muestreo de CPU del Chrome mientras corre el pipeline (arranque/parada). */
function iniciarMuestreoCpu() {
  const muestras = [];
  const t0 = Date.now();
  const temporizador = setInterval(() => {
    const c = cpuChrome();
    if (c) muestras.push({ ms: Date.now() - t0, cpu: c });
  }, 4000);
  return {
    muestras,
    parar() {
      clearInterval(temporizador);
      return muestras;
    },
  };
}

/* ───────────────────────────────── banco ────────────────────────────────── */

const objetivo = await elegirTarget();
const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = () => rej(new Error("CDP: no se pudo abrir el websocket"));
});
const pg = new Pagina(ws);
await pg.enviar("Runtime.enable").catch(() => {});
await pg.enviar("Page.enable").catch(() => {});

const filas = [];
let indice = 0;
const CORRER = SOLO
  ? FIXTURES.filter((f) => f.etiqueta.includes(SOLO) || f.archivo.includes(SOLO))
  : FIXTURES;

despertar();

try {
  const inicio = await estadoDispositivo();
  progreso(
    `A56 impresos inicio · CDP=${CDP} · target=${objetivo.id} · sw=${inicio.sw} · ` +
      `archivadas=${inicio.archivadas} · historial=${inicio.historial} · ` +
      `marcaCatálogo=${inicio.marcaCatalogo} · enRevisión=${inicio.enRevision} · ` +
      `moldes=${JSON.stringify(inicio.moldes)}`,
  );
  const viejos = (inicio.moldes ?? []).filter((m) => m.version !== "1.5.0");
  if (viejos.length) progreso(`AVISO: moldes fuera de v1.5.0 → ${JSON.stringify(viejos)}`);

  for (const { archivo, familia, etiqueta } of CORRER) {
   try {
    // Recarga dura: cada fixture arranca del mismo estado. No se limpia caché
    // ni IndexedDB (los datos del dispositivo quedan intactos).
    await pg.enviar("Page.navigate", { url: URL_APP }).catch(() => {});
    const montada = await pg.evalRe(`
      const t0 = Date.now();
      while (Date.now() - t0 < 120000) {
        if (document.querySelector('input[type=file]')) {
          const g = [...document.querySelectorAll('button')].find((b) =>
            /Entendido|Cerrar|Empezar/i.test(b.textContent || ''));
          if (g) g.click();
          return true;
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      return false;
    `);
    if (!montada) {
      filas.push({ fixture: etiqueta, error: "la app no montó el input de importación" });
      progreso(`FALLA ${etiqueta.padEnd(28)} la app no montó el input`);
      continue;
    }
    await pg.traerAlFrente();

    // Si la app reanimó el acta en revisión, se vuelve atrás hasta que la
    // tarjeta desaparezca: medir esa tarjeta vieja sería un resultado falso.
    let h0 = await huella();
    for (let i = 0; h0 && i < 3; i++) {
      await volverAEscaneo();
      await pg.dormir(4000);
      h0 = await huella();
    }

    const antes = await estadoDispositivo().catch(() => ({}));
    const t0 = Date.now();
    const muestreo = iniciarMuestreoCpu();
    const error = await seleccionarArchivo(archivo);
    if (error) {
      muestreo.parar();
      filas.push({ fixture: etiqueta, error: `inyección: ${error}` });
      progreso(`FALLA ${etiqueta.padEnd(28)} inyección: ${error}`);
      continue;
    }

    const esperado = await esperarNuevoVeredicto(h0);
    const cpu = muestreo.parar();
    if (!esperado) {
      filas.push({ fixture: etiqueta, error: "sin veredicto nuevo en 360 s" });
      progreso(`FALLA ${etiqueta.padEnd(28)} sin veredicto nuevo en 360 s`);
      capturaDispositivo(`a56-${String(++indice).padStart(2, "0")}-imp-error.png`);
      continue;
    }
    const segundos = Math.round((Date.now() - t0) / 1000);
    const texto = esperado.texto;
    const detalle = await leerDetalle();
    const despues = await estadoDispositivo().catch(() => ({}));
    // Desglose por etapa + peso de la entrada (la única forma honesta de decir
    // DÓNDE se van los segundos: fases del pipeline y render/ocr/motor del molde).
    const medicion = await tiemposActa();
    const tiempos = medicion;
    if (tiempos) {
      progreso(
        `     tiempos ${etiqueta}: ${Object.entries(tiempos.tiempos ?? {})
          .map(([k, v]) => `${k}=${v}ms`)
          .join(" ")}${tiempos.molde?.tiempos ? ` | molde ${tiempos.molde.nombre}: render=${tiempos.molde.tiempos.render_ms}ms ocr=${tiempos.molde.tiempos.ocr_ms}ms motor=${tiempos.molde.tiempos.motor_ms}ms` : ""}`,
      );
      progreso(`     entrada ${etiqueta}: ${(tiempos.fotos ?? []).join(" ") || "sin dataURL en el acta"}`);
    } else {
      progreso(`     tiempos ${etiqueta}: sin acta en revisión (no persistida)`);
    }

    const fila = {
      fixture: etiqueta,
      familia,
      segundos,
      estado: (texto.match(ESTADOS) ?? [])[0] ?? null,
      score: (texto.match(/\d+\.\d+\/10/) ?? [])[0] ?? null,
      contador: detalle.contador,
      molde: detalle.pista ?? (texto.match(/MOLDE:[^\n]{0,80}/) ?? [])[0] ?? null,
      identificada: ESPERADO[familia].test(texto),
      banner:
        (texto.match(/COMPROBANTE DE ENTREGA[^\n]{0,40}|RECIBO DE PAGO[^\n]{0,40}/i) ?? [])[0] ??
        null,
      aviso:
        (texto.match(/NO SE PUDO VERIFICAR[^\n]{0,140}|FIRMAS PENDIENTES[^\n]{0,140}/) ?? [])[0] ??
        null,
      archivadaAuto:
        (despues.archivadas ?? 0) > (antes.archivadas ?? 0) ||
        (despues.historial ?? 0) > (antes.historial ?? 0),
      archivadas: `${antes.archivadas}→${despues.archivadas}`,
      historial: `${antes.historial}→${despues.historial}`,
      detalle: detalle.detalle,
      tiempos,
      cpu,
      consola: pg.consola.slice(-12),
    };
    fila.captura = capturaDispositivo(`a56-${String(++indice).padStart(2, "0")}-imp-${etiqueta}.png`);
    filas.push(fila);

    const fallos = [];
    if (!fila.identificada) fallos.push("no identificó la familia esperada");
    if (fila.estado === "RECHAZADA") fallos.push("RECHAZADA en documento válido");
    if (!fila.contador) fallos.push("sin contador de verificación");
    if (fila.archivadaAuto && /NO SE PUDO VERIFICAR|REVISIÓN/.test(fila.estado ?? "")) {
      fallos.push("archivó una revisión humana (debe quedarse fuera)");
    }
    fila.fallos = fallos;
    progreso(
      `${fallos.length ? "FALLA" : "ok   "} ${etiqueta.padEnd(28)} ${String(fila.estado ?? "?").padEnd(20)} ` +
        `${String(fila.contador ?? "?").padEnd(26)} ${String(fila.segundos).padStart(3)}s · ` +
        `auto=${fila.archivadaAuto ? "sí" : "no"} (${fila.archivadas})` +
        (fallos.length ? ` ← ${fallos.join("; ")}` : ""),
    );
   } catch (e) {
    // Un fixture roto jamás debe tumbar el banco: se registra y se sigue.
    filas.push({ fixture: etiqueta, error: `banco: ${String(e).slice(0, 200)}` });
    progreso(`FALLA ${etiqueta.padEnd(28)} ${String(e).slice(0, 120)}`);
    await pg.reconectar().catch(() => {});
   }
  }

  if (CALIENTE && CORRER.length) {
    const { archivo, familia, etiqueta } = CORRER[0];
    await volverAEscaneo();
    await pg.dormir(4000);
    const h0 = await huella();
    const t0 = Date.now();
    const muestreoCaliente = iniciarMuestreoCpu();
    const error = await seleccionarArchivo(archivo);
    const esperado = error ? null : await esperarCaliente(h0);
    const cpuCaliente = muestreoCaliente.parar();
    const tCaliente = Math.round((Date.now() - t0) / 1000);
    const tiemposCaliente = esperado ? await tiemposActa() : null;
    progreso(
      `${esperado ? "ok   " : "FALLA"} CALIENTE ${etiqueta.padEnd(22)} ` +
        `${esperado ? (esperado.texto.match(ESTADOS) ?? [])[0] ?? "?" : "sin veredicto"} · ` +
        `${tCaliente}s`,
    );
    if (tiemposCaliente?.molde?.tiempos) {
      const tm = tiemposCaliente.molde.tiempos;
      progreso(
        `     caliente molde ${tiemposCaliente.molde.nombre}: render=${tm.render_ms}ms ` +
          `ocr=${tm.ocr_ms}ms motor=${tm.motor_ms}ms`,
      );
    }
    filas.push({
      fixture: `${etiqueta} (caliente)`,
      familia,
      segundos: tCaliente,
      estado: esperado ? (esperado.texto.match(ESTADOS) ?? [])[0] ?? null : null,
      error: error ?? (esperado ? null : "sin veredicto caliente"),
      tiempos: tiemposCaliente,
      cpu: cpuCaliente,
      caliente: true,
    });
  }
} finally {
  ws.close(); // solo se desconecta CDP; el Chrome del teléfono sigue vivo
}

const salida = join(
  RESULTADOS,
  `a56-impresos-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
);
writeFileSync(
  salida,
  JSON.stringify(
    {
      cdp: CDP,
      url: URL_APP,
      medidoEn: new Date().toISOString(),
      fixtures: CORRER.map((f) => f.etiqueta),
      filas,
    },
    null,
    2,
  ),
);
progreso(`JSON: ${salida}`);
const medibles = filas.filter((f) => !f.caliente);
const identificados = medibles.filter((f) => f.identificada).length;
const rechazos = medibles.filter((f) => f.estado === "RECHAZADA").length;
progreso(
  `RESUMEN: ${identificados}/${CORRER.length} identificados · rechazos ${rechazos} · ` +
    `con fallos ${filas.filter((f) => f.error || (f.fallos ?? []).length).length}`,
);
process.exit(filas.some((f) => f.error || (f.fallos ?? []).length) ? 1 : 0);
