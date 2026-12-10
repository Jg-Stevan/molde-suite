# comprobante_entrega/2026-12-10-r15-tabla-palabras-comprador.md

- **Lección (1 línea):** la vía de palabras (`detectarTabla`) **sí identifica el bloque y sí alinea
  sus renglones con las reglas impresas** (bordes Δ≤0,006 4/4 en referencia y en la foto 02; afín en
  y cubre 4/4 en ref/02/03 y 3/4 en la 01), pero **sus columnas no reproducen las divisiones del
  papel**: sobre-segmenta en la referencia (6 columnas vs 3 bandas) y sub-segmenta en las fotos
  (1–2 vs 3), y ningún campo declarado cae en una sola celda excepto el apilado de la referencia en
  un molde. El mecanismo es **estructural**, no de calibración: el histograma global
  (`columnasPorOcupacion`) colapsa el 1/2/4 de una misma línea a una banda (control medido), y el
  voto (`columnasPorVoto`, ≥2 renglones por hueco) solo rescata el 1/2/4 apilado devolviendo bandas
  **por columna** (5×5), no una matriz. Veredicto: **NO estructural** para las divisiones; los
  renglones sí como bordes candidatos; regla 7: nada de esto autoriza `ok`.

## Qué se midió y con qué

Bloque nuevo `--tabla-comprador` en `scripts/entrega/medicion-reticula.ts` (único artefacto de
código versionado de esta fase). Consume la vía de palabras cruda —`detectarTabla`
(`packages/scanner-core/molde/tabla-detect.ts:150`)— sobre la zona del grupo «Datos del comprador»
(unión de `ancla.rect ∪ (ancla.rect + zona)` de sus campos, ampliada por `HOLGURA` 0,03), con
margen **anisotrópico** (`--margen-x` 0,02 / `--margen-y` 0,005, A3). La zona píxel de la r14 y el
bloque de píxel quedan intactos: esta medición solo lee sus verdades (`yReglas` de `ref`, bandas
`VERDAD_X`) como referencia.

Cuatro marcos con capa OCR: `ref` (raster limpio de la hoja de referencia, 1600, sidecar propio) y
tres fotos reales upright (EXIF aplicado, sidecar OCR, caja del papel estimada del bbox del OCR —
la misma vía `exif` de la r14). El marco `app` (raster warpeado que evaluó la app) **no corre**: no
tiene capa OCR. Eso no es un hueco de la medición, es la **cota de doblez** (ver abajo).

Dos pasadas por marco (`raw` y `skew`, A1 en orden fijo skew→afín): θ estimado intra-línea (C1),
rotación de palabras y **recálculo de `line.bbox`** como envolvente de las palabras rotadas (C2),
y afín 1-D re-ajustado por marco y por pasada (`afinMejor` del arnés). Contención de campos
recalculada sobre **dos moldes** (Temp v1.7.2 y fixture versionado v1.4.0): difieren, la ficha lleva
las dos cotas.

Salida: geometría + conteos en `Temp/medicion-reticula.json` (`salida.tabla`, schema A4: `marco,
pasada, theta, theta_fuente, lineasAdmitidas, palabrasAdmitidas, margenX, margenY, ruidoMargen,
celdas, dxCols, dyReglas, contencionPorCampo, notas`) y logs en Temp. Cero texto del papel, cero
imágenes versionadas (regla 6).

## θ por marco con su fuente (C1, A4)

| marco | θ (rad) | θ_fuente | líneas con span ≥ 0,10 | pendientes intra-línea |
|---|---|---|---|---|
| ref | 0,00000 | intra_linea | 14 | [0, 0, 0, 0] |
| foto 01 | −0,00497 | intra_linea | 14 | [−0,00497, 0, −0,01141, −0,01255] |
| foto 02 | −0,00280 | intra_linea | 14 | [−0,00214, −0,0082, −0,00206, −0,00185] |
| foto 03 | +0,00445 | intra_linea | 17 | [0, 0,0047, −0,00532, **0,07887**] |

- La mediana absorbe el outlier de la foto 03 (0,07887 ≈ 4,5° en una línea): θ queda en 0,00445.
  El fallback `osd_grados` y el `no_estimable` **no se activaron** en ningún marco (≥2 líneas con
  span en los cuatro): no hubo que fingir θ=0.
