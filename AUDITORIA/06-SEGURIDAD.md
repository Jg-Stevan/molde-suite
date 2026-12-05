# 06-SEGURIDAD.md — Fase F6: Seguridad y privacidad transversal

| Campo | Valor |
|---|---|
| Fecha | 2026-12-05 |
| HEAD auditado | `a1d8c32` (rama `auditoria`, clon shallow del mismo día) |
| Entorno | bun 1.3.14, node disponible; node_modules instalados (F0) |
| Dependencias | F4 (04-TAMIZ.md) y F5 (05-STUDIO.md) COMPLETAS según ESTADO.md |
| Regla de sesión | R1–R12 del plan; solo se cita lo visto en esta sesión; auditoría read-only (R12) |
| Veredicto resumido | SECURITY.md sin contradicciones halladas; **0 secretos reales** en el inventario; cadena de suministro vendor **con hashes/pins** y la dual OpenCV de F1-010 **resuelta** (el «4.5.5» es un shim de 2.8 KB cuyo nombre es engañoso); workflows sanos en triggers/permisos pero con actions pinned por tag; guarda V6 es seria para lo que ya se conoce y ciega a lo nuevo (el propio repo lo admite); sidecar Python bien acotado a 127.0.0.1 pero sin versiones |

---

## 1. Matriz de claims de `SECURITY.md` (44 líneas, leídas completas)

| # | Claim (SECURITY.md) | Ubicación | Veredicto | Evidencia de esta sesión |
|---|---|---|---|---|
| S-1 | «La versión soportada es siempre la última publicada en `main`» | SECURITY.md:4-7 | ✅ Coherente | Política declarativa; el repo se desarrolla en `main` (workflows triggerean `push: branches: [main]`, deploy-pages.yml:4-5). Nada que contradecir en el código. |
| S-2 | Canal preferido: GitHub Security Advisories | SECURITY.md:10-14 | ⚠️ No verificable aquí | Depende de la configuración del repo en github.com (auditado offline). NO VERIFICADO. |
| S-3 | Alternativa: correo al mantenedor | SECURITY.md:16-17 | ⚠️ No verificable | El correo no está en el repo (correcto para no exponer datos); no se puede comprobar el buzón. |
| S-4 | Acuse 72 h / evaluación 7 días | SECURITY.md:21-23 | ✅ Coherente | Promesa de proceso; no hay historial consultable en el clon. Sin contradicción. |
| S-5 | Alcance: «código de este repositorio y a los paquetes que publica» | SECURITY.md:29-32 | ⚠️ Parcial | Los 3 package.json son `"private": true` (package.json:4, apps/tamiz/package.json:4, apps/molde-studio/package.json:4) → hoy no se «publica» nada por npm; el claim queda teórico pero no falso. |
| S-6 | «Ningún token, llave o credencial debe viajar en el código, commits, issues ni documentación» | SECURITY.md:41-42 | ✅ Verificado | Inventario §3: 14 coincidencias del patrón, ninguna credencial real; todos los tokens reales van por `process.env` (glpi-client.ts:10-11, api-guard.ts:49) o son cadenas de demo («token-demo-ciclo», ciclo.ts:304). |
| S-7 | «Los secretos de CI viven únicamente en GitHub Actions Secrets o en variables de entorno de sesión» | SECURITY.md:43-44 | ✅ Verificado | Ambos workflows usados **no referencian ningún `secrets.*`**; el único uso privilegiado es OIDC (`id-token: write`, deploy-pages.yml:11), que no es un secreto estático. |
| S-8 | Reglas para quien reporta (PoC sí, exfiltración no) | SECURITY.md:35-38 | ✅ Coherente | Política; sin superficie para contradecirla en el código. |

**Contradicción con otras fases:** la matriz no registra incumplimientos de SECURITY.md. Lo que sí relevan F4/F5 (y afeta el espíritu de «evaluación de vulnerabilidades»): F5-001 (API local sin Origin/auth), F5-002 (bind 0.0.0.0 en dev/standalone), F4-008/009/010 (CSP/cache/QR LAN). SECURITY.md no promete nada sobre esos puntos, así que no son contradicciones de esta matriz.

---

## 2. Guarda de privacidad V6 — leída completa, ejecutada y evaluada

### 2.1 Lectura (`scripts/verificar-dato-personal.mjs`, 344 líneas leídas íntegras)

Cinco patas (comentario de cabecera, líneas 4-14), todas verificadas en el código:

1. **Rutas prohibidas** (líneas 25-39): 10 regex ancladas a raíz (`/^apps\/molde-studio\/public\/actas-e14\//`, `/^upload\//`, `/^dev-fixtures\//`, etc.).
2. **Blobs prohibidos** (líneas 51-80): 29 sha1 de blobs de git del material retirado del acta E-14 (4 imágenes + 24 salidas OCR + `prueba-nairobi.json`); comparación tolerante a CRLF (líneas 43-46).
3. **Cédulas reales** (líneas 83-88): 4 sha256; búsqueda por candidatos de forma (líneas 104-112) sobre archivos de texto.
4. **Memoria de documento / regla 6** (líneas 152-215): identificadores derogados (`e14-diag-v1`…), whitelist de 5 IndexedDB (`DBS_PERMITIDAS`, líneas 167-176), detección de `indexedDB.open(` con nombres no autorizados y del patrón `ESCRITURA_LECTURAS` de localStorage (línea 180).
5. **Prosa GT** (líneas 259-334): importa `GT_CAMPOS` de `scripts/entrega/estructura/src/gt-campos.mjs` (línea 262) y castiga que los valores del lote impreso aparezcan en `.md`/`.molde.json` (nombres, números no triviales, importes, fechas, IBAN). Nota de la propia guarda: se cuentan y clasifican las coincidencias, **nunca se imprime el valor** (líneas 313-315).

