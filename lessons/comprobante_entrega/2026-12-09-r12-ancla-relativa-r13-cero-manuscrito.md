# comprobante_entrega/2026-12-09-r12-ancla-relativa-r13-cero-manuscrito.md

- **Lección (1 línea):** `ancla_relativa` + GUARDA DE ECO dentro del `patron`: el faro acotado
  perdía rótulos por corrimiento de marco, y un molde CON contrato no queda cubierto por G-11,
  así que la defensa contra «el valor es el propio rótulo» tiene que vivir en el `patron`.
- **Veredicto (2026-12-09):** VIGENTE — molde **1.7.2 en la BD de Studio** (PUT confirmado: 12 campos,
  todos `ancla_relativa`, 10 con `extraccion`+`limpiar_valor`, 14 votos y referencia conservados,
  `min_trazos` 1). Pendientes vivos al final de la ficha.

## Qué se migró y por qué

| | antes | después |
|---|---|---|
| estrategia de texto | `ancla_relacional` (búsqueda acotada al faro) | `ancla_relativa` (rótulo buscado en toda la página; la caja es OFFSET del ancla) |
| búsqueda de letra a mano | `htr` + `realce` en el campo de fecha del cierre | ninguno (R13, directiva del dueño 2026-12-09: solo texto impreso + tinta de firma) |
| contrato de valor | `patron` + `limpiar_valor` sin guarda de eco | misma pareja, con la frase de rótulos declarados negada en el `patron` |

## Medido (números y banderas; sin valores ni identidades — regla 6)

- **Lote de 4 fotografías reales, arnés headless del motor de campo** (`puntaje-fotos.ts`,
  sidecars del marco de página normalizada, `--giro auto`):
  - con faro acotado: `ancla_fuera_de_zona` ×4, ×3, ×7 · score 8.3 / 25.0 / 8.3 / 16.7.
  - con `ancla_relativa`: **cero** `ancla_fuera_de_zona` · score **41.7 / 50.0 / 58.3 / 16.7**.
    Idéntico tras quitar `htr`/`realce` (1.7.0): la lectura de texto impreso no depende de eso.
- **Falso ok por eco de rótulo** (regla 2), medido en la app sobre 1 de las 4 fotos: el valor
  publicado era el propio rótulo del campo y salió `LEÍDO OK`. Causa encadenada:
  `siguiente_linea` no encontró línea en `radio` (0.02) → recorte de la `zona`, que nace a
  ~+0.007 del techo del rótulo, o sea SOBRE la fila fusionada (R8); y `esFragmentoDeRotulo`
  (G-11) **no se consulta** cuando el campo declara `patron` o `limpiar_valor`
  (`valor-relacional.ts:263`) — que es justo lo que exige R9. Consecuencia: G-11 no protege los
  moldes con contrato; la guarda tiene que ser formato declarado.
- **Prueba de la guarda** (compilación del motor, `compilarPatron`: anclado + flags `i`):
  8/8 secuencias de rótulos declarados RECHAZADAS (incluida la fila fusionada de vecinos),
  9/9 datos reales del lote y del banco ACEPTADOS. Sin grupos de captura, para no mover los
  índices del anti-repetición que ya usaban dos campos.
- **Banco generado del dueño** (`03-GENERADOS/comprobante_entrega`, 8 hojas A + 5 F, arnés real
  `verificar-impresos.ts --sin-control`): **13/13 identificadas**, 0 rechazos, **0 falsos ok**,
  0 errores. Lecturas por estado: A 54 `ok` / 34 `requiere_revision` / 8 `firma_pendiente`;
  F 36 `ok` / 22 `requiere_revision` / 1 `firma_pendiente` / 1 `no_encontrado`. El único
  «ok sin confianza» de la regla 2 es un campo de TINTA (`firma_con_tinta`), no texto.
- **App (Studio → Verificación, 17 corredores con 1.7.0):** hojas A **10/12** con lectura de
  texto válido **90.9 %** y diligenciado (tinta) **0 %** → `FALTA FIRMA` (el papel dice firmas
  vacías: no afirmó firma); hojas F **11/12** con tinta **100 %**; las 4 fotos reales **5/12 a
  9/12** (lectura 45.5 %–81.8 %). Arnés: 15 votos (4 de la referencia), peso 30/30, conf 1.00,
  residuo 0.0012–0.0042, escala ~0.97 × ~0.96.
- **Fecha del cierre:** revisión por contenido (regla 7) en varias hojas. La atribución inicial
  («la fila impresa trae mes y año sin día») era FALSA: la inspección del HTML del generador
  muestra la fecha COMPLETA impresa en tipografía cursiva; el OCR de imprenta (PSM 3/6) a veces
  solo transcribe el tramo final. El `patron` se amplió (1.7.1) para aceptar «mes de año»,
  tramos «de-AAAA» y formatos numéricos, y sigue RECHAZANDO fragmentos huérfanos («de 2026»
  solo) — esa lectura parcial queda en `REVISAR` por contenido, no por falta de alternativa.

