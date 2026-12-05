# F1 — Documentación vs realidad — Molde Suite

**Fecha:** 2026-12-05 · **Sesión:** sesión-principal · **Dependencia:** F0 COMPLETA (línea base verde)
**Método:** cada afirmación verificable de `README.md`, `ARCHITECTURE.md`, `AGENTS.md`, `SECURITY.md` y `docs/INDICE.md` se contrastó con el disco/comandos EN ESTA SESIÓN (R1/R11). Veredictos: ✅ confirmado · ❌ contradice · ⚠️ parcial/caducado.

## Matriz de verificación

### C1. Estructura del monorepo (README §"Estructura del monorepo", L38-56)

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| Carpetas `apps/`, `packages/`, `lessons/`, `docs/`, `scripts/`, `tests/`, `index.html`, `package.json` | ✅ | `ls -A` raíz: todas presentes |
| `packages/scanner-core/ layout-core/ dla-onnx/` | ✅ | `ls packages/` → los 3 |
| `apps/molde-studio/ tamiz/` | ✅ | `ls apps/` → los 2 |
| **`moldes-finales/ ← moldes exportados` (diagrama README L51)** | ❌ | `ls moldes-finales` → `No such file or directory` |
| ARCHITECTURE L70: "`moldes-finales/` (espejo en `apps/tamiz/public/moldes/`) — HOY VACÍAS" | ❌ | `ls apps/tamiz/public/moldes` → no existe; ni la principal ni el espejo existen (ni vacías) |
| README L84: "Las plantillas de `apps/molde-studio/templates/` salieron" | ✅ | `ls apps/molde-studio/templates` → no existe (coherente con el retiro descrito) |
| README L87: acta E-14 real (`public/actas-e14/`, `templates/e14/`) "se retiró el 2026-11-29" | ✅ | `find . -name "actas-e14" -o -type d -name "e14"` (sin node_modules) → vacío |
| ARCHITECTURE L17: `.agent/repo-map.md` | ✅ | `ls .agent/` → `inventario.md repo-map.md` |
| AGENTS L177-181: AGENTS fractales en raíz, `apps/tamiz`, `apps/molde-studio`, `packages/scanner-core`; NO en `layout-core` ni `dla-onnx` | ✅ | `ls` de las 5 rutas: exactamente ese patrón |
| README L82/L354: `scripts/entrega/generar-fixture-mesa.mjs` y `generar-fixture-optimo.mjs` | ✅ | `ls scripts/entrega/` → ambos |
| README L100 / Anexo A: `services/sidecar-dla/` (README, main.py, requirements.txt) | ✅ | `ls services/sidecar-dla/` → los 3 |

### C2. Versiones/stack declarados vs manifiestos

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| README L11: Studio "Next.js 16 + Prisma + SQLite" | ✅ | `bun.lock`: next@16.4.6, prisma@6.19.3; `prisma/schema.prisma` provider sqlite (F5 profundiza) |
| README L12: Tamiz ejecutable, núcleo `packages/scanner-core` | ✅ | deps `@molde-suite/scanner-core` en apps/tamiz/package.json; F0: typecheck/lint en verde |
| ARCHITECTURE L62: "`MOLDE_UNIVERSAL_VERSION = '3.2.0'`" | ❌ | `grep`: `packages/scanner-core/molde/universal-types.ts:748` → `export const MOLDE_UNIVERSAL_VERSION = '3.6.0';` |
| docs/MOLDE-UNIVERSAL.md L1: "Molde universal v3.4.0" | ⚠️ caducado | título v3.4.0 vs código 3.6.0 (`universal-types.ts:748`) |
| AGENTS L518: "el motor corre v3.6.0 — cambio aditivo" | ✅ | coincide con `universal-types.ts:748` |
| README L98: señales ONNX vía `@jg-stevan/dla-onnx` con kill-switch | ✅ | `packages/dla-onnx/package.json` name `@jg-stevan/dla-onnx`; `flags.ts:75` `dlaOnnx: false` |
| ARCHITECTURE L16-17: "layout-core depende de scanner-core" | ✅ | layout-core/package.json devDependencies: `@molde-suite/scanner-core: workspace:*` |
| Anexo A: `pdfjs-dist ^6.5.438` en studio | ⚠️ | `bun.lock` resuelve DOS versiones: 6.4.299 y 6.5.438 (handoff F5/F7) |
| AGENTS L449: `packages/scanner-core/tipos-entorno.d.ts` | ✅ | existe |
| AGENTS L515-518: fixtures `e14_acta.molde.json` (v4.0.0, 28 reglas layout) y `e26_acta_parcial.molde.json` (v2.0.0, 42 campos) | ✅ | parse de ambos JSON: e14 version 4.0.0, 28 reglas, 21 campos; e26 version 2.0.0, 42 campos |
| Anexo A: scanner-core v0.3.0 | ✅ | packages/scanner-core/package.json `"version": "0.3.0"` |

