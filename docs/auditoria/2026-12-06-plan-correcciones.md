# Plan de correcciones — hallazgos de la revisión externa (2026-12-06)

> **Clase para `docs/NOTAS.md`:** `vigente` (plan de trabajo; se cierra con su fila en CAMBIOS.md).
> **Alcance:** `main` @ 25ce503, rama `fix/parche-hallazgos-2026-12-06`. **Origen:** revisión
> externa del 2026-12-06 (post-liquidación, entregada como `AUDITORIA-CODIGO.md`,
> `INVENTARIO-DOCUMENTACION.md` y `RECOMENDACIONES-AGENTES.md`) que verificó la ejecución del
> plan 2026-12-06 y encontró: 12 hallazgos funcionales, desvíos de sincronización documental y
> reducciones restantes. **Método:** cada item con grep de consumidores + lectura del código;
> gate local completo en verde ANTES de tocar (baseline medido: scanner-core 429 · layout-core 21 ·
> dla-onnx 8 · tests raíz 35 · scripts 116 · tamiz 304 · studio 162 · tsc ×5 · lint ×2 · guardas ×3).

## Descartados por frontera cerrada con medición (fila #72)

La fila #72 del log registra la decisión del dueño de NO ejecutar estos refactors P1
(«con medición EN CONTRA, con su porqué en los commits»). Este plan NO los toca:

- Delegación `esMoldeUniversal`→`erroresMolde` (los conjuntos de aceptación difieren en 4 reglas).
- Helper de re-medición de firma ×3 (comparten `metricasFirma`; difiere el veredicto por etapa).
- `pushBandera` ×26 · medianas ×4 · resets ×4 · ensamblado de grillas · `correrArchivos`.
- Desenlace de auto-guardado ×3 · `conRecuperación` ×2 · `emitirPerf` · `urlAbsoluta` ×2.
- `CONF_MIN` contra los literales `0.5` del motor (el propio veredicto-campo lo declara
  «va en la fase de motor, con conteo delante» — cambia salidas).
- `oocr-geometria.ts` (shim doctrinal del anti-plan) y `UMBRAL_RUTA_SCORE` (constante-documento
  con su historial en el propio comentario).
- Badge `documentosSesion` de SideNav: la fila #72 decide conservar el campo en la jornada a
  propósito; incrementarlo o retirarlo con su campo es decisión de producto, no limpieza mecánica.

También se corrige el diagnóstico de dos hallazgos tras leer el código completo:

- **Gate estructural (estructura.ts)**: corre ANTES del OCR por diseño (`pipeline.ts:189`,
  «un documento equivocado no debe gastar un OCR completo»); la identificación corre DESPUÉS
  del OCR (`pipeline.ts:294`). En esa etapa el único molde posible ES el activo. La corrección
  honesta es documentar el contrato de orden, no cambiar la fuente (lo que rompería el gate).
- **`canvasEnDims` no es gemelo de `canvas-url`**: renderiza a las dims EXACTAS del OCR
  persistido (no a los techos 1000/1600). Solo se extrae la decodificación común del boilerplate.

## Fase A — sincronización documental (cero código)

| # | Corrección | Dónde |
|---|---|---|
| A1 | Borrar la cita al `chandra-bridge.ts` borrado (quinto predicado geométrico) | AGENTS.md:280-282 |
| A2 | Corregir la lista de fractales (layout-core y dla-onnx SÍ tienen AGENTS.md) | AGENTS.md:184-185 |
| A3 | Citas file:line → por símbolo: `rotarFoto` (store/index.ts:764→símbolo), `MESES` (engine:1949→símbolo), `warpCompartido` (flags.ts:88→símbolo) | AGENTS.md:124-126, :261, :312 |
| A4 | Enlace roto a `docs/historial/2026-11-24-reporte-diag-auto-captura-a56.md` (no existe) | apps/tamiz/AGENTS.md:66-68 |
| A5 | Retirar `importar-chandra.ts` de la tabla de capas (+ advertencia del nombre `autoría.ts` con `í`) | apps/molde-studio/AGENTS.md:21 |
| A6 | Referencias a «masiva/cola.ts» (módulo purgado) reescritas al patrón que describen | apps/tamiz/.../jornada.ts:3, :16, :310-311, :334, :353 |
| A7 | «DEFAULT OFF» que contradice `flags.ts` (`frameLoop: true`) — la aclaración correcta ya vive en el mismo bloque | apps/tamiz/.../hooks/useSesionCamara.ts:273 |
| A8 | Citas por línea del engine desfasadas → por símbolo (`endurecerLecturaInferida`/`aplicarRespaldos`; los 8 literales `0.5`) | packages/scanner-core/molde/respaldos.ts:253-256 · veredicto-campo.ts:2-30 |
| A9 | Tildes («Presentacion», «asi», «vivia», «estetico», «que si» / «diseno», «Extraida») | packages/scanner-core/molde/presentacion.ts:1-7 · apps/molde-studio/.../VerificacionTarjetas.tsx:1-4 |
| A10 | Cabecera-SPEC de 70 L condensada a invariante (~14 L: contrato visual + fidelidad al lab + fuera de alcance; el relato vive en CAMBIOS/historial) | apps/tamiz/.../screens/ScanView.tsx:3-72 |
| A11 | 5 bloques de comentarios sobre UI RETIRADA (~38 L sobre JSX inexistente) fuera; se conserva el guard «PROHIBIDO paginaObjetivo» (evita el bug del Frankfurt 746) | apps/tamiz/.../screens/ReviewView.tsx:898-935 |

