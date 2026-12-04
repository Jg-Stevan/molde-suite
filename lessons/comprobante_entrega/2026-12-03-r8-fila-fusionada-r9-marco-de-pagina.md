---
id: "comprobante-entrega-geometria-2026-12-03"
plantilla: "comprobante_entrega v1.4.0"
tipo_documento: "comprobante_entrega"
condicion: "plantilla imprimible → hoja fotografiada y leída con el motor de campo (sidecar de texto, sin píxeles) + lote de 10 fotos reales del mismo formato con datos distintos + V1 en el verificador de Studio CON PÍXELES (warp + tinta), que es donde sale la trampa del eje x"
herramientas_usadas: ["fila", "faroDeFila", "bandaAdyacente", "aplicarFinura", "cotarColumna", "patron", "ancla_respaldo", "htr", "realce", "valor_rect", "votosAnclasRef", "pareceTextoImpreso", "detectarTrampas", "valorEsRotulo", "cota-bandas", "resolverRectRelacional", "aplicarRespaldos", "transformarNroDesdeCalle", "tokensRepetidos"]
version_motor: "rama feat/receta-comprobante-entrega · fixture comprobante_entrega_v2.molde.json v1.4.0 (checksum canónico 48417f9b2e5e…, Studio = repo)"
resultado: "fallo_robustez"
campos_fallidos: ["telefono", "numero_direccion", "piso", "departamento", "articulo", "numero_operacion", "fecha_entrega", "firma_comprador", "calle"]
metrica: { campos_sin_ancla_v1_1: 7, campos_relacionales: 11, anclas_v1_2: "11/11", votos_sidecar_autoria: 15, votos_sidecar_campo: 10, votos_publicados: 8, votos_por_hoja_lote: "9/11/8/8/7/10/10/7/8/8 (scripts/recetas/votos-por-hoja.ts, cero votos fuera del vocabulario)", refutaciones_externas_v6: "11 · de producto 2,3,8,9 · de número documentado 1,4,5,10 · límite escrito sin parche 6,7 · de reproducibilidad 11", solape_fantasma_t5: 0.5026, banda_colapsada: 0.004, errores_contrato: 0, meseta_calle: "0,012..0,028", meseta_articulo: "0,012..0,026", trampas_r11_lote: "0/10 en `ok` (el detector solo mira `ok`: `calle` tiene 2 lecturas más en requiere_revision que no evalúa)", mutaciones_cazados: "calle 0,03 lo caza detectarTrampas de puntaje-fotos (⚠ TRAMPA R11 en A-02, 50,0→58,3), NO T4; articulo 0,03 da T4 PASS con una hoja y FALLO con --lote", lote_scores: "A 75,0/50,0/83,3/41,7 · B 0,0/0,0/0,0 · C 50,0/41,7/58,3", v1_studio_v1_1: "A 41,7/33,3/33,3/25,0", v1_studio_v1_3: "A 66,7/58,3/66,7/41,7 · B 0,0/25,0/8,3 · C 50,0/50,0/66,7", v1_media_A: "33,3 → 58,4", trampa_horizontal_calle: "rutas separadas y medidas: lote headless con la cota antigua (x1 0,670) = 5/10 hojas con contenido de la columna vecina, 0 con la etiqueta escrita; V1 con píxeles = 2/10 con «NRO.» pegado. Con la cota publicada: 0/10", conteo_r11_canon: "articulo h 0,03 → 3/10 en ok (4/10 cualquier estado, arnés ON); h publicada 0,02 → 0/10 en ok y 1/10 en revisión (B-03)", trampa_horizontal_cerrada: "cotarColumna (banda [0,124..0,56366], 0,009 antes del centro del rótulo vecino 0,573) + patron anti-repetición en descripcion; `limpiar_valor` RETIRADO porque cortaba por palabra y destruía direcciones legítimas", v3_formato_no_documento: "arnés peso N/N y conf 1,00 en las 10 hojas de contenido distinto; la cota de columna cierra la fuga sin tocar el valor", v4_caja_sobre_el_trazo: "firma 488×79 px: 4,5% tinta y 97% presencia en la firmada · 0,0% y 0,0% en la sin firmar (misma caja)" }
---

## Problema observado

Seis fallos distintos, cada uno con su número, durante la autoría del comprobante de
entrega (todos con el motor real, `packages/scanner-core/molde/universal-engine.ts`,
solo lectura):

1. **Las anclas relacionales desaparecían en bloque.** La receta v1.1.0 —faros
   recortados a la celda de cada columna— perdió el ancla en **7 de 11** campos
   (`fuente: 'referencia'` + bandera `ancla_fuera_de_zona`, `:836`): teléfono, número de
   dirección, piso, departamento, artículo, número de operación y fecha de entrega. No
   era el matcher: `articulo` había quedado leyendo por fallback la etiqueta vecina
   «DATOS DE LA COMPRA» con una banda de `h 0,07651`.
2. **La caja de la firma encuadraba papel vacío** y, al corregirla «en la foto», cayó
   encima de texto impreso. La versión derivada del render (y 0,438..0,510) vivía ~0,07
   sobre la raya; la versión medida en coordenadas de foto
   (`{x 0,12, y 0,5435, w 0,42, h 0,0325}`) terminaba 0,0009 antes de SU raya y sin
   embargo tapaba «Al firmar el comprobante…» (y 0,536) y «IMPORTANTE:». T5 lo denunció:
   texto impreso dentro de una caja de tinta es la trampa R2.