### C3. Comandos documentados vs `scripts` reales

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| README L104-108: `bun install`, `bun run studio:db`, `bun run studio:dev` en :3000 | ✅ | raíz/package.json: `studio:db`, `studio:dev`; studio `dev: next dev -p 3000` |
| AGENTS L187: `bun run agent:map` regenera `.agent/repo-map.md` | ✅ | script `scripts/agent-map.ts` existe; `.agent/repo-map.md` existe |
| AGENTS L190: `bun run medir:tintas` "lee la BD, no ejecuta el motor" | ✅ script | `scripts/medir-tinta-firmas.ts` existe (ejecución real → F7) |
| AGENTS L194: `cd apps/tamiz && bun run test && bun run typecheck && bun run lint` | ✅ | tamiz package.json tiene `test/typecheck/lint`; F0 corrió typecheck+lint OK; `bun run test` → F4 |
| AGENTS L195: studio `typecheck && lint && bun test` | ✅ scripts | los 3 scripts existen; F0 corrió typecheck+lint OK; `bun test` → F5 |
| AGENTS L210: "No hay `test`/`build` a nivel raíz" | ✅ | raíz/package.json: sin `test` ni `build` |
| README L88: "la guarda `bun run privacidad` rompe el build si reaparece" | ⚠️ | la guarda existe y corre en **CI** (quality.yml:30-31), no está enganchada a un hook `prebuild` local de ninguna app (los `predev/prebuild` de las apps corren `preparar`/`preparar-ocr`, no la guarda). "Rompe el build" es cierto en el pipeline CI, no en un build local |

### C4. Estados de veredicto declarados vs contrato

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| Código: 6 `ActaStatus` | ✅ | `packages/scanner-core/dominio/types.ts:10-16`: `OPTIMA, ADVERTENCIA, RECHAZADA, EN_REVISION_HUMANA, ENVIADA, DUPLICADA` |
| README L12 y L31-32: estados "ÓPTIMA / ADVERTENCIA / RECHAZADA" | ⚠️ incompleto | nombra 3 de 6 (los otros 3 no se mencionan en README) |
| ARCHITECTURE L51: "veredicto: ÓPTIMA / ADVERTENCIA / RECHAZADA" | ⚠️ incompleto | ídem |
| AGENTS L14: ídem 3 estados | ⚠️ incompleto | ídem (el propio glosario del plan de auditoría sí lista los 6) |
| `UMBRAL_ADMISIBLE_SCORE = 8.5` (Anexo A ~L419) | ✅ | `dominio/types.ts:416` → `export const UMBRAL_ADMISIBLE_SCORE = 8.5;` |
| AGENTS L104: **nueve** banderas en `BANDERAS_NO_LECTURA` (7 históricas + `sin_confianza_ocr`, `forma_sin_caja`) | ✅ | `molde/veredicto-campo.ts:50-60`: exactamente 9, los nombres coinciden uno a uno |
| AGENTS L108: `nuncaOk()`, `lecturaVerificada()`, `motivosContraOk()` | ✅ | `veredicto-campo.ts:203,210,216` |
| AGENTS L121: `rotarFoto` en `store/index.ts:592` | ❌ caducado | grep: definición hoy en `apps/tamiz/src/lib/documento/store/index.ts:764` (y tipo en :174). La línea citada ya no existe |
| AGENTS L299: `flags.ts:88 warpCompartido: false` | ✅ | `flags.ts:88` exacto |
| AGENTS L300: consumido por `pipeline.ts:160-163` | ✅ | `pipeline.ts:162`: `if (filtro !== 'original' && leerFlags().warpCompartido) {` |
| Anexo A/plan: `flags.ts:75 dlaOnnx: false` | ✅ | `flags.ts:75` exacto |