## Fase B — correcciones funcionales (hallazgos §4 de la revisión)

| # | Corrección | Dónde | Red |
|---|---|---|---|
| B1 | Los 4 GET de la API con try/catch → contrato `{error}` (`errorInterno`) | api/moldes/route.ts, moldes/[id]/route.ts, pruebas/route.ts, pruebas/[id]/route.ts | Espejo de los POST/PUT existentes |
| B2 | `new Date(cursor)` validado → 400 `{error}` si es Invalid Date | api/pruebas/route.ts:31 | Contrato de escritura existente |
| B3 | PUT moldes con límites de longitud (nombre ≤200, descripción ≤2000, documento ≤5000 — mismos criterios que pruebas POST) + POST moldes con tope de `json` (≤5 MB, criterio de `resultados`) | api/moldes/[id]/route.ts, api/moldes/route.ts | F5-005 existente |
| B4 | `MOTOR_OCR` hardcodeado → import `MOTOR_LITERT` de `ocr-motor.ts` | apps/molde-studio/.../resumen-editor.ts:35 | `useCapaOcr.ts:35` ya corregido |
| B5 | `requestMotionPermission` cableado al gesto del obturador (`alDisparar` — handler directo del tap; el guard interno hace que un SOLO intento por sesión) | apps/tamiz/.../screens/ScanView.tsx + motion-stabilizer | Comentario COMP-2 del propio módulo |
| B6 | Ternario con ambas ramas idénticas fuera (el export ya entrega cajas normalizadas; se documenta el supuesto) + parámetro `S` sin uso fuera (2 call sites + `const S`) | packages/dla-onnx/src/worker.ts:361-367, :285, :304, :326, :401-421 | tests dla-onnx + tsc |
| B7 | Worker de pdf.js vendorizado (mismo régimen que tesseract: copia del árbol npm en `preparar-ocr.mjs` + lock) y `workerSrc` same-origin con `urlAssetPublico` | apps/molde-studio/scripts/assets-ocr.lock.json, pdf-client.ts:27, (public/pdfjs/ generado en prebuild) | «Runtime 100% same-origin» del propio script |
| B8 | `toast` sale de la capa de datos: `listarPruebas` devuelve `total` (X-Total ya existía) y el store decide | repo-types.ts, repo.ts:119-124, repo-idb.ts:244, studio-store.ts:183 | N-8 ya avisa fallos en el store |
| B9 | N+1 de `useUmbralSugerido` con tope (40 corridas más recientes, suficientes para k=2 en log10) y comentario | apps/molde-studio/.../hooks/useUmbralSugerido.ts:44-48 | Fase 8 (clustering) |
| B10 | `_capacidad_pdf` usa `find_spec` (existe a 8 líneas) en vez de importar módulos completos | services/sidecar-dla/main.py:92-100 | Honestidad de /salud |
| B11 | Cap de tamaño de upload ANTES de `read()` (25 MB, criterio del upload de Studio) en /ocr y /estructura | services/sidecar-dla/main.py:588, :618 | Sin dependencias nuevas |

## Fase C — reducciones seguras (fuera de la lista vetada)

