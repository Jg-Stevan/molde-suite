# `docs/historial/` — material cerrado

Regla de esta carpeta (decisión del dueño, 2026-11-29): **de un informe fechado solo
sobrevive lo que aún cambia una decisión.** La causa raíz va a `lessons/`, el número
medido se queda en una tabla, el riesgo aceptado sube a `AGENTS.md`. Lo demás se
condensa o se retira.

Nada de lo que hay aquí es instrucción vigente. Las instrucciones vigentes son
[`../../AGENTS.md`](../../AGENTS.md), [`../MOLDE-UNIVERSAL.md`](../MOLDE-UNIVERSAL.md)
y el log vivo [`CAMBIOS.md`](../CAMBIOS.md).
> ## Qué quedó fuera del índice (2026-12-05) y cómo recuperarlo
> 
> 22 de los 24 documentos de esta tabla salen del **índice** de git (`git rm --cached`), no de la 
> historia: siguen en los commits anteriores a `8ef337a`. El motivo es el del inventario de notas: 
> un agente que abre `docs/historial/` no puede saber sin leerlos si son instrucción o evidencia, y 
> 22 de 24 no eran instrucción. Lo que se queda es lo que aún cambia una decisión: este `README.md` 
> y `2026-12-05-recreacion-repo-purga-v6.md` (explica por qué `main` tiene la historia reescrita; sin 
> eso, el agente de mañana vuelve a purgar lo que ya no está).
> 
> ```bash
> git show 8ef337a:docs/historial/2026-11-24-informe-migracion.md   # cualquier informe retirado
> git log --all --oneline -- docs/historial/                        # qué versión quiero
> ```
> 
> Las citas que aún nombran esas rutas (`lessons/`, `docs/PLAN-DESARROLLO.md`, `ARCHITECTURE.md`) 
> quedan anotadas con el `git show`. **Si algún día se purga historia, estas citas pasan a ser 
> irrecuperables**: esa es la razón de barrer solo el runtime y no los documentos.


| Documento | Origen | Líneas | Por qué sigue aquí |
|---|---|---|---|
| [2026-11-21-envio-auditoria-y-6-fases.md](2026-11-21-envio-auditoria-y-6-fases.md) | `RESUMEN-IMPLEMENTACION.md` + `RESUMEN-CAMBIOS.md` (188 L) | 65 | Procedencia de `editDistancePonderada`, del anclaje de `.gitignore`, de `render_ms` y de la guarda F4; el falso positivo del YAML por leer `cat` en terminal |
| [2026-11-21-correcciones-post-verificacion.md](2026-11-21-correcciones-post-verificacion.md) | homónimo (109 L) | **116, íntegro** | Único registro de D1 multi-página (`fuenteUrls`), los cuatro motivos de `sugerirUmbral` y los desambiguadores O2 del E-14 |
| [2026-11-24-recortes-forenses.md](2026-11-24-recortes-forenses.md) | `ANALISIS-RECORTADO-2026-11-24.md` (198 L) + `ANALISIS-SIN-FIRMA-FACIL-2026-11-24.md` (113 L) | 94 | La **ley del recorte** medida (`dy(y)` y el cruce de la cota 0,3 en `y ≈ 0,595`) y el invariante anti-trampa de las 7 imágenes |
| [2026-11-26-reporte-pruebas.md](2026-11-26-reporte-pruebas.md) | `REPORTE-PRUEBAS.md` (164 L) | 78 | La decisión F0 (S es el modelo por defecto del gate: 16/19 con 0 FP) y la declaración explícita de que **no hubo celular real** |
| [2026-11-27-benchmark-v3/](2026-11-27-benchmark-v3/) | 6 informes de la ronda V3 (1 254 L) | congelados íntegros | Datos medidos que aún sostienen conclusiones de `../benchmark-v3/RESULTADOS.md`; solo se les repararon los punteros |

## Llegados el 2026-11-30 (movidos, no condensados)

Son informes de una fecha concreta que estaban sueltos en `docs/` o en
`apps/tamiz/`. Se movieron con `git mv` y **se conservan íntegros**: condensarlos
borraría la única evidencia fechada de varios veredictos. Vienen en orden
cronológico inverso.

| Documento | Venía de | Líneas | Por qué sigue aquí |
|---|---|---|---|
| [2026-11-27-reporte-agente-a.md](2026-11-27-reporte-agente-a.md) | `docs/REPORTE-AGENTE-A.md` | 126 | Cierre del Agente A (infra, motor, dependencias) |
| [2026-11-27-reporte-agente-b.md](2026-11-27-reporte-agente-b.md) | `docs/REPORTE-AGENTE-B.md` | 85 | Cierre del Agente B: la regla de oro del auto-guardado, medida |
| [2026-11-27-reporte-agente-c.md](2026-11-27-reporte-agente-c.md) | `docs/REPORTE-AGENTE-C.md` | 275 | Cierre del Agente C y la lección P13 |
| [2026-11-27-cambios-acumulados-digielect14.txt](2026-11-27-cambios-acumulados-digielect14.txt) | `apps/tamiz/CAMBIOS.txt` | 209 | Bitácora cruda del operador en DIGIELECT-14 |
| [2026-11-27-plan-eliminacion-modo-generico.md](2026-11-27-plan-eliminacion-modo-generico.md) | `apps/tamiz/PLAN-ELIMINACION-MODO-GENERICO.md` | 125 | Plan ejecutado de jubilación del modo genérico |
| [2026-11-26-handoff-perf-ocr.md](2026-11-26-handoff-perf-ocr.md) | `docs/HANDOFF-PERF-OCR.md` | 80 | Handoff del auto-envío (superado por el motor único del 29) |
| [2026-11-24-reporte-diag-auto-captura-a56.md](2026-11-24-reporte-diag-auto-captura-a56.md) | `apps/tamiz/REPORTE-DIAG-AUTO-CAPTURA-A56.md` | 600 | Única medición fechada de auto-captura en el A56 del dueño |
| [2026-11-24-plan-reconciliacion.md](2026-11-24-plan-reconciliacion.md) | `docs/PLAN-RECONCILIACION.md` | 73 | Fase 1 de la reconciliación (ejecutada) |
| [2026-11-24-informe-migracion.md](2026-11-24-informe-migracion.md) | `docs/INFORME-MIGRACION.md` | 129 | Evidencia de la migración de `scanner-core` (`ARCHITECTURE.md` §5) |
| [2026-11-22-plan-agente-layout.md](2026-11-22-plan-agente-layout.md) | `docs/PLAN-AGENTE-LAYOUT.md` | 458 | El pliego F0-F6 del layout: las fases 1-6 y 8-9 se midieron contra él |
| [2026-11-22-tarea-agente.md](2026-11-22-tarea-agente.md) | `docs/TAREA-AGENTE.md` | 227 | Ronda de layout cerrada; de aquí salió el ADR-0001 |
| [2026-11-19-plan-creador-editor-moldes.md](2026-11-19-plan-creador-editor-moldes.md) | `apps/molde-studio/public/plan-creador-editor-moldes.md` | 157 | Plan del creador/editor de plantillas (Fases 1-3 construidas). Salió de `public/` el 2026-11-30: se servía como archivo descargable aunque describía el motor ya retirado |

## Lo que se retiró sin condensar

`MOLDE-SPEC.md` y `TEMPLATES.md` (borrados el 2026-11-29 porque los moldes se rehacen
desde cero; la receta de calibración heredada quedó en
[`../../lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md`](../../lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md)),
`PLAN-AGENTE-EXTERNO.md` y `PLAN-BASES-DE-DATOS.md`.
