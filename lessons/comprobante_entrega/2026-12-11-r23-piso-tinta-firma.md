# r23 — una firma se decide con un piso binario de tinta: hay trazo o no hay trazo

Fecha: 2026-12-11 · CAMBIOS **#102** · Molde: **v1.7.7** (sin cambios de autoría)

## Contexto (pedido del dueño)

Dueño (2026-12-11): «tenemos que definir el mínimo de tinta que tiene el recorte
(el texto y la linea) de hay dejamos un "espacio" para que un simple trazo no
cuente como firma, despues de ese espacio se declara como hay una firma o no,
una firma o manuscrito no entra a revision (o hay trazo o no hay trazo)».

r21 había bajado el umbral a 0,012 para que la rúbrica de bolígrafo dejara de
caer en la banda 0,6×–1,4× («REVISAR»). Medido, el problema de fondo era otro:
la decisión de una firma seguía siendo un **umbral de densidad heredable por el
molde**, con dos bandas de revisión alrededor. Eso deja una zona gris donde una
firma real y pequeña puede quedar en revisión para siempre.

## Diagnóstico

La firma más pequeña del banco es la de GEN-CMP-F-05 (molde v1.7.7): ratio
**0,00677** con ancla correcta, negro de papel 0,00642. Con el umbral del molde
(0,01, y antes 0,012–0,03) caía en la banda baja y salía `requiere_revision`
con `umbral_al_borde` — una firma real detenida por un número de autoría, no
por el papel.

Números medidos que separan los dos mundos:

| Clase | Ratio medido |
|---|---|
| Vacío (Studio, 3 corridas) | 0,000545 – 0,00152 |
| Vacío (arnés, hoja 02 orientación correcta) | 0,000667 · 0,0000257 (copia r23-corpus) |
| **Firma real más pequeña** (GEN-CMP-F-05, ancla) | **0,00677** |
| Bolígrafo | 0,020 – 0,0276 |
| Impresas | 0,0416 – 0,0574 |

## Decisión

`PISO_TINTA_FIRMA = 0,003` para todo campo de tinta tipo `firma` (o
`firma_esperada: true`): media geométrica entre el vacío más alto medido
(0,00152) y la firma real más pequeña (0,00677) — **1,97× sobre el vacío y
2,26× bajo la firma**. No es un umbral calibrable: es la frontera «hay trazo /
no hay trazo». El molde conserva su papel en `min_trazos` (cuántos componentes
mínimos tiene una rúbrica); su `umbral` deja de decidir la tinta de una firma.

Consecuencias:

- Sobre el piso → firma presente (`ok` + `firma_con_tinta`), **sin revisión por
  tinta**: se eliminan `umbral_al_borde` y la banda 0,6×–1,4× para firmas.
- Bajo el piso → `firma_pendiente` si es obligatoria (rojo «FALTA FIRMA», r22
  intacto) o `no_encontrado` si no lo es. `firma_dudosa` queda como diagnóstico
  (0,001 ≤ ratio < 0,0018) y **no** entra al gate de revisión.
- Los campos no-firma (`texto`, `presencia`, `checkbox`) siguen con
  `umbralEfectivo` (campo → herencia → 0,02) y sus bandas de revisión.

## Implementación

- `packages/scanner-core/molde/universal-engine.ts`: `PISO_TINTA_FIRMA` y
  `umbralTinta(campo, herencia)` junto a `umbralEfectivo`. Lo usan
  `evaluarCampo` (`diligenciado`, `confPresencia`, `trazoMedido`),
  `proyectarPorArnes` y `aplicarEscalonTinta`; las bandas `enBandaAlta` /
  `enBandaBaja` quedan condicionadas a `!esFirma` y se retira la emisión de
  `umbral_al_borde`.
- `scripts/verificar-impresos.ts`: la sonda decide binario con `umbralTinta`;
  fondo no-papel sigue mandando a revisión.
- `apps/tamiz/src/lib/documento/molde/evaluacion.ts`: el acta publica
  `umbralTinta(def, molde.herencia)` — el mismo número que decidió el motor.
- `apps/molde-studio/src/components/studio/TabPropiedades.tsx`: en un campo
  firma se muestra «Piso tinta (firma)» fijo, el slider se deshabilita y se
  oculta «Sugerir umbral»; en el resto todo sigue igual.
- Tests: `recorte-tinta-bw.test.ts` gana el describe r23 (firma sobre el piso
  con umbral de molde 0,05 → `ok` sin banda; trazo simple bajo el piso →
  `firma_pendiente` sin revisión por tinta).

