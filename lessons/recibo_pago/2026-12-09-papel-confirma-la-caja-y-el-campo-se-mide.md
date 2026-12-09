---
id: "recibo-pago-ancla-local-confirmada-2026-12-09"
plantilla: "recibo_pago_copia v3.9.0-firma-izq"
tipo_documento: "recibo_pago"
condicion: "hoja impresa con las dos cajas de firma vacías y hoja firmada, importadas por el arnés de `_banco/`; motor Tesseract 4.0.0_fast"
herramientas_usadas: [ancla_local, zona_declarada, min_trazos, tinta_binaria]
version_motor: "8d40beb + `confirmada` en ancla-local.ts (sin versionar al medir)"
resultado: "exito_con_hallazgo"
campos_fallidos: []
metrica: { firma_izquierda_sin_firmar: "firma_pendiente con recorte y caja roja", hoja_firmada: "ok · fuente ancla", falsos_ok: 0 }
---

## Problema observado

`firma_emisor` del recibo NUNCA se medía. En la hoja sin firmar el campo terminaba
`fuente: 'referencia'` con `arnes_geometria_insuficiente`: sin recorte, sin veredicto, sin
colores — la tarjeta decía «ubicación aproximada» y el operador no sabía si faltaba la firma
o faltaba el motor. No era un fallo de OCR ni de tinta: era un fallo de **señal**.

## Causa raíz

`anclaLocal` compara la raya impresa contra la caja que declara el molde. Cuando la raya caía
**exactamente donde el molde ya ponía la caja** (delta < `ANCLA_INSIGNIA`), la función devolvía
`null` por conservadurismo — «no hay nada que mover». Y el llamador leía `null` como
«el papel no informa», así que el recorte seguía siendo plantilla: sin `rect` medido no hay
pasada de alta, no hay umbral y no hay veredicto. La coincidencia perfecta con el papel era
premiada con menos evidencia que una discordancia pequeña.

## Qué funcionó / qué no

- ✅ Devolver la señal con su grado: `{ caja, senal, delta, confirmada }`. `confirmada` no mueve
  nada (manda la caja declarada) pero **sí mide**: la franja deja de ser plantilla, el rótulo
  impreso «Firma» se descuenta de la tinta y el campo se sentencia. Bandera
  `recorte_confirmado_por_papel`, censada en `BANDERAS_DE_PROCEDENCIA` y legible en el forense.
- ✅ Presentación honesta en los dos sentidos: `veredictoDe` pinta `firma_pendiente` en rojo
  («FALTA FIRMA») con la caja y el recorte B/V; la hoja firmada del banco sigue cerrando `ok`
  con `fuente: ancla` — el rojo no se disparó por vacío.
- ✅ El `null` de `anclaLocal` deja de atravesar la puerta del gate: un `local` no nulo salta el
  filtro de `!geometriaSolida` y el soporte de banda que producía `arnes_geometria_insuficiente`.
- ❌ Tratar «coincide con lo declarado» como ausencia de información. Un testigo del papel que
  confirma es información; solo `null` significa «no informa».
- ❌ Medir esto solo en escritorio: en Studio el campo se veía «aproximado» y pasaba.

## Recomendación para próximas plantillas

Cuando el motor compare una plantilla contra el papel, la salida tiene tres estados, no dos:
**mueve**, **confirma**, **no informa**. El segundo certifica la zona y habilita la medición del
campo; confundirlo con el tercero deja al documento sin evaluar y al operador sin razón. Y toda
caja de firma dibujada sobre una raya impresa debe declarar `min_trazos`: es lo que separa la
rúbrica del rayón.
