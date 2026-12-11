---
id: "recibo_pago-a56-2026-12-09"
plantilla: "recibo_pago_copia v3.8.4-linea"
tipo_documento: "recibo_pago"
condicion: "foto de celular sobre mesa, importada al teléfono por el arnés de `_banco/`, motor Tesseract 4.0.0_fast"
herramientas_usadas: ["ancla_solo_textual", "ancla_respaldo", "extraccion_relacional", "limpiar_valor", "patron", "reescala_zonas"]
version_motor: "3e5698c + reescalado de zonas sin versionar (reescala-zonas.ts)"
resultado: "fallo_precision"
campos_fallidos: ["campo_z4d3sy", "campo_g7zzyc", "campo_pzzwz8"]
metrica: { veredictos_ok: "12/13 hojas al 100% con dos falsos ok; 8/8 limpios tras el arreglo", zonas_correctas: "13/13 anclas de identificación" }
---

## Problema observado

Barrido de 13 hojas en un Galaxy A56 físico (no en escritorio), con el molde del catálogo
sembrado y `CATALOGO_VERSION` 7. Dos violaciones de la regla 2, invisibles en el escritorio:

1. `campo_z4d3sy` (obligatorio, `extraccion_relacional` por ancla) publicaba
   `ok` con el **leader del rótulo pegado**: el valor llevaba cola de glifos
   («OO») tras el dato. 6 de 13 hojas, siempre con `ree:0` — la pasada alta
   nunca se disparó porque el campo ya estaba `ok`.
2. En una hoja el mismo campo publicó `ok` con **solo un conector** del tramo
   intermedio («de»), conf 0,93 y `fl:[]` ⇒ auto-guardado. La autoría permitía
   2 caracteres.

Además: sin `ancla_respaldo` en las dos anclas de identificación, el `con` suelto
daba 6 ocurrencias por hoja (regla 7: afirmar con ancla ambigua).

## Causa raíz

El campo leía por relación la línea del rótulo completa y su `limpiar_valor`
solo cortaba terminadores cuando **no** quedaba nada detrás. Con el patrón de
letras de mínimo 2, cualquier resto de leader seguía siendo un valor «legal» y
`compilarPatron` (universal-engine.ts, ancla a `^(?:patron)$`) lo aprobaba.

La doble pasada no lo corregía: `zonasReescalables()` relee solo lo que está
no-`ok` o con conf bajo `CONF_MIN`, así que un valor sucio que pasa el patrón
**desactiva** su propia reparación. La regla 9 es la que faltaba: declarar el
formato del dato, no confiar en el recorte.

## Qué funcionó / qué no

- ✅ `patron` con suelo de 3 caracteres + rama en `limpiar_valor` que corta el
  tramo de puntos/glifos **también con cola detrás** (grupo 1). Offline 36/36
  crudos medidos; en el teléfono: 8/8 hojas limpias, la que debía ir a revisión
  fue a `requiere_revision` con `patron_no_cumple` y su recorte.
- ✅ `ancla` + `ancla_respaldo` cruzados (RUT ↔ CIF): 13/13 hojas con las dos
  anclas resueltas.
- ❌ Confiar en el barrido de escritorio para dar por bueno un molde: los dos
  falsos `ok` solo aparecieron en el dispositivo.
- ❌ `bun a56-cdp.ts` sin `--recargar` tras fijar el molde: el `moldeActivo.v1`
  de localStorage es el candidato 0 del router y `dedupPapel` conserva el
  primero, así que la fila sembrada nueva **queda tapada** por el activo viejo.

## Recomendación para próximas plantillas

Un campo de texto leído por relación no puede aprobarse con un patrón cuyo
mínimo esté por debajo de la longitud del dato más corto posible: el suelo del
`patron` es la única red que queda cuando `limpiar_valor` falla, porque un valor
sucio que pasa el patrón apaga el reescalado. Y todo barrido que decida un
molde se mide en el dispositivo, no solo en escritorio.

## Cierre (2026-12-11)

Decisión vigente, sin re-medición nueva: el patrón con suelo 3 + `limpiar_valor`
con grupo 1 es contrato del motor y ya rige el molde publicado; la receta
`scripts/recetas/recibo-pago.spec.json` es anterior a esa ronda y **no se
regenera** (deriva v2.4.0 → v2.5.2, ver su `_deriva`). Lo que se portó a la
receta es el contrato de tinta r23: `min_trazos: 2` explícito en las dos firmas
y el `umbral` de firma declarado no-decisorio.

Verificación física del lote `01-RECIBO-DE-PAGO`: **BLOQUEADA, sin números
transcritos**. Medido el 2026-12-11: el corpus no existe en disco (`find` sobre
el repo no devuelve ninguna foto `recibo-a-impreso-*`, y el README del banco se
retiró el 2026-11-30: esa ruta es local y regenerable) y el A56 no responde
(`adb` no está en PATH). Desbloqueo: re-encuadrar el lote en `_banco/` y correr
`scripts/verificar-impresos.ts --imagenes <lote> --molde <recibo_pago_copia>`,
anotando por hoja los veredictos con 0 falsos `ok` como criterio (regla 2).
