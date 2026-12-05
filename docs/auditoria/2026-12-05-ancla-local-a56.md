# Ancla local (Fase 2) medida en el Galaxy A56 — 2026-12-05

Banco: `scripts/entrega/ancla-local-a56.mjs` (CDP sobre WebSocket nativo de Node,
sin `playwright`). Dispositivo: SM-A566E (`a56xnsxx`), Chrome 158.0.8127.107,
depuración inalámbrica `192.168.1.5:36889` (el pareo del 2-dic seguía vigente:
`adb connect` directo, sin código nuevo). El celular pide el dev server del PC por
`adb reverse tcp:3100 tcp:3120`; el socket `@chrome_devtools_remote` **solo responde
si Chrome arranca con el tendido ya hecho** — con Chrome viejo el socket existe pero
el HTTP no contesta, y hay que reiniciarlo con
`am start -a android.intent.action.VIEW -d http://localhost:3100/ com.android.chrome`.

Todo lo de acá son **números del motor leídos por consola** (`[molde] tinta`), no OCR
ni texto de documento: `scripts/resultados/` está gitignored (regla 6).

## Corrida 1 — molde real (`Recibo_de_pago.molde.json`, `geometriaRef` = 1 página, 89 votos)

| foto | campo | fuente | rect (x,y,w,h) | delta | ratio / umbral | banderas de recorte |
|---|---|---|---|---|---|---|
| recibo-limpia3.jpg | firma_emisor | fija | 0.130,0.805,0.320,0.055 | — | 0.0275 / 0.03 | ninguna |
| recibo-limpia3.jpg | firma_receptor | fija | 0.520,0.805,0.330,0.055 | — | 0.0206 / 0.03 | ninguna |
| recibo-orig3.jpg | campo_y3yywh | ancla | 0.125,0.802,0.381,0.086 | — | 0.0635 / 0.02 | ninguna |
| recibo-orig3.jpg | campo_31dwbk | arnes | 0.480,0.799,0.381,0.086 | — | 0.0510 / 0.02 | `rotulo_hermanado` |
| recibo-en-mesa.png | campo_y3yywh | ancla | 0.084,0.565,0.381,0.086 | — | 0 / 0.02 | `encuadre_ajustado` |
| recibo-en-mesa.png | campo_31dwbk | ancla | 0.512,0.567,0.381,0.086 | — | 0 / 0.02 | `encuadre_ajustado` |
| **impreso sin firmar** | **firma_emisor** | arnes | 0.171,0.797,0.306,0.088 | **0.01615** | 0.0109 / 0.03 | **`recorte_guiado_por_caja`** |
| impreso sin firmar | firma_receptor | fija | 0.520,0.805,0.330,0.055 | — | 0.0013 / 0.03 | ninguna |
| comprobante-limpia4.jpg | firma_comprador | referencia | 0.088,0.540,0.460,0.062 | — | — | `arnes_geometria_insuficiente` |

Veredicto de las cinco: `EN_REVISION_HUMANA` (en pantalla: «NO SE PUDO VERIFICAR ·
SIN LECTURA O UBICACIÓN SEGURA»). Condición de lienzo reportada: `analiza:"original"`,
`tinta_bw:true` — la tinta se midió sobre la binaria, que es la paridad con Studio.

**Lo que vale como prueba:**

1. **El ancla local dispara en el celular.** En la foto del recibo impreso sin firmar,
   `firma_emisor` encontró el recuadro impreso (señal `'caja'`) y movió la caja
   `delta = 0,01615` — apenas por encima de `ANCLA_INSIGNIA` (0,015).
2. **No toca lo que no debe.** De 9 campos de tinta medidos, **8 quedaron exactamente
   con el recorte declarado**; ninguno pasó de 0,02 y **ninguno** disparó
   `recorte_declarado_incoherente` (0,12). La promesa *«dejalo como tenía los recortes»*
   está cumplida en fotos reales, no solo en los tests.
