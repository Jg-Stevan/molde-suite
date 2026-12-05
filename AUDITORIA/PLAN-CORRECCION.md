# PLAN DE CORRECCIÓN — Hallazgos de la auditoría Molde Suite

| Campo | Valor |
|---|---|
| **Fecha** | 2026-12-05 |
| **Base** | `AUDITORIA/INFORME-FINAL.md` (77 hallazgos: 0 Crítico · 2 Alto · 26 Medio · 41 Bajo · 8 Info) sobre HEAD `a1d8c32` |
| **Alcance** | Corregir los hallazgos confirmados en olas priorizadas, con verificación por corrección (repro + test) y CI en verde |
| **Regla de oro** | El código es la única verdad. Cada corrección parte del hallazgo con su cita `ruta:linea`; si el disco ya cambió, se re-verifica antes de tocar |
| **Ramas** | La rama `auditoria` queda como registro histórico (solo-lectura, como el plan original). Cada ola trabaja en `fix/ola-0`, `fix/ola-1`… desde `main`, con PR a `main` |

## 0. Metodología por corrección (obligatoria)

1. **Repro primero.** Para los hallazgos con repro ya ejecutado en la auditoría (`AUDITORIA/repros/f*-*.ts|*.mjs`), copiar el repro a un test permanente (p. ej. `packages/scanner-core/molde/veredicto-score-regla2.test.ts`) y confirmar que FALLA contra el código actual: ese es el rojo que el fix debe poner en verde.
2. **Fix mínimo** en el archivo citado por el hallazgo. Un hallazgo = un commit con el ID en el mensaje (`fix(F2-004): aplicar BANDERAS_NO_LECTURA al score`).
3. **Verificación doble:** (a) el repro/test permanente pasa; (b) `bun run typecheck && bun run lint` de la app/paquete afectado + `bun test` completo en verde (línea base F0: scanner-core 388, layout-core 20, tests/ raíz 525, tamiz 317, studio 125).
4. **La guarda de privacidad debe seguir en verde** (`node scripts/verificar-dato-personal.mjs`) después de cada ola.
5. **Nada de "mejoritas" fuera de alcance** en el mismo commit (evita mezclar fixes con refactors).

## 1. Ola 0 — Victorias rápidas (< 1 h cada una; docs + CI, sin tocar motor)

Objetivo: dejar la documentación sincronizada con el disco y endurecer CI. Rama `fix/ola-0`. Un PR por grupo temático (docs / CI).