Restricción de extensiones para las patas 3 y 5 (línea 114):

```js
const TEXTO = /\.(md|json|jsonc|ts|tsx|js|jsx|mjs|cjs|txt|html|yml|yaml|css|py|sql|diff|csv)$/i;
```

Restricción de universo (línea 116): `const tracked = execFileSync('git', ['ls-files', '-z'], …)` — **solo archivos rastreados**.

Auto-reconocimiento del límite (líneas 17-18): «Límite honesto: la lista de blobs y cédulas es la que se conozca; un documento real nuevo con otros datos no se detecta aquí».

### 2.2 Ejecución (esta sesión)

```
$ node scripts/verificar-dato-personal.mjs
✓ Privacidad V6: 672 archivos rastreados, 637 de texto revisados, 0 infracciones
exit=0
```

F0 midió 653 archivos rastreados; hoy son 672. Diferencia = +19, y `git ls-files AUDITORIA | wc -l` → **19**: los archivos añadidos por las fases F1–F5 de esta auditoría. La guarda barre también el contenido de `AUDITORIA/` (es rastreado y de texto) — dato a favor: la propia auditoría queda bajo el gate.

### 2.3 Conexión con build/CI

- **CI: SÍ.** `.github/workflows/quality.yml:30-31`: `- name: Guarda de privacidad V6` / `run: node scripts/verificar-dato-personal.mjs`, y es el **primer paso** del job (antes de instalar dependencias), con la justificación en el comentario de las líneas 27-29.
- **Builds locales: NO.** El único hook es el script manual raíz (`package.json:15` `"privacidad": "node scripts/verificar-dato-personal.mjs"`). Los `predev`/`prebuild` de las apps corren preparación de assets, no la guarda (apps/tamiz/package.json:7-8 `"predev": "bun run preparar"` / `"prebuild": "bun run preparar"`; apps/molde-studio/package.json:6-7 `"predev": "bun scripts/preparar-ocr.mjs"`). AGENTS.md dice que la guarda «corre en CI y rompe el build» (citado en §2.4) — cierto para el gate de GitHub; **falso para cualquier build local**.

### 2.4 Admisiones del propio AGENTS.md (verificadas con citas)

`AGENTS.md` (sección de la guarda, leída en esta sesión, líneas ~394-426 del archivo):

> **Límite MEDIDO de esa guarda (2026-12-03):** sólo conoce las cédulas y los blobs que se le enumeraron; un dato libre (dirección, teléfono) no lo caza.

> **El límite que no estaba escrito: la guarda sólo mira archivos RASTREADOS.** Itera `git ls-files` (`scripts/verificar-dato-personal.mjs`), así que un dato plantado en un archivo sin `git add` es invisible para ella — y eso incluye todo lo que vive en `apps/molde-studio/uploads/` y en `prisma/db/*.db` (los dos ignorados por `.gitignore`…). Es decir: **V6 protege la historia de git, no la máquina.**

Las admisiones coinciden con el código: `git ls-files` (línea 116), `/uploads/` en `.gitignore:56` y `apps/molde-studio/.gitignore:69`, `*.db` en `.gitignore:38` y `apps/molde-studio/.gitignore:60`. También admite que una filtración real ocurrió igualmente: «el PNG de referencia del molde `Recibo de pago` (`uploads/a438696c…png`) trae datos impresos y ninguna guarda lo dijo».

### 2.5 Evaluación: ¿qué detecta realmente y cómo se evade?

**Detecta:** reaparición exacta del material ya conocido (rutas, blobs sha1, cédulas sha256), almacenes IndexedDB nuevos no autorizados, residuos de código derogado, punteros de autoría (`imagen|imagenHash|ocrRef`) en `.molde.json` rastreados, y los valores del GT curado en prosa/molde. Es un gate de **lista cerrada + estructura**, no un detector genérico de datos personales.

**Vías de evasión concretas (todas verificadas en esta sesión):**

1. **Archivo sin `git add`** — invisible (universo = `git ls-files`, línea 116). Admitido por AGENTS.md.
2. **Otra extensión** — las patas de contenido solo leen extensiones de `TEXTO` (línea 114): un `.rst`, `.log`, `.docx`, `.ipynb` o un archivo sin extensión **rastreado** pasa con el dato dentro. Verificación estructural del regex en esta sesión; no se plantó dato rastreado con extensión exótica en el repo real (read-only).
3. **Dato nuevo no conocido** — el sha256 de una cédula fuera de las 4, un nombre ajeno al GT o material retirado con otros bytes no está en ninguna lista; la pata de prosa solo conoce los valores de `gt-campos.mjs`. Admitido por la guarda misma (líneas 17-18) y por AGENTS.md.
4. **Carpeta fuera de git** — `uploads/` y `*.db` ignorados (AGENTS.md lo admite explícitamente; `.gitignore` citado arriba).

**Repro ejecutado** (`AUDITORIA/repros/f6-guarda-evasion.log`, repo git sintético en `/tmp`, el repo real intacto): se copió la guarda intacta y se plantaron `oculto.md` (sin `git add`) y `notas.rst` con un documento ficticio `1.234.567.890`:

```
--- A) oculto.md SIN rastrear + notas.rst (extensión fuera de TEXTO) ---
✓ Privacidad V6: 1 archivos rastreados, 1 de texto revisados, 0 infracciones
exit=0
--- B) tras 'git add oculto.md' (pasa a rastreado, .md está en TEXTO) ---
✓ Privacidad V6: 2 archivos rastreados, 2 de texto revisados, 0 infracciones
exit=0
```

