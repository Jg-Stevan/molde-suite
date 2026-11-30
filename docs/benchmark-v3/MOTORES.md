# MOTORES.md — Benchmark OCR V3 · investigación de candidatos (fases A1 + A2)

> **Fecha:** 2026-11-27 · Reemplaza a `INVESTIGACION-MOTORES.md` (Agente 1,
> situaciones S1-S4 + S6) y `INVESTIGACION-CHANDRA-SALIDAS.md` (Agente 2, salidas
> estructuradas + S5 tablas), conservados íntegros en
> `../historial/2026-11-27-benchmark-v3/`. Investigación **documental**, sin instalar nada al inicio.
> Lo que los candidatos midieron después está en [`RESULTADOS.md`](RESULTADOS.md); las
> decisiones de producto que salieron de ahí, en `AGENTS.md` y `docs/DECISION-rapidocr-fallback.md`.

## 1. Estado heredado que obligó el estudio

| Hecho | Fuente |
|---|---|
| V2 midió Tesseract spa OEM=1 PSM=3: **recall 0,92**, **1 507 ms/pág**. Variantes psm4/1200 px sin mejora neta; **1200 px PSM3 DEGRADA a 0,84** | números transcriptos arriba; el arnés V2 (`apps/molde-studio/scripts/benchmark-motores-*`) se retiró el 2026-11-30 (era irrecorrible: `sharp` nunca fue dependencia y sus insumos ya no están). Para re-medir: `scripts/entrega/bench-ocr` |
| **Corrección de nomenclatura:** lo etiquetado «tess-best» en logs de V2 era realmente `4.0.0_fast`. V3 re-mide el *best* de verdad | plan V3 §8; `apps/tamiz/scripts/assets.lock.json` sirve `public/models/tess/4.0.0_fast/spa.traineddata.gz` |
| Motor de producción de Tamiz: **RapidOCR PP-OCRv4** (det+cls+rec ONNX en `onnxruntime-web`), cascada *rapid-first* con fallback a Tesseract | `apps/tamiz/src/lib/documento/ocr/rapidocr.ts`, `docs/DECISION-rapidocr-fallback.md` |
| El repo ya sirve Tesseract: core SIMD-LSTM **3,7 MB**, worker **109 KB**, `spa.traineddata.gz` **2,0 MB** | `apps/molde-studio/public/tesseract/` |
| PP-DocLayout ya investigado: **S 4,9 MB / plus-L 129,7 MB**. E-14 p1: plus-L F1 **1,000** · S+estructura SPIKE F1 **0,914** · S baseline 0,593 | `docs/investigacion/2026-11-22-pp-doclayout-en-navegador.md`, `docs/investigacion/2026-11-22-spike-s-estructura.md` |
| **Todo peso que el motor `fetch()` debe declararse con URL+SHA-256** — un asset fuera de `assets.lock.json` mata el motor en clon fresco (`ppocr_keys.txt HTTP 404`) | `lessons/app_tamiz/2026-11-26-ppocr-keys-404.md` |

Versiones vigentes verificadas contra npm (2026-11-27):

| Paquete | Vigente | Licencia | En el repo |
|---|---|---|---|
| `tesseract.js` | **7.0.0** | Apache-2.0 | `^7.0.0` en ambas apps |
| `onnxruntime-web` | **1.31.1** | MIT | fijado exacto en `apps/tamiz/package.json` |
| `@zxing/library` / `@zxing/browser` | 0.23.0 / 0.2.1 | Apache-2.0 | no instalado (candidato) |
| `opencv.js` | 1.2.1 (build huningxin) | Apache-2.0 | loader stub `opencv-4.5.5.js` + core materializado (gitignored) |

## 2. Situaciones y su métrica reina

| Situación | Pregunta operativa | Métrica reina |
|---|---|---|
| **S1 rápido** | ¿Latencia mínima aceptable por documento en móvil? | ms/pág caliente p50/p95; heap pico |
| **S2 preciso** | ¿Exactitud máxima de texto impreso? | recall por campo contra GT textual; CER |
| **S3 coordenadas** | ¿Cajas trazables para overlay y recortes? | coincidencia de bbox (IoU) + recall |
| **S4 sin coordenadas** | ¿Texto plano suficiente para anclas textuales (M2)? | recall de anclas ≥2 por documento |
| **S6 manuscritos** | ¿Detectar presencia de tinta + bbox **sin transcribir**? | acierto ≥95 % (firmas vacías vs. llenas); falsos `ok` = 0 |