3. **El paquete de votos del arnés cambió de tamaño según qué OCR se usó** para medir la
   misma foto: 15 rótulos votables con el sidecar de LiteRT (motor de autoría de Studio)
   frente a 10 con el sidecar del motor de campo; el fixture publicado cierra en 8.
4. **Un campo devolvió un dato inventado y quedó `ok`.** En la hoja a-02 el ancla `CALLE`
   casó con la palabra «Calle» del propio dato escrito («Calle N% N-N», dirección anonimizada aquí; y 0,2523) y no
   con el rótulo impreso (y 0,2391..0,2461): `normTxt` ignora mayúsculas, así que ambos
   son match textual PERFECTO y decide la posición contra `ancla.rect` (0,24845..0,25542)
   — con el papel corrido, el valor queda MÁS cerca que la etiqueta. La banda, anclada al
   pie del acierto, llegó a 0,2916 y barrió el centro de la línea impresa «DATOS DE LA
   COMPRA» (0,2915): `calle = "“DATOS"` con estado `ok` y `conf 0,73`. El daño se propagó:
   `numero_direccion`, que se completa desde la calle, quedó en
   `respaldo_obligatorio_ausente`.
5. **La misma clase de trampa estaba en otro campo y el respaldo la lavaba.** Con
   `articulo.finura.h` 0,03 (el alto de su celda), el lote devolvía en `ok` la etiqueta
   impresa de la fila siguiente: **3 de 10 hojas** — a-04 y b-01 entregaban `"Descripción:"`
   exacto y a-03 devolvía el artículo escrito con la etiqueta pegada al final (la banda
   llegaba hasta la línea de abajo). Y en el
   camino se encontró un segundo defecto, independiente de la geometría: un campo destino
   quedaba `ok` aunque el motor hubiera RECHAZADO su origen (`calle` en
   `requiere_revision` con conf 0,21 alimentaba `numero_direccion`, que salía `ok` con `15`
   sin evidencia propia). `endurecerLecturaInferida` (`:4645`) corre antes de
   `aplicarRespaldos` (`:4718`) y el sweep mira `r.fuente` mientras respaldos escribía
   `r.origen`, así que la bandera `valor_de_respaldos` (`BANDERAS_INFERIDAS` `:2579-2585`)
   no se emitía nunca: la inferencia se lavaba sola.
6. **La trampa del eje que nadie barre: el rótulo vecino DENTRO del valor, que solo
   aparece con píxeles.** V1 en el verificador de Studio (pestaña Verificación, las 10
   fotos reales, `warp ON` + `tinta bw ON`) mostró que `calle` devolvía la dirección con
   el mini-rótulo de la columna siguiente pegado en **2 de 10 hojas** (y en una de ellas el
   número duplicado). El tercer caso que se contó aquí —«en otra devolvía el encabezado
   impreso de la sección de abajo»— es de **altura**, no de ancho: aparece con
   `finura.h` 0,03 y lo reproduce el mutante de cota estrecha, así que pertenece a R11.
   Tres hechos lo explican:
   (a) el ancho de la columna lo cierra `faroDeFila` en el rótulo siguiente de la fila, pero
   en la hoja de referencia a-04 el OCR **nunca** lee «NRO.» (en a-01 lo devuelve como
   «HRO.»), así que el rótulo quedó en `filaSinMedir` y la banda se abrió hasta el borde de
   celda — x 0,124..0,670, que es «PISO»; (b) el generador LO AVISÓ en el informe
   («la columna cierra en el borde de la celda, no en el vecino») y el aviso se leyó como
   detalle, no como guarda; (c) ni `detectarTrampas` ni `cota-bandas.ts` podían verlo: con
   sidecar de texto la etiqueta «NRO.» vive en la LÍNEA DE RÓTULOS, por encima de la ventana
   `y` de la banda, y `valorEsRotulo` compara el valor entero y su extremo, nunca un token
   suelto del centro. Remedios publicables sin tocar el motor (R12): **cota geométrica** —
   `cotarColumna` limita `hastaX` al borde de la celda impresa declarada (0,56366), que cae
   0,009 antes del centro del rótulo vecino (0,573), y **guarda de forma** — `patron` rechaza
   el token repetido pegado (la línea duplicada que el OCR del navegador entregó en c-03).
   El primer remedio que se publicó fue `limpiar_valor` cortando en `NRO`/`PISO`/`DPTO` y se
   RETIRÓ el mismo día, refutado por el auditor externo: cortaba por palabra y destruye
   direcciones legítimas («Calle Piso Alto 123» → «Calle»). Con la cota cerrada, el barrido de
   las 10 hojas sale idéntico con y sin recorte, así que no defendía nada.

## Causa raíz