| ID | Sev | Acción concreta | Verificación | Esf. |
|---|---|---|---|---|
| F1-002 | M | Actualizar ARCHITECTURE.md:62 (`'3.2.0'` → citar la constante `universal-types.ts:748`) y el título de docs/MOLDE-UNIVERSAL.md:1 (v3.4.0 → v3.6.0). Regla: los docs ya no llevan versión literal, citan la constante | `grep -rn "3\.2\.0\|v3\.4\.0" *.md docs/*.md` = 0 resultados | 15 min |
| F1-001 | B | Borrar la línea `moldes-finales/` del diagrama de README.md:51 y reescribir ARCHITECTURE.md:70-73 a "retiradas, no existen" | `ls moldes-finales apps/tamiz/public/moldes` sigue vacío y los docs ya no las prometen | 10 min |
| F1-006 | B | Quitar "13 entradas" de docs/INDICE.md:39 (dejar "la más nueva arriba") | revisión visual + link check del INDICE | 5 min |
| F1-007 | B | Corregir AGENTS.md:309-310: la fuente del lock es `apps/tamiz/scripts/assets.lock.json` (no `packages/scanner-core/assets/`) | grep de la ruta vieja = 0 | 10 min |
| F1-008 | B | Decidir `apps/tamiz/public/guia/molde-universal-chat.md`: o quitarlo del índice y darle fuente en `packages/scanner-core/assets/`, o declararlo versionado a propósito en AGENTS.md:307-310 | `git ls-files apps/tamiz/public/guia` coherente con la decisión documentada | 20 min |
| F1-003 | M | Añadir a `.github/workflows/quality.yml` (después del step :64) los pasos `cd apps/tamiz && bun run test` y `cd apps/molde-studio && bun test` — así el gate SI es "la unión de todos los comandos" que AGENTS.md:200-202 declara | CI en verde en el PR; el propio workflow muestra los 2 pasos nuevos | 20 min |
| F6-002 | M | Pinar actions por SHA (`actions/checkout@v7` → SHA del tag v7; `oven-sh/setup-bun@v2` ídem) en quality.yml y deploy-pages.yml + `timeout-minutes: 20` en el job. `bun-version: latest` → versión fija (1.3.14) | lectura del workflow: SHAs + timeout presentes | 30 min |
| F6-001 | M | Añadir la guarda al entorno local: `predev`/`prebuild` de ambas apps corren `node ../../scripts/verificar-dato-personal.mjs` antes de preparar assets (o, si se decide que CI basta, corregir el claim de README.md:88/AGENTS.md:394) | un build local dispara la guarda (se prueba rompiéndola en un temp y viendo que corta) | 30 min |
| F5-003 | M | Corregir apps/molde-studio/README.md: quitar la mención de "autenticación" y de `z-ai-web-dev-sdk` (no existen en el proyecto) | grep `z-ai` en apps/molde-studio = 0 | 10 min |
| F7-007 | M | README.md:49 "P1…P14" → "P1…P19" (conteo real: `grep -c "^## P" lessons/INDEX.md` = 19) | grep | 5 min |
| F4-005 | B | Comentarios de `RECORTE_TIMEOUT_MS`: 15 s → 30 s (el código usa 30_000) | grep "Timeout 15" = 0 | 5 min |
| F3-014 | B | Comentario de `_headers`: "immutable" → "max-age=86400" (el valor real) | grep | 5 min |
| F1-004/F1-005 | B | AGENTS.md:121 cita por símbolo (`store/index.ts rotarFoto`, hoy :764) y actualizar el inventario Tesseract (3 cores, 13 MB) | grep de líneas numéricas caducadas en AGENTS = 0 | 15 min |
| F2-009 | I | Contrato.test.ts:26: comentario "隐私" → español | grep | 5 min |

**DoD Ola 0:** CI (quality.yml con los tests nuevos de apps) en verde; ningún doc cita una versión de motor literal; `git grep` de las rutas/values corregidos = 0.

## 2. Ola 1 — Seguridad y privacidad (prioridad máxima, ~2-3 días)

Objetivo: cerrar los 2 Altos y los Medios de superficie local/supply-chain. Rama `fix/ola-1`. Los fixes de rutas API van juntos con sus tests (F7-006 parcial).

