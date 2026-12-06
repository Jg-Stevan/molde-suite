# AGENTS.md — packages/layout-core

> Visión de producto y **criterio de verificación autónoma** en el `AGENTS.md` de la raíz.
> Este paquete NO decide veredictos: evalúa reglas estructurales de layout declaradas en el
> molde y devuelve señales. Las señales informan; el motor (scanner-core) decide.

## Papel del paquete

`@molde-suite/layout-core` es el **evaluador de reglas de layout estructural** compartido por
Studio (autoría/preview) y Tamiz (gate en campo). Port tipado y generalizado del prototipo
`docs/investigacion/pp-doclayout/estructura-e14.js` — el prototipo es **evidencia, no código de
producción**: prohibido hardcodear E-14 o cualquier documento concreto aquí.

- Sin DOM, sin React, sin `onnxruntime-web`, sin zustand: geometría y lógica pura (declarado en
  `src/tipos.ts`). Lo ONNX vive en `packages/dla-onnx`; este paquete consume sus resultados ya
  decodificados (`ClaseLayout`).
- La correspondencia de clases PP-DocLayout → `ClaseLayout` canónica está en `src/clases.ts`
  (S: 23 clases ≠ plus-L: 20 — el orden NO se reordena: las reglas del molde citan por índice).

## Superficie pública (barrel `src/index.ts`)

| Símbolo | Qué es | Regla |
|---|---|---|
| `geom.ts` | `iou` (simétrica) y `contencion` (simétrica, divide por el área MENOR) sobre `RectXYXY` en píxeles | ÚNICA fuente de estos predicados. **`contencion` NO es el `contenidoEn` directional de scanner-core** (`inter/área(a)`): responden distinto cuando una caja contiene a la otra — la paridad y las diferencias están fijadas en `tests/geom.test.ts` (tolerancia 1e-14). No fusionar con las otras IoU del monorepo (banda-fina tuplas, `IOU_COLISION` del engine, worker dla-onnx): cuatro contratos medidos, doctrina del AGENTS.md raíz |
| `nms.ts` | `nmsClaseAgnostico` greedy con umbral `>=` | El worker de dla-onnx usa `>` a propósito (se carga suelto por URL): el contraste está documentado en ambos lados (F3-010). No «unificar» |
| `evaluar.ts` | Evaluador de reglas declarativas (`dividir`, solapes, orden, conteo) | Las reglas son ADITIVAS y su orden es semántico (ADR-0001): no se reordenan ni se «optimizan» |
| `matcher.ts` | Matcher greedy por score contra GT normalizado 0-1 | Solo para medición/benchmark |
| `modelos.ts` | Registro declarativo de modelos stock (bytes + SHA-256) | **Modelos stock: prohibido reentrenar, cuantizar o modificar** (restricción dura de la raíz) |

## Reglas de extensión

1. Nueva regla de layout: **declarativa** (entra al molde como dato), nunca un `if` de documento
   en `evaluar.ts`. Si necesita una primitiva geométrica nueva, entra en `geom.ts` con su par de
   semántica declarado (¿simétrica o directional?) y test de paridad.
2. Cambiar `ClaseLayout` o el orden de clases rompe moldes ya calibrados: aditivo primero y con
   migración explícita.
3. Cero dependencias nuevas sin confirmación del dueño (regla de la raíz).
4. Prohibido importar de `apps/*`, de la raíz o de scanner-core (dependencias van en una
   dirección: dla-onnx → layout-core; apps → ambos).

## Verificación

```bash
bun test          # en este directorio: evaluar, dividir/NMS, paridad geom
bun run typecheck # (si el gate lo añade; hoy corre a mano)
bun run agent:map # desde la raíz, para dejar .agent/repo-map.md al día
```
