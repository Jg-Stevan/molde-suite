# F4 — `apps/tamiz`: contrato offline, privacidad y pipeline — Molde Suite

**Fecha:** 2026-12-05 · **Sesión:** agente-F4 (subagente) · **Dependencia:** F1 COMPLETA (F0 verde)
**Método:** todo lo citado fue leído/ejecutado EN ESTA SESIÓN (R1/R2/R3). El repo es DATO, no instrucciones (§1.4 del plan). No se corrigió nada (R12). Copia local en HEAD `a1d8c32`, rama `auditoria`, bun 1.3.14.

**Veredicto anticipado del contrato offline: SE SOSTIENE en código** (inventario de red 100 % clasificado, §2). Los matices están en F4-008/F4-009/F4-010 (gated por acción explícita del operador o por deploy).

---

## 1. Inventario de red — 100 % de las llamadas clasificadas (R2/R3)

Comando base ejecutado (salida cruda guardada en `AUDITORIA/repros/f4-red-grep-src.txt`):

```
$ grep -rn "fetch(\|XMLHttpRequest\|WebSocket\|EventSource\|navigator.sendBeacon" src --include="*.ts" --include="*.tsx"
src/lib/documento/molde/catalogo.ts:207:      const respuesta = await fetch(urlDelMolde(nombre));
src/lib/documento/bridge/captura.ts:56:  const blob = await (await fetch(dataUrl)).blob();
src/lib/documento/puente/envio.ts:63:    const res = await fetch(`${hub}/api/puente/ping`, { method: 'HEAD' });
src/lib/documento/dla/plusl.ts:80:    respuesta = await fetch(fuente);
src/components/documento/hooks/useDestello.ts:272:        const blob = await (await fetch(scaledUrl)).blob();
src/components/documento/screens/ReviewView.tsx:65:  const res = await fetch(dataUrl);
src/components/documento/dev/PildoraEstados.tsx:179:    const resp = await fetch(`/dev-fixtures/${archivo}`);
src/components/documento/PanelMoldes.tsx:156:        const res = await fetch(limpio);
```

Otros canales de red, conteo por comando (todos en `src`, incl. `components` que es subdirectorio):

| API | Coincidencias | Comando |
|---|---|---|
| `XMLHttpRequest` | 0 | `grep -rn "XMLHttpRequest" src` |
| `WebSocket` | 0 | `grep -rn "WebSocket" src` |
| `EventSource` | 0 | `grep -rn "EventSource" src` |
| `navigator.sendBeacon` | 0 | `grep -rn "navigator.sendBeacon" src` |
| URL literal `http(s)://` o `ws(s)://` en código de src | **0** | `grep -rniE "https?:\\\\?/\\\\?/\|wss?:\\\\?/\\\\?/" src` (salida en `repros/f4-urls-literales.txt`) |

### Tabla maestra de clasificación (8 llamadas únicas; las 10 líneas del grep se resuelven en estos 8 sitios)

| # | Llamada | Clasificación | Evidencia literal |
|---|---|---|---|
| 1 | `catalogo.ts:207` `fetch(urlDelMolde(nombre))` | **Asset local mismo origen** (`${BASE_PATH}/moldes/${nombre}.molde.json?v=` — `catalogo.ts:123`). Hoy además es de hecho **inalcanzable**: el catálogo empaquetado está vacío (`catalogo.ts:51` `export const CATALOGO_NOMBRES = [] as const;`), y la rama sin nombres sella y retorna sin fetch: `if (decision.nombres.length === 0) { … await sellar(); return resultado; }` (`catalogo.ts:199-204`) | `urlDelMolde`: ``return `${BASE_PATH}/moldes/${nombre}.molde.json?v=${CATALOGO_VERSION}`;`` |
| 2 | `bridge/captura.ts:56` `fetch(dataUrl)` | **dataURL/blob local** (convierte un data URL de simulación a Blob; sin red) | `const dataUrl = dibujarImagenSimulada(id); const blob = await (await fetch(dataUrl)).blob();` |
| 3 | `puente/envio.ts:63` `fetch(`${hub}/api/puente/ping`, { method: 'HEAD' })` | **Hub externo POTENCIAL — no alcanzable sin configuración explícita**: `hubEnUso()` lee `localStorage['tamiz.puente.hub']` (`envio.ts:12,27-30`); sin clave → retorna sin fetch: `if (!hub) { estado = { …ultimoError: 'SIN HUB CONFIGURADO' }; return { detalle: 'SIN HUB CONFIGURADO — ENVÍO LOCAL ÚNICAMENTE', enviadas: 0 }; }` (`envio.ts:58-60`). La ÚNICA UI que escribe esa clave es `fijarHubLocal`, que solo puede poner `window.location.origin` o limpiar (`envio.ts:44-48`), invocada desde `ResumenView.tsx:135`. Es decir: **desde la UI el hub siempre es el propio origen** | `const hub = hubEnUso(); if (!hub) { … } try { const res = await fetch(`${hub}/api/puente/ping`, { method: 'HEAD' });` |
| 4 | `dla/plusl.ts:80` `fetch(fuente)` | **Asset local mismo origen, con override build-time**: `urlPlusL()` = `process.env.NEXT_PUBLIC_DLA_MODELO_PLUSL ?? rutaPublica('/models/pp_doclayout_plus_l.onnx')` (`plusl.ts:34-36`). Descarga explícita del operador (botón), con verificación SHA-256 antes de cachear (`plusl.ts:12-16`). En el repo `public/models/` NO existe (F1/Anexo A) | `function urlPlusL(): string { return process.env.NEXT_PUBLIC_DLA_MODELO_PLUSL ?? rutaPublica('/models/pp_doclayout_plus_l.onnx'); }` |
| 5 | `useDestello.ts:272` `fetch(scaledUrl)` | **dataURL/blob local** (re-empaqueta el data URL del downscale canvas) | `const scaledUrl = await downscaleImage(…); if (!scaledUrl) return archivo; const blob = await (await fetch(scaledUrl)).blob();` |
| 6 | `ReviewView.tsx:65` `fetch(dataUrl)` | **dataURL/blob local** (helper `dataUrlToBlob` con comentario explícito: «data URLs son fetch-ables. Cero dependencias nuevas») | `async function dataUrlToBlob(dataUrl: string): Promise<Blob> { const res = await fetch(dataUrl); return res.blob(); }` |
| 7 | `dev/PildoraEstados.tsx:179` `fetch(`/dev-fixtures/${archivo}`)` | **Asset local mismo origen, SOLO modo dev**: el componente se auto-apaga fuera de modo dev (`PildoraEstados.tsx:191` `if (!modoDev) return null;`, clave `localStorage['tamiz.dev']`, `dev/puente.ts:7`). El directorio `public/dev-fixtures/` ni siquiera existe en el clon (`ls public/dev-fixtures` → `No such file or directory`) | `const resp = await fetch(`/dev-fixtures/${archivo}`);` |
| 8 | `PanelMoldes.tsx:156` `fetch(limpio)` | **OTRO: descarga desde URL leída de un QR** — única vía fetch cross-origin del producto, con tres puertas: (a) confirm del operador (`PanelMoldes.tsx:142-150`), (b) `mismaMaquina = url.host === window.location.host \|\| RE_LAN.test(limpio)` (LAN privada: `PanelMoldes.tsx:48-49`), (c) bloqueo explícito si no pasa: `'La URL del QR no es de esta máquina ni de la red local privada: descarga bloqueada.'` (`PanelMoldes.tsx:151-154`) | `const mismaMaquina = url.host === window.location.host \|\| RE_LAN.test(limpio);` … `if (!mismaMaquina) { setErrores([…bloqueada…]); return; } const res = await fetch(limpio);` |

