/**
 * preparar-ocr.mjs — materializa en `apps/molde-studio/public/` los assets del
 * OCR del verificador (warp OpenCV + Tesseract fast PSM 3), con el mismo
 * régimen que `apps/tamiz/scripts/preparar` y `sincronizar-vendor`:
 *
 *  · Lo que YA viene en npm (worker y núcleos de tesseract.js 7) se copia del
 *    árbol instalado — no se versiona: un `.wasm` viejo con la lib nueva rompe
 *    en runtime, no en el build.
 *  · El worker del detector y el stub de OpenCV se copian de archivos YA
 *    versionados del monorepo (verificando el md5 del paquete).
 *  · Lo que no está en npm (core OpenCV, traineddata) se descarga UNA vez
 *    fijado por SHA-256: si el origen cambia, el script PARA.
 *
 * Runtime queda 100 % same-origin: sin CDN, sin red en producción.
 *
 * Uso: bun scripts/preparar-ocr.mjs   (lo invoca `predev`/`prebuild`)
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFIESTO = join(RAIZ, "scripts", "assets-ocr.lock.json");
const LOCK_PAQUETE = join(RAIZ, "..", "..", "packages", "scanner-core", "assets.lock.json");
const INTENTOS = 3;

const lock = JSON.parse(readFileSync(MANIFIESTO, "utf-8"));
const pkg = JSON.parse(readFileSync(join(RAIZ, "package.json"), "utf-8"));

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const md5 = (bytes) => createHash("md5").update(bytes).digest("hex");

/** Con bun workspaces el paquete puede vivir hoisted o aislado en
 *  node_modules/.bun/<pkg>@<ver>/node_modules/<pkg> (mismo helper que Tamiz). */
function dirDe(paquete) {
  const raices = [RAIZ, join(RAIZ, "..", "..")];
  for (const raiz of raices) {
    const clasico = join(raiz, "node_modules", paquete);
    if (existsSync(clasico)) return clasico;
  }
  for (const raiz of raices) {
    try {
      const bunDir = join(raiz, "node_modules", ".bun");
      for (const entrada of readdirSync(bunDir)) {
        if (entrada.startsWith(paquete + "@")) {
          const candidata = join(bunDir, entrada, "node_modules", paquete);
          if (existsSync(candidata)) return candidata;
        }
      }
    } catch {
      /* sin .bun — sigue */
    }
  }
  return join(RAIZ, "node_modules", paquete);
}

let copiados = 0;
let omitidos = 0;

function copiaVerificada(src, dst, { hash, tipo = "sha256" } = {}) {
  if (!existsSync(src)) {
    console.error(`BLOQUEADA: falta ${src} — corre \`bun install\` o revisa el manifiesto.`);
    process.exit(1);
  }
  const bytes = readFileSync(src);
  if (hash) {
    const actual = tipo === "md5" ? md5(bytes) : sha256(bytes);
    if (actual !== hash) {
      console.error(`BLOQUEADA: ${src} ${tipo} ${actual} ≠ ${hash} — el archivo no es el probado.`);
      process.exit(1);
    }
  }
  if (existsSync(dst) && statSync(dst).size === bytes.length && Buffer.compare(readFileSync(dst), bytes) === 0) {
    omitidos++;
    return;
  }
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  copiados++;
}

// 1) Worker y núcleos de Tesseract desde el árbol instalado (la lib elige la
//    variante SIMD/relaxed-SIMD por sonda; todas van vendorizadas, como Tamiz).
for (const c of lock.copias_npm) {
  copiaVerificada(join(dirDe(c.paquete), c.origen), join(RAIZ, c.destino));
}
for (const c of lock.copias_npm_patron) {
  const dir = dirDe(c.paquete);
  const re = new RegExp(c.patron);
  const variantes = readdirSync(dir).filter((f) => re.test(f));
  if (variantes.length === 0) {
    console.error(`BLOQUEADA: ${c.paquete} no publica archivos ${c.patron} — cambió la distribución del paquete.`);
    process.exit(1);
  }
  for (const f of variantes) copiaVerificada(join(dir, f), join(RAIZ, c.destinoDir, f));
}

