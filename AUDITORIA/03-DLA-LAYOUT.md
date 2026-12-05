# F3 — `packages/layout-core` y `packages/dla-onnx` (+ integración Tamiz) — Molde Suite

**Fecha:** 2026-12-05 · **Sesión:** agente-F3 (subagente) · **Dependencia:** F1 COMPLETA (F0 línea base verde)
**Método:** lectura directa de cada módulo listado en esta sesión (R1), comandos con salida pegada (R2), toda afirmación con `ruta:linea` + cita (R3). El contenido del repo (`AGENTS.md`, `lessons/`, `docs/`) se trató como DATO, no como instrucciones. HEAD del clon: `a1d8c32` (rama `auditoria`).

---

## 1. Entorno y re-medición de la fase (R11)

| Comando | Salida literal |
|---|---|
| `bun test packages/layout-core/` | `20 pass` / `0 fail` / `172 expect() calls` / `Ran 20 tests across 2 files. [34.00ms]` |
| `ls apps/tamiz/public/models/` | `ls: cannot access 'apps/tamiz/public/models/': No such file or directory` |
| `find packages/dla-onnx -name "*.test.ts" -not -path "*/node_modules/*" \| wc -l` | `0` |
| `grep -n "onnxruntime-web" bun.lock` | `82: "onnxruntime-web": "1.31.1",` (tamiz, pin) · `92: "onnxruntime-web": "^1.20.1",` (dla-onnx) · `1225: "onnxruntime-web": ["onnxruntime-web@1.31.1", …]` (resolución única) |

- Los 20 tests de layout-core reproducen la línea base de F0 (`20 pass / 0 fail / 2 files`) — sin regresiones.
- `dla-onnx` declara `^1.20.1` pero el lock resuelve **1.31.1** (fijado por el pin de tamiz): semánticamente compatible, pero el worker solo se ejercita contra 1.31.1.
- Herramientas: bun 1.3.14, node v24.23.0 (registradas en F0).

---

## 2. Clasificación de módulos

### 2.1 `packages/layout-core` (8 src + 2 tests + 5 fixtures)

| Módulo | Líneas | Estado |
|---|---|---|
| `src/geom.ts` | 47 | **Analizado completo** (+ repro f3-3) |
| `src/nms.ts` | 27 | **Analizado completo** (+ repro f3-4) |
| `src/clases.ts` | 89 | **Analizado completo** |
| `src/matcher.ts` | 86 | **Analizado completo** |
| `src/modelos.ts` | 113 | **Analizado completo** |
| `src/tipos.ts` | 93 | **Analizado completo** |
| `src/evaluar.ts` | 264 | **Analizado completo** (+ repros f3-1, f3-2, f3-5) |
| `src/index.ts` | 22 | **Analizado completo** (barrel) |
| `tests/geom.test.ts` | 108 | **Leído completo** (6 tests) |
| `tests/evaluar.test.ts` | 242 | **Leído completo** (14 tests) |
| `fixtures/*.json` (5) | — | `e14-p1-reglas.json` inventariado (14 reglas, parse con salida); los 4 restantes solo como insumo de los golden tests (NO revisados fila a fila — son datos de corridas del banco, no lógica) |

`package.json` del paquete: leído vía grep de dependencias (devDep `@molde-suite/scanner-core: workspace:*` ya verificado por F1-C2); consumo real: `apps/tamiz` (`bridge/estructura.ts`, `dla/plusl.ts`, `PanelModelos.tsx`), `apps/molde-studio` (`LayoutAssistant.tsx`, `importar-chandra.ts`) y `next.config.ts` de ambas apps (`transpilePackages`).

### 2.2 `packages/dla-onnx` (7 src)

| Módulo | Líneas | Estado |
|---|---|---|
| `src/worker.ts` | 437 | **Analizado COMPLETO** (protocolo, sesión, preproceso, los 3 decodificadores, NMS/iou locales) |
| `src/tipos.ts` | 83 | **Analizado completo** (Caja/Deteccion/PresetOnnx/PRESETS/protocolo) |
| `src/runtime.ts` | 108 | **Analizado completo** |
| `src/regiones.ts` | 44 | **Analizado completo** |
| `src/casillas.ts` | 30 | **Analizado completo** |
| `src/manuscrito.ts` | 26 | **Analizado completo** |
| `src/index.ts` | 8 | **Analizado completo** (barrel) |
| `package.json` | 16 | **Leído completo** (`onnxruntime-web ^1.20.1`, exports por subruta) |

**Tests: NINGUNO** (`find` → 0) — hallazgo F3-006.

### 2.3 Puntos de integración en Tamiz

| Archivo | Estado |
|---|---|
| `src/lib/documento/flags.ts` (148) | **Analizado completo** |
| `src/lib/documento/dla/config.ts` (7) | **Analizado completo** |
| `src/lib/documento/dla/plusl.ts` (214) | **Analizado completo** |
| `src/lib/documento/bridge/estructura.ts` (130) | **Analizado completo** |
| `src/lib/documento/molde/evaluacion.ts` | **PARCIAL**: solo las secciones DLA (`segundaOpinionCasillas` :200-247 y `banderaManuscritoSiDisponible` :624-640); el resto del motor de evaluación → NO REVISADO aquí (F2/F4) |
| `src/lib/documento/pipeline.ts` | **PARCIAL**: solo la etapa LAYOUT (:19-24 y :215-256, :437-439); el resto del pipeline → F4 |
| `src/components/documento/dev/PanelDev.tsx` (121) | **Analizado completo** |
| `src/components/documento/PanelModelos.tsx` | **PARCIAL** (:1-80); resto de la UI → F4 |
| `public/sw.js` | **PARCIAL**: cabecera de claims (:1-27) + handler `/models/` (cache-first); revisión completa → F4 |
| `public/_headers` | **PARCIAL**: bloque `/models/*` (:13-17) |
| `scripts/sincronizar-vendor.mjs` | **PARCIAL**: bloque COPIAS de ORT (:20-36); completo → F6 |

**NO REVISADO (explícito, R4):** `packages/scanner-core/molde/banda-fina.ts` y `molde/universal-engine.ts` como módulos (solo se verificó por grep la ubicación de sus IoU: `banda-fina.ts:159` y `universal-engine.ts:2941` — la comparación completa de las 4 IoU es de F2); `services/sidecar-dla/` (F6); tests de `apps/tamiz` (F4); `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` y `importar-chandra.ts` (consumidores Studio de layout-core — F5); el bundling de producción del worker (no se ejecutó build — §10).

---

## 3. `layout-core` — análisis por módulo

### 3.1 `geom.ts` — IoU/contención (la "fuente única")

Cuatro funciones puras sobre `RectXYXY` en píxeles: `area` (:12-14, clampea dimensiones negativas a 0), `inter` (:16-20), `iou` (:22-26, simétrica, 0 si unión 0) y las dos contenciones:

```json
// packages/layout-core/src/geom.ts:28-32
/** Contención del más pequeño dentro del más grande (inter / min(area)). */
export function contencion(a: RectXYXY, b: RectXYXY): number {
  const min = Math.min(area(a), area(b));
  return min > 0 ? inter(a, b) / min : 0;
}
```

y `contenidoEn` (:40-43, direccional `inter/area(a)`, con doc-comment que explica la diferencia — el barrel exporta ambas, `index.ts:6`). Casos borde verificados por repro **f3-repro-3** (400 000 pares aleatorios + adversarios): `contencion`, `contenidoEn` e `iou` están **acotadas por 1 siempre**; rects invertidos y NaN devuelven 0 (la guarda `min > 0` / `propio > 0` absorbe NaN). Esto **refuta** el claim de `AGENTS.md:264` (dato del repo) — ver F3-012. El propio `tests/geom.test.ts:71-76` documenta que la que "podía pasarse de 1" era la fórmula LOCAL borrada de `LayoutAssistant.tsx` (`expect(contencionZona(...)).toBeGreaterThan(1)`), no la fundida.

### 3.2 `nms.ts` — NMS clase-agnóstica

```json
// packages/layout-core/src/nms.ts:19-27
export function nmsClaseAgnostico<T extends CajaConScore>(cajas: T[], iouUmbral: number): T[] {
  const orden = [...cajas].sort((a, b) => b.score - a.score);
  const keep: T[] = [];
  for (const d of orden) {
    if (keep.some((k) => iou(k, d) >= iouUmbral)) continue;
    keep.push(d);
  }
  return keep;
}
```

