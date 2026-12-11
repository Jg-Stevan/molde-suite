# r21 — la firma real del bolígrafo cierra `ok`: el umbral de tinta baja de 0,03 a 0,012 (el 0,03 se había calibrado sobre tinta impresa)

Fecha: 2026-12-10 · CAMBIOS **#98** · Molde: **v1.7.7** (Studio, solo datos: sin cambios de motor)

## Contexto (pedido del dueño)

Dueño (2026-12-10): «bro revisa por qué no acepta el documento que tenemos en el
celular» y después: «ya parece ser la sensibilidad de la tinta».

Diagnóstico medido (Fase 0, en el A56, solo forma): la firma real de bolígrafo de
ese documento mide **ratio 0,020 / 0,022** en los dos campos de tinta. Con
`herencia.firma.umbral` **0,03** la banda `umbral_al_borde` es
**[0,018 · 0,042]**: las dos caen dentro → `requiere_revision` → el obligatorio no
cierra → `OBLIGATORIO_FALTANTE` → el documento no se auto-guarda.

El 0,03 no era el número del bolígrafo: r17 lo calibró con tinta **IMPRESA** del
mismo papel (vacío 0,0005–0,0014; impreso 0,045–0,057). La rúbrica de bolígrafo
es más fina y cubre menos caja. Papel impreso ≠ trazo de bolígrafo.

## Palancas del instrumento descartadas (medido)

- **Estiramiento p5–p95 del recorte**: en un recorte dominado por papel, un trazo
  que cubre ~1,2 % de la caja no llega al percentil 5; `p5 = p95 = 240` y el
  estiramiento mapea el trazo a <0 → lo **borra**. Medido con el banco sintético
  (caja 518×189 del A56, tres trazos de 2 px, 200 px de largo): la cobertura pasa
  de **0,0121 a 0,0000** en todos los grises medidos (238…90). Afecta solo a la
  tinta que ya supera el 5 % del histograma.
- **C más bajo en `adaptiveThresholdInv`**: el ratio es un escalón. Por debajo del
  acantilado C el trazo no se ve; por encima, la cobertura es geométrica y plana
  (sintético: 0,0121 para delta ≥16, 0 para delta ≤12; el gris del trazo no cambia
  la cobertura una vez cruza el acantilado). Bajar C mete el ruido del papel en la
  banda antes que el trazo.
- Conclusión: el instrumento no se toca; **se recalibra el dato**.

## Fix (datos declarados, sin motor)

- `herencia.firma.umbral` **0,03 → 0,012**; `campo_m8vgts` (obligatorio) y
  `campo_65rnht` (opcional), ambos `umbral` **0,03 → 0,012**; `version`
  **1.7.6 → 1.7.7**. `herencia.texto.umbral` queda en 0,03.
- Receta `scripts/recetas/comprobante-entrega.spec.json`: `herencia.firma.umbral`
  0,03 → 0,012 y versión 1.7.7. Es un artefacto de autoría: conserva una
  estructura más vieja que el molde de Studio (campo único `firma_comprador` con
  `umbral 0,01`), pendiente declarado abajo — esta ronda solo cambió el umbral de
  herencia.
- **Ventana medida:** vacías 0,0005–0,0015 (8× bajo el umbral; 4,6× bajo la banda
  0,0072) · bolígrafo real 0,020–0,022 (1,67× sobre el umbral; 1,19× sobre el
  techo 0,0168) · impresos 0,0416–0,0574 (≥2,5× el techo). Banda nueva
  **[0,0072 · 0,0168]**.

## Verificación del banco en Studio (v1.7.7)

Método: la decisión del motor (diligenciado / banda alta y baja / forma /
`trazos_insuficientes` / `firma_dudosa` / fondo / `anclaLocal` / gate) se
transcribió a un recomputo que reproduce **exactamente** los 10 estados
persistidos con 0,03 (**10/10**), y se re-ejecutó con 0,012. Después, tres
corridas re-ejecutadas en Studio con el molde v1.7.7 (`updatedAt`
01:31:40 / 01:32:44 / 01:32:55Z, 20:31–20:32 local), sin cambios de autoría.

| Corrida | Tinta obligatoria | Tinta opcional | Documento | Nota |
|---|---|---|---|---|
| 03 firmada (impresa) | 0,0574 `ok` (8 trazos) | 0,0456 `ok` (16) | rev 0 ⇒ **se auto-guarda** | ya pasaba con 0,03 |
| 02 vacías | 0,00053 `requiere_revision` (`trazos_insuficientes`, `firma_ausente`, `forma_sin_caja`) | **0,0349 `ok` (15)** | rev 1 (obligatorio) | el opcional salía de la banda → `ok`, como en r17 (0,0489): es tinta real |
| recortado | 0,000000 `requiere_revision` (0 trazos) | 0,0416 `ok` (11) | rev 1 | idéntico a r20 |
| 01 vacías (recomputada; ratios persistidos 0,0015/0,0013) | `firma_dudosa` | `firma_dudosa` | rev | `firma_dudosa` = 0,001 ≤ r < 0,0072 |

- **0 falsos `ok`**: ningún campo cerró `ok` con bandera de no-lectura. El único
  `ok` nuevo (02 opcional) tiene 15 trazos y conserva `forma_borrosa` y
  `ancla_*` — banderas de evidencia/procedencia, no de no-lectura.
- Las banderas del recomputo para 02/03 coincidieron con las corridas reales:
  `forma_sin_caja` aparece solo donde la densidad queda bajo 0,0072 (01 y el
  obligatorio de 02) y desaparece en 02-opcional y 03.

## Documento del dueño

- La causa MEDIDA del rechazo (la banda) desaparece: 0,020/0,022 quedan sobre el
  techo 0,0168 ⇒ diligenciado, sin banda, sin revisión por tinta.
- El acta de esa captura **no se persistió** (regla 6), así que la aceptación
  end-to-end de ESA foto no se puede re-afirmar desde memoria: queda pendiente
  re-medirla en el A56 con v1.7.7. Si su fecha es manuscrita, seguirá en revisión
  por diseño (v1.7.0 retiró `htr`): el auto-guardado dependerá de los obligatorios
  restantes.

## Gates (sin cambios de motor ni de código de apps)

- scanner-core: **561/561** (2025 asserts, 40 archivos) · `tsc` limpio.
- tamiz: **346/346** (861 asserts) · `tsc` + `lint` verdes.
- studio: **217/217** (638 asserts) · `tsc` + `lint` verdes.

## Estado y pendientes

- BD Studio en **v1.7.7** (respaldo previo `comprobante-v176-backup.molde.json` en
  Temp); export `comprobante-v177.molde.json` difiere de v176 **solo** en
  `version` y los tres umbrales (medido). Sin commits (orden del dueño).
- **A56**: medido por CDP el 2026-12-10 — está en **v1.7.6** (PENDIENTES §6), no en
  v1.7.3. El velador r21 debe sembrar v1.7.7; **pendiente físico del dueño**: las
  dos pasadas en el teléfono con v1.7.7.
- Fichas r17–r20 corregidas con la fecha de esta ronda: el A56 no quedó en v1.7.3.
- Receta de autoría desactualizada respecto del molde de Studio (ids, campo
  único, `umbral 0,01`): pendiente de reconciliar.