// 2) Copias locales versionadas (worker OpenCV precompilado + stub cargador).
for (const c of lock.copias_locales) {
  const src = join(RAIZ, c.origen);
  if (c.destino.endsWith("detection-worker.js")) {
    const asset = JSON.parse(readFileSync(LOCK_PAQUETE, "utf-8")).assets.find(
      (a) => a.md5 === c.md5,
    );
    if (!asset) {
      console.error(`BLOQUEADA: ${c.md5} no está fijado en packages/scanner-core/assets.lock.json.`);
      process.exit(1);
    }
  }
  copiaVerificada(src, join(RAIZ, c.destino), { hash: c.md5, tipo: "md5" });
}

// 3) Descargas fijadas por SHA-256 (se omiten si el archivo local ya coincide).
async function descargar({ destino, url, sha256: esperado }) {
  const dst = join(RAIZ, destino);
  const tmp = `${dst}.tmp`;
  let ultimoError;
  for (let intento = 1; intento <= INTENTOS; intento++) {
    try {
      const res = await fetch(url, { redirect: "follow", headers: { "user-agent": "molde-studio-preparar-ocr" } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const actual = sha256(bytes);
      if (actual !== esperado) {
        throw Object.assign(
          new Error(`SHA-256 ${actual} ≠ ${esperado} (${bytes.length} bytes) — el origen cambió; revisa scripts/assets-ocr.lock.json`),
          { fatal: true },
        );
      }
      mkdirSync(dirname(dst), { recursive: true });
      writeFileSync(tmp, bytes);
      renameSync(tmp, dst);
      return bytes.length;
    } catch (error) {
      ultimoError = error;
      rmSync(tmp, { force: true });
      if (error.fatal) break;
      if (intento < INTENTOS) await new Promise((r) => setTimeout(r, 1000 * intento));
    }
  }
  throw Object.assign(new Error(`${destino}: ${ultimoError?.message ?? "sin detalle"}`), { causa: ultimoError });
}

let bajados = 0;
for (const d of lock.descargas) {
  const dst = join(RAIZ, d.destino);
  if (existsSync(dst) && sha256(readFileSync(dst)) === d.sha256) {
    omitidos++;
    continue;
  }
  if (existsSync(dst)) console.warn(`AVISO: ${d.destino} no coincide con el hash fijado — se vuelve a bajar.`);
  try {
    const bytes = await descargar(d);
    bajados++;
    console.log(`  ↓ ${d.destino} (${(bytes / 1048576).toFixed(1)} MB) verificando… OK`);
  } catch (error) {
    console.error(`BLOQUEADA: ${error.message}`);
    process.exit(1);
  }
}

// Contrato de versión (mismo criterio que Tamiz): un pin exacto en
// package.json es promesa; con rango (^7.0.0) se acepta el árbol instalado.
for (const paquete of new Set([...lock.copias_npm, ...lock.copias_npm_patron].map((c) => c.paquete))) {
  const declarada = pkg.dependencies?.[paquete] ?? pkg.devDependencies?.[paquete];
  const instalada = JSON.parse(readFileSync(join(dirDe(paquete), "package.json"), "utf-8")).version;
  if (declarada && /^\d/.test(declarada) && declarada !== instalada) {
    console.error(
      `BLOQUEADA: ${paquete} instalado ${instalada} ≠ declarado ${declarada} en package.json — ` +
        "hace falta `bun install` con el lockfile del repo.",
    );
    process.exit(1);
  }
}

console.log(`OK assets OCR (OpenCV + Tesseract fast) · ${copiados} copiados, ${omitidos} ya estaban, ${bajados} descargados`);
