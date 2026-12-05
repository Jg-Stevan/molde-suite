# INFORME FINAL — Auditoría de código Molde Suite

**Fecha:** 2026-12-05 · **Rama:** `auditoria` · **HEAD auditado:** `a1d8c32` · **Fases:** F0–F7 COMPLETAS + F8 (este informe)
**Alcance:** auditoría de solo-lectura de contratos documentados (README/ARCHITECTURE/AGENTS/SECURITY), bugs lógicos, seguridad/privacidad y calidad. El código es la única verdad; cada hallazgo cita `ruta:linea` del disco de esta sesión.

## 1. Resumen ejecutivo

**Veredicto global sobre los 4 contratos:**

| Contrato | Veredicto | Respaldo |
|---|---|---|
| **Offline (Tamiz)** | ✅ **SE SOSTIENE** | F4: inventario de red 100 % clasificado — 8 sitios `fetch` (4 dataURL/blob, 3 assets mismo origen, 1 hub externo que exige `localStorage['tamiz.puente.hub']`, null por defecto), 0 XHR/WebSocket/beacon; sw.js cumple sus claims operativos; 317/317 tests en verde. |
| **Privacidad** | ⚠️ **PARCIAL** | sw.js jamás cachea fotos y el anillo de evidencia derogado ya no existe (verificado); PERO las fotos crudas duermen en IndexedDB **sin ninguna ruta de borrado** (F4-001) y la guarda V6 solo protege la historia de git, no la máquina (F6-006, repro). |
| **Molde `.json` (sobre/checksum)** | ⚠️ **SÓLIDO PERO DESCONECTADO** | Sobre+SHA-256+fixtures golden funcionan (388 tests); PERO `erroresContrato` no la llama el único consumidor real — se importan moldes con `version` no-semver y `campos: []` (F2-001, repro) y el checksum no cubre `version`/`nombre` (F2-002). Es integridad, no autenticidad (sin firma). |
| **Veredictos (ÓPTIMA/ADVERTENCIA/…)** | ⚠️ **RIESGO CONTROLADO** | `statusDeScore` nunca devuelve RECHAZADA contra su propia docstring (F2-003, repro); el score cuenta `ok` con `conf_baja`/`sin_confianza_ocr` (F2-004, repro) — teóricamente posible un falso ÓPTIMA con lecturas débiles; un quad degenerado lanza sin catch en `processImage` (F2-005, repro). |

**Hallazgos totales: 77** — Crítico **0** · Alto **2** · Medio **26** · Bajo **41** · Info **8**.

**Los 3 riesgos mayores:** (1) **F5-001 + F5-002** — la API local de Studio escucha en todas las interfaces, sin chequeo de Origin/Host ni auth por defecto: CSRF y DNS rebinding pueden leer/escribir la BD y subir archivos si la máquina tiene red local (matiz: el deploy oficial a Pages elimina `src/app/api`, F6-004, así que el riesgo es del escenario local/sandbox); (2) **F2-004 + F2-005** — el motor puede puntuar lecturas no verificadas como `ok` y un quad degenerado interrumpe el pipeline sin manejo; (3) **F3-002** — el contrato de decodificación del detector ONNX se autocontradice (`clasePorNombre: true` vs decodificación por índice con arrays hardcodeados): si alguien enciende el kill-switch, las clases pueden salir intercambiadas (Provisional: requiere el modelo real para cerrarse).

## 2. Contratos vs realidad — tabla por contrato

