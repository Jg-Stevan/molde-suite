# comprobante_entrega/2026-12-09-r14-reticula-medicion.md

- **Lección (1 línea):** la vía de píxel SÍ ve las divisiones de la tabla de un papel real, pero
  **solo con la zona ceñida** — el kernel de apertura es fracción de la zona, así que medir en el
  fotograma completo («0 columnas») era un artefacto del marco, no una propiedad del documento; y
  la posición absoluta de las rayas no compara hasta quitar el mapa (afín de 2 parámetros).
  **Añadido del cierre:** la raya que faltaba (y 0,442) sí está impresa y sí la ve el motor — basta
  **angostar la zona**. Medido con la binarización real del motor sobre el recorte de la zona: con
  ancho 0,9 se piden **345-365 px** de tramo continuo y la raya trae **224-315** (0 de 3); con ancho
  0,45 se piden **183** y trae **162-195** (2 de 3); con 0,25 se piden **101** y trae **152-177**
  (3 de 3). Lo que limita no es el umbral ni el papel: es que la apertura pide un tramo continuo de
  0,45 × ancho de zona y una raya real cruzada por tinta llega partida.
- **Veredicto (2026-12-09):** MEDICIÓN CERRADA, cero cambios de motor/contrato/UI. **Filas: SÍ**
  (8/9 de la verdad recuperadas en 2 de 3 fotos reales, Δ≤0,006 tras alinear el mapa, residuo
  medio 0,001). **Columnas: SÍ existen en el papel y se ven** (5-6 bandas en la fila de dirección,
  en referencia y en foto) — queda **NO** en el producto: nada las consume ni las declara.

## Qué se midió y con qué

Arnés nuevo `scripts/entrega/medicion-reticula.ts` (único artefacto de código de esta fase). Las
zonas **no se dibujan a mano**: es la unión de `ancla.rect ∪ (ancla.rect + zona)` de los campos de
cada `grupo` del molde, ampliada por `HOLGURA` 0,03. Tres marcos, dos vías, cinco controles. Salida
solo geometría (conteos, posiciones normalizadas, Δ) — regla 6: JSON en Temp, cero texto del papel,
cero imágenes versionadas.

| Marco | Qué es | Resolución de trabajo |
|---|---|---|
| `ref` | raster limpio de la hoja de REFERENCIA (verdad del formato) | 1600 y 900 de ancho |
| `exif` | foto real upright (EXIF aplicado), sin deskew ni warp; caja del papel estimada del bbox del OCR | 1600 |
| `app` | raster **warpeado que evaluó la app**, extraído del visor de Verificación por CDP (900 px, JPEG) | 900 |

## Números

**Verdad (`ref`, 4 zonas derivadas + página):** 9 posiciones de raya en y de página
(0,115 · 0,128 · 0,170 · 0,209 · 0,276 · 0,292 · 0,305 · 0,347 · 0,442), grosor ≤0,0060 y
extento ≥0,81. Por zona: 4 / 3 / 4 / 1. **PÁGINA COMPLETA: H=9 pero V=0** — y ese V=0 es la trampa:
a 1600 la misma raya vertical de la fila de dirección mide **5 columnas** (0,097 · 0,563 · 0,675 ·
0,786 · 0,903) con la zona ceñida. `KERNEL_V_FRACCION` 0,30 del alto de zona y
`KERNEL_H_FRACCION` 0,45 del ancho de zona (`tabla-imagen.ts:39-41,119-120`) explican el contraste.

**Marco `app` (última palabra), las 3 fotos reales:**

| foto | rayas vistas | crudo Δ≤0,006 | huella (separaciones) | afín | cubre tras alinear | columnas vistas | cubre X |
|---|---|---|---|---|---|---|---|
| 01 | 6 | 1/9 | 0 desviadas · k 0,974 | a 0,020 · b 0,970 | **6/9** · med 0,0008 | 9 | 5/7 · med 0,003 |
| 02 | 8 | 1/9 | 0 desviadas · k 1,000 | a 0,020 · b 0,960 | **8/9** · med 0,0008 | 9 | 5/7 · med 0,0029 |
| 03 | 8 | 2/9 | 0 desviadas · k 0,974 | a 0,020 · b 0,965 | **8/9** · med 0,0010 | 8 | 5/7 · med 0,0032 |

