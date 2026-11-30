# AGENTS.md — reglas y contexto para agentes de IA

## Objetivo del proyecto (léelo antes que nada)

Molde Suite es una **plataforma genérica de validación documental**, no una app
de actas E-14 ni de un formulario concreto:

- Un **molde** (`.json`) declara los **requisitos de validez** de un tipo de
  documento: datos obligatorios y opcionales, dónde están (anclas/zonas), cómo
  se reconocen (patrones, tipo, HTR), qué reglas estructurales de layout debe
  cumplir y qué validaciones semánticas/aritméticas aplican.
- **Molde Studio** crea y calibra moldes visualmente. **Tamiz** aplica el molde
  en campo: captura, detecta/endereza, hace OCR + layout y decide si el
  documento **cumple** (ÓPTIMA / ADVERTENCIA / RECHAZADA), mostrando qué falta.
- El motor (captura, warp, calidad, OCR, layout ONNX, gate) es **agnóstico al
  tipo de documento**. Cambiar de documento = cambiar de molde, no de motor.
- Todo es **offline-first**: el ciclo completo (capturar → evaluar → verificar)
  funciona sin conexión, sin cuentas y sin subir documentos, fotos ni moldes a
  ningún servidor. Esto es un REQUISITO de funcionamiento, no una prohibición de
  arquitectura: los datos viven en el dispositivo o en la máquina de quien edita
  (Tamiz en IndexedDB; Studio en SQLite local). El detalle normativo está en
  «Restricciones duras».
- El **E-14 es el banco de pruebas** del sistema (multipágina, manuscritos,
  firmas, aritmética, 28 reglas de layout). No es el alcance del producto.
- En este repo, «entrenar» significa **calibrar moldes**, nunca reentrenar
  modelos.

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
   Bandera de no-lectura (`fallback_no_verificado`, `ancla_no_encontrada`,
   `ocr_vacio`, `zona_vacia`, `lectura_degenerada`, `conf_baja`,
   `ancla_sin_geometria`) ⇒ nunca `ok`.
3. **Prohibido rechazar por coordenadas:** si el dato está presente en el OCR
   global, el motor debe resolverlo (etiqueta → valor) aunque la foto venga
   recortada, rotada o desplazada. La revisión se justifica por **contenido**
   (ilegible, ambiguo, ausente), no por desplazamiento.
4. **Toda revisión es explicable:** cada `requiere_revision`/`no_encontrado`
   lleva banderas y evidencia visual del campo, sin excepción.
5. **Definición de terminado de cualquier fase:** (a) 0 falsos `ok`;
   (b) 0 revisiones sobre documentos completos y legibles del banco de imágenes;
   (c) los números del banco se reproducen, no se transcriben.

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

Ver también `ARCHITECTURE.md` (flujo de datos), `.agent/repo-map.md` (mapa
determinista generado) y los `AGENTS.md` fractales que EXISTEN: raíz,
`apps/tamiz/AGENTS.md`, `apps/molde-studio/AGENTS.md` y
`packages/scanner-core/AGENTS.md`. `packages/layout-core` y `packages/dla-onnx`
**no tienen el suyo**: sus reglas viven aquí y en `docs/adr/`.

## Comandos verificados (usa EXACTAMENTE estos)

```bash
bun install                    # desde la raíz (workspaces Bun)
bun run agent:map              # regenera .agent/repo-map.md (raíz)
bun run studio:db              # SQLite de Studio (generate + db:push)
bun run studio:dev             # Studio en http://localhost:3000
cd packages/scanner-core && bun test            # tests golden del contrato Y del motor
cd packages/scanner-core && bun run typecheck   # el paquete entero, no solo src/
cd packages/layout-core  && bun test            # tests del evaluador layout
cd apps/tamiz      && bun run test && bun run typecheck && bun run lint
cd apps/molde-studio && bun run typecheck && bun run lint
# Los tres paquetes/apps de arriba son el gate de CI (.github/workflows/
# quality.yml). Hasta 2026-11-29 CI NO corría `bun test`: se podía fundir un
# veredicto del motor en verde. Si cambias el motor, los golden fixtures son la
# única red — coríelos antes de proponer nada.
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
- **Nada de pesos de modelos al repo**: nunca commitear ONNX ni bytes de
  modelos (rompen el clone; los modelos son stock y se sirven por URL).
  **Excepción única y deliberada**: el runtime Tesseract de Studio
  (`apps/molde-studio/public/tesseract/`, 9,6 MB: los 2 `tesseract-core*.wasm.js`
  y `lang-data/spa.traineddata.gz`). No es un peso propio: es el motor que hace
  funcionar el sitio estático por mismo origen, sin jsDelivr en runtime — el
  build `relaxedsimd` que tesseract.js elige solo está roto (hallazgo P1: el WASM
  importa `DotProductSSE` que su propio build no incluye → `Aborted` en ciertos
  CPUs). Los de Tamiz NO están en el repo: `.gitignore` deja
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
    repo y la historia local se reescribió con `git filter-repo`. **Falta el
    `push --force`, que solo ejecuta el dueño**: mientras no se haga, el
    dato sigue visible en `origin`. Y forzar solo `main` NO cierra la fuga: las
    11 ramas remotas siguen llevando el material, más `refs/pull/*` y la caché de
    GitHub. Procedimiento completo: §7 de la entrada del 30 en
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
  «ejemplo»). La guarda `scripts/verificar-dato-personal.mjs` corre en CI y rompe
  el build si reaparece una de esas rutas o un patrón de cédula.
  Los moldes tampoco se siembran: la Biblioteca de Studio (IndexedDB) y el
  catálogo de Tamiz arrancan VACÍOS, y documentar el `e14` exige un acta
  sintética que todavía no está hecha (tarea abierta).
- **Push a `main` solo con autorización explícita del dueño.** El flujo por
  defecto es rama + PR.
- **Sin dependencias nuevas** sin confirmación explícita del dueño. Para tipos
  de Node que faltan en `packages/*`, se declaran en un `.d.ts` del propio
  paquete (ver `packages/scanner-core/tipos-entorno.d.ts`) en lugar de añadir
  `@types/node`.
- **No romper el contrato del molde** (ver invariante 2).

## Antes y después de trabajar

1. Antes de crear o modificar un molde: lee `docs/MOLDE-UNIVERSAL.md` (formato,
   §5 referencia de claves y §6 trampas medidas) y
   `apps/molde-studio/docs/FORMATO-MOLDE.md` (contrato completo). No existe ya
   un `MOLDE-SPEC.md`: se retiró el 2026-11-29 porque los moldes se rehacen
   desde cero, y una spec anticipada describiría moldes que no existen.
2. Antes de probar un documento: busca en `lessons/` por tipo de documento.
3. Después de cada prueba real: registra una ficha con `lessons/TEMPLATE.md` y
   haz commit. Nunca subas una lección sin causa raíz verificable.
4. **No hay índice de plantillas hasta que la plantilla funcione.** Un molde
   solo se documenta cuando pasó Verificación con nota ≥98 contra TODAS sus
   variantes **y** fue verificado en Tamiz. Antes de eso está en `validando` y
   no tiene ficha ni entrada. `TEMPLATES.md` se retiró por describir plantillas
   que se van a rehacer; la receta ya medida del acta E-14 quedó en
   `lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md`.
5. Molde único calibrado de referencia: `moldes-finales/e14_acta.molde.json`
   (v3.0.0, 28 reglas de layout; el motor corre v3.2.0 — cambio aditivo).
6. Tras cambiar código de `packages/*`: corre `bun run agent:map` para dejar
   el mapa del repo al día y los tests de los paquetes afectados.