3. **El `'caja'` reencuadra, no solo reubica.** Con dos reglas impresas el alto sale de
   las reglas: zona declarada `h=0,055` → caja impresa `h=0,088`. Con `'regla'` sí se
   conserva el alto. El ancho siempre es el declarado. (Commentario corregido en
   `universal-engine.ts:3349`.)
4. **Cobertura más allá del molde probado:** tres fotos cayeron a otros moldes del
   catálogo (`campo_y3yywh`, `campo_31dwbk`, `firma_comprador`) y también pasaron por la
   Fase 2 — o sea «todo campo de tinta de todo molde» se verificó con moldes que nadie
   tocó para esto.

## Corrida 2 — control «molde a futuro» (`geometriaRef: []`)

Mismo celular, mismo día, molde recortado a `scripts/resultados/molde-futuro-recibo.json`
(21 campos, cero votos de geometría). Resultado: **idéntico campo a campo**, con dos
diferencias y ambas correctas:

- `firma_emisor` del impreso **sigue** obteniendo `recorte_guiado_por_caja`
  (`delta 0,0162`, caja 0.172,0.797,0.322,0.088) ⇒ **el ancla local no depende del
  modelo global**: funciona justo en el molde que no tiene `geometriaRef`, que es el
  caso de una plantilla recién creada.
- `firma_receptor` del impreso gana `arnes_geometria_insuficiente` (sin el modelo no se
  puede sostener la proyección) y **aun así no se certifica**: queda
  `requiere_revision`. La bandera nombra el MODELO, no el recorte — que es lo que el
  plan pedía.

## Corrida 3 — hoja cortada (paso 5 del plan)

Sin fotos cortadas en el corpus, se generaron dos recortes sintéticos del impreso sin
firmar con `@napi-rs/canvas` (Skia real, ya presente en el store de bun; sale del
`node_modules` sin tocar ningún `package.json`): se amputó el **12 %** y el **25 %** del
pie de la foto ⇒ `apps/tamiz/public/dev-fixtures/imp-firmas-recorte-12.jpg` y `-25.jpg`
(gitignored).

| foto | campo | fuente | rect | ratio / umbral | banderas |
|---|---|---|---|---|---|
| recorte-12 | firma_emisor | fija | 0.130,0.805,0.320,0.055 | 0.00064 / 0.03 | `arnes_geometria_insuficiente` |
| recorte-12 | firma_receptor | fija | 0.520,0.805,0.330,0.055 | 0.00148 / 0.03 | `firma_dudosa`, `arnes_geometria_insuficiente` |
| recorte-25 | firma_emisor | fija | 0.130,0.805,0.320,0.055 | 0.00099 / 0.03 | `arnes_geometria_insuficiente` |
| recorte-25 | firma_receptor | fija | 0.520,0.805,0.330,0.055 | 0.00285 / 0.03 | `firma_dudosa`, `arnes_geometria_insuficiente` |

**Hallazgo, y es el único abierto:** con el pie de la hoja fuera de la foto **no aparece
`recorte_fuera_de_encuadre` ni `recorte_por_escala`**, y el veredicto es
`EN_REVISION_HUMANA`, no `RECHAZADA`. La razón está en el propio diseño (regla 5 del
plan): §C denuncia el corte midiendo el **estiramiento del modelo afín**, y aquí el
modelo no se sostiene (`arnes_geometria_insuficiente`) — afirmar «la hoja está cortada»
desde una geometría inventada es justo lo que la norma prohíbe. Además, el recorte
desaparece de la foto y el detector de página renormaliza el resto, así que la caja
declarada cae sobre papel vacío (ratio 0,0006-0,0029, 20-50 veces bajo el umbral).