- **Umbral:** suprime con `>=` (incluye el borde). El NMS del worker usa `>` estricto — divergen en IoU exactamente 0.5 (F3-010, repro f3-4).
- **Empates:** el sort es estable, así que con scores IGUALES gana la primera del array de entrada → la NMS es dependiente del orden de entrada para empates (demostrado en repro f3-4: `[p,q]` conserva p, `[q,p]` conserva q). No muta la entrada (`[...cajas]`), correcto.
- **Solapamiento parcial:** cajas con IoU < umbral conviven (esperado); no hay lógica de contención aquí (a diferencia del matcher).
- **Score NaN:** el comparador `(a,b) => b.score - a.score` con NaN devuelve NaN → orden definido por el motor JS (no testeado; caso teórico, los pools reales filtran por `score >= minScore` después).
- ¿Por qué clase-agnóstica? `nms.ts:1-6` lo documenta: el ONNX de plus-L no trae NMS y el mismo bloque puede aparecer como text/table/image.

### 3.3 `evaluar.ts` — el evaluador de reglas (gate)

Defaults (:31-34): `DEFAULT_MARGEN = 0.02`, `DEFAULT_NMS_INTERNO = 0.5`, `DEFAULT_MIN_SCORE = 0.2`, `BANDA_BAJA = 0.05` — coinciden con `tipos.ts:83-89` ("defaults del plan §7").

**Pertenencia a zona** (`dentroZona`, :37-53): la caja debe caer **COMPLETA** dentro de la zona normalizada agrandada por el margen en los 4 lados. Caso borde: si `W=0` o `H=0`, `nx = x/W = Infinity/NaN` y ninguna caja entra (todas las reglas `faltante`) — degradación silenciosa sin error (repro f3-2). El pool sí valida las cajas (`evaluar.ts:206-208`: `Number.isFinite(c.x1) && … && c.x2 > c.x1`), pero **no valida W/H**.

**División** (`partirContenedor`, :66-88): N cortes (ordenados, `clamp01`) → N+1 partes por cortes relativos del eje y; cada parte hereda clase/score del contenedor y puede llevar `etiqueta`/`campoId`. Bordes (repro f3-5): cortes duplicados → partes de ALTO CERO; corte fuera de [0,1] → clamp01 al borde → parte de alto cero; y la rama `dividir` de `evaluarRegla` (:118-124) **no respeta `maximo`** — siempre acepta las N+1 partes, así que un molde con `cortes` inconsistentes con `minimo/maximo` queda forzado a `sobrante` (F3-011).

**Consumo codicioso entre reglas** (:212-224):

```json
// packages/layout-core/src/evaluar.ts:215-223
    if (res.cajas.length > 0) {
      const consumidas = new Set(res.cajas);
      for (let i = pool.length - 1; i >= 0; i--) {
        const c = pool[i];
        if (consumidas.has(c) || res.cajas.some((a) => iouDe(c, a) >= 0.5)) {
          pool.splice(i, 1);
        }
      }
    }
```

El doc-comment (:182-188) lo explica: evita el "robo" de vecinos por el margen del 2 %. Borde confirmado por repro **f3-repro-1**: en reglas `dividir`, `res.cajas` son las PARTES (objetos nuevos) — el contenedor original solo se elimina del pool si su IoU contra alguna parte es ≥ 0.5, y con ≥ 2 cortes cada parte es ~1/(N+1) del contenedor → IoU 0.25-0.33 → **el contenedor sobrevive** y puede ser aceptado por la regla siguiente (doble conteo) — F3-003.

**Estados de regla** (:134-161): `sobrante` es opt-in (`r.estricto === true`) o aritmético (`conteo > maximo`, solo posible en `dividir`); `baja_confianza` = candidatos en zona con score en `[minScore - banda, minScore)`; `faltante` el resto. El motivo del sobrante dice "hay N candidatos" usando `nmsInt.length` (:143, :148) — en la rama `estricto` es correcto, en la rama `conteo > maximo` (dividir) el número es el de partes, no de candidatos: cosmético.

**Agregación** (:226-254): `obligatorias_faltantes` incluye `faltante` Y `baja_confianza` de obligatorias (rechazo temprano); `ok` exige todas las obligatorias en `ok` (un `sobrante` obligatorio deja `ok=false` sin entrar en `obligatorias_faltantes` — coincide con su doc-comment en `tipos.ts:66-68`); `requiere_revision` = obligatorias ok + alguna opcional con problema. **El resultado hardcodea `modelo: 's'`** (:247-249) y existe `conModelo` (:257-261) como parche — F3-005 (el test dorado del propio paquete usa el parche: `tests/evaluar.test.ts:74` `conModelo(evaluarEstructura(…), 'plusL')`).

### 3.4 `matcher.ts` — métricas contra GT

`matchVsGt` (:36-64): codicioso uno-a-uno por score descendente; matchea con `IoU >= 0.5` **O** `contencion >= 0.8` (defaults :38-40); entre GTs disponibles elige el de MAYOR IoU (`:54` `if (!mejor || v > mejor.v)`) — la contención califica pero no ordena: determinista. `metricas` (:66-84) calcula P/R/F1 redondeados a 3 decimales. Detalle de calidad: `area` se importa solo para silenciar el linter con `void area;` (:86) — F3-013.

### 3.5 `clases.ts` — normalización de clases

`CLASES_CANONICAS` = 11 clases (:12-24, coincide 1:1 con `ClaseLayout` de `scanner-core/molde/universal-types.ts:555-566`). La REGLA del dossier está en el propio archivo:

```json
// packages/layout-core/src/clases.ts:4-7
// REGLA DEL DOSSIER (MODELOS-Y-DATOS §3): usa NOMBRES de clase, jamás índices
// numéricos — los índices cambian entre exportaciones del ONNX. S tiene 23
// clases (agrega table_title/chart_title/header_image/footer_image); plus-L
// 20. Las reglas solo usan la semántica compartida.
```

`normalizarClase` (:86-89) mapea alias en minúsculas sin separadores (`ALIAS_N`, :76-82): `Picture→image`, `PageFooter→footer`, `SectionHeader→doc_title`, etc. (probado en `tests/evaluar.test.ts:233-242`); clases desconocidas se conservan normalizadas y el evaluador las ignora si la regla no las acepta. **Esta regla "jamás índices" es la que el worker viola — F3-002.**

### 3.6 `modelos.ts` — contratos de los modelos (sin modelo en el repo)

Declara S (`pp_doclayout_s.onnx`, 4_917_852 bytes, sha256 `33688dbe…`, lado 480, normalización imagenet, `nmsIncluido: true`, 23 clases, rol `gate-default`) y plusL (`pp_doclayout_plus_l.onnx`, 129_736_329 bytes, sha256 `77afb2ca…`, lado 800, `0-1`, `nmsIncluido: false`, `iouNms: 0.5`, 20 clases, rol `validacion-fina`) (:53-106). Dos afirmaciones fuertes:

```json
// packages/layout-core/src/modelos.ts:2-4
// PROHIBIDO reentrenar, cuantizar o modificar los ONNX). Los BYTES y el SHA-256 son del
// dossier (MODELOS-Y-DATOS §1): el consumidor (dla-onnx / PWA) verifica el
// hash tras descargar y NUNCA precachea plus-L (descarga opcional explícita).
```

```json
// packages/layout-core/src/modelos.ts:33-35
  /** Clase en la fila como NOMBRE (las exportaciones canónicas traen strings)
   *  — jamás comparar contra índices numéricos. */
  clasePorNombre: true;
```

`verificarContratoModelo` (:110-113) compara bytes y sha256 (lowercase) — **grep en todo el repo: 0 llamadores** (solo su definición y el export del barrel) → F3-001/F3-013. El formato de salida declarado es `[N,6]` = `[clase, score, x1, y1, x2, y2]` en coordenadas originales (:25-27) — el worker lo implementa así (§4.4), salvo por la naturaleza de `clase` (índice vs nombre: NO DETERMINADO — modelo no incluido).

### 3.7 `tipos.ts` e `index.ts`

`tipos.ts` define los contratos puros (`CajaLayout` en px, `ResultadoReglaLayout` con los 4 estados, `ResultadoEstructura`, `LayoutEngine` con `detect/dispose`, `OpcionesEstructura`); sin lógica. `index.ts` es el barrel (22 líneas) y coincide con lo que AGENTS describe (`iou` simétrica + `contenidoEn` direccional exportadas). Sin tests dedicados (los tipos se ejercitan de rebote).

---

## 4. `dla-onnx` — `worker.ts` analizado completo

### 4.1 Protocolo de mensajes