- La raya que nunca reaparece es la misma en las tres: **y 0,442**. **CERRADO abajo** (sección
  «Cierre del hueco y 0,442»): la zona declarada sí la contiene y el papel sí la imprime donde
  declara; lo que la pierde es que la apertura pide un **tramo continuo** que la raya real no trae.
- `b_x ≈ b_y ≈ 0,965` y `a` pequeño → el recorte de la app es **uniforme** y ~3,5 % más grande que
  el área impresa. Coincide con la «escala ~0,97 × ~0,96» medida el 2026-12-09 entre arnés y app,
  ahora confirmada por una vía independiente.
- Todos los residuos crudos caen dentro de 0,02 (8/8, 8/8, 6/6). En 02 y 03 el desfase es
  **traslación + escala** (máx 0,015, cubre 8/9, racha exacta k 1,000); en 01 el ajuste es
  **aproximado**: deja 3 rayas fuera del Δ y necesita estirar hasta ~3 % en 3 separaciones
  (máx 0,018). Con el mapa fuera, la geometría del papel reproduce la del formato en las fotos
  mejor alineadas.
- **Vinculado a la resolución, y medido:** el «huella con 0 separaciones desviadas en las tres» es
  **a 900 px**, que es el ancho del raster que extrajo la app. Re-medido el MISMO raster a 1600 la
  01 y la 02 dan **1 separación desviada** (k 0,955 y 0,975) y a 2048 (agrandado sintético, sin
  detalle nuevo) las tres fotos bajan a 4-6 posiciones y k 0,95. No es invariancia del papel: es
  estabilidad del raster de 900.

**Marco `exif` (sin warp):** 6 posiciones por foto; huella 0 desviadas y k 0,979 en 02 y 03, que
tras el afín llegan a **cubre 6/9 con mediana 0,0006-0,0007**. La 01 NO cierra (k 1,238, 2
separaciones desviadas, mediana 0,0206) porque su caja de papel estimada del OCR cubre solo
x 0,127..0,565: la banda derecha no está en ese raster (R ya documentada en la 1.7.2). **La vía de
píxel funciona sin warp; lo que falla en el marco EXIF es el mapa, no la detección.**

**Vía OCR (`detectarTablaCompleta`) sobre los sidecars:** produce matriz en todos los casos
(3x5, 4x5, 5x4, 3x6…) con **0-9** `celdasConTexto` (0-7 en el marco `app`, 1-9 en el `exif`), pero
**sobre-segmenta**: 5-6 columnas donde el
papel tiene 4. Sirve como candidato de estructura, no como división fiable.

**Controles (5/5, el arnés es digno de crédito antes de creer los números de arriba):**

| control | resultado | esperado |
|---|---|---|
| papel limpio 1600×1200 | H=0 · V=0 · `senal=ninguno` | 0 · 0 (cero falsos positivos) |
| 2 rayas sintéticas | 0,301 y 0,401 | 0,300 y 0,400 |
| vertical al 40 % del alto de zona + completa | V=2 (0,351 · 0,601) | 2 |
| vertical al 15 % + completa | **V=0, no 1** | ver nota |
| vertical al 15 % + 2 completas | V=2 (0,601 · 0,851) | 2 (la corta cae, el par sobrevive) |

La cuarta fila es un hallazgo del propio control, pero **no dice lo que escribí la primera vez**. El
gate de `tabla-imagen.ts:143-146` descarta la señal solo si **ningún** eje llega a 2: medido con
`reticulaDesdeImagen` sobre lienzo sintético, `2 rayas H + 1 vertical` devuelve `filas 2 · columnas 1
· senal=bordes` — **un divisor de columna único SÍ es representable cuando el otro eje trae ≥2**. Lo
que vacía el caso 4 (`0 rayas H + 1 vertical`) es que ambos ejes quedan por debajo. La lección
verdadera: un `V=0` en un informe no autoriza a afirmar «sin columnas» sin el control de sensibilidad,
porque la señal puede haber caído por el **eje de filas**, no por el de columnas.