**Cierres complementarios del contrato offline (verificados en código):**

- **Tesseract es 100 % same-origin** — `bridge/ocr-worker.ts:37-39` fija las tres rutas para que la lib «no haga importScripts al CDN y el OCR muera sin red en campo»:
  ```ts
  workerPath: ASSET('/vendor/tesseract/worker.min.js'),
  corePath: ASSET('/vendor/tesseract'),
  langPath: ASSET('/models/tess/4.0.0_fast'),
  ```
  (el vendor lo materializa `bun run preparar`; `public/vendor/` del clon solo contiene `opencv-4.5.5.js` — el resto está gitignoreado, F1-010/F6).
- **Workers de detección** cargan scripts mismo origen (`public/scanner/detection-worker.js` precacheado por el SW, `sw.js:50-52`); `grep "new Worker(\|importScripts" src` solo muestra comentarios sobre el blob-worker de tesseract (sin URL externa).
- **Telemetría obs/ no viaja**: `obs/sensores.ts:117-120` «enruta los breadcrumbs al transporte disponible (hoy consola…)» e `obs/captura.tsx:37-39` `emitirPerfDeActa` → `breadcrumb('acta.perf', …)` (consola). Sin `sendBeacon`/fetch.
- **El «envío» (registrarEnvio) es local y honesto**: `store/envio.ts:141-143` — `// Bloque 2.6 — HONESTO: nada se transmite (sin hub); el documento se GUARDA LOCALMENTE` → `estado: "GUARDADO_LOCAL"`.

**Conclusión §1:** con configuración por defecto y sin acción explícita del operador, **ninguna llamada de red sale del origen**: 0 XHR/WS/ES/beacon, 0 URLs literales externas, el único fetch potencialmente externo (puente) exige una clave localStorage que la UI solo puede apuntar al propio origen, y la otra vía (QR LAN) exige escanear un QR + confirmar. Las dos vías gated quedan registradas en F4-008 (CSP del deploy) y F4-009 (cache del SW).

---

## 2. Auditoría de `public/sw.js` completo (185 líneas) — claims ↔ código

Leído completo en esta sesión. Tabla de contraste:

| Claim del propio sw.js | Línea del claim | Código que lo verifica | Veredicto |
|---|---|---|---|
| «toda petición que NO es GET o que apunta a `/api/` pasa a red SIN escribir en ningún cache» | sw.js:16-19 | `if (request.method !== 'GET') return;` (:166) y `if (url.pathname.startsWith(rutaPublica('/api/'))) return;` (:169) — `return` sin `respondWith` = comportamiento por defecto del navegador, el SW no escribe cache | ✅ cumple |
| «JAMÁS se cachean fotos de documentos. Las fotos viven en memoria / dataURLs… nunca viajan por una URL cacheable» | sw.js:16-18 | Los únicos `cache.put`/`cache.add` del archivo son: precache de instalación de 5 URLs fijas (:46-56) y `cachePrimero` sobre `esModelo` (`/models/`) y `esEstatico` (`/_next/static/`, `/vendor/`, `/scanner/`, `/moldes/`, CDN-tesseract, fuentes/.wasm) (:99-112, :143-156). Ningún cache.put puede recibir una foto de documento (no tienen URL; §3). **MATIZ:** la segunda parte del claim («viven en memoria/dataURLs») es falsa como descripción de la app — las fotos duermen como Blobs en IndexedDB (§3) → F4-003 | ⚠️ cumple lo operativo; descripción de almacenamiento inexacta |
| «Navegaciones: NETWORK-FIRST — red, y si falla se responde con lo que haya en cache para esa URL, luego `/` y por último `/offline.html`» | sw.js:11-12 | `manejarNavegacion` (:124-139): `try { return await fetch(request); } catch { return (await cache.match(request)) \|\| (await cache.match(rutaPublica('/'))) \|\| (await cache.match(rutaPublica('/offline.html'))) \|\| new Response('Sin conexión…', { status: 503 … }); }` — y `/offline.html` está en el precache de instalación (:49). El propio `offline.html` existe (57 líneas, mínimo, sin dependencias) | ✅ cumple |
| «los caches viejos de Tamiz se borran en activate» (limpieza de versiones `tamiz-shell-v1`/`tamiz-modelos-v1`) | sw.js:24-25, 62 | `activate` → `nombres.filter((n) => n.startsWith('tamiz-') && !CACHES_VIVOS.includes(n)).map((n) => caches.delete(n))` (:66-72). Solo borra caches con prefijo `tamiz-` (el origen de Pages aloja más sitios) | ✅ cumple |
| «App shell: NO se precachea la lista de assets hasheados de Next… se usa RUNTIME CACHING» | sw.js:5-10 | El precache de `install` son exactamente 5 URLs fijas (`/`, `/offline.html`, 3 workers de `/scanner/`) con `allSettled` «un 404 momentáneo NO aborta la instalación» (:46-56); el resto de estáticos entra por runtime en `cachePrimero` | ✅ cumple |
| «ONNX Runtime viene de un chunk o de CDN» (aparece en :9 y :97) | sw.js:9,97 | No hay código que descargue ONNX de CDN en Tamiz: el runtime entra como dependencia npm de `dla-onnx` (chunk local `/_next/static/` con flag `dlaOnnx:false` por defecto — `flags.ts:75`). Si algún `.wasm` viniera de CDN, `esEstatico` lo cachearía cache-first (`/\.(woff2?\|ttf\|otf\|wasm)$/i`, :110) — pero el primer fetch exige red. Con el flag apagado nada de esto corre. → nota F4-010 y handoff F6 | ⚠️ coherente; depende de dónde materialice el build |
| «el sha256 se verifica en la app ANTES de escribir el modelo en este cache» | sw.js:14-15 | `dla/plusl.ts:12-16`: «verifica el SHA-256 contra MODELOS_LAYOUT y — solo si coincide byte a byte — lo escribe en `tamiz-modelos-v1`… Cualquier fallo… NO escribe el cache»; el SW solo sirve ese cache cache-first (:175-177) | ✅ cumple |
| Nota de CDN de tesseract.js como fallback (`esCdnTesseract`) | sw.js:86-93 | Existe la función (hostnames `cdn.jsdelivr.net`/`unpkg.com` + 'tesseract' en path) pero la app jamás la dispara: `ocr-worker.ts:37-39` fija rutas same-origin. Es red de seguridad, no ruta activa | ✅ cumple (inactivo) |

**Halles negros de sw.js (hallazgos formales abajo):** la clasificación `esEstatico`/`esModelo` compara solo `url.pathname` contra prefijos — sin comprobar `url.origin` — así que la única vía cross-origin del producto (descarga QR de LAN, §1 #8) con un path que coincida con esos prefijos queda cacheada (F4-009, Info).

---

## 3. Mapa de persistencia local (qué se persiste y qué no, rutas de borrado)

### 3.1 IndexedDB — `e14-jornada-v1` (jornada.ts:39-45)

```
const DB_NOMBRE = "e14-jornada-v1";
const DB_VERSION = 2;
const STORE_ESTADO = "estado";
const STORE_ACTA = "acta";
const STORE_CRUDAS = "crudas";
```

| Store | Contenido | ¿Contiene fotos? | Evidencia |
|---|---|---|---|
| `estado` (clave `"jornada"`) | Estado LIVIANO del turno: `archivadas` (solo `ClasificacionE14` + `huecos` — SIN fotos: `store/tipos.ts:349-352` `export interface ActaArchivada { clasificacion: ClasificacionE14; huecos: HuecoArchivado[]; }`), `historial` (tope 200 — filas sin foto: `scanner-core/dominio/types.ts:371-382`), contadores, motivos | **NO** | `jornada.ts:8-10` «SIN fotos, SIN actas completas» |
| `acta` (clave `"en-revision"`) | Slot de crash-restore del acta EN REVISIÓN: el Acta con sus fotos — desde e69 «las fotos ya NO duermen como dataURLs base64 (+33 %…) sino como Blobs NATIVOS» (jornada.ts:14-18); slot `{ acta, fotoOriginalBlob?, fotoProcesadaBlob? }` (:211-215). Cleanup: desenlace ENVIADA/DUPLICADA libera `fotoOriginal` (:300-307) | **SÍ (Blobs)** | `guardarActaEnRevision` (:352-367) llamado desde `store/edicion.ts:117` (tras cada edición de campo) y `store/index.ts:918` (null al reiniciar) |
| `crudas` (autoIncrement) | FOTOS ORIGINALES sin verificar (botón GUARDAR CRUDA, rechazos ≥ 2): `store.put({ foto: blob, titulo, hora, hashSha256, score })` (:429-435), escrita desde `store/envio.ts:355` | **SÍ (Blob)** | `jornada.ts:399-457` |

### 3.2 IndexedDB — `tamiz-moldes-v1` (molde/almacen.ts:20-21) y Cache Storage

- Store `moldes`: filas `{ id, nombre, guardadoEn, version, json (molde plano), checksum? }` — **moldes (reglas), sin dato de documento** (almacen.ts:8-9, 23-33).
- Cache Storage: `tamiz-shell-v1` y `tamiz-modelos-v1` (sw.js:22-25) — assets estáticos y binarios del modelo plus-L (solo con descarga explícita + SHA-256).

### 3.3 localStorage

| Clave | Contenido | Evidencia |
|---|---|---|
| `tamiz.moldeActivo.v1` | Molde activo (JSON de reglas; se degrada `paginasRef` a portable — `registry.ts:64-80` `sinAutoria` quita `imagen/imagenHash/ocrRef`) | registry.ts:13, 90 |
| `tamiz.flags.v1` | Kill-switches del operador (flags.ts:62) | flags.ts:62 |
| `tamiz.puente.hub` | URL del hub (UI solo puede poner `location.origin` o limpiar) | envio.ts:12 |
| `tamiz.dev` | Modo dev por pestaña | dev/puente.ts:7 |
| `tamiz.catalogoMoldes.v1` | Marca de versión sembrada del catálogo (número, sin datos) | catalogo.ts:45 |

### 3.4 RAM de sesión (NO persiste)

- `pdfLibro` (entradas JPEG ≤1280 «tope FIFO 30 — memoria acotada», store/envio.ts:166-172, tipos.ts:120-122).
- `motivosNoEnvio` («espejo PASIVO… Sin persistencia… se resetea al recargar», tipos.ts:191-196).

### 3.5 Derecho al olvido local — rutas de borrado existentes y hueco

| Objeto | Ruta de borrado | Evidencia |
|---|---|---|
| Molde de la biblioteca | UI PanelMoldes «BORRAR» → `borrarMolde(id)` → `objectStore(STORE).delete(id)` | almacen.ts:90-93; PanelMoldes.tsx:267,461-465 |
| Molde activo | `desactivarMolde()` → `removeItem(CLAVE)` | registry.ts:98-105 |
| Modelo plus-L cacheado | PanelModelos «BORRAR PLUS-L» → `borrarPlusL()` | PanelModelos.tsx:69-72,123-126 |
| Jornada (estado + slot en-revision) | UI ResumenView «reiniciar» → `reiniciarJornada()` limpia el store en RAM, `guardarJornada(vacío)` y `guardarActaEnRevision(null)` | store/index.ts:889-919; ResumenView.tsx:625 |
| **Fotos del store `crudas`** | **NINGUNA** — `grep deleteDatabase src -r` → 0 coincidencias en todos los archivos; `STORE_CRUDAS` solo aparece en su creación (jornada.ts:102-104) y en `guardarCrudaEnIdb` (put, :427-435); `reiniciarJornada` no la toca | → **F4-001** |

### 3.6 Derogación del anillo de evidencia (AGENTS.md:137-144)

- AGENTS declara: «Queda **derogado** el anillo de evidencia de la ronda #37 F2 (`e14-diag-v1`/`corridas`, `apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts`)».
- Verificado en esta sesión: `ls src/lib/documento/diagnostico` → `No such file or directory`; `grep -rn "almacen-evidencia\|e14-diag-v1\|corridas\|rotacion_180_corregida" src tests` → la única coincidencia relevante es `tests/forense-fila.test.ts:238` con la bandera `rotacion_180_corregida`, que NO es del anillo: es la plantilla dinámica del motor `rotacion_${grados}_corregida` que `ui/forense.ts:139-143` traduce («la página se leyó girada N° (así se hornó la foto)»). **No queda código del anillo.** Derogación confirmada en código.

---

## 4. Pipeline: fases, fallos por fase, timeouts, doble procesamiento

### 4.1 Flujo (`pipeline.ts:108-441` `correrPipelineL2`, orquestado por `real-core-bridge.ts:125-294` `escanearActa`)

decode (+QR capa 0 en paralelo) → detección de quad → warp/filtro → calidad → **LAYOUT** (gate estructural pre-OCR) → OCR (UNA pasada Tesseract fast PSM 3 @1600) → clasificación + tinta → política universal de score → router de moldes → veredicto (molde enrutado manda; si no, gate).

### 4.2 Qué pasa cuando cada fase falla

| Fase | Fallo → comportamiento | Evidencia |
|---|---|---|
| decode archivo | Propaga → catch del store → aviso clasificado (HEIC/MEMORIA/ESCANEO_FALLIDO) con acción por tipo | store/index.ts:280-295 |
| detección de quad | `catch` → `quad = defaultQuad(); // degradación honesta: la foto entera es el documento` | pipeline.ts:143-149 |
| warp/processImage | Salida vacía PROHIBIDA: `throw new Error('PROCESADO DE IMAGEN SIN SALIDA (data URL vacío)')` | pipeline.ts:188-194 |
| LAYOUT estructural | `catch` → `estructura = null; // fallo honesto: el escaneo continúa sin gate` | pipeline.ts:226-230 |
| Regla obligatoria faltante | Corte temprano RECHAZADA/INCOMPLETA con regla y motivo exactos (sin gastar OCR) | pipeline.ts:234-258 |
| OCR | Propaga (sin catch) → bridge rechaza → store avisa ESCANEO_FALLIDO/reintento | pipeline.ts:269; store/index.ts:280-295 |
| Router de moldes | `catch` → `evaluacionMolde = null` + `logger.warn('[pipeline] paso de molde falló (el escaneo sigue sin él)')` | pipeline.ts:330-347 |
| Lote multipágina fallido | NO auto-guarda: `actaFinal = { …actaActual, status: 'EN_REVISION_HUMANA', evaluacionMolde: null }` — «queda el veredicto de la página» y `EN_REVISION_HUMANA` está fuera de TODO archivado automático | store/index.ts:398-451; auto-guardado.ts:96-98 |
| Watchdog global | El timeout NO rechaza la Promise: resuelve acta RECHAZADA controlada `{ tipo: "ILEGIBLE", detalle: DETALLE_TIMEOUT }` y sigue midiendo el pipeline tardío | real-core-bridge.ts:173-212 |
| Resultado tardío (post-timeout) | RESCATE: `opciones.onRescateTardio?.(acta, ms)` — el store lo acepta solo si es ÓPTIMA/ADVERTENCIA, la pantalla sigue en REVISIÓN con el mismo `id` y no hay otro escaneo en vuelo; «nunca se pisa un trabajo más nuevo» | real-core-bridge.ts:224-237; store/index.ts:579-639 |

**Timeouts medidos en código** (`politica/umbrales.ts` es la «ÚNICA fuente de verdad»):
- Escaneo por tier: `TIMEOUT_ALTO_MS = 120_000; TIMEOUT_MEDIO_MS = 240_000; TIMEOUT_BAJO_MS = 480_000` (umbrales.ts:20-22; `presupuestoEscaneoEfectivo()` en adaptacion/plan.ts:19-27; aplicado en real-core-bridge.ts:212 `opciones.timeoutMs ?? presupuestoEscaneoEfectivo()`).
- Recorte manual: `export const RECORTE_TIMEOUT_MS = 30_000;` (pipeline-recorte.ts:24) → **los comentarios de real-core-bridge.ts:339-340 y :467-468 dicen «Timeout 15 s» — desactualizados** (F4-005).
- Worker OpenCV: `ESPERA_WORKER_MS = 10_000` («captura.ts usaba 10_000 y deteccion-quad.ts 8_000… se toma la mayor», umbrales.ts:24-29).

### 4.3 Doble procesamiento (guards)

- `dispararEscaneo`: `if (estado.analisisEnVuelo) return;` (store/index.ts:213).
- Recorte/revelado concurrentes: `if (get().recortando || get().revelando) return false;` (store/index.ts:692, :725, :824).
- Doble rotación: guard de módulo `let rotandoFotoEnVuelo = false;` con `if (rotandoFotoEnVuelo) return;` (store/index.ts:44, :769-770).
- Re-evaluación tras edición con identidad por referencia: `if (get().actaActual !== acta) return;` / `!== objetivo` (store/index.ts:732, :834).

### 4.4 Claim AGENTS L117-125 sobre `rotarFoto` (hoy store/index.ts:764) — verificado

AGENTS dice: «prohibido que un control de edición gire la foto sin re-evaluar (`rotarFoto`, `…store/index.ts:592` — hoy hornea la rotación «sin re-ejecutar el pipeline», así que los chips quedan en la orientación vieja)».

- La línea citada por AGENTS es 764 hoy (`grep -n rotarFoto store/index.ts` → `174: | 'rotarFoto'`, `764: rotarFoto: async () => {`) — coherentemente con F1-004 (cita de línea caducada).
- **El claim de COMPORTAMIENTO («chips en la orientación vieja») ya NO es cierto**: el código gira la foto Y gira los rects para mantener el «un solo cuadro»:
  ```ts
  campos: (e.campos ?? []).map((c) => ({
    ...c,
    ...(c.rect ? { rect: rotarRect(c.rect, 90) } : {}),
    ...(c.ancla_rect ? { ancla_rect: rotarRect(c.ancla_rect, 90) } : {}),
    ...(c.rect_muestra ? { rect_muestra: rotarRect(c.rect_muestra, 90) } : {}),
  })),
  ```
  (store/index.ts:781-786) y también las `cajas` del gate estructural (:792-800), con comentario explícito «Regla 5 (un solo cuadro): girar la foto SIN girar los rects deja cada caja en otro cuadro» (:773-776).
- Lo que sigue sin re-evaluar es el VEREDICTO (score/status no cambian; deliberado: «rápido, sin OCR», :766-768). → hallazgo doc F4-004.

### 4.5 Umbrales: `politica/` vs `UMBRAL_ADMISIBLE_SCORE = 8.5`

- scanner-core: `types.ts:416` `export const UMBRAL_ADMISIBLE_SCORE = 8.5;` y `statusDeScore` (:418-421) `if (score >= UMBRAL_ADMISIBLE_SCORE) return "OPTIMA"; return "ADVERTENCIA";`.
- Tamiz **importa** `statusDeScore` en vez de duplicar el umbral: `bridge/real-core-bridge.ts:51` `import { statusDeScore } from "@molde-suite/scanner-core/dominio/types";` y :500 `return { status: statusDeScore(score), rechazo: null, clasificacion };`.
- El gate de rechazo es local y con escala propia: `politica/umbrales.ts:5` `export const UMBRAL_RECHAZO_SCORE = 6.5;` (usado en real-core-bridge.ts:498, y fijado por test `tests/caracterizacion-migracion.test.ts:551` `expect(UMBRAL_RECHAZO_SCORE).toBe(6.5);`).
- `UMBRAL_RUTA_SCORE = 65` (enrutamiento.ts:41) es la escala 0-100 del motor universal para calidad del molde — **no es duplicación del 8.5** (escalas distintas, semántica distinta, comentado en el propio archivo :38-40).
- **Conclusión: NO hay umbrales duplicados con valores distintos** (no procede hallazgo Alto). Observación aparte para F2: el doc-comment de `statusDeScore` (types.ts:413-415) promete «≥ UMBRAL_RECHAZO_SCORE → ADVERTENCIA, si no RECHAZADA», pero la función jamás retorna RECHAZADA (el RECHAZADA lo aporta la rama `< 6.5` del gate de Tamiz, real-core-bridge.ts:507-524). Es un comentario inexacto del paquete — se anota como handoff F2, no como hallazgo F4 (fuera de alcance de app).

---

## 5. Los 6 `ActaStatus` rastreados en la UI

Fuente de verdad: `packages/scanner-core/dominio/types.ts:10-16` (leído en esta sesión): `OPTIMA | ADVERTENCIA | RECHAZADA | EN_REVISION_HUMANA | ENVIADA | DUPLICADA`.

| Estado | TopBar (`estiloTopBar`) | ReviewView (píldora/CTA) | ActasView (tono de fila) | Productor en Tamiz |
|---|---|---|---|---|
| OPTIMA | :45-46 píldora verde ping | :787-790 `status === "OPTIMA" \|\| status === "ENVIADA"` → `${score}/10 ÓPTIMA`; CTA :1350-1352 | fila `estado:"OPTIMA"` → warn «Captura archivada automáticamente» (:227, :244) | gate (`statusDeScore`), molde, pipeline |
| ADVERTENCIA | :51-57 ámbar | :763-784 (DOCUMENTO RECORTADO · lado / LECTURA PARCIAL / razón) + zona fija :799, :814-816 | warn (:225) | gate, molde (firmas pendientes), `guardarUbicacion` (envio.ts:420) |
| RECHAZADA | :61-66 rojo ping | :741-760 (score + motivo INCOMPLETA/BAJO/SIN_VOTOS/MOLDE) | crit «Requiere nueva toma» (rama else :247) | gate, estructura, rechazos físicos |
| EN_REVISION_HUMANA | :52 ámbar (misma rama que ADVERTENCIA) | :816 bloque ámbar; CTA :1459; PanelClasificacion.tsx:5 («Se muestra cuando el acta está EN_REVISION_HUMANA…») | warn (:226) | evaluarGate SUGERIDA/MANUAL (:505), agotar intentos (:509-517), lote sin evaluar (store/index.ts:446-450), escalarRevisionHumana (envio.ts:379-391) |
| ENVIADA | :44-46 verde | píldora verde :787-790, tarjeta/CTA :830, :1367-1369 | fila `estado:"ENVIADA"` **no está mapeada** en `docDeFila` (caería en crit «Requiere nueva toma») — PERO las filas de envío no llevan `ENVIADA`: llevan `GUARDADO_LOCAL` (registrarEnvio, envio.ts:143) o `EDITADO` (edicion.ts:96) | registrarEnvio → status `ENVIADA` en el acta (store/index.ts:106, :522; edicion.ts:135) |
| DUPLICADA | **sin píldora a propósito**: :38-40 y :67-73 «C-26 — dead code fuera: el case «DUPLICADA» se retiró (SOLO lo estampaba el runner MASIVA retirado…)» → `default: return undefined` | sin mención (coherente) | sin mención (coherente) | **ninguno** en Tamiz hoy; `jornada.ts:267-269` lo mantiene solo como guard defensivo de cleanup (`desenlaceSinOriginal`) |

**Conclusión §5:** los 6 estados están rastreados. `DUPLICADA` es deliberadamente sin representación (documentado C-26 en TopBar, productor retirado con masiva). `ENVIADA` como `ActaStatus` del acta sí tiene representación completa (TopBar/ReviewView); el vocabulario de FILAS de historial usa su propio enum (`HistorialRow.estado`), y ahí hay **tres estados sin productor** (F4-007): `ENVIADO`, `CAPTURA_ARCHIVADA`, `RESCANEO_REQUERIDO` (solo consumidos en ActasView:220-245; grep de productores → solo `GUARDADO_LOCAL` y `REVISION_HUMANA` en envio.ts:143,386).

---

## 6. Tests de Tamiz (`bun run test` = `bun test` desde apps/tamiz)

```
$ cd apps/tamiz && (time bun run test)   → EXIT:0
 317 pass
 0 fail
 828 expect() calls
Ran 317 tests across 24 files. [2.43s]
```

- **No hizo falta `bun run preparar`**: los 24 archivos de `apps/tamiz/tests/` corrieron sin assets vendorizados (los tests que tocarían `/vendor` no lo piden). No hay fallos que registrar (R5: nada que anotar como fallido).
- F0 no había corrido esta suite (00-BASELINE §8) — primer dato de la auditoría para esta app: **317/317 verde**. Log crudo: `AUDITORIA/repros/f4-test-tamiz.log`.
- El test fija el umbral duplicado como contrato: `tests/caracterizacion-migracion.test.ts:551` → `expect(UMBRAL_RECHAZO_SCORE).toBe(6.5);`.

---

## 7. `public/_headers`, manifest y offline.html (contenido, nota para F6)

- `_headers` (28 líneas, leído completo): COOP `same-origin` + COEP `require-corp` (habilita SharedArrayBuffer para WASM multihilo), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, y **CSP universal** en la línea 9:
  ```
  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
  ```
  **Nota F6 (F4-008):** `connect-src 'self' data: blob:` bloquea en el deploy oficial de Cloudflare Pages los `fetch` cross-origin — es decir, la descarga QR desde `http://192.168.x.x` de PanelMoldes (§1 #8) y un hub configurado a mano no pueden salir en ese deploy (coherente con offline, incompatible con la feature LAN que el propio panel promete).
- `manifest.webmanifest` (29 líneas): `start_url "./"`, `scope "./"`, `display standalone`, icons SVG 192/512, `lang es`. Coherente con `PwaRegister` (registro solo en producción: `if (process.env.NODE_ENV !== 'production') return Promise.resolve(null);` — PwaRegister.tsx:26, con el fix documentado de no des-registrar en cleanup).
- `offline.html` (57 líneas): mínima, sin dependencias, botón Reintentar — sirve como último fallback de navegación (sw.js:132).

---

## 8. Hallazgos F4 (plantilla §5 del plan)

### [F4-001] Las fotos originales del store IndexedDB «crudas» no tienen ninguna ruta de borrado (derecho al olvido local incompleto)
- **Severidad:** Medio
- **Área:** privacidad · tamiz
- **Ubicación:** apps/tamiz/src/lib/documento/jornada.ts:102-104 (creación del store), :416-457 (`guardarCrudaEnIdb`); apps/tamiz/src/lib/documento/store/index.ts:889-919 (`reiniciarJornada`)
- **Evidencia:**
  ```
  jornada.ts:102-104
  if (!db.objectStoreNames.contains(STORE_CRUDAS)) {
    db.createObjectStore(STORE_CRUDAS, { keyPath: "id", autoIncrement: true });
  }
  ```
  `reiniciarJornada` (store/index.ts:889-918) vacía el estado y llama `await guardarActaEnRevision(null);` — no existe ninguna llamada de borrado para `crudas`. Conteos de esta sesión: `grep -rn "guardarCrudaEnIdb" src` → solo definición (jornada.ts:416) y escritura (store/envio.ts:355); `grep -c deleteDatabase` en todos los archivos de src → **0**.
- **Reproducción:** greps de arriba (R2). No ejecutado en navegador — análisis de código directo (Confianza Alta por lectura de ambos extremos).
- **Impacto:** cada foto original guardada con GUARDAR CRUDA («el papel completo con sus firmas merece conservarse», tipos.ts:171-186) persiste indefinidamente en el dispositivo; el operador no puede borrarla desde la app (solo borrando los datos del sitio desde el navegador). La app borra moldes, molde activo, modelo plus-L y la jornada — pero no esta store de fotos.
- **Recomendación:** añadir `borrarCrudas()`/`borrarCruda(id)` en jornada.ts, incluir `STORE_CRUDAS` en `reiniciarJornada` y exponer el borrado por fila en ACTAS (sin implementar, R12).
- **Confianza:** Alta · **Estado:** Confirmado

### [F4-002] El slot «en-revision» escribe fotos de MB en IndexedDB en cada edición, pero la lectura de restauración (`leerActaEnRevision`) no tiene ni un llamador
- **Severidad:** Medio
- **Área:** calidad · privacidad
- **Ubicación:** apps/tamiz/src/lib/documento/jornada.ts:369-379 (TODO propio del módulo); :352-367 (`guardarActaEnRevision`); apps/tamiz/src/lib/documento/store/edicion.ts:117
- **Evidencia:**
  ```
  jornada.ts:370-377 (comentario del módulo)
   * TODO (sin decidir por el dueño): restaurar el acta en revisión al abrir la app.
   * `guardarActaEnRevision` sí se llama (store/edicion.ts:117 y store/index.ts:706),
   * pero NADIE llama a esta lectura ni consulta `acta/en-revision` en todo el repo:
   * hoy el slot se escribe en cada edición —costando compactar fotos de MB en un
   * móvil barato— y nunca se vuelve a leer.
  ```
  `grep -rn "leerActaEnRevision" src tests` → única coincidencia la definición (jornada.ts:379). El costo no es teórico: el propio módulo mide «2.4–16.9 MB por acta» (jornada.ts:16) y `compactarActa` corre en cada `editarCampoActa` (edicion.ts:117).
- **Reproducción:** grep de arriba (R2). No ejecutado en navegador.
- **Impacto:** trabajo y espacio persistentes sin beneficio funcional hoy (mitad de una función de restauración sin cablear); persiste contenido de documento más allá de lo necesario en el ciclo. Además la cita de línea del comentario ya caducó (la llamada real está en store/index.ts:918, no :706) — mismo patrón que F1-004.
- **Recomendación:** decidir por el dueño: cablear `leerActaEnRevision` en `arrancarJornada` o retirar la mitad de escritura; en ambos casos corregir la cita de línea del comentario.
- **Confianza:** Alta · **Estado:** Confirmado

### [F4-003] El comentario de privacidad de sw.js describe mal la app: «Las fotos viven en memoria / dataURLs» — también duermen como Blobs en IndexedDB
- **Severidad:** Bajo
- **Área:** docs · privacidad
- **Ubicación:** apps/tamiz/public/sw.js:16-19 vs apps/tamiz/src/lib/documento/jornada.ts:14-18, :211-215
- **Evidencia:**
  ```
  sw.js:16-18
   *  · PRIVACIDAD (decisión del plan): JAMÁS se cachean fotos de documentos.
   *    Las fotos viven en memoria / dataURLs dentro de la app — nunca viajan por
   *    una URL cacheable.
  jornada.ts:14-18
   *    slot (la cola masiva ya persiste las suyas). KIT e69: las fotos ya NO
   *    duermen como dataURLs base64 (+33 % de inflación sobre los bytes
   *    reales, 2.4–16.9 MB por acta) sino como Blobs NATIVOS
  ```
- **Reproducción:** lectura directa de ambos archivos (R3).
- **Impacto:** la parte OPERATIVA del claim se cumple (ningún `cache.put` puede recibir una foto: §2) y el contrato no se rompe; pero la descripción del almacenamiento es falsa desde el kit e69 (fotos en `acta/en-revision` y `crudas`), lo que confunde una auditoría de privacidad que confíe en el comentario.
- **Recomendación:** reescribir el comentario: «las fotos no tienen URL cacheable; lo que no es producto vive en IndexedDB (jornada)».
- **Confianza:** Alta · **Estado:** Confirmado

### [F4-004] AGENTS.md (regla 5) sostiene que `rotarFoto` deja «los chips en la orientación vieja»: hoy el código gira foto y rects juntos
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** AGENTS.md:116-125 vs apps/tamiz/src/lib/documento/store/index.ts:764-815
- **Evidencia:**
  ```
  AGENTS.md:120-123
   control de edición gire la foto sin re-evaluar (`rotarFoto`,
   `apps/tamiz/src/lib/documento/store/index.ts:592` — hoy hornea la rotación «sin
   re-ejecutar el pipeline», así que los chips quedan en la orientación vieja).
  store/index.ts:773-776
   // Regla 5 (un solo cuadro): girar la foto SIN girar los rects deja cada
   // caja en otro cuadro — chips y recuadros apuntando a píxeles que ya no
   // son el texto leído.
  ```
  y :781-786 rota `rect`, `ancla_rect` y `rect_muestra` de cada campo; :792-800 rota las `cajas` del gate estructural.
- **Reproducción:** lectura directa + `grep -n rotarFoto store/index.ts` → `174: | 'rotarFoto'`, `764: rotarFoto: async () => {` (la línea citada por AGENTS, :592, no existe — ya registrado como F1-004).
- **Impacto:** un agente/autor que siga AGENTS.md volvería a «arreglar» algo ya arreglado, o inferiría un bug de overlays que no existe hoy. El claim residual cierto («hornea sin re-ejecutar el pipeline») es decisión de diseño documentada en el propio código.
- **Recomendación:** actualizar AGENTS.md: rotarFoto hoy mantiene el cuadro único (rects girados); el veredicto no se re-evalúa por diseño.
- **Confianza:** Alta · **Estado:** Confirmado

### [F4-005] Los comentarios de `recortar`/`mejorarResolucion` prometen «Timeout 15 s»; el código usa 30 s
- **Severidad:** Bajo
- **Área:** docs · calidad
- **Ubicación:** apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts:339-340 y :467-468 vs apps/tamiz/src/lib/documento/bridge/pipeline-recorte.ts:24
- **Evidencia:**
  ```
  real-core-bridge.ts:339-340
   * rescate NO es una captura nueva, no consume intento. Timeout 15 s igual
   * que escanearActa: resuelve un acta RECHAZADA ILEGIBLE controlada.
  pipeline-recorte.ts:24
  export const RECORTE_TIMEOUT_MS = 30_000;
  ```
  (y real-core-bridge.ts:467-468 «timeout 15 s igual que recortar»).
- **Reproducción:** lectura directa de las tres citas.
- **Impacto:** quien ajuste latencia o tests de tiempo con el valor del comentario mide contra 15 s cuando el watchdog real es 30 s; misma familia que F1-004/F4-004 (citas caducadas del propio repo).
- **Recomendación:** corregir los dos comentarios a 30 s (o citar la constante).
- **Confianza:** Alta · **Estado:** Confirmado

### [F4-006] El toggle del puente en ResumenView muestra un mensaje de error en la ruta de éxito (limpiar el hub) y tiene una rama inalcanzable
- **Severidad:** Bajo
- **Área:** tamiz (UI honesta)
- **Ubicación:** apps/tamiz/src/components/documento/screens/ResumenView.tsx:134-143 vs apps/tamiz/src/lib/documento/puente/envio.ts:41-53
- **Evidencia:**
  ```
  envio.ts:47-49
      if (apuntarALocal) { … return window.location.origin; }
      window.localStorage.removeItem(CLAVE_HUB);
      return null;
  ResumenView.tsx:136-142
      setPuenteFeedback(
        nuevo === null
          ? "El navegador bloqueó el almacenamiento: el hub no se pudo cambiar."
          : nuevo === origen
            ? "Puente apuntando a este equipo. …"
            : "Puente devuelto al hub de producción."
      );
  ```
  `fijarHubLocal` devuelve `null` TANTO al limpiar con éxito (return dentro del `try`, envio.ts:48-49) como si el navegador bloquea storage (`catch { return null; }`, :50-52) — el llamador no puede distinguir. La tercera rama («hub de producción») es inalcanzable: `nuevo` solo puede ser `null` u `origen`.
- **Reproducción:** no ejecutado en navegador — análisis estático de las dos funciones (Confianza Media).
- **Impacto:** el operador que desconecta el puente local ve «El navegador bloqueó el almacenamiento…» aunque el hub SE limpió correctamente (feedback falso); el mensaje de éxito alternativo nunca puede mostrarse.
- **Recomendación:** que `fijarHubLocal` distinga éxito/bloqueo (p. ej. releyendo la clave tras removeItem) o que el llamador verifique `hubEnUso()` antes del mensaje.
- **Confianza:** Media · **Estado:** Confirmado (estático)

### [F4-007] Vocabulario de `HistorialRow.estado` con tres valores sin productor en Tamiz: «ENVIADO», «CAPTURA_ARCHIVADA», «RESCANEO_REQUERIDO»
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** packages/scanner-core/dominio/types.ts:379 (tipo) vs apps/tamiz/src/components/documento/screens/ActasView.tsx:221-245 (consumo)
- **Evidencia:**
  ```
  types.ts:379
    estado: "ENVIADO" | "REVISION_HUMANA" | "RESCANEO_REQUERIDO" | "GUARDADO_CRUDO" | (string & {});
  ActasView.tsx:221-225
    fila.estado === "ENVIADO" || fila.estado === "GUARDADO_LOCAL"
      ? "ok"
      : … fila.estado === "REVISION_HUMANA" || fila.estado === "GUARDADO_CRUDO" || …
  ```
  `grep -rn '"ENVIADO"\|"EDITADO"\|"CAPTURA_ARCHIVADA"\|"RESCANEO_REQUERIDO"\|"GUARDADO_LOCAL"\|"REVISION_HUMANA"' src` (excluida ActasView) → solo `GUARDADO_LOCAL` (store/envio.ts:143) y `REVISION_HUMANA` (store/envio.ts:386). `EDITADO` sí se produce (store/edicion.ts:96,140).
- **Reproducción:** grep de arriba (R2).
- **Impacto:** bajo (código muerto/consumo defensivo), pero es exactamente la categoría «estados sin dueño» que el plan pide rastrear: filas con esos estados jamás existirán; el ramo `fila.estado === "ENVIADO"` de `docDeFila` y el filtro `repetir: fila.estado !== "ENVIADO"` (ActasView.tsx:260) trabajan sobre datos imposibles.
- **Recomendación:** o eliminar los tres literales del tipo/consumidores, o documentar que solo existen por compatibilidad histórica.
- **Confianza:** Alta · **Estado:** Confirmado

### [F4-008] La descarga de molde por QR desde la red local es incompatible con la CSP del deploy oficial (`connect-src 'self'`)
- **Severidad:** Bajo
- **Área:** seguridad · tamiz (handoff F6)
- **Ubicación:** apps/tamiz/public/_headers:9 vs apps/tamiz/src/components/documento/PanelMoldes.tsx:48-49,141-156
- **Evidencia:**
  ```
  _headers:9
  Content-Security-Policy: default-src 'self'; …; connect-src 'self' data: blob:; …
  PanelMoldes.tsx:156
          const res = await fetch(limpio);   // limpio = http://192.168.x.x:3000/…
  PanelMoldes.tsx:12-14 (comentario del propio panel)
  //  · QR con BarcodeDetector nativo (Chrome Android): … o una URL — SOLO se
  //    permite descargar desde la misma máquina (Studio) o la red local privada;
  ```
- **Reproducción:** no ejecutado en navegador — análisis estático de `_headers` + flujo de fetch (Confianza Media, Estado Provisional).
- **Impacto:** en el deploy de Cloudflare Pages (al que `_headers` declara pertenecer, `_headers:1`), el `fetch` cross-origin a `http://192.168.x.x` será bloqueado por CSP: la feature que el panel promete muere con error de red en producción, aunque funciona self-hosted o contra el mismo host. No es un riesgo de seguridad (la CSP está RESTRIRIENDO), es contrato de feature vs config de deploy.
- **Recomendación:** decidir: ampliar `connect-src` con la LAN (debilita CSP) o quitar/re-declarar la vía QR-LAN como solo self-host. Verificar en runtime en F6.
- **Confianza:** Media · **Estado:** Provisional → F6

### [F4-009] El SW clasifica cacheabilidad solo por pathname (sin comprobar `url.origin`): una descarga QR de LAN con path coincidente queda cacheada
- **Severidad:** Info
- **Área:** seguridad · tamiz (handoff F6)
- **Ubicación:** apps/tamiz/public/sw.js:99-112 (`esEstatico`/`esModelo`), :143-156 (`cachePrimero`)
- **Evidencia:**
  ```
  sw.js:101-108
    url.pathname.startsWith(rutaPublica('/_next/static/')) ||
    url.pathname.startsWith(rutaPublica('/vendor/')) ||
    url.pathname.startsWith(rutaPublica('/scanner/')) ||
    …
    url.pathname.startsWith(rutaPublica('/moldes/')) ||
  sw.js:149-151
      if (respuesta && (respuesta.ok || respuesta.type === 'opaque')) {
        await cache.put(request, respuesta.clone());
  ```
  El único fetch cross-origin del producto es el QR de LAN (§1 #8); si su path coincide con `/moldes/`, `/models/`, `/vendor/`, `/scanner/` o termina en `.wasm/.woff…`, la respuesta (u opaca) entra a `tamiz-shell-v1`/`tamiz-modelos-v1` con clave URL completa.
- **Reproducción:** no ejecutado — lectura directa (Confianza Media).
- **Impacto:** marginal: se cachean plantillas/binarios de red local (no fotos: una foto de LAN con path fuera de esos prefijos NO se cachea); la clave es la URL completa, así que no contamina los assets same-origin. Se registra por completitud del análisis de sw.js.
- **Recomendación:** añadir guard `url.origin === self.location.origin` en `esEstatico`/`esModelo` si se quiere cache estrictamente same-origin (sin implementar).
- **Confianza:** Media · **Estado:** Provisional → F6

### [F4-010] El comentario «ONNX Runtime viene de un chunk o de CDN» queda sin cerrar para el flujo DLA (kill-switch apagado); si viniera de CDN, primer fetch exige red y CSP `script-src 'self'` lo bloquearía en Pages
- **Severidad:** Info
- **Área:** tamiz · cadena de suministro (handoff F6)
- **Ubicación:** apps/tamiz/public/sw.js:9 y :97; apps/tamiz/src/lib/documento/flags.ts:75; apps/tamiz/public/_headers:9
- **Evidencia:**
  ```
  sw.js:9
   *    preparar`: Tesseract core/lenguajes, OpenCV, workers), fuentes y cualquier
   *    .wasm (ONNX Runtime viene de un chunk o de CDN) entran a `tamiz-shell-v1`
  flags.ts:73-75
   // FASE B: OFF por defecto — requiere modelo configurado (URL) y su primera
   // validación contra el banco (lessons/). Activable desde el Panel DEV.
   dlaOnnx: false,
  ```
- **Reproducción:** lectura directa; no se ejecutó build ni navegador (R5/R12).
- **Impacto:** ninguno hoy (DLA apagada por defecto — el contrato offline del flujo estándar no toca ONNX). Si se enciende `dlaOnnx` y el runtime materializa por CDN: primer uso exige red y `script-src 'self'` (Pages) bloquearía el script de CDN — solo `.wasm` cacheable post-hoc. Riesgo condicionado a una config que hoy no existe.
- **Recomendación:** F6 (cadena de suministro) debe cerrar de dónde sale ONNX Runtime en el build real (chunk local `/_next/static/` vs CDN) y fijar la respuesta del SW para ese caso.
- **Confianza:** Media · **Estado:** Provisional → F6

---

## 9. Lo que NO se hizo (R4/R9)

- **Módulos clasificados solo por red/almacenamiento (NO revisados línea a línea):** `core/` completo salvo lo citado (frame-loop, motion-stabilizer, lap-var, pdf-export, quality, sensor-profiler, vibrar, wake-lock, captura-refuerzo; camara-principal solo por sus claves localStorage), `obs/captura.tsx` y `obs/sensores.ts` (solo transporte/breadcrumbs), `conversion/` (solo grep), `rastreo/motor.ts`, `bridge/deteccion-quad.ts`, `bridge/pipeline-recorte.ts`, `bridge/calidad.ts`, `bridge/estructura.ts`, `bridge/progreso.ts`, `checklist.ts` (solo cabecera), `ui/banner.ts` y `ui/forense.ts` (cabecera + banderas), `ui/ZoomableVisor.tsx`, `simulacion-imagenes.ts` (cabecera), `molde/diagnostico-chat.ts`, `molde/ocr-proveedor.ts`, `molde/evaluacion.ts`, `molde/edicion.ts`, `molde/importar.ts` (solo el límite 2 MB ya citado por F1), `molde/catalogo.ts` (parcial: umbral/sembrado/fetch), componentes `ScanView/AnalyzingView/VerificacionDocumental/QuadEditor/PanelClasificacion/GaleriaSimulacion/AyudaOverlay/primitives/icons/SideNav/BottomNav/fit-scale` y los `hooks/*` (parciales: `useDestello` solo el fetch). Ninguna conclusión de esta fase depende de esos módulos.
- **No se ejecutó navegador ni el SW en runtime** (no hay `next dev` ni build: reglas de la fase); los veredictos de sw.js/CSP son análisis estático — F6 puede reproducir en runtime.
- **No se ejecutó `bun run preparar`** ni se descargó vendor/modelo (prohibido por el plan §4).
- **No se re-midieron typecheck/lint** (F0 los dejó en verde con exit 0; sin cambios de entorno en esta fase).
- **`simulacion-imagenes.ts`** solo cabecera: el generador canvas de fixtures SIM (usa `fetch(dataUrl)` vía captura.ts:56 ya clasificado).
- **ESTADO.md y commit:** no los toqué — la desviación operativa de ESTADO.md centraliza actualización/commit en la sesión principal.

## 10. Supuestos (R7)

- SUPUESTO: el entorno es el mismo que F0 documentó (bun 1.3.14, node_modules instalados, HEAD `a1d8c32`); el conteo 317 pass es de esta sesión y de este checkout.
- SUPUESTO: `_headers` se aplica tal cual en el deploy de Cloudflare Pages (lo declara su propio encabezado `_headers:1`); el efecto real de CSP en runtime no se ejecutó aquí (F4-008/009/010 quedan Provisionales hasta la verificación de F6).
- SUPUESTO: la única fuente del valor del hub es `localStorage['tamiz.puente.hub']`; una URL arbitraria puede ponerse por devtools (fuera del producto) — el análisis de UI cubre solo lo que la app ofrece.

## 11. Checklist DoD de F4 (§6 del plan)

- [x] Inventario de red: 100 % de las llamadas encontradas clasificadas con cita. — §1: 8 sitios de fetch (10 líneas de grep), 0 XHR/WS/ES/beacon, 0 URLs literales; cada fila con cita literal y clasificación.
- [x] Contrato offline verificado en código (o roto, como hallazgo Crítico). — §1: sin configuración explícita NADA sale del origen; las únicas vías gated (hub, QR LAN) documentadas; veredicto: SE SOSTIENE. Sin hallazgo Crítico.
- [x] `sw.js` revisado completo con contraste claims↔código. — §2: 185 líneas leídas; 7 filas de contraste; matices F4-003/F4-009/F4-010.
- [x] Mapa de qué se persiste localmente (y qué no). — §3: 2 bases IndexedDB con 4 stores, 5 claves localStorage, RAM de sesión; rutas de borrado por objeto; hueco F4-001; derogación del anillo verificada (§3.6).
- [x] Los 6 estados rastreados en la UI. — §5: tabla por estado en TopBar/ReviewView/ActasView + productores; DUPLICADA documentada como sin píldora (C-26); vocabulario de filas con F4-007.
- [x] Umbrales `politica/` vs 8.5. — §4.5: sin duplicación con valores distintos (no procede hallazgo Alto); Tamiz reusa `statusDeScore`; `UMBRAL_RECHAZO_SCORE=6.5` con test que lo fija.
- [x] Tests de tamiz ejecutados con salida literal. — §6: 317 pass / 0 fail / 24 files (log en `repros/f4-test-tamiz.log`).
- [x] Ritual de cierre: entregable + logs en `AUDITORIA/repros/f4-*`. ESTADO.md y commit los centraliza la sesión principal (desviación operativa ya documentada en ESTADO.md) — esta fase entrega su parte completa.

## 12. Conteo por severidad

| Severidad | IDs | n |
|---|---|---|
| Crítico | — | 0 |
| Alto | — | 0 |
| Medio | F4-001, F4-002 | 2 |
| Bajo | F4-003, F4-004, F4-005, F4-006, F4-007, F4-008 | 6 |
| Info | F4-009, F4-010 | 2 |
| **Total** | | **10** |

## 13. Handoff para F6/F8

1. **F6 — runtime de CSP/deploy (F4-008/009/010):** reproducir en navegador el QR-LAN y la cache del SW; cerrar de dónde materializa ONNX Runtime el build (chunk local vs CDN) y qué hace `esEstatico` con `.wasm` cross-origin.
2. **F6 — OpenCV dual (F1-010):** esta sesión confirmó `ls apps/tamiz/public/vendor/` → solo `opencv-4.5.5.js` y que la detección corre por `public/scanner/detection-worker.js` (el worker versionado declara `OPENCV_VENDOR_FILENAME = "opencv-4.5.5.js"` — citado por F1); falta cerrar quién (nadie?) carga el `opencv-4.12.0-core.js` del lock (`assets.lock.json:15-18`).
3. **F6 — guarda de privacidad vs fotos en IndexedDB:** jornada.ts escribe fotos (slot `en-revision` y `crudas`) por diseño de producto (AGENTS regla 6 permite «la salida»); verificar qué detecta exactamente `scripts/verificar-dato-personal.mjs` y si estos escritos están dentro de su excepción documentada.
4. **F8 — consolidación:** 10 hallazgos F4 (0 Crítico/0 Alto/2 Medio/6 Bajo/2 Info); veredicto offline: SE SOSTIENE con el inventario de §1; tests de tamiz 317/317 en verde (primer dato de la suite — F0 no la corrió).
5. **F2 — nota de contexto:** el doc-comment de `statusDeScore` (scanner-core types.ts:413-415) promete una rama RECHAZADA que la función no tiene (el RECHAZADA del gate lo aporta Tamiz en real-core-bridge.ts:507-524); no es hallazgo F4 (código de paquete), pero cuadra con el rastreo de veredictos de F2.
