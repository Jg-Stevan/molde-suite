# Envío del 2026-11-21 — Fases 1-2 (auditoría) y plan de 6 fases

**Histórico.** Fusión de `RESUMEN-IMPLEMENTACION.md` y `RESUMEN-CAMBIOS.md`, los dos
informes de envío de ese día. Lo que sigue vivo de esto está en `lessons/`, en el
código y en `docs/MOLDE-UNIVERSAL.md`; aquí queda la procedencia de cuatro
decisiones que aún alteran veredictos.

## Dos envíos, una base

| Envío | Base → cabeza | Qué traía |
|---|---|---|
| Fases 1-2 de la auditoría | `e6efe38` → 9 archivos (3 nuevos) + 8 docs de conocimiento | F1 matcher, F2 `/api/upload`, F3 telemetría, F4 calibración, N1-N4 flujo «Probar Plantilla» |
| Plan de 6 fases | `main @ a95debc` → `b608324` (5 commits) | limpieza v1 (42 MB traineddata, 39 deps sin uso, ciclo `repo`↔`repo-idb`), API, fases 2-5, Tamiz EJECUTABLE (D8) |

## Causas raíz que siguen explicando comportamiento

1. **`.gitignore` sin anclar borró una ruta de la API.** El patrón suelto `upload/`
   matcheaba `src/app/api/upload/`: el commit `8dec868` **anunció** la ruta en su
   mensaje y `git add` la ignoró en silencio. Se corrigió anclando a raíz
   (`/upload/`, `/db/`, `/download/`, `/skills/`, `/public/actas/`). Misma clase de
   defecto que después se documentó como `lessons/recibo_pago/2026-11-27-gitignore-no-desrastrea.md`.
2. **Levenshtein ponderado (F1).** Costo nuevo: sustituir dígito→dígito distinto
   **3**, insertar/borrar un dígito **2** (si no, insert+delete eludía la
   penalización), letras 1. Con distancia plana, `FIRMA JURADO 4` vs `FIRMA JURADO 2`
   daba `1` → score **0,765 > 0,72 → ACEPTADO** (el falso positivo de El Cairo);
   ponderada da `3` → **0,651 < 0,72 → RECHAZADO**. Etiqueta correcta 0,999 y error
   de letra («FIRNA») 0,927: la tolerancia alfabética no se tocó. `editDistance`
   original sigue exportada para los scripts de calibración.
3. **F3:** `evaluarDocumentoUniversal(..., renderMs?)` → `tiempos.render_ms` dejó de
   ser un 0 fijo (medido en vivo: 24 ms corrida, 7 ms re-ejecución).
4. **F4 (primera versión de la guarda):** `sugerirUmbral()` exigió
   `max(sin tinta) < 0,5 × min(con tinta)`. **Sobreafirmaba** el resumen original:
   con `sinTinta` vacía la guarda no disparaba y se sugería 0,0097 para el caso
   `[0.0139, 0.079, 0.138]`. Lo cerró la ronda post-verificación con el motivo
   `sin_celdas_vacias` → ver [2026-11-21-correcciones-post-verificacion.md](2026-11-21-correcciones-post-verificacion.md).

## Falso positivo de la auditoría (lección de método)

La auditoría reportaba que el workflow de Pages decía `branches: ain]`. **No existía
en bytes**: el archivo siempre tuvo `branches: [main]`. Verificado con `od -c` y un
parser YAML — la secuencia `[m` de escape ANSI se oculta al imprimir el archivo en
terminal. Ningún hallazgo de contenido se cierra leyendo un `cat` en la terminal.

## Evidencia E2E en vivo de ese envío (Chrome headless, dev :3101, SQLite)

Lecturas del acta E-14 de referencia: divipol_consulado **88** (conf 0,93), país
**515** (0,86), zona **05** (0,89), puesto **83** (0,84), lugar «MIERCOLES NAIROBI -
CONSULADO» (0,91); mesa 001 (0,96) → `requiere_revision` por patrón (calibración del
molde, no del motor); manuscritos HTR siempre a revisión humana (conf 0-0,33, jamás
inventados). `firma_jurado_4` cayó a `referencia` y midió 0,74 % < umbral →
`no_encontrado`: el falso positivo ya no se producía.

## Lo que ese envío NO traía (límites declarados entonces)

- Corpus **visual** de la auditoría (plantilla Nairobi + 2 actas El Cairo): las
  imágenes no estaban; lo entregado era corpus **lógico** (44 checks).
- Tamiz camino A: detector sin perspectivas completas, OCR de bandas sin calibrar,
  puente sin hub real, Divipol de demostración (3 consulados).
- `knip` con más memoria y renombrado `e14`→neutro en Tamiz.

## El sistema de conocimiento nació en ese envío

Antes de este día el repo no tenía dónde ancorar una causa raíz. Se crearon
`AGENTS.md` (reglas de entrada), `lessons/INDEX.md` (patrones P1-P4) con
`lessons/TEMPLATE.md`, las dos primeras lecciones reales de la auditoría
(`lessons/acta_e14/2026-11-21-cairo-fp-jurado4.md`,
`lessons/acta_e14/2026-11-21-frankfurt-colision-anclas.md`) y `docs/PLAN-DESARROLLO.md`.
El manual maestro del molde era entonces `MOLDE-SPEC.md`; hoy es
[`../MOLDE-UNIVERSAL.md`](../MOLDE-UNIVERSAL.md) (aquel se retiró el 2026-11-29 y su
receta vive en `lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md`).

## Cómo se aplicó

Opción A (bundle con solo los commits nuevos) / Opción B (`git am cambios.patch`
sobre `a95debc`) / Opción C (árbol completo del zip). Tras actualizar:
`bun install && bun run db:push && bun run dev`.