## Cierre del hueco y 0,442 (2026-12-09, mismo día)

Pregunta pendiente: ¿el papel real la imprime **más baja**, o la **zona declarada** la deja fuera?
Sonda nueva en el mismo arnés (`--sonda <y> [--hunde] [--anchos] [--top]`): proyección horizontal de
gris sobre x 0,08..0,92 para localizar hundimientos, y **la función real del motor** para decidir si
hay raya: `adaptiveThresholdInv(gray, zw, zh, 31, 12)` — gaussiano σ=5,0 con `gray ≤ round(blur) − C`
(`imageproc.ts:71-103`, invocada en `tabla-imagen.ts:65`) — llamada desde `rachaEnRecorte` sobre el
mismo recorte que binariza el motor. Antes de este cierre la sonda **emulaba** el criterio con media
de caja 31×31: no es el filtro del motor (σ=5,0 pondera el centro) y sobreestimaba la racha; la
emulación estaba además citada contra `packages/dla-onnx/src/worker.ts:164-172`, que son líneas de
decodificación ONNX y no tienen nada que ver — **cita inventada, retirada** (regla 7).

**Marco de la sonda:** corre sobre `ref` y sobre los **tres rasters del marco `app`** (900 px,
`raster-app/foto-0{1,2,3}.jpg`). **No** corre en el marco `exif` — el arnés no guarda ese canvas en
la caché de la sonda (`CV_CACHE`), así que «las tres fotos» de abajo son tres recortes warpeados, no
tres marcos independientes.

| marco | y de la raya (marco de página) | Δ vs 0,442 | hunde | cubre | racha gris | **racha del recorte (motor)** | pasa |
|---|---|---|---|---|---|---|---|
| `ref` | 0,441 | −0,001 | 246 | 97 % | 97 % | **732 px** | ✔ |
| foto 01 | 0,437 | −0,005 | 26 | 58 % | 6 % | **224 px** | ✘ |
| foto 02 | 0,440 | −0,002 | 24 | 57 % | 57 % | **315 px** | ✘ |
| foto 03 | 0,439 | −0,003 | 26 | 57 % | 4 % | **245 px** | ✘ |

La última columna es lo que decide: se binariza el **recorte de la zona** con la misma
`adaptiveThresholdInv` que llama el motor (bloque nuevo `rachaEnRecorte`) y se mide el tramo
continuo máximo en las filas de la raya. Con la zona de ancho 0,9 sobre raster de 900 px (`kH=365`)
la raya entra rota en las tres fotos y nítida en la referencia.

- **No está más baja:** cae a Δ ≤ 0,005 del 0,442 declarado en las tres fotos. Las demás bandas de la
  franja (9-13 hundimientos por foto) no llegan a la exigencia ni con zona angosta. La sonda **no
  clasifica texto**: no se afirma que esas bandas sean renglones, solo que no son raya de rejilla a
  este kernel. Sí sirve de control interno la banda en y 0,352 de la foto 02 — racha 418 px, una de
  las 9 rayas del formato, y ESA sí la ve el motor.
- **No la deja fuera la zona:** `contiene(0.442)` = *Datos de la compra* + *Cierre* (0,404..0,565), y
  el pico está dentro en las tres.
- **Es la racha, no la tinta:** el criterio es continuo y estricto. `opening1D` erosiona con **mínimo**
  sobre la ventana (`imageproc.ts:127-142`), así que un píxel solo sobrevive si los `kH` de su ventana
  están tintados; `PICO_UMBRAL_H` (0,6) no decide nada porque una raya que pasa la apertura ya aporta
  ≥ `kH` píxeles a la proyección, y `GROSOR_MAX` (12 filas) tampoco frena a estas rayas: las de la
  tabla miden grosor 1-2 px. La exigencia para la zona de ancho 0,9 a 900 px es
  `kH = 0,45 × 810 | 1 = 365 px`; para las zonas **declaradas** del molde, que miden ancho 0,85-0,86,
  es **345-349 px**. La raya real no llega a ninguna de las dos.
