# 2026-11-22 / 2026-11-26 — Reporte de pruebas (gate de layout y verificación en navegador)

**Histórico.** Extracto de `REPORTE-PRUEBAS.md` (164 L). Dos rondas: `feat/layout-gate`
sobre `086a76a` (2026-11-22) y la verificación §7 del Agente B en
`agent-b/mvp-captura-pwa` + re-verificación tras el merge en `main 30f725a`
(2026-11-26). Los números de tests están superados por el estado actual (128
scanner-core + 14 layout-core en CI); lo que sigue siendo referencia es **la decisión
F0** y **la declaración de honestidad sobre el celular**.

## F0 — qué modelo de layout es el por defecto (decisión viva)

E-14 p1, ground truth de Chandra (19 bloques), matcher IoU ≥ 0,5 **o** contención ≥
0,8, greedy por score, uno-a-uno (idéntico al prototipo):

| Modelo | Aciertos | FP | P | R | F1 | ms post-proceso |
|---|---|---|---|---|---|---|
| plus-L + estructura (control) | **19/19** | 0 | 1,000 | 1,000 | **1,000** | 0,131 |
| S baseline (reglas plus-L sin ajustar) | 8/19 | 0 | 1,000 | 0,421 | 0,593 | 0,069 |
| **S + estructura SPIKE** | **16/19** | **0** | 1,000 | 0,842 | **0,914** | 0,050 |

**Decisión: S CUMPLE el criterio acordado (≥ 16/19 con ≤ 1 FP) → S es el modelo por
defecto del gate con las reglas ajustadas; plus-L queda como validación fina opcional.**
Reproducible con `cd packages/layout-core && bun run spike-s`. La variante
«contenedor de página dividido» para candidatos se **rechazó**: no pasa la contención
completa de la zona y produce 2 FP.

Los 12 golden tests del evaluador (pool 0,2 vs stock 0,5 vs 0,4+NMS 0,5, sin detecciones,
margen 2 %, baja confianza, sobrante en `estricto`, NMS interno entre clases, `dividir`,
`pagina`, alias de clases → canónicas **jamás índices**) cerraron esa misma ronda.

## Verificación §7 en navegador (Chrome 158 por CDP, sin Playwright)

Auto-guardado sin toque (OPTIMA → «ENVIADO AUTOMÁTICAMENTE» + fila única en HISTORIAL),
no-auto-guardado con un obligatorio faltante (`RECHAZADA` + pill «FALTA SALDO
PENDIENTE»), re-veredicto al editar (8,0 → 10,0 con `SALDO PENDIENTE=8500`, **una**
fila de envío), acordeón del visor con overlay de palabras verde/ámbar/rojo, y lote
multipágina → **una sola fila** de evaluación del documento (la evidencia página a
página queda como capturas archivadas). Todo igual en móvil 390 × 844.

Extras que se verificaron entonces y siguen siendo la referencia del contrato PWA:

- **Modo avión tras primera carga → escaneo OK sobre build estático**
  (`BUILD_STATIC=1`, `online: false`, app completa). En dev el combo SW + chunks
  efímeros rompe la hidratación offline: limitación de dev, documentada.
- **Fotos de documentos nunca en caché del SW** — por diseño: viven en
  memoria/dataURLs (sin URL cacheable) y el SW no cachea no-GET ni `/api/`.
- `crossOriginIsolated === true` en top-level (COOP/COEP) con fallback a 1 hilo si va
  embebida (`apps/tamiz/src/proxy.ts`).
- Import de molde por archivo validado (contrato v3 + 2 MB + sin URLs remotas).
- Cuota mostrada desde `navigator.storage.estimate()` («63,2 MB de 10 303,2 MB»).

## Declaración de honestidad (la que hay que citar cuando alguien pregunte por el móvil)

**No hubo celular real disponible para esas entregas.** Las corridas atribuidas al
SM-A566E vienen de los fixtures grabados en el banco del dueño
(`results-banco.jsonl` → `packages/layout-core/fixtures/`); el resto se verificó en
desktop. Consecuencias concretas que siguen sin cerrar:

- Primera carga del SW en dispositivo: no probada (solo `node --check` del archivo y
  presencia de `out/sw.js`, `out/_headers`, `out/manifest.webmanifest`, `out/offline.html`).
- Verificación de hash SHA-256 del ONNX plus-L (`77afb2ca…ff0e`) contra el archivo
  real: no ejecutada (el ONNX no está en el sandbox).
- Inferencia S / plus-L en móvil: no re-medida (referencia del dossier: 0,38 s y
  5-9 s por página; post-proceso estructural 0,3-16,5 ms/página frente a 0,05-0,13 ms
  medidas en desktop — mismo orden de magnitud).
- Foto torcida/flash real, E2E móvil con OCR completo y gate sobre OCR real: no
  ejecutados.

## Limitaciones abiertas entonces (seguán pendientes salvo que diga lo contrario `docs/CAMBIOS.md`)

1. Calibrar el preproceso del preset layout de `dla-onnx` con el contrato del dossier
   (estirado + `scale_factor`, `im_shape=[lado,lado]` en plus-L) y añadir el preset
   plus-L, con el banco y los ONNX del dueño.
2. F7: corpus de portadas/reversos y fotos difíciles, matriz P/R/F1 por página y
   modelo, E2E en celular real.
3. QR de exportación desde Studio (payload comprimido o URL LAN).
4. Evaluar reglas de layout por página en el gate de Tamiz (ese día: solo p1).
5. Conectar OCR por zonas de regla (`campoId` ya viajaba en `partes[].campoId`).
