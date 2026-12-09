# RECETA-MOLDE.md — cómo se autoriza un molde nuevo sin dibujar coordenadas

> Objetivo: que un documento nuevo (un papel que no existía en el repo) llegue a
> motor con la **misma precisión** que `recibo_pago`, sin que nadie pose un cajas a
> mano y sin memorizar nada del papel de prueba. Lo que se reutiliza del recibo no es
> su geometría: son sus **primitivas de resolución** (`buscarAncla`, faro,
> `ancla_relacional`, arnés de votos) y las **guardas** que ya costaron fallos medidos.
>
> Vive una receta ejecutable:
> `scripts/recetas/comprobante-entrega.spec.json` → `scripts/nuevo-molde.ts` →
> `packages/scanner-core/src/contract/__fixtures__/comprobante_entrega_v2.molde.json`.

## 0. Invariante

**Ninguna coordenada del molde se escribe a mano.** Todo `ancla.rect` y todo
`votosRef` lo mide el OCR de la app sobre la **hoja de referencia**
(`scripts/recetas/medir-anclas.ts` reutiliza `buscarAncla` + `ANCLA_SCORE_MIN`, o
sea el puntaje real del motor). Si el motor no ve el rótulo en la referencia, el
campo sale **sin rect** y en campo caerá a revisión — nunca se inventa posición.

## 1. Pipeline

| # | paso | comando / dónde |
|---|---|---|
| 1 | Plantilla imprimible en blanco (HTML del formato) | la que entrega el dueño |
| 2 | **Imprimir y fotografiar el papel en blanco** (con luz de campo, sin datos) | cámara del dueño |
| 3 | Sidecar OCR de esa foto **medido con el MOTOR DE CAMPO** (Tesseract `4.0.0_fast` spa, PSM 3, lado 1600) | `scripts/recetas/entrada-referencia.ts` (se corre en browser sobre la foto normalizada) → `<hoja>.campo.ocr.json`. El sidecar de LiteRT PP-OCRv6-Small que guarda Studio (`apps/molde-studio/uploads/<uuid>.ocr.json`) es solo CONTRASTE: ver **R10** |
| 4 | Receta `spec.json`: rótulos, celdas, relaciones, exigencia | `scripts/recetas/<documento>.spec.json` |
| 5 | Generar el molde | `bun run scripts/nuevo-molde.ts --spec scripts/recetas/<x>.spec.json --dom <geom-dom.json> --salida <x>.molde.json --informe <informe.md>` |
| 6 | Auditar trampas T1–T8 contra la referencia real | `bun run scripts/validar-molde.ts <x>.molde.json --sobre --trampas --ref <sidecar-página> [--lote <glob>] [--ref-otro <sidecar-otro-papel> --contra <molde-otro-papel>]` — el `--ref` es **el sidecar de PÁGINA de la hoja con que se midió** (R10/R11), no el recorte de campo; con `--lote` T4 audita el ancla medida por hoja |
| 6.5 | Cotar la altura de banda (`finura.h`) contra el lote | `bun run scripts/recetas/cota-bandas.ts --molde <x>.molde.json --sidecars "<glob de páginas>"` → meseta limpia por campo (R11); el número publicado sale de ahí, y las lecturas impresas se MIRAN antes de moverlo |
| 7 | Verificar (V1 Studio / V2 Tamiz) con **fotos reales llenas** | pestaña Verificación de Studio; Tamiz en campo |

**Dónde viven las entradas (reproducibilidad).** Ningún sidecar de hoja real se versiona
(regla V6 de `AGENTS.md`), así que `spec.referencia.sidecar` apunta al directorio temporal
de la máquina que autoró. En otra máquina los mismos gates corren pasando las rutas por
flag o por variable, con precedencia **FLAG > ENV > SPEC**. Lo que lee cada script, **leído
en el código** (refutado 2026-12-03: este párrafo atribuía las tres variables a los dos
scripts, y no es así):

| script | entradas de medición |
|---|---|
| `nuevo-molde.ts` | `--sidecar` / `MOLDE_REF` / `spec.referencia.sidecar` (`:257`) · `--dom` / `MOLDE_DOM` (`:270`, **sin** respaldo en el spec) · `--salida` **obligatorio** (`:478`, sin él sale con código 2 en vez de escribir en el directorio actual) · `--informe` |
| `validar-molde.ts` | `--ref` / `MOLDE_REF` · `--lote` / `MOLDE_LOTE` · `--ref-otro` / `MOLDE_REF_OTRO` · `--contra` (solo flag, `:538`). **No lee el spec**: sin `--ref` los checks que dependen de hoja salen `N/A` y el auditor lo dice en vez de aprobarlos (`:556`) |
| `cota-bandas.ts` · `puntaje-fotos.ts` | `--sidecars` o `MOLDE_LOTE` (`cota-bandas.ts:39`, `puntaje-fotos.ts:111`) |

`spec.referencia.sidecar_otro` **ya no existe**: no lo lee ningún script y hacía creer que
había una segunda hoja cableada en la receta.

**Identidad de la hoja de referencia.** Como el sidecar no se versiona, lo que sí se
publica es su hash: la hoja medida `a-04` (la que produce las cotas de este documento) es
`sha256 = fc7766e84971f4362a34d5484cbf588e09f20304d4da6339554a4ff5b9da2606`, 6.669 B. En
otra máquina, el primer paso es `sha256sum <sidecar>`. **Si no casa, la autoría NO es
reproducible ahí**: hay que re-medir la referencia con `scripts/recetas/entrada-referencia.ts`
sobre una foto propia (R10/R11) antes de tocar ninguna cota, porque las cotas son
numeros de ESE escaneo, no del formato.

Lo que sí es portable y publicado es el RESULTADO de esas mediciones: las
cotas, los conteos por hoja y las formas de los valores están escritos en las `nota` del
spec y en las tablas de este documento.

El paso 5 deja `erroresContrato = []` o no escribe: el generador corre el contrato
en seco y el informe trae score por ancla, Δ DOM-vs-OCR, colisiones y rótulos que no
votan.

## 2. Primitivas de la receta

| clave | qué declara | por qué |
|---|---|---|
| `rotulo` | el texto IMPRESO junto al dato | es el ancla; nunca el valor |
| `faro` | la **celda impresa** medida en el DOM (`getBoundingClientRect`); con `fila`, la fila MEDIDA | recorta el mapa de búsqueda; si el rótulo se repite, el faro desambigua |
| `fila` | los rótulos IMPRESOS de esa fila, en orden de lectura (no solo el del campo) | ensancha el faro a la fila y cierra la banda de columna en el rótulo siguiente: sin eso el OCR de campo, que fusiona la fila, deja el ancla fuera del faro (`scripts/nuevo-molde.ts:79-113`, ver **R8**). **No existe en el molde**: es del vocabulario de la receta |
| `holgura` | tolerancia de corrimiento del papel fotografiado, en el sentido de lectura | el faro es zona de **búsqueda**, no de lectura |
| `finura` | el `zona` del molde aplicado **después** de la banda: `x/y` offset, `w/h` tamaño FINAL (`0` = hereda) | hace la banda **ancla-relativa** (regla R2) |
| `que` | `zona` (banda geométrica) / `linea` (línea OCR más cercana) / `caja` (recuadro hueco detectado) | `zona` + `finura.h` es lo que sobrevive al papel corrido |
| `direccion` | `abajo` (valor bajo el rótulo) / `arriba` (valor sobre el rótulo) | geometría del formato — **se mide en la hoja, no se supone** (R9: aquí la fecha resultó ir DEBAJO del rótulo, al revés de lo que decía el render) |
| `orden` | `mas_cercano` \| `indice`: cuál candidato de la relación se toma (`nuevo-molde.ts:155`, sale como `relacion.orden` en `:413`) | N-ésimo fuera de rango → `relacion_sin_candidato`, jamás «el último que haya». NO es el `orden` de presentación de `apps/molde-studio/docs/FORMATO-MOLDE.md:58` |
| `patron` | forma del VALOR (`[0-9]…`, `.{5,}`) | rechaza basura y rótulos que colaron; el motor lo evalúa **anclado** (G-8) |
| `limpiar_valor` | regex de extracción aplicada **antes** del `patron` | la línea fusionada arrastra basura: el prefijo de tipo pegado al número, los palitos «\|» del cuadro. Semántica exacta abajo |
| `htr` | el campo es manuscrito | una lectura válida queda en **revisión**, no en `ok` silencioso |
| `realce` | reintentos de lectura con gris ampliado / contraste / Otsu × psm 7-8-13 | es clave del MOLDE (`campo.realce`, `universal-engine.ts:1985`) para manuscrito fino; bandera `realce_retry` (`:2022`); **no corre** si la zona salió `zona_vacia` (`:1986`) |
| `ancla_respaldo` | segunda grafía del rótulo (`Operación` si el OCR come el `N.º`) | banderazo `ancla_respaldo`, no fallo |
| `valor_rect` | caja de tinta (firmas) proyectada desde el rótulo medido | offset negativo si la raya va bajo el rótulo; medido en el papel (R9) |
| `tipo` | `texto` \| `firma` \| `presencia` \| `checkbox` | texto = OCR, los demás = TINTA (`:1342-1344`); además indexa la herencia (`umbralEfectivo`: `campo.umbral → herencia[tipo].umbral → 0,02`, `:1591-1596`) |
| `umbral` / `min_trazos` | densidad de tinta mínima / trazos mínimos | en campos de tinta alimentan el dictamen; `mf.trazos < min_trazos` → `trazos_insuficientes` + revisión (`:1865`); en texto alimenta `zona_vacia` |
| `identificacion` | ≥2 anclas que dicen «esto es ESTE papel» | gate previo a evaluar campos |
| `huella` | frases clave + franja | clasificación del documento |
| `respaldos` | derivar un campo de otro (`nro_desde_calle`) | celda angosta que el OCR no lee |
| `destacado` / `grupo` / `nota` | presentación y trazabilidad | `destacado` resalta el valor en Datos Variables de Studio (G-7) y `grupo` agrupa el checklist de Tamiz; `nota` escribe el POR QUÉ dentro del fixture, para que el molde se audite solo |