## Cierre de la ronda (mismo día, 1.7.1)

- **Causa raíz de la fila de dirección partida: CSS del generador del banco**, no del motor. La
  clase `.mini` de los valores hijos de dirección llevaba `font-size`+`font-weight` pero NO
  `display:block` (sus hermanos `.lbl`/`.val` sí), así que el valor salía INLINE a la derecha del
  rótulo; el papel real lo imprime DEBAJO (fila fusionada R8). Parche al HTML de las 13 hojas
  con respaldo `.orig-2026-12-09` ANTES de tocar.
- **Dos guardas del motor compartido** (`valor-relacional.ts`, medidas con sondas sobre el
  sidecar volcado del arnés):
  - `lineaSiguiente` devolvía la MISMA línea del rótulo cuando el ancla caía DENTRO del bbox de
    su línea fusionada (el guard de solape al 50% no la descartaba) → falso eco tipo «NRO.». Nuevo
    guard: centro del ancla dentro de `[y0−1, y1+1]` ⇒ es SU línea, se descarta.
  - `palabrasEnBanda` ampliaba +25% del ancho de la ancla hacia la derecha; cuando la columna ya
    viene cotada al vecino (rect resuelto por relación) eso metía la celda ajena («110-30 110-30»).
    Con rect cotado se pasa `derecha=0` (borde exacto + 2px). `valorRelacionalDe` recibió el 6º
    parámetro opcional `bandaRect`; lo alimentan universal-engine (`resuelto.rect`) y el arnés.
- **Números del banco corregido (arnés real, 13/13 identificadas, 0 rechazos, 0 falsos ok):**
  A: `ok` 54 → **80** (calle 8/8, número 8/8, piso 7/8, depto 7/8; 2 `no_encontrado` en piso/depto
  de la variante que los imprime vacíos; 6 revisiones restantes = cursiva parcial, contenido).
  F: `ok` 36 → **51** (los cuatro campos de dirección 5/5). Lote de 4 fotos reales idéntico a
  1.7.0 (41.7 / 50.0 / 58.3 / 16.7, cero trampas R11). Golden scanner-core 517/517, relacional
  55/55, `erroresContrato = []`.
- **Gate de apps cerrado:** Tamiz 346/346 + typecheck + lint; Studio 217/217 + typecheck + lint.
  Un fallo de lint NO era del motor: `useReferenciaImagen` seteaba estado dentro de un efecto →
  reescrito con flag claveado a la URL (sin efecto), comportamiento idéntico.
- **Spot-check UI (Studio → Verificación, re-ejecución automática al seleccionar la corrida):**
  con 1.7.1 en la BD, F-03 sube a 91.7 % con dirección y NRO `ok` y fecha `REVISAR` por cursiva
  parcial (44 % conf); A-06 —la hoja del eco «NRO.» en PSM 6— pasa de 75 % a **83.3 %**: calle y
  número (con sufijo declarado en el patrón) `ok`, cero eco, y los dos pendientes son honestos
  (firma sin tinta en hoja A + fecha cursiva). Overlay de palabras ancla/valor dibujado sobre la
  MISMA imagen de la corrida (regla 5), arnés 15 votos · peso 30/30 · conf 1.00 · residuo 0.0013.

## Pendientes que deja esta ronda

1. Productora de sidecar desde la capa de texto del PDF (medir columna sin depender del raster).
2. Modo `linea_anterior` para la franja que se lee ARRIBA del rótulo (hoy se resuelve con banda alta).
3. Re-medir el `umbral` de tinta con la referencia actual (`min_trazos` 1 declarado en el molde).
4. «Probar Plantilla» desde el Editor sigue bloqueado por el gate de lectura de la referencia
   (fecha cursiva y firma vacía en la hoja de referencia imprimible): el flujo de Verificación
   (botón + / re-ejecución) funciona; si se quiere el atajo del Editor, hay que declarar la
   referencia con variante legible o eximir campos cuyo hueco es conocido.

## Ronda 1.7.2 — calibración de dirección en foto real (2026-12-09)

- **Directiva del dueño:** «calibra el radio y la tolerancia del ancla para que la hoja 01 real
  cierre los campos de dirección sin inventar lecturas».
- **Verdad de píxeles medida primero:** el raster del arnés headless (marco EXIF, sin warp) pierde
  TODA la banda derecha de la 01 (no ve NRO./PISO/DPTO./Teléfono) y recorta el valor de CALLE a
  «lle 45…»; el raster warpeado de la app (920×1171) sí lee la columna derecha. Reproducir el warp
  del arnés y concluir con él habría sido FALSO: la última palabra es la app (así lo declara el
  propio header de `verificar-impresos.ts`). Toda la calibración se midió re-ejecutando en Studio.
