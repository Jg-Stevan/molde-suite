# Auditoría molde-suite 2026-12-06 — entregables

Revisión completa del código de https://github.com/Jg-Stevan/molde-suite (main @ b35421b):
¿se puede reducir más código?, ¿qué lógica conviene mejorar?, inventario de documentación y
comentarios, y adaptación del repo para agentes. Todo en español. **Alcance elegido: análisis +
plan** (no se aplicó ningún refactor; tú decides qué se ejecuta).

## Qué hay aquí (estructura espejo del repo)

| Archivo | Qué es |
|---|---|
| [docs/auditoria/2026-12-06-revision-codigo.md](docs/auditoria/2026-12-06-revision-codigo.md) | **Análisis archivo por archivo** de los 4 módulos grandes + scripts/packages/services, con file:line. Incluye las 17 mejoras de lógica priorizadas y los 12 riesgos para agentes |
| [docs/auditoria/2026-12-06-inventario-documentacion.md](docs/auditoria/2026-12-06-inventario-documentacion.md) | **Inventario de la documentación (72 docs) y de los comentarios** por módulo (densidad medida, dónde sobra narrativa, dónde falta intención, citas desfasadas) + 8 recomendaciones D1-D8 |
| [docs/auditoria/2026-12-06-plan-reduccion.md](docs/auditoria/2026-12-06-plan-reduccion.md) | **Plan de reducción en 3 fases con cifras calculadas**: P0 (muerto verificado, ~1.805 L), P1 (refactor con gate verde, ~637 L), P2 (decisiones del dueño, ~3.419 L) + anti-plan (lo que NO tocar por doctrina) + mejoras de entorno para agentes (gates de CI faltantes, parches al AGENTS.md raíz, protocolo de continuidad de sesión) |
| [packages/layout-core/AGENTS.md](packages/layout-core/AGENTS.md) | **AGENTS.md fractal NUEVO** (el hueco que el propio repo declara): pureza del evaluador, dos semánticas de geom, NMS, orden de clases |
| [packages/dla-onnx/AGENTS.md](packages/dla-onnx/AGENTS.md) | **AGENTS.md fractal NUEVO**: worker sin dependencias, modelos stock, SHA-256 antes de cachear, fallback WebGPU→WASM |
| [PROGRESS.md](PROGRESS.md) | Registro de continuidad de la auditoría (cómo se trabajó y cómo se reanudaría tras un reinicio de sesión) |

## Cómo integrarlo en tu repo

1. Copia `docs/auditoria/*.md` a tu `docs/auditoria/` y los dos `AGENTS.md` a sus packages.
2. **Importante:** tu guard `scripts/verificar-estado-notas.mjs` exige que toda nota nueva tenga
   fila en `docs/NOTAS.md` — añade las 3 auditorías con clase `referencia` y los 2 AGENTS.md con
   clase `contrato`, o el build quedará rojo.
3. El plan de reducción trae el orden de ejecución sugerido y los comandos de verificación por
   fase. Nada se aplica solo: cada fase es un PR con su fila en `docs/CAMBIOS.md`.

## Cifras de la auditoría (calculadas con script, no estimadas)

- 469 archivos de código · 108.002 líneas (18.281 en tests) · 72 docs · 12.771 líneas de prosa.
- Duplicación medida con la herramienta AST propia del repo (`inventario.ts`): 19 grupos exactos,
  25 estructurales — de los cuales la mayoría son **doctrinales a propósito**.
- Reducción segura (P0+P1): **~2.442 líneas (2,7% de producción)**. Condicionada (P2): ~3.419 más.
- La gran deduplicación ya se hizo en el repo (12.656 líneas fuera en 2026-11-30 / purga v6);
  este plan solo propone lo medido y respeta las fronteras "no reabrir".
