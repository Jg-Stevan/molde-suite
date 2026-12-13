# AGENTS.md — reglas y contexto para agentes de IA

## Objetivo del proyecto (léelo antes que nada)

**Excepción de entrega aprobada para la demo GLPI:** Tamiz puede conservar en
IndexedDB una salida pendiente, con la foto ya verificada y los identificadores
mínimos, para entregarla al volver la conexión. La cola borra la copia al
confirmar adjunto y cierre o al cancelar. Ningún contenido de la cola alimenta
una evaluación documental. Esta excepción de salida sobrevive al cierre de
Chrome y no autoriza persistir OCR, evidencia diagnóstica ni cachés de lectura.

Molde Suite es una **plataforma genérica de validación documental**, no una app
de actas E-14 ni de un formulario concreto:

- Un **molde** (`.json`) declara los **requisitos de validez** de un tipo de
  documento: datos obligatorios y opcionales, dónde están (anclas/zonas), cómo
  se reconocen (patrones, tipo, HTR), qué reglas estructurales de layout debe
  cumplir y qué validaciones semánticas/aritméticas aplican.
- **Molde Studio** crea y calibra moldes visualmente. **Tamiz** aplica el molde
  en campo: captura, detecta/endereza, hace OCR + layout y decide si el
  documento **cumple**, mostrando qué falta. El ciclo de vida es el
  `EstadoDocumento` de `packages/scanner-core/dominio/types.ts`, con **3 estados**:
  `ENVIADA` (veredicto positivo), `DATOS_FALTANTES` (revisión visible) y
  `DOCUMENTO_NO_RECONOCIDO` (sin lectura utilizable).
- El motor (captura, warp, calidad, OCR, layout ONNX, gate) es **agnóstico al
  tipo de documento**. Cambiar de documento = cambiar de molde, no de motor.
- Todo es **offline-first**: el ciclo completo (capturar → evaluar → verificar)
  funciona sin conexión, sin cuentas y sin subir documentos, fotos ni moldes a
  ningún servidor. Esto es un REQUISITO de funcionamiento, no una prohibición de
  arquitectura: lo que hay vive en el dispositivo o en la máquina de quien edita
  (Tamiz en IndexedDB; Studio en SQLite local) — pero **ningún dato de documento
  se memoriza ahí**, ver regla 6 del criterio. El detalle normativo está en
  «Restricciones duras».
- El **banco de pruebas** del sistema son documentos reales (multipágina,
  manuscritos, firmas, aritmética, reglas de layout). Ningún tipo concreto
  define el alcance del producto.
- En este repo, «entrenar» significa **calibrar moldes**, nunca reentrenar
  modelos.

La declaración narrativa completa (misión, arquitectura, principios rectores y hoja de ruta
verificada contra el código) está en [`docs/OBJETIVO.md`](docs/OBJETIVO.md).

### Visión de producto (texto del dueño — no reinterpretar)

> Totalmente claro: tu objetivo es construir un sistema autónomo de recepción y
> validación documental donde toda la lógica del negocio se configura una sola
> vez en plantillas, para que en la operación diaria el humano únicamente tenga
> que apuntar la cámara sobre la mesa.
>
> Lo que estás armando se divide en tres piezas que encajan con total coherencia:
>
> **Molde Studio (El cerebro configurador y laboratorio de estrés):** Es donde
> traduces la estructura de un documento físico a reglas deterministas que una
> máquina entiende sin adivinar. Ahí defines cuántas páginas tiene el formato,
> qué palabras únicas identifican cada página para poder ordenarlas solas, dónde
> van los datos y las firmas, cómo se respaldan los campos entre sí cuando alguno
> sale borroso (por ejemplo, apoyarse en otro dato del documento para no perder
> la lectura) y qué criterios hacen que el documento sea válido. Además,
> funciona como simulador para probar variaciones difíciles y garantizar que el
> sistema nunca rechace por error un documento válido y legible.
>
> **Tamiz (El operador automático en campo):** Es la herramienta ligera de
> captura con intervención humana mínima. El usuario solo apunta el documento
> sobre la mesa y Tamiz ejecuta toda la cadena en silencio: detecta la hoja,
> reconoce automáticamente a qué molde pertenece (recibo, factura, comprobante),
> organiza las páginas si el documento es multipágina, extrae los datos definidos
> y evalúa si cumple las reglas.
>
> **Filtro en vivo con retroalimentación visual:** Tal como lo planteas en el
> ejemplo de la entrega de un celular, Tamiz no solo escanea, sino que decide en
> el acto. Si el recibo tiene todos los datos y firmas requeridas, lo aprueba y
> lo guarda automáticamente; si falta una firma o un campo obligatorio, detiene
> el guardado y te señala directamente sobre la imagen qué campo faltó para
> corregirlo en el momento antes de que se vaya la persona.
>
> El objetivo de molde-suite es ser un ecosistema integral y offline-first para
> capturar, estructurar y verificar documentos físicos directamente en el
> navegador, combinando visión por computadora en tiempo real, diseño visual de
> plantillas y extracción híbrida (estructura clave-valor sobre OCR para texto
> impreso + detección visual de tinta para firmas, huellas y manuscritos).
>
> Dentro del monorepo, cada pieza cumple un rol específico hacia ese objetivo:
> **packages/scanner-core (El motor)** es el núcleo compartido de procesamiento:
> evalúa la calidad de cámara por frame, corrige perspectiva, ejecuta el OCR
> global y cruza la estructura lógica del documento —ubicando datos impresos por
> relación entre etiquetas y auditando trazos físicos (rúbricas, sellos o
> tachaduras) sin inventar valores cuando hay obstrucciones o recortes.
> **Molde Studio** es la interfaz web para crear plantillas documentales sin
> escribir código, declarar qué campos son fijos o variables, definir reglas de
> validación cruzada (como coherencia entre fechas) y verificar la extracción
> inspeccionando recortes visuales únicamente donde importa (firmas, huellas y
> manuscritos). **apps/tamiz** es la aplicación ligera orientada a dispositivos
> móviles que asiste el encuadre en vivo, dispara la captura automáticamente al
> detectar estabilidad y procesa los documentos en el dispositivo con mínima
> latencia y funcionamiento sin conexión.
>
> En pocas palabras, el repositorio busca transformar formatos físicos
> repetitivos (actas, recibos, formularios de control) en datos estructurados,
> validados y auditables en local, reemplazando plantillas rígidas basadas en
> coordenadas fijas por reglas estructurales tolerantes a recortes o
> inclinaciones reales de captura.