**El motor de campo agrupa la fila impresa en una sola línea OCR y `lineasEnFaro` filtra
por el CENTRO de la línea.** Medido en el sidecar de campo: «Número de Documento:
Teléfono:» (centro y 0,190, centro x 0,3633), «CALLE NRO. PISO DPTO.» (y 0,2625),
«Artículo: N.* Operación:» (y 0,3738), «AS Fecha de entrega» (y 0,5694). Un faro de
columna (teléfono: x 0,500..0,90554) no contiene el centro x 0,3633 → `lineasEnFaro`
(`:635-646`, con `FARO_MARGEN = 0,01`) devuelve **0 líneas** → `resolverRectRelacional`
(`:785`), que solo corre `buscarAncla` sobre esas líneas (`:819`, `:651` para la banda),
no tiene dónde buscar. El fallo 2 es el mismo error en eje Y: la geometría se midió en
un marco (render o foto cruda) que el motor no pisa, porque el motor evalúa sobre la
página normalizada. El fallo 3 es consecuencia de R8 más que del OCR:
`votosAnclasRef` (`:2829-2859`) exige **aparición única** (`oc.length !== 1 → continue`)
y **un voto por línea física**, así que en la línea fusionada los rótulos cortos se
canjean el asiento entre sí, y «CALLE» aparece 2 veces (etiqueta + lo impreso en el hueco)
y se cae del paquete.

**El fallo 4 no es del matcher, es de la altura de banda.** `finura.h` se declaró 0,03 —el
alto de la celda impresa— cuando el hueco real rótulo→raya es ~0,014: cualquier hoja con el
papel corrido hacia arriba desplaza la banda 0,016 de más y esta alcanza la línea de abajo.
Como la banda VIAJA con el ancla, una banda holgada convierte un ancla equivocada en un
valor falso verosímil; una banda ajustada convierte ese mismo error en vacío honesto. Las
palancas del ancla no separan los casos: `RADIO_DESAMBIGUACION` vale 0,3 (grueso para
0,014), `desambiguadores` exige contexto a ese radio y el contexto («Dirección de entrega»)
está a 0,02 de ambos, y `compilarPatron` (`:1553-1563`) ancla con flag `i`, así que ningún
patrón exige mayúsculas. T4 tampoco lo ve: en la hoja de referencia «CALLE» aparece UNA vez,
el duplicado es del papel corrido — esta trampa solo se ve corriendo el LOTE completo, con varias hojas.

**El fallo 5 son dos causas distintas que se tapaban entre sí.** Geometría: `articulo.h` era
el alto de la celda impresa, y la fila de abajo («Descripción:») cae a 0,026 del pie del
ancla en la hoja peor del lote — la misma lección de R11 en otro campo. Pipeline: los
respaldos trataban «el origen tiene texto» como «el origen afirmó el valor», y como el
registro de inferencia se escribía en otra clave (`origen` vs `fuente`) el endurecimiento
ya había pasado cuando llegaba el turno del respaldo. Ninguna de las dos se ve con una
sola hoja ni con la suite verde: los 22 tests previos usaban un origen `ok`.

## Qué funcionó / qué no

- ✅ `fila` + `faroDeFila` (`scripts/nuevo-molde.ts:79-113`): faro = celda ∪ rects
  medidos de los rótulos de la fila ∪ la línea OCR que los contiene; la banda cierra en
  el siguiente rótulo medido (`:109-111`) o en el borde de la celda si es la última
  columna. Resultado: **11/11 anclas**, todas con lectura, `erroresContrato = 0`.
- ✅ **Desactivar el hint de celda al medir el rótulo.** `buscarAncla` penaliza posición
  con `score *= 1/(1+3(dx+dy))` (`:253`): medido sobre la fila, `Teléfono:` sin hint da
  score **1**, y con la celda del vecino como `rectEsperado` da **0,5119**, por debajo de
  `ANCLA_SCORE_MIN = 0,72` (`:372`) → rechazada. Por eso `medirRotulo` (`:121-135`) pasa
  `undefined` cuando hay `fila`: la celda solo desempata (`ANCLA_COLUMNA_DX_MAX`, `:394`).
  Regla práctica: **con faro ancho, la celda no pontúa, solo desambigua.**
- ✅ La separación de columnas sin ensanchar el faro: la hace `textoEnRect` recortando
  por **centro de palabra** (`:1514-1517`), no la geometría del faro. Las dos columnas de
  la fila fusionada salen disjuntas del fixture (`documento` `w 0,385`, `telefono`
  arranca en x 0,385 y cierra en el borde de su celda).
- ✅ `limpiar_valor` **solo para EXTRAER con grupo de captura** (el prefijo de tipo de
  documento pegado al número, los palitos «|» del cuadro), nunca para recortar un valor por
  lo que crees que es un rótulo vecino. Semántica leída en el motor
  (`:1569-1581`): corre **antes** del `patron` (`:2070` vs `:2076`), devuelve
  `m[1] ?? m[0]`, y deja `valor_limpiado` — bandera que **no degrada** el veredicto (no
  está en `dictaminarCampo` `:1613-1639` ni en `BANDERAS_INFERIDAS` `:2579-2585`). Ojo:
  si la regex no casa, el valor pasa **igual y sin bandera** (`:1573`); la que exige
  forma es `patron`.
- ✅ `pareceTextoImpreso` (`scripts/validar-molde.ts:73-90`), el filtro que evita el
  **falso positivo de T5 con tinta manuscrita**: el solape de «AS Fecha de entrega» sobre
  la caja de la firma es **0,5026** (corte 0,5, `:319`) y su conf de LÍNEA es 0,82 — con
  el filtro por conf de línea no se separa. Lo que separa es pesar la confianza POR ÁREA
  de cada palabra: `AS` llega en conf 0,38 con caja de 237×40 px para dos letras, y la
  raya entra como tokens conf 0. El descarte se publica como detalle PASS (`:326/:335`),
  no silencioso. Vive por mutación: `scripts/trampas-molde.test.ts:241` (la rúbrica no es
  rótulo) y `:281` (una etiqueta impresa real sobre la caja sí cae); la suite completa
  pasa 28/28.
