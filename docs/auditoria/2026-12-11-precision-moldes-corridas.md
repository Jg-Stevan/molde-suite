# Campaña de precisión de moldes — corridas medidas 2026-12-11

**Clase**: informe de medición (solo lectura; ningún cambio de motor ni de apps).
**Estado**: medición de las 12 corridas importadas completa (6 A56 + 6 A13), **9 tomas de cámara
vivas en el A56** (§3-ter: 4 de la matriz, 2 repeticiones de la comprobante inclinada y 3 de la
variante con la bandera encendida — normal, lejana e inclinada), más **16
repeticiones de control** de la imagen divergente (3 en A56, 8 en A13, 5 en el A/B de flags de §6-F4b)
y arnés de laboratorio completo sobre las 6 imágenes del A56; la extracción de la acta por CDP y el
cálculo de la política de auto-guardado se cerraron en el A56 (§12.5, §3-bis, §4). **Causa de la
divergencia A56/A13 medida** (§6-F4c): los píxeles que llegan al motor difieren porque el
rasterizador 2D del navegador no es bit-idéntico entre dispositivos; decodificador, codificadores y
aritmética del motor sí lo son, y el bloque de `deskew` queda excluido por A/B (§12.8). El acta no
ayuda a cerrar el sitio exacto: `motor` y `rotation` son literales del código (M12) y su quad está
cuantizado a 1/1200 (M13). **Resultado central de la campaña**: con el auto-guardado encendido,
**2 de las 12 importadas se habrían archivado solas siendo documentos sin firmar** (§8-R2) y la
cámara añade el caso más severo — **una toma con 0 de 12 campos leídos salió `ENVIADA` y, por la
rama de la política sin molde enrutado, se habría auto-enviado** (§6-F6, §8-R2). Gates: 19 PASS ·
0 FAIL (§11).
Quedan **pendientes las 4 tomas de cámara del A13** (no hechas: el equipo salió de la campaña) y la
confirmación del dueño sobre **las 3 actas** del A56 que caen dentro de la campaña (no las 68
archivadas: 65 son de sesiones previas, §11) — ver §3, §10 y §12.9. **El A13 salió de la campaña el
2026-12-12 por decisión del dueño**: su pierna del A/B de `deskew`, su acta de fiber y la
restauración de su `screen_off_timeout` quedan **declaradas no hechas** con el detalle y el comando
de restauración en §12.10.

Regla 6: este informe lleva métricas, banderas y geometría — **sin valores de documento,
nombres ni documentos de identidad**. Los JSON crudos (con muestras OCR) viven solo en
`%TEMP%\corridas-a56\`, `%TEMP%\corridas-a13\`, `%TEMP%\arnes-a56\`,
`%TEMP%\sidecars-a56\` y `scripts/resultados/` (gitignored). Los `hash_sha256` se citan
por los primeros 8 chars.

---

## 1. Contexto y método

### 1.1 Dispositivos

| Dispositivo | Modelo | Acceso | Estado durante la campaña |
|---|---|---|---|
| A56 | SM-A566E | adb inalámbrico + `forward tcp:9223 → localabstract:chrome_devtools_remote`; Tamiz servido por `bun run dev` en PC :3100 vía `adb reverse` | Operativo. Página CDP `1920`. Timeout de pantalla subido a 1 800 000 ms durante la campaña y **restaurado a 30 000 ms, valor releído por CDP el 2026-12-12 tras la caída del equipo (§12.6)** |
| A13 | SM-A135M | adb emparejado (puerto rotatorio) + `forward tcp:9224`; Tamiz servido por `bun run dev` en PC :3100 | Retirado a media campaña y devuelto por el dueño el 2026-12-11. Al volver: `indexedDB.open` ya no se cuelga (el hang era del estado previo), pero `tamiz-moldes-v1` existía en v1 **sin el store `moldes`** → toda operación de moldes fallaba con NotFoundError y no sanaba sola (la app abre en v1; `onupgradeneeded` no vuelve a disparar). Reparación de estado de dispositivo (sin pérdida: no había store ni datos): borrar + recrear con `createObjectStore('moldes',{keyPath:'id'})` igual que `almacen.ts:39-45`, desde un documento 404 del mismo origen para liberar conexiones. Catálogo v10: `CATALOGO_NOMBRES=['recibo_pago_copia']` (catalogo.ts:70) → **solo siembra recibo**; el comprobante no llega por catálogo. **Bloqueo por origen (medido 2026-12-11/12)**: cargado por IP LAN (`http://192.168.1.9:3100/`) el contexto **no es seguro** (`isSecureContext=false`, `navigator.mediaDevices=undefined`) y el árbol de la app **no hidrata** (0 fibras fuera de `<nextjs-portal>`; el click en Importar no reacciona; el `change` inyectado no dispara pipeline) — shell SSR muerto. Con `adb reverse tcp:3100` (el intento previo con ERR_CONNECTION_TIMED_OUT no se reprodujo) la página en `http://localhost:3100/` hidrata normal (`isSecureContext=true`, fibras en el input, cámara inicia). Las 6 corridas se ejecutan sobre el origen localhost |

Limitación registrada (no es fallo de molde): el plan prohíbe inyectar moldes, así que en
A13 el comprobante se juzga con el molde **viejo que el dispositivo ya traía** (v1.0.0 del
2026-11-27, §1.2) — no es el mismo molde que el del A56 y sus 3 corridas no son
comparables con las del A56. El recibo sí: el catálogo sembró el mismo v3.10.0-dos-firmas
en los dos dispositivos.

### 1.2 Moldes medidos (extract, no inyectar)

