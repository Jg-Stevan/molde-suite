# Índice de documentación

Regla de la casa (2026-11-29): **la raíz solo tiene documentos de contrato**
([`../README.md`](../README.md), [`../AGENTS.md`](../AGENTS.md),
[`../ARCHITECTURE.md`](../ARCHITECTURE.md), [`../SECURITY.md`](../SECURITY.md)).
Todo lo demás vive aquí, y lo cerrado bajo [`historial/`](historial/README.md).

> **Retiro 2026-11-30 (moldes e imágenes, decisión del dueño):** salieron del
> repo los 36 `.molde.json` y plantillas, las 52 imágenes del banco (sintéticas
> y públicas), los 223 dumps de `scripts/resultados/`,
> `docs/investigacion/pp-doclayout/results-banco.jsonl` y
> `apps/molde-studio/scripts/prueba-nairobi.json` (JPEG base64 de un acta real).
> Los originales NO están en git: quedaron en `../retirado-moldes-e-imagenes-
> 2026-11-29/` (fuera del repo). Los informes fechados que citan esas rutas son
> registro histórico válido: las cifras quedaron transcritas ahí y los dumps se
> regeneran con los scripts de `scripts/entrega/`. El mismo día entraron a
> [`historial/`](historial/README.md) los 11 informes fechados que estaban sueltos
> entre `docs/` y `apps/tamiz/`: son registro de una fecha, no instrucción vigente.
> La historia se barrió en tres pases de `git filter-repo`: en
> `git rev-list --objects --all` no queda **ningún** blob del material retirado y la única
> imagen alcanzable de todo el historial es el ícono de la app. Medición y procedimiento:
> §6 y §7 de la entrada del 30 en [`CAMBIOS.md`](CAMBIOS.md).

Estados: **contrato** (norma vigente) · **vivo** (describe el estado actual o instruye
una tarea abierta) · **referencia** (medición o ficha que sigue citándose) ·
**cerrado** (registro de una fecha; no se reescribe) · **generado** (se regenera con un
script).

> **Este mapa es por carpeta; el estado fino es por archivo en
> [`NOTAS.md`](NOTAS.md)** (2026-12-05). El inventario de notas midió 103 archivos de
> nota con 102 declarados con riesgo de mala lectura y casi todos los riesgos salían
> de leer el estado de la carpeta y no el del archivo: `docs/MOLDE-UNIVERSAL.md` es
> contrato aunque viva entre «docs vigentes», y `lessons/TEMPLATE.md` es norma aunque
> viva entre lecciones cerradas. `node scripts/verificar-estado-notas.mjs` lo exige en
> CI: una nota nueva sin clase deja el gate rojo.

## Contrato y vivo