- ✅ **Cotar la banda BARRIENDO el lote (`scripts/recetas/cota-bandas.ts`), no deducirla.**
  La herramienta toma el ancla que el motor mide EN CADA hoja (`resolverRectRelacional`),
  arma la banda con `bandaDeLectura` para cada altura de 0,004 a 0,06 y clasifica la lectura
  en valor / vacío / trampa. La **meseta** es el tramo continuo de alturas limpias que
  además conserva el máximo de lecturas: `calle` 0,012..0,028 (8 lecturas) y `articulo`
  0,012..0,026 (4 lecturas) → publicados 0,022 y 0,02. El costo medido del recorte: A-04
  pasa de 50,0 a 41,7 y B-01 de 8,3 a 0,0, porque lo que se perdió eran lecturas inventadas.
  Antes de la herramienta, la cota de `calle` se había justificado con dos números que el
  barrido no sostiene («conserva las 9 lecturas» y «la etiqueta siguiente cae a 0,042»):
  eran de una hoja, no del lote.
- ✅ **Dos detectores de lote, uno por capa.** `puntaje-fotos.ts` → `detectarTrampas` sobre
  los valores en `ok` del runner; `validar-molde.ts --trampas --ref <página> --lote <glob>` →
  T4 con la banda REAL de cada hoja. OJO con el titular: `detectarTrampas` **solo mira `ok`**
  y `cota-bandas.ts` **solo barre el eje y**, así que «✓ sin trampas R11» NO significa
  «0 de 10 hojas con contenido ajeno» — con el lote de hoy `calle` tiene 2 lecturas más en
  `requiere_revision` que la herramienta no evalúa. El veredicto se cita con su condición
  (estado barrido + altura + arnés ON/OFF) o no es citable.
  El detector vive en `valorEsRotulo` (reutiliza `plegarDiacriticos` del repo), NO en
  `esFragmentoDeRotulo` (`molde/valor-relacional.ts:166`): esa función es ciega por diseño a
  rótulos con minúsculas —exige valor y línea sin minúsculas— y contra `"Descripción:"`
  devuelve `false`; está fijado como test refutatorio en `scripts/trampas-molde.test.ts` y
  el motor no se tocó. PROBADOR POR MUTACIÓN, con la atribución corregida tras la auditoría:
  `articulo.h` 0,03 da T4 **PASS con la hoja de referencia sola** y **FALLO con el lote**
  (`H1 · articulo: su banda (0.3305..0.3605) se traga el rótulo "Descripción:"`); en cambio el
  mutante de `calle.h` 0,03 **no** lo caza T4 — lo caza `detectarTrampas` de `puntaje-fotos.ts`
  (`⚠ TRAMPA R11` en A-02, score 50,0 → 58,3), y `trampas-molde.test.ts` fija la meseta a mano
  en vez de recalcularla. Suite: 34 pass / 0 fail.
- ✅ **Los respaldos ya no lavan una lectura que el motor rechazó** (`molde/respaldos.ts`,
  modo `sustituir_si_falta`): el destino hereda la falta de confianza del origen —
  `requiere_revision` + bandera `valor_de_respaldos` si algún origen no estaba en `ok`, `ok`
  + `respaldo_sustituye` si lo estaba. Dos tests nuevos en `respaldos.test.ts` (17 pass) con
  `numero_direccion` derivado de una calle en revisión (conf 0,21).
- ✅ Medir la caja en el marco de página (`entrada-referencia.ts` normaliza antes de OCR-ear):
  `valor_rect {x 0,115, y 0,445, w 0,4, h 0,055}`, publicado como offset desde el ancla
  (`zona {x -0,08, y -0,0728, …}`). El Δ que queda entre hojas reales (CALLE dy 0,01625,
  Descripción dy 0,01062) lo absorbe `holgura`, no la caja.
- ❌ Confiar en el sidecar de LiteRT de Studio para autorar: segmenta distinto y el faro
  tiene que cubrir lo que el motor de campo ve. En la misma foto cambió la cantidad de
  votos y la posición medida del rótulo de cierre.
- ❌ Dejar `finura.h` fuera: sin él, la banda mide `borde del faro − pie del rótulo` y con
  el papel corrido colapsa a `h 0,004` (score ~12 % en la primera pasada de V1). Es R2, ya
  estaba documentado y volvió a pasar.
- ❌ Heredar el `direccion` del render o del sentido del recibo. `fecha_entrega` venía con
  `"abajo"` y su banda (0,527..0,557 en a-04) caía ENCIMA de la frase impresa «Al firmar el
  comprobante…»: el lote entero (10/10) leía cadena vacía y el campo, siendo obligatorio,
  hundía el score. Medido en la hoja fotografiada, la fecha se escribe SOBRE la raya y la
  raya va DEBAJO del rótulo → el valor vive ARRIBA del ancla y `direccion` es `"arriba"`.
  Con la banda corregida el mismo lote lee el manuscrito en 5/10 hojas (el resto: hueco o
  trazo que el OCR de impresión no transcribe). El sentido NO se deduce del formato: se mide
  (R1/R9) y se comprueba leyendo, no mirando.
