# Informe de diagnóstico — Tamiz con la cámara en vivo del A56 (2026-12-02)

**Alcance: solo diagnóstico.** Ningún archivo de `apps/tamiz` fue modificado en esta
ronda (decisión del dueño: «Solo reportar»). Este documento describe errores y
diferencias observados y **por qué** ocurren, con la cadena de código que lo produce.
No hay imágenes de documento ni valores personales aquí: los campos se nombran por su
etiqueta y se describen por su geometría.

## Cómo se midió

Tendido reproducible (detallado en `CAMBIOS.md` §36):

```
adb pair 192.168.1.5:34871 <código>
adb -s <serial-tls> reverse tcp:3100 tcp:3100      # origen seguro localhost en el móvil
adb -s <serial-tls> forward tcp:9223 localabstract:chrome_devtools_remote
# el A56 abre http://localhost:3100 y el molde se importa por la puerta PLANTILLAS
```

El molde se activó por la puerta del operador (pegado de JSON) y el checksum se
verificó dentro de Android. La telemetría salió de tres instrumentos propios, todos
bajo `scripts/resultados/` (gitignored, scratch): consola del teléfono volcada a
archivo, recortes de regiones normalizadas de la imagen **procesada**, y mediciones de
geometría hechas sobre el `<img>` del teléfono (caja de papel por luminancia y perfil
de proyección con rotación real).

Cuatro corridas sobre la misma hoja impresa (recibo de pago, dos cajas de firma):

| Corrida | Cómo | score | ok | `Firma izq.` tinta | `Firma der.` tinta |
|---|---|---|---|---|---|
| A | disparo manual, hoja recta | 77,8 | 7/9 | 0,063 | 0,054 |
| B | disparo manual, hoja recta | 88,9 | 8/9 | 0,067 | 0,049 |
| C | **auto-captura**, hoja inclinada | 77,8 | 7/9 | 0,070 | 0,053 |
| D | **auto-captura**, hoja con una firma puesta | 88,9 | 8/9 | 0,047 | — (vacía) |
| E | **auto-captura**, hoja con las DOS firmas vacías | 66,7 | 6/9 | — (vacía) | — (vacía) |

Las cuatro quedaron por debajo del umbral de auto-guardado: A, B, C y D en
`EN_REVISION_HUMANA`; E también (`[store] sin auto-guardado`).

## Estado visual verificado (corrida D)

Recorte de la imagen procesada del teléfono, zona de firmas:

- **Caja izquierda: tiene rúbrica.** Trazo de dos lazos con la palabra impresa
  «Firma» debajo. El motor lo acierta: `rubrica_detectada`, `fuente=tinta`,
  ratio 0,047 sobre umbral 0,020, `conf 0,97`.
- **Caja derecha: NO tiene trazo.** Dentro solo está la palabra impresa «Firma»;
  el rectángulo está limpio. **Falta la firma 2, y se ve.**

Es decir, la corrida D no era una hoja «sin firmas»: era el caso mixto (una puesta,
una vacía), que es precisamente el caso que la doctrina de veredictos tiene que
nombrar. Y no lo nombró: salió `requiere_revision` con `ratio=null` en vez de
`firma_pendiente`. El porqué está en los puntos 4 y 5.

## Errores y por qué

### 1. La hoja se nivela, pero no se rectifica: la homografía nunca actúa

**Qué se vio.** El texto de la imagen procesada está horizontal: el perfil de
proyección con rotación real tiene su máximo en **0,0°** (varianza 704) y cae a 561
en −1° y 430 en +1° — un pico limpio, la geometría del texto quedó recta. Pero el
**marco impreso conserva un trapecio de ~2°** visible a ojo, y la hoja llena el
lienzo: caja de papel 0,002→0,998 (área relativa 0,994) y fracción de papel en el
anillo exterior 0,962–0,986.

**Por qué.** `apps/tamiz/src/lib/documento/molde/deteccion-quad.ts:78`:

```ts
if (perimetroEsPapel(img)) return { quad: defaultQuad(), origen: 'identidad' };
```