| Molde | Versión | Origen | Extraído de |
|---|---|---|---|
| `molde_comprobante-entrega` | v1.7.6 | operador | A56 vía CDP (read-only) → `%TEMP%\moldes-campana\` |
| `molde_recibo-de-pago-copia` | 3.10.0-dos-firmas | catálogo (v10, `CATALOGO_VERSION=10`) | A56 vía CDP (read-only) → `%TEMP%\moldes-campana\` |

**Inventario de moldes por dispositivo (leído por CDP, read-only, 2026-12-12).** El A56
lleva los dos de arriba. El A13 (origen `localhost:3100`) lleva **8**, y su almacén no es
equivalente:

| Molde en A13 | Versión | Campos | Guardado |
|---|---|---|---|
| `molde_recibo-de-pago-copia` · RECIBO DE PAGO (copia) | 3.10.0-dos-firmas | 19 | 2026-12-12 (sembrado por el catálogo en la 1.ª evaluación de esta campaña) |
| `molde_4b901a658cddc984` · Comprobante de entrega — real (A/B/C) | **1.0.0** | **10** | **2026-11-27** (estado previo del dispositivo) |
| `molde_95d6c2430ec63d4f` · Recibo de pago — real (A/B/C) | 1.0.0 | 12 | 2026-11-27 |
| `molde_mwwbff65_RECIBO-DE-LUZ` · RECIBO DE LUZ | 3.1.0 | 4 | 2026-11-25 |
| E-26 / E-24 / E-22 / Acta E-14 Exterior | 1.2.0 / 1.2.0 / 1.2.0 / 3.0.0 | 42 / 14 / 10 / 21 | 2026-11-27 |

Consecuencia de método: la comparación cross-device **solo es válida para el recibo**
(mismo molde, misma versión, sembrado por catálogo en ambos). Para el comprobante el A13
juzga con **otro molde** (v1.0.0, 10 campos, del 27-nov) y no con el v1.7.6 de 12 campos
del A56: sus 3 corridas miden «qué pasa cuando el dispositivo lleva un molde viejo», no
precisión del molde del A56 (§6-F5).

⚠️ Hallazgo de medición (verificado en código, §7-M4): el encabezado del panel
«Diagnóstico de corrida» mostró **«molde activo v1.7.6» en las 6 corridas, incluidas las 3
del recibo**, cuyo veredicto lo produjo el molde v3.10.0-dos-firmas (los 19 campos leídos
corresponden al molde del recibo; la ruta de identificación fue «legacy» con ratio
0.800–0.933). La etiqueta pinta `moldeActivo()` (registry de sesión,
`tamiz.moldeActivo.v1`), no el molde que evaluó — semantics de display, no enrutado.

### 1.3 Fotos (banco del dueño, solo lectura)

Designación del dueño (2026-12-11): **los 3 archivos de recibo y los 3 de comprobante**
(«toca con los 3»; el dueño eliminó antes el duplicado del comprobante). Copias operativas
en `%TEMP%\fotos-campana\` — nunca se trabajó sobre el original. Todas con EXIF
orientation=6 (90°); resolución nativa = lado largo en px:

| Archivo (copia operativa) | sha256 (8) | Lado nativo | Bytes |
|---|---|---|---|
| recibo-…-firmas-vacias-01.jpg | `01bedec0` | 2008 | 908 341 |
| recibo-…-firmas-vacias-02.jpg | `4b72b868` | 2005 | 934 498 |
| recibo-…-firmas-vacias-03.jpg | `2a94bf31` | 1971 | 745 660 |
| comprobante-…-firmas-vacias-01.jpg | `70186fba` | 1952 | 731 283 |
| comprobante-…-firmas-vacias-02.jpg | `5694ba4a` | 1985 | 719 470 |
| comprobante-…-firmas-vacias-03.jpg | `99c6d9ac` | 1982 | 737 281 |

Nota del dueño sobre el nombre de los archivos: son impressos con **firmas vacías** —
esta propiedad del banco es la que vuelve crítico el hallazgo §6-F1.

### 1.4 Flags, protocolo y comandos

- Por corrida: `localStorage tamiz.flags.v1 = {"autoGuardado":false}` (corta auto-envío;
  `archivarCaptura` corre igual → actas de prueba pendientes de borrado con confirmación,
  Fase 6).
- Inyección: `DOM.setFileInputFiles` **falla en Android** (scoped storage: «The requested
  file could not be read…») → método operativo: base64 por chunks a `window.__b64` →
  `File`+`DataTransfer` → `input.files` en `input[aria-label="Importar imagen"]` → evento
  `change` (`ScanView.tsx` → `useSelectorFuente.ts` → store). Script:
  `%TEMP%\campana-run.cjs` (sondeo del DOM cada 2 s hasta 240 s; extrae
  «Diagnóstico de corrida» ≤9000 chars y `textoAgente` ≤14000 chars; screencap a
  `scripts/resultados/campana-2026-12-11/`). Para las repeticiones de control se usó
  `campana-run-full.cjs` (mismo flujo, tope 60 000 chars) para no perder el bloque de
  firmas del panel (§9-O3).
- Dos intentos fallidos de inyección, ambos de estado de página y no del motor: (a) con la
  app en el panel «ARCHIVO / Elegir imagen» el `change` se despacha pero **el pipeline no
  arranca** (205 s sin reacción; el input es el correcto, `files` queda con el archivo) —
  hay que volver a la vista de cámara («CÁMARA») antes de inyectar; (b) en el origen LAN
  sin contexto seguro la app ni siquiera hidrata (§1.1).
- Arnés (Fase 3, desde la raíz del repo):
  `bun scripts/verificar-impresos.ts --imagenes <dir> --molde <molde> --lado <nativo|1000>`
  (PSM 3 + reintento PSM 6, EXIF aplicado — orient 90/180 detectada y corregida);
  `bun scripts/recetas/generar-sidecar-campo.ts --foto "<dir>/*.jpg"` (motor
  `tesseract-4.0.0-lstm-psm3-spa@1600`); `bun scripts/recetas/puntaje-fotos.ts --molde … --sidecars … --json`.
- Doble `--lado`: pasada al lado nativo por archivo + pasada documento a `--lado 1000`.

---

## 2. Inventario de cómo mide el motor HOY

(Las referencias son las verificadas al planear la campaña; citar por símbolo, las líneas corren.)

| Medición | Dónde |
|---|---|
| score / pctLectura | `universal-engine.ts` (`metricasDeLectura`, `:71-84`, `:5350-5400`) |
| conf por campo | `universal-engine.ts` tinta `:1968`, texto `:2696/:2740`, techo `:4730` |
| tinta de firma | `medirTinta :1636-1643`, `ratio_rect/negro_rect :1660-1676`, `PISO_TINTA_FIRMA :2184`, `metricasFirmaDesdeGrises` (`marca.ts:333-358`), `negro_banda :2532-2538`; cadena `fuenteParaTinta → rectTintaEfectivo → recortar → medirTinta` (AGENTS scanner-core, regla 6) |
| anclas | `HitAncla.score` con penalización posicional `:319`, `ANCLA_SCORE_MIN :552`, `resolverPorVoto :737-850`, faro `:1144` vs global `:1483`, rescate F2d `:1226-1260` |
| banderas | `veredicto-campo.ts:49-59` y `:30` (`BANDERAS_NO_LECTURA`, 9 banderas), `BANDERAS_QUE_NIEGAN_OK` (`verificar-impresos.ts:904-918`) |
| gate app | `politica/gate.ts:23,48` (escala 0-10, score mínimo 85%) |
| layout | `packages/layout-core/src/tipos.ts:43-65`, `evaluar.ts:151,168` |
| auto-guardado | `politica/auto-guardado.ts:127` (`decidirAutoGuardado`) |
| diagnóstico / textoAgente | `lib/documento/diagnostico/corrida.ts:517` (`medidas[]` `:216-230`, `cajasDelMapa` `:502`) |
| **ruta de procesado usado** | **no se mide**: `ProcessResult.precision` no viaja al acta; el campo `motor` del acta es el literal `'canvas'` (`pipeline.ts:282`, `real-core-bridge.ts:607`) → M12 |
| **ángulo enderezado** | **no se mide**: `rotation` se publica en `0` (`real-core-bridge.ts:609`) y el pipeline pasa rotación `0` a `processImage` (`pipeline.ts:147`, `:153`, `:161`); el ángulo real lo calcula `anguloDeskew` (`molde/homografia.ts:196`) y se descarta → M12 |
| quad de encuadre | `pipeline.ts:120-131` (`detectarQuadDeFoto` en `:126`, degradación a `defaultQuad()` en `:130`); publicado en `quadDetectado`, cuantizado a la rejilla `1/1200` y `float32` en los 48 vértices medidos → M13 |

---

## 3. Por corrida

Matriz del plan: 12 corridas. Estado real al 2026-12-12: **12/12 importadas hechas**
(6 A56 + 6 A13), **9 tomas de cámara del A56 hechas** (§3-ter: 4 de la matriz, 2 repeticiones
de la comprobante inclinada y 3 de la variante con la bandera encendida) y **4 tomas de cámara
del A13 no hechas** — el A13 volvió a media
campaña y solo se le hicieron importadas (§12.10) — y **16 repeticiones de
control** de la imagen divergente (recibo-3): 3 en el A56, 8 en el A13 (§6-F4) y 5 del A/B de
flags (§6-F4b).

| # | Dispositivo | Documento | Toma | Origen | hash (8) | Veredicto app | Score | Filas | OCR (líneas/conf) | render/ocr/motor (ms) | Identificación | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 3a | A56 | recibo | importada 1 | archivo | `01bedec0` | REVISAR · DATOS_FALTANTES | 84.2 | 16/19 | 17 · 0.78 | 10/3391/757 | true · ruta legacy · ratio 0.800 | ✅ |
| 3b | A56 | recibo | importada 2 | archivo | `4b72b868` | REVISAR · DATOS_FALTANTES | 78.9 | 15/19 | 21 · 0.78 | 5/3522/698 | true · ruta legacy · ratio 0.933 | ✅ |
| 3c | A56 | recibo | importada 3 | archivo | `2a94bf31` | **APTO · ENVIADA** | 100.0 | 19/19 | 22 · 0.79 | 5/2828/672 | true · ruta legacy · ratio 0.933 | ✅ ⚠️ F1 |
| 3c-bis | A56 | recibo | importada 3 (repetición) | archivo | `2a94bf31` | **APTO · ENVIADA** | 100.0 | 19/19 | 22 · 0.79 | 4/2813/672 | true · ruta legacy · ratio 0.933 | ✅ reproduce exacto (control) |
| 6a | A56 | comprobante | importada 1 | archivo | `70186fba` | REVISAR · DATOS_FALTANTES | 83.3 | 10/12 | 22 · 0.78 | 5/2180/792 | true · ruta anclas 5 · ratio 1.000 | ✅ |
| 6b | A56 | comprobante | importada 2 | archivo | `5694ba4a` | REVISAR · DATOS_FALTANTES | 91.7 | 11/12 | 22 · 0.82 | 5/3376/1014 | true · ruta anclas 4 · ratio 1.000 | ✅ |
| 6c | A56 | comprobante | importada 3 | archivo | `99c6d9ac` | **APTO · ENVIADA** | 100.0 | 12/12 | 27 · 0.80 | 4/2147/783 | true · ruta anclas 4 · ratio 1.000 | ✅ ⚠️ F1/F2 |
| 7a | A13 | recibo | importada 1 | archivo | `01bedec0` | REVISAR · DATOS_FALTANTES | 84.2 | 16/19 | 17 · 0.78 | 9/21045/4247 | true · ruta legacy · ratio 0.800 | ✅ idéntica al A56 |
| 7b | A13 | recibo | importada 2 | archivo | `4b72b868` | REVISAR · DATOS_FALTANTES | 78.9 | 15/19 | 21 · 0.78 | 13/27141/4813 | true · ruta legacy · ratio 0.933 | ✅ idéntica al A56 |
| 7c | A13 | recibo | importada 3 | archivo | `2a94bf31` | REVISAR · DATOS_FALTANTES | 94.7 | 18/19 | 23 · 0.77 | 10/25246/4738 | true · ruta legacy · ratio 0.933 | ⚠️ F4 (el A56 dio APTO 100.0) |
| 7c-bis | A13 | recibo | importada 3 (repetición) | archivo | `2a94bf31` | REVISAR · DATOS_FALTANTES | 84.2 | 16/19 | 13 · 0.87 | 13/13665/3789 | true · ruta legacy · ratio 0.933 | ⚠️ F4 (se retuvo la pasada de 1600: el sondeo no ganó) |
| 7c ×7 | A13 | recibo | importada 3 (repeticiones 03c–03i) | archivo | `2a94bf31` | REVISAR · DATOS_FALTANTES | 94.7 | 18/19 | 23 · 0.77 | render 14–19 / ocr 18 915–24 661 / motor 4 544–4 743 | true · ruta legacy · ratio 0.933 | ✅ idénticas entre sí, con log (§6-F4) |
| 8a | A13 | comprobante | importada 1 | archivo | `70186fba` | REVISAR · DATOS_FALTANTES | 10.0 | 1/10 | 22 · 0.78 | 10/17878/2942 | true · ratio 1.000 | ⚠️ F5 (molde v1.0.0 del dispositivo) |
| 8b | A13 | comprobante | importada 2 | archivo | `5694ba4a` | REVISAR · DATOS_FALTANTES | 10.0 | 1/10 | 23 · 0.80 | 12/21697/3100 | true · ratio 1.000 | ⚠️ F5 |
| 8c | A13 | comprobante | importada 3 | archivo | `99c6d9ac` | REVISAR · DATOS_FALTANTES | 10.0 | 1/10 | 27 · 0.80 | 12/17344/2909 | true · ratio 1.000 | ⚠️ F5 |
| 1-2 | A56 | recibo | normal / inclinada | cámara | `238341e1` / `3034f60d` | REVISAR · DATOS_FALTANTES (las dos) | 8.4 / 8.4 | 16/19 · 16/19 | 15 líneas / 13 líneas (conf de OCR no medida en cámara) | 4/1162/964 · 6/781/621 | acta en fiber, sin bloque `identificacionAnclas` | ✅ hechas (§3-ter) |
| 4-5 | A56 | comprobante | normal / inclinada | cámara | — / `08b93f90` | **APTO · ENVIADA** / **DOCUMENTO NO RECONOCIDO** | 10 / 5.9 | 12/12 · 0/12 | 25 líneas / 33 líneas (131 caracteres) | 4/370/823 · 13/585/108 | 4 hits / `anclas_de_la_pagina_ausentes` ×12 | ✅ hechas (§3-ter); la inclinada se repitió por encuadre roto |
| A13 cámara | A13 | recibo y comprobante | normal / inclinada (4) | cámara | — | — | — | — | — | — | — | ⏸ **no hechas** — el A13 salió de la campaña (§12.10) |

Nota de ejecución: un primer intento de 8c **no arrancó el pipeline** (205 s sin reacción
con el panel «ARCHIVO» abierto, §1.4); la corrida válida es la repetición `8c`. Los
tiempos del A13 son 7-10× los del A56 (§8-R7).

Obligatorio faltante por corrida (lo que reporta el propio resumen):

- recibo-1 y recibo-2 (A56 **y** A13): **Firma emisor** + **Firma receptor (derecha)**.
- recibo-3: ninguno en A56 (y en su repetición); en A13 **Firma receptor (derecha)** en la
  primera pasada y **ambas firmas** en la repetición (§6-F4).
- comprobante-1 y comprobante-2 (A56): **Firma del comprador o autorizado**.
- comprobante-3 (A56): ninguno — pero su bloque de identificación lista «Firma del comprador
  o autorizado» entre las anclas **faltantes** (§6-F2).
- comprobante-1/2/3 (A13, molde v1.0.0): **6 obligatorios** — COMPRADOR (nombre),
  DOCUMENTO, ARTÍCULO, DESCRIPCIÓN, Firma comprador, FECHA DE ENTREGA (§6-F5).

OCR por página (caps de consola, mismo evento que el resumen): `motor=tesseract psm=3
lado=1600`, conf 0.75–0.87. Tiempos A56: motor 672–1014 ms, render 4–10 ms; A13: motor
2 909–4 813 ms, OCR 13 665–27 141 ms (§8-R7).

### 3-bis Score, identificación de anclas y auto-guardado por corrida (A56, complemento 2026-12-12)

Desde la acta de la fiber (§12.5), no del texto del panel. El `motivo` con la bandera encendida
se calcula fuera del dispositivo con el módulo real de la app (`%TEMP%\motivo-flagon.mjs`, bun).

| Corrida | score motor | score app | score visual | oblig. válidos | identificación de anclas | encuadre (ex/ey) | arnés (conf · residuo · votos) | flag ON | flag OFF |
|---|---|---|---|---|---|---|---|---|---|
| comprobante-1 | 83.3 | 8.3 | 8.5 | 7/12 | 5 hits · mín 2 · faltantes: ninguna | 0.966 / 0.955 · 14 anclas · origen `afin` | 0.929 · 0.00206 · ref 0 · iden 4 · rescate 0 | OBLIGATORIO_FALTANTE | FLAG_APAGADA |
| comprobante-2 | 91.7 | 9.2 | 8.5 | 7/12 | 4 hits · mín 2 · faltantes: «DATOS DE LA COMPRA» | 0.968 / 0.953 · 15 anclas | 0.933 · 0.00201 · ref 1 · iden 4 · rescate 0 | OBLIGATORIO_FALTANTE | FLAG_APAGADA |
| comprobante-3 | 100.0 | 10 | 8.5 | 7/12 | 4 hits · mín 2 · faltantes: **«Firma del comprador o autorizado»** | 0.968 / 0.955 · 14 anclas | 0.857 · 0.00172 · ref 1 · iden 3 · rescate 0 | **autoEnviar = true** | FLAG_APAGADA |
| recibo-1 | 84.2 | 8.4 | 7.9 | 7/19 | ruta legacy (`ratioAnclas` 0.800) · 13 anclas | 0.980 / 0.968 | 0.846 · 0.00357 · ref 0 · iden 0 · rescate 1 | OBLIGATORIO_FALTANTE | FLAG_APAGADA |
| recibo-2 | 78.9 | 7.9 | 8.0 | 7/19 | ruta legacy (0.933) · 13 anclas | 0.977 / 0.964 | 0.846 · 0.00351 · ref 0 · iden 0 · rescate 0 | OBLIGATORIO_FALTANTE | FLAG_APAGADA |
| recibo-3 | 100.0 | 10 | 8.4 | 7/19 | ruta legacy (0.933) · 13 anclas | 0.974 / 0.941 | 0.846 · 0.00372 · ref 0 · iden 0 · rescate 0 | **autoEnviar = true** | FLAG_APAGADA |

Tres cosas que el panel no dejaba ver:

1. **`scoreApp` es `score del motor / 10`**, no un gate independiente: lo fija
   `veredictoDeResumen` (`enrutamiento.ts:288`, `Math.round((r.score / 10) * 10) / 10`) — 84.2 →
   8.4, 78.9 → 7.9, 100 → 10 en las seis corridas. La app no aporta información propia, reescala.
   `scoreVisual` sí es otra medición (la calidad de la foto, `pipeline.ts:185`) y **no es
   monótona** con el score: comprobante-1 (83.3) y comprobante-3 (100.0) comparten 8.5, y
   recibo-1 (84.2) está en 7.9. No interviene en el veredicto del molde.
2. **`obligatorios válidos` son 7 en los seis casos** — el numerator de tinta/firma que
   `decidirAutoGuardado` examina no cambia entre una corrida APTO y una rechazada; lo que cambia
   es el `estado` de esos 7. Conviene no leer "7/12" como cobertura.
3. **La identificación de anclas del comprobante-3 lista la firma entre las faltantes** con 4 hits
   sobre mínimo 2, y el campo sale `ok` por tinta: F2 medido en la acta. En recibo, el bloque
   `identificacionAnclas` no aparece (ruta legacy por `ratioAnclas`) — el motor no produce la
   misma evidencia de identificación en los dos moldes (§12.3).

El `residuo` del arnés (0.0017–0.0037) y su `confProyeccion` (0.846–0.933) son las únicas señales
geométricas por corrida que pide el plan; `votosRef` es 0–1 y `votosIden` 0–4, coherente con que
el recibo no vota anclas de identificación.

### 3-ter. Tomas de cámara del A56 (cuatro corridas vivas, 2026-12-12 15:10–15:17 UTC)

Primera vez de la campaña con `fuente: CAMARA`: papel real sobre la mesa, disparo automático del
core, sin archivo intermedio. Arnés nuevo de solo lectura (`%TEMP%\camara-a56.cjs`, no versionado
— es sonda): espera la corrida por estado de la página y extrae el acta de la fiber
(`via: fiber-abrir-diagnostico` en las cuatro), más `screencap` del teléfono como testigo.

**Señal de corrida terminada (medida, no deducida).** IndexedDB **no sirve** como señal: tras cuatro
corridas, `tamiz-jornada-v1 → documentos` sigue en 68 filas y `estado → historial` en 68, y aun así
tres actas llevan `capturaArchivada: true` con su `historialFilaId` acuñado (`h-1797088214788-0`,
`h-1797088368625-1`, `h-1797088677417-2`) — **el flag se pone sin escribir la fila**. La señal que sí
funciona es la pantalla de revisión (`[data-testid="abrir-diagnostico"]` montado + fuera de
ANALIZANDO + sin `<video>`) cruzada con un `acta.id` distinto del anterior.

| Toma | Documento | hash (8) | Veredicto app | Score motor/visual | Filas OK | OCR líneas · caracteres | render/ocr/motor (ms) | dims hoja (px) | ancho quad | tinta (ratio · umbral · estado) | Bandera decisiva |
|---|---|---|---|---|---|---|---|---|---|---|---|
| C1 | recibo | `238341e1` | REVISAR · DATOS_FALTANTES | 8.4 / 7.8 | 16/19 | 15 · 628 | 4/1162/964 | 1711×2200 | 0.640 | sin ratio (las dos firmas `requiere_revision`) | `ancla_colision` ×2 |
| C2 | recibo | `3034f60d` | REVISAR · DATOS_FALTANTES | 8.4 / 8.2 | 16/19 | 13 · 621 | 6/781/621 | 1340×1710 | 0.410 | 0.0540 y 0.0445 · umbral 0.003 → **ok** | `forma_borrosa` ×2, `recorte_confirmado_por_papel` |
| C3 | comprobante | — (no archivada) | **APTO · ENVIADA** | 10 / 8.6 | 12/12 | 25 · 845 | 4/370/823 | 1600×1265 | 0.650 | 0.0654 y 0.0750 · umbral 0.003 → ok | `forma_borrosa` ×2, `etiqueta_compartida` ×2 |
| C4 | comprobante | `08b93f90` | **DOCUMENTO NO RECONOCIDO** · DATOS_FALTANTES | 5.9 / **9.4** | **0/12** | 33 · 131 | 13/585/108 | **202×1600** | **0.106** | sin ratio (`fallback_no_verificado`) | `anclas_de_la_pagina_ausentes` ×12 |
| C5 | comprobante | `8b82b9dc` | **DOCUMENTO NO RECONOCIDO** · DATOS_FALTANTES | 0 / 9.0 | **0/12** | 33 · 200 | 3/6027/722 | 1078×1600 | 0.599 (rectángulo) | sin ratio (`fallback_no_verificado`) | `sobel` · `recortada` · `sup-izq` |
| C6 | comprobante | — (no archivada) | **APTO · ENVIADA** (y «NO RECONOCIDO» en el chip) | 8.8 / 8.8 | **0/12** | 75 · 1 003 | 3/4395/690 | 1164×1430 | 0.580 (perspectiva) | sin ratio (`requiere_revision`) | `enrutado: false` · `obligatoriosFaltantes` 7 |
| C7 | comprobante (**`autoGuardado: true`**) | `bdb3a95d` | REVISAR · DATOS_FALTANTES | 7.5 / 8.8 | 9/12 | 24 · 838 | 10/2096/888 | 1582×1284 | 0.473 (perspectiva) | 0.0684 y 0.0545 · umbral 0.003 → ok | `enrutado: true` · 2 obligatorios |
| C8 | comprobante (**`autoGuardado: true`**, a 1,2–1,5 m) | `628e1486` | REVISAR · DATOS_FALTANTES | 8.3 / 8.9 | 10/12 | 29 · 792 | 5/2374/856 | 1566×1249 | 0.500 (perspectiva girada ≈10°) | 0.0558 y 0.0531 · umbral 0.003 → ok | `enrutado: true` · 1 obligatorio (`Nombre y apellido`) |
| C9 | comprobante inclinada (**`autoGuardado: true`**) | `e519850f` | REVISAR · DATOS_FALTANTES | 7.5 / 8.8 | 9/12 | 22 · 829 | 5/2027/807 | 1470×1208 | 0.462×0.294 (perspectiva girada ≈10°) | 0.0686 y 0.0535 · umbral 0.003 → ok | `enrutado: true` · 2 obligatorios (`Nombre y apellido`, `Número de Documento`) |

**Doble detección del quad (medida: el operador la reportó y el acta la confirma).** El pipeline de
análisis **no reutiliza** el quad que pintó el overlay en vivo: lo vuelve a detectar sobre la foto
congelada (`detectarQuadDeFoto`, `pipeline.ts`), y nada compara las dos detecciones. El acta publica
cuál de las salidas se usó en `evaluacionMolde.geometria.origenQuad`:

| Toma | `origenQuad` | Forma del quad | Recorte |
|---|---|---|---|
| C1 / C2 / C3 / C6 | `detector` (worker OpenCV) | perspectiva | correcto (`recortada: false`) |
| C5 | `sobel` (heurística de respaldo del core) | **rectángulo axis-aligned** | `recortada: true · sup-izq` → INCOMPLETA |
| C4 | **ausente** | franja de 0.106 de ancho | incoherente (ver abajo) |
| C8 | `detector` | perspectiva **girada ≈10°** con las esquinas del quad **fuera de la hoja** por offsets desiguales (TL 42 px, TR 48 px, BR 22 px, BL 29 px); la TL aparece **doblada/achaflanada** en la foto | márgenes y cuñas negras dentro del lienzo; **`recortada: false`** |
| C9 | `detector` | perspectiva **girada ≈10°** (borde superior 9,9°); salida 1470×1208 con aspecto de hoja (1,22); esquinas no medidas contra el papel | **`recortada: false`** |

Tres lecturas:

- **C5 es la prueba en vivo**: el dueño vio la detección correcta en la pantalla de captura y el
  recorte salió de un **rectángulo** sobre un papel inclinado — el `sobel` no endereza, corta las
  esquinas. La rama `sobel` corre cuando el worker OpenCV no responde dentro de
  `DETECCION_TIMEOUT_MS = 3000` (`deteccion-quad.ts`), y en C5 el OCR tardó 6 027 ms: el worker
  estaba ocupado o frío.
- **C4 deja una contradicción de instrumentación**: no publica `origenQuad`, y el único camino que
  lo deja vacío es el `catch` que asigna `defaultQuad()` (identidad 0–1); el acta sin embargo
  publica una franja. **Origen y quad no son del mismo par de decisiones** y el acta no permite
  saber cuál se usó para el warp.
- **Hay una tercera vía a «recorte raro» que no se observó pero está en el código**:
  `perimetroEsPapel` (`deteccion-quad.ts`, lum ≥ 190 en el 97 % del anillo) devuelve `identidad` y
  **no rectifica nada** — un papel inclinado que ocupa todo el encuadre se recorta como rectángulo
  torcido. Ninguna de las nueve tomas dio `origenQuad: identidad`.

Quince cosas medidas en la pasada de cámara:

1. **El OCR de cámara cuesta entre un tercio y un sexto del importado**: 370–1 162 ms de `ocr_ms`
   frente a 2 147–3 522 ms en las seis importadas del mismo equipo y los mismos moldes. El acta no
   registra la resolución de entrada de cada ruta, así que **la causa queda sin atribuir** — la
   hipótesis natural (hoja más chica, o worker ya caliente) no es medible con lo que publica.
2. **`scoreVisual` sube justo cuando el encuadre se rompe**: 7.8 → 8.2 → 8.6 → **9.4**, y la corrida
   de 9.4 es la que leyó **0 de 12 campos**. `metricas.sharpness` hace lo propio (3 702 → 6 932 →
   6 587 → **16 417**) y `contrast` 30.9 → 72.6. Medido con el quad reducido al 10,6 % del ancho: la
   franja sin papel es lo más nítido y contrastado del fotograma. **La calidad de foto no puede
   usarse como señal de «esta foto sí se puede leer»** (regla 4).
3. **El quad roto se propaga a las dimensiones de la hoja**: 202×1 600 px. El techo de 1 600
   (`LADO_OCR_MOTOR`) se aplicó al lado largo de una tira; con 202 px de ancho el OCR global no
   encuentra ni un rótulo → los 12 campos con `anclas_de_la_pagina_ausentes`.
4. **Regla 7 y regla 2 sí se cumplen en cámara cuando el ancla no aparece**: las dos cajas de tinta de
   C4 caen a `requiere_revision` con `fallback_no_verificado` + `rubrica_fuera_de_banda` +
   `ubicacion_aproximada` y **sin ratio publicado** — el motor no afirma sin lectura. El falso ok del
   §6-F1 solo aparece cuando el ancla **sí** se encuentra y la caja está vacía (C2).
5. **`ancla_colision` medida en vivo**: en C1 los dos campos firma reportan el **mismo** `ratio_rect`
   0.0548 y el mismo `negro_rect` 0.0732 — midieron el mismo rect. El acta lo declara con la bandera,
   pero el veredicto de los dos campos sale de una sola medición.
6. **Umbral de tinta 0.003 contra una banda de caja vacía de 0.000–0.056** (§6-F1): C2 aprueba las dos
   firmas obligatorias con 0.0445 y 0.0540, es decir con valores que caen dentro de la banda que la
   campaña midió para cajas **sin trazo**. El umbral está ~15× por debajo del techo de esa banda.
   **Verdad de campo pendiente**: si el recibo fotografiado tenía las firmas puestas o en blanco lo
   confirma el dueño (la toma C1 marcó ambas como faltantes sobre la misma hoja).
7. **`obligatoriosFaltantes` solo mira campos `obligatorio: true`** — y por eso C2 lo devuelve **vacío**
   con tres campos marcados en el checklist (dos `no_encontrado` y uno `requiere_revision`) y
   `requiereRevision: true`. Leer `faltantes: []` como «todo bien» es falso por construcción.
8. **El enrute y el acta no cuentan lo mismo**: C4 quedó con el chip `SIN CLASIFICAR` y aun así se
   evaluó contra el molde de comprobante (12 campos, con sus `obligatoriosFaltantes` nombrados). El
   operador ve «no reconocí qué papel es» y a la vez una lista de campos que faltan de un molde que la
   app dice no haber identificado.
9. **Dos banderas que no aparecieron en ninguna importada**: `anclas_de_la_pagina_ausentes` (×12 en C4)
   y `respaldo_obligatorio_ausente` (en `NRO.`, C4). Ninguna de las dos está en
   `BANDERAS_NO_LECTURA` (§6, cruce de listas).
10. **`estructura`, `candidatos` y `firmas` salen vacíos en las nueve actas de cámara**, y `motor`
    sigue siendo el literal `canvas` con `rotation: 0` (M12 confirmado en la otra ruta).
11. **`capturaArchivada: true` no escribe nada — medido nueve veces, tres con la bandera encendida**.
    Siete actas (C1, C2, C4, C5, C7, C8 y C9) publican `capturaArchivada: true` con su `historialFilaId`
    acuñado (`h-1797088214788-0` … `h-1797090346523-6`) y `hashSha256`; sin embargo
    `tamiz-jornada-v1 → documentos` y `estado → historial` siguen en **68 filas** después de todas
    las tomas, y ninguna de esas `historialFilaId` aparece en el índice del historial. El flag es una
    promesa de escritura que no se cumple; la regla 8(d) «0 bytes de documento persistidos» se
    cumple **porque no se escribe**, no porque el flag lo declare.
12. **C6 contra C7 aísla la causa de F6 en una sola variable: `enrutado`**. Mismo papel, misma bandera
    encendida en C7, misma app, misma ruta de cámara — en C6 el router no identifica la hoja
    (`enrutado: false`, 0/12) y el gate da `ENVIADA`; en C7 sí la identifica (`enrutado: true`, 9/12)
    y el molde manda, dejando `DATOS_FALTANTES` con el envío retenido y la pantalla nombrando los dos
    obligatorios. No es la calidad de la foto ni la política de tinta: es **qué rama del veredicto
    decide cuando el router falla**.
13. **C8 muestra el límite de la detección de esquinas cuando una está deformada** (el dueño:
    «esa última imagen está muy rara»; su hipótesis: «la esquina superior izquierda está doblada
    y la perspectiva prioriza ese doble en vez de los otros 3»). A 1,2–1,5 m, con la hoja girada
    ≈10° sobre la mesa, el detector devolvió un quad de 0,500×0,287 que **no sigue los bordes de
    la hoja**: medido por relleno de inundación sobre la foto corregida por EXIF (blob de
    1 520 037 px), las cuatro esquinas del quad caen **fuera** del papel por offsets desiguales —
    TL 42 px, TR 48 px, BR 22 px, BL 29 px (≈0,7–1,6 % del ancho). Las dos esquinas superiores
    duplican el margen regular que muestran BR/BL (~20 px), y la TL aparece **doblada/achaflanada**
    (chaflán visible en el recorte 4×; la TR tiene un rizo pequeño). El desajuste extra está en
    las esquinas deformadas, así que la hipótesis del dueño queda **respaldada en dirección y
    magnitud**, sin probar el mecanismo interno del detector: el warp reparte ese error como
    **giro residual leve y cuñas negras** en el visor. El contenido quedó completo y el OCR leyó
    10/12: el defecto es **geométrico, no de lectura**. Los chips caen donde el OCR los midió
    porque imagen y rects salen del mismo warp. Y `recortada` no puede verlo: `esquinasDeActa` se
    calcula **sobre la salida ya recortada**, que por construcción está completa.
14. **C8 cierra en vivo la rama del molde con la bandera encendida**: `enrutado: true`, 10/12 y un
    obligatorio faltante → `DATOS_FALTANTES`, envío retenido y **68 filas** en IndexedDB antes y
    después. Junto con C7 y C9, son **tres** tomas con `autoGuardado: true` en las que el molde sí
    decide y no se archiva nada. La toma del extremo contrario (0/12 del gate con la bandera
    encendida) es la que quedó sin observar en vivo; su consecuencia sigue siendo la de §6-F6 por
    lectura de la política.
15. **C9, la inclinada con la bandera encendida, mide la degradación de la hoja torcida y la regla 7
    aguanta**: el router la identificó (`enrutado: true`, 3 de 5 anclas, entre ellas «N.º Operación»
    y «Dirección de entrega») y el molde leyó 9/12. Los tres campos que el OCR no pudo anclar
    salieron `lectura_inferida` con `zona_reescalada` (dos además `patron_no_cumple` + `conf_baja`) y
    **todos cayeron a `requiere_revision`** — ninguno pintó `ok` con valor inferido. El panel los
    muestra como CONFIRMAR y resume «SIN LECTURA O UBICACIÓN SEGURA · NOMBRE Y APELLIDO · NÚMERO DE
    DOCUMENTO · CONTRASTE BAJO · 54/100». La firma y el trazo salieron `ok` con ratios 0.0686 y
    0.0535 (umbral 0.003); el segundo cae dentro de la banda de caja vacía medida en §6-F1
    (0.000–0.056), así que **la verdad de campo sobre si esa hoja trae las firmas puestas sigue
    abierta**. Nada se archivó (68 filas) pese a `capturaArchivada: true`; `motor: canvas` con
    `rotation: 0` repite M12.

---

## 4. Por campo por corrida (resumen de desviaciones; valores mascarados)

**Alcance**: las columnas por campo y corrida son del **A56**, extraídas del acta de la fiber
(§12.5). Para el A13 no hay acta guardada — el único intento quedó en `acta: null` (§12.9) —, así
que su detalle por campo no es reconstruible sin repetir corridas; lo que sí tiene el A13 es el
veredicto y la lista de obligatorios sin verificar publicados en su panel (§5-bis, §8-R2).

Campos de texto (los dos moldes): `ok` estables en las 6 corridas con conf 0.61–0.96; el
mínimo siempre es **Fecha de pago** (conf 0.61/0.63/0.82 en recibo-1/2/3) — por debajo de
la media pero sin bandera de no-lectura. Fuentes: «ancla leída» casi todo; «ancla de
respaldo» en Identificación de la empresa emisora (3 corridas); banderas informativas
frecuentes en texto: `ancla_solo_textual`, `valor_limpiado`, `extraccion_relacional`.

Campos de firma (el corazón de la campaña — imágenes de banco con **firmas vacías**):

| Corrida | Campo firma | Estado | conf | ratio / umbral | ratio_rect | negro_rect | negro_banda | recorte (px) | Δ recorte | fuente | Banderas del campo |
|---|---|---|---|---|---|---|---|---|---|---|---|
| recibo-1 | Firma emisor | requiere_revision | 0.60 | **null** / 0.003 | null | null | null | — | — | `referencia` (`aproximada: true`) | `ancla_no_encontrada`, `fallback_no_verificado`, `arnes_geometria_insuficiente`, `ubicacion_aproximada` |
| recibo-1 | Firma receptor (der.) | requiere_revision | 0.57 | **0.004** / 0.003 | 0.009 | 0.061 | 0.037 | 537×167 | 0.007 | `arnes` | `recorte_confirmado_por_papel`, `lectura_inferida` |
| recibo-2 | **ambas firmas** (mismo rect) | requiere_revision | null | **null** / 0.003 | 0.048 | 0.101 | 0.094 | 541×167 | 0.002 | `ancla` (`tinta` no publicada) | `ancla_solo_textual`, `recorte_confirmado_por_papel`, `forma_borrosa`, `ancla_colision` |
| recibo-3 | Firma emisor | **ok** | 0.97 | **0.056** / 0.003 | 0.049 | 0.108 | 0.099 | 519×166 | 0.001 | `ancla` | `recorte_confirmado_por_papel`, `forma_borrosa` |
| recibo-3 | Firma receptor (der.) | **ok** | 0.97 | **0.050** / 0.003 | 0.043 | 0.109 | 0.100 | 519×166 | 0.000 | `ancla` | `recorte_confirmado_por_papel`, `forma_borrosa` |
| comprobante-1 | Firma del comprador | requiere_revision | 0.59 | **0.001** / 0.003 | 0.021 | 0.030 | 0.015 | 532×163 | — | `ancla` (`tinta: false`) | `ancla_consensuada`, `forma_borrosa`, `forma_sin_caja`, `trazos_insuficientes` |
| comprobante-1 | Trazo en raya de fecha | no_encontrado | 0.61 | **0.000** / 0.003 | 0.014 | 0.027 | 0.013 | 533×163 | — | `ancla` (`tinta: false`) | `ancla_consensuada`, `forma_borrosa`, `forma_sin_caja`, `firma_ausente`, `trazos_insuficientes` |
| comprobante-2 | Firma del comprador | requiere_revision | 0.60 | **0.001** / 0.003 | 0.020 | 0.032 | 0.016 | 599×187 | — | `ancla` (`tinta: false`) | `ancla_consensuada`, `forma_borrosa`, `forma_sin_caja`, `trazos_insuficientes` |
| comprobante-2 | Trazo en raya de fecha | **ok** | 0.97 | **0.037** / 0.003 | 0.038 | 0.049 | 0.052 | 599×187 | — | `ancla` | `ancla_consensuada`, `forma_borrosa` |
| comprobante-3 | Firma del comprador | **ok** | 0.97 | **0.053** / 0.003 | 0.062 | 0.065 | 0.047 | 523×163 | — | `ancla` | `ancla_consensuada`, `forma_borrosa` |
| comprobante-3 | Trazo en raya de fecha | **ok** | 0.97 | **0.045** / 0.003 | 0.045 | 0.052 | 0.055 | 522×163 | — | `ancla` | `ancla_consensuada`, `forma_borrosa` |

Fuente: acta de la fiber de la pasada de complemento (§12.2), no el texto del panel. Dos
correcciones respecto de la tabla que estaba aquí:

- Las banderas que se listaban por campo eran en parte las **agregadas de la corrida**
  (`banderasAgregadas`: `ancla_solo_textual`, `valor_limpiado`, `extraccion_relacional`); el
  campo firma de comprobante-1, por ejemplo, no lleva `ancla_solo_textual` sino
  `ancla_consensuada` + las tres de forma. La columna ahora es por campo, desde `campos[]`.
- `recibo-1/Firma emisor` y `recibo-2` **sí tienen** medición de caja y negro; lo que no tienen
  es `ratio`, porque el motor no lo calcula cuando el campo queda sin lectura de ancla
  (`fuente: referencia`, `aproximada: true` en recibo-1; `valor: null`, `conf: null` en
  recibo-2). No era el truncado del extractor.

**Filas del A13 (2026-12-12)** — mismo banco, mismo molde de recibo, dispositivo distinto:

| Corrida A13 | Campo firma | Estado | conf | ratio / umbral | Banderas |
|---|---|---|---|---|---|
| recibo-1 | Firma emisor | requiere_revision · rect `0.124, 0.809, 0.376, 0.087` | — | (detalle truncado a 9000 chars) | `ancla_solo_textual`, `ancla_no_encontrada`, `fallback_no_verificado`, `arnes_geometria_insuficiente`, `lectura_inferida` |
| recibo-1 | Firma receptor (der.) | requiere_revision · rect `0.492, 0.805, 0.369, 0.089` | — | (detalle truncado) | idem |
| recibo-2 | **ambas firmas** | requiere_revision · **el mismo rect `0.127, 0.796, 0.376, 0.087` para las dos** | — | (detalle truncado) | `ancla_colision`, `forma_borrosa`, `recorte_confirmado_por_papel` |
| recibo-3 (pasada alta) | Firma emisor | **ok** | 0.97 | **0.056 / 0.003** | `recorte_confirmado_por_papel`, `forma_borrosa` |
| recibo-3 (pasada alta) | Firma receptor (der.) | requiere_revision · «proyectada por arnés» | 0.97 | **0.053 / 0.003** (la tinta SÍ pasa) | `recorte_confirmado_por_papel`, `lectura_inferida` |
| recibo-3 (pasada base) | **ambas firmas** | requiere_revision · **el mismo rect `0.124, 0.782, 0.376, 0.087` y el mismo recorte 462×148 px** | sin medición | **sin medición** | `ancla_solo_textual`, `recorte_confirmado_por_papel`, `forma_borrosa`, `ancla_colision` |
| comprobante-1/2/3 | Firma comprador (molde viejo) | requiere_revision · «proyectada por arnés» | 0.97 | **0.046 / 0.003** (la tinta SÍ pasa) | `ancla_no_encontrada` (§6-F5) |

Dos cosas que se leen aquí y no en la tabla del A56:

1. **La tinta no es lo que falla en el A13.** Las tres mediciones de tinta del A13 (0.056,
   0.053, 0.046) caen en el mismo rango que las del A56 (0.056, 0.050, 0.053). Lo que cambia
   es **cómo se ubica el campo**: cuando el ancla no se encuentra y la zona se proyecta por
   arnés, el motor marca `lectura_inferida` y el campo queda en `requiere_revision` **aunque
   la tinta pase el umbral** — que es exactamente lo que manda la regla 7.
2. **Dos campos de firma pueden resolver a la misma zona.** En recibo-2 (A56 **y** A13) y en
   la pasada base de recibo-3 (A13) las dos firmas terminan con el **mismo `rect`** y el
   mismo recorte, con `ancla_colision` («dos anclas reclamaron la misma zona»). En estas
   corridas el motor **no midió** (`ratio: sin medición`), así que no hubo falso `ok`; el
   riesgo es estructural y se registra en §8-R8.

Lectura de la tabla (A56, 11 mediciones de campo-firma sobre papel **sin firmar**):

- El `ratio` que decide el veredicto va de **0.000 a 0.056 — 56× de recorrido** sobre el mismo
  tipo de papel y el mismo molde. El `umbral` declarado es 0.003 en los dos moldes.
- Dónde cae cada valor depende de **dónde aterriza el rect efectivo**, no de la tinta: cuando el
  rect queda en papel limpio mide 0.000–0.004 (recibo-1, comprobante-1 y -2 → el umbral acierta
  y el campo no pasa); cuando el ancla lo asienta sobre la raya impresa o el recuadro de la firma
  mide 0.037–0.056 (recibo-3, comprobante-2 y -3 → falso `ok`). No es un problema de umbral mal
  calibrado: **el umbral no separa «sin firma» de «con firma», separa «rect sobre impresión» de
  «rect sobre blanco»**.
- Las señales informativas (que por decisión del dueño **no** entran en el veredicto) muestran el
  mismo suelo: `ratio_rect` (la caja completa con los mismos filtros) nunca baja de 0.009 y llega
  a 0.062; `negro_rect` (fracción de negro crudo) va de 0.027 a 0.109 y `negro_banda` de 0.013 a
  0.100. Es decir, una caja de firma vacía de este banco es 3–11 % píxeles oscuros por llevar
  impresión — subir `PISO_TINTA_FIRMA` por encima de 0.056 cerraría los falsos `ok` pero
  rechazaría firmas tenues, y no hay un valor intermedio que separe.
- En recibo-1 y recibo-2, donde el motor no publicó `ratio`, sí publicó `ratio_rect`/`negro_*`
  (0.048/0.101/0.094 en recibo-2) y aun así el campo quedó `requiere_revision`: la revisión ahí
  la produjo la **falta de ancla** (`ancla_colision`, `ancla_no_encontrada`), no la tinta. El
  escalón de tinta nunca llegó a opinar.

---

## 5. Matriz normal-vs-inclinada y comparación cross-device

- **Normal-vs-inclinada (A56)**: **medido 2026-12-12** con las 9 tomas de cámara (§3-ter).
  Recibo: normal (C1) e inclinada (C2) leen lo mismo, 16/19; lo que cambia es la tinta de las firmas
  (§4). Comprobante: la normal (C3) lee 12/12 y sale `ENVIADA`; tres inclinadas tempranas (C4, C5,
  C6) caen a **0/12** con quads rotos o `sobel`; las inclinadas con el molde enrutado (C7 y C9) leen
  9/12. La inclinación no degrada el OCR por sí sola: **lo que falla primero es el quad y el
  router** (§3-ter ítems 12–13, M15).
- **5-bis cross-device (A56 vs A13, misma imagen importada)**: **medido 2026-12-12** sobre
  `http://localhost:3100/` en ambos equipos (§1.1). Solo el **recibo** es comparable: es el
  único molde que los dos dispositivos tienen igual (v3.10.0-dos-firmas, 19 campos, sembrado
  por catálogo). El comprobante del A13 se juzga con el molde viejo del equipo (§6-F5) y su
  fila queda **fuera** de la comparación.

