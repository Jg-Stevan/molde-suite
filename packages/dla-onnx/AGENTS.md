# AGENTS.md — packages/dla-onnx

> Visión de producto y **criterio de verificación autónoma** en el `AGENTS.md` de la raíz.
> Este paquete produce **señales** (casillas, layout, manuscrito) en el navegador; jamás decide
> veredictos ni inventa detecciones. Sin modelo cargado, las señales se apagan honestamente.

## Papel del paquete

`@molde-suite/dla-onnx` ejecuta los modelos ONNX **stock** de layout/casillas/manuscrito con
`onnxruntime-web`: sesión con fallback WebGPU→WASM, letterbox, decodificadores yolo/detr,
cacheo verificado. El modelo llega **por URL** (`configurarModelo` o `NEXT_PUBLIC_DLA_*`) —
nunca en el repo (rompería el clone; restricción dura de la raíz).

## Reglas no negociables (de la raíz y del código; ahora viven aquí también)

1. **`src/worker.ts` NO gana dependencias de workspace.** El worker se carga suelto por URL en el
   navegador: solo `onnxruntime-web` + módulos locales del paquete que el bundler resuelve.
   Por eso convive su `nms` local con el de layout-core, y su `clamp01` con el de geom
   (F3-010): duplicación acotada y barata — NO fusionar.
2. **Modelos stock**: prohibido reentrenar, cuantizar, recortar o modificar los ONNX. Cambiar de
   modelo = cambiar la entrada declarativa (`modelos.ts` de layout-core / preset), no el motor.
3. **Integridad antes de cachear**: `src/integridad.ts` verifica bytes + SHA-256 antes de
   guardar y sirve hits sin re-hash. No relajar la verificación ni cachear sin ella (F3-001).
4. **Fallback de sesión**: WebGPU → WASM; el layout SOLO corre en wasm (MatMul falla en GPU,
   visto en banco). No «optimizar» quitando el fallback ni el orden.
5. **Honestidad de señales**: sin `NEXT_PUBLIC_DLA_*` (o sin `configurarModelo`) las señales se
   apagan sin error ruidoso. Un fallo de modelo no fabrica detección vacía que parezca válida.
6. **Liberación de recursos**: `bitmap.close()` también en la rama de error (F3-015) — toda
   nueva ruta de decodificación lo respeta.
7. **Cache**: nombre `'dla-onnx-v1'` — si cambia la forma de los resultados, cambia el nombre de
   la cache (no se reutiliza v1 con otro esquema).

## Superficie pública

| Símbolo | Qué es |
|---|---|
| `runtime.ts` | Wrapper promise del worker; singleton por preset (`casillas` / `layout` / `manuscrito`) |
| `worker.ts` | Sesión ONNX + decodificadores yolo/detr + NMS local |
| `casillas.ts` / `regiones.ts` / `manuscrito.ts` | Segunda opinión de casillas, regiones de layout (S/plus-L con `scale_factor`), presencia de manuscrito |
| `integridad.ts` | Verificación bytes + SHA-256 |
| `tipos.ts` | Presets y mensajes worker |

## Estado del gate (2026-12-06)

Los tests (`casillas.test.ts`, `integridad.test.ts`) y el typecheck de este paquete **no corren
en CI** (`quality.yml` no los incluye y el package.json no tenía scripts). El plan de reducción
(§ agentes) los añade al gate; mientras tanto:

```bash
bun test packages/dla-onnx        # desde la raíz
bunx tsc -p packages/dla-onnx --noEmit  # typecheck manual
```

Tras cambiar código del paquete: `bun run agent:map` desde la raíz.