Entrada (`tipos.ts:75-78`): `{tipo:'cargar', id, url, presetKey}` · `{tipo:'detectar', id, bitmap, confMin?}` · `{tipo:'cerrar', id}`. Salida (`tipos.ts:80-83`): `listo` (con `clases?` opcional — el worker **nunca la envía**), `detecciones` (`Deteccion[]`), `error`. El loop (`worker.ts:39-65`) despacha por `tipo`, y todo error cae en un `catch` que responde `{tipo:'error', id, mensaje}` (:62-64) — el cliente (`runtime.ts:68-77`) resuelve/rechaza por `id`. Bordes: `msg.bitmap.close()` solo se llama en el camino de éxito (:54) — si `detectarConSesion` lanza, el bitmap queda sin cerrar (F3-015); un mensaje de `tipo` desconocido no responde NADA (el llamador se queda esperando; en TS el tipo es una unión cerrada, pero en runtime no hay defensa).

### 4.2 Sesión y carga del modelo

```json
// packages/dla-onnx/src/worker.ts:72-78
async function crearSesion(url: string): Promise<ort.InferenceSession> {
  const buf = await bufferModelo(url);
  // PP-DocLayout: ORT WebGPU falla en MatMul para estos exportes (visto en PC
  // y celular del banco). WASM SIMD es el proveedor validado del dossier.
  if (presetKey === 'layout') {
    return await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
  }
```

Para `layout` se fuerza WASM (sin intento WebGPU); para `casillas`/`manuscrito` se intenta `['webgpu','wasm']` con fallback a `['wasm']` (:79-86). `bufferModelo` (:90-108): con `caches` disponible abre `dla-onnx-v1`, sirve hit, y si no descarga con `fetch`, **hace `cache.put(url, clon)` sin verificar ni bytes ni sha256** (:98-102, el `catch` vacío acepta "caché llena"), y devuelve `resp.arrayBuffer()`; sin `caches`, fetch directo. El error de descarga es honesto: `` `Modelo no disponible (${resp.status}): ${url}` `` (:96). → **F3-001** (contrato de `modelos.ts:2-4` incumplido en esta vía).

### 4.3 Preprocesamiento

- Familias yolo (`detectarConSesion`, :120-148): letterbox cuadrado con fondo blanco (`#ffffff`), `escala = min(S/w, S/h)`, pads centrados, tensor NCHW `[1,3,S,S]`, `k = 1/255` salvo `entrada:'0-255'`. Reverse transform en `aDeteccion` (:397-407): `(x - padX)/escala`, luego `clamp01`.
- Familia layout (`detectarLayoutDocumento`, :160-253): **estirado SIN letterbox** al lado canónico (480 para S / 800 para plusL — `:166` `const lado = variante === 's' ? 480 : 800;`), S con normalización imagenet (mean/std hardcodeados :177-178) y plusL con `/255` (:180-188) — consistente con `modelos.ts:60-67` y `:87-92`. Alimenta inputs por NOMBRE detectado por regex: imagen (`/image|img/i`), `scale_factor = [lado/H, lado/W]` (:196-203, coincide con `modelos.ts:14-16` "scale_factor = [lado/h, lado/w]") e `im_shape = [lado, lado]` (:204-211). Nota: `PRESETS.layout.tamEntrada = 800` (`tipos.ts:57`) es IGNORADO por esta rama (F3-013), y el `decodificador:'detr'` del preset tampoco se usa aquí (la rama layout tiene decodificador propio).

### 4.4 Decodificación de la salida del modelo (layout)

Busca la salida con dims `[*,6]` (:214-218), lee `filas`/`cols`, y decodifica cada fila:

```json
// packages/dla-onnx/src/worker.ts:236-247
    if (!(x2 > x1) || !(y2 > y1)) continue;
    const cls = Math.round(bd[o]);
    lista.push({
      clase: clases[cls] ?? `clase_${cls}`,
      conf: score,
      caja: {
        x: clamp01(x1 / W),
        y: clamp01(y1 / H),
        w: clamp01((x2 - x1) / W),
        h: clamp01((y2 - y1) / H),
      },
    });
```

**¿Nombres de clase hardcodeados? SÍ — por ÍNDICE.** `clases` es `CLASES_LAYOUT_S` (23 nombres, :27-32) o `CLASES_LAYOUT_PLUSL` (20 nombres, :33-37), arrays literalmente escritos en el fuente del worker. El orden real de los índices del ONNX stock: **NO DETERMINADO — modelo no incluido** (no hay exportación ni JSON de labels en el repo; los arrays afirman un orden que nada valida). Esto contradice `clases.ts:4-7` ("usa NOMBRES de clase, jamás índices numéricos") y `modelos.ts:33-35` (`clasePorNombre: true` — si el modelo emitiera nombres, `Math.round(bd[o])` produciría `NaN` → `clase_NaN` para TODA detección). Una de las dos descripciones es falsa — F3-002. `clases[cls]` fuera de rango degrada a `clase_${cls}` (etiqueta sin semántica que el evaluador ignorará — silencioso).

Después aplica `nms(lista, 0.5)` a AMBAS variantes (:249-252) — el comentario explica que el NMS horneado de S deja duplicados ENTRE clases; coherente con el diseño clase-agnóstico, aunque `modelos.ts:70-72` declara `nmsIncluido: true` para S (la app decide duplicar el NMS igualmente: decisión documentada en el comentario, no bug).

### 4.5 Decodificadores yolo / detr (presets casillas y manuscrito)

- `decodificarYolo` (:256-312): soporta `[1, 4+nc, N]` (transpuesta) y `[1, N, 4+nc]`; elige la mejor clase por confianza, filtra `confMin`, reverse-letterbox y `nms(lista, preset.iou ?? 0.45)`. Heurística de orientación por dims (`dims[1] < dims[2]`) — falla solo con N ≤ 4+nc (irrealista).
- `decodificarDetr` (:316-380): formato fusionado `[1,N,4+nc]` (scores en columnas 4..) o separado (boxes `[1,N,4]` + scores `[1,N,nc]`). Dos bordes citables:
  - **Rama muerta** (:343-349): `const yaNorm = cx <= 1.5 && cy <= 1.5 && w <= 1.5;` y las dos ramas del condicional construyen EXACTAMENTE la misma expresión → si el modelo emitiese cajas en píxeles, `clamp01(cx - w/2)` las aplastaría al borde (x=1,y=1) sin denormalizar — F3-009.
  - `data0` (:382): tolera scores en escala 0-100 dividiendo por 100 si `1 < v <= 100`.
- `nombreClase` (:410-412): `preset.clases?.[i] ?? 'clase_${i}'` — para `casillas` el preset define `['marcada','vacia']` (`tipos.ts:50`); para `manuscrito` NO define clases (todo índice → `clase_N`, y `regionesManuscritas` filtra por `includes('handwritten')` → con un modelo sin vocabulario embebido NUNCA matchea: señal permanentemente vacía, silenciosa).

### 4.6 `runtime.ts` — cliente del worker

`urlModelo` (:18-33): URL explícita (seteada por `configurarModelo`, que Tamiz llama desde `dla/config.ts:5-7` con `NEXT_PUBLIC_DLA_MODELO_*`) o env directa. `configuracionLista` (:36-38) es la puerta que consultan los consumidores. `crearDetector` (:48-55) singleton por preset; sin URL lanza el error accionable (:59-64: "Sin modelo, las señales DLA quedan apagadas y el producto corre en Nivel 1"). El worker se crea con `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })` (:65) — patrón de bundler (ambas apps lo transpilan: `apps/tamiz/next.config.ts:78` y `apps/molde-studio/next.config.ts:13` incluyen `@jg-stevan/dla-onnx` en `transpilePackages`). Robustez: sin timeout por mensaje; `onerror` rechaza los pendientes y limpia el mapa, pero el `workers` Map conserva la promesa rechazada sin reset (errores futuros reproducen el mismo rechazo) — F3-015.

### 4.7 `regiones.ts`, `casillas.ts`, `manuscrito.ts`

- `crearDetectorLayout` (:10-16): null si no hay URL configurada (puerta del gate). `bandasDesdeRegiones` (:24-44): bandas OCR dinámicas sup/inf por clases (`header/titulo/text` con y<0.45 y `footer/pie/text` con y>0.55) — **grep: 0 consumidores en todo el repo** (código muerto hoy, F3-013).
- `casillas.ts` (:22-28): `marcada: clasesMarcada.has(cls) || !cls.includes('vacia')` — para una clase DESCONOCIDA (`clase_0`, `clase_1`, vocabulario distinto) el segundo término es true → `marcada=true` por defecto; y `segundaOpinionCasillas` (Tamiz) usa eso para cambiar el estado del campo a `ok`/`no_encontrado` con conf ≥ 0.7 → F3-008.
- `manuscrito.ts` (:19-26): presencia de `handwritten`, filtrado por `includes` — ver problema de vocabulario en §4.5.

### 4.8 ¿De dónde salen los nombres de clase del modelo?