### C5. Contrato del molde (ARCHITECTURE §2-3 vs código)

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| ARCHITECTURE L27: `descargarJsonConChecksum()` en Studio | ✅ | `apps/molde-studio/src/components/studio/TabJson.tsx:64` |
| ARCHITECTURE L28: `crearSobreMolde(molde)` [scanner-core/contract] | ✅ | `src/contract/sobre.ts:42` `export async function crearSobreMolde(...)` |
| ARCHITECTURE L37: `verificarSobreMolde()` recalcula y rechaza si difiere | ✅ | `sobre.ts:59` (comportamiento detallado → F2) |
| ARCHITECTURE L39: guardas `esMoldeUniversal` + `erroresContrato` | ⚠️ | `erroresContrato` existe (`contrato.ts:44`); `esMoldeUniversal` no aparece como export en el grep de contract/ — verificar en F2 si cambió de nombre o vive en otro módulo |
| ARCHITECTURE L57-59: `CLAVES_TOP_LEVEL` en `src/contract/contrato.ts` | ✅ | `contrato.ts:24` `export const CLAVES_TOP_LEVEL = [` |
| ARCHITECTURE L61: `paginasRef` es autoría de Studio (`src/lib/molde/autoría.ts`) | ✅ | el archivo existe con el nombre acentuado exacto |
| ARCHITECTURE L35: `importarMoldeDesdeTexto()` con límite 2 MB | ✅ | `apps/tamiz/src/lib/documento/molde/importar.ts:28` `MAX_BYTES = 2 * 1024 * 1024` y `:55` la función |
| ARCHITECTURE L43: `enrutamiento.ts` elige molde por score | ✅ | `apps/tamiz/src/lib/documento/molde/enrutamiento.ts` existe (lógica → F2/F4) |
| ARCHITECTURE L45: `bridge/real-core-bridge.ts` (E14Bridge, host) | ✅ | existe |
| ARCHITECTURE L78: "`packages/*` nunca importa `apps/*`" | ✅ | `grep -rn "from '...apps/" packages --include="*.ts"` → vacío |
| ARCHITECTURE L73: "Ya no hay `MOLDE-SPEC.md` ni `TEMPLATES.md`" | ✅ | no existen en la raíz |

### C6. Enlaces internos

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| Todos los enlaces relativos de `docs/INDICE.md` existen | ✅ | extracción `grep -oE "\]\(...\)"` + `ls` de cada ruta → 0 FALTA |
| Enlaces del README (docs/INDICE.md, AGENTS.md, ARCHITECTURE.md, SECURITY.md, MOLDE-UNIVERSAL.md, CAMBIOS.md, historial/README.md, auditoria/03-informe-final.md, apps/tamiz/README.md, DLA-INTEGRACION.md, sidecar) | ✅ | `ls` de cada uno → todos existen |
| README L14-18: hub y apps publicadas en GitHub Pages | ✅ | WebFetch a `https://jg-stevan.github.io/molde-suite/` en esta sesión: landing con enlaces `studio/` y `tamiz/` |
| INDICE L39: CAMBIOS.md "13 entradas, 2026-11-21 → 29" | ❌ caducado | la entrada más nueva de CAMBIOS.md está numerada **56** (y AGENTS L201-202 cita la "fila #55" del 2026-12-04): el índice quedó congelado en la fecha de su redacción |

### C7. Workflows declarados vs `.github/workflows/`

