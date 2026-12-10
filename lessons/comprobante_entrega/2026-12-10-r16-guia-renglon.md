# comprobante_entrega/2026-12-10-r16-guia-renglon.md

- **Lección (1 línea):** cuando un campo de texto IMPRESO del grupo cae a plantilla
  (`fuente: 'referencia'`, ancla no encontrada), los renglones del papel pueden mover **solo la `y`**
  de su caja de lectura: medido on/off en el banco, **5 guiados** (3 puntaje-fotos v1.7.2 con
  Δy 0,0175 y 2 verificar-impresos v1.4.0 con Δy ≤ 0,0273), **0 revision→ok**, **0 falsos ok**,
  **0 campos fuera de objetivos** con rect o bandera cambiados y **19 `sin_zona`** — todos por ancla
  irresuelta en esa hoja (K1 sin votos), no por «guía innecesaria». La geometría publica
  **procedencia** (`recorte_guiado_por_renglon` / `recorte_confirmado_por_renglon` + `recorteDelta`)
  y jamás un `ok` (regla 7). El gate pasó y la guía quedó **ON por defecto** en el motor
  (`opts.guiaRenglones !== false`) y en Tamiz (`guiaRenglones: true`), con kill-switch de operador
  sin redeploy: `localStorage tamiz.flags.v1 = {"guiaRenglones": false}`.

## Qué se construyó (piezas y fronteras)

- `packages/scanner-core/molde/guia-renglon.ts` — dos funciones puras:
  `guiaRenglon` (líneas OCR cuyo centro cae en la zona del grupo → bandas de renglón con
  `renglonesDeLineas` de `tabla-detect.ts`, margen ±15 %; banda más próxima al centro-y del rect;
  única si la segunda queda ≥1,5× más lejos; tope de desplazamiento
  `clamp(1,2·alto_banda, 0,02, 0,08)`; `y' = cy_banda − h/2` acotada a `[0, 1−h]`; delta
  < `ANCLA_INSIGNIA` (0,015) → `confirmado`; > `RECORTE_INCOHERENCIA` (0,12) → `incoherente`) y
  `zonasDeGrupo` (K3: **una sola verdad** de zonas para motor y ambos arneses; el wrapper pasa su
  `resolverRectCampo` real, así el diff on/off no compara dos motores).
- `packages/scanner-core/molde/universal-engine.ts` — pre-pase por página (solo con la guía
  encendida) que construye `zonasDeGrupo`; en `evaluarCampo`, bloque tras resolver y antes de
  publicar `base.rect`: si `rect` vino de plantilla, se consulta la zona del grupo y, en `guiado`,
  se muta **solo la `y`** de `resuelto.rect` y se publica `base.recorteDelta = delta`.
- `packages/scanner-core/molde/tabla-detect.ts` — `renglonesDeLineas` extraído del cuerpo que ya
  usaba `detectarTabla` (r15/K3): motor, arneses y medición comparten los renglones.
- Arneses: `--guia-renglon on|off` (default off para no tocar el baseline) en
  `scripts/verificar-impresos.ts` y `scripts/recetas/puntaje-fotos.ts`; `--forma` emite **solo
  forma** (id, grupo, fuente, estado on/off, banderas, `recorteDelta`, `cambio_valor_vs_off`,
  `objetivo`, `sin_zona`, `guia`) — nunca valor ni texto leído (regla 6).

## Verificaciones con cita (I1–I3)

- **I1 — literal de `resuelto.fuente`:** el tipo es
  `fuente: 'ancla' | 'respaldo' | 'referencia' | 'fija'` (`universal-engine.ts:486`), lo produce el
  fallback de plantilla (`:799`, `:1174`) y el gate compara exactamente
  `resuelto.fuente === 'referencia'` (`:2193`). No es `'plantilla'`: el typo habría dejado 0
  objetivos silenciosos.
- **I2 — lectores de `resuelto.rect` entre resolver y publicar:** la mutación de `y` ocurre en
  `:2203` y `base.rect = resuelto.rect` se publica en `:2223`. En ese tramo solo se leen
  `resuelto.fuente` / `resuelto.ancla_rect` / `ancla_encontrada` para banderas (`:2224-2238`) y la
  guarda de firma sin ubicación (`:2247`) que **retorna** para firmas — el gate r16 solo aplica a
  `tipo === 'texto'`, así que ningún lector de decisión geométrica ve el rect movido antes de
  tiempo. `rectMedicion` (`:2264`) y `textoEnRect` corren después: leen la `y` guiada, que es lo
  buscado.
