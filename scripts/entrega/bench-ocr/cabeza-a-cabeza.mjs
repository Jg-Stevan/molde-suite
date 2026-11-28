#!/usr/bin/env bun
/**
 * cabeza-a-cabeza.mjs — veredicto medido entre la ruta Tesseract (página PSM 3
 * + segundo pase de banda fina PSM 6, mismo worker caliente) y LiteRT a página
 * completa. Consume el crudo de `medir.mjs --ruta` (misma página, coste del
 * recorte medido aparte) y evalúa los campos con la MISMA lógica de
 * extraer-campos.mjs, sobre las palabras en coordenadas de página.
 *
 *   bun cabeza-a-cabeza.mjs [a56 a12 a13] [--lado 1600]
 *
 * Salida: tabla de tiempo hasta 9/9 campos obligatorios, campos, etiquetas GT y
 * PSS por ruta y equipo; y por qué campo falla Tesseract página sola.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CAMPOS, EMOJI, agruparRenglones, evaluarCampo, norm } from "./extraer-campos.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const DATOS = join(RAIZ, "scripts/resultados/medicion-ocr");
const gt = JSON.parse(readFileSync(join(DATOS, "gt/etiquetas.json"), "utf8")).recibo;

const args = process.argv.slice(2);
const iLado = args.indexOf("--lado");
const LADO = iLado > -1 ? parseInt(args[iLado + 1], 10) : 1600;
const equipos = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--lado");
const lista = equipos.length ? equipos : ["a56", "a12", "a13"];

export const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

function evaluar(lineas, W, H) {
  const renglones = agruparRenglones(lineas ?? []);
  const res = CAMPOS.map((c) => evaluarCampo(c, renglones, W, H));
  const oblig = res.filter((r) => !r.campo.opcional && !r.campo.tinta);
  return { res, ok: oblig.filter((r) => r.estado === "ok").length, total: oblig.length };
}

function etiquetas(textos) {
  const t = norm(textos.filter(Boolean).join(" \n "));
  return gt.filter((e) => t.includes(norm(e))).length;
}

function fallos(res) {
  return res.filter((r) => !r.campo.opcional && !r.campo.tinta && r.estado !== "ok").map((r) => `${r.campo.id} ${EMOJI[r.estado] ?? r.estado}`);
}

// En ≤4 GB el worker de LiteRT muere al convivir con los ORT de la misma
// página (E19) y no se puede recrear (MODEL_COMPILE_FAILED). Ahí el único dato
// válido es la matriz con un motor por carga: se toma la corrida mediana.
function litertDeMatriz(eq, lado) {
  const p = join(DATOS, "motores", eq, "sinmolde-litert", "resultados-medicion.json");
  if (!existsSync(p)) return null;
  const j = JSON.parse(readFileSync(p, "utf8"));
  const rs = (j.resultados ?? []).filter(
    (x) => x.motor === "litert" && x.maestra === "A56-limpia3" && x.lado === lado && !x.error && (x.lineas ?? []).length,
  );
  if (!rs.length) return null;
  const orden = [...rs].sort((a, b) => a.ms - b.ms);
  const r = orden[Math.floor(orden.length / 2)];
  return {
    lineas: r.lineas,
    texto: r.texto,
    W: r.cropW ?? r.limpioW,
    H: r.cropH ?? r.limpioH,
    ms: rs.map((x) => x.ms),
    initMs: null,
    pssPicoMB: r.pssPicoMB ?? null,
    reps: rs.length,
    matriz: true,
  };
}

const filas = [];
for (const eq of lista) {
  const p = join(DATOS, "motores", eq, "ruta-cabeza", `ruta-cabeza-${LADO}.json`);
  if (!existsSync(p)) {
    console.log(`— ${eq}: sin crudo de ruta (${p.replace(RAIZ, ".")})`);
    continue;
  }
  const s = JSON.parse(readFileSync(p, "utf8"));
  const t = s.tess;
  let l = s.litert;
  let notaLitert = "";
  if (!l || l.code || !(l.ms ?? []).length) {
    const alt = litertDeMatriz(eq, LADO);
    if (alt) {
      l = alt;
      notaLitert = " · litert desde matriz (1 motor/página: este equipo no lo recrea con los 5 SDK cargados)";
    }
  }
  const todoTess = [...(t.pag ?? []), ...(t.band ?? [])];
  const evTessPag = evaluar(t.pag, t.W, t.H);
  const evTess = evaluar(todoTess, t.W, t.H);
  const litertOk = l && !l.code && (l.ms ?? []).length;
  const evLit = litertOk ? evaluar(l.lineas, l.W, l.H) : null;
  filas.push({
    eq,
    modelo: s.dispositivo?.modelo ?? eq,
    ruta: "tess_fast+banda",
    ms: med(t.sumaMs),
    rango: `${Math.min(...t.sumaMs)}-${Math.max(...t.sumaMs)}`,
    pag: med(t.pagMs),
    crop: med(t.cropMs),
    band: med(t.bandMs),
    init: t.initMs,
    ok: evTess.ok,
    total: evTess.total,
    gt: etiquetas([t.pagTexto, t.bandTexto]),
    pss: t.pssPicoMB,
    fallos: fallos(evTess.res),
  });
  if (evLit) {
    filas.push({
      eq,
      modelo: s.dispositivo?.modelo ?? eq,
      ruta: l.matriz ? `litert (matriz ${l.reps}rep)` : "litert",
      ms: med(l.ms),
      rango: `${Math.min(...l.ms)}-${Math.max(...l.ms)}`,
      pag: med(l.ms),
      crop: 0,
      band: 0,
      init: l.initMs ?? "?",
      ok: evLit.ok,
      total: evLit.total,
      gt: etiquetas([l.texto]),
      pss: l.pssPicoMB,
      fallos: fallos(evLit.res),
    });
  }
  console.log(`\n### ${eq} · ${s.dispositivo?.modelo ?? ""} · lado ${LADO} · reps ${t.reps}${notaLitert}`);
  console.log(`  fast página sola: campos ${evTessPag.ok}/${evTessPag.total} · falta: ${fallos(evTessPag.res).join(", ") || "nada"}`);
  console.log(`  fast página+banda: ms ${med(t.sumaMs)} [${Math.min(...t.sumaMs)}-${Math.max(...t.sumaMs)}] = página ${med(t.pagMs)} + recorte ${med(t.cropMs)} + banda ${med(t.bandMs)} · campos ${evTess.ok}/${evTess.total} · etiquetas ${etiquetas([t.pagTexto, t.bandTexto])}/${gt.length}`);
  if (evLit) console.log(`  litert: ms ${med(l.ms)} [${Math.min(...l.ms)}-${Math.max(...l.ms)}] · campos ${evLit.ok}/${evLit.total} · etiquetas ${etiquetas([l.texto])}/${gt.length}`);
  else console.log(`  litert: sin medición válida en página combinada (${s.litert?.code ?? "sin datos"}) y sin respaldo de matriz`);
}

console.log(`\n## Tabla`);
console.log(`| equipo | ruta | ms (mediana, rango) | página | recorte | 2.º pase | init | campos | etiquetas | PSS pico MB | falta |`);
console.log(`|---|---|---|---|---|---|---|---|---|---|---|`);
for (const f of filas) {
  console.log(`| ${f.eq} | ${f.ruta} | ${f.ms} (${f.rango}) | ${f.pag} | ${f.crop} | ${f.band} | ${f.init} | ${f.ok}/${f.total} | ${f.gt}/${gt.length} | ${f.pss ?? "?"} | ${f.fallos.join(", ") || "—"} |`);
}

const factor = (eq) => {
  const a = filas.find((f) => f.eq === eq && f.ruta === "tess_fast+banda");
  const b = filas.find((f) => f.eq === eq && f.ruta.startsWith("litert"));
  return a && b ? (b.ms / a.ms).toFixed(2) : null;
};
console.log(`\n## Veredicto`);
for (const eq of [...new Set(filas.map((f) => f.eq))]) {
  const a = filas.find((f) => f.eq === eq && f.ruta === "tess_fast+banda");
  const b = filas.find((f) => f.eq === eq && f.ruta.startsWith("litert"));
  if (!a || !b) continue;
  const igualPrecision = a.ok === b.ok && a.gt >= b.gt;
  console.log(
    `- ${eq}: ${igualPrecision ? "misma precisión" : `campos ${a.ok} vs ${b.ok}, etiquetas ${a.gt} vs ${b.gt}`}; ` +
      `fast+banda ${a.ms} ms vs litert ${b.ms} ms → ${a.ms <= b.ms ? `fast gana ${factor(eq)}×` : `litert gana ${(1 / factor(eq)).toFixed(2)}×`}`,
  );
}