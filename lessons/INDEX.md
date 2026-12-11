# lessons/INDEX.md — Patrones de fallo recurrentes

Índice de las lecciones por patrón. Si un patrón aparece en ≥3 lecciones
verificadas, se sube a `AGENTS.md` como restricción dura (antes iba a
`MOLDE-SPEC.md` §5, retirado el 2026-11-29).

> **2026-11-30:** las fichas describen calibraciones de moldes que ya NO están
> en el repo (los 36 `.molde.json` y las 52 imágenes del banco se retiraron para
> rehacerlos desde cero). La causa raíz y el remedio del motor siguen vigentes;
> los números de versión de plantilla son histórico. Contexto: V6 en
> `AGENTS.md` y la nota de retiro en `docs/INDICE.md`.

## P1 — Matcher difuso acepta la etiqueta vecina (F1)

**Patrón:** bloques de etiquetas que difieren SOLO en un dígito ("FIRMA
JURADO 1..4", "FILA 1..N"). El OCR pierde la etiqueta correcta y el match
difuso (tolerancia 35% de la longitud + penalización de posición suave)
acepta la vecina con score 0.72-0.77, desplazando la zona en silencio.

**Síntomas:** campo con veredicto "ok" pero crop que muestra la etiqueta/valor
de OTRO campo; dos campos con crops idénticos.

**Mitigaciones (ya en el motor tras la conversación de mejora):**
- Penalización de dígitos ×3 en la distancia de edición (opción 1.3).
- Dedupe de rects IoU > 0.8 → bandera `ancla_colision` + `requiere_revision`
  (variante 1.1).
- `desambiguadores` por campo (opción 1.2) para exigir contexto cercano.

## P2 — Corrida sin archivo fuente (F2/N1)

**Patrón:** si la corrida se guarda sin `fuenteUrl` (ruta de upload faltante,
fallo de red), "Probar Plantilla" degrada a un no-op silencioso.

**Mitigaciones (ya implementadas):** ruta `/api/upload` POST+GET; toast
explícito cuando no hay corrida re-ejecutable; bandera one-shot que solo se
consume cuando el disparo ocurre.

## P3 — Umbral calibrado por debajo del ruido (F4/F4-1)

**Patrón:** zona vacía con ruido de papel/flash mide ratio 0.0139; si se
calibra con esa corrida, el umbral sugerido queda bajo el ruido y la firma
vacía pasa a "firmada". Dos sub-casos: (a) la vacía con flash queda ENCIMA del
corte 0.002 y el historial NO tiene ninguna vacía medida (ruido desconocido);
(b) hay vacía limpia pegada al corte JUNTO a la vacía con flash.

**Mitigaciones (ya en el motor):** `sugerirUmbral` exige
`max(sin tinta) < 0.5 × min(con tinta)` antes de sugerir (4.1) y, desde la
ronda post-verificación, NO sugiere tampoco cuando no hay NINGUNA medición ≤
0.002 (`motivo: 'sin_celdas_vacias'` — F4-1, caso (a)). El caso (b) quedó
RESUELTO por la Fase 8: `sugerirUmbralClustering` separa las clases por los
datos (k-means k=2 en log10 + brecha máxima log, ambos con las mismas
guardas y `TECHO_RUIDO = 0.02`) acumulando los ratios de TODAS las corridas
(≥ 3) — con menos corridas conserva el comportamiento anterior.

## P4 — Manuscritos ilegibles (comportamiento correcto, no fallo)

Tesseract no lee escritura a mano: los campos `htr` quedan en
`requiere_revision` con conf 0-0.64. NO es un bug del molde: es la filosofía
anti-invención. No intentes "arreglarlo" bajando umbrales de confianza.

## P5 — Geometría normalizada ≠ referencia (canvas recortado/escala distinta)

**Patrón:** el documento prueba es un recorte o tiene proporción distinta de la
referencia del molde (recibo tachado: 1700×1519 vs 1700×2200). Las anclas con
match textual PERFECTO (d=0) se RECHAZAN por la penalización de posición
(`1/(1+3·(dx+dy))` con dy 0.16-0.21 → < 0.72) y el campo cae al fallback de
referencia silencioso; además, los tachones/revelados rompen la SEGMENTACIÓN
de líneas del OCR global (líneas enteras sin ancla posible).

**Síntomas:** ancla_no_encontrada con la etiqueta visiblemente impresa en la
página; 5 campos del mismo bloque central con el mismo desplazamiento;
`rescate_fallido` en todos los rescates locales.

**Mitigaciones (ya en el motor tras la corrección post-verificación):**
- Bypass posicional para match textual perfecto y único (`ancla_solo_textual`):
  la penalización solo decide entre candidatos ambiguos.
- Mapa OCR de rescate perezoso (`ancla_rescate_anti_tachon` /
  `valor_rescate_anti_tachon`): 2ª pasada OCR sobre el canvas con limpieza
  morfológica, solo si el mapa primario perdió anclas/valores.
- `ok: null` en validaciones no degrada campos individuales
  (`validacion_no_evaluable` ≠ `validacion_fallida`).

## P6 — Confianza geométrica medida con residual de modelo exacto (F5)

**Síntomas:** el arnés de proyección nunca dispara (`confProy` ≈ 0.3-0.4 pese a
anclas coherentes), 0 campos con `fuente: 'arnes'`; con 3-4 anclas el residuo
es 0 SIEMPRE (modelo exacto) y no discrimina un voto dellado de tres buenos.

**Mitigación (ya en el motor, FASE 5):** confianza = fracción de votos
soportados en leave-one-out (tolerancia `ARNES_VOTO_TOL` 0.02); el modelo
final se reajusta solo sobre votos soportados. Adopción `ok` además exige
patrón + conf OCR ≥ 0.7 (votación 2/3), nunca geometría sola.

## P7 — Overlay con coordenadas de OTRA foto (procesada vs cruda)

**Síntomas:** las cajas/palabras del molde no aparecen o caen desplazadas; el
acta está RECHAZADA y el visor muestra la foto CRUDA mientras los rects fueron
normalizados sobre la PROCESADA (warp + filtro); al ampliar, el overlay
desaparece porque el visor modal no acepta capa del consumidor.

**Mitigación (Tamiz, 2026-11-25):** si hay rects que pintar
(`evaluacionMolde.campos` con `rect`/`ancla_rect`), se fuerza la foto
PROCESADA en pantalla; el visor gana la prop aditiva `overlay` montada DENTRO
del wrapper de zoom, con la caja del `<img>` medida por `ResizeObserver`
(escala/panea con la foto y se oculta al comparar el original).
recibo_pago/2026-11-25-firma-resaltada-rotulo.md

## P8 — Ancla repetida (dos «Firma») rechazada por penalización posicional

**Patrón:** etiquetas idénticas para campos distintos (firma emisor/pagador).
En un canvas recortado verticalmente las dos etiquetas se desplazan (dy ≈
0.27); el score posicional cae < 0.72 y el bypass `solo_textual` no aplica
porque hay ≥2 matches perfectos → fallback a la banda de referencia, que en
el recorte queda a media página.

**Síntomas:** `firma_emisor`/`firma_pagador` con `fuente: 'referencia'` y rect
y ≈ 0.548 (la banda del molde) mientras las palabras «Firma» impresas están
al pie; el overlay pinta las etiquetas de firma a media página.

**Mitigación (motor v1.4.1, 2026-11-25):** desambiguación por COLUMNA — con
≥2 perfectos y score posicional bajo el corte, `ancla_solo_textual` se
concede si exactamente un perfecto cae en la columna esperada (`|dx| ≤ 0.1`)
y `|dy| ≤ 0.3`; unicidad juzgada por `dx` sobre todos los perfectos. El bypass
en campos de tinta sigue demolido a `requiere_revision`
(`ancla_sin_geometria`) — jamás un `ok` falso.

## P9 — Variantes del mismo papel impreso: empate de anclas y verde falso

**Patrón:** varias «variantes» (A impreso / B en blanco / C mixto) del MISMO
formulario impreso. Empatan en ratio de anclas y geometría → el router elige a
ciegas la primera fila de la biblioteca. Y las zonas `htr` calibradas solo
sobre la variante llena empiezan encima de la etiqueta impresa (`zona.x = 0`)
→ miden tinta de la impresión → VERDE falso en el formulario en blanco.

**Síntomas:** todas las fotos de una familia enrutan al mismo molde «vecino»;
formulario en blanco con bandas verdes; scores repetidos entre fotos
distintas (sonda leyendo el historial); overlay 0/0 en fotos giradas 90°
(recorte sello).

**Mitigaciones (2026-11-26):**
- Un molde por familia con unión de `htr`/`obligatorio`; semáforo de
  manuscritos por `tinta` medida (v1.5.1), nunca por lectura.
- Calibración de zonas con NEGATIVO en blanco del mismo papel (ratio ≈ 0
  requisito duro) + positivo con relleno; desplazamiento mínimo que cumple
  ambos (`scripts/entrega/validar-moldes.ts` + probe de calibración).
- Rescate con `realce` omitido en `zona_vacia` (motor): un vacío medido no
  inventa glifos.
- Banco CDP: despertar + Chrome al frente, `bringToFront` por poll, sonda
  atada al acta renderizada, enderezado con «Rotar 90°».

**Ampliación (2026-11-27, AUTO + catálogo sembrado):** el patrón VOLVIÓ por
otra puerta — el catálogo empaquetado siembra `recibo_pago` Y `recibo_real`
(una sola fila por nombre, sin variantes A/B/C). No empatan: `recibo_real` gana
con ratio **1.0** contra **0.6**, porque sus anclas son las etiquetas impresas
que están en TODAS las variantes del papel. El ratio mide «¿es este papel?», no
«¿extrae este papel?», así que el AUTO elige la plantilla que saca **3/12**
sobre la que saca **5/12** (medido con
`TAMIZ_SIN_LIMPIEZA=1 TAMIZ_BIBLIOTECA_SIN="real" node
scripts/entrega/auto-molde-a56.mjs recibo`). Regla nueva: **una sola plantilla
sembrada por familia de papel**; las variantes calibradas para manuscrito se
importan a mano. Y `requiere_revision` no es «FALTA»: el motor leyó el valor,
pide confirmación — el banner debe decirlo así.

**Lecciones (ampliación):** recibo_pago/2026-11-27-catalogo-dos-plantillas-mismo-papel.md

## P10 — Multipágina: veredicto del documento como criterio de página

**Patrón:** con un molde de >1 páginas, la evaluación POR PÁGINA del bridge
corre el molde COMPLETO sobre esa foto y devuelve RECHAZADA tipo MOLDE
(faltan campos de otras páginas). Si esa señal decide si la captura se
acumula, ningún documento multipágina avanza (0/N para siempre).

**Síntomas:** progreso congelado en 0/N; «REPETIR» eterno; el lote nunca se
evalúa; una página casi vacía (rechazo físico 0.0) o un fixture válido dan
el mismo resultado.

**Mitigación (Fase 3, e4ef18b):** acumular por validez FÍSICA (foto presente,
con tinta, sin rechazo INCOMPLETA/ILEGIBLE/SIN_VOTOS/BAJO/TIMEOUT) y emitir
el veredicto UNA vez sobre el lote (`evaluarMoldeMultipagina` +
`veredictoDeResumen`). Historial: UNA fila por documento, título = nombre del
molde. Verificar historial en la MISMA sesión (es memoria de sesión; HMR lo
vacía).

## P11 — Layout re-escalado: medir sin cambiar el viewport

**Patrón:** cuando un componente escala su contenido para caber
(FitScale/`transform: scale`), cualquier `setDeviceMetricsOverride` entre dos
mediciones de `getBoundingClientRect()` invalida la comparación: el delta que
sale es del viewport, no del cambio de UI. Además, en un acordeón
`grid-rows-[0fr]→[1fr]` el padding del item que colapsa NO desaparece con el
`0fr` — deja una franja visible (12 px con `p-1.5`).

**Síntomas:** «no empuja la imagen» parece fallar en el e2e (`dH 29 / dW 31`)
con el bloque ya absoluto; raya del borde del panel asomando sobre la foto con
la tarjeta cerrada.

**Mitigación (FASE 4, plan rosy-meadow-swan):** fijar las métricas ANTES de
medir cerrado y abierto y mover las capturas al final; poner el inset en el
contenedor ABSOLUTO portalizado (`absolute inset-1.5`), nunca como padding del
item colapsable. Portal al visor resuelto en effect: mientras el host es `null`
el acordeón está en `0fr`, así que no hay salto de layout.

## P12 — Entorno fresco ≠ entorno probado: assets fetch() fuera del manifiesto

**Patrón:** `public/models/**` es gitignored a propósito; cualquier binario que
el motor trae con `fetch()` debe declararse en `apps/tamiz/scripts/assets.lock.json`
(URL + SHA-256). Si falta, el clon fresco degrada en silencio (cascada Tesseract)
hasta que una ruta solo-Rapid toca suelo.

**Síntomas:** `ESCANEO_FALLIDO` genérico en ~4 s con motivo real
`ppocr_keys.txt HTTP 404` en `logger.warn`; los IMPORT «sí» dan veredicto
(10-15 s vía Tesseract) — nadie se entera hasta el caso solo-Rapid.

**Mitigación (Agente A, 2026-11-26):** `ppocr_keys.txt` añadido al manifiesto
con SHA-256 fijado; la verificación de navegador §7 ahora incluye un caso SIM
solo-Rapid (detecta esta familia en 5 s).

## P13 — gitignore no des-rastrea: privacidad se verifica con git ls-files (V6)

**Patrón:** el repo es PÚBLICO y NADA de material de documentos reales se
versiona. La regla `scripts/resultados/` llegó al `.gitignore` un día
DESPUÉS de que ~200 archivos reales (recortes `20261123_*`, banco A56 con el
recibo visible, lecturas con nombres/DNI, un informe de calibración con datos
personales) ya estuvieran en el índice con `git add` explícito.

**Síntomas:** el equipo leía el `.gitignore` («ya está ignorado») mientras
`git ls-files` seguía sirviendo el banco real completo en un repo público.
Ningún test de CI lo detectaba: gitignore no cambia archivos trackeados.

**Mitigación (Agente C, 2026-11-27):** `git rm -r --cached` de los 200
(c1502ce; en disco el banco A56 sigue usable), `.gitignore` ampliado con
patrones ANCLADOS para lo que faltaba fuera de `scripts/resultados/`
(`/dev-fixtures/`, `/herramientas/informe-calibracion.json`, 12 arneses de
`scripts/entrega/`), saneo de datos personales en
`apps/molde-studio/scripts/test-faro-relacional.ts`, y la verificación de
privacidad (grep de patrones sobre `git ls-files`) incorporada al checklist
§1.3 del plan V6 — verificar el ÍNDICE, no la intención.

## P14 — filter-repo sin --invert-paths borra TODO menos lo pedido (Opción B)

**Patrón:** purga de blobs con `git filter-repo --paths-from-file <lista>`
sin `--invert-paths`. La semántica por defecto es INCLUSIVA: la historia
queda reducida a SOLO la lista — en una purga de privacidad, SOLO los
documentos reales — y el árbol de HEAD pasa al árbol vacío (`4b825dc`).

**Síntomas:** tras el rewrite, `git rev-parse main^{tree}` devuelve el árbol
vacío y el working tree pierde el contenido trackeado. Objetivo exacto
inverso al buscado.

**Mitigación (dueño vía sandbox, 2026-11-27):** fijar el SHA del árbol
esperado de HEAD antes del rewrite y verificarlo después; snapshot de refs,
SHAs y conteos de disco; el remoto intacto como copia maestra (descartar
`.git` corrupto, re-clonar, repetir con `--invert-paths`); verificación en 3
capas (paths = 0 · escaneo de contenido de todos los blobs contrastado con el
clon pre-purge · SHAs viejos irrecuperables); `--replace-text` validado por
simulación byte-idéntica antes de ejecutar; protección de rama guardada por
API, `allow_force_pushes` temporal y restauración verificada idéntica.

## P15 — Un banco E2E que falla en silencio parece una app congelada

**Patrón:** el sondeo de espera del banco A56 metía `VEREDICTOS` —constante del
módulo Node— dentro de la función que se serializa y se evalúa en la pestaña.
En la página ese identificador no existe ⇒ `ReferenceError` en **cada** poll, y
`await sondeo().catch(() => null)` lo convertía en «todavía no está». El banco
esperó 669 s una tarjeta que sí estaba en pantalla (`resumen.json`: `texto`
contenía «RECHAZADA», `banner` en `null`). Tres corridas seguidas reportaron
«FALLAS» que no eran de la app.

**Síntomas:** timeout de veredicto de 10 minutos sin ningún log de motor; la
captura muestra el resultado; el `consoleAPICalled` no emite nada nuevo. Variante
relacionada: tras limpiar el service worker, Chromium dispara `updatefound`
(también en la primera instalación) y el toast «Nueva versión disponible» deja
la pestaña en el shell anterior — el escaneo se mide contra una app vieja.

**Mitigación:** (1) toda función in-page es **autocontenida**, los valores de
Node entran por parámetro (`cdp.js((patron) => …, VEREDICTOS.source)`, como ya
se hacía con `PROHIBIDAS`/`CLAVES`, que nunca fallaron); (2) ningún `catch` de
sondeo sin registrar el mensaje y volcar el `innerText` cada ~12 s; (3)
`descartarActualizar()` pulsa «RECARGAR AHORA» y re-espera el input antes de
importar; (4) `Network.clearBrowserCache()` y **nunca** `setCacheDisabled(true)`
— re-baja ~48 MB de ONNX y el escaneo pasa de 26 s a 669 s.

## P16 — Un arnés que vota las palabras del papel se endereza con memoria

**Patrón:** el paquete de votos de referencia se construyó con *todas* las
palabras del OCR de la hoja de referencia. Esa hoja es un documento ya impreso
con sus datos, así que nombres, importes, números de identidad e IBAN entraron
como votos —y con peso doble, porque una hoja legible los marcaba `senalada`— y
el afín de mínimos cuadrados se ajustó a ellos. `confProyeccion` subió y la
métrica no denunció nada.

**Síntomas:** confianza alta en la verificación de Studio y degradación al correr
otro papel del mismo formato; `votosRef` contiene cadenas que no están en
`vocabDeRotulos`; al emparejar contra otra foto casa una fracción pequeña de los
votos (medido 2026-12-03: de los 103 empaquetados, 97 no son ningún rótulo declarado;
que solo casaban 26 en otro recibo es cifra de la pantalla de verificación, no del repo).

**Mitigación (orden del dueño, 2026-12-03):** los votos se **construyen** desde
las anclas declaradas (`votosAnclasRef` sobre `vocabDeRotulos`; la posición la
mide `ocurrenciasDeFrase` en el OCR de la referencia, exacta y con aparición única)
y el motor **readmite** solo
cadenas declaradas (`votosDeArnés`, que cubre el JSON del molde y también el
paquete que el host pase por `opts.refPaginas`). La prueba queda fijada como
test: dos fotos del mismo formato con datos distintos tienen que dar **los mismos
pares de votos**.

## P17 — La tinta se mide fuera del papel y el `ok` afirma una firma que no existe

**Patrón:** el veredicto de firma vivía solo en el arnés y se apoyaba en una
densidad de trazo. `binarizeNoLines` umbraliza **contra la propia zona recortada**
(deSauvo/local), así que una caja a mitad de papel y mitad de sombra tiene dos
modos oscuros, el corte cae en medio y todo lo más oscuro que el papel sale como
«trazo». La densidad pasa a ser propiedad del fondo, no de la tinta: el instrumento
con el que se aprueba declaraba `firma_con_tinta` sobre una hoja sin rúbrica.

**Síntomas:** densidades «imposibles» (medido 2026-12-04: 0,0632 y 0,0474 contra
umbral 0,020) acompañadas de negro crudo de banda 0,553–1,000; el falso ok aparece
en la foto cuyo archivo se autodenomina `firmas-vacias`; y las hojas hermanas del
mismo papel tenían el mismo fondo pero `no_encontrado` — por casualidad, no por
guarda. Un gate que filtra `falsosOk()` por `tipo === 'texto'` no lo ve.

**Mitigación (regla 7, sin re-bajar el umbral de tinta):** medir el **negro crudo
de la banda descontando el rótulo** (`fraccionNegro` sobre `rectTintaEfectivo`) y,
si pasa el corte, mandar la caja a `requiere_revision` con bandera nominal
`firma_fuera_de_papel` en vez de ajustar `umbral`: bajar el umbral convierte las
hojas en `no_encontrado` por otro motivo y no nombra la causa. El corte se publica
con su margen medido (6,8× por debajo, 0,053 por encima ⇒ umbral defensivo sobre 2
cajas, no constante del documento). Dos guardas acompañantes: el gate por banderas
recorre **todos los tipos de campo**, y lo que NO sirve queda escrito — la caja de
papel por Otsu (`fuera` 1,00 en una hoja y −0,00 en las que fallaban) y descontar el
rótulo impreso (cero efecto, el rótulo cae debajo del rect).

Desde `MOLDE_UNIVERSAL_VERSION 3.6.0` la guarda **no es del instrumento**: `PISO_NO_PAPEL`
vive en `molde/imageproc.ts`, `medirFondoZona` la aplica en los tres caminos que cierran una
firma en `ok` (presencia, posición proyectada y escalón de tinta) y `negro_banda` viaja motor →
acta → tarjeta. Un veredicto corregido solo en el arnés deja el producto exactamente como estaba.

## P18 — El instrumento de guarda existía; el comando del gate no lo corría

**Patrón:** se escribe una guarda cuya única red es una prueba que vive en un paquete
que el comando del gate no incluye. El fallo queda vivo y verde: la métrica publicada
(«415 pass · 0 fail») es cierta para el subset ejecutado y vacía como afirmación sobre
el repo. `AGENTS.md:187-191` documenta el gate como la UNIÓN de los comandos de cada
paquete y app; el atajo con paths de `scripts/` + `packages/` deja fuera 365 tests.

**Síntomas:** una suite que estaba verde en la última entrega y ahora tiene 1 fallo que
no se menciona en ningún lado; banderas que salen en `snake_case` a la pantalla (el
escáner de `forense-fila.test.ts` las caza y nadie lo ejecutó); y una cifra llevada al
producto (#54: `negro_banda`) cuyo viaje motor → acta → tarjeta no tiene aserción, o sea
puede volver a perderse como `fuente:'tinta'` en la ronda #36.

**Mitigación:** publicable = **el comando, no el número**. Cada fila de `docs/CAMBIOS.md`
que dice «suites» lista los tres comandos con sus conteos (415 · 269 · 96). Cuando una
señal se lleva al producto se ancla en el test del puente (`proyeccion-forense.test.ts`:
viaja, no se inventa, y la tarjeta la nombra), no solo en el test del motor. Y antes de
cerrar una auditoría externa, se re-corre su verificación con el JSON del día: el caso C9
se cerró midiendo (15 · 4 sin-verdad → **0 · 0**), y la hipótesis del auditor —«las 11
casan columnas de la base, son actas»— cayó con `select count(*)`: 9 documentos de 2 tipos,
cero actas, ninguna tabla `acta`.

## P19 — Un faro medido en la página normalizada no existe en la foto sin warp

**Patrón:** la `identificacion` de una hoja encuentra 7/7 anclas y, en la MISMA imagen, ningún
campo lee (`ancla_no_encontrada` en los 42). No falta texto: falta ventana. Las cotas de
`ancla.rect` se midieron en el marco de la app (quad + margen recortado) y el arnés mira la foto
entera, así que el centro real cae 0,10–0,35 fuera de un faro de 0,007 de alto.

**Síntomas:** pendiente ≠ 1 al ajustar `y_arnés` contra `y_molde` hoja a hoja (medido 0,03–0,94
con cortes +0,12..+0,44); y el contraste de que un ancla sin `rect` sí case en el mismo OCR.

**Mitigación:** la cota del faro se declara **en el marco donde se va a leer**
(`docs/RECETA-MOLDE.md` R18). Quitar los faros NO es arreglo: medido, el mismo molde sin ventanas
pasa de 0/21 a 5/21 lecturas pero las cuatro hojas caen en `RECHAZADA` con `falso_rechazo` — sin
ventana el matcher toma otra aparición de la palabra y el campo obligatorio sale `sin_lectura`.
Antes de acusar a un molde, comprobar si la identificación de esa hoja ve esas palabras: si sí, el
problema es geométrico, no de ancla.

---

## Fichas — resumen a 1 línea + veredicto (D5, decisión del dueño 2026-12-06)

Cada ficha se condensó a su lección en 1 línea + veredicto de vigencia (revisión ficha por
ficha contra el motor y el AGENTS.md vigentes). El texto completo de cada ficha está en el
historial de git (`git log --follow lessons/<ruta>`): el resumen NO reemplaza la evidencia,
la indexa. `TEMPLATE.md` sigue siendo la norma para fichas NUEVAS — una ficha que nazca de
ahora en adelante se escribe completa y se condensa en la siguiente revisión de vigencia.

| Ficha | Patrón | Lección (1 línea) | Veredicto 2026-12-06 |
|---|---|---|---|
| [`app_tamiz/2026-11-25-multipagina-tamiz.md`](app_tamiz/2026-11-25-multipagina-tamiz.md) | P10 | Multipágina: acumular captura por validez FÍSICA y emitir el veredicto UNA vez sobre el lote (evaluarMoldeMultipagina), jamás por página. | CERRADA — fix e4ef18b en el motor/store; mitigación vigente. |
| [`app_tamiz/2026-11-26-overlay-verificacion-documental.md`](app_tamiz/2026-11-26-overlay-verificacion-documental.md) | P11 | Medir layout sin cambiar el viewport entre mediciones; el inset va en el contenedor absoluto portalizado, nunca como padding del item colapsable. | CERRADA — parte pedida al dueño fue RECHAZADA explícitamente y así quedó registrado. |
| [`app_tamiz/2026-11-26-perf-f4-f2-a56.md`](app_tamiz/2026-11-26-perf-f4-f2-a56.md) | — | Presupuestos de móvil A56 (≤10 s del dueño): kill-switches ocrReciclarPostEscaneo/frameLoop y techos por tier — OFF por defecto. | VIGENTE — kill-switches OFF por defecto; se re-mide con cada cambio de pipeline. |
| [`app_tamiz/2026-11-26-ppocr-keys-404.md`](app_tamiz/2026-11-26-ppocr-keys-404.md) | P12 | Binario que el motor trae con fetch() debe estar en assets.lock.json (URL+SHA-256): sin eso el clon fresco degrada en silencio (dict CTC ausente). | CERRADA — fix Agente A: clave en el manifiesto con SHA fijado. |
| [`app_tamiz/2026-11-26-ppocr-keys-faltante-y-offline-dev-sw.md`](app_tamiz/2026-11-26-ppocr-keys-faltante-y-offline-dev-sw.md) | P12 | Segunda puerta del mismo patrón (entorno fresco + SW offline en dev): el manifiesto y el toast de «versión nueva» deciden si se mide la app vieja. | CERRADA — rama/agente distinto del 404; verificación de navegador con caso solo-Rapid. |
| [`app_tamiz/2026-11-26-regla-de-oro-auto-guardado.md`](app_tamiz/2026-11-26-regla-de-oro-auto-guardado.md) | — | REGLA DE ORO §4/§5: decidirAutoGuardado (puro, testeado) decide; documento legible → SE GUARDA SOLO, sin botón de envío. | VIGENTE — política del repo; 26/26 tests + §7 en navegador. |
| [`app_tamiz/2026-11-27-cdp-constante-node-in-page.md`](app_tamiz/2026-11-27-cdp-constante-node-in-page.md) | P15 | Función serializada a la pestaña = autocontenida: los valores de Node entran por parámetro (una constante externa era ReferenceError silencioso por poll). | CERRADA — bug del arnés corregido; sondeo con registro y volcado de innerText. |
| [`comprobante_entrega/2026-12-03-r8-fila-fusionada-r9-marco-de-pagina.md`](comprobante_entrega/2026-12-03-r8-fila-fusionada-r9-marco-de-pagina.md) | — | Fila fusionada (r8) y marco de página (r9): `m[1] ?? m[0]` conservando valor_limpiado — bandera que NO degrada el veredicto. | VIGENTE — receta v3.4.0 con pendientes declarados del dueño. |
| [`comprobante_entrega/2026-12-09-r12-ancla-relativa-r13-cero-manuscrito.md`](comprobante_entrega/2026-12-09-r12-ancla-relativa-r13-cero-manuscrito.md) | — | `ancla_relativa` + guarda de eco DENTRO del `patron`: G-11 no se consulta si el campo declara contrato, así que el molde con contrato no queda protegido del propio rótulo como valor. | VIGENTE — molde 1.7.0 (R12/R13); 13/13 del banco identificadas, 0 falsos ok; pendiente el `patron` de fecha sin día. |
| [`comprobante_entrega/2026-12-09-r14-reticula-medicion.md`](comprobante_entrega/2026-12-09-r14-reticula-medicion.md) | — | El kernel de `reticulaDesdeImagen` es **fracción de la zona**: medir en el fotograma completo produjo un «0 columnas» que era artefacto del marco (5 columnas con zona ceñida a 1600), y la posición absoluta de las rayas no compara hasta quitar el afín del recorte (a≈0,02 · b≈0,965). | CERRADA — medición (R14): filas 8/9 con Δ≤0,006 tras alinear y huella con 0 separaciones desviadas en las 3 fotos; columnas existen y se ven pero **nada las consume ni las declara**; cero cambios de motor/contrato/UI. Cierre: la 9.ª raya no era papel ni zona — era la **racha continua** que exige la apertura (224–315 px medidos con la binarización real del motor sobre el recorte, frente a los 345–365 px que pide `kH = 0,45 × ancho de zona`), y aparece con zona de ancho 0,45/0,25 sin tocar umbrales. |
| [`comprobante_entrega/2026-12-10-r15-tabla-palabras-comprador.md`](comprobante_entrega/2026-12-10-r15-tabla-palabras-comprador.md) | — | La vía de palabras (`detectarTabla`) identifica el bloque y sus **renglones** coinciden con las reglas impresas (bordes 4/4 en ref y foto 02), pero sus **columnas no reproducen las divisiones del papel** (6 vs 3 en ref; 1–2 vs 3 en fotos): el histograma global colapsa el 1/2/4 de una misma línea a una banda y el voto (≥2 renglones por hueco) solo devuelve bandas por columna — la forma real es **inalcanzable** con esta vía tal como está. | CERRADA — medición (R15): **NO estructural** para las divisiones (control 1/2/4 medido: misma línea → 1 banda; apiladas → 5×5 por columna); θ intra-línea ≤0,005 en los 4 marcos (skew validado con 1° = tan(1°), inerte en este papel); margen anisotrópico x 0,02/y 0,005 medido (+0 ruido; y 0,02 admite +4 líneas en ref); contención con dos cotas (v1.7.2 apilada / fixture fuera); C2 verificado con cita (:160-168,:176-185,:199-202); cota de doblez: el raster warpeado de la app no tiene capa OCR; cero cambios de motor/contrato/UI. |
| [`comprobante_entrega/2026-12-10-r16-guia-renglon.md`](comprobante_entrega/2026-12-10-r16-guia-renglon.md) | — | Los renglones impresos mueven **solo la `y`** de la caja de un campo de texto que cayó a plantilla (`fuente: 'referencia'`), con el grupo anclado de forma consistente (K1: ≥2 votos o 1 con |Δ|≤0,12): medido on/off en el banco, 5 guiados (Δy 0,0175–0,0273), 0 revision→ok, 0 falsos ok, 0/0 campos fuera de objetivos, 19 `sin_zona` todos por ancla irresuelta (M5). La geometría publica procedencia (`recorte_guiado_por_renglon` + `recorteDelta`) y nunca un `ok`. | VIGENTE — default ON desde el gate 2026-12-10 (motor `!== false`, flag Tamiz true); kill-switch sin redeploy: `{"guiaRenglones": false}`. |
| [`comprobante_entrega/2026-12-10-r17-tinta-manuscritos.md`](comprobante_entrega/2026-12-10-r17-tinta-manuscritos.md) | — | Mínimo de tinta «como el recibo» en los dos campos de tinta del comprobante (dueño): umbral **0,03** + `min_trazos: 2` separan vacío ≤0,0014 (palabras y raya NO suman: `rectTintaEfectivo` recorta el rótulo, `binarizeNoLines`+delgados la raya) de trazo real ≥0,045; con umbral 0,04 el físico firmado 0,045 caía en la banda 0,6×–1,4× → «revisar» (la queja original). Fix de autoría: `useArrastreZonas` clampeaba offsets de `ancla_relativa` a ≥0 y borraba el negativo al primer arrastre — el clamp va sobre el rect DIBUJADO. | VIGENTE — Studio v1.7.4 verificado 3/3 hojas (0 falsos ok, firmada ok limpio rev 0); pendiente re-sembrado físico del A56 (quedó en 1.7.3). |
| [`comprobante_entrega/2026-12-10-r18-ancla-local-firmas.md`](comprobante_entrega/2026-12-10-r18-ancla-local-firmas.md) | — | Las firmas del comprobante las ubica EL PAPEL en la pasada normal: `anclaLocal` dentro de `evaluarCampo` (confirmada / guiada por regla / incoherente→revisión, jamás `ok` por geometría) más la guarda `ANCLA_ROTULO_CONTIGUO 0,06` que cazó un `ok` falso medido en Studio (el canto emparejaba borde de tabla + raya como «recuadro» y certificaba renglones impresos: ratio 0,046 · 74 trazos). Limitación fijada: en la hoja firmada la rúbrica cruzada rompe la racha que exige `reglasHorizontales` — el papel calla y manda la caja declarada (veredicto r17 intacto). | VIGENTE — Studio v1.7.5: 01/02 en revisión con δ publicado, 03 ok limpio, 0 falsos ok; scanner-core 551/551, tamiz 346/346, studio 217/217; arnés re-ejecutado sin regresión (δ 0,0721/0,0698, ambos rev). Pendiente: re-sembrado físico del A56 (velador r18). |
| [`comprobante_entrega/2026-12-10-r19-anclas-fijas-tinta.md`](comprobante_entrega/2026-12-10-r19-anclas-fijas-tinta.md) | — | Las anclas FIJAS de palabras ubican la banda de tinta: tres palabras impresas por campo de tinta (rótulo propio + vecino de la misma fila + párrafo de abajo), cada una con su offset a la MISMA caja, y el consenso se publica en `anclasVotos`. En la hoja recortada el OCR leía las tres PERFECTAS pero a dx+dy 0,318–0,340 — apenas sobre la cota 0,3 del bypass — y el voto valía cero; el fix reutiliza `rescatarAnclaPorTexto` (unicidad sin cota) SOLO para tinta, en `resolverPorVoto` y `resolverRectCampo`; los textos conservan la cota. | VIGENTE — Studio v1.7.6: 4 corridas re-ejecutadas (recortada 3/2 votos, caja 0,7007; 03 ok/ok; 02 y 01 en revisión), 0 falsos ok; contrato 7/7, scanner-core 558/558, studio 217/217; velador A56 repuntado a v1.7.6. Pendiente físico del dueño. |
| [`comprobante_entrega/2026-12-10-r21-sensibilidad-tinta.md`](comprobante_entrega/2026-12-10-r21-sensibilidad-tinta.md) | — | La rúbrica de bolígrafo cubre menos caja que la impresa, y el umbral 0,03 —calibrado sobre impresos— la mandaba a la banda 0,6×–1,4× → revisión: 0,03 → **0,012** (ventana medida: vacías ≤0,0015 · bolígrafo 0,020–0,022 · impresos 0,0416–0,0574). El estiramiento p5–p95 BORRA un trazo de ~1,2 % de cobertura (p5=p95=papel) y un C más bajo mete ruido antes que tinta: el instrumento no se toca. | VIGENTE — Studio vNN.NN.NN: 3 corridas re-ejecutadas (03 ok/ok rev 0 ⇒ auto-guarda; 02 opcional 0,0349 sale de la banda → ok; recortado sin cambio) y 01 recomputada, 0 falsos ok; decisión autovalidada 10/10; gates 561 · 346 · 217. Pendiente: pasada física con la versión nueva (el A56 medido está en v1.7.6). |
| [`comprobante_entrega/2026-12-10-r22-firma-vacia-roja.md`](comprobante_entrega/2026-12-10-r22-firma-vacia-roja.md) | — | Una firma VACÍA sale en rojo «FALTA FIRMA» (dueño: «si una firma esta vacia que salga en rojo indicando y avisando que falta la firma»). El rojo ya existía en presentación y apps, pero el motor no lo entregaba: con `min_trazos: 2`, `trazos_insuficientes` (0 < 2) mandaba a revisión ámbar antes de la rama de obligatoriedad. Fix mínimo: `firmaVacia` (0 trazos) excluye la bandera del gate y la proyección del arnés solo fuerza revisión con `mf.trazos > 0` — 0 trazos = `firma_pendiente` (rojo), 1 trazo parcial sigue en revisión (posible rúbrica mínima), ≥ `min_trazos` mide por ratio. La 01 con 2 componentes espurios (densidad 0,15 %) no se declara vacía. | VIGENTE — Studio vNN.NN.NN: 4 corridas re-ejecutadas (02 y recortada rojo FALTA FIRMA con 0 trazos; 03 ok/ok rev 0 ⇒ auto-guarda; 01 revisión ámbar con 2 trazos), 0 falsos ok; test sintético 13/13, scanner-core 562/562, tamiz 346/346, studio 217/217. Pendiente físico del A56. |
| [`comprobante_entrega/2026-12-11-r23-piso-tinta-firma.md`](comprobante_entrega/2026-12-11-r23-piso-tinta-firma.md) | — | Una firma se decide con un **piso binario** de tinta (dueño: «una firma o manuscrito no entra a revision (o hay trazo o no hay trazo)»): `PISO_TINTA_FIRMA = 0,003` separa vacío ≤0,00152 de la firma real más pequeña 0,00677 (GEN-CMP-F-05, ancla) y sustituye al umbral del molde en la decisión de tinta; `min_trazos` sigue mandando. Se retira la revisión por tinta para firmas (`umbral_al_borde` y la banda 0,6×–1,4×, que solo quedan para campos no-firma); `firma_dudosa` sobrevive como diagnóstico. | VIGENTE — motor/arnés/Tamiz/Studio alineados: GEN-CMP-F-05 pasa de revisión a `ok` (0,00677 ≥ 0,003, sin `umbral_al_borde`) y la hoja vacía 02 a `firma_pendiente` (0,000026); 0 falsos ok; gates 564 · 346 · 217 · 160 · 35. Pendiente pasada física del A56. |
| [`comprobante_entrega/2026-12-10-r20-recorte-con-rotulo.md`](comprobante_entrega/2026-12-10-r20-recorte-con-rotulo.md) | — | El recorte forense de las firmas sale CON el rótulo (dueño: «podemos guiarnos con la línea pero que el recorte salga con el texto»): `rectExhibicionConRotulo` une la caja guiada con el rótulo propio solo si comparte columna (≥50 % de solape x) y está pegado (hueco ≤0,05); la MEDICIÓN no cambia (`rectTintaEfectivoMultiple`). En la hoja recortada la caja pasó de 0,7007–0,7975 a 0,7007–0,8252 (base del rótulo) y el crop de 119 a 152/156 px de alto; en la 03 el rótulo ya estaba dentro y la caja no se movió. | VIGENTE — 4 corridas Studio re-ejecutadas 17:43–17:47 con v1.7.6: votos 3/2, 2/2, 2/2, 3/3 y ratios 0/0,0416 · 0,0575/0,0456 · 0,0005/0,0349 · 0,0015/0,0013 intactos, 0 falsos ok; contratos 15/15, scanner-core 561/561, studio 217/217, tamiz 346/346. Sin cambios de molde. |
| [`recibo_pago/2026-11-24-ancla-unica-offset-intralinea.md`](recibo_pago/2026-11-24-ancla-unica-offset-intralinea.md) | P5 | Ancla única con offset intra-línea: la penalización de posición tumbaba matches perfectos — bypass `ancla_solo_textual` cuando el match es perfecto y único. | CERRADA — molde 1.3.3; mitigación en el motor. |
| [`recibo_pago/2026-11-24-tachado-posicion-ancla.md`](recibo_pago/2026-11-24-tachado-posicion-ancla.md) | P5 | Tachado/revelado rompen la segmentación del OCR: mapa OCR de rescate perezoso (`ancla_rescate_anti_tachon`) como segunda pasada con limpieza morfológica. | CERRADA — con re-verificación independiente; mitigación en el motor. |
| [`recibo_pago/2026-11-25-arnes-loo-soporte.md`](recibo_pago/2026-11-25-arnes-loo-soporte.md) | P6 | Confianza geométrica = fracción de votos soportados en leave-one-out (tolerancia 0.02), no residual de modelo exacto; adopción exige patrón + conf OCR ≥ 0.7. | CERRADA — FASE 5-6 del plan; en el motor. |
| [`recibo_pago/2026-11-25-firma-ancla-columna.md`](recibo_pago/2026-11-25-firma-ancla-columna.md) | P8 | Dos «Firma» idénticas: desambiguación por COLUMNA (exactamente un perfecto en la columna esperada); el bypass en campos de tinta sigue demolido a revisión — jamás ok falso. | CERRADA — motor v1.4.1. |
| [`recibo_pago/2026-11-25-firma-resaltada-rotulo.md`](recibo_pago/2026-11-25-firma-resaltada-rotulo.md) | P7 | Firma resaltada sobre su rótulo: pintar SIEMPRE la foto PROCESADA cuando hay rects que mostrar (cruda ≠ marco del molde). | CERRADA — feature de UI del mantenedor. |
| [`recibo_pago/2026-11-25-overlay-campos-escritorio.md`](recibo_pago/2026-11-25-overlay-campos-escritorio.md) | P7 | Overlay de campos en escritorio: capa `overlay` montada DENTRO del wrapper de zoom (escala/panea con la foto, se oculta al comparar). | CERRADA — con cambio pedido por el mantenedor. |
| [`recibo_pago/2026-11-26-archivado-automatico-captura.md`](recibo_pago/2026-11-26-archivado-automatico-captura.md) | — | ADVERTENCIA y RECHAZADA se ARCHIVAN solas con su veredicto real antes de mostrar revisión — la evidencia ya no se pierde sin pulsar nada. | VIGENTE — decisión de diseño vigente («aceptar y guardar automáticamente»). |
| [`recibo_pago/2026-11-26-dictamen-htr-por-confianza.md`](recibo_pago/2026-11-26-dictamen-htr-por-confianza.md) | — | Dictamen HTR por confianza: flag default null = OFF; la puerta de activación es el BANCO, no el deseo. | VIGENTE — flag apagado por diseño (anti-invención). |
| [`recibo_pago/2026-11-26-variantes-mismo-papel-tinta.md`](recibo_pago/2026-11-26-variantes-mismo-papel-tinta.md) | P9 | Variantes del mismo papel impreso: UN molde por familia (unión htr/obligatorio) y zonas calibradas con NEGATIVO del papel en blanco — semáforo por tinta medida. | CERRADA — motor v1.5.1; incumplimiento posterior documentado en la ficha del 27. |
| [`recibo_pago/2026-11-27-catalogo-dos-plantillas-mismo-papel.md`](recibo_pago/2026-11-27-catalogo-dos-plantillas-mismo-papel.md) | P9 | El ratio de anclas mide «¿es este papel?», no «¿qué extrae?»: UNA sola plantilla sembrada por familia; variantes de manuscrito se importan a mano. | VIGENTE — regla nueva (2026-11-27) tras reincidencia del patrón por el catálogo. |
| [`recibo_pago/2026-11-27-filter-repo-invert-paths.md`](recibo_pago/2026-11-27-filter-repo-invert-paths.md) | P14 | filter-repo sin --invert-paths borra TODO menos la lista (inclusiva por defecto): fijar el SHA del árbol esperado antes/después y re-clonar si el HEAD queda vacío. | CERRADA — purga ejecutada con orden del dueño («dueño vía sandbox»). |
| [`recibo_pago/2026-11-27-gitignore-no-desrastrea.md`](recibo_pago/2026-11-27-gitignore-no-desrastrea.md) | P13 | gitignore NO des-rastrea: la privacidad se verifica contra `git ls-files` (el índice, no la intención) — 200 archivos reales sirviéndose en repo público pese al ignore. | CERRADA — fix Agente C (c1502ce) + guardas V6 en CI. |
| [`recibo_pago/2026-12-03-votos-arnes-memoria-papel.md`](recibo_pago/2026-12-03-votos-arnes-memoria-papel.md) | P16 | Los votos del arnés se CONSTRUYEN desde vocabDeRotulos y el motor readmite SOLO cadenas declaradas (el host no puede inyectar el papel por refPaginas). | CERRADA — con auditoría independiente; orden del dueño 2026-12-03. |
| [`recibo_pago/2026-12-04-cotejo-caza-un-ok-de-la-fila-vecina.md`](recibo_pago/2026-12-04-cotejo-caza-un-ok-de-la-fila-vecina.md) | — | El cotejo cazaba un `ok` de la fila vecina: exigir exclusividad de fila/columna en el cotejo — receta v2.4.0, 10/10. | CERRADA — doctrina del repo (regla 7 del criterio). |
| [`recibo_pago/2026-12-04-tinta-fuera-de-papel-niega-ok.md`](recibo_pago/2026-12-04-tinta-fuera-de-papel-niega-ok.md) | P17 | La tinta se mide FUERA del papel y el `ok` afirma una firma que no existe: negro crudo de banda descontando el rótulo + bandera `firma_fuera_de_papel`, sin re-bajar umbrales. | CERRADA — guarda en producto desde 3.6.0 (PISO_NO_PAPEL en los 3 caminos). |
| [`recibo_pago/2026-12-04-valor-debajo-medicion-neta-cero.md`](recibo_pago/2026-12-04-valor-debajo-medicion-neta-cero.md) | — | valor_debajo con medición neta cero: el patrón real no daba señal estable — decisión de NO implementar, documentada. | CERRADA — decisión de NO implementar (regla 7 + R14); no reintentar sin medición nueva. |
| [`recibo_pago/2026-12-09-patron-suelo-corta-leader.md`](recibo_pago/2026-12-09-patron-suelo-corta-leader.md) | P9 | Regla 9 en dispositivo: un campo relacional sin suelo en el `patron` publica `ok` con el leader pegado, y ese `ok` **apaga** su propio reescalado (`zonasReescalables` solo relee lo no-`ok`). | VIGENTE — arreglado en el molde (suelo + corte del tramo con cola), verificado 8/8 en el A56 físico y no en escritorio. |
| [`recibo_pago/2026-12-09-dos-firmas-en-una-sola-raya.md`](recibo_pago/2026-12-09-dos-firmas-en-una-sola-raya.md) | — | Un rótulo repetido NO identifica un campo: el pie imprime una sola raya (`0,088..0,912`) y dos «Firma», así que los separa el `ancla.rect` declarado. El gate de colisiones solo mira solape de rects, y el `mejor` global de `buscarRubrica` es de un solo lado — hay que medir tinta POR caja y exigir que el runner imprima sus rects. | CERRADA — `firma_receptor` espejo de la izquierda (solape 0,0012), un clúster por lado, 0 colisiones, catálogo v10. |
| [`recibo_pago/2026-12-09-papel-confirma-la-caja-y-el-campo-se-mide.md`](recibo_pago/2026-12-09-papel-confirma-la-caja-y-el-campo-se-mide.md) | — | `anclaLocal` devolvía `null` cuando el papel CONFIRMABA la caja declarada: coincidencia perfecta = menos evidencia que una discordancia pequeña, y el campo de firma no se medía. Tres estados: mueve / confirma / no informa. | CERRADA — `confirmada` + `recorte_confirmado_por_papel` en el motor; firma sin trazo sale `firma_pendiente` en rojo. |
| [`recibo_pago/2026-12-09-catalogo-iba-por-delante-de-studio.md`](recibo_pago/2026-12-09-catalogo-iba-por-delante-de-studio.md) | — | El `.molde.json` del catálogo aventajaba a Studio en tres campos y el merge era el bueno; además `elegirCandidato` gana por `ratioAnclas`, así que «molde activo» ≠ «molde usado» (barrido de 15 campos contra el molde de 18). | CERRADA — fusión hacia Studio v3.9.0-firma-izq, `geometriaRef` empaquetada, `CATALOGO_VERSION` 9, test del catálogo mide los votos. |