con `LUZ_PAPEL = 190` y `FRACCION_PAPEL = 0.97`. El anillo mide ≥0,97 casi siempre
**porque la auto-captura del A56 ya recorta al papel**: la foto llega con la hoja
llenando el fotograma. Así que la cordura concluye «el perímetro ya es la página» y
devuelve identidad antes de llamar al worker de OpenCV. La rama de detección de
quad es, en la práctica, inalcanzable en el teléfono.

Esto no es un fallo del detector: es un **conflicto de supuestos**. El calibrado
asume «si el borde ya es papel, no hay que rectificar». Es cierto para un escaneo
plano (lo que Studio ve), falso para una foto oblicua: el borde puede ser papel y
aun así la hoja estar en trapecio. Consecuencia: los rects del molde, autorados
sobre una hoja rectificada, se aplican sobre una foto que no lo está, y el error de
posición es sistemático y crece hacia las esquinas.

### 2. El origen del quad se calcula y se tira a la basura

`apps/tamiz/src/lib/documento/pipeline.ts:391`:

```ts
void origenDeteccion;
```

En `:137-148` se guarda `detalle.origen` (`'identidad' | 'opencv' | ...`) y luego se
descarta sin log, sin acta y sin UI. Por eso la pregunta «¿se está corrigiendo la
perspectiva?» **no es respondida por la aplicación**: hubo que medirla desde fuera
por CDP. Cualquier diagnóstico futuro de encuadre empieza ciego.

### 3. Sin superposición de esquinas ni cajas en la vista previa

En la pantalla de escaneo del A56 no hay ningún `canvas` ni `svg` montado: el
resultado se pinta en un `<img>`. El overlay de cajas y de esquinas que sí existe en
Studio no tiene equivalente en Tamiz. El operador no puede ver dónde cree el motor
que está cada campo, que es justo lo que hace falta para juzgar un mal encuadre.

### 4. Las dos anclas «Firma» no se encuentran, aunque la palabra está impresa y legible

**Qué se vio.** `ancla_no_encontrada` en **ambas** firmas, cuando los recortes de la
misma imagen procesada muestran la palabra «Firma» nítida dentro de las dos cajas. Y
en la misma franja inferior, `Forma de pago` y `Fecha de pago` sí resolvieron con
`fuente=ancla`. O sea: el OCR de la zona funciona; lo que falla es específico de
«Firma».

**Por qué (cadena).** `resolverRectCampo` no devuelve ancla →
`packages/scanner-core/molde/universal-engine.ts:1726` marca
`ancla_no_encontrada`. El arnés geométrico podría reubicar la caja sin el rótulo,
pero se niega con razón en esta página: `:3099`

```ts
if (banda.length < 2 || fuera > ARNES_EXTRAP_MAX) { … 'arnes_geometria_insuficiente'; continue; }
```

Los votos detectados en la banda de y de las firmas caen **todos en la columna
izquierda** (x ≈ 0,11–0,26: forma de pago, fecha de pago); la firma derecha está en
x ≈ 0,70, fuera del rango de sus propios votos. El soporte local es nulo y el modelo
global no legitima una extrapolación de ese tamaño (es exactamente el soporte que se
midió y se documentó el 2026-11-30). Resultado: `arnes_geometria_insuficiente` ×2.

**Causa CERRADA el mismo día (medida con la corrida E y reproducida con la F).** La
hipótesis geométrica era falsa. Al recortar sobre la imagen procesada el rect que el
propio motor afirmó para `Firma derecha` (`0.499,0.816,0.381,0.086`), dentro aparece
la palabra impresa **«Firma» nítida, horizontal y centrada** — sin trapecio ni
deformación apreciables. Y la misma hoja, con las **dos** cajas vacías (corrida E),
localizó las dos anclas y devolvió `PENDIENTE DE FIRMA` con `conf 95 %`. La misma
foto de la corrida D, vuelta a pasar (corrida F), reprodujo el resultado de D **dígito
a dígito** (mismo lienzo 2826×3627, `score 88,9`, mismos rects): el fallo es
determinista.

El único factor que cambia entre D/F y E es **la presencia de un trazo**. Con una
rúbrica puesta se pierden las anclas de las DOS columnas. Mecanismo probable: el lazo
manuscrito se funde con la palabra impresa en un solo componente, la segmentación de
línea de Tesseract agrupa trazo + rótulo y en lugar de «Firma» emite basura (es la
misma basura que aparece en el valor de `Forma de pago`). Queda un último grado por
medir — volcar las palabras del OCR con su rect para ver en qué se convirtió «Firma» —
pero la causa ya no es la geometría: **es la contaminación del rótulo por el trazo**.

