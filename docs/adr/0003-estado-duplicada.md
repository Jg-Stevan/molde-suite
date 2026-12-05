# ADR 0003 — El estado `DUPLICADA` del `ActaStatus`

**Fecha:** 2026-12-05 · **Origen:** auditoría F2-006 (Bajo) · **Estado:** aceptado

## Contexto

`ActaStatus` (packages/scanner-core/dominio/types.ts) declara 6 estados.
`DUPLICADA` no tiene NINGÚN productor en todo el repo (`grep` exhaustivo de la
auditoría): ninguna ruta de código asigna ese status. El comentario de
`jornada.ts` (desenlaceSinOriginal) lo describe como «concepto del runner
MASIVA» — la duplicación real se detecta por hash (core/hash.ts ya lo hace)
pero NUNCA llega a materializarse como status de acta.

## Decisión

**Reservado, no retirado.** El estado queda en el contrato porque:

1. El motor MASIVA es la vía natural de duplicados (mismo documento importado
   dos veces) y el tipo ya documenta la intención.
2. Retirarlo del contrato es un cambio de tipo que toca fixtures golden y
   consumidores por un valor que nadie lee — costo sin beneficio hoy.
3. La guarda honesta ya existe: `desenlaceSinOriginal()` lo trata por
   simetría con `ENVIADA`, de modo que si algún día un productor lo emite, el
   slot en-revisión no arrastra su foto original (misma política de limpieza).

## Consecuencias

- Documentación sincronizada (README/ARCHITECTURE/AGENTS) nombra los 6
  estados y marca `DUPLICADA` como **sin productor hoy** (F1-009 + F2-006).
- Si se implementa el runner MASIVA con dedup, el productor nuevo debe testear
  el desenlace (foto liberada, fila de historial con su estado).
- Este ADR cierra F2-006: la decisión explícita sustituye al valor muerto
  silencioso.