| Afirmación | Veredicto | Evidencia |
|---|---|---|
| README L20: `deploy-pages.yml` compila las dos apps y publica en push a `main` | ✅ existencia | archivo presente (revisión línea a línea → F6) |
| AGENTS L196-204: "EL GATE ES LA UNIÓN de todos los comandos de esta lista" — incluye `bun run test`/`bun test` de tamiz y studio | ❌ | `quality.yml` (leído completo, 69 líneas): corre typecheck+lint de ambas apps, `bun test` SOLO de scanner-core y layout-core, y typecheck de scanner-core. **No corre los tests de las apps** (el propio AGENTS los cuantifica: "365 tests de las dos apps") |
| AGENTS L196: "Hasta 2026-11-29 CI NO corría `bun test`" | ✅ coherente | quality.yml:57-64 efectivamente corre hoy los tests de los 2 paquetes |
| README L88 / AGENTS L394: "la guarda corre en CI y rompe el build" | ✅ | `quality.yml:30-31`: `node scripts/verificar-dato-personal.mjs` como primer paso |
| Anexo A: workflows `deploy-pages.yml` y `quality.yml` | ✅ | los 2 existen, sin otros |

### C8. Claims de privacidad/offline (marcados aquí; verificación profunda en F4/F6)

| Afirmación | Doc | Se verifica en |
|---|---|---|
| "Tamiz funciona íntegramente sin red… sin subir documentos" | README L5 | F4 (inventario de red 100 %) |
| Offline-first como requisito; sincronización futura aditiva | README L5, AGENTS L17-23, L320-328 | F4/F6 |
| `sw.js`: "JAMÁS se cachean fotos", no-GET y `/api/` sin cache, fallback offline.html | Anexo A | F4 |
| Puente: hub `null` por defecto, "SIN HUB CONFIGURADO — ENVÍO LOCAL ÚNICAMENTE" | Anexo A | F4 |
| DLA: modelo ausente `public/models/pp_doclayout_plus_l.onnx`, degradación y kill-switch | Anexo A | F3 (verificado ya: `ls apps/tamiz/public/models/` → no existe) |
| Guarda V6: límites medidos (solo archivos rastreados; `uploads/` y `prisma/db/*.db` ignorados) | AGENTS L417-426 | F6 |
| Studio guarda runtime Tesseract versionado (excepción única) | AGENTS L341-349 | ⚠️ verificado: `public/tesseract/` existe con **3** cores wasm + worker + spa.traineddata.gz, `du` = 13M (AGENTS dice "los 2 `tesseract-core*.wasm.js`" y "9,6 MB") |
| `.gitignore` deja `public/vendor/tesseract/` y `public/models/tess/` de Tamiz | AGENTS L347-349 | ✅ grep .gitignore (ambas rutas + `uploads/`, `prisma/db`, `detection-worker.js`, `scripts/resultados`) |
| "Regenerables fuera del índice… Fuente de verdad: `packages/scanner-core/assets/` y el md5 de `assets.lock.json`" | AGENTS L307-310 | ⚠️ parcial: el asset `detection-worker.js` sí tiene fuente (`packages/scanner-core/assets/scanner/detection-worker.js`), PERO `assets.lock.json` NO está en scanner-core — el lock real es `apps/tamiz/scripts/assets.lock.json`; y `apps/tamiz/public/guia/molde-universal-chat.md` está versionado (1 archivo en `git ls-files`) sin fuente en `assets/` |

### C9. Auditorías internas previas (`docs/auditoria/`) — qué prometieron

| Doc | Promete/declara | Estado |
|---|---|---|
| `docs/auditoria/03-informe-final.md` (2026-11-20) | "La auditoría que originó las Fases 1-2" (INDICE L70) | Registro histórico; sus límites del núcleo mínimo se citan en README L90 — lectura y contraste de claims → F2 (límites del motor) |
| `docs/auditoria/2026-12-02-informe-tamiz-a56.md` | "Diagnóstico abierto (solo reportar): 11 errores" (INDICE L42) | Sus 11 errores son insumo directo para F4 (verificar si siguen abiertos en el código actual) |
| AGENTS L137-144 (derogación anillo de evidencia) | `diagnostico/almacen-evidencia.ts` derogado | Verificar en F4 que el módulo ya no existe/persiste nada |
| AGENTS L365-382 (fuga GitHub refs/pull) | "La fuga sigue sin cerrar… PNG sirviéndose por API desde SHA viejos" | Externo a este clon; NO VERIFICADO aquí (requiere API de GitHub; el dueño lo dejó abierto a propósito) |

## Hallazgos F1