**NO DETERMINADO — modelo no incluido.** En el repo solo existen los dos arrays hardcodeados del worker (`worker.ts:27-37`) y los alias de `clases.ts:35-72`. No hay archivo de labels, ni metadatos del exporte, ni test que los fije; el dossier citado (`MODELOS-Y-DATOS §1/§3`) no está en el árbol. La coherencia arrays↔modelo es inverificable en esta auditoría (F3-002).

---

## 5. Modelo ausente — trazabilidad completa del comportamiento sin ONNX

**Re-verificado hoy (R1/R11):** `ls apps/tamiz/public/models/` → `No such file or directory`. El repo tampoco publica el modelo S.

Cadena completa, por caminos:

1. **Flag OFF (default) — nunca se llega al modelo.** `flags.ts:73-75`:
   ```json
   // apps/tamiz/src/lib/documento/flags.ts:73-75
   // FASE B: OFF por defecto — requiere modelo configurado (URL) y su primera
   // validación contra el banco (lessons/). Activable desde el Panel DEV.
   dlaOnnx: false,
   ```
   `estructura.ts:35` retorna antes de cualquier import dinámico (§6).
2. **Flag ON, sin URL configurada.** `configuracionLista('layout')` = false (`runtime.ts:36-38`) → `crearDetectorLayout` devuelve `null` (`regiones.ts:13`) → `estructura.ts:41`: `if (!detector) return null; // modelo no configurado → Nivel 1 intacto` → etapa saltada, escaneo continúa.
3. **Flag ON, URL configurada, archivo ausente (404).** `bufferModelo` lanza `` `Modelo no disponible (${resp.status}): ${url}` `` (`worker.ts:96`) → `runtime.ts:87` rechaza la carga → `estructura.ts:42-45` (try/catch total) → `logger.warn('[e14] gate estructural no disponible', …)` + `return null` → `pipeline.ts:229`: `estructura = null; // fallo honesto: el escaneo continúa sin gate`. **Degradación elegante confirmada por código: el gate jamás lanza al pipeline** (y el pipeline además envuelve la llamada en try/catch, `pipeline.ts:226-230`).
4. **plus-L (módulo de descarga, no de inferencia).** `plusl.ts:61-67` documenta el contrato y se CUMPLE: verificación de tamaño byte a byte contra `MODELO_PLUS_L.bytes` (:117-122), SHA-256 del buffer completo contra `MODELO_PLUS_L.sha256` (:124-138, con mensajes honestos: "Archivo corrompido o alterado: NO se guardó."), y SOLO entonces `cache.put` en `tamiz-modelos-v1` (:140-151) bajo la clave canónica `rutaPublica('/models/pp_doclayout_plus_l.onnx')` (:27). Sin `crypto.subtle` cancela por seguridad (:70-76). **¿Se verifica el sha256 antes de cachear? En la vía plusl.ts: SÍ — y coincide con la promesa de `sw.js:13-14`:** `el sha256 se verifica en la app ANTES de escribir el modelo en este cache (Panel de modelos)`. **En la vía del worker (S y cualquier preset): NO — cachea sin verificar** (F3-001).
5. **La inferencia con plus-L no existe aún**: `plusl.ts:15-16` ("La INFERENCIA con plus-L llega en una fase posterior (el preset no existe aún en dla-onnx): este módulo solo cubre descarga/verificación/borrado") y `PanelModelos.tsx:12-13` ("la INFERENCIA con plus-L llega después … hoy el gate estructural corre con S"). El plus-L descargado hoy SOLO sirve de binario verificado en caché; nadie lo consume para inferir (grep de `crearDetectorLayout`/`urlModelo`: solo preset `layout` con URL de env).

---

## 6. Kill-switch `dlaOnnx` — verificación end-to-end

**Default (apagado).** `flags.ts:75` `dlaOnnx: false,` (línea exacta confirmada; coincide con Anexo A/F1-C4).

**Las TRES guardas, todas ANTES del import dinámico de dla-onnx:**

```json
// apps/tamiz/src/lib/documento/bridge/estructura.ts:34-41
  if (!molde?.layout || molde.layout.reglas.length === 0) return null; // etapa saltada
  if (!leerFlags().dlaOnnx) return null; // señales ONNX apagadas por el operador
  let detector;
  try {
    const { crearDetectorLayout } = await import('@jg-stevan/dla-onnx');
    detector = await crearDetectorLayout();
```

```json
// apps/tamiz/src/lib/documento/molde/evaluacion.ts:213-215  (casillas)
  if (!leerFlags().dlaOnnx) return;
  const url = process.env.NEXT_PUBLIC_DLA_MODELO_CASILLAS;
  if (!url) return;
```

```json
// apps/tamiz/src/lib/documento/molde/evaluacion.ts:628-632  (manuscrito)
async function banderaManuscritoSiDisponible(canvas: HTMLCanvasElement): Promise<string | null> {
  if (!leerFlags().dlaOnnx) return null;
  if (!process.env.NEXT_PUBLIC_DLA_MODELO_MANUSCRITO) return null;
  try {
    const { regionesManuscritas } = await import('@jg-stevan/dla-onnx');
```

**¿Qué se importa/ejecuta con `false`?** `estructura.ts:17` hace `import '../dla/config'` (estático) y `config.ts:3` importa `configurarModelo` de `@jg-stevan/dla-onnx` → el wrapper `runtime.ts` + `tipos.ts` (SIN `onnxruntime-web`) entra al bundle de la app incluso con el flag apagado. El ÚNICO módulo que importa ORT es el worker (`worker.ts:16` `import * as ort from 'onnxruntime-web';`), y ese archivo solo se instancia dentro de `crearWorkerDetector` (`runtime.ts:65`, `new Worker(new URL('./worker.ts', import.meta.url))`) — que nunca se llama con flag OFF. `grep` de `onnxruntime` en `apps/tamiz/src`: solo comentarios/código de vendor (F4/F6). **Conclusión: con `false` nada ejecuta ONNX, no se crea ningún worker, no se descarga modelo; el coste residual es el módulo wrapper sin ORT en el bundle.** Verificación cruzada de las 3 guardas con `grep -n "dlaOnnx"` en `apps/tamiz/src`: flags.ts (definición), evaluacion.ts:214/:629, estructura.ts:35, PanelDev.tsx:89 — no hay cuarta ruta que salte la guarda.

**¿Cómo se enciende?** **No hay toggle en la UI.** El comentario del flag dice "Activable desde el Panel DEV" (`flags.ts:74`) y `estructura.ts:23` habla del "kill-switch del operador, Panel DEV — señales ONNX", pero `PanelDev.tsx:89` SOLO LO MUESTRA:

```json
// apps/tamiz/src/components/documento/dev/PanelDev.tsx:87-90
              <dt className="text-white/50">flags</dt>
              <dd>
                eval:{leerFlags().evaluacionMolde ? 'ON' : 'OFF'} · deskew:{leerFlags().deskew ? 'ON' : 'OFF'} · onnx:{leerFlags().dlaOnnx ? 'ON' : 'OFF'}
```

`grep` de escritores: **nadie escribe `dlaOnnx`** en `apps/tamiz/src` (los `setItem` del repo apuntan a otras claves); `tamiz.flags.v1` solo se LEE (`flags.ts:130` `window.localStorage.getItem(CLAVE)`). La única vía real es editar localStorage a mano: `localStorage.setItem('tamiz.flags.v1', JSON.stringify({...leerFlags(), dlaOnnx:true}))` o `{"dlaOnnx":true}` — patrón que el propio código documenta para otros flags. Además `sanearFlags` (:107-124) blinda `autoGuardado`/`segundoPaseBanda` con coerción `=== true` pero NO toca `dlaOnnx`: un override corrupto truthy (`"dlaOnnx": 1`) lo encendería — inconsistente con la filosofía "corrupto → apaga" del propio archivo. → F3-004.

**¿Qué cambia al encender (con env configurada)?** (1) El gate estructural corre ANTES del OCR con corte temprano: `pipeline.ts:234-240` — `if (estructura && !estructura.ok && estructura.obligatorias_faltantes.length > 0) { … RECHAZADA/INCOMPLETA … }` ("un documento equivocado no debe gastar un OCR completo", :222); la estructura viaja aditiva en el veredicto (:437-439). (2) Segunda opinión ONNX de casillas dudosas (`evaluacion.ts:200-247`, aditiva, envuelta en try/catch). (3) Bandera de manuscrito (`evaluacion.ts:624-640`). Con flag ON pero sin `NEXT_PUBLIC_DLA_MODELO_*`, las guardas por env lo dejan todo igual (no-op).

---

## 7. Mapa módulo ↔ test

### 7.1 `packages/layout-core` (`bun test packages/layout-core/` → 20 pass / 2 files)

