---
id: "acta-e14-banco-2026-12-04"
plantilla: "acta/e14_transmision v4.0.0 · acta/e26_parcial v2.0.0"
tipo_documento: "acta_e14 (y acta E26, mismo gesto)"
condicion: "4 fotos reales de 2 actas E14 + 6 escaneos E26 del banco del dueño, sin copiar al repo"
herramientas_anclas_usadas: ["ancla_relativa", "rotulos_de_rol", "zona_fija", "identificacion.anclas", "minimo"]
version_motor: "3.6.0"
resultado: "exito_con_cota"
metrica:
  clasificacion: "21/21 hojas identificadas y exclusivas · 0 rechazos · 0 errores"
  lectura_marco_app: "E14 4 ok/hoja (igual que el molde con nombres) · E26 3 ok/hoja"
  lectura_arnes: "0/21 y 0/42 — por el marco del faro, no por el ancla (ver causa)"
---

## Problema observado

Dos hechos del mismo banco, medidos el 2026-12-04:

1. **Privacidad.** Los moldes de acta del banco anclaban en **contenido del papel**: E26 usaba
   3 nombres de persona para sostener 18 campos de firma y E14 tenía 2 nombres de candidatos en
   sus anclas. Ninguno de los dos archivos estaba cubierto por la guarda V6 (vivían fuera del
   repo; y dentro, `e14_acta.molde.json` versionaba esos dos nombres desde que se copió).
2. **Detección.** Con los fixtures ya saneados dentro del repo y cableados al arnés, la
   identificación funciona (7/7 anclas vistas en cada hoja) pero **ningún campo lee**: 0/21 en
   E14 y 0/42 en E26, con `ancla_no_encontrada` en todos.

## Causa raíz

**La cota del faro pertenece al marco en que se midió.** Los `ancla.rect` del corpus miden
`h` 0,0046–0,0122 — una línea de la **página normalizada de la app**, que endereza por quad y
recorta el margen. El arnés (`scripts/verificar-impresos.ts`) corre Tesseract PSM 3 sobre la
**foto sin warp**, con escritorio alrededor. Sonda sobre las 4 fotos de E14 (volcado `--volcar`,
en Temp): el centro de la misma etiqueta cae a |Δ| p50 **0,10–0,35** del sitio declarado, y el
ajuste lineal por hoja da pendientes **0,03 / 0,30 / 0,66 / 0,94** con cortes **+0,12 a +0,44**.
Pendiente ≠ 1 ⇒ no es desplazamiento, es que la página ocupa otra fracción del canvas. Con un
faro de 0,007 de alto, la etiqueta está fuera de la ventana de búsqueda y `buscarAncla` no la ve
aunque el texto esté en la página (por eso la `identificacion`, que no declara ventana, sí la
encuentra: misma hoja, 7/7 anclas).

## Qué funcionó / qué no

- ✅ **Saneamiento sin pérdida de lectura**, medido A/B sobre los mismos 12 sidecars con
  `scripts/recetas/puntaje-fotos.ts`: E14 original `4 ok · anclas 15/15 · ancla_no_encontrada×9`
  vs saneado `4 ok · anclas 13/13 · ancla_no_encontrada×7` (las dos anclas que cayeron eran las
  que no casaban); E26 original `3/3/2/3/3/3 ok` vs saneado `3/3/3/3/3/3`.
- ✅ **Re-anclar la firma al rótulo de rol** en lugar del nombre: 18 campos de E26 quedan anclados
  a `MIEMBROS/SECRETARIO(S) DE LA COMISION ESCRUTADORA`, anclas exclusivas y estables del formato.
- ✅ `identificacion` con anclas de rótulo y `minimo` 3: clasifica las 21 hojas del banco con
  cero código específico de acta en el motor.
- ❌ **Quitar los faros como arreglo**: el mismo E14 sin `rect` lee `5/21` y `1/21` — confirma la
  causa — pero las 4 hojas caen en `RECHAZADA` con `falso_rechazo` (sin ventana, `buscarAncla`
  toma otra aparición de la palabra y el campo obligatorio sale `sin_lectura`). Un papel válido no
  se rechaza: el arreglo no es abrir, es **medir en el marco de lectura**.
- ❌ Calibrar un acta contra el arnés y aprobar contra los sidecars (o al revés): son dos hojas
  distintas. Es la misma advertencia de R10, ahora con números del otro lado.

## Recomendación para próximas plantillas

1. Un molde de acta **no se copia al repo**: pasa por `scripts/recetas/sanear-molde.ts` y su gate
   (`sanear-molde.test.ts`, punto fijo + rotularía en cada ancla). Ver `docs/RECETA-MOLDE.md` R17.
2. La cota de un faro se declara **en el marco donde se va a leer** (R18). Si el único OCR que
   tienes es el de la foto sin warp, los faros se miden ahí; si mides en la app, el `0/42` del
   arnés no es un fallo del molde y no se arregla tocándolo.
3. Antes de acusar a un molde de «no detecta», comprobar si la `identificacion` de la MISMA hoja
   encuentra esas palabras: si sí, el problema es la ventana, no el texto.