| ID | Sev | Acción concreta | Verificación | Esf. |
|---|---|---|---|---|
| **F5-001** | **A** | En cada route.ts de escritura (`moldes`, `moldes/[id]`, `pruebas`, `pruebas/[id]` y `upload`): validar `Origin`/`Host` contra `localhost:3000` (rechazar si difiere) y activar el token opcional por defecto (si el repo ya tiene un mecanismo de token apagado por defecto, encenderlo para rutas de escritura). Alternativa estructural: `middleware.ts` que aplique el chequeo a `/api/*` en métodos no-GET. Con esto se cierra CSRF + DNS rebinding | Test nuevo por ruta: POST con `Origin: https://evil.example` → 403; POST con Origin correcto → 200. `grep -rn "origin" apps/molde-studio/src/app/api` deja de ser 0 | 2-3 h |
| **F5-002** | M | `package.json` studio: `dev: next dev -p 3000 -H 127.0.0.1` y en `start` (standalone) fijar `HOSTNAME=127.0.0.1`; documentar en README cómo exponer en LAN SOLO si se quiere, con token activado | `grep '"dev"' package.json`; arranque local: `ss -ltnp | grep 3000` muestra 127.0.0.1 | 30 min |
| F5-006 | B | GET de upload: `X-Content-Type-Options: nosniff` + `Content-Disposition: attachment` + `Cache-Control: private, no-store` para contenido de usuario | test de ruta GET con headers assertion | 30 min |
| F5-007 | B | Rate-limit: usar IP del socket (no `x-forwarded-for` sin validar) o quitar la cabecera del cálculo | test con XFF falsificado → límite igual se aplica | 20 min |
| F5-008 | B | Handlers de error: log interno del `.message`, respuesta genérica al cliente (sin filtrar rutas) | grep `error.message` en respuestas = 0; tests de 500 | 30 min |
| F5-005 | M | En moldes/pruebas: validar `imagenRef`/`fuenteUrl`/`fuenteUrls`/`resultados` (formato y tamaño máximo; reusar el patrón de `MAX_BYTES` de tamiz) y decidir si `paginasRef` se valida con `erroresContrato` o se rechaza duro | test: POST con `imagenRef` de 50 MB y con URL externa → 400 | 1-2 h |
| F2-001 | M | Conectar la guarda al consumidor real: en `apps/tamiz/src/lib/documento/molde/importar.ts:55`, llamar `erroresContrato()` (scanner-core `contrato.ts:44`) tras el parse y rechazar si devuelve errores; decidir política para `version` no-semver (rechazar o normalizar) | Re-adaptar el repro `AUDITORIA/repros/f2-repro-contrato-guarda.ts` como test: moldes con `campos: []` y version rara → rechazo con mensaje claro | 1-2 h |
| F2-002 | B | `sobre.ts`: incluir `version`, `nombre` y `tipo` en el checksum (o validarlos explícitamente contra `CLAVES_TOP_LEVEL`); verificar retrocompatibilidad con los fixtures golden de `__fixtures__/` antes de tocar | `bun test src/contract/` en verde tras regenerar fixtures (con commit separado de fixtures si cambian) | 1 h |
| F3-001 | M | `dla-onnx/src/worker.ts`: verificar SHA-256 del modelo descargado antes de cachear (reusar `verificarContratoModelo` de `modelos.ts`, que hoy no tiene llamadores) | test unitario con hash correcto/incorrecto sobre un buffer sintético | 1-2 h |
| F4-001 | M | Añadir ruta de borrado local en Tamiz: acción de store "borrar acta" que elimine registro + blobs de fotos de IndexedDB (y UI de confirmación). Criterio: sin `deleteDatabase` global, borrado por clave con `objectStore.delete()` | test de store: crear acta con foto → borrar → leer = undefined; `grep deleteDatabase` ya no es el criterio, el test sí | 2-3 h |
| F4-002 | M | Decidir el slot `en-revision`: o implementar el lector (`leerActaEnRevision`) y su flujo de revisión humana, o dejar de escribir MB de fotos en cada edición (guardar solo el veredicto). Hoy es escritura ciega sin lector | test: tras N ediciones, el tamaño persistido no crece (o el lector lo consume) | 1-2 h |
| F6-003 | M | `services/sidecar-dla/requirements.txt`: fijar versiones exactas (+ `requirements.lock` si se usa pip-tools) y anotar qué hace cada dependencia | `pip install -r requirements.txt` en venv limpia reproduce | 30 min |
| F6-004 | B | `deploy-pages.yml`: lista explícita de exclusiones del artefacto `out/` (hoy `rm -rf src/app/api` es positivo: hacerlo declarativo) | lectura del workflow | 15 min |
| F6-006 | I | Documentar en AGENTS.md los 4 límites de la guarda ya reproducidos (untracked, extensión fuera de `TEXTO`, datos nuevos, gitignoreadas) — ya está parcialmente admitido; añadir el "quién revisa qué" en revisión de PRs | revisión del doc | 20 min |

**DoD Ola 1:** los 14 hallazgos de la tabla con test propio en verde; repros `f2-repro-contrato-guarda.ts` y `f5-upload-saneo.mjs` adaptados a tests permanentes; CI verde con tests de apps incluidos (Ola 0); privacidad V6 verde.

## 3. Ola 2 — Motor y veredictos (precisión del núcleo, ~3-4 días)

Objetivo: que el score no sobrevalore lecturas débiles y que el pipeline no muera por entrada degenerada. Rama `fix/ola-2`. Los repros de scanner-core ya existen; convertirse en tests.