Regla transversal: **los manuscritos nunca se transcriben** — todo candidato de S6 se
evalúa solo por `{ con_tinta, bbox }`.

## 3. Fichas de candidatos (S1-S4, S6)

Cada fila declara qué es, peso, qué devuelve, el riesgo que condiciona su uso y qué
pasó al medirlo. «Veredicto» es la recomendación de la fase A1; «D1» es la medición.

### S1 — rápido

| Candidato | Peso | Salida | Riesgo / nota | Veredicto |
|---|---|---|---|---|
| **Tesseract.js 7.0.0 + `4.0.0_fast` (spa)** | core 3,7 MB + traineddata 2,0 MB (ya servidos) | texto plano (+hOCR/TSV) | el *fast* sacrifica exactitud en campos pequeños (cifras de E-14) | **Ganó D1: p50 1,1 s** — era el segundo |
| **ZXing (`@zxing/library` 0.23.0)** | bundle JS puro, sin pesos | contenido decodificado + 4 esquinas | códigos parcialmente ocluidos en fotos reales | Capa 0 del pipeline; línea base exigida por el plan §6 |
| **RapidOCR PP-OCRv4 mobile (det+cls+rec ONNX)** | det ≈4,7 + rec ≈10,8 + cls ≈1,4 MB + dict 6 623 líneas | texto + cajas por línea (polygon 4 pts) | heap WASM en gama baja con páginas 1600 px+ | Era el recomendado (producción); **en D1 quedó ~3× más lento** (ver §6) |

### S2 — preciso

| Candidato | Peso | Salida | Riesgo / nota | Veredicto |
|---|---|---|---|---|
| **Tesseract `4.0.0_best` (spa) — el best REAL** | ≈15 MB (≈12 gz; SHA `724c20ba…` fijado) | texto + hOCR/TSV | 2-4× latencia vs. *fast* | **Recomendado y medido: leer solo recortes de campo (M1)** |
| **RapidOCR con rec *server* en recortes** | rec server ≈22 MB | texto + confianza por línea | peso offline-first; cargar perezoso | Segundo; hay que medir si la ganancia de CER lo justifica |
| **Respaldos cruzados del molde (estrategia C1, no motor)** | 0 | campo verificado con evidencia | coste de configurar por molde (es la métrica de mantenimiento de la prueba M) | Capa superior, nunca candidato único. Un motor *peor* con respaldos supera a uno *mejor* sin ellos |

Respaldos que la especificación exige intentar: cifra↔letras del importe, DNI/CIF
duplicados, fecha emisión↔pago, IBAN↔forma de pago, teléfono como llave secundaria,
CALLE↔NRO.

### S3 — coordenadas

| Candidato | Peso | Salida | Riesgo / nota | Veredicto |
|---|---|---|---|---|
| **Tesseract hOCR/TSV** | el del motor elegido (la coordenada es gratis) | bbox por palabra y bloque | las cajas de LSTM parten mal palabras en fuentes comprimidas | **Recomendado** para palabra; exporta al crudo por corrida |
| **RapidOCR det (DB PP-OCRv4)** | det ≈4,7 MB | polygon por línea + score; robusto a rotación/perspectiva residual post-warp | cajas de LÍNEA, no de palabra, y el GT de Chandra es por bloque | **Recomendado** junto al anterior |
| **PP-DocLayout S** | 4,9 MB | bloques semánticos (SectionHeader, Table, text, image…) + cajas | clases pensadas para papers/memorias: sobre-segmenta recibos con logos y sellos | Para bloques. **plus-L (129,7 MB) jamás en móvil** |

### S4 — sin coordenadas

| Candidato | Salida | Riesgo / nota | Veredicto |
|---|---|---|---|
| **Tesseract texto plano** (`data.text`) | string con saltos por bloque | en formularios a columnas (E-26 p1-5) puede entremezclar columnas y romper el regex de anclas | Recomendado para anclas: **0,733 vs 0,481 de recall nativo** |
| **RapidOCR rec-only concatenado** | string por página | mismo problema de orden; el det ordena por posición, usualmente respeta el orden visual | Recomendado como texto de producción |
| **Texto derivado del `.md`/`.html`** (puente al Agente 2) | string + contexto de bloque por línea | depende del merge/sincronización (ARNÉS-READY → rebase) | Medido como M2-estructural: **empata al texto plano (0,512 vs 0,517)** |

