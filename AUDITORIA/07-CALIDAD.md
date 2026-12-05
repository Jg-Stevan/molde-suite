# 07 — CALIDAD: código muerto, deuda técnica, manejo de errores, cobertura y consistencia documental (F7)

| Campo | Valor |
|---|---|
| **Fase** | F7 — Calidad, cobertura y deuda técnica (plan §6) |
| **Fecha** | 2026-12-05 |
| **Agente** | agente-F7 (subagente, sesión única) |
| **HEAD auditado** | `54b681a` ("auditoria: fases F2-F5 COMPLETAS"), rama `auditoria` |
| **Pre-requisitos** | F2–F5 COMPLETAS en `AUDITORIA/ESTADO.md` (verificado en esta sesión) |
| **Hallazgos** | 11 (3 Medio, 7 Bajo, 1 Info) |

Todas las cifras de este informe salen de comandos ejecutados en esta sesión (R2); las salidas crudas quedan en `AUDITORIA/repros/f7-metricas-salida.txt`, `f7-muestreo-muerte.sh` (script reproducible) y `f7-metricas.sh`. Reglas R1/R3/R5/R6/R7/R12 aplicadas.

---

## 1. Contexto y método

Cada sección ejecutó sus comandos desde la raíz `/home/z/my-project/molde-suite` con exclusiones fijas (`node_modules`, `.next`, `.git`, `AUDITORIA`, `bun.lock`) y extensiones `*.ts *.tsx *.js *.mjs *.py`. El script maestro `AUDITORIA/repros/f7-metricas.sh` (persistido, reproducible) produjo todas las secciones 1–8 de este informe; su salida completa está guardada en `AUDITORIA/repros/f7-metricas-salida.txt`.

---

## 2. Código muerto — `bun x knip` (plan paso 1)

### 2.1 Resultado: knip FALLÓ (R5, salida literal)

El repo trae `knip.json` (leído en esta sesión: ignora `apps/*/public`, `assets`, `qr/vendor`, `docs`, `herramientas`, `scripts`, `tests`, `workers`, y por workspace los `*.test.ts` y `src/components/ui/**`) y `knip ^6.50.0` como devDep de raíz (`package.json` leído). Ejecución:

```
$ timeout 150 bun x knip 2>&1 | tail -80

RangeError: Array buffer allocation failed
    at new ArrayBuffer (<anonymous>)
    at createBuffer (file:///home/z/my-project/molde-suite/node_modules/.bun/oxc-parser@0.160.0/node_modules/oxc-parser/src-js/raw-transfer/common.js:294:23)
    ...
    at parseFile (file:///home/z/my-project/molde-suite/node_modules/.bun/knip@6.50.0/node_modules/knip/dist/typescript/ast-nodes.js:13:12)
    at runPlugin (file:///home/z/my-project/molde-suite/node_modules/.bun/knip@6.50.0/node_modules/knip/dist/WorkspaceWorker.js:379:47)
    at WorkspaceWorker.runPlugins (.../knip/dist/WorkspaceWorker.js:469:39)
    at async build (.../knip/dist/graph/build.js:222:35)

Node.js v24.23.0
```

El `RangeError` se origina dentro del parser `oxc-parser@0.160.0` usado por knip (fallo de asignación de memoria del sandbox al parsear); no es un fallo de configuración de `knip.json`. Confianza Alta (error literal reproducido).

### 2.2 Muestreo manual alternativo (plan: máx. 10 símbolos con citas)

Script `AUDITORIA/repros/f7-muestreo-muerte.sh`: para cada export top-level de `packages/dla-onnx/src`, `packages/scanner-core/{src/contract,qr}`, `packages/layout-core/src`, cuenta referencias del símbolo fuera de su propio archivo (`grep -rlE "\bSYM\b"` sobre packages+apps+tests+scripts+herramientas) y referencias desde `*.test.ts`. Resultado: **24 símbolos candidatos a código muerto** (≤1 referencia externa y 0 referencias de test). Muestra de 10, con ubicación exacta:

| # | Símbolo (export) | Ubicación | refs externas | refs de test |
|---|---|---|---|---|
| 1 | `decodificarQrCapa0Worker` | `packages/scanner-core/qr/capa0-qr.client.ts:231` | 0 | 0 |
| 2 | `configurarCapa0` | `packages/scanner-core/qr/capa0-qr.client.ts:71` | 0 | 0 |
| 3 | `hardKillsQrWorker` | `packages/scanner-core/qr/capa0-qr.client.ts:96` | 0 | 0 |
| 4 | `qrCorto` | `packages/scanner-core/qr/identidad-qr.ts:556` | 0 | 0 |
| 5 | `moduloZxingDe` | `packages/scanner-core/qr/identidad-qr.ts:197` | 0 | 0 |
| 6 | `bandasDesdeRegiones` | `packages/dla-onnx/src/regiones.ts:24` | 0 | 0 |
| 7 | `urlModelo` | `packages/dla-onnx/src/runtime.ts:18` | 0 | 0 |
| 8 | `crearDetectorManuscrito` | `packages/dla-onnx/src/manuscrito.ts:10` | 0 | 0 |
| 9 | `verificarContratoModelo` | `packages/layout-core/src/modelos.ts:110` | 1 (solo barrel/index) | 0 |
| 10 | `matchVsGt` | `packages/layout-core/src/matcher.ts:36` | 1 (solo barrel/index) | 0 |