- **La tabla anterior es la verificación del mecanismo, no un cálculo.** Re-midiendo
  `reglasHorizontales` sobre el mismo raster con tres anchos, la detección se predice píxel a píxel
  desde la racha del recorte en **12 de 12 casos** (3 fotos + referencia × 3 anchos):
  `0,9` → racha 224/315/245 vs exigidos 365 → `H=0` en las tres, 732 vs 365 → `H=1` en la referencia;
  `0,45` → 162 vs 183 **cae** (foto 01), 195 y 186 vs 183 **pasan** (02, 03 — esta por 3 px), 366 vs
  183 pasa; `0,25` → 152/177/161 vs 101 pasan las tres. La **frontera se ve con nombre y apellido**:
  foto 03 reaparece con un tramo de 186 px contra 183 exigidos.
- **Recupera sin tocar un umbral: angostando la zona.** Con ancho 0,45 la raya aparece en **foto 02 y
  03** (y 0,439 · 0,441 del raster); con ancho 0,25 en **las tres** (y 0,439). O sea: la capacidad
  existe, lo que está mal elegido es el **marco de medición**, no el kernel. El remedio no es un
  artefacto de resolución: con la zona que declara el molde, `H` sigue siendo **0** en las tres fotos
  a 1600 y a 2048.
- Segundo hallazgo de la sonda: la propia **referencia** tiene otra raya en **y 0,524** (cubre 80 %
  pero racha 40 % = 304 px) que el motor tampoco devuelve. Las «9 posiciones de verdad» son pues un
  **sub-conteo** de las rayas impresas, no el censo de la rejilla — y explica por qué el conteo H
  es tan sensible al pre-procesado (8→6 con 1° de deskew).
- Consecuencia para el uso futuro (no implementado, sigue siendo medición): una retícula por
  **sub-zona de columna** es lo que rinde, y el gate de `reticulaDesdeImagen` (`:143-146`) es el
  segundo obstáculo — con zona angosta da `senal=ninguno` aunque `reglasHorizontales` ya devuelva la
  raya, porque la sub-zona típica trae **1 raya de fila y 0 de columna** y ambos ejes quedan bajo 2.
  Ojo con la forma del gate, que es lo que la primera versión de esta ficha afirmó de más: **no**
  exige «≥2 en cada eje» para devolver nada, sino que **descarta la señal solo si ningún eje llega a
  2** (medido: `2H + 1V` → `filas 2 · columnas 1 · senal=bordes`).

## Criterios del plan, uno a uno

1. **Filas ≥3 de 9 con Δ≤0,006** → en crudo **NO** (1-2/9); con el mapa del marco quitado **SÍ**
   (6-8/9). La cota 0,006 solo es justa en marco de página, no en marco de recorte.
2. **Columnas** → el plan asumía «0 = borderless confirmado». **Refutado:** el papel sí trae
   divisiones verticales y se miden (referencia 5 a 1600; fotos 5-6 a 900 en la misma zona). El
   «0 columnas» de la sesión anterior venía de medir en el fotograma completo.
3. **Estabilidad ≥2 de 3 fotos** → SÍ (huella con 0 separaciones desviadas en las tres, cubre
   idéntico en 02 y 03).
4. **Controles** → SÍ.

## Lo que esto NO permite afirmar

- **La «verdad» de 9 rayas la define el instrumento auditado.** Son las posiciones que devuelve
  `reglasHorizontales` sobre el raster limpio de la hoja de referencia a 900/1600/2048, no un censo
  visual del papel: la propia referencia tiene al menos una raya más (y 0,524) que el motor no ve. Por
  eso «las columnas existen en el papel» descansa en el mismo motor que se está midiendo — es evidencia
  de que **la vía de píxel las devuelve**, no de cuántas imprime el papel.
- **El remedio de la sub-zona no es un protocolo de producción:** el ancho 0,45/0,25 se centró en el y
  que dio la propia sonda, y a `kH = 101 px` (0,25 × 900) lo que abre ya no es necesariamente una
  división de tabla sino cualquier mancha alargada — el control «papel limpio → 0 rayas» sigue en
  verde, pero la cota de falsos positivos a ese kernel angosto no está medida.