Lectura honesta del repro: (A) demuestra la ceguera a archivos sin rastrear; (B) demuestra que un dato **nuevo** (no en las listas) no se detecta aunque el archivo esté rastreado y tenga extensión auditada — exactamente el «límite honesto» declarado en el código. Ambas evasiones son conocidas y documentadas por el propio repo; la novedad de esta fase es que quedan reproducidas en un log.

### 2.6 Comparación con los hallazgos que alimentan esta fase

- F4 (handoff punto 3): `jornada.ts` escribe fotos en IndexedDB por diseño de producto. Verificado contra la guarda: las DB `tamiz-moldes-v1` y `e14-jornada-v1` están en `DBS_PERMITIDAS` con causa escrita (líneas 168-170) — los escritos de F4-001/F4-003 **están dentro de la excepción documentada** (AGENTS regla 6 permite «la salida»). No es infracción de V6; sigue siendo el hallazgo de derecho-al-olvido de F4.
- F2 (handoff): «checksum = integridad sin firma» — V6 no añade firma al canal molde→teléfono; sin cambios.

---

## 3. Inventario de secretos (ejecutado y revisado a mano)

Comando exacto:

```
grep -rniE "(api[_-]?key|secret|token|password)\s*[:=]" \
  --include="*.ts" --include="*.tsx" --include="*.py" --include="*.yml" . \
  --exclude-dir=node_modules
```

Resultado: **14 coincidencias** (ninguna en `.py`), desglose por archivo:

| Archivo | n | Coincidencias (citas literales) | Clasificación |
|---|---|---|---|
| `scripts/gestor/glpi-shim.ts` | 6 | `:477` `const appToken = opts.appToken ?? process.env.GLPI_APP_TOKEN ?? '';`; `:535` `const token = crypto.randomUUID().replace(/-/g, '');` | Limpio: env de sesión + UUID de sesión efímero en un shim de pruebas |
| `scripts/gestor/glpi-client.ts` | 4 | `:10` `const USER_TOKEN = process.env.GLPI_USER_TOKEN ?? '';` / `:11` `const APP_TOKEN = process.env.GLPI_APP_TOKEN ?? '';` | Limpio: secretos solo por variable de entorno, default vacío (cumple S-7) |
| `scripts/gestor/glpi-shim.test.ts` | 1 | `:21` `shim = iniciarShim({ puerto: 0, dbPath: ':memory:', appToken: '' });` | Limpio: token vacío |
| `scripts/gestor/ciclo.ts` | 1 | `:304` `userToken: 'token-demo-ciclo'` | **Cadena falsa de prueba** contra un shim local (`127.0.0.1`), no credencial real |
| `apps/molde-studio/src/lib/api-guard.ts` | 1 | `:49` `const token = process.env.X_API_TOKEN;` | Limpio: mecanismo de auth opcional por env. Matiz relevante para F5-001: existe un guard por token pero por defecto `X_API_TOKEN` no está definido; F5 ya documentó la ausencia de auth por defecto |
| `.github/workflows/deploy-pages.yml` | 1 | `:11` `id-token: write` | Limpio: permiso OIDC efímero, no un secreto |

**Veredicto: 0 secretos reales.** Buena noticia registrada (el plan exige registrarla). Ninguna credencial viaja en código, tests ni workflows; el único literal de token es `token-demo-ciclo`, marcado como cadena falsa de test. No se usaron herramientas adicionales de barrido de historia git (clon shallow — límite declarado en «Lo que NO se hizo»).

---

## 4. Cadena de suministro — origen de cada vendor/WASM

### 4.1 OpenCV: resolución del hallazgo F1-010 (dual 4.5.5 / 4.12.0)

Estado material en el repo (esta sesión):

- `ls apps/tamiz/public/vendor/` → **solo `opencv-4.5.5.js`** (2.803 bytes — `wc -c`).
- `apps/tamiz/scripts/assets.lock.json:10-13` fija el binario real: `"destino": "public/vendor/opencv-4.12.0-core.js"`, `"url": "https://unpkg.com/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js"`, `"sha256": "bd0c3e64…17103"`.
- `packages/scanner-core/assets/scanner/detection-worker.js:1513,1516`: `var OPENCV_VENDOR_FILENAME = "opencv-4.5.5.js";` y `for (const rel of [\`../../vendor/${OPENCV_VENDOR_FILENAME}\`, …])`.
- `apps/tamiz/public/vendor/opencv-4.5.5.js:2,8,17-18,35` (el shim entero cabe en 2.8 KB):

```js
 * opencv-4.5.5.js — puente de compatibilidad para el DetectionWorker.
 * … no lo que su propio nombre sugiere.
 * El build self-hosted (npm @techstark/opencv-js@4.12.0-release.1 →
 * opencv-4.12.0-core.js) es un build MODULARIZADO de emscripten: expone
var OPENCV_CORE_URL = new URL("../vendor/opencv-4.12.0-core.js", self.location.href).href;
```

**¿Quién carga cuál?** El worker de detección hace `importScripts` del **shim** `opencv-4.5.5.js` (detection-worker.js:1513-1516); el shim a su vez carga `opencv-4.12.0-core.js` vía `OPENCV_CORE_URL` (línea 35). El binario **efectivo en runtime es OpenCV.js 4.12.0-release.1** (fork npm `@techstark`), descargado por `scripts/preparar-assets.mjs` **con verificación SHA-256** (`preparar-assets.mjs:21-38`: `SHA-256 ${actual} ≠ ${esperado} … el origen cambió`). El nombre `4.5.5` es histórico y **engañoso**: no hay binario de 2021 en el repo. Referencias cruzadas del mismo esquema en Studio: `assets-ocr.lock.json:17-18` copia el shim desde tamiz y `:24` declara el destino `public/vendor/opencv-4.12.0-core.js`; `src/lib/molde/deteccion-quad.ts:14-15` documenta los dos assets materializados por `preparar-ocr.mjs`; `scripts/entrega/bench-ocr/materializar.mjs:32-33` copia ambos al bench.

