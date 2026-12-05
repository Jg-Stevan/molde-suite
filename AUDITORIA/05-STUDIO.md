# F5 — `apps/molde-studio` (API local, Prisma, uploads, OCR) — Molde Suite

**Fecha:** 2026-12-05 · **Sesión:** agente-F5 (subagente) · **Dependencia:** F1 COMPLETA (F0 verde: db:generate/typecheck/lint studio exit 0)
**Método:** lectura COMPLETA de `schema.prisma`, las 6 `route.ts`, `src/lib/api-guard.ts`, `src/lib/db.ts`, `src/lib/repo.ts`, `src/lib/repo-idb.ts`, `src/lib/repo-types.ts`, `src/lib/studio-store.ts`, `src/lib/descarga.ts`, `src/lib/ocr/**` (6 archivos), `src/lib/molde/{autoría,votos-referencia,canvas-url,universal-engine,universal-types}.ts`, `scripts/preparar-ocr.mjs`, `scripts/assets-ocr.lock.json`, `scripts/seed-moldes.ts`, `docs/API.md`, `next.config.ts`, `tsconfig.json`, `package.json`, `.env.example`, `.gitignore`, `Caddyfile`, `.zscripts/*.sh`; greps dirigidos (Origin/middleware/CSP/seed/CDN). Repro ejecutado sin servidor: `AUDITORIA/repros/f5-upload-saneo.mjs` (copia literal del saneo de las rutas, ver §5). NINGÚN servidor arrancado; `bun test` ejecutado (salida literal en §9).

---

## 1. Verificación del claim de AGENTS.md (handoff F1)

Claim (AGENTS.md raíz:428): *"la Biblioteca se sirve de Prisma+SQLite (`apps/molde-studio/prisma/db/custom.db`, NO de IndexedDB como decía esta regla) y arranca VACÍA"*.

| Sub-claim | Veredicto | Evidencia |
|---|---|---|
| Biblioteca = Prisma + SQLite (modo servidor) | ✅ | `src/lib/repo.ts:199` `export const repo: Repo = MODO_ESTATICO ? repoIdb : apiRepo;` — por defecto (`NEXT_PUBLIC_STATIC` ausente) `apiRepo` habla con `/api/*` → Prisma (`src/lib/db.ts:7-13`) |
| NO IndexedDB | ✅ con matiz | IndexedDB solo en build estático: `repo.ts:43` `export const MODO_ESTATICO = process.env.NEXT_PUBLIC_STATIC === '1';` y `repo-idb.ts:3-6` ("- repoIdb (build estático, GitHub Pages): persiste TODO en IndexedDB"). En modo servidor no se usa |
| Arranca VACÍA (sin seed) | ✅ | `package.json` sin script `seed` y `prisma/schema.prisma` sin `prisma.seed` (grep → "(sin seed config)"); `scripts/seed-moldes.ts:1-4` solo limpia: "Seed de la Biblioteca — VACÍA por decisión del dueño… deja la biblioteca limpia" y `scripts/seed-moldes.ts:13-14` `const pruebas = await db.prueba.deleteMany({}); const moldes = await db.molde.deleteMany({});` (borra, no inserta) |
| Ruta `apps/molde-studio/prisma/db/custom.db` | ❌ no es la del default actual | `.env.example:4` `DATABASE_URL=file:../db/custom.db` (relativa a `prisma/schema.prisma` → `apps/molde-studio/db/custom.db`); el README del propio Studio (L24) sugiere otra: `DATABASE_URL="file:./db/custom.db"` (→ `prisma/db/custom.db`). Detalle → hallazgo **F5-004** |
| "Los dos ignorados por .gitignore" | ✅ | `git check-ignore -v`: `apps/molde-studio/prisma/db/custom.db` ← `.gitignore:60 *.db`; `apps/molde-studio/db/custom.db` ← `.gitignore:59 /db/`; `apps/molde-studio/uploads/x.png` ← `.gitignore:69 /uploads/`; `.env` ← `.gitignore:34 .env*` |

## 2. `prisma/schema.prisma` completo (50 líneas, leídas todas)

- **Modelos (2):** `Molde` (schema.prisma:14-24) y `Prueba` (26-50). Relación 1:N con `onDelete: Cascade` (`Prueba.molde` → `Molde.id`, :28).
- **¿Se guardan imágenes de documentos en la BD?** **No.** No hay campos binarios (`Bytes`): `Molde.imagenRef` es `String?` (:20) y `Prueba.fuenteUrl`/`fuenteUrls` son `String?` (:34, :42) — punteros URL a `uploads/` en disco. Los bytes reales los escribe `POST /api/upload` al disco (`upload/[[...file]]/route.ts:116-118`), decisión documentada en `docs/API.md:39-48` ("decisión A (disco local)"). El cliente nunca envía dataURLs como imagen de referencia (`autoría.ts:13-15`: "Clave local de Studio: `/api/upload/<uuid>.png`, `idb:<uuid>/<nombre>` o una ruta de `/public`. **Nunca un dataURL**"). Matiz: la API no RECHAZA un dataURL si alguien lo manda dentro del `json` o en `imagenRef` (→ F5-005).
- **¿El `json` del molde se valida al guardar?** **Sí, con `esMoldeUniversal`** en POST (`moldes/route.ts:28-33`) y PUT (`moldes/[id]/route.ts:36-38`): rechaza 400 si no es "universal"/nombre/`campos[]` válidos. La validación es profunda (scanner-core `molde/universal-types.ts:1217-1260`: tipo, nombre, campos con id/etiqueta/pagina/tipo/estrategia/rect/umbral, y bloques opcionales grupos/herencia/huella/fixtures/layout/identificacion/respaldos). **Matiz:** el bloque de autoría `paginasRef` (incluido en el mismo `json` en Studio) NO es validado por `esMoldeUniversal` (no forma parte del contrato) → strings arbitrarias (incl. dataURLs gigantes) pueden entrar a la columna `json` vía ese bloque (→ F5-005).
- **Relaciones e índices:** `Prueba.moldeId` FK con cascade; `@id` cuid en ambos; `@default(now())`/`@updatedAt` correctos (el `updatedAt` de Prueba se usa para detectar "corrida desactualizada", :47-49). **No hay `@@index([moldeId])`** en `Prueba` — en SQLite los `findMany({ where: { moldeId } })` de `pruebas/route.ts:33-38` hacen table scan (Info → F5-012; escala local lo hace irrelevante).
- **Campos sin restricción de contenido:** `archivo`, `resultados`, `fuenteUrl`, `fuenteUrls`, `imagenRef`, `nombre`, `descripcion`, `documento` — todos `String` sin límite de tamaño ni validación de formato en el esquema (la validación es responsabilidad de las rutas; ver §4.3).

## 3. Análisis POR RUTA API (las 6, todos los route.ts leídos completos)

### 3.1 `src/app/api/moldes/route.ts` (47 líneas) — GET / POST
- GET (L7-13): `db.molde.findMany({ orderBy: { updatedAt: 'desc' }, include: { _count…, pruebas: { …take: 1 } } })` — devuelve el molde COMPLETO incluida la columna `json` (pesada) siempre; sin paginación (escala local OK). Sin `protegerEscritura` (lectura).
- POST (L16-47): `protegerEscritura` (:18-19) → parse JSON → `esMoldeUniversal` (:28-33) → `db.molde.create({ data: { nombre: parsed.nombre, …, imagenRef: body.imagenRef ?? null } })` (:34-42). **`imagenRef` se persiste tal cual, sin validación de formato** (string arbitrario). Errores → `{ error: (e as Error).message }` 500 (:44-46).