- **I3 — consumidores de `recorteDelta`:** no hay umbral de invalidez. Los lectores son
  presentación/forma (`diagnostico/corrida.ts:227`, `molde/evaluacion.ts:120,169`, arneses) y el
  único otro productor es `ancla-local` (`universal-engine.ts:4101`, `recorte_confirmado_por_papel`):
  misma semántica «cuánto movió el papel la caja», sin decisión. No hizo falta `guiaDelta` aparte.

## K1–K3 y anotaciones del gate (I4–I7, M1–M5)

- **K1(a)/(b):** zona del grupo con ≥2 miembros anclados → mediana; con **1** voto → solo si
  `max(|dx|,|dy|) ≤ 0,12`. El caso (b) es **más débil**: la mediana de un solo valor es ese valor y
  no tiene contra-testigo, así que un falso positivo contaminaría la zona de todo el grupo y guiaría
  a los demás al lugar equivocado; por eso se exige que el desplazamiento no sea una locura y, si lo
  es, el grupo no entra al `Map` (no se adivina).
- **K2:** sin banda única (segunda < 1,5× la distancia de la primera) → `incoherente` y no se mueve
  (caso 2 de los tests: dos filas vecinas en empate).
- **K3:** `zonasDeGrupo` es la misma función pura en motor y arneses; los arneses llaman a SU
  `resolverRectCampo` con las líneas/dims/canvas de la corrida — una sola verdad, sin deriva.
- **I4:** `recorte_confirmado_por_renglon` cambia **procedencia**, no estado ni lectura; el diff
  on/off no debe leerse como cambio de veredicto.
- **I5:** `sin_zona` es un booleano de la salida `--forma`, **fuera** de
  `BANDERAS_DE_PROCEDENCIA`; distingue «objetivo sin zona» de «no era objetivo».
- **I6:** el smoke CDP se falsó con números (abajo): misma lectura 2/2 fotos, 0 revisiones nuevas,
  0 falsos ok.
- **I7:** control sintético en `guia-renglon.test.ts` caso 10 — `rect.h > alto de la banda` NO
  bloquea: se conserva la caja declarada (`h` del molde) y solo se mueve la `y`; la guía no repara
  un `h` declarado mayor que la banda, el solape es cota conocida.
- **M1:** corpus sustituto cota «4 sidecars de los 9 del banco» (`Temp/lote`); los impresos
  corrieron sobre el mismo corpus del baseline (`--sin-control`), 3 fotos.
- **M2:** tests añadidos en el paso 3: `rect.h > band.h`, 1 solo ancla (12a/12b), dos grupos en la
  misma página (13) — 29 casos en `guia-renglon.test.ts`.
- **M3:** contado explícitamente: **5 guiados**, **0 revision→ok**.
- **M4:** la guía corre sobre `ocr.lines` del marco de análisis (post warp/deskew) y es
  **ortogonal** a `warpCompartido`, que decide qué canvas se warpua, no qué líneas se leen.
- **M5:** todos los `sin_zona` observados son grupos cuyas anclas no se resolvieron en ESA hoja o
  sidecar (K1 exige ≥2 anclados o 1 con |Δ|≤0,12): plantilla perdida u OCR sin leer el grupo (en
  v1.4.0/verificar hoja 03, 3 de 4 fueron luego rescatados por el ancla del pase PSM 6). **No
  apareció** ningún grupo con anclas completas y sin zona; los grupos con ancla resuelta terminan en
  `confirmado` (no mueve) o `incoherente` (rehúsa): la guía no estorba ni inventa.

## Gate del paso 6 — números (OFF byte-idéntico al baseline)

`OFF` de los arneses sin flags nuevas = baseline r15 (totales/campos/veredicto/auto-guardado
idénticos; `totales iguales: True`, `campos iguales: True` ×3; scores por sidecar idénticos).

| arnés | molde | objetivos | sin_zona | guiados | confirmado | incoherente | revision→ok | falsos ok |
|---|---|---|---|---|---|---|---|---|
| verificar-impresos | v1.7.2 | 15 | 5 | 0 | 1 | 9 | 0 | 0 |
| verificar-impresos | v1.4.0 | 16 | 8 | 2 | 4 | 2 | 0 | 0 |
| puntaje-fotos | v1.7.2 | 20 | 2 | 3 | 0 | 15 | 0 | 0 |
| puntaje-fotos | v1.4.0 | 20 | 4 | 0 | 6 | 10 | 0 | 0 |