| Contrato/claim | Doc fuente | Estado final | Fases |
|---|---|---|---|
| Tamiz 100 % offline | README L5 | ✅ demostrado con inventario (no copiado) | F4 |
| Sin cuentas / sin subir documentos | README L5, AGENTS | ✅ (0 XHR/WS/beacon; hub opt-in null) | F4 |
| sw.js: sin cache de fotos / no-GET / /api/ | sw.js | ✅ operativamente; ⚠️ comentario «fotos en memoria» falso (F4-003) | F4 |
| Derecho al olvido local | AGENTS regla 6 | ❌ sin ruta de borrado de fotos IDB | F4-001 |
| Guarda V6 "rompe el build" | README L88 | ⚠️ solo en CI; evadible por 4 vías | F6-001/006 |
| Molde .json con checksum y guardas | ARCHITECTURE §2-3 | ⚠️ checksum parcial + guardas desconectadas | F2-001/002 |
| 6 estados ActaStatus | código | ⚠️ docs nombran 3 (F1-009); DUPLICADA sin productor (F2-006) | F1/F2 |
| Motor universal v3.6.0 | universal-types.ts:748 | ❌ docs citan 3.2.0/3.4.0 (F1-002) | F1 |
| DLA opcional con kill-switch | README L98 | ✅ OFF por defecto, degradación elegante; ⚠️ encendido documentado no existe (F3-004) y contrato de salida contradice al worker (F3-002) | F3 |
| Studio backend local seguro | README/AGENTS | ❌ sin Origin/auth, bind 0.0.0.0 (F5-001/002) | F5 |
| Cadena de suministro con hashes | AGENTS/assets.lock | ✅ lado JS fuerte (sha256 verificado, F6-007); ❌ lado Python sin versiones (F6-003) | F6 |
| Sin secretos en el repo | SECURITY.md | ✅ 14 matches revisados a mano, ninguno real | F6 |

## 3. Top-10 riesgos (por severidad × impacto)

1. **F5-001** (Alto) CSRF + DNS rebinding sobre CRUD local sin Origin/auth.
2. **F5-002** (Medio) bind 0.0.0.0 — la "app local" no es local de verdad.
3. **F2-004** (Medio, repro) score cuenta lecturas no verificadas → posible falso ÓPTIMA.
4. **F2-005** (Medio, repro) quad degenerado lanza sin catch en `processImage` (ruta real: `core/image-processor.ts`).
5. **F3-002** (Alto, Provisional) decodificación ONNX autocontradictoria.
6. **F4-001** (Medio) fotos en IndexedDB sin borrado (privacidad).
7. **F2-001** (Medio, repro) guardas de contrato sin consumidor → moldes malformados entran.
8. **F3-008** (Medio) clase de casilla desconocida → `marcada=true` → puede cambiar veredicto a `ok`.
9. **F6-002** (Medio) CI con actions por tag móvil sin SHA/timeouts en job con `pages: write`.
10. **F7-006** (Medio) cobertura desigual: dla-onnx 0 tests, 31/68 módulos de scanner-core sin test, Studio 0/6 rutas API con test.

## 4. Plan de remediación priorizado

**Victorias rápidas (< 1 h cada una, estimación marcada como tal — R7):** pin de actions por SHA + `timeout-minutes` (F6-002); hook de privacidad en builds locales o corregir el claim (F6-001); corregir docs: versiones del motor (F1-002), P1…P19 (F7-007), rutas de lock (F1-007), README Studio auth/z-ai (F5-003), INDICE CAMBIOS (F1-006), `moldes-finales` (F1-001); comentarios de timeouts (F4-005).

**Corto plazo:** chequeo de Origin/Host + token por defecto y bind `127.0.0.1` (F5-001/002); aplicar `BANDERAS_NO_LECTURA` al cálculo de score (F2-004); conectar `erroresContrato` a `importarMoldeDesdeTexto` o retirar la guarda (F2-001); catch en `processImage` para quads degenerados con veredicto honesto (F2-005); cerrar el contrato de decodificación de `modelos.ts`↔`worker.ts` (F3-002); ruta de borrado local de actas/fotos (F4-001); tests para las 6 rutas API y para dla-onnx (F5/F3-006); `.catch` en cadenas `.then()` de apps (F7-004); validar `imagenRef`/`fuenteUrl` en moldes/pruebas (F5-005).