| Imagen (importada) | A56 | A13 | Lectura |
|---|---|---|---|
| recibo-1 | 84.2 · 16/19 · DATOS_FALTANTES | 84.2 · 16/19 · DATOS_FALTANTES | **idéntico** |
| recibo-2 | 78.9 · 15/19 · DATOS_FALTANTES | 78.9 · 15/19 · DATOS_FALTANTES | **idéntico** |
| recibo-3 | 100.0 · 19/19 · ENVIADA (n=3, determinista) | 94.7 · 18/19 (n=4) **y** 84.2 · 16/19 (n=1) · DATOS_FALTANTES | **diverge** |

Detalle de la imagen divergente (recibo-3), todo medido:

| | A56 (n=3) | A13 modo A (n=4) | A13 modo B (n=1) |
|---|---|---|---|
| score / campos ok | 100.0 · 19/19 | 94.7 · 18/19 | 84.2 · 16/19 |
| dimensiones del lienzo analizado | 1352×1798 | 1352×1798 | **1203×1600** |
| OCR de página | 22 líneas · conf 0.79 | 23 líneas · conf 0.77 | **13 líneas · conf 0.87** |
| OCR ms / motor ms | 2 813–2 850 / 672–674 | 24 433–24 661 / 4 544–4 743 | 13 665 / 3 789 |
| firma emisor | ok · 0.056 / 0.003 | ok · 0.056 / 0.003 | **sin medición** (`ancla_colision`) |
| firma receptor | ok · 0.050 / 0.003 | requiere_revision (`lectura_inferida`) | **sin medición** (`ancla_colision`) |

Las `n` de esta tabla son las corridas con diagnóstico completo en el momento de escribirla;
el A/B de §6-F4b añade **5 corridas más del A13, todas modo A e idénticas** (94.7 · 18/19,
1352×1798, 23 líneas · conf 0.77), y §6-F4c explica por qué el A56 y el A13 no coinciden
aunque el papel sea el mismo.

