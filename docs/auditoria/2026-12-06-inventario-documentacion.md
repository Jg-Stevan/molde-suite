# Inventario de documentación y comentarios — molde-suite (2026-12-06)

> **Clase sugerida para `docs/NOTAS.md`:** `referencia` (auditoría fechada).
> **Alcance:** `main` @ b35421b. **Método:** censo por script (líneas, palabras, encabezados,
> densidad de comentarios por módulo) + lectura de los índices de vigencia del propio repo
> (`docs/INDICE.md`, `docs/NOTAS.md`, `lessons/INDEX.md`) + revisión de calidad de comentarios
> módulo por módulo. Compañeros: [revision-codigo](2026-12-06-revision-codigo.md) y
> [plan-reduccion](2026-12-06-plan-reduccion.md).

## Veredicto en una frase

**La documentación de este repo está en el percentil alto de lo que se ve en proyectos con
participación de agentes** — pero su fuerza está en el *por qué* (justificaciones medidas) y su
debilidad en el *dónde* (citas por número de línea que caducan, comentarios que contradicen al
código y 4 archivos que documentan cosas muertas como vivas).

## 1. Cifras globales

| Zona | Archivos | Líneas | Nota |
|---|---|---|---|
| Documentación (.md) | 72 | 12.771 | 11,8% del repo en bytes de prosa |
| — de ello `docs/CAMBIOS.md` | 1 | 3.208 | El 25% de toda la prosa del repo es log-append |
| — de ello `lessons/` | 30 | ~3.900 | Memoria medida, patrón→AGENTS.md |
| Código con comentarios | 469 | 108.002 | Densidad global ≈ 20% |

## 2. Inventario de documentos por zona (con clase de vigencia según `NOTAS.md`)

### 2.1 Raíz (contrato)

| Doc | L | Clase | Estado en esta auditoría |
|---|---|---|---|
| AGENTS.md | 551 | contrato | Excelente y sobredimensionado a favor. 3 citas por file:line desfasadas (§5) |
| README.md | 111 | contrato | OK |
| ARCHITECTURE.md | 104 | contrato | OK (flujo de datos) |
| SECURITY.md | — | contrato | OK |

### 2.2 docs/ (contrato y vivo)

| Doc | L | Clase | Estado |
|---|---|---|---|
| INDICE.md | ~130 | contrato | Mapa por carpeta correcto |
| NOTAS.md | 131 | contrato | 121 notas / 9 clases, verificado por CI — sistema notable |
| MOLDE-UNIVERSAL.md | 639 | contrato | El esquema del molde |
| CAMBIOS.md | 3.208 | vivo (log) | Log-append con 2 series de numeración (guardada por CI). 61k palabras: contamina cualquier grep de agentes — candidato a rotación (plan P2) |
| RECETA-MOLDE.md | 785 | vigente | R1-R12 + auditor T1-T8 |
| PLAN-DESARROLLO.md | 152 | vigente | Fases; fila 7 cerrada por ADR |
| PROMPT-MOLDE-CHAT.md | 233 | público | Guía de autoría por chat |
| PROBAR-EN-EL-CEL.md | 161 | vigente | Guía del celular del dueño |
| DLA-INTEGRACION.md | ~200 | referencia | Blueprint implementado |
| DECISION-rapidocr-fallback.md | ~60 | decisión | Fallback sin promoción |
| INFORME-PERFIL-A13.md | 168 | referencia | Medición en hardware real |

### 2.3 Subcarpetas de docs/

| Zona | Archivos | Clase | Estado |
|---|---|---|---|
| docs/adr/ (0001-0004) | 4 | decisión | Numeración única corregida el 2026-12-06; todas cerradas con evidencia |
| docs/auditoria/ (2026-12-02→05) | 4 | referencia | Informes fechados; este inventario añade 3 más |
| docs/benchmark-v3/ | 5 | referencia | RESULTADOS/MOTORES/GOBERNANZA/LEEME + JSON de resumen |
| docs/historial/ | 2 | histórico | README de recuperación + purga-v6 — mantenido a propósito |
| docs/investigacion/ | 3 md + 3 json | referencia | Los JSON (1.939 L) son evidencia citada por layout-core: no regenerables, no borrar |

### 2.4 Apps, packages y services