Otros 14 en la misma condición: `decodificarQrCapa0Camara` (capa0-qr.client.ts:335), `prechequeoDesdeCanvas` (prechequeo-qr.ts:394), `BARRIDO_VENTANAS`/`CUADRANTES`/`limitesDeCuadrante`/`ladoDeVentana`/`activarGuardBarrido` (qr-pixeles.ts:176/196/205/260/285), `regionesManuscritas` (manuscrito.ts:19), `crearDetectorCasillas` (casillas.ts:15), `CLASES_CANONICAS` (clases.ts:12), `DEFAULT_MARGEN`/`DEFAULT_NMS_INTERNO`/`DEFAULT_MIN_SCORE`/`BANDA_BAJA` (evaluar.ts:31–34).

**Limitación del método (R7):** la heurística grep no resuelve barrels (`export *`), re-exports ni imports dinámicos con string; por eso #9 y #10 (que F3 §7.1 reporta como "cubierto de rebote" por `tests/evaluar.test.ts`) aparecen con `test=0` al buscar el símbolo literal. **SUPUESTO:** los símbolos con `ext=0 test=0` reales (#1–#8) no se consumen por barrels. Confianza Media. Los casos #9–#10 ya están cubiertos por hallazgos F3-001/F3-005 (`verificarContratoModelo` y `modeloPreferido` sin llamadores) y no se duplican.

---

## 3. Deuda marcada (plan paso 2) — conteos con salida literal

Comando: `grep -rEo "<patrón>" --include=*.ts --include=*.tsx --include=*.js --include=*.mjs --include=*.py --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=AUDITORIA --exclude-dir=.git --exclude=bun.lock . | wc -l`.

| Patrón | Ocurrencias repo |
|---|---|
| `TODO` | **80** |
| `FIXME` | **0** |
| `HACK` | **0** |
| `XXX` | **0** |
| `@ts-ignore` | **0** |
| `@ts-expect-error` | **0** |
| `as any` | **14** |
| `: any` | **35** |
| `eslint-disable` | **0** |

Anotaciones de método (R2): `: any` incluye por diseño las 14 de `as any` (35 ≥ 14); el grep de `TODO` cuenta el literal en cualquier contexto. En `apps/` y `packages/` el muestreo dirigido de `@ts-ignore|@ts-expect-error|as any` devolvió **0 líneas** (sección 2d de la salida: vacía) — la deuda de esos tres patrones vive íntegramente en `scripts/`/`herramientas/`.

**Distribución por carpeta raíz (archivos con ≥1 marca, unión de los 9 patrones):**

```
24 apps    16 packages    13 scripts    1 tests    1 herramientas
```

**TOP-10 archivos con más marcas (líneas coincidentes, unión de patrones):**