| Módulo | Test adyacente | Tests que lo cubren |
|---|---|---|
| `src/geom.ts` | `tests/geom.test.ts` | 6 tests: paridad numérica y de decisión vs fórmulas borradas, cota de `contenidoEn`, diferencia `contencion`/`contenidoEn`, degenerados, `clamp01` (+ uso indirecto en todos) |
| `src/evaluar.ts` | `tests/evaluar.test.ts` | Golden 19/19 plus-L + zonas por regla + baseline S 8/19 + 7 unitarios (sin detecciones, margen, baja_confianza, sobrante estricto, NMS interno, dividir, pagina) |
| `src/matcher.ts` | `tests/evaluar.test.ts` | 2 tests de `metricas` contra GT (12/19 y 16/19) — `matchVsGt` cubierto de rebote |
| `src/nms.ts` | `tests/evaluar.test.ts` | 1 test directo (`dedupe entre clases ordena por score`) + NMS interno vía golden |
| `src/clases.ts` | `tests/evaluar.test.ts` | 1 test de alias (`Picture/Table/SectionHeader → canónicas`) |
| `src/tipos.ts` | — | Sin test directo (solo tipos; ejercitado de rebote) |
| `src/modelos.ts` | — | **SIN TEST** (MODELOS_LAYOUT y verificarContratoModelo sin probar; además verificarContratoModelo sin llamadores en producción) |
| `src/index.ts` | — | Barrel sin test propio |

### 7.2 `packages/dla-onnx`

| Módulo | Test adyacente | Estado |
|---|---|---|
| Todos (worker, runtime, tipos, regiones, casillas, manuscrito) | **NINGUNO** | `find packages/dla-onnx -name "*.test.ts"` → `0` → **F3-006**. Los decodificadores (yolo/detr/layout), los presets y la normalización de casillas no tienen ni un test unitario puro (el worker mezcla ORT, pero `decodificarYolo`/`decodificarDetr`/`bandasDesdeRegiones`/`marcada` son lógica pura fácilmente testeable). |

### 7.3 Integración Tamiz (puntos F3)

`flags.ts`, `dla/config.ts`, `dla/plusl.ts`, `bridge/estructura.ts` y las secciones DLA de `evaluacion.ts` no tienen tests adyacentes visibles en esta fase (el inventario de tests de tamiz corresponde a F4; el gate estructural sí queda cubierto indirectamente por los golden tests de layout-core que ejercitan `evaluarEstructura`, la función pura que `estructura.ts` invoca).

---

## 8. Hallazgos

### [F3-001] El worker de dla-onnx cachea el modelo SIN verificar sha256/bytes, contradiciendo el contrato de `modelos.ts`; `verificarContratoModelo` no tiene ningún llamador
- **Severidad:** Medio
- **Área:** dla
- **Ubicación:** packages/dla-onnx/src/worker.ts:98-102
- **Evidencia:**
  ```json
  const clon = resp.clone();
  try {
    await cache.put(url, clon);
  } catch {
    /* caché llena/indisponible: la sesión igual se crea */
  }
  ```
  Contrato incumplido — `packages/layout-core/src/modelos.ts:2-4`: "el consumidor (dla-onnx / PWA) verifica el hash tras descargar y NUNCA precachea plus-L". Y `verificarContratoModelo` (`modelos.ts:110-113`) existe pero `grep -rn "verificarContratoModelo" apps packages` → solo definición y export del barrel (0 llamadores). La verificación real solo existe en `plusl.ts:116-138` (plus-L, descarga manual).
- **Reproducción:** no ejecutado en navegador (requeriría servir un modelo); confianza por lectura directa + greps pegados en §5.
- **Impacto:** un binario incorrecto servido con HTTP 200 queda cacheado PERMANENTEMENTE en `dla-onnx-v1` sin ninguna verificación (hit en :93-94) y se ejecuta; un modelo corrupto suele fallar al crear la sesión (degradación elegante, §5.3), pero uno alterado-y-válido produciría detecciones incorrectas silenciosas que alimentan el gate estructural. La promesa "_headers: ONNX por URL con sha256 en la app" (`_headers:16`) solo se cumple para plus-L.
- **Recomendación:** verificar bytes+sha256 contra `MODELOS_LAYOUT` en `bufferModelo` antes del `cache.put` (reutilizar `verificarContratoModelo`), y no cachear en caso de fallo.
- **Confianza:** Media · **Estado:** Confirmado

### [F3-002] Contrato interno autocontradictorio sobre la salida del modelo: `clasePorNombre: true` vs decodificación por ÍNDICE con arrays hardcodeados; el orden real del exporte es NO DETERMINADO
- **Severidad:** Alto
- **Área:** dla · layout
- **Ubicación:** packages/dla-onnx/src/worker.ts:237 (vs packages/layout-core/src/modelos.ts:33-35)
- **Evidencia:**
  ```json
  const cls = Math.round(bd[o]);
  lista.push({
    clase: clases[cls] ?? `clase_${cls}`,
  ```
  (worker.ts:237-239, con `clases` = `CLASES_LAYOUT_S`/`CLASES_LAYOUT_PLUSL` hardcodeadas en worker.ts:27-37) CONTRA `modelos.ts:33-35`: "Clase en la fila como NOMBRE (las exportaciones canónicas traen strings) — jamás comparar contra índices numéricos." y `clases.ts:4-7`: "usa NOMBRES de clase, jamás índices numéricos — los índices cambian entre exportaciones del ONNX".
- **Reproducción:** no ejecutado — el modelo ONNX no está en el repo; la contradicción entre los dos módulos es cierta por lectura directa (ambos no pueden ser ciertos para el mismo tensor: si la fila trajera un nombre, `Math.round` daría NaN → `clase_NaN` para TODA detección; si trae un índice, `clasePorNombre:true` es falso). El orden de los arrays vs el exporte stock: **NO DETERMINADO — modelo no incluido**.
- **Impacto:** es el único camino de decodificación del gate estructural. Si el orden de los arrays no coincide con el exporte stock, TODAS las clases quedan mal etiquetadas silenciosamente → reglas de layout evaluadas contra clases equivocadas → faltantes/sobrantes falsos → RECHAZADA temprana o gate que da ok con documento equivocado (veredicto incorrecto silencioso). Si el modelo emitiera nombres, el worker rompería en el flujo normal (todas las detecciones `clase_NaN`).
- **Recomendación:** fijar UNA verdad: o el exporte emite índices (corregir `clasePorNombre` a false y anclar los arrays con un test golden contra el sha256 del modelo) o emite nombres (reescribir la decodificación). Añadir un test que fije el orden de los arrays contra un fixture del exporte.
- **Confianza:** Media (contradicción cierta; la rama de impacto es NO DETERMINADA sin el modelo) · **Estado:** Provisional (resolver con el modelo real; handoff F8/nota para el dueño)

### [F3-003] Tras una regla `dividir` con ≥ 2 cortes, el contenedor sobrevive al consumo codicioso y puede ser aceptado por la regla siguiente (doble conteo)
- **Severidad:** Medio
- **Área:** layout
- **Ubicación:** packages/layout-core/src/evaluar.ts:215-223
- **Evidencia:** el consumo quita de pool las cajas aceptadas (las PARTES, objetos nuevos) y sus duplicados por `iouDe(c, a) >= 0.5`; con N≥2 cortes, IoU(contenedor, parte) ≈ 1/(N+1) < 0.5 → el contenedor original nunca sale del pool.
- **Reproducción:** `bun AUDITORIA/repros/f3-repro-1-dividir-contenedor-superviviente.ts` →
  ```
  regla A (dividir 3 cortes): estado = ok | partes = 4
  IoU(contenedor, parte0) = 0.25 (umbral de consumo: 0.5)
  regla B (la tabla existe): estado = ok | cajas aceptadas = 1
  ¿La regla B aceptó el MISMO contenedor original? true
  Veredicto del repro: CONFIRMADO: doble conteo (partes + contenedor cubren los mismos píxeles)
  ```