Lo que **sí** hace el sistema: la firma obligatoria queda `firma_pendiente` /
`firma_dudosa`, el banner dice «NO SE PUDO VERIFICAR · … FIRMA DE QUIEN RECIBE» y **no se
envía nada**. Es decir: el documento cortado no pasa, pero se nombra como *firma no
verificada*, no como *hoja cortada*. **Decisión pendiente del dueño:** si exige la
palabra «RECORTE» en pantalla (y `RECHAZADA`) aunque el modelo global no se sostenga,
hay que buscar una evidencia de corte que no dependa del afín — hoy por hoy el motor
prefiere callar antes que mentir por geometría.

## Overlay de revisión: por qué las dos cajas pintadas no eran `firma_emisor`

Anomalía abierta tras las corridas: en la pantalla del impreso sin firmar las cajas
medidas en DOM eran `left 12,02 % / top 79,35 % / 38,07 % × 8,65 %` y
`47,44 % / 78,75 % / 38,07 % × 8,65 %`, mientras el motor reportaba
`firma_emisor = 0,171,0,797,0,306,0,088`. Se resolvió con una corrida limpia en el
mismo A56 (import + DOM + consola en una sola sesión, `tamiz-overlay`):

| capa | campo | rect |
|---|---|---|
| **pintado en pantalla** | `campo_y3yywh` (fuente `ancla`) | 0,120,0,794,0,381,0,086 |
| **pintado en pantalla** | `campo_31dwbk` (fuente `arnes`, `rotulo_hermanado`) | 0,474,0,787,0,381,0,086 |
| candidato que NO gana | `firma_emisor` (fuente `arnes`, `recorte_guiado_por_caja`, delta 0,0162) | 0,171,0,797,0,306,0,088 |
| candidato que NO gana | `firma_receptor` (fuente `fija`) | 0,520,0,805,0,330,0,055 |

**No hay descuadre UI↔motor: coinciden rect a rect.** `cajasCampos` se alimenta de
`acta.evaluacionMolde.campos` (`ReviewView.tsx:468`), o sea del molde que **ganó** la
hoja, y para esta foto ganó un molde **creado dentro de la app** (ids `campo_*`,
rótulos «FIRMA DE QUIEN RECIBE:»), no `Recibo_de_pago.molde.json`. Los `campo_*` no
están declarados en ninguno de los tres archivos de molde del repo — viven en
`tamiz.moldeActivo.v1` del teléfono. `Recibo_de_pago` y `recibo_pago` sí declaran
`firma_emisor`, y también pasaron por la Fase 2 en esa misma sesión (las líneas
`[molde] tinta` están en el informe), solo que su evaluación no es la que se pinta.

**Consecuencia honesta para «comprobarlo por mí mismo»:** en el celular la Fase 2 se ve
como *caja pintada*, no como *palabra*. La única función que traduce
`recorte_guiado_por_caja` a texto legible es `detalleForense()`
(`apps/tamiz/src/lib/documento/ui/forense.ts:159`) y **no tiene ningún consumidor** en
`apps/tamiz/src` (verificado por grep) — es el estado ya registrado en CAMBIOS #49 y en
el comentario de `evaluacion.ts:147`. `insigniaUbicacion()` devuelve `null` para
`fuente:'arnes'`/`'fija'` no aproximadas, así que tampoco hay insignia. Mientras eso sea
así, la prueba en pantalla exige **forzar el molde** (`Recibo_de_pago`) antes de
importar la foto; con el catálogo tal como está, el impreso sin firmar lo gana el molde
de la app.

## Defectos del arnés que esta corrida destapó (ya corregidos)

- `esperarVeredicto` buscaba `REVISIÓN HUMANA` con regex sensible a mayúsculas: la
  pantalla real dice `NO SE PUDO VERIFICAR`, así que el banco reportaba
  «NINGUNO (timeout)» sobre un acta perfectamente resuelta. Ahora el regex cubre las
  cuatro frases del banner, sin distinguir mayúsculas, y **primero lee el `status` que
  el store vuelca en consola** (la palabra del motor, no la del CSS).