- ⚠ Para `"arriba"`, `bandaAdyacente` ancla la banda en el **techo del faro**, no en el
  rótulo medido (solo el pie viaja con él: `h = ancla.y − faro.y`, `medir-anclas.ts:88`).
  Por eso aquí `finura.h = 0` a propósito: con altura fija (0,052) la banda se pasaba por
  debajo del rótulo en a-02/b-01 y leía «Fecha de entrega» como valor; heredada, cierra
  siempre en el techo del rótulo y nunca se traga su propia etiqueta. El precio es que el
  techo es absoluto, así que la banda tiene que ser MÁS alta que el manuscrito (0,08 vs
  ~0,037) para aguantar el corrimiento del lote (rótulo medido entre 0,5078 y 0,5233).
- ⚠ **Suite verde no es autoría.** Los 28 tests de `scripts/trampas-molde.test.ts`
  corren contra un sidecar **derivado del propio molde** (`sidecarDe`, `:59-84`, declarado
  en el encabezado `:9-11`) — prueban que la guarda está viva, no que la geometría sea
  cierta. El fallo 2 de esta ficha salió únicamente al correr `validar-molde.ts --ref` con
  el sidecar MEDIDO; y la variante con caja en marco de foto, auditada contra el sidecar
  de LiteRT, dio T2 FALLO (8 campos) + T5 FALLO (la caja sobre «Al firmar el
  comprobante…») + T8 FALLO (hash ausente y 15 votos frente a 10).
- ❌ Auditar con un sidecar distinto del que se usó para medir: T8 compara `imagenHash`
  de forma **condicional** (`if (opts.ref.imagenHash && …`, `:416`) y el sidecar generado
  fuera de Studio no lo trae → la guarda de imagen queda inerte; solo el recuento de
  votos delata el cambio de hoja. Con el sidecar de LiteRT como `--ref`, el mismo auditor
  dijo T2 FALLO (8 campos), T5 FALLO y T8 FALLO — tres guardas vivas que se activan justo
  cuando la referencia es la equivocada.

## Recomendación para próximas plantillas

Antes de escribir un `spec.json` nuevo, fijar en el encabezado (ya está en
`docs/RECETA-MOLDE.md` R8/R9/R10, repítelo en la spec):

1. **La referencia se mide con el motor de campo** (Tesseract `4.0.0_fast` spa, PSM 3,
   lado 1600, margen 3 %, DPI 300) sobre **papel impreso fotografiado**, en el **marco de
   la página normalizada**, y el auditor corre `--ref` con ese mismo sidecar.
   `scripts/recetas/entrada-referencia.ts` arma ese preprocesado; `puntaje-fotos.ts`
   puntuía el molde sobre sidecars.
2. **Toda fila con varios rótulos lleva `fila`.** Faro = fila medida; banda = columna
   cerrada en el rótulo vecino. El generador avisa si un rótulo de la fila no se midió,
   si la banda queda < 0,02 o si se sale de la hoja (`clampRect`).
3. **Las cajas de tinta se derivan del rótulo medido en la página**, como offset, y se
   ajustan contra la banda de texto impreso más cercana (T5), no contra el render.
4. `limpiar_valor` se declara **junto** con `patron`: la primera limpia, el segundo
   obliga. Y declarar cualquiera de las dos apaga la guarda G-11 `valor_es_rotulo`
   (`:2086-2100`) — la banda queda cubierta solo por T4. MEDIDO AL CORRIGIR R11: G-11
   además **exige `campo.extraccion` con `modo !== 'rect'`**, y `nuevo-molde.ts` no emite
   `extraccion` para estos campos, así que en este molde la guarda está MUERTA de raíz —
   quitar el `patron` de `calle` no cambió una coma del resultado (verificado: mismo
   `“DATOS` en `ok`). Si se quiere la guarda en el motor, hay que declarar `extraccion`.
5. **El `direccion` de cada campo se comprueba LEYENDO el lote**, no mirando el formato:
   la banda declarada se proyecta sobre el rótulo medido de cada hoja (`bandaDeLectura` +
   `textoEnRect`) y se imprime lo que sale. Si sale vacío en todas, el sentido está
   invertido; si sale el rótulo propio, la banda se pasó (dejar `finura.h = 0` en
   «arriba» para que cierre en el techo del rótulo).
6. **La banda se dimensona al HUECO IMPRESO medido sobre el LOTE, no al alto de la celda
   (R11).** Correr `bun run scripts/recetas/cota-bandas.ts --molde <x>.molde.json --sidecars
   "<glob de páginas>"` y publicar una altura dentro de la **meseta** (tramo continuo sin
   rótulos declarados que conserva el máximo de lecturas): aquí 0,012..0,028 → 0,022 y
   0,012..0,026 → 0,02. Después `puntaje-fotos.ts` sobre todas las hojas y exigir
   `✓ sin trampas R11`, y `validar-molde.ts --trampas --ref <página> --lote <glob>`. Con una
   sola hoja la trampa es invisible: el duplicado que desplaza el ancla lo produce el
   corrimiento del papel, no el formato. Y la meseta NO manda sola: la acota el detector, que
   solo conoce los rótulos declarados, así que cuando la altura publicada queda fuera hay que
   leer los TEXTOS que la herramienta imprime antes de subirla — en `telefono` la altura con
   una lectura más (0,05) la ganaba la cabecera «Piso DPTO.» llegada corrupta («oOPTO.»).