| Doc | L | Clase | Estado |
|---|---|---|---|
| apps/molde-studio/docs/FORMATO-MOLDE.md | 201 | contrato | Contrato completo del molde |
| apps/molde-studio/docs/API.md | 121 | vigente | API local |
| apps/molde-studio/docs/FIX-OCR-P1.md | 131 | referencia | Fix fechado |
| apps/molde-studio/README.md | ~100 | contrato | OK |
| apps/tamiz/README.md | ~80 | contrato | OK |
| apps/tamiz/PLAN-AJUSTES-VISUALES.md | ~150 | vigente | Plan visual abierto |
| packages/scanner-core/AGENTS.md | 121 | contrato | El mejor fractal: exports map + reglas de extensión + cadena de tinta |
| services/sidecar-dla/README.md · services/README.md | ~90 | referencia | OK |

### 2.5 lessons/ (memoria medida)

30 archivos: `INDEX.md` (403 L, patrones P1-P… con mitigaciones ya en el motor), `TEMPLATE.md`
(plantilla de proceso) y 28 fichas por tipo de documento. Regla de casa: patrón en ≥3 lecciones
sube a `AGENTS.md` como restricción dura. Las fichas describen calibraciones de moldes ya
retirados del repo — sus causas raíz siguen vigentes y así lo declara el índice (correcto).

### 2.6 Generados y plantillas

`.agent/repo-map.md` (61 KB, regenerado en esta auditoría con `agent:map`: 708 símbolos) y
`.agent/inventario.md` (1.591 funciones, 5.888 aristas, 19 duplicados exactos) — clase
`generado`, regenerar antes de citar. `.github/PULL_REQUEST_TEMPLATE.md`, `CODEOWNERS`,
`dependabot.yml` — plantilla/config.

## 3. Inventario de comentarios en código

### 3.1 Densidad por módulo (medida)

| Módulo | Comentarios/L | Densidad | Calidad |
|---|---|---|---|
| packages/scanner-core/dominio | 443/1.063 | 41,6% | Política y ports documentados |
| packages/scanner-core/obs-base | 299/945 | 31,6% | Contratos byte-idénticos explicados |
| packages/scanner-core/molde | 4.948/20.446 | 24,2% (31-40% en engine/types) | **El mejor activo del repo**: cada bypass trae repro, fecha y fila de CAMBIOS |
| apps/tamiz/src | 4.965/21.517 | 23,1% | Buena en molde/politica/bridge; **exceso histórico en screens** |
| packages/layout-core | 196/909 | 21,6% | Pureza declarada, conciso |
| packages/dla-onnx | 160/890 | 18,0% | Suficiente |
| packages/scanner-core/core | 598/3.019 | 19,8% | Correcta |
| packages/scanner-core/conversion | 255/1.290 | 19,8% | Convenciones datalab exactas |
| scripts/ (recetas/empresa) | ~770/6.700 | ~14% | Arnés: headers `Uso:` consistentes |
| apps/molde-studio/src | 2.006/18.273 | 11,0% | **Desigual: 1-3% en los archivos UI más densos** |
| services/sidecar-dla/main.py | 54/713 | 7,6% | Docstrings en endpoints; suficiente |

### 3.2 Dónde SOBRA comentario (narrativa histórica en vez de invariante)

| Sitio | Problema |
|---|---|
| apps/molde-studio/src/lib/molde/normalizar.ts:1-36 | Cabecera de 36 L contando tres sesiones del dueño — condensar a 3 L de invariante |
| apps/molde-studio/src/lib/api-guard.ts:1-27 | Historia F5 antes del código |
| apps/molde-studio/src/lib/ocr/ocr-crudo.ts + api/ocr route.ts:1-38 | Historia repetida en 3 archivos |
| apps/tamiz screens/ScanView.tsx:3-72 | «SPEC» de 70 L de decisiones pasadas |
| apps/tamiz screens/ReviewView.tsx:896-933 | ~38 L comentando UI RETIRADA que ya no existe |
| apps/tamiz components/documento/icons.tsx:114-143, :195-199 | JSDoc de iconos ya borrados |
| apps/tamiz hooks/useSesionCamara.ts:273 | **Contradice al código**: dice «DEFAULT OFF» y flags.ts:85 tiene `frameLoop: true` |
| apps/tamiz jornada.ts:295-298, :318, :337 | Cita a «masiva/cola.ts» como gemelo vigente — módulo eliminado |
| apps/tamiz store/tipos.ts:125 y :222 | **Documenta acciones muertas como vivas** («Lo llama el flujo normal» — falso, verificado) |
| packages/scanner-core/molde/respaldos.ts:254 | Cita engine «:4645/:4718» — líneas ya movidas |