### S6 — localización de manuscritos (nunca transcripción)

| Candidato | Peso | Salida | Riesgo / nota | Veredicto |
|---|---|---|---|---|
| **Auditoría de trazos de `packages/scanner-core`** | 0 (código propio sobre canvas) | por zona `{ con_tinta, bbox, densidad }` — el contrato exacto | umbral de densidad vs. sombras del papel en fotos reales | **Recomendado y probado en producción** (firmas del recibo y E-14) |
| **OpenCV.js (contornos/área en el recorte)** | core ≈8-10 MB | máscara binaria + bbox del contorno mayor + área de tinta | peso grande para poco uso; **prohibido duplicar el canvas completo** (§8: OOM móvil) — recortes locales | Segunda opinión cuando S6-a dude (sello sobre firma, tachaduras) |
| **PP-DocLayout S + umbral de tinta** | 4,9 MB | zonas candidatas + `{ con_tinta, bbox }` | los bloques no siempre aíslan la caja de firma (la funden con el pie de página) | Insumo de M3 (molde auto), no sustituto |

## 4. Compatibilidad `onnxruntime-web` 1.31.1

El repo **ya** fija 1.31.1 exacto y ejecuta RapidOCR + PP-DocLayout con él: ningún
candidato ONNX requiere dependencia nueva. EPs en producción: **WASM SIMD**
(multi-hilo según hardware). WebGPU quedó fuera del benchmark (variabilidad móvil;
trabajo futuro). Todo peso nuevo que la fase D1 consumiera (`rec server`, `4.0.0_best`)
entró por `assets.lock.json` con URL+SHA-256 — lección `ppocr-keys-404`.

## 5. Chandra OCR (Datalab) y la prueba de salida estructurada

| Atributo | Dato |
|---|---|
| Producto | Chandra OCR (oct. 2025) y **Chandra OCR 2** (2026): imágenes y PDF → **HTML/Markdown/JSON** conservando layout |
| Arquitectura | VLM transformer multimodal, generación secuencial de marcado |
| Tamaño | **4 000 M parámetros** → ≈ **8 GB en fp16** (estimación derivada: 4B × 2 bytes) |
| Licencia | Apache 2.0 con doble licencia (pesos: opción comercial) |
| Español | 90+ idiomas, manuscrito, matemáticas, tablas, formularios |
| Benchmark | **85,9 % en olmOCR-bench**, por encima de GPT-4o, Gemini Flash y Mistral OCR |
| Requisitos | vLLM sobre **NVIDIA H100 80 GB** (benchmark oficial); usuarios reportan RTX 3090 |
| Formato del GT | `datalab-convert-*.json`: árbol con `html`, `bbox` ([x0,y0,x1,y1]), `polygon`, `block_type` (SectionHeader/Text/Table/Picture/PageFooter), `children`, `page` |

**Veredicto navegador — no viable.** Un VLM de 4B no corre offline-first en el
navegador: `onnxruntime-web` ejecuta modelos convolucionales pequeños (PP-OCRv4 det
≈4,7 MB, PP-DocLayout-S ≈4,9 MB), pero un decoder transformer de 4B necesita ~8 GB de
pesos más KV-cache, fuera del heap WASM (límite práctico 2-4 GB) y de cualquier móvil.
No existe export ONNX operativo de Chandra 2 para ORT-Web (los GGUF de HF son para
llama.cpp/GPU). **Chandra en este pipeline es solo (a) generador de GT estructural
offline —como se hizo— o (b) servicio aparte con GPU; jamás parte del bundle.** Lo que
el navegador sí puede es **imitar su salida**: convertir TSV/hOCR de Tesseract y cajas
de RapidOCR al mismo árbol `.md`/`.html`, que es exactamente la prueba S.

### Alternativas documentadas

