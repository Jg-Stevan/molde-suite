# `docs/historial/` — material cerrado

Regla de esta carpeta (decisión del dueño, 2026-11-29): **de un informe fechado solo
sobrevive lo que aún cambia una decisión.** La causa raíz va a `lessons/`, el número
medido se queda en una tabla, el riesgo aceptado sube a `AGENTS.md`. Lo demás se
condensa o se retira.

Nada de lo que hay aquí es instrucción vigente. Las instrucciones vigentes son
[`../../AGENTS.md`](../../AGENTS.md), [`../MOLDE-UNIVERSAL.md`](../MOLDE-UNIVERSAL.md)
y el log vivo [`CAMBIOS.md`](../CAMBIOS.md).

| Documento | Origen | Líneas | Por qué sigue aquí |
|---|---|---|---|
| [2026-11-21-envio-auditoria-y-6-fases.md](2026-11-21-envio-auditoria-y-6-fases.md) | `RESUMEN-IMPLEMENTACION.md` + `RESUMEN-CAMBIOS.md` (188 L) | 65 | Procedencia de `editDistancePonderada`, del anclaje de `.gitignore`, de `render_ms` y de la guarda F4; el falso positivo del YAML por leer `cat` en terminal |
| [2026-11-21-correcciones-post-verificacion.md](2026-11-21-correcciones-post-verificacion.md) | homónimo (109 L) | **116, íntegro** | Único registro de D1 multi-página (`fuenteUrls`), los cuatro motivos de `sugerirUmbral` y los desambiguadores O2 del E-14 |
| [2026-11-24-recortes-forenses.md](2026-11-24-recortes-forenses.md) | `ANALISIS-RECORTADO-2026-11-24.md` (198 L) + `ANALISIS-SIN-FIRMA-FACIL-2026-11-24.md` (113 L) | 94 | La **ley del recorte** medida (`dy(y)` y el cruce de la cota 0,3 en `y ≈ 0,595`) y el invariante anti-trampa de las 7 imágenes |
| [2026-11-26-reporte-pruebas.md](2026-11-26-reporte-pruebas.md) | `REPORTE-PRUEBAS.md` (164 L) | 78 | La decisión F0 (S es el modelo por defecto del gate: 16/19 con 0 FP) y la declaración explícita de que **no hubo celular real** |
| [2026-11-27-benchmark-v3/](2026-11-27-benchmark-v3/) | 6 informes de la ronda V3 (1 254 L) | congelados íntegros | Datos medidos que aún sostienen conclusiones de `../benchmark-v3/RESULTADOS.md`; solo se les repararon los punteros |

## Lo que se retiró sin condensar

`MOLDE-SPEC.md` y `TEMPLATES.md` (borrados el 2026-11-29 porque los moldes se rehacen
desde cero; la receta de calibración heredada quedó en
[`../../lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md`](../../lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md)),
`PLAN-AGENTE-EXTERNO.md` y `PLAN-BASES-DE-DATOS.md`.
