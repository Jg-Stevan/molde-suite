# docs/investigacion/LEEME.md — PP-DocLayout en navegador (condensado D7, 2026-12-06)

> **Condensación (D7 — decisión del dueño, 2026-12-06):** los 3 documentos de
> prosa de esta carpeta se redujeron a ESTE LEEME. El texto completo de cada
> uno está en el historial de git:
> `git show <hash anterior a 2026-12-06>:docs/investigacion/2026-11-22-pp-doclayout-en-navegador.md`
> (ídem `2026-11-22-spike-s-estructura.md` y `pp-doclayout/README.md`).
> **Los JSON de `pp-doclayout/` NO se tocan**: son la evidencia no regenerable
> (el GT es la prueba de 19/19) que `packages/layout-core` cita como procedencia del port.

## Qué se decidió aquí (y sigue mandando)

- **PP-DocLayout corre entero en el navegador del celular** (Chrome Android,
  SM-A566E, WASM multihilo). **WebGPU NO está disponible** ni en PC ni en
  celular para estos modelos: no planificar sobre WebGPU (el fallback de
  sesión es WebGPU→WASM y el layout SOLO corre en wasm).
- **plus-L** (RT-DETR-L, 800 px, 129,7 MB): preciso pero lento (5–9 s/página).
- **S** (PicoDet-S, 480 px, 4,9 MB): ~15× más rápido (0,38 s/página) pero
  devuelve bloques fusionados y no clasifica tablas como `table`.
- Con las **reglas estructurales** (el prototipo `estructura-e14.js`) plus-L
  alcanzó **19/19 bloques contra Chandra** (P=R=F1=1.0) en la página 1; sin
  reglas queda en F1 0.75/0.84. La ganancia viene de USAR LA ESTRUCTURA
  CONOCIDA para seleccionar detecciones de baja confianza y corregir
  fusiones — no de un modelo mejor. Post-proceso: 0,3–16,5 ms/página (gratis).
- `Todas reales.pdf`: las 3 portadas E-14 quedan 17/17/19 bloques; los 3
  reversos son otra plantilla y solo exponen la cabecera (12 bloques). No
  inventa tablas falsas.
- **Spike F0 (S vs plus-L)**: S + reglas baseline = 8/19 (RECHAZA);
  **S + estructura SPIKE = 16/19 con 0 FP (F1 0.914)** y gate ok. De ahí salió
  la decisión F0 (S 16/19, 0 FP) que adoptó el modelo S para el producto.
- Entorno medido: ORT Web 1.31.1 WASM 8 hilos, COOP/COEP, pdf.js 6.5.438 a
  2048 px, A56 con `adb reverse`; SHA-256 de los dos modelos stock fijados en
  el dossier original.

## Artefactos que quedan (referencia, no producción)

| Archivo | Qué es |
|---|---|
| `pp-doclayout/estructura-e14.js` | Prototipo de reglas E-14 + matching contra Chandra (configurable por entorno). |
| `pp-doclayout/estructura-e14-result.json` | Salida plus-L + estructura (19/19). |
| `pp-doclayout/estructura-e14-s-result.json` | Salida S + estructura SPIKE. |
| `pp-doclayout/e14-p1-chandra-gt.json` | 19 bloques GT de Chandra normalizados 0..1 (la verdad de terreno no regenerable). |

Los modelos ONNX stock no se copian al repo por tamaño (S 4,9 MB · plus-L
129,7 MB) y la regla de la raíz aplica: **prohibido modificarlos o
cuantizarlos** — todo lo medido aquí es con los ONNX stock.

## Recuperación

```bash
# texto completo de los dos notas fechadas (antes de la condensación D7)
git log --oneline -- docs/investigacion/2026-11-22-pp-doclayout-en-navegador.md
git show <hash>:docs/investigacion/2026-11-22-pp-doclayout-en-navegador.md
```