| Modelo | Qué es | Tamaño | Licencia | Navegador |
|---|---|---|---|---|
| **Surya OCR 2** (Datalab) | VLM de OCR + layout + orden + tablas | 650M (≈1,3 GB fp16; el repo lo lista 689M) | código Apache 2.0, pesos con restricciones | No viable en WASM (sin export ORT-Web operativo) |
| **Marker** (Datalab) | Conversor PDF→MD/HTML sobre Surya | depende de Surya | GPL/limitada (pesos) | No (Python/servidor) |
| **olmOCR** (AllenAI) | VLM OCR basado en Qwen2-VL | ~7B | Apache 2.0 | No (GPU) |
| **PP-StructureV3** (PaddleOCR 3.0) | parsing documental (layout+tabla+formula) | modular; PP-OCRv6 **Tiny 1,5 MB corre en navegador a ms** (jul. 2026) | **Apache 2.0** | Parcial: los módulos ligeros sí, la parte VL no |
| **DocLayout-YOLO** | detector de layout en tiempo real (YOLOv10/v12, PALA) | decenas de MB en ONNX | **AGPL-3.0**/comercial | Sí vía ORT-Web, pero **AGPL incompatible con uso comercial sin licencia** en un repo público |
| **PP-DocLayout S/plus-L** (ya en el repo) | detector de layout ONNX con clases semánticas | S 4,9 MB / plus-L 129,7 MB | Apache 2.0 | **Sí** (probado: F1 0,914 en E-14 p1 con estructura SPIKE) |

Conclusión de licencia: **PP-DocLayout S es el candidato de layout en navegador sin
fricción legal**; DocLayout-YOLO queda descartado para este repo aunque quepa en WASM.

### S5 — tablas (análisis previo, confirmado por D2)

- **E-26 p1-5:** el GT marca 17 `Table` en 6 páginas (rejillas por partido
  `CÓDIGO/NOMBRE/VOTOS/VOTOS EN LETRAS`, la **cifra repartidora 175,5** en pág. 5, el
  cuadro de curules y la declaratoria en pág. 6). Las puertas matemáticas dependen de
  conservar la **asociación fila↔columna**, no solo el texto.
- **E-14 pág. 1:** la rejilla `CANDIDATO/AGROPACIÓN/VOTACIÓN` + `NIVELACIÓN DE LA MESA`.
  Los votos son manuscritos → el `.md` solo debe conservar la rejilla y la localización
  de la tinta, jamás el valor. Sí se evalúan el código de barras 1D y el texto impreso.
- **Implicación de diseño:** reconstruir la rejilla desde líneas OCR exige agrupar por
  columnas estables; las filas de un solo bloque de Tesseract y las celdas sueltas de
  RapidOCR fragmentan las tablas. La ruta geométrica pura sirve para tablas sencillas y
  **degrada en formularios a columnas**; la vía robusta es layout semántico que delimite
  la región `Table` y reconstruya dentro.

## 6. Qué dijo la medición sobre la recomendación de la investigación

La recomendación A1 ponía **RapidOCR primero para S1** y Tesseract *fast* segundo. Los
datos del arnés revirtieron ese orden **en este hardware** (p50 1 097 ms vs 3 271 ms),
y el recall de anclas favoreció a Tesseract (0,733 vs 0,481 nativo). RapidOCR sigue
siendo el motor correcto **para fotos** — rescata lo que Tesseract pierde: la toma
recortada del recibo (0,711 vs 0,237), teléfono/NRO/PISO/DPTO del comprobante real con
conf 0,93-1,00, y las celdas de tablas. Detalle completo en
[`RESULTADOS.md`](RESULTADOS.md) §2 y §4.

## 7. Riesgos transversales registrados

1. **Orden de lectura** en E-26 (formularios a columnas): el texto plano puede romper
   anclas; la prueba S es el contrapunto natural.
2. **Heap móvil:** medir `performance.memory` en cada corrida; prohibido duplicar el
   canvas completo a alta resolución — solo recortes locales.
3. **Sombras del papel** en las tomas reales: confunden umbrales de tinta (S6) y
   binarización Otsu.
4. **Dict CJK vs. español** en RapidOCR: el dict v1 es CJK+ASCII; medir CER de acentos
   (Á É Í Ó Ú Ñ) explícitamente. Si falla, candidatizar el dict/modelo *latin*.
5. **Nomenclatura:** llamar a las variantes por su traineddata real (`4.0.0_fast` /
   `4.0.0_best`), nunca el «best» heredado de V2.
6. **Espacios perdidos en RapidOCR:** el rec con dict puede pegar palabras
   (`COMPROBANTEDEENTREGA…`) — afecta al regex de anclas.
7. **EXIF orientation 6** en las fotos reales: un runner que no aplique la transposición
   lee el papel girado. El arnés mínimo y `tinta.py` la aplican; Chrome ya lo hace al
   decodificar, pero el port de producción debe mantenerlo.
