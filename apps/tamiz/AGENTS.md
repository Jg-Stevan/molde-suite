# AGENTS.md — apps/tamiz

> Visión de producto y **criterio de verificación autónoma** (un documento con
> todos los datos definidos y legibles NUNCA se rechaza; solo se detiene si falta
> o no se entiende un dato o una firma) en el `AGENTS.md` de la raíz. El veredicto
> negativo solo se justifica por contenido ausente/ilegible, nunca por geometría.
>
> Lectura operativa de esa frase, para que no se discuta en cada ronda: la
> geometría es **medio de prueba** del contenido ausente, nunca motivo por sí
> misma. Si la hoja está cortada y la banda de firmas no está en la foto
> (`recorte_fuera_de_encuadre` / `recorte_por_escala`), lo que falta es la firma
> ⇒ el rechazo se sostiene. Si lo único que discrepa es el **mapa** — el papel
> imprime la raya en otro sitio que la zona declarada
> (`recorte_declarado_incoherente`) — el documento **no se rechaza**: el campo
> pasa a `requiere_revision` con el delta visible (`recorteDelta`).

## Papel de la app

Tamiz aplica el molde en campo: captura (cámara o archivo) → detección y
enderezado → OCR + layout → validación contra el molde activo → veredicto
(ÓPTIMA / ADVERTENCIA / RECHAZADA) → revisión e historial. Offline-first: el
ciclo completo funciona sin conexión y sin cuentas.

## Capas (qué vive dónde)

| Capa | Ruta | Contenido |
|---|---|---|
| Bridge (host del paquete) | `src/lib/documento/bridge/` | `real-core-bridge.ts` implementa `BridgeAnalisis` (watchdog, rescate, política de producto); OCR Tesseract (worker compartido `ocr-worker.ts`); gate estructural delega en `@jg-stevan/layout-core` |
| Molde | `src/lib/documento/molde/` | Importación/verificación del `.molde.json` (usa `contract/sobre`), registry (localStorage), almacén (IndexedDB), enrutamiento universal, evaluación (registra el proveedor OCR y llama al motor universal) |
| Store | `src/lib/documento/store/` | Zustand: sesiones, navegación, envío (capa host — NUNCA al paquete) |
| Observabilidad | `src/lib/documento/obs/` | Breadcrumbs (consume `obs-base/breadcrumbs` del paquete), LCP/CLS, hang, dispositivo |
| DLA | `src/lib/documento/dla/` | Integración ONNX (`@jg-stevan/dla-onnx`), bandas dinámicas |
| UI | `src/components/documento/` | React: panel de moldes, verificación documental, visor |

## Cómo se consume scanner-core (frontera pública)

- SIEMPRE por subpath del exports map: `@molde-suite/scanner-core/dominio/types`,
  `./core/image-processor`, `./molde/universal-engine`, `./contract/sobre`,
  `./core/calidad`, `./core/canvas-imagen`, `./core/hash`, etc.
- PROHIBIDO `@molde-suite/scanner-core/src/**` (el lint lo bloquea con
  `no-restricted-imports` en `eslint.config.mjs`).
- El proveedor OCR de la app (`molde/ocr-proveedor.ts`) se registra en el
  motor con `configurarProveedorOcr` reutilizando el MISMO worker del puente
  (`bridge/ocr-worker.ts`): un solo worker caliente por sesión.
- El MAPEO de Tesseract y las primitivas de canvas/calidad/hash viven en el
  paquete: aquí solo se llama; no reimplementes normalizaciones.

## Qué NO se absorbe al paquete (capa host, por diseño)

`store/`, `obs/`, `jornada.ts`, `dla/plusl.ts`, `bridge/real-core-bridge.ts`,
`flags.ts`: contienen zustand, IndexedDB, `window`/`navigator`, Next.js o
política de producto de Tamiz. Extraer lógica pura de ahí al paquete solo si
Studio la necesita también.

## Verificación (comandos exactos)

```bash
bun run typecheck   # tsc --noEmit
bun run lint        # eslint .
cd packages/scanner-core && bun test   # si tocaste el contrato o el motor
```

Después de cambios en `packages/*`: `bun run agent:map` desde la raíz.

