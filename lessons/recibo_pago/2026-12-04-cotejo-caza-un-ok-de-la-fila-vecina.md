---
id: "recibo_pago-receta-2026-12-04"
plantilla: "recibo_pago (receta v2.4.0)"
tipo_documento: "recibo_pago"
condicion: "3 fotos del mismo papel impreso (variantes de encuadre), arnés PSM 3 sin warp + cotejo contra la verdad de terreno"
herramientas_usadas: ["linea_del_rotulo", "validar-molde --trampas", "empresa/verificar --json", "verificar-impresos --volcar", "lineasEnFaro"]
version_motor: "MOLDE_UNIVERSAL 3.5.0 · molde v2.4.0"
resultado: "parcial"
campos_fallidos: ["forma_pago", "concepto", "importe", "datos_pagador"]
metrica: { cotejo: "v2.3.0: 11 cotejados · 9 aciertos · 81,8 % · 2 INVENTADOS → v2.4.0: 10 · 10 · 100 % · 0 inventados", trampas: "T4 PASS (v2.3) → T4 FALLO declarado (v2.4) con 10 campos × 5 hojas", ok_por_hoja: "0 / 5 / 7 (antes 0 / 5 / 8 con un ok sucio)" }
---

## Problema observado

`forma_pago` con `relacion.que = 'zona'` devolvía en 2 de las 3 fotos un `ok` con
confianza 0,90 / 0,89 cuyo valor era **la fecha de la fila de abajo**, precedida por la
raya impresa de firmar. El campo estaba en su faro, la banda tenía tamaño, no contenía su
propio rótulo ni el de un vecino: **las ocho trampas dijeron PASS y el `ok` era mentira**.

## Lo que lo detectó (y lo que no)

- Lo detectó el **cotejo contra la verdad de terreno** (`scripts/empresa/verificar.ts`,
  regla 7: «dijo `ok` y no está en la verdad» = inventado). Para que eso fuera posible
  hizo falta añadir `GT_ALIAS` en `scripts/empresa/base.ts`: las fotos a-02 y a-03 son el
  mismo papel que a-01 y sin alias caían en «sin documento», o sea el cotejo era vacío.
- NO lo detectó T4, y no puede: T4 audita GEOMETRÍA (banda con tamaño, sin rótulos
  ajenos). Una banda que se solapa 0,003 con la fila vecina es geométricamente válida y
  semánticamente basura. Ninguna cota de mapa distingue «valor» de «etiqueta de otro».

## Arreglo aplicado (declarativo, sin tocar el motor)

1. `relacion.que = 'linea_del_rotulo'` (FASE F3a): la banda ES la fila del rótulo, desde su
   borde derecho. Por construcción no puede bajar a la fila de abajo.
2. `patron` que exige que el valor EMPIECE en letra: una fecha a secas nunca es forma de pago.
   La guarda de forma no depende de que la geometría acierte.
3. `limpiar_valor` que toma desde la primera letra: el impreso antepone la raya que el OCR
   saca como «_ », y sin eso el valor correcto caía a revisión por `patron_no_cumple`.

Coste medido: a-01 y a-03 pasan de `ok` (con la fecha) a `ancla_no_encontrada` honesto, porque
en ese papel el valor va impreso DEBAJO del rótulo, no a la derecha. Bajar el conteo de `ok`
cambiando lecturas falsas por vacíos declarados es la ganancia, no una regresión.

## Segunda lección: el faro filtra por el centro de la LÍNEA

`lineasEnFaro` descarta la línea OCR cuyo CENTRO queda fuera del faro. Con el OCR de campo
fusionando la fila impresa, ese centro no es el del rótulo: medido cx 0,435–0,483 en las filas
de `concepto` y `forma_pago` contra faros que cerraban en 0,29. El efecto es un diagnóstico
mentiroso — `ancla_no_encontrada` cuando el rótulo SÍ casa (candidato fuzzy 0,857) — y la
revisión se va por el camino equivocado. Regla: el faro se cotiza contra el centro de la fila
medida, no contra el rect del rótulo.

## Tercera lección: hay dos mundos de lectura

El arnés del corpus (PSM 3, sin warp ni OCR por recorte) y los sidecars de la app NO leen lo
mismo. Medido en el mismo lote: la fila de «La suma de» da **0 candidatos** fuzzy en el arnés
sobre las tres fotos y casa con score **1,000** en los sidecars de la app. Por eso el arnés
acepta `--volcar <dir>`: vuelca SUS líneas para calibrar cotas contra la geometría que el gate
efectivamente ve. Una cota ajustada solo contra sidecars de la app es una cota a re-medir.
