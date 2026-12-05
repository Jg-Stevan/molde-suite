# SEGUIMIENTO DE CORRECCIONES — ejecución del plan (2026-12-05)

Resultado de ejecutar `AUDITORIA/PLAN-CORRECCION.md` sobre la rama
`fix/correcion-hallazgos-auditoria` (base `main` = `a1d8c32`):

| Estado | Cantidad |
|---|---|
| **CORREGIDO** (código + verificación) | **46** |
| **PARCIAL** (parte hecha, resto con dependencia nombrada) | **4** |
| **PENDIENTE** (declarado, sin tocar) | **27** |
| Total | **77** |

Olas: `5e276d5` (Ola 0) · `a08a4a1` (Ola 1) · `a21623a` (Ola 2) · `5af74af` (Ola 3).
**Gates tras las 4 olas:** scanner-core 409/0 (388+21) · layout-core 27/0 (20+7) ·
dla-onnx 8/0 (0+8) · tamiz 326/0 (317+9) · studio 138/0 (125+13) · tests/ raíz 547/0 ·
tsc studio/tamiz/scanner-core 0 · guarda V6 653 archivos/0 infracciones · fixtures
golden intactos (0 veredictos volteados).

## Leyenda

- ✓ CORREGIDO — el hallazgo tiene fix + verificación (test o comando medido).
- ◐ PARCIAL — parte cerrada; el resto está nombrado con su dependencia.
- ✗ PENDIENTE — no se tocó; queda declarado para las siguientes tandas.

## F1 — docs vs realidad (10)

| ID | Estado | Dónde / nota |
|---|---|---|
| F1-001 | ✓ | Ola 0 — diagrama sin `moldes-finales/`; ARCHITECTURE dice que no existe |
| F1-002 | ✓ | Ola 0 — docs citan `MOLDE_UNIVERSAL_VERSION`; 0 versiones literales |
| F1-003 | ✓ | Ola 0 — quality.yml corre tests de tamiz + studio |
| F1-004 | ✓ | Ola 0 — cita `store/index.ts:764` |
| F1-005 | ✓ | Ola 0 — AGENTS: 3 cores / 13 MB |
| F1-006 | ✓ | Ola 0 — INDICE sin conteo de entradas |
| F1-007 | ✓ | Ola 0 — ruta real del lock en AGENTS |
| F1-008 | ✓ | Ola 0 — guía versionada declarada como excepción |
| F1-009 | ✓ | Ola 0 — 6 estados con dueño en ARCHITECTURE/AGENTS/README |
| F1-010 | ✓ | Cerrado previamente por F6-007 (la auditoría ya lo marcó R) |

## F2 — contrato del molde (11)

| ID | Estado | Dónde / nota |
|---|---|---|
| F2-001 | ✓ | Ola 1 — importar.ts llama `erroresContrato`; repro convertido a test |
| F2-002 | ✓ | Ola 1 — sobre valida version/nombre/tipo vs cuerpo; 6 tests nuevos |
| F2-003 | ✓ | Ola 2 — docstring al contrato real de 2 ramas + test de frontera |
| F2-004 | ✓ | Ola 2 — `metricasDeLectura` con regla 2; 10 tests; golden sin cambios |
| F2-005 | ✓ | Ola 2 — catch + degradación a recorte recto; capa matemática testeada |
| F2-006 | ✓ | Ola 2 — ADR 0003: `DUPLICADA` reservado, sin productor |
| F2-007 | ✗ | Consolidaciones (MESES, IoU, homografía) — con knip arreglado delante |
| F2-008 | ✗ | `PATRON_CABECERA` "ESCRUTINIO" — pequeño, queda para próxima tanda |
| F2-009 | ✓ | Ola 0 — 隐私 → privacidad |
| F2-010 | ✗ | Política única `conf ?? 1` + citas internas del paquete |
| F2-011 | ✗ | Cobertura (31 módulos) — trabajo de 1-2 semanas del plan |

## F3 — DLA y layout (16)

| ID | Estado | Dónde / nota |
|---|---|---|
| F3-001 | ✓ | Ola 1 — integridad bytes+sha256 antes de cachear; 4 tests |
| F3-002 | ◐ | ADR 0004 + kill-switch OFF; cerrar el contrato exige el modelo ONNX real (no está en el repo) |
| F3-003 | ✓ | Ola 2 — `contenedorConsumido`; repro 1 en test |
| F3-004 | ✓ | Ola 2 — comentario honesto del kill-switch |
| F3-005 | ✓ | Ola 2 — modelo por parámetro; `modeloPreferido` declarativo |
| F3-006 | ◐ | dla-onnx pasa de 0 a 8 tests (integridad + casillas); falta worker/presets |
| F3-007 | ✗ | Vendor ORT / same-origin — decisión de producto pendiente |
| F3-008 | ✓ | Ola 2 — `interpretarCasilla` conservador; 4 tests |
| F3-009 | ✗ | Rama muerta `yaNorm` — solo con knip ejecutable delante |
| F3-010 | ✓ | Ola 2 — NMS `>=` unificado; test de frontera IoU 0.5 |
| F3-011 | ✓ | Ola 2 — cortes dedup/clamp/sin alto cero + `maximo`; repro 5 en test |
| F3-012 | ✓ | Ola 2 — AGENTS corregido (la pista «>1» era falsa) |
| F3-013 | ✗ | `void area/void S`, `bandasDesdeRegiones` — con knip delante |
| F3-014 | ✓ | Ola 0 — comentario de plusl.ts alineado con `_headers` |
| F3-015 | ◐ | `bitmap.close()` en error hecho; falta timeout/retry de la carga del runtime |
| F3-016 | ✓ | Ola 2 — gate `pagina:1` documentado (decisión de producto para extender) |