### 3.2 `src/app/api/moldes/[id]/route.ts` (61 líneas) — GET / PUT / DELETE
- GET (L9-14): findUnique por id; 404 si no existe. OK.
- PUT (L17-47): `protegerEscritura`; acepta `nombre/descripcion/documento/imagenRef` con chequeo `typeof string|null` (:25-28) — sin validación de contenido; `body.json` parseado + `esMoldeUniversal` (:29-41). Si `json` viene y `nombre` no, toma `parsed.nombre` (:40).
- DELETE (L50-61): `db.molde.delete` — la cascada Prueba→Molde elimina las corridas. **Nota:** NO borra los archivos de `uploads/` asociados (los bytes quedan huérfanos en disco; en modo IDB sí hay GC de blobs, `repo-idb.ts:213-242` N-7b). Sin límite → crecimiento de `uploads/` sin GC en modo servidor (Info, citado aquí; reproducible en código, no explotado).

### 3.3 `src/app/api/pruebas/route.ts` (101 líneas) — GET / POST
- GET (L23-63): `moldeId`, `take` (clampeado 1..500, default 100, L25-26), `cursor` keyset por `createdAt` (:30-31); `select` sin `resultados` (historial liviano); headers `X-Total`/`X-Take` (:55-61). Bien diseñado (N-7a documentado). `parseFuenteUrls` (L12-21) parsea con try/catch y descarta formas inválidas.
- POST (L66-101): `protegerEscritura` → valida SOLO presencia de `moldeId/archivo/resultados` (:72-74); verifica que el molde exista (:75-76). **`archivo` → `String(body.archivo)`; `fuenteUrl` cualquier string; `fuenteUrls` array de strings ≥2; `resultados` string o JSON.stringify; sin límite de tamaño ni formato de URL** (:77-95). → F5-005 (URLs externas/strings arbitrarias persistidas; con CSRF, envenenamiento de corridas).

### 3.4 `src/app/api/pruebas/[id]/route.ts` (98 líneas) — GET / PUT / DELETE
- GET (L8-51): reporte completo con `resultados` parseados en try/catch (→ null si corruptos, :15-20) y `fuente_urls` parseadas (:24-32). OK.
- PUT (L57-81): re-ejecución en sitio; exige `resultados` (:64-66); verifica existencia (:67-68); actualiza `resultados/score/requiereRevision` con typeof checks (:69-76). OK salvo límite de tamaño (F5-005).
- DELETE (L85-97): idempotente (404→ok, `ya_eliminada` :92). OK.

### 3.5 `src/app/api/upload/[[...file]]/route.ts` (165 líneas) — GET / POST
**Traversal: BLOQUEADO por diseño (dos capas).** En POST el nombre NUNCA viene del cliente: `const nombre = \`${randomUUID()}.${ext}\`` (L109-111). En GET el nombre pasa por `NOMBRE_VALIDO = /^[a-zA-Z0-9-]{8,}\.(png|jpe?g|webp|heic|heif|pdf)$/i` (L69-72 — sin puntos, barras ni `%`) y luego defensa en profundidad: `if (!path.resolve(ruta).startsWith(dir + path.sep)) return 404` (L140-145). Repro ejecutado: **12/13 casos hostiles bloqueados en ambas capas** (incl. `../../db/custom.db`, `..%2F..%2Fdb%2Fcustom.db`, uuid+sufijo traversal, null byte, rutas absolutas POSIX/Windows); los 2 legítimos pasan (`AUDITORIA/repros/f5-upload-saneo.salida.log`). La BD (`db/custom.db` o `prisma/db/custom.db`) es alcanzable solo con nombre de archivo `*.db` → ambas variantes rechazadas por la regex.

**Tipo: validación declarativa (extensión/MIME del header), NO de contenido.** `extDeTipo(file.type, file.name)` (L53-60): gana el MIME declarado; si no hay, la extensión del nombre. No hay sniffing de magic bytes: con `Content-Type: image/png` se acepta CUALQUIER contenido de bytes (repro: `ACEPTADO ext=png | mime="image/png" nombre="../../../evil.png"`). `html`/`svg`/`text/html` quedan fuera de `EXT_MIME` (L34-42) → no hay content-type ejecutable servido (no se encontró ruta a stored XSS; ver §6.3).

**Tamaño: 25 MB, chequeado DESPUÉS de parsear el body.** `MAX_BYTES = 25 * 1024 * 1024` (L31) y `if (file.size > MAX_BYTES) return 413` (L102-107). `file.size` solo se conoce tras `await req.formData()` (L82) — Next no impone límite de body en route handlers → un body de 500 MB se bufferea completo en memoria antes del 413 (superficie de OOM local; sin repro de memoria, confianza Media por lectura del flujo).

**¿Dónde escribe?** `dirUploads()` = `UPLOADS_DIR` o `<cwd>/uploads` (L63-67), FUERA de `public/` (documentado L24-26 y en docs/API.md:39-48). Con `bun run start` desde `apps/molde-studio` (package.json:11) el `process.cwd()` es `apps/molde-studio` → uploads vive en `apps/molde-studio/uploads/`.

**¿Archivos repetidos?** Sin dedup: cada POST genera un UUID nuevo → duplicados ocupan disco; sin GC de huérfanos (los DELETE de moldes/pruebas no borran uploads). Info.

**GET servido:** `Content-Type` desde `EXT_MIME[ext] ?? 'application/octet-stream'` y `Cache-Control: public, max-age=31536000, immutable` (L154-160). **Sin `Content-Disposition`, sin `X-Content-Type-Options: nosniff`, sin CSP** (grep de CSP/nosniff en src y next.config → vacío). Contraste: el sidecar OCR SÍ usa `Cache-Control: private, no-store` "Texto de un documento: no debe quedar en cachés compartidas" (`ocr/[[...file]]/route.ts:116-117`) — las IMÁGENES de documentos (más sensibles que su texto OCR) quedan marcadas `public`/immutable → inconsistencia (→ F5-006).