- 300 s de espera no alcanzaban: en el Chrome de escritorio del PC,
  `recibo-limpia3.jpg` tardó **5 min** entre import y primera línea de tinta. Presupuesto
  subido a 600 s y configurable con `--espera`.
- `Page.captureScreenshot` por CDP devuelve **negro** en Chrome Android; el
  `adb exec-out screencap -p` sí captura la pantalla real. Las capturas útiles son las
  `a56-pantalla-*.png`.
- Modo `--sin-adb` para ensayar el arnés contra un Chrome de escritorio antes de tener
  el teléfono (útil: así se descubrieron los dos puntos anteriores).

## Lo que NO se midió acá

La medición en Node con `@napi-rs/canvas` sobre la foto **cruda** (`scripts/entrega/
medicion-ancla-local.ts`) da otro marco de referencia: la app mide sobre el recorte
enderezado (1600×1406) y el lienzo crudo es 1600×2071, así que sus «0 reglas» no son
concluyentes. Solo el caso que sí disparó (`recibo-orig3`, regla en y=0,778,
delta 0,0822) es válido a pesar del marco equivocado. **Los números de este informe son
los del celular, que es el marco correcto.**

## Paso 7 del plan: el conteo que faltaba (medido en el A56)

Regla 7 del contrato = «`fuente:'arnes'` ⇒ nunca `ok`». El plan pedía entregar «N de M
firmas proyectadas habrían cerrado `ok`» para que el dueño decida con datos. Consolidando
los cinco informes de `scripts/resultados/ancla-local-a56-*.json` (13 campos de tinta
distintos, foto+campo como clave, última corrida gana):

| fuente | campos |
|---|---|
| `fija` | 7 |
| `ancla` | 3 |
| `arnes` | **2** |
| `referencia` | 1 |

Los 2 que la regla 7 toca:

| foto | campo | ratio / umbral | banderas | habría `ok` |
|---|---|---|---|---|
| recibo-orig3.jpg | `campo_31dwbk` | 0,0510 / 0,02 | `rotulo_hermanado`, `zona_proyectada` | **sí** |
| impreso sin firmar | `firma_emisor` | 0,0109 / 0,03 | `firma_dudosa`, `recorte_guiado_por_caja`, `zona_proyectada` | no (tinta bajo umbral) |

**1 de 2.** La muestra es chica (5 fotos, 13 campos) y no autoriza levantar la regla 7:
dice que hoy le debe una `ok` a la proyección por cada una que le debe al trazo. Queda
como dato para decidir, no como cambio — `universal-engine.ts` no se tocó por este punto.

## Lo que queda pendiente, en manos del dueño

1. **Hoja cortada:** decidir si exige la palabra RECORTE y `RECHAZADA` aunque el modelo
   global no se sostenga (Corrida 3). Hoy no se envía nada, pero se nombra «firma no
   verificada», no «hoja cortada».
2. **Que se lea en pantalla:** `detalleForense()` (`apps/tamiz/src/lib/documento/ui/
   forense.ts:159`) traduce `recorte_guiado_por_caja` a texto legible y **no lo consume
   ninguna vista** — verificado por grep, es el estado ya anotado en CAMBIOS #49. Sin eso,
   la Fase 2 se comprueba por consola o forzando el molde, no de un vistazo.
3. **Paso 7 del plan:** entregado arriba («1 de 2»), con la muestra chica que es.
4. **Fase 3** (discriminación de trazo en `rubrica.ts:80` / `perfil.ts:169` y re-arreglar
   `UMBRAL_TINTA_DEFAULT`): aplazada por el propio plan.

## Censo de la biblioteca del celular (el porqué del doble molde)

Volcado CRUDO desde el A56 con `scripts/entrega/molde-unico-a56.mjs --volcar` (CDP sobre
`adb forward tcp:9223`), archivo `scripts/resultados/molde-unico-a56-2026-12-05-17-14-12.json`
(216 KB, con el JSON completo de cada fila: es el respaldo, no un residuo). El molde
ACTIVO en localStorage era `Recibo de pago` · `recibo_pago` · 21 campos: el canónico.

