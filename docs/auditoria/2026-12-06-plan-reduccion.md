# Plan de reducción de código — molde-suite (2026-12-06)

> **Clase sugerida para `docs/NOTAS.md`:** `vigente` (plan de trabajo; cada fase se cierra con su
> fila en CAMBIOS.md). **Alcance:** `main` @ b35421b. Respetando la regla de la casa —«para
> reabrir una frontera hace falta una medición en contra, no una opinión»— este plan solo propone
> lo que trae medición propia (grep de consumidores, herramienta AST `scripts/inventario.ts`,
> censo de líneas) y **declara explícitamente lo que NO toca** por doctrina.
> Compañeros: [revision-codigo](2026-12-06-revision-codigo.md) (evidencia archivo por archivo) e
> [inventario-documentacion](2026-12-06-inventario-documentacion.md).

## ACTUALIZACIÓN 2026-12-06 — decisiones del dueño y ejecución

El dueño resolvió todas las decisiones de P2. Este plan queda **aprobado para ejecución** (P0 +
P1 + P2 según lo decidido + § agentes). Registro de decisiones:

| # | Decisión | Respuesta del dueño | Efecto en este plan |
|---|---|---|---|
| **D1** | Visor "VER LO LEÍDO" | **Borrar** `chandra-bridge.ts` + tests, `diagnostico-chat.ts` + tests. **Conservar** `ui/forense.ts` y `pdfDeActa` | P2-1 ejecutado parcialmente (conserva ~245 L de los ~700) |
| **D2** | ZoomableVisor `card`+`carousel` | **Recortar** (~90 L) + nota de licencia/upstream/diff en cabecera | P2-2 ejecutado |
| **D3** | Scripts bench-ocr campaña 2026-11-28 | **Borrar** los 5 (~999 L) | P2-3 ejecutado como borrado (no archivado) |
| **D4** | API prevista sin host | **Borrar** + nota de recuperación en CAMBIOS | P2-4 ejecutado (incluye recortar los bloques de `tests/fases-v330.test.ts` que los ejerciten) |
| **D5** | `lessons/` (30 fichas) | Revisar veracidad ficha por ficha → **resumir a 1 línea + veredicto** (no borrado masivo) | Nueva tarea de condensación |
| **D6** | `MOLDE-UNIVERSAL.md` (639 L) | **Revisar coherencia** contra `universal-types.ts` y `FORMATO-MOLDE.md` | Nueva tarea de verificación/corrección |
| **D7** | `docs/investigacion/` | **Reducir prosa de los 3 md a 1 `LEEME.md`.** JSON intactos (prohibido borrar) | Nueva tarea |
| **D8** | ADRs 0001-0004 + `docs/auditoria/` (4 informes) | **Verificar vigencia** de cada uno; tabla de veredictos | Tabla D8 más abajo |
| **D9** | `CAMBIOS.md` (3.208 L) | **Rotar** ≤2026-11-30 → `historial/` | P2-5 ejecutado como rotación |
| **Pregunta** | ¿`importar-chandra.ts` (772 L)? | **TAMBIÉN SE ELIMINA** (contra la recomendación del informe: "es entrada, no salida") | El importador Chandra de Studio desaparece con su wizard en `MoldesTab` (único consumidor). **Nota de riesgo registrada:** con D1 se cierra también la salida en Tamiz; la vía datalab JSON queda sin soporte en ambas apps. Recuperable desde el hash de este commit |

### D8 — Verificación de vigencia (ADRs e informes de auditoría)

