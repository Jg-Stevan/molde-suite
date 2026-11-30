# 2026-11-24 — Dos recortes forenses sobre «Recibo de pago» v1.3.2

**Histórico.** Extracto de `ANALISIS-RECORTADO-2026-11-24.md` (198 L) y
`ANALISIS-SIN-FIRMA-FACIL-2026-11-24.md` (113 L). Rama `feat/extraccion-relacional`
(HEAD `0bc85a8`), instancia de verificación en `:3477`, instancias persistidas y
leídas de `GET /api/pruebas/<id>` (no del diálogo). Las causas raíz de los fallos
**ya viven en `lessons/`**:
`lessons/recibo_pago/2026-11-24-ancla-unica-offset-intralinea.md` (ancla única /
`zona_fija` / «N.º Recibo») y `lessons/recibo_pago/2026-11-24-tachado-posicion-ancla.md`
(tachado y posición del ancla). Aquí queda lo que no cabe en una lección: **la ley
geométrica medida** y el estado del build aquella tarde.

## 1. La ley del recorte (por eso la cota 0,3 corta donde corta)

Un recorte que conserva el ancho es una **traslación vertical + corte**, no un
escalado. Despejando `Y0` de las anclas resueltas:

| Imagen | Dimensiones | `Y0` medida en cada ancla | Transformación | Consecuencia |
|---|---|---|---|---|
| Recorte del usuario | 1700 × 1227 (ref 1700 × 2200) | 209, 210, 219, 208, 211, 213, 209 px ⇒ **210 px** | `dy(y) = 0,7929·y − 0,1712` | punto fijo `y ≈ 0,216`; **la cota 0,3 se cruza en `y ≈ 0,595`** |
| Recorte + fecha tachada | 1700 × 1447 (66 % superior) | 17, 22, 11, 11, 10 px ⇒ **≈15 px** | `dy(y) = 0,520·y − 0,0104` | punto fijo `y ≈ 0,02`; cota en `y ≈ 0,596`; firmas fuera por **0,316** |

**Regla práctica que sale de los dos casos:** con recortes del tercio superior,
**cualquier ancla por debajo del ~60 % de la página es matemáticamente inviable** con
`ANCLA_TEXUAL_DESPLAZAMIENTO_MAX = 0,3` — en las dos proporciones probadas el umbral
cruza casi en el mismo punto (0,595 / 0,596) aunque el desplazamiento sea distinto.
Sin bypass posicional entra la penalización `score *= 1/(1+3d)`: con `d = 0,326` queda
`0,506 < ANCLA_SCORE_MIN = 0,72` → `ancla_no_encontrada`.

Y el efecto secundario que hay que saber leer: **sin ancla, la medición de tinta se
hace en la geometría nominal de la referencia** (centro de la página). Por eso en el
recorte `firma_emisor` daba `valor=true` midiendo **texto impreso** (`forma_borrosa`,
`forma_sin_caja`, `umbral_al_borde`) y `firma_pagador` `valor=false`. Los estados eran
correctos; **el booleano de una firma en un recorte fuerte es ruido**, no un dictamen
de «aquí no hay firma».

## 2. Estado del build esa tarde (7 imágenes, mismo commit)

| Imagen | Score | Lecturas genuinas | Motivo dominante |
|---|---|---|---|
| Completa limpia (referencia) | 100,0 | 12/12 | — |
| Sintético datos nuevos completo | 75,0 | 9/12 | fecha mutilada → gate no evaluable |
| Sintético datos nuevos **sin firmas** | 75,0 | 9/12 | ancla hallada + `firma_ausente` |
| Recorte 60 % + firmas | 66,7 | 8/12 | cota 0,3 en `y ≈ 0,595` |
| Rotada 12° | 66,7 | 8/12 | deskew aguanta; 1 firma blanda |
| Recorte 66 % + fecha tachada | 50,0 | 6/12 | colisión «Recibo» + `zona_fija` + ancla de pagador |
| Tachado real (entrega original) | 33,3 | 4/12 | tras eliminar los falsos positivos de firma |