**Cierre del A13 sin el equipo (2026-12-12)**: los **19** snapshots de panel archivados en
`%TEMP%\corridas-a13\` (de 20 JSON; `comprobante-importada-03` no llegó a guardar panel) permiten
llenar, para ese dispositivo, las dos columnas que §3-bis tiene del A56 — el estado publicado del
acta y el tiempo instrumentado — sin repetir ninguna corrida:

| Grupo A13 (con panel) | n | acta publicada | obligatorios sin verificar | auto-guardado con bandera ON | `render+ocr+motor` | reloj del arnés |
|---|---|---|---|---|---|---|
| recibo importado + sus 8 repeticiones de control | 11 | `DATOS_FALTANTES` en las 11 | **2** en tres corridas (recibo-1, recibo-2 y la repetición `03b`) y **1** en las otras ocho | `OBLIGATORIO_FALTANTE` | 17.5–32.0 s | **61–99 s** |
| comprobante importado (molde v1.0.0, §6-F5) | 3 | `DATOS_FALTANTES` en las 3 | 6 | `OBLIGATORIO_FALTANTE` | 20.3–24.8 s | **119–205 s** |
| A/B de pre-warm (§6-F4b) | 5 | `DATOS_FALTANTES` | 1 | `OBLIGATORIO_FALTANTE` | 28.9–29.3 s | **85–87 s** |

La última columna sale de la línea `estado: … en NNs` que `campana-run.cjs:97,114` escribió en el
`log` de cada JSON — reloj del arnés desde el `change` del archivo hasta ver el estado terminal del
panel, con muestreo de 2 s (±2 s). **No es un campo del acta** y es el mismo método con el que se
midió el A56 (`complemento.cjs:310,347`). Es la cifra que cambia la lectura de producto: el ciclo
real en el A13 es **2,5–8× el tiempo que publica el panel** según el grupo (cuota instrumentada
17–39 %, la peor en el comprobante), y el detalle está en §9-O6.

**Re-extracción reproducida a las 13:50 UTC** (mismo archivo, mismo script, sin teléfono): los tres
rangos de tiempo y los conteos de obligatorios salen idénticos, y de paso queda la trampa del
extractor: el panel imprime los tiempos **con dos formatos distintos** según el bloque
(`tiempos_ms=render:13 ocr:27141 motor:4813` en el cuerpo técnico y `tiempos (ms)render 13 · ocr
27141 · motor 4813` en el resumen), así que una sola expresión encuentra 14 de los 20 archivos y no
19. Dos detalles del archivo con panel completo: `comprobante-importada-03b` trae 20 150 chars
frente a los 9 000 truncados de `-01`/`-02` (tope O3), y en los tres el `obligatorios faltantes (6)`
igualmente visible — el truncado no se comía el resumen.

Lecturas: **0 de 6** corridas importadas del A13 se auto-enviarían (frente a 2 de 6 en el A56; total
de campaña **2 de 12**, §8-R2), y el motivo es siempre el mismo — obligatorio sin verificar —, que
es la rama que sí está viva (las de score y `autoGuardado` del molde son inalcanzables, M10/M11). El
método tiene su límite anotado en §8-R2: es el estado que la app publicó, no la función pura
ejecutada sobre el acta, porque del A13 nunca se obtuvo acta (§12.9).

Geometría de campos en la primera pasada de cada equipo: **18 de los 19 `rect` salen
byte-idénticos** entre A56 y A13; el único que difiere es «Firma receptor (derecha)»
(A13 `0.480, 0.781, 0.369, 0.084` frente a A56 `0.498, 0.785, 0.376, 0.087`), con el texto
de OCR de esa zona difiriendo en un par de caracteres (espacios y guiones). El mismo papel,
el mismo molde y 18 cajas iguales producen **veredictos distintos** — la divergencia no está
en la captura ni en el molde, está en la lectura (§6-F4). El origen de esa lectura distinta
ya está medido: los **píxeles** que llegan al motor no son los mismos en los dos equipos
(§6-F4c).

Tiempos (misma imagen, misma ruta de importación): el A13 tarda **7–10×** más que el A56
(OCR 13 665–24 661 ms frente a 2 147–3 376 ms; motor 2 909–4 743 ms frente a 672–1 014 ms).
Ciclo completo de una corrida importada en el A13: **61–99 s de reloj del arnés** para el recibo
(§5-bis, última columna), no los ~25–30 s que sugiere la suma del panel (§8-R7 rectificada).
- **5-bis-lab (app A56 vs arnés PC sobre las mismas 6 imágenes)** — sí medible:

| Pasada | recibo (3 imgs) | comprobante (3 imgs) |
|---|---|---|
| app A56 (worker, lado 1600, ruta legacy/anclas) | identificada 3/3; 16-19/19 campos; veredicto 2 REVISAR + 1 APTO | identificada 3/3; 10-12/12 campos; 2 REVISAR + 1 APTO |
| arnés `verificar-impresos` lado nativo (PSM 3+6) | **nunca identificada** (hits 0, `fallos:["identificacion"]`), conf 0.91–0.92, orient 90 aplicada | identificada (hits 2–3) pero `DATOS_FALTANTES` por `exclusividad`; campos ok 7/12, 0/12, 0/12; `autoEnviar:false` |
| arnés lado 1000 (documento) | nunca identificada; conf 0.95 | identificada (hits 2); campos ok 0/12; conf 0.68 |
| sidecars `@1600` + `puntaje-fotos` | confPágina 0.90/0.91/0.91; score 36.8/63.2/89.5 (promedio **63.2**, n=3) | confPágina 0.88/0.87/0.85; score 41.7/50.0/58.3 (promedio **50.0**, n=3) |

Contraste crítico del mismo archivo (comprobante-3): el sidecar marca `Firma del comprador
o autorizado` como **`firma_pendiente`** con `firma_ausente` + `trazos_insuficientes` +
`forma_sin_caja` + `ancla_solo_textual` + `ancla_consensuada` (conf 0.613), y
`Trazo en la raya de fecha` como `no_encontrado` — mientras la app dio ambos campos `ok`
(ratios 0.053/0.045) y acta ENVIADA. El arnés `verificar-impresos` sobre la misma imagen
da los 12 campos `no_encontrado` por `ancla_no_encontrada`. Tres instrumentos, tres
lecturas de la misma hoja con firmas vacías (§8-R1).

Detalle del sidecar recibo-1 (el peor): banderas `ancla_no_encontrada` ×6, `ocr_vacio` ×6,
`zona_vacia` ×6, `ancla_inferida` ×4, `arnes` ×4; obligatorios faltantes 7 (título, ambas
fechas, N.º, forma de pago, ambas firmas). El mismo archivo que la app leyó 16/19.

---

## 6. Criterio regla 8 — falsos ok y revisiones

### F1. Falso `ok` probable en firmas vacías (los dos APTO) ⚠️ Prioridad máxima
Las 6 imágenes del banco son impressos con **firmas vacías**. recibo-3 y comprobante-3
salieron **APTO 100.0 / ENVIADA** con campos de firma `ok` por ratio de tinta 0.045–0.056
contra umbral 0.003, mientras las hermanas casi idénticas (recibo-1/2, comprobante-1/2)
miden 0.000–0.001 o «sin medición» y son rechazadas correctamente. Interpretación de la
medición: la línea/marco impreso de la casilla de firma aporta tinta variable según la
foto (contraste, exposición, binarización `binarizeNoLines`), y cuando supera el piso
`PISO_TINTA_FIRMA` el motor la cuenta como rúbrica. Las banderas `forma_borrosa` y
`recorte_confirmado_por_papel` **conviven con `ok`** — no la niegan. Esto contradice el
principio rector (un documento completo y legible nunca se rechaza… y a la inversa, nunca
se aprueba sin lectura verificada) y la regla 2 (`nuncaOk`/`motivosContraOk`): el ratio de
tinta sola, sin señal de trazo manuscrito, no es «lectura verificada» de una firma.

**Confirmado 2026-12-12 con la acta de la fiber (§12.5) y matizado el diagnóstico.** Cuatro
datos que el panel no daba:

1. **El falso `ok` no está limitado a las dos corridas APTO.** En comprobante-2 —acta
   `DATOS_FALTANTES`— el campo `Trazo en la raya de fecha` sale **`ok` con ratio 0.037** sobre el
   mismo papel sin firmar, y es uno de los 11/12 que suben el score a 91.7. Es decir, el ratio de
   una raya impresa ya estaba aprobando campos dentro de un documento rechazado; lo que salvó al
   acta fue **otro** campo, no un criterio global. En comprobante-3 el mismo campo mide 0.045 y en
   comprobante-1, 0.000 con `firma_ausente` + `trazos_insuficientes` + `forma_sin_caja`: la raya
   impresa del mismo formulario es «inexistente», «ok» o «pendiente» según la foto.
2. **No es un umbral mal calibrado, es un problema de colocación.** `ratio_rect` (la caja completa
   con los mismos filtros, señal informativa) va de 0.009 a 0.062 y `negro_rect` (negro crudo) de
   0.027 a 0.109 en zonas sin firma: ninguna caja de firma de este banco está por debajo del
   umbral. El `ratio` que decide solo baja a 0.000–0.004 cuando `rectTintaEfectivo` deja el rect
   sobre papel blanco; cuando el ancla lo asienta sobre la raya o el recuadro, sube a 0.037–0.056.
   Cualquier `PISO_TINTA_FIRMA` que corte 0.056 rechazaría firma tenue, y ningún valor intermedio
   separa los dos grupos → ver M1/M2 (§7).
3. **Las banderas de forma sí discriminarían, pero no se usan para negar el `ok`.** Donde el
   campo fue rechazado por forma (`forma_sin_caja` + `trazos_insuficientes`, comprobante-1/2) el
   veredicto fue correcto; donde esas dos banderas NO se emitieron y solo quedó `forma_borrosa`
   (recibo-3, comprobante-2/3) el campo pasó. `forma_borrosa` no está en `BANDERAS_NO_LECTURA`, así
   que hoy convive con `ok` sin coste (§cruce de banderas, más abajo).
4. **El auto-guardado no añade defensa.** Con la bandera encendida, la política real de la app
   (`decidirAutoGuardado` + `obligatorioValido`) devolvió `autoEnviar=true` para recibo-3 y
   comprobante-3: delega por completo en el `estado`/`tinta` del campo. R2 pasa de riesgo cualitativo
   a **2 de 6 documentos del banco archivándose solos** (§8-R2).

### F2. Contradicción interna identificación-vs-campo (comprobante-3)

El bloque «Identificación» de comprobante-3 lista «Firma del comprador o autorizado» como
ancla **faltante**, y aun así el campo correspondiente sale `ok` (ratio 0.053) y el acta ENVIADA con
«obligatorios faltantes (0)». El caso inverso también existe: comprobante-1/2 **sí**
encuentran esa ancla en identificación (ratio 1.000) y el campo falla por tinta. Las dos
capas no se cruzan: ninguna fuerza `requiere_revision` ante la contradicción.

**Medido en la acta (2026-12-12, §3-bis)**: `identificacionAnclas` de comprobante-3 es
`{hits: 4, minimo: 2, faltantes: ["Firma del comprador o autorizado"]}` — el campo `campo_m8vgts`
sale `ok` con ratio 0.053 en la misma acta que declara no haber encontrado esa ancla. En
comprobante-2 el faltante es otra ancla («DATOS DE LA COMPRA») y el campo de firma sí se encontró:
la contradicción no es un caso aislado del APTO, es que **las dos capas se miden por separado y el
veredicto solo mira la segunda**. En el recibo el bloque `identificacionAnclas` no existe (ruta
legacy por `ratioAnclas`), así que en ese molde la contradicción ni siquiera es detectable desde la
salida (§12.3).

**Cruce inter-equipos (2026-12-12, snapshots de panel de `%TEMP%\corridas-a13\`)**: el rótulo
«ruta legacy» que pinta el panel no es una decisión del motor ni del teléfono — es literalmente la
ausencia del bloque (`apps/tamiz/src/lib/documento/diagnostico/corrida.ts:357`,
`ruta: ev.identificacionAnclas ? 'anclas' : 'legacy'`). En el A56 aparece solo en el recibo; en el
A13 aparece en **los dos documentos**, incluido el comprobante, y ese comprobante se juzgó con el
molde v1.0.0 del dispositivo (§6-F5). Eso localiza el bloque faltante en el **molde**, no en el
dispositivo ni en el tipo de documento: el mismo papel saca `identificacionAnclas` en el A56
(molde v1.7.6) y no lo saca en el A13 (v1.0.0).

### F3. Revisiones sobre documentos completos

No observadas en las 6 corridas: los REVISAR se deben solo a campos de firma ausentes/sin
medición y a `Fecha de pago` con conf 0.61–0.63 (sin bandera de no-lectura asociada en el
texto extraído). Los 10 campos de texto de comprobante y los 17 de recibo son estables.

### F4. El A13 no reproduce su propia lectura: dos modos para la misma imagen ⚠️

Nueve corridas de la **misma** imagen importada, mismo molde, mismo dispositivo, misma
ruta (2026-12-12). Ocho dan un resultado y una da otro:

| Modo | n | score | dims del lienzo analizado | OCR de página | firmas |
|---|---|---|---|---|---|
| A — pasada alta adoptada | 8 | 94.7 · 18/19 | 1352×1798 | 23 líneas · conf 0.77 | emisor `ok` 0.056; receptor `requiere_revision` (`lectura_inferida`) |
| B — pasada base retenida | 1 | **84.2 · 16/19** | **1203×1600** | **13 líneas · conf 0.87** | **ambas sin medición**, mismo `rect`, `ancla_colision` |

En el A56 la misma imagen dio tres veces seguidas **100.0 · 19/19** (1352×1798, 22 líneas
conf 0.79): ahí sí es determinista. El modo B **no es un falso `ok`** (es la rama
conservadora), pero deja el score **por debajo del mínimo declarado del molde (85 %)** y
convierte dos campos obligatorios en «sin medición».

**Qué es determinista y qué no.** Con los logs de consola capturados en cuatro corridas
consecutivas (03f/03g/03h/03i):

- La **tinta sí es determinista**: `firma_emisor` dio `ratio 0.055529233393347865` y
  `firma_receptor` `0.05312914546706295` — **idénticos a 15 decimales** en las cuatro.
- La **geometría también**: mismo `rect`, mismo `delta`, mismo `residuo 0.0037`, mismo
  `confProyeccion 0.8461538461538461`, mismo `rescatados 1`.
- Lo que cambia es **la lectura de OCR de página y qué pasada gana**:
  `[molde] sondeo de resolución (1600 → 2200)` →
  `base: faltantes=3 ok=15 lineas=15` · `alta: faltantes=1 ok=18 lineas=23` ·
  `elegido: alta` (idéntico en las cuatro).

**La tercera pasada de OCR.** En cada corrida hay, además, una pasada de página del
**puente** que no alimenta al molde: `[tamiz] ocr-pagina motor=tesseract psm=3 lado=1600
lineas=7 chars=350 conf=0.87 ms=7246–10638`. Sobre el **mismo papel** esa pasada lee **7
líneas** donde la del router (cadena `prepararPaginaOcr`: B/W + marco del 3 % + DPI 300) lee
**15**: la diferencia no es el motor, es el preprocesado. En el A13 esa pasada cuesta
7–10 s que no cambian ningún veredicto (§9-O5).

**La rama que decide.** `evaluacion.ts:592-643`: el sondeo solo se adopta si
`faltanAlt < faltanBase || (faltanAlt === faltanBase && alt.ok_count > resultado.ok_count)`,
y su fallo se traga en un `catch` con `logger.warn`. En la corrida divergente **no se
capturó ningún `warn`**, así que el `catch` no se ejecutó: el sondeo corrió y **perdió** la
comparación, y se conservó la pasada de 1600.

**Condición que separa las dos.** La corrida divergente fue la única que (a) **no necesitó
clic en ESCANEAR** — la app ya estaba en la vista de escaneo — y (b) siguió **inmediatamente
a una corrida cuyo pipeline nunca arrancó** (la del comprobante-3 fallida, §1.4). Ninguna de
las otras ocho cumplió ninguna de las dos. El A/B de flags de §6-F4b **descarta** la
hipótesis del pre-warm, y §6-F4c mide dónde está el no-determinismo entre dispositivos.

### F4b. A/B de `ocrProwarmScanView`: descartado ✅

Cinco corridas de la misma imagen en el A13, cada una con **recarga limpia de la página**
(`location.reload()` con `tamiz.flags.v1` escrito antes) y 7 s de espera antes de inyectar:
tres con `{"autoGuardado":false,"ocrProwarmScanView":false}` y dos con el default.

| | n | score | dims | OCR router | pasada base | puente | `rescatados` |
|---|---|---|---|---|---|---|---|
| sin pre-warm | 3 | 94.7 · 18/19 | 1352×1798 | 23 líneas · conf 0.77 | `faltantes=3 ok=15 lineas=15` | 7 líneas · 350 chars · conf 0.87 | 1 |
| con pre-warm | 2 | 94.7 · 18/19 | 1352×1798 | 23 líneas · conf 0.77 | `faltantes=3 ok=15 lineas=15` | 7 líneas · 350 chars · conf 0.87 | 1 |

Tiempos (ms), sin pre-warm: base `ocrMs` 14 479 / 14 649 / 14 668, puente 10 750 / 10 626 /
10 695, `ocr` total 24 654 / 24 455 / 24 281. Con pre-warm: base 14 482 / 14 767, puente
10 487 / 10 305, total 24 308 / 24 319.

Lectura: la bandera **no cambia ni el resultado ni el tiempo**. Corrijo además la lectura
anterior de esta campaña: los `ocrMs` de 11 118–11 752 que se vieron en las repeticiones
previas **no eran efecto del pre-warm**, eran páginas ya calientes por corridas anteriores;
con recarga limpia las dos ramas cuestan lo mismo (~14,5 s). El modo B no reapareció en
ninguna de las cinco.

### F4c. La divergencia A56/A13 está en los píxeles, no en el OCR ✅

La misma imagen (recibo-3 importada, 745 660 bytes) se procesó en los dos dispositivos y se
midió **en vivo** el material que llega al motor, sobre la página de cada equipo ya con el
resultado de su última corrida de esa imagen (A56 `a56-exp-log-02`, A13
`a13-exp-conprewarm-02`). Protocolo: con el mismo `base64` inyectado se calculó SHA-256 de
(a) los píxeles del JPEG decodificado, (b) la foto procesada que se muestra, (c) el recorte
de «Firma emisor», y como controles (d) los codificadores y (e) un reescalado bilineal en JS
puro. Los hashes de (b) y (c) se tomaron **sobre píxeles** (dibujando la imagen en un lienzo y
leyendo `getImageData`), no sobre el texto del data URL, para que el codificador no contamine
la comparación.

| Medida | A56 (SM-A566E) | A13 (SM-A135M) | ¿Igual? |
|---|---|---|---|
| JPEG original decodificado (1478×1971) | `3f52acb7` | `3f52acb7` | ✅ idéntico |
| `toDataURL('image/jpeg', 0.85)` del mismo lienzo | `16b00a9d` | `16b00a9d` | ✅ |
| `toDataURL('image/jpeg', 0.92)` | `e66e36fb` | `e66e36fb` | ✅ |
| `toDataURL('image/png')` | `855867b6` | `855867b6` | ✅ |
| `toDataURL('image/webp', 0.85)` | `74993d5c` | `74993d5c` | ✅ |
| `OffscreenCanvas.convertToBlob` JPEG 0.85 | `a2e0dc5e` | `a2e0dc5e` | ✅ |
| Bilineal en **JS puro** (185×246) | `441502c7` | `441502c7` | ✅ |
| **`drawImage` reescalado** (185×246) | `9da9c5d8` | **`7f18b762`** | ❌ **difiere** |
| Foto procesada mostrada (1352×1798) | `c76cd167` | **`1353f806`** | ❌ |
| Recorte «Firma emisor» (420×134, mismo `rect`) | `23d664e4` | **`94a645ab`** | ❌ |

Los dos dispositivos comparten **Chrome 158** (UA idéntico; builds `158.0.8127.107` en el
A56 y `158.0.8127.125` en el A13), `hardwareConcurrency` 8 y soporte de `Worker` +
`OffscreenCanvas`.

Lectura:

1. **El decodificador no es el culpable**: los píxeles del JPEG son bit a bit iguales.
2. **Los codificadores tampoco**: JPEG (dos calidades), PNG, WebP y la ruta `OffscreenCanvas`
   producen bytes idénticos en los dos equipos.
3. **La aritmética de Tamiz tampoco**: un reescalado bilineal escrito en JS puro da el mismo
   hash en ambos.
4. **Lo único que difiere es el rasterizador 2D del navegador**: un `drawImage` con escala
   sobre el mismo bitmap produce píxeles distintos en cada equipo. Ese es el único punto de
   no-determinismo medido, y explica toda la cascada: foto procesada distinta → B/W distinto →
   OCR distinto (alta 22 líneas en A56 frente a 23 en A13) → `faltantes` 0 frente a 1 →
   **100.0 · 19/19 frente a 94.7 · 18/19** con la misma foto y el mismo molde.

Esto cierra la pregunta de §5-bis: el `rect` de «Firma emisor» es idéntico en los dos
dispositivos (`0.124,0.782,0.376,0.087`) y su `delta` también
(`0.00139349276974432`), pero el **ratio de tinta difiere** (0.056034618907735555 frente a
0.055529233393347865) porque los píxeles bajo ese mismo rect no son los mismos. La medida de
tinta no es inestable: es fiel a píxeles que difieren.

**Lo que no quedó determinado.** No se identificó **qué paso concreto** del pipeline
reescala por `drawImage` en esta ruta (candidatos: los `drawImage`/`INTER_AREA` de
`apps/tamiz/public/scanner/detection-worker.js` —3 `drawImage`, `warpPerspective` con
`INTER_CUBIC`— o los pasos de `OffscreenCanvas` del worker de fallback). El sondeo de
identidad de workers fue inconcluso: los dos dispositivos muestran un único target `worker`
sin URL. El hallazgo firme es el **origen** (rasterizador del navegador), no el sitio exacto.
**Acotado el 2026-12-12**: el A/B de la bandera `deskew` en el A56 (§12.8) deja **excluido el
bloque de deskew** para esta imagen, y la lectura de código deja excluidos los reescalados de
`createImageBitmap` de `processImagePrecise` porque la app no pasa `maxLongSide`
(`pipeline.ts:153-155`). A eso se suma que el acta no ayuda a distinguir la ruta: `motor` y
`rotation` son literales del código (M12), y el quad que publica está cuantizado a 1/1200 (M13).

### F5. Molde viejo en el dispositivo: el A13 juzga el comprobante con otro molde ⚠️

El almacén del A13 (`tamiz-moldes-v1`, origen `localhost:3100`) trae un comprobante de
**2026-11-27**, `molde_4b901a658cddc984` «Comprobante de entrega — real (A/B/C)» **v1.0.0**
con 10 campos, mientras el A56 lleva `molde_comprobante-entrega` v1.7.6 con 12. No es solo
una versión anterior: la descomposición es otra — el viejo tiene `titulo`, `direccion`
(una sola) y `fecha_entrega`, y **no** tiene `calle`/`numero_direccion`/`piso`/
`departamento` ni el campo de firma `Trazo en la raya de fecha`; su firma es
`firma_comprador` en vez de `campo_m8vgts`.

Medido: las 3 imágenes del comprobante en A13 salen **REVISAR · score 10.0 · 1/10** con
**6 obligatorios sin verificar** (COMPRADOR (nombre), DOCUMENTO, ARTÍCULO, DESCRIPCIÓN,
Firma comprador, FECHA DE ENTREGA), frente a 10-12/12 en el A56 con el mismo papel. La
identificación **no** publica su detalle por anclas (el panel dice «ruta legacy» y
«anclas sin medición / mínimo sin medición», §6-F2): lo único que sale de esa capa es el chip
`ratio anclas` 1.000 con «encontradas (0) ninguna · faltantes (0) ninguna», más el arnés de
9 anclas conf 0.89. Con ese material el veredicto degradó de forma segura (REVISAR, ningún falso
`ok`).

Lectura: la app usa el molde que el dispositivo tiene, sin aviso de antigüedad ni de
divergencia con el catálogo; un equipo con un molde de hace dos semanas produce un
veredicto que **no es comparable** con el del A56 y que el operador no tiene cómo
distinguir en la UI (el encabezado sigue pintando el molde de sesión, §7-M4). El
catálogo solo siembra `recibo_pago_copia` (`catalogo.ts:70`), así que el comprobante
**nunca se actualiza solo**: se queda en la versión que el dispositivo traía.

### F6. `ENVIADA` del gate sobrevive a un molde sin enrutar: cero lecturas, veredicto positivo (cámara, medido en vivo) ⚠️ Prioridad máxima

Corrida C6 (§3-ter): comprobante inclinado repetido, 2026-12-12 15:23 UTC, flag `autoGuardado: false`.
La foto es nítida (`sharpness` 10 794) y el recorte salió **correcto** (`origenQuad: detector`,
`recortada: false`). El OCR corrió 4 395 ms y devolvió 1 003 caracteres en 75 líneas, pero **no encontró
ninguna de las 12 anclas** (`anclas_lectoras: 12 declaradas · 0 encontradas`, `enrutado: false`).

| Campo del acta | Valor medido |
|---|---|
| `status` | **ENVIADA** |
| `score` | **8.8** |
| `requiereRevision` | **false** |
| `rechazo` | **null** |
| `legible` / `procesadaVacia` | true / false |
| `evaluacionMolde.enrutado` | false |
| `evaluacionMolde.score` | **0** |
| campos `ok` | **0/12** |
| `obligatoriosFaltantes` | **7** |

Cadena medida, no inferida:

1. `correrPipelineL2` cierra con `status: veredictoMolde?.status ?? gate.status` (`pipeline.ts`): el
   veredicto del molde **solo manda si `enrutado`**. Con el router sin identificar la hoja, la
   evaluación del molde (0/12) es aditiva y decide el gate de geometría/calidad → `ENVIADA`.
2. `requiereRevision` se deriva de ese `status` → queda en `false`.
3. `decidirAutoGuardado` (`politica/auto-guardado.ts`, rama `!esVeredictoDelMolde`) con la bandera
   encendida decide **solo por `requiereRevision`** → con `false` devuelve **`autoEnviar: true`**.

**Con `autoGuardado: true`, esta foto se habría archivado como enviada sin haber leído ni un dato** —
el caso más severo de §8-R2: las 2 de 12 importadas tenían lecturas parciales; esta no tiene ninguna.
Con la bandera apagada el envío no ocurrió (`capturaArchivada`, `historialFilaId` y `hashSha256`
ausentes), pero la UI **igual** pinta «✓ ENVIADO CORRECTAMENTE» por el `status`, junto al chip
«DOCUMENTO NO RECONOCIDO» y la tarjeta «Ninguna etiqueta de la biblioteca se leyó en esta hoja»:
tres veredictos contradictorios en la misma pantalla. La regla 1 del criterio queda invertida —
el documento está incompleto y el veredicto global es positivo.

Contraste que aísla la causa: C4 (la primera inclinada) tenía `recortada: true` y el mismo
`solo-el-gate` no pudo dar positivo porque el corte forzó `DOCUMENTO_NO_RECONOCIDO`. Es el **estado
de lectura** (0 anclas sin corte) lo que deja pasar el `ENVIADA`, no la calidad de la foto.

### Cruce `BANDERAS_QUE_NIEGAN_OK` × `BANDERAS_NO_LECTURA`

Lista leída en el código y confirmada con las banderas por campo de la acta (§12.5):

- `BANDERAS_NO_LECTURA` (`packages/scanner-core/molde/veredicto-campo.ts:49-59`) son 9:
  `ancla_no_encontrada`, `ocr_vacio`, `zona_vacia`, `fallback_no_verificado`,
  `lectura_degenerada`, `conf_baja`, `ancla_sin_geometria`, `sin_confianza_ocr`,
  **`forma_sin_caja`**.
- **Las dos banderas nuevas de la cámara están declaradas, pero fuera de esa lista**:
  `respaldo_obligatorio_ausente` vive en `BANDERAS_DE_VALOR` (`veredicto-campo.ts:97`) y
  `anclas_de_la_pagina_ausentes` en `BANDERAS_DE_PROCEDENCIA` (`:159`). Ninguna de las dos anula
  un `ok`: la primera describe un respaldo que no se pudo usar y la segunda, la geometría del
  recorte. En C4 ambas convivieron con `DOCUMENTO NO RECONOCIDO`, así que el veredicto no dependió
  de ellas; el riesgo es el de siempre — un campo que salga `ok` con cualquiera de las dos puestas
  no tiene hoy nada que lo degrade (§7-M3).
- De las banderas que emiten los campos de firma del banco, **solo `forma_sin_caja` anula el `ok`**.
  `ancla_consensuada`, `forma_borrosa`, `trazos_insuficientes`, `firma_ausente`,
  `recorte_confirmado_por_papel`, `lectura_inferida` y `ancla_colision` están en
  `BANDERAS_DE_EVIDENCIA` (`:109-129`): sobreviven al veredicto sin cambiarlo.
- Medido campo por campo en las 12 instancias de firma del A56: **5 salen `ok`** (recibo-3 ×2,
  comprobante-2 raya de fecha, comprobante-3 ×2) y **7 no** (recibo-1 ×2, recibo-2 ×2,
  comprobante-1 ×2, comprobante-2 firma del comprador). Ninguno de los 5 `ok` lleva ninguna de las
  9; los 3 de comprobante llevan `forma_sin_caja`, y los 4 restantes (recibo-1 firma emisor con
  `ancla_no_encontrada` + `fallback_no_verificado`, recibo-1 firma receptor y recibo-2 ×2) caen por
  otra vía: **el motor no llegó a medir tinta** (`ratio: null`, `tinta` no publicada), así que
  `obligatorioValido` falla sin que ninguna bandera lo decrete.
- Las dos corridas APTO se sostienen, por tanto, en que la caja de la firma **sí se formó** y dio
  ratio — no en que hubiera trazo. Ahí está la inversión incómoda: cuanto mejor se ve el marco
  impreso de la casilla, más probable es el falso `ok`, porque formarse la caja desactiva la única
  bandera de lectura que lo bloqueaba (`forma_sin_caja`).
- Consecuencia para el gate: el gate de la app (`politica/gate.ts`) no consulta estas banderas; lo
  hace el motor al fijar `estado`. En las corridas APTO el gate ni siquiera interviene porque el
  score del molde es 100. La asimetría app-vs-arnés de §5 sigue en pie, pero el mecanismo exacto
  del falso `ok` es este cruce (§8-R1, §8-R2).

---

## 7. Mejoras (propuestas, fuera de la campaña — no se toca código)

1. **M1 · Tinta de firma**: exigir señal de trazo manuscrito (continuidad/densidad/
   `trazos`) además del ratio, o restar la tinta de la línea impresa antes de medir
   (`rectTintaEfectivo` hoy descuenta solo la franja del rótulo). Evidencia: F1 (ratio
   0.000–0.056 con el mismo tipo de papel). Calibrar contra la campaña `bun run medir:tintas`.
   **Dos precisiones de la pasada de complemento**: (a) `{trazos, densidad, extension, bbox}` ya
   se calculan en `marca.ts:305-358` y se tiran — exponerlos en `ResultadoCampoUniversal` es
   cambio de motor, fuera de esta campaña (§12.3); (b) **lo que rechazó comprobante-1/2 fue
   `forma_sin_caja`**, que sí está en `BANDERAS_NO_LECTURA`
   (`packages/scanner-core/molde/veredicto-campo.ts:49-59`), mientras `forma_borrosa`,
   `trazos_insuficientes` y `firma_ausente` están solo en `BANDERAS_DE_EVIDENCIA` (`:109-129`) y no
   anulan nada. En las cinco firmas que salieron `ok` (recibo-3 ×2, comprobante-2 raya de fecha,
   comprobante-3 ×2) nunca apareció `forma_sin_caja`. La consecuencia es una inversión incómoda: **cuanto mejor
   se ve el marco impreso de la casilla, más probable es el falso `ok`**, porque la caja se forma y
   deja de emitirse la única bandera que lo bloqueaba. La opción barata y medida es que
   `forma_borrosa` + `trazos_insuficientes` pesen sobre un `ok` de manuscrito, no inventar otra
   métrica.
2. **M2 · Umbral `PISO_TINTA_FIRMA=0.003` — la campaña responde que subirlo NO arregla F1**: las
   11 mediciones del A56 sobre papel sin firmar dan 0.000–0.004 cuando el rect efectivo cae en
   blanco y 0.037–0.056 cuando cae sobre la raya o el recuadro impreso, con `negro_rect` de 0.027 a
   0.109 siempre. **No existe un valor que separe «sin firma» de «con firma»**; existe un valor que
   separa «rect sobre impresión» de «rect sobre blanco», que es otra cosa. La propuesta con
   evidencia es pasar el listón a **relativo por campo**: declarar en el molde una línea base de
   papel vacío por zona (`tinta_base`, medible sobre la hoja de referencia del propio molde con
   `bun run medir:tintas`) y exigir `ratio − tinta_base ≥ margen`, en vez de un piso absoluto
   global. Evidencia: §4 (tabla A56) y §6-F1.
   **Cámara (2026-12-12, §3-ter)**: la única hoja sabida **firmada** (comprobante, rúbrica y fecha
   escritas a mano visibles en la captura) dio **0.0545–0.0750** en sus cajas de tinta entre C3 y C7,
   mientras la banda de «caja o impresión sin firma» medida antes llega a **0.056**. **Las dos bandas
   se solapan**: 0.0545 de una firma puesta está por debajo del techo de una caja vacía. Es la
   confirmación en campo del enunciado de M2 — no existe umbral de ratio que separe «sin firma» de
   «con firma»; la vía tiene que ser relativa por campo (`tinta_base`) o por señal de trazo.
3. **M3 · Cruce identificación↔campo**: si una ancla de firma falta en identificación pero
   el campo sale `ok` por tinta (o al revés), degradar a `requiere_revision` con evidencia
   (regla 4: toda revisión explicable; regla 2: nunca ok sin lectura verificada). Evidencia: F2.
4. **M4 · Etiqueta «molde activo» — RESUELTO en campaña (P5)**: el header
   (`TopBar.tsx:180` → `DiagnosticoCorrida.tsx:303`) pinta `moldeActivo()?.version` — el
   molde de **sesión** del registry (`tamiz.moldeActivo.v1`), no el molde que produjo el
   veredicto. En A56 la sesión tenía el comprobante v1.7.6 como activo, por eso las 3
   corridas del recibo mostraron v1.7.6. No es bug de enrutado; es semántica de display
   engañosa para auditoría (qué molde se juzgó). Sugerencia: pintar la versión del molde
   evaluado por el router.
5. **M5 · Anclas del recibo en el arnés**: `verificar-impresos` nunca identifica el recibo
   (hits 0 < mínimo 2) con conf OCR 0.91–0.95 — las anclas declaradas no son exclusivas o
   no matchean con PSM 3/6. La app sí lo identifica por «ruta legacy» (ratio 0.800–0.933).
   Declarar/desambiguar anclas exclusivas del recibo en Studio.
6. **M6 · Antigüedad de molde en el dispositivo** (evidencia F5): el almacén del A13 tenía
   un comprobante del 2026-11-27 y el catálogo solo siembra `recibo_pago_copia`
   (`catalogo.ts:70`), así que el comprobante nunca se refresca. Propuesta (fuera de esta
   campaña): que la app avise cuando el molde que va a juzgar no coincide con la versión
   del catálogo, o que el catálogo siembre también el comprobante; hoy el operador no
   tiene señal alguna de que está juzgando con un molde de hace dos semanas.
7. **M7 · El OCR mueve anclas y con ellas la tinta** (evidencia F4, §5-bis): una diferencia
   de 1 línea de OCR (22 vs 23) y de conf (0.79 vs 0.77) con **idéntica geometría de warp**
   (los píxeles sí difieren, §6-F4c) desplazó el ancla de `Firma receptor` 0.018 en x y cambió
   el recorte de tinta. Propuesta: fijar el ancla de firma con una geometría declarada en el
   molde (zona) en vez de solo el ancla textual, o medir la tinta con una caja con margen fijo
   alrededor del ancla.
8. **M8 · `ancla_colision` con dos campos obligatorios sobre la misma zona** (evidencia
   §4): en recibo-2 (A56 **y** A13) y en la pasada base de recibo-3 (A13) las dos firmas
   resuelven al **mismo `rect`** y al mismo recorte. Hoy el motor degrada a «sin medición»
   (seguro), pero el estado no está declarado en ninguna regla: si la caja compartida
   tuviera tinta, los dos campos se medirían sobre el mismo papel. Propuesta: que
   `ancla_colision` sea una bandera de **no-lectura** explícita en `BANDERAS_NO_LECTURA`
   (regla 2) y que el diagnóstico diga cuál de los dos campos cede la zona.
   **Confirmado en la acta (2026-12-12, §4)**: en recibo-2 los dos campos comparten
   `rect=(0.127, 0.796, 0.376, 0.087)`, `ancla_rect=(0.295, 0.862, 0.04, 0.009)` y recorte
   541×167 px, y `ratio`/`tinta` no se publican (`valor: null`, `conf: null`). Es decir, la
   degradación existe pero por omisión: si esa caja compartida tuviera tinta, los dos campos
   quedarían `ok` midiendo el mismo papel.
9. **M9 · Paridad de píxeles entre dispositivos** (evidencia §6-F4c): el único punto de
   no-determinismo medido entre el A56 y el A13 es el **rasterizador 2D del navegador**
   (`drawImage` con escala). Todo lo demás es bit a bit igual: decodificado, codificadores
   (JPEG/PNG/WebP/`convertToBlob`) y aritmética en JS. Propuesta: medir qué paso del pipeline
   reescala por `drawImage` (candidatos: los 3 `drawImage`/`INTER_AREA` de
   `detection-worker.js`, los `OffscreenCanvas` del worker de fallback) y, si es posible,
   sustituirlo por el reescalado en JS puro —que sí es idéntico entre equipos— o declarar el
   techo de tolerancia. No se toca código en esta campaña. **Avance 2026-12-12 (§12.8)**: la
   ruta del worker de fallback no se usa con `deskew:true`, y el único remuestreo común a las
   dos rutas que quedan es el bloque de deskew.
10. **M10 · La política del molde no es autorable en Studio** (medido 2026-12-12): el contrato
    admite `meta.politica = {scoreMinimo?, autoGuardado?}` y la valida
    (`packages/scanner-core/molde/universal-types.ts:411`, `:1660-1666`), pero **no hay ni una
    aparición de `scoreMinimo` o `autoGuardado` en `apps/molde-studio/src`**, y el molde sembrado de
    Tamiz (`apps/tamiz/public/moldes/recibo_pago_copia.molde.json`) tampoco la lleva. **Medido sobre
    los dos `.molde.json` extraídos del A56** (`%TEMP%\moldes-campana\`): `molde_comprobante-entrega`
    v1.7.6 declara `meta = {origen, orden, estado, etiquetaCampos, resumen, notas}` y
    `molde_recibo-de-pago-copia` 3.10.0-dos-firmas declara `meta = {resumen, origen}` — en los dos la
    clave `politica` está **ausente**, que es lo que hace que el acta no traiga `scoreMinimo` y que el
    panel imprima el default (M11). Consecuencia
    directa sobre las dos ramas de la política de auto-guardado que miden el molde:
    `AUTO_GUARDADO_DESHABILITADO` y `SCORE_BAJO` (`auto-guardado.ts:146-152`) son **inalcanzables
    para cualquier molde salido de Studio** — hoy la única forma de apagar el auto-guardado de un
    tipo de documento es editar el JSON a mano. Choca con la visión declarada del producto («toda la
    lógica de negocio se configura una sola vez en plantillas»). Propuesta: exponer los dos campos en
    el editor de moldes y añadir `scoreMinimo` al molde del recibo/comprobante si se quiere un corte
    por score real; mientras tanto, el único filtro de score efectivo es el global 8.5 de
    `veredictoDeResumen` (§3-bis, punto 2 de §12.5).
11. **M11 · El panel del diagnóstico llama «declarado» al umbral que nadie declaró, y lo escribe
    por su cuenta** (medido 2026-12-12): `apps/tamiz/src/lib/documento/diagnostico/corrida.ts:417`
    resuelve el umbral con `ev?.politica?.scoreMinimo ?? 85` — un **literal duplicado** del que usa
    el gate, `apps/tamiz/src/lib/documento/molde/enrutamiento.ts:291`
    (`r.politica?.scoreMinimo ?? UMBRAL_ADMISIBLE_SCORE * 10`, con
    `UMBRAL_ADMISIBLE_SCORE = 8.5` en `packages/scanner-core/dominio/types.ts:434`). Hoy coinciden en
    85 por casualidad aritmética, no por fuente compartida: cambiar el constante del dominio deja el
    panel mostrando el valor viejo. Y el texto del diagnóstico, `corrida.ts:426`
    (`score ${ev.score}% < mínimo declarado ${scoreMinimo}%`) y el chip
    `DiagnosticoCorrida.tsx:321` (`score mínimo {…}%`), **afirman una declaración del molde que los
    moldes de Studio no contienen** (M10). Verificado en los 19 snapshots del A13 y en las 6 actas del
    A56: los dos dispositivos muestran «85%» sin que ningún `.molde.json` lo declare. Riesgo real de
    auditoría: quien lea el panel cree que la autoría fijó un corte de score, cuando lo que ve es el
    default global. Propuesta (menor, sin tocar veredictos): importar el constante en `corrida.ts:417`
    y rotular el chip como «umbral aplicado (global)» cuando `politica` esté ausente.
12. **M12 · Dos campos del acta son literales del código, no telemetría** (medido 2026-12-12): las 6
    actas extraídas por fiber del A56 publican `motor: "canvas"` y `rotation: 0` en **las 6**, sin
    importar el papel. No es que el motor siempre sea canvas: `apps/tamiz/src/lib/documento/
    pipeline.ts:282` escribe `motor: 'canvas'` como constante y `bridge/real-core-bridge.ts:607` la
    rellena con `campos.motor ?? "canvas"`; `real-core-bridge.ts:609` fija `rotation: 0` sin leer el
    ángulo que `anguloDeskew` calcula, y el pipeline invoca `processImage(fotoOriginal, quad, filtro, 0, …)`
    con la rotación **duramente en 0** (`pipeline.ts:147`, `:153`, `:161`). Consecuencia directa para
    §12.8 y para cualquiera que audite después: el acta **no permite saber qué ruta sirvió la imagen**
    ni cuánto enderezó el deskew, así que ni `motor` ni `rotation` pueden usarse como evidencia de la
    ruta (regla de la casa: un campo que siempre vale lo mismo no mide nada). Lo que **sí** viaja
    medido en esas mismas actas: `quadDetectado`, `recortada`/`recorteLado`, `procesadaVacia`,
    `metricas` (sharpness/brightness/contrast) y `evaluacionMolde.geometria.origenQuad`.
13. **M13 · El quad que publica el acta está cuantizado a 1/1200** (medido 2026-12-12): los
    **48 vértices** de las 6 actas del A56 son todos múltiplos exactos de `1/1200` dentro del ruido de
    `float32` (residuo máximo `3.4e-5`; `Math.fround(v) === v` en los 48). Es decir la geometría de
    encuadre llega al acta con un paso de 0.00083 de lado — ≈1.5 px sobre un lado de 1 771 px, y ≤3 px
    sobre 4 032. Acota M9 por arriba: un desacuerdo de **un** paso de quad no explica una foto
    procesada de dimensiones distintas, y sí explica diferencias de tinta del orden de las medidas en
    §5-bis (0.0560 vs 0.0555). El origen del lattice no se determinó sin tocar el bundle
    (`apps/tamiz/public/scanner/detection-worker.js`, artéfacto congelado por regla de la casa).
14. **M14 · El molde sin enrutar no puede dejar pasar un `ENVIADA` del gate** (evidencia F6, medido en
    vivo en cámara): hoy `correrPipelineL2` hace `status: veredictoMolde?.status ?? gate.status`, así
    que cuando el router no identifica la hoja el resultado del molde es aditivo y un `ENVIADA` de
    geometría/calidad sobrevive con 0/12 campos. Cambio propuesto, en dos piezas: (a) en el pipeline,
    si `evaluacionMolde` existe y tiene obligatorios no válidos (o `ok === 0`), el `status` no puede
    quedar en `ENVIADA` — degradar a `DATOS_FALTANTES` con la bandera del molde; (b) en
    `decidirAutoGuardado`, la rama `!esVeredictoDelMolde` no debe devolver `autoEnviar: true` cuando
    `evaluacionMolde.obligatoriosFaltantes.length > 0`. Tercera pieza, de UI: el banner «ENVIADO
    CORRECTAMENTE» hoy pinta por `status` cuando la bandera está apagada y no se guardó nada (C6);
    debería pintar por el resultado de `registrarEnvio`. Evidencia: C6 — `ENVIADA` con `score 8.8`,
    `requiereRevision: false`, `rechazo: null`, `obligatoriosFaltantes` 7, `ok 0/12`.
15. **M15 · Los recortes fijos sobre el impreso son el problema grande — directriz del dueño
    (2026-12-12): recortar donde el OCR leyó, no por zonas fijas**. Texto del dueño: «los recortes
    fijos en el texto impreso son un problema muy grande, si una imagen está un poco inclinada
    falla demasiado, eso no puede ser así; tenemos que remediar para que el sistema sea flexible y
    conseguir el objetivo de "se envía automáticamente un documento legible y válido"; tal vez
    hacer el recorte donde se detectaron las palabras del OCR (no por recortes fijos), sin embargo
    toca investigar a fondo si hay mejores formas».
    **Evidencia de la campaña**: (a) en las importadas, las firmas del recibo fallan con
    `ancla_no_encontrada` + `forma_sin_caja` cuando la caja fija no se forma (§6) y `ancla_colision`
    pone dos campos sobre el mismo `rect` (recibo-2, §4); (b) en cámara, C4 encadena **12
    `anclas_de_la_pagina_ausentes`** en una hoja inclinada y 0/12; (c) C5 recorta un rectángulo
    `sobel` sobre un papel inclinado y rechaza por geometría (`recortada · sup-izq`, INCOMPLETA)
    con el dato presente en el papel; (d) C8 demuestra que un quad con una esquina deformada
    (doblez en la TL) sale desigual y **fuera de la hoja** (42/48/22/29 px) sin que ninguna
    bandera lo delate (ítem 13 de §3-ter); (e) M7 midió
    que una diferencia de 1 línea de OCR desplaza el ancla de firma 0,018 y cambia el recorte de
    tinta; (f) C9, la inclinada con la bandera encendida, mostró la cara opuesta de la misma moneda:
    tres campos entraron por `zona_reescalada` + `lectura_inferida` (dos con `patron_no_cumple`) y
    **la bandera `lectura_inferida` de las tres no puede convivir con `ok`** (ítem 15 de §3-ter):
    una zona fija reescalada degrada la lectura, pero el sistema al menos la marca. En conjunto:
    **el desplazamiento por
    inclinación se está pagando como rechazo o como
    medición distinta, no como contenido ausente**, lo que contradice la regla 3 («prohibido
    rechazar por coordenadas») y la 5 («un solo cuadro»).
    **Direcciones a evaluar** (ninguna se implementa en esta campaña; cada una exige medición
    contra el banco, 0 falsos `ok` y 0 revisiones sobre documentos completos):
    - *A · Caja derivada del OCR de la propia hoja* (la idea del dueño): el proveedor ya entrega
      líneas con `bbox` y `palabras[]` con `bbox` en px (`molde/ocr-tipos.ts:13-24`); para un campo
      de texto la relación etiqueta→valor ya se resuelve así (`extraccion_relacional`). Extenderlo
      a la caja de firma/medición: localizar las ocurrencias del rótulo («Firma», «Trazo…») en el
      OCR de *esta* página, desambiguar por unicidad de línea (lección de `buscarAncla` difusa,
      regla 7 del contrato) y definir la caja relativa a esas palabras, con la zona declarada solo
      como sobre de validez.
    - *B · Proyección a un solo cuadro*: declarar la caja una vez y proyectarla con la **misma**
      homografía con la que se leyó el texto (regla 5), en vez de recalcular anclas por arnés en
      cada corrida. El fracaso medido de `proyectarPorArnes` con votos insuficientes
      (`anclas_de_la_pagina_ausentes`) es la razón por la que esta vía necesita el quad bueno.
    - *C · Falsabilidad y degradación honesta*: si OCR y zona discrepan más de un umbral, bandera
      explícita (p. ej. `caja_ocr_zona_discrepan`) y `requiere_revision` con el recorte — nunca
      `ok` silencioso ni rechazo por desplazamiento. Aquí entra también que `recortada` se calcule
      contra los **bordes de la hoja** y no sobre la salida ya recortada (ítem 13).
    - *D · Investigar antes de elegir*: qué precisión dan los `bbox` de Tesseract a 1600 px; cómo
      distinguir la segunda aparición impresa del rótulo de firma (la hoja lo imprime dos veces);
      qué pasa en multipágina; y si el detector OpenCV puede devolver los bordes de la hoja con
      margen cuando el contraste del papel es bajo. El resultado mínimo aceptable: en el banco,
      ninguna hoja legible con inclinación razonable cae a 0/12 por geometría.

## 8. Riesgos

1. **R1 · Instrumentación (confirmado, criterio Fase 5)**: la divergencia app-vs-arnés es
   sistemática en las 6 imágenes: identificación del recibo (app sí / arnés nunca),
   campos ok (app 10-12 vs arnés 0-7 de 12), score de sidecars (promedio 50-63 vs veredictos
   de app 79-100). Causas medidas: PSM 3+6 standalone vs worker de la app; `--lado` nativo/
   1000 vs techo 1600 de la app; EXIF aplicado distinto. **Ningún número del arnés debe
   leerse como veredicto de campo sin anotar lado/PSM.**
2. **R2 · Falso ok en producción (F1/F2) — cuantificado 2026-12-12**: el riesgo más grave de la
   campaña. Con la bandera de auto-guardado encendida, la política real de la app devuelve
   `autoEnviar=true` (motivo `null`) para **2 de las 6 imágenes del banco** — recibo-3 y
   comprobante-3, ambas con las firmas vacías y ambas con `score = 100`. No hay segunda línea de
   defensa: `obligatorioValido` acepta el `ok` de tinta y `veredictoDeResumen` ya dio ENVIADA con
   el umbral global 8.5. Un comprobante entregado sin firmar se archiva solo si la foto acierta
   con la raya impresa; en las otras 4 imágenes del mismo formulario el azar geométrico lo salvó.
   **Cruce con el A13 (medido 2026-12-12 sobre los 19 snapshots de panel archivados en
   `%TEMP%\corridas-a13\`)**: en ese dispositivo **ninguna** de las 6 corridas importadas quedaría
   auto-enviada — todas las actas publicadas están en `DATOS_FALTANTES` y todas listan obligatorios
   sin verificar, así que la política corta antes de `autoEnviar`. Total de la campaña: **2 de 12
   corridas**. Y lo importante es el matiz: el auto-envío del recibo-3 **es contingente del
   dispositivo**, no del papel. El mismo archivo (`recibo-a-impreso-firmas-vacias-03.jpg`,
   745 660 bytes, `2a94bf31`) dio en el A56 `19/19 · ENVIADA · score 100` → `autoEnviar=true`, y en
   el A13 `18/19 · DATOS_FALTANTES · score 94.7` en **8 de las 9** pasadas de ese archivo (contadas
   una a una sobre el panel: `03`, `03b`…`03i`; la excepción `03b` bajó a `16/19 · score 84.2`) porque
   «Firma receptor (derecha)» queda en `requiere_revision`. Con la firma ya contada como obligatorio no válido, el
   umbral de score ni interviene. Salvedad de método: la mitad del A56 es la función pura ejecutada
   fuera del dispositivo sobre el acta de la fiber (§12.5); la del A13 se lee del estado que la propia
   app publicó en su panel (no se pudo extraer el acta del A13 — el único intento de fiber terminó
   con `acta: null`, §12.9), y alcanza para el motivo `OBLIGATORIO_FALTANTE`/`REQUIERE_REVISION` pero
   no para los motivos de `SIN_TINTA`/`NO_LEGIBLE`.
   **Cámara (medido en vivo, 2026-12-12 15:23 UTC — §3-ter C6 y §6-F6)**: el caso más grave no está
   en las importadas. La toma con **0/12 campos leídos** salió `status: ENVIADA` (gate de
   geometría/calidad, molde sin enrutar) y, por la rama `!esVeredictoDelMolde` de
   `decidirAutoGuardado`, con la bandera encendida devolvería **`autoEnviar: true`**. Total de la
   campaña: **2 de 12 importadas + 1 de 9 tomas de cámara**, y la de cámara es la peor de las tres —
   no un documento parcialmente leído, sino uno que no leyó ni un dato. La bandera estaba apagada:
   no se archivó nada (`capturaArchivada`/`historialFilaId`/`hashSha256` ausentes).
3. **R3 · Etiqueta de molde de sesión en el header (§1.2, M4 resuelto)**: riesgo de
   auditoría (qué molde se juzgó) más que de veredicto — el veredicto lo produjo el molde
   del router, pero el panel pinta el activo de sesión.
4. **R4 · A13 verificado (actualizado 2026-12-12)**: las 6 corridas importadas del A13 se
   ejecutaron sobre `localhost` (el origen LAN sin contexto seguro no hidrata, §1.1). El
   recibo reproduce al A56 en 2 de 3 imágenes y **diverge en la tercera** (§5-bis, F4); el
   comprobante no es comparable por molde (§6-F5). La hipótesis «¿cambia el veredicto por
   dispositivo?» ya tiene respuesta: **sí, y por dos vías distintas** (OCR→ancla→tinta y
   molde viejo en el almacén).
5. **R5 · Confianza OCR 0.75–0.82 con margen**: `Fecha de pago` a 0.61-0.63 y las tomas
   inclinadas (pendientes) presionan el `CONF_MIN`; no hay medición aún de ese borde.
6. **R6 · Deriva de moldes entre dispositivos (F5)**: cada equipo lleva su propio almacén;
   el catálogo solo refresca el recibo. Dos equipos con la misma app y el mismo papel
   pueden dar veredictos distintos por versión de molde, sin señal en la UI.
7. **R7 · El A13 es ~7-10× más lento que el A56**: OCR 17 878–27 141 ms y motor
   2 942–4 813 ms frente a 2 147–3 522 ms y 672–1 014 ms en el A56 (mismas imágenes, mismo
   build). **Rectificado el 2026-12-12 con el reloj del arnés** (`log` de los 20 JSON de
   `%TEMP%\corridas-a13\`): el ciclo completo de una importada no ronda los 25-30 s sino que va de
   **61 a 99 s** en recibo y de **119 a 205 s** en comprobante, mediana 86 s. La suma que publica el
   panel cubre del 17 % al 39 % de eso (§9-O6), así que la espera real del operador es de 2,5× a 10× la que
   sugiere el acta. El `TAKEPHOTO_TIMEOUT_MS = 8000` de `useSesionCamara.ts:68` solo cubre el disparo
   de cámara y la ruta de importación no lo ejercita; si el auto-guardado y el rescate post-timeout
   del pipeline (`bridge/protocolo.ts:83,111`, `e67-watchdog-rescate-v1`) aguantan esa latencia
   **queda sin medir** — hace falta el dueño con la cámara (P1) y no se puede inferir del archivo
   (cf. `INFORME-PERFIL-A13.md`).
8. **R8 · Dos campos de firma pueden compartir zona** (`ancla_colision`, §4): medido en
   recibo-2 en **los dos** dispositivos y en la pasada base de recibo-3 en el A13. Hoy
   degrada a «sin medición» y no produjo falso `ok`, pero es un estado sin regla declarada
   (M8): con tinta en la caja compartida, las dos firmas se medirían sobre el mismo papel.
9. **R9 · El veredicto depende de qué pasada gane, no solo del papel** (F4): con el mismo
   archivo y el mismo molde, el A13 dio 8 veces 94.7 · 18/19 y 1 vez 84.2 · 16/19. Un
   operador no puede distinguir «el papel cambió» de «la app leyó distinto».
10. **R10 · «Misma foto, mismo veredicto» no se cumple entre dispositivos** (§6-F4c): con el
    mismo JPEG, el mismo molde y el mismo build de app, el A56 dio 100.0 · 19/19 y el A13
    94.7 · 18/19. La causa está medida y **no es del motor**: los píxeles que llegan al motor
    difieren porque el rasterizador 2D del navegador no es bit-idéntico entre equipos (mismo
    Chrome 158, builds `8127.107` vs `8127.125`). Cualquier calibración de umbral hecha en un
    dispositivo arrastra ese sesgo a los demás; hoy no hay forma de saber, desde la app, que
    el papel se leyó sobre píxeles distintos.

## 9. Optimizaciones

1. **O1 · Ruta de identificación del recibo**: «ruta legacy» (ratio 0.800-0.933) vs
   «ruta anclas» del comprobante (ratio 1.000, mínimo 2 anclas). Unificar a la ruta de
   anclas con desambiguadores — además arregla M5/R1.
2. **O2 · Binarización de tinta**: `binarizeNoLines(0, 0.083·ancho)` borra corridas
   largas — la física del filtro ya está documentada (AGENTS scanner-core regla 6); la
   varianza 50× del ratio sugiere que el kernel depende del ancho de caja y de la foto.
   Medir `ratio_rect`/`negro_rect` (señales informativas) en las 6 imágenes para separar
   «tinta de línea» de «tinta de trazo» sin tocar el veredicto.
   **Medido 2026-12-12 (§4): no separan.** `ratio_rect` 0.009–0.062 y `negro_rect`
   0.027–0.109 en zonas sin firmar; el grupo «rect sobre blanco» (0.000–0.004) y el grupo
   «rect sobre impresión» (0.037–0.056) se solapan con las tintas reales de un bolígrafo
   tenue, así que ninguna combinación de umbrales sobre estas dos señales resuelve F1. El
   camino que queda es la forma del trazo (M1), no la densidad (O2).
3. **O3 · Diagnóstico truncado a 9000 chars** en la extracción CDP: **resuelto para las
   repeticiones** con `campana-run-full.cjs` (tope 60 000); los 6 JSON originales del A56
   y los 6 del A13 siguen truncados, por eso el bloque de firmas de recibo-2 no está en el
   JSON (los ratios salen del panel en vivo).
   **Cerrado para el A56 el 2026-12-12** con la pasada de complemento (§12.5): acta completa
   por fiber sin tope de 9 000 y `panelTexto` de 10 169–18 943 chars. Sirvió además para
   desmentir una lectura del truncado: los dos «sin medición» de recibo-1/2 eran reales
   (el motor no calcula `ratio` sin ancla localizada), no pérdida de datos.
6. **O6 · El acta cronometra entre una quinta y dos quintas partes del ciclo** (medido 2026-12-12 en
   los dos equipos, mismo método de reloj en ambos): el reloj lo toma el arnés desde el `change` del
   archivo hasta ver el estado terminal del panel — `complemento.cjs:310,347` (`segundosPipeline`) en
   el A56 y la línea `estado: … en NNs` de `campana-run.cjs:97,114` en el A13, los dos con muestreo
   de 1,2–2 s (±2 s) y **ninguno de los dos es un campo del acta**.

   | Equipo | `render + ocr + motor` (del panel) | reloj del arnés | cuota instrumentada |
   |---|---|---|---|
   | A56 · 6 actas completas (`%TEMP%\complemento-a56\`) | 3,1–4,4 s | 11–18 s | **21–28 %** |
   | A13 · 19 corridas (`%TEMP%\corridas-a13\`) | 17,5–32,0 s | 61–205 s | **17–39 %** |

   El resto se va en lo que el acta no mide: decodificación de la imagen, detección de esquinas y
   warp, carga y pasada del modelo de layout y el re-OCR de zonas a alta resolución (`[molde] zona
   releída a alta resolución` aparece en los caps de recibo-1/2). Ninguna de esas etapas tiene
   métrica publicada (§12.3 cubre `techoDiag`, no el tiempo), así que hoy **no se puede priorizar
   una optimización de latencia con datos del acta ni en el equipo rápido ni en el lento**. Si se
   quisiera, el primer paso es instrumentar con `performance.now()` por etapa sin persistir nada —
   cambio de código, fuera de esta campaña.
   **Rectifica lo publicado el 2026-12-12 por la mañana**: se escribió «entre el 70 % y el 78 % del
   ciclo se va en lo que el acta no cronometra» con el rango de reloj mal tomado (14–18 s por
   muestreo en vez de los 11–18 s del registro) y se afirmó que en el A13 la etapa no instrumentada
   «pasa a ser minoritaria». Con el reloj del arnés recalculado sobre los 20 JSON, esa frase era
   **falsa**: en el A13 la cuota instrumentada sube pero no pasa de 39 %, y en los tres comprobantes
   (61–205 s de reloj, 17–19 % de cuota) el peso dominante son los reintentos y el tiempo de espera,
   no el OCR. Lo que sí se sostiene es la dependencia del dispositivo: las mismas tripletas suman
   **7,5× comparando medianas** (3,85 s frente a 29,0 s; 4,0–10,3× entre extremos) con ocr
   13 665–27 141 ms · motor 2 909–4 826 ms · render 8–63 ms. Conclusión útil para priorizar: **la
   optimización de
   latencia es dependiente del dispositivo**, y cualquier métrica de «cuánto tarda Tamiz» medida en
   un gama media reciente no describe el peor caso. El OCR del A13 además es inestable en costo: las
   9 repeticiones del mismo archivo (`recibo-…-03.jpg`, de `03` a `03i`) van de 13 665 a 25 246 ms (§6-F4).
4. **O4 · Arnés**: `--lado 1000` degrada conf del comprobante a 0.68 y campos ok a 0/12 —
   para comparaciones con la app, usar el lado nativo (techo 1600 de la app) como pasada
   principal y 1000 solo como sensitivity.
5. **O5 · La pasada de página del puente no alimenta al molde** (medido en F4): en cada
   corrida hay una pasada `[tamiz] ocr-pagina` sobre el canvas crudo que lee **7 líneas**
   donde la del router lee **15** sobre el mismo papel, y que cuesta 7,2–10,6 s en el A13
   sin cambiar ningún veredicto. Vale la pena medir si esa pasada puede diferirse, reutilizar
   la del router o acotarse al gate — en el A13 es ~⅓ del ciclo. Dato nuevo (F4b/F4c): esa
   misma pasada devuelve **exactamente la misma salida en los dos dispositivos** (7 líneas ·
   350 chars · conf 0.87) y cuesta **1 173 ms en el A56 frente a 10 305–10 750 ms en el A13**
   — 9× de diferencia por el mismo trabajo y el mismo resultado.

## 10. Pendientes desbloqueados (cierre de campaña)

| # | Pendiente | Quién | Bloqueado por |
|---|---|---|---|
| P1 | Tomas de cámara sobre papel físico (4 del A56 + 4 del A13: recibo y comprobante, normal + inclinada/lejana) y sus corridas + matriz §5 | dueño (tomas) + agente (corridas) | **hechas las 9 del A56** (§3-ter); las 4 del A13 quedaron no hechas (§12.10) |
| P2 | ~~6 corridas A13 + matriz cross-device §5-bis~~ **HECHO 2026-12-12**: 6 corridas importadas sobre `localhost` + 16 repeticiones de control de la imagen divergente (3 A56 + 8 A13 + 5 del A/B de flags de §6-F4b) y la medición de píxeles de §6-F4c. Salvedad: el comprobante del A13 se juzgó con el molde viejo del dispositivo (v1.0.0) porque el plan prohíbe inyectar moldes — documentado en §6-F5 | agente | cerrado |
| P3 | Fase 6: ~~recalcular hashes de `%TEMP%\fotos-campana\`~~ ✅ · gates (`bun run verificar`) ✅ 19 PASS / 0 FAIL · grep PII ✅ sin coincidencias · ~~recuento de actas por CDP~~ ✅ **medido 13:38 UTC: 68 en `documentos`, 0 en `acta`/`crudas`** — y las 6 de la pasada de complemento **no sumaron ninguna** · ~~restaurar el `screen_off_timeout` del A56~~ ✅ 30 000 ms releído en vivo tras la caída (§12.6) · ~~flags y residuos de la página~~ ✅ `{"autoGuardado":false}`, `deskew` revertido, `window.__b64` limpiado. **Sigue abierto**: el borrado, que **ya no es de las 68 sino de 3 claves** con marca de tiempo dentro de la campaña — 65 actas son de sesiones previas del dueño y no hay que tocarlas (§11). El timeout del A13 **ya no es del agente**: el equipo salió de la campaña y la restauración queda como tarea del dueño (§12.10 punto 3). El `git status` no quedó limpio por cambios ajenos a la campaña (§11) | dueño (confirmación de las 3 + restauración del A13) | confirmación del dueño |
| P4 | **Parte de medición cerrada 2026-12-12**: `ratio_rect`/`negro_rect`/`negro_banda`/`crop_dims`/`recorteDelta` medidos campo por campo en las 6 corridas del A56 (§4, acta de la fiber). El laboratorio queda **fuera de alcance**: los sidecars del arnés no publican esas claves (su nivel trae `version`, `imagen`, `motor`, `idioma`, `conf`, `dims`, `origen_dims`, `cuadro`, `orientacion`, `giro_aplicado`, `exif`, `crudos`, `decode`, `union_cajas`, `osd_grados`, `horizontalidad`, `lineas[]`), así que reproducirlos exige tocar el motor, que la campaña prohíbe. Hallazgo: las señales informativas **no separan** papel vacío de raya impresa (0.009–0.062) — eso motivó reescribir M2 | agente | cerrado (laboratorio bloqueado por la regla de no tocar código) |
| P5 | ~~Verificar M4 (etiqueta «molde activo»)~~ **HECHO 2026-12-11**: `moldeActivo()` = registry de sesión (`tamiz.moldeActivo.v1`), no el molde evaluado — ver M4/R3 | agente | cerrado |
| P6 | Localizar el paso exacto del pipeline que reescala en la ruta importada (M9). **A/B de `deskew` ejecutado en el A56 el 2026-12-12 13:36 UTC (§12.8)**: bitmap decodificado, miniatura de 200 px y foto procesada salieron **bit-idénticos** con la bandera on y off, y la acta también — el bloque de deskew queda **excluido** como origen de la divergencia para esa imagen. Descarte adicional por lectura de código: la app no pasa `maxLongSide` (`pipeline.ts:153-155`), así que los `createImageBitmap` con `resizeWidth/Height` de `processImagePrecise` (`image-processor.ts:819-847`) **no corren** en esta ruta. Queda el remuestreo dentro del worker de detección (homografía INTER_CUBIC en WASM + `enhance`), y decide la pierna A13 del mismo A/B | agente | el A13 en la red |
| P7 | **Trampa de CI encontrada al cerrar**: este `.md` está sin versionar, y `scripts/verificar-estado-notas.mjs:44` rechaza tanto una fila del índice cuya ruta no esté en `git ls-files` como un archivo rastreado sin fila. Intentado y revertido el 2026-12-12: con la fila puesta y el archivo sin commitear, el gate tira «ruta del índice inexistente». **La fila de `docs/NOTAS.md` tiene que entrar en el mismo commit que este informe**, con clase `referencia` | quien commitea | commit del informe |
| P8 | **No se añadió fila a `docs/CAMBIOS.md` a propósito**: el árbol trae cambios de otra sesión que ya escribió la fila 106 y dejó `docs/PENDIENTES.md` modificado (§11); con dos sesiones numerando en la misma tabla la guarda `verificar-numeracion-cambios` corta el build. Quien versioné esto elige número después de rebase | dueño | decisión de entrega |

## 11. Cierre de Fase 6 (2026-12-12)

**Persistencia medida por CDP en los dos dispositivos** (solo nombres de base, tiendas y
conteos; no se volcó ningún valor):

| Base | A56 | A13 |
|---|---|---|
| `tamiz-jornada-v1` v3 | `documentos=68` · `acta=0` · `crudas=0` · `estado=1` | `documentos=0` · `acta=0` · `crudas=0` · `estado=1` |
| `tamiz-moldes-v1` v1 | `moldes=2` | `moldes=8` (incluye el comprobante viejo v1.0.0, §6-F5) |
| `tamiz-obs` v1 | `eventos=20` | **no existe** |
| `keyval-store` v1 | `keyval=1` | `keyval=1` |

Forma de los registros (claves y tipos, sin valores): `documentos` =
`{id, ts, titulo, estado, veredicto, score, hora, acta, imagen}` — es la **salida de
producto** que la regla 6 sí permite conservar como consulta, y en esta campaña nunca
alimentó un veredicto. `tamiz-obs/eventos` =
`{tipo, ts, sesion, dispositivo, appVersion, datos, id}`: el contenido de `datos` se
verificó **por código** en la auditoría de cierre (§12.4) — mensaje de error truncado a 500,
stack a 2000, tipo, archivo, digest y breadcrumbs de vista/`aria-label`, sin valores leídos.
No se volcó ningún `datos` de los 20 eventos del A56 (regla 6: no se vuelcan lecturas). El recuento
de arriba es del A56 a las **13:46 UTC del 2026-12-12**, tomado por segunda vez tras el A/B de
§12.8: `documentos` sigue en **68** — ni las 6 corridas de complemento ni las 2 del A/B sumaron
acta, que es exactamente lo que predice `autoGuardado:false` sin ninguna `ENVIADA`. `eventos` sí
subió (19 → 20): la tienda de observabilidad crece con cada pasada y no es un inventario de
documento.

**Gates** (`bun run verificar`, 207,4 s): 22 bloques · **19 PASS · 0 FAIL · 3 OMITIDO**
(`preparar-install`, `preparar-prisma` y `banco`; el banco se omite sin `--corpus`/`--molde`,
por eso los criterios (a)-(c) de la regla 8 quedan sin medir aquí — el (d) se mide por CDP,
arriba).

**Resto de Fase 6**: hashes de `%TEMP%\fotos-campana\` recalculados (los 6 intactos, los
`bytes` coinciden con cada JSON); grep de PII sobre este `.md` **sin coincidencias**;
timeout de pantalla del A56 restaurado de 1 800 000 a **30 000 ms** y verificado en vivo **dos
veces**: en el cierre inicial y otra a las 13:45 UTC del 2026-12-12, después de la caída de la
13:22 y de la segunda subida para la pasada de complemento (§12.6) — `settings get
system screen_off_timeout` respondió `30000`. **Queda solo el A13**, que sigue en 1 800 000 y debe
volver a 2147483647; el equipo salió de la campaña el 2026-12-12 sin acceso, así que la restauración
**pasa a ser tarea del dueño** con el comando anotado en §12.10 punto 3 (§12.9, §12.10).

**Árbol de trabajo**: además de este informe y `docs/INDICE.md`, hay cambios **ajenos a la
campaña** en `scripts/empresa/` y `scripts/gestor/` (varios archivos modificados y nuevos,
con mtime de minutos antes del cierre — trabajo en curso de otra sesión) y en `docs/CAMBIOS.md`
(fila 106, flujo foto→GLPI) y `docs/PENDIENTES.md` (+20 líneas del mismo trabajo). Por eso la
campaña **no** escribió su fila en `CAMBIOS.md` (P8). No se tocaron: el
criterio «`git status` limpio salvo este `.md` + `docs/INDICE.md`» **no se cumple por trabajo
de terceros**, no por esta campaña.

**Propuesta pendiente de confirmación del dueño** (no ejecutada): borrar las actas
auto-archivadas del A56 (`tamiz-jornada-v1` → `documentos`). **Rectificado con recuento medido el
2026-12-12 a las 13:38 UTC (§12.6): NO hay que borrar las 68.** Re-contado en vivo, el total sigue
siendo **68** — ni las 6 corridas de la pasada de complemento ni las 2 del A/B de `deskew` archivaron
acta —, pero por fecha de clave solo **3** caen dentro del rango de la campaña (2026-12-11
23:48:51, 23:50:23 y 23:51:08 UTC) y **ninguna** del 2026-12-12; **65 son de sesiones previas**
(12-08: 11 · 12-09: 52 · 12-10: 2). Borrar el store entero destruiría trabajo del dueño ajeno a esta
campaña, así que la propuesta queda acotada a esas **3 claves** (o a ninguna, si el dueño prefiere
conservarlas), y requiere que él las identifique en la app antes de autorizar. El A13 no tiene
ninguna.

---

*Medido 2026-12-11/12 (noche, UTC-5) en A56 (SM-A566E) y A13 con Tamiz dev :3100.
Evidencia cruda: `%TEMP%\corridas-a56\` (10 JSON: 6 de matriz + 2 controles + 2 con log),
`%TEMP%\corridas-a13\` (20 JSON: 6 de matriz + 8 repeticiones + 1 comprobante de control +
5 del A/B de flags), `%TEMP%\arnes-a56\` (8 pasadas +
2 puntajes), `%TEMP%\sidecars-a56\` (6 sidecars), `%TEMP%\moldes-campana\` (baseline + 2
moldes), `%TEMP%\complemento-a56\` (6 actas por fiber, 7 723-14 544 chars de texto para el agente
cada una), `%TEMP%\complemento-a13\` (1 intento, `acta: null`), `%TEMP%\deskew-ab\` (A/B de la
bandera), `scripts/resultados/campana-2026-12-11\` (18 screencaps: 6 de la pasada original + 12 del
cierre en el A56). Hashes:
`%TEMP%\fotos-campana\hashes.txt` (recalculados al cierre: los 6 archivos intactos).
Scripts de inyección y sondeo (locales, no versionados):
`%TEMP%\campana-run.cjs` (tope 9000), `campana-run-full.cjs` (60 000),
`campana-run-log.cjs` (captura `console.info/debug`), `campana-run-exp.cjs` (flags +
recarga), `probe.cjs` + `expr-imgs.js` / `expr-decode.js` / `expr-encode.js` (hashes de
píxeles y codificadores de §6-F4c).*

---

## 12. Auditoría de cierre del plan (2026-12-12)

Repaso del plan aprobado contra el estado real, hecho **después** de cerrar las fases, para
separar «medido» de «supuesto». Todo lo de abajo se verificó en el código o por CDP en esta
sesión; no hay nada heredado del informe anterior sin comprobar.

### 12.1 Cobertura por fase

| Fase | Estado | Salvedad |
|---|---|---|
| 0 · Preparación (copias del banco, flags, timeout) | ✅ | copias 1:1 en `%TEMP%\fotos-campana\` con hashes; el banco del dueño solo lectura |
| 1 · Moldes en ambos dispositivos | ✅ | 2 moldes en el A56; **8 en el A13** (incluye el comprobante v1.0.0 viejo, §6-F5) |
| 2 · Corridas | ⚠️ parcial | 12/12 importadas (6 + 6) + 16 repeticiones + **9 tomas de cámara vivas del A56** (§3-ter: la matriz de 4, 2 repeticiones de la comprobante inclinada y 3 de la variante con `autoGuardado:true`); **faltan las 4 tomas de cámara del A13**, declaradas no hechas (§12.10). Los huecos de extracción de la pasada original (12.2) se cerraron para el **A56** el 2026-12-12; los 6 del **A13** siguen con extracción vieja porque el equipo se fue (§12.6) |
| 3 · Arnés de laboratorio | ✅ | 6 pasadas nativas + 2 con `--lado 1000` + 2 puntajes + 6 sidecars; 0 fallos |
| 4 · Informe | ✅ | §1-§12 escritas; §3, §3-bis, §3-ter, §6-F6 y §8-R2 actualizados con la pasada de cámara. La columna A13 de 3-bis sigue sin acta de fiber, pero su mitad relevante se cerró sin equipo: el cruce de auto-guardado del A13 se leyó de los snapshots de panel archivados (§8-R2, §12.9) |
| 5 · Criterios de la regla 8 | ✅ | (a)-(c) sin medir aquí: `verificar` omite el banco sin `--corpus`; (d) medido por CDP |
| 6 · Cierre | ⚠️ parcial | persistencia, hashes, gates y grep PII hechos · ~~recuento de actas del A56~~ ✅ medido por CDP el 12-12 13:38: `documentos` **68**, `acta` 0, `crudas` 0, y solo **3** claves caen en la ventana de la campaña (§12.6, §11 rectificado) · **sigue pendiente**: el borrado de esas 3 (confirmación del dueño) y detener el servidor :3100. El `screen_off_timeout` del **A13** pasó a tarea del dueño: el equipo salió de la campaña sin acceso y queda en 1 800 000 ms (§12.10 punto 3; el del A56 quedó restaurado y releído a 30 000) |

### 12.2 Lo que la pasada original no capturó, y por qué

La auditoría del plan contra los JSON de `%TEMP%\corridas-a56\` y `%TEMP%\corridas-a13\`
encontró cuatro huecos de extracción, ninguno de ellos un fallo del motor. Estado al cerrar
(los cuatro cerrados **solo en el A56**, §12.5):

1. **`textoAgente` nulo en las 30 corridas.** El extractor buscaba un `<textarea>` o un
   título en mayúsculas; el texto vive en un `<pre>` dentro de la sección «Texto para el
   agente» (`apps/tamiz/src/components/documento/DiagnosticoCorrida.tsx:608-628`) y su
   primera línea es `formato=tamiz.diagnostico.v1`
   (`apps/tamiz/src/lib/documento/diagnostico/corrida.ts:517+`). **Cerrado en el A56**: 7 723 a
   14 544 chars por corrida.
2. **`documentoActual` por fiber nunca se extrajo** (lo pedía el punto 4a de la Fase 2). Sin
   él no había score de app 0-10 (`acta.score`), `scoreVisual`, `status`, `metricas`,
   `estructura`, ni `identificacionAnclas` / `geometria.arnes` en §3. **Cerrado en el A56**: las
   6 actas por `fiber-abrir-diagnostico`; de ahí salen §3-bis y el detalle de §4.
3. **Diagnóstico truncado a 9 000 chars** en 13 de las 30 corridas (y uno vacío) — tope del
   extractor viejo (O3); el driver de complemento corta en 200 000. **Cerrado en el A56**: los
   11 campos de firma del A56 pasan de «sin medición» a medidos (§4), y se descubrió que dos
   «sin medición» de recibo-1/2 **no eran truncado** sino ausencia real de `ratio`.
4. **Solo 6 screencaps** (A56 importadas). El plan pedía evidencia visual por corrida en los
   dos dispositivos. **12 más del A56** (app + diagnóstico por corrida,
   `scripts/resultados/campana-2026-12-11/`); las del A13 siguen pendientes con su pasada.

### 12.3 Lo que NO es observable sin tocar código

Cuatro medidas que el plan pedía en §4.4 **no se pueden leer desde la app**, y se deja
constancia de dónde se pierden para que nadie las dé por medidas:

| Medida del plan | Dónde se produce | Dónde se pierde |
|---|---|---|
| `techoDiag[]` (pisos y techos de la política) | `apps/tamiz/src/lib/documento/politica/gate.ts:45-76` | se descarta: `pipeline.ts:269` y `bridge/pipeline-recorte.ts:113` solo leen `politica.score` |
| `anclasVotos`, `anclas_rects`, `palabras` | `packages/scanner-core/molde/universal-engine.ts:2340`, `universal-types.ts:912` | `filasDeCampos` (`apps/tamiz/src/lib/documento/molde/evaluacion.ts:231-256`) no las copia al resumen que ve la app |
| tinta `{trazos, densidad, extension, bbox}` | `packages/scanner-core/molde/marca.ts:305-358` (`MetricasFirma`) | no viaja en `ResultadoCampoUniversal`: solo la usan tests, no es campo del resultado |
| `HitAncla.score` (penalización posicional) | interno del motor | no se expone en ningún tipo de salida |

Lo que **sí** es observable (y la pasada de complemento captura): `evaluacionMolde` completo
(score 0-100 del motor, `ok/total`, `obligatoriosFaltantes`, banderas, tiempos, `ocrLineas`,
`ocrConf`, `dimensiones`, `ratioAnclas`, `identificacionAnclas`, `geometria`), el `acta` de
app con su score 0-10 y `scoreVisual`, `textoAgente`, la consola de todos los niveles y dos
capturas de pantalla por corrida.

### 12.4 Pregunta abierta de §11: ¿`tamiz-obs` guarda dato de documento?

**Resuelta: no.** El transporte se construye en
`packages/scanner-core/dominio/logger.ts:63-101` y `datos` lleva exactamente
`{mensaje (truncado a 500), stack (truncado a 2000), tipo, archivo, digest, breadcrumbs}`.
Los breadcrumbs son un ring **en memoria** de 30 entradas con vista y
`aria-label`/`data-accion` del elemento pulsado — nunca `textContent`
(`packages/scanner-core/obs-base/breadcrumbs.ts:9-13`). Se revisaron los 30 sitios
`logger.warn`/`logger.error` de `apps/tamiz/src` (store, pipeline, bridge, evaluación de
molde, edición, catálogo): todos pasan mensaje de error, dimensiones, `motivo`, `status` o
nombre de molde; ninguno pasa valores leídos, recortes ni texto de OCR. Riesgo residual
declarado: un `Error.message` de terceros podría llevar texto del documento dentro de esos
500 caracteres, y eso no se puede descartar por lectura de código.

### 12.5 Pasada de complemento (2026-12-12)

Controlador `%TEMP%\complemento.cjs` (misma ruta que §1.4: CDP por adb inalámbrico, origen
`localhost:3100`, `Page.bringToFront` tras cada navegación, sin tocar código de la app). Cerró
los huecos 1–3 de §12.2 para el **A56**: 6/6 corridas con acta por fiber, texto para el agente
y capturas.

| Corrida | acta vía | bytes JSON | textoAgente | panel | caps | segundos |
|---|---|---|---|---|---|---|
| a56-comprobante-importada-01 | `fiber-abrir-diagnostico` | 40.7 KB | 8 332 | 11 247 | 22 | 15 |
| a56-comprobante-importada-02 | `fiber-abrir-diagnostico` | 40.6 KB | 8 097 | 10 862 | 20 | 16 |
| a56-comprobante-importada-03 | `fiber-abrir-diagnostico` | 38.7 KB | 7 723 | 10 169 | 15 | 15 |
| a56-recibo-importada-01 | `fiber-abrir-diagnostico` | 59.9 KB | 13 752 | 17 988 | 21 | 18 |
| a56-recibo-importada-02 | `fiber-abrir-diagnostico` | 62.4 KB | 14 544 | 18 943 | 23 | 17 |
| a56-recibo-importada-03 | `fiber-abrir-diagnostico` | 56.7 KB | 12 536 | 15 868 | 18 | 14 |

Sin truncado a 9 000 (el extractor novo lee el `<pre>` del panel y la fiber con tope propio de
6 000 chars por string), 12 PNG nuevos en `scripts/resultados/campana-2026-12-11/` (app +
diagnóstico por corrida). Los JSON crudos quedan en `%TEMP%\complemento-a56\` (gitignored).

**El motivo de auto-guardado con la bandera ENCENDIDA no se pudo leer en la página.** El
driver buscaba `self.webpackChunk_N_E` y las 6 corridas devolvieron
`{"error":"sin chunks de webpack"}`. Sondeo `%TEMP%\sonda-modulos.cjs` sobre la página servida
por el :3100: los globals son `TURBOPACK`, `TURBOPACK_CHUNK_LISTS`,
`TURBOPACK_CHUNK_UPDATE_LISTENERS`, `__REACT_DEVTOOLS_GLOBAL_HOOK__`,
`$RefreshInterceptModuleExecution$`, `__webpack_hash__` y `typeof webpackChunk_N_E === undefined`
— es **Turbopack**, sin registro de módulos accesible, y `next build --turbopack` (con
`NODE_OPTIONS=--max-old-space-size=5120`) había fallado por memoria en §12.2. Se sustituye por
el cálculo **fuera del dispositivo**: `%TEMP%\motivo-flagon.mjs` (bun) importa el módulo real de
la app `apps/tamiz/src/lib/documento/politica/auto-guardado.ts` y le aplica
`decidirAutoGuardado(datosDeActa(acta), true)` a la acta guardada. Cero cambios en el teléfono,
cero actas nuevas, y la decisión es la función literal que correría en producción.

| Corrida | status | score motor / app / visual | legible | **flag ON** | flag OFF | campo obligatorio que lo impide |
|---|---|---|---|---|---|---|
| comprobante-01 | DATOS_FALTANTES | 83.3 / 8.3 / 8.5 | true | `autoEnviar=false` · **OBLIGATORIO_FALTANTE** | FLAG_APAGADA | `campo_m8vgts` requiere_revision `[ancla_consensuada, forma_borrosa, forma_sin_caja, trazos_insuficientes]` |
| comprobante-02 | DATOS_FALTANTES | 91.7 / 9.2 / 8.5 | true | `autoEnviar=false` · **OBLIGATORIO_FALTANTE** | FLAG_APAGADA | `campo_m8vgts` requiere_revision (mismas 4 banderas) |
| comprobante-03 | **ENVIADA** | 100.0 / 10 / 8.5 | true | **`autoEnviar=true` · motivo `null`** | FLAG_APAGADA | ninguno (7/12 obligatorios válidos) |
| recibo-01 | DATOS_FALTANTES | 84.2 / 8.4 / 7.9 | true | `autoEnviar=false` · **OBLIGATORIO_FALTANTE** | FLAG_APAGADA | `firma_emisor` requiere_revision `[ancla_no_encontrada, fallback_no_verificado, arnes_geometria_insuficiente, ubicacion_aproximada]` |
| recibo-02 | DATOS_FALTANTES | 78.9 / 7.9 / 8.0 | true | `autoEnviar=false` · **OBLIGATORIO_FALTANTE** | FLAG_APAGADA | `firma_emisor` y `firma_receptor` requiere_revision `[ancla_solo_textual, recorte_confirmado_por_papel, forma_borrosa, ancla_colision]` |
| recibo-03 | **ENVIADA** | 100.0 / 10 / 8.4 | true | **`autoEnviar=true` · motivo `null`** | FLAG_APAGADA | ninguno (7/19 obligatorios válidos) |

Lo que aporta esta tabla, y que la pasada original no decía:

1. **R2 queda cuantificada con el código de la app**: con la bandera de producción encendida,
   **2 de 6 documentos del banco con firmas vacías se habrían guardado solos**
   (`autoEnviar=true`, motivo `null`). Son exactamente los dos falsos `ok` de §6-F1: la política
   de auto-guardado no añade ninguna comprobación propia sobre la firma — delega por completo en
   `obligatorioValido(c)`, que mira `estado` y `tinta`. Y como ambas actas ya salieron `ENVIADA`,
   tampoco las frena el archivo automático de evidencia (`procedeArchivadoAutomatico`,
   `auto-guardado.ts:113-115`, devuelve falso justo para `ENVIADA` porque el envío ya estampó su
   fila). Es decir: si el `ok` de tinta falla, no queda ninguna segunda línea de defensa.
2. **El motivo nunca es `SCORE_BAJO` ni `NO_LEGIBLE`, y no podía serlo.** Los 6 casos son
   `legible=true` y `procesadaVacia=false`, y los cuatro rechazados caen antes, en
   `OBLIGATORIO_FALTANTE`. Ninguno de los dos moldes declara `meta.politica.scoreMinimo`, así que
   la rama `SCORE_BAJO` de `decidirAutoGuardado` (`auto-guardado.ts:149-152`) está **muerta por
   construcción** en este banco: sin política declarada no hay comparación de score posible ahí, y
   Studio no expone ese campo para declararlo (M10).
   Lo que sí filtra por score es el veredicto del molde
   (`enrutamiento.ts:357`, `scoreActa < umbralAdmisible` con `UMBRAL_ADMISIBLE_SCORE = 8.5` por
   defecto, `dominio/types.ts:434`), que es lo que deja el acta en `DATOS_FALTANTES`; como
   `requiereRevision` se deriva del status (`store/index.ts:406`), en la práctica el auto-guardado
   queda reducido a **«¿el acta ya es ENVIADA y sus 7 obligatorios son válidos?»**. Consecuencia
   medida: los dos falsos `ok` puntúan 100, así que ningún filtro de score —declarado o global—
   los habría detenido. La única defensa real es el `estado` del campo.
3. **`requiereRevision` de la entrada coincide con el `status` del acta** en las 6 corridas, y
   `procesadaVacia=false` en todas: las ramas `SIN_TINTA` / `SIN_EVIDENCIA_DE_CAMPOS` /
   `NO_LEGIBLE` no se ejercitaron en las 6 importadas (los fallos de cámara se midieron aparte, §3-ter).
4. flag OFF devuelve `FLAG_APAGADA` en las 6, coherente con la traza real de consola
   `[store] sin auto-guardado` presente en los caps de todas las corridas.

**Verificación cruzada del panel con la fiber** (los datos del panel ya no son la única fuente):
`identificacionAnclas` del comprobante-03 dice `faltantes:["Firma del comprador o autorizado"]`
mientras su `campo_m8vgts` sale `ok` con tinta — **F2 confirmado desde la acta**, no solo del
texto. Recibo-02: los dos campos de firma comparten `rect=(0.127, 0.796, 0.376, 0.087)`,
`ancla_rect=(0.295, 0.862, 0.04, 0.009)` y recorte 541×167 — **R8 confirmado**. Score de app =
score del motor / 10, redondeado (84.2 → 8.4, 78.9 → 7.9): el gate de la app no aporta
información propia, solo reescala.

**Señales informativas de tinta ahora completas** (antes solo había `ratio`, y `sin medición` en
recibo-1/2 por el truncado). Con `ratio_rect`, `negro_rect`, `negro_banda`, `crop_dims` y
`recorteDelta` de la fiber, el detalle va en §4.

### 12.6 Estado del entorno (medido en vivo, no asumido)

- **A56**: volvió a ser alcanzable. Tras reiniciar el servidor adb dejó de anunciarse por mDNS
  y no respondió en 3 reintentos; horas después **volvió solo** (`192.168.1.11:38805`) y se
  reconectó sin intervención. Su `screen_off_timeout` **leyó 30 000 ms** al comprobado de Fase 6, es
  decir el restaurado inicial se mantenía (rectifica la nota que aquí mismo se había puesto como
  pendiente). Para la pasada de complemento se volvió a subir a 1 800 000 ms y **no se pudo
  restaurar**: el equipo cayó de la red antes (§12.6, último bloque), así que sigue pendiente.
  **[Superado a las 13:39 UTC, último bloque de esta sección: quedó restaurado y releído.]**
- **A13**: **no se anuncia** por mDNS en este momento; los túneles (`reverse tcp:3100`,
  `forward tcp:9224`) quedaron caídos con el reinicio del servidor adb. Su
  `screen_off_timeout` sigue **pendiente de restaurar a 2147483647** (se subió a 1 800 000 ms
  para la pasada y el equipo se fue antes de devolverlo).
- **Causa del fallo de la pasada de complemento del A13** (2 entradas, ambas ambientales):
  1. la 1.ª corrida se quedó 331 s en «ANALIZANDO» sin acta porque **el primer plano del
     teléfono era Google Photos**: la pestaña de Tamiz estaba en segundo plano y Android la
     congela (el log de la página lo dice: `Page entered Back-Forward Cache`, cero trazas del
     pipeline). Con Chrome al frente la página responde y el `fetch` al servidor da 200.
     El driver ahora hace `Page.bringToFront` tras cada navegación y elige la pestaña del
     origen `localhost:3100` en vez de la primera que aparezca.
  2. La 2.ª tentativa no llegó a producir ninguna corrida porque **el servidor de desarrollo
     caducó** (tope de 1 h de la tarea `b7hltfmzf`) y se llevó el `:3100` por delante; el `adb
     kill-server`/reinicio posterior dejó los dos equipos sin túneles.
- **Chrome del A56**: reiniciado durante el diagnóstico, con dos pestañas de la app abiertas
  (una visible). No se modificaron flags de la app en ningún dispositivo: las escrituras de
  `tamiz.flags.v1` del driver solo cambian `autoGuardado` y se revierten al terminar.
- **A56 desconectado otra vez (13:22 UTC, 2026-12-12)**: justo al ir a lanzar el A/B de `deskew`,
  `adb` pasó de `device` a `offline` y luego a lista vacía; `adb reconnect offline`, `adb mdns
  services` (vacío) y un `adb connect 192.168.1.11:38805` directo fallaron. El servidor dev seguía
  en 200 y la pestaña de la app existía un segundo antes (se veía en `/json/list`), así que la caída
  es del enlace inalámbrico, no de la app ni del servidor. Consecuencia: **el `screen_off_timeout`
  del A56 queda sin restaurar a 30 000 ms** — el valor en vigor es el que se subió para la pasada de
  complemento, y no se puede leer ni escribir hasta que el equipo vuelva a la red. **[Se volvió a la
  red a las 13:34 y se restauró a las 13:39, dos bloques más abajo; solo el A13 quedó pendiente.]**
- **Servidor dev de Tamiz (:3100)**: vuelto a levantar (`Ready in 5.1 s`, `GET / → 200`); se
  detiene al cerrar la sesión.
- **A56 de vuelta 13:34 UTC y entorno cerrado sobre él (13:39 UTC)**: el monitor `bd7ke9j3u` lo
  recuperó por mDNS solo. Túneles rehechos (`reverse tcp:3100`, `forward tcp:9223`), Chrome al frente,
  tres pestañas del origen. Se ejecutó el A/B de `deskew` (§12.8) y se cerró el estado pendiente:
  `screen_off_timeout` **restaurado a 30 000 ms y releído en vivo** (ya no queda pendiente), las
  flags de la app quedaron en `{"autoGuardado":false}` (el script revierte `deskew` solo), se borró el
  búfer `window.__b64` (1 211 124 chars) que el experimento dejó en la página, y se re-contó la
  persistencia por CDP en readonly.
- **Recuento de persistencia del A56 (13:38 UTC, medido, no estimado)**:
  `tamiz-jornada-v1` v3 → `documentos` **68**, `acta` 0, `crudas` 0, `estado` 1 (`jornada`);
  `tamiz-moldes-v1` v1 → `moldes` 2; `tamiz-obs` v1 → `eventos` 20; `keyval-store` v1 → `keyval` 1
  (`./spa.traineddata`). **Las 6 corridas de la pasada de complemento y las 2 del A/B no sumaron
  ninguna acta**: el total sigue en 68, coherente con `autoGuardado:false` y con que ninguna quedó
  `ENVIADA` en esas pasadas. Por marca de tiempo de la clave (`h-<epoch>-<n>`, UTC): 2026-12-08 → 11,
  12-09 → 52, 12-10 → 2, 12-11 → **3** (23:48:51, 23:50:23 y 23:51:08) y 12-12 → **0**. Es decir
  **65 de las 68 son anteriores a esta campaña** (§11 rectificado). **Re-contado a las 13:46 UTC,
  ocho minutos después del A/B: los mismos 68 y las mismas claves**, con el último `h-<epoch>` en
  `2026-12-11T23:51 UTC` — la única tienda que crece con cada pasada es `tamiz-obs/eventos`.
- **A13**: sigue sin anunciarse por adb ni por mDNS; su `screen_off_timeout` continúa pendiente de
  volver a 2147483647.

### 12.8 Avance de P6: dónde entra el remuestreo dependiente del dispositivo

Hecho por lectura de código (sin instrumentar), usando §6-F4c como filtro de lo que ya está
descartado:

1. `processImage` intenta tres rutas en orden: `processImagePrecise` (worker OpenCV,
   `packages/scanner-core/core/image-processor.ts:790`), `processImageViaFallbackWorker`
   (`workers/fallback-canvas.ts`) y la ruta local (`core/image-processor.ts:997`). Con
   `opts.deskew === true` —el default de `apps/tamiz/src/lib/documento/flags.ts` y el estado
   de la campaña, que solo sobrescribió `autoGuardado`— **la ruta del worker de fallback queda
   descartada** (`core/image-processor.ts:995`).
2. La ruta local es determinista salvo en un punto: `imgACanvas` copia 1:1 (medido idéntico
   entre equipos en §6-F4c) y `warpPerspectiva` es bilineal **en JS puro** sobre
   `getImageData` (`molde/homografia.ts:143-170`) — la misma aritmética que dio el mismo hash
   en los dos equipos. El filtro `bw` también es JS puro (`aplicarFiltroBw`).
3. La ruta OpenCV hace el warp con homografía INTER_CUBIC dentro del worker y devuelve un
   bitmap que pasa a canvas 1:1 cuando `rotation === 0`.
4. **El único paso común a las dos rutas que usa el rasterizador 2D del navegador con escala
   o rotación es el bloque de deskew**: `anguloDeskew` arma una miniatura de 200 px con
   `drawImage` escalado (`molde/homografia.ts:196`) y, si el ángulo no es 0,
   `corregirDeskew` rota el canvas con `ctx.rotate` + `drawImage`
   (`molde/homografia.ts:262-279`), que remuestrea aunque el tamaño sea 1:1.
5. Los demás `drawImage` con escala del motor (página de OCR `molde/ocr-pagina.ts:72`,
   reescalado de recortes `molde/universal-engine.ts:1631`, `canvasDesdeDataUrl` con
   `maxLado` en `core/canvas-imagen.ts:58`) operan **sobre la foto ya divergente**: no
   explican que la foto procesada misma difiera (§6-F4c la midió).
6. La ruta usada **no es observable desde la app**: `ProcessResult.precision` no se propaga
   al acta (el único uso de `precision` en `apps/tamiz/src` es `useSesionCamara.ts:363`, y es
   otra `precision`, la del frame-loop). Y el campo que **parece** decirlo no lo dice:
   `motor` vale `"canvas"` en las 6 actas del A56 porque `pipeline.ts:282` lo escribe como
   literal y `real-core-bridge.ts:607` lo repite como default (M12) — no es telemetría de la ruta.
7. Dato nuevo de la pasada de complemento, útil como cota: en las 6 actas el quad publicado está en
   la rejilla de `1/1200` y `geometria.origenQuad` es `"detector"` en las 6 (M13). La entrada
   geométrica del warp, por tanto, no puede diferir entre equipos en más de ≈1.5 px por vértice, así
   que la divergencia de §6-F4c (dimensiones y píxeles de la foto entera) tiene que nacer del
   remuestreo, no del encuadre.

Experimento decisivo sin tocar código: **A/B de la bandera `deskew`** sobre la misma imagen y
el mismo dispositivo, comparando el hash de píxeles de la foto procesada. Si con
`deskew:false` la foto procesada cambia, el bloque de deskew estaba rotando (ángulo ≠ 0) y
es el candidato principal; si no cambia, el ángulo era 0 y hay que mirar la ruta OpenCV.
Script listo en `%TEMP%\deskew-ab.cjs` (reutiliza el mismo `expr-decode.js` de §6-F4c).

**A/B EJECUTADO 2026-12-12 13:36 UTC en el A56** (recibo-1 importada, 908 341 B, misma sesión, dos
navegaciones, 13 s cada una; `%TEMP%\deskew-ab\deskew-ab-recibo-importada-recibo-a-impreso-firmas-
vacias-01.json`):

| Variante | flags escritos | bitmap decodificado | miniatura 200 px | foto procesada | acta |
|---|---|---|---|---|---|
| `deskew` default (on) | `{"autoGuardado":false}` | `bbb5d18ba726ee4a` 1506×2008 | `0c398b0e85ff7ea3` 188×251 | `b855933fb3ad87dd` **1427×1771** | 84.2 · 16/19 · DATOS_FALTANTES · 17 líneas · conf 0.78 |
| `deskew:false` | `{"autoGuardado":false,"deskew":false}` | `bbb5d18ba726ee4a` | `0c398b0e85ff7ea3` | `b855933fb3ad87dd` **1427×1771** | idéntica, dígito a dígito |

**Resultado: los tres hashes son iguales.** Lectura honesta, con su límite:

1. La miniatura de 200 px **sí se construye** (188×251, mismo hash con la bandera apagada), así que el
   `drawImage` escalado del bloque de deskew ocurre; lo que **no ocurre** es que cambie la salida. Eso
   es consistente con `ángulo == 0` en esta foto (la hoja llega derecha y `corregirDeskew` no rota), y
   con que la miniatura solo alimenta la estimación del ángulo, nunca los píxeles del acta. **No hay
   cómo confirmarlo leyendo el acta**: el campo `rotation` viene fijo en `0` desde
   `bridge/real-core-bridge.ts:609` y el pipeline invoca el procesado con rotación `0` explícita
   (`pipeline.ts:147`, `:153`, `:161`) — M12.
2. **El bloque de deskew queda excluido como origen de la divergencia A56↔A13** para esta imagen. No
   para todas: un papel realmente inclinado sí se tomó en cámara (C9, bandera encendida), pero no se
   le corrió el A/B de `deskew`.
3. El A/B **no** puede decir qué ruta sirvió cada corrida, porque el orden es `processImagePrecise` →
   (solo si `!precisa && !deskew`) worker de fallback → local (`core/image-processor.ts:989-1000`), y
   con `deskew:false` el worker de fallback quedó elegible sin que cambiara un píxel. La lectura
   parcimoniosa es que la ruta OpenCV del worker sirvió ambas; el experimento no lo prueba (punto 6 de
   arriba: la ruta no es observable).
4. **Descarte nuevo por lectura de código**: en la ruta importada el app **no** pasa `maxLongSide`
   (`pipeline.ts:153-155` solo pasa `{deskew}`), así que los `createImageBitmap(..., {resizeWidth,
   resizeHeight, resizeQuality:'high'})` de `processImagePrecise` (`image-processor.ts:819-827` y
   `:840-847`) — que son reescalados de la plataforma y habrían sido candidatos óbvios — **no se
   ejecutan**: la guarda exige `cap !== undefined`. Queda `client.enhance(..., {maxLongSide: 4032})`
   (`:880-881`), inofensivo con 1 427×1 771 px.
5. **Lo que queda como candidato**: el remuestreo dentro del worker de detección — homografía
   INTER_CUBIC en WASM y `enhance` —, que puede diferir entre equipos si difiere el build de OpenCV
   (SIMD/threads) o si un equipo no logra levantar el worker y cae a otra ruta. Para cerrarlo hace
   falta el A13 delante (comparar `procesada` con `deskew:false`, que en ese escenario sí habilita el
   worker de canvas) o instrumentar la ruta, que la campaña prohíbe. P6 sigue abierto con esta
   acotación.

### 12.9 Lo que queda bloqueado para el agente

1. **P1**: **hecha para el A56** — 9 tomas de cámara sobre papel físico y sus corridas (§3-ter, 2026-12-12 15:09–15:45 UTC). Las 4 del A13 quedaron **no hechas** (§12.10).
2. **Borrado de las actas del A56** (§11) — requiere confirmación explícita y **está acotado**: el
   recuento por CDP del 2026-12-12 (13:38 UTC) da **68** en `documentos`, de las cuales solo **3**
   tienen marca de tiempo dentro de la campaña y **ninguna** es del 12-12. La propuesta no es borrar
   las 68: son 3 claves (o ninguna) porque 65 son trabajo de sesiones previas del dueño.
3. **Recuperar el A13** — **cerrado como no alcanzable el 2026-12-12 13:57 UTC por decisión del dueño**
   (§12.10); el equipo quedó fuera de adb y de mDNS desde 13:22 UTC y salió de la campaña. El A56 volvió
   solo y ya quedó cerrado: timeout restaurado a 30 000 ms releído, flags revertidas, búfer de la
   página limpiado, §12.6). Del A13 quedan no hechos: devolver su `screen_off_timeout` a 2147483647
   (tarea del dueño), su pasada de complemento con acta de fiber y la pierna A13 del A/B de `deskew`
   (§12.8, punto 5).
   **Lo que ya NO depende del A13**: la mitad de auto-guardado del cruce inter-equipos se cerró fuera
   del dispositivo leyendo los **19** snapshots de panel archivados en `%TEMP%\corridas-a13\` — todas
   las actas publicadas están en `DATOS_FALTANTES` con obligatorios sin verificar, luego **0 de 6** se
   auto-enviarían (§5-bis, §8-R2). Lo que sí exige el teléfono es ejecutar la función pura sobre el
   acta del A13: el único intento de fiber quedó con `acta: null`
   (`%TEMP%\complemento-a13\a13-recibo-importada-01.json`, 1 298 B) y las corridas originales no
   guardaron acta, solo panel truncado a 9 000 chars y sidecar del arnés.
4. **Variante con `autoGuardado: true`**: las importadas corrieron con la bandera apagada, así que el
   motivo registrado en el dispositivo es siempre `FLAG_APAGADA`
   (`apps/tamiz/src/lib/documento/politica/auto-guardado.ts:131`). **El motivo real ya no es
   pendiente: se calculó sin tocar el teléfono** aplicando la función de la app a las actas
   guardadas — 4× `OBLIGATORIO_FALTANTE` y 2× `autoEnviar=true` (§12.5). La **variante en vivo se
   corrió en cámara el 2026-12-12 por decisión del dueño**: 3 tomas con la bandera encendida
   (C7 normal, C8 lejana y C9 inclinada, §3-ter); las tres quedaron `DATOS_FALTANTES` y **no se
   archivó nada** (68 filas), así que no sumaron actas al borrado del punto 2. El caso extremo
   `autoEnviar=true` sigue siendo el calculado sobre las dos actas importadas; en cámara no se
   observó porque la toma 0/12 que lo dispararía quedó sin repetir con la bandera encendida.
5. **A/B de la bandera `deskew`** (§12.8): **corrido en el A56 el 2026-12-12 a las 13:36 UTC** — los
   tres hashes (decodificado, miniatura, procesado) salieron idénticos con la bandera on y off, así
   que el bloque de deskew queda excluido como origen de la divergencia para esa imagen. Lo que sigue
   bloqueado por el punto 3 es la pierna A13 del mismo experimento, que es la que decide entre «ruta
   OpenCV distinta» y «build de WASM distinto» como explicación restante.

### 12.10 Cierre de la campaña sin el A13 (decisión del dueño, 2026-12-12 13:57 UTC)

El dueño retira el A13 y manda seguir con lo medido. Desde este punto los tres huecos que dependían
del equipo **dejan de estar «bloqueados» y quedan declarados no hechos**; no se reabren sin volver a
tener el teléfono delante, y nada de lo publicado depende de ellos:

1. **Pierna A13 del A/B de `deskew`** (§12.8 punto 5): no corrida. La exclusión del bloque de deskew
   vale **para el A56 y esa imagen**; la disyuntiva restante —ruta OpenCV distinta frente a build de
   WASM distinto— queda abierta y acotada por M12 (el acta no revela la ruta) y M13 (el quad no puede
   diferir más de ~1,5 px), es decir por descarte, no por medición positiva en el A13.
2. **Acta de fiber del A13**: no obtenida (`%TEMP%\complemento-a13\a13-recibo-importada-01.json`
   quedó con `acta: null`). La mitad A13 del cruce de auto-guardado se sostuvo como se explica en
   §5-bis — estado publicado por la app, no función pura sobre el acta.
3. **Estado del dispositivo entregado modificado**: se dejó `screen_off_timeout` del A13 en
   **1 800 000 ms** cuando su valor original era **2147483647**. El equipo ya no está accesible, así
   que **el agente no puede restaurarlo**; es la única consecuencia de la campaña que sobrevive fuera
   del repo y el dueño debe hacerla cuando vuelva a tenerlo:
   `adb shell settings put system screen_off_timeout 2147483647` (o desde Ajustes → Pantalla →
   Tiempo de espera de la pantalla). El A56 sí quedó restaurado y releído en 30 000 ms (§12.6).

Lo que **sí** quedó medido del A13 y no se pierde: 6 corridas importadas + 13 repeticiones y pasadas
de control, 20 JSON con panel, sidecar del arnés, reloj de pared y tripletas de tiempos
(`%TEMP%\corridas-a13\`), sobre los que se cerraron §5-bis, §6-F4, §6-F4b, §8-R2 y la rectificación de
§9-O6 y §8-R7 de esta misma tarde. Con el A13 fuera, **la campaña está cerrada en lo alcanzable**: lo
que sigue abierto son las 3 actas del A56 por confirmar (§11) y el caso extremo
`autoEnviar=true` sobre las importadas (§12.9 punto 4); las tomas de cámara del A56 (9 en total,
P1) y la variante en vivo con `autoGuardado: true` (C7, C8 y C9) **ya están hechas y medidas**.

**Relectura de estado al cerrar (13:59 UTC, por CDP y adb sobre el A56)**: `tamiz.flags.v1` =
`{"autoGuardado":false}`, `window.__b64` en 0 chars, `screen_off_timeout` = `30000`, origen
`http://localhost:3100` con 8 claves de `localStorage` y ninguna de corridas. El servidor :3100 sigue
levantado y responde 200 **a propósito**: las tres tareas que quedan son en vivo y dependen del túnel
`adb reverse`. Gates releídos después de estas ediciones: tablas del informe 24/24 coherentes,
`verificar-estado-notas` OK (96 notas), `verificar-numeracion-cambios` OK (máximo #106, sin
colisiones) y grep de PII sobre este `.md` sin coincidencias.