`htr` y `ancla_respaldo` ya estaban en esta tabla; lo que faltaba tras el
comprobante de entrega (2026-12-03) es `fila`, `limpiar_valor`, `realce`, `tipo`,
`umbral`/`min_trazos` y el bloque de presentación.

### Semántica exacta de `limpiar_valor` (leída en el motor, línea por línea)

`limpiarValor(valor, campo, banderas)` — `packages/scanner-core/molde/universal-engine.ts:1569-1581`.

- Corre **antes** de la validación: `dictaminarCampo` llama
  `valorFinal = limpiarValor(valorFinal, campo, base.banderas)` en `:2070`, guarda el
  resultado en `base.valor` (`:2071`) y **recién después** evalúa `cumplePatron`
  (`:2076`). Lo que ve el `patron` es el valor ya limpio.
- Sin la clave declarada, no-op (`:1570`). La regex se compila con flag `i` (`:1572`).
- **Si la regex no casa, el valor pasa IGUAL y sin bandera** (`:1573`). Es un
  *strip* de mejor-esfuerzo, no una exigencia: una `limpiar_valor` que en campo nunca
  casa es invisible. Lo que exige forma es `patron` — que corre después y, si falla,
  deja `patron_no_cumple` (`:2077`) y revisión cuando el campo es obligatorio
  (`:2080`). Regla: `limpiar_valor` limpia, `patron` obliga; declarar solo la primera
  no protege nada.
- Si casa, el nuevo valor es `m[1] ?? m[0]` (`:1574`): el primer grupo de captura si
  existe, si no, todo el match. La bandera `valor_limpiado` se empuja **solo si el
  texto cambió** (`extraido !== valor`, `:1575`) — un grupo que devuelve la cadena
  completa no deja rastro.
- Regex rota (lanza al compilar) → `limpiar_invalido` y valor intacto (`:1577-1579`).
  Ese es el único «invalid» que existe: **no** hay `limpiar_invalido` por no casar.
- `valor_limpiado` **nunca degrada el veredicto**: no está entre las banderas que
  revisa `dictaminarCampo` (`:1613-1639`) ni entre `BANDERAS_INFERIDAS` (`:2579-2585`,
  las que `endurecerLecturaInferida` `:2611` convierte en revisión). Es traza de
  auditoría — «esto vino recortado, no leído crudo» — no penalización.
- Efecto colateral que hay que saber: al declarar `limpiar_valor` (o `patron`) se
  **desactiva** la guarda antirrótulo G-11 `valor_es_rotulo` (`:2086-2100`, que además
  pide `extraccion` con `modo !== 'rect'`). El motor razona que la forma ya responde
  por el contenido; o sea, la regex queda como única defensa contra leer la etiqueta,
  y por eso la banda sigue cubierta por T4 del auditor.
- Para qué sirve, con los dos casos medidos en este papel (geometría, no contenido):
  (a) el prefijo de tipo de documento que la línea impresa pega al número — el grupo
  de captura deja solo el dígito; (b) los trazos del cuadro que el OCR de campo
  devuelve como palabra `|` dentro de las bandas angostas NRO./PISO.


## 3. Reglas duras (cada una sale de un fallo medido)

**R1 — La hoja de referencia es papel impreso FOTOGRAFIADO, no un render CSS.**
Calibrar contra el navegador fija geometría que ninguna foto reproduce. El Δ entre
el render y el papel medido en V1 fue ~0,02 vertical — suficiente para matar la
lectura (ver R2; R9 baja el número fila por fila y R10 fija qué OCR lo mide). El
render solo sirve como **contraste** (`--dom`): si el OCR mide
más de `DELTA_DOM_MAX = 0.005` de diferencia, gana el OCR y el informe lo avisa.

**R2 — La banda de lectura debe nacer del rótulo medido, no del borde del faro.**
`bandaAdyacente` (`packages/scanner-core/molde/universal-engine.ts:651`) con
`direccion: 'abajo'` devuelve `h = faro.y + faro.h − (ancla.y + ancla.h)`: el borde
inferior del faro es **absoluto** y el pie del ancla es **medido**. Si el pliego
fotografiado cae 0,019 más abajo que la referencia, ese resto se come y la banda
colapsa a 0,004 — fue exactamente el score ~12 % de la primera pasada de V1.
Remedio dentro de la receta (el motor no se toca): `finura.h` fijo, que
`aplicarFinura` (`:740`) aplica como **tamaño final** sobre la banda. La banda viaja
con el rótulo y la geometría relativa del papel queda intacta.

**R3 — Faro = celda + `holgura`** (o la **fila** medida + `holgura` cuando hay `fila`,
R8). La búsqueda del ancla corre sobre las líneas del
faro (`lineasEnFaro`, con `FARO_MARGEN`), así que el faro tiene que cubrir el rótulo
aunque el papel se corra; pero **no** es la región de lectura (eso ahora lo fija
`finura`). Ampliar el faro hacia el sentido de lectura es gratis desde R2.

**R4 — Cero memoria de documento (regla 6 del dueño).** Los votos del arnés tienen
que ser rótulos declarados (`vocabDeRotulos`) y ningún rótulo puede parecer dato
variable (`sospechaDeDatoVariable`: fechas, documentos, importes). Un molde que votó
con un número de documento «NN.NNN.NNN.NNN» funciona en el papel de prueba y muere en el siguiente.

**R5 — La altura de la banda no toca la etiqueta de abajo.** Con `finura.h` fijo, la
banda puede estirarse hasta el rótulo de la fila siguiente y leer la **etiqueta ajena**
como valor. Se acota contra la referencia real: T4 comprueba que ninguna línea que
case con un rótulo declarado cae dentro de la banda de otro campo. Números del
comprobante: hueco impreso 0,0219 → banda 0,019 (nombre/documento/teléfono), 0,022
para la fila CALLE/NRO./PISO/DPTO. y Artículo/N.º Operación, 0,075 para la caja
multilínea de Descripción.

**R6 — Manuscrito se declara, no se finge.** `htr: true` (la fecha escrita sobre la
raya — y la raya va DEBAJO del rótulo, medido en R9): el OCR de impresión no es motor
de letra a mano. Una lectura correcta queda en `revision` — honesto — en vez de un `ok`
que nadie revisó, y `realce` le da reintentos antes de rendirse (`:1984-2034`).

**R7 — Exclusividad en los dos sentidos.** `identificacion.anclas` con `minimo ≥ 2`:
el molde tiene que identificar SU hoja y NO identificar la hoja del otro formato
(avance), y el otro molde tiene que NO identificar esta (vuelta). Un molde sin
`identificacion` no opina (`evaluarIdentificacion → null`): T6 lo reporta FALLO, no
PASS, y la dirección sin probar queda escrita como «no se probó».

**R8 — El OCR de campo fusiona la fila impresa en UNA línea: faro = FILA, banda =
COLUMNA cerrada en el rótulo vecino.** Medido sobre el sidecar de campo de este
papel: «Número de Documento: Teléfono:» (centro de línea y 0,190, centro x 0,3633),
«CALLE NRO. PISO DPTO.» (y 0,2625, x 0,0866..0,8422), «Artículo: N.* Operación:»
(y 0,3738), «AS Fecha de entrega» (y 0,5694). Cuatro filas impresas que el motor ve
como cuatro líneas. La mecánica: `lineasEnFaro`
(`packages/scanner-core/molde/universal-engine.ts:635-646`) conserva una línea solo
si su **CENTRO** cae dentro del faro (más `FARO_MARGEN = 0,01`, `:619`), y
`resolverRectRelacional` (`:785`) llama `buscarAncla` **únicamente** sobre esas
líneas (`:819`). Un faro recortado a la columna de Teléfono (x 0,500..0,90554) no
contiene el centro x 0,3633: el faro devuelve **0 líneas**, el ancla no aparece y el
motor cae al arnés con `fuente: 'referencia'` + `ancla_fuera_de_zona` (`:836`) —
revisión por diseño, nunca lectura inventada. Coste medido con la receta sin `fila`
(v1.1.0) contra el sidecar de campo: **7 de 11 campos relacionales perdían el ancla**
(teléfono, número de dirección, piso, departamento, artículo, número de operación,
fecha de entrega); `articulo` además leía por fallback la etiqueta vecina «DATOS DE
LA COMPRA» (banda h 0,07651). Con `fila` (v1.2.0): 11/11 ancla encontrada y con lectura.

El arreglo dentro de la receta (el motor no se toca): `fila` declara los rótulos de
la fila y `faroDeFila` (`scripts/nuevo-molde.ts:79-113`) hace el faro = **unión** de
la celda ∪ los rects medidos de cada rótulo ∪ el rect de la LÍNEA OCR que los
contiene, y recién después `ampliarFaro(..., holgura)`. La banda de lectura cierra en
el siguiente rótulo de la fila — `orden.find((h) => h.rect.x > anclaRect.x + 0,005)`
(`:109-111`) — o en el borde de la celda si es la última columna. Con un solo miembro
en `fila`, `fila` solo ensancha el faro y **respeta la `finura.h` declarada**
(`:279-306`). Dos consecuencias que hay que saber:

- **La separación de columnas no la hace el faro** (que ahora es compartido por toda
  la fila): la hace `textoEnRect`, que conserva una palabra solo si su **CENTRO**
  cae en el rect (`universal-engine.ts:1514-1517`; la LÍNEA basta que intersecte,
  `:1513` — el generador cita `:1512`, que cae dentro del cálculo de intersección),
  más la banda cerrada en el rótulo vecino. Medido sobre el fixture:
  `documento_comprador` toma `zona {x 0,02454, w 0,385}` desde el pie del rótulo y
  `telefono` arranca exactamente donde termina (`{x 0,385, w 0,40154}`) y cierra en el
  borde de su celda (faro `x 0,119 + w 0,78654 = 0,90554`). Dos campos leídos de la
  MISMA línea fusionada, con lecturas disjuntas — y la frontera no está dibujada: es
  la x del rótulo vecino, medida (`hastaX`).
- **Con un faro ancho, el rótulo se mide SIN sesgo de celda.** `buscarAncla`
  penaliza la posición: `score *= 1 / (1 + 3 * (dx + dy))` (`:253`). Medido con
  `buscarAncla('Teléfono:')` sobre la fila: sin hint → score **1**; usando como
  `rectEsperado` la celda del VECINO → score **0,5119**, por debajo de
  `ANCLA_SCORE_MIN = 0,72` (`:372`) → rechazada; con su propia celda → 1 y por
  `solo_textual` (`:283`, desplazamiento ≤ `ANCLA_TEXUAL_DESPLAZAMIENTO_MAX = 0,3`,
  `:384`). Por eso `medirRotulo` (`scripts/nuevo-molde.ts:121-135`) pasa `undefined`
  como hint cuando hay `fila`: la celda **solo desempata** entre apariciones
  (`ANCLA_COLUMNA_DX_MAX = 0,1`, `:394`, aplicado en `:299`), no pontúa.
- Efecto secundario sobre el arnés (R4): con la fila fusionada, `votosAnclasRef`
  (`:2829-2859`) exige aparición ÚNICA (`oc.length !== 1 → continue`) y **un voto por
  línea física**, así que los rótulos que comparten fila se canjean entre sí y el
  paquete se achica — ver R10 para la cuenta medida.

**R9 — Todo rect de tinta se mide en el MARCO NORMALIZADO DE LA PÁGINA de la hoja
fotografiada: ni en el de la foto cruda, ni en el render CSS.** Es la hermana geométrica
de R10 y cuesta lo mismo ignorarla. Hay tres marcos distintos y solo uno es el que
evalúa el motor:

- **Render CSS** (`--dom`): la línea «Firma del comprador o autorizado» termina en
  y 0,51411 y el bloque en 0,51885 (`comprobante-blanco.dom.json`). Sirve de contraste,
  no de origen (R1).
- **Foto cruda**: en una foto donde el pliego ocupa ~0,58 del ancho, todo el papel
  llega corrido y comprimido; una y leída ahí **no es comparable** con la que el
  motor resuelve. `scripts/recetas/entrada-referencia.ts` normaliza primero (eje + quad
  + deskew, con las constantes de `packages/scanner-core/molde/ocr-pagina.ts:18-28`)
  y ese marco normalizado es el de la referencia. De una hoja real a otra el cabezal
  cae distinto (medido con el motor de campo entre dos fotos: CALLE dy 0,01625,
  Descripción dy 0,01062) — eso lo absorbe `holgura` (R2/R3), no la caja.
- **Página normalizada**: el rótulo de cierre queda en y 0,508..0,530 (`ancla.rect`
  publicado: y 0,5178) y la frase impresa «Al firmar el comprobante…» arranca en 0,536.

El fallo medido por no mirar el marco: la caja de firma declarada en coordenadas de foto
`{x 0,12, y 0,5435, w 0,42, h 0,0325}` parecía perfecta contra su raya (terminaba
0,0009 antes) pero en el marco de página caía **ENCIMA** de «Al firmar el comprobante…»
y de «IMPORTANTE:» — texto impreso dentro de la caja de tinta, la trampa R2 exacta que
T5 existe para cazar, y T5 la cazó. La caja corregida, medida en página, es
`valor_rect {x 0,115, y 0,445, w 0,4, h 0,055}` → franja de escritura 0,445..0,50:
toma el renglón, se corta antes de la columna de la fecha (0,563) y antes de su propio
rótulo, y viaja como **offset desde el ancla** (`zona {x -0,08, y -0,0728, w 0,4,
h 0,055}` en `ancla_relativa`), que es lo que la hace sobrevivir al corrimiento.

Lo que queda **deliberado y por refutar**, escrito en el molde: la caja pisa la raya
impresa. Es distinto del fallo del recibo (allá la raya se leía como trazo y la caja
estaba mal cortada); acá lo que se prueba es si una caja que incluye la raya infla el
ratio de tinta de una firma vacía. Las fotos de «firmas vacías» del grupo A son de
quien falsifica, no de un papel limpio: si el detector de tinta dice «hay firma» sin
trazo, la caja se sube y esto se re-escribe.

Dos consecuencias de operación: (a) el `direccion` también se mide — en este papel la
fecha va **ARRIBA** de su rótulo (`fecha_entrega.direccion: "arriba"`: la raya de cerrar
va debajo del rótulo y la fecha se escribe sobre la raya) y la firma va arriba del suyo,
al revés de lo que sugería el render; medido leyendo el lote (R11), no mirando el formato. (b) Con sidecar de texto no hay píxeles: `rectTintaEfectivo`
(`:1154`) y el ratio de tinta no se computan fuera de la app y los campos de tinta
nunca salen `ok` en una corrida de script — `scripts/recetas/puntaje-fotos.ts` lo
anuncia en cabecera. Su verificación real es V2 (Tamiz) y V4 (recortes).