Estado del motor, decisiones tomadas y pendientes abiertos: `lessons/`
(fichas por tipo de documento) y [`docs/INDICE.md`](../../docs/INDICE.md).
*(El diagnóstico de auto-captura del A56 salió del repo con la purga v6: se
recupera del historial de git. `scripts/resultados/` es local y regenerable:
salió del repo el 2026-11-30.)*

## Diagnóstico de auto-aceptación (dónde mirar)

Cuando un acta legible NO se guarda sola (`status` `DATOS_FALTANTES`/`RECHAZADA`),
el motivo medido **ya aparece en el diálogo «Diagnóstico de corrida»**
(`components/documento/DiagnosticoCorrida.tsx`; botón `data-testid="abrir-diagnostico"`
en `TopBar.tsx`). Lo construye `construirInforme()`
(`lib/documento/diagnostico/corrida.ts`): el bloque **ACEPTACIÓN** (APTO/REVISAR)
lista las `razones` — `estado del acta: <status>`, `obligatorios sin verificar:
<campos>`, `validación bloqueante no cuadra: <campos>`, `score X% < mínimo
declarado`, `el motor pide revisión` — y cada campo culpable con sus banderas
(`patron_no_cumple`, `no_encontrado`, `requiere_revision`…). Ese texto es el mismo
que `textoParaAgente` formatea (`formato=tamiz.diagnostico.v1`) para copiar.

La decisión de guardar sola la toma `decidirAutoGuardado()`
(`lib/documento/politica/auto-guardado.ts`) desde `analisisCompletado`
(`store/index.ts`); sus motivos (`OBLIGATORIO_FALTANTE`, `SCORE_BAJO`,
`RELACION_AMBIGUA`, `REQUIERE_REVISION`, …) son la causa de que no se acepte.

Caveat (2026-12-08): ese informe se calcula **en memoria** desde `documentoActual`
y NO se persiste — no hay productor de `acta.diagnostico` (`DiagnosticoActa` solo
existe como tipo en `scanner-core/dominio/types.ts`) y `archivarCaptura`
(`store/envio.ts`) NO escribe el acta en el store `documentos` (solo
`registrarEnvio` lo hace). Por eso hay que abrir el Diagnóstico **con el acta aún
en pantalla**; al cambiar de documento o recargar se pierde.

OJO con el score: el bloque ACEPTACIÓN del panel usa `politica.scoreMinimo ?? 85`,
pero `decidirAutoGuardado` solo aplica `SCORE_BAJO` si el molde **declara**
`politica.scoreMinimo`. Sin `meta.politica`, un score < 85 se muestra como razón
del informe pero **NO bloquea** el auto-guardado; el bloqueo real suele ser un
obligatorio en `requiere_revision`/`no_encontrado` (`OBLIGATORIO_FALTANTE`).

## Restricciones duras

- **Funciona sin red**: los datos (moldes, actas, historial) viven en el
  dispositivo (IndexedDB/localStorage) y ninguna etapa del ciclo necesita
  servidor. Esto es un requisito de funcionamiento, no una prohibición de añadir
  sincronización en el futuro — ver «Offline-first es el contrato» en la raíz.
- **Un papel, un molde** (dueño 2026-12-05): la biblioteca IndexedDB se clavea por
  el documento que describe (`almacen.ts:claveDocumentoDe`), no por el checksum ni
  por el nombre de archivo. Guardar dos veces el mismo papel **actualiza** la fila y
  absorbe las del mismo papel; `mismoPapel` es la única regla de identidad y la
  comparten el almacén, el barrido del catálogo (`absorberDuplicados`) y el router
  (`dedupPapel`). La excepción es deliberada y no se toca: una fila del operador
  (`meta.origen: "operador"`) jamás la absorbe el catálogo. Dos candidatos del mismo
  papel no son tolerancia, son lotería — medido: tres filas del mismo recibo y el
  peor ganando el acta.
- Los modelos ONNX no van en el repo ni se modifican; se configuran por URL
  (`NEXT_PUBLIC_DLA_*`) y sin URL el Nivel 1 sigue funcionando igual.
- Push a `main` solo con autorización del dueño (rama + PR por defecto).