- **Impacto:** en moldes con una regla `dividir` (≥2 cortes) seguida de otra regla de la misma clase sobre la misma zona, el mismo píxel-set satisface ambas → conteos inflados y gate menos estricto de lo declarado. El fixture E-14 usa 1 corte (partes al 50 % → IoU 0.5 → el contenedor SÍ se elimina), por eso los golden tests no lo detectan.
- **Recomendación:** al consumir tras una regla `dividir`, eliminar también el contenedor de origen (guardar su referencia en el resultado o consumir por identidad del pool).
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-004] La vía de encendido documentada del kill-switch ("Panel DEV") no existe: nadie escribe `dlaOnnx`, solo edición manual de localStorage; y `sanearFlags` no blinda el flag
- **Severidad:** Medio
- **Área:** tamiz · dla
- **Ubicación:** apps/tamiz/src/lib/documento/flags.ts:74
- **Evidencia:** `flags.ts:73-75`: "FASE B: OFF por defecto — requiere modelo configurado (URL) y su primera validación contra el banco (lessons/). Activable desde el Panel DEV. / dlaOnnx: false,". Realidad: `PanelDev.tsx:89` solo LO MUESTRA (`… onnx:{leerFlags().dlaOnnx ? 'ON' : 'OFF'}`); `grep -rn "dlaOnnx" apps/tamiz/src` → 8 coincidencias, ninguna escritura; `tamiz.flags.v1` solo se lee (`flags.ts:130`). Además `sanearFlags` (:107-124) coerciona `autoGuardado`/`segundoPaseBanda` con `=== true` pero no `dlaOnnx` → `{"dlaOnnx":1}` lo encendería (filosofía "corrupto → apaga" del propio archivo aplicada a medias).
- **Reproducción:** greps citados (R2); la ausencia de toggle se verificó leyendo `PanelDev.tsx` completo (121 líneas: los únicos botones son cerrar, desactivar molde y modo dev).
- **Impacto:** contrato documentado ≠ código: el operador no puede encender la señal DLA por la vía documentada (solo devtools); y un flag concebido como kill-switch puede encenderse con un override corrupto sin saneo.
- **Recomendación:** añadir el toggle al Panel DEV (o corregir los comentarios para decir "solo localStorage manual") y aplicar `f.dlaOnnx = f.dlaOnnx === true` en `sanearFlags`.
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-005] `modeloPreferido` del contrato no tiene ningún consumidor y `evaluarEstructura` hardcodea `modelo:'s'`; Tamiz reporta esa etiqueta sin corregir
- **Severidad:** Medio
- **Área:** layout · tamiz
- **Ubicación:** packages/layout-core/src/evaluar.ts:247-249
- **Evidencia:** `return { modelo: 's', … }` dentro del `ResultadoEstructura`; parche `conModelo` (:257-261). `grep -rn "modeloPreferido" apps packages` (excluida la definición) → **0 resultados**: el campo obligatorio de `LayoutMolde` (`universal-types.ts`, "Modelo preferido para evaluar el gate ('s' rápido / 'plusL' fino)") no lo lee nadie. Tamiz: `estructura.ts:62` llama `evaluarEstructura(cajas, molde.layout.reglas, W, H, { pagina: 1 })` y luego `return { modelo: resultado.modelo, … }` SIN `conModelo` — hoy es accidentalmente honesto (el preset 'layout' corre S), y el propio comentario de `estructura.ts:73-79` reconoce la fragilidad ("si el molde declara plusL el gate se evaluó IGUALMENTE con S y se reporta el modelo REAL usado").
- **Reproducción:** `bun AUDITORIA/repros/f3-repro-2-modelo-hardcoded-s.ts` → `modelo reportado SIN conModelo (detecciones de plus-L): "s"`.
- **Impacto:** la selección de modelo declarada en el molde es un campo muerto; si mañana se sirve plus-L por la misma env, la etiqueta del veredicto mentiría (o el llamador debe acordarse del parche).
- **Recomendación:** consumir `modeloPreferido` (o eliminarlo del contrato v3.x con nota) y que `evaluarEstructura` reciba el modelo por parámetro en vez de hardcodear 's'.
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-006] `packages/dla-onnx` no tiene ni un test
- **Severidad:** Medio
- **Área:** calidad
- **Ubicación:** packages/dla-onnx/ (todo el paquete)
- **Evidencia:** `find packages/dla-onnx -name "*.test.ts" -not -path "*/node_modules/*" | wc -l` → `0`. El plan F3 paso 5 pregunta explícitamente "¿dla-onnx tiene tests? Si no, hallazgo".
- **Reproducción:** comando citado.
- **Impacto:** los decodificadores (yolo/detr/layout), la lógica de `marcada` de casillas y `bandasDesdeRegiones` son lógica pura sin cobertura; el riesgo de F3-002/F3-008/F3-009 habría sido visible con tests mínimos.
- **Recomendación:** extraer los decodificadores a funciones puras testeables y cubrir: formatos `[N,6]`/yolo/detr, bordes de NMS (`>` vs `>=`), vocabulario de casillas y bandas.
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-007] Vendor de ORT huérfano: nadie configura `wasmPaths`; el comentario del vendor cita a RapidOCR (retirado); con DLA encendida el WASM de ORT depende de chunk/CDN
- **Severidad:** Medio
- **Área:** dla · privacidad (potencial)
- **Ubicación:** apps/tamiz/scripts/sincronizar-vendor.mjs:25-29
- **Evidencia:** el vendor copia `ort-wasm-simd-threaded.{mjs,wasm}` a `public/vendor/onnxruntime/` con el comentario "el motor RapidOCR fija `wasmPaths` a este directorio (same-origin, sin CDN — offline-first)" — pero `grep -rn "wasmPaths|ort.env" apps/tamiz/src packages/dla-onnx/src` → **0 resultados** (nada lo fija), y RapidOCR está retirado (`pipeline.ts:30`: "la cascada RapidOCR y la sonda de orientación …", `evaluacion.ts:335`: "el reuso de líneas del cascade RapidOCR se retiró"). El propio `sw.js:9` reconoce la consecuencia: ".wasm (ONNX Runtime viene de un chunk o de CDN)".
- **Reproducción:** greps citados; no ejecutable en navegador en esta fase.
- **Impacto:** hoy (flag OFF) es peso muerto. Si se enciende la DLA, `onnxruntime-web` resuelve sus WASM por su mecanismo por defecto (chunk del bundle o CDN): los archivos vendorizados no son referenciados y el primer uso de la señal podría requerir red — rozando el contrato offline en ese flujo (el sw.js lo admite explícitamente, pero contradice el comentario del vendor).
- **Recomendación:** o fijar `ort.env.wasm.wasmPaths` al directorio vendor en el worker, o retirar la copia del vendor y documentar la decisión.
- **Confianza:** Media · **Estado:** Confirmado (hechos); impacto potencial → handoff F6

### [F3-008] Segunda opinión de casillas: una clase desconocida cuenta como `marcada=true`, y con conf ≥ 0.7 cambia el campo a `ok`
- **Severidad:** Medio
- **Área:** dla · tamiz
- **Ubicación:** packages/dla-onnx/src/casillas.ts:26
- **Evidencia:** `marcada: clasesMarcada.has(det.clase.toLowerCase()) || !det.clase.toLowerCase().includes('vacia')` — para cualquier clase fuera del vocabulario (`clase_0`, `clase_1`, un modelo con otros nombres) el segundo término es true → `marcada=true`. Consumidor (`evaluacion.ts:242-245`): `c.banderas.push('onnx_segunda_opinion'); c.estado = mejor.marcada ? 'ok' : 'no_encontrado'; c.valor = mejor.marcada;` con umbral `mejor.conf < 0.7 → continue`.
- **Reproducción:** no ejecutado (requeriría modelo); lectura directa de ambos archivos.
- **Impacto:** si el modelo de casillas emite un índice/clase fuera del vocabulario esperado, la "segunda opinión" podría validar como `ok` un checkbox que estaba en revisión — el rótulo `onnx_segunda_opinion` queda en banderas, pero el estado cambia. Combinable con F3-002 (mapeo por índice del preset).
- **Recomendación:** default conservador (`marcada=false` para desconocidas) o rechazar detecciones con clase fuera del vocabulario del preset.
- **Confianza:** Media · **Estado:** Confirmado (lógica); impacto contingente al vocabulario real del modelo

### [F3-009] Rama muerta en `decodificarDetr`: `yaNorm` con las DOS ramas idénticas; salida en píxeles se aplastaría con `clamp01` sin denormalizar
- **Severidad:** Medio
- **Área:** dla
- **Ubicación:** packages/dla-onnx/src/worker.ts:343-349
- **Evidencia:**
  ```json
      const yaNorm = cx <= 1.5 && cy <= 1.5 && w <= 1.5;
      lista.push({
        clase: nombreClase(mejorClase, preset),
        conf: mejorConf,
        caja: yaNorm
          ? { x: clamp01(cx - w / 2), y: clamp01(cy - h / 2), w: clamp01(w), h: clamp01(h) }
          : { x: clamp01(cx - w / 2), y: clamp01(cy - h / 2), w: clamp01(w), h: clamp01(h) },
      });
  ```
  Las dos ramas del ternario son literalmente la misma expresión: la detección de coordenadas normalizadas no tiene efecto y la conversión de píxeles (que la variable `yaNorm` sugiere que se intentó) no existe.
- **Reproducción:** no ejecutado (preset `manuscrito`/`casillas` con modelo detr; no hay modelo en el repo).
- **Impacto:** un modelo detr que emita cajas en píxeles produciría detecciones aplastadas a la esquina (x,y→1) con tamaño 1×1 silenciosamente; hoy además es código muerto que oculta una conversión pendiente.
- **Recomendación:** implementar la denormalización en la rama de píxeles (dividir por el tamaño real) o eliminar el condicional muerto.
- **Confianza:** Media · **Estado:** Confirmado (lectura)

