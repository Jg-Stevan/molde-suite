# r18 — Firmas del comprobante ubicadas POR EL PAPEL en la pasada normal (ancla local)

Fecha: 2026-12-10 · Plan: `eager-lagoon-lamprey` · CAMBIOS **#95** · Molde: **v1.7.5** (Studio)

## Contexto (decisión del dueño)

- Dueño (2026-12-05, fase 2): «manda el ancla local» — el papel dice dónde va la
  firma (la raya impresa sobre la que se firma), aunque el molde la haya dibujado
  medio renglón corrido. Escalones: ancla local → proyección afín → zona declarada + aviso.
- Dueño (2026-12-10, origen de esta ronda): «ubicar la firma como en recibo de pago»
  — en el recibo la caja la pone la raya impresa, pero eso vivía **solo en el bloque
  del arnés** (`universal-engine.ts:4009+`, para huérfanos `fuente:'referencia'` +
  `ancla_no_encontrada`). Un rótulo que SÍ se leía dejaba la caja FIJA a la plantilla:
  los campos de firma del comprobante «están fijos».

## Cambio en el motor (referencias, no memoria)

- **Escalón 1 en `evaluarCampo`** (`universal-engine.ts:2260-2284`): para
  `tipo:'firma'` + `estrategia:'ancla_relativa'` con `resuelto.ancla_rect`, corre
  `anclaLocal(tintaFuente, resuelto.rect, 'firma', resuelto.ancla_rect)` **antes de medir**,
  muta la caja in situ y publica el testimonio:
  - `delta < ANCLA_INSIGNIA` (0,015) ⇒ `recorte_confirmado_por_papel`, caja intacta;
  - `delta ≤ RECORTE_INCOHERENCIA` (0,12) ⇒ canto apoyado en la raya,
    `recorte_guiado_por_regla` / `recorte_guiado_por_caja` + `recorteDelta`;
  - `delta > 0,12` ⇒ caja declarada intacta + `recorte_declarado_incoherente` +
    `requiere_revision` (la geometría nunca produce `ok` — reglas 1 y 7).
- **Guarda de contigüidad** (`ancla-local.ts:64` `ANCLA_ROTULO_CONTIGUO = 0,06`): con
  rótulo declarado, la vía del canto solo escucha rayas contiguas al rótulo
  (`min(|r.y−cy|, |r.y+r.h−cy|) ≤ 0,06`); sin candidatas ⇒ `null` — el papel calla y
  la caja queda como la dibujó el molde. La misma función alimenta el bloque del arnés
  ⇒ huérfanos cubiertos por la guarda sin tocarlo.

## El `ok` falso que cazó la guarda (medido en Studio)

Tras el escalón sin guarda, la hoja 01 (firmas vacías) dio **`ok`/`ok` score 91,7** con
`recorte_guiado_por_caja` (δ 0,081/0,108; ratio 0,046 con **74 trazos**): la semilla-por-
rótulo no disparó (la raya vive ARRIBA del centro del rótulo) y el canto emparejó el
**borde de la tabla de ítems (0,3165)** con la **raya de firmar (0,5174)** como «recuadro» —
la caja subió sobre renglones impresos y el veredicto los certificó como trazo. Viola
regla 7; la guarda lo elimina: 0,5174 es contigua al rótulo (≤0,06), 0,3165 está a 0,21.

## Mediciones (forma y números; regla 6)

Studio v1.7.5, tres hojas del mismo papel, campos `campo_m8vgts` / `campo_65rnht`:

| Hoja | m8vgts | 65rnht | Testimonio del papel |
|---|---|---|---|
| 01 (firmas vacías) | rev · ratio 0,0016 · `recorte_guiado_por_regla` δ 0,0293 | rev · ratio 0,0014 · sin bandera | caja sobre la raya (banda vacía) / calla (raya lejana) |
| 02 | rev · `recorte_guiado_por_regla` δ 0,030 | rev · `recorte_guiado_por_regla` δ 0,033 · ratio 0,0348 | ambas rayas contiguas; 65rnht pasó de `ok` 0,0489 a **rev 0,0348** (más estricto) |
| 03 (física firmada) | **ok 0,0546** rev 0 | **ok 0,0489** rev 0 | **sin testigo** — ver limitación |

- **0 falsos ok** en las tres hojas; 03 reproduce el veredicto r17 exactamente.
- Gates tras la guarda: scanner-core **551/551** + tsc limpio · tamiz 346/346 + tsc + lint ·
  studio 217/217 + tsc + lint.

## Limitación medida: la rúbrica rompe la raya (hoja 03)

Trazado sobre el canvas del motor (hoja 03, `reglasHorizontales` en la ventana ±0,16):
m8vgts solo ve `[0,309]`, 65rnht `[0,299, 0,306, 0,311, 0,352, 0,442]` — **la raya de
firmar (~0,517/0,526) no se detecta** porque la rúbrica cruzada rompe la racha continua
que exige el kernel de `tabla-imagen` (la franja queda dividida en segmentos bajo el
umbral de `kH`). Es limitación **preexistente del detector** (también afecta al bloque
del arnés, no es regresión de la guarda): el papel calla y la caja declarada conserva
el veredicto r17 (que es correcto: la firma SÍ está y mide 0,049-0,055). Fix del kernel
(abrir la racha con tolerancia al cruce de tinta) queda fuera del alcance de esta ronda.

## Estado y pendientes

- v1.7.5 en BD Studio (respaldo `custom-respaldo-antes-175.db` en Temp) + export
  `comprobante_entrega-v175.molde.json` (`erroresContrato: 0`, 12 campos). Anclas, zonas
  y umbrales r17 intactos; solo notas de autoría en los dos campos de firma.
- **Pendiente físico**: re-sembrado del A56 (quedó en v1.7.3; velador `pid 2612` siembra
  v1.7.5 al reconectar `192.168.1.11:35321`) y las dos pasadas en el teléfono.
- **Actualización r21 (2026-12-10):** el A56 no quedó en v1.7.3 — medido por CDP está en
  **v1.7.6** (PENDIENTES §6). El umbral de tinta bajó a **0,012** (ficha r21); el velador r21
  siembra **v1.7.7** y la pasada física pendiente es con v1.7.7.
- **Regresión del arnés CERRADA**: re-ejecución de «comprobante recortado.png» en Studio
  → los dos campos huérfanos (`fuente:'arnes'`) mantienen `recorte_guiado_por_caja` con
  δ 0,0721/0,0698 (idéntico a r17) y `requiere_revision`; score 83,3 igual que antes.
  La guarda no degradó el camino huérfano ni abrió ningún `ok`.
- **Desenlace r19 (CAMBIOS #96):** la caja de estas dos firmas dejó de depender
  de una sola palabra — tres anclas fijas votan la banda y, en hojas
  re-escaladas, el match textual ÚNICO del rótulo ubica la caja sin cota de
  desplazamiento (`rescatarAnclaPorTexto` reutilizado solo para tinta). Ver
  `2026-12-10-r19-anclas-fijas-tinta.md`.
- Sin commits (orden del dueño 2026-12-08: «ya no subas más commits hasta nuevo aviso»).