- (a) **0 falsos ok** en 4/4 corridas. (b) **0 revisiones nuevas sobre campos completos**; el
  único cambio nuevo es **1** `no_encontrado` → `requiere_revision` (`patron_no_cumple`) con **1**
  cambio de valor en `documento_comprador` (verificar v1.4.0, hoja 03) — documento **incompleto**, es
  el efecto buscado de la guía con contenido no conforme. **0/0** campos fuera de objetivos con
  bandera o `recorteDelta` (agregación sobre los 4 JSON). (c) **5 guiados** (3 en puntaje v1.7.2:
  `numero_direccion`/`piso`/`departamento`, Δy 0,0175; 2 en verificar v1.4.0: `telefono` con Δy
  null por fusión PSM 6 y `documento_comprador` Δy 0,0273), **0 revision→ok**, **19 sin_zona**.
  Si el beneficio no hubiera sido medible, la guía se quedaba apagada (no fue el caso: el cambio de
  estado es de un documento incompleto y los `ok` del banco no se movieron).

## Smoke CDP en Tamiz (I6) — números y varianza de página

Tamiz Next dev en `:3100`, molde v1.7.2 importado por archivo, fotos reales 01 y 03 sin
persistencia (copias en Temp, borradas al cierre). Lecturas comparadas por **hash SHA-256 de
`etiqueta|estado|detalle`** del checklist (forma, sin valores) y por estado/fuente/rect/banderas del
diálogo Diagnóstico.

- **foto 01:** 83 % · ALERTA · 50/100 (OFF y ON). **ON = OFF2 12/12** hashes.
- **foto 03:** 92 % · ALERTA · 49/100 (OFF y ON). **OFF = ON 12/12** en checklist y motor (mismos
  estados, fuente `ancla leída`, rects a 6 decimales, banderas).
- **0 banderas de guía** en navegador (coherente con el banco v1.7.2, que no guió); **0 revisiones
  nuevas**, **0 falsos ok** ⇒ «misma lectura 2/2 fotos».
- **Varianza de página, documentada tal cual:** la primera corrida de f01 con OFF (OFF1) difirió
  de ON en 2 detalles/hashes y en la lista de motivos (aparecía «FECHA DE ENTREGA»). El control
  **OFF2** (misma flag OFF, reload + misma foto) salió **idéntico a ON 12/12**: no es la guía, es
  no-determinación de la primera corrida tras import/carga; el motor ON no emitió ninguna bandera de
  guía. Sin ese control, el smoke habría acusado a la guía de un cambio que no produjo.

## Activación (paso 7) y estado

- Motor: `if (opts?.guiaRenglones !== false)` → **default ON opt-out**;
  `false` explícito es el kill-switch (los OFF de los arneses pasan `false`; verificar-impresos no
  consume el motor y no hay fuga del default al baseline).
- Tamiz: flag `guiaRenglones: true` en `apps/tamiz/src/lib/documento/flags.ts`; el saneo solo la
  apaga con un `false` explícito; `refrescarFlags()` corre al montar (page.tsx), así que un override
  de operador exige reload.
- Gate tras la activación: scanner-core **546/546** + tsc · tamiz **346/346** + tsc + lint ·
  layout-core **21/21** · scripts tsc + **160/160** · studio tsc + lint + **217/217**.

## Artefactos y regla 6

Solo forma/geometría en `Temp/qoder-molde-comprobante/` (los JSON `r16-*` y
`r16-medicion-onoff.md`); ninguna lectura, recorte ni foto versionada. Las copias temporales del
smoke (`smoke/f01.jpg`, `smoke/f03.jpg`) se borraron al cerrar. Sin commits (orden del dueño,
2026-12-08).

## Pendiente / fuera de alcance

Columnas y sub-banda de renglón, doblé no lineal (el raster warpeado no tiene capa OCR), HTR/firma,
`modoTabla` de Studio y cambios de contrato. El corpus de firmas vacías no permite probar
directamente la cláusula «documentos completos» del gate: se sustituyó por «0 cambios fuera de
objetivos + 0 revisiones en lo que ya cerraba `ok`», con la cota M1 declarada.
