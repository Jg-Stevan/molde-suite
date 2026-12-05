---
id: "recibo_pago-tinta-2026-12-04"
plantilla: "recibo_pago (receta v2.4.0)"
tipo_documento: "recibo_pago"
condicion: "foto real de hoja SIN rúbrica (rotulada «firmas vacías»), con la sombra del escritorio entrando en el pie de página"
herramientas_usadas: ["rectTintaEfectivo", "fraccionNegro", "otsuThreshold", "bboxPapel (Temp)", "medir-tinta-firmas.ts", "medirFondoZona (motor)"]
version_motor: "detectado en MOLDE_UNIVERSAL 3.5.0 · corregido en 3.6.0 (arnés scripts/verificar-impresos.ts + motor)"
resultado: "fallo_precision corregido en el arnés y LLEVADO AL PRODUCTO (motor, UI y acta)"
campos_fallidos: ["firma_emisor", "firma_pagador"]
metrica: { ok_antes: "2 cajas con firma_con_tinta", ok_despues: "0", negro_papel: "0,000–0,081 fotos · 0,007–0,041 escaneados", negro_sombra: "0,553–1,000", corte: "PISO_NO_PAPEL 0,5 · margen 6,8×", lote: "18 ok → 16 ok · 0 falsos ok" }
---

## Problema observado

`scripts/verificar-impresos.ts --corpus` cerraba `ok` con `firma_con_tinta` en las dos cajas de
firma de `01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-03.jpg`: densidad de banda
**0,0632** y **0,0474** contra un umbral declarado de **0,020**. Es un papel sin trazo —el propio
nombre del archivo lo dice, y la verificación visual lo confirma—, así que el `ok` no medía una
firma: medía la franja de sombra que el escritorio proyecta bajo el pie de la hoja.

El gate no lo vio por una razón mecánica: `falsosOk()` filtraba `tipo === 'texto'`, de modo que una
FIRMA en `ok` con cualquier bandera negadora pasaba verde. La guarda de la regla 7 (hecha el
2026-12-03 para `ancla_no_encontrada` + `respaldo_sustituye`) tenía la puerta abierta por el lado
que no miró.

## Causa raíz

`binarizeNoLines` umbraliza **contra la propia zona recortada** (método deSauvo/local). Si la caja
es mitad papel y mitad sombra, el histograma tiene dos modos oscuros y el corte cae en el medio:
todo lo más oscuro que el papel sale como «trazo». La densidad resultante es una propiedad del
fondo, no de la tinta. Por eso `0,553` y `0,971` de negro crudo dentro de la caja —valores
imposibles en una firma manuscrita sobre papel— son el discriminante, y ningún `ratio` de tinta lo
puede ser: sobre sombra, la densidad sube sola.

No es un defecto del motor de campo (que mide tinta para casillas y rúbricas, no para firmar el
veredicto de firma): la decisión de `ok` de una firma vivía solo en el arnés, así que el falso
positivo era del instrumento con el que se aprueba.

## Qué funcionó / qué no

- ✅ **El negro crudo de la banda descontando el rótulo** (`fraccionNegro` sobre
  `rectTintaEfectivo`): separa sin calibrar un umbral por documento. Corte 0,5, con **6,8× de
  margen por debajo** (0,081 → 0,553) y apenas **0,053 por encima**: el corte está pegado al extremo
  del grupo de sombra, así que es un umbral DEFENSIVO sobre 2 cajas medidas, no una constante del
  documento. Con más banco hay que re-medirlo (y `medir-tinta-firmas.ts` lo que imprime es exactamente
  eso: los dos extremos y el margen).
- ✅ **Negar el `ok` con bandera nominal** (`firma_fuera_de_papel`) en vez de re-bajar el umbral:
  baja el umbral y las 4 hojas del comprobante caen a `no_encontrado` por otro motivo. El
  contrafactual medido (devolver las dos cajas a `ok` en una copia del informe) muestra
  `OK SIN VERDAD: 2 lecturas · 2 pares` → con la guarda, `0 · 0`.
- ✅ **Hacer correr `scripts/medir-tinta-firmas.ts`**: estaba muerto desde que la BD de Studio
  desapareció (abría `apps/molde-studio/prisma/db/custom.db` y, mientras tanto, leía resultados
  persistidos en lugar de ejecutar el motor). Reescrito sobre el `--json` del arnés, agrega las
  13 cajas y publica el corte con su margen.