### 3.6 `src/app/api/ocr/[[...file]]/route.ts` (262 líneas) — GET / PUT
- GET (L106-121): `UUID = /^[a-zA-Z0-9-]{8,}$/` (L39, sin puntos → sin traversal; repro: `aaa..bbbb`/`%2f` BLOQUEADOS); lee sidecar `<uuid>.ocr.json` con try/catch; sirve `application/json` con `Cache-Control: private, no-store` (L113-118). Sin traversal ni error-leak (catch → 404 genérico).
- PUT (L124-262): `protegerEscritura` (:125-127) → body JSON con try/catch (:129-134). `imagen` DEBE matchear `IMAGEN_UPLOAD = /^\/api\/upload\/([a-zA-Z0-9-]{8,})\.(png|jpe?g|webp|heic|heif)$/i` (:36, :136-143) — repro: `https://evil.com/...`, query strings y traversal BLOQUEADOS. Containment doble: `path.resolve(rutaImagen).startsWith(path.resolve(dir) + path.sep)` (:169-175). Validación de frontera ESTRICTA de `lineas` (≤5000, `esLineaValida` con límites por texto/bbox/palabras, L62-73, :158-167) y de `señaladas`/`excluidas` (:76-96, ≤5000 elementos). **Confía en el DISCO, no en el cliente:** hashea la imagen leída de disco con sha256 y ese es el sello (`imagenHash = createHash('sha256').update(bytesImagen).digest('hex')`, :229). `dims/motor/idioma` con validación/longitud acotada (:200-211). Escritura atómica tmp+rename (:251-257). Límite 4 MB verificado sobre el JSON serializado (:243-249). Errores → `.message` crudo en 400/500 (:153, :260). **Esta es la ruta mejor endurecida de las 6.**
- La re-ejecución cliente usa este sidecar vía `ocrRef`/`imagenHash` en `paginasRef` (autoría.ts:18-19), que `sinAutoria()` quita del molde distribuido antes del checksum (autoría.ts:33-48) — el texto OCR del papel no viaja en el `.molde.json` (contrato de privacidad interno, coherente).

## 4. Modelo de amenaza LOCAL (app en localhost sin auth)

### 4.1 ¿Hay chequeo de Origin? NO.
- **No existe `middleware.ts`** en toda la app (`find . -name "middleware.*"` excluyendo node_modules/.next → vacío).
- Grep `-i origin` en `src/**` → solo `img.crossOrigin` (canvas) y CSS de Radix; **ningún chequeo del header HTTP `Origin`/`Referer`** en las 6 rutas ni en helpers.
- Única barrera de escrituras: `src/lib/api-guard.ts` = token opcional (`X_API_TOKEN`, L49-54: "si está definido") + rate-limit por IP (L55-60). Por defecto (sin `.env` — verificado: no existe `.env` ni `.env.local`, F0 también lo anotó) el CRUD queda abierto. Comentario del propio archivo (L3-5): "mientras el despliegue público sea Pages (estático, sin API) el CRUD queda abierto por diseño".
- docs/API.md:91-97 documenta el hardening como opcional "Para un despliegue público del modo servidor".

### 4.2 CSRF desde otra pestaña (superficie, no explotada — sin server)
Sin chequeo de Origin y sin credenciales (la app no usa cookies — grep "autentic|login|session" en src → vacío), un sitio malicioso visitado en otra pestaña puede lanzar **POST** hacia `http://localhost:3000`:
- `POST /api/upload` acepta `multipart/form-data` — enviable desde un `<form enctype="multipart/form-data">` o `fetch` con FormData (petición "simple", sin preflight) → almacena bytes controlados por el atacante en el servidor local.
- `POST /api/moldes` y `POST /api/pruebas` llaman `req.json()` sin validar el `Content-Type` → la técnica clásica de form `enctype="text/plain"` con body construido como JSON puede alcanzarlos (análisis estático; no ejecutado contra server real — confianza Media en la ejecutabilidad final, Alta en la ausencia de chequeo de Origin).
- `PUT`/`DELETE` quedan de facto cubiertos por la restricción de métodos de CORS (un `fetch` cross-origin con método no-safelisted dispara preflight, que la API no responde con cabeceras CORS → el navegador lo bloquea). Igualmente **DNS rebinding** evade CORS por completo: sin middleware ni validación de `Host` (grep "headers.get('origin'\|host" → nada en rutas), una página rebinding hacia 127.0.0.1:3000 es same-origin para el navegador → lectura y escritura completas del CRUD y de los documentos (`GET /api/pruebas` expone nombres de archivo y URLs fuente). **Superficie documentada; no explotada (no server).** → hallazgo **F5-001 (Alto)**.

### 4.3 Archivos subidos servidos de vuelta (XSS almacenado local)
- Se sirven por `GET /api/upload/<uuid>.<ext>` desde el MISMO origen, inline (sin `Content-Disposition: attachment`), con `Content-Type` solo por extensión y sin `nosniff`/CSP. Content-types posibles: `image/png|jpeg|webp|heic|heif`, `application/pdf` (L34-42) — **SVG y HTML excluidos**, con lo cual no se encontró un content-type ejecutable como script en navegadores modernos (confianza Media: análisis estático + repro del saneo; no se ejecutó server).
- Riesgo residual (→ F5-006): contenido arbitrario publicado en el origen con `Cache-Control: public, immutable` (los caches intermedios —p. ej. un VPS con Caddy, Caddyfile:15-22— podrían retener bytes de documentos); PDFs con JS embebido se renderizan inline en el visor del navegador.
- El texto OCR (sidecar) va con `private, no-store` — correcto (ocr route:116-117).

### 4.4 ¿Escucha solo en localhost? NO — binding a todas las interfaces
- `package.json:8` `"dev": "next dev -p 3000 2>&1 | tee dev.log"` — sin `-H`. En el CLI de Next 16.4.6, `hostname` llega de `options.hostname` (`dist/cli/next-dev.js:305`) y sin flag es `undefined` → `server.listen(port, hostname)` (`dist/server/lib/start-server.js:251`) con hostname undefined. Semántica Node verificada en esta sesión: `node -e "…s.listen(0, undefined…)…"` → `{"address":"::","family":"IPv6"}` = TODAS las interfaces.
- Producción: `package.json:11` `bun .next/standalone/apps/molde-studio/server.js` — la plantilla standalone de Next fija `const hostname = process.env.HOSTNAME || '0.0.0.0'` (`next/dist/build/utils.js:1205`), y el scaffold de despliegue del repo lo fuerza: `.zscripts/start.sh`: `export HOSTNAME="${HOSTNAME:-0.0.0.0}"`.
- `Caddyfile:1,15-22`: `:81` → `reverse_proxy localhost:3000` — el scaffold contempla exponer la app (y por tanto el CRUD sin token) públicamente. docs/API.md:46-48 declara "el despliegue objetivo del modo servidor es un VPS". El modelo "app local = localhost:3000" es más amplio en el código real → **F5-002 (Medio)**.

### 4.5 Rate-limit
`api-guard.ts:12-16` (60 escrituras/min por IP) con `ipDe()` que confía en `x-forwarded-for`/`x-real-ip` enviados por el CLIENTE cuando no hay proxy (L18-24) → header spoofable, límite bypaseable (→ F5-007, Bajo). Mapa en memoria con limpieza oportunista (L26-42) — correcto para mono-instancia.

## 5. Repro ejecutado (sin servidor)

`AUDITORIA/repros/f5-upload-saneo.mjs` (Node 24, sin deps) — valida la COPIA LITERAL de las expresiones de `upload/[[...file]]/route.ts` (EXT_MIME/extDeTipo/NOMBRE_VALIDO/dirUploads/containment) y de `ocr/[[...file]]/route.ts` (IMAGEN_UPLOAD/UUID). Salida completa: `AUDITORIA/repros/f5-upload-saneo.salida.log`. Resultados clave:

```
BLOQUEADO regex=false containment=false | "../../db/custom.db" (traversal clásico hacia la BD)
BLOQUEADO regex=false containment=false | "aaaaaaaaaa.png/../../db/custom.db" (uuid válido + sufijo traversal)
ACEPTADO  regex=true  containment=true  | "a438696c-cccc-4eee-8eee-eeeeeeeeeeee.png" (uuid real)
ACEPTADO ext=png  | mime="image/png" nombre="../../../evil.png" (MIME válido manda; el nombre hostil se descarta)
ACEPTADO ext=pdf  | mime="" nombre="x.PDf" (ext con mayúsculas)
BLOQUEADO ext=null | mime="" nombre="bomba.svg" (SVG (XSS clásico si se sirviera))
BLOQUEADO uuid=null | "/api/upload/aaaaaaaa.pdf" (pdf (sidecar sí admite uuid pero la regex de imagen NO incluye pdf))
```
El route.ts no se importó (depende de `next/server`); el repro ejecuta el mismo código de saneo copiado verbatim de las líneas citadas. El POST server-side no tiene superficie de traversal porque el nombre lo genera `randomUUID()` (route.ts:109-111).

## 6. OCR

- **Dos motores por diseño** (docs/API.md:101-116, coherente con el código): (a) corrida del verificador = Tesseract.js 7 `4.0.0_fast` PSM 3 (`ocr-tesseract.ts:54-74`) con `workerPath/corePath/langPath` same-origin materializados por `scripts/preparar-ocr.mjs`; (b) capa OCR del editor = LiteRT (`litert-ocr` 0.2.2, PP-OCRv6-Small) vía API tesseract.js (`ocr-client.ts:3-10,67-79`).
- **¿Se ejecuta en worker o bloquea?** Ambos motores corren en Web Worker interno de la lib (tesseract.js worker.min.js; litert-ocr `createWorker`), NO en un worker propio de la app; el hilo principal solo recibe logs/progreso (`ocr-progreso.ts:13-19` registro único de callback compartido por ambos). Tesseract serializa toda operación en una cola (`ocr-tesseract.ts:50-52,104-111`) con restauración de PSM/whitelist (L131-150).
- **Assets de idiomas:** NO se descargan del CDN en runtime: `langPath` apunta a `/tesseract/lang-data` same-origin (L63) con `spa.traineddata.gz` versionado en el repo (`public/tesseract/`, 3 cores + worker — F1-005) y `cachePath: 'spa-4.0.0_fast'` (L66). `preparar-ocr.mjs` (predev/prebuild, package.json:6-7) copia worker/cores desde `node_modules` con verificación, y descarga UNA vez con SHA-256 fijado `spa.traineddata.gz` (GitHub raw pinneado, assets-ocr.lock.json:29-33) y `opencv-4.12.0-core.js` (unpkg pinneado, :23-27); "si el origen cambia, el script PARA" (líneas 114-161).
- **Matiz de red (→ F5-009):** LiteRT SÍ descarga en runtime del CDN: el bundle de litert-ocr 0.2.2 fija `MODEL_BASE = https://huggingface.co/litert-community/PP-OCRv6-Small-LiteRT/resolve/…/` (node_modules/.bun/litert-ocr@0.2.2…/dist/index.js:192-194) y `LITERT_WASM_BASE = https://cdn.jsdelivr.net/npm/@litertjs/core@2.5.3/wasm/` (:208) — ~34 MB con sha256 por archivo y cache (declared en `ocr-client.ts:18-20`). Y pdf.js carga su worker desde jsdelivr (`pdf-client.ts:27`). El propio repo lo declara: `ocr-client.ts:19` "CDN/HuggingFace, cacheados por sha256" y `docs/API.md:113-120` ("para un equipo sin red en el primer uso hay que precargarlos… Pendiente conocido: pdf.js sigue cargando su worker desde jsdelivr"). El claim "ningun documento, foto o molde sale del equipo" (`ocr-client.ts:20-21`) se sostiene: son descargas entrantes de pesos, no salidas de datos.
- Recuperación ante fallos del worker: terminate + recrear + 1 reintento, error con causa real (ocr-client.ts:112-129, ocr-tesseract.ts:113-129) — bien.

## 7. Build standalone (cp -R) y scripts

- `package.json:9`: `"build": "next build && mkdir -p .next/standalone/apps/molde-studio/.next && cp -R .next/static .next/standalone/apps/molde-studio/.next/ && cp -R public .next/standalone/apps/molde-studio/"` — las rutas destino coinciden con el layout standalone de monorepo (`server.js` vive en `.next/standalone/apps/molde-studio/`), y el encadenamiento `&&` hace que un cp fallido rompa el build. **Matiz:** el `mkdir -p` previo enmascara el caso "next build no produjo `.next/standalone`" (p. ej. `NEXT_PUBLIC_STATIC=1` → `output: "export"`, next.config.ts:30) — se crea un árbol vacío y el build termina exit 0 con un "standalone" falso (→ F5-011). El scaffold `.zscripts/build.sh` sí protege esto con un guard explícito (comprobación de `server.js` + self-heal), pero el script `build` del package.json NO.
- `"dev"`/`"start"` usan `2>&1 | tee log` (package.json:8,11) — sin `pipefail`, el exit code de `next` se pierde (crash de next → script exit 0). Bajo (→ F5-011).
- `next.config.ts:35,44`: `typescript: { ignoreBuildErrors: true }` en AMBOS modos (export y standalone) → `next build` no falla por errores de tipo; el gate real de tipos es CI (quality.yml, F1-003) (→ F5-010).
- `tsconfig.json:40-44`: `"exclude": ["node_modules", "scripts"]` — F0's `tsc --noEmit` verde NO cubre `scripts/*.ts` (seed-moldes, importar-borrador, test-*.ts). El propio tsconfig lo declara ("El gate de CI es `bun run typecheck` (solo src/ + app)").
- `.zscripts/*.sh` + `Caddyfile` son scaffolding de despliegue del sandbox original (PROJECT_DIR `/home/z/my-project`, comentarios en chino) — datos del repo, no del build del monorepo. `tests/database-runtime-build.sh` es un harness de test REAL de ese scaffold (crea un `bun` falso y afirma el comportamiento), pero `.sh` no lo ejecuta ni `bun test` ni CI (Info).

## 8. `pdfjs-dist` doble versión (bun.lock)

- `bun.lock` declara DOS: `pdfjs-dist@6.5.438` (raíz, para Studio, `apps/molde-studio/package.json:52` `"pdfjs-dist": "^6.5.438"`) y `pdfjs-dist@6.4.299` anidada como `litert-ocr/pdfjs-dist` (litert-ocr la fija exacta: `bun.lock:1139` `"pdfjs-dist": "6.4.299"`).
- Quién importa cada una: `apps/molde-studio/src/lib/ocr/pdf-client.ts:26` `await import('pdfjs-dist')` resuelve a la de Studio — verificada en disco: `apps/molde-studio/node_modules/pdfjs-dist/package.json` → `"version": "6.5.438"`. `litert-ocr` usa la suya (6.4.299) internamente. El único importador de la lib en src de Studio es pdf-client.ts (grep `pdfjs-dist` en apps → 2 líneas, ambas en ese archivo).
- Consecuencia de seguridad/estabilidad: ninguna evidenciada; es duplicación de peso en bundle. El worker de pdf.js se carga por CDN con `pdfjs.version` interpolado (pdf-client.ts:27) → siempre coincide con la versión que importa Studio (6.5.438). → handoff F7 (duplicación), sin hallazgo nuevo más allá de F5-009.

## 9. Tests de la app (`bun test` ejecutado)