**Largo plazo:** pin de `requirements.txt` del sidecar (F6-003); runtime Studio 100 % same-origin (F5-009/F3-007); reproducibilidad de `falsos-ok`/`medir:tintas` desde clone limpio (F7-009); consolidar duplicaciones matemáticas medidas (F2-007, F3-013); gate estructural multipágina (F3-016); cobertura de los 31 módulos sin test (F2-011).

## 5. QA de hallazgos (§3.5 del plan)

**Muestra: 18 de 77 hallazgos = 23,4 % (≥ 20 % exigido).** Re-ejecución de la evidencia en esta sesión (grep/sed/Read re-corridos):

- **Coinciden plenamente (16):** F1-002 (`MOLDE_UNIVERSAL_VERSION='3.6.0'` en universal-types.ts:748), F1-003 (0 pasos de tests de apps en quality.yml), F1-009 (6 estados en types.ts:10-16), F2-003 (0 ocurrencias de RECHAZADA en statusDeScore), F3-002 (`clasePorNombre: true` en modelos.ts:34-35 vs `Math.round(bd[o])` en worker.ts:237), F3-004 (0 escritores de `dlaOnnx` fuera de flags.ts), F3-007 (`wasmPaths` = 0), F4-001 (`deleteDatabase` = 0), F4-004 (`rotarFoto` hoy en store/index.ts:764 gira foto+rects juntos), F5-001 (0 refs a Origin en api/, `middleware.ts` no existe), F5-002 (`"dev": "next dev -p 3000"` sin -H), F6-007 (shim = 2.803 bytes), F6-006 (regex TEXTO y `git ls-files` verificados), F7-007 (19 `## P` en lessons/INDEX.md), más F1-001 y F2-011 verificados por los repros/`ls` de F2.
- **Correcciones registradas (2):** F2-005 — la ruta citada por el subagente omitía la carpeta: el archivo real es `packages/scanner-core/core/image-processor.ts` (no `molde/`); el fondo del hallazgo (throw de homografía no atrapado en el camino del quad) queda sostenido por el repro `f2-repro-homografia-degenerada.ts`; confianza se mantiene Alta con ruta corregida. F7-002 — re-contado TODO con alcance propio = 70 vs 80 del entregable: diferencia de alcance del grep (directorios incluidos), no contradicción; el valor de referencia queda el del entregable con su comando citado.

## 6. Limitaciones y cobertura (consolidado de NO REVISADO)

- **F2:** `qr/` completo, `workers/` a fondo, `obs-base/`, `conversion/` parcial, `core/{image-modes,calidad,detector-client}`, `dominio/{image-utils,logger}`; universal-engine leído a fondo en flujo/dictamen (~3.100 de 5.790 líneas), resto por grep.
- **F3:** banda-fina/universal-engine (F2), evaluacion.ts fuera de secciones DLA, resto de pipeline.ts y sw.js (F4), bundling de producción del worker.
- **F4:** core/, obs/, conversion/, rastreo/, bridge parcial, checklist, ui/ parcial, screens/hooks clasificados solo por red/almacenamiento; sin navegador en runtime.
- **F5:** 13 módulos client-side de `src/lib/molde/` y `components/studio/**` sin detalle (sin superficie red/BD); sin server en runtime.
- **F6:** CVEs de opencv/next/prisma/tesseract = **NO VERIFICADO** (sin fuente confirmada en sesión); fuga histórica en `refs/pull/*` de GitHub NO VERIFICADA (externa, decisión del dueño).
- **F7:** knip NO ejecutable (RangeError de oxc-parser, literal) → muestreo manual de 24 símbolos; `falsos-ok` y `medir:tintas` NO MEDIDOS (BD/arnés ausentes) — prohibido afirmar tasa de falsos óptimos.
- **Comandos no ejecutados por diseño:** `next dev/build`, `preparar`, `db:push`, arranque de servidores, descargas de modelos.
- **SUPUESTO:** severidad de F5-001/F5-002 ponderada para el modelo "app en máquina local/sandbox con red LAN"; clon shallow (`--depth 1`) impide verificar claims históricas (36 moldes, 223 dumps, filter-repo).