### 5. La firma vacía no llega a «PENDIENTE DE FIRMA»: es la consecuencia del 4

`apps/tamiz/src/lib/documento/molde/desenlaces.ts:52`:

```ts
return anclaUbicada(c) && c.tinta === false;
```

El estado `firma_pendiente` (ámbar, archivable con advertencia) exige **ancla
localizada** más tinta medida cero: solo entonces se puede afirmar «el papel no trae
nada donde el molde dice que debe estar». Sin ancla, la ausencia no es comprobable,
el campo cae en `inciertos` y el veredicto se va a `requiere_revision` →
`EN_REVISION_HUMANA`, con `ratio=null`, `fuente=referencia`,
`ubicacion_aproximada`, `conf 0,60`.

**Diagnóstico: el diseño del veredicto está bien; lo que falla es el camino de acceso
hasta él (la ancla).** Queda demostrado por contraste en el mismo teléfono y la misma
hoja: corrida E (dos cajas vacías) → las dos anclas aparecen y el estado es
`PENDIENTE DE FIRMA` a `conf 95 %`, exactamente el diseño del dueño; corrida D/F (una
caja con trazo) → se pierden las dos anclas y la caja vacía cae a `requiere_revision`.
O sea, Tamiz **sí sabe** decir «pendiente de firma»; solo lo pierde cuando hay una
rúbrica en la columna de al lado. La diferencia de color con Studio sobre la misma
hoja no es de política de veredictos: es de entrada (escaneo plano sin trazo vs foto
con trazo).

### 6. La caja de la firma izquierda mide una banda que engulle las dos cajas

`Firma izquierda rect = 0,095,0.751,0.800,0.138` — un ancho de **0,800**, cuando cada
caja impresa mide ~0,38. La caja cubre la columna izquierda y la derecha juntas.

**Por qué.** `:3407` usa `banda = campo.zona_busqueda ?? r.rect` y, sin homografía
(punto 1), la referencia proyectada se ensancha; el trazo elegido es real y correcto,
pero la **zona afirmada** no. **Comprobado visualmente**: al recortar la imagen
procesada exactamente sobre ese rect afirmado (`0.095,0.751` de `0,800×0,138`) lo que
sale es una franja que contiene **las dos cajas de firma completas** más las dos
líneas de `Forma de pago` y `Fecha de pago` encima. El riesgo no es esta corrida: es
la siguiente. Con una caja de 0,800 de ancho, un trazo puesto en la caja derecha se
atribuiría a la izquierda y el documento pasaría con una firma puesta y otra no.

### 7. La rúbrica contamina el valor OCR de «Forma de pago»

El valor devuelto por `Forma de pago` termina en una cola de letras sin sentido,
`conf 0,72` (en D/F: «…AA KK KÁKáÁúÁÑÁ.»; en E, con las dos cajas vacías:
«…A ÓAZAZZ -_EZ__Ó <—RAKRKÁ»). **No es ruido aleatorio ni falta de nitidez.**

**Por qué.** El rect del campo es `0.256,0.750,0.600,0.026` y la banda de la firma
empieza en `y = 0.751`: son la misma franja de filas, y el renglón impreso sigue con
su línea de relleno hasta el borde derecho. La cola basura sale **también con las dos
firmas vacías** (corrida E), así que hay dos fuentes que se suman: la raya/punteado
impresa que el OCR transcribe como letras, y los lazos de la rúbrica cuando los hay.
Tesseract lo está avisando en la consola del teléfono y nadie lo recoge:
`Error in boxClipToRectangle: box outside rectangle`,
`pixScanForForeground: invalid box`, `Estimating resolution as 195/197`,
`skipped 27 diacritics`, sobre un `ocr-pagina motor=tesseract psm=3 lado=1600
lineas=13..36 conf=0.47..0.87`. Con la hoja rectificada de Studio las dos franjas no
se solapan y el campo sale limpio.