- **Causa raíz del «invento» en CALLE: NO era el radio ni la tolerancia del ancla.** El ancla
  aterizaba bien en el mini-rótulo y `siguiente_linea` traía la línea de valor correcta; el daño lo
  hacía el `limpiar_valor` `^(?:CALLE\s+)?(.{3,}?)…`: con el flag `i` de `compilarPatron`, el
  prefijo opcional se comía la palabra «Calle» DEL PROPIO VALOR (la dirección empieza con la misma
  palabra que el rótulo — es la trampa R11 documentada en la `nota` del campo). Resultado publicado
  en la 01: «45 $t 12-34» (sin «Calle»). La `nota` ya declaraba que «Calle 45 …» es dato impreso y
  NO eco; el `limpiar` la contradecía.
- **Arreglo:** quitar el prefijo `^(?:CALLE\s+)?` del `limpiar_valor` de CALLE → `^(.{3,}?)\s*[|.,;:]*\s*$`.
  La guarda de eco NO se pierde: `guardaEco` (nuevo-molde) ya inyecta en el `patron` la negativa de
  «valor igual al rótulo» y el anti-repetido `(\S{3,})[ \t]+\1` caza el caso fusionado «CALLE Calle».
  **Cero cambios de radio/tolerancia/ancla** — tocarlos para cerrar PISO habría sido inventar.
- **Medido en la app (re-ejecución de las 3 fotos reales, v1.7.2):** CALLE publica ahora la dirección
  completa («Calle 45 … 12-34»; el glifo `#` sale como `$`/`H` según la hoja — ruido de OCR sobre
  píxel real, no invención). Hoja 01: 8/12 → **9/12**, lectura 72,7 % → **81,8 %**; hoja 03 8→9/12;
  hoja 02 6→7/12. `FALTA FIRMA` se mantiene honesto (papel de firmas vacías).
- **PISO en la 01 NO cierra y NO se fuerza:** el rótulo «PISO» no aparece legible en el raster de la
  app (ningún candidato ≥ `ANCLA_SCORE_MIN`), y `ancla_relativa` busca en TODA la página, así que ni
  radio ni `holgura` lo fabrican. Queda `no_encontrado`/revisión por contenido (regla 7), que es la
  salida correcta: cerrar ahí sería inventar lectura.
- **Banco (arnés real, v1.7.2):** A 8/8 y F 5/5 identificadas, 0 rechazos, **0 falsos ok**, 0 errores;
  ok total A 80 / F 51 idéntico al v1.7.1 corregido, calle 8/8 y 5/5. Golden scanner-core 517/517,
  scripts 116/116. `erroresContrato = []`. PUT 1.7.2 confirmado en la BD de Studio (12 campos, 14 votos,
  referencia conservada).
- **Fuera del molde (UI de Studio, mismo día):** el dueño no podía **duplicar** la plantilla. Medido por
  red: `POST /api/moldes` → **400** `Estructura de molde universal inválida`. Causa en
  `MoldesTab.tsx` (`duplicar()`): renombraba el `id` de todos los campos, y `respaldos` cita
  `origen`/`destino` por ese `id` → referencias colgantes y `esMoldeUniversal` rechaza la copia. Sonda:
  el mismo JSON pasa `esMoldeUniversal` y `erroresContrato = []` **conservando** los ids. Arreglo: no
  renombrar (el id solo debe ser único dentro del molde). Duplicado ejecutado por UI: copia con v1.7.2,
  12 campos, 1 respaldo, 14 votos y la referencia compartida; `documento` sin tocar (en el teléfono una
  absorbe a la otra). Studio 217/217 + typecheck + lint. Fila #84 de `docs/CAMBIOS.md`.
- **Copia vaciada (directiva del dueño 2026-12-10, PUT 200):** `campos: []` y `respaldos: []` — la única
  entrada de `respaldos` citaba el `id` de un campo borrado, y vaciar campos sin podarlo deja
  referencias colgantes. Se conservan el papel (`documento`, `identificacion`, `huella`), la `herencia`
  de umbrales y la referencia con sus 14 votos de rótulos medidos. Medido: `POST/PUT /api/moldes` solo
  aplica `esMoldeUniversal`, que **sí** pasa con cero campos; el aviso «campos no puede estar vacío: un
  molde sin campos no valida nada» vive en `erroresContrato` (gate de autoría/publicación), así que la
  copia es un cascarón para re-autorizar, no un molde publicable. El Editor la abre limpia («Campos del
  molde 0», sin banner de error). El original queda intacto en 1.7.2 con sus 12 campos.