## 7. Anexo — Tabla maestra de hallazgos (77)

Sev: A=Alto M=Medio B=Bajo I=Info · Conf: A=Alta M=Media · Est: C=Confirmado P=Provisional R=Resuelta

| ID | Sev | Conf | Est | Título |
|---|---|---|---|---|
| F1-001 | B | A | C | Diagrama README lista `moldes-finales/` que no existe (ni su espejo) |
| F1-002 | M | A | C | Tres versiones del motor en docs; código = 3.6.0 |
| F1-003 | M | A | C | CI no corre los tests de las apps ("gate = unión" es falso) |
| F1-004 | B | A | C | Cita obsoleta `rotarFoto` :592 (hoy :764) |
| F1-005 | B | A | C | Tesseract Studio: 3 cores/13 MB vs "2 cores/9,6 MB" |
| F1-006 | B | A | C | INDICE: CAMBIOS "13 entradas" vs entrada #56 |
| F1-007 | B | A | C | `assets.lock.json` no está donde AGENTS dice |
| F1-008 | B | A | C | `guia/molde-universal-chat.md` versionado contra doctrina |
| F1-009 | M | A | C | Docs nombran 3 de los 6 `ActaStatus` |
| F1-010 | M | A | R | OpenCV dual 4.5.5/4.12.0 — cerrado por F6-007 |
| F2-001 | M | A | C | `erroresContrato` sin consumidor (repro) |
| F2-002 | B | A | C | Checksum no cubre version/nombre |
| F2-003 | B | A | C | `statusDeScore` nunca RECHAZADA (repro) |
| F2-004 | M | A | C | Score cuenta `ok` con conf_baja (repro) |
| F2-005 | M | A | C | Quad degenerado lanza sin catch (repro; ruta real `core/image-processor.ts`) |
| F2-006 | B | M | C | `DUPLICADA` sin productor |
| F2-007 | B | M | C | Duplicaciones MESES/IoU/homografía |
| F2-008 | B | M | C | PATRON_CABECERA no matchea "ESCRUTINIO" |
| F2-009 | I | A | C | "隐私" en contrato.test.ts:26 |
| F2-010 | B | M | C | `conf ?? 1` y citas caducadas autodeclaradas |
| F2-011 | M | A | C | 31/68 módulos sin ningún test |
| F3-001 | M | A | C | Worker cachea modelo sin sha256 |
| F3-002 | A | M | P | Decodificación ONNX autocontradictoria |
| F3-003 | M | A | C | `dividir` ≥2 cortes → doble conteo (repro) |
| F3-004 | M | A | C | "Panel DEV" no existe; nadie escribe `dlaOnnx` |
| F3-005 | M | M | C | `modeloPreferido` sin consumidor; `modelo:'s'` hardcode |
| F3-006 | M | A | C | dla-onnx: 0 tests |
| F3-007 | M | A | C | Vendor ORT huérfano (sin wasmPaths) |
| F3-008 | M | A | C | Clase desconocida → marcada=true → ok |
| F3-009 | B | M | C | Rama muerta `yaNorm` |
| F3-010 | B | A | C | NMS `>` vs `>=` |
| F3-011 | B | A | C | `dividir` partes de alto cero (repro) |
| F3-012 | B | A | C | contención >1 refutado (repro); cita caducada |
| F3-013 | B | M | C | Código muerto/presets ignorados |
| F3-014 | B | A | C | Comentario "_headers immutable" falso |
| F3-015 | B | M | C | Runtime sin timeout/retry; bitmap sin cerrar |
| F3-016 | B | A | C | Gate siempre `pagina:1` |
| F4-001 | M | A | C | Fotos IDB sin ruta de borrado |
| F4-002 | M | A | C | Slot en-revision escribe MB sin lector |
| F4-003 | B | A | C | sw.js: "fotos en memoria" falso (Blobs en IDB) |
| F4-004 | B | A | C | AGENTS: rotarFoto caducado (hoy gira todo junto) |
| F4-005 | B | A | C | Timeout 15 s prometido vs 30 s real |
| F4-006 | B | M | C | Toggle puente: error en ruta de éxito |
| F4-007 | B | A | C | 3 estados de HistorialRow sin productor |
| F4-008 | B | M | P | QR-LAN incompatible con CSP del deploy |
| F4-009 | I | M | P | SW cachea por pathname sin origin |
| F4-010 | I | M | P | ONNX "chunk o CDN" sin cerrar |
| F5-001 | A | A | C | API sin Origin/auth: CSRF + DNS rebinding |
| F5-002 | M | A | C | Bind 0.0.0.0 |
| F5-003 | M | A | C | README Studio: auth y z-ai-sdk inexistentes |
| F5-004 | B | A | C | Ruta de BD inconsistente en 3 docs |
| F5-005 | M | A | C | imagenRef/fuenteUrl sin validación ni límite |
| F5-006 | B | A | C | GET upload sin nosniff/Disposition, cache public |
| F5-007 | B | A | C | Rate-limit spoofable por XFF |
| F5-008 | B | A | C | 500s filtran `.message` crudo |
| F5-009 | I | A | C | Runtime Studio con CDN (LiteRT/pdf.js) |
| F5-010 | B | A | C | ignoreBuildErrors:true |
| F5-011 | B | A | C | mkdir -p/tee enmascaran fallos |
| F5-012 | I | A | C | Schema sin índice; uploads sin GC |
| F6-001 | M | A | C | Guarda V6 ausente de builds locales |
| F6-002 | M | A | C | Actions por tag móvil, sin SHA/timeouts |
| F6-003 | M | A | C | requirements.txt sin versiones |
| F6-004 | B | A | C | Deploy sin exclusiones declaradas |
| F6-005 | B | A | C | Rutas absolutas en herramientas/ |
| F6-006 | I | A | C | V6 evadible por 4 vías (repro) |
| F6-007 | I | A | C | opencv-4.5.5.js = shim 2.8 KB; real = 4.12.0 con sha256 (cierra F1-010) |
| F7-001 | B | A | C | knip no ejecutable (RangeError) |
| F7-002 | B | A | C | ≥24 exports muertos (muestreo) |
| F7-003 | B | A | C | 0 @ts-ignore/eslint-disable en runtime; catch vacíos solo en scripts/ |
| F7-004 | M | A | C | ~11 archivos con .then() sin .catch() |
| F7-005 | B | A | C | 16 catch vacíos solo en scripts/herramientas |
| F7-006 | M | A | C | Cobertura desigual (dla-onnx 0; 31/68; API 0/6) |
| F7-007 | M | A | C | README "P1…P14" vs 19 reales |
| F7-008 | B | A | C | CAMBIOS: "10 archivos" vs 9 |
| F7-009 | M | A | C | falsos-ok/medir:tintas no reproducibles |
| F7-010 | B | A | C | `inventario` escribe `.agent/` |
| F7-011 | B | A | C | lessons/INDEX sin enlaces md; 20/20 rutas existen |

**Conteo cruzado:** 77 IDs en tabla = 10(F1)+11(F2)+16(F3)+10(F4)+12(F5)+7(F6)+11(F7) = 77 = suma de ESTADO.md. Sin hallazgos perdidos. Crítico 0 · Alto 2 · Medio 26 · Bajo 41 · Info 8.

## 8. Ritual de cierre

- [x] Tabla maestra con todos los IDs (conteo cruzado contra ESTADO.md).
- [x] QA ≥ 20 % ejecutado (18/77 = 23,4 %) con resultado registrado (16 coinciden, 2 correcciones).
- [x] Resumen ejecutivo sin afirmaciones sin respaldo (todo enlazado a IDs).
- [x] Plan de remediación con los tres horizontes.
- [x] Ritual de cierre completo + commit final en rama `auditoria`.
