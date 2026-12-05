# ADR 0004 — Decodificación ONNX y modelo del gate: contrato vs realidad

**Fecha:** 2026-12-05 · **Origen:** auditoría F3-002 (Alto) y F3-005 (Medio) · **Estado:** aceptado (decisión estructural; la validación con el modelo real queda en el banco)

## Contexto

F3-002: el contrato declara `clasePorNombre: true` (`layout-core/src/modelos.ts:34-35`) pero el
worker DLA decodifica POR ÍNDICE con arrays hardcodeados (`dla-onnx/src/worker.ts:27-37`,
`Math.round(bd[o])` en :237). Si el exporte canónico de los modelos entrega strings, el mapeo por
índice depende de que el orden de `CLASES_LAYOUT_S`/`CLASES_LAYOUT_PLUSL` coincida EXACTAMENTE con
el orden de clases del ONNX — algo que el paquete no puede verificar sin el modelo en mano.

F3-005: el resultado del gate hardcodeaba `modelo: 's'` y el campo obligatorio
`layout.modeloPreferido` del molde no lo leía nadie.

## Decisión

1. **La validación del mapeo de clases exige el modelo real** (`pp_doclayout_s.onnx`,
   4.9 MB — no está en el repo y no se versiona, regla AGENTS). Mientras el banco no lo
   ejecute: **kill-switch `dlaOnnx` OFF** (flags.ts — así está por defecto) y este ADR como
   registro. Cuando entre al banco, el test golden de decodificación se agrega en dla-onnx
   comparando, para 10 páginas sintéticas, las clases reportadas contra las esperadas.
2. El paquete NO cambia `clasePorNombre` a ciegas: convertir el contrato de nombre→índice sin
   el modelo sería mover el riesgo de un lado a otro. La decisión se toma CON el modelo
   (el mapeo que sobreviva al banco queda en un solo lugar, worker o modelos.ts).
3. **`evaluarEstructura` recibe el modelo por parámetro** (`OpcionesEstructura.modelo`,
   default 's') y el resultado reporta ese valor: la etiqueta del veredicto dice el modelo
   REAL usado. Tamiz pasa `modelo: 's'` explícito (único wired del preset 'layout').
4. `layout.modeloPreferido` queda como campo **declarativo** (intención del dueño,
   documentado en universal-types.ts:616-622): no cambia lo que corre. Cuando plus-L se
   sirva para el gate, el valor efectivo sale de la variante del worker (regex
   `/plus[-_]?l/`) y el veredicto sigue sin mentir.

## Consecuencias

- El riesgo de F3-002 queda contenido (kill-switch OFF + ADR) y no «arreglado de memoria»:
  la corrección del contrato exige el modelo en el banco (SUPUESTO del plan de corrección).
- F3-005 cerrado en código: sin literal muerto, sin parche `conModelo` como única vía.
- El primer test de dla-onnx (integridad del modelo, F3-001) abre el paquete a suite
  (F3-006 arranca).