8. **Licencia de pesos:** Chandra/Surya son Apache en código pero los pesos llevan
   restricciones comerciales — de aquí solo se usa el GT ya entregado, nunca los pesos.

## 8. Integración con el arnés

`scripts/entrega/bench-ocr/entry.ts` (bundle `bun build` → `public/_bench/`, gitignored)
+ conductor `bench-ocr.mjs` con **CDP crudo** (sin Playwright/Puppeteer/
`onnxruntime-node`), mismo patrón del banco PP-DocLayout del repo
(`bench-phone.js`/`bench-pc.js`). Salida cruda por corrida:
`{ motor, variante, calidad, filtro, ms, heap, texto, tsv, polygons, bloques, tinta[] }`.

El arnés definió el port línea a línea del pipeline de producción (cités en la cabecera
de `entry.ts`): `db-postprocess.ts` LITERAL (módulo puro), `preDet` de `main.py` (4 ops,
cap 1920 en producción / 1280 en barridos), `cropQuad` con transform inversa,
`tensorDeCanvases` con knobs default (anchoMax 480 · alto 40 · lote 6), `ctcDecode` con
dict 6 623 y conf = media de probs crudas, tinta con `adaptiveThresholdInv(31,12)` +
apertura H/V (k = 8,3 % del ancho) + filtro de líneas combadas. Fórmula `ancla_relativa`
fiel: `x = x_absoluto ? zona.x : base.x + zona.x`, umbral de ancla 0,72.

El Agente 2 trabajó sobre un **arnés mínimo propio** (`scripts/entrega/estructura/`)
porque al sincronizar la rama del Agente 1 solo traía la fase A1 (sin ARNÉS-READY); el
plan §5 lo prevé. Los convertidores son JS puro sin APIs de Node: se enganchan al arnés
del navegador sin cambios.

## 9. Fuentes

- Repo: `scripts/entrega/bench-ocr/` (arnés vivo; el arnés V2
  `apps/molde-studio/scripts/benchmark-motores-*` se retiró el 2026-11-30, ver §1),
  `apps/tamiz/src/lib/documento/ocr/{tesseract,rapidocr}.ts`, `apps/tamiz/scripts/assets.lock.json`,
  `docs/DECISION-rapidocr-fallback.md`, `docs/investigacion/2026-11-22-pp-doclayout-en-navegador.md`,
  `docs/investigacion/2026-11-22-spike-s-estructura.md`,
  `lessons/app_tamiz/2026-11-26-ppocr-keys-404.md`, `AGENTS.md`, `packages/scanner-core/AGENTS.md`.
- npm registry (2026-11-27): tesseract.js 7.0.0 · onnxruntime-web 1.31.1 ·
  @zxing/library 0.23.0 · @zxing/browser 0.2.1 · opencv.js 1.2.1 (+ licencias).
- Web (2026-11-27): [Chandra en GitHub](https://github.com/datalab-to/chandra) ·
  [introducción](https://www.datalab.to/blog/introducing-chandra) ·
  [ficha del modelo](https://huggingface.co/datalab-to/chandra-ocr-2) ·
  [README (requisitos)](https://huggingface.co/datalab-to/chandra-ocr-2/blob/808e4613421aad847f44b9383e49201fb8dd1175/README.md) ·
  [análisis Towards AI](https://pub.towardsai.net/chandra-ocr-2-the-open-source-model-that-reads-what-others-cant-6a218faa0efd) ·
  [AlphaSignal](https://alphasignal.ai/repo/datalab-s-chandra-ocr-2-beats-gpt-4o-on-documents-at-half-the-size) ·
  [Surya 2](https://www.datalab.to/blog/surya-2) · [repo Surya](https://github.com/datalab-to/surya) ·
  [PaddleOCR 3.0 (arXiv 2507.05595)](https://arxiv.org/html/2507.05595v1) ·
  [PP-StructureV3](http://www.paddleocr.ai/main/en/version3.x/algorithm/PP-StructureV3/PP-StructureV3.html) ·
  [DocLayout-YOLO](https://github.com/opendatalab/DocLayout-YOLO) ·
  [juliozhao/DocLayout-YOLO en HF](https://huggingface.co/juliozhao/DocLayout-YOLO) ·
  [comparativa modal.com](https://www.modal.com/blog/8-top-open-source-ocr-models-compared).