```
$ cd apps/molde-studio && bun test
 125 pass
 0 fail
 405 expect() calls
Ran 125 tests across 11 files. [109.00ms]
```
11 archivos de test en `tests/` (correcciones-post-verificacion, declaracion-resumen, descarga, escala-motor, fase8-clustering, medicion-rect-tarjeta, ocr-geometria, resumen-corrida, ubicacion-verificada, veredicto-campo, votos-referencia — `find`). Ninguno cubre las rutas API ni el saneo de upload (sin tests de integración HTTP; F1-003 ya registró que CI no corre estos 125). Además `tests/database-runtime-build.sh` + `tests/python-runtime-*.sh` (harness shell para `.zscripts/`) no son ejecutados por `bun test` ni por CI.

## 10. Cobertura src/lib (leído vs NO REVISADO)

| Módulo | Estado |
|---|---|
| `api-guard.ts`, `db.ts`, `repo.ts`, `repo-idb.ts`, `repo-types.ts`, `studio-store.ts`, `descarga.ts`, `utils.ts` | ANALIZADO (leído completo) |
| `ocr/ocr-client.ts`, `ocr-tesseract.ts`, `ocr-persistencia.ts`, `ocr-progreso.ts`, `ocr-geometria.ts`, `pdf-client.ts` | ANALIZADO (leído completo) |
| `molde/autoría.ts`, `votos-referencia.ts`, `canvas-url.ts`, `universal-engine.ts`, `universal-types.ts` | ANALIZADO (leído completo; los 2 últimos son shims re-export de scanner-core) |
| `molde/types.ts`, `tipos-campo.ts`, `imageproc.ts`, `tabla-detect.ts`, `geometria-editor.ts`, `normalizar.ts`, `deteccion-quad.ts`, `declaracion-resumen.ts`, `resumen-editor.ts`, `resumen-corrida.ts`, `auditoria.ts`, `importar-e14.ts`, `importar-chandra.ts` (2.478 líneas) | NO REVISADO — lógica de autoría/edición client-side sin superficie de red ni BD; fuera del foco F5 (API/BD/amenazas). Se recomienda cobrizar calidad en F7 |
| `components/studio/**` (17 componentes + 8 hooks) | NO REVISADO con detalle — se leyeron solo los puntos donde conectan con la API (`VerificacionTab` vía grep de subirArchivo/fuenteUrl, `useCapaOcr` vía grep). UI client-side |

## 11. Hallazgos

### [F5-001] Escrituras de la API sin chequeo de Origin ni auth por defecto: superficie CSRF + DNS rebinding sobre un CRUD abierto (y el scaffold contempla exponerlo)
- **Severidad:** Alto
- **Área:** studio · seguridad
- **Ubicación:** src/lib/api-guard.ts:44-61; las 6 rutas usan solo `protegerEscritura`; sin middleware.ts en toda la app
- **Evidencia:** api-guard.ts:48-54 `export function protegerEscritura(req: NextRequest): NextResponse | null { const token = process.env.X_API_TOKEN; if (token) { if (req.headers.get('x-api-token') !== token) { … 401 … } }` — el token es opcional y por defecto ausente (no existe `.env`; F0). Grep `-i "origin"` en src → solo `img.crossOrigin` y CSS; ningún chequeo del header `Origin`/`Referer` ni del `Host`. `find . -name "middleware.*"` (sin node_modules/.next) → vacío. api-guard.ts:3-5 reconoce el diseño abierto: "mientras el despliegue público sea Pages (estático, sin API) el CRUD queda abierto por diseño".
- **Reproducción:** no ejecutado contra server (prohibido arrancar `next dev`). Análisis estático completo (rutas leídas íntegras) + repro del saneo en `AUDITORIA/repros/f5-upload-saneo.mjs`. Cadena CSRF/POST documentada en §4.2: `req.json()` no valida Content-Type (moldes/route.ts:21-24, pruebas/route.ts:71-76) y `/api/upload` acepta multipart directo → POST CSRF factible desde cualquier sitio web; PUT/DELETE quedan cubiertos por preflight CORS; DNS rebinding evade CORS al no validar `Host`.
- **Impacto:** un sitio malicioso abierto en otra pestaña puede escribir en la biblioteca local del usuario (crear moldes falsos, corridas envenenadas con `fuenteUrl` externa, subir archivos); con DNS rebinding (sin defensa Host/Origin) también LEE toda la biblioteca y los documentos. El Caddyfile incluido (`:81` → localhost:3000) y `.zscripts/start.sh` (`HOSTNAME=0.0.0.0`) muestran que el modo servidor se despliega públicamente en el flujo del sandbox: ahí el CRUD es abiertamente público sin token.
- **Recomendación:** chequeo de `Origin`/`Host` (allow-list localhost) en `protegerEscritura` (o middleware), token por defecto en modo servidor no-Pages, y documentar el modelo de amenaza en SECURITY.md. No implementar (R12).
- **Confianza:** Alta (ausencia verificada leyendo TODAS las rutas completas + grep + find, R12) · **Estado:** Confirmado (la superficie; la ejecutabilidad del CSRF JSON vía text/plain es Media)

### [F5-002] El servidor NO escucha solo en localhost: `next dev -p 3000` y el standalone hacen bind a todas las interfaces
- **Severidad:** Medio
- **Área:** studio · seguridad
- **Ubicación:** apps/molde-studio/package.json:8,11; next/dist (16.4.6) cli/next-dev.js:305, server/lib/start-server.js:251, build/utils.js:1205; .zscripts/start.sh; Caddyfile:15-22
- **Evidencia:** package.json:8 `"dev": "next dev -p 3000 2>&1 | tee dev.log"` (sin `-H`); next-dev.js:305 `const host = options.hostname;` (undefined sin flag) → start-server.js:251 `server.listen(port, hostname);`. Plantilla standalone: `const hostname = process.env.HOSTNAME || '0.0.0.0'` (build/utils.js:1205) y `package.json:11` `"start": "NODE_ENV=production bun .next/standalone/apps/molde-studio/server.js …"`. El scaffold lo fuerza: `.zscripts/start.sh` `export HOSTNAME="${HOSTNAME:-0.0.0.0}"`.
- **Reproducción:** `node -e "const s=require('net').createServer(); s.listen(0, undefined, ()=>{ console.log(JSON.stringify(s.address())); s.close(); });"` → `{"address":"::","family":"IPv6","port":46669}` (listen sin host = todas las interfaces). No se arrancó el server de la app (prohibido).
- **Impacto:** la app es alcanzable desde la LAN (y desde cualquier VM/contenedor del equipo) sin auth: CRUD abierto + lectura de `/api/pruebas` (nombres de archivo, URLs fuente) y descarga de documentos por UUID. El plan y los docs hablan de "localhost:3000"; el disco dice 0.0.0.0.
- **Recomendación:** `-H 127.0.0.1` en dev y `HOSTNAME=127.0.0.1` por defecto en start salvo deploy explícito; combinar con F5-001.
- **Confianza:** Alta (código citado + semántica Node ejecutada; el bind real de Next no se observó en vivo) · **Estado:** Confirmado