### 8. Cajas aplastadas contra el borde derecho

En las corridas A/C, `Quién recibe` produjo rects degenerados como
`0.894,0.207,0.002,0.008` con `conf 0,00`, y un vecino devolvió como valor un
fragmento de palabra («istros»).

**Por qué.** Es el mismo punto 1: proyectar desde la referencia sin corregir el
trapecio empuja las cajas hacia el borde; el clamp recorta el ancho a 0,002 y el OCR
lee tres sílabas. Un `conf 0,00` con valor no vacío es, además, una señal de calidad
de la salida que hoy nadie muestra.

### 9. La etiqueta y el valor en la misma línea: el valor es un párrafo

`Quién recibe` devolvió el párrafo completo (`rect 0.000,0.211,0.852,0.024`, ancho
0,852) en lugar del dato, y `Importe` / `Fecha de pago` salieron con
`rescate_fallido|valor_limpiado`. **Por qué:** no hay recorte por columna cuando
etiqueta y valor comparten renglón; el patrón de limpieza hace el resto. Es un
comportamiento conocido del contrato, pero en Tamiz se agrava porque el renglón
además está torcido (punto 1).

### 10. Después de la corrida no queda nada: la foto cruda es irrecuperable

Las cuatro corridas fueron `EN_REVISION_HUMANA`, y el store registró
`sin auto-guardado {"motivo":"EN_REVISION_HUMANA"}`. Las stores `acta` y `crudas` de
`e14-jornada-v1` siguen en **0 filas**.

**Por qué:** es la doctrina vigente (no auto-guardar lo que un humano tiene que
revisar), no un defecto. Pero tiene un coste directo sobre el diagnóstico: para medir
hay que estar mirando el teléfono en el momento, o se pierde la evidencia. Todo este
informe existe porque se midió por CDP en vivo.

### 11. La puerta de archivo JSON no funciona en Android

`DOM.setFileInputFiles` con `/sdcard/Download/recibo-pago.molde.json` responde éxito
y el `input.files.length` queda en `0`: Chrome Android no lee esa ruta desde el
debugger. La puerta utilizable en el teléfono es el pegado de texto (11 313
caracteres, sin problema). No es un defecto de Tamiz, pero sí limita cómo se prueba
remotamente.

## Diferencias Tamiz ↔ Studio sobre la misma hoja

| | Studio | Tamiz (A56 en vivo) |
|---|---|---|
| Entrada | archivo plano, ya recortado | foto oblicua, auto-captura |
| Quad | el del editor | **identidad** (punto 1) |
| Firma obligatoria vacía | ROJO «FALTA FIRMA» | `requiere_revision` + `EN_REVISION_HUMANA` (punto 5) |
| Overlay de cajas/esquinas | sí | no (punto 3) |
| Telemetría del origen del quad | — | descartada (`void`, punto 2) |
| Persistencia tras la corrida | corrida completa | 0 filas en `acta`/`crudas` (punto 10) |

## Lo que hace falta para cerrar el diagnóstico (sin tocar código todavía)

1. **Volcar las palabras del OCR del teléfono** con su rect, en la franja
   `y ∈ [0,75, 0,95]`, para ver **en qué se convirtió** la palabra «Firma» cuando hay
   un trazo al lado. Ya está cerrado que la palabra entra en la imagen procesada nítida
   y recta (recorte del punto 4) y que sin trazo el ancla aparece (corrida E): falta el
   último grado, que es el texto exacto que devolvió Tesseract.
2. **Repetir la foto con trazo (D/F) y sin él (E) sobre la misma hoja impresa**: la
   duplicidad dígito a dígito de D y F confirma que el pipeline es determinista, así
   que el contraste E↔D es una comparación limpia y no ruido de captura.
3. **Medir el trapecio residual del marco impreso** sobre la imagen procesada con la
   hoja en dos posiciones conocidas (recta e inclinada) para cuantificar el error de
   posición que el punto 1 inyecta en las esquinas. Sigue abierto, pero **ya no
   explica la pérdida de anclas**.
4. **Conectar `origenDeteccion` a algo visible** (consola o acta) para que la pregunta
   del encuadre se pueda responder sin CDP.

Ninguno de los tres requiere cambiar veredictos ni política de colores.