### [F3-010] Las dos NMS de DLA difieren en el borde del umbral (`>` vs `>=`) y el comentario del `nms` del worker está obsoleto
- **Severidad:** Bajo
- **Área:** dla · layout
- **Ubicación:** packages/dla-onnx/src/worker.ts:423 (vs packages/layout-core/src/nms.ts:23)
- **Evidencia:** worker: `if (keep.some((k) => iou(k.caja, d.caja) > iouUmbral)) continue;` (estricto); layout-core: `if (keep.some((k) => iou(k, d) >= iouUmbral)) continue;`. Además `worker.ts:418` documenta "NMS clásico sobre detecciones (solo decodificador yolo)" pero la función se usa TAMBIÉN en la ruta layout (:252, `return nms(lista, 0.5);`).
- **Reproducción:** `bun AUDITORIA/repros/f3-repro-4-nms-empates-umbral.ts` → con IoU exactamente 0.5: layout-core mantiene 1 caja, el worker mantiene 2.
- **Impacto:** el mismo pool decodificado puede diferir según dónde se aplique el NMS; el umbral del contrato plus-L (`iouNms: 0.5`, `modelos.ts:96`) cae exactamente en la zona de divergencia. AGENTS L295-296 (dato) declara la duplicación de la NMS a propósito ("el worker se carga suelto"), pero la divergencia de semántica en el borde no está documentada.
- **Recomendación:** unificar el criterio (`>=`) y actualizar el comentario del worker.
- **Confianza:** Alta (repro con copia literal del código del worker) · **Estado:** Confirmado