### [F5-003] README de Studio afirma "autenticación" (no existe ninguna) y "z-ai-web-dev-sdk" (no está en el proyecto)
- **Severidad:** Medio
- **Área:** docs · seguridad
- **Ubicación:** apps/molde-studio/README.md:15, README.md:11
- **Evidencia:** README.md:15 "La aplicación usa **rutas de API** (`src/app/api`), **base de datos** y **autenticación**, por lo que **no puede ejecutarse en GitHub Pages**"; README.md:11 "- **z-ai-web-dev-sdk** (extracción de datos asistida por IA)". Realidad: `grep -rni "autentic\|login\|signin\|session" src --include="*.ts" --include="*.tsx"` → 0 resultados; `grep -rn "z-ai-web-dev-sdk" src package.json next.config.ts` → 0 resultados; el único mecanismo es el token opcional de api-guard.ts (X_API_TOKEN, apagado por defecto).
- **Reproducción:** greps de arriba (salida literal en §1/§4.1 de este informe).
- **Impacto:** un lector/auditor asume que la app tiene login (no lo tiene) y una integración IA que no existe; la razón real de "no puede correr en Pages" es la API + BD, no la autenticación. Contradice la regla del repo de que el disco manda.
- **Recomendación:** reescribir L15 (API+BD como motivo; señalar `X_API_TOKEN` como hardening opcional) y quitar la dependencia fantasma del stack de L11.
- **Confianza:** Alta · **Estado:** Confirmado

### [F5-004] Ruta de la BD inconsistent entre 3 documentos: AGENTS.md raíz dice `prisma/db/custom.db`, `.env.example` usa `../db/custom.db` y el README del Studio sugiere `./db/custom.db`
- **Severidad:** Bajo
- **Área:** docs · privacidad
- **Ubicación:** AGENTS.md:428; apps/molde-studio/.env.example:4; apps/molde-studio/README.md:24
- **Evidencia:** AGENTS.md:428 "sirve de Prisma+SQLite (`apps/molde-studio/prisma/db/custom.db`, NO de IndexedDB como decía…". `.env.example:4` `DATABASE_URL=file:../db/custom.db` (relativa al schema → `apps/molde-studio/db/custom.db`). README.md:24 `echo 'DATABASE_URL="file:./db/custom.db"' > .env` (→ `apps/molde-studio/prisma/db/custom.db`). `.zscripts/database-runtime-build.sh` apunta a `db/custom.db`.
- **Reproducción:** `git check-ignore -v` sobre ambas rutas → ambas ignoradas (`*.db` y `/db/`): el claim de privacidad de AGENTS ("los dos ignorados por .gitignore") se cumple en CUALQUIERA de las dos ubicaciones; el resto de los claims del handoff F1 (Prisma+SQLite, no IndexedDB, arranca vacía sin seed) CONFIRMADOS (§1).
- **Impacto:** dónde vive la BD real depende de qué instrucción sigas; un auditor que busque `prisma/db/custom.db` tras arrancar con `.env.example` no la encontrará (y viceversa). Menor riesgo de confusión en la guarda V6 (que ya documenta sus límites: protege la historia de git, no la máquina).
- **Recomendación:** fijar UNA ruta canónica en `.env.example` y citarla desde AGENTS.md/README.
- **Confianza:** Alta · **Estado:** Confirmado

### [F5-005] moldes/pruebas aceptan del cliente strings y JSON sin límite de tamaño ni formato: `imagenRef`, `fuenteUrl`, `fuenteUrls`, `archivo`, `resultados` y el bloque `paginasRef` del json entran a la BD tal cual
- **Severidad:** Medio
- **Área:** studio · seguridad
- **Ubicación:** src/app/api/moldes/route.ts:34-42; src/app/api/moldes/[id]/route.ts:24-41; src/app/api/pruebas/route.ts:77-95; packages/scanner-core/molde/universal-types.ts:1217-1260 (qué NO valida)
- **Evidencia:** moldes/route.ts:40 `imagenRef: body.imagenRef ?? null,` (string arbitrario persistido). pruebas/route.ts:82-91: `fuenteUrl: typeof body.fuenteUrl === 'string' && body.fuenteUrl ? body.fuenteUrl : null` y `fuenteUrls: Array.isArray(body.fuenteUrls) && … every((u) => typeof u === 'string' && u) ? JSON.stringify(body.fuenteUrls) : null` — solo chequea TIPO, no formato de URL ni tamaño; :92 `resultados: typeof body.resultados === 'string' ? body.resultados : JSON.stringify(body.resultados)` — sin límite. `esMoldeUniversal` valida el contrato pero no `paginasRef` (clave extra de autoría): puede llevar dataURLs gigantes dentro de `json`. Contraste: `/api/upload` (25 MB) y `/api/ocr` (4 MB) SÍ tienen límites.
- **Reproducción:** no ejecutado contra server; lectura completa de las rutas (R12 cumplido: se citó la capa de validación existente — `esMoldeUniversal` — antes de afirmar la ausencia para el resto de campos).
- **Impacto:** combinado con F5-001 (CRUD abierto), un POST CSRF/programático puede envenenar corridas con `fuenteUrl: "http://attacker/…"` (el cliente la descarga al re-ejecutar: VerificacionTab:996 `repo.resolverUrl(corrida.fuente_url)` → fetch) o inflar la SQLite con payloads de cientos de MB (sin límite de body en route handlers). En uso normal del propio dueño el riesgo es bajo; el hallazgo es de frontera API.
- **Recomendación:** validar formato `/api/upload/<uuid>.<ext>` en `fuenteUrl`/`fuenteUrls`/`imagenRef` (misma regex del ocr route), límite de bytes por body, y validar `paginasRef` si entra en la BD.
- **Confianza:** Media (código leído; comportamiento runtime no ejecutado) · **Estado:** Confirmado (el código), el exploit depende de F5-001