- ❌ **La geometría contra la caja de papel.** `bboxPapel` (rejilla → `otsuThreshold` → componente
  conexo → bbox) da `fuera = 1,00` en la hoja 01, pero `−0,00` en las 02 y 03, que son justo las que
  tenían el falso ok: con papel claro y escritorio claro Otsu los fusiona y la caja «es» toda la
  imagen. Una guarda de posición aprobada contra una hoja que sí separa no sirve para el lote.
- ❌ **Descontar el rótulo impreso.** Cambia cero el resultado en este corpus: el rótulo «Firma»
  cae DEBAJO del rect, sin solape en Y, así que la banda efectiva es el rect entero. La corrección
  es buena (coincide con el motor) pero no era la causa.

## Dónde quedó la guarda (el día siguiente, en el producto)

Medido en el arnés, decidido en el arnés: mientras `evaluarCampoFirma` del script fuera lo único
que negaba el `ok`, Tamiz podía afirmar la misma firma sobre la misma sombra. La misma regla vive
ahora en `packages/scanner-core`:

- `PISO_NO_PAPEL` se declara **una vez** en `molde/imageproc.ts` y lo importan motor, arnés y el
  agregado de medición. Una constante copiada en dos lados es dos constantes.
- `medirFondoZona(crop)` se aplica en los **tres** caminos que pueden cerrar una firma en `ok`:
  presencia en `evaluarCampo`, la posición proyectada y `aplicarEscalonTinta` — este último es el
  que MUEVE la caja al trazo, y una sombra también agrupa píxeles oscuros.
- La señal viaja: `negro_banda` en `ResultadoCampoUniversal` → `dominio/types.ts` → puente de
  Tamiz (`evaluacion.ts`) → fila «Fondo de la banda» en `presentacion.ts`. Sin el puente el número
  se queda en el motor y nadie lo puede leer (ronda #36 perdió así `fuente:'tinta'`).
- La guarda es **independiente del kill-switch**: `medicionBruta:false` borra la clave del acta pero
  NO cambia el veredicto. Un interruptor de diagnóstico no puede tener bajo el pie una decisión.
- Fijado con fixture SINTÉTICO (`molde/fondo-papel.test.ts`, regla V6): papel+trazo cierra `ok`,
  sombra+trazo afirma densidad (`ratio ≥ umbral`) y niega veredicto. Esa disparidad es la prueba de
  que la guarda está mirando el fondo y no la tinta.
- Coste de escribir el fixture, medido con sonda: una rúbrica sintética tiene que dar **dos
  componentes separados** y un clúster de ≥`anchoClusterFrac 0,18` del ancho de RASTREO (la página
  entera, no la banda), o `buscarRubrica` no publica candidato y el escalón no cierra nada. Con un
  solo trazo el cierre se frena por `trazos_insuficientes` (`RUBRICA_FIRMA_MIN_TRAZOS = 2`).

## Recomendación para próximas plantillas



1. Antes de aprobar una firma, preguntar **si la caja está sobre papel**, no solo si tiene trazo:
   el negro crudo del fondo de la banda es la señal. Si pasa de ~0,5, la caja no afirma nada y va a
   `requiere_revision` con bandera nombrada (regla 7: jamás `ok`).
2. Un gate por banderas tiene que recorrer **todos los tipos de campo**. Filtrar por `texto` deja
   pasar exactamente las firmas y las casillas, que son donde el veredicto se apoya en una medida.
3. Declarar el umbral de tinta SIN declarar la validez del fondo es media guarda: en este lote las
   dos cajas falsas venían del papel 03 y las tres hojas hermanas (01, 02) tenían el mismo problema
   sin ancla, o sea `no_encontrado` por casualidad.
4. Defecto de molde que queda escrito (no tocado): `firma_emisor` y `firma_pagador` resuelven el
   MISMO ancla-fragmento (`0,313..0,348 × 0,835..0,842`, alto 0,007) porque ambos anclan en la
   cadena «Firma» y solo los separa el `rect`. Es la causa de los FALLO T2/T3 del auditor de recetas,
   y el arreglo es declarativo (anclar cada firma a su propio rótulo), no de medición.