### 3.3 Donde FALTA comentario (archivos densos sin intención)

| Sitio | Densidad |
|---|---|
| apps/molde-studio TabPropiedades.tsx (645 L) | 1% (11 L) |
| apps/molde-studio MoldesTab.tsx (1.262 L) | 3% — el wizard Chandra (14 estados) sin una línea de intención |
| apps/molde-studio TabDiag.tsx / TabOcr.tsx | Solo cabecera |
| apps/molde-studio LayoutAssistant.tsx (helpers 155-345) | Escaso para la pieza ONNX más delicada |
| apps/tamiz puente/cola.ts y enganche.ts | Wrappers sin explicar por qué existen |

### 3.4 Estilo

Español correcto y con acentos en todo el repo salvo `packages/scanner-core/molde/presentacion.ts:1-7`
(única excepción: «asi», «estetico»). El patrón dominante — decisión + medición + fila de CAMBIOS o
ID de auditoría — es ejemplar y vale más que cualquier linter de comentarios: es lo que impide que
un agente «simplifique» lo que está separado a propósito.

## 4. Huecos detectados (lo que falta para agentes)

1. **`packages/layout-core/AGENTS.md` y `packages/dla-onnx/AGENTS.md` no existen** (hueco ya
   declarado en el AGENTS.md raíz). Propuestos con esta auditoría: ver
   `packages/layout-core/AGENTS.md` y `packages/dla-onnx/AGENTS.md` del mismo commit.
2. **Citas por file:line en AGENTS.md raíz ya desfasadas** (medido): `worker.ts:429` → la `iou`
   está en :452; `verificar-impresos.ts:143` → createRequire en :257; `universal-engine.ts:2126` →
   `IOU_COLISION` en :2984. Recomendación: citar por símbolo (archivo + nombre), no por línea.
3. **Comentarios que contradicen al código** (flags.frameLoop, store/tipos.ts con acciones
   muertas): peor que la ausencia de comentario, porque el agente lee el comentario primero.
   Corregir con la fase P0 del plan.
4. **Protocolo de continuidad de sesión**: el repo tiene memoria de *decisiones* (CAMBIOS, lessons)
   pero no de *trabajo en curso*. Si una sesión de agente muere a mitad de refactor, el siguiente
   no sabe dónde quedó. Propuesta ligera en el plan (§ agentes), respetando el guard de NOTAS.md.
5. **CAMBIOS.md como attractor de grep**: con 3.208 L y ~60 scripts mencionados históricamente,
   un agente que tome «aparece en un .md» como referencia viva tiene ~70% de falsos positivos.
   El guard `verificar-numeracion-cambios.mjs` no distingue histórico/vivo. La rotación a
   `historial/` (plan P2) lo mitiga.
6. **knip ciego a scripts/ y tests/** (knip.json): el censo de muertos de esos árboles es manual
   (hecho en esta auditoría). Revisar los `ignore` cuando scripts/ entre al gate de CI.

## 5. Recomendaciones de documentación (sin cambiar doctrine)

| # | Acción | Coste |
|---|---|---|
| D1 | Corregir los 3 comentarios que contradicen (useSesionCamara.ts:273, store/tipos.ts:125/:222, jornada.ts gemelos) | 15 min |
| D2 | Condensar cabeceras-historia de normalizar.ts / api-guard.ts / ScanView.tsx a invariantes de 2-3 L (el relato vive ya en CAMBIOS.md) | 1 h |
| D3 | Añadir intención (3-5 L) a MoldesTab wizard Chandra, TabPropiedades, LayoutAssistant helpers, puente/cola | 1 h |
| D4 | Cambiar citas file:line por símbolo en AGENTS.md raíz, respaldos.ts:254, veredicto-campo.ts:22-30 | 30 min |
| D5 | Tildes en presentacion.ts:1-7 | 5 min |
| D6 | Publicar el par fractal layout-core/dla-onnx (hecho) y una fila por ellos en NOTAS.md | 15 min |
| D7 | Rotación de CAMBIOS.md (≤2026-11-30 → historial/) cuando se ejecute P2 | 2 h |
| D8 | Sección «Continuidad de sesión» en AGENTS.md raíz (plan § agentes) | 30 min |