- **CVE OpenCV: NO VERIFICADO** (plan §6.8: solo con confirmación en sesión; no se confirmó ninguno). Nota: la versión efectiva (4.12.0) no es «claramente antigua», por lo que ni siquiera procedía el chequeo manual según el criterio del plan; el único riesgo del nombre 4.5.5 es de trazabilidad/documentación, no de versión.

### 4.2 Tesseract + ONNX Runtime: `sincronizar-vendor.mjs` (147 líneas leídas completas)

- **No descarga nada por red**: copia binarios **desde `node_modules`** (paquetes npm `tesseract.js`, `tesseract.js-core`, `onnxruntime-web`) a `public/vendor/` (COPIAS, líneas ~25-40; incluye `ort-wasm-simd-threaded.mjs/.wasm` de onnxruntime-web — respuesta a F4-010: el WASM de ORT es same-origin, no CDN).
- **Verificación de hashes: NO por archivo copiado**; su garantía es otra: pin exacto + lockfile — bloquea si la versión instalada difiere de la declarada: `BLOQUEADA: ${paquete} instalado ${instalada} ≠ declarado ${declarada} en package.json` (bloque de pin, líneas ~100-115).
- **Respuesta a la pregunta del plan (¿de qué URLs descarga? ¿verifica hashes?):** este script de ninguna; las URLs con hash viven en `assets.lock.json` y las aplica `preparar-assets.mjs` (sha256, §4.1); el resto es vendorización local de npm.

### 4.3 `detection-worker.js` y workers: `construir-workers.mjs` (leído, gate de md5)

Los 2 IIFE (`capa0-qr.worker.js`, `fallback-canvas.worker.js`) se compilan del paquete; `detection-worker.js` «NO tiene fuente compilable en la suite (viene precompilado del proyecto vendorizado)» (cabecera, líneas 7-9) y viaja como asset con **md5 fijado en `packages/scanner-core/assets.lock.json`** — el script compara `md5(bytesFuente) !== asset.md5 || bytesFuente.length !== asset.bytes` y responde `BLOQUEADA` (líneas 52-81). **Origen con hash: sí** (md5, no sha256; origen precompilado externo sin fuente en el repo — deuda de procedencia reconocida por su propio comentario).

### 4.4 `sw.js` y el comentario «ONNX Runtime viene de un chunk o de CDN»

- `sw.js:9` («.wasm (ONNX Runtime viene de un chunk o de CDN) entran a `tamiz-shell-v1`») y el matcher `esCdnTesseract` (líneas 86-90, hostnames `cdn.jsdelivr.net`/`unpkg.com`) son **defensivos**: el vendor materializado es local (§4.2) y el inventario de red de F4 no halló URLs literales en `src` de Tamiz. **Cierre de F4-010:** en el flujo `preparar`-completo, ORT es same-origin; el escenario CDN queda para el flujo sin preparar y para el runtime JS de Next (chunk local). No se contradice el contrato offline en Tamiz.
- Studio sí tiene 3 orígenes externos documentados por F5-009 (pdf.worker jsdelivr — `pdf-client.ts:27` visto en esta sesión; LiteRT HuggingFace+jsdelivr). Coherente con su modelo «inbound-only», no air-gap.

### 4.5 Resumen de origen por asset

| Asset | Origen | Verificación de integridad |
|---|---|---|
| `public/vendor/opencv-4.12.0-core.js` (binario real) | unpkg `@techstark/opencv-js@4.12.0-release.1` | **SHA-256** en `assets.lock.json` (con/sin hash: **con**) |
| `public/vendor/opencv-4.5.5.js` | versionado en el repo (shim, 2.8 KB) | md5 del asset en `packages/scanner-core/assets.lock.json` vía construir-workers (el shim mismo no tiene hash propio en tamiz) |
| `public/models/tess/4.0.0_fast/spa.traineddata.gz` | raw.githubusercontent `naptha/tessdata@806cd9a` | **SHA-256** en lock (mismo mecanismo §4.1) |
| `public/vendor/tesseract/*` (worker + núcleos `-lstm`) | node_modules `tesseract.js`/`tesseract.js-core` | pin exacto + `--frozen-lockfile`; sin hash por archivo |
| `public/vendor/onnxruntime/ort-wasm-simd-threaded.{mjs,wasm}` | node_modules `onnxruntime-web` 1.31.1 | pin exacto + lockfile; sin hash por archivo |
| `public/scanner/detection-worker.js` | precompilado vendorizado (`packages/scanner-core/assets/`) | **md5** fijado y verificado (§4.3) |

---

## 5. Workflows `.github/workflows/` — revisados línea a línea

### 5.1 `deploy-pages.yml` (62 líneas)