### Criterio de verificación autónoma (no negociable)

**Principio rector:** la verificación debe ser tan buena que **un documento con
todos los datos definidos y legibles NUNCA se rechaza**. Solo se detiene la
aprobación cuando un dato obligatorio o una firma **falta o no se entiende**; en
ese caso se entrega verificación humana con la evidencia del campo.

Reglas de obligado cumplimiento para cualquier cambio en motor, molde o UI:

1. **Orden de precedencia del veredicto:** `ok` (leído y dentro de reglas) →
   `requiere_revision` (no concluyente) → `no_encontrado` (obligatorio ausente).
   El veredicto global solo es negativo si el documento está incompleto o
   ilegible, nunca por geometría de captura.
2. **Prohibido el falso `ok`:** ningún campo se aprueba sin lectura verificada.
   La verdad ya no es esta prosa: son las **nueve** banderas de `BANDERAS_NO_LECTURA`
   en `packages/scanner-core/molde/veredicto-campo.ts` — las siete históricas
   (`fallback_no_verificado`, `ancla_no_encontrada`, `ocr_vacio`, `zona_vacia`,
   `lectura_degenerada`, `conf_baja`, `ancla_sin_geometria`) más `sin_confianza_ocr`
   y `forma_sin_caja`, que el motor emitía sin que la regla las nombrara. Se consulta
   con `nuncaOk()` / `lecturaVerificada()` / `motivosContraOk()`. **Nadie mantiene su
   propia lista de banderas**: había cuatro y ninguna coincidía con la regla.
3. **Prohibido rechazar por coordenadas:** si el dato está presente en el OCR
   global, el motor debe resolverlo (etiqueta → valor) aunque la foto venga
   recortada, rotada o desplazada. La revisión se justifica por **contenido**
   (ilegible, ambiguo, ausente), no por desplazamiento.
4. **Toda revisión es explicable:** cada `requiere_revision`/`no_encontrado`
   lleva banderas y evidencia visual del campo, sin excepción.
5. **Un solo cuadro — lo que se muestra es lo que se leyó.** Valor, caja y foto
   comparten SIEMPRE el mismo sistema de coordenadas. Si el motor gira o rectifica
   la hoja para leerla, la imagen que ve el operador es ESA. Prohibido dibujar
   overlays con rects de un cuadro sobre una imagen de otro, y prohibido que un
   control de edición gire la foto sin llevarse las cajas (`rotarFoto` en
   `apps/tamiz/src/lib/documento/store/index.ts` gira `rect`/`ancla_rect`/
   `rect_muestra` y las `cajas` del gate con `rotarRect` — desde 2026-12-09; el
   pipeline no se re-ejecuta, la rotación 0-1 es aritmética exacta).
   *(Medido 2026-12-02 por CDP sobre el A56: una hoja importada boca abajo dio
   lecturas correctas con los `rect` en el marco rotado 180° — los caían donde no
   hay texto: `forma_pago` `y=0.724` contra el rótulo real en `y≈0.25`.)*
6. **Prohibido memorizar dato de documento** (orden del dueño, 2026-12-02).
   Prohibido en el sentido estricto: **ninguna lectura, recorte, foto o salida de
   OCR puede persistirse si después alimenta, respalda o sustituye un veredicto.**
   Nada de cachés de lecturas, anillos de evidencia, logs con texto leído ni
   "ya lo leímos antes": el ciclo vive en memoria y se descarta al salir. Lo único
   que sobrevive es (a) el **molde** (reglas, sin dato de documento), (b) la
   configuración de la app y (c) el **archivo que el operador o el auto-guardado
   entrega como producto** — ese sí puede guardar su acta y sus fotos, pero **solo
   como salida consultable, jamás como fuente de verdad** para evaluar una captura
   nueva. La frontera se comprueba en una frase: si mañana borraran el almacén,
   ¿cambiaría algún veredicto? Si la respuesta es sí, esa persistencia es memoria
   prohibida. Queda **derogado** el anillo de evidencia de la ronda #37 F2
   (`e14-diag-v1`/`corridas`,
   `apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts`): medido el
   2026-12-02 guardaba 5 corridas con lecturas y JPEG del papel, y llevaba la
   bandera `rotacion_180_corregida`, que no existe en el código que servía el
   :3100 — el anillo mezclaba salidas de un build muerto y tampoco servía como
   registro forense. La evidencia que haga falta se mide **en vivo** por CDP y se
   anota en `lessons/` sin valores, nombres ni documentos de identidad.
7. **Sin lectura, se dice: `DOCUMENTO NO RECONOCIDO`.** Cuando el OCR global no
   devuelve una lectura utilizable, la salida es ese rótulo único con la instrucción
   concreta (repetir captura, acercar, enderezar) — nunca un valor reconstruido de
   memoria, inferido por geometría o heredado de otra corrida. No toca la
   precedencia 1 ni la regla 3: sigue prohibido rechazar por geometría; lo que se
   prohíbe aquí es **afirmar sin leer**. Consecuencia obligada sobre las banderas de
   inferencia —`ancla_inferida`, `lectura_inferida_patron`,
   `ancla_rescate_anti_tachon`, y `fuente: 'arnes'`/`'respaldo'` con confianza
   baja—: `requiere_revision` con el recorte, jamás `ok` ni chip pintando el valor.
   *(Medido 2026-12-02: `numero_recibo` salió `ok`-aparente con conf 0.39 por
   `respaldo`, y `datos_receptor` mostró «N2 Recibo: REC-2026-0187» — el rótulo del
   vecino, por `arnes` + `relacion_ambigua`.)*