- **Las cotas dependen del molde con el que se mide.** El arnés lee el molde **v1.7.2**, que vive solo
  en Temp: las zonas derivadas de `Cierre` y `Datos de la compra` miden ancho 0,85 y 0,86 → la
  exigencia real es `kH` **345 y 349 px**, no los 365 de la zona sintética de ancho 0,9 con la que se
  corrieron los tres anchos. Con el fixture versionado (v1.4.0) las zonas salen distintas y cambian las
  cotas: los números de esta ficha son de *este* molde, no del contrato.
- **No hay dónde declarar una tabla.** `ReglaLayout` (`universal-types.ts:587-629`) no tiene
  concepto de rejilla; la única clave cercana es `dividir` (:620) y su evaluador
  `partirContenedor` (`packages/layout-core/src/evaluar.ts:73`) **consume el contenedor una sola
  vez**, así que no expresa N filas × M columnas. `GrupoMolde.tipo:'repetidor'` (:491) solo pide
  alineación y espaciado.
- **El runtime no pide divisiones.** `evaluacion.ts:57,348,461-467` lleva el canvas (1600) al motor,
  `universal-engine.ts:4902,4920-4921` lo recibe, y el único consumidor real de
  `reglasHorizontales` es `ancla-local.ts:72-92` → bandera `recorte_guiado_por_regla`
  (`:4064`), que es **señal de procedencia**, no estructura (`veredicto-campo.ts:178-183`).
- **Regla 7 por delante de todo:** la geometría de una rejilla no produce un `ok`. Puede
  corroborar una fila leída; sola, afirma cero. Ningún número de esta ficha autoriza un veredicto.
- Sensibilidad medida: entre dos extracciones de la MISMA foto (deskew mostrado 0,0° vs −1,0°) el
  conteo H de la 01 pasó de 8 a 6 posiciones — la vía de píxel depende del pre-procesado, así que
  cualquier uso futuro fija el pipeline (warp + deskew) como parte del contrato de medición.
- A 900 px la señal V se contamina: la zona de dirección de la referencia da 12 bandas (troncos de
  letra incluidos) frente a 5 a 1600. Sin separación mínima, la cuenta de columnas no es fiable;
  por eso la **huella de separaciones** (invariante al afín) es el número que sostiene el veredicto.

## Pendientes que abre esta medición

1. Explotarlo pide cuatro cosas, en este orden: normalizar la retícula al **marco de página**
   (afín de 2 parámetros ya medido), separación mínima en V, un lugar en el contrato que no
   consuma el contenedor, y un uso que no pueda emitir `ok` sin lectura.
2. El banco de documentos **no prueba esta capacidad**: `scripts/empresa/papel.ts:184-187,210` solo
   emite `.regla` para firmas (2 px, ancho 0,19), no rejillas. Medir contra el banco daría cero por
   construcción.
3. ~~La raya y 0,442 (techo de Cierre) no aparece en ninguna foto: confirmar si el papel real la
   imprime más baja o si la zona declarada la deja fuera~~ → **CERRADO el mismo día** (sección
   «Cierre del hueco»): no está más baja (Δ ≤ 0,005), no está fuera de zona (la contienen dos) y
   **sí la ve el motor** con zona de ancho 0,45 (2 de 3 fotos) o 0,25 (3 de 3) — lo que falla es la
   **racha continua** que exige la apertura, no la impresión ni la declaración.
4. `cajasLayout` sigue **sin productor** (`universal-engine.ts:3158-3165`), así que la alternativa
   ONNX a esta vía sigue siendo papel mojado.
5. La sonda **no corre en el marco `exif`** (el arnés solo cachea los canvas de `ref` y `app`), así que
   el cierre del hueco está probado sobre los tres rasters warpeados. Si algún día la vía de píxel entra
   al producto, hay que medirla también sin warp — la vía ya demostró funcionar sin él.
6. Repetir las cotas contra el **molde versionado** (fixture v1.4.0) para saber cuánto de «345-365 px»
   es del papel y cuánto de la calibración que solo vive en Temp.