- **Triggers:** `push: branches: [main]` + `workflow_dispatch` (líneas 3-6). **No hay `pull_request_target`** → los PRs de forks no pueden disparar el deploy ni tocar secretos. Correcto.
- **Permisos:** a nivel workflow `contents: read`, `pages: write`, `id-token: write` (líneas 8-11); sin `permissions` por job. `id-token` es el mínimo para Pages (OIDC); `pages: write` solo lo necesita `deploy` (reducción posible, no riesgo).
- **Pinning de actions:** `actions/checkout@v7` (:22), `oven-sh/setup-bun@v2` (:24), `actions/configure-pages@v6` (:48), `actions/upload-pages-artifact@v5` (:50), `actions/deploy-pages@v5` (:62) — **todos por tag móvil, ninguno por SHA**.
- **`bun-version: latest`** (:26): toolchain del runner no fijada (el lockfile fija deps, no bun).
- **Build:** `bun install --frozen-lockfile` (:28), Prisma generate (:29-31); **`rm -rf src/app/api`** (:35) antes de `build:static` → la API nunca sale en el deploy público (positivo: elimina la superficie F5-001 del sitio publicado); Tamiz con `BUILD_STATIC=1` (:37-39).
- **Artefacto:** `_site` = `out/` de Studio + `out/` de Tamiz + hub (`cp -R …`, líneas 40-46). **¿Publica datos?** Los `out/` son el export estático; `uploads/` y `*.db` están gitignoreados y el runner es un checkout fresco, así que el artefacto de CI no lleva datos de la máquina. Riesgo condicional: si `next build` copia `public/` completo al `out/`, cualquier carpeta presente localmente (p. ej. `dev-fixtures/` en un build local) entraría al sitio — en CI no aplica; SUPUESTO marcado.
- **Deploy job** (:53-62): `needs: build`, environment `github-pages`; nada más que ejecutar `deploy-pages@v5`. Sin secretos. Sin `timeout-minutes` en ningún job.

### 5.2 `quality.yml` (69 líneas)

- **Triggers:** `pull_request` (default: sin `pull_request_target`) + `push: main` (líneas 9-12) → PRs de forks corren sin acceso a secretos (el workflow no usa ninguno). Correcto.
- **Primer paso = Guarda de privacidad V6** (líneas 27-31, `node scripts/verificar-dato-personal.mjs`) — confirmado el claim de AGENTS «corre en CI».
- **Gate:** typecheck + lint de ambas apps (:45-55), `bun test` de scanner-core y layout-core (:60-64), typecheck del paquete (:68-69). Sin `secrets.*`. Concurrency aislada de Pages (:16-18). Sin timeouts. Reafirma F1-003 (los tests de las apps no están aquí).
- **Pinning:** mismo patrón que deploy: `actions/checkout@v7`, `oven-sh/setup-bun@v2` — tags, no SHA.

### 5.3 Conclusión de workflows

Triggers, secretos y permisos: sanos (sin `pull_request_target`, sin `secrets.*`, permisos mínimos-suficientes, la API se elimina del sitio público). Deuda de cadena de suministro CI: actions y bun por tag/latest, sin SHA y sin timeouts.

---

## 6. `services/sidecar-dla/` (Python)

- **Enlace de red:** `main.py:45-46` — `APP_HOST = "127.0.0.1"` (con comentario `# SOLO localhost: herramienta de calibración local.`) y `APP_PORT = 3070`; `main.py:713` — `uvicorn.run(app, host=APP_HOST, port=APP_PORT)`. **Proceso local, no expuesto a red** (coincide con el docstring, línea 22). Contraste útil con F5-002 (Studio sí bindea 0.0.0.0): el sidecar Python es el mejor acotado de la suite.
- **Validación de entrada:** endpoints con `UploadFile = File(...)` (:572, :602); `/estructura` revisado en detalle (:601-645): rechaza archivo vacío (400), sanea el sufijo con `re.fullmatch(r"\.[a-z0-9]{1,8}", sufijo)` y cae a `.png`, escribe en `tempfile.NamedTemporaryFile` y ejecuta `subprocess.run(["chandra-ocr", ruta_tmp, "--format", "json"], capture_output=True, timeout=…, check=False)` — argumentos en lista (sin shell), ruta temporal controlada, timeout. `_decodificar_imagen`/`_preparar_imagen` elevan `HTTPException` ante bytes no decodificables y detectan PDF por magic bytes (`datos[:5] == b"%PDF-"`, :176). Honestidad: `/salud` reporta solo capacidades instaladas y los endpoints responden 503 sin inventar resultados (docstring :16-20, README).
- **Límite de tamaño: no hallado.** `grep` de MAX/limit solo arroja `MAX_CAMPOS = 120` (tope de campos del borrador, :48) — no hay tope de bytes por upload (equivalente del 25 MB de Studio ausente; riesgo menor en 127.0.0.1: memoria del proceso).
- **`requirements.txt` (18 líneas): SIN versiones.** `fastapi`, `uvicorn[standard]`, `python-multipart`, `rapidocr-onnxruntime` sin pin; pdf2image/pypdf/chandra-ocr comentados. Sin lock Python. Nota honesta del propio archivo: «chandra-ocr NO confirmado: el nombre exacto del paquete en PyPI debe verificarse antes de confiar».
- **Uso:** opcional, solo calibración desktop; «Tamiz JAMÁS depende de él» (README:5-6). No aparece en workflows (grep vacío).

## 7. `herramientas/` (15 archivos Python/TS/JSON)

- **No corre en CI:** `grep -rn "herramientas" .github/workflows/ package.json` → sin resultados; son artefactos de calibración local (coincide con Anexo A).
- **Rutas hardcodeadas de máquina (sin datos personales en las coincidencias revisadas):** `herramientas/ejecutar_cp.js:7` — `const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');`; `:11` — `const RAIZ = '/home/z/molde-suite-work';`. Portabilidad nula; riesgo de datos: bajo (rutas de infraestructura, no de personas).
- **Referencias a documentos de calibración:** `generar_insumos_cp.py:183` abre PNGs de `REFS / "e26_acta_parcial" / …`; `overlays.py:24` e `importar_studio.py:10` listan tipos de documento (`comprobante_entrega`, `e26_acta_parcial`, …). Los PNG reales no están en el repo (moldes-finales retirados; V6 vela las rutas derivadas). No se revisaron los 15 archivos línea a línea (ver «Lo que NO se hizo»); las coincidencias de grep de datos personales (`acta|e14|cédula`) fueron inspeccionadas y ninguna contiene dato identificante.

## 8. Dependencias críticas (de `bun.lock`, R2)

| Dependencia | Versión (grep literal de bun.lock) | Antigüedad | CVEs |
|---|---|---|---|
| `next` | 16.4.6 | Reciente respecto al lock del repo (fijada por el propio proyecto el 2026-12-05) | NO VERIFICADO |
| `prisma` / `@prisma/client` | 6.19.3 | Ídem | NO VERIFICADO |
| `onnxruntime-web` | 1.31.1 | Ídem (≥1.20.1 que declaraba dla-onnx) | NO VERIFICADO |
| `tesseract.js` | 7.0.0 | Ídem | NO VERIFICADO |
| OpenCV efectivo | `@techstark/opencv-js` 4.12.0-release.1 (vía unpkg) | No antigua | NO VERIFICADO |
| OpenCV nominal | «4.5.5» (2021) | **No es la versión real del binario** (shim, §4.1) — el riesgo CVE que sugiere el nombre no aplica | — |

Todas las apps raíz y de workspace son `"private": true` (package.json:4, apps/tamiz/package.json:4, apps/molde-studio/package.json:4): sin superficie de publicación npm.

---

## 9. Hallazgos F6 (plantilla §5 completa)

### [F6-001] La guarda V6 no forma parte de los builds locales: «rompe el build» solo es cierto en el CI de GitHub
- **Severidad:** Medio
- **Área:** privacidad · seguridad
- **Ubicación:** .github/workflows/quality.yml:30-31; package.json:15; apps/tamiz/package.json:7-8; apps/molde-studio/package.json:6-7
- **Evidencia:** CI sí la corre — quality.yml:30-31: `- name: Guarda de privacidad V6` / `run: node scripts/verificar-dato-personal.mjs`. Local: package.json:15 `"privacidad": "node scripts/verificar-dato-personal.mjs"` (script manual); los hooks de build local son de assets — `"predev": "bun run preparar"` / `"prebuild": "bun run preparar"` (tamiz) y `"predev": "bun scripts/preparar-ocr.mjs"` (studio): ninguna cadena invoca `privacidad`.
- **Reproducción:** `node scripts/verificar-dato-personal.mjs` → `✓ … 672 archivos rastreados …, 0 infracciones` (exit 0); `grep -nE "prebuild|predev|privacidad" package.json apps/tamiz/package.json apps/molde-studio/package.json` (salida citada arriba).
- **Impacto:** AGENTS.md afirma que la guarda «corre en CI y rompe el build» — cierto solo en el gate remoto. Un commit local verificado con `bun run build` verde no pasa por V6; la primera señal llega al push, cuando el commit ya existe (y en un push directo a `main`, ya está en la historia pública).
- **Recomendación:** encadenar `privacidad` a los `prebuild` de ambas apps (o al script raíz `build`), barato y sin dependencias, como ya lo hace quality.yml.
- **Confianza:** Alta · **Estado:** Confirmado

### [F6-002] Actions de CI pinned por tag móvil (y `bun-version: latest`), sin SHA ni timeouts
- **Severidad:** Medio
- **Área:** seguridad · cadena de suministro
- **Ubicación:** .github/workflows/deploy-pages.yml:22,24,26,48,50,62; .github/workflows/quality.yml:25,34
- **Evidencia:** deploy-pages.yml:22 `uses: actions/checkout@v7`; :24 `uses: oven-sh/setup-bun@v2`; :26 `bun-version: latest`; :48 `actions/configure-pages@v6`; :50 `actions/upload-pages-artifact@v5`; :62 `actions/deploy-pages@v5`. quality.yml:25 `actions/checkout@v7`, :34 `oven-sh/setup-bun@v2`.
- **Reproducción:** lectura línea a línea de ambos archivos (§5). No ejecutado en GitHub (fuera de alcance).
- **Impacto:** un tag móvil puede repuntar hacia una versión comprometida o rota; el workflow con `pages: write` + `id-token: write` (deploy-pages.yml:8-11) es el más sensible. `bun-version: latest` añade deriva de toolchain. Sin `timeout-minutes`, un runner colgado consume minutos.
- **Recomendación:** fijar por SHA completo (con comentario de versión) al menos en `deploy-pages.yml`, y fijar `bun-version` (p. ej. `1.3.14`).
- **Confianza:** Alta (citas literales) · **Estado:** Confirmado

### [F6-003] `requirements.txt` del sidecar sin versiones ni lock Python
- **Severidad:** Medio
- **Área:** seguridad · cadena de suministro
- **Ubicación:** services/sidecar-dla/requirements.txt:4-8,14
- **Evidencia:** `fastapi` / `uvicorn[standard]` / `python-multipart` / `rapidocr-onnxruntime` aparecen sin especificador de versión; el propio archivo admite: `# chandra-ocr    # NO confirmado: el nombre exacto del paquete en PyPI debe verificarse antes de confiar`.
- **Reproducción:** `cat services/sidecar-dla/requirements.txt` (18 líneas, sin pins).
- **Impacto:** dos builds del sidecar en fechas distintas pueden instalar versiones distintas de FastAPI/rapidocr (comportamiento y CVEs divergentes); sin hash de integridad para nada del lado Python (contraste: el lado JS del repo sí fija sha256/md5 en sus locks).
- **Recomendación:** pin de versiones (o requirements.lock con hashes de pip) y decidir el estado de `chandra-ocr` (confirmar paquete o retirarlo del README).
- **Confianza:** Alta · **Estado:** Confirmado