**R10 — La referencia de autoría la mide el MOTOR DE CAMPO, no el motor de autoría ni
el navegador.** El sidecar que consume `scripts/nuevo-molde.ts` tiene que ser el OCR
que Tamiz va a correr sobre papel fotografiado: Tesseract `4.0.0_fast` idioma `spa`,
PSM 3 (`apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:4,56,66,134`), con el
preprocesado de página (`packages/scanner-core/molde/ocr-pagina.ts`):
`LADO_MOTOR = 1600` (`:18`), `MARGEN_FRAC = 0,03` (`:24`), `DPI_PAGINA = '300'`
(`:28`), y el eje que decide `normalizarPagina` sobre la IMAGEN (perfil de
proyección, `packages/scanner-core/molde/perfil.ts`, `gradosDeEje`): el motor **ya no
sondea orientación** — el sondeo de 4 vientos se retiró el 2026-12-09 por orden del
dueño (`docs/CAMBIOS.md` #76), la hoja entra derecha y el sentido lo gira el operador
desde el acta (`rotarFoto`). Lo que `--giro auto` elige en
`scripts/recetas/puntaje-fotos.ts` es una hipótesis de encuadre del propio script, no
la conducta del campo: con una foto al revés, sus números son optimistas. La entrada lista para correr eso en browser es
`scripts/recetas/entrada-referencia.ts` (exporta `normalizarPagina` + esas constantes
+ `lineasDesdeBlocksTesseract`); para puntuar un molde sobre sidecars ya medidos,
`scripts/recetas/puntaje-fotos.ts`. Por qué no el motor de autoría: LiteRT
PP-OCRv6-Small **segmenta distinto** de lo que el campo va a ver, y el faro tiene que
cubrir lo que el motor de campo ve. Medido sobre la MISMA foto con la MISMA receta:
15 rótulos votables con el sidecar de LiteRT frente a 10 con el del motor de campo (el
fixture publicado cierra en 8 tras re-medir la hoja en el marco de página, R9). Causa concreta,
contra `votosAnclasRef`: «CALLE» aparece 2 veces (etiqueta + valor impreso) y por
aparición única no vota; «Teléfono:», «NRO.», «DPTO.», «Artículo:» aparecen una vez
pero pierden el asiento de la línea fusionada ante un rótulo más largo; y las
variantes declaradas «No. Operacion» / «N.9 Operación» no aparecen ninguna vez (se
declararon para el caso de que el OCR las produzca, no como voto). El auditor tiene
que correr `--ref` con EL MISMO sidecar con que se midió, porque T8 compara
`imagenHash` y su chequeo es condicional
(`if (opts.ref.imagenHash && ...)` en `scripts/validar-molde.ts`): un sidecar
producido fuera de Studio no trae hash y la guarda de imagen queda **inerte**, de modo
que solo el recuento de votos te avisa de que cambiaste de hoja. Y el `--ref` tiene que
ser el sidecar de **página** de la hoja con la que se midió (aquí
`campo-comprobante-a-impreso-firmas-vacias-04.jpg.ocr.json`): los sidecars de **campo**
(`ref-campo-*.json`, recorte 1200×1600) viven en otro marco y T2/T8 se llenan de falsos
«rect copiado de otro campo». La hoja en blanco renderizada del paso 2 sirve para ver el
formato, no como referencia medida: su OCR salió vacío (`dims 0×0`), y medir la referencia
sobre una hoja ya rellenada mete valores como anclas potenciales (R4) — por eso los VOTOS
son solo rótulos impresos y cada rect se comprueba contra la frase impresa (T2/T8).

**R11 — La altura de banda se dimensona al HUECO IMPRESO barrido contra el LOTE.**
Cuando el valor escrito empieza con la misma palabra que el mini-rótulo («CALLE» /
«Calle N% N-N» (dirección del ejemplo, aquí anonimizada), `buscarAncla` tiene DOS candidatos con match textual perfecto
(`normTxt` compara sin mayúsculas y `compilarPatron` añade flag `i`, así que ni `patron`
ni una regex distinguen los casos) y decide la posición contra `ancla.rect` con
`score *= 1/(1+3(dx+dy))` (`universal-engine.ts:253`). El hueco rótulo→raya es ~0,014 y
el lote se corre ±0,02, así que en algunas hojas el valor cae MÁS cerca del rect
plantilla que el propio rótulo: el ancla aterriza en el valor y la banda se desplaza hacia
abajo con él. Medido en a-02 con `finura.h` heredado de la celda (0,03): la banda quedó
0,2616..0,2916 barrió el centro de la línea impresa «DATOS DE LA COMPRA» (0,2915) y el
campo devolvió `“DATOS` con estado `ok` — un dato inventado pasando por lectura (regla 7
violada). Ninguna palanca del ancla lo arregla: `desambiguadores` vive a radio 0,3
(`RADIO_DESAMBIGUACION`) y no separa 0,014, y T4 con una sola hoja no lo ve porque en la
hoja de referencia (a-04) «CALLE» aparece UNA sola vez.

Lo que sí separa es la altura, y **la altura se mide, no se deduce**:
`scripts/recetas/cota-bandas.ts` barre `finura.h` de 0,004 a 0,06 sobre TODOS los sidecars
del lote, con el ancla que el motor mide en cada hoja (`resolverRectRelacional().ancla_rect`)
y la misma banda que arma `aplicarFinura` (`bandaDeLectura`); por altura cuenta
lecturas / vacíos / trampas. La **meseta** es el tramo continuo de alturas que están limpias
de rótulos Y conservan el máximo de lecturas del lote:

| campo | meseta medida (10 hojas) | publicado |
|---|---|---|
| `calle` | 0,012 .. 0,028 · 8 lecturas | 0,022 |
| `articulo` | 0,012 .. 0,026 · 4 lecturas | 0,02 |
| `nombre_comprador` | 0,010 .. 0,026 · 8 lecturas | 0,019 |
| `documento_comprador` | 0,010 .. 0,030 · 8 lecturas | 0,021 |
| `telefono` | la altura con 8 lecturas limpias es 0,05, y la octava NO es un teléfono: es la cabecera impresa «Piso DPTO.» que el OCR devuelve corrupta («oOPTO.») | 0,021 (7 lecturas) |

Regla operativa: **banda = hueco impreso + ~0,008, y el número sale del barrido del lote,
nunca del alto de la celda ni de una hoja.** La fila de `telefono` es la segunda mitad de la
regla: la acota la pone el detector, y el detector solo conoce los rótulos DECLARADOS del
molde — una etiqueta de cabecera no declarada se cuela como valor. Por eso la herramienta
imprime los textos reales (`pub h` vs `meseta h`) cuando la altura publicada queda fuera:
hay que MIRARLOS antes de mover el número, porque ganar una lectura comprándosela a una
etiqueta corrupta es exactamente lo que R11 prohíbe.

Y como el defecto es invisible en una hoja, lo cazan DOS herramientas de lote:

- `scripts/recetas/puntaje-fotos.ts` → `detectarTrampas` compara cada valor en `ok` —crudo
  y sin puntuación en los bordes, porque el OCR pega `“` al token— con todos los rótulos
  declarados del molde (`etiqueta`, `ancla.texto`, `ancla_respaldo`, `huella.frasesClave`,
  `identificacion.anclas` + variantes) mediante `valorEsRotulo`, y la misma función usa
  `cota-bandas.ts`. **No** usa `esFragmentoDeRotulo` (`molde/valor-relacional.ts:166`): esa
  guarda es ciega por diseño a rótulos con minúsculas —exige valor y línea sin minúsculas—,
  así que contra `"Descripción:"` devuelve `false`; está refutado como test en
  `scripts/trampas-molde.test.ts` y el motor no se tocó. Imprime `⚠ TRAMPA R11` o
  `✓ sin trampas R11`.
- `scripts/validar-molde.ts --trampas --ref <hoja> [--lote <glob|dir>]` → T4 audita el ancla
  MEDIDA por hoja (`resolverRectRelacional`) y su banda real, no el rect guardado.

**R12 — la misma trampa en el eje que nadie barre (V1 con píxeles, 2026-12-03).** El
barrido de `cota-bandas.ts` mueve `h`; el ANCHO lo fija el generador cerrando la columna en
el rótulo siguiente de la fila (`faroDeFila` → `hastaX`). En la hoja de referencia a-04 el OCR
NUNCA lee «NRO.» (en a-01 lo devuelve como «HRO.»), así que el rótulo quedó en `filaSinMedir`,
el informe lo dijo —«rótulo(s) de la fila no medidos»— y el «siguiente» pasó a ser el vecino
más lejano que sí se midió: cerraba en «PISO», x 0,670, y la banda se tragaba la columna
entera de «NRO.» con su valor. Con sidecar de texto eso es invisible: la etiqueta «NRO.» vive
en la LÍNEA DE RÓTULOS, por encima de la ventana `y` de la banda. Con píxeles el recorte de
campo fusiona esa línea dentro de la banda y `calle` devolvía `… NRO. 21-43` en 2 de 10 hojas.
Re-medido con arbitraje (2026-12-03), separando las dos rutas: en el **lote headless** con la
cota antigua, **5 de 10 hojas** traen contenido de la columna vecina dentro de `calle` y
**ninguna con la etiqueta escrita** — el centro de la fila de rótulos cae entre 0,0004 y 0,0111
SOBRE el borde `y0` de la banda, por eso el sidecar no la muestra; la etiqueta pegada y el
duplicado de línea de c-03 son de la ruta de **píxeles**. Con la cota publicada: **0/10 con
fuga**, margen de 0,015 a 0,025 hasta el rótulo vecino y de 0,022 a 0,029 hasta su valor. Lo que
esta nota afirmaba antes —«otras 2 sin etiqueta porque el OCR la leyó «BRO»»— **no es
reproducible**: «BRO» no aparece en ninguna de las 10 hojas (la degradada real es «HRO.» en a-01,
conf 0,20), y el encabezado `DATOS DE LA COMPRA` (1 hoja, `ok`, 6 caracteres) es trampa de
**altura**, no de ancho: aparece con `finura.h` 0,03 y la reproduce el mutante de cota estrecha.
`detectarTrampas` no lo ve porque la etiqueta está
EN MEDIO del valor: `valorEsRotulo` mira el valor entero y sus extremos, nunca un token suelto
del centro.

Dos guardas, y **ninguna fija un valor** (las dos son geometría del papel o forma del dato):

1. **GEOMÉTRICA y de fondo — `cotarColumna` (`scripts/recetas/medir-anclas.ts`).** La columna
   NUNCA pasa del borde de la celda impresa declarada: 0,56366, que cae 0,009 antes del centro
   del rótulo vecino (0,573 medido en la hoja). El vecino sin medir ya no puede abrir la banda
   porque el techo no depende de él. Es cota que CIERRA: un vecino medido más acá del techo
   sigue mandando. Con `limpiar_valor` quitado, el barrido headless de las 10 hojas sale
   IDÉNTICO (mismo valor, mismo estado) — o sea que la geometría sola sostiene la columna.
2. **GUARDA DE FORMA — `patron` anti-repetición.** `^(?!(?:.*)(\S{3,})[ \t]+\1(?:[ \t]|$)).{4,}$`
   rechaza un valor con un token de ≥3 caracteres repetido pegado. Medido en una hoja del lote
   (el dato personal no se transcribe aquí, solo la forma): el OCR del navegador entregó la
   línea de valor duplicada token a token — 10 tokens en pares de largo 7,7,2,2,1,1,5,5 — y el
   campo salía `ok` con la dirección escrita dos veces. LÍMITE declarado por honestidad: es
   última línea de defensa, no la cota. En la re-verificación con píxeles de v1.4.0 esa misma
   hoja salió limpia y `ok`, porque la duplicación del OCR no es reproducible entre corridas;
   puede que el `patron` no llegue a dispararse nunca sobre este lote. Lo que cierra la columna
   es la geometría del punto 1. Y el límite MEDIDO de la guarda: es tropiezo ADYACENTE, no copia
   de línea entera — «Carrera 99 # 40-51 Carrera 99 # 40-51» sigue siendo valor válido. No se
   estrechó más porque hay direcciones reales que repiten palabra: «Calle Piso Alto 123»,
   «Calle Nro. 15», «Calle El PISO 4».

**LO QUE SE RETIRÓ (refutación del auditor externo, 2026-12-03).** Hubo un tercer remedio,
declarativo: `limpiar_valor = ^((?:(?!\s*NRO\b|\s*PISO\b|\s*DPTO\b)[\s\S]){4,})`, que cortaba el
valor en el primer rótulo vecino de la fila. Destruye dato legítimo — «Calle Piso Alto 123» →
«Calle», «Calle Nro. 15» → «Calle», «Calle El PISO» → «Calle El» — porque buscaba la PALABRA y
en una dirección de verdad esas palabras son el nombre de la calle. Una vez cerrada la cota
geométrica no defendía nada: solo podía dañar. Regla que deja: **un corte por texto es la
última línea de defensa, nunca la primera, y antes de publicarlo hay que escribir EN UN TEST la
dirección honesta que rompe.**

Lección de receta: **el `aviso` del generador es una guarda, no un detalle**. «rótulo(s) de la
fila no medidos» avisa de que la columna de ese campo no puede cerrar en el vecino; la cota lo
cierra al borde de la celda. Y V1 con píxeles no es un trámite: es el único sitio donde esta
clase de trampa aparece — el barrido headless dio verde durante toda la sesión sobre la misma
hoja que en Studio fugaba el número ajeno.

PROBADOR POR MUTACIÓN (`scripts/trampas-molde.test.ts`), con la atribución corregida — cada
mutante lo caza la herramienta que dice el nombre:
con `articulo.h` 0,03 **T4** pasa con una sola hoja (la de referencia, donde «Descripción:» cae
lejos) y **falla al añadir el lote** — `H1 · articulo: su banda (0.3305..0.3605) se traga el
rótulo "Descripción:"`. El mutante de `calle` estirado a 0,03 NO lo caza T4: lo caza
`detectarTrampas` en el barrido (`⚠ TRAMPA R11`, `“DATOS` es trozo del rótulo declarado). El
molde publicado (0,022 / 0,02) calla en las 10 hojas, con el costo honesto de que a-02 y b-01
pasan de un dato inventado en `ok` a vacío.



| # | guarda | mutación que la prueba (`scripts/trampas-molde.test.ts`) |
|---|---|---|
| T1 | votos ⊆ rótulos declarados, cero dato-variable | voto con valor del papel / ancla con fecha |
| T2 | cada ancla resuelve en SU etiqueta | rect copiado de otro campo, dos campos a la misma etiqueta, campo de tinta sin rect |
| T3 | rótulo duplicado desambiguado | mini-rótulo dos veces en el mismo faro |
| T4 | banda con tamaño, sin su rótulo, **sin el rótulo del vecino** | quitar `finura` + celda=rótulo; estirar `finura.h` a 0,05; clon del propio rótulo dentro de la banda; estirar `articulo.h` a 0,03 con `--lote` (PASS con una hoja, FALLO con el lote: R11) |
| T5 | faro contiene el ancla, nada se sale de la hoja, la caja de tinta no se come el rótulo | faro que deja fuera el rótulo (`trampas-molde.test.ts:227`); caja de firma sobre SU rótulo (`:234`); con `fila` declarado sigue cazando R2 (`:281`) |
| T6 | exclusividad entre formatos | el «otro papel» es el mismo; molde sin `identificacion`; `--contra` sin `--ref-otro` (→ N/A, no PASS). **Asimetría cerrada el 2026-12-03**: `recibo_pago.molde.json` no declaraba `identificacion.anclas` (era anterior a la clave), así que contra él la VUELTA no se podía ejecutar y T6 solo alcanzaba PARCIAL. Hoy declara 7 anclas medidas en las 4 hojas del lote y las dos direcciones son ejecutables; el test que antes asertaba PARCIAL ahora aserta PASS y sigue cayendo si el recibo se identificara en el papel del comprobante |
| T7 | contrato + huella + identificación coherentes | quitar frases de la huella; `meta.resumen.campos` con campo fantasma |
| T8 | `paginasRef` corresponde al sidecar auditado | hash de otra hoja; voto quitado |
| R12-a | la columna de una fila con rótulo NO medido no pasa del borde de la celda | `cotarColumna` con vecino en 0,670 → debe dar 0,56366 y quedar < 0,573; vecino más acá del techo → manda el vecino; rótulo a la izquierda del ancla → nunca es «el siguiente» |
| R12-b | `calle` no carga corte por texto (destroys dato legítimo) y su `patron` rechaza el token repetido pegado | `expect(calle.limpiar_valor).toBeUndefined()` + las 6 direcciones honestas que deben seguir siendo válidas y la línea duplicada de c-03 |

**R13 — El faro cotiza por el CENTRO DE LA LÍNEA, y un `ok` de la fila vecina lo caza el
cotejo, no T4 (receta v2.4 del recibo, 2026-12-04).** Dos mitades, ambas medidas hoja por hoja:

1. **El centro de la línea manda.** `lineasEnFaro` (`universal-engine.ts:781`) descarta una
   línea OCR cuyo CENTRO cae fuera del faro (+`FARO_MARGEN` 0,01). Con el OCR de campo fusionando
   la fila (R8), el centro no es el del rótulo: medido en el arnés, la línea fusionada del concepto
   está en cx 0,469 (a-03) y 0,483 (a-02), y la de `forma_pago` en 0,435, contra faros que cerraban
   en 0,29. Resultado: `candidatosDeAncla` encuentra el rótulo (score textual 0,857, holgadamente
   sobre el corte 0,72) y el campo sale `ancla_no_encontrada` igual — el diagnóstico miente, porque
   no es que el rótulo no esté, es que su FILA no entró. Ya estaba documentado para `datos_emisor`;
   la cota de la regla es: **abre el faro en X hasta cubrir el centro de la fila fusionada, y
   comprueba el centro medido, no el rect del rótulo.** Para `forma_pago` la salida buena fue otra:
   `que:'linea_del_rotulo'` (R2/F3a) hace que el faro solo desambigúe y la banda sea la fila.
2. **`que:'zona'` puede dar `ok` leyendo la fila de abajo, y T4 lo deja pasar.** La banda de
   `forma_pago` (y 0,744..0,766) rozaba la fila de la fecha (0,761..0,773): en 2 de las 3 fotos el
   campo cerró `ok` con conf 90 % / 89 % y el valor era LA FECHA precedida de la raya de firmar.
   Geométricamente la banda era impecable — tamaño, sin su rótulo, sin el del vecino —, así que
   T4 dijo **PASS con 10 campos relacionales × 5 hojas auditadas** (no fue un verde vacío: la
   guarda corrió y no tiene manera de saber que el texto de abajo no es el valor de arriba).
   Lo denunció `scripts/empresa/verificar.ts` contra la verdad de terreno:
   `REGLA 7 — inventados: 2`, precisión 81,8 %. Con la relación de fila: 0 inventados, 100 %.
   De ahí la parte de la regla que no es geometría: **la receta se audita en las dos direcciones**
   — `validar-molde --trampas` para el mapa y el cotejo contra la verdad para la lectura. Un `ok`
   sin verdad operativa se cuenta como «ok sin verdad» y tampoco aprueba.

Y la condicionante que obliga a medir dos veces: **el arnés y los sidecars de la app son mundos de
lectura distintos** (el arnés es PSM 3 sin warp ni OCR por recorte). Medido el mismo lote: la fila de
«La suma de» produce **0 candidatos** fuzzy en el arnés sobre las tres fotos y casa con score **1,000**
en los sidecars de la app. Para no calibrar una cota contra geometría que el gate no va a ver,
`verificar-impresos.ts` acepta `--volcar <dir>` y vuelca SUS líneas. Regla práctica: cota ajustada
contra sidecar de la app = cota a re-medir con `--volcar` antes de publicarla.

**R14 — Una primitiva nueva se paga con medición neta antes de escribirse: «valor DEBAJO»
dio 0 lecturas y no se implementa (receta v2.4 del recibo, 2026-12-04).** Quedaron hojas
declaradas vacías porque su valor impreso va DEBAJO del rótulo y `linea_del_rotulo` no lo
alcanza. La candidata era `que:'valor_debajo'`: banda = primera línea inferior al rótulo, con
guardia de solape (la línea válida no arranca antes del borde derecho de la etiqueta). Medida con
las primitivas existentes, sin tocar el motor, sobre los dos mundos:

| mundo | líneas bajo el rótulo | pasan la guardia | **netas** (no leídas ya) |
|---|---|---|---|
| sidecars de la app (4 hojas) | 85 | 25 | **2** |
| arnés (3 fotos) | 44 | 14 | **1** |

Las 3 netas caen a **0** con exigir una sola de las condiciones mínimas de cualquier banda: que la
línea esté a una fila del rótulo (dy ≤ 0,04 ≈ 1–3 alturas de línea) o que caiga dentro del
`zona_busqueda` declarado. Son además las tres el mismo campo (`forma_pago`), con x0 0,69–0,74 y
dy 0,16–0,50 — **9 a 45 alturas de línea** bajo la etiqueta —, y recaen justo en las hojas donde
`linea_del_rotulo` **sí lee**: no rescatarían nada, abrirían una **segunda banda competidora** sobre
un campo ya resuelto, que es la clase de `ok` que R13 acaba de cazar.

La guardia tiene **zona muerta real**: todo solape mide ≤ −0,064 (sidecars) o ≤ −0,086 (arnés) y
todo pase ≥ +0,037 / +0,039, así que el barrido de tolerancia 0 / 0,01 / 0,02 / 0,05 devuelve
**39 pasantes en los cuatro valores** (0,1 → 54; 0,15 → 72). No hay corte intermedio que afinar: se
cae la versión barata de «subir la tolerancia y listo».

Regla: **medir el delta neto contra el lote antes de escribir la primitiva**, y si alguien la
implementa igual, no puede nominalizarse como lectura — el motor debe emitir
`valor_debajo_fuera_de_faro`, `valor_debajo_distancia_de_fila`, `valor_debajo_linea_de_rotulo` y
`valor_debajo_segunda_banda` con `requiere_revision` obligatorio (regla 7 del dueño: jamás `ok`).

Lo que se queda en la receta es el límite del papel, no una cota: **en este impreso el hueco bajo la
etiqueta de la forma de pago lo ocupa la fila de la fecha, no un valor.** La prueba es simétrica —
las hojas honestamente vacías (A-01, A-03, a-01, a-03) dan **0** líneas pasantes: su única línea
inferior arranca con gap −0,105…−0,135 y abre en otro rótulo declarado. Un campo que se declara
vacío porque el papel no tiene dato ahí es la salida correcta, no un fallo a reparar.

**R15 — Un veredicto se niega con bandera NOMBRADA, y la densidad de tinta no afirma si el
fondo de la caja no es papel (motor v3.6.0 + arnés del recibo, 2026-12-04).** Dos cosas del mismo cuerpo:

1. **La guarda de banderas no puede filtrar por tipo.** `falsosOk()` del arnés revisaba solo
   `tipo === 'texto'`, así que una firma en `ok` con cualquier bandera negadora pasaba verde: el
   gate de #49 tenía la puerta abierta por el lado que no miró. Hoy la comprobación de banderas
   corre para CUALQUIER tipo, y el conteo separa campos de hojas (`N campos en M hoja(s)`) con
   detalle `carpeta/archivo → campo[banderas]` — un solo número tapaba cuál.
2. **La tinta se mide sobre la banda que deja el rótulo y se cree solo si el fondo es papel.**
   Medido en las 13 cajas de firma del banco: densidad de banda 0,047–0,063 sobre `ok` en un papel
   rotulado «firmas vacías», y el negro crudo del fondo de ESA banda es 0,553 y 0,971 — frente a
   0,000–0,081 en las cajas que sí caen sobre papel (fotos) y 0,007–0,041 (escaneados). El
   binarizador adaptativo llama «trazo» a todo lo oscuro cuando media caja es sombra de hoja o
   escritorio: fuera de papel, la densidad no mide rúbrica. La salida es
   `requiere_revision [firma_fuera_de_papel]`, jamás `ok` (regla 7), y el corte
   (`PISO_NO_PAPEL = 0.5`) se publica con su margen medido (6,8× por debajo, 0,053 por encima),
   no como calibración.
   **Para quien arma un molde no hay nada que declarar**: la guarda vive en el motor
   (`medirFondoZona`, importada por los tres caminos que pueden cerrar una firma en `ok` —
   presencia, posición proyectada y escalón de tinta) y corre sola sobre cualquier campo
   `tipo:'firma'`. Lo que la receta sí exige es leerla: la caja sale `requiere_revision` con la
   bandera nombrada y la tarjeta muestra «Fondo de la banda» (`negro_banda`), así que un `ok`
   ausente en una hoja con pie sobre la mesa NO es un regresión del molde sino la guarda diciendo
   que ahí no hay papel que afirmar.

Lo que NO sirve, medido en la misma tanda: la geometría contra la caja de papel detectada por
Otsu (`fuera`) — vale 1,00 en la hoja 01 y −0,00 en las 02/03, justo donde está el falso ok, porque
Otsu fusiona escritorio claro con papel. Antes de escribir una guarda de posición hay que
comprobar que el detector de papel distingue en el LOTE, no en la hoja que motivó la duda.

**R16 — Una firma se ancla al RÓTULO DE ROL, nunca al nombre del firmante (medido en las actas
del corpus, 2026-12-04).** El molde E26 del banco del dueño ancla **18 campos de firma** en **3
nombres de persona** (`$.campos[24..41].ancla.texto`, seis rutas por nombre); el molde electoral (banco retirado 2026-11-29) tenía **1**
ancla con nombre y **falta en 1 de las 3 hojas de su página** — es dato de ese acta, no rótulo del
formato. Dos fallos en un solo gesto: viola la regla 6 (el día que firma otra persona, 18 campos
se quedan sin ancla) y viola V6 (un nombre particular escrito en un archivo versionado, «ni como
ejemplo»). Por eso ese molde **no se puede llevar a `__fixtures__` tal cual**: vive fuera del repo
y el censo de `git ls-files` no lo ve.

La alternativa existe y está medida en las mismas hojas: los rótulos de rol son anclas exclusivas y
estables — `SECRETARIO S DE LA` aparece en las **6** páginas de E26 con σ≈0, `MESA`, `ZONA`,
`LUGAR`, `PAIS` y `CONSULADO` en las del electoral retirado. Lo que hay que declarar es eso: el campo `firma_*`
ancla en el rol impreso (o en la estructura de la fila) y el nombre pasa a ser VALOR leído, no
faro. Una ancla que solo aparece cuando el papel ya está diligenciado no es una ancla del molde.

**R17 — Un molde de acta entra al repo PASANDO por `scripts/recetas/sanear-molde.ts`, no
copiándose a mano (2026-12-04).** La regla 6 prohíbe el dato del papel, pero un acta real está
hecha de datos del papel: copiar su molde a `__fixtures__` es versionar nombres. La herramienta
resuelve el problema por construcción y con un criterio que no es una lista de nombres prohibidos
(eso sería memoria invertida): **todo lo que ancla tiene que ser palabra de formulario**. Hace
cuatro cosas y nada más:

1. **Re-ancla al rótulo de rol medido** (`FAMILIAS[familia].rol`, id → frase) y fija la caja con
   `x_absoluto`, que es lo que deja de depender del nombre. La geometría se mide contra el sidecar
   del lote; los sidecars NO se versionan (V6), se generan en Temp.
2. **Retira lo que no puede ser rótulo**: una ancla no rotularía pasa a `zona_fija` con la caja
   resuelta (el campo sigue existiendo, deja de buscar texto del papel) y un `patron` que es un
   valor transcrito se genérica (`\d{1,4}`) o se borra.
3. **Declara `identificacion` con anclas exclusivas medidas en la página 1** — sin eso el motor no
   clasifica el acta, y el filtro contra el sidecar es lo que impide inventar un rótulo.
4. **Se auto-chequea y no escribe si protesta**: camina SOLO los huecos donde puede haber papel
   (anclas, votos, desambiguadores, `nota`, `etiqueta`, `nombre`, `descripcion`, `meta.*`,
   `layout.reglas[].etiqueta`) y rechaza cualquier cadena del molde de entrada que reaparezca en
   la salida fuera de una ancla, más los errores de contrato. El log enmascara (conteos y
   longitudes, jamás valores).

Es **punto fijo**: correrla sobre su propia salida no cambia un byte. Eso es lo que fija
`scripts/recetas/sanear-molde.test.ts` junto con «toda ancla versionada está en la rotularía»,
así que reintroducir un nombre a mano rompe el gate. El vocabulario vive en un solo
sitio (la receta); la guarda general `verificar-dato-personal.mjs` no lo duplica — y conviene saber
su hueco: construye la lista negra desde el GT del recibo/comprobante y busca forma de nombre
**mixto**, de modo que un APELLIDO IMPRESO EN MAYÚSCULAS de un papel sin GT no lo ve. Para las
actas, la guarda de forma es esta receta con su test.

**R18 — Un faro solo vale en el marco donde se midió (medido sobre las actas, 2026-12-04).**
Los moldes E26/E14 del banco (retirado 2026-11-29) traen ventanas de búsqueda de `h` 0,0046–0,0122 (una línea de la
página normalizada de la app, que endereza por quad). Corridos en el arnés —PSM 3 sobre la foto
sin warp ni OCR por recorte— **ninguna ancla casa**: el centro de la misma etiqueta cae a
|Δ| p50 0,10–0,35 del sitio declarado, y el ajuste por hoja da pendientes 0,03–0,94 con cortes
+0,12 a +0,44. Eso no es ruido del molde, es que la foto tiene margen de escritorio y la página
ocupa otra fracción del canvas. Consecuencia práctica, y es la que duele: **un `ok/42` en el arnés
no dice que el molde esté mal**; tampoco un `0/42` lo absuelve.

Lo que NO es la salida, medido el mismo día: quitar los `rect` del fixture. El mismo molde electoral sin
ventanas lee **5/21 y 1/21** campos en las 4 fotos reales (vs 0/21 con ellas) — confirma la causa —
pero las cuatro hojas caen en `RECHAZADA` con `falso_rechazo`: sin faro, `buscarAncla` toma otra
aparición de la palabra, el campo sale `sin_lectura` sobre papel obligatorio y el desenlace rechaza
un papel válido. Abrir los faros hasta absorber 0,35 de Δ sería solaparlos todos.

Lo que sí: la cota del faro se declara **en el marco donde se va a leer**. Para las actas eso hoy
es la app (sidecars del motor de campo, R10) y ahí el saneado rinde igual que el original;
calibrarlas contra el arnés exige o warpea como la app, o medir los faros desde el OCR del arnés y
decirlo en el molde. Pendiente nombrado (tarea #59), no improvisado.

**T5 no cae por tinta leída como texto (consecuencia de R8/R9).** Con el faro ancho de
R8, la caja de una firma puede cubrir una línea que el OCR de campo reporta con

confianza — medido en la referencia de campo: «AS Fecha de entrega» llega con conf de
LÍNEA 0,82 y la palabra «AS» (la rúbrica) con conf 0,38 en una caja de 237×40 px para
dos letras; la raya impresa de firmar llega como tokens conf 0; los bordes del cuadro
como «\|» y «]». El solape de la línea sobre la caja era **0,5026** (> el corte de 0,5
en `scripts/validar-molde.ts:319`): sin filtro, T5 denunciaba como «caja que se come un
rótulo» una caja que pisa la raya impresa, que es precisamente como va declarada (R9).
La guarda exige además que la
línea parezca IMPRESA — `pareceTextoImpreso` (`:73-90`) pesa la confianza POR ÁREA de
cada palabra (`CONF_PAROLA_IMPRENTA = 0,5` en `:43`, `FRACCION_IMPRENTA = 0,6` de área
en `:45`, token con <2 alfanuméricos nunca cuenta como imprenta, `:86-87`) y, si el
sidecar no trae palabras, asume IMPRESA (`:75`): prefiere un falso positivo a regalarse
la trampa. El descarte queda visible como detalle PASS
(`fantasmas`, `:326/:335`), no silencioso. Vive por mutación:
`scripts/trampas-molde.test.ts:241` (rúbrica y trazos sobre la caja NO son rótulo
impreso) y `:281` (una etiqueta impresa real sobre la caja sigue fallando).

**T8 solo es guarda de imagen si el sidecar trae `imagenHash`.** El chequeo es
condicional (`if (opts.ref.imagenHash && …`, `scripts/validar-molde.ts:416`): un sidecar
producido con el motor de campo fuera de Studio no lo lleva y lo que sigue cazando el
cambio de hoja es el contenido/hash de votos (`trampas-molde.test.ts:339`). Documentado
en R10: audita contra el sidecar con el que mediste, y si no hay hash, mira el recuento
de votos.

**La hoja del test no es la hoja de autoría, y el verde de la suite no prueba geometría.**
En `scripts/trampas-molde.test.ts` el sidecar es SINTÉTICO y se DERIVA del molde auditado
(`sidecarDe`, `:9-11` y `:59-84`: cada rótulo declarado aparece impreso justo donde el
molde dice, conf 1 por palabra) — es el diseño honesto para que el test dependa de la
guarda y no de un papel, y para que ningún dato entre. Pero un molde geométricamente malo
y consistente consigo mismo pasa las ocho trampas contra esa hoja. Por eso el paso 6 del
pipeline corre `--ref` contra el sidecar MEDIDO, y el contraste está medido: la suite dice
PASS sobre el v1.2.0 publicado, pero la variante con la caja de tinta en coordenadas de
foto, auditada contra el sidecar de LiteRT, dio **T2 FALLO (8 campos) + T5 FALLO + T8
FALLO**. Suite verde = guardas vivas; `--ref` real = autoría.

**Criterio de calidad del auditor:** cada guarda se demuestra **viva** — desactivarla
rompe al menos un test. Un cheque que no puede fallar no aprueba nada (ese fue el
hallazgo de la auditoría anterior, y por eso T6 dijo `N/A` durante una ronda entera).

## 5. Verificación

0. **V0 — precondición de la referencia:** antes de leer un solo score, confirmar que
   el sidecar con que se generó y se auditó es el del **motor de campo** sobre papel
   fotografiado (R10) y que la hoja es la EN BLANCO del paso 2. Un `--dom` de navegador
   o un sidecar de LiteRT invalida la ronda: los números salen bien y no significan nada.
1. **V1 — Studio** (pestaña Verificación, lote de fotos reales): score por campo,
   `estado`, `fuente`, `ancla_rect` medido vs declarado, crop forense.

   MEDIDO en las 10 fotos reales con `warp ON` + `tinta bw ON`, molde **v1.3.0** (score del
   verificador, que sí tiene píxeles; el `baseline-comprobante-v1.1.json` es el A/B con el
   molde anterior). OJO con la columna de arnés: son los votos que reporta el panel de
   Verificación de Studio —OCR del navegador sobre la foto—, y NO son lo mismo que
   `votosAnclasRef` sobre los sidecars de campo, que es la medida reproducible en headless y
   va en la última columna (`scripts/recetas/votos-por-hoja.ts`).

   | hoja | v1.1 | v1.3.0 | **v1.4.0** | OK/12 (v1.4.0) | arnés Studio (v1.3.0: votos · peso · conf · residuo) | votos headless |
   |---|---|---|---|---|---|---|
   | a-01 | 41,7 | 66,7 | **66,7** | 8 | 13 · 26/26 · 1,00 · 0,0073 | 9 |
   | a-02 | 33,3 | 58,3 | **58,3** | 7 | 13 · 26/26 · 1,00 · 0,0070 | 11 |
   | a-03 | 33,3 | 66,7 | **66,7** | 8 | 10 · 20/20 · 1,00 · 0,0073 | 8 |
   | a-04 | 25,0 | 41,7 | **41,7** | 5 | 14 · 28/28 · 1,00 · 0,0073 | 8 |
   | b-01 | 0–25 (rango) | 0,0 | **0,0** | 0 | 16 · 32/32 · 1,00 · 0,0077 | 7 |
   | b-02 | 0–25 (rango) | 25,0 | **16,7** | 2 | 9 · 18/18 · 1,00 · 0,0055 | 10 |
   | b-03 | 0–25 (rango) | 8,3 | **16,7** | 2 | 10 · 20/20 · 1,00 · 0,0071 | 10 |
   | c-01 | 33,3–41,7 (rango) | 50,0 | **50,0** | 6 | 10 · 20/20 · 1,00 · 0,0071 | 7 |
   | c-02 | 33,3–41,7 (rango) | 50,0 | **50,0** | 6 | 13 · 26/26 · 1,00 · 0,0073 | 8 |
   | c-03 | 33,3–41,7 (rango) | 66,7 | **66,7** | 8 | 11 · 22/22 · 1,00 · 0,0069 | 8 |

   La columna **v1.4.0** es la corrida de re-verificación con píxeles del 2026-12-03 (las
   mismas 10 fotos, `warp ON` + `tinta bw ON`, molde re-subido por `PUT /api/moldes/<id>` con el
   checksum canónico `48417f9b…` = el del fixture del repo).
   (Saneamiento del mismo día: las notas de `calle` y `numero_direccion` llegaron a citar el valor
   transcrito del papel como «ejemplo de límite». Borrarlas cambió SOLO texto — el
   diff canónico del fixture regenerado contra el verificado son `campos[3].nota` y
   `campos[4].nota`; geometría, `patron` y `limpiar_valor` campo por campo son idénticos — y el
   motor no lee `nota` en ningún camino, así que esta corrida sigue siendo la evidencia de la
   cota. Regla que queda: en docs, tests y notas van la FORMA y el conteo del dato, nunca el
   dato.) Lo que confirmó:
   (a) `calle.zona.w` sale **0,43966 en las 10 hojas** — la cota publicada está viva con
   píxeles; (b) en las 7 hojas con valor, `calle` **termina en el número** (`99-99`, `99.99`,
   `9999`) y `numero_direccion` es cola exacta de `calle` en todas ellas: la cota NO trunca el
   dato, y el «corte a media sílaba» que teme el límite de G-11 no apareció en ninguna hoja;
   (c) ningún valor arranca con la etiqueta impresa (los 7 empiezan por la palabra escrita del
   dato, en minúscula); (d) en **b-02 el encabezado «DATOS DE LA COMPRA» desapareció** del
   navegador: `calle` queda `no_encontrado` (antes era el encabezado en `requiere_revision`),
   que es la misma regla 7 por otro camino. Movimiento en B (b-02 25,0→16,7 y b-03 8,3→16,7)
   y la conf de cada campo no son del molde: varían entre corridas del OCR del navegador sobre
   la MISMA foto (c-03, que en la ronda de autoría devolvió la línea de valor duplicada y hoy
   la devuelve limpia, lo prueba — ver el límite del párrafo siguiente).

   Horquilla headless 7..11 (dispersión 4) y **cero votos fuera del vocabulario declarado** —
   que es lo que la regla 6 exige: el arnés no vota datos del papel. La dispersión viene del
   OCR, no del molde: en b-02 y b-03 el motor de campo SÍ lee «NRO.»/«DPTO.» y en a-04 no.
   Los dos números no son comparables entre sí (más votos en Studio = el panel cuenta también
   las apariciones que el sidecar de campo fusiona en una línea).

   Lecturas del lote A impreso: media 33,3 → **58,4** (+25 puntos). El grupo B (todo a
   mano) sigue bajo por naturaleza: el motor de campo lee RÓTULOS impresos, y el trazo a
   mano no lo lee Tesseract — el arnés, en cambio, vota fuerte ahí (b-01: 16 votos, 32/32,
   residuo 0,0077), que es exactamente la regla 6 en acción. Lo que V1 aportó y el barrido
   headless no pudo: la **trampa horizontal** de `calle` (§R12), que con el sidecar de texto
   es invisible y con píxeles fugaba el rótulo y el número de la columna vecina en 2 de 10
   hojas (en el lote headless con la cota antigua son 5/10 con contenido ajeno, ninguna con la
   etiqueta escrita — ver R12). Cerrada con cota geométrica + guarda de forma, los scores del
   grupo A NO bajan y en b-02 el encabezado desapareció. El `patron` anti-repetición quedó
   declarado y probado por mutación, pero **en esta re-verificación no tuvo nada que cazar**:
   c-03 devolvió la línea limpia y en `ok`. Eso es honesto y hay que decirlo — la duplicación
   que se midió en la ronda de autoría es del OCR del navegador y no es estable entre corridas,
   así que la guarda es una red, no un caso reproducido dos veces. En b-02 el motor de campo
   devuelve dígitos sueltos de la fila del teléfono con conf 0,21 y `requiere_revision`, y el
   navegador hoy no devuelve nada (`no_encontrado`). Los dos son el mismo comportamiento
   —lectura no fiable = revisión, no dato (regla 7)— y quedan documentados en vez de parcheados.
2. **V2 — Tamiz** (motor de campo, worker OCR propio) + calibración de tinta.
3. **V3 — mismo papel con datos variables cambiados** (variante A vs C): demuestra
   que el molde reconoció el FORMATO y no el documento (R4).

   MEDIDO con el mismo molde v1.3.0 sobre los tres grupos de la misma hoja formato, con
   contenido distinto: **A** (4 hojas impresas, firmas vacías), **B** (3 hojas todo a
   mano), **C** (3 hojas mixtas). Lo que cambia es el dato; lo que no cambia es la
   geometría: el arnés vota **peso N/N y conf 1,00 en las 10 hojas** (16 combinaciones
   de valor distinto, residuo 0,0055–0,0077) — las anclas reconocen el formato hoja a
   hoja aunque el documento no sea el mismo. La cota de columna de §R12 también es a datum:
   en dos hojas del lote A con la dirección escrita de forma distinta (una con calle nombrada
   y una con carrera numerada) la misma regla geométrica deja el valor de `calle` sin el número
   de la vecina y `numero_direccion` sale completo — par hifado íntegro, 5 caracteres — sin
   tocar coordenadas. (Las direcciones reales NO se transcriben aquí: son dato del papel del
   dueño y la regla de privacidad del proyecto no permite escribirlas en docs, ni como
   ejemplo.)
   El score
   por hoja baja (A 66,7/58,3/66,7/41,7 · C 50,0/50,0/66,7) por lo que trae cada papel
   (manuscrito legible vs vacío), no porque el molde se fije en un documento: ningún
   campo del molde contiene un valor de estas hojas.
4. **V4 — recortes** de los campos manuscritos: la caja de tinta cae sobre el trazo.

   MEDIDO en el verificador de Studio (`warp ON`, `tinta bw ON`) contrastando la hoja
   firmada con la hoja sin firmar:

   | hoja | recorte de firma | lectura del motor de tinta |
   |---|---|---|
   | firmada (grupo C) | 488×79 px sobre el trazo | densidad **4,5 %** (umbral 2,0 %) · trazo continuo 2 componentes · presencia de trazo **97 %** → `TRAZO VÁLIDO` |
   | sin firmar (grupo A) | la misma caja, vacía | caja **0,0 %** de negro · **0,0 %** de tinta → `FALTA FIRMA` |

   La caja no se mueve entre los dos casos: lo único que cambia es si hay tinta dentro,
   que es la prueba de que está en el trazo y no en el papel. `DILIGENCIADO (TINTA)`
   100 % en la firmada. El recorte manuscrito de la fecha (276×132 px) recoge el «mes y
   año» escritos a mano por encima del rótulo, y el campo se marca `REVISAR` en vez de
   dar el dato (regla 7). El recorte del rótulo vecino (`NRO.`) también sale en la
   pestaña y confirma la columna cerrada.
5. **V5 — gates del repo** (`bun run test`/`typecheck` por paquete, `privacidad`,
   `agent:map`) y A/B contra el molde anterior.
6. **V6 — agente externo** que intenta refutar la autoría.

Ninguna imagen de documento real ni molde con datos entra al repo (V6 de `AGENTS.md`);
lo que queda es la receta, el generador, el auditor y un fixture **sin datos**.

## 6. Lo que este papel ya enseñó (comprobante de entrega)

| trampa | evidencia | remedio en la receta |
|---|---|---|
| banda colapsada por corrimiento | `encuadre {ex:0.97, ey:0.98}` con anclas ~0,019 más abajo; rects resueltos de `h 0.004` | `finura.h` + `holgura` (R2/R3) |
| «CALLE» casa con su propio valor | el valor empieza con la misma palabra que el mini-rótulo | banda por geometría + `patron`, y T4-a/4-b |
| `PISO`/`DPTO.` leyeron su propio rótulo | `piso` = «Po PISO», `departamento` = «pPT oPTO.» | consecuencia de la banda colapsada, no del matcher |
| Teléfono vs Documento en la misma fila | el OCR de campo los entrega en **una** línea («Número de Documento: Teléfono:», centro x 0,3633) | faro de FILA compartido + banda de COLUMNA cerrada en el rótulo vecino (R8); separa `textoEnRect` por centro de palabra, no el faro |
| `N.º Operación` pegado o roto por el OCR | «N.ºOperación:» / «N.9» | `ancla_respaldo: "Operación"` + variantes en `identificacion` |
| faro recortado a la columna | v1.1.0 contra el sidecar de campo: **7 de 11** campos relacionales sin ancla (`ancla_fuera_de_zona`), `articulo` leyendo la etiqueta vecina «DATOS DE LA COMPRA» | `fila` + `faroDeFila` (R8): 11/11 |
| caja de tinta medida en el marco de la FOTO | la caja `{x 0,12, y 0,5435, w 0,42, h 0,0325}` terminaba 0,0009 antes de SU raya y sin embargo caía ENCIMA de «Al firmar el comprobante…» (0,536) y de «IMPORTANTE:» en el marco de página: texto impreso dentro de la caja = trampa R2 | caja medida en página: `valor_rect {x 0,115, y 0,445, w 0,4, h 0,055}` publicado como offset desde el ancla (`zona {x -0,08, y -0,0728, …}`, R9). Falsado con el lote: 7 hojas sin firma → 0 candidatos en banda; 3 firmadas → candidato con trazos 2/2/1 |
| fecha «sobre» la raya | el render invertía el sentido; medido en la hoja, el rótulo de cierre va DEBAJO de su raya y la escritura ABOVE del rótulo. Con `direccion: abajo` la banda coincidía con la frase impresa «Al firmar…» y el lote leía vacío 10/10; con `arriba` lee el manuscrito en 5/10 hojas y **ninguna** queda `ok` (todas `requiere_revision` por `htr`) — medido con `puntaje-fotos.ts --json` sobre el lote del molde v1.4.0 | `direccion` **se mide leyendo el lote**, no mirando el formato; en «arriba» se deja `finura.h = 0` para que la banda cierre en el techo del rótulo medido y no se trague su propia etiqueta (R9) |
| 15 votos de arnés vs 10 (publicado: 8) | el mismo papel con el sidecar de LiteRT y con el del motor de campo segmenta distinto (`votosAnclasRef`: aparición única + un voto por línea física, `universal-engine.ts:2829-2859`) | referencia autorada con el motor de campo y en el marco de página (R10/R9) |
| banda alta + rótulo que se repite en el valor | `calle` en a-02: el ancla casó con la palabra «Calle» del dato escrito (más cerca del rect plantilla que el rótulo impreso tras el corrimiento) y la banda de 0,03 se comió «DATOS DE LA COMPRA» → devolvió `“DATOS` en `ok` | `finura.h` = meseta medida sobre el lote (`cota-bandas.ts`: 0,012..0,028 → publicado 0,022, R11) y detector de lote `⚠ TRAMPA R11` en `puntaje-fotos.ts`, probado por mutación |
| banda que termina en la etiqueta de la fila siguiente | `articulo` con `h` 0,03: en 3 de 10 hojas el valor devuelto ERA «Descripción:» (a-04 y b-01 en `ok`) o el artículo con la etiqueta pegada (a-03). Invisible con una sola hoja en T4 | meseta 0,012..0,026 con las mismas 4 lecturas → publicado 0,02; `--lote` en T4 y el mutante `trampas-molde.test.ts` lo prueban |
| rótulo vecino DENTRO del valor (eje x) | V1 de Studio con píxeles: `calle` devolvía «… NRO. 21-43» en 2 de 10 hojas. Lote headless con la misma cota antigua: **5/10 con contenido de la columna vecina, 0 con la etiqueta escrita** (la fila de rótulos cae 0,0004..0,0111 sobre el borde `y0`). `detectarTrampas` no la ve (mira el valor entero y sus extremos, no un token del centro). Causa: «NRO.» no está medido en a-04 → `filaSinMedir` → el «siguiente» pasó a ser «PISO» (x 0,670) y la columna se tragó la vecina. El encabezado «DATOS DE LA COMPRA» **no** va aquí: es de altura (fila anterior de esta tabla) | **cota geométrica** `cotarColumna` (R12): la columna nunca pasa del borde de la celda impresa declarada (0,56366), que cae 0,009 antes del centro del rótulo vecino (0,573) → **0/10 con fuga** + **guarda de forma** `patron` contra el token repetido pegado (la línea duplicada que el OCR del navegador entregó en c-03). NO se usa `limpiar_valor`: cortaba por palabra y destruía direcciones legítimas — ver R12 |
| T5 denunciaba la rúbrica como rótulo | «AS Fecha de entrega» solapaba la caja de tinta con 0,5026 y conf de línea 0,82 | `pareceTextoImpreso` (conf pesada por área) + tests `:241`/`:281` |

Los `nota` que el generador copia al fixture son trazabilidad de la autoría, NO
geometría. Si un `nota` y un `rect` discrepan, manda el `rect` y el `nota` se
re-escribe en la misma pasada: las dos notas que todavía citaban el marco de la foto
(«rótulo y 0,5638 / escritura 0,5825» en la fecha, «la raya queda dentro» en la firma)
se re-midieron el 2026-12-03 en el marco de página y describen ya la medición que
sostiene el `rect` publicado.