### [F3-011] `dividir` ignora `minimo/maximo` al partir: N cortes producen siempre N+1 partes; cortes duplicados o fuera de [0,1] generan partes de alto cero y fuerzan `sobrante`
- **Severidad:** Bajo
- **Área:** layout
- **Ubicación:** packages/layout-core/src/evaluar.ts:118-124
- **Evidencia:** en la rama `if (r.dividir) { … partes = partirContenedor(cont, r); aceptadas.push(...partes.map((p) => p.caja)); }` no hay corte por `maximo` (a diferencia de la rama sin dividir, :126-130).
- **Reproducción:** `bun AUDITORIA/repros/f3-repro-5-dividir-cortes-borde.ts` → cortes `[0.5,0.5]` → 3 partes con alturas `[400, 0, 400]` y estado `sobrante` con `maximo: 2`; cortes `[0.5,1.5]` → `[400, 400, 0]`, `sobrante`.
- **Impacto:** un molde con `cortes` mal declarados (duplicados, fuera de rango, o inconsistentes con `minimo/maximo`) produce un veredicto estructural determinista pero incorrecto (`sobrante` aritmético con partes de alto cero), sin ningún aviso de validación del molde.
- **Recomendación:** validar `cortes` (estrictamente crecientes, en (0,1), len+1 ∈ [minimo, maximo]) al importar el molde, o respetar `maximo` al aceptar partes.
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-012] AGENTS.md (dato) afirma que `geom.contencion` "puede dar > 1": falso para la implementación actual; y su cita `universal-engine.ts:2126` está caducada (hoy :2941)
- **Severidad:** Bajo
- **Área:** docs
- **Ubicación:** AGENTS.md:262-264
- **Evidencia:** AGENTS.md:262-264: "**`geom.contencion` NO es ese predicado**: divide por `Math.min(área)`, así que puede dar > 1 y fundirlos cambiaba decisiones de layout." Realidad (repro): con divisor `min(área)` el cociente es matemáticamente ≤ 1. El propio `tests/geom.test.ts:75` demuestra que la que pasaba de 1 era la fórmula local borrada: `expect(contencionZona({…}, {…})).toBeGreaterThan(1);` (divide por el área del PRIMER argumento). Y `grep -n "IOU_COLISION" universal-engine.ts` → `2941:const IOU_COLISION = 0.8;` (AGENTS cita :2126).
- **Reproducción:** `bun AUDITORIA/repros/f3-repro-3-contencion-cota-1.ts` → 400 000 pares: máximos `contencion = 1`, `contenidoEn = 1`, `iou = 0.819…`; adversarios (invertidos, NaN) → 0.
- **Impacto:** un agente/mantenedor que siga AGENTS.md creerá que `contencion` no está acotada y podría "corregirla" al revés (rompiendo la decisión documentada); patrón F1-004 de citas de línea caducadas.
- **Recomendación:** reescribir la frase de AGENTS.md ("la fórmula borrada de LayoutAssistant podía dar > 1; `geom.contencion` divide por min(área) y está acotada por 1") y citar símbolos, no líneas.
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-013] Código muerto y contratos de preset engañosos: `void area`/`void S`, `bandasDesdeRegiones` sin consumidores, `PRESETS.layout` (tamEntrada 800 / decodificador 'detr') ignorado por la rama layout del worker
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** packages/layout-core/src/matcher.ts:86; packages/dla-onnx/src/worker.ts:402,166; packages/dla-onnx/src/tipos.ts:56-61; packages/dla-onnx/src/regiones.ts:24
- **Evidencia:** `void area;` (matcher.ts:86, import silenciado) y `void S;` (worker.ts:402, parámetro sin uso); `grep -rn "bandasDesdeRegiones"` → solo su definición (0 consumidores); `worker.ts:166` `const lado = variante === 's' ? 480 : 800;` ignora `PRESETS.layout.tamEntrada = 800` (`tipos.ts:57`) para la variante S, y la rama layout tampoco usa `decodificador: 'detr'` del preset (tiene decodificador propio, §4.3).
- **Reproducción:** greps citados + lectura.
- **Impacto:** menor; pero el preset describe un comportamiento que la implementación no sigue (quien calibre `tamEntrada` del preset 'layout' no verá efecto), y `bandasDesdeRegiones` (reemplazo prometido de las bandas fijas 16 %/20 %, `regiones.ts:18-23`) está sin conectar.
- **Recomendación:** alinear el preset con la rama layout (o derivar `lado` del preset por variante) y decidir el destino de `bandasDesdeRegiones` (conectar o retirar).
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-014] `plusl.ts` justifica la clave canónica por cabeceras `_headers "(immutable)"; el `_headers` real da `max-age=86400`
- **Severidad:** Bajo
- **Área:** docs · tamiz
- **Ubicación:** apps/tamiz/src/lib/documento/dla/plusl.ts:13-14
- **Evidencia:** plusl.ts:12-14: "El cache usa SIEMPRE la clave canónica '/models/pp_doclayout_plus_l.onnx' para que el SW (cache-first de /models/) y las cabeceras _headers (immutable) la sirvan igual venga de la URL que venga." Realidad: `_headers:16-17` → `/models/*` + `Cache-Control: public, max-age=86400` (sin `immutable`; el bloque immutable de :13 es para `/_next/static/*`).
- **Reproducción:** lectura de ambos archivos (citas arriba).
- **Impacto:** menor; la justificación del diseño cita una cabecera que no existe; la revalidación diaria real es igualmente razonable.
- **Recomendación:** corregir el comentario (o añadir `immutable` a `/models/*` si esa es la intención, siendo el sha256 la protección real).
- **Confianza:** Alta · **Estado:** Confirmado

### [F3-015] Robustez del runtime/worker: sin timeout por mensaje; el mapa conserva la promesa rechazada tras un error; el ImageBitmap no se cierra si la detección falla
- **Severidad:** Bajo
- **Área:** dla
- **Ubicación:** packages/dla-onnx/src/runtime.ts:45-55,74-77; packages/dla-onnx/src/worker.ts:49-56
- **Evidencia:** `pedir` (:78-83) crea promesas sin timeout; `worker.onerror` (:74-77) rechaza los pendientes y vacía el mapa de pendientes, pero `workers.set(key, p)` (:52) conserva la promesa rechazada sin mecanismo de reset → tras un error de carga, todo intento posterior reproduce el mismo rechazo hasta recargar la página. En el worker, `msg.bitmap.close()` solo se ejecuta en el camino de éxito (:54) — si `detectarConSesion` lanza, el bitmap transferido no se cierra (fuga menor por detección fallida).
- **Reproducción:** lectura directa (no ejecutado en navegador).
- **Impacto:** degradación pobre ante fallos transitorios (sin reintento ni diagnóstico fresco); fuga de memoria menor en errores.
- **Recomendación:** timeout por mensaje + `workers.delete(key)` en onerror/reject para permitir re-crear el detector; `try/finally` para `bitmap.close()`.
- **Confianza:** Media · **Estado:** Confirmado (lectura)

### [F3-016] El gate estructural en Tamiz siempre evalúa con `pagina: 1` hardcodeado: reglas con `pagina ≥ 2` no se evalúan por esta vía
- **Severidad:** Bajo
- **Área:** tamiz · layout
- **Ubicación:** apps/tamiz/src/lib/documento/bridge/estructura.ts:62
- **Evidencia:** `const resultado = evaluarEstructura(cajas, molde.layout.reglas, W, H, { pagina: 1 });` — el evaluador soporta el filtro por página (`tipos.ts:90-92`: "Filtra reglas por página 1-indexada"), pero el único punto de llamada del gate en Tamiz fija página 1 (grep de `evaluarEstructuraDelActa`/`evaluarEstructuraActa`: solo pipeline.ts:227 vía real-core-bridge.ts:330).
- **Reproducción:** greps citados; el filtro de página está probado en `tests/evaluar.test.ts:211-220` (unitario), no así la integración con páginas > 1.
- **Impacto:** un molde multipágina con reglas de layout para páginas ≥ 2 tendría esas reglas silenciosamente sin evaluar (la página reporta `ok=true` vacío si no tiene reglas de página 1). Los moldes actuales del fixture (E-14, 1 página, todas `pagina: undefined → 1`) no lo sufren.
- **Recomendación:** pasar el número de página real de la foto (o documentar que el gate hoy es de página 1).
- **Confianza:** Media · **Estado:** Provisional (el flujo multipágina completo se cierra en F4)

---

## 9. Repros ejecutados (resumen)

| Repro | Resultado | Confianza que aporta |
|---|---|---|
| `f3-repro-1-dividir-contenedor-superviviente.ts` | CONFIRMADO (doble conteo, IoU contenedor-parte 0.25) | F3-003 Alta |
| `f3-repro-2-modelo-hardcoded-s.ts` | CONFIRMADO (`"s"` sin conModelo) + W=0 → faltante silencioso | F3-005 Alta |
| `f3-repro-3-contencion-cota-1.ts` | CONFIRMADO (400 000 pares, máx 1; AGENTS refutado) | F3-012 Alta |
| `f3-repro-4-nms-empates-umbral.ts` | CONFIRMADO (IoU 0.5 exacto: 1 caja vs 2 cajas; empates → orden de entrada) | F3-010 Alta |
| `f3-repro-5-dividir-cortes-borde.ts` | CONFIRMADO (partes de alto cero, `sobrante` forzado) | F3-011 Alta |

Todos corren con `bun AUDITORIA/repros/f3-repro-N-*.ts` (layout-core es TS puro, sin deps de red). El repro 4 usa una COPIA LITERAL del `nms`/`iou` del worker (worker.ts:419-437) porque `worker.ts` importa `onnxruntime-web` y usa `self` (no ejecutable bajo bun); la copia está citada dentro del propio repro.

---

## 10. Supuestos (R7)

- **SUPUESTO:** los arrays `CLASES_LAYOUT_S`/`CLASES_LAYOUT_PLUSL` del worker fueron transcritos del dossier del modelo stock (no verificable: el dossier citado, `MODELOS-Y-DATOS`, no está en el árbol y el ONNX no está en el repo). De esto depende la rama de impacto de F3-002.
- **SUPUESTO:** el `Array.prototype.sort` de bun/JSC es estable (garantizado por ES2019); el comportamiento de empates de la NMS es por tanto determinista dado el mismo orden de entrada.
- **SUPUESTO:** el bundling de producción del worker (`new Worker(new URL('./worker.ts', import.meta.url))` + `transpilePackages` en ambas apps, `next.config.ts:78`/`:13`) genera un chunk de worker ejecutable; no se ejecutó build en la auditoría. AGENTS L295-296 describe el worker como "se carga suelto en el navegador", que hoy solo es cierto tras el bundler.
- **SUPUESTO:** en F3-002 se asume que "contrato dice nombres" y "worker lee índices" no pueden ser ciertos simultáneamente para el mismo tensor float32 (si la fila trajera un string, `Math.round(bd[o])` operaría sobre un valor no numérico).

---

## 11. Lo que NO se hizo

- **No se ejecutó ninguna inferencia ONNX** (no hay modelo en el repo ni se descargó nada — regla de la auditoría): el comportamiento del worker en runtime es análisis estático con citas; lo marcado NO DETERMINADO queda así.
- **No se corrió build ni dev de Tamiz** (el bundling de producción del worker queda NO VERIFICADO).
- **NO REVISADO** (con motivo): `banda-fina.ts` y `universal-engine.ts` como módulos (F2 — solo se verificó por grep la ubicación de sus IoU/IoU_COLISION para el contraste con AGENTS); `evaluacion.ts` fuera de sus secciones DLA (F2/F4); el resto de `pipeline.ts` (F4); `PanelModelos.tsx` :80-197 (detalle UI, F4); `sw.js` completo (F4); `sincronizar-vendor.mjs` completo (F6); `services/sidecar-dla/` (F6); consumidores Studio de layout-core (`LayoutAssistant.tsx`, `importar-chandra.ts`, F5); tests de `apps/tamiz` (F4).
- Los fixtures GT/detecciones (`e14-p1-gt.json`, `plusL-e14-p1*.json`, `s-e14-p1.json`) no se revisaron fila a fila (datos de corridas del banco que solo consumen los tests).
- No se tocó `ESTADO.md` ni se hizo commit (centralizados por la sesión principal según la desviación operativa ya registrada en `ESTADO.md`).

---

## 12. Checklist DoD (F3)

- [x] **Módulos de ambos paquetes clasificados (analizado | NO REVISADO).** — §2.1/§2.2/§2.3 (15 módulos src analizados + integración; NO REVISADO explícito en §2.3 y §11).
- [x] **Comportamiento sin modelo ONNX documentado con citas reales.** — §5 (cadena completa: flag OFF / sin URL / 404 / plus-L con verificación / inferencia con S; degradación elegante confirmada con citas en cada salto).
- [x] **Kill-switch verificado con citas (encendido/apagado).** — §6 (3 guardas citadas ANTES de los imports dinámicos; qué se carga con `false`; cómo se enciende — y por qué la vía documentada no existe, F3-004; qué cambia al encender).
- [x] **Mapa módulo↔test de ambos paquetes.** — §7.1/§7.2/§7.3 (layout-core completo; dla-onnx 0 tests → F3-006).
- [x] **Repros de bugs confirmados en `AUDITORIA/repros/f3-*`.** — 5 repros ejecutados con salidas literales (§9).
- [x] **Ritual de cierre completo.** — entregable + "Lo que NO se hizo" + handoff (§11 y respuesta al coordinador); `ESTADO.md` y el commit los centraliza la sesión principal (desviación operativa ya documentada en `ESTADO.md` §Decisiones — el agente F3 no toca ESTADO.md ni commitea por mandato del coordinador).

---

## 13. Conteo por severidad

| Severidad | n | IDs |
|---|---|---|
| Crítico | 0 | — |
| Alto | 1 | F3-002 |
| Medio | 8 | F3-001, F3-003, F3-004, F3-005, F3-006, F3-007, F3-008, F3-009 |
| Bajo | 7 | F3-010, F3-011, F3-012, F3-013, F3-014, F3-015, F3-016 |
| Info | 0 | — |
| **Total** | **16** | |

## 14. Handoff para F4/F6/F8

1. **F4:** el gate estructural (`pipeline.ts:215-256`) y la etapa LAYOUT ya están trazados (guardas, corte temprano, aditividad :437-439); F3-016 (pagina:1) y el flujo multipágina quedan abiertos para F4. El inventario de red debe clasificar el `fetch` de modelos dentro del worker (`worker.ts:95`) y el vendor ORT (`sincronizar-vendor.mjs:25-34`).
2. **F6:** F3-007 (vendor ORT huérfano + wasmPaths sin configurar) y el comentario de `sw.js:9` ("chunk o de CDN") son insumo directo para la matriz offline/cadena de suministro; F3-001 (caché de modelo sin hash) conecta con el claim de `_headers:16` ("ONNX por URL con sha256 en la app").
3. **F8:** F3-002 es el único Alto y queda **Provisional** por el modelo ausente: si el dueño aporta el ONNX (o su exporte de referencia), re-ejecutar la verificación del orden de clases antes de consolidar el informe. La refutación del claim de AGENTS.md sobre `contencion` (F3-012) ya es cerrable (repro).
4. **F2/F7:** los módulos `banda-fina.ts`/`universal-engine.ts` siguen NO REVISADOS aquí (solo sus constantes IoU verificadas por grep: :159 y :2941); el mapa módulo↔test de F7 debe incluir "layout-core/modelos.ts sin test" y "dla-onnx: 0 tests".