### [F6-004] El deploy a Pages no fija toolchain/timeout y su artefacto no declara exclusiones (`rm -rf src/app/api` como único filtro)
- **Severidad:** Bajo
- **Área:** seguridad · docs/deploy
- **Ubicación:** .github/workflows/deploy-pages.yml:26,34-36,40-46
- **Evidencia:** :26 `bun-version: latest`; :34-36 `rm -rf src/app/api` + `NEXT_PUBLIC_STATIC=1 … bun run build:static`; :40-45 `cp -R apps/molde-studio/out/. _site/studio/` / `cp -R apps/tamiz/out/. _site/tamiz/`.
- **Reproducción:** no ejecutado (build no corrido en la auditoría; análisis estático con citas).
- **Impacto:** hoy positivo en lo esencial (la API se elimina del sitio público y en CI no hay datos de máquina). Riesgo condicional (SUPUESTO: el `out/` de `output: "export"` refleja `public/`): una carpeta presente en el `public/` local de un build manual entraría al sitio sin lista de exclusión explícita; en CI (checkout fresco) no aplica.
- **Recomendación:** fijar `bun-version`; documentar las exclusiones del artefacto (o derivarlo de una lista) para que el deploy manual/local sea equivalente al de CI.
- **Confianza:** Media (flujo leído, no ejecutado) · **Estado:** Confirmado (como deuda, no como incidente)

### [F6-005] `herramientas/` con rutas absolutas de máquina hardcodeadas y fuera de todo gate
- **Severidad:** Bajo
- **Área:** seguridad · calidad
- **Ubicación:** herramientas/ejecutar_cp.js:7,11
- **Evidencia:** `const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');` (:7) y `const RAIZ = '/home/z/molde-suite-work';` (:11).
- **Reproducción:** `grep -rnE "/home/|/Users/" herramientas/ --include="*.py" --include="*.ts" --include="*.js"` → coincidencias citadas; `grep -rn herramientas .github/workflows/ package.json` → sin resultados (no corre en CI).
- **Impacto:** scripts no portables y sin gate; `probar_veredicto.ts:7` lee `moldes-finales/e26_acta_parcial.molde.json` por defecto — carpeta que ya no existe en el repo (retiro 2026-11-30), así que el script falla o depende de datos locales.
- **Recomendación:** rutas relativas a la raíz del repo y variables de entorno para las absolutas; documentar el estado `moldes-finales/` en los scripts que lo leen.
- **Confianza:** Media (coincidencias grep revisadas a mano; 15 archivos no leídos íntegros) · **Estado:** Confirmado

### [F6-006] V6 es ciega a datos nuevos y a archivos fuera de git: límite estructural admitido por el repo y reproducido en esta sesión
- **Severidad:** Info
- **Área:** privacidad
- **Ubicación:** scripts/verificar-dato-personal.mjs:17-18,114,116; AGENTS.md (sección de la guarda)
- **Evidencia:** línea 116 `const tracked = execFileSync('git', ['ls-files', '-z'], …)`; línea 114 `const TEXTO = /\.(md|json|jsonc|ts|tsx|js|jsx|mjs|cjs|txt|html|yml|yaml|css|py|sql|diff|csv)$/i;`; la propia guarda: «Límite honesto: la lista de blobs y cédulas es la que se conozca; un documento real nuevo con otros datos no se detecta aquí» (:17-18). AGENTS.md: «**V6 protege la historia de git, no la máquina.**»
- **Reproducción:** `AUDITORIA/repros/f6-guarda-evasion.log` — repo sintético: (A) archivo sin `git add` con documento ficticio pasa con exit 0; (B) el mismo dato rastreado y con extensión auditada también pasa (no está en las listas de hashes ni en el GT).
- **Impacto:** ninguna infracción de contrato (el repo lo declara); sirve para calibrar expectativas: V6 es un gate de reaparición de material conocido + estructura, no un DLP genérico. Las fotos con datos de la máquina (`uploads/`, IDB) siguen siendo el dominio de F4-001 y del barrido manual que AGENTS describe.
- **Recomendación:** no automatizable según el propio repo (el intento de hash de ventanas devolvió 840 falsos golpes — AGENTS); mantener la revisión humana V6 y, como mejora barata, ampliar `TEXTO` a `.rst/.log/.ipynb` o invertir la lista (permitir-lista de extensiones).
- **Confianza:** Alta (repro ejecutado) · **Estado:** Confirmado

### [F6-007] El nombre `opencv-4.5.5.js` es engañoso: el binario efectivo es OpenCV.js 4.12.0-release.1 — cierra F1-010 con la cadena verificada
- **Severidad:** Info
- **Área:** docs · seguridad · cadena de suministro
- **Ubicación:** apps/tamiz/public/vendor/opencv-4.5.5.js:2,8,35; apps/tamiz/scripts/assets.lock.json:10-13; packages/scanner-core/assets/scanner/detection-worker.js:1513,1516
- **Evidencia:** el shim: ` * opencv-4.5.5.js — puente de compatibilidad para el DetectionWorker.` y ` * … no lo que su propio nombre sugiere.` (líneas 2 y 8), con `var OPENCV_CORE_URL = new URL("../vendor/opencv-4.12.0-core.js", self.location.href).href;` (:35); el lock: `"destino": "public/vendor/opencv-4.12.0-core.js"` + `"sha256": "bd0c3e64…"` (assets.lock.json:10-13); el worker carga el shim: `var OPENCV_VENDOR_FILENAME = "opencv-4.5.5.js";` (detection-worker.js:1513). Tamaño del shim: 2.803 bytes (`wc -c`).
- **Reproducción:** `wc -c apps/tamiz/public/vendor/opencv-4.5.5.js` → 2803; `grep -n OPENCV_VENDOR_FILENAME packages/scanner-core/assets/scanner/detection-worker.js` → 1513,1516; `cat apps/tamiz/scripts/assets.lock.json` (verificado arriba).
- **Impacto:** la dualidad de F1-010 se disuelve: no hay OpenCV 2021 ejecutándose; hay un loader con nombre histórico que arrastra el binario 4.12.0 con sha256. Riesgo residual: trazabilidad (el nombre sugiere una versión que no es, y docs/auditorías futuras pueden repetir el error del Anexo A).
- **Recomendación:** renombrar el shim (p. ej. `opencv-shim.js`) o documentar el nombre en SECURITY/ARCHITECTURE; unificar referencia única en docs.
- **Confianza:** Alta · **Estado:** Confirmado (cierra F1-010)