| ID | Sev | Acción concreta | Verificación | Esf. |
|---|---|---|---|---|
| **F3-002** | **A** | Cerrar el contrato de decodificación: o (a) el export del modelo produce logits indexados y `modelos.ts:33-35` cambia `clasePorNombre: true` → `false` con el mapeo documentado de `worker.ts:27-37`, o (b) se mantiene por nombre y el worker decodifica nombres. Decidir con el modelo real en mano (el modelo NO está en el repo: este fix requiere bajr `pp_doclayout_plus_l.onnx` y validar contra el sidecar). Mientras tanto: dejar el kill-switch OFF y marcar la decisión en un ADR | Repro con modelo real: 10 páginas sintéticas → clases reportadas = clases esperadas; test golden guardado. Sin modelo: ADR + test del mapeo estático | 0.5-1 d |
| F2-004 | M | Aplicar la regla 2 del paquete al puntuar: en `universal-engine.ts`, `ok_count`/`score`/`pct_lectura` NO cuentan `ok` con `conf_baja`/`sin_confianza_ocr` como lectura verificada (separar `ok_count` de `ok_verificado_count`, aditivo, no rompe el contrato de estado) | Test desde `f2-repro-dictamen-conf-null.ts` + test nuevo de score: molde con campo ok+conf_baja → score no sube como verificado. Tamiz usa el nuevo campo solo donde corresponda (re-verificar ReviewView) | 3-4 h |
| F2-005 | M | `core/image-processor.ts` (~:977, ruta real): envolver `resolverHomografia`/`warpPerspectiva` con catch para quads finito-degenerados → veredicto honesto (RECHAZADA/ADVERTENCIA con bandera) en lugar de excepción sin manejo | Test desde `f2-repro-homografia-degenerada.ts`: quad 4-colineal → resultado controlado, no throw | 1-2 h |
| F2-003 | B | `dominio/types.ts` `statusDeScore`: o implementar la rama RECHAZADA que la docstring promete (con el umbral definido y testado) o corregir la docstring al contrato real de 2 ramas; alinear con el `UMBRAL_RECHAZO_SCORE=6.5` propio de Tamiz (escala distinta, documentar ambas) | Test desde `f2-repro-status-de-score.ts` | 1 h |
| F3-003 | M | `layout-core` `dividir`: un contenedor que sobrevive a ≥2 cortes no debe producir doble conteo — eliminar el contenedor padre cuando sus partes lo cubren (o marcarlo `derivado`) | Test desde `f3-repro-1-dividir-contenedor-superviviente.ts` | 2-3 h |
| F3-008 | M | Casillas: clase desconocida NO debe poner `marcada=true`; decisión honesta: dejar sin marcar con bandera `clase_desconocida` (y el dictamen la trata como no leída, no como ok con conf≥0.7) | test unitario del mapper de casillas | 1-2 h |
| F3-004 | M | Toggle DLA: o implementar la escritura de `dlaOnnx` desde el Panel DEV (hoy NADIE escribe el flag) o corregir el comentario de flags.ts:73-74 ("Activable desde el Panel DEV" es falso) | test de UI o corrección de comentario; decisión documentada | 1 h |
| F3-005 | M | `modeloPreferido` sin consumidor + `modelo:'s'` hardcodeado: eliminar el campo muerto o cablearlo; el modelo 's' vs 'l' debe venir de config | `grep modeloPreferido` = 0 o usado; test de config | 1 h |
| F3-011 | B | `dividir`: respetar `maximo`, deduplicar cortes, descartar partes de alto cero | Test desde `f3-repro-5-dividir-cortes-borde.ts` | 1 h |
| F3-016 | B | Gate con `pagina:1` hardcodeado: plugar la página real (si el gate corre por página) o documentar por qué la página 1 basta hoy | test con acta de 2 páginas | 1-2 h |
| F4-007 | B | `HistorialRow.estado`: eliminar los 3 valores sin productor («ENVIADO», «CAPTURA_ARCHIVADA», «RESCANEO_REQUERIDO») o darles dueño | grep por valor = 0 usos huérfanos | 30 min |
| F2-006 | B | `DUPLICADA` sin productor en todo el repo: decisión explícita (ADR corto): se implementa (dedup por hash ya existe en `hash.ts`) o se retira del tipo | grep del estado: 0 muerto o productor nuevo + test | 1-2 h |
| F3-015 | B | Runtime ONNX: timeout/retry en la carga del worker y `bitmap.close()` en la rama de error | test de timeout simulado | 1 h |
| F3-009/F3-013 | B | Eliminar rama muerta `yaNorm`, `void area/void S`, `bandasDesdeRegiones` sin consumidores, `PRESETS.layout` ignorado (con knip arreglado primero, Ola 3, para no borrar algo vivo) | knip/muestreo en 0 tras el fix | 1 h |
| F3-010/F3-012 | B | Unificar NMS `>` vs `>=` (decisión documentada para empates en el umbral) y corregir el comentario de contención (AGENTS: "puede dar >1" es falso — repro lo refuta) | Test desde `f3-repro-4-nms-empates-umbral.ts` y `f3-repro-3-contencion-cota-1.ts` | 1 h |