| # | Corrección | Dónde | Evidencia |
|---|---|---|---|
| C1 | `quitarDeclaracion` + su bloque de test fuera (únicos consumidores: el propio test) | declaracion-resumen.ts:143-163 + tests/declaracion-resumen.test.ts:119-141 | grep: 0 usos en src |
| C2 | 4 re-exports muertos fuera del bloque de re-export (`deltaMedicion`, `ENCUADRE_CHIP_MIN`, `LADO_LEIBLE`, `pct`) — el módulo conserva su contrato: lo que Studio importa | components/studio/verificacion-veredictos.ts:20-25 | grep: VerificacionTab/Tarjetas no los importan |
| C3 | `activarGuardado` + `migrarDesdeLocalStorage` fuera (su único consumidor, PanelMoldes, salió con la liquidación) | apps/tamiz/.../molde/almacen.ts:216-243 | grep: 0 consumidores en src/tests |
| C4 | `scripts/medir-pagina.ts` fuera (único script raíz sin referencias; su medición vive en los informes) | scripts/medir-pagina.ts (110 L) | grep: 0 referencias fuera de auditorías históricas |
| C5 | Decodificación común de imagen extraída a `canvas-url.ts` (`decodificarImagen`); `imagenACanvas`, `imagenACanvasMotor` y `canvasEnDims` la consumen | canvas-url.ts + resumen-editor.ts:55-68 | Misma semántica (dims exactas se conservan) |
| C6 | `moldeSucio` memoizado (`useMemo` sobre el stringify — el patrón que ya usa EditorTab) | VerificacionTab.tsx:439 | EditorTab:197-200 |
| C7 | `maxIntentos: 3` explícito fuera (duplica el default `?? 3` del bridge) | apps/tamiz/.../store/index.ts:232 | real-core-bridge.ts:599 |
| C8 | `_quadOrigen` (recibido y sin uso) fuera de la firma y del call site | bridge/pipeline-recorte.ts:51 + real-core-bridge.ts:386 | grep: solo ese paso |
| C9 | Doble validación de `guardar()`: delega en el store (que ya valida y avisa — N2 una sola ruta); queda el spinner | EditorTab.tsx:876-896 | studio-store.ts:129-141 |

## Fase D — instrumentación para agentes

| # | Corrección | Dónde |
|---|---|---|
| D1 | tsconfig.json de layout-core (criterio dla-onnx) + paso de typecheck en CI | packages/layout-core/tsconfig.json + quality.yml |
| D2 | Plantilla `docs/PLANTILLA-PROGRESO-SESION.md` (clase `plantilla` en NOTAS.md) + `/PROGRESO-SESION.md` al .gitignore (el trabajo en curso no se versiona; la plantilla sí) | docs/ + .gitignore + AGENTS.md §continuidad |

## Fase E — tanda quirúrgica de comentarios del censo (post-revisión de comentarios)

Censo de comentarios del repo completo (414 archivos, 18.440 L — 49 fichas literales): 7 grupos
requieren cambio y ninguno toca código ejecutable.

| # | Corrección | Dónde |
|---|---|---|
| E1 | A-01: fuera la promesa al consumidor retirado `importar-chandra.ts` (tumba fecha+hash) | packages/scanner-core/conversion/serializar.ts |
| E2 | A-02: «Migración pendiente» → registro histórico con estado verificado; cabecera del bench con la recuperación del original purgado (62c1cc4~, 2026-11-29) | packages/scanner-core/dominio/logger.ts + scripts/entrega/bench-ocr/entry.ts |
| E3 | A-03: fuera las 3 citas a `obs.test.ts` (nunca existió en este repo) | packages/scanner-core/obs-base/{buffer,digest,identidad}.ts |
| E4 | A-04: tumba contradicha por H-08 reescrita con su criterio | apps/molde-studio/scripts/test-motor-unit.ts |
| E5 | A-05: 3 punteros a docs purgadas con «fuera del índice: git show …» | packages/scanner-core/molde/universal-engine.ts + packages/layout-core/src/modelos.ts ×2 |
| E6 | A-07: advertencia huérfana a la cola masiva reescrita | packages/scanner-core/obs-base/buffer.ts |
| E7 | X-03: CRLF trap sin puntero muerto (lo cubre la cabecera del bench) | scripts/entrega/bench-ocr/entry.ts |
| E8 | Reglas de comentarios en AGENTS.md raíz (tumbas ≤3L con fecha+hash, JSDoc-prosa, artefactos congelados) | AGENTS.md |
| E9 | `docs/OBJETIVO.md` nuevo: misión/arquitectura del dueño verificada contra el código | docs/OBJETIVO.md + INDICE.md + NOTAS.md |

## Verificación y entrega

1. Gate local completo tras cada fase (mismas 15 verificaciones del baseline).
2. `preparar-ocr.mjs` corrido a mano para materializar el worker de pdf.js y probar el lock.
3. Fila #73 en CAMBIOS.md (arriba, máximo+1) + filas en NOTAS.md (plan + plantilla) + INDICE.md.
4. Un commit por fase, push de la rama, PR contra `main` — el gate de CI es el juez final.