---

## 10. Lo que NO se hizo (R4/R9)

- **No se ejecutó ningún chequeo de CVE contra fuentes externas:** sin confirmación en sesión, todo CVE queda `NO VERIFICADO` (§8). No se descargó nada (regla de la fase).
- **No se arrancó servidores** (sidecar ni apps) ni se ejecutó `pip install` del sidecar: su análisis es estático con citas.
- **`services/sidecar-dla/main.py` (713 líneas) NO se leyó completo:** se leyeron cabecera y constantes (1-46), firmas de endpoints, `/estructura` íntegro (601-645) y greps de validación; el resto (normalización de bbox, `/borrador-molde`) NO REVISADO.
- **`herramientas/`: 15 archivos no leídos línea a línea** — clasificación por grep con revisión manual de coincidencias (`/home/`, datos personales); `calibrar_finales.py`, `validar_patrones_finales.py`, `verificar_calibracion.py`, `overlays.py` e `importar_studio.py` solo por coincidencias.
- **Historia git no barrida en busca de secretos** (clon `--depth 1`, límite heredado de F1): el inventario cubre el árbol actual; SECURITY.md pide además no filtrar en commits/issues — issues fuera de alcance.
- **`scripts/gestor/` revisado solo por el inventario de secretos** (shim GLPI, 12 coincidencias): su lógica no pertenece a F6.
- **Deploy de Pages no reproducido** (no build): F6-004 es deuda documentada, no incidente reproducido.
- **ESTADO.md y commit:** no los toqué — la desviación operativa documentada en ESTADO.md centraliza la actualización en la sesión principal.

## 11. Supuestos (R7)

- SUPUESTO: el `out/` de `next export`/`output: "export"` replica el contenido de `public/` (base del riesgo condicional de F6-004); no se ejecutó un build para confirmarlo.
- SUPUESTO: el entorno es el mismo que F0 (bun 1.3.14, HEAD `a1d8c32`); todas las cifras de esta sesión provienen de comandos ejecutados hoy.
- SUPUESTO: «token-demo-ciclo» es una cadena falsa de prueba (el nombre, el destino `127.0.0.1:<puerto efímero>` del shim y el test adyacente lo indican); si fuera una credencial real de un GLPI de laboratorio, la clasificación cambiaría — evidencia a favor de falsa: el cliente real toma sus tokens solo de env (glpi-client.ts:10-11).

## 12. Checklist DoD de F6 (§6 del plan)

- [x] Matriz de claims de SECURITY.md completa. — §1: 8 filas (S-1…S-8) con veredicto y evidencia; 0 contradicciones, 2 no-verificables-declaradas.
- [x] Guarda de privacidad leída, ejecutada y evaluada. — §2: 344 líneas leídas; ejecución con salida literal (672/637/0, exit 0); evaluación de detección/evasión con 4 vías concretas; conexión build/CI verificada; admisiones de AGENTS.md citadas; repro en `repros/f6-guarda-evasion.log`.
- [x] Búsqueda de secretos ejecutada (salida registrada, coincidencias revisadas a mano). — §3: comando exacto, 14 coincidencias desglosadas por archivo, 0 secretos reales, cadena falsa de test marcada como tal.
- [x] Origen de cada vendor/WASM documentado (con o sin hash). — §4.5: tabla con 6 assets: opencv core (sha256), traineddata (sha256), detection-worker (md5), tesseract/ORT (pin+lockfile, sin hash por archivo).
- [x] Ambos workflows revisados línea por línea. — §5: deploy-pages.yml (62 líneas) y quality.yml (69 líneas) con permisos, pinning, triggers, secretos y artefacto respondidos.
- [x] Ritual de cierre completo. — este entregable + repro guardado; ESTADO.md y commit los centraliza la sesión principal (desviación operativa documentada en ESTADO.md).

## 13. Conteo por severidad

**Crítico 0 · Alto 0 · Medio 3 (F6-001, F6-002, F6-003) · Bajo 2 (F6-004, F6-005) · Info 2 (F6-006, F6-007) → 7 hallazgos.**

## 14. Handoff para F8

1. **F6-002 es el único hallazgo de F6 con peso de remediación inmediata** (pin por SHA en workflows con `id-token: write`); F6-001 es la victoria rápida más barata (una línea en cada prebuild).
2. **F1-010 queda CERRADO** (F6-007): al consolidar, marcar F1-010 como resuelto por F6-007; el Anexo A del plan («opencv-4.5.5.js (único vendor versionado)») describe un nombre, no la versión efectiva — no citarlo como «OpenCV 4.5.5» en el informe.
3. **Cadena de suministro del lado JS es fuerte** (sha256/md5/pins + frozen-lockfile; el repo detiene builds con `BLOQUEADA`), el lado Python no (F6-003) — útil para la tabla de contratos del informe.
4. **Secretos: 0 reales** — el resumen ejecutivo puede afirmar «no hay credenciales en el árbol actual» (no en la historia git: clon shallow).
5. Conexión con hallazgos previos para top-riesgos: F5-001/F5-002 (Studio local sin auth, bind 0.0.0.0) siguen siendo los riesgos de seguridad operativa más altos de la suite; F6 no los duplica, los referencia. La API se elimina del deploy público (`rm -rf src/app/api`, deploy-pages.yml:35) — matiz que reduce el alcance de F5-001 al escenario local/sandbox, decisión del consolidador (F5 handoff punto 4).