**DoD Ola 2:** repros `f2-*` y `f3-*` convertidos en tests permanentes en verde; `bun test packages/scanner-core` y `packages/layout-core` en verde SIN bajar el total (388/20 o más, nunca menos); benchmark de la línea de veredictos (fixtures golden) sin cambios de veredicto no explicados.

## 4. Ola 3 — Calidad, cobertura y deuda (~1 semana, paralelizable)

Objetivo: cobertura real y deuda bajo control. Rama `fix/ola-3` (o ramas por área).

| ID | Sev | Acción concreta | Verificación | Esf. |
|---|---|---|---|---|
| F7-006/F3-006 | M | Tests para dla-onnx (mock de `onnxruntime-web` para el worker: protocolo postMessage + decodificación con arrays sintéticos) y para las 6 rutas API de Studio (handlers llamados directamente con Request falsa, sin server) | `bun test packages/dla-onnx` > 0 tests; studio cubre 6/6 rutas | 2-3 d |
| F2-011 | M | Reducir los 31/68 módulos sin test de scanner-core: prioridad `dominio/clasificador`, `percentiles`, `conversion/` (7), `qr/`, `workers/`. Meta realista: <10 módulos sin test en 2 semanas | mapa módulo↔test regenerado | 1-2 sem |
| F7-004 | M | Añadir `.catch`/`try` a las ~11 cadenas `.then()` sin manejo (page.tsx 5, VerificacionTab 3…) con estados de error honestos en UI | grep `.then(` sin `.catch` en archivo = 0 para los 11 | 0.5-1 d |
| F7-001/F7-002 | B | Arreglar knip (RangeError de oxc-parser con Node 24: probar Node LTS en el script o actualizar oxc) y limpiar los 24 exports muertos detectados | `bun x knip` corre sin RangeError; 0 exports muertos (o lista razonada de excepciones en knip.json) | 0.5-1 d |
| F5-009/F3-007 | I/B | Runtime Studio/DLA same-origin: o vendorizar LiteRT (34 MB, HuggingFace+jsdelivr hoy) con `sincronizar-vendor.mjs` + hash, o documentar el modelo "Studio requiere red para su OCR alternativo" (no es el contrato offline de Tamiz, pero debe estar DICHO) | origen de cada asset documentado en assets.lock o README | 1 d |
| F7-009 | M | Reproducibilidad de métricas: `medir:tintas` y `falsos-ok` con arnés commiteado (fixtures sintéticos en repo) o script de generación documentado; meta: correr desde clone limpio | `bun run falsos-ok` EXIT 0 desde clone | 1-2 d |
| F5-012 | I | `schema.prisma`: `@@index([moldeId])` donde corresponda + GC de uploads huérfanos (script cron/manual) | test de índice + script de GC | 2-3 h |
| F5-010/F5-011 | B | `ignoreBuildErrors:true` → false y arreglar lo que aparezca; `build` sin `mkdir -p`/`tee` que enmascaran fallos (fallar ruidoso) | build en verde sin flags de perdón | 0.5-1 d |
| F2-007 | B | Consolidar duplicaciones: tabla MESES única (respaldos.ts:93 hoy, y array local en universal-engine), IoU única en scanner-core reexportada, homografía del worker importada del paquete (worker suelto: dejar solo si el bundling lo exige — documentar) | grep de la segunda definición = 0; tests en verde | 1-2 d |
| F2-008 | B | `PATRON_CABECERA` matchea "ESCRUTINIO" (regla del clasificador) | test del patrón con la palabra real | 30 min |
| F2-010 | B | Política única para `conf === null` (la "regla pendiente autodeclarada" del propio código) + actualizar citas de línea internas del paquete | test del dictamen con conf null | 1 h |
| F4-003/F4-004/F4-006 | B | Corregir comentario de sw.js (fotos = Blobs en IDB), doc de rotarFoto (hoy gira foto+rects juntos: actualizar claim de AGENTS), mensaje de error del toggle del puente en la ruta de éxito | grep | 30 min |
| F4-008/F4-009/F4-010 | B/I | QR-LAN: documentar incompatibilidad con CSP `connect-src 'self'` o añadir el host de LAN a la CSP solo en ese flujo; SW: incluir `url.origin` en la decisión de cache; cerrar el comentario ONNX "chunk o CDN" | revisión de sw.js/_headers + test del flujo QR si se implementa | 1-2 h |
| F7-010 | B | `scripts/inventario.ts` no debe escribir `.agent/` por defecto (flag `--write`) | correr sin flag → 0 escrituras | 20 min |
| F7-003/F7-005 | B | 16 catch vacíos en scripts/herramientas: log del error o `process.exit(1)` | grep `catch {}` en scripts = 0 | 1-2 h |
| F6-005 | B | `herramientas/ejecutar_cp.js:7,11`: rutas absolutas → relativas/parametrizadas | correr con ruta parametrizada | 20 min |
| F3-014 | B | (si no se cerró en Ola 0) comentario `_headers` | grep | 5 min |
| F1-010 | M | CERRAR (resuelta por F6-007): solo actualizar la nota en INFORME-FINAL/01-DOC-VS-REALIDAD con el enlace a F6-007 — el shim es inofensivo y el binario real ya tiene hash | nota de cierre | 10 min |

