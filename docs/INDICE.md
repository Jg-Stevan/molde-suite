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

## Contrato y vivo

| Doc | Fecha | Qué es |
|---|---|---|
| [MOLDE-UNIVERSAL.md](MOLDE-UNIVERSAL.md) | — | **El esquema del molde** (versión: constante `MOLDE_UNIVERSAL_VERSION` del paquete) y sus validadores. Destino de toda referencia que antes apuntaba a `MOLDE-SPEC.md`. |
| [../AGENTS.md](../AGENTS.md) | — | Reglas de entrada del repo (incluida la doctrina de veredictos). |
| [adr/0001-reglas-layout-aditivas.md](adr/0001-reglas-layout-aditivas.md) | 2026-11-22 | El orden de las reglas de layout es semántico: no se reordena. |
| [adr/0002-fase7-alineacion-visual.md](adr/0002-fase7-alineacion-visual.md) | 2026-11-25 | Sin ORB/SIFT sin corpus: la Fase 7 queda cerrada por decisión. |
| [ADR-001-clasificador-titulos-tarjeta.md](ADR-001-clasificador-titulos-tarjeta.md) | 2026-11-26 | El clasificador de títulos NO se implementa (molde-enrutado). ⚠️ Choque de numeración con `adr/0001`: si se quiere numeración única, renombrar a `adr/0003-…`. |
| [DECISION-rapidocr-fallback.md](DECISION-rapidocr-fallback.md) | 2026-11-25 | RapidOCR queda como fallback sin promoción. |
| [adr/0003-estado-duplicada.md](adr/0003-estado-duplicada.md) | 2026-12-05 | `DUPLICADA` del ActaStatus: reservado, sin productor hoy (F2-006). |
| [adr/0004-modelo-layout-y-decodificacion-onnx.md](adr/0004-modelo-layout-y-decodificacion-onnx.md) | 2026-12-05 | Gate: modelo por parámetro + `modeloPreferido` declarativo; decodificación ONNX exige el modelo real (F3-002/F3-005). |
| [CAMBIOS.md](CAMBIOS.md) | 2026-11-21 → 29 | **Log de entregas** (log-append, la más nueva arriba). |
| [PLAN-DESARROLLO.md](PLAN-DESARROLLO.md) | 2026-11-21 | Fases del motor: 1-2, 3-6, 8-9 implementadas; 7 cerrada por ADR-0002. |
| [PROBAR-EN-EL-CEL.md](PROBAR-EN-EL-CEL.md) | — | Guía de prueba en celular real (celular del dueño = pendiente). |
| [auditoria/2026-12-02-informe-tamiz-a56.md](auditoria/2026-12-02-informe-tamiz-a56.md) | 2026-12-02 | **Diagnóstico abierto** (solo reportar): 11 errores y sus causas en Tamiz con la cámara en vivo del A56 — quad identidad, anclas «Firma» perdidas, firma vacía que no llega a ámbar. |
| [auditoria/2026-12-05-ancla-local-a56.md](auditoria/2026-12-05-ancla-local-a56.md) | 2026-12-05 | Mediciones de la Fase 2 en el A56 (tres corridas + overlay + censo de la biblioteca del cel): **nueve filas, tres del mismo recibo y cero anclas con `rect`** — el origen del doble molde que cerró #55. |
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
| [investigacion/2026-11-22-pp-doclayout-en-navegador.md](investigacion/2026-11-22-pp-doclayout-en-navegador.md) | 2026-11-22 | Viabilidad del detector en navegador. |
| [investigacion/2026-11-22-spike-s-estructura.md](investigacion/2026-11-22-spike-s-estructura.md) | 2026-11-22 | Spike del que salió la decisión F0 (S 16/19, 0 FP). |
| [investigacion/pp-doclayout/](investigacion/pp-doclayout/) | — | Notas y materiales del detector. |
| [INVENTARIO-EXPORTS.md](INVENTARIO-EXPORTS.md) | **generado** | Export por archivo. Se regenera con `bun scripts/analyze-exports.ts`; nunca se edita a mano. |

## Cerrado (registro de una fecha)