| id de fila | nombre visible | `documento` | autoría | v | campos | anclas | anclas con `rect` | `geometriaRef` |
|---|---|---|---|---|---|---|---|---|
| `molde_56fcf42d667c88a8` | Recibo de pago | `generico/recibo_pago` | catálogo | 1.5.0 | 12 | 5 | **0** | 0 |
| `molde_95d6c2430ec63d4f` | Recibo de pago — real (A/B/C) | `generico/recibo_pago` | catálogo | 1.0.0 | 12 | 0 | **0** | 0 |
| `molde_rig_a56` | Recibo de pago (REC A · impreso, firmas vacías) | `generico/recibo_pago` | **operador** | 1.0.0 | 9 | 6 | **0** | 0 |
| `molde_4b901a658cddc984` | Comprobante de entrega — real (A/B/C) | `generico/comprobante_entrega` | catálogo | 1.0.0 | 10 | 0 | **0** | 0 |
| `molde_633dd0af483e3e29` | Comprobante de entrega del producto | `generico/comprobante_entrega` | catálogo | 1.5.0 | 10 | 6 | **0** | 0 |
| `molde_8c0e442498112ed6` | Acta E-14 Exterior (…Transmisión) | `acta_e14` | catálogo | 3.0.0 | 21 | 0 | **0** | 0 |
| `molde_863c900bc302eac6` | E-24 Cuadro de resultados | `generico/e24_cuadro` | catálogo | 1.2.0 | 14 | 0 | **0** | 0 |
| `molde_89721c8fe588b707` | E-22 Resolución de la Comisión | `generico/e22_resolucion` | catálogo | 1.2.0 | 10 | 0 | **0** | 0 |
| `molde_10f2d179e621b405` | E-26 Acta parcial del escrutinio | `generico/e26_acta_parcial` | catálogo | 1.2.0 | 42 | 0 | **0** | 0 |

Lo que dice la tabla, medido:

- **Tres filas del mismo recibo y dos del mismo comprobante.** Los ids son
  `molde_<hash16>`: la fila se claveaba por `checksum`, así que cada re-guardado de
  bytes distintos (cualquier edición en Studio) abrió fila nueva y dejó viva la vieja.
- **Ninguna fila de la biblioteca tiene una sola ancla con `rect`.** Con anclas sin
  coordenada, la Fase 2 no puede reubicar un recorte: `anclaLocal` no tiene de dónde.
  La mejora de #54 SOLO existía en el molde ACTIVO (localStorage), que sí trae 6 anclas
  con `rect` y 89 votos de `geometriaRef`. Por eso en pantalla no aparecía
  `recorte_guiado_por_caja`: ganaba una fila del catálogo, no la buena.
- **Las tres filas del recibo declaran `generico/recibo_pago`; el canónico declara
  `recibo_pago`.** Con la cadena completa eran claves distintas, y los nombres
  tampoco coinciden entre sí («Recibo de pago» / «Recibo de pago — real (A/B/C)» /
  «Recibo de pago (REC A · impreso, firmas vacías)»): **ni la regla por `documento`
  ni la por `nombre` las unía**, así que el router seguía recibiendo las tres. Este
  censo es lo que obligó a afinar la guarda: `claveDocumentoDe` toma desde hoy el
  **último segmento** del `documento` —el prefijo `generico/` es anaquel del
  catálogo, no papel— y el nombre normalizado queda como segunda puerta para los
  moldes que no declaran `documento`. Con esa regla las tres filas son UN papel y
  `guardarMolde` absorbe las dos viejas.
- `molde_rig_a56` es `meta.origen: 'operador'`: la protección histórica es lo único que
  impidió que el catálogo la borrara, y también lo que hace que **quede en manos del
  dueño** sacarla del teléfono (el catálogo no puede, el operador sí).