### [F1-001] El diagrama de estructura del README lista `moldes-finales/` y ARCHITECTURE la describe como existente "HOY VACÍAS": ni una ni su espejo existen
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** README.md:51; ARCHITECTURE.md:70-73
- **Evidencia:** README L51 `├── moldes-finales/     ← moldes exportados`; ARCHITECTURE L70-71 "`moldes-finales/` (espejo en `apps/tamiz/public/moldes/`) — HOY VACÍAS".
- **Reproducción:** `ls moldes-finales` → `No such file or directory`; `ls apps/tamiz/public/moldes` → `No such file or directory`. (El propio README L84-89 narra el retiro: el diagrama y ARCHITECTURE quedaron sin actualizar.)
- **Impacto:** quien llegue al repo buscando los moldes de referencia (o el "espejo") pierde tiempo; contradice la regla del propio repo de que el disco manda.
- **Recomendación:** eliminar la línea del diagrama y reescribir la frase de ARCHITECTURE a "retiradas, no existen en el repo".
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-002] Tres versiones distintas del motor universal en la documentación; el código dice 3.6.0
- **Severidad:** Medio
- **Área:** docs
- **Ubicación:** ARCHITECTURE.md:62; docs/MOLDE-UNIVERSAL.md:1; packages/scanner-core/molde/universal-types.ts:748
- **Evidencia:** ARCHITECTURE L62 "`version` del motor: `MOLDE_UNIVERSAL_VERSION = '3.2.0'`"; MOLDE-UNIVERSAL.md L1 "# Molde universal v3.4.0 — …"; código: `export const MOLDE_UNIVERSAL_VERSION = '3.6.0';`. AGENTS.md L518 sí dice v3.6.0.
- **Reproducción:** `grep -rn "MOLDE_UNIVERSAL_VERSION\s*=" packages/scanner-core --include="*.ts" | grep -v test` → única definición en universal-types.ts:748 con '3.6.0'.
- **Impacto:** un autor de moldes (o un agente) que lea ARCHITECTURE o MOLDE-UNIVERSAL creerá trabajar contra un esquema viejo; el "cambio aditivo" documentado se pierde.
- **Recomendación:** fijar UNA fuente de verdad (la constante) y hacer que los docs la citen; actualizar ARCHITECTURE y el título de MOLDE-UNIVERSAL.
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-003] AGENTS.md declara que el gate de CI es "la unión de todos los comandos", pero `quality.yml` no corre los tests de las apps
- **Severidad:** Medio
- **Área:** docs · calidad
- **Ubicación:** AGENTS.md:194-204; .github/workflows/quality.yml:45-69
- **Evidencia:** AGENTS L200-202 "EL GATE ES LA UNIÓN de todos los comandos de esta lista, no un atajo… Medido 2026-12-04 (fila #55 de docs/CAMBIOS.md): correr solo `bun test packages/scanner-core scripts/…` deja fuera 365 tests de las dos apps". quality.yml (leído completo): steps = privacidad, install, prisma generate, typecheck studio, typecheck tamiz, lint studio, lint tamiz, `bun test` scanner-core, `bun test` layout-core, typecheck scanner-core. No hay `bun run test` de tamiz ni `bun test` de studio.
- **Reproducción:** lectura directa de `.github/workflows/quality.yml` (69 líneas, citadas arriba).
- **Impacto:** exactamente la fuga que AGENTS describe haber sufrido ("un fallo que vivió un día entero en verde") sigue estructuralmente abierta para los tests de las apps: CI puede estar verde con veredictos rotos en tamiz/studio.
- **Recomendación:** añadir los pasos `cd apps/tamiz && bun run test` y `cd apps/molde-studio && bun test` al workflow (o corregir AGENTS.md para decir qué corre el gate realmente).
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-004] Cita de código obsoleta en AGENTS.md: `rotarFoto` en `store/index.ts:592` (hoy :764)
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** AGENTS.md:121-122
- **Evidencia:** AGENTS L121 "(`rotarFoto`, `apps/tamiz/src/lib/documento/store/index.ts:592` — hoy hornea la rotación…)". `grep -n rotarFoto apps/tamiz/src/lib/documento/store/index.ts` → `174: | 'rotarFoto'` y `764: rotarFoto: async () => {`.
- **Reproducción:** grep de arriba (R10: la ruta existe, la línea no).
- **Impacto:** menor; pero es el ejemplo tipo de que las citas de línea de AGENTS.md caducan — el claim de COMPORTAMIENTO (rotación sin re-evaluar) se verifica en F4.
- **Recomendación:** citar símbolo (`store/index.ts rotarFoto`) y no línea numérica.
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-005] AGENTS.md subestima el runtime Tesseract versionado de Studio: dice 2 núcleos y 9,6 MB; hay 3 núcleos y 13 MB
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** AGENTS.md:341-343
- **Evidencia:** AGENTS L342 "(`apps/molde-studio/public/tesseract/`, 9,6 MB: los 2 `tesseract-core*.wasm.js` y `lang-data/spa.traineddata.gz`)". Realidad: `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-relaxedsimd-lstm.wasm.js` (3), + `worker.min.js` + `lang-data/spa.traineddata.gz`; `du -sh` = 13M.
- **Reproducción:** `find apps/molde-studio/public/tesseract -type f` y `du -sh apps/molde-studio/public/tesseract`.
- **Impacto:** quien audite "pesos versionados" con la cifra del doc encontrará 13 MB y 3 cores; el "hallazgo P1" que justifica la excepción se cuenta sobre un inventario distinto.
- **Recomendación:** actualizar el inventario del doc (3 cores: lstm, simd-lstm, relaxedsimd-lstm).
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-006] `docs/INDICE.md` describe CAMBIOS.md con "13 entradas (2026-11-21 → 29)"; el log llegó a la entrada 56
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** docs/INDICE.md:39
- **Evidencia:** INDICE L39 "| [CAMBIOS.md](CAMBIOS.md) | 2026-11-21 → 29 | **Log de entregas** (13 entradas, log-append, la más nueva arriba). |". Realidad: la entrada más nueva está numerada 56 y AGENTS L201 cita la "fila #55 de docs/CAMBIOS.md" fechada 2026-12-04.
- **Reproducción:** `head` de CAMBIOS.md → fila `| 56 |` arriba; AGENTS L201-202.
- **Impacto:** el índice subestima 3 semanas de log; un lector puede dar por cerrada la historia del repo en 2026-11-29.
- **Recomendación:** quitar el número de entradas del índice (o hacerlo relativo: "la más nueva arriba").
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-007] La "fuente de verdad" del asset lock citada por AGENTS.md no existe: el lock real vive en `apps/tamiz/scripts/`
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** AGENTS.md:307-310
- **Evidencia:** AGENTS L309-310 "Fuente de verdad: `packages/scanner-core/assets/` y el md5 de `assets.lock.json`". Realidad: `ls packages/scanner-core/assets/assets.lock.json` → no existe; el manifiesto con URL+SHA-256 es `apps/tamiz/scripts/assets.lock.json` (consumido por `apps/tamiz/scripts/preparar-assets.mjs:16`). La fuente del worker sí existe (`packages/scanner-core/assets/scanner/detection-worker.js`).
- **Reproducción:** `ls` + `grep -n MANIFIESTO apps/tamiz/scripts/preparar-assets.mjs`.
- **Impacto:** un agente que siga AGENTS.md buscará el lock en la ruta equivocada; los hashes que "fijan" los vendor están en el lock de tamiz.
- **Recomendación:** corregir la ruta en AGENTS.md.
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-008] `apps/tamiz/public/guia/molde-universal-chat.md` está versionado, contradiciendo la doctrina "regenerables fuera del índice"
- **Severidad:** Bajo
- **Área:** docs · calidad
- **Ubicación:** AGENTS.md:307-310 vs `git ls-files apps/tamiz/public/guia`
- **Evidencia:** AGENTS L307-308 "Regenerables fuera del índice, no del disco: `docs/benchmark-v3/salidas/**`, la copia de `apps/tamiz/public/guia/` y `apps/tamiz/public/scanner/detection-worker.js` los materializa `bun run preparar`". Realidad: `git ls-files apps/tamiz/public/guia` → `apps/tamiz/public/guia/molde-universal-chat.md` (1 archivo versionado); no existe fuente de ese .md bajo `packages/scanner-core/assets/` (`find` → solo `scanner/detection-worker.js`).
- **Reproducción:** comandos de arriba.
- **Impacto:** la copia versionada puede divergir de la regenerada (o no regenerarse nunca); la doctrina "el disco materializa, el repo no versiona" tiene una excepción no declarada.
- **Recomendación:** o quitarlo del índice y darle fuente en `assets/`, o declararlo como contenido versionado a propósito.
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-009] README/ARCHITECTURE/AGENTS solo nombran 3 de los 6 estados de `ActaStatus`
- **Severidad:** Medio
- **Área:** docs
- **Ubicación:** README.md:12; ARCHITECTURE.md:51; AGENTS.md:14; packages/scanner-core/dominio/types.ts:10-16
- **Evidencia:** código: `export type ActaStatus = "OPTIMA" | "ADVERTENCIA" | "RECHAZADA" | "EN_REVISION_HUMANA" | "ENVIADA" | "DUPLICADA";` (6). Los tres docs de contrato solo presentan "ÓPTIMA / ADVERTENCIA / RECHAZADA".
- **Reproducción:** `sed -n '10,17p' packages/scanner-core/dominio/types.ts`.
- **Impacto:** los otros 3 estados (revisión humana, enviada, duplicada) son parte del ciclo de vida real y no se describen en ningún doc de contrato; un lector no sabe que existen ni quién los produce.
- **Recomendación:** añadir los 6 estados con su dueño (productor/consumidor) en ARCHITECTURE (el rastreo de productores/consumidores lo hace F2).
- **Confianza:** Alta · **Estado:** Confirmado