- **Control del mecanismo:** 2×3 rotada 1° → θ recuperado **0,017455 = tan(1°)**, fuente
  `intra_linea`, grilla 3×2 intacta. El estimador funciona; en este papel las fotos están casi
  perfectas (θ ≤ 0,005 ≈ 0,3°) y la pasada `skew` devuelve **grillas idénticas** a `raw` en los
  cuatro marcos: el skew no es el factor limitante aquí, medido.
- Con el molde fixture la zona es más ancha y la foto 02 admite 13 líneas (θ −0,00424): θ depende de
  la zona, se reporta por par (molde, marco).

## Ruido del margen (A3, x/y separados)

Producción (x 0,02 / y 0,005): ruido **+0 líneas / +0 palabras en los cuatro marcos** del molde
v1.7.2. En el fixture (zona x hasta 1,000) la foto 01 sí admite **+1 línea / +3 palabras** con el
margen: el ruido existe pero es función de la zona declarada, no del margen en sí.

Ablación con margen y **uniforme 0,02** (lo que el plan original pedía, antes de A3):

| marco | líneas estrictas → con margen | ruido | grilla |
|---|---|---|---|
| ref | 8 → 12 | **+4 líneas / +4 palabras** | 7×6 (era 6×6) |
| foto 01 | 3 → 3 | +0 | 3×1 |
| foto 02 | 6 → 7 | +1 / +5 | 7×2 |
| foto 03 | 7 → 9 | +2 / **+15 palabras** | **8×4** (era 7×2) |

Confirmado con nombre: 0,02 en y sobre h=0,127 es **15,7 %** de la zona y admite el renglón del
encabezado («DATOS DE LA COMPRA») y vecinos — la grilla cambia de forma (la foto 03 pasa de 2 a 4
columnas). El margen anisotrópico no es cosmético: **medido**, evita esa contaminación. En x, 0,02
sobre w=0,862 es 2,3 % y no añade nada en este papel.

## Divisiones: lo que devuelve la vía de palabras contra la verdad

Verdad píxel del grupo (r14, `ref`): **4 reglas y + 3 bandas x** [0,095 · 0,501 · 0,905].

| marco · pasada | filas × cols | centros x (página) | dxCols crudo → afín | bordes y Δ≤0,006 → afín |
|---|---|---|---|---|
| ref (ambas pasadas) | 6 × 6 | 0,157 0,241 0,323 0,389 0,416 0,613 | 0/3 → cubre 2/3 | **4/4 → cubre 4/4** |
| foto 01 | 3 × 1 | 0,296 | 0/3 → afin n/d (1 columna) | 1/4 → cubre 3/4 |
| foto 02 | 6 × 2 | 0,183 0,558 | 0/3 → cubre 1/3 | **4/4 → cubre 4/4** |
| foto 03 | 7 × 2 | 0,189 0,567 | 0/3 → cubre 1/3 | 2–3/4 → cubre 4/4 |

Lectura, en dos mitades que se contradicen a propósito:

- **En y la vía de palabras funciona:** los bordes de los renglones caen sobre las reglas impresas
  (4/4 en ref y foto 02 en crudo; 4/4 tras afín en los cuatro marcos). Las filas del detector son
  candidatas serias de división horizontal.
- **En x no:** los centros de columna nunca matchean las 3 bandas del papel (crudo 0/3 en todas).
  En la referencia **sobre-segmenta** (6 columnas: los racimos de palabras parten las bandas
  etiqueta/valor en sub-bandas); en las fotos **sub-segmenta** (1–2 bandas: la foto 01 solo tiene la
  banda izquierda porque su caja de papel estimada del OCR cubre x 0,127..0,565 — la misma limitación
  R de la r14; las 02/03 tienen 2 bandas donde el papel trae 3). El afín no rescata x (≤2/3): no es
  traslación+escala, es que las divisiones vistas no son las del papel.

**Contención de campos (C4, dos cotas — difieren):**

| campo | v1.7.2 (Temp) | fixture v1.4.0 |
|---|---|---|
| nombre | ancla celda (1,0); zona **fuera** | ancla (1,0); zona fuera |
| documento | ancla (3,0); zona **fuera** | ancla (3,0); zona fuera |
| teléfono | ancla (3,5); zona (4,5) **apilada=true** | ancla (3,5); zona **fuera** |