7. **La columna se cierra con GEOMETRÍA declarada, no con texto (R12).** Cuando el rótulo
   vecino no se puede medir con fiabilidad —el OCR lo devuelve corrupto o lo inventa—, el
   borde derecho de la banda NO puede depender de esa medición: `cotarColumna` toma el
   mínimo entre el vecino medido y el **borde de la celda impresa declarada**, así que la
   cota es estable aunque el vecino no aparezca. El recorte por `limpiar_valor` queda como
   última línea de defensa y solo con grupo de captura, porque cortar por texto destruye
   dato legítimo (refutación confirmada: «Calle Piso Alto 123» → «Calle»). Y la trampa del
   token duplicado se cierra con `patron` — la MISMA firma de segmentación medida en la
   hoja—, no con un recorte.

## Auditoría externa (V6): qué cayó y qué aprendió la receta

Un agente sin contexto de la sesión leyó la receta, el generador y el fixture contra las
reglas del dueño y devolvió **11 refutaciones** (`REFUTADA PARCIALMENTE`). Cada una que era
cierta se corrigió en el producto, no solo en el texto:

| # | Refutación (ejecutada por el auditor) | Disposición |
| - | ------------------------------------- | ----------- |
| 1 | «Cada guarda está viva» es falso para `calle.zona.h`:_mutar a 0,03 no rompe T4_, y docs atribuía el grito del mutante al test equivocado | **Atribución corregida**: quien lo caza es `detectarTrampas` de `puntaje-fotos.ts` (reproducido: ⚠ TRAMPA R11 en A-02, score 50,0→58,3), no el bloque de meseta de `trampas-molde.test.ts:415-422` |
| 2 | `calle.limpiar_valor` recorta por palabra y **destruye direcciones legítimas** | **RETIRADO** del campo; la columna cierra con `cotarColumna` (R12). Tres direcciones honestas que el corte rompía quedaron escritas en la nota de la spec |
| 3 | `numero_direccion` devolvía la **segunda mitad** del par hifado en `ok` (A-01/A-03, conf 0,87/0,77) — violación de la regla 7: cortar un número es inventarlo | `transformarNroDesdeCalle` devuelve el par completo (`21-43`) y descarta la fecha (`2026-01`); +2 tests en `respaldos.test.ts` (17 pass) |
| 4 | b-02 mal contado en docs: decía «encabezado de la sección siguiente, conf 0,62» | Corregido con lo medido: `requiere_revision`, **conf 0,21**, y el valor son **dígitos de la fila del teléfono** (0,62 era el conf de `telefono` en esa hoja) |
| 5 | La columna «arnés» de §5 (13/13/10/14/16/9/10/10/13/11) no salía del único camino ejecutable | Reetiquetada con lo real **9/11/8/8/7/10/10/7/8/8** y quedó fijada en `scripts/recetas/votos-por-hoja.ts`, que además grifa que ningún voto salga del vocabulario declarado |
| 6 | T2/T8 **circulares**: el sidecar se imprime desde el propio molde ⇒ PASS tautológico; con `--ref` de otra hoja el molde FALLO | La asimetría queda **escrita** en la fila T6 de la tabla de trampas y en dos tests nuevos: el PASS contra la hoja generadora es auto-consistencia, y la vuelta real se prueba contra un sintético que declara `identificacion.anclas` |
| 7 | G-11 `esFragmentoDeRotulo` **muerta** (exige `extraccion`, el generador no la emite) y `descripcion` sin ninguna guarda | **Límite documentado, no parcheado dibujando cajas**: `descripcion` recibe `patron` anti-repetición, y el corte a media sílaba sigue sin guarda porque ni este molde ni `recibo_pago` declaran `extraccion` |
| 8 | `trampas-molde.test.ts:119` era **trivialmente cierto** (`expect([id,…][0]).toBe(id)`) | Aserción no trivial (`toHaveProperty`) + 4 tests nuevos de R12, incluido el que fija el límite del `patron` |
| 9 | `:247` usaba `RectNorm` sin importar (TS2304) y era **invisible**: `packages/scanner-core/tsconfig.json:36` excluye `scripts` y `**/*.test.ts`, sin tsconfig raíz | Import explícito + typecheck del directorio `scripts/` por separado |
| 10 | Contradicción de conteo entre docs («6/10») y spec/lesson («5/10») | Cifra única re-medida y replicada en los tres archivos |
| 11 | **No reproducible**: el spec hardcodea rutas absolutas a `Temp`, y el guardián de privacidad es lista negra (4 sha256 de cédulas) mientras un par nombre+documento ya vive en HEAD | Scripts portables por argumentos; la deuda de `main` y la debilidad del guardián se **reportan al dueño**, no se arreglan a escondidas en esta rama |


Lo que la auditoría **no**(refutó) y sigue en pie: T1–T8 en PASS, `✓ sin trampas R11` en las
10 hojas, y que la trampa del eje x solo se ve con píxeles.

## Saneamiento de lo transcrito del papel (2026-12-03, justo antes del commit)

