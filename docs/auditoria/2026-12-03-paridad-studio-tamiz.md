# Paridad Molde Studio ↔ Tamiz — matriz medida (ronda #37, fase P0)

Fecha: 2026-12-03. Apps medidas en escritorio: Tamiz `localhost:3100`, Molde Studio
`localhost:3200`. Corpus: **las 3 fotos reales del dueño** de
`01-RECIBO-DE-PAGO/real` + `escaneado/pag-01.png` como control plano. **Nada
sintético.** Este documento contiene **cifras y banderas**: ningún valor de campo
(nombre, DNI, importe) entra aquí ni en fixtures.

## 0. Respuesta a la pregunta del dueño

> «¿Por qué no queda igual que en Molde Studio… si aquí se usa Tesseract como motor?»

El motor y el OCR **sí son los mismos**: mismo `evaluarDocumentoUniversal`, mismo
Tesseract `4.1.0`… en la práctica `4.0.0_fast`, idioma `spa`, OEM 1, PSM 3. La
divergencia no viene del reconocedor sino de **tres cosas que las apps le entregan
al motor**, y la primera es la que explica los peores números:

| # | Divergencia | Prueba |
|---|---|---|
| **D-1** | **No corren el mismo molde.** Tamiz evaluaba una plantilla de 12 campos con zona de firma `w = 0.340 × h = 0.062`; Studio una de 9 campos con `w = 0.381 × h = 0.086` (36 % más de área). **Es la causa dominante**: al importar el JSON de Studio en Tamiz, las cajas coinciden a ±0.007, el dictamen de la firma ausente pasa a `firma_pendiente` (igual que Studio) y `ratio_rect` deja de estar clonado del `ratio`. | §2, **§4-A** |
| **D-2** | **El preprocesado del OCR de página es distinto.** Studio binariza + margen + DPI 300 sobre un lienzo forzado a 1000 px; Tamiz pasa el canvas crudo, sin filtro ni margen. Se ve en las anclas del encuadre: **46-48 en Studio frente a 6-9 en Tamiz** con el mismo molde. Decide si el rótulo «Firma» aparece y, si no aparece, la fuente cae a `referencia` y **el ratio no se mide** (sale `null`). | §3, §4-E2 |
| **D-3** | **Tamiz llama al motor con `previews: false`.** Por eso no hay `rect_muestra` ni `crop` — y por tanto el recorte no puede ser igual al de Studio. | §5 |
| D-4 | Tamiz pasa `lineas` y Studio no; Tamiz usa 3 presupuestos de rescate en tres llamadas y 6 en la cuarta. | §6 |
| D-5 | **La escala del lienzo NO es la causa principal** (era la hipótesis del informe #36). | §4 (E1/E2/E3) |

## 1. Corpus y dimensiones reales

| Archivo | Dimensiones | Naturaleza |
|---|---|---|
| `recibo-a-impreso-firmas-vacias-01.jpg` | 2008 × 1506 (apaisado) | foto, sin firmas |
| `recibo-a-impreso-firmas-vacias-02.jpg` | 2005 × 1504 | foto, solo firma izquierda |
| `recibo-a-impreso-firmas-vacias-03.jpg` | 1971 × 1478 | foto, ambas firmas |
| `pag-01.png` | 1700 × 2200 (vertical) | escaneo plano, control |

La foto procesada que Tamiz saca del pipeline (`acta.fotoProcesada`, guardada en el
anillo de evidencia) mide **1410 × 1817** para `-02` y **1352 × 1798** para `-03`: el
core gira el recibo a vertical y entrega un lienzo de ~1400 px de ancho. El informe
`2026-12-02-informe-tamiz-a56.md` habla de «1242 × 1600»; esa cifra es del A56, no de
escritorio, y **no debe usarse como referencia de calibración**.

Studio, en cambio, **fuerza 1000 px de ancho para cualquier imagen**:
`apps/molde-studio/src/lib/ocr/pdf-client.ts:7` (`TARGET_WIDTH = 1000`) aplicado en
`renderDocumento` línea 84 (`drawScaled(src, TARGET_WIDTH)`) antes de OCR y motor.

## 2. D-1: los dos programas no evalúan la misma plantilla

| | Tamiz (lo que usó el router en estas corridas) | Studio |
|---|---|---|
| Molde | `Recibo de pago — C (mixto)` (12 campos) · para `pag-01` eligió `Recibo de pago` (10 campos) | `Recibo de pago (REC A · impreso, firmas vacías)` v1.0.0, `cmx3dc9f30000wab0spqkr60c` (9 campos) |
| ids de firma | `firma_emisor`, `firma_pagador` | `campo_y3yywh`, `campo_31dwbk` |
| ancho de zona | `rect.w = 0.340` | `rect.w = 0.381` |
| alto de zona | `rect.h = 0.062` | `rect.h = 0.086` |
| umbral | `0.02` (visible en el reporte) | `0.02` (el reporte **no** lo propaga: sale `·`) |
| `paginasRef` | 0 | 1 (con `ocrRef` persistido) |
| `rect_muestra` | ausente | presente cuando `encuadre_ajustado` |

Con zonas de 0.340 × 0.062 frente a 0.381 × 0.086 —un **36 % de diferencia de área**—
es imposible que los `ratio` coincidan aunque el resto del pipeline fuera idéntico. El
`ratio` de tinta se calcula sobre la caja declarada, así que la caja es parte de la
medición. **Esta divergencia se arregla con datos, no con código.**

## 3. Matriz por imagen

Leyenda: `fuente` = de dónde sacó el motor la caja (`ancla` = rótulo «Firma» localizado
por OCR; `arnes` = proyección homográfica; `referencia` = respaldo sin verificar,
**sin medición**). `anclas` = anclas que sostuvieron el encuadre.

### `-03` (ambas firmas) — el caso BUENO

| App | ok/total | score | anclas | firma izq. | firma der. |
|---|---|---|---|---|---|
| Studio | 9/9 | **100** | 48 | `ok` `ancla` **0.0811** (rr 0.0603 / nr 0.0842) | `ok` `arnes` **0.0596** (rr 0.0448 / nr 0.0975) |
| Tamiz | 10/12 | 8.3 | 9 | `ok` `ancla` **0.0835** (rr 0.0835 / nr 0.1151) | `ok` `arnes` **0.0591** (rr 0.0591 / nr 0.1214) |

Brecha de tinta: **+3 % y −0,9 %**. Banderas idénticas en la firma derecha
(`ancla_no_encontrada+rotulo_hermanado+zona_proyectada`). **Cuando el OCR encuentra los
rótulos, las dos apps dan prácticamente lo mismo.** Esto es lo que refuta la hipótesis
de la escala: 1000 px vs 1410 px no produce ningún efecto visible aquí.

### `-02` (solo firma izquierda)

| App | ok/total | score | anclas | firma izq. | firma der. |
|---|---|---|---|---|---|
| Studio | 8/9 | 88.9 | 46 | `ok` `ancla` **0.0779** (rr 0.0590 / nr 0.0907) | **`firma_pendiente`** `ancla` **0.00042** (rr 0.0063 / nr 0.0443) |
| Tamiz | 8/12 | 6.7 | 9 | `ok` `ancla` **0.0909** (rr 0.0909 / nr 0.1232) | **`requiere_revision`** `ancla` **0.00108** (rr 0.0011 / nr 0.0542) |

Tres lecturas:
1. Izquierda **+17 %** en Tamiz: caja más estrecha (0.340 vs 0.381) → D-1.
2. Derecha: 0.00042 vs 0.00108 — los dos son «no hay trazo» — y sin embargo el
   **dictamen cambia**: Studio dice `firma_pendiente`, Tamiz `requiere_revision`. El
   defecto anotado del cierre #37 queda confirmado, y §4 E-A muestra que **no es del motor
   de decisión sino de la caja medida**: 0.00108 cruza el umbral de `firma_dudosa`,
   0.00002 no.
3. `ratio_rect`: en Studio es menor que `ratio` (densidad de la caja completa frente a
   la del trazo); en Tamiz es **idéntico a 4 decimales** → la medición informativa de
   la caja entera está cayendo sobre el recorte del trazo. Parecía síntoma de D-3; §4 E-A
   lo atribuye a la caja ajustada del molde `C (mixto)` (ver F-A).

### `-01` (sin firmas) — el caso MALO, en dirección contraria a lo esperado

| App | ok/total | score | anclas | firma izq. | firma der. |
|---|---|---|---|---|---|
| Studio | 1/9 | **11.1** | 39 | `requiere_revision` **`referencia`** `ratio = —` | `requiere_revision` **`referencia`** `ratio = —` |
| Tamiz | 8/12 | 6.7 | 9 | `requiere_revision` `ancla` 0.0219 (`umbral_al_borde`) | `requiere_revision` `ancla` 0.0036 (`firma_dudosa`) |

Aquí **Studio gana peor, no Tamiz**: sus anclas del arnés colapsan
(`arnes_geometria_insuficiente` + `fallback_no_verificado`) y cae a `referencia`, que no
mide tinta. Además las posiciones proyectadas salen invertidas
(`fecha_emision` en `y = 0.851`, cuando en `-02` está en `y = 0.148`). **El resultado
depende de si el OCR de página localizó o no los rótulos impresos**, no del motor de
tinta: esa es D-2.

### `pag-01` (control plano)

| App | Molde usado | ok/total | score | anclas | firmas |
|---|---|---|---|---|---|
| Studio | REC A (9) | 5/9 | 55.6 | 14 | `ok` `ancla` 0.0412 / `ok` `ancla` 0.0375, ambas con `encuadre_ajustado` y `rect_muestra 0.294 × 0.096` |
| Tamiz | `Recibo de pago` (10) | 10/10 | 100 % (bruto 7.7/10) | — | auto-guardado: **no entra al anillo de evidencia** |

El escaneo plano es el único caso donde Tamiz queda por encima, y además **eligendo otra
plantilla** y aprobando por auto-guardado. No hay comparación directa posible mientras
exista D-1.

## 4. Experimentos de aislamiento

**E-A — el decisivo: Tamiz corre el corpus con el JSON de Studio** (importado por
PLANTILLAS → Cargar Molde .json, y activado; mismo `moldeId`, mismos ids de campo, misma
zona, mismo umbral):

| Imagen | App | ok/total | anclas | firma izq. | firma der. |
|---|---|---|---|---|---|
| `-02` | Studio | 8/9 | 46 | `ok` `ancla` **0.0779** rr 0.0590 rect `0.126,0.806,0.381×0.086` | **`firma_pendiente`** `ancla` **0.00042** rr 0.0063 rect `0.496,0.810,0.381×0.086` |
| `-02` | Tamiz (REC A) | **8/9** | **6** | `ok` `ancla` **0.0684** rr 0.0514 rect `0.119,0.805,0.381×0.086` | **`firma_pendiente`** `ancla` **0.00002** rr 0.0058 rect `0.489,0.811,0.381×0.086` |
| `-01` | Studio | 1/9 | 39 | `requiere_revision` `referencia` ratio null | idem |
| `-01` | Tamiz (REC A) | **6/9** | 6 | **`firma_pendiente`** `ancla` 0.00095 rect `0.122,0.810,0.381×0.086` | **`firma_pendiente`** `ancla` 0.00082 rect `0.490,0.812,0.381×0.086` |
| `-03` | Studio | 9/9 | 48 | `ok` `ancla` 0.0811 | `ok` `arnes` 0.0596 |
| `-03` | Tamiz (REC A) | auto-guardado (sin fila en el anillo: aprobó) | — | — | — |

Lo que produce cambiar solo el molde, sin tocar una línea de código:

1. **Las cajas coinciden.** `rect` de Tamiz `0.119,0.805,0.381×0.086` frente a Studio
   `0.126,0.806,0.381×0.086`: Δ ≤ 0.007 en x, 0.001 en y, **idéntico en w y h**. Con el
   molde propio de Tamiz la caja era `0.340×0.062` y el `y` caía en 0.785-0.793.
2. **El dictamen coincide.** La firma derecha de `-02` pasa de `requiere_revision` a
   **`firma_pendiente`**, que es lo que Studio daba y lo que el dueño pidió
   («si un campo de firma no tiene trazo se marca en rojo»). **El defecto anotado
   `firma_pendiente` no era un defecto de Tamiz: era el molde `C (mixto)`**, cuya zona
   más angosta y más alta-medida daba `ratio = 0.00108` → `firma_dudosa` en lugar de
   `firma_ausente` (`ratio = 0.00002`). Y en `-01`, las dos firmas sin trazo quedan ahora
   `firma_pendiente` en ambas columnas.
3. **`ratio_rect` deja de estar clonado del `ratio`** (0.0514 vs 0.0684). Es decir, el
   defecto F-A que se atribuyó a `previews: false` **dependía del molde**, no del flag:
   con `zona_busqueda: null` y caja `0.34×0.062`, la caja declarada y el bbox del trazo
   daban el mismo rectángulo. Queda corregido en §8.
4. **`umbral` llega al motor** (`u=0.02` en el reporte de Tamiz; Studio no lo propaga).
5. **Lo que NO cambia: la tinta medida.** `-02` izq. 0.0779 → 0.0684 (**−12 %**) y solo
   quedan las anclas: **46 de Studio frente a 6 de Tamiz**. Esa brecha sí es D-2 y es la
   que queda por cerrar.
6. **Dato incómodo y útil:** en `-01`, con el mismo molde, **Tamiz aprueba 6/9 y Studio
   se hunde a 1/9**. La divergencia no es «Tamiz lo hace peor»: es que las dos apps
   entregan material de OCR distinto al mismo motor.

**E1 — Studio come la foto procesada de Tamiz** (mismo JPG que sale del pipeline de
Tamiz, 1410 × 1817 y 1352 × 1798, subido a Studio tal cual):

| Entrada | Studio score | firma izq. | Tamiz (referencia) |
|---|---|---|---|
| `-02` original (→1000 px) | 88.9 | 0.0779 `ancla` | 0.0909 |
| `-02` procesado de Tamiz | 88.9 | **0.0945** `arnes` (`zona_proyectada`); la derecha cae a `referencia` con **`rubrica_fuera_de_banda`** | 0.0909 |
| `-03` original | 100 | 0.0811 `ancla` | 0.0835 |
| `-03` procesado de Tamiz | **44.4** (anclas 6, `ey = 1.41`) | **0.1187** (`encuadre_ajustado`, `rect_muestra 0.406 × 0.122`); der. 0.0555 con `arnes_escala_por_recorte` | 0.0591 |

Alimentar Studio con la imagen ya rectada **acerca su número al de Tamiz** (0.0779 →
0.0945, frente a 0.0909), es decir: lo que mueve la aguja es **qué imagen llega al
motor** (recorte, rectificación, rotación), no el ancho de píxeles en el que se pinta.

**E2 — Tamiz come el original re-escalado a 1000 px de ancho** (la «paridad de lienzo»
que proponía el plan P1):

| Entrada en Tamiz | ok/total | score | anclas | firmas |
|---|---|---|---|---|
| `-02` original (2005 px) | 8/12 | 6.7 | 9 | `ancla` 0.0909 / `ancla` 0.00108 |
| `-02` a 1000 px | **4/12** | **3.3** | **5** | **`referencia` sin ratio** ×2, `rotacion_90_corregida` |
| `-03` original (1971 px) | 10/12 | 8.3 | 9 | `ancla` 0.0835 / `arnes` 0.0591 |
| `-03` a 1000 px | **3/12** | **2.5** | **5** | **`referencia` sin ratio** ×2, `rotacion_90_corregida` |

**Bajar Tamiz a 1000 px no lo acerca a Studio: lo rompe.** El `ratio` desaparece, el
arnés pierde anclas y aparece una corrección de rotación de 90° que no existía a
resolución completa. Studio sobrevive a 1000 px porque **su OCR recibe otra cosa**:
binarizado, margen y DPI 300 (tareas #35 y #37). Tamiz binariza/margina/DPI **solo en
`bridge/ocr.ts` para el texto de página** — y aún así sin el filtro previo que el
verificador de Studio aplica sobre el lienzo evaluado.

**Conclusión del aislamiento:** la escala es **D-5 (descartada)**. La causa dominante es
**D-1 (molde distinto)** y se cierra con datos (§4 E-A). La causa que queda abierta es
**D-2 (preprocesado del OCR)**, visible como la brecha de anclas 46↔6 y el −12 % de tinta
en `-02`; **D-3 (`previews:false`)** es lo que impide el recorte igual al de Studio.

## 5. D-3: `previews: false` en Tamiz

`apps/tamiz/src/lib/documento/molde/evaluacion.ts` pasa `previews: false` en las cuatro
llamadas (`:332`, `:378`, `:415`, `:520`). En el motor,
`universal-engine.ts:1324` (`aplicarEncuadreVisual`) hace `if (!previews) continue;`,
así que en Tamiz nunca se fija `rect_muestra` ni se sobrescribe `crop`. Medido: en las
5 corridas del anillo, `rect_muestra` y `crop` están ausentes; en Studio `rect_muestra`
aparece con `encuadre_ajustado` (`pag-01`: 0.294 × 0.096) y `crop` está presente en las
firmas. **Mientras Tamiz no active `previews`, el requisito «el recorte debe ser igual
al de Studio, con la palabra «Firma» dentro» (tarea #74) es inalcanzable**, porque el
encuadre visual es justo el que amplía el recorte hasta unir banda ∩ trazo.

## 6. D-4: divergencias de llamada, medidas en el código

| | Tamiz | Studio |
|---|---|---|
| `lineas` al motor | sí (línea OCR de la app) | no |
| `rescatePresupuesto` | 3 / 3 / 3 en `:332/:378/:415`, omitido → default 6 en `:520` | un solo valor por corrida |
| `recortes` | no se pasan | sí |
| `canvasesBw` | no se pasan | sí |
| `previews` | `false` | `true` |
| `refPaginas` / `lineasRef` | no | sí (`paginasRef` 1 con `ocrRef`) |

## 7. Orden de fases corregido por evidencia

El plan aprobado (`.qoder/plans/empty-cloud-trout.md`) ponía **P1 = «el mismo lienzo»**
en primer lugar. §4 E2 demuestra que esa fase, tal como está escrita, **empeora Tamiz**.
Reordenación, sin añadir dependencias ni tocar el detector de recorte:

1. **A — unificar el molde (era P4). MEDIDO, funciona: §4 E-A.** El JSON de Studio
   (`cmx3dc9f30000wab0spqkr60c`) ya está importado y ACTIVO en Tamiz de escritorio; con él
   las cajas coinciden a Δ ≤ 0.007 en x / 0.001 en y e idénticos w·h, `ok/total` pasa a
   `8/9` como Studio, `umbral` llega al motor y el dictamen de la firma sin trazo es
   `firma_pendiente` en las dos apps. **Lo que queda por hacer es de datos, no de código:**
   ajustar `zona_busqueda` por columna en las plantillas propias de Tamiz (ningún
   `rect.w > 0.45`) para que el router no vuelva a elegir zonas de 0.34 × 0.062, y que el
   `Acta`/resumen informe qué plantilla usó (F-C/F-D). Tarea #73.
2. **B — preprocesado OCR compartido (era P2).** Subir a `scanner-core` la cadena
   upscale → B/W → margen 3 % → DPI 300 → reescalar y usarla en Tamiz, de modo que el
   motor reciba el mismo material de página. Tarea #71. **Es la palanca real de paridad.**
3. **C — `previews: true` + `recortes` + `canvasesBw` en Tamiz (parte de P1).** Sin el
   cambio de ancho: Tamiz se queda con su lienzo de ~1400 px. Es lo que produce
   `rect_muestra` y el recorte con «Firma» dentro (requisito #74). Tarea #70 (re-escopada:
   ya no persigue `ratio_rect`, que §4 E-A demostró dependiente del molde).
4. **D — un solo `rescatePresupuesto` y dejar de pasar `lineas`** (era P3). Tarea #72.
5. **E — re-medir esta matriz.** Criterio de cierre: `-02` y `-03` con la misma fuente
   (`ancla`) y el mismo dictamen en ambas apps, `|Δratio| ≤ 0.005` en las firmas y
   `rect_muestra` presente en Tamiz.

**Descartado:** forzar el lienzo de Tamiz a 1000 px (P-1 del informe #36).

## 8. Defectos nuevos que deja esta ronda

- **F-A (§3 `-02`, corregido por §4 E-A):** `ratio_rect === ratio` en las 5 corridas con
  el molde `C (mixto)`. No era el flag `previews`: con el molde de Studio la medición
  vuelve a distinguir caja de trazo (0.0514 vs 0.0684). **El defecto real es de plantilla**
  — `zona_busqueda: null` con una caja tan ajustada que coincide con el bbox del trazo.
- **F-B (§3 `-01`):** Studio puede caer a `referencia` sobre una foto real y devolver
  `ratio = null` con el rótulo impreso presente; el veredicto pasa a depender del OCR de
  página, que no comparte preprocesado con Tamiz.
- **F-C (§3 `-02`, resuelto por §4 E-A):** el desalineamiento
  `firma_pendiente` ↔ `requiere_revision` venía del molde activo de Tamiz, no del motor de
  decisión. Cerrado cambiando la plantilla; queda como lección: **el `Acta` de Tamiz no
  avisa cuando el router cambia de plantilla** (usó `C (mixto)`, `Recibo de pago` y
  `REC A` en la misma sesión, según la foto).
- **F-D (§3 `pag-01`):** el router de Tamiz elige plantillas distintas para fotos y para
  el escaneo plano del mismo documento, y aprueba por auto-guardado un documento que
  Studio califica 5/9.

## 9. Reproducibilidad

Corridas de Studio: subidas una a una al tab Verificación con `warp ON` y `tinta bw ON`,
molde `cmx3dc9f30000wab0spqkr60c` abierto; lectura por `GET /api/pruebas` +
`GET /api/pruebas/{id}` (`resultados`), scripts `esperar-corrida.mjs` y
`listar-moldes.mjs`. Corridas de Tamiz: pantalla → Importar / Elegir imagen, lectura del
anillo IndexedDB `e14-diag-v1` (store `corridas`, índice `por_ts`) y exporto de la foto
procesada con descarga Playwright. Las copias a 1000 px se generaron con
System.Drawing (`reescalar.ps1`), JPEG q95, sin tocar el original. Los artefactos del rig
viven fuera del repo (`~/.qoder/.playwright-mcp/verif37/`) y se limpian en el cierre #68.
