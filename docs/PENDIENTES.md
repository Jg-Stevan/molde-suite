# Pendientes — molde-suite

Corte: 2026-12-10. Lo que ya está cerrado no vuelve aquí: el molde del comprobante de
entrega (v1.7.6), con la caja de firma salida de varias coordenadas OCR y el recorte
exhibido con su rótulo, está en `origin/main` (`01dedf2`) con el Quality Gate verde y
los gates locales 561 (scanner-core) + 346 (tamiz) + 217 (studio) en 0 fail.

Este archivo es backlog para continuar después. Nada de lo que sigue bloquea lo que ya
está subido. Cada línea dice qué se mide y dónde, para que quien continúe no tenga que
redescubrirlo.

## Nombres canónicos

El vocabulario es contrato: las fichas de `lessons/`, el molde y el motor se llaman así,
y renombrar rompe la trazabilidad de las mediciones.

| Qué hace | Cómo se llama | Dónde vive |
|---|---|---|
| La caja de un campo sale de varias coordenadas OCR que votan | **anclas múltiples con voto** (FASE 3 del plan, v3.3.0) | contrato `anclas[]` en `packages/scanner-core/molde/universal-types.ts`; resuelve `resolverPorVoto` en `universal-engine.ts` |
| La aplicación de eso a tinta y manuscrito | **anclas fijas de palabras** (r19) | `lessons/comprobante_entrega/2026-12-10-r19-anclas-fijas-tinta.md`; el consenso se publica en `anclasVotos` |
| El recorte de exhibición sale con el rótulo impreso | **recorte con rótulo** (r20) | `rectExhibicionConRotulo` + `ROTULO_EXHIBICION_HUECO = 0.05` en `universal-engine.ts` |
| El papel confirma o mueve la caja declarada | **ancla local** con tres estados (r18) | `ancla-local.ts` + `ancla-local-firma.test.ts` |
| La raya impresa guía la `y` sin recortar el texto | **guía del renglón** (r16) | `guia-renglon.ts` + `guia-renglon.test.ts` |
| La tinta sin ancla nunca cierra `ok` | garantía anti-falso-`ok` de r18 | `veredicto-campo.ts`, `BANDERAS_NO_LECTURA` |
| El rescate de ancla por unicidad textual, solo tinta | `rescatarAnclaPorTexto` (r19) | `universal-engine.ts`; bandera `ancla_solo_textual` |

## 1. Mejorar los moldes de cada documento

Dos moldes en la biblioteca: comprobante de entrega (v1.7.6, 12 campos, receta
`scripts/recetas/comprobante-entrega.spec.json`) y recibo de pago (3.10.0-dos-firmas,
12 campos, receta `scripts/recetas/recibo-pago.spec.json`).

Comprobante de entrega:

- ~~`fecha_entrega` sin `limpiar_valor`.~~ **Medido el 2026-12-11 y cerrado sin tocar la
  receta:** el arnés sobre las 3 fotos reales del comprobante (molde v1.7.7 generado de la
  receta) no encontró cola sucia donde resolvió la zona — hoja 02 `Nouembre 26` (`ok`,
  conf 0,71) y hoja 03 `Novembre 26` (`ok`, conf 0,61); la hoja 01 quedó `no_encontrado`
  por `ancla_no_encontrada`. 0 falsos `ok`. Además, `sin_contrato` solo lo emite Studio
  (`apps/molde-studio/src/lib/molde/gate-lectura.ts`) y solo si el campo no tiene ni
  `patron` ni `limpiar_valor`: `fecha_entrega` declara `patron`, así que ese aviso nunca
  aplicó. La ficha r12 («pendiente el `patron` de fecha sin día») también queda cerrada:
  la receta ya lo trae.
- r14 y r15 midieron que el reticula y la vía de palabras detectan columnas que
  **nada consume ni declara** (la forma real de las divisiones del papel es inalcanzable
  con `detectarTabla` tal como está). O se declara un contrato que las use, o se retira la
  detección para que el molde no prometa geometría que no cumple.

Recibo de pago:

- ~~Porte de r12–r20 al recibo.~~ **Cerrado el 2026-12-11 (#103) como porte de motor +
  contrato de receta:** el piso binario r23, `ancla.rect`, `anclaLocal`, los votos de
  anclas y el recorte con rótulo son comportamiento del motor y aplican al recibo sin
  claves nuevas; la receta v2.4.0 declara `min_trazos: 2` en sus dos firmas y deja
  documentado que `herencia.firma.umbral` 0,02 ya no decide (no se copió el 0,012 del
  comprobante: otro papel).
- **Medición física del recibo: BLOQUEADA con evidencia (2026-12-11).** El corpus
  `01-RECIBO-DE-PAGO` no existe en disco (el README del banco se retiró el 2026-11-30:
  esa ruta es local y regenerable) y el A56 no responde (`adb` no está en PATH). No se
  transcriben cifras de rondas anteriores. Desbloqueo: reencuadrar el lote en `_banco/`
  y correr `scripts/verificar-impresos.ts` con el molde publicado (0 falsos `ok`).
- Fichas cerradas el 2026-12-11 con esa decisión:
  `lessons/recibo_pago/2026-12-09-patron-suelo-corta-leader.md` y
  `lessons/recibo_pago/2026-12-09-dos-firmas-en-una-sola-raya.md`. Esta última deja un
  único pendiente bloqueado: reencuadrar la hoja sin firmas del dueño (`SIN-FIRMAS-01`
  no trae el pie legible) antes de re-medir las dos cajas.

## 2. Qué podemos unir de cada molde

La doctrina del repo es sustituir verdades duplicadas por una sola (frontera medida
2026-11-30, registrada en `AGENTS.md`). Candidatos reales, no opiniones:

- `scripts/nuevo-molde.ts` reimplementa `bandaAdyacente` porque la del motor es privada.
  El propio archivo lo declara: «si el motor cambia su geometría, esto cambia con él».
  Unir = exportar la primitiva del motor o generar el andaje desde él, en vez de paralela.
- Las dos recetas comparten estructura: anclas, campos de tinta, `guiaRenglones`, contrato
  `patron`/`limpiar_valor`. Una receta base con overrides por documento evitaría mantener
  dos specs de 12 campos que divergen en silencio.
- `rectExhibicionConRotulo` es genérico (cualquier campo de tinta con rótulo propio) pero
  nació del comprobante. Portarlo al recibo es portar, no reimplementar.

No reabrir, porque fundirlos cambia la geometría que entra al OCR y por tanto los
veredictos (frontera medida 2026-11-30): los gemelos de warp, los cuatro IoU con cuatro
contratos distintos, `MESES` vs el array local de abreviaturas, y los tres números de
resolución (1600 OCR, 2048 layout, 1000 lienzo del editor).

## 3. Simplificar la creación de moldes para futuros documentos

La ruta de hoy es manual de principio a fin: foto de referencia → `scripts/nuevo-molde.ts`
(andaje) → Studio (`useArrastreZonas`, `useReferenciaImagen`, dibujo de zonas) →
`scripts/recetas/sanear-molde.ts` → `scripts/validar-molde.ts --trampas`.

Lo que ya existe para acortar esa ruta y no se está usando al final:

- El motor trae las primitivas que proponen geometría solas: `buscarRubrica`, `anclaLocal`,
  `reticulaDesdeImagen`, `detectarTabla`, `guia-renglon`. Un generador que propusiera las
  anclas desde la imagen de referencia y Studio solo las confirmaría convierte «dibujar la
  zona» en «revisar la propuesta».
- `scripts/recetas/entrada-referencia.ts` y `scripts/recetas/generar-sidecar-campo.ts` ya
  producen el sidecar OCR de la hoja de referencia; falta cerrar el ciclo imagen → spec sin
  dibujo manual.
- Condición de no perder calidad: el andaje tiene que reportar qué propuso y qué dejó sin
  proponer. «Simplificar» no puede significar «adivinar en silencio» — un molde generado
  sin contrato se cae en `sin_contrato` o, peor, publica un valor con cola sucia.

## 4. Verificación autónoma por agentes, sin supervisión humana

Lo que ya corre: `scripts/verificar-molde.ts` recorre Studio end-to-end por CDP y guarda el
Reporte JSON de una corrida (FASE 0b del plan de extracción relacional). Es reproducible,
pero hay que levantarlo a mano y leerlo a mano.

De las cuatro piezas, la 1 y la 4 quedaron cerradas el 2026-12-11 (#104) por
`scripts/verificar-autonomo.ts`; la 2 sigue abierta y la 3 sigue vigente — el comando único ya
la publica, pero solo puede medirla cuando le pasan el banco.

1. ~~**Un solo comando** que ejecute banco + gates + veredictos y reporte el criterio de
   terminado. Hoy está repartido: `bun run falsos-ok`, `scripts/medir-falsos-ok-lab.ts`,
   `scripts/verificar-impresos.ts`, `scripts/entrega/medicion-reticula.ts` y `bun test` en
   los tres workspaces.~~ **Hecho el 2026-12-11 (#104):** `bun scripts/verificar-autonomo.ts`
   corre en secuencia los comandos de `.github/workflows/quality.yml` (las tres guardas, el
   typecheck de `scripts/` y de los tres paquetes, y test/typecheck/lint de las dos apps, más
   los tests raíz), compuestos tal cual — un test comprueba que cada comando sigue apareciendo
   literal en el workflow. Añade el bloque opcional del banco (`--corpus` + `--molde`, que
   invoca `scripts/verificar-impresos.ts` y lee sus totales) y `bun run falsos-ok` solo si el
   script existe en `package.json`. Sin precondición, ambos quedan `OMITIDO` y no fallan.
   PASS/FAIL sale del código de salida; los números se leen de la salida o del JSON, nunca se
   recalculan.
2. **El arnés del A56 sin intervención.** `scripts/entrega/molde-unico-a56.mjs` y
   `scripts/entrega/captura-a56-cdp.mjs` necesitan que alguien descubra el puerto de
   depuración (`adb mdns services` cambia al reconectar: medido 35321 → 45417) y siembre la
   versión correcta. Que el arnés lo descubra y verifique la versión sembrada contra la del
   repo. *(Sigue abierta: es la única pieza que exige el dispositivo.)*
3. **Criterio de terminado medible, no opinión** (regla 8 del criterio): 0 falsos `ok`;
   0 revisiones sobre documentos completos y legibles del banco; los números del banco se
   reproducen, no se transcriban; 0 bytes de documento persistidos al cerrar. *(Vigente: el
   comando único imprime los cuatro puntos como líneas `CRITERIO` con estado medido u omitido;
   (a) y (c) se miden solo con banco, (b) no se puede afirmar sin banco etiquetado y (d) exige
   la app, así que las dos siguen pidiendo la pieza 2.)*
4. ~~**Una sola forma de salida para el agente.** Tamiz ya formatea `textoParaAgente`
   (`formato=tamiz.diagnostico.v1`) y Studio persiste el Reporte JSON de la corrida.
   Unificarlos evita que un agente tenga que leer dos formatos para el mismo veredicto.~~
   **Hecho el 2026-12-11 (#104) para el agente que verifica el repo:** la salida del comando
   único es una línea por bloque, `BLOQUE · COMANDO · RESULTADO · falsos ok · revisados`
   (`RESULTADO` ∈ PASS/FAIL/OMITIDO), más los cuatro `CRITERIO`. No unifica los formatos de
   Tamiz (`tamiz.diagnostico.v1`) ni el Reporte de Studio: esa parte sigue siendo de la app y
   depende de la pieza 2.

## 5. GLPI y empresa — versionado el 2026-12-11

El flujo `scripts/gestor/*` y `scripts/empresa/*` (hasta ahora WIP sin commitear en
`flujo-envio-glpi`) se versionó en la rama `feat/gestor-glpi-envio-2026-12-11`, con lo
que las filas #85–#93 de `docs/CAMBIOS.md` dejan de citar archivos inexistentes.
Huecos de test documentados y **no bloqueantes**: orquestador `envio.ts` (modo
seco/shim/GLPI real), parseo del arnés (`hojasDelArnes`, `hojasDeCarpeta`) y
`attachDocument` V1 (recomendado cubrir el shim: camino del bug de adjuntos duplicados).
Este archivo ya no lo delega.

**Actualización 2026-12-11 (fila #106 de `docs/CAMBIOS.md`, rama
`feat/tamiz-ingesta-glpi-2026-12-11`):**

- ~~`attachDocument` V1 / ciclo de vida del adjunto~~ **CERRADO en el shim:** el
  sub-endpoint `Ticket/<id>/Document_Item` publica `filename`/`name` por JOIN con
  `glpi_documento_adjunto` y `glpi-shim.test.ts` lo fija; sobre él `envio.ts` hace el
  dedupe de adjunto por filename antes de cerrar un ticket (medido: repetir la
  simulación deja 1 adjunto por ticket).
- Orquestador `envio.ts`: **parcialmente cubierto** — los helpers puros
  (`esValida`, `nombreTicket`, `extraerCampos`, `inferirTipo`, `hojasSimuladas`) y el
  cierre simulado completo están medidos en base aislada (`--simular`, 10 tickets
  cerrados con adjunto, repetición no-op, auto-sanación D2). Sigue **sin test** el
  recorrido real del arnés (subprocess Tesseract) y la rama de GLPI real.
- Parseo del arnés (`hojasDelArnes`, `hojasDeCarpeta`): **sigue abierto** (el arnés es
  WIP de otra mano; no se toca).
- NUEVO en esta rama, sin cubrir todavía: `pedidos.ts` (cubre su helper puro
  `pedidosDelDiccionario`; el modo escritura real no), `visor.ts` (solo lectura,
  verificado a mano contra la base demo) y la rama HL de `listSubItems` (devuelve `[]`
  por diseño: el endpoint no está medido y el adjunto degrada a aviso en real).

**Actualización 2026-12-12 (filas #107–#113 de `docs/CAMBIOS.md`, rama
`feat/plan-autonomia-2026-12-12`):** el plan de autonomía (triangulación de destino +
proxy GLPI fuera de Tamiz) está APLICADO y el gate completo en verde (`bun run verificar`:
22 bloques · 19 PASS · 0 FAIL · 3 OMITIDO — los OMITIDO son banco sin corpus y preparación).
Medido: scanner-core **628/0** · scripts **208/0** · tamiz **365/0 + 1 skip** (la prueba real
GLPI se salta sin `GLPI_URL`, por diseño) · studio **217/0** · typecheck/lint en 0 ·
guardas privacidad (0 infracciones) y notas (99 con clase). La numeración del parche se
desplazó #106–#112 → #107–#113 por la colisión con la fila #106 de esta misma rama.
Lo que queda para la demo física son **insumos del dueño** (ninguno lo puede cerrar un agente):

1. GLPI real alcanzable + `GLPI_URL` y token en el entorno del proxy `services/gestor-glpi`
   (`GLPI_ACCESS_TOKEN` para HL; `GLPI_USER_TOKEN` para V1, que es la vía del adjunto).
2. **Tickets semilla** en GLPI con los números de operación/recibo de los documentos de
   prueba — sin ellos la triangulación devuelve `destino_no_encontrado` (retención correcta).
3. **Fotos firmadas** (un recibo con firmas vacías se retiene por diseño: `firma_ausente`
   bloquea el envío — regla 7).
4. **Moldes medidos en Molde Studio** sobre esas fotos con las claves de destino
   (`esIdentificadorDestino` + `normalizador` en `numero_recibo`, `pagador_dni`,
   `numero_operacion`, `documento_comprador` — los IDs ya existen; contract 3.7.0).
5. Sin llave primaria declarada no hay envío por construcción (score máx 0.25 < umbral
   0.75): es seguro, no es un bug (D5/C7 del veredicto del plan).

**Actualización 2026-12-12 (e2e del plan de autonomía, `scripts/gestor/e2e-destino.ts`):**
el orquestador nuevo (--modo real contra el GLPI 12 de XAMPP vía HL Bearer; --modo shim
sobre `glpi-shim.ts`) quedó medido en esta máquina: **real 14/14 PASS**, **shim 12 PASS /
1 FAIL**. El FAIL es un hallazgo, no del script: **el proxy `services/gestor-glpi` en modo
V1 nunca abre sesión** — su `crearCliente` no llama `initSession` y el shim (igual que el
apirest real) exige sesión para todo: `/buscar` y `/enviar` responden 502 con
`ERROR_SESSION_TOKEN_MISSING` (medido con cliente sin sesión contra shim en `%TEMP%`).
Esta ronda era «solo verificar» (el plan prohíbe tocar el proxy), así que la cadena shim
se verificó EN PROCESO con los mismos `handlers.ts` que el proxy monta: buscar→score
0,75→`enviado`→`updateTicket`→adjunto +1/+1 (`listSubItems` + SQL acotado al ticket)→
dedupe del llamador→negativos. **Arreglo pendiente (fuera de alcance de esta ronda):**
`index.ts` debe abrir la sesión V1 al arrancar (o perezosamente en el primer `/buscar`).

Tres hallazgos más, todos medidos y documentados en el propio script:

1. **El password grant de GLPI 12 exige `scope=api` explícito:** sin ese parámetro el
   JWT sale con `scopes: []` y TODA la HL responde 403 `ERROR_RIGHT_MISSING` aunque el
   client OAuth declare `["api","user","email"]`. El token viejo de `%TEMP%`
   (`glpi-token.txt`) nació con ese defecto.
2. **La brecha crudo↔normalizado existe en la base demo:** los tickets reusados de
   `scripts/resultados/glpi-demo/empresa.db` traen solo la forma cruda (`REC-2024-…`);
   el e2e añade la forma normalizada al `content` de cada reusado (idempotente, solo en
   la copia de `%TEMP%` — la base fuente no se toca).
3. **`GEN-REC-F-01` sale `DATOS_FALTANTES` en el arnés, no `ENVIADA`:** el fixture
   `recibo_pago.molde.json` exige `firma_emisor`/`firma_pagador` y la hoja sintética no
   cruza el umbral de tinta. No afecta la cadena de destino (los identificadores salen
   `ok` con conf ≥0,9), pero la rama «F = ENVIADA» del documento del dueño no se
   reproduce con ese fixture — o el banco GEN necesita rúbricas pintadas, o el veredicto
   esperado de las hojas F se midió con otro molde.

Gates de la ronda: `bunx tsc -p scripts/tsconfig.json --noEmit` 0 · `bun test
scripts/gestor` 49/0 · `bun run verificar` (números en la fila #114 de `docs/CAMBIOS.md`).
XAMPP (MySQL + Apache) se apagó al cerrar la ronda por la regla por defecto del plan;
para re-medir: arrancar `mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini` y
`httpd.exe -DFOREGROUND`, y correr `bun scripts/gestor/e2e-destino.ts --modo real`.

## 6. Cabos sueltos medidos el 2026-12-10

- ~~**Fichas desactualizadas sobre el A56.**~~ **Corregido el 2026-12-10 (r21):** r17–r20 llevan
  una nota fechada con lo medido — el teléfono está en **v1.7.6** (`tamiz-moldes-v1`), no en
  v1.7.3. La corrección está en el árbol de trabajo; **exige commit autorizado**.
- **Documento del dueño con v1.7.7.** El umbral de tinta bajó a 0,012 y la causa medida del
  rechazo (banda) desaparece, pero el acta del teléfono no se persistió (regla 6): hay que
  re-medir ESA foto en el A56 con v1.7.7 y anotar qué campos quedan en revisión (si la fecha
  es manuscrita seguirá en revisión por diseño, v1.7.0 retiró `htr`).
- **Receta de autoría del comprobante desactualizada.** `scripts/recetas/comprobante-entrega.spec.json`
  conserva estructura anterior a Studio (campo único `firma_comprador` con `umbral 0,01`; notas
  previas a v1.7.0). Esta ronda solo cambió `herencia.firma.umbral` y la versión; reconciliarla
  o declararla congelada.
- ~~**Regla 6.** Cuatro recortes de rondas anteriores con píxeles del papel real.~~
  **Borrados el 2026-12-10 (r21):** `banda-articulo.png`, `cen-art.png`, `cen-op.png`,
  `informe-tabla-palabras.png` ya no existen en `%TEMP%\qoder-molde-comprobante\`.
- **Historial del A56.** Quedaron actas de prueba de una imagen del dueño (18:29 y 18:30).
  La regla 6 las permite como salida consultable, pero son capturas de prueba, no banco.
- **Mes con OCR variable en `fecha_entrega` (medido 2026-12-11).** Las hojas 02/03 del
  comprobante publican `Nouembre 26` y `Novembre 26`: el patrón de fecha sin día acepta
  ambas y el campo sale `ok`. No es cola sucia del contrato; decidir si se normaliza el
  mes (riesgo de inventar) o se acepta como límite del OCR.
- **Hoja vacía con trazos espurios (r22).** La 01 del banco mide 2 componentes (densidad
  0,15 %, extensión 0,12) y queda en revisión ámbar, no en el rojo «FALTA FIRMA»: por diseño,
  > 0 trazos no se declara ausencia (podría ser una rúbrica mínima). Decidir si se quiere un
  criterio de «trazo espurio» por densidad/extensión — exige medirlo contra firmas reales
  pequeñas antes de tocar el motor.
- **Pasada física con el piso r23 (0,003).** Medido en laboratorio (GEN-CMP-F-05 `ok` 0,00677;
  vacía 02 `firma_pendiente` 0,000026; 0 falsos ok). Falta confirmar en el A56 con v1.7.7 que
  una firma real de bolígrafo cierra limpia en Studio-Tamiz y que una hoja vacía sale roja;
  si el dispositivo mide por encima, actualizar la ficha de sensibilidad, no el piso.
- **`scripts/entrega/bench-ocr/entry.ts` tiene su propia verdad de tinta (medido 2026-12-11,
  r23).** Decide diligenciado con `campo.umbral ?? 0,02` y publica estados `ok`/`borde`/`vacia`
  (`entry.ts:1419-1425` y `:1502-1503`), es decir la banda y el umbral escrito a mano que r23
  retiró del motor. No se parcheó con `PISO_TINTA_FIRMA` importado a medias: es un subsproyecto
  con `package.json` propio (`bun build entry.ts --target=browser`) y lo único que lo ancla al
  gate es el `createRequire` de `scripts/verificar-impresos.ts` (le toma dependencias de OCR, no
  veredictos). O se le entra `umbralTinta`/`metricasFirmaDesdeGrises` como única fuente, o se
  declara bench fuera del criterio de terminado. Mientras no se decida, SUS números no cuentan
  como evidencia de tinta.
- **La guarda de regla 2 del arnés es vacuosa por construcción (medido 2026-12-11, r23).** Sobre
  el banco disponible: **6 hojas, 37 campos `ok`, CERO banderas de `BANDERAS_NO_LECTURA`** — el
  arnés no emite ninguna de las nueve (`ocr_vacio`, `zona_vacia`, `lectura_degenerada`,
  `conf_baja`, `ancla_sin_geometria`, `sin_confianza_ocr`, `forma_sin_caja` no aparecen en su
  código; solo `ancla_no_encontrada` y `fallback_no_verificado`, y esas sí caen en
  `BANDERAS_QUE_NIEGAN_OK`). Su línea `regla 2: 0 ok con bandera de no-lectura` **no puede fallar**:
  mide al arnés, no al motor. Cerrarla exige que el laboratorio use los predicados compartidos
  (`clasificarMarcaBin` para `forma_sin_caja`, `sinConfianza` para `sin_confianza_ocr`) o medir la
  regla 2 en la app — que es la pieza 2 de §4. No se parcheó inventando banderas en el arnés: eso
  sería una verdad propia del criterio, el defecto que esta ronda viene a cerrar.
- **`firma_ausente` sobre un `ok` sigue siendo posible a propósito (r23).** Si `ratio ≥ 0,003`
  pero ningún componente alcanza el piso de área (`max(8 px, 0,02 %)`), el campo sale `ok` con la
  bandera de ausencia: `0 trazos` no es «insuficiente» (r22, dueño 2026-12-10) y negar el `ok` con
  esa bandera exigiría meterla en `BANDERAS_NO_LECTURA`, que es la lista de **falta de lectura**, no
  la de trazo. El riesgo opuesto es real: una rúbrica fina que `binarizeNoLines` deshace quedaría
  roja sobre papel firmado. Decidir requiere medirlo contra firmas reales pequeñas, no contra
  sintéticos — y esta máquina no tiene ese papel (ver el punto siguiente).
- **El banco de esta máquina no reproduce los denominadores citados (medido 2026-12-11).** La única
  copia externa es `%USERPROFILE%\Downloads\3-DOCUMENTOS-IMPRESOS - copia`: **6 hojas** (3 de recibo
  + 3 de comprobante), todas `*-firmas-vacias`, ninguna firmada. Las filas de `docs/CAMBIOS.md` que
  citan «corpus 21» o «13 cajas de firma» no se reproducen aquí; el criterio (b) de la regla 8
  —0 revisiones sobre documentos completos y legibles— **no se puede afirmar** sin papel firmado.
  Pedir el banco completo al dueño es lo que desbloquea (b) y el punto anterior.
- **Infra abierta.** Studio en :3000 y Tamiz en :3100 corriendo en background; tunnels adb
  al A56 montados (`tcp:9223` ↔ `chrome_devtools_remote` y `tcp:3100`).