**DoD Ola 3:** mapa módulo↔test consolidado con <10 huecos; knip corre y está limpio; `bun test` total en verde (388+20+525+317+125 o más); deuda marcada (TODO=80) con decisión por entrada (fix o `// debt-accepted: <motivo>`).

## 5. Orden de ejecución y criterios de salida globales

```
Ola 0 (docs+CI)  ──▶  Ola 1 (seguridad)  ──▶  Ola 2 (motor)  ──▶  Ola 3 (calidad)
   1 día                2-3 días               3-4 días          ~1 semana (paralelizable)
```

**DoD global del plan de corrección:**
1. Los 77 hallazgos tienen estado final en una tabla `AUDITORIA/SEGUIMIENTO-CORRECCIONES.md` (ID | Estado: corregido/aceptado/descartado con motivo | PR | test).
2. Todos los repros de `AUDITORIA/repros/` convertidos en tests permanentes o archivados con motivo.
3. CI (quality.yml con tests de las dos apps, Ola 0) en verde en `main`.
4. Línea base de tests NO baja: scanner-core ≥388, layout-core ≥20, tests/ ≥525, tamiz ≥317, studio ≥125.
5. Guarda de privacidad V6 en verde en cada PR.
6. Ninguna corrección introduce dependencias nuevas sin hash/lock (regla de la auditoría F6).

**SUPUESTOS (R7):** estimaciones de esfuerzo son para una persona con contexto del repo; las horas no incluyen revisión de PR. F3-002 requiere acceso al modelo ONNX real (no está en el repo) — mientras tanto la corrección es contractual (ADR + kill-switch OFF). F7-009 puede requerir decisión del dueño sobre qué fixtures son publicables (privacidad).

## 6. Anexo — Hallazgos con repro ya ejecutado (partida ganada)

| Hallazgo | Repro existente | Convertir en test |
|---|---|---|
| F2-001 | `AUDITORIA/repros/f2-repro-contrato-guarda.ts` | Ola 1 |
| F2-003 | `f2-repro-status-de-score.ts` | Ola 2 |
| F2-004 | `f2-repro-dictamen-conf-null.ts` | Ola 2 |
| F2-005 | `f2-repro-homografia-degenerada.ts` | Ola 2 |
| F3-003 | `f3-repro-1-dividir-contenedor-superviviente.ts` | Ola 2 |
| F3-005 | `f3-repro-2-modelo-hardcoded-s.ts` | Ola 2 |
| F3-012 | `f3-repro-3-contencion-cota-1.ts` | Ola 2 |
| F3-010 | `f3-repro-4-nms-empates-umbral.ts` | Ola 2 |
| F3-011 | `f3-repro-5-dividir-cortes-borde.ts` | Ola 2 |
| F5-001 | `f5-upload-saneo.mjs` (semántica de saneo; el Origin-check se prueba con Request falsa) | Ola 1 |
| F6-006 | `f6-guarda-evasion.log` (procedimiento reproducible) | Ola 0/1 |