8. **Definición de terminado de cualquier fase:** (a) 0 falsos `ok`;
   (b) 0 revisiones sobre documentos completos y legibles del banco de imágenes;
   (c) los números del banco se reproducen, no se transcriben; (d) **0 bytes de
   documento persistidos** al cerrar la app.
9. **Todo valor leído por relación declara su FORMATO en el molde** (medido
   2026-12-08). Un campo de texto con `extraccion` relacional (`resto_linea`,
   `linea_ancla`, `siguiente_linea`) lee la línea del rótulo completa: si el
   papel trae texto de relleno tras el dato, ese relleno entra al valor. La
   autoría declara, desde la creación del campo, `patron` (regex anclada del
   formato del dato) y — cuando el dato es una pieza de la línea —
   `limpiar_valor` con **grupo de captura**: el motor extrae el grupo 1 ANTES
   de validar (`limpiarValor`, bandera `valor_limpiado`). Sin contrato el gate
   solo avisa (`sin_contrato`) y el valor publicado puede llevar cola sucia:
   medido en campo, «Fecha de pago» leyó `<valor>, y`. Un valor con conectores
   o puntuación de la línea **no es dato leído**: se declara recorte o no se
   publica el molde.

El estado actual y las desviaciones conocidas se registran en `lessons/`
y `docs/INDICE.md`; no se reescriben aquí. El README del banco local
(`scripts/resultados/README-VERIFICACION.md`) se retiró el 2026-11-30 con los
dumps: esa ruta es local y regenerable.

## Estructura del monorepo

| Workspace | Papel |
|---|---|
| `packages/scanner-core` | Contrato del molde + motor universal v3 + primitivas (imagen, OCR, calidad, hash). Fuente compartida Studio↔Tamiz |
| `packages/layout-core` | Evaluador de reglas estructurales de layout (PP-DocLayout, NMS, matcher) |
| `packages/dla-onnx` | Señales ONNX en navegador (casillas, layout, manuscrito); modelos por URL, nunca en el repo |
| `apps/molde-studio` | Editor + calibración visual de moldes (produce el `.molde.json`) |
| `apps/tamiz` | App de campo: captura → análisis → validación contra el molde |

Ver también `ARCHITECTURE.md` (flujo de datos), `.agent/repo-map.md` (mapa **generado, no versionado**: `bun run agent:map`
determinista generado) y los `AGENTS.md` fractales que EXISTEN: raíz,
`apps/tamiz/AGENTS.md`, `apps/molde-studio/AGENTS.md`,
`packages/scanner-core/AGENTS.md`, `packages/layout-core/AGENTS.md` y
`packages/dla-onnx/AGENTS.md`.

## Comandos verificados (usa EXACTAMENTE estos)

```bash
bun install                    # desde la raíz (workspaces Bun)
bun run agent:map              # regenera .agent/repo-map.md (raíz)
bun run inventario            # regenera .agent/inventario.md con --write (llamadas, botones y DUPLICADOS por hash AST)
bun run studio:db              # SQLite de Studio (generate + db:push)
bun run studio:dev             # Studio en http://localhost:3000
bun run medir:tintas           # campaña de constantes de tinta en firmas (lee la BD, no ejecuta el motor)
bun run verificar              # corre los 20 `run:` de quality.yml en una sola forma; `--preparar` suma bun install + db:generate
cd packages/scanner-core && bun test            # tests golden del contrato Y del motor
cd packages/scanner-core && bun run typecheck   # el paquete entero, no solo src/
cd packages/layout-core  && bun test            # tests del evaluador layout
cd apps/tamiz      && bun run test && bun run typecheck && bun run lint
cd apps/molde-studio && bun run typecheck && bun run lint && bun test
# Los tres paquetes/apps de arriba son el gate de CI (.github/workflows/
# quality.yml). Hasta 2026-11-29 CI NO corría `bun test`: se podía fundir un
# veredicto del motor en verde. Si cambias el motor, los golden fixtures son la
# única red — coríelos antes de proponer nada.
# EL GATE ES LA UNIÓN de todos los comandos de esta lista, no un atajo con los
# paths de `scripts/` y `packages/`. Medido 2026-12-04 (fila #55 de
# docs/CAMBIOS.md): correr solo `bun test packages/scanner-core scripts/…` deja
# fuera 365 tests de las dos apps, y así vivió un día entero un fallo que el
# escáner de banderas de Tamiz ya estaba cazando. (Auditoría F1-003,
# 2026-12-05: quality.yml ahora SÍ corre los tests de las dos apps — el claim
# de la unión es verdadero en el gate, no solo en local.)
# Build de studio (checkout fresco): ANTES corre `bun run db:generate` en
# apps/molde-studio — sin el cliente Prisma generado, `next build` falla al
# recolectar las rutas /api/* (Cannot find module '.prisma/client/default').
```

No hay `test`/`build` a nivel raíz: ejecuta por workspace. No inventes scripts:
revisa el `package.json` de cada workspace antes de llamar.

## Invariantes de arquitectura (no reabrir)

1. **Dependencias de workspaces**: `packages/*` NUNCA importa de `apps/*` ni
   de la raíz. `apps/*` consume los paquetes SOLO por sus subpaths públicos
   (`@molde-suite/scanner-core/...`), nunca rutas internas `src/**` — el lint
   (`no-restricted-imports`) lo bloquea en tamiz y studio.
2. **Contrato del molde**: fuente única en
   `packages/scanner-core/src/contract/` (`./contract` y `./contract/sobre`).
   Studio produce el sobre con checksum; Tamiz lo verifica. Cualquier cambio
   del esquema: actualiza `docs/MOLDE-UNIVERSAL.md`,
   `apps/molde-studio/docs/FORMATO-MOLDE.md`, las guardas de
   `src/contract/` y añade/actualiza fixtures golden en `__fixtures__/`
   (`bun test` en scanner-core debe pasar).