| Doc | Fecha | De dónde sale |
|---|---|---|
| [historial/README.md](historial/README.md) | — | Índice del historial condensado y qué se retiró. |
| [historial/2026-11-21-envio-auditoria-y-6-fases.md](historial/2026-11-21-envio-auditoria-y-6-fases.md) | 2026-11-21 | Fusión de `RESUMEN-IMPLEMENTACION.md` + `RESUMEN-CAMBIOS.md`. |
| [historial/2026-11-21-correcciones-post-verificacion.md](historial/2026-11-21-correcciones-post-verificacion.md) | 2026-11-21 | Íntegro (D1 multi-página, cuatro motivos de `sugerirUmbral`, O2). |
| [historial/2026-11-24-recortes-forenses.md](historial/2026-11-24-recortes-forenses.md) | 2026-11-24 | Fusión de los dos `ANALISIS-*` (ley del recorte + invariante anti-trampa). |
| [historial/2026-11-26-reporte-pruebas.md](historial/2026-11-26-reporte-pruebas.md) | 2026-11-22/26 | Decisión F0 + checklist §7 en navegador + declaración de «sin celular real». |
| [historial/2026-11-27-benchmark-v3/](historial/2026-11-27-benchmark-v3/) | 2026-11-27 | Los 6 informes de la ronda V3, congelados íntegros. |
| [auditoria/03-informe-final.md](auditoria/03-informe-final.md) | 2026-11-20 | La auditoría que originó las Fases 1-2. |
| [historial/2026-11-27-reporte-agente-a.md](historial/2026-11-27-reporte-agente-a.md) · [b](historial/2026-11-27-reporte-agente-b.md) · [c](historial/2026-11-27-reporte-agente-c.md) | 2026-11-26/27 | Cierres de los tres agentes de la ronda de cierre. |
| [historial/2026-11-27-plan-eliminacion-modo-generico.md](historial/2026-11-27-plan-eliminacion-modo-generico.md) | 2026-11-27 | Plan de Tamiz para jubilar el modo genérico (venía de `apps/tamiz/`). |
| [historial/2026-11-27-cambios-acumulados-digielect14.txt](historial/2026-11-27-cambios-acumulados-digielect14.txt) | 2026-11-21→27 | Bitácora cruda de Tamiz (venía de `apps/tamiz/CAMBIOS.txt`). |
| [historial/2026-11-26-handoff-perf-ocr.md](historial/2026-11-26-handoff-perf-ocr.md) | 2026-11-26 | Handoff de rendimiento del auto-envío (superado por el motor único del 29). |
| [historial/2026-11-24-reporte-diag-auto-captura-a56.md](historial/2026-11-24-reporte-diag-auto-captura-a56.md) | 2026-11-24 | Diagnóstico de auto-captura en el A56 (venía de `apps/tamiz/`). |
| [historial/2026-11-24-informe-migracion.md](historial/2026-11-24-informe-migracion.md) | 2026-11-24 | Informe de la migración de `scanner-core`. |
| [historial/2026-11-24-plan-reconciliacion.md](historial/2026-11-24-plan-reconciliacion.md) | 2026-11-24 | Fase 1 de la reconciliación (ejecutada). |
| [historial/2026-11-22-tarea-agente.md](historial/2026-11-22-tarea-agente.md) | 2026-11-22 | Pliego de la ronda de layout (cerrada; sobrevive el ADR-0001). |
| [historial/2026-11-22-plan-agente-layout.md](historial/2026-11-22-plan-agente-layout.md) | 2026-11-22 | Plan de layout ejecutado. |

## Retirados (no «archivados»: borrados de la raíz)

`MOLDE-SPEC.md` y `TEMPLATES.md` (2026-11-29, porque los moldes se rehacen desde cero —
la receta heredada está en
[`../lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md`](../lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md)),
`PLAN-AGENTE-EXTERNO.md`, `PLAN-BASES-DE-DATOS.md`, `ANALISIS-RECORTADO-2026-11-24.md`,
`ANALISIS-SIN-FIRMA-FACIL-2026-11-24.md`, `REPORTE-PRUEBAS.md`, `RESUMEN-CAMBIOS.md`,
`RESUMEN-IMPLEMENTACION.md`. Todo lo recuperable de estos está en `historial/`; los
originales siguen en el git anterior al cambio de orden.