Al grep-ear los ejemplos de dirección para documentar el límite del `patron` encontré valores del
papel del dueño escritos como si fueran inventados. Qué se comprobó y qué NO:

1. **Dos cadenas que yo había puesto como «ejemplo de límite»** —en `docs/RECETA-MOLDE.md`, en los
   `expect` de la guarda de forma de `scripts/trampas-molde.test.ts` y en un comentario de
   `respaldos.ts`— salieron literalmente de una hoja del lote (una manuscrita: el
   `numero_direccion` enmascarado de la corrida de Studio la delató por longitud y prefijo).
   Sustituidas por `Carrera 99 # 40-51` y `Calle 7 B # 21-43`, y el párrafo de V3 quedó sin
   direcciones: describe la FORMA de las dos hojas («una con calle nombrada, otra con carrera
   numerada»), que es lo que la regla necesita probar.
2. **Lo que sí es dato de muestra, y conviene escribirlo para no volver a asustarse:** los
   identificadores impresos del lote VAR A/B/C **no son de un particular**. Comprobado con hash
   contra lo que el motor leyó en las 10 hojas: son el nombre genérico de siempre, un documento
   correlativo de 10 dígitos y un teléfono de prefijo reserva — inventados para el papel de
   ensayo, y así viven en `scripts/entrega/estructura/src/gt-campos.mjs` y en los tests del arnés.
   No se transcriben aquí: el punto 3 de esta misma lista es la regla que lo prohíbe, y un lesson
   que se autoexime con «es de muestra» es exactamente como se filtró lo del punto 1.
   Por eso **se revirtió** la lista negra que les había añadido: castigarlos ponía el CI en rojo
   sobre fixtures que son sintéticos por diseño. Lo que sí se quedó en la guarda es lo que esa
   comprobación destapó (punto 4).
3. **La regla no depende de si el dato era falso.** Transcribir lo que dice el papel —aunque sea
   muestra— entrena el ojo para transcribir lo que no lo es, y el límite entre las dos cosas solo
   lo sabe el dueño. En docs, `nota` de molde y tests van FORMA y CONTEO, nunca el valor.
4. **Mejora real de la guarda, con prueba.** Su patrón de cédulas era
   `(?<![\d.])\d{8,10}(?![\d.])`: una cédula escrita con puntos de miles (`<documento_comprador>`) **nunca**
   lo pasa, porque el lookbehind/lookahead descartan la racha. Ahora se hashean también los grupos
   punteados/espaciados reducidos a dígitos (`candidatosDe`). Probado con número plantado: un
   archivo temporal con una cédula **inventada** escrita con puntos de miles (10 dígitos, prefijo
   imposible), + su hash metido en la lista → `✗ 1 infracción`; revertido el experimento,
   `✓ 0 infracciones`. No se copia el literal aquí: es justo la forma que la guarda debe cazar,
   y un documento verosímil en un markdown rastreado sería un falso positivo permanente de la
   misma guarda. La alternativa por ventanas de 3–6 tokens sobre los 563 archivos de texto
   NO se publicó: **20 s y 840 falsos golpes**, porque la semilla son líneas OCR
   con palabras comunes. Una guarda que grita 840 veces deja de ser señal.
5. **El primer barrido de verificación dijo «0 restos» y era mentira.** Llamaba a una función que no
   había importado y el `try/catch` que envolvía el `git show` se comió el `ReferenceError`: cero
   cadenas construidas, cero golpes, verde vacío. Mismo error que los tests que no probaban nada de
   la ronda #38: **un gate que no ejecuta nada aprueba todo**. Corregido con aserción explícita
   («si no leyó ninguna revisión, salgo 2») y bandera `--trace` que enseña qué archivo falló.
6. **Y la guarda tiene un alcance que no estaba escrito: solo ve lo rastreado.** Itera
   `git ls-files`, así que el papel con datos que vive fuera del índice le es invisible. Medido el
   mismo día al montar la vista de OCR crudo del editor: el PNG de referencia del molde
   `Recibo de pago` (`apps/molde-studio/uploads/a438696c….png`) está **relleno** —nombres, dos
   documentos de 8 dígitos, CIF, importe— y el CI estaba verde. No hay filtro a un tercero (el
   corpus del recibo es el lote de muestra del dueño) pero sí hay una lección de método: **V6
   protege la historia de git, no la máquina**, y la única comparación honesta de «Studio = repo»
   es por checksum del artefacto, no por buena voluntad. De paso quedó la deuda real del recibo:
   su molde en el repo no declara `identificacion` ni `paginasRef` (se dibujó sobre un render con
   datos, no se midió en papel) — es el siguiente documento que pasa por la receta.

Prueba de que borrar las cadenas no movió el molde: el fixture regenerado contra el verificado en
Studio difiere en **solo texto** (`campos[3].nota` y `campos[4].nota`); `zona`, `ancla.rect`,
`holgura`, `finura`, `patron` y `limpiar_valor` son idénticos campo por campo, y el motor no lee
`nota` en ningún camino (sólo la UI de Studio). checksum canónico del fixture final
`48417f9b2e5e…` (Studio = repo, medido con `PUT` + `GET`). Gates re-corridos sobre él: T1–T8 PASS
(T6 con la vuelta `N/A` ya documentada), `✓ sin trampas R11`, puntaje del lote IDÉNTICO (A
75,0/50,0/83,3/41,7 · B 0,0/0,0/0,0 · C 50,0/41,7/58,3), `bun test packages/scanner-core` 275
pass, `scripts/trampas-molde.test.ts` 34 pass, `respaldos.test.ts` 17 pass, typecheck de `scripts/`
limpio y privacidad `0 infracciones`.