3. **Capa host vs paquete**: zustand, IndexedDB, `window`/`navigator`,
   Next.js y la política de producto (watchdog, observabilidad) viven en la
   app. Al paquete solo entra lógica UI-agnóstica reutilizable por ambas apps.

## Comentarios de código (reglas de casa — censo de comentarios 2026-12-06)

1. **Tumbas:** lo que sale del repo se documenta en el propio código con
   ≤ 3 líneas, SIEMPRE con fecha y recuperación (`git show <hash>:<ruta>`).
   Era práctica desde la liquidación; desde el censo de comentarios es regla.
2. **JSDoc-prosa, no JSDoc-contrato:** no introducir `@param`/`@returns`
   masivos — 7 etiquetas `@` en 414 archivos, deliberado. Los bloques explican
   por qué y contratos, no la firma que el tipado ya da.
3. **Artefactos congelados:** los comentarios de `public/**` y
   `packages/scanner-core/assets/**` (`detection-worker.js`, `opencv-4.5.5.js`)
   son de bundle generado y se sincronizan en build — su «stale» es esperable,
   NO se arreglan a mano.

## Fronteras medidas de la reducción de código (2026-11-30): no reabrir

Cuatro fases cerradas: ≈12.656 líneas versionadas fuera y 397 → 360 archivos de código
(TS/TSX/JS). Lo de abajo está **medido el mismo día de tocar**, no inferido del grafo.
Para reabrir cualquiera hace falta una medición en contra, no una opinión.

Ronda siguiente (2026-11-30, fases A→G): **no sacó líneas**. Sustituyó verdades duplicadas por una
sola — regla 2 (`molde/veredicto-campo.ts`), escalado (1600/2048 compartidos), descarga de blob,
presentación de valores (`molde/valores-leidos.ts`) — y dejó el censo de superficie legible: de 68
exports sin lector fuera de su archivo a 8, y los 8 son librería vendida. Lo que baja es el número
de sitios donde el programa se contradice a sí mismo.

- **Warp y rotación NO son gemelos fusionables.** `packages/scanner-core/workers/fallback-canvas.ts:144-149`
  toma el **máximo** de los lados opuestos; `molde/homografia.ts:119-124` toma el
  **promedio** (clampeado 16–4000). El muestreo de borde diverge (`u|0` con `x1=x0` frente a
  `Math.floor` sobre `w-1.001`), el solver es Gauss-Jordan vs Jordan-Gauss, y solo la ruta
  local bifurca a bbox cuando el quad es axis-aligned. Fusionarlos cambia la geometría que
  entra al OCR → cambia veredictos. El propio archivo ya lo declara duplicado a propósito
  (`fallback-canvas.ts:33-38`, «regla de casa de los gemelos»).
- **El test de paridad de warp no es escribible hoy**: `warpPerspectiva` necesita `document`
  y los tests de Tamiz no tienen shim de DOM; añadirlo es dependencia nueva (prohibida sin el
  dueño). La paridad que sí existe es la de filtros: `apps/tamiz/tests/filtros-paridad.test.ts`.
- **`MESES` no es una tabla duplicada**: `molde/respaldos.ts:93` es un `Record` de nombres
  completos (incluida la variante `setiembre`) y el `const MESES` local de
  `molde/universal-engine.ts` es un array
  **local** de abreviaturas de 3 letras indexadas por posición. Unificarlas altera qué fechas
  se parsean. Los parsers siguen siendo distintos a propósito (`transformarFechaMesAnio`
  exige «de» y acepta hasta 2200; `parsearFechaTexto` lo hace opcional y valida 1900–2100).
- **Cuatro IoU, cuatro contratos (medido 2026-11-30, ya no tres)**: `molde/banda-fina.ts:159`
  (tuplas normalizadas), `packages/layout-core/src/geom.ts:22` (`RectXYXY` en píxeles),
  `molde/universal-engine.ts` (`RectNorm`, que alimenta `IOU_COLISION = 0.8` y decide campos)
  y `packages/dla-onnx/src/worker.ts` (la `iou` de `{x,y,w,h}` en un worker que se carga por URL).
  (Inventario P1 2026-12-06: citar por SÍMBOLO, no por línea — las líneas corren, los símbolos no.)
  La única que se fundió fue la copia de `LayoutAssistant.tsx`, y en la dirección correcta: el
  barrel ya exporta `iou` (simétrica) y la Fase F-2 le agregó `contenidoEn(a,b) = inter(a,b)/área(a)`
  (directional). **`geom.contencion` NO es ese predicado**: divide por `Math.min(área)` — simétrica
  y acotada a [0,1]: la intersección nunca excede el área menor (el repro exhaustivo de la
  auditoría F3-3 lo confirmó con barrido aleatorio + casos adversarios). La vieja pista de esta
  línea («así que puede dar > 1») era FALSA (auditoría F3-012); el peligro real de fundirlas es
  SEMÁNTICO: `contencion` responde 1 cuando CUALQUIERA de las dos contiene a la otra, y eso cambia
  decisiones respecto del directional.
  Paridad fijada en
  `packages/layout-core/tests/geom.test.ts` (tolerancia 1e-14 por `x2-x1` vs `w*h`, más paridad de
  *decisión*, que es lo que importa).
- **Los tres números de resolución ya no son tres reglas** (Fase E): **1600** es un techo compartido
  (`scanner-core/molde/escala-ocr`: `LADO_OCR_MOTOR`, `escalaSinAgrandar`, `dimsSinAgrandar`) y
  **nunca agranda**; **2048** es el techo de layout compartido (`core/canvas-imagen: LADO_LAYOUT`);
  **1000** quedó solo como lienzo de dibujo del editor, donde las zonas se guardan normalizadas.
  Consecuencia admitida: todo `umbral` calibrado antes del 2026-11-30 se midió sobre otra imagen.