**Invariante anti-trampa, y es lo que hace útil esta tabla:** en las siete,
`score motor = score arnés = score_genuino` y `campos_no_genuinos = []` — la
puntuación se recalculaba desde los estados, no desde la confianza declarada. Cero
falsos `ok`. Todo lo no legible cayó en `requiere_revision` / `no_encontrado` **con
bandera**. El motor no memoriza: pasar de 100 a 66,7 al recortar es exactamente la
señal de que las zonas no están fijadas.

Prueba decisiva del mismo día: documento sintético con la zona de rúbricas **borrada en
blanco** → `firma_emisor`/`firma_pagador` `no_encontrado`, `fuente=ancla`, conf 0,97,
`firma_ausente`, `valor=false`. **Ancla encontrada y aun así declaró ausencia** — el
patrón que la corrida tachada de la entrega no producía.

## 3. Defectos de declaración del molde que se confirmaron

**Ya corregidos en el molde:** el acta viva hoy es **v1.4.0** y los dos defectos de
abajo están cerrados en 1.3.3 (`numero_recibo` ancla la lectura real «N.9 Recibo» con
respaldo «N.º Recibo», y `datos_emisor` pasó de `zona_fija` a `ancla_relativa` sobre su
propia línea con `x_absoluto`). Lo que sigue vigente de esta sección es el **método**
(leer el `rect` resuelto y el valor, no el estado) y la advertencia de la §1.

- `numero_recibo` con ancla `"Recibo"`: es **subcadena literal del título** «RECIBO DE
  PAGO», así que título y recibo resolvieron al **mismo rect** y el valor leído fue la
  cola del título (`"DE PAGO"`). Debe ser `"N.º Recibo"` o llevar desambiguador.
- `datos_emisor` era el único campo `zona_fija` del molde (banda `y = 0,16…0,184`): en
  el recorte cae sobre el blanco entre líneas → `ocr_vacio`, valor de una letra, conf
  0,00-0,23. En la imagen que conserva la proporción sale `ok` con conf 0,96 ⇒ el fallo
  **es la banda absoluta, no el OCR**.
- `datos_pagador` cayó a fallback leyendo **la fila de la emisora** (otra persona del
  mismo acta), degradado a `requiere_revision` con `fallback_no_verificado`. Bien
  degradado, mal leído. La explicación propuesta (**hipótesis, no medición**) era
  `scoreTextual ≈ 0,89` ⇒ cota efectiva `d ≤ 0,078` contra un desplazamiento real de
  0,12 → score 0,65. Instrumentar `scoreTextual`/`desplazamiento` del candidato
  rechazado en el reporte forense sigue siendo el paso previo a tocar la constante.

## 4. Hallazgo de método (el arnés, no el motor)

`scripts/verificar-molde.ts` **no podía subir una imagen nueva**: la pestaña
Verificación se monta con `dynamic()` (`apps/molde-studio/src/app/page.tsx:52`) y su
botón vivía solo en el nav móvil (`md:hidden`, `:249`), así que el único
`input[type="file"]` visible era el del Editor y el pipeline nunca arrancaba (de ahí
los «timeout» de tandas anteriores). Eludirlo exigió estrechar el viewport a 700 px y
seleccionar `input[type="file"][multiple][accept*="heic"]`. El arnés del repo se corrigió
después (ver `CAMBIOS.md`, §Arnés del 2026-11-24 en `docs/CAMBIOS.md`).

## 5. Residuo que quedó abierto ese día

`forma_sin_caja` no estaba en `BANDERAS_NO_LECTURA` del arnés y
`endurecerFallbackNoVerificado` solo anulaba la tinta sin geometría cuando
`fuente === 'referencia'` (`packages/scanner-core/molde/universal-engine.ts:1696`).
Con ancla encontrada, una firma «sí» medida **sin caja** seguía contando como acierto
(en la rotada 12° `firma_emisor` quedaba `ok`). Se cerró el 2026-11-26 con
`lessons/acta_e14/2026-11-26-dictamen-htr-por-confianza.md`.
