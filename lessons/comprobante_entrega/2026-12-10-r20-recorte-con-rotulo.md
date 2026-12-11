# r20 — El recorte forense de las firmas sale CON el rótulo (la raya sigue guiando la caja)

Fecha: 2026-12-10 · CAMBIOS **#97** · Molde: **v1.7.6** (Studio, sin cambios de autoría)

## Contexto (pedido del dueño)

Dueño (2026-12-10): «bro, ¿por qué el texto de las firmas no entra al recorte como
lo tengo en el molde?» y después: «me gustaría que aparezca el texto para saber de
qué es la firma o manuscrito; podemos guiarnos con la línea pero que el recorte
salga con el texto».

Diagnóstico: la guía r18 (`anclaLocal`, modo `'firma'`) apoya el canto inferior de
la caja **sobre la raya impresa**. En el comprobante el rótulo se imprime **debajo
de la raya** (raya ≈0,7975 · rótulo 0,8108–0,8252), así que la caja guiada
(0,7007–0,7975) terminaba 0,013 antes del texto: el recorte forense y el overlay
mostraban la banda de tinta sin la etiqueta que dice de qué es el trazo. La caja
declarada en el molde sí incluía el rótulo, pero la guía la «corregía» sacándolo.

## Fix (motor) — caja de exhibición = caja guiada ∪ rótulo propio pegado

`packages/scanner-core/molde/universal-engine.ts`:

- `rectExhibicionConRotulo(rect, rotulo)` con `ROTULO_EXHIBICION_HUECO = 0,05`:
  une la caja con el rótulo **solo si** comparte columna (solape en x ≥ 50 % del
  ancho menor de las dos) **y** está pegado (hueco vertical ≤ 0,05). Un rótulo
  lejano o de otra columna no agranda el recorte.
- En `evaluarCampo`, para `tipo:'firma'` + `estrategia:'ancla_relativa'`:
  `rectExhibicion` (publicado en `base.rect`) y el crop forense usa la caja de
  exhibición. **La MEDICIÓN no cambia**: sigue sobre `rectTintaEfectivoMultiple`
  (que descuenta la franja de TODAS las anclas, r19). Lo que cambia es qué píxeles
  ve el operador y qué recorte guarda el reporte.
- La guarda `rectExhibicion !== resuelto.rect` evita publicar una copia cuando el
  rótulo ya está dentro (caso hoja 03): la caja queda idéntica.

## Contratos (fixtures sintéticos, regla V6)

- 3 unitarios nuevos en `anclas-multiples-firma.test.ts` («r20 — la caja de
  recorte abraza el rótulo pegado»): rótulo pegado debajo ⇒ la caja crece hasta
  su base (0,8252); rótulo dentro ⇒ la caja no cambia; rótulo lejano (y 0,9) u
  otra columna (x 0,85) ⇒ no agranda.
- 2 dorados r18 reescritos a la caja publicada nueva: raya 0,685 ⇒ caja
  0,545–0,74 (el canto sigue apoyado en la raya; se abraza el rótulo por abajo);
  raya confirmada 0,7195 ⇒ tope 0,58 intacto y base 0,74.
- Suite scanner-core **561/561** (2025 asserts, 40 archivos) · `tsc` limpio.

## Mediciones en Studio (4 corridas re-ejecutadas, 0 falsos ok)

Guardado de v1.7.6: 17:42:07 local. Re-ejecuciones: 17:43:41 / 17:45:48 /
17:46:25 / 17:47:00 (todas posteriores). Sin cambios de autoría: anclas, zonas y
umbrales intactos.

| Corrida | Votos f/f | Estado | Caja firma (y · h ⇒ base) | Recorte forense | Ratios |
|---|---|---|---|---|---|
| Recortada | **3 / 2** | revisión | 0,7007 · **0,1245** ⇒ 0,8252 = base del rótulo (antes h 0,0968 ⇒ 0,7975) | **558×152** y 563×156 (antes 119 de alto) | **0 / 0,0416** (intactos) |
| 03 firmada | 2 / 2 | **ok / ok** | sin cambio (rótulo DENTRO de la caja) | sin cambio | 0,0575 / 0,0456 |
| 02 vacías | 2 / 2 | revisión | h 0,1133 ⇒ base = rótulo | con rótulo | 0,0005 / 0,0349 |
| 01 vacías | 3 / 3 | revisión | h 0,1134 ⇒ base = rótulo (fecha: rótulo dentro) | con rótulo | 0,0015 / 0,0013 + `firma_dudosa` |

En la recortada, `anclas_rects` sigue publicando los tres hits (rótulo, vecina,
párrafo) y `ancla_rect` sigue siendo el rótulo propio: la semilla r19 no se toca.

## Gates

- scanner-core: **561/561** · `tsc` limpio.
- studio: **217/217** · `tsc` + `lint` verdes.
- tamiz: **346/346** · `tsc` + `lint` verdes.

## Estado y pendientes

- Sin cambios de molde (v1.7.6 sigue vigente); sin commits (orden del dueño).
- Velador A56 r19 sigue sembrando v1.7.6 al reconectar. **Pendiente físico del
  dueño**: el A56 quedó en v1.7.3; faltan las dos pasadas con v1.7.6.
- **Actualización r21 (2026-12-10):** el A56 no quedó en v1.7.3 — medido por CDP está en
  **v1.7.6** (PENDIENTES §6). El umbral de tinta bajó a **0,012** (ficha r21); el velador r21
  siembra **v1.7.7** y la pasada física pendiente es con v1.7.7.