| # | Archivo | Marcas |
|---|---|---|
| 1 | `scripts/gestor/glpi-shim.ts` | 25 |
| 2 | `scripts/entrega/bench-ocr/motores.ts` | 12 |
| 3 | `packages/scanner-core/molde/universal-engine.ts` | 10 |
| 4 | `apps/tamiz/src/lib/documento/politica/auto-guardado.ts` | 4 |
| 5 | `scripts/recetas/generar-sidecar-campo.ts` | 3 |
| 6 | `packages/scanner-core/qr/identidad-qr.ts` | 3 |
| 7 | `packages/scanner-core/molde/universal-types.ts` | 3 |
| 8 | `packages/scanner-core/assets/scanner/detection-worker.js` | 3 |
| 9 | `apps/tamiz/src/lib/documento/store/index.ts` | 3 |
| 10 | `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 3 |

Lectura: la deuda marcada es **baja en el runtime de las apps** (máx. 4 líneas en un archivo de Tamiz, 3 en uno de Studio/Tamiz) y se concentra en herramientas de entrega/calibración (`scripts/`, `herramientas/`) — coherente con que CI no las ejecute (F1-003).

---

## 4. Manejo de errores (plan paso 3)

### 4.1 Catch vacíos — grep literal

Comando: `grep -rnE "catch\s*(\([^)]*\))?\s*\{\s*\}" <incl/excl> .` → 16 coincidencias, **ninguna en código runtime de las apps**. Muestras citadas:

- `herramientas/ejecutar_cp.js:156`: `      } catch {}` (también :163 y :187).
- `scripts/verificar-molde.ts:417`: `    } catch {}`
- `scripts/entrega/bench-ocr/bench-ocr.ts:193`: `  try { rmSync("/tmp/bench-ocr-chrome-profile", { recursive: true, force: true }); } catch {}`
- `scripts/entrega/impresos-a56.mjs:256`: `    try { salida.sw = (await navigator.serviceWorker.getRegistrations()).length; } catch {}`

Variantes "solo comentario" (captura documentada, no silenciosa) también se localizaron fuera de apps, p. ej. `scripts/entrega/bench-ocr/medir.mjs:268` `try { cdp.ws.close(); } catch { /* ya cerrada */ }`. Las ~35 coincidencias en `apps/molde-studio/public/tesseract/*.wasm.js` son **vendor minificado** (excluible del análisis).

En `apps/tamiz/src/**` el grep de `catch` (muestra de 25 en la salida) muestra bloques con cuerpo o con `(e)`, p. ej. `apps/tamiz/src/lib/documento/molde/registry.ts:29` `  } catch {` (cuerpo en la(s) línea(s) siguientes, no vacío según la regex) y un swallow explícito citado: `apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts:54`: `    if (pagina) await worker.setParameters({ user_defined_dpi: '0' }).catch(() => undefined);`.

### 4.2 Promesas `.then()` sin `.catch()` en apps — heurística por archivo

Comando: para cada archivo de `apps/**` con `.then(`, contar `.then(` y `.catch(`. Resultado (cifras literales de la salida):

| Archivo | then | catch |
|---|---|---|
| `apps/tamiz/src/app/page.tsx` | 5 | **0** |
| `apps/tamiz/src/lib/documento/fachada.ts` | 2 | **0** |
| `apps/tamiz/src/components/documento/screens/{ResumenView,ReviewView}.tsx` | 1 c/u | **0** |
| `apps/tamiz/src/components/documento/{PanelClasificacion,PanelMoldes}.tsx` | 1 c/u | **0** |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 3 | **0** |
| `apps/molde-studio/src/components/studio/{TabJson,TabPropiedades}.tsx` y `hooks/{useCapaOcr,useRecorteCampo,useRectRelacional}.ts` | 1 c/u | **0** |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 4 | 1 |
| `apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts` | 4 | 2 |
| `apps/tamiz/src/lib/documento/core/{frame-loop,camara-principal}.ts` | 3/2 | 2/3 |

Confianza Media (R6): heurística por archivo — un `.catch` puede estar en otra línea del mismo archivo (cuenta cubre el archivo entero), y las cadenas con `try/await` equivalentes no usan `.catch`. Las citas exactas línea-a-línea de `page.tsx` y `VerificacionTab.tsx` NO se extrajeron (tiempo); se registra como verificación pendiente de afinar (ver "Lo que NO se hizo").

---

## 5. Cobertura consolidada de los 5 workspaces (plan paso 4)

Conteos re-medidos hoy (R11): `find <ws> -name "*.test.ts" -not -path "*/node_modules/*"` → scanner-core **27**, layout-core **2**, dla-onnx **0**, tamiz **24**, studio **11**, `tests/` **2**; total repo **66**. Las cifras de "pass" provienen de las ejecuciones registradas por las fases F2–F5 (mapas leídos en esta sesión: `02-SCANNER-CORE.md §0/§7`, `03-DLA-LAYOUT.md §7`, `04-TAMIZ.md §6`, `05-STUDIO.md §9`).

| Workspace | Módulos fuente | Test adyacente | Tests (pass/files, fase) | SIN TEST |
|---|---|---|---|---|
| **packages/scanner-core** | 68 módulos paquete (F2 §9); re-medición hoy: molde/ + dominio/ = 32 `.ts` no-test y 22 `.test.ts` | 12 de 68 con test adyacente (F2 §7) | **388 pass / 27 files** (F2 §0) | **31/68 sin NINGÚN test del repo** (F2-011): `obs-base/*` (6), `molde/{marca,perfil,tabla-imagen,presentacion,ocr-mapeo,tabla-detect}` (6), `dominio/{image-utils,logger,entorno,clasificador,percentiles}` (5), `qr/*` (3), `workers/capa0-qr.worker`, `core/{image-modes,calidad,detector-client}` (3), `conversion/{serializar,exportHtml,tablas,md5,html,md,recortes}` (7). Hoy: 24/32 módulos de molde+dominio sin test adyacente (criterio basename) |
| **packages/layout-core** | 8 src (`geom, nms, evaluar, matcher, clases, modelos, tipos, index`) | 5 con test (`tests/geom.test.ts`, `tests/evaluar.test.ts`) | **20 pass / 2 files** (F3 §7.1) | `modelos.ts` SIN TEST (`MODELOS_LAYOUT`, `verificarContratoModelo` sin probar); `tipos.ts` y `index.ts` sin test directo (de rebote) |
| **packages/dla-onnx** | 7 src (`worker, runtime, tipos, regiones, casillas, manuscrito` + decodificadores) | **0** | **0 pass / 0 files** (re-verificado: `find packages/dla-onnx -name "*.test.ts"` vacío) | **7/7 SIN TEST** → F3-006; decodificadores yolo/detr y presets son lógica pura sin probar |
| **apps/tamiz** | ~23 módulos en `src/lib/documento/**` (inventario F4 §1: 8 fetch sites) | 24 files en `apps/tamiz/tests/` | **317 pass / 24 files** (F4 §6, sin `preparar`) | Mapa módulo↔test no construido módulo-a-módulo en F4 (se clasificó red/pipeline); los umbrales duplicados sí quedan fijados como contrato por `tests/caracterizacion-migracion.test.ts:551` |
| **apps/molde-studio** | 6 rutas API + `src/lib/**` (F5 §10: 22 leídos, ~13 módulos NO REVISADO) | 11 files en `apps/molde-studio/tests/` | **125 pass / 11 files** (F5 §9) | **0 de las 6 rutas API con test** ("Ninguno cubre las rutas API ni el saneo de upload" — 05 §9); `tests/database-runtime-build.sh` y `tests/python-runtime-*.sh` no ejecutados por `bun test` ni CI |
| **tests/ (raíz)** | — | 2 files (`fases-v330.test.ts`, `g11-valor-es-rotulo.test.ts`) | cubre scanner-core externamente | — |

**Síntesis cuantitativa (R2):** 575 tests verdes en los 5 workspaces (388+20+317+125; +525 de F0 incluye suites de raíz/scripts), pero la distribución está sesgada: el paquete sin NINGÚN test (dla-onnx) es el que ejecuta un modelo externo; el paquete central tiene 31/68 módulos huérfanos de test; y la app con backend (Studio) no tiene ni un test de integración HTTP sobre sus 6 rutas API (ya señalado por F1-003: CI no corre esos 125 tests).

**SUPUESTO:** el porcentaje de módulos con test no se computa como % único porque el criterio "módulo" varía por paquete (barrels, tipos-only). Los números citados son los medidos con criterio explícito en cada fila.

---

## 6. `lessons/` — conteo real vs claim del README (plan paso 5)

**Claim del README (leído hoy, líneas 45–52):**

```
├── lessons/            ← causas raíz por tipo de documento (P1…P14)
```

**Conteo real (comandos con salida):**

```
find lessons/acta_e14 -name "*.md"          → 7
find lessons/app_tamiz -name "*.md"         → 7
find lessons/comprobante_entrega -name "*.md" → 1
find lessons/recibo_pago -name "*.md"       → 16
find lessons -name "*.md"                   → 33   (31 en carpetas + archivos de raíz, p. ej. INDEX.md)
```

```
grep -cE '^#{1,3} P[0-9]' lessons/INDEX.md  → 19
grep -nE '^## P[0-9]' lessons/INDEX.md      → P1…P19 (13,32,41,61,67,91,104,120,141,182,202,223,240,263,285,311,337,370,393)
```

**Conclusión:** el README dice **P1…P14** y existen **19 patrones (P1–P19)**: el claim está **desactualizado en +5** (P15–P19 son posteriores; los encabezados reales leídos en INDEX.md incluyen "P15 — Un banco E2E que falla en silencio parece una app congelada" … "P19 — Un faro medido en la página normalizada no existe en la foto sin warp").

**Validación de enlaces de `lessons/INDEX.md`:** el índice no usa enlaces Markdown — referencia las lecciones en **texto plano** (`grep -oE "\(([^)]+\.md)\)"` → 0 resultados). Extrayendo las 20 rutas únicas citadas (`acta_e14|app_tamiz|comprobante_entrega|recibo_pago/*.md`) y comprobando con `ls`: **MISS_FLAG=0 → las 20 existen**. El contenido no bidireccional (toda lección citada en INDEX) no se verificó exhaustivamente.

---

## 7. `docs/CAMBIOS.md` — coherencia de la última entrada (plan paso 6)

`docs/CAMBIOS.md` = **3164 líneas**; la última entrada es `## Ronda #40 — el banco se ata a un 'cliente' de la base: 20 hojas del MISMO papel con usuario propio` (línea 3098). Verificación de 3 claims de esa entrada (comandos de esta sesión):

| Claim (texto de CAMBIOS) | Comando de verificación | Resultado hoy | Veredicto |
|---|---|---|---|
| "`bun test scripts` **175/0 (1056 asserts, 10 archivos)**" | `find scripts -name "*.test.ts"` | **9 archivos** (`empresa/{cotejo,generar-cliente,plantilla,verdad-hueco}.test.ts`, `gestor/{ciclo,glpi-shim}.test.ts`, `orientacion-arnes.test.ts`, `recetas/sanear-molde.test.ts`, `trampas-molde.test.ts`) | **Discrepancia −1 archivo** (o cuenta con un test no-`*.test.ts`); el conteo 175/0 no se re-ejecutó |
| "8 tests nuevos en `scripts/empresa/generar-cliente.test.ts` … y 8 en `verdad-hueco.test.ts`" | `grep -cE "^\s*(test\|it)\(" ...` | generar-cliente: **8** ✔; verdad-hueco: **20** apariciones de `test(`/`it(` | generar-cliente coincide; verdad-hueco tiene 20 declaraciones hoy vs "8 nuevos" de la ronda (no contradictorio per se: "nuevos" ≠ total, pero no verificable sin historia git del archivo) |
| "V6 **652 rastreados** / 617 de texto / 0 infracciones" | `git ls-files \| wc -l` | **672** hoy | **+20 respecto al claim**: delta consistente con los archivos `AUDITORIA/` commiteados después de esa ronda (54b681a) — 8 entradas en `AUDITORIA/` + ~31 repros ≈ el orden del delta, **reconciliación no verificada exacta** |

**Veredicto global:** la entrada es **sustancialmente coherente** con el repo (los archivos y tests que cita existen; las cifras de V6/test se desplazan en la dirección esperada por el trabajo de auditoría posterior). La cifra "10 archivos" de tests en `scripts/` es la única discrepancia dura encontrada. Confianza Media (no se re-ejecutó `bun test scripts` ni `bun run privacidad` en F7).

---

## 8. Scripts de raíz (plan paso 7)

De `package.json` (leído hoy): `agent:map`, `inventario`, `medir:tintas`, `studio:db`, `studio:dev`, `privacidad`, `falsos-ok`.

| Script | Ejecutado | Resultado literal | Qué mide |
|---|---|---|---|
| `bun run inventario` (`scripts/inventario.ts`) | **SÍ** — EXIT 0 | `[inventario] 1639 funciones · 5749 aristas · 316 botones · 20 duplicados exactos · 26 estructurales · 86 homónimas → .agent/inventario.md` | Inventario AST: grafo de llamadas por función, acciones de los 316 botones, y funciones duplicadas (hash exacto: **20**; estructural: **26**; homónimas: **86**) — insumo directo de deuda por duplicación |
| `bun run falsos-ok` (`scripts/medir-falsos-ok-lab.ts`) | **SÍ** — EXIT 0 **pero sin medir** (R5) | `No hay base de datos del Studio. Cándidas probadas: apps/molde-studio/prisma/db/custom.db … prisma/db/custom.db … prisma/dev.db` + `"(Studio guarda las corridas en Prueba.resultados; sin base, corre el banco con bun scripts/verificar-impresos.ts --corpus …)"` | "Falsos OK": documentos incorrectos aceptados como ÓPTIMA a partir de `Prueba.resultados`. **0 corridas medidas: la BD no está en el repo (no se descarga nada, §4 del plan)** — el insumo que el plan esperaba para el informe NO está disponible |
| `bun run medir:tintas` (`scripts/medir-tinta-firmas.ts`) | **SÍ** — fallo literal (R5) | `no pude leer el informe del arnés en /home/z/my-project/molde-suite/arnes-impresos.json` + `ENOENT: no such file or directory, open '.../arnes-impresos.json'` + "genéralo con: bun scripts/verificar-impresos.ts --corpus …" | Ratio de tinta en zonas de firma; requiere `arnes-impresos.json` generado por un corpus de fotos **que no está en el repo** → no reproducible desde un clone limpio |
| `agent:map` (`scripts/agent-map.ts`) | **NO ejecutado** (escribe archivo, instrucción del coordinador) | Inspección (cabecera leída): *"Genera .agent/repo-map.md con: 1. Grafo de dependencias entre workspaces … 2. Índice de símbolos exportados de cada paquete (archivo:línea + firma …) vía ts.createProgram. Determinismo estricto: salida ordenada alfabéticamente … diff vacío."* | Mapa determinista para agentes; habría escrito `.agent/repo-map.md` |

Observación (R12): `inventario` es **solo-lectura del código pero escribe** `.agent/inventario.md` (fuera del código fuente; `SUPUESTO:` `.agent/` no está versionado — el `knip.json` lo ignora, no se verificó `.gitignore`).

---

## 9. Hallazgos (plantilla §5 completa)

### [F7-001] knip está configurado como devDep pero no es ejecutable en el entorno: falla con RangeError interno de oxc-parser
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** `node_modules/.bun/knip@6.50.0/node_modules/knip/dist/graph/build.js:222` (vía `oxc-parser@0.160.0 …/raw-transfer/common.js:294`)
- **Evidencia:** salida literal de `bun x knip`: `RangeError: Array buffer allocation failed / at createBuffer (…oxc-parser…common.js:294:23) / at runPlugin (…knip/dist/WorkspaceWorker.js:379:47)`; `knip.json` existe en raíz y `knip ^6.50.0` está en devDependencies.
- **Reproducción:** `timeout 150 bun x knip` → fallo reproducido en esta sesión (Node.js v24.23.0, bun 1.3.14).
- **Impacto:** el gate anti-código-muerto declarado por el repo no puede correrse aquí; `knip.json` es intención, no garantía verificada.
- **Recomendación:** ajustar memoria/límite del entorno o la versión de `oxc-parser` para que `knip` corra en CI (el `quality.yml` ya existe; F1-003 documenta qué corre CI).
- **Confianza:** Alta (fallo literal). **Estado:** Confirmado.

### [F7-002] ≥24 exports de paquetes no tienen ninguna referencia de test y ≤1 referencia externa: código muerto o API no consumida
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** p. ej. `packages/scanner-core/qr/capa0-qr.client.ts:231`
- **Evidencia:** `decodificarQrCapa0Worker` (capa0-qr.client.ts:231), `configurarCapa0` (:71), `hardKillsQrWorker` (:96), `qrCorto` (identidad-qr.ts:556), `moduloZxingDe` (identidad-qr.ts:197), `bandasDesdeRegiones` (dla-onnx/src/regiones.ts:24), `urlModelo` (dla-onnx/src/runtime.ts:18), `crearDetectorManuscrito` (dla-onnx/src/manuscrito.ts:10) — todos con `ext=0 test=0` en el muestreo; lista completa (24) en §2.2.
- **Reproducción:** `bash AUDITORIA/repros/f7-muestreo-muerte.sh` → 24 líneas `MUERTO …` (salida completa en sesión).
- **Impacto:** superficie de API muerta que el knip (caído, F7-001) debía detectar; `qr/` concentra 10 de 24 (y es además la zona con 3/3 módulos sin test, F2-011).
- **Recomendación:** correr knip en CI y decidir por símbolo: eliminar o cubrir con test (los de dla-onnx son lógica pura fácilmente testeable — ver F3-006).
- **Confianza:** Media (heurística grep; no resuelve `export *`/imports dinámicos). **Estado:** Provisional.

### [F7-003] La deuda marcada es baja y está bien localizada: 0 @ts-ignore/@ts-expect-error/eslint-disable/FIXME/HACK/XXX en todo el repo
- **Severidad:** Info
- **Área:** calidad
- **Ubicación:** métrica global repo (§3)
- **Evidencia:** conteos literales: `TODO=80, FIXME=0, HACK=0, XXX=0, @ts-ignore=0, @ts-expect-error=0, as any=14, ": any"=35, eslint-disable=0`; en `apps/`+`packages/` el grep dirigido de `@ts-ignore|@ts-expect-error|as any` da 0 líneas.
- **Reproducción:** sección 2 de `AUDITORIA/repros/f7-metricas-salida.txt` (comando y salida pegados).
- **Impacto:** ninguno directo; observación positiva que acota el riesgo de deuda silenciosa por supresión de tipos.
- **Recomendación:** mantener el estándar (cero supresiones) y etiquetar los 80 `TODO` con dueño/issue cuando se aborden.
- **Confianza:** Alta. **Estado:** Confirmado.

### [F7-004] ~11 archivos de las apps tienen cadenas `.then()` sin ningún `.catch()` en el archivo: rechazos de promesa sin manejo
- **Severidad:** Medio
- **Área:** calidad (tamiz + studio)
- **Ubicación:** `apps/tamiz/src/app/page.tsx` (representativa; 5 `.then` / 0 `.catch`)
- **Evidencia:** tabla §4.2: `page.tsx 5/0`, `fachada.ts 2/0`, `VerificacionTab.tsx 3/0`, `EditorTab.tsx 4/1`, `ResumenView.tsx 1/0`, `ReviewView.tsx 1/0`, `PanelClasificacion.tsx 1/0`, `PanelMoldes.tsx 1/0`, `TabJson.tsx`/`TabPropiedades.tsx`/`useCapaOcr`/`useRecorteCampo`/`useRectRelacional` 1/0 c/u. Swallow explícito citado: `apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts:54`: `await worker.setParameters({ user_defined_dpi: '0' }).catch(() => undefined);`
- **Reproducción:** bucle por archivo (comando en §4.2, salida literal pegada); no ejecutado en runtime — análisis estático.
- **Impacto:** un rechazo (fetch al hub, IndexedDB, worker) queda sin manejo visible: unhandled rejection silencioso en UI, coherente con el patrón "fallo silencioso" que el propio repo documenta en P15.
- **Recomendación:** auditar cada cadena (11 archivos) y añadir `.catch`/`try-await` con feedback de UI, empezando por `page.tsx` y `VerificacionTab.tsx`.
- **Confianza:** Media (heurística por archivo; línea exacta no extraída). **Estado:** Provisional.

### [F7-005] Catch vacíos existen (16 sitios) pero solo en `scripts/` y `herramientas/`, no en el runtime de las apps
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** `herramientas/ejecutar_cp.js:156`
- **Evidencia:** `      } catch {}` (ejecutar_cp.js:156/163/187); `scripts/verificar-molde.ts:417` `    } catch {}`; `scripts/entrega/bench-ocr/bench-ocr.ts:193`; `scripts/entrega/impresos-a56.mjs:256`. En apps: 0 coincidencias de la regex de catch vacío; los catch de Tamiz tienen cuerpo o comentario (p. ej. `medir.mjs:268` es script, no app).
- **Reproducción:** `grep -rnE "catch\s*(\([^)]*\))?\s*\{\s*\}" …` → 16 líneas (sección 4.1, salida pegada).
- **Impacto:** bajo: son herramientas de laboratorio donde el catch vacío suele ser deliberado (limpieza), pero `scripts/verificar-molde.ts:417` pertenece a un verificador que merece registro del error.
- **Recomendación:** al menos los catches de `scripts/verificar-molde.ts` deberían registrar el error; los de limpieza documentados pueden quedarse.
- **Confianza:** Alta. **Estado:** Confirmado.

### [F7-006] Cobertura consolidada desigual: el paquete que ejecuta el modelo externo tiene 0 tests, el núcleo deja 31/68 módulos sin test y la app con backend no tiene ni un test de sus 6 rutas API
- **Severidad:** Medio
- **Área:** calidad (consolidación F7 de F2-011/F3-006/F5)
- **Ubicación:** `packages/dla-onnx/` (sin `*.test.ts`); `apps/molde-studio/src/app/api/**`
- **Evidencia:** re-medido hoy: `TESTFILES [packages/dla-onnx] = 0`; `find packages/scanner-core/molde packages/scanner-core/dominio -name "*.ts" ! -name "*.test.ts" → 32` con **24 sin test adyacente**; F2 §7: `31/68` módulos sin NINGÚN test del repo; F5 §9: "Ninguno cubre las rutas API ni el saneo de upload". Tabla completa en §5.
- **Reproducción:** sección 4 y 8 de `AUDITORIA/repros/f7-metricas-salida.txt` (comandos + salida).
- **Impacto:** los tres puntos de mayor riesgo operacional (modelo ONNX, motor v3, API local con fs/Prisma) son los menos cubiertos por la red de tests; 575 tests verdes no reflejan esa asimetría.
- **Recomendación:** prioridad de tests: (1) 6 rutas API de Studio con integración HTTP, (2) decodificadores puros de dla-onnx, (3) los 6 módulos `obs-base` y 7 de `conversion` sin test en scanner-core.
- **Confianza:** Alta (conteos ejecutados). **Estado:** Confirmado.

### [F7-007] README promete `lessons/` con "P1…P14" pero el índice real tiene 19 patrones (P1–P19)
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** `README.md:49`
- **Evidencia:** README L45–52: `├── lessons/            ← causas raíz por tipo de documento (P1…P14)`; `grep -cE '^#{1,3} P[0-9]' lessons/INDEX.md` → **19** (encabezados `## P1 … ## P19` leídos, líneas 13–393). Lecciones reales por carpeta: acta_e14=7, app_tamiz=7, comprobante_entrega=1, recibo_pago=16 (total 33 `.md` en `lessons/`).
- **Reproducción:** sección 5 de `AUDITORIA/repros/f7-metricas-salida.txt`.
- **Impacto:** claim de estructura del README desactualizado en +5 patrones (los P15–P19, añadidos sin actualizar el README).
- **Recomendación:** actualizar el README a "P1…P19" o a una redacción sin rango cerrado.
- **Confianza:** Alta. **Estado:** Confirmado.

### [F7-008] La última entrada de CAMBIOS.md (Ronda #40) es mayormente coherente, pero la cifra "10 archivos" de tests en scripts/ no coincide con el disco (9)
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** `docs/CAMBIOS.md:3098` (Ronda #40; gates al final de la entrada)
- **Evidencia:** claim: "`bun test scripts` **175/0 (1056 asserts, 10 archivos)**"; verificación hoy: `find scripts -name "*.test.ts"` → **9 archivos**. Los otros dos claims verificados: "8 tests nuevos en generar-cliente.test.ts" ✔ (8 declaraciones `test(`); "V6 652 rastreados" vs `git ls-files | wc -l` → 672 hoy (delta explicable por los commits de `AUDITORIA/` posteriores a esa ronda; reconciliación exacta no verificada).
- **Reproducción:** comandos y salidas en §7.
- **Impacto:** menor: registro de cambios con una cifra que no reproduce el estado actual (posible archivo borrado/renombrado después de la ronda o conteo con criterio distinto).
- **Recomendación:** anclar las cifras de gates de CAMBIOS.md a la salida literal del comando (nombre de archivo incluido) para que sean re-verificables.
- **Confianza:** Media (no se re-ejecutó `bun test scripts` en F7). **Estado:** Provisional.

### [F7-009] Las métricas de calidad declaradas por el repo (`falsos-ok`, `medir:tintas`) no son reproducibles desde un clone limpio: dependen de la BD de Studio y de un arnés de fotos que el repo no publica
- **Severidad:** Medio
- **Área:** calidad
- **Ubicación:** `scripts/medir-falsos-ok-lab.ts` (comando `falsos-ok`) y `scripts/medir-tinta-firmas.ts` (comando `medir:tintas`)
- **Evidencia:** salida literal de `bun run falsos-ok`: `No hay base de datos del Studio. Cándidas probadas: /home/z/my-project/molde-suite/apps/molde-studio/prisma/db/custom.db …`; salida literal de `bun run medir:tintas`: `no pude leer el informe del arnés en /home/z/my-project/molde-suite/arnes-impresos.json … ENOENT`. Ambos scripts sugieren regenerar con `scripts/verificar-impresos.ts --corpus …`, cuyo corpus no está en el repo (política de privacidad V6).
- **Reproducción:** ambos comandos ejecutados con timeout 90 s en esta sesión; EXIT 0/0 pero 0 mediciones (los EXIT 0 sin medir son en sí un detalle: el script falla "suavemente" con mensaje y exit 0).
- **Impacto:** la métrica "Falsos OK" — que el plan señala como insumo directo del informe — no pudo medirse: no hay dato de sesión para el veredicto de falsos óptimos; solo queda el mecanismo.
- **Recomendación:** publicar un corpus sintético mínimo o un fixture de `Prueba.resultados` anonimizado para que ambas métricas corran en CI sin datos reales.
- **Confianza:** Alta (fallos literales). **Estado:** Confirmado.

### [F7-010] `bun run inventario` no es estrictamente solo-lectura: escribe `.agent/inventario.md`
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** `scripts/inventario.ts` (cabecera: "escribe .agent/inventario.md")
- **Evidencia:** ejecutado en F7 con EXIT 0: `[inventario] 1639 funciones · 5749 aristas · 316 botones · 20 duplicados exactos · 26 estructurales · 86 homónimas → .agent/inventario.md`.
- **Reproducción:** `timeout 90 bun run inventario` (salida pegada en §8).
- **Impacto:** nulo sobre el código fuente (`.agent/` es un directorio de artefactos); relevante solo para flujos que asuman pureza de lectura. `SUPUESTO:` `.agent/` no está versionado (knip.json lo ignora; `.gitignore` no verificado en F7).
- **Recomendación:** documentar en el README que `inventario`/`agent:map` escriben bajo `.agent/`.
- **Confianza:** Alta (escritura anunciada por la propia salida). **Estado:** Confirmado.

### [F7-011] `lessons/INDEX.md` referencia las lecciones como texto plano, no como enlaces Markdown (0 links reales); las 20 rutas citadas existen
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** `lessons/INDEX.md` (secciones "Lecciones:")
- **Evidencia:** `grep -oE "\(([^)]+\.md)\)" lessons/INDEX.md` → 0 resultados (validador de enlaces sin entrada); extracción de rutas en texto plano → 20 únicas (`acta_e14/…`, `recibo_pago/…`), verificación con `ls`: **MISS_FLAG=0, las 20 existen**.
- **Reproducción:** sección 5b de `AUDITORIA/repros/f7-metricas-salida.txt`.
- **Impacto:** cosmético/navegación (IDE y GitHub no los vuelve clicables); la integridad referencial es 100 %.
- **Recomendación:** convertir las rutas a `[texto](ruta)` en una pasada.
- **Confianza:** Alta. **Estado:** Confirmado.

---

## 10. Conteo por severidad (F7)

| Severidad | n | IDs |
|---|---|---|
| Crítico | 0 | — |
| Alto | 0 | — |
| **Medio** | **3** | F7-004, F7-006, F7-009 |
| **Bajo** | **7** | F7-001, F7-002, F7-005, F7-007, F7-008, F7-010, F7-011 |
| **Info** | **1** | F7-003 |
| **Total** | **11** | |

---

## 11. Lo que NO se hizo (R4/R9)

- **knip exitoso**: falló con RangeError interno (F7-001); el muestreo manual (F7-002) es heurístico y cubre solo 4 directorios de paquetes — NO reemplaza el análisis de grafo completo de knip. `SUPUESTO:` registrado en §2.2.
- **`falsos-ok` y `medir:tintas`: 0 mediciones** (BD y arnés ausentes del repo; nada descargado, §4 del plan). El insumo de "falsos óptimos" para INFORME-FINAL no existe en esta auditoría → F8 debe tratarlo como NO MEDIDO.
- **Citas línea-a-línea de las promesas sin `.catch`** en `page.tsx`/`VerificacionTab.tsx`: la verificación quedó a nivel de archivo (heurística), no de línea.
- **Contenido de las 31 lecciones**: solo se contaron y validaron sus rutas; no se leyó el texto completo (INDEX.md leído parcial: P1–P9 visibles en la salida).
- **CAMBIOS.md**: solo la última entrada (Ronda #40, L3098) se verificó; las 39 rondas anteriores NO REVISADAS. `bun test scripts` y `bun run privacidad` no se re-ejecutaron para validar sus cifras.
- **Cobertura de Tamiz módulo-a-módulo**: F4 no construyó el mapa por módulo; F7 no lo reconstruyó (tiempo) — la fila de Tamiz en §5 hereda esa limitación.
- **`bun test` completo del repo**: no se re-ejecutó en F7 (los conteos de archivos sí); las cifras "pass" provienen de F2–F5 del mismo día (R11 satisfecho por re-medición de archivos, no de ejecución).
- **Ritual de cierre**: `ESTADO.md` y commit NO tocados por instrucción explícita del coordinador (la centralización la hace la sesión principal) — pendiente de cierre por el coordinador/F8.

## 12. Checklist DoD de F7 (plan §6)

- [x] knip ejecutado (o fallo registrado + muestreo manual alternativo) — fallo literal registrado + muestreo de 24 símbolos con repro (`f7-muestreo-muerte.sh`).
- [x] Tabla de métricas de deuda con salidas literales — §3 (9 patrones + top-10 + distribución por carpeta).
- [x] Tabla de cobertura consolidada de los 5 workspaces — §5.
- [x] `lessons/` contada y contrastada con el claim del README — §6 (19 vs "P1…P14"; enlaces validados).
- [~] Ritual de cierre completo — parcial por diseño: ESTADO.md/commit centralized por la sesión principal (instrucción del coordinador); entregable y "Lo que NO se hizo" completos aquí.

## 13. Handoff para F8

- **Falsos OK = NO MEDIDO** (F7-009): el resumen ejecutivo no debe afirmar nada sobre la tasa de falsos óptimos; solo citar el mecanismo y el fallo literal.
- La deuda marcada y los catch vacíos del runtime son bajos; los puntos duros para el informe son la **asimetría de cobertura** (F7-006) y el **código muerto en qr/ y dla-onnx** (F7-002, refuerza F2-011/F3-006).
- Repros F7: `AUDITORIA/repros/f7-metricas.sh`, `f7-muestreo-muerte.sh`, `f7-metricas-salida.txt` (salida cruda completa).
- CAMBIOS.md: coherente con matiz (F7-008); INDICE.md no re-validado (F1 ya lo hizo).