## Verificación

Arnés (`--imagenes`, molde v1.7.7, corpus `r23-corpus` con las fotos giradas a
su orientación de lectura): 4/4 identificadas, **0 falsos `ok`** (regla 2: 0
`ok` con bandera de no-lectura).

| Hoja | Orientación | Firma |
|---|---|---|
| GEN-CMP-F-05 | 0° (5 anclas) | **`ok`**, ratio 0,00677 ≥ 0,003, `firma_con_tinta`, sin `umbral_al_borde` |
| vacías 02 | 90° (3 anclas) | `firma_pendiente`, ratio 0,0000257 < 0,003 |
| vacías 01 / 03 | — | `no_encontrado` (`ancla_no_encontrada`), sin medición de tinta |

Antes de r23, GEN-CMP-F-05 salía `requiere_revision` con `umbral_al_borde`
(umbral 0,01). Ahora es el caso que el dueño describe: firma o no firma.

Gates: scanner-core 564/564, tamiz 346/346, studio 217/217, layout-core 21/21,
dla-onnx 8/8, scripts 160/160, raíz 35/35; typecheck y lint de apps/paquetes y
`scripts/tsconfig.json` verdes.

**Nota de método:** sin pre-rotar, las capturas de hojas vacías hacen que el
arnés elija orientaciones no uniformes (180°) y mida «tinta» sobre texto girado
(ratio 0,103, misma conducta con el umbral 0,01 anterior a r23: no es regresión
de este cambio). Por eso la evidencia usa la orientación de lectura. El número
0,000667 de la hoja 02 del banco oficial queda en `medicion-fecha.json`; las
fotos del banco se retiraron del disco el 2026-11-30.

## Pendiente

Pasada física en el A56 con v1.7.7/r23: confirmar en Studio-Tamiz que una
firma real de bolígrafo cierra limpia (sin «REVISAR») y que una hoja vacía
sale roja «FALTA FIRMA».

## Remanentes (mismo día, CAMBIOS **#105**)

El piso binario se instaló en el motor, pero el criterio de tinta seguía teniendo
**cinco segundas versiones** vivas. Verificación delegada (agente adverso de contenido
+ agente de reproducción de gates) y cada hallazgo confirmado leyendo el código:

| Segunda verdad | Dónde | Única fuente ahora |
|---|---|---|
| El arnés decidía firma sin `min_trazos` y sin herencia | `scripts/verificar-impresos.ts` | llama a `metricasFirmaDesdeGrises` y `umbralTinta(campo, herencia)` |
| `metricasFirma` exigía DOM | `packages/scanner-core/molde/marca.ts` | la matemática vive en `metricasFirmaDesdeGrises`; el canvas es un envoltorio |
| `umbralTintaCampo` duplicaba `PISO_TINTA_FIRMA` por rama y `forma_sin_caja` concedía banda `× 0,6` | `universal-engine.ts:2464,2479` | `umbralTinta(campo, herencia)`, sin banda |
| El overlay de Tamiz pintaba «hay trazo» con 0,001 | `apps/tamiz/.../molde/evaluacion.ts:104` | `PISO_TINTA_FIRMA` en firma |
| La tarjeta de Studio mostraba el umbral no-decisorio | `verificacion-veredictos.ts:75` | `umbralTinta(def)` |

Dos hallazgos que **no** se arreglaron a mano porque arreglarlos habría creado otra
verdad:

- **La guarda de regla 2 del laboratorio es vacuosa por construcción.** Medido sobre el
  banco disponible (6 hojas, 37 campos `ok`): el arnés no emite **ninguna** de las nueve
  banderas de `BANDERAS_NO_LECTURA`, así que su línea `regla 2: 0 ok con bandera de
  no-lectura` no puede fallar. Dice algo del arnés, no del motor.
- **`--corpus` estaba muerto en `main`.** `Object.values(CARPETA_TIPO)` (4 tipos) indexaba
  `MOLDE_POR_TIPO` (2) → `TypeError` antes de la primera hoja. Reproducir el banco era
  imposible sin arreglarlo; ya corre y sus números salen del mismo informe.

Cifras de esta pasada (las de arriba son las de #102): scanner-core **576/576**, scripts
**195/195** (no 160), tamiz 346/346, studio 217/217, comando único 22 bloques · 19 PASS ·
0 FAIL · 3 OMITIDO. Banco con firmas vacías: **0 falsos ok**, 0 rechazos, 1 firma pendiente.