- La relación etiqueta→valor del comprobante es **vertical (apilada en la misma celda)**, no
  adyacente: en v1.7.2 el teléfono la cumple por centro de celda; en el fixture ni siquiera la celda
  de zona lo contiene. Las dos cotas van aquí porque difieren (pendiente 6 de la r14, ahora cerrada
  parcialmente: esta ficha lleva ambas).
- En las **tres fotos** la contención es `fuera/fuera` para los tres campos en ambos moldes: la
  grilla de palabras no contiene los campos declarados en ninguna foto. El criterio «pares
  etiqueta→valor» (adyacente o apilado) **no se cumple en las fotos** ni en la referencia salvo el
  apilado de v1.7.2.

## Controles estructurales (C3, A5): 8/8 como se predijo

| control | resultado | esperado | ¿?= |
|---|---|---|---|
| 2×3 etiqueta/valor | 3 × 2 | 3 × 2 | ✔ |
| **1/2/4 cols por fila, misma línea** | 3 × **1** | colapso a 1 banda | **NO estructural (C3) confirmado** |
| 1/2/4 cols apiladas | 5 × **5** | el voto corta (≥2 renglones por hueco) | ✔ pero bandas **por columna**, no matriz |
| 2×3 rotada 1° cruda | 3 × 2 | measure | ✔ robusta incluso cruda a 1° |
| 2×3 rotada 1° + skew | θ 0,017455 · 3 × 2 | skew basta | ✔ θ = tan(1°), fuente intra_linea |
| etiquetas línea A / valores B | 2 × 3 | por x, no por orden | ✔ el orden de líneas OCR no entra en la asignación |
| zona vacía | 0 × 0 | 0 filas (requisito duro) | ✔ null del detector = 0/0 |
| banda larga continua | 2 × 1 | respaldo de banda única | ✔ (A5: fallback, no bug) |

El par de controles 1/2/4 es el hallazgo central: **misma línea física → 1 columna** (el
histograma global tapa los huecos de las filas estrechas con el texto ancho de la fila grande);
**apiladas → 5 bandas por columna** (el voto sí encuentra huecos con ≥2 renglones, pero los devuelve
como columnas de una matriz rectangular — no existe forma de expresar «fila 1: 1 celda, fila 2: 2
celdas, fila 3: 4 celdas» en la salida del detector). Ninguno de los dos mecanismos produce la
matriz real: el criterio «SÍ» es **inalcanzable** para la forma 1/2/4 con la vía de palabras tal
como está (C3.3, dicho explícito).

## Verificación de C2 (con cita de línea)

`tabla-detect.ts` agrupa por **bbox de línea**, no por `centroY` precalculado independiente:
- filtro de zona: centro del bbox de línea (:160-168);
- renglones: centro-y del bbox de línea (:176-185);
- bordes de banda: del bbox de línea (:199-202).

Consecuencia obligada (C2): rotar solo `palabras[].bbox` deja los renglones agrupando con el
centro-y **crudo**. El arnés por tanto recalcula `line.bbox` como envolvente de las palabras rotadas
(`pasadaCorregida`) **antes** de llamar al detector — verificado en código, no asumido. Efecto
medido: con θ ≈ 0 en los marcos reales las pasadas coinciden (no había nada que corregir); en el
control rotado 1° la pasada corregida devuelve 3×2 igual que la cruda (la rotación no rompe la
grilla) y θ sale 0,017455 — el recálculo del bbox es lo que permite que el filtro de zona y los
renglones sigan siendo correctos bajo skew.

**Bug de instrumento encontrado y corregido (arnés, no motor):** la primera corrida dio θ NaN y
todas las pasadas skew en null — `rotarBox` pasaba esquinas de 2 puntos a `envBox`, que lee `b[2]`/
`b[3]` → `undefined` → NaN. Corregido con cajas degeneradas `[x,y,x,y]`. **Los números de esta
ficha son de la segunda corrida**, después del arreglo y de la primera pasada completa de
controles.

## Veredicto por criterio (A2)

- **SÍ limpio:** NO. Exige la misma pasada en ref y ≥2/3 fotos con divisiones que matcheen la
  verdad: dxCols crudo **0/3 en los cuatro marcos**, afín ≤2/3. No hay «SÍ» que matizar.