- **Dos `clamp` que parecían uno y no lo son** (Fase F-2, renombrados en vez de fundidos):
  `clampHasta` (techo explícito; sus seis usos piden 0.999 para que una coordenada normalizada no
  llegue a cerrar contra el borde) y `clampMargen` (recorta a [0.02, 0.98] para que ningún vértice
  del encuadre caiga en el borde). El `clamp01` del barrel y el del worker sí son el mismo y siguen siendo dos, porque
  fundirlos exige añadir `layout-core` como dependencia de `dla-onnx` y tocar un worker cargado por
  URL. Renombrar quitó el falso positivo; la duplicación restante está acotada y es barata.
- **Pares que el AST agrupa y no son duplicación real**: `apps/tamiz/.../core/quality.ts` vs
  `core/calidad.ts`, `useArrastreZonas` vs `QuadEditor`,
  `fechaDeTexto` (Tamiz, lee el .md) vs `fechaLegible` (Studio, formatea un valor), `veredictoDe`
  (display de Studio) vs `clasificarDesenlace` (motor de Tamiz), y el cuarto `pedir`
  (`almacen.ts:35-40`, 6 líneas, radio prohibido).
  *(Los pares Chandra quedaron disueltos: `importar-chandra.ts` (Studio) y
  `chandra-bridge.ts` (Tamiz) se retiraron el 2026-12-06 — D1 + decisión del
  dueño, CAMBIOS #72. El serializador `conversion/` del sidecar sigue vivo.)*
- **Falsos positivos del censo de exports (Fase G), para no re-medirlos**: los 8 exports residuales
  de `apps/molde-studio/src/components/ui/*` son librería vendida por shadcn (`components.json` está
  en el repo y la CLI regenera esos archivos), no superficie propia. Y `comoXYXY` aparece duplicada
  entre `LayoutAssistant.tsx` y `packages/layout-core/tests/geom.test.ts` **a propósito**: la copia
  del test es la fórmula original que fija la paridad de la fundición.
- **`packages/dla-onnx/src/worker.ts` tiene que seguir sin dependencias**: su `nms` convive
  con `packages/layout-core/src/nms.ts` porque el worker se carga suelto en el navegador.
- **`bridge/ocr.ts` vs `molde/ocr-proveedor.ts` no están duplicados**: el primero fija y
  restaura el PSM por un bug real documentado en su propio archivo.
- **`warpCompartido: false` en `apps/tamiz/src/lib/documento/flags.ts`** es un kill-switch
  documentado (lo consume el bloque de warp de `pipeline.ts`), no deuda.
- **Cuatro cosas que el análisis creía muertas y no lo estaban**: `scripts/entrega/bench-ocr`
  lo ancla el `createRequire` de `scripts/verificar-impresos.ts` (es lo que hace reproducibles
  los números del banco); (`importar-chandra.ts` se RETIRÓ entero el 2026-12-06 — D1 + decisión del dueño, ver CAMBIOS #72);
  `reinicioSondeoCamara()` es una salida de escape documentada; y el `new Image()` de
  `pdf-export.ts` lee `naturalWidth` en síncrono con fallback sin DOM, que `loadImageMemo`
  (async y memoizado) no reproduce. **Un grafo de imports no prueba que algo no se use.**
- **Regenerables fuera del índice, no del disco**: `docs/benchmark-v3/salidas/**`, la copia de
  `apps/tamiz/public/guia/` y `apps/tamiz/public/scanner/detection-worker.js` los materializa
  `bun run preparar`. Fuente de verdad: `packages/scanner-core/assets/` y el md5 de
  `assets.lock.json` — el lock está en `apps/tamiz/scripts/assets.lock.json` (lo consume
  `preparar-assets.mjs`) y su espejo de fuente en `packages/scanner-core/assets.lock.json`
  (auditoría F1-007). **Excepción declarada (F1-008):**
  `apps/tamiz/public/guia/molde-universal-chat.md` SÍ está versionado a propósito: no tiene
  fuente bajo `assets/`, es una guía de autoría y no se regenera. No volver a committee-arlos
  ni borrarlos a mano.
- **Los shims de `apps/molde-studio/src/lib/molde/` son intención, no deuda** (ver arriba).
- **`EditorTab.tsx` (2.306 líneas) queda sin partir** por la razón medida del AGENTS.md de
  Studio. `VerificacionTab.tsx` sí se dividió: 1.834 → 1.511 + `verificacion-veredictos.ts`
  + `VerificacionTarjetas.tsx`. Ahorro de la fase 7: **0 líneas**, todo legibilidad.

## Restricciones duras

- **Modelos stock**: prohibido reentrenar, cuantizar, recortar o modificar los
  ONNX. `PP-DocLayout-S` es el candidato principal; plus-L es opcional.
- **Offline-first es el contrato, no una fase** (reescrito 2026-11-29). El
  producto completo TIENE que seguir funcionando sin conexión, sin cuentas y sin
  servidor. Lo que **no** prohíbe esta regla es construir capas de sincronización
  entre dispositivos o un backend multiusuario: quedan permitidas como piezas
  **opcionales y aditivas**, nunca como requisito para que algo funcione, y cada
  una se aprueba por separado. Lo prohibido es romper el modo sin red.
  *(El texto anterior decía «prohibido añadir backend, login, multiusuario o
  sincronización en la nube», que cerraba puertas que el dueño quiere abrir, y
  contradecía a un repo que ya tiene Prisma y rutas `/api/*`.)*
- **Dónde viven los datos**: Studio usa Prisma + **SQLite local**
  (`apps/molde-studio/prisma/`) y rutas `src/app/api/*` servidas **en la misma
  máquina**; Tamiz usa IndexedDB/localStorage. «Backend» en este repo significa
  ese proceso local de Studio, no un servicio remoto. Nada viaja fuera sin
  autorización explícita del dueño.
  **Y en ese almacenamiento no cabe dato de documento** (regla 6 del criterio,
  orden del dueño 2026-12-02): solo moldes, configuración y estado del turno sin
  contenido del papel. La guarda `scripts/verificar-dato-personal.mjs` debe seguir
  rompiendo el build si aparece una escritura de lectura/foto/recorte a
  IndexedDB, localStorage o ficheros.
- **Nada de pesos de modelos al repo**: nunca commitear ONNX ni bytes de
  modelos (rompen el clone; los modelos son stock y se sirven por URL).
  **Excepción que sigue en pie, con otro mecanismo** (reescrita 2026-12-05): el
  runtime Tesseract de Studio —los 3 `tesseract-core*.wasm.js` y
  `lang-data/spa.traineddata.gz`— TIENE que acabar en `public/` antes de cada
  `dev` y de cada `build`, servido por **mismo origen, sin jsDelivr en runtime**.
  Lo que se exige es el **artefacto en `public/`**, no el blob en git. Ahora lo
  materializa `apps/molde-studio/scripts/preparar-ocr.mjs`, enganchado a
  `predev` y `prebuild` y fijado por SHA-256 en `assets-ocr.lock.json`.
  **Por qué** antes sí había que commitearlo y por qué ya no: la versión anterior de
  esta cláusula fue lo que hizo rechazar el retiro durante la recreación (fila
  #58 de `docs/CAMBIOS.md`, «segundo intento en falso»). Era correcto entonces —
  el patrón del lock era `-.*-lstm` y **no cuadraba** con
  `tesseract-core-lstm.wasm.js`, el core sin SIMD que piden los aparatos viejos,
  así que ese archivo solo existía porque alguien lo subió a mano. Corregido el
  patrón, medido desde un clon fresco: los 5 vuelven a salir **byte a byte
  idénticos** a los blobs (`git hash-object` vs `rev-parse HEAD:<ruta>`). El
  hallazgo P1 sigue vigente y es la razón de que sean los 3 cores y no uno: el
  build `relaxedsimd` que tesseract.js elige solo está roto (el WASM importa
  `DotProductSSE` que su propio build no incluye → `Aborted` en ciertos CPUs).
  **Regla operativa derivada**: si un asset de runtime se versiona A LA VEZ que
  se genera, las dos fuentes divergen en silencio y el bug aparece en el teléfono,
  no en el build. Se versiona el GENERADOR con su hash, no la salida.
  Los de Tamiz NO están en el repo: `.gitignore` deja
  `public/vendor/tesseract/` y `public/models/tess/`, que se bajan en el
  dispositivo.
  **Ninguna imagen de documento en el repo** (decisión del dueño, 2026-11-30,
  que reemplaza la de 2026-11-24): los moldes se rehacen desde cero y mientras
  tanto no se versiona **ningún** PNG/JPG de documento, ni siquiera sintético.
  Lo que se versiona es el CÓDIGO del banco: `scripts/entrega/generar-fixture-
  mesa.mjs` y `generar-fixture-optimo.mjs` producen los recibos sintéticos en
  `scripts/resultados/fixtures/` (ruta ignorada) y cada corrida escribe sus
  dumps en `scripts/resultados/`. Antes de verificar: generar.
  - Retirado 2026-11-30 (originales fuera del repo, en
    `../retirado-moldes-e-imagenes-2026-11-29/`, recuperables y no versionados):
    8 recibos sintéticos de `scripts/resultados/fixtures/`, 16 páginas de
    `apps/molde-studio/public/moldes-genericos/`, 28 capturas del banco E2E
    (`scripts/resultados/verificacion-agente-b/`), 223 dumps y diffs de
    `scripts/resultados/`, `docs/investigacion/pp-doclayout/results-banco.jsonl`,
    90 moldes/plantillas `.molde.json` y `apps/molde-studio/scripts/prueba-
    nairobi.json` (JPEG base64 de un acta real escaneada: dato de particulares).
  - El acta E-14 real **sí era** dato de particulares: resuelto el 2026-11-29 —
    las cuatro imágenes (`public/actas-e14/`, `templates/e14/`) y las 24 salidas
    OCR del benchmark V3 (`salidas/{bruto,md}/04-ACTA-E14-2PAG/`) salieron del
    repo y la historia local se reescribió con `git filter-repo`. El
    `push --force` se ejecutó el 2026-11-30 con autorización explícita del dueño
    (hubo que abrir y cerrar el flag `allow_force_pushes` de la rama, porque
    GitHub no deja saltárselo ni a admins): `main` y la rama de trabajo están en
    historia saneada y las 9 ramas pre-filtro del remoto fueron borradas.
    **La fuga sigue sin cerrar**: medido después del borrado, el PNG sigue
    sirviéndose por API desde cualquier SHA viejo (346.464 bytes, incluido el
    `main` prefiltro) porque GitHub conserva los 21 `refs/pull/*/head` y no se
    borran con `git push` — cerrar la PR tampoco los elimina. Solo dos salidas,
    ambas potestad del dueño: ticket a GitHub Support para purgar los commits
    ya inalcanzables (conserva repo público, PRs, issues y Pages) o recrear el
    repo desde la historia limpia (inmediato, pierde PRs e issues). El dueño
    decidió dejarlo abierto y revisarlo después. Las URLs de Pages ya dan 404
    para el material retirado. Detalle: entradas 20 y 21 del 30 en
    [`docs/CAMBIOS.md`](docs/CAMBIOS.md).
  - **La historia se verifica sobre los refs, no sobre el árbol**:
    `git rev-list --objects --all` y buscar los ids de blob prohibidos. Un
    archivo que sale del árbol en un commit *posterior* al último `filter-repo`
    sigue alcanzable. Tras el tercer barrido (2026-11-30, orden del dueño: «que
    no quede ni un píxel de documento en la historia»): 0 blobs prohibidos, 0
    rutas de documento y **una sola imagen alcanzable en toda la historia** — el
    ícono de la app. Los 18 `.molde.json` históricos sí siguen: son definición
    de molde, sin cédulas; sacarlos es una línea más de `--invert-paths`.
  Regla permanente: nada de versionar imagen, recorte o salida OCR derivada de un
  documento real; y mientras se rehacen los moldes, tampoco las sintéticas. Nada
  de escribir en docs números de cédula o nombres de particulares (ni como
  «ejemplo»). La guarda `scripts/verificar-dato-personal.mjs` corre en CI, en el
  `predev`/`prebuild` de las dos apps (auditoría F6-001: antes solo CI) y rompe
  el build si reaparece una de esas rutas o un patrón de cédula.
  **Límite MEDIDO de esa guarda (2026-12-03):** sólo conoce las cédulas y los blobs
  que se le enumeraron; un dato libre (dirección, teléfono) no lo caza. La
  alternativa probada —hash de ventanas de 3–6 tokens sobre los 563 archivos de
  texto, sembrada con los valores del lote— costó 20 s y devolvió **840 falsos
  golpes**, porque la semilla son líneas OCR con palabras comunes. No se publicó:
  una guarda que grita 840 veces no es señal. Lo que sí se corrigió ese día: el
  patrón de cédulas no veía NUNCA un número de documento escrito con puntos de
  miles (grupo de 1–3 dígitos repetido con separador) — los separadores rompen la racha que el lookbehind exige. Ahora
  se hashean también los grupos punteados reducidos a dígitos; probado plantando un
  número inventado con su hash: `✗ 1 infracción`, y `✓ 0` al revertirlo.
  Lo que defiende el repo es la revisión de V6 y la costumbre de escribir FORMA, no
  DATO: en docs, `nota` de molde y tests van el conteo y la estructura («par hifado
  de 5», «pares de largo 7,7,2,2,1,1,5,5»), nunca el valor. Ese mismo día se coló
  contenido transcrito del papel como «ejemplo de límite» en docs, tests y un
  comentario; se reemplazó por valores inventados antes del commit y no lo detectó
  ninguna guarda — eso es criterio humano, no automatizable. (Calibración honesta:
  los identificadores impresos del lote de pruebas SON de muestra —documento
  correlativo, teléfono de prefijo reserva, nombre genérico—, así que aquello no fue filtrar a un
  particular; la regla sigue siendo no transcribir el papel, verificado por hash, ni
  poner esos valores en la lista negra: castigarlos ponía el CI en rojo sobre fixtures
  sintéticos por diseño.)
  **El límite que no estaba escrito: la guarda sólo mira archivos RASTREADOS.** Itera
  `git ls-files` (`scripts/verificar-dato-personal.mjs`), así que un dato plantado en un
  archivo sin `git add` es invisible para ella — y eso incluye todo lo que vive en
  `apps/molde-studio/uploads/` y en `prisma/db/*.db` (los dos ignorados por `.gitignore`,
  comprobado con `git check-ignore` el 2026-12-03). Es decir: **V6 protege la historia de
  git, no la máquina.** La app puede tener papel con datos y el CI puede estar verde: pasó
  de verdad, el PNG de referencia del molde `Recibo de pago` (`uploads/a438696c…png`) trae
  datos impresos y ninguna guarda lo dijo. Por eso el barrido de contenido transcrito se
  hace aparte, sobre el árbol de trabajo y sobre la BD (`/api/moldes`, `/api/pruebas`), no
  solo sobre lo commiteado.
  Lo que sí se corrigió ese día en la app: los moldes tampoco se siembran —la Biblioteca se
  sirve de Prisma+SQLite (`apps/molde-studio/prisma/db/custom.db`, NO de IndexedDB como decía
  esta regla) y arranca VACÍA, y además cada perfil de navegador guarda borradores locales
  propios: medido con dos perfiles contra el MISMO servidor, cada uno listaba moldes
  distintos—; el catálogo de Tamiz arranca igual de vacío, y documentar el `e14` exige un acta
  sintética que todavía no está hecha (tarea abierta).
- **Corpus de verificación: SOLO fotos reales del dueño, nunca sintéticas.** Las
  pruebas de extremo a extremo que deciden si un cambio quedó bien se corren contra
  `C:/Users/JG/Downloads/3-DOCUMENTOS-IMPRESOS - copia/01-RECIBO-DE-PAGO/real/`, que
  son tres JPG (`recibo-a-impreso-firmas-vacias-01.jpg`, `-02.jpg`, `-03.jpg`) y nada
  más. Los fixtures de `scripts/resultados/fixtures/` y las escenas del SIMULADOR de
  Tamiz sirven para desarrollar el motor, pero no para verificar: una hoja sintética
  llega siempre bien encuadrada, siempre es del tipo esperado y nunca produce el caso
  que falla en la mesa (orden del dueño, 2026-12-02, ronda #37: «solo con imágenes
  reales, nada de sintéticas»). Dos trampas medidas: el nombre del archivo NO describe
  el contenido (`-01` trae las dos firmas vacías; `-02` y `-03` sí llevan trazo) y las
  copias de trabajo se ponen fuera del repo (`.playwright-mcp/`), porque ninguna imagen
  de documento se versiona.
- **Push a `main` solo con autorización explícita del dueño.** El flujo por
  defecto es rama + PR.
- **Sin dependencias nuevas** sin confirmación explícita del dueño. Para tipos
  de Node que faltan en `packages/*`, se declaran en un `.d.ts` del propio
  paquete (ver `packages/scanner-core/tipos-entorno.d.ts`) en lugar de añadir
  `@types/node`.
- **No romper el contrato del molde** (ver invariante 2).

## Autorizar el molde de un documento nuevo (no redescubrir la geometría)

La receta completa vive en `docs/RECETA-MOLDE.md` — pipeline, primitivas, reglas R1–R12
y auditor T1–T8. No se duplican aquí; se apunta lo que ya costó mediciones:

- **R8** — el OCR de campo fusiona la fila impresa en UNA línea y `lineasEnFaro` filtra
  por centro de línea: el faro se declara como FILA (`fila` en la spec) y la banda de
  lectura es la COLUMNA, cerrada en el rótulo vecino MEDIDO. Con faro ancho, el rótulo se
  mide sin hint de celda (`buscarAncla` penaliza la posición).
- **R9** — todo rect de tinta se mide en el marco NORMALIZADO DE LA PÁGINA de la foto
  (no la foto cruda, no el render CSS) y viaja como offset desde su rótulo.
- **R10** — la hoja de referencia la mide el MOTOR DE CAMPO (Tesseract `4.0.0_fast` spa,
  PSM 3, lado 1600; `scripts/recetas/entrada-referencia.ts`), nunca LiteRT ni el
  navegador; y el auditor corre `--ref` con ese mismo sidecar.
- **R11** — la altura de banda (`finura.h`) se **barre contra el lote** con
  `scripts/recetas/cota-bandas.ts` (ancla medida por hoja, `bandaDeLectura`): se publica
  una altura dentro de la meseta = tramo continuo sin rótulos declarados que conserva el
  máximo de lecturas. Nunca el alto de la celda impresa ni una medida de una sola hoja.
  Dos guardas de lote lo sostienen: `puntaje-fotos.ts` (`⚠ TRAMPA R11`) y
  `validar-molde.ts --trampas --ref <página> --lote <glob>` (T4). OJO: el detector solo
  conoce los rótulos DECLARADOS, así que la meseta se lee junto con los textos que imprime
  — subir la cota para ganar una lectura puede ser comprar una etiqueta corrupta.
- **R11 tiene eje x y solo se ve con píxeles.** El ancho lo cierra `faroDeFila` en el
  rótulo vecino MEDIDO; si el generador avisa `rótulo(s) de la fila no medidos`, la
  columna se abre hasta el borde de celda y el recorte con píxeles se traga ese rótulo
  dentro del valor (visto con píxeles en V1: 2/10 hojas devolvían «… NRO. 21-43»; en el lote
  headless con esa misma cota antigua son 5/10 con contenido ajeno, ninguna con la etiqueta
  escrita). El sidecar de texto no lo ve —la etiqueta vive en la línea de rótulos, fuera de
  la ventana `y`— y `valorEsRotulo` tampoco (mira el valor entero y el extremo). El aviso del
  generador es una guarda, no un detalle, y se comprueba en V1 (con píxeles), no en el barrido.
- **R12 — la columna se cierra con GEOMETRÍA declarada, no con texto.** `cotarColumna`
  (`scripts/recetas/medir-anclas.ts`) toma `min(vecino medido, borde de la celda impresa
  declarada)`: la cota **no puede depender** de que el OCR lea el rótulo vecino, porque ese
  rótulo es justo el que el motor no lee, o lo devuelve degradado (`NRO.` → `HRO.` en a-01,
  conf 0,20). El
  recorte por `limpiar_valor` es la **última línea de defensa** y solo con grupo de
  captura: usado para cortar «en el rótulo vecino» **destruye dato legítimo** (medido:
  «Calle Piso Alto 123» → «Calle», y el resultado sale `ok` porque `valor_limpiado` no
  degrada el veredicto). La forma se exige con `patron`; el token duplicado que entrega el
  OCR del navegador se caza con la misma firma de segmentación, no con un recorte. Límite
  honesto: `patron` no protege del corte a media sílaba — eso lo haría G-11
  (`esFragmentoDeRotulo`), que exige `extraccion` y el generador no la emite.

## Antes y después de trabajar

1. Antes de crear o modificar un molde: lee `docs/MOLDE-UNIVERSAL.md` (formato,
   §5 referencia de claves y §6 trampas medidas),
   `apps/molde-studio/docs/FORMATO-MOLDE.md` (contrato completo) y
   `docs/RECETA-MOLDE.md` (cómo se autoriza un molde NUEVO desde una receta
   ejecutable: hoja de referencia fotografiada, faro + `holgura`, banda
   ancla-relativa con `finura`, auditor T1–T8). No existe ya
   un `MOLDE-SPEC.md`: se retiró el 2026-11-29 porque los moldes se rehacen
   desde cero, y una spec anticipada describiría moldes que no existen.
2. Antes de probar un documento: busca en `lessons/` por tipo de documento.
3. Después de cada prueba real: registra una ficha con `lessons/TEMPLATE.md` y
   haz commit. Nunca subas una lección sin causa raíz verificable.
4. **No hay índice de plantillas hasta que la plantilla funcione.** Un molde
   solo se documenta cuando pasó Verificación con nota ≥98 contra TODAS sus
   variantes **y** fue verificado en Tamiz. Antes de eso está en `validando` y
   no tiene ficha ni entrada. `TEMPLATES.md` se retiró por describir plantillas
   que se van a rehacer.
5. Molde calibrado de referencia: hoy **no hay ninguno en el repo** (los 7
   `.molde.json` se retiraron el 2026-12-05 para construir desde cero). El gate
   del saneador (`scripts/recetas/sanear-molde.test.ts`) sigue vivo y se
   aplicará al primer molde que se versione.
6. Tras cambiar código de `packages/*`: corre `bun run agent:map` para dejar
   el mapa del repo al día y los tests de los paquetes afectados.

## Continuidad de sesión de un agente (2026-12-06, inventario P1)

Una sesión de agente que muere a mitad de refactor pierde el trabajo que no
está en disco. Protocolo:

1. **Al empezar un trabajo multi-paso**, deja un `PROGRESO-SESION.md` en la
   raíz (plantilla: `docs/PLANTILLA-PROGRESO-SESION.md`): objetivo, checklist
   por fase, rutas tocadas, comando de verificación y «cómo reanudar». El
   archivo NO se versiona (está en `.gitignore`): es memoria de trabajo vivo,
   no registro — la memoria permanente es la fila de `CAMBIOS.md`.
2. **Checkpoint en disco a cada paso** — nada del estado vive solo en la
   conversación; el archivo se actualiza con cada checkbox cerrado.
3. **Al cerrar**: la fila de `CAMBIOS.md` (+ lección si hubo causa raíz) y el
   `PROGRESO-SESION.md` se borra o rota a `historial/` — la memoria en curso
   no compite con la memoria permanente.