| Documento | Veredicto | Justificación |
|---|---|---|
| `docs/adr/0001-reglas-layout-aditivas.md` | **VIGENTE** | La doctrina de reglas aditivas con orden semántico sigue siendo la base de layout-core y del molde |
| `docs/adr/0002-fase7-alineacion-visual.md` | **CERRADA** | Decisión de NO implementar ya registrada en el propio ADR |
| `docs/adr/0003-clasificador-titulos-tarjeta.md` | **CERRADA** | Decisión de NO implementar ya registrada en el propio ADR |
| `docs/adr/0004-modelo-layout-y-decodificacion-onnx.md` | **VIGENTE** | Decisión de arquitectura en vigor (worker sin dependencias, decodificación yolo/detr) |
| `docs/auditoria/03-informe-final.md` (2026-11-20) | **CERRADO/HISTÓRICO** | Auditoría externa previa al trabajo de agentes; 46 de 77 hallazgos ya aplicados (fila #57) |
| `docs/auditoria/2026-12-02-informe-tamiz-a56.md` | **VIGENTE como referencia** | Diagnóstico aún abierto; sus pendientes se retoman con las mediciones de `2026-12-05` |
| `docs/auditoria/2026-12-03-paridad-studio-tamiz.md` | **CERRADO por unificación** | Los requisitos vivos quedaron absorbidos por el motor compartido en `scanner-core` |
| `docs/auditoria/2026-12-05-ancla-local-a56.md` | **VIGENTE como referencia** | Mediciones del día con pendientes declarados del dueño |
| `docs/auditoria/2026-12-06-*` (3 de esta auditoría) | **VIGENTES** | Base de esta ejecución; el plan pasa a `vigente`, los otros 2 a `referencia` |

(Verificar nombres exactos de ficheros al editar NOTAS.md/INDICE.md; los veredictos son por contenido.)

## Resumen de números (calculado, no estimado a ojo)

| Fase | Qué es | Items | Líneas | Riesgo |
|---|---|---|---|---|
| **P0** | Borrado de lo muerto VERIFICADO (cero montajes / cero consumidores por grep) | 11 | **~1.805** | Bajo (lo cubre el gate existente) |
| **P1** | Refactor interno con gate verde (helpers, delegaciones) | 16 | **~637** | Medio-bajo (tests golden del motor son la red) |
| **P2** | Requiere decisión del dueño (API prevista, copias vendorizadas, evidencia de campaña) | 5 | ~3.419 | Decide el dueño |
| — | Además: rotación documental de CAMBIOS.md | 1 | ~2.400 de prosa | Decide el dueño |

Producción actual ~89.700 L → tras P0+P1 ≈ 87.300 L (**−2,7%**). Honestidad ante todo: el repo ya
sacó 12.656 líneas en las fases del 2026-11-30 y la purga v6; lo que queda de grasa gruesa es
muerto sin montajes y artefactos de campañas, no gemelos de lógica — la duplicación real de lógica
que queda se mide en decenas de líneas, no en miles.

---

## Fase P0 — borrar lo muerto verificado (sin cambio de comportamiento)

Cada item trae su verificación (grep en todo el repo, incluyendo tests y scripts). Orden de
ejecución recomendado: primero UI muerta, luego estado, luego exports, luego scripts.

| # | Item | L | Evidencia |
|---|---|---|---|
| 1 | `apps/tamiz/.../documento/PanelMoldes.tsx` completo | 492 | Cero montajes (grep: solo comentarios en ResumenView.tsx:13/:204); su flujo vive en `registrarMolde` (ResumenView:210-244); ningún test lo cuelga |
| 2 | `apps/tamiz/.../documento/PanelModelos.tsx` | 197 | Cero montajes |
| 3 | `apps/tamiz/.../dla/plusl.ts` | 215 | Único consumidor era PanelModelos (cadena muerta). *Alternativa conservadora: dejarlo si el preset plus-L vuelve* |
| 4 | Estado/acciones muertas del store tamiz: `importPendiente`/`setImportPendiente`, `contarMotivoNoEnvioActa`+`motivosNoEnvio`, `asignadasHoy`, `solicitudesRescaneo`, `colaOffline` (+rama «EN COLA» navegacion.ts:42-69), `paginaObjetivo`, badges `documentosSesion` | ~130 | Sin call-sites (grep); `colaOffline=0` fijo (store/envio.ts:54) vuelve inalcanzable el bloque; **corregir a la vez store/tipos.ts:125/:222 que los documenta como vivos** |
| 5 | Exports sin consumidores tamiz: checklist.ts:265-286, `SHUTTER_SCORE_VISOR`/`TECHO_SEGUNDO_INTENTO` (umbrales.ts:8/:17), `RefreshIcon`/`CheckIcon`/`MapPinIcon` (icons.tsx), `claveRevisionVisor` (hash.ts:16-19 + su test), lectura muerta de rastreo/motor.ts | ~87 | Grep sin consumidores de UI |
| 6 | `apps/tamiz/src/lib/logger.ts` → adoptar `scanner-core/dominio/logger` | ~10 | Duplicado divergente real; cierra el bypass `console.info` de jornada.ts:407 |
| 7 | `relecturaId` (ocr-client.ts:218-287) | ~70 | Grep verificado: cero referencias fuera del archivo |
| 8 | `apps/molde-studio/scripts/importar-borrador.ts` | 160 | Cancelado por la cabecera de `importar-chandra.ts:1-26`; nadie lo importa |
| 9 | Centralizar `dirUploads()` + regex `IMAGEN_UPLOAD` + quitar validación débil de `fuenteUrls` (pruebas/route.ts:118-123) | ~22 | Duplicados exactos (inventario.ts §3.1) |
| 10 | Exports muertos scanner-core (de-export + borrar): `hayProveedorOcr` (ocr-tipos:60), `COLOR_TIPO` (types:817), re-export `KERNEL_MIN` (tabla-imagen:228), `aplicarHomografia` pasa a interna | ~30 | Grep sin llamadores. *De-export, no borrado de cuerpo, para los 4 exports de API prevista — esos van en P2* |
| 11 | Scripts huérfanos: `entrega/f1-dual-harness.ts` (122), `entrega/generar-moldes-reales.py`+`-variantes.py` (218), `entrega/overlay-a56.mjs` (52) | 392 | 0 referencias; conductores ausentes del árbol; salidas a directorios inexistentes |

**Subtotal P0 ≈ 1.805 L.** Verificación de la fase: `bun test` + `bun run typecheck` + `bun run lint`
en los tres workspaces del gate + pase manual de la app (el gate NO cubre dla-onnx ni scripts — ver §agentes).

## Fase P1 — refactor interno (gate verde antes de fusionar)

| # | Refactor | L | Dónde | Red que lo sostiene |
|---|---|---|---|---|
| 1 | Helper de re-medición de firma (metricasFirma+medirFondoZona+banderas) | ~105 | engine :2336-2360 / :4260-4312 / :4441-4497 | rescate-ancla, rubrica, medicion-rect |
| 2 | `esMoldeUniversal` delega en `erroresMolde` | ~90 | universal-types :1304-1393 vs :1543-1692 | fixtures golden del contrato |
| 3 | Helper `pushBandera(r,x)` | ~35 | 26 ocurrencias en engine | veredicto-campo.test (censo) |
| 4 | Unificar `mediana` (4 copias) y `centroDe` | ~30 | engine:1650/:3738, perfil:157, rubrica:156 | tests del módulo |
| 5 | Dedupe del ensamblado de grilla de tablas | ~22 | tabla-detect :225-247 vs :328-354 | fase8-clustering? no: tests de tabla |
| 6 | `medidaCelda` reutiliza crop+filtro de `inkRatio` | ~30 | imageproc :316-355 vs :236-273 | recorte-tinta-bw |
| 7 | Helper `resetMedicion()` (×4) + `aplicarOffset` único | ~16 | engine :3976/:4059/:4246/:4576, :696/:1390 | metricas |
| 8 | `normalizarTextoIdent` sobre `normalizarSimbolo` | ~4 | identificacion-molde:35 | identificacion-impresos |
| 9 | Extraer pipeline compartido de `correrArchivos` (extracción interna, sin partir el archivo) | ~75 | VerificacionTab :772-828 vs :846-893 | tests studio + corrida real |
| 10 | Helper común del flujo sidecar→OCR→persistir | ~30 | useCapaOcr:101-205 vs resumen-editor:85-110 | declaracion-resumen.test |
| 11 | `conRecuperacion` único parametrizado | ~15 | ocr-client:112-129 ↔ ocr-tesseract:113-129 | ocr-motor.test |
| 12 | Decodificación de canvas única | ~14 | canvas-url vs resumen-editor:55-68 | — |
| 13 | Desenlace de auto-guardado único (3 copias → 1 módulo puro) | ~50 | store/index:69-118, :513-538, edicion.ts:119-157 | regla-de-oro-post-edicion, store-lote-sin-evaluar |
| 14 | `emitirPerf()` | ~20 | real-core-bridge :183-202 / :245-263 | — |
| 15 | Núcleo de `deteccion-quad` compartido en scanner-core (4 funciones idénticas + flujo común; las apps conservan su política de degradación) | ~100 | studio:167 L ↔ tamiz:106 L ↔ image-processor:222-224 | escala-motor / paridad de quad |
| 16 | `urlAbsoluta` compartida | ~5 | ocr-tesseract:37 ↔ ocr-worker:17 | — |

**Subtotal P1 ≈ 637 L.** Regla de la fase: un refactor por PR, gate completo en verde
(`bun test` scanner-core + apps + typecheck + lint), y fila en CAMBIOS.md con el número medido.

## Fase P2 — decisiones del dueño (NO ejecutar sin autorización)

| # | Item | L | Argumento a favor / en contra |
|---|---|---|---|
| 1 | Huérfanos-de-UI con tests: `conversion/chandra-bridge.ts` (362), `ui/forense.ts` (240), `molde/diagnostico-chat.ts` (97), `pdfDeActa` (5) | ~700 | Viven solo por sus suites y esperan el visor «VER LO LEÍDO» (VerificacionDocumental.tsx:26-30). En contra: borrarlos destruye contrato ya testeado de un pendiente de producto. Decisión: priorizar el visor o congelarlos |
| 2 | `ZoomableVisor` modos `card`+`carousel` | ~90 | Copia vendorizada con licencia; los modos no se ejercitan en Tamiz hoy |
| 3 | Artefactos de campaña bench-ocr 2026-11-28 (e19-medir 501, comparar-sinmolde 277, cdp-eval 64, servir-bench 56, fusionar-a13 49) | 999 | Auto-documentados y no citados por docs vigentes; son evidencia de campaña → **archivar** (historial o retirada con filtro), no borrar a ciegas |
| 4 | Exports de API prevista sin host: `alinearAnclas`, `identificarDocumento`, `proponerAnclas`, `verificarFixture` (+tipos) | ~230 | Fases 5/6/9 documentadas de v3.3.0-v3.4.0. Si el dueño los reserva: solo de-export y TODO en comentario; si no, borrar |
| 5 | Rotación de `docs/CAMBIOS.md` (3.208 L) | ~2.400 de prosa | Log-append por diseño; mover ≤2026-11-30 a `historial/` con la receta de recuperación (como ya se hizo con historial/) reduce el attractor de grep de agentes |

## Anti-plan — lo que este plan NO toca (fronteras medidas vigentes)

Shims de Studio (`lib/molde/*`, intención); partir `EditorTab.tsx`; gemelos warp
fallback-canvas↔homografia; `MESES` respaldos↔engine; las 4 IoU; `core/quality`↔`core/calidad`;
`bridge/ocr`↔`ocr-proveedor` (bug PSM); puente/↔bridge/; `QuadEditor` (copia probada);
`flags.warpCompartido:false` (kill-switch); worker dla-onnx sin dependencias; JSON de
pp-doclayout (evidencia no regenerable); `components/ui/*` (shadcn vendido); corpus y guardas
de privacidad. **Unificar `dist` (homografia↔fallback-canvas) aparecerá idéntico al
inventario AST y NO es fusionable** — ya está decidido con medición.

---

## § Agentes — mejoras de entorno (el otro 50% de este plan)

1. **Cerrar los huecos del gate** (`.github/workflows/quality.yml`): añadir
   (a) `cd packages/dla-onnx && bun test && bun run typecheck` — hoy sus 71 L de tests corren en
   ningún gate y su package.json no tiene scripts;
   (b) `bunx tsc -p scripts/tsconfig.json --noEmit` y `bun test scripts` — el tsconfig existe y
   las filas de CAMBIOS.md lo corren a mano en cada entrega (fila 45e lo pidió dos veces).
   Hoy un TS2304 o un test roto en scripts/ pasa el CI en verde.
2. **AGENTS.md raíz — parches** (pequeños, no reescribir):
   - Citar por símbolo en vez de por línea: las tres citas desfasadas medidas
     (`worker.ts:429`→:452 `iou`; `verificar-impresos.ts:143`→:257 `createRequire`;
     `universal-engine.ts:2126`→:2984 `IOU_COLISION`).
   - Añadir `bun run inventario` junto a `agent:map` en la sección de comandos (existe, es
     determinista y es la herramienta anti-duplicados oficial; hoy un agente tiene que
     descubrirla solo).
   - Añadir la sección «Continuidad de sesión» (punto 3).
3. **Continuidad de sesión (protección anti-reinicio)**: el repo tiene memoria de decisiones
   (CAMBIOS.md, lessons/) pero no de trabajo EN CURSO. Propuesta ligera:
   - Convención: cualquier refactor multi-PR deja un `PROGRESO-SESION.md` en la raíz (gitignored
     o versionado, a elección del dueño) con: objetivo, checkboxes por fase, rutas tocadas,
     comando de verificación y «cómo reanudar». Plantilla de 15 líneas incluida en el informe de
     esta auditoría.
   - Si se versiona, añadir su fila a `docs/NOTAS.md` (clase `vigente`) — el guard
     `verificar-estado-notas.mjs` rompería el build sin ella.
   - Al cerrar la sesión: la fila de CAMBIOS.md + lección si hubo causa raíz; el
     PROGRESO-SESION.md se borra o se archiva. Así la memoria en curso no compite con la memoria
     permanente.
4. **Fractales publicados** (incluidos con esta auditoría): `packages/layout-core/AGENTS.md` y
   `packages/dla-onnx/AGENTS.md` — cierran el hueco declarado en el AGENTS.md raíz y dan a los
   agentes las reglas que hoy solo viven en comentarios del código (pureza del evaluador,
   worker sin dependencias, verificación SHA-256, fallback WebGPU→WASM).
5. **knip**: no corrió en el sandbox de esta auditoría (fallo de memoria de oxc-parser); en una
   máquina del dueño, correrlo tras P0 y revisar los `ignore` de `scripts/**`/`tests/**` cuando
   entren al gate.
6. **Anti-trampas ya medidas para agentes** (difundirlas en onboarding, están en
   revision-codigo §7): citar por símbolo, no reordenar hooks (ScanView), no deestructurar estado
   al inicio de acciones async (index.ts:456-462), no martillear POST (rate-limit en memoria),
   no pasar `--db`/`--escribir` por costumbre, no citar CAMBIOS.md como referencia viva.

## Orden de ejecución sugerido

1. P0 items 1-8 (UI/estado/scripts muertos) → gate + fila CAMBIOS.
2. Parches de agentes (gate CI + AGENTS.md + fractales) — barato y protege todo lo demás.
3. P1 de arriba hacia abajo (motor primero: 1-8; luego apps: 9-16) — un PR por item.
4. P2 en una sesión de decisión con el dueño, con esta tabla delante.