### [F1-010] Dos versiones de OpenCV en el repo: el vendor versionado (4.5.5) y el lock (4.12.0)
- **Severidad:** Medio
- **Área:** seguridad · cadena de suministro
- **Ubicación:** apps/tamiz/scripts/assets.lock.json:15-18; packages/scanner-core/assets/scanner/detection-worker.js:1513; apps/tamiz/public/vendor/opencv-4.5.5.js
- **Evidencia:** `assets.lock.json` fija `destino: public/vendor/opencv-4.12.0-core.js` con URL unpkg y SHA-256; el worker de detección versionado declara `var OPENCV_VENDOR_FILENAME = "opencv-4.5.5.js";`; y `apps/tamiz/public/vendor/opencv-4.5.5.js` existe en el clon (versionado — solo `vendor/tesseract` está ignorado).
- **Reproducción:** `head -18 apps/tamiz/scripts/assets.lock.json`; `grep -n OPENCV_VENDOR_FILENAME packages/scanner-core/assets/scanner/detection-worker.js`; `ls apps/tamiz/public/vendor/`.
- **Impacto:** potencial: qué binario OpenCV termina cargándose en runtime (¿el viejo 4.5.5 del worker?, ¿el 4.12.0 de preparar?), con qué CVEs conocidas según la versión — el Anexo A del plan describe solo el 4.5.5 (caducado). El veredicto final (incl. CVE y si el download 4.12.0 es materializado pero nunca usado = peso muerto) se cierra en F6 con F4 (quién importa qué).
- **Recomendación:** (provisional) unificar a una sola versión servida y cargada, y citarla en los docs.
- **Confianza:** Media (rutas y constantes verificadas; el flujo de carga completo se traza en F4/F6) · **Estado:** Provisional → handoff F4/F6

