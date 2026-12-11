---
id: "recibo-pago-dos-firmas-una-raya-2026-12-09"
plantilla: "recibo_pago_copia v3.10.0-dos-firmas"
tipo_documento: "recibo_pago"
condicion: "una sola raya impresa con dos rótulos «Firma»; hoja firmada por los dos lados, hoja con rayones y hoja sin tinta, medidas con el motor de campo (Tesseract 4.0.0_fast / litert para la referencia de autoría)"
herramientas_usadas: [ancla_local, buscarRubrica, marcarColisiones, rotuloHermano, puntaje-fotos, medicion-ancla-local]
version_motor: "2a88844"
resultado: "exito_con_hallazgo"
campos_fallidos: []
metrica: { rayas_impresas_en_el_pie: 1, rotulos_firma: 2, clusters_de_tinta_por_caja: 1, solape_central_de_las_cajas: 0.0012, campos_del_molde: 19 }
---

## Problema observado

La izquierda ya se medía sola, así que para la derecha se pedía «lo mismo, del otro lado». El
papel no cooperó como se esperaba: en el pie **no hay dos líneas de firma**, hay **una sola
raya continua** impresa de `0,088` a `0,912` (medido a 1600 px de ancho con
`reglasHorizontales`), y encima **dos rótulos «Firma»** — el izquierdo en `0,2917` y el derecho
en `0,6673`, ambos en la misma fila (`y 0,8726` / `0,8745`). El rótulo, por tanto, **no dice
qué firma es**; lo dice su posición. Dos campos con `ancla.texto: "Firma"` son, sobre el OCR,
indistinguibles: lo que los separa tiene que estar declarado.

## Causa raíz

No es un fallo, es el contrato del arnés: `buscarAncla` resuelve la ocurrencia **por cercanía al
`ancla.rect` declarado**. Si los dos campos apuntaran al mismo rect, ambos leerían la misma
palabra, `marcarColisiones` vería `ancla_rect` con IoU > 0,8 y tumbaría los dos a
`requiere_revision` con `ancla_colision` — ninguna firma cerraría nunca. Con rects separados, la
misma función toma la otra rama: `mismaEtiqueta` sin solape de cajas ⇒ **ni `ancla_colision` ni
`etiqueta_compartida`**, cada campo sentencia lo suyo.

## Qué funcionó / qué no

- ✅ Declarar la derecha como **espejo del mismo reparto** de la izquierda: `zona` idéntica
  (`0,376 × 0,087`, offset `-0,1685 / -0,0658`) anclada en su propio rótulo. Las dos cajas parten
  la raya en `0,500` y `0,4988` — un solape central de **0,0012** de la hoja, despreciable frente
  al IoU 0,8 del gate, y sin reclamo doble de tinta.
- ✅ Medir la separación con tinta real antes de publicar: `buscarRubrica` sobre las dos cajas
  devolvió **un clúster por lado** — `0,218..0,432` (izquierda) y `0,579..0,804` (derecha) — con
  `mejorEnBanda` distinto para cada campo. El `mejor` global era el de la derecha, así que
  cerrar `ok` por `mejor` habría pintado la misma rúbrica en las dos firmas; es `mejorEnBanda` lo
  que decide.
- ✅ `anclaLocal` confirma **las dos** cajas donde la raya está en cuadro: delta `0,0000` en la
  hoja firmada y `0,0129` en la de rayones. El testigo del papel no es exclusivo del lado
  calibrado.
- ✅ `rotuloHermano` queda disponible gratis: mismo texto, misma fila (|dy| < 0,05) y reparto
  horizontal de `0,376` (dentro de 0,02–0,6) — si en una foto se lee un rótulo y el otro no, la
  caja se traslada por plantilla en vez de extrapolar.
- ❌ Confiar en el informe del runner para creer que la desambiguación funcionaba:
  `scripts/recetas/puntaje-fotos.ts` **no sacaba `rect` ni `ancla_rect`** en su JSON, así que
  «los dos dan `fuente: ancla`» era compatible con ambos anclados en la misma palabra. Se añadió
  la geometría a la salida; con ella se vio `0,2917` / `0,6673` y, en el recorte desplazado de la
  hoja de rayones, `0,2240` / `0,6424` — cada campo siguiendo SU rótulo.
- ❌ Medir la derecha en la foto del dueño que usamos para la izquierda: `SIN-FIRMAS-01.jpg` no
  trae el pie legible (8 líneas, ninguna «Firma»), así que los dos campos caen en
  `ancla_no_encontrada` + `arnes_geometria_insuficiente`. La autonomía termina donde termina la
  evidencia del papel; esa hoja hay que volver a encuadrarla.

- ❌ Crear que la desambiguación quedaba probada en Tamiz porque el molde estaba sembrado: en el
  A56 la siembra actualiza la fila de IndexedDB pero **no** el molde ACTIVO
  (`localStorage` `tamiz.moldeActivo.v1`), y `candidatosDeSesion` pone el activo delante — dos
  barridos seguidos evaluaron un molde de 18 campos sin que nada lo advirtiera. Con el activo ya
  fijado, el teléfono mide bien las dos cajas (`recorte_confirmado_por_papel`, delta `0,0015` /
  `0,0018`, tinta `0,027` / `0,034` sobre umbral `0,01`) pero **ninguna cierra `ok`**: su OCR no
  hita el rótulo «Firma» (13 de 15 anclas, `rescatados: 2`), la caja viene del arnés y
  `lectura_inferida` prohíbe el `ok`. La misma foto y el mismo molde en Studio sí anclan las dos
  (`0,291` / `0,669`) — la diferencia es la escala de análisis, no la declaración.

## Recomendación para próximas plantillas

Cuando un formato repite un rótulo (dos «Firma», dos «Fecha», «Folio» en cabecera y pie), **el
rótulo no es la identidad del campo: lo es el `ancla.rect` declarado**. Cada ocurrencia necesita
su rect medido en el marco del motor de campo, y la separación hay que comprobarla con tinta —
`buscarRubrica` por caja, no el global — porque el gate de colisiones solo mira solape de rects.
Y antes de dar por buena una desambiguación, exige que el instrumento la imprima: un runner que
no reporta sus rects no puede probar que dos campos leyeron palabras distintas.

## Cierre (2026-12-11)

El hallazgo se conserva y el porte a motor ya está hecho: el `ancla.rect`
declarado decide la identidad de cada firma (r19), `buscarRubrica` por caja
elige el clúster de tinta (`mejorEnBanda`), `anclaLocal` confirma la caja contra
el papel (r18) y `rectExhibicionConRotulo` sirve el recorte con su rótulo (r20).
Desde r23 la tinta es binaria: `PISO_TINTA_FIRMA` 0,003 y `min_trazos: 2` en las
dos firmas de la receta; `firma_dudosa` queda como diagnóstico, no como gate.

Pendiente único y **BLOQUEADO con evidencia** (2026-12-11): reencuadrar la hoja
sin firmas del dueño (`SIN-FIRMAS-01.jpg` no trae el pie legible — 8 líneas,
ninguna «Firma»). La foto no está en el repo (regla 6) y el A56 no responde
(`adb` no está en PATH). Sin ese reencuadre no hay medición física nueva que
anotar; no se transcribe ninguna cifra anterior como si fuera de hoy. Desbloqueo:
re-encuadrar el pie, medir las dos cajas con `buscarRubrica` y anotar el delta de
`anclaLocal` y el ratio de tinta por hoja.