**Cierre medido del susto.** Comparado contra los sidecars —sin imprimir el dato—, la dirección que
yo citaba como ejemplo está impresa en **a-01, a-02 y a-03**, sí, pero es literalmente la misma
cadena que el dueño tiene hardcodeada en su fixture sintético
`apps/molde-studio/scripts/test-faro-relacional.ts:352,375`, junto con `María López`, el documento
correlativo y el teléfono 555. El lote se imprimió CON esos datos de muestra: no hubo filtración de
un tercero. Lo que sí hubo es transcripción del papel hacia docs y tests, que es lo que la regla
prohíbe por costumbre y no por veracidad. Consecuencia operativa, comprobada con el mismo barrido:
la guarda no debe blacklistear esas cadenas (pondría el CI en rojo sobre fixtures sintéticos), y los
dos archivos de `main` que las contienen no son deuda de privacidad; deuda sería cualquier valor que
no esté ya en ese fixture.

Consecuencia operativa: el valor llegó a escribirse en los dos commits previos de la rama
(`18ae417`, `48fa15a`), así que la rama se **reescribió** —`git reset --soft f3b8f74` y un commit
nuevo `97e5d53`— antes de que existiera ningún push. Comprobado sobre el árbol del commit final con
`git grep`: cero ocurrencias de la cadena retirada (lo único que Casa `12-34` es un hash de
`bun.lock`). La orden del dueño es «que no quede ni un píxel de documento en la historia», y eso
aplica igual a una rama local que va a PR.

## Qué queda por refutar


- ~~Que la caja de la firma pise la raya impresa es deliberado.~~ **REFUTADO el
  2026-12-03 con el lote completo:** proyectando la caja desde el rótulo medido de cada
  hoja, las 7 sin firma (a-01..a-04, b-01, c-01, c-02) dan **0 candidatos dentro de la
  banda** (trazos ≤0,038) y las 3 firmadas (b-02, b-03, c-03) dan candidato con trazos
  2/2/1. El pie de la caja queda ~0,008 por encima de la raya, así que el trazo impreso
  ya no infla el ratio. Lo que queda vivo es el caso c-03: un lazo continuo con UN trazo
  no alcanza el piso de la casa (`RUBRICA_FIRMA_MIN_TRAZOS = 2`) y el campo queda en
  revisión humana, no en `DILIGENCIADO`.
- **La falsación está medida con `buscarRubrica` del arnés, no con el motor completo.**
  El arnés no pasa `altoRenglonPx` ni `rotulo` (los criterios estructurales del escalón,
  `universal-engine.ts:3696-3705`) y corre con `minTrazos` por defecto. La afirmación
  «firma vacía ⇒ no DILIGENCIADO» solo cierra cuando el mismo lote corra por Tamiz con
  el molde cargado (V2).
- **La referencia no es papel en blanco.** El sidecar de página se midió sobre la hoja
  «a-impreso-firmas-vacias-04» (formato impreso con los datos ya impresos), en contra del
  paso 2 del pipeline; por eso «CALLE» aparece 2 veces y se cae del arnés. La hoja en blanco
  SÍ está renderizada (`comprobante-blanco-288dpi.png`), pero su OCR salió vacío (`dims 0×0`)
  y sigue sin la foto real del dueño. Mientras tanto la defensa es T1 (votos ⊆ rótulos
  declarados, cero dato-variable) más T2/T8 contra la hoja medida.
- **El `--ref` del auditor es el sidecar de PÁGINA, no el de campo.** Falso negativo
  cazado al re-auditar: pasar `ref-campo-a01.json` (recorte 1200×1600, otro marco) llenó T2
  de «rect copiado de otro campo» y T8 de desplazamientos de 0,06. Con
  `campo-comprobante-a-impreso-firmas-vacias-04.jpg.ocr.json` — la hoja con la que se midió
  — T1–T8 cierran PASS (T4: 10 campos × 11 hojas).
- **Grupo B (todo a mano) puntúa 0,0 en el runner de texto.** Con el molde final: A
  75,0/50,0/83,3/41,7 · B 0,0/0,0/0,0 · C 50,0/41,7/58,3. No es geometría: son campos
  manuscritos que el OCR de impresión no transcribe y quedan `requiere_revision` con `htr`,
  y la fórmula del arnés solo cuenta `ok`. Cierra (o se refuta) en V2 con Tamiz y los
  píxeles, que es donde el `htr`/`realce` existe de verdad.
- **La vuelta de T6 sigue sin probarse con papel real.** Con los sidecars reales la
  corrida ahora da `en la referencia del OTRO papel: 0/2 anclas → no se identifica` (el
  comprobante NO se traga la hoja del recibo), pero el sentido inverso queda `N/A` porque
  `recibo_pago.molde.json` no declara `identificacion.anclas`. Y el molde sigue en
  `estado: validando`, sin entrada de índice de plantillas (regla 4 de `AGENTS.md`).
