# r22 — una firma VACÍA sale en rojo «FALTA FIRMA»: cero trazos no es «insuficiente», es ausente

Fecha: 2026-12-10 · CAMBIOS **#99** · Molde: **v1.7.7** (sin cambios de autoría; fix de motor)

## Contexto (pedido del dueño)

Dueño (2026-12-10): «bro si una firma esta vacia que salga en rojo indicando y
avisando que falta la firma».

Es la regla del 2026-11-30 que ya vivía escrita en el código: «si un campo de
firma no tiene trazo se marca en ROJO». El rojo existía —`firma_pendiente` se
pinta como `ausente` en `presentacion.ts` y Studio/Tamiz lo muestran como
`FALTA FIRMA`—, pero una firma con **cero** trazos no llegaba a él.

## Diagnóstico

Desde r17 los dos campos de tinta del comprobante declaran `min_trazos: 2`. En
`evaluarCampo` la bandera `trazos_insuficientes` (0 < 2) se evaluaba en el gate
**antes** de la rama de obligatoriedad, así que una hoja en blanco caía en
`requiere_revision` (ámbar «REVISAR»), no en `firma_pendiente` (rojo «FALTA
FIRMA»). El mismo orden existía en `proyectarPorArnes`, que forzaba
`requiere_revision` con cualquier cuenta bajo `min_trazos`.

Consecuencia: las dos apps ya pintaban bien los estados; el error era que el
motor **nunca entregaba** `firma_pendiente` a una zona en blanco. Studio y Tamiz
mostraban lo mismo (revisión), pero no lo que el dueño pidió (rojo).

## Fix (motor, tres ediciones)

- `firmaVacia = esFirma && mfFirma !== null && mfFirma.trazos === 0`
  (`universal-engine.ts:2493`).
- Gate: `(trazosInsuficientes && !firmaVacia)` (`:2544`): cero trazos ya no
  dispara revisión; la bandera `trazos_insuficientes` se sigue publicando.
- Proyección del arnés (`:4474`): bajo `min_trazos`, solo `mf.trazos > 0`
  fuerza `requiere_revision`; con 0 el estado baja a la rama normal, que para un
  obligatorio con ancla encontrada es `firma_pendiente`.

Semántica resultante:

| Trazos | Estado | Lectura visual |
|---|---|---|
| 0 | `firma_pendiente` (obligatorio) | **rojo FALTA FIRMA** |
| 1 … `min_trazos`−1 | `requiere_revision` | ámbar REVISAR (un trazo parcial puede ser una rúbrica mínima; no se afirma ausencia) |
| ≥ `min_trazos` | medición normal por ratio/bandas | ok o revisión según tinta |

Presentación, molde y apps **no se tocaron**: `firma_pendiente` ya era rojo en
`presentacion.ts` (veredicto `ausente`), en `verificacion-veredictos.ts` de
Studio (XCircle «FALTA FIRMA») y en `VerificacionDocumental.tsx` de Tamiz.

## Test

Nuevo en `recorte-tinta-bw.test.ts:436` («0 trazos → firma_pendiente (rojo),
conserva firma_ausente + trazos_insuficientes y bloquea el auto-guardado»):
página sintética con reglas impresas y la zona de firma en blanco, molde con
`min_trazos: 2`. Asserts: `trazos === 0`; banderas `firma_ausente` +
`trazos_insuficientes`; `estado === 'firma_pendiente'`;
`veredictoDe(firma) === 'ausente'`; `requiere_revision === true`; el
obligatorio aparece en `obligatorios_faltantes`. Archivo **13/13**; suite
**562/562** (2032 asserts, 40 archivos) + `tsc` limpio.

## Verificación en Studio (v1.7.7, 4 corridas)

Para habilitar «Re-ejecutar con cambios guardados» se re-guardó la plantilla
(mismo contenido: `json` byte-idéntico al export, solo subió `updatedAt`) y se
re-ejecutaron las cuatro corridas.

| Corrida | Firma obligatoria | Opcional (fecha) | Documento |
|---|---|---|---|
| 02 vacías | **`firma_pendiente`** · ratio 0,000545 · 0 trazos · banderas `ancla_consensuada`, `recorte_guiado_por_regla`, `forma_borrosa`, `forma_sin_caja`, `firma_ausente`, `trazos_insuficientes` | `ok` 0,0348 (15 trazos) | rev 1 · score 75 · falta además «Número de Documento» (`patron_no_cumple`) |
| recortada | **`firma_pendiente`** · ratio 0 · 0 trazos · + `ancla_solo_textual` | `ok` 0,04162 (11) | rev 1 · score 91,7 |
| 03 firmada | `ok` 0,05754 (8) | `ok` 0,04561 (16) | rev 0 · score 83,3 ⇒ **se auto-guarda** |
| 01 vacías | `requiere_revision` · `firma_dudosa` · ratio 0,00152 · **2 trazos** (extensión 0,119) | `requiere_revision` (2 trazos) | rev 1 · score 75 |

- **UI medida**: 02 y recortada pintan tarjeta `border-danger/30
  bg-danger-surface/60` y badge `bg-danger/15 text-danger-text` con «FALTA
  FIRMA» y sub «Sin trazo de firma · caja 0,1% · negro 2,8%»; 03 sale `ok/ok`
  rev 0; la 01 muestra badge ámbar «REVISAR» (`bg-warning/15`), como
  corresponde a sus 2 componentes.
- **0 falsos `ok`**: ningún campo cerró `ok` con bandera de no-lectura; las
  hojas sin firma siguen bloqueando el auto-guardado
  (`obligatorios_faltantes` = «Firma del comprador o autorizado»).
- **La 01 NO es vacía según el motor**: dos componentes conectados (densidad
  0,15 %) pueden ser una rúbrica mínima; el fix no los declara ausencia. Si se
  quisiera rojo también ahí haría falta un criterio de «trazo espurio» por
  densidad/extensión, medido contra firmas reales pequeñas — no se improvisó.

## Gates

- scanner-core: **562/562** (2032 asserts, 40 archivos) · `tsc` limpio.
- tamiz: **346/346** (861 asserts) · `tsc` + `lint` verdes.
- studio: **217/217** (638 asserts) · `tsc` + `lint` verdes.

## Estado y pendientes

- Sin cambios de molde, receta ni apps: solo motor + test. Sin commits (orden
  del dueño).
- **A56 pendiente del dueño**: la corrida física con v1.7.7 sigue sin hacer
  (velador `velador-a56-r21.sh` listo, teléfono en uso durante la ronda). En el
  teléfono el rojo «FALTA FIRMA» es la conducta de Tamiz ya vigente (regla
  2026-12-07); lo nuevo es que una zona en blanco llega al estado correcto.
- Regla 6: verificación solo en vivo (BD/UI); sin fotos ni recortes persistidos.