## Validación de plantilla §3.5 (3 hallazgos de prueba)

Se usaron F1-001, F1-003 y F1-009 para validar la plantilla §5 antes de generarla: los tres tienen los 9 campos completos, severidad asignada con la tabla del plan, evidencia `ruta:linea` + cita literal, y comando de reproducción con salida real. La plantilla llega probada a F2–F5.

## Handoff — claims pendientes para fases posteriores

| Claim | Doc donde vive | Fase que la verifica |
|---|---|---|
| Offline integral de Tamiz (fetch/WebSocket/sendBeacon) | README L5, AGENTS L17-23 | **F4** |
| `sw.js`: exclusión `/api/` y no-GET; fotos jamás cacheadas; offline.html; versiones de cache | Anexo A / sw.js | **F4** |
| Persistencia local: qué vive en IndexedDB/localStorage; derecho al olvido | AGENTS L20-23, L329-338 | **F4** |
| Puente: hub null por defecto | Anexo A | **F4** |
| Los 6 estados en la UI (ReviewView/ActasView/TopBar) | F1-009 | **F4** |
| `rotarFoto` hornea rotación sin re-evaluar (regla 5 del criterio) | AGENTS L117-125 | **F4** |
| Derogación de `diagnostico/almacen-evidencia.ts` (nada debe persistir lecturas) | AGENTS L137-144 | **F4** |
| Umbrales duplicados vs `UMBRAL_ADMISIBLE_SCORE=8.5` | ARCHITECTURE/plan | **F4** (politica/) |
| Contrato: guardas del sobre, checksum, fixtures golden, `esMoldeUniversal` | ARCHITECTURE §2-3 | **F2** |
| Motor v3.6.0: flujo de veredictos, `statusDeScore`, OCR vacío/parcial | F1-002 | **F2** |
| 4 implementaciones de IoU y sus contratos | AGENTS L257-266 | **F2/F3** |
| layout-core NMS/división; kla-onnx worker; degradación sin modelo ONNX | README L47-48 | **F3** |
| Studio: 6 rutas API, uploads, CSRF/Origin, Prisma | AGENTS L329-333 | **F5** |
| Biblioteca servida de Prisma+SQLite (`prisma/db/custom.db`), arranca vacía | AGENTS L427-432 | **F5** |
| `esMoldeUniversal` no apareció como export en contract/ (posible renombre) | ARCHITECTURE L39 | **F2** |
| OpenCV dual 4.5.5/4.12.0 y vendor origins con/sin hash | F1-010, lock | **F6** (con F4) |
| SECURITY.md claims; secretos; workflows línea a línea; sidecar Python; `herramientas/` | SECURITY.md | **F6** |
| Guarda V6: qué detecta y cómo se evade (AGENTS ya documenta límites) | AGENTS L394-426 | **F6** |
| lessons P1…P14 (INDEX.md tiene P1 y P14; conteo real → F7; carpetas: acta_e14=7, app_tamiz=7, comprobante_entrega=1, recibo_pago=16 archivos) | README L49 | **F7** |
| `pdfjs-dist` doble versión en bun.lock | F0 §5 | **F5/F7** |
| Tests de las apps fuera del CI (365 tests) | F1-003 | **F7** (cobertura) |
| "36 moldes" y "223 dumps" retirados | README L84, INDICE L10 | NO VERIFICADO (clon shallow; claims históricas) |
| Fuga PNG en `refs/pull/*` de GitHub | AGENTS L373-382 | NO VERIFICADO (externo; decisión del dueño) |

