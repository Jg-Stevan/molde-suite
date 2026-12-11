# r17 — campos de tinta del comprobante: umbral, trazos mínimos y arrastre de offsets (2026-12-10)

## Contexto (decisión del dueño)

El dueño reautoró el cierre del comprobante a mano: retiró `firma_comprador` y `fecha_entrega`
y dejó dos campos de tinta (`tipo: firma`) con anclas y cajas colocadas por él (offsets
negativos de `ancla_relativa`, que el editor clampeaba a 0 antes del fix de hoy):

- `campo_m8vgts` — «Firma del comprador o autorizado», **obligatoria**, ancla su rótulo
  (raya impresa medida en y 0,5174, el rótulo se imprime DEBAJO de la raya → offset y −0,0731).
- `campo_65rnht` — «Trazo en la raya de fecha», **presencia opcional** (evidencia; la fecha
  deja de leerse como valor — aceptado explícitamente), offset y −0,0701.

Pedido del dueño que cierra esta ronda: declarar el **mínimo de tinta como en el recibo de
pago** — que las palabras dentro del recorte no se confundan con firma, que un trazo mínimo no
cuente como firma, y que la pasada firmada **no aparezca en revisar**.

## Mecanismo del motor (referencias, no memoria)

- `diligenciado = ratio ≥ umbral`; banda de indeterminación **0,6×–1,4×** del umbral →
  `umbral_al_borde` + `requiere_revision` (`universal-engine.ts:2346-2353`).
- `min_trazos` declarado → `trazos_insuficientes` si `trazos < min` (`:2397-2401`); sin declarar,
  un solo rayón pasa. `firma_ausente` solo con `trazos === 0` (`:2391-2395`); `firma_dudosa` con
  trazos>0 y `0,001 ≤ ratio < 0,6·umbral` (`:2403-2406`).
- Las palabras impresas SÍ cuentan como componentes en `metricasFirma` (`marca.ts:320-340`,
  piso de área `max(8, 0,0002·w·h)`): la defensa no es un filtro semántico sino **geométrico** —
  `rectTintaEfectivo` descarta la franja del rótulo ancla (`universal-engine.ts:1663-1679`),
  `binarizeNoLines` + filtro de delgados quitan la raya (`imageproc.ts:165-181, 262-273`).
  Por eso el recibo 3.10.0 pone la caja sobre la raya y NO sobre palabras.

## Mediciones (forma y números; regla 6)

Banco Studio (molde v1.7.4, umbral 0,03, `min_trazos: 2`), tres hojas del mismo papel:

| Hoja | `campo_m8vgts` | `campo_65rnht` | Corrida |
|---|---|---|---|
| 01 (sin trazo en ambas cajas) | ratio **0,0010** · 1 trazo → `trazos_insuficientes` + `firma_dudosa` → `requiere_revision` | 0,0014 · 2 trazos → `firma_dudosa` → `requiere_revision` | score 75 · rev 1 |
| 02 (sin trazo firma / fecha escrita) | **0,0003** · 1 trazo → `trazos_insuficientes` → `requiere_revision` | 0,0489 · 15 trazos → **ok** | score 66,7 · rev 1 |
| 03 (firmada) | **0,0547** · 8 trazos → **ok limpio** (solo `forma_borrosa`, informativa) | 0,0489 · ok | score 83,3 · **rev 0** |

Referencia del editor (raster limpio sin tinta): `firma_ausente` + `trazos_insuficientes`, leído
«no» — y la puerta de lectura de «Probar Plantilla» bloquea mientras el obligatorio no cierre
(comportamiento deseado, no un bug del gate). Físico A56 (v1.7.3, umbral 0,04): hoja firmada
ratio 0,045 → 0,045 ≤ 1,4·0,04 = 0,056 → `umbral_al_borde` → «revisar»: **la queja original del
dueño, causada por umbral clavado en la banda, no por el trazo**.

## Criterio elegido: umbral 0,03 + min_trazos 2

Ventana medida: vacío ≤ **0,0014** (palabras y raya NO suman: 0,0003–0,0014 con la caja del dueño
porque `rectTintaEfectivo` recorta el rótulo y el filtro de delgados la raya) y trazo real ≥
**0,045** (físico) / 0,0489–0,0547 (Studio). `umbral = 0,03` deja banda [0,018 · 0,042]: 32× de
margen sobre el vacío y 1,07×–1,30× por debajo de lo firmado; `min_trazos: 2` corta el rayón
solitario (hojas 01/02: 1 trazo → nunca ok). Con 0,04 (v1.7.3) el físico 0,045 caía en banda →
de ahí el bajón a 0,03, no por el vacío.

## Fix de autoría: arrastre de offsets negativos

`apps/molde-studio/src/components/studio/hooks/useArrastreZonas.ts`: el arrastre clampeaba
`zona.x/y` a [0, …] como si fueran rect absolutos y **borraba el offset negativo al primer
movimiento** (la caja caía sobre el rótulo — el síntoma que reportó el dueño). El clamp ahora va
sobre el rect DIBUJADO (ancla + offset): mover permite y ∈ [−ar.y, 1−h−ar.y], redimensionar
conserva offsets y acota w/h a que el rect no asome del bitmap. Sin commitear (orden del dueño).

## Estado y pendientes

- Molde **v1.7.4** en Studio (BD) y export saneado (`paginasRef` → `{pagina, votosRef}`,
  `erroresContrato: 0`, 12 campos, 12 anclas con rect). Registro en `docs/CAMBIOS.md` **fila #94**
  (la #93 la ocupó el gate GLPI, trabajo en paralelo).
- **Pendiente física**: re-sembrado del A56 (quedó en v1.7.3; CDP mudo con pantalla apagada y luego
  el bind inalámbrico caído — velador `velador-a56-r17.sh` reintenta `adb connect` y siembra v1.7.4
  al reconectar) y las dos pasadas con el molde 0,03 (sin firmar ⇒ `firma_ausente`/`trazos_insuficientes`, firmada
  ⇒ ok sin banda). La verificación numérica ya está cerrada en Studio sobre el mismo papel.
- **Actualización r21 (2026-12-10):** el A56 no quedó en v1.7.3 — medido por CDP está en
  **v1.7.6** (`tamiz-moldes-v1`, PENDIENTES §6). El umbral 0,03 de esta ronda se recalibró a
  **0,012** porque la rúbrica de bolígrafo mide 0,020–0,022 (ficha r21); la pasada física
  pendiente es con **v1.7.7**.
- Gates de la ronda (sin cambios de motor/contrato): scanner-core 546/546 · tamiz 346/346 + tsc +
  lint · studio tsc + lint + 217/217.