## F4 — Tamiz (10)

| ID | Estado | Dónde / nota |
|---|---|---|
| F4-001 | ✓ | Ola 1 — `borrarCrudasDeIdb` en `reiniciarJornada`; tests fake-indexeddb |
| F4-002 | ✓ | Ola 1 — `leerActaEnRevision` cableada en `arrancarJornada`; 4 tests |
| F4-003 | ✗ | Comentario sw.js (fotos = Blobs) |
| F4-004 | ✗ | Doc de rotarFoto |
| F4-005 | ✓ | Ola 0 — comentario Timeout 30 s |
| F4-006 | ✗ | Mensaje de error del toggle del puente |
| F4-007 | ✓ | Ola 2 — union de `HistorialRow.estado` con productores reales |
| F4-008 | ✗ | QR-LAN vs CSP — decisión de producto |
| F4-009 | ✗ | SW cache por origin |
| F4-010 | ✗ | Comentario ONNX «chunk o CDN» |

## F5 — Studio y superficie local (12)

| ID | Estado | Dónde / nota |
|---|---|---|
| F5-001 | ✓ | Ola 1 — gate same-origin + token; 13 tests del guard |
| F5-002 | ✓ | Ola 0 — dev/start en 127.0.0.1 |
| F5-003 | ✓ | Ola 0 — README sin z-ai/auth |
| F5-004 | ✗ | Ruta de BD en 3 docs |
| F5-005 | ✓ | Ola 1 — validación imagenRef/fuenteUrl/fuenteUrls/resultados |
| F5-006 | ✓ | Ola 1 — nosniff + attachment + cache privado |
| F5-007 | ✓ | Ola 1 — XFF solo con `X_TRUST_PROXY=1` |
| F5-008 | ✓ | Ola 1 — `errorInterno()` en las 6 rutas |
| F5-009 | ✗ | Runtime Studio same-origin (LiteRT/pdf.js) |
| F5-010 | ✗ | `ignoreBuildErrors:false` + arreglar lo que aparezca |
| F5-011 | ✗ | build sin `mkdir/tee` que enmascaran fallos |
| F5-012 | ✗ | Índices Prisma + GC de uploads |

## F6 — supply-chain y CI (7)

| ID | Estado | Dónde / nota |
|---|---|---|
| F6-001 | ✓ | Ola 0 — guarda en predev/prebuild + anclada a la raíz del repo |
| F6-002 | ✓ | Ola 0 — 5 actions por SHA + timeouts + bun fijado |
| F6-003 | ✓ | Ola 1 — requirements.txt con pins de venv limpia verificada |
| F6-004 | ✓ | Ola 0 — exclusiones del deploy declaradas |
| F6-005 | ✓ | Ola 3 — ejecutar_cp.js parametrizable |
| F6-006 | ✗ | Límites de la guarda documentados + «quién revisa qué» en PRs |
| F6-007 | ✗ | Shim OpenCV — cerrado previamente (la auditoría ya lo integró) |

## F7 — calidad (11)

| ID | Estado | Dónde / nota |
|---|---|---|
| F7-001 | ✗ | knip RangeError (oxc-parser/Node 24) |
| F7-002 | ✗ | 24 exports muertos — tras arreglar knip |
| F7-003 | ✓ | Ola 3 — 0 `catch {}` en scripts/herramientas (11 sitios) |
| F7-004 | ✗ | ~11 cadenas `.then` sin `.catch` |
| F7-005 | ✗ | Resto de herramientas |
| F7-006 | ◐ | api-guard testeado (13 tests); faltan los 6 handlers de ruta completos |
| F7-007 | ✓ | Ola 0 — P1…P19 |
| F7-008 | ✗ | Nota sobre la fila #40 de CAMBIOS (log-append: decidir dónde) |
| F7-009 | ✗ | Arnés de métricas reproducible desde clone |
| F7-010 | ✓ | Ola 3 — `--write` explícito, verificado en ambos modos |
| F7-011 | ✗ | lessons/INDEX enlaces md |

## Qué sigue (orden sugerido)

1. **Corte del Alto residual** — F3-002 con el modelo real en el banco (es la única
   puerta del plan que exige un recurso externo).
2. **Tanda de seguridad restante** — F5-009/F3-007 (decisión same-origin), F5-010/011
   (build sin perdón), F6-006 (doc de límites).
3. **Cobertura** — F7-006 completo (6 handlers), F2-011 por módulo.
4. **Deuda con knip delante** — F7-001/002 → F2-007/010 → F3-009/013.
5. **Docs menores** — F4-003/004/006/008/009/010, F5-004, F7-008/011, F6-006, F2-008.