- **«SÍ pero»:** no aplica (no hay SÍ limpio que cualificar).
- **NO estructural:** SÍ — el control 1/2/4 colapsa (misma línea → 1 banda) y el voto solo rescata
  el apilado devolviendo bandas por columna (5×5). Los dos mecanismos (`columnasPorOcupacion` :57,
  histograma global NBINS=160; `columnasPorVoto` :95 con ≥2 renglones :127-130) fallan en la forma
  real del documento. Recomendación (no implementada): **sub-banda por renglón o por grupo** —
  correr el detector por banda angosta, como la r14 hizo con píxel. No es fallo de mapa.
- **NO (sobre/infra-segmentación):** ref 6 columnas vs 3; fotos 1–2 vs 3; campos que cruzan varias
  celdas (contención `fuera` en las tres fotos).
- **«sin palabras»:** no se activó (≥2-3 líneas admitidas en todos los marcos), pero la foto 01
  está en el borde (2 líneas estrictas con el fixture) por su caja de papel estimada del OCR: si
  algún marco llegara a 0, sería hueco de datos (caja del OCR), no fallo del detector.
- **Cota de doblez (con nombre):** la inclinación **global** es corregible por skew medido desde el
  propio OCR (θ por marco con su fuente arriba; validado con el control de 1°). Un **doblé no
  lineal** no lo corrige ni el afín 1-D ni el skew, y el único camino honesto contra él — el raster
  warpeado de la app — **no tiene capa OCR**: el bloque de palabras no corre en el marco `app`.
  Eso acota el resultado de forma honesta: **no se puede afirmar robustez a papel curvado**, y no
  es que se haya medido y fallado: es que la vía de palabras no tiene materia prima donde el
  warping importa.
- **Regla 7 por delante:** la geometría de una tabla no produce `ok`. Esta medición permite afirmar
  que **los renglones de la vía de palabras son bordes candidatos que coinciden con las reglas
  impresas** (4/4 en ref y foto 02). No permite: un veredicto de campo, un conteo de columnas
  fiable, ni «tabla identificada» como entrada de ningún veredicto.

## Lo que esto NO permite afirmar

- **La verdad de 3 bandas x la define el instrumento auditado** (píxel sobre el raster de
  referencia, r14), no un censo visual: «las columnas no matchean» hereda esa dependencia.
- **Las cotas de contención dependen del molde:** v1.7.2 y fixture v1.4.0 difieren en la celda de
  `telefono` (apilada=true vs fuera) y en el ruido de margen de la foto 01 (+0 vs +1/+3). Los
  números de esta ficha son de *estos* moldes, no del contrato.
- **La vía de palabras no está medida en lo que la app evalúa** (marco `app` sin OCR): lo que se
  midió es referencia + fotos upright con sidecar, no el raster warpeado del producto.
- **No hay consumidor de producto:** `detectarTabla` solo lo consumen el editor de Studio y este
  arnés; las matrices guardadas de la r14 (5×4 etc.) venían de la vía de **imagen**
  (`detectarTablaCompleta` → `tablaDesdeReticula` :288), no de la de palabras. Nada cambia por
  esto en el runtime.
- El outlier de pendiente (0,07887) de la foto 03 muestra que una línea inclinada real existe en
  las fotos; la mediana lo absorbió aquí, pero la robustez a doblé **no está medida** (cota de
  doblez).

## Pendientes que abre esta medición

1. Explotar la vía de palabras pediría sub-banda por renglón/grupo (detector por banda angosta) —
   medido: el voto devuelve bandas por columna, no matriz; y un lugar en el contrato que no
   consuma el contenedor (mismo pendiente 1 de la r14).
2. Capa OCR sobre el raster warpeado de la app (o correr la vía en el marco `exif` como aquí):
   hasta entonces la cota de doblez sigue cerrando la puerta del papel curvado.
3. ~~Cotas contra el molde versionado~~ → **cerrado parcialmente**: esta ficha lleva las dos cotas
   (v1.7.2 + fixture v1.4.0); el resto del pendiente 6 de la r14 (cotas de píxel) sigue abierto.
4. Si algún día entra al producto, fijar el pipeline (warp + deskew + θ) como parte del contrato de
   medición — misma sensibilidad que midió la r14 (8→6 posiciones con 1° de deskew).