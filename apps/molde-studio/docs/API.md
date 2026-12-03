# API del servidor — Molde Studio

Rutas disponibles cuando la app corre en **modo servidor** (`bun run dev` /
`bun run build && bun run start`, sin `NEXT_PUBLIC_STATIC=1`). En el build
estático (GitHub Pages) no hay backend: la capa de datos se cambia por
IndexedDB (`src/lib/repo-idb.ts`) en tiempo de compilación.

## Moldes

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/moldes` | Lista de moldes con conteo de pruebas y score de la última corrida. |
| POST | `/api/moldes` | Crear molde. Body: `{ json: MoldeUniversal }`. Valida estructura con `esMoldeUniversal` (400 si es inválida). |
| GET | `/api/moldes/:id` | Molde individual. |
| PUT | `/api/moldes/:id` | Actualizar nombre/descripción/`json` (validado). |
| DELETE | `/api/moldes/:id` | Elimina el molde y sus pruebas (cascada). |

## Pruebas (corridas)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/pruebas?moldeId=&take=&cursor=` | Historial sin resultados pesados. `take` por defecto 100 (máx. 500). Devuelve el header `X-Total` con el total real de corridas del filtro; si el cliente recibe `data.length < X-Total` debe avisar que la lista está truncada. `cursor` = `createdAt` del último ítem devuelto (paginación keyset). |
| POST | `/api/pruebas` | Guardar corrida. Body: `{ moldeId, archivo, fuenteUrl?, resultados, score, requiereRevision }`. |
| GET | `/api/pruebas/:id` | Reporte completo (incluye `resultados` parseados). |
| PUT | `/api/pruebas/:id` | Re-ejecución en sitio: refresca `resultados`, `score` y `updatedAt`. |
| DELETE | `/api/pruebas/:id` | Idempotente. |

## Upload de documentos

| Método | Ruta | Descripción |
| --- | --- | --- |
| POST | `/api/upload` | `multipart/form-data` con `file` (y `nombre` opcional, informativo). Acepta png/jpeg/webp/heic/heif/pdf hasta **25 MB**. Devuelve `{ url: "/api/upload/<uuid>.<ext>", bytes }` (201). Errores: 400 sin file, 415 tipo no soportado, 413 demasiado grande. |
| GET | `/api/upload/<file>` | Sirve el documento con su Content-Type y cache inmutable (los nombres son UUID únicos). 404 si no existe. |

`repo.subirArchivo()` (modo servidor) usa exactamente este contrato; la URL
devuelta se persiste en `Prueba.fuenteUrl` y habilita la re-ejecución de
corridas sin re-subir el archivo.

### Storage — decisión A: disco local (elegida)

Los bytes se guardan en `uploads/<uuid>.<ext>` (directorio **fuera de
`public/`**, así no se sirven sin pasar por la ruta API). El directorio se
configura con la variable `UPLOADS_DIR` (por defecto `<cwd>/uploads`) y debe
ser persistente entre reinicios del proceso.

Justificación: el despliegue objetivo del modo servidor es un VPS/sandbox con
el servidor standalone de Next + SQLite — disco disponible y sin límites de
sistema de archivos efímero.

### Alternativa B (no implementada): bytes en la base de datos

Para plataformas sin disco persistente (p. ej. Vercel), mover los bytes a una
tabla `Archivo { id, mime, bytes }` en SQLite/Postgres y servir
`/api/upload/:id` desde la BD. El contrato HTTP no cambia; solo el
`route.ts`. Migración: guardar también los archivos existentes de `uploads/`
al crear la tabla.

## OCR persistido por documento

El OCR de la capa del editor (palabras + bboxes + confianza, en el canvas del
motor) se guarda como **sidecar** junto a la imagen, para no volver a pagar el
reconocimiento al reabrir el mismo escaneo y para que quien autora el molde
lea el OCR real sin adivinar.

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/ocr/<uuid>` | Devuelve el sidecar `uploads/<uuid>.ocr.json` (`Cache-Control: private, no-store`). 404 si no existe. |
| PUT | `/api/ocr` | Body JSON `{ imagen, motor, idioma, conf, dims:{w,h}, lineas[] }`. `imagen` debe ser `/api/upload/<uuid>.<ext>` **existente**; el servidor hashea la imagen (sha256) y sobrescribe el sidecar de forma atómica. Devuelve `{ url: "/api/ocr/<uuid>", imagenHash }` (200). Errores: 400 body/forma inválida, 404 imagen inexistente, 413 > 4 MB. |

El JSON de **autoría** de Studio solo lleva el puntero: `paginasRef[].ocrRef =
"/api/ocr/<uuid>"` y `paginasRef[].imagenHash`. El texto del OCR nunca se commitea
(vive en `uploads/`, gitignored). El editor reutiliza el sidecar si `imagen` coincide
(las URLs de upload son UUID inmutables) y, si no, reconoce y lo sobrescribe.
`paginasRef` es autoría, no contrato: `sinAutoria()` la quita antes de calcular el
checksum, así que el `.molde.json` que se distribuye no trae ni el puntero ni las
palabras del papel (ver `FORMATO-MOLDE.md`).

**Formato de `bbox`**: cada `bbox` (de línea y de palabra) son **esquinas**
`[x1, y1, x2, y2]` en píxeles del espacio `dims` del propio sidecar — no
`[x, y, w, h]`. Para normalizar a 0-1: `x = x1/dims.w`, `w = (x2-x1)/dims.w`.

**Anotaciones del mapeo.** El sidecar guarda también lo que el operador marcó
sobre la capa OCR: `señaladas` (array de `{ id: "<línea>:<palabra>", texto }`) y
`excluidas` (índices de línea quitados por ruido). Un PUT **sin `lineas`** se
fusiona sobre el sidecar previo —conserva OCR, `dims` y `creado`, y refresca
`actualizado`—, así marcar palabras no reenvía el OCR; si el documento todavía
no tiene OCR, `lineas` es obligatorio (400). El editor restaura
señaladas/excluidas al reabrir la página y descarta las que ya no apuntan a la
misma palabra, si el OCR cambió.

## Hardening (Fase 6.2 del plan)

El CRUD está abierto por diseño mientras el deploy público sea Pages (sin
API). Para un despliegue público del modo servidor, definir `X_API_TOKEN` en
`.env`: si está presente, TODAS las rutas de escritura (POST/PUT/DELETE)
exigen el header `X-API-Token` con el mismo valor, y hay rate-limit por IP
(ver `src/lib/api-guard.ts`).

## Motores OCR y air-gap

Hay DOS motores, por diseño:

- **Corrida del verificador** — Tesseract.js 7 con el modelo `4.0.0_fast`
  (el mismo del pipeline de campo de Tamiz), PSM 3 sobre el lado mayor 1600,
  con warp (detector OpenCV → Sobel → identidad) + deskew + filtro B/W. El
  OCR y el motor leen SIEMPRE el original warpeado; el B/W es solo visor.
  Assets 100 % same-origin, materializados por `bun scripts/preparar-ocr.mjs`
  (`predev`/`prebuild`): `public/tesseract/{worker.min.js, tesseract-core-*-lstm.wasm.js, lang-data/spa.traineddata.gz}`,
  `public/scanner/detection-worker.js` y `public/vendor/{opencv-4.5.5.js, opencv-4.12.0-core.js}`.
  Worker, núcleos y modelo salen de `node_modules` o de descargas fijadas por
  SHA-256 en `scripts/assets-ocr.lock.json` (el build PARA si el origen
  cambia). Sin CDN en runtime.
- **Capa OCR del editor (sidecar)** — LiteRT.js PP-OCRv6-Small. Sus pesos
  (~34 MB) se descargan la primera vez (CDN/HuggingFace, cacheados por
  sha256); para un equipo sin red en el primer uso hay que precargarlos con
  red una vez. El sidecar no cambia con el motor de la corrida.

Pendiente conocido: pdf.js sigue cargando su worker desde jsdelivr
(`src/lib/ocr/pdf-client.ts`); un PDF en un equipo sin red fallará hasta
self-hostear `pdf.worker.min.mjs`. Las imágenes (PNG/JPEG/WebP) no dependen
de red.
