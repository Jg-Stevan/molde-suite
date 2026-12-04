---
id: "recibo_pago-medicion-2026-12-04"
plantilla: "recibo_pago (receta v2.4.0)"
tipo_documento: "recibo_pago"
condicion: "decisión de NO implementar: la relación candidata `valor_debajo` medida contra el lote en los dos mundos, sin tocar el motor"
herramientas_usadas: ["candidatosDeAncla", "lineasEnFaro", "probe-52 (Temp)", "barrido de tolerancia de solape"]
version_motor: "MOLDE_UNIVERSAL 3.5.0 · molde v2.4.0"
resultado: "decisión documentada"
campos_fallidos: []
metrica: { netas_sidecars: "85 debajo / 25 guardia / 2 netas → 0", netas_arnes: "44 debajo / 14 guardia / 1 neta → 0", tolerancia: "0 / 0,01 / 0,02 / 0,05 → 39 pasantes (plano)", distancia_de_las_netas: "dy 0,16–0,50 = 9 a 45 alturas de línea" }
---

## La pregunta que había que cerrar

`forma_pago` y `concepto` quedaron con hojas declaradas vacías porque en ese papel el valor va
impreso DEBAJO del rótulo, y `linea_del_rotulo` no lo alcanza (medido en #47 y #51). La candidata
era una primitiva nueva: banda = primera línea inferior al rótulo, con guardia de solape (descarta
la línea que arranca antes del borde derecho de la etiqueta, porque eso es otra columna de la misma
fila). Antes de escribirla en el motor se midió su **delta neto** con las primitivas que ya existen.

## Lo que salió: dos lecturas en un mundo, una en el otro, cero al exigir fila

| mundo | líneas bajo el rótulo | pasan la guardia | netas |
|---|---|---|---|
| sidecars de la app (4 hojas) | 85 | 25 | 2 |
| arnés (3 fotos) | 44 | 14 | 1 |

Las 3 netas caen a **0** con una sola de las condiciones que cualquier banda ya cumple: que la línea
esté a una fila del rótulo (dy ≤ 0,04) o que caiga dentro del `zona_busqueda` declarado. No es que
la geometría esté mal ajustada: **no hay dato ahí**. La prueba es simétrica — las hojas honestamente
vacías dan **0** líneas pasantes, y su única línea inferior arranca con gap −0,105…−0,135 y abre en
otro rótulo declarado.

## Y el riesgo que añade no es teórico

Las tres candidatas netas son el mismo campo (`forma_pago`), x0 0,69–0,74 y dy 0,16–0,50 — **9 a 45
alturas de línea** bajo la etiqueta —, y recaen justo en las hojas donde `linea_del_rotulo` **sí
lee**. Habría sido una **segunda banda competidora** sobre un campo ya resuelto: la clase exacta de
`ok` mentiroso que R13 cazó la ronda anterior. El barreno de la tolerancia tampoco abre nada —
barrido 0 / 0,01 / 0,02 / 0,05 da **39 pasantes en los cuatro valores** (hay zona muerta: solapes
≤ −0,064/−0,086 y pases ≥ +0,037/+0,039), así que «subir la tolerancia» no existe como arreglo.

## Regla que deja

**Una primitiva nueva se paga con medición neta antes de escribirse.** El coste de medirla fue una
sonda en Temp; el coste de implementarla sin medirla sería un segundo camino hacia el `ok` falso,
esta vez con nombre de primitiva. Si alguien la declara igual, no puede nominalizarse como lectura:
`valor_debajo_fuera_de_faro`, `valor_debajo_distancia_de_fila`, `valor_debajo_linea_de_rotulo` y
`valor_debajo_segunda_banda`, todas con `requiere_revision` obligatorio (regla 7: jamás `ok`).

Lo que se versiona en la receta es el **límite del papel**: en este impreso el hueco bajo la
etiqueta de la forma de pago lo ocupa la fila de la fecha. Un campo que se declara vacío porque el
papel no tiene dato ahí es la salida correcta, no un fallo pendiente de reparar.
