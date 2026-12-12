# OBJETIVO — molde-suite (declaración de misión y arquitectura)

> Documento de contrato (clase `contrato` en `NOTAS.md`). Texto del dueño
> (2026-12-06) verificado afirmación por afirmación contra el código en la
> fase E del plan [`auditoria/2026-12-06-plan-correcciones.md`](auditoria/2026-12-06-plan-correcciones.md);
> las correcciones de esa verificación ya están aplicadas en este texto. El
> flujo técnico del contrato `.molde.json` vive en [`../ARCHITECTURE.md`](../ARCHITECTURE.md);
> las reglas operativas, en [`../AGENTS.md`](../AGENTS.md).

**molde-suite** es una plataforma *offline-first* de digitalización, verificación estructural y extracción de datos. **El flujo de campo (Tamiz) corre 100 % en el navegador**: las fotografías de documentos residen únicamente en memoria o en *blobs* nativos locales (patrón `e68`), jamás se cachean en el Service Worker ni se persisten — verificado 2026-12-06: Tamiz no tiene ninguna ruta API ni un solo POST, y el Service Worker no intercepta peticiones que no son GET. Molde Studio —la herramienta de autoría— corre en la máquina del operador con su propio backend local de calibración (subida de actas de prueba, 25 MB), opcionalmente acelerado por un sidecar Python (`services/sidecar-dla`) del que Tamiz jamás depende.

**Excepción de destino (decisión del dueño, 2026-12-12):** el objetivo del producto pasa a ser **enviar automáticamente el documento al destino correcto** (ticket GLPI) cuando el molde lo declare (`envioAutomatico`). La confirmación de destino la hace una **BD de tickets usada solo como fuente auxiliar de destino** (jamás para completar campos del documento), a través de un **proxy local fuera de Tamiz** (`services/gestor-glpi`) cuyas credenciales nunca viven en el navegador ni en el bundle; el envío parte del acta ya verificada en memoria. La privacidad del dispositivo se mantiene en lo demás: nada se persiste en el navegador (guarda V6 intacta) y la captura funciona sin conexión — el envío es el único paso que, por diseño, requiere red y falla visiblemente sin ella. Detalle del flujo y de sus salvaguardas: [`PLAN-AUTONOMIA.md`](PLAN-AUTONOMIA.md) (clase `vigente`).

Su propósito central es automatizar la gestión documental en campo —tickets, recibos de entrega, actas de inventario— con total autonomía operativa: la intervención humana se limita a la captura fotográfica y a la definición previa de la plantilla. Mediante plantillas declarativas (`MoldeUniversal`), el motor usa las coordenadas del texto impreso detectado por OCR como anclas de referencia para:

1. **Reajustar geométricamente el marco del documento**, adaptando dinámicamente los recortes y escalas cuando la captura sale recortada en alguna esquina o presenta variaciones de tamaño (doctrina: *prohibido rechazar un documento legible por coordenadas*).
2. **Localizar y recortar zonas de manuscritos y firmas** por inferencia espacial relativa a las anclas, midiendo la presencia real de tinta (firmas, checks, presencia y manuscritos — `canvasesBw` del motor) para aprobar, observar o rechazar el documento automáticamente.
3. **Extraer campos estructurados** (pares clave-valor del texto impreso según las reglas definidas para cada tipo de documento).

## Arquitectura del sistema

Cinco piezas con fronteras estrictas, más herramientas de entrega:

* **`packages/scanner-core` (Motor Universal):** núcleo algorítmico puro de visión por computador (OpenCV.js en Web Worker), OCR en el navegador (Tesseract por página), detección de bordes, re-registro geométrico por anclas OCR, medición de presencia de tinta y extracción de campos.
* **`packages/layout-core` + `packages/dla-onnx` (Pre-gate de plantilla):** evaluador declarativo de reglas estructurales y consumo de los modelos PP-DocLayout *stock* en ONNX (el consumidor verifica el hash; la descarga del modelo grande es opcional y explícita, nunca precacheada).
* **`apps/molde-studio` (Autoría y Calibración):** editor visual para diseñar y calibrar moldes declarativos mediante posicionamiento relativo, anclas de texto impreso y referencias locales.
* **`apps/tamiz` (Operación en Campo, PWA):** ejecuta los moldes publicados para capturar, validar y extraer datos en tiempo real sin conexión.
* **Herramientas:** `services/sidecar-dla` (Python, opcional — solo acelera la calibración desktop) y `scripts/` (recetas, bench-ocr, entrega).

## Principios rectores (invariantes)

1. **Universalidad Declarativa:** prohibido *hardcodear* formatos específicos en el motor o el evaluador; toda regla de estructura, anclaje, degradación geométrica y validación vive en el archivo JSON del molde.
2. **Privacidad Local Absoluta (V6):** las fotografías de los documentos residen únicamente en memoria o en *blobs* nativos locales (patrón `e68`); jamás se cachean en el Service Worker ni se persisten en el navegador. Única excepción declarada: el **envío al destino confirmado** (decisión del dueño 2026-12-12 — ver la intro y `PLAN-AUTONOMIA.md`), que sale de memoria hacia el proxy local de envío con credenciales fuera del navegador y nunca deja copia persistida en el dispositivo.
3. **Resiliencia y Degradación Honesta:** alta tolerancia a condiciones variables de captura (iluminación, rotación, esquinas recortadas, cambios de escala), bajo la doctrina de *«prohibido rechazar un documento legible por coordenadas»* y *«sin datos reales no se inventa»*.
4. **Trazabilidad Auditable:** cada decisión del motor, método geométrico aplicado y ajuste histórico queda documentado con métricas empíricas y es recuperable (`git show <hash>:<ruta>`).

## Hoja de ruta (estado honesto, 2026-12-06)

**Ya implementado en primera versión** (no es futuro):

* **Validación de casillas de verificación:** `checkbox` es un `TipoCampo` del motor (`universal-types.ts`), con umbral de densidad de tinta y rama propia en el veredicto.
* **Detección de tablas:** tres estrategias en cascada (perfil de ocupación vertical, consenso de huecos por renglón, banda única — `molde/tabla-detect.ts`) y retículas SPARTAN al exporte Chandra (`conversion/`).

**Siguiente salto** (el futuro real):

* **Validación cruzada de inventarios:** totales aritméticos, conciliación de filas y columnas entre secciones del mismo documento, con reglas declaradas en el molde.
* **Consolidación en el banco de pruebas:** que los checks y retículas ya medidos pasen de detectarse a decidir veredictos completos en los moldes reales del banco.

---

*Verificado 2026-12-06 contra `main @ 42be3a0` (fase E): cada afirmación de este documento está respaldada por el código; el detalle con citas y hashes está en la fila #74 de [`CAMBIOS.md`](CAMBIOS.md).*
