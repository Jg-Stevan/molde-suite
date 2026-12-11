# r19 — Las anclas fijas de PALABRAS ubican la banda de tinta (la caja sale de las coordenadas leídas)

Fecha: 2026-12-10 · CAMBIOS **#96** · Molde: **v1.7.6** (Studio)

## Contexto (pedido del dueño)

Dueño (2026-12-10): «necesito que conectes esas palabras fijas al recorte de
manuscritos, lo bueno de tener varias [es] que la confianza del recorte sube,
entonces es como decirle a la máquina (mira, según las coordenadas donde
detectaste las palabras, se puede intuir que en esta ubicación se debe de hacer
el recorte del manuscrito)».

La infraestructura del voto existía desde la FASE 3 (`anclas[]` por campo:
consenso de centros ≤0,02 / IoU ≥0,5, media de la caja, `anclas_rects` y
`anclasVotos` publicados). Lo que faltaba era que el voto **llegara entero a la
medición** en la hoja recortada: ahí valía cero y la caja caía a la plantilla
(sobre el recuadro de «Descripción»).

## Autoría (v1.7.6)

Tres anclas fijas por campo de tinta (`campo_m8vgts` firma, `campo_65rnht`
fecha de entrega) — palabras impresas que no cambian con los datos del usuario:

1. el **rótulo propio** (usa la `zona` del campo, comportamiento de siempre);
2. el **rótulo vecino de la misma fila** («Fecha de entrega» / «Firma del
   comprador o autorizado»), con su offset hacia la MISMA caja;
3. el **párrafo impreso de abajo** («Al firmar el comprobante declaro haber
   recibido conforme el producto.»), con su offset hacia la MISMA caja.

Los rects salen del sidecar OCR de la hoja de REFERENCIA (1236×1600), el mismo
marco en que ya estaban declarados `ancla.rect` y `zona`; los offsets se
calcularon exactos (`zona = caja − rect_ancla`). `erroresContrato: 0`.

## El fallo medido (por qué el voto no se activaba)

En la corrida recortada (1370×1239, recorte apretado del formulario) el mismo
contenido impreso queda 1,29–1,35× más abajo en normalizado que en la
referencia. Diagnóstico **en el navegador con la app real**, con un hook temporal
que logueaba SOLO FORMA (ancla declarada truncada, nº de líneas/candidatos,
score, dx/dy — nunca texto leído; retirado después, regla 6): las tres frases se
leen **PERFECTAS** (scoreTextual 1,0) pero a dx+dy **0,318 / 0,329 / 0,340**,
apenas por encima de la cota 0,3 del bypass `ancla_solo_textual` ⇒ 0 votos,
`fuente: 'arnes'`, caja sobre «Descripción» (ratio 0,4967).

## Fix (motor) — para TINTA, la unicidad sustituye la cota

`rescatarAnclaPorTexto` (rescate F2d por match textual perfecto y ÚNICO, sin
cota de desplazamiento — «la unicidad sustituye la cota») se reutiliza para
campos de tinta en los DOS caminos:

- `resolverPorVoto`: si `buscarAncla` no da hit o queda bajo `ANCLA_SCORE_MIN`
  y `campo.tipo !== 'texto'`, se intenta el rescate; el hit resultante vota.
- `resolverRectCampo`: mismo rescate en el camino del ancla única.

Los campos de **texto NO entran**: su bypass sí puede cerrar `ok` y la cota
sigue protegiéndolos contra la etiqueta única en otra zona. Además se mantiene
la garantía r18: una tinta sin `ancla_rect` NUNCA cierra `ok`
(`endurecerFallbackNoVerificado`). El hit rescatado queda
`ancla_solo_textual: true` (procedencia publicada).

## Contrato nuevo (fixture sintético, regla V6)

`anclas-multiples-firma.test.ts` — «hoja re-escalada (desplazamiento 0,33 >
cota del bypass): la unicidad del rótulo ubica la banda»: tres anclas a
dy 0,33 ⇒ `anclasVotos 3`, `ancla_consensuada` + `ancla_solo_textual`, caja y
`ancla_rect` en `CAJA.y + 0,33`, estado ≠ `ok` — no por el bypass (una firma
anclada a su rótulo SÍ puede cerrar ok: excepción `firmaAnclada`), sino porque la
hoja del fixture está en blanco (ratio 0). Suite del contrato **7/7**.

## Mediciones en Studio (4 corridas re-ejecutadas con v1.7.6)

| Corrida | Votos firma/fecha | Estado | Lo que mide |
|---|---|---|---|
| Recortada (1370×1239) | **3 / 2** | revisión | `ancla_consensuada` + `ancla_solo_textual` + `recorte_guiado_por_regla`; caja en 0,7007 (antes 0,4967 sobre «Descripción»); fecha lee «13 de julio de 2026» (ratio 0,0416, `umbral_al_borde`); la firma izquierda da `firma_ausente`/`trazos_insuficientes` porque en esta hoja de prueba la rúbrica desborda la franja |
| 03 (firmada) | 3 / 3 | **ok / ok** | ratios 0,0574 / 0,0456 · conf 0,934 / 0,769 · `ancla_consensuada` + `forma_borrosa` — ok legítimo |
| 02 (vacías) | 2 / 2 | revisión | ratios 0,0005 / 0,0349 (`umbral_al_borde` en fecha) |
| 01 (vacías) | 3 / 3 | revisión | ratios 0,0015 / 0,0013 |

**0 falsos ok** en las cuatro. Arneses: `escala ex 1,3457 ey 1,2947`, 16 anclas,
residuo ≈2e-14 — la proyección global era buena; lo que faltaba era el voto.
Re-confirmado el 2026-12-10 en la app abierta: las cuatro corridas tienen
`updatedAt` 17:06:03–17:09:12, todas posteriores al guardado de v1.7.6
(17:05:46), y el JSON persistido de cada una trae `anclasVotos` 3/2, 3/3, 2/2
y 3/3 respectivamente (el rótulo de «última corrida» de la UI muestra
`createdAt`, no la re-ejecución — no confundirlo con una corrida vieja).

## Gates

- scanner-core: **558/558**, 2018 asserts, 40 archivos · `tsc` limpio.
- studio: **217/217** · `tsc` + `lint` verdes.
- tamiz: **346/346** · `tsc` + `lint` verdes.

## Estado y pendientes

- BD Studio → **v1.7.6** (respaldo `custom-respaldo-antes-176.db` en Temp) +
  export `comprobante_entrega-v176.molde.json` (`erroresContrato: 0`, 12
  campos). Anclas, zonas y umbrales r17/r18 intactos.
- Velador A56 r19 siembra v1.7.6 al reconectar (`192.168.1.11:35321`).
- **Pendiente físico del dueño**: el A56 quedó en v1.7.3; faltan las dos
  pasadas en el teléfono con v1.7.6.
- **Actualización r21 (2026-12-10):** el A56 no quedó en v1.7.3 — medido por CDP está en
  **v1.7.6** (PENDIENTES §6). El umbral de tinta bajó a **0,012** (ficha r21); el velador r21
  siembra **v1.7.7** y la pasada física pendiente es con v1.7.7.
- Sin commits (orden del dueño 2026-12-08: «ya no subas más commits hasta nuevo
  aviso»).