| Doc | Fecha | Qué es |
|---|---|---|
| [MOLDE-UNIVERSAL.md](MOLDE-UNIVERSAL.md) | — | **El esquema del molde** (versión: constante `MOLDE_UNIVERSAL_VERSION` del paquete) y sus validadores. Destino de toda referencia que antes apuntaba a `MOLDE-SPEC.md`. |
| [../AGENTS.md](../AGENTS.md) | — | Reglas de entrada del repo (incluida la doctrina de veredictos). |
| [OBJETIVO.md](OBJETIVO.md) | 2026-12-06 | **Misión y arquitectura en prosa** (texto del dueño, verificado contra el código en la fase E). El flujo técnico del contrato vive en [../ARCHITECTURE.md](../ARCHITECTURE.md). |
| [NOTAS.md](NOTAS.md) | 2026-12-05 | **Índice de vigencia archivo por archivo** (121 notas, 9 clases). Lo verifica CI; una nota nueva sin clase rompe el build. |
| [adr/0001-reglas-layout-aditivas.md](adr/0001-reglas-layout-aditivas.md) | 2026-11-22 | El orden de las reglas de layout es semántico: no se reordena. |
| [adr/0002-fase7-alineacion-visual.md](adr/0002-fase7-alineacion-visual.md) | 2026-11-25 | Sin ORB/SIFT sin corpus: la Fase 7 queda cerrada por decisión. |
| [adr/0003-clasificador-titulos-tarjeta.md](adr/0003-clasificador-titulos-tarjeta.md) | 2026-11-26 | El clasificador de títulos NO se implementa (molde-enrutado). Era `ADR-001` en la raíz de docs/: renombrado a `adr/0003` para numeración única (2026-12-06). |
| [DECISION-rapidocr-fallback.md](DECISION-rapidocr-fallback.md) | 2026-11-25 | RapidOCR queda como fallback sin promoción. |
| [adr/0004-modelo-layout-y-decodificacion-onnx.md](adr/0004-modelo-layout-y-decodificacion-onnx.md) | 2026-12-05 | Gate: modelo por parámetro + `modeloPreferido` declarativo; decodificación ONNX exige el modelo real (F3-002/F3-005). |
| [CAMBIOS.md](CAMBIOS.md) | 2026-11-21 → 2026-12-05 | **Log de entregas** (log-append, la más nueva arriba). ⚠️ DOS series de numeración (tabla principal y serie `stoic-lake-swan`) con 18 filas compartiendo número: se cita «fila #NN de la tabla principal» o «Ronda #NN», nunca `#40` a secas. |
| [PLAN-DESARROLLO.md](PLAN-DESARROLLO.md) | 2026-11-21 | Fases del motor: 1-2, 3-6, 8-9 implementadas; 7 cerrada por ADR-0002. |
| [PROBAR-EN-EL-CEL.md](PROBAR-EN-EL-CEL.md) | — | Guía de prueba en celular real (celular del dueño = pendiente). |
| [auditoria/2026-12-02-informe-tamiz-a56.md](auditoria/2026-12-02-informe-tamiz-a56.md) | 2026-12-02 | **Diagnóstico abierto** (solo reportar): 11 errores y sus causas en Tamiz con la cámara en vivo del A56 — quad identidad, anclas «Firma» perdidas, firma vacía que no llega a ámbar. |
| [auditoria/2026-12-05-ancla-local-a56.md](auditoria/2026-12-05-ancla-local-a56.md) | 2026-12-05 | Mediciones de la Fase 2 en el A56 (tres corridas + overlay + censo de la biblioteca del cel): **nueve filas, tres del mismo recibo y cero anclas con `rect`** — el origen del doble molde que cerró #55. |
| [auditoria/2026-12-06-revision-codigo.md](auditoria/2026-12-06-revision-codigo.md) | 2026-12-06 | Auditoría archivo por archivo (P0/P1/D1-D9 ejecutados: CAMBIOS #72). |
| [auditoria/2026-12-06-inventario-documentacion.md](auditoria/2026-12-06-inventario-documentacion.md) | 2026-12-06 | Inventario de docs y comentarios con densidades medidas y recomendaciones D1-D8. |
| [auditoria/2026-12-06-plan-reduccion.md](auditoria/2026-12-06-plan-reduccion.md) | 2026-12-06 | Plan de reducción con decisiones del dueño (clase `vigente`) y tabla de vigencia D8. |
| [auditoria/2026-12-06-plan-correcciones.md](auditoria/2026-12-06-plan-correcciones.md) | 2026-12-06 | Plan de correcciones de la revisión externa (clase `vigente`): fases A-D, vetos de la fila #72 respetados. |
| [auditoria/2026-12-11-precision-moldes-corridas.md](auditoria/2026-12-11-precision-moldes-corridas.md) | 2026-12-12 | Campaña de precisión (solo lectura): 12 corridas importadas (6 A56 + 6 A13) + 16 repeticiones de control + arnés doble `--lado` + sidecars/puntaje + actas de la fiber del A56; **falso ok en firmas vacías confirmado** (ratio tinta 0.000–0.056 con el mismo tipo de papel, discriminatorio real: `forma_sin_caja`), **2 de las 12 corridas se auto-enviarían con el auto-guardado encendido** (§8-R2), umbral de score inatingible porque Studio no autorra `meta.politica` (M10/M11), **`motor` y `rotation` del acta son literales del código y no telemetría** (M12) con el quad cuantizado a 1/1200 (M13), divergencia app-vs-arnés sistemática y **veredicto distinto entre dispositivos por píxeles distintos** (rasterizador 2D del navegador, §6-F4c; el bloque de `deskew` excluido por A/B). Cerrada sin la pierna A13 por decisión del dueño (§12.10), que deja **una tarea suya pendiente**: restaurar el `screen_off_timeout` de ese equipo a 2147483647. Latencia rectificada con el reloj del arnés: el acta cubre 17–39 % del ciclo (§9-O6). Sin valores de documento (regla 6). |
| [PLANTILLA-PROGRESO-SESION.md](PLANTILLA-PROGRESO-SESION.md) | — | Plantilla del protocolo «Continuidad de sesión» (AGENTS.md raíz); la copia viva en la raíz NO se versiona. |
| [PROMPT-MOLDE-CHAT.md](PROMPT-MOLDE-CHAT.md) | — | Cómo pedir un molde a un chat de IA con el contrato actual. |
| [benchmark-v3/RESULTADOS.md](benchmark-v3/RESULTADOS.md) | 2026-11-27 | Resultados consolidados del benchmark V3 (latencia, calidad, tinta, fidelidad). |
| [benchmark-v3/MOTORES.md](benchmark-v3/MOTORES.md) | 2026-11-27 | Fichas de motores y compatibilidad `onnxruntime-web` 1.31.1; veredicto Chandra. |
| [benchmark-v3/GOBERNANZA-DATASET.md](benchmark-v3/GOBERNANZA-DATASET.md) | 2026-11-27 | Reglas del dataset (V6: nada de documentos reales versionados). |
| [benchmark-v3/LEEME-RESULTADOS.md](benchmark-v3/LEEME-RESULTADOS.md) | 2026-11-27 | Cómo leer/regenerar las 72 salidas medidas (24 del acta E-14 real retiradas 2026-11-29). Desde el 2026-11-30 `salidas/` es LOCAL y regenerable: está en `.gitignore`, lo versionado es el código del arnés. |

## Referencia

| Doc | Fecha | Qué es |
|---|---|---|
| [INFORME-PERFIL-A13.md](INFORME-PERFIL-A13.md) | 2026-11-25 | Perfilado de memoria y tiempos en un Galaxy A13 real — de las pocas mediciones en hardware del dueño. |
| [DLA-INTEGRACION.md](DLA-INTEGRACION.md) | 2026-11-22 | Blueprint de integración de PP-DocLayout (implementado). |
| [investigacion/LEEME.md](investigacion/LEEME.md) | 2026-12-06 | Condensado D7 de los 3 dossier de prosa (PP-DocLayout en navegador + spike F0); los JSON de `pp-doclayout/` quedan intactos (evidencia no regenerable). Texto completo en el git. |

## Cerrado (registro de una fecha)

Desde el 2026-12-05 esta carpeta tiene **dos** documentos versionados, no 24. El inventario de notas
midió que 22 de los 24 eran evidencia leída como instrucción, así que salieron del índice de git
(siguen en la historia). El resto está aquí: [`historial/README.md`](historial/README.md), que además
lleva la receta de recuperación (`git show 8ef337a:docs/historial/<archivo>`).

| Doc | Fecha | De dónde sale |
|---|---|---|
| [historial/README.md](historial/README.md) | — | Índice del archivo: qué se condensó, qué se retiró y cómo recuperar lo que ya no está en el índice. |
| [historial/2026-12-06-cambios-rotados.md](historial/2026-12-06-cambios-rotados.md) | 2026-12-06 | Rotación D9 del log: filas de índice y secciones ≤2026-11-30 de `CAMBIOS.md`, íntegras y con los mismos números. |
| [historial/2026-12-05-recreacion-repo-purga-v6.md](historial/2026-12-05-recreacion-repo-purga-v6.md) | 2026-12-05 | Por qué `main` tiene la historia reescrita y qué quedó declarado pendiente. Se mantiene a propósito: sin este documento, el agente de mañana vuelve a purgar lo que ya no está. |

Retirados del índice (recuperables en `8ef337a`, **no** son enlaces vivos): los 6 informes de
`historial/2026-11-27-benchmark-v3/`, los 3 `reporte-agente-{a,b,c}`, los planes y diagnósticos de
`2026-11-21` a `2026-11-26` (`envio-auditoria-y-6-fases`, `correcciones-post-verificacion`,
`recortes-forenses`, `reporte-pruebas`, `plan-reconciliacion`, `informe-migracion`,
`reporte-diag-auto-captura-a56`, `handoff-perf-ocr`, `plan-eliminacion-modo-generico`,
`tarea-agente`, `plan-agente-layout`, `plan-creador-editor-moldes`,
`cambios-acumulados-digielect14.txt`) y la auditoría externa completa (`AUDITORIA/`, 27 archivos,
46 de sus 77 hallazgos ya aplicados en la fila #57).

Salieron también del índice, por ser **salida de script** y no documento: `.agent/repo-map.md`,
`.agent/inventario.md` y `docs/INVENTARIO-EXPORTS.md` (285 KB). Se regeneran con `bun run agent:map`
y `bun scripts/analyze-exports.ts`; la regla de la casa es regenerar antes de citar, no versionar.

## Retirados (no «archivados»: borrados de la raíz)

`MOLDE-SPEC.md` y `TEMPLATES.md` (2026-11-29, porque los moldes se rehacen desde cero),
`PLAN-AGENTE-EXTERNO.md`, `PLAN-BASES-DE-DATOS.md`, `ANALISIS-RECORTADO-2026-11-24.md`,
`ANALISIS-SIN-FIRMA-FACIL-2026-11-24.md`, `REPORTE-PRUEBAS.md`, `RESUMEN-CAMBIOS.md`,
`RESUMEN-IMPLEMENTACION.md`. Todo lo recuperable de estos está en `historial/`; los
originales siguen en el git anterior al cambio de orden.