### [F5-006] GET /api/upload sirve contenido sin validar (solo extensión/MIME declarado), sin nosniff/Content-Disposition/CSP y con `Cache-Control: public, immutable`
- **Severidad:** Bajo
- **Área:** studio · seguridad · privacidad
- **Ubicación:** src/app/api/upload/[[...file]]/route.ts:53-60 (extDeTipo), 34-42 (EXT_MIME), 154-160 (headers)
- **Evidencia:** L157-159 `'Content-Type': EXT_MIME[ext] ?? 'application/octet-stream'`, `'Cache-Control': 'public, max-age=31536000, immutable'`. No hay sniffing de magic bytes (POST confía en `file.type`/extensión — repro: `mime="image/png"` acepta contenido arbitrario). Sin `Content-Disposition` ni `X-Content-Type-Options` ni CSP en ninguna respuesta (grep CSP/nosniff → vacío). Contraste con el sidecar OCR: ocr route:116-117 `'Cache-Control': 'private, no-store'` — "Texto de un documento: no debe quedar en cachés compartidas".
- **Reproducción:** repro ejecutado (`f5-upload-saneo.salida.log`): contenido arbitrario aceptable bajo ext de imagen; `bomba.svg`/`text/html` BLOQUEADOS (sin content-type ejecutable servido → no se encontró ruta a stored XSS en navegadores modernos; heic/heif/pdf/imagen/* no ejecutan script como documento de página).
- **Impacto:** bytes arbitrarios publicados en el origen con caché pública e immutable (en un deploy VPS tras Caddy, un cache intermedio puede retener documentos); un PDF malicioso se renderiza inline. Riesgo local real bajo; el hallazgo es la inconsistencia con la propia política del sidecar.
- **Recomendación:** `Cache-Control: private, no-store` (o al menos no-`public`) para los documentos, `X-Content-Type-Options: nosniff`, y opcionalmente validar magic bytes al POST.
- **Confianza:** Alta (repro ejecutado + código) · **Estado:** Confirmado

### [F5-007] El rate-limit por IP confía en `x-forwarded-for`/`x-real-ip` del cliente → 60/min bypaseable con un header
- **Severidad:** Bajo
- **Área:** studio · seguridad
- **Ubicación:** src/lib/api-guard.ts:18-24
- **Evidencia:** `function ipDe(req: NextRequest): string { return ( req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local' ); }` — sin proxy, el cliente define esos headers; cada petición con un XFF distinto crea una IP nueva y nunca alcanza el límite (`sobreLimite`, L26-42).
- **Reproducción:** no ejecutado (no server). Lectura directa del archivo completo (única capa de limitación).
- **Impacto:** el único control además del token opcional es decorativo frente a un cliente hostil (CSRF no puede setear headers arbitrarios en form-post, pero fetch cross-origin sí envía XFF solo en preflight... matiz: en fetch cross-origin simple XFF no es safelisted → no CSRF; el bypass aplica a clientes directos/rebinding). Con token configurado el impacto es nulo.
- **Recomendación:** usar la IP del socket salvo detrás de un proxy de confianza (flag de entorno), o documentar que solo vale tras Caddy.
- **Confianza:** Media · **Estado:** Confirmado

### [F5-008] Las 6 rutas devuelven `(e as Error).message` crudo en sus 500s → mensajes de fs/Prisma pueden filtrar rutas del sistema
- **Severidad:** Bajo
- **Área:** studio · seguridad
- **Ubicación:** moldes/route.ts:44-46; moldes/[id]/route.ts:44-46,58-60; pruebas/route.ts:98-100; pruebas/[id]/route.ts:78-80,95-97; upload/[[...file]]/route.ts:123-125; ocr/[[...file]]/route.ts:259-261
- **Evidencia:** patrón idéntico en las 6: `} catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }` — p. ej. un fallo de `writeFile` (EACCES/ENOSPC) devuelve el mensaje con la ruta absoluta completa de `uploads/`; errores de Prisma incluyen fragmentos de query/esquema.
- **Reproducción:** no ejecutado (no server); lectura completa de las 6 rutas (todas contienen el patrón; conteo 8 catch con `.message`).
- **Impacto:** fuga menor de rutas/estructura a cualquier cliente (local o público sin token). Coherente con el modelo abierto, pero innecesario.
- **Recomendación:** mapear errores conocidos a mensajes genéricos y loguear el detalle server-side (ya hay logs con `tee`).
- **Confianza:** Media · **Estado:** Confirmado

### [F5-009] El runtime de Studio NO es 100 % same-origin: LiteRT descarga ~34 MB de HuggingFace + jsdelivr y pdf.js carga su worker desde jsdelivr (Tesseract sí es same-origin)
- **Severidad:** Info
- **Área:** privacidad · docs
- **Ubicación:** src/lib/ocr/pdf-client.ts:26-28; src/lib/ocr/ocr-client.ts:18-21; scripts/preparar-ocr.mjs:14; docs/API.md:107-120
- **Evidencia:** pdf-client.ts:27 `pdfjs.GlobalWorkerOptions.workerSrc = \`https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs\`;`. litert-ocr dist/index.js:194 `var MODEL_BASE = \`https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/\`;` y :208 `LITERT_WASM_BASE = \`https://cdn.jsdelivr.net/npm/@litertjs/core@2.5.3/wasm/\``. El repo lo declara: API.md:113-116 "Sus pesos (~34 MB) se descargan la primera vez (CDN/HuggingFace, cacheados por sha256)" y :118-120 "Pendiente conocido: pdf.js sigue cargando su worker desde jsdelivr; un PDF en un equipo sin red fallará". Tesseract: ocr-tesseract.ts:57-63 worker/core/lang same-origin; preparar-ocr.mjs:14 "Runtime queda 100 % same-origin: sin CDN, sin red en producción" (scoped a los assets del verificador).
- **Reproducción:** no ejecutado (nada se descargó; auditoría read-only, prohibido descargar). Orígenes leídos del bundle instalado.
- **Impacto:** sin red en el primer uso, la capa LiteRT y los PDFs fallan (degradación a error tras reintento, ocr-client.ts:112-129); la privacidad de los DOCUMENTOS se mantiene (descargas entrantes; `ocr-client.ts:20-21` "ningun documento, foto o molde sale del equipo" sigue siendo cierto según el inventario — handoff F6 para consolidarlo con Tamiz).
- **Recomendación:** self-hostear `pdf.worker.min.mjs` y pre-cachear los pesos LiteRT (el propio API.md lo lista como pendiente).
- **Confianza:** Alta (URLs leídas del paquete instalado y del código) · **Estado:** Confirmado

### [F5-010] `typescript.ignoreBuildErrors: true` en ambos modos y `scripts/` excluido del typecheck
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** next.config.ts:34-36,43-45; tsconfig.json:39-44
- **Evidencia:** next.config.ts:34-36 (rama estática) y :43-45 (standalone): `typescript: { ignoreBuildErrors: true, },` — `next build` verde aunque haya errores de tipo. tsconfig.json:40-44 `"exclude": ["node_modules", "scripts"]` con comentario "El gate de CI es `bun run typecheck` (solo src/ + app)".
- **Reproducción:** lectura directa. (F0 midió `tsc --noEmit` exit 0 con esta misma config; no se ejecutó tsc con flags extra — ver §13.)
- **Impacto:** un error de tipo nuevo solo salta si CI corre typecheck (F1-003: CI sí corre typecheck de studio, pero NO sus tests); los scripts de `scripts/` viven sin typecheck permanente.
- **Recomendación:** apagar `ignoreBuildErrors` (CI ya es el gate; el build local debería ser igual de estricto) o al menos en el modo standalone.
- **Confianza:** Alta · **Estado:** Confirmado

### [F5-011] El `mkdir -p` del build standalone enmascara un standalone ausente, y `dev`/`start` con `| tee` pierden el exit code de Next
- **Severidad:** Bajo
- **Área:** calidad · studio
- **Ubicación:** apps/molde-studio/package.json:8-11
- **Evidencia:** `"build": "next build && mkdir -p .next/standalone/apps/molde-studio/.next && cp -R .next/static .next/standalone/apps/molde-studio/.next/ && cp -R public .next/standalone/apps/molde-studio/"` — si `NEXT_PUBLIC_STATIC=1` (`output: "export"`, next.config.ts:30) no existe `.next/standalone`, el `mkdir -p` lo crea vacío y los `cp -R` copian `static`/`public` a un árbol falso con exit 0 (no ejecutado: deducción del flujo con next.config citado). `"dev": "next dev -p 3000 2>&1 | tee dev.log"` y `"start": "… | tee server.log"` — sin `pipefail`, el código de salida es el de `tee`.
- **Reproducción:** no ejecutado (build no corrido en la auditoría). El scaffold `.zscripts/build.sh` SÍ tiene el guard correcto (busca `server.js` y falla si falta), lo que confirma que el problema es conocido en el sandbox.
- **Impacto:** un build con la env variable equivocada "triunfa" sin producir servidor; un crash de `next dev`/`start` reporta exit 0 al runner.
- **Recomendación:** quitar el `mkdir -p` (fallar si falta standalone) o usar `build:static` explícito; `set -o pipefail` o `exec` sin tee.
- **Confianza:** Media (flujo leído, no ejecutado) · **Estado:** Confirmado

### [F5-012] Esquema Prisma sin `@@index([moldeId])` en Prueba; DELETE de moldes/pruebas no limpia `uploads/` (sin GC en modo servidor)
- **Severidad:** Info
- **Área:** calidad · studio
- **Ubicación:** prisma/schema.prisma:26-50; moldes/[id]/route.ts:50-61; pruebas/[id]/route.ts:85-97
- **Evidencia:** schema.prisma:26-50 — única relación `moldeId` sin `@@index`; las queries `findMany({ where: { moldeId } })` (pruebas/route.ts:28-38) y el include de conteo (moldes/route.ts:10) escanean la tabla. `DELETE /api/moldes/:id` hace `db.molde.delete` (moldes/[id]/route.ts:56) — la cascada borra las FILAS de pruebas pero los archivos en `uploads/` quedan en disco para siempre (en modo IDB sí hay GC de blobs: repo-idb.ts:213-242 "N-7b… antes quedaban MB huérfanos").
- **Reproducción:** lectura del schema completo y de las rutas.
- **Impacto:** irrelevante a escala local; en un VPS de larga vida el disco crece sin límite.
- **Recomendación:** `@@index([moldeId])` y un GC de `uploads/` sobre las `fuenteUrl(s)` referenciadas.
- **Confianza:** Alta · **Estado:** Confirmado

## 12. Lo que NO se hizo

- **NO se arrancó `next dev` ni `bun run start`** (prohibido por el plan): toda la superficie CSRF/DNS-rebinding/errores-500 es análisis estático con citas; los "Reproducción" de esos hallazgos no incluyen una ejecución contra server.
- **NO se ejecutó `prisma db push`, ni `db:generate` re-ejecutado, ni ningún acceso real a BD** (el Prisma client está generado por F0; no hay BD en el árbol — `prisma/db` y `db/` no existen).
- **NO se ejecutó el build** (`next build` / prepara-ocr): el análisis del build es lectura de scripts y next.config; el escenario "standalone falso" de F5-011 no fue ejecutado.
- **NO se descargó nada** (ni assets OCR ni modelos LiteRT; los orígenes se leyeron del bundle instalado en node_modules y del lock).
- **NO se ejecutó `bunx tsc` con flags extra** (p. ej. `--noUncheckedIndexedAccess`): el paso 7 del plan lo plantea como opcional ("solo se registran los errores que F0 dejó anotados"); F0 no dejó errores de Studio pendientes, y lo único anotable (scripts/ fuera del typecheck, ignoreBuildErrors) quedó registrado como F5-010 sin re-ejecutar tsc.
- **NO REVISADO:** 13 módulos de `src/lib/molde/` (autoría/edición client-side, 2.478 líneas) y los 17 componentes + 8 hooks de `components/studio/` con detalle (tabla §10, con las conexiones a API verificadas por grep: VerificacionTab → `repo.subirArchivo`/`fuenteUrl`). Motivo: sin superficie de red/BD; el foco de F5 (API/BD/amenazas) está completo.
- **NO verificado en vivo:** qué variante de core Tesseract elige la sonda SIMD (las 3 están vendorizadas — F1-005), ni el tamaño real de la descarga LiteRT (~34 MB es el claim del propio código).

## 13. Checklist DoD (F5)

- [x] Las 6 rutas API analizadas — moldes (§3.1), moldes/[id] (§3.2), pruebas (§3.3), pruebas/[id] (§3.4), upload (§3.5), ocr (§3.6); ninguna marcada NO REVISADO.
- [x] Esquema Prisma completo revisado — §2 (modelos, campos, imágenes-en-BD = No, validación del json = esMoldeUniversal con matiz paginasRef, relaciones/índices).
- [x] Upload: traversal/tipo/tamaño respondidos con citas o repro — §3.5 + §5 (repro ejecutado: traversal bloqueado en ambas capas; tipo = declarativo sin sniffing; tamaño = 25 MB post-parse).
- [x] Modelo de amenaza local documentado (CSRF/Origin incluido) — §4 (Origin: NO hay chequeo; CSRF: superficie POST; DNS rebinding: superficie; XSS local: sin ruta con content-types actuales; binding 0.0.0.0 documentado).
- [x] OCR y build standalone — §6 (2 motores, workers, assets same-origin vs CDN LiteRT/pdf.js) y §7 (cp -R, mkdir -p, tee, ignoreBuildErrors).
- [x] pdfjs-dist doble versión — §8 (Studio 6.5.438 / litert-ocr 6.4.299, verificado en node_modules).
- [x] `bun test apps/molde-studio` ejecutado con salida literal — §9 (125 pass / 0 fail / 405 expect / 11 files).
- [x] Typecheck/lint F0 — nada nuevo que reproducir; registrados los huecos estructurales (§7, F5-010).
- [x] Ritual de cierre — ESTADO.md lo actualiza la sesión principal (desviación operativa documentada en ESTADO.md); "Lo que NO se hizo" arriba; handoff abajo.

## 14. Conteo por severidad

**Crítico 0 · Alto 1 (F5-001) · Medio 3 (F5-002, F5-003, F5-005) · Bajo 6 (F5-004, F5-006, F5-007, F5-008, F5-010, F5-011) · Info 2 (F5-009, F5-012)** → **12 hallazgos.**

## 15. Handoff para F6/F8

1. **F6:** el Caddyfile + `.zscripts/start.sh` (`HOSTNAME=0.0.0.0`, `DATABASE_URL=/app/db/custom.db`) son la ruta de despliegue público del modo servidor — evaluar SECURITY.md contra ese flujo: CRUD sin token + `GET /api/pruebas` (nombres de archivo y URLs) + documentos por UUID con cache `public` (F5-001/F5-002/F5-006).
2. **F6 (inventario de red de Studio):** 3 orígenes externos en runtime — jsdelivr (pdf worker, pdf-client.ts:27), HuggingFace + jsdelivr (LiteRT, litert-ocr dist/index.js:194/208); Tesseract 100 % same-origin. El claim de privacidad de Studio es "ningún dato sale" (inbound-only), no "air-gap".
3. **F7:** tests de Studio (125) sin cobertura de las 6 rutas API ni del saneo de upload; `tests/*.sh` sin runner; `scripts/` fuera del typecheck; duplicación pdfjs-dist (6.4.299 + 6.5.438, §8).
4. **F8:** F5-001 y F5-002 son los candidatos a top-riesgos de Studio si se pondera el despliegue sandbox (Caddy :81 público); si el modelo de amenaza se limita a máquina local, bajan a Medio — decisión del consolidador.
5. El claim de AGENTS.md raíz asignado a F5 (Biblioteca Prisma+SQLite, no IndexedDB, vacía sin seed) quedó CONFIRMADO con el matiz de ruta de BD (F5-004); nada pendiente de esa línea.