## Lo que NO se hizo

- No se leyó línea a línea `deploy-pages.yml` (F6 lo hace). `quality.yml` sí se leyó completo (necesario para F1-003).
- No se verificaron los comandos `bun run test` de las apps (F4/F5).
- No se contrastó el detalle del comportamiento del sobre/checksum ni del motor (F2).
- No se ejecutó `bun run preparar` ni se descargó ningún vendor/modelo (auditoría read-only; F4/F6 analizan estático).
- No se verificó el estado histórico de git (clon `--depth 1`: los claims de retiro "36 moldes", "223 dumps" y la fuga en `refs/pull/*` quedan como claims históricas no verificables aquí).

## Checklist DoD (F1)

- [x] ≥ 8 categorías de la matriz con todas sus filas con evidencia. — C1..C9 (9 categorías).
- [x] Cada ❌/⚠️ tiene hallazgo con ID. — F1-001…F1-010.
- [x] Handoff escrito: qué claim se verificará en qué fase posterior. — tabla arriba.
- [x] 3 hallazgos usados para validar la plantilla §5 (§3.5). — F1-001/003/009.
- [x] Ritual de cierre completo. — ESTADO.md + commit `auditoria: fase F1 COMPLETA`.

**Conteo de hallazgos:** Crítico 0 · Alto 0 · Medio 4 (F1-002, F1-003, F1-009, F1-010 provisional) · Bajo 6 · Info 0 → **10 hallazgos**.
