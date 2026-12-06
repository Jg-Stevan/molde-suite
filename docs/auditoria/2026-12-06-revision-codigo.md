# Revisión de código archivo por archivo — molde-suite (2026-12-06)

> **Clase sugerida para `docs/NOTAS.md`:** `referencia` (auditoría fechada; no es instrucción vigente).
> **Alcance:** `main` @ b35421b (merge PR #8, limpieza-p0). **Método:** lectura completa por módulo
> con verificación de consumidores por `grep` en todo el repo + herramientas AST propias del repo
> (`bun run agent:map` → 708 símbolos; `bun run scripts/inventario.ts` → 1.591 funciones, 5.888
> aristas de llamada, 19 duplicados exactos, 25 estructurales) + censo de líneas/comentarios por script.
> `knip` no corrió en el sandbox de esta auditoría (fallo de asignación de memoria de `oxc-parser`),
> así que el censo de código muerto es por grep — el método que este repo acepta ("un grafo de
> imports no prueba que algo no se use": aquí cada item de muerto trae su grep).
>
> Compañeros de esta auditoría: [inventario-documentacion](2026-12-06-inventario-documentacion.md)
> y [plan-reduccion](2026-12-06-plan-reduccion.md).

## Resumen

| Métrica | Valor |
|---|---|
| Código (TS/TSX/JS/Py/CSS/etc.) | 469 archivos · 108.002 líneas |
| De ello en tests | 18.281 líneas |
| Producción aprox. | ~89.700 líneas |
| Documentación (.md) | 72 archivos · 12.771 líneas |
| Duplicados exactos de funciones (AST propio) | 19 grupos |
| Duplicados estructurales (nombre cambiado) | 25 grupos |
| Reducción segura estimada (P0+P1) | **~2.442 líneas (2,7%)** |
| Reducción condicionada a decisión del dueño (P2) | ~3.400 líneas de código + ~2.400 de docs |

La gran deduplicación **ya se hizo** (12.656 líneas fuera en las 4 fases del 2026-11-30 y la
purga v6): los "duplicados" entre apps y packages son hoy shims/wrappers documentados como
intención. Lo que queda de reducción es de otro tipo: **UI muerta sin montajes**, **estado del
store sin llamadas**, **exports sin host**, **artefactos de campañas de medición** y una docena
de **refactors internos** que sí rinden líneas sin tocar doctrina. El detalle completo y las
cifras están en el plan de reducción.

---

## 1. `packages/scanner-core/molde/` — el motor (52 archivos · 20.446 L)

### 1.1 Producción (25 archivos)

| Archivo | L | Propósito | Hallazgos |
|---|---|---|---|
| texto.ts | 27 | Plegado NFD + `normalizarSimbolo`, único del monorepo | Densidad 70%; autocrítica documentada (fuzz 200k cadenas) en :5-11 |
| numero.ts | 38 | Parser único de números es-ES | Decisión «no interpretar 1,234 como millar» documentada :10-12 |
| escala-ocr.ts | 50 | Escalado TECHO compartido (nunca agranda) | Guardas NaN/0 → 1 (:31-34) |
| ocr-tipos.ts | 79 | Tipos OCR + proveedor inyectable + `canvasJpeg` | **`hayProveedorOcr` :60 sin llamador en todo el repo**; `canvasJpeg` acopla DOM en un archivo llamado "tipos" |
| ocr-mapeo.ts | 74 | Normalización de respuesta Tesseract v7 → LineaOcr | Regla N-9 (conf null, no 0.5 inventado) :68-69 |
| ocr-pagina.ts | 129 | Preprocesado de pase de página (escala EXACTO 1600 + B/W) | `LADO_MOTOR` exacto (:18) convive con `LADO_OCR_MOTOR` techo — semánticas distintas pero el par «1600» es trampa para agentes |
| valores-leidos.ts | 72 | Presentación compartida de lo leído | `nombreDe` :64-72 con 3 colas `\|\|` declaradas «inalcanzables» por su propio comentario :61-63 |
| ancla-local.ts | 123 | Ancla local de tinta antes del afín | Sin hallazgos; jerarquía 1-2-3 documentada |
| banda-fina.ts | 188 | Disparador + geometría + fusión 2º pase | 4ª IoU (:159-170, doctrinal); `unirRect` export por dedupe F-2 (:37-38) |
| homografia.ts | 347 | Homografía 8 gdl + warp bilineal + afín | **`aplicarHomografia` :79 exportado sin consumidor externo** (uso interno :144); gemelo con fallback-canvas es doctrinal |
| identificacion-molde.ts | 237 | Identificación por anclas exclusivas + votos | `normalizarTextoIdent` :35 casi gemelo de `normalizarSimbolo` (texto.ts:20) — unificable con parámetro de case (~4 L) |
| imageproc.ts | 473 | Primitivas OpenCV portadas | `medidaCelda` :316 duplica ~30 L del crop+filtro de `inkRatio` (:236-273) — única duplicación interna del archivo |
| marca.ts | 388 | Clasificación de marca por topología + firmas | Triple factorización consciente; `clasificarMarcaBin` :196 exportado solo para uso interno |
| perfil.ts | 238 | Cebra de orientación + franjas de tinta | Nota honesta :110-113 corrige afirmación falsa del plan |
| presentacion.ts | 265 | Reglas forenses de presentación Studio↔Tamiz | Único archivo con comentarios sin tildes (:1-7) |
| respaldos.ts | 288 | Respaldos declarados entre campos | MESES :93-96 NO es duplicado (doctrina); referencia «:4645/:4718» (:254) desfasada respecto del engine actual |
| rubrica.ts | 340 | Rúbrica por tinta (criterios 1-4) | Piso `RUBRICA_FIRMA_MIN_TRAZOS=2` :78 cableado; mediana local :156 (4ª copia en el módulo) |
| tabla-detect.ts | 357 | Tablas por OCR + vía imagen | `detectarTabla` y `tablaDesdeReticula` comparten ensamblado de grilla (:225-247 vs :328-354, ~25 L) |
| tabla-imagen.ts | 228 | Retícula desde imagen (port SPARTAN) | **Re-export `KERNEL_MIN` :228 sin consumidor** |
| valor-relacional.ts | 225 | Extracción relacional + G-11 | `palabrasResto`/`lineaSiguiente`/`palabrasEnBanda` exportados con uso solo interno |
| veredicto-campo.ts | 232 | Regla 2 ejecutable: 9 banderas + censo | Deuda confesada :150-155 (`lectura_inferida` etc. en PROCEDENCIA, no en NO_LECTURA — tarea propia ya declarada); cita 8 líneas exactas del engine ya desfasadas (:22-30) |
| canvas-falso.ts | 265 | Arnés de canvas sin DOM (helper de test) | Vive en dir de producción con exports públicos — un agente podría importarlo en app por proximidad |
| universal-types.ts | 2.036 | Contrato v3.6 + validadores | Ver 1.2 |
| universal-engine.ts | 5.988 | El motor completo | Ver 1.3 |

### 1.2 `universal-types.ts` por bloques

| Bloque | Líneas | Contenido |
|---|---|---|
| Encabezado + conceptos | 1-21 | Estrategias zona_fija/ancla_relativa/ancla_relacional |
| Tipos de molde | 24-546 | Bloques doctrinales (RelacionAncla :41-72, RescateAnclaDeclarado :118-135) con mini-ADRs de 40-80 L |
| Votos de referencia | 650-697 | `votosRefPorPaginaDe` (6 archivos lo usan) |
| MoldeUniversal + versiones | 699-835 | 3 notas de versión acumuladas :799-813 |
| Tipos de resultado | 837-1120 | ResultadoCampo/Universal, Encuadre, DiagnósticoArnes |
| Validación N-4 | 1122-1692 | `esMoldeUniversal` :1304 + `erroresMolde` :1543 |
| Validadores de extensiones | 1694-2028 | Grupos/Herencia/Huella/Fixtures/Rescate/Extraccion/Identificacion/Respaldos |

Hallazgos: **`esMoldeUniversal` y `erroresMolde` validan las mismas reglas dos veces** (~90 L
repetidas de umbral/anclas/estrategia/rescate — delegación posible blindada por fixtures golden).
`COLOR_TIPO` :817 sin referencias; `anclasGeometricasDe` :1448 solo usado dentro del archivo
(export innecesario). `erroresLayout` :1179-1295 con 4 niveles de anidación en `dividir`.

### 1.3 `universal-engine.ts` por bloques (5.988 L, 33% comentarios)

| Bloque | Líneas | Contenido |
|---|---|---|
| Header + métricas F2-004 | 1-101 | `metricasDeLectura` con `lecturaVerificada` |
| Utilidades de texto | 103-193 | Levenshtein simple + ponderada por dígito |
| Matcher de anclas | 194-625 | `candidatosDeAncla` → `buscarAncla` + 2 bypass + rescate F2d |
| Voto multi-ancla | 626-787 | `resolverPorVoto` (consenso voraz) |
| Relacional «faro» | 788-1364 | `resolverRectRelacional` (~295 L) |
| Resolución + recorte | 1366-1604 | `resolverRectCampo`, `rectEditor`, crop/medirTinta |
| Encuadre visual | 1606-1838 | `escalaDeEncuadre`, `aplicarEncuadreVisual` |
| Rescates de valor | 1840-2044 | anti-tachón + mapa OCR perezoso + `textoEnRect` |
| Evaluación de campo | 2046-2601 | `dictaminarCampo` + **`evaluarCampo` (~488 L)** |
| Validaciones aritméticas | 2603-2927 | igualdad + fechas + reparación número↔letras |
| Endurecedores | 2928-3181 | rotación, `endurecerFallbackNoVerificado`, regla 7 |
| Arnés geométrico | 3183-4340 | votos + **`proyectarPorArnes` (~700 L)** |
| Escalón de tinta | 4342-4588 | `aplicarEscalonTinta`, colisiones |
| Grupos espaciales | 4590-4705 | `evaluarGrupos` |
| Identificación + fixtures | 4706-4982 | `identificarDocumento`, `proponerAnclas`, `verificarFixture` |
| Pipeline del documento | 4983-5543 | **`evaluarDocumentoUniversal` (~561 L)** |
| Vocabulario y alineación | 5545-5683 | `vocabDeRotulos`, `alinearAnclas` |
| Calibración de umbral | 5685-5988 | `sugerirUmbral` + clustering Fase 8 |

Hallazgos medidos:
- **Funciones >100 L:** `proyectarPorArnes` (~700), `evaluarDocumentoUniversal` (~561), `evaluarCampo` (~488), `resolverRectRelacional` (~295), `aplicarEscalonTinta` (~149), `sugerirUmbralClustering` (~116).
- **Repetición interna:** patrón `if (!r.banderas.includes(x)) r.banderas.push(x)` ×26; bloque de re-medición de firma (metricasFirma + medirFondoZona + banderas) **triplicado** en evaluarCampo :2336-2360 / proyectarPorArnes :4260-4312 / aplicarEscalonTinta :4441-4497; reset `valor/conf/ratio/firma=null` ×4 (:3976, :4059, :4246, :4576); 4 copias de mediana; `aplicarOffset` duplicado (:696, :1390).
- **Exports sin NINGÚN consumidor en el repo** (verificado con grep excluyendo comentarios): `alinearAnclas` :5646, `identificarDocumento` :4744, `proponerAnclas` :4837, `verificarFixture` :4921, y sus tipos acompañantes. **Ojo:** los tres últimos están documentados como Fases 5/6/9 de v3.3.0-v3.4.0 — son API prevista sin host, no basura confirmada (decisión del dueño en el plan, fase P2).
- Comentarios: informativos, cada bypass trae su repro (recorte-66, C9, #44/#45). Son los que impiden que un agente «simplifique» lo que está a propósito.

### 1.4 Tests del módulo (27 archivos · 7.591 L)

Cobertura excelente en endurecimiento/rescate (43+16 tests en las features más nuevas). El más
grande: `arnes-geometrico.test.ts` (1.950 L / 66 tests). El censo de banderas está guardado por
`veredicto-campo.test.ts` (falla si se emite una bandera sin declarar). Detalle: `canvas-falso.ts`
y `recorte-tinta-bw.test.ts` duplican ~10 funciones de mock de canvas idénticas (hash exacto del
`inventario.ts`) — el test podría importar el arnés en vez de copiarlo.

---

## 2. `apps/molde-studio/src/` — editor (83 archivos · 18.273 L, 11% comentarios)

### 2.1 Tabla por archivo

| Archivo | L | Propósito | Hallazgos |
|---|---|---|---|
| app/page.tsx | 307 | Shell 3 módulos con dynamic import | Breadcrumb duplicado editor/verificación con clases divergentes |
| app/layout.tsx | 40 | Root layout | Limpio |
| app/globals.css | 302 | Design system + tokens | Duplicación luz/oscuro esperada del tema |
| api/moldes/route.ts | 54 | GET lista + POST crear | **GET sin try/catch** (:8-13): fallo Prisma devuelve 500 crudo, no el contrato `{error}` |
| api/moldes/[id]/route.ts | 71 | GET/PUT/DELETE por id | **GET sin try/catch** (:9-14); PUT sin límite de longitud (contraste con pruebas POST: 300) |
| api/pruebas/route.ts | 133 | GET historial + POST corrida | **GET sin try/catch** (:23-63); validación `fuenteUrls` duplicada (estricta :89-101 + débil redundante :118-123) |
| api/pruebas/[id]/route.ts | 104 | GET reporte, PUT, DELETE | **GET sin try/catch** (:8-51); PUT bien protegido (5 MB) |
| api/ocr/[[...file]]/route.ts | 288 | Sidecar OCR por documento/motor | `IMAGEN_UPLOAD` :45 duplica el regex de ocr-persistencia.ts:49; `dirUploads` :52 duplica upload/route.ts:63 |
| api/upload/[[...file]]/route.ts | 171 | POST multipart → disco; GET bytes | Cabeceras F5-006 correctas |
| EditorTab.tsx | 2425 | Editor WYSIWYG (NO partir: doctrina) | `guardar()` :876-896 re-valida `erroresMolde` que `guardarMoldeActual` ya valida (doble validación); estado del menú mapeo (:171-173) partido con useCapaOcr; `sucio` hace `JSON.stringify` completo por render (:196-199) |
| VerificacionTab.tsx | 2111 | Inspector forense | `correrArchivos` :736-893 duplica el pipeline render→normalizar→votos→evaluar→subir→crearPrueba entre rama multi-página (:772-828) y archivo único (:846-893); `moldeSucio` :439 repite el stringify de EditorTab |
| LayoutAssistant.tsx | 1285 | Reglas de layout (DLA-ONNX) | `correrDeteccion` :436+ y helpers 155-245 poco comentados |
| MoldesTab.tsx | 1262 | Biblioteca + wizards | 3% comentarios: el asistente Chandra (estados :186-199, `crearDesdeChandra` :443-475) es el bloque menos documentado del repo |
| TabPropiedades.tsx | 645 | Hoja de propiedades | 1% comentarios (11 L en 645) — el archivo denso menos comentado |
| ResumenCorridaPanel.tsx | 460 | Panel "Lo importante" | Doble uso corrida/editor bien documentado |
| TabOcr.tsx | 265 | Tab OCR (presentación) | 19 props — hoja de presentación correcta |
| VerificacionTarjetas.tsx | 233 | Tarjeta forense | Citas G-3/G-6 al día |
| TabDiag.tsx | 233 | Tab diagnóstico | Limpio |
| OcrCrudoDialog.tsx | 219 | Diálogo OCR crudo | Aviso R10 bien puesto (:14-18) |
| TabJson.tsx | 134 | Copiar/descargar/aplicar JSON | Correcto |
| DeclararDatoResumen.tsx | 154 | Diálogo declarar dato | 3% comentarios |
| verificacion-veredictos.ts | 181 | Re-export + lo estético Studio | Re-export documentado (:17-32) |
| ZonaCampo.tsx | 90 | Zona memoizada | Patrón memo impecable |
| TabLayout.tsx | 60 | Puente LayoutAssistant↔store | `key` por firma de layout :29 — bien |
| SearchIcon.tsx | 21 | Ícono | Trivial |
| hooks/useCapaOcr.ts | 378 | Capa OCR del editor | El más cargado: 12 estados; flujo sidecar→ejecutar→persistir duplica conceptualmente resumen-editor |
| hooks/useArrastreZonas.ts | 114 | Drag de zonas | Listeners globales correctos (:37-49) |
| hooks/useReferenciaImagen.ts | 108 | Subida de escaneo | `getState()` tras awaits (:61, :90) — bien |
| hooks/useRectRelacional.ts | 87 | Preview del faro | Caduca por campo :41-43 — bien |
| hooks/useRecorteCampo.ts | 85 | Recorte 300 DPI | Corrección de offset documentada |
| hooks/useOcrCrudo.ts | 77 | Tesseract crudo independiente | Independencia documentada y respetada |
| hooks/useUmbralSugerido.ts | 100 | Umbral desde corridas | Usa `useStudio.getState()` (:33) — inconsistencia estilística con los demás |
| hooks/useDiagnostico.ts | 30 | Memo de auditoría | Minimal |
| components/ui/* (16) | ~1.320 | shadcn vendido | 0% comentarios — sin deuda según doctrina |
| lib/db.ts | 14 | Singleton Prisma | Limpio |
| lib/api-guard.ts | 137 | Same-origin + token + rate-limit | 33% comentarios justificados; `golpes` Map en memoria OK |
| lib/repo-types.ts | 102 | Contrato Repo | Rompe ciclo repo↔repo-idb — bien |
| lib/repo.ts | 221 | Repo API + `useUrlResuelta` | **`listarPruebas` dispara `toast` desde la capa de datos** (:119-124); exporta un hook UI (:203-221) en el módulo de datos |
| lib/repo-idb.ts | 368 | Repo IndexedDB (build estático) | GC de blobs sólido; lazy-open bien |
| lib/studio-store.ts | 216 | Zustand global | Única ruta de guardado (N2) correcta; cadena `empaquetarVotosRef`→`empaquetarRectsIdentificacion` (:144-149) es la pieza crítica |
| lib/descarga.ts | 28 | Descarga de blobs | Correcto (F-3) |
| lib/molde/universal-engine.ts · universal-types.ts · tabla-detect.ts · imageproc.ts | 20/8/6/4 | **Shims** → scanner-core | INTENCIONALES (doctrina: «intención, no deuda») |
| lib/molde/auditoria.ts | 332 | Auditoría de robustez | `lineasQueMatchean` reordena/normaliza la ventana en cada iteración (:111-125) — bloque más caliente de `useDiagnostico`, cacheable |
| lib/molde/autoría.ts | 56 | `paginasRef` + `sinAutoria()` | ⚠ nombre de archivo con `í` Unicode: un agente que escriba `autoria.ts` rompe el import |
| lib/molde/canvas-url.ts | 77 | Cachés de decodificación 1000/1600 px | Bien razonado (:8-14) |
| lib/molde/declaracion-resumen.ts | 160 | Builder puro | Limpio |
| lib/molde/deteccion-quad.ts | 167 | Quad worker→Sobel→identidad | Comparte 4 funciones idénticas con tamiz (ver duplicación §5) |
| lib/molde/geometria-editor.ts | 58 | Clamp y rects | Orden size-tras-origen documentado (:27-29) |
| lib/molde/importar-chandra.ts | 772 | Importador datalab→MoldeUniversal | `sugerirObligatorio` se llama DOS veces por celda Form (:585-588) |
| lib/molde/normalizar.ts | 197 | Warp+deskew del verificador | 46% comentarios; cabecera de 36 L es historia de conversación |
| lib/molde/resumen-corrida.ts | 275 | "Lo importante" (puro) | Heurísticas por regex sobre `id/etiqueta` (:99-111) — frágiles ante moldes nuevos |
| lib/molde/resumen-editor.ts | 137 | Resumen del editor | **`MOTOR_OCR` hardcodeado** :35 en vez de importar `MOTOR_LITERT` de ocr-motor.ts — divergencia silenciosa posible; `canvasEnDims` :55-68 duplica canvas-url |
| lib/molde/tipos-campo.ts | 22 | Catálogo UI | Limpio |
| lib/molde/votos-referencia.ts | 121 | Votos del arnés | 40% comentarios justificado (regla 6) |
| lib/ocr/ocr-client.ts | 287 | LiteRT de la capa editor | **`relecturaId` :218-287 sin NINGÚN consumidor** (grep verificado) = ~70 L muertas; `conRecuperacion` :112-129 duplica ocr-tesseract.ts:113-129 |
| lib/ocr/ocr-tesseract.ts | 268 | Proveedor de la corrida | Restauración PSM :133-150 correcta |
| lib/ocr/ocr-persistencia.ts | 120 | Cliente del sidecar | `IMAGEN_UPLOAD` :49 duplica el regex del route |
| lib/ocr/ocr-crudo.ts | 150 | Volcado crudo | Puro y testeable |
| lib/ocr/pdf-client.ts | 140 | pdf.js + escalados | **Worker desde CDN jsdelivr** :27 — contradice el espíritu same-origin (tesseract sí está vendorizado); sin red, los PDF fallan |
| lib/ocr/ocr-motor.ts | 67 | Identidad de motores (slugs) | Fuente única correcta |
| lib/ocr/ocr-geometria.ts | 16 | Shim de ocr-pagina | Consistente con la doctrina de shims |
| lib/ocr/ocr-progreso.ts | 19 | Callback de progreso | Limpio |

### 2.2 scripts y .zscripts del app

| Par | Veredicto |
|---|---|
| `.zscripts/database-runtime-build.sh` (33 L) vs `tests/database-runtime-build.sh` (78 L) | NO son copias divergidas: el de tests es arnés que ejecuta el real con un `bun` falso. Correcto |
| `.zscripts/python-runtime-build.sh` (~118 L) vs `tests/python-runtime-build.sh` (62 L) + container (26 L) | Igual: arnés + smoke test docker. Correcto |
| `scripts/test-motor-unit.ts` (373 L) + `test-faro-relacional.ts` (691 L) | Corpus standalone complementario a tests/ — solo el helper `check()` duplicado |
| `scripts/importar-borrador.ts` (160 L) | **OBSOLETO**: sustituido por `lib/molde/importar-chandra.ts` (cancelación declarada en su cabecera :1-26). Nadie lo importa |
| `scripts/preparar-ocr.mjs` + `seed-moldes.ts` | Vigentes (predev/prebuild; seed vacía la biblioteca por diseño) |

---

## 3. `apps/tamiz/src/` — app de campo (94 archivos · 21.517 L, 23% comentarios)

### 3.1 Tabla por archivo

| Archivo | L | Propósito | Hallazgos |
|---|---|---|---|
| app/page.tsx | 243 | Shell vistas + bootstrap obs | `iniciarRastreo()` :122 alimenta `sesionId` que nadie lee |
| app/layout.tsx | 94 | Fonts, metadata PWA, script LCP/CLS | Sin hallazgos |
| app/globals.css | 120 | Tokens + animaciones | Clases todas consumidas |
| src/proxy.ts | 51 | COOP/COEP condicional | Documentado |
| lib/rutas.ts | 8 | BASE_PATH | OK |
| lib/logger.ts | 23 | Logger propio | **Duplicado divergente REAL** de scanner-core/dominio/logger.ts (119 L): pierde la política dev-only y el transporte obs de warn/error; jornada.ts:407 además usa `console.info` cruda |
| documento/fachada.ts | 40 | Fachada UI→core | Correcta |
| documento/get-bridge.ts | 11 | Singleton RealCoreBridge | OK |
| documento/hash.ts | 19 | Re-export sha256 + `claveRevisionVisor` | `claveRevisionVisor` :16-19 sin consumidores de UI (solo test); tras borrarla queda re-export vivo con 2 consumidores |
| documento/idb.ts | 13 | Promisify IDB | Documenta por qué NO unificar DBs |
| documento/flags.ts | 151 | Kill-switches localStorage | `frameLoop` default ON :85 **contradice** el comentario de useSesionCamara.ts:273 («DEFAULT OFF») |
| documento/errores.ts | 59 | Motivos de aviso | OK |
| documento/simulacion-imagenes.ts | 160 | Fixtures canvas | Calibración 1:1 con MOLDE_DEMO_RECIBO |
| store/index.ts | 998 | Slices captura+análisis+edición | `analisisCompletado` :320-575 (255 L) con 3 bloques repetidos; **`reevaluarTrasEdicionDeCaptura` :69-118 solapa ~60 L con store/edicion.ts:119-157**; **`importPendiente`/`setImportPendiente` :184/:202 sin call-site**; **`contarMotivoNoEnvioActa` :935-940 nunca llamado** → `motivosNoEnvio` es telemetría muerta; `paginaObjetivo` :181 siempre null; guard :213 con condición redundante |
| store/tipos.ts | 348 | Contrato del store | **Documenta acciones muertas como vivas** (:125, :222 «Lo llama el flujo normal» — falso, verificado); interfaz de estado muerto: asignadasHoy, solicitudesRescaneo, colaOffline |
| store/envio.ts | 274 | registrarEnvio, archivar | `colaOffline = 0` fijo :54 vuelve inalcanzable la rama «EN COLA» de navegacion.ts:54-67; firma devuelve `{online:true}` :118 residual |
| store/edicion.ts | 165 | editarCampoActa | §5-6 :119-157 duplica el flujo de index.ts:69-118 |
| store/navegacion.ts | 71 | vista/destello/online | Bloque «EN COLA» :54-67 muerto (colaOffline siempre 0) |
| core/camara-principal.ts | 707 | Sondeo + elección + caché de lente | Sólido; varios exports-de-test |
| core/frame-loop.ts | 492 | Bucle rVFC + k-de-n | Comentario :112 histórico |
| core/quality.ts | 404 | Score de cámara + disparo | NO es duplicado de core/calidad (doctrina) |
| core/motion-stabilizer.ts | 93 | Compuerta DeviceMotion | **`requestMotionPermission` :15-34 sin consumidores: el permiso iOS 13+ nunca se pide → gate de quietud no-op en iOS** (riesgo funcional, no solo limpieza) |
| core/captura-refuerzo.ts | 48 | Contrato 2048/1600 | OK |
| core/pdf-export.ts | 105 | jspdf A4 | `pdfDeActa` :84-88 solo consumido por test |
| core/sensor-profiler.ts | 84 | Perfil sensor | OK |
| core/lap-var.ts | 41 | Varianza Laplaciana | OK (ya fusiona 2 copias históricas) |
| core/wake-lock.ts | 39 | Wake Lock | OK |
| core/vibrar.ts | 36 | Vibración | OK |
| bridge/real-core-bridge.ts | 640 | EscanearActa + watchdog + gate | `emitirPerf` duplica bloque try/import en 2 ramas (:183-202 y :245-263, ~20 L extraíbles) |
| pipeline.ts (raíz documento) | 396 | Cuerpo del pipeline §5 | Registra `origenQuad` :321-327 — bien |
| bridge/protocolo.ts | 250 | Contratos + copy | OK |
| bridge/pipeline-recorte.ts | 136 | Recorte/manual + timeout | `_quadOrigen` :51 recibido y nunca usado |
| bridge/estructura.ts | 111 | Gate estructural | **:34 usa `moldeActivo()` mientras el veredicto de molde corre sobre el IDENTIFICADO (evaluacion.ts:394-396)** — inconsistencia de fuente del molde |
| bridge/deteccion-quad.ts | 106 | OpenCV→Sobel→identidad | Comparte 4 funciones idénticas con studio (§5) |
| bridge/ocr.ts | 70 | Tesseract página única PSM 3 | Scaffold repetido con ocr-proveedor es doctrinal (bug PSM :73-94) |
| bridge/ocr-worker.ts | 80 | Singleton worker | OK |
| bridge/captura.ts | 85 | Entradas + decode memo | OK |
| bridge/progreso.ts | 49 | Rampa de pesos | OK |
| bridge/calidad.ts | 13 | Re-export scanner-core | Doctrinal — no tocar |
| molde/evaluacion.ts | 689 | Router AUTO + multipágina + ONNX | `resumir` export-de-test; largo pero coherente |
| molde/enrutamiento.ts | 399 | Prefiltro + veredicto + demo | `UMBRAL_RUTA_SCORE` :41 ya no condiciona nada (solo doc) |
| molde/catalogo.ts | 292 | Siembra empaquetada | `CATALOGO_NOMBRES = []` :52 — maquinaria viva con catálogo vacío por decisión |
| molde/almacen.ts | 243 | Biblioteca IDB | `activarGuardado` :219-226 y `migrarDesdeLocalStorage` :232-243 con único consumidor **PanelMoldes (muerto)** |
| molde/edicion.ts | 222 | Re-derivación pura | NO es duplicado de store/edicion (store lo consume) |
| molde/importar.ts | 170 | Validación JSON/sobre | OK |
| molde/ocr-proveedor.ts | 112 | Proveedor OCR al motor | Bug PSM :73-94 doctrinal |
| molde/registry.ts | 107 | Molde activo + paginasEsperadas | OK |
| molde/desenlaces.ts | 123 | Ausencia comprobada | OK |
| molde/diagnostico-chat.ts | 97 | Texto para chat externo | **Sin consumidores de UI** (solo test); pendiente documentado en VerificacionDocumental.tsx:26-30 |
| puente/envio.ts | 86 | Estado hub + sync | Correcto; NO duplica store/envio (nombre confuso) |
| puente/cola.ts | 6 | contarPendientes | Devuelve siempre 0 (wrapper de campo muerto) |
| puente/enganche.ts | 16 | Dynamic import | Fusionable en envio.ts |
| puente/tipos.ts | 3 | Re-export | Trivial |
| politica/auto-guardado.ts | 153 | Decisión pura §4 | Excelente |
| politica/gate.ts | 77 | Política de score | OK |
| politica/umbrales.ts | 29 | Única fuente de números | `SHUTTER_SCORE_VISOR` :8 y `TECHO_SEGUNDO_INTENTO` :17 **sin consumidores** |
| obs/sensores.ts | 133 | Sensores idempotentes | Los 6 iniciadores se llaman en page.tsx:110-122 |
| obs/captura.tsx | 79 | ErrorBoundary | OK |
| ui/ZoomableVisor.tsx | 753 | Visor de gestos (copia vendorizada) | Modo `card` + prop `carousel` **sin consumidores** — ~90 L de máquina no ejercitada (decisión de producto: es copia con licencia) |
| ui/forense.ts | 240 | Banderas→texto forense | **Sin consumidores de UI** (solo test); pendiente «VER LO LEÍDO» documentado |
| ui/banner.ts | 109 | Textos del banner | Consumido por 3 componentes |
| conversion/chandra-bridge.ts | 362 | Serializador datalab | **Sin consumidores de UI** (solo test); `convertirActaAChandra` lista para un visor que no existe |
| dla/plusl.ts | 215 | Descarga + SHA-256 plus-L | Único consumidor **PanelModelos (muerto)** |
| dla/config.ts | 7 | URLs env | Vivo (evaluacion.ts:43, estructura.ts:15) |
| adaptacion/plan.ts | 40 | Tier → timeout/tope | OK |
| rastreo/motor.ts | 16 | Id de sesión en dataset | `sesionActual()` y dataset sin lectores — semi-dead |
| screens/ScanView.tsx | 1313 | Cámara + captura + HUD | `capturarInteligente` :410-530 (~120 L) y `mapearPunto` :601-622 extraíbles; `SHUTTER_SCORE*100` mezcla escalas 0-1/0-100 en :347 y :993-1013 |
| screens/ReviewView.tsx | 1433 | Revisión + overlays | ~500 L extraíbles a módulos puros: `razonDeAdvertencia` :75-106, overlays :160-280/:445-519, `TarjetaEstructura` :282-339, `ProgresoDocumento` :344-390, `pillFlotante` :726-779; 4 bloques de comentarios sobre elementos RETIRADOS :896-933 (~38 L) |
| screens/ResumenView.tsx | 636 | Plantillas + ajustes | `registrarMolde` :210-244 reemplaza al PanelMoldes muerto; `exportarPdf` :80-91 duplicado con HistorialView:373-385 |
| screens/HistorialView.tsx | 583 | Historial + SIM demo | `docDeFila` :212-267 (12 ramas) extraíble; `DEMO_SIM` :271-340 extraíble |
| screens/AnalyzingView.tsx | 360 | Anillo de progreso | 2 listeners visibilitychange separados (:52-65, :76-82) fusionables; tween rAF :109-183 extraíble (~75 L) |
| QuadEditor.tsx | 754 | Editor de recorte (copia del lab) | Copia probada — no tocar (doctrina) |
| VerificacionDocumental.tsx | 497 | Datos extraídos | Los testids que lee scripts de entrega (:356) son contrato |
| PanelMoldes.tsx | 492 | Panel DEV de moldes + QR | **MUERTO: cero montajes** (grep verificado; solo comentarios en ResumenView). Muere transitivamente `activarGuardado`/`migrarDesdeLocalStorage` |
| PanelModelos.tsx | 197 | Panel DEV de modelos DLA | **MUERTO: cero montajes** |
| icons.tsx | 458 | Iconos inline | Muertos: `RefreshIcon` :17-25, `CheckIcon` :88-102, `MapPinIcon` :144-155; JSDoc de iconos borrados :114-143, :195-199 |
| AyudaOverlay.tsx | 338 | Guía de uso | OK |
| TopBar.tsx | 160 | Píldora estado | OK |
| SideNav.tsx | 172 | Nav escritorio | Badge `documentosSesion` nunca visible (contador nunca se incrementa) |
| BottomNav.tsx | 124 | Nav móvil | Mismo badge muerto :53-57 |
| primitives.tsx | 98 | Botones + tono | Consolidación correcta |
| fit-scale.tsx | 69 | Fit-contain | OK |
| PwaRegister.tsx | 63 | SW + banner | OK |
| GaleriaSimulacion.tsx | 50 | Galería SIM | OK |
| items-nav.ts | 43 | Destinos | OK |
| hooks/useSesionCamara.ts | 528 | Sesión cámara + dual loop | Comentario :273 contradice flags.ts:85 |
| hooks/useDestello.ts | 370 | Flujo captura→store | 3 capas de re-escalado solapan con sensor-profiler — intencional pero frágil |
| hooks/useSelectorFuente.ts | 89 | IMPORTAR + iOS | OK |
| hooks/useAnilloBestShot.ts | 80 | Ring ZSL | OK |
| hooks/useLinterna.ts | 67 | Torch | OK |
| hooks/useDialogFocus.ts | 46 | Focus trap | OK |

**Regla del dueño (persistencia de documento):** sin violaciones detectadas. Escrituras a IDB/
localStorage revisadas: slot crash-recovery con fotos (jornada.ts:440-455, cableado en index.ts:896-903),
`crudas` (jornada.ts:505-546, decisión explícita), historial sin fotos, pdfLibro solo en RAM,
localStorage solo metadatos.

---

## 4. `scripts/`, tests raíz, paquetes secundarios y services

### 4.1 Gate de CI exacto (`.github/workflows/quality.yml`, 15 pasos)

Privacidad V6 + estado de notas + numeración del log → `bun install` → Prisma → typecheck/lint de
las dos apps → tests de scanner-core, layout-core, **tests raíz** (`fases-v330.test.ts` +
`g11-valor-es-rotulo.test.ts`, SÍ están en el gate), tamiz, studio (`--isolate`) → typecheck de
scanner-core. **Huecos del gate:** (a) `packages/dla-onnx` ni tests ni typecheck en CI (su
package.json ni siquiera tiene scripts); (b) todo `scripts/` fuera del gate — `scripts/tsconfig.json`
existe y las filas de CAMBIOS.md lo corren a mano (fila 45e lo pidió dos veces), pero CI no;
(c) `knip.json` ignora `scripts/**` y `tests/**`, así que el detector de muertos tampoco los ve.

### 4.2 scripts/ raíz — censo de vida

**VIVOS por comando de package.json:** `agent-map.ts` (154), `inventario.ts` (342), `medir-tinta-firmas.ts` (288), `medir-falsos-ok-lab.ts` (153), `verificar-dato-personal.mjs` (399, también CI+predev/prebuild), `verificar-estado-notas.mjs` (68, CI), `verificar-numeracion-cambios.mjs` (65, CI).
**VIVOS por cadena de medición:** `verificar-impresos.ts` (1.440, ancla bench-ocr vía createRequire :257), `validar-molde.ts` (592), `verificar-molde.ts` (431), `nuevo-molde.ts` (566), todo `scripts/empresa/` (11 archivos, 3.782 L), `scripts/gestor/` (4 archivos, 1.437 L), `scripts/recetas/` (11 archivos, 2.893 L), `tipos-bun.d.ts` + `dependencias-ausentes.d.ts` + `tsconfig.json` (infra de typecheck).
**HERRAMIENTA documentada:** `analyze-exports.ts` (114), `medir-pagina.ts` (110, anclaje débil), `orientacion-arnes.test.ts` (98, test manual).
**HUÉRFANOS (0 referencias, grep verificado):** `entrega/f1-dual-harness.ts` (122, su conductor `f1-equivalencia-dual.mjs` no está en el repo, `@ts-nocheck`), `entrega/generar-moldes-reales.py` (117) + `-variantes.py` (101, directorio de salida `apps/tamiz/public/moldes` no existe), `entrega/overlay-a56.mjs` (52, su conductor citado `ancla-local-a56.mjs` fue purgado).
**ARCHIVABLES (evidencia de campaña 2026-11-28, auto-documentados, 0 refs):** `bench-ocr/e19-medir.mjs` (501), `comparar-sinmolde.mjs` (277), `cdp-eval.mjs` (64), `servir-bench.mjs` (56), `fusionar-a13.mjs` (49) = 947 L.

### 4.3 Paquetes secundarios

- **layout-core** (~1.330 L): limpio, port tipado del prototipo, tests en CI. El `geom.test.ts` fija la paridad de la fundición de IoU (doctrina). Sin AGENTS.md propio (hueco declarado).
- **dla-onnx** (890 L): cumple la doctrina del worker sin dependencias. Hallazgos: `decodificarDetr` (worker.ts:361-367) calcula `yaNorm` pero **ambas ramas del ternario devuelven lo mismo** — diferenciación muerta; `aDeteccion` recibe `S` sin usar (:420); package.json sin scripts, sus 71 L de tests fuera de todo gate.
- **scanner-core (core/conversion/dominio/obs-base/src/workers, ~6.730 L):** sin hallazgos de muertos relevantes; `dominio/logger.ts` es el logger con política correcta que tamiz debería adoptar; `conversion/` es el serializador datalab del sidecar; `obs-base/` (945 L, 31,6% comentarios) buffer IndexedDB de observabilidad.

### 4.4 services/sidecar-dla (main.py, 713 L)

Calidad alta: tipado completo, Pydantic, docstrings con «honestidad» explícita, 503 accionables,
`subprocess` sin shell, pins en requirements. Escucha SOLO en 127.0.0.1:3070; **ninguna app lo
llama** (uso manual de calibración). Deudas menores: sin cap de tamaño de upload antes de `read()`,
y `_capacidad_pdf` importa módulos completos para probarlos (las demás usan `find_spec`).

### 4.5 Evidencia versionada

`docs/investigacion/pp-doclayout/*.json` (1.939 L): citados por 2 notas de investigación y por los
comentarios fuente de layout-core como procedencia del port. Ningún código los lee. **NO regenerables
(el GT es la prueba de 19/19) — no borrar.**

---

## 5. Duplicación real vs doctrinal (medida por `scripts/inventario.ts`)

**Real (candidata a unificación, ver plan P1):**

| Par | Funciones idénticas | Ubicación |
|---|---|---|
| deteccion-quad studio ↔ tamiz | `areaDeQuad`, `conTimeout`, `punto`, `tri` (+ núcleo de detección compartido) | apps/molde-studio/src/lib/molde/deteccion-quad.ts ↔ apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts ↔ core/image-processor.ts:222-224 |
| `dirUploads` | ruta uploads | api/ocr/route.ts:52 ↔ api/upload/route.ts:63 |
| `urlAbsoluta` | resolución de worker URL | ocr-tesseract.ts:37 ↔ bridge/ocr-worker.ts:17 |
| mock de canvas | ~10 funciones (alloc/createImageData/getContext/...) | canvas-falso.ts ↔ recorte-tinta-bw.test.ts ↔ arnes-geometrico.test.ts |
| logger | contrato igual, política distinta | apps/tamiz/src/lib/logger.ts (23 L) ↔ scanner-core/dominio/logger.ts (119 L) |
| desenlace de auto-guardado | 3 copias | store/index.ts:69-118 ≈ store/edicion.ts:119-157 ≈ store/index.ts:513-538 |
| `conRecuperacion` | reset de worker | ocr-client.ts:112-129 ↔ ocr-tesseract.ts:113-129 |
| mediana | 4 copias | engine:1650/:3738, perfil.ts:157, rubrica.ts:156 |
| `clamp01` | 3 copias (una doctrinal por worker-URL) | dla-onnx/worker.ts:432, layout-core/geom.ts:45, declaracion-resumen.ts:34 |

**Doctrinal (NO fusionar — ya decidido con medición):** gemelos warp fallback-canvas↔homografia
(`dist` aparece como idéntica pero las semánticas de muestreo difieren), MESES respaldos↔engine,
las 4 IoU, shims de Studio, `bridge/ocr`↔`ocr-proveedor`, `core/quality`↔`core/calidad`,
`comoXYXY` (copia de paridad en test), puente/↔bridge/, `edicion.ts` y `envio.ts` homónimos de
tamiz (concerns distintos).

---

## 6. Lógica a mejorar (consolidado con file:line)

**Prioridad funcional (afecta comportamiento hoy):**

1. `apps/tamiz/src/lib/documento/bridge/estructura.ts:34` — el gate estructural evalúa con `moldeActivo()`; el veredicto de molde corre con el molde IDENTIFICADO. Un acta identificada sin molde activo se salta el gate. Alinear la fuente.
2. `apps/tamiz/src/lib/documento/core/motion-stabilizer.ts:15-34` — `requestMotionPermission` nunca se llama: en iOS 13+ el gate de quietud es no-op silencioso. Cablearlo desde el gesto del obturador o documentar el no-op.
3. `apps/molde-studio/src/app/api/*/route.ts` — los 4 GET sin try/catch (`moldes/route.ts:8`, `moldes/[id]/route.ts:9`, `pruebas/route.ts:23`, `pruebas/[id]/route.ts:8`) devuelven 500 crudo fuera del contrato `{error}`.
4. `apps/molde-studio/src/lib/molde/resumen-editor.ts:35` — identidad del motor hardcodeada; si cambia el sidecar, el resumen del editor diverge en silencio.
5. `apps/molde-studio/src/lib/ocr/pdf-client.ts:27` — worker de pdf.js desde CDN jsdelivr: sin red, los PDF fallan. Vendorizar en `preparar-ocr.mjs` alinea con la doctrina offline.

**Prioridad de robustez/rendimiento:**

6. `EditorTab.tsx:876-896` — doble validación al guardar (el store ya valida): delegar y conservar el spinner.
7. `EditorTab.tsx:196-199` y `VerificacionTab.tsx:439` — `JSON.stringify(molde)` por render para el «sucio»: memoizar por versión del molde.
8. `apps/tamiz/src/lib/documento/store/index.ts:213` — guard con condición redundante; `:238` `maxIntentos: 3` duplica el default del bridge (`?? 3`, real-core-bridge.ts:599).
9. `ScanView.tsx:347` y `:993-1013` — mezcla de escalas 0-1/0-100 de `SHUTTER_SCORE` tres veces; usar `SHUTTER_SCORE_VISOR` (hoy muerto) o helper `pct()`.
10. `apps/tamiz/src/lib/documento/store/envio.ts:118` — `return {online:true}` residual que ya no significa nada.
11. `pipeline-recorte.ts:51` — `_quadOrigen` recibido y sin uso.
12. `real-core-bridge.ts:183-202` vs `:245-263` — emisión de PerfActa duplicada; extraer `emitirPerf()`.
13. `lib/repo.ts:119-124` — toast desde la capa de datos; devolver `{total}` y que la UI decida.
14. `importar-chandra.ts:585-588` — `sugerirObligatorio` dos veces por celda.
15. `dla-onnx/src/worker.ts:361-367` — ternario con ambas ramas iguales; `:420` parámetro `S` sin uso.
16. `lib/molde/auditoria.ts:111-125` — `lineasQueMatchean` reordena y normaliza por iteración; cacheable por (ventana, objetivo).
17. `veredicto-campo.ts:150-155` — mover `lectura_inferida`/`lectura_repetida`/`rescate_sin_corroborar` a `BANDERAS_NO_LECTURA` (tarea ya declarada en el propio archivo; cambia veredictos: va con medición delante).

---

## 7. Riesgos para agentes (consolidado)

1. **Citas por file:line caducan solas**: AGENTS.md raíz cita `worker.ts:429` (la `iou` está en 452), `verificar-impresos.ts:143` (createRequire en 257), `universal-engine.ts:2126` (`IOU_COLISION` en 2984); `respaldos.ts:254` y `veredicto-campo.ts:22-30` citan líneas del engine ya movidas. Citar por símbolo.
2. **El orden del pipeline es contrato**: `aplicarRespaldos` ANTES de validaciones (:5445), `endurecerRescateSinCorroborar` DESPUÉS (:5477), `endurecerLecturaInferida` por página (:5360) — documentado en OTRO archivo (respaldos.ts:253). Mover un paso rompe reglas 2/7 sin error de compilación.
3. **Mutación in-place** de `ResultadoCampoUniversal` en proyectarPorArnes/aplicarEscalonTinta/marcarColisiones/aplicarRespaldos: copiar resultados entre pasos rompe el diff forense.
4. **Nombres-trampa**: `autoría.ts` (con í), `envio`/`edicion` ×2 en tamiz con concerns distintos, dos conceptos distintos llamados «sidecar» (archivos OCR vs servicio Python).
5. **Interruptores de entorno**: `NEXT_PUBLIC_STATIC`, `X_API_TOKEN`, `UPLOADS_DIR`, `NEXT_PUBLIC_DLA_*` — mismo código, comportamiento distinto por build.
6. **Dos motores y dos capas en Studio**: editor=LiteRT+sidecar por motor; corrida=Tesseract+cola. Mezclar calibraciones es el error de dominio más probable.
7. **data-testids son contrato de entrega** (VerificacionDocumental.tsx:356): renombrarlos rompe entregas silenciosamente.
8. **Orden de hooks = contrato** en ScanView.tsx:261-268; **lectura de estado tras awaits** (index.ts:456-462 documenta el bug ya corregido — no re-deestructurar al inicio).
9. **Censo cerrado de banderas**: `banderas` es `string[]` sin tipar; el test es la única red.
10. **CAMBIOS.md y lessons son changelog**: citar «aparece en un .md» como referencia viva da ~70% de falsos positivos.
11. **Escrituras protegidas**: `scripts/empresa/verificar.ts` y `gestor/ciclo.ts` corren SECO sin `--db`/`EMPRESA_ESCRIBIR=1` — no pasar flags de escritura por costumbre.
12. **`canvas-falso.ts` es arnés de test** viviendo en el dir de producción: no importarlo desde apps.
