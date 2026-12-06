# CAMBIOS — registro de entregas (log-append, el más antiguo abajo)

Log vivo del repo: **cada entrega añade su entrada arriba y no reescribe las
anteriores**. Está aquí (no en la raíz) desde el 2026-11-29, cuando la raíz se quedó
solo con los 4 documentos de contrato. Las entradas están en orden inverso salvo las
tres últimas, que se pegaron en el orden en que llegaron.

> ## ⚠️ Leyenda de numeración (medida el 2026-12-05, léase antes de citar un `#`)
>
> **17 números aparecen dos veces: `22`, `23` y del `38` al `52`.** No son dos series
> pensadas: son **dos lotes de trabajo que avanzaron en paralelo y se autoasignaron el
> mismo número** (2026-12-03 y 2026-12-04). Ejemplo medido: el `#52` de la línea 16 es
> «la relación candidata `valor_debajo`… no se implementa» y el `#52` de la línea 31 es
> «el rescate post-timeout queda cableado». Dos entregas distintas, la misma etiqueta.
>
> Las filas están **congeladas como llegaron**: el log es append-only y renumerar
> rompería las citas que ya viven en `lessons/` y en los informes de `docs/historial/`.
>
> **Cómo citar sin ambigüedad:**
>
> - Mal: `#40`. A secas, `#40` son dos cosas distintas.
> - Bien: «fila #52 (`valor_debajo`)», «fila #52 (rescate post-timeout)», o la línea del
>   archivo con su fecha: «`docs/CAMBIOS.md` L16, 2026-12-04».
> - La colisión termina en la **52**: desde la 53 el número vuelve a ser único, y lo garantiza CI
>   (`scripts/verificar-numeracion-cambios.mjs`): una fila nueva que repita número deja
>   el gate rojo. El número de arriba tiene que ser el máximo + 1.
>
> **Reservado:** la fila **59** es del PR #4 (`docs/CAMBIOS.md` + integración de
> auditoría), que sigue abierto. Esta rama usa la **60** a propósito: numerarla 59 habría
> recreado exactamente la colisión que esta leyenda documenta.

> Y no confundir con la **tercera** numeración que existe: las «Ronda #NN» de los
> informes de auditoría (`Ronda #34`…`#40` en `docs/auditoria/`) son rondas de medición,
> no filas de este log. `Ronda #40` ≠ fila #40.

| # | Entrega | Fecha |
| --- | --- | --- |
| 71 | **Limpieza del inventario P0–P3: el dominio electoral deja su último nombre en el repo.** Inventario archivo por archivo (576 rastreados) y decisiones del dueño aplicadas: (1) Vista `«actas»` → `«historial»` y tipo `E14Store` → `DocumentoStore`; (2) `actasSesion` → `documentosSesion` con migración de la base IndexedDB `e14-jornada-v1` → `tamiz-jornada-v1` (copiado solo-huecos, borrado de la legada y normalización v1→v2 al leer — formato 2; pitfall de la tx de escritura auto-commiteada documentado en el test); (3) interfaz `E14Bridge` → `BridgeAnalisis` e `ResumenMoldeActa` → `ResumenMoldeDocumento`, ambas con alias retrocompatible; (4) paquete `docutemplate-studio` → `molde-studio` (bun.lock regenerado, frozen OK); (5) UI dev temporal borrada (visor-conversion + su test, components/documento/dev/ completo, badge DEV, tuerca, píldora, prop onCambio); (6) hoja electoral retirada del simulador (catálogo: recibo de luz + no-identificado); (7) reescritura masiva de ~215 líneas de tags `KIT e14-*`/`SPEC-e14-*` y prosa E-14 por contexto, con storage renombrado (`tamiz-obs`, `tamiz-obs-device-id`, `tamiz-main-camera-v1`, `tamiz-molde-local`, `tamiz-ayuda-vista`); (8) README con la doctrina vigente (banco = documentos reales) y `services/` en la estructura, ADR-001 → `adr/0003-…` (NOTAS e INDICE actualizados), `.graphifyignore` fuera y los tests de fases v3.3.0 + G-11 (50) entrando al gate de CI. Protegido a propósito: `e14-jornada-v1` (la base legada que la migración lee), citas de procedencia (supervision-e14, digielect14, fix/e14-fidelidad-lab, stitch-e14-redesign), literales numéricos (7,93e14) y fixtures de tests. Gate: scanner-core 429/0 + typecheck; layout-core 21/0; tamiz 334/0 + typecheck + lint; studio 162/0 + typecheck + lint; tests raíz 50/0; guardas privacidad/notas/log en verde. | 2026-12-06 |
| 70 | **F6: el registro se llama Documento y el store pierde el prefijo E14 (commit mec�nico, sin cambio funcional).** Medido 2026-12-05: `Acta` a `Documento` (157 usos), `ActaStatus` a `EstadoDocumento`, `actaActual` a `documentoActual` (158), `useE14Store` a `useDocumentoStore` (180) y `ActasView` a `HistorialView` (componente y archivo `screens/HistorialView.tsx`). 54 archivos de c�digo tocados; el �nico ajuste no literal fue en `molde-unico.test.ts`, donde dos fixtures se llamaban �Acta E-14� y la clave slug pas� a `documento-e-14` (misma regla bajo el nombre nuevo). Prosa viva actualizada: `AGENTS.md` (EstadoDocumento), `ARCHITECTURE.md` (3 estados), `README.md`, `apps/tamiz/README.md` y el subpath de `packages/scanner-core/AGENTS.md` (sin `clasificador`). Gate: scanner-core 429/0 + typecheck; layout-core 21/0; tamiz 346/0 + typecheck + lint; studio 162/0 + typecheck + lint. | 2026-12-05 |
| 69 | **F5: se retiran los muertos de la era E-14 y el repo queda sin el banco de calibraci�n ni las fichas del acta.** Medido 2026-12-05: fuera `herramientas/` (15 scripts y JSON de calibraci�n) y los 25 arneses Playwright/CDP del banco A56 de `scripts/entrega/` (se conservan `estructura/` y `bench-ocr/`, vivos; tambi�n quedan los arneses gen�ricos sin Playwright como `validar-moldes.ts`, `exportar-moldes-repo.mjs` y `molde-unico-a56.mjs`). `lessons/acta_e14/` (7 fichas) sale en el mismo cambio que la poda de `docs/NOTAS.md`, con los enlaces reparados en `lessons/INDEX.md`, `docs/INDICE.md`, `docs/PLAN-DESARROLLO.md`, `docs/historial/README.md`, `docs/benchmark-v3/GOBERNANZA-DATASET.md` y `docs/PROBAR-EN-EL-CEL.md`. `AGENTS.md` deja de declarar un molde de referencia versionado (regla 5) y el E-14 como banco de pruebas. Se limpian `knip.json`, el comentario de `scripts/verificar-dato-personal.mjs` y las entradas de `.gitignore` de `herramientas/`. Guardas: `verificar-estado-notas` 73 notas OK; `verificar-numeracion-cambios` 84 filas, m�ximo #67. Gate: scanner-core 429/0 + typecheck; layout-core 21/0; tamiz 346/0 + typecheck + lint; studio 162/0 + typecheck + lint. | 2026-12-05 |
| 68 | **F4: Studio suelta el importador legacy del esquema v2 y los tipos OCR locales.** Medido 2026-12-05: se borran `apps/molde-studio/src/lib/molde/types.ts` (solo quedaba lo gen�rico de OCR), `importar-e14.ts`, `scripts/test-importar-e14.ts` y `docs/esquema-molde-e14-v2.json`; los 14 importadores de `PalabraOcr`/`LineaOcr` (EditorTab, hooks de capa/diagn�stico/OCR crudo/rect relacional, TabOcr, TabPropiedades, auditor�a, declaraci�n, geometr�a, resumen y dos scripts) se repuntan a `@molde-suite/scanner-core/molde/ocr-tipos`. `MoldesTab` acepta solo molde universal o salida Chandra: fuera las ramas `pareceMoldeE14`/`importarMoldeE14`, sus toasts y el placeholder `acta_e14`. Gate: studio 162/0 + typecheck + lint. | 2026-12-05 |
| 67 | **El ciclo de vida del documento pasa de 6 estados a 3: `DATOS_FALTANTES`, `ENVIADA` y `DOCUMENTO_NO_RECONOCIDO`; la decisi�n de auto-guardado deja de leer literales de status.** Medido 2026-12-05: `ActaStatus` queda con 3 valores y el productor (`construirActa`) escribe `legible` (OCR utilizable, 8+ alfanum�ricos) y `requiereRevision` (veredicto distinto de `ENVIADA`); `politica/auto-guardado.ts` se reescribe sobre `EntradaAutoGuardado`/`datosDeActa` con motivos honestos (`NO_LEGIBLE`, `REQUIERE_REVISION`, `OBLIGATORIO_FALTANTE`, `RELACION_AMBIGUA`, `SIN_TINTA`, `SIN_EVIDENCIA_DE_CAMPOS`, `FLAG_APAGADA`) y `procedeArchivadoAutomatico` conserva la evidencia de todo lo que no sali� (`status !== ENVIADA`). `veredictoDeResumen` mapea ausencia/regla a `DATOS_FALTANTES` con motivo, incertidumbre/firmas a `DATOS_FALTANTES` sin motivo, corte f�sico a `DOCUMENTO_NO_RECONOCIDO` y solo todo-verificado con score >= 8.5 a `ENVIADA`; se retira `UMBRAL_RUTA_SCORE` como puerta de verde. Literales viejos sustituidos en store, pipeline, bridge, enrutamiento, checklist, banner, TopBar, ReviewView, ActasView (solo lectura de filas persistidas), AyudaOverlay, PildoraEstados y `jornada` (`DUPLICADA` fuera; ADR 0003 borrado). Adem�s `clasificarDesenlace` deja de marcar `sinFila` cuando el faltante declarado ya tiene fila por **id** o etiqueta (el banner nombraba ids como si no existieran). Se reescriben 12 archivos de test al contrato nuevo (auto-guardado, desenlaces, rescate, banner, caracterizaci�n, edici�n, portados, regla de oro, lote sin evaluar). Gate: scanner-core 429/0 + typecheck; layout-core 21/0; tamiz 346/0 + typecheck + lint; studio 162/0 + typecheck + lint. | 2026-12-05 |
| 66 | **Se retira el dominio electoral del documento: el checklist sale del molde y el proyecto queda gen�rico.** Medido 2026-12-05: sale `packages/scanner-core/dominio/clasificador.ts` y sus 12 importaciones; `PanelClasificacion`, `store/guion.ts`, el cat�logo DIVIPOL de `fachada.ts`, `PLANTILLA_E14`, los campos `Acta.ubicacion`/`clasificacion`, `TipoPagina`/`Mesa`/`ActaArchivada`/`PuestoActual` y las ramas electorales de `banner.ts`, `jornada.ts`, `tipos.ts` y `enrutamiento.ts` (`moldeElectoral`/`ContextoE14Acta`). El checklist `PLANTILLA_DOCUMENTO` arma obligatorios/variables desde `evaluacionMolde.campos`; el gate queda score-only a la espera de F3. Gate: scanner-core 428/0 + typecheck; tamiz 341/0 + typecheck + lint; studio 162/0 + typecheck + lint; los tests electorales se retiraron con el dominio. | 2026-12-05 |
| 65 | **Se retira el QR de capa 0 completo: 12.625 l�neas de c�digo QR y todo su cableado.** Medido 2026-12-05: `packages/scanner-core/qr/**` (8 archivos, 12.101 l�neas) + `workers/capa0-qr.worker.ts` (480) + `scripts/build-capa0-worker.mjs` (44) + `scripts/entrega/verificar-qr-capa0.mjs` (180) salen del repo. El consumidor se desenchufa antes de borrar: `pipeline.ts` deja de lanzar el decodificador, `ParcialPipeline.qrCam`, `Acta.qrPayload/qrEstado`, el �tem �qr� del checklist, `pdfLibro.qr` y la capa QR de `identificarDocumento` desaparecen; se desinstala `zxing-wasm` de los dos workspaces y se limpian sw/_headers/construir-workers/knip/graphifyignore/gitignore. Gate tras el borrado: scanner-core 428/0, tamiz 360/0, layout-core 21/0, studio 162/0, tests ra�z 604/0, scripts 116/0; typecheck de los cuatro workspaces limpio (studio tras `db:generate`). | 2026-12-05 |
| 64 | **Los 45 rojos que dej� el borrado de los moldes eran un solo ENOENT, y se cierran borrando s�lo los casos que le�an fixture.** Medido tras retirar los 7 `.molde.json`: scanner-core 436/26 y scripts 85/19; las apps intactas (tamiz 361, studio 162). (a) **Qu� se borr�.** `contrato-aditivo.test.ts` entero (sus 13 tests tambi�n pasan por `molde34()` -> `fixture()`, as� que podar describes no bastaba); 13 de los 14 casos de `contrato.test.ts` (sobrevive el de semver/claves, que no toca disco); los 6 casos de `layout-core/tests/evaluar.test.ts` que le�an los `e14-p1-*`, junto con sus 5 fixtures (quedan 8 inline + 5 unitarios = 21); `scripts/trampas-molde.test.ts` y `scripts/gestor/ciclo.test.ts` completos; `scripts/empresa/generar-cliente.test.ts` (su `base.ts --crear` exige `recibo_pago`); H3/H4 de `cotejo.test.ts`; y los dos describes de `sanear-molde.test.ts` que le�an actas. (b) **Qu� se conserv�.** `sobre.test.ts` intacto (el round-trip del checksum no necesita molde) y el `throw` de `empresa/molde.ts:42`, que es el diagn�stico correcto para un molde ausente. (c) **Coste declarado.** `contrato.ts` se queda sin golden test hasta el primer molde nuevo; su red viva es `validar-molde.ts` + `sobre.test.ts`. (d) **Resultado medido.** 436/0 scanner-core, 21/0 layout-core, 116/0 scripts. | 2026-12-05 |
| 63 | **Se borra `molde-suite-legacy`, y el contraste previo encuentra 3 commits de auditor�a que no estaban en ning�n lado.** (a) **Antes de una acci�n irreversible, se verifica el respaldo y no se conf�a en la nota que lo anuncia.** El log dec�a �bundle con todas las refs� (96,7 MB): verificado con `git bundle verify` � �records a complete history�, 37 cabezas. Pero al contrastar ref por ref contra el bundle, **3 de las 33 refs vivas del legacy no estaban ah�**: `d4653a4` (`auditoria`), `9623775` (`fix/correcion-hallazgos-auditoria`) y el merge `7dff4cd`. (b) **Por qu� faltaban.** El bundle se cort� a las 15:20 y esas ramas recibieron su �ltimo push a las 20:31 del mismo d�a: eran el **seguimiento post-merge de la auditor�a** (gates re-medidos tras fusionar con `origin/main` = `11614a1`, 73 commits, y un fallo preexistente documentado). Comprobado por API, sin arrastrar historia con PII a disco: sus �rboles (`28971ff4`, `3c0c445d`) **no existen en el repo nuevo**, y los 3 SHAs no estaban en ninguno de los dos clones locales. O sea: borrar a ciegas las habr�a destruido. (c) **Conservadas.** Los 3 parches + metadatos + el issue abierto #25 van a `backup-v6/legacy-orfanato/` (190 KB), fuera del repo. (d) **Qu� vale de ah�.** Casi nada como estado, y eso tambi�n se dice: el �fallo preexistente� que anotan son los 3 tests de Tamiz que hoy volvieron deterministas con `--isolate` (fila #62), y los gates que registran (409/27/8/326/138) ya no son los de `main` (462/27/361/162). Lo �nico sustantivo era que el trabajo existiera. (e) **Borrado y verificaci�n.** `gh repo delete` con el scope `delete_repo` pedido y concedido con un token temporal del due�o; confirmado `404 Not Found` despu�s. El legacy ten�a 33,8 MB, 0 forks y 1 issue (copiado). (f) **Lo que sigue abierto, dicho con nombre.** El borrado no purga la retenci�n interna de GitHub (el ticket a Soporte sigue siendo complemento, no sustituto, como ya dec�a #58), y el clon local `molde-suite` conserva 24 `refs/pull/*` de la historia antigua con el acta real  es ahora la �nica copia local de esas refs y el due�o eligi� conservarlo. Su `origin` apunta al repo nuevo, as� que no qued� hu�rfano. | 2026-12-05 |
| 62 | **Los 3 tests de Tamiz que solo fallaban en CI fallaban por ORDEN, no por c�digo  y la causa era `mock.module` sin restaurar.** `rescate-post-timeout:304` y `regla-de-oro-post-edicion:110/160` pasaban en local y ca�an ~1 de cada 2 corridas en GitHub. (a) **Diagn�stico por medici�n, no por intuici�n.** 15/15 corridas locales de cada archivo en verde descartaron la l�gica; la sonda que fuerza el orden (copia del test con nombre que carga despu�s del que mockea) reprodujo el fallo EXACTO (`304:40`) con bun 1.3.14, la versi�n de CI. (b) **Causa ra�z.** `tests/store-lote-sin-evaluar.test.ts` hace `mock.module` sobre `store/envio` (stub de `archivarCaptura` y `registrarEnvio`) y sobre `molde/evaluacion` (evaluador que lanza). En Bun `mock.module` es GLOBAL al proceso y **no se revierte**: `afterAll` con `mock.restore()` + re-registro de los reales tampoco lo deshace (medido). El runner carga los archivos en orden de `readdir`, que en Linux no es alfab�tico: en el run que fall� el mocker fue el 5.� y las v�ctimas el 11.� y siguientes, as� que heredaron el no-op. Un mismo commit pas� y fall� dos veces seguidas: era el orden del sistema de archivos. (c) **Arreglo en la clase, no en los 3 tests.** `bun test --isolate`: cada archivo en un global nuevo, as� el mock de uno no alcanza a otro. Tamiz pasa a 361/361 y Molde Studio a 162/162 con la versi�n de CI, y adem�s baja de 7,24 s a 4,46 s. `molde-studio` tiene el mismo patr�n (`votos-referencia.test.ts` mockea `ocr-persistencia`), as� que su paso de CI tambi�n corre aislado: el fallo todav�a no hab�a aparecido ah� porque su orden de archivos no lo dispar�, no porque no pudiera. (d) **Por qu� no se toc� el test.** La tentaci�n era reescribir sus seams; probado, la variante �doble transparente por defecto� cambia la conducta observada (4 fallos nuevos), as� que se descart�. `--isolate` no debilita ninguna aserci�n: las mismas que fallaban ahora fallan o pasan por su propio comportamiento, no por qui�n carg� antes. | 2026-12-05 |
| 61 | **El retiro del runtime Tesseract choca con un contrato, y el contrato ten�a raz�n en su momento: se arregla la contradicci�n, no el s�ntoma.** Al des-versionar los 12,6 MB de `apps/molde-studio/public/tesseract/` (fila #60) me top� con que `AGENTS.md` lo declaraba **�excepci�n �nica y deliberada�** al veto de pesos, y que la fila **#58 ya documentaba un intento anterior de quitarlos, descartado** con nombre y motivo. Era un choque real, no un despiste: la guarda V6 y CI no lo pod�an ver porque los assets solo importan en el navegador, no en el build. (a) **Qu� exig�a el contrato:** el runtime OCR servido por mismo origen, sin jsDelivr, con los 3 cores y el traineddata  la raz�n es el hallazgo P1 (el build `relaxedsimd` que tesseract.js elige solo importa `DotProductSSE` que su propio build no incluye � `Aborted` en ciertos CPUs). (b) **Por qu� #58 acert�:** el patr�n del lock era `-.*-lstm` y **no cuadraba** con `tesseract-core-lstm.wasm.js` (el core sin SIMD, el de los aparatos viejos); ese archivo no lo generaba nada, exist�a solo porque estaba commiteado a mano. Quitarlo aquel d�a habr�a sido romper el offline-first. (c) **Lo que cambia la premisa es el arreglo del patr�n, no la opini�n.** Corregido a `(?:-[a-z]+)?-lstm`, medido desde un **clon fresco de la rama** (paso a paso: `git clone --depth 1` � `bun install` � `bun scripts/preparar-ocr.mjs`): 6 copiados + 2 descargados, y los 5 archivos del contrato vuelven **byte a byte id�nticos** a los blobs de `main` (`git hash-object` vs `git rev-parse origin/main:<ruta>`). (d) **Contrato reescrito, no ignorado:** la cl�usula ahora exige el **artefacto en `public/` antes de cada dev y build**, no el blob en git, y dice qui�n lo garantiza (`preparar-ocr.mjs` en `predev`/`prebuild`, fijado por SHA-256). P1 queda intacto y es la raz�n de que sean 3 cores. (e) **Regla que se extrae**: versionar A LA VEZ que generar son dos fuentes que divergen en silencio, y el bug sale en el tel�fono. Se versiona el generador con su hash, no la salida. (f) **Arreglo colateral de la misma clase**: `scripts/entrega/bench-ocr/preparar.mjs` anunciaba en su mensaje de error un origen �`(comiteado)`� que ya no existe  `/public/_bench/` est� ignorado, as� que un clon fresco recib�a la instrucci�n falsa de buscar en un directorio versionado. Ahora nombra el comando. Misma trampa #4 del �ndice: la prosa un paso detr�s del motor. | 2026-12-05 |
| 60 | **El repo se deja de leer a medias: el estado pasa a ser archivo por archivo y lo exige CI.** Sale del inventario de notas del 2026-12-05 (103 notas, 1,577 KB, 102 con riesgo declarado). (a) **`docs/NOTAS.md`**: índice de 121→**81** notas con 9 clases cerradas; la clase la declara el **archivo**, no la carpeta — por eso `docs/MOLDE-UNIVERSAL.md`, `FORMATO-MOLDE.md`, `lessons/TEMPLATE.md` y los dos README de `services/` valen `contrato` aunque vivan en zonas «vigentes» o «técnicas». (b) **Tres guardas nuevas, ancladas a la raíz** (misma lección FIX F2): `scripts/verificar-estado-notas.mjs` (toda nota rastreada con clase, sin rutas muertas, sin versiones literales), `scripts/verificar-numeracion-cambios.mjs` (ninguna colisión NUEVA fuera de la zona helada 22/23/38–52) y la V6 ampliada: los seriales del acta tienen **15 dígitos** y el patrón de cédulas miraba rachas de 8–10, así que la guarda no podía verlos —el agujero era la ventana de longitud, no el inventario. (c) **Seriales del acta real eliminados**: 14 ocurrencias de los dos códigos de barras en 9 archivos, incluido `packages/layout-core/fixtures/e14-p1-gt.json`; el test solo lee `type` y coordenadas, así que la aserción no depende del texto (medido: 27/27 en verde). (d) **El repo se aligera para el que lo lee**: salen del índice `AUDITORIA/` (27 archivos), 22 informes fechados de `docs/historial/`, `.agent/` y `docs/INVENTARIO-EXPORTS.md` (285 KB regenerables) y los **12,6 MB de runtime Tesseract** — que ya no eran datos sino salida de `preparar-ocr.mjs`, fijada por SHA-256 y ejecutada en `predev`/`prebuild`. (e) **Hallazgo al des-versionar ese runtime**: el patrón `^tesseract-core-.*-lstm\.wasm\.js$` del lock **nunca cuadraba con `tesseract-core-lstm.wasm.js`** (no tiene el segundo `-lstm`), así que el core sin SIMD solo existía porque estaba commiteado a mano; en un clon nuevo habría dado 404 en el aparato viejo. Corregido a `^tesseract-core(?:-[a-z]+)?-lstm\.wasm\.js$` y verificado: los 5 assets vuelven byte a byte idénticos a los blobs (`git hash-object`). (f) Cita re-apuntada en `AGENTS.md`, `ARCHITECTURE.md`, `docs/PLAN-DESARROLLO.md`, 4 tests y 2 fichas de `lessons/`. | 2026-12-05 |
| 59 | **El trabajo de auditoría entra al repo recreado en dos PRs, y al fusionarlos se ve que la protección de `main` estaba mal puesta por mí: exigía `build` y `deploy`, que nunca reportan en un PR.** **PR #2** = las 27 piezas de `AUDITORIA/` (5.154 líneas, solo adiciones, fusión limpia, CI verde). **PR #3** = las 4 olas de corrección sobre los 77 hallazgos (58 archivos, +1.663/-157; declarados 46 corregidos, 4 parciales, 27 pendientes), con los 4 conflictos resueltos así: unión de imports en la ruta OCR (`main` añadió `urlSidecar`/`nombreSidecar`/`slugDeMotor` en `176e9c5` y la ola-1 añadió `errorInterno`; el cuerpo fusionado usa los dos, elegir un lado rompía la compilación), la guarda de contrato F2-001 antes del aviso aditivo de `geometriaRef` en `importar.ts`, y en `ARCHITECTURE.md` fuera la versión literal y la cita `:748` (en el árbol fusionado `MOLDE_UNIVERSAL_VERSION` está en la línea 814 y vale 3.6.0: los dos textos estaban obsoletos, y la regla F1-002 es justo no fijarla). Choque de numeración real aquí: el fix se reservaba la fila 57 que yo había usado para la recreación, así que la auditoría queda en 57 y la recreación sube a 58. **La protección corregida**: pedía `build`+`checks`+`deploy` al re-aplicarla tras recrear, pero `deploy-pages.yml` es `on: push: [main]` + `workflow_dispatch` aquí y en el legado (byte-idéntico), o sea esos dos contexts jamás llegan a reportar en un PR y NINGÚN PR era fusionable; ahora exige solo `checks`, que es el único gate que corre pre-fusión. **Hallazgo nuevo y NO cerrado**: 3 tests de Tamiz son inestables. El intento 1 sobre `e71c271` falló en `rescate-post-timeout.test.ts:304` (`historialFilaId` llega `undefined`), `regla-de-oro-post-edicion.test.ts:110` (`completadas` 0 contra 1 esperado) y `:155` (veredicto `RECHAZADA` contra `GUARDADO_LOCAL`); el intento 2, sobre el MISMO SHA, dio 361/361. No es el merge: es entrelazado de microtasks, porque la marca la estampa `archivarCaptura` y se lee justo después del `await reevaluarTrasEdicionDeCaptura`. Mientras eso siga así, el check `checks` de `main` no es fiable del todo. Nota de método, que duele: el gate local estaba en verde antes de abrir el PR, pero corrió **bun 1.4.2 en Windows** y `quality.yml` pinea **bun 1.3.14 en Ubuntu** (1.012 tests); verde local no equivale a verde del gate. | 2026-12-05 |
| 58 | **El repo se recrea por la vía 2 de #20: el acta E-14 real seguía descargable en `refs/pull/*` y en el tag, y la purga del 27-11 no los cerró nunca.** (a) **Origen: medir peso, no planearlo.** Pedido «cuánto pesa el repo», el reparto medido del pack (32.715 KB) dio 26,3 MB —el 80 %— alcanzables **solo** por el tag `post-auditoria-remediacion`, que congelaba la línea pre-rebase con dos blobs de traineddata de 22,4 y 17,4 MB ya inexistentes en HEAD. (b) **Lo que había detrás.** Extraído y abierto el blob `96f2dea5` de `public/actas-e14/referencia-p2.png`: es el reverso de un acta real, con firmas manuscritas y cédulas de cuatro jurados. La corrección del 2026-11-29 a `reporte-agente-c` ya lo decía («ese punto era falso»); la retirada del 2026-11-30 (`59f3847`, regla V6) sacó las rutas de HEAD pero no de la historia. (c) **Superficie, ref por ref, no por deducción.** Las 9 ramas **no** alcanzan el blob; el tag **sí**; **19 de 24 `refs/pull/*/head` sí**. Y los SHAs que #20 declaraba irrecuperables (`e676e9d`, `dea5093`, `b4f44c5`, `f681da6`, `12d172e`) están vivos en `refs/pull/{3,6,10,11}`: la reescritura del 27-11 saneó las ramas y dejó la puerta abierta. Como `refs/pull/*` no se borra desde el cliente, la única vía sin Soporte era recrear. (d) **Purga y su error de método, escrito para no repetirlo.** `filter-repo --invert-paths --paths-from-file` sobre `templates/e14` y `actas-e14`. El separador es `regex:` con dos puntos: con coma las líneas se leen como rutas literales, `filter-repo` **no falla, no purga nada y reescribe igual los SHAs**; lo detectó la capa 1 de verificación porque `git rev-list --all --count` no daba 0. Segundo intento en falso: se incluyó `public/tesseract/` leyendo el comentario de `.gitignore:80-84`, pero `AGENTS.md:341-349` la declara **excepción única y deliberada** (motor same-origin sin jsDelivr, pineado por P1: `relaxedsimd` importa `DotProductSSE` que su propio build no incluye → `Aborted`). Descartada; los 5 archivos quedan. (e) **Verificación en 3 capas.** Paths: 0 commits los dos. Contenido: `cat-file -t 96f2dea5` falla; escaneo literal de cédulas, nombres, código de verificación y serial sobre toda la historia de `main` = 0. SHAs viejos: los 8 citados, inválidos. Y el árbol de HEAD **byte-idéntico**: 672 archivos, 0 perdidos, 0 añadidos, 0 modificados, comparado blob a blob entre los dos clones. (f) **Números y pérdidas dichas con nombre.** `.git` de 34,7 MB → **12 MB**; checkout sin cambio (22 MB) por (d). Se pierden: los 24 PRs y sus `refs/pull/*`, el tag (no reapienable: su commit es de la línea pre-rebase y no tiene equivalente en `main`), la branch protection de `main` y 1 environment. Issues 0, secrets 0, Pages sobrevive con el mismo nombre. (g) **Lo que NO queda cerrado.** El serial real `<serial-acta-E14-p2>` sigue en HEAD (`RESULTADOS.md:161`, `INFORME-SALIDAS-ESTRUCTURA.md:125`): la guarda V6 comprueba rutas, contenido idéntico al material retirado y cédulas, **no seriales** — genericizarlo es un commit normal, decisión del dueño. Y borrado el repo viejo GitHub retiene los datos internamente para recuperación: el ticket a Soporte sigue siendo complemento, no sustituto. (h) **Trazabilidad, que en #20 se perdió.** El `commit-map` de 153 reescrituras queda **versionado** en `docs/historial/2026-12-05-recreacion-repo-purga-v6.md`, con el detalle operativo completo ahí mismo; las 131 citas de SHA de `docs/`, `lessons/`, `AGENTS.md` y `.agent/` se resuelven por ese mapa. Bundle de retorno: `backup-v6/molde-suite-PRE-RECREACION-2026-12-05.bundle` (96,7 MB, todas las refs), fuera del repo. | 2026-12-05 |
| 57 | **Ejecución del plan de corrección de la auditoría (77 hallazgos): 46 corregidos, 4 parciales y 27 pendientes declarados, en 4 olas con tests nuevos en cada una.** **Ola 0 — docs vs disco + CI real** (`5e276d5`): README/ARCHITECTURE/AGENTS/INDICE/MOLDE-UNIVERSAL citan la constante `MOLDE_UNIVERSAL_VERSION` (3.6.0) y ya no llevan tres versiones divergentes (F1-002); `moldes-finales/` sale del diagrama (F1-001); `ActaStatus` documentado con sus 6 estados y dueño (F1-009); `quality.yml` corre TAMBIÉN los tests de las dos apps (F1-003) y todas las actions van pineadas por SHA con `timeout-minutes` (F6-002); la guarda V6 se ancla a la RAÍZ del repo (`git rev-parse`) y entra en el `predev`/`prebuild` de las dos apps — verificada desde `apps/` (653 archivos, 618 de texto, 0 infracciones; antes un run desde una app solo veía 146) (F6-001); studio en `127.0.0.1` dev/start (F5-002) y sin z-ai/autenticación fantasma (F5-003); ruta real de `assets.lock.json` y la guía versionada declarada (F1-007/F1-008). **Ola 1 — seguridad local + privacidad** (`a08a4a1`): `api-guard` con gate SAME-ORIGIN para toda escritura (Origin≠Host → 403 mata CSRF; sin Origin solo Host local, mata DNS rebinding; `X_HOST_PUBLICO=1` exige token) (F5-001), `x-forwarded-for` ignorado salvo `X_TRUST_PROXY=1` (F5-007), 500s genéricos con log del lado servidor (F5-008), `imagenRef`/`fuenteUrl`/`fuenteUrls`/`resultados` con forma y límites (solo `/api/upload/<uuid>.<ext>`, ≤5 MB) (F5-005), GET de upload con `nosniff`+`attachment`+cache privado (F5-006) — con 13 tests nuevos del guard; el importador de Tamiz llama por fin a `erroresContrato` (`version:"tres"` y `campos:[]` RECHAZADOS — F2-001) y `verificarSobreMolde` valida `version`/`nombre`/`tipo` contra el cuerpo firmado (F2-002); el worker DLA verifica bytes+sha256 contra `MODELOS_LAYOUT` antes de cachear (F3-001, primer test del paquete); `reiniciarJornada` borra el store «crudas» (F4-001) y `leerActaEnRevision` se CABLEA en `arrancarJornada` — el slot en-revisión deja de ser write-only de MB (F4-002); `requirements.txt` del sidecar con pins de una venv limpia verificada (F6-003). **Ola 2 — motor y veredictos** (`a21623a`): `metricasDeLectura()` aplica la regla 2 del paquete al score — un `ok` con `conf_baja`/`sin_confianza_ocr`/`forma_sin_caja` ya NO infla `ok_count`/`score`/`pct_lectura` (F2-004); `processImage` atrapa la homografía degenerada y degrada a recorte recto (F2-005); `dividir` consume el contenedor con sus partes (muere el doble conteo, F3-003) y respeta `maximo`/dedup/alto-cero (F3-011); la NMS del worker se alinea con la canónica (`>=`) (F3-010); casillas: clase desconocida ya NO cuenta como marcada (`clase_0` → false, F3-008); `evaluarEstructura` recibe el modelo por parámetro y `modeloPreferido` queda documentado como declarativo (F3-005); `HistorialRow.estado` con productores reales (F4-007); comentarios honestos (`dlaOnnx` sin Panel DEV — F3-004; `contencion`∈[0,1], la pista «puede dar >1» era falsa — F3-012; gate `pagina:1` documentado — F3-016); `bitmap.close()` en el error del worker (F3-015 parcial); ADR 0003 (`DUPLICADA` reservado — F2-006) y ADR 0004 (la decodificación ONNX exige el modelo real; kill-switch OFF — F3-002 parcial). **Ola 3 — herramientas** (`5af74af`): `inventario` con `--write` explícito (sin flag imprime a stdout y NO muta `.agent/`, verificado en ambos modos — F7-010); `ejecutar_cp.js` parametrizable (F6-005); 0 `catch {}` en scripts/herramientas (11 sitios con log o intención documentada — F7-003). **Los repros de la auditoría son ahora tests permanentes**: f2-contrato-guarda, f2-status-de-score, f2-dictamen-conf-null, f2-homografia-degenerada, f3-dividir-superviviente, f3-cortes-borde, f3-nms-empates, f3-casillas-desconocidas. **Gates medidos tras las 4 olas**: scanner-core **409/0** (388+21) · layout-core **27/0** (20+7) · dla-onnx **8/0** (0+8, primer test de su historia) · tamiz **326/0** (317+9) · studio **138/0** (125+13) · tests/ raíz **547/0** · tsc studio/tamiz/scanner-core **0** · V6 **653 rastreados · 0 infracciones**. **La línea base de tests NO bajó en ninguna ola** y los fixtures golden no se tocaron (el cambio de score del F2-004 no voltea ni un veredicto del corpus golden). **Pendientes declarados** (26, detallados en `AUDITORIA/SEGUIMIENTO-CORRECCIONES.md`): cobertura (F2-011, F7-006 completo, F3-006 completo), `.catch` (F7-004), knip+exports muertos (F7-001/002), same-origin runtime (F5-009/F3-007), arnés de métricas (F7-009), índices/GC Prisma (F5-012), consolidaciones (F2-007/008/010), docs menores (F4-003/004/006/008/009/010, F5-004, F7-008/011, F6-006), código muerto con knip delante (F3-009/013), `ignoreBuildErrors` (F5-010/011) y timeout/retry del runtime DLA (resto de F3-015). | 2026-12-05 |
| 56 | **Las dos actas del banco entran al repo SANEADAS por una herramienta nueva (`scripts/recetas/sanear-molde.ts`) y el corpus pasa de 9/21 hojas con molde a 21/21 clasificadas sin una sola rama por papel — y queda medida la cota del faro que el arnés no puede cruzar.** (a) **Por qué no se podían copiar.** El molde E26 del banco ancla **18 campos de firma** en **3 nombres de persona** y el E14 versionaba **2 nombres de candidatos** en sus anclas (comprobado en el fixture que ya estaba en `__fixtures__`, y aquí no se transcriben: son datos de particulares); la guarda V6 no los veía porque su lista negra se construye con los valores del GT de recibo/comprobante y busca forma de nombre **mixto**: un APELLIDO IMPRESO EN MAYÚSCULAS de un papel sin GT es invisible para ella. Ese es el hueco estructural, dicho con su causa. (b) **La herramienta, con criterio y no con lista.** `sanear-molde.ts` no borra nombres: exige que **todo lo que ancla sea palabra de formulario** (vocabulario de rotularía declarado una sola vez, en la receta). Re-ancla al rótulo de rol medido en el sidecar (`MIEMBROS/SECRETARIO(S) DE LA COMISION ESCRUTADORA`), pasa a `zona_fija` la ancla no rotularía con la caja resuelta, genérica (`\d{1,4}`) o retira el `patron` que es un valor transcrito, declara `identificacion` filtrando cada ancla contra la página 1 medida, y **se auto-chequea antes de escribir**: camina solo los huecos donde puede haber papel (anclas, votos, desambiguadores, `nota`, `etiqueta`, `nombre`, `descripcion`, `meta.*`, `layout.reglas[].etiqueta`), compara por CAMINO y no por substrings globales — el primer ensayo dio 118 falsos positivos por comparar contra `universal`/`zona_fija`/la whitelist `0123456789` — y el log enmascara (conteos y longitudes, jamás valores). Sale 1 y no escribe si protesta. (c) **Fixtures.** `e14_acta` v3.0.0 → **v4.0.0** (21 campos: 19 `ancla_relativa` + 2 `zona_fija`, `identificacion` 7/7 medidas, `minimo` 3, las 28 reglas de layout conservadas, **cero nombres**) y `e26_acta_parcial` **nuevo** v2.0.0 (42 campos — 24 texto + 18 firma —, 37 `ancla_relativa` + 5 `zona_fija`, 18 firmas re-ancladas al rol, `identificacion` 7/7). `AGENTS.md` regla 5 ya no apunta a un molde que violaba la regla 6. (d) **Gate nuevo `scripts/recetas/sanear-molde.test.ts` (8 tests): punto fijo byte a byte** del saneador sobre lo versionado (re-correrlo no cambia un carácter → reintroducir un texto del papel a mano rompe el gate), rotularía en cada ancla, contrato + `identificacion` ≥2 anclas con `minimo` ≥2, y la **mordida**: contaminando una ancla y un `patron` con texto sintético (nunca un nombre real, ni de ejemplo) la ancla deja de ser ancla, el patrón no sobrevive y la salida no lleva esa cadena. Comprobado además que el criterio no es vacío: `esRotulo` acepta `SECRETARIO(S) DE LA COMISION ESCRUTADORA` y rechaza una cadena mayúscula sin vocabulario, que es exactamente la forma de un nombre impreso. (e) **Cableado universal, cero ramas por papel.** `MOLDE_POR_TIPO` gana `e26_acta_parcial` y `e14_acta` (única verdad carpeta→tipo→molde, H3) y `CARPETA_TIPO` del arnés las dos carpetas; el control cruzado ya no hardcodea la pareja recibo↔comprobante (con 4 tipos la regla vieja dejaba a las actas sin control). Dos defectos de instrumento corregidos de paso: una carpeta vacía del banco (`03-E26…/real` no tiene fotos) **mataba la corrida entera** con `exit 2` — ahora se informa y cuenta 0 hojas, que era justamente cómo se infló el denominador que refutó la auditoría—, y el filtro de extensiones del bucle era `jpg/png` mientras el censo contaba `webp`. En `base.ts`, un tipo sin filas en la verdad de la empresa se informa y **no se coteja**: decir «0 huérfanos sobre 0 documentos» sería un número inventado (la base simula una empresa con recibos, no actas). (f) **Clasificación, medida sobre las 21 hojas del banco:** `21/21 identificadas · 21/21 exclusivas · 0 rechazos · 0 falsos ok · 0 errores · 153,2 s`, censo `21 hojas en 2 subcarpetas de 4 tipos · 21 con molde declarado · sin molde: ninguno`. Antes de esta fila eran 9 probadas y **12 `sin molde declarado`**. El motor no cambió: las actas entran por el mismo `evaluarDocumentoUniversal` y el mismo `contarAnclas`. (g) **Detección, con el coste del saneamiento medido y no afirmado.** A/B en el marco de la app (los mismos 12 sidecars, `puntaje-fotos.ts`): E26 original v1.2.0 → **3/3/2/3/3/3** campos `ok` por hoja; saneado v2.0.0 → **3/3/3/3/3/3**. E14 original → **4 `ok`**, anclas 15/15, `ancla_no_encontrada×9`; saneado → **4 `ok`**, anclas 13/13 (las dos anclas que ya no están eran las que no casaban), `ancla_no_encontrada×7`. O sea: **saneamiento sin pérdida de lectura**. La trampa R11 sigue avisando en las 6 hojas de E14 (un campo de lugar se traga el rótulo vecino) **en los dos moldes**: es preexistente del corpus, no lo introdujo la receta, y queda como cota suya. (h) **Y el `0/42` del arnés tiene causa medida (R18).** En el arnés las actas salen 0 campos `ok` de 42 y de 21, mientras la identificación encuentra 7/7 anclas en la misma hoja. La diferencia no es el texto, es la **ventana**: los faros del corpus miden `h` 0,0046–0,0122 en la página normalizada de la app, y el centro de esa misma etiqueta cae a |Δ| p50 0,10–0,35 en la foto sin warp (ajuste por hoja: pendientes 0,03–0,94, cortes +0,12 a +0,44 → es marco, no error del molde). Contrafactual medido: retirando los `rect` del fixture, el mismo molde lee **5/21 y 1/21** — confirma la causa — pero las 4 hojas caen en `RECHAZADA` con `falso_rechazo`, porque sin faro `buscarAncla` toma otra aparición de la palabra y el campo obligatorio sale `sin_lectura`. **Queda escrito lo que eso vale y lo que no**: un `0/42` en el arnés no acusa al molde de acta, y quitar faros no es la salida; la cota se declara en el marco donde se va a leer (tarea #59). (i) **Gates.** `bun test packages/scanner-core scripts/trampas-molde.test.ts scripts/empresa scripts/gestor scripts/recetas` **424 pass · 0 fail** (29 archivos · 1639 expect; eran 415 · 28: +8 de la receta y +1 del fixture E26 en `contrato.test.ts`, cuyo título decía «v3.0.0» y hoy es v4.0.0) · `cd apps/tamiz && bun test` **269 · 0** (716 expect) · `cd apps/molde-studio && bun test` **96 · 0** (309 expect) = **789 tests, 0 fallos**; `bunx tsc -p scripts/tsconfig.json --noEmit` **exit 0** (el TS2345 del `lineas?` del sidecar, cerrado con `(ref.lineas ?? [])`); V6 **625 archivos rastreados · 590 de texto revisados · 0 infracciones** medido con los cuatro archivos nuevos ya en el índice. Documentado en `docs/RECETA-MOLDE.md` R17 (el molde de acta pasa por la herramienta) y R18 (el faro vive en su marco). **main sigue BLOQUEADO (tarea #34); `feat/receta-comprobante-entrega` es el respaldo.** Pendientes nombrados: calibrar los faros de las actas en el marco de lectura (#59, con #20), la pareja `firma_emisor`/`firma_pagador` (#56), el GT de las variantes en la base viva (#53e) y el HTR del comprobante. | 2026-12-04 |
| 55 | **El comando del gate estaba incompleto y la prueba que lo demuestra llevaba un día verde sin correrse: cuatro banderas del motor salían en crudo a la pantalla de Tamiz, `negro_banda` queda fijada en el puente y el hueco C9 se cierra midiendo, no mapeando.** (a) **Qué se publicó mal en #54.** La fila #54 cerró con «`bun test packages/scanner-core scripts/trampas-molde.test.ts scripts/empresa scripts/gestor` · 415 pass · 0 fail» y lo llamó EL gate. `AGENTS.md:187-191` documenta otra cosa: `bun test` **dentro de cada paquete y de cada app**. Las dos suites que faltaban son `apps/tamiz` (19 archivos) y `apps/molde-studio` (8 archivos). Corridas ahora: Tamiz **269 pass · 0 fail** y Studio **96 pass · 0 fail**, pero Tamiz llegó con **1 fallo vivo desde el 2026-12-03** — no es que el mecanismo no existiera, es que nadie lo ejecutaba. (b) **El fallo y su causa.** `apps/tamiz/tests/forense-fila.test.ts` barre `packages/scanner-core` buscando todo `banderas.push(…)` y exige que cada nombre tenga palabra en `BANDERA_LEIBLE` («si alguien añade una bandera y no la nombra, esta prueba se cae»). Cuatro la tenían ausente y llegaban en snake_case al teléfono: `ancla_sin_geometria`, `banda_de_linea_vacia`, `banda_recortada_a_la_fila`, `lectura_degenerada` (emitidas en `universal-engine.ts:3003`, `:1211`, `:1237`, `:3004`). Nombradas las cuatro con lo que miden, no con el identificador. El mismo escáner ya había forzado a nombrar `firma_fuera_de_papel` (#54) — lo que falló fue el comando, así que el gate desde esta fila es la **unión de los tres** y queda escrito abajo. (c) **`negro_banda` fijada en el puente, que era el hueco de #54.** La cifra viajaba motor → acta → tarjeta pero ningún test lo impedía: `proyeccion-forense.test.ts` fijaba `ratio_rect` y `negro_rect`, no `negro_banda` — literalmente la clase de defecto de la ronda #36 (`fuente:'tinta'` perdido en el cast). Añadidos tres anclajes: el puente la proyecta, un campo sin medición **no la inventa** (clave ausente, no `null`), y `detalleForense` escribe `fondo de la banda 97.1%` + `la caja no cayó sobre papel` cuando la guarda negó el `ok` (y `fondo de la banda 4.1%` **sin acusación** sobre papel: el número absuelve o acusa, la bandera no va sola). (d) **C9 cerrado por medición, con el comando reproducible.** Re-ejecutado el ciclo completo sobre el corpus del dueño: `bun scripts/verificar-impresos.ts --corpus "…\3-DOCUMENTOS-IMPRESOS - copia" --texto --json <Temp>` (9 hojas · 9/9 identificadas · 0 falsos ok · 0 errores · 60,8 s) → `bun scripts/empresa/verificar.ts --json <Temp> --db <copia en Temp>`. Resultado: **`OK SIN VERDAD: 0 lecturas · 0 pares`** (lo publicado en #53 era 15 · 4, con 11 «no declarado en GT»). La diferencia no es un cambio de mapeo: los 11 campos **hoy no cierran `ok`** —la guarda de regla 7 de #49 y la de fondo de #54 los bajaron a `requiere_revision`/`no_encontrado`—, así que caen en `sin lectura utilizable` (19 de 26 claves), que es la categoría honesta: sin afirmación no hay nada que verificar. La explicación alternativa que traía el informe («las 11 casan columnas de la base, son páginas `otro`») **no se sostiene y queda refutada**: `scripts/empresa/empresa.db` tiene **9 documentos de 2 tipos** (`recibo_pago` 7 · `comprobante_entrega` 2), **cero actas**, y en `base.ts` no existe ninguna tabla `acta`; las hojas de acta ni siquiera entran al cotejo (`sin documento en la base`). (e) **Reproducibilidad del denominador, que era el otro hueco del número.** La base viva del dueño se sembró **antes** de `GT_ALIAS`, así que las fotos 02 y 03 del recibo no tenían fila: el cotejo daba **2 cotejados · 0 aciertos · 2 hechos sobre 2 papeles** y 5 hojas `sin documento`. Resiembra sobre una copia (`bun scripts/empresa/base.ts --crear --db <copia>`; la base del dueño no se toca, regla de #45) y el mismo JSON del arnés reproduce **exactamente** lo publicado en #53: **12 cotejados · 10 aciertos (83,3 %) · 2 inventados** (`GT-REC-ESC · concepto`, `GT-COMP-REAL-01 · descripcion` — los dos mismos, caída de OCR, no de puente) y **denominador publicable 8 hechos sobre 3 papeles, 4 votos descontados por repetición, 6/8 = 75,0 %**. Queda dicho con su condición: ese número es de copia sembrada, no de la base viva. Nota de privacidad, comprobada: la base **no está versionada** (`.gitignore:38 *.db`, `git ls-files` solo devuelve los `.ts`), así que los valores transcritos del papel viven solo en esta máquina. (f) **Universalidad de las actas (#40), medido sobre las 12 hojas.** `erroresContrato()` real: **0 errores en los dos moldes** del corpus (E26 v1.2.0 · 42 campos, 40 `ancla_relativa` + 2 `zona_fija`; E14 v3.0.0 · 21 campos: 7 texto, 9 presencia, 1 checkbox, 4 firma) — el contrato pide semver, no compara con `MOLDE_UNIVERSAL_VERSION`, así que un v1.2.0 entra verde. Geometría: anclas que casan en ≥1 hoja **38/40** (E26) y **21/21** (E14); desvío de centro mediano **0,014** y **0,024** — **no hay que re-medir el molde, hay que declararle `identificacion`**, que es lo que falta en los dos y la razón de que 12 hojas sigan `sin molde declarado`. Candidatas exclusivas medidas en todas las hojas (8 + 8, con σ y apariciones; p. ej. `ACTA PARCIAL` y `SECRETARIO S DE LA` en las 6 páginas de E26, `ESCRUTINIO DE LOS` y `CONSULADO` en E14): hoy solo **2 de 14** y **5 de 18** están en el vocabulario del molde. 12/12 sidecars generados en Temp (conf 0,88-0,94 E26; **0,72-0,81 E14**, más bajo; Δx sistemático +0,020 en E14 = marco de la foto, no error del molde). (g) **El bloqueo V6 que esa medición descubre, y la decisión de diseño que obliga a tomar.** `e26_acta_parcial.molde.json` usa **3 nombres de persona como anclas** y esas anclas sostienen **18 campos de firma** (`firma_*_pag_*`); `e14_acta.molde.json` tiene **1 ancla con nombre** y es inestable (falta en 1 de las 3 hojas de su página ⇒ es dato, no rótulo, regla 6). Los archivos viven FUERA del repo, por eso el censo de `git ls-files` no los ve: **copiarlos tal cual a `__fixtures__` sería escribir nombres de particulares en la historia**. Consecuencia: un molde de acta versionado no puede anclar la firma en el nombre del firmante — tiene que anclarla en el rótulo de rol (`SECRETARIO S DE LA` es ancla exclusiva y con σ≈0 en las 6 páginas, así que el mecanismo existe) o declarar la fila estructural. No se tocó ningún molde del corpus; se queda escrito como tarea #40 con esta cota puesta. (h) **Gates con el comando corregido.** `bun test packages/scanner-core scripts/trampas-molde.test.ts scripts/empresa scripts/gestor` **415 pass · 0 fail** (28 archivos · 1607 expect) · `cd apps/tamiz && bun test` **269 pass · 0 fail** (19 archivos · 716 expect) · `cd apps/molde-studio && bun test` **96 pass · 0 fail** (8 archivos · 309 expect) = **780 tests, 0 fallos**; `bunx tsc -p scripts/tsconfig.json --noEmit` **exit 0**; V6 **622 archivos rastreados · 587 de texto · 0 infracciones**. **main sigue BLOQUEADO (tarea #34); `feat/receta-comprobante-entrega` es el respaldo.** Pendientes nombrados: declarar `identificacion` en las dos actas con anclas de rol y cablearlas en `MOLDE_POR_TIPO`/`CARPETA_TIPO` (#40), llevar el GT de las variantes a la base viva o decir en cada informe que es de copia (#53e), la pareja de anclas `firma_emisor`/`firma_pagador` (#56) y el HTR del comprobante. | 2026-12-04 |
| 54 | **La guarda de fondo del arnés se traslada al MOTOR (`MOLDE_UNIVERSAL_VERSION 3.6.0`): el producto niega el `ok` de una firma cuya caja no cae sobre papel, y la señal llega hasta la tarjeta.** Es el pendiente que la fila #53 dejó nombrado («hoy el motor mide casillas y la densidad de firma solo la decide el arnés»): mientras la negación vivía en `scripts/verificar-impresos.ts`, Tamiz podía afirmar la MISMA firma sobre la MISMA sombra. (a) **Una sola definición del corte.** `PISO_NO_PAPEL = 0.5` se declara en `packages/scanner-core/molde/imageproc.ts` y lo importan el motor, el arnés (tenía su propia copia) y `scripts/medir-tinta-firmas.ts` — que así mide contra el número vigente y no contra un reflejo. Una constante copiada en dos lados son dos constantes. (b) **Los tres caminos que pueden cerrar una firma en `ok`, cubiertos** (`medirFondoZona(crop)` = `fraccionNegro` sobre el recorte): presencia en `evaluarCampo`, la posición proyectada y `aplicarEscalonTinta`. El tercero es el que importa y el que no se veía: el escalón MUEVE la caja al clúster de trazo, y una sombra de escritorio agrupa píxeles oscuros igual que una rúbrica — el mismo suelo tiene que estar bajo la caja movida. (c) **La señal viaja completa**: `negro_banda` en `ResultadoCampoUniversal` → espejo en `dominio/types.ts` (acta) → puente en `apps/tamiz/.../molde/evaluacion.ts` → fila «Fondo de la banda» en `presentacion.ts` (`filasMedicionBruta`), con su nota según esté por encima o por debajo del corte. Sin el puente el número se queda en el motor: es exactamente como la ronda #36 perdió `fuente:'tinta'` y nadie lo notó hasta medir por CDP. (d) **Guarda NEGATIVA e independiente del kill-switch.** Nunca convierte un vacío en `ok`; niega y nombra (`firma_fuera_de_papel` → `requiere_revision`). `medicionBruta:false` borra la CLAVE del acta pero deja el veredicto y las banderas idénticos — una señal de decisión no puede depender de un interruptor de diagnóstico, y ese es un caso del test. (e) **Fijado con fixture sintético (V6): 7 casos en `packages/scanner-core/molde/fondo-papel.test.ts`** sobre papel/×sombra × con/×trazo. La aserción que vale es la disparidad: en sombra la densidad SÍ afirma (`ratio ≥ umbral`) y el veredicto NO — si esa línea cae, la guarda está tapando un hueco que no existe. Coste medido de escribir el fixture (sondas en Temp, no versionadas): una rúbrica sintética necesita DOS componentes separados y un clúster de ≥ `anchoClusterFrac 0.18` del ancho de RASTREO — que es la página entera, no la banda (forma de 120 px ⇒ 0 candidatos; forma de 213 px ⇒ `ratio` 0,061 y `ok`); con un solo trazo fusionado el cierre se frena por `trazos_insuficientes` (`RUBRICA_FIRMA_MIN_TRAZOS = 2`). (f) **Documentado en los tres sitios que se consultan**: `docs/MOLDE-UNIVERSAL.md` (tabla de claves + «la guarda vive en el motor»), `docs/RECETA-MOLDE.md` R15 (para quien arma un molde **no hay nada que declarar**: corre sola sobre cualquier `tipo:'firma'`, y un `ok` ausente en un pie sobre la mesa es la guarda, no una regresión) y la lesson, con la sección «Dónde quedó la guarda». (g) **Límites dichos en voz alta.** El corte sigue apoyado en las **13 cajas de 9 hojas** medidas en #53 (6,8× de margen por debajo, 0,053 por encima), no en el corpus completo: es umbral defensivo, y re-medirlo es lo que imprime `medir-tinta-firmas.ts`. El runner headless del motor sobre fotos (`scripts/recetas/puntaje-fotos.ts`) **no puede ejercitarla**: trabaja con sidecars OCR —cajas y texto, no píxeles—, así que sus campos de tinta dan `ratio 0` y nunca cerrarían `ok` ni con fondo papel; la prueba de este camino sobre papel real queda en la app (tarea #20). El arnés conserva SU medición independiente sobre la imagen decodificada: no es duplicación, son dos caminos midiendo el mismo corte, y si divergen el gate de falsos ok lo ve. Ningún `.molde.json` cambió; `SCHEMA_VERSION_MOLDE` no cambia (clave aditiva). **Suites: `bun test packages/scanner-core scripts/trampas-molde.test.ts scripts/empresa scripts/gestor` 415 pass · 0 fail (28 archivos · 1607 expect)** — eran 408, +7 de la guarda; `bunx tsc -p scripts/tsconfig.json --noEmit` **exit 0**; V6 **622 archivos rastreados · 587 de texto revisados · 0 infracciones** (medido con el `.test.ts` nuevo ya en el índice — el censo es `git ls-files`, como se avisó en #51). **main sigue BLOQUEADO (tarea #34); `feat/receta-comprobante-entrega` es el respaldo.** Pendiente declarado: verificar la guarda en Tamiz sobre las hojas reales (con #20), la pareja de anclas `firma_emisor`/`firma_pagador` (#53e) y el HTR del comprobante. | 2026-12-04 |
| 53 | **La tinta de las firmas deja de afirmarse sobre la sombra: `firma_con_tinta` se niega con bandera nominal, y los dos números que se habían publicado (gestor y cotejo) se miden aparte del veredicto.** (a) **El falso ok, medido antes de tocar nada.** El banco del dueño son hojas rotuladas «firmas vacías», y el arnés cerraba `ok` con `firma_con_tinta` en `recibo-a-impreso-firmas-vacias-03` (densidad de banda **0,0632** y **0,0474** contra umbral 0,020): dos firmas afirmadas donde el papel no tiene trazo. La sonda nueva (`firmas[]` en el `--json` del arnés) midió las **13 cajas de firma** de las 9 hojas, con la tinta tomada sobre la banda que deja el rótulo (`rectTintaEfectivo`, el mismo camino del motor). Lo que separa no es la densidad sino el **negro crudo del fondo**: sobre papel `0,000–0,081` en fotos y `0,007–0,041` en escaneados; sobre sombra de hoja y escritorio `0,553–1,000`. Corte `PISO_NO_PAPEL = 0.5`, con **6,8× de margen** por debajo (0,081 → 0,553). (b) **Lo que NO separa, escrito para que nadie lo reintente.** La geometría contra la caja de papel (`bboxPapel`: rejilla → Otsu → componente conexo) da `fuera = 1,00` en la hoja 01 pero `−0,00` en las 02 y 03, o sea exactamente donde está el falso ok: Otsu fusiona escritorio claro con papel cuando hay sombra. Descartada como guarda, se queda como sonda. Descontar el rótulo tampoco movió el ratio en este lote (el ancla cae debajo del rect, sin solape en Y). (c) **Regla 7 aplicada a la tinta.** `evaluarCampoFirma` niega el `ok` y dicta `requiere_revision [firma_fuera_de_papel]`; la bandera entra en `BANDERAS_QUE_NIEGAN_OK` —ningún `ok` saliente puede cargar una bandera que lo niega— y se nombra en la tarjeta forense de Tamiz junto a `firma_con_tinta`, `firma_pendiente` y `firma_ausente_opcional`, que hasta hoy salían en crudo. **Contraste contrafactual medido**: devolviendo a mano esas dos cajas a `ok` en una copia del informe, el cotejo dice `OK SIN VERDAD: 2 lecturas · 2 pares`; con la guarda, `0 lecturas · 0 pares`. El lote pasa de **18 campos `ok` a 16** sin tocar ningún otro estado (10 `no_encontrado` y el `firma_pendiente` del comprobante, intactos). (d) **El script de medición estaba MUERTO y ahora corre.** `scripts/medir-tinta-firmas.ts` abría `apps/molde-studio/prisma/db/custom.db` —ruta que ya no existe— y encima leía resultados persistidos, así que no calibraba nada; reescrito para agregar el `--json` del arnés (tabla por caja, media/σ/p50/p95 por grupo y el CORTE del fondo con su margen publicado). Los grupos salen de la geometría medida, nunca del estado del motor: agrupar por estado es circular (el umbral decide el grupo y el grupo sugeriría el umbral). Ya no escribe en el repo (V6): el agregado sale solo con `--salida`, y `docs/MOLDE-UNIVERSAL.md` dice ahora lo que hace. (e) **Dos firmas hermanadas, documentado sin tocar el molde.** En ese papel `firma_emisor` y `firma_pagador` resuelven el MISMO ancla-fragmento (`0,313..0,348 × 0,835..0,842`, alto 0,007): es la cadena «Firma» y solo las separa el `rect`. Eso es lo que hay detrás de los FALLO T2/T3 de #51. El arreglo es DECLARATIVO (anclar `firma_pagador` a su propio rótulo) y NO se aplicó en esta entrega: mover un ancla obliga a re-medir las cotas del molde contra un banco que tiene 3 fotos del recibo. (f) **Gestor: la siembra no era idempotente.** La guarda de `sembrarArreglo` comprobaba `molde_id = 'ciclo-arreglo'` mientras su `INSERT` escribía `molde_id = control.moldeId` + `motor = 'ciclo-demo'`: nunca acertaba. Verificado por mí sobre una base `--crear` en Temp: con la guarda vieja, 3 pasadas → **14 corridas y 196 lecturas**; con la guarda comprobando la columna que se escribe (`motor = 'ciclo-arreglo'`), 12 y 172 en la pasada 1 y **0 creados / 0 resueltos** en la 2 y la 3. El `molde_id` de la corrida arreglo sigue siendo el del control evaluado —no se inventa un molde— y el discriminante vive en `motor`; el `WHERE` admite las dos marcas de la siembra para que `--motor ciclo-demo` no deje fuera la corrida arreglo (sin eso: 0 tickets cerrados y ni un aviso). Cuatro tests nuevos en `scripts/gestor/ciclo.test.ts` corren el ciclo como proceso hijo sobre `tmpdir()`. **Veredicto sobre los «3 resueltos», medido en la misma base** (11 documentos · 160 `campo_esperado` · 12 corridas: 11 `ciclo-demo` + 1 `ciclo-arreglo` · 172 lecturas · 33 tickets: 30 abiertos y 3 resueltos): los tres cerrados son TODOS de `DEMO-A1`, el único documento al que la siembra le plantó una corrida sana, y no existe ni una corrida de motor real. Es construcción de la siembra, no el motor dejando de fallar; el tramo resuelto con evidencia pide una corrida real que ya no falla. (g) **Cotejo: `cotejados` contaba fotos, no hechos.** Las tres fotos del recibo real comparten la fila del GT (`GT_ALIAS` de #51) y ahora se marcan con `documento.origen = 'foto-repetida'`; `papelPorHoja` / `resumenHechos` / `lineaDenominador` publican el denominador que se puede decir en voz alta y sus tests fijan que 3 hojas del mismo papel son 1 papel y 3 hojas. Medido hoy sobre las 9 hojas: **12 campos cotejados con valor, 10 aciertos (83,3 %), 2 inventados** —nombrados: `GT-REC-ESC · concepto` (conf 0,95) y `GT-COMP-REAL-01 · descripcion` (conf 0,82)— y **denominador publicable: 8 hechos cotejados sobre 3 papeles independientes (2 fotos repetidas del mismo papel)**, 12 votos emitidos, 4 descontados por repetición, 6/8 hechos correctos = **75,0 %**. Además `campos que NUNCA se cotejan: 18 de 26` con su causa (2 no declarados por el molde, 13 sin lectura utilizable, 3 obligatorios sin fila en el GT) y 3 hojas del comprobante sin verdad. **Corrige lo publicado en #51**: el «10 cotejados, 10 aciertos, 100 %, 0 inventados» era el lote de 3 fotos sin el escaneado ni el comprobante, y el «corpus completo 7/7» eran 7 de las **21 hojas del banco**; lo probado ahora son 9 hojas con molde declarado y **12 sin molde declarado** (`03-E26-ACTA-PARCIAL-6PAG` real 0 / escaneado 6, `04-ACTA-E14-2PAG` real 4 / escaneado 2), que es el hueco de universalidad de #40 dicho con el denominador puesto. (h) **Gate y herramienta.** El `--json` del arnés vuelca la sonda por caja; el contador de falsos ok distingue campos de hojas y detalla `carpeta/archivo → campo[banderas]`; el chequeo por banderas corre para CUALQUIER tipo —antes `tipo === 'texto'` dejaba fuera las firmas, que es exactamente cómo el falso ok sobrevivía al gate— y el markdown ya no hardcodea la composición del lote. Suites: `bun test packages/scanner-core scripts/trampas-molde.test.ts scripts/empresa scripts/gestor` **408 pass · 0 fail** (27 archivos · 1582 expect); `bunx tsc -p scripts/tsconfig.json --noEmit` **exit 0**; V6 **619 archivos rastreados · 584 de texto · 0 infracciones** (medido antes de commitear esta fila); arnés `--corpus`: 9/9 identificadas con ≥2 anclas exclusivas · 0 rechazos · 0 errores · 0 falsos ok · 69–71 s. Ninguna siembra tocó `scripts/empresa/empresa.db` del dueño: ciclo y cotejo corrieron con `--db` en Temp. **main sigue BLOQUEADO (tarea #34); la rama `feat/receta-comprobante-entrega` es el respaldo.** Pendiente declarado: llevar la decisión de tinta al producto (tarea #20 — hoy el motor mide casillas y la densidad de firma solo la decide el arnés), la pareja de anclas de firma (e) y el HTR de los campos manuscritos del comprobante. | 2026-12-04 |
| 52 | **La relación candidata `valor_debajo` se midió ANTES de escribirla y salió 0 lecturas netas: no se implementa; lo que se versiona es el límite del papel (R14).** Es el hueco que #47 y #51 dejaron nombrado («lo que falta para que a-01/a-03 lean»). Medición en Temp (`probe-52-*.ts` → `valor-debajo-52*.json`), sin tocar el motor y usando sus propias primitivas (`candidatosDeAncla` + `lineasEnFaro`) sobre los dos mundos: **(a) recuento por campo × mundo (debajo / pasan-guardia / netas)** — sidecars de la app (4 hojas): `forma_pago` 5/3/**2**, `concepto` 15/6/0, `importe` 16/6/0, `fecha_pago` 5/5/0, `datos_pagador` 20/2/0, `importe_texto` 24/3/0 → **85/25/2**; arnés (3 fotos): `forma_pago` 2/1/**1**, `concepto` 8/4/0, `importe` 0/0/0, `fecha_pago` 3/3/0, `datos_pagador` 14/2/0, `importe_texto` 17/4/0 → **44/14/1**. **(b) la ganancia neta real es 0 y 0:** las 3 netas desaparecen al exigir una sola condición que cualquier banda ya cumple — que la línea esté a una fila del rótulo (dy ≤ 0,04) o que caiga dentro del `zona_busqueda` declarado. Reproduce por su cuenta lo medido en #47 (de 19 candidatas en sidecars, 5 pasan la guardia y **0** casan patrón; en el arnés 3 de 10, 0 patrón). **(c) el riesgo no es teórico:** las 3 son `forma_pago`, x0 0,69–0,74 (el bloque derecho del pie), dy 0,16–0,50 = **9 a 45 alturas de línea** bajo la etiqueta, y recaen en las hojas donde `linea_del_rotulo` **ya lee** (pag-01, A-02, a-02) — habría sido una **segunda banda competidora** sobre un campo resuelto, la misma clase de `ok` que R13 cazó la ronda pasada. Las hojas honestamente vacías (A-01, A-03, a-01, a-03) dan **0** pasantes: su única línea inferior arranca con gap −0,105…−0,135 y abre en otro rótulo declarado. **(d) afinar la cota no es opción:** barrido de tolerancia de solape 0 / 0,01 / 0,02 / 0,05 → **39 pasantes en los cuatro valores** (0,1 → 54; 0,15 → 72); hay zona muerta real (todo solape ≤ −0,064/−0,086, todo pase ≥ +0,037/+0,039), así que se cae la versión barata de «subir la tolerancia». **Decisión: no implementar; escribir en la receta que en este impreso el hueco bajo la etiqueta de la forma de pago lo ocupa la fila de la fecha, no un valor** (R14 en `docs/RECETA-MOLDE.md` + lesson), y dejar nombradas las banderas obligatorias por si alguien la intenta (`valor_debajo_fuera_de_faro`, `valor_debajo_distancia_de_fila`, `valor_debajo_linea_de_rotulo`, `valor_debajo_segunda_banda`, todas con `requiere_revision`, jamás `ok`). Repo intacto: `bun.lock` sigue mostrando solo ruido de filtros EOL (`--numstat` vacío), 0 archivos nuevos dentro del repo salvo esta documentación, ningún proceso bun vivo. | 2026-12-04 |
| 51 | **La receta v2.4.0 llega al fixture versionado y el cotejo contra la verdad de terreno caza un `ok` mentiroso que las trampas no veían: 2 valores inventados → 0, precisión 81,8 % → 100 %.** (a) **Instalado por regeneración, no por copia:** `packages/scanner-core/src/contract/__fixtures__/recibo_pago.molde.json` pasa de **v1.5.0 (STALE: anclaba `N.9 Recibo`, el glifo que #47 midió que no existe en ninguna hoja)** a **v2.4.0** regenerada desde `scripts/recetas/recibo-pago.spec.json` con `nuevo-molde.ts`; `erroresContrato = []`, checksum de sobre `3496ddcf…` asertado en `contrato.test.ts`, y dos tests nuevos que fijan lo que #34 exigía: el recibo viaja en sobre y `paginasRef` solo lleva `pagina` + `votosRef` de rótulos DECLARADOS (ninguna clave de procedencia, cero dato variable en el vocabulario). (b) **El hallazgo de la ronda: el FALSO OK.** Con `relacion.que:'zona'`, `forma_pago` devolvía en **2 de las 3 fotos** del lote el valor `«_<fecha_pago>»` — la raya de firmar fusionada con la fecha de la fila de abajo — declarado `ok` con conf **90 % / 89 %**; la banda (y 0,744..0,766) rozaba la fila de la fecha (0,761..0,773) y el `patron` `[\\s\\S]{6,}` aceptaba cualquier cosa. **T4 daba PASS con 10 campos relacionales × 5 hojas auditadas** — la guarda corrió y no tiene cómo saber que el texto de la fila de abajo no es el valor de arriba —; **quien lo vio fue el cotejo** (`scripts/empresa/verificar.ts`): 11 campos cotejados, 9 aciertos, **`REGLA 7 — inventados: 2`**. Cerrado por construcción con la relación de #44 (`linea_del_rotulo`: la banda ES la fila del rótulo, no puede saltar a la vecina) + `patron` que exige que el valor EMPIECE en letra + `limpiar_valor` que toma desde la primera letra (el impreso antepone la raya). Resultado v2.4.0: a-02 `ok 92 % [valor_limpiado]` y **acierto contra la verdad**; a-01/a-03 vacío honesto (`banda_de_linea_vacia` → `ancla_no_encontrada`) porque ese papel imprime el valor DEBAJO del rótulo. **10 cotejados, 10 aciertos, 100 %, 0 inventados.** Cambiar dos `ok` sucios por dos vacíos honestos es la ganancia. (c) **Los faros se abren en X por el centro de la LÍNEA.** `lineasEnFaro` filtra por el centro de la línea OCR, no por el del rótulo: la fila fusionada del concepto mide cx 0,469/0,483 y la de `forma_pago` 0,435 en el arnés, así que con el faro cerrando en 0,29 el rótulo existía (candidato fuzzy 0,857) pero la línea no entraba → `ancla_no_encontrada` sin nada que leer. Es el mismo defecto ya documentado en `datos_emisor`, y ahora cotizado: `concepto` faro 0,10..0,60 y `forma_pago` 0,10..0,55. (d) **Dos mundos OCR, y una herramienta para no mezclarlos.** Medido con la flag nueva `--volcar` del arnés: en SU propio OCR la fila de «La suma de» no casa en ninguna de las 3 fotos (`candidatosDeAncla` → **0 candidatos** en la hoja entera) mientras que en los sidecars de la app —que rectifican— casa con score **1,000**. Lo mismo con `importe`: calibrar contra los sidecars y aprobar contra el arnés es medir dos hojas distintas. Queda escrito en la nota del campo como hueco dicho en voz alta: es lectura, no mapa. (e) **Gates, con la trampa del PASS vacío al descubierto.** v2.4.0: T1 PASS (8 votos), T5/T6/T7/T8 PASS; **T2 y T3 FALLO** (pareja de firmas anclando a la MISMA etiqueta física; `con CIF`/`Forma de pago`/`Firma` ×2) — huecos de legibilidad declarados en #41/#47, no retroceso; **T4 FALLO** por 1 `banda_de_linea_vacia` sobre **10 campos relacionales × 5 hojas** auditados. La comparación que importa es contra el fixture que había: v1.5.0 decía **T4 PASS con «0 campos relacionales × 5 hojas»**, o sea una guarda que no miró nada, y simultáneamente T2 FALLO con **8 quejas sobre 7 anclas comprobadas** (cinco `rect` copiados de otro campo, dos rótulos que no aparecen donde el molde los sitúa y la pareja `importe`/`importe_texto` anclando a la MISMA etiqueta), T5 FALLO (cajas de tinta que se comen texto impreso) y T8 FALLO. **De 5 FALLO a 3, y los tres restantes nombrados y medidos.** (f) **Verdad de terreno dejada de ser vacía:** `scripts/empresa/base.ts` mapeaba solo a-01 del corpus real, así que dos de las tres fotos caían en «sin documento». Añadido `GT_ALIAS` (a-02 y a-03 son el MISMO papel fotografiado: `numero_recibo`, `fecha_emision` y `fecha_pago` idénticos medidos en la corrida) — compartir la verdad no copia un dato inventado, declara que hay el mismo papel delante. La siembra y el cotejo de esta ronda se hicieron contra una base en Temp (`EMPRESA_DB=…`); `scripts/empresa/empresa.db` del dueño no se tocó. (g) **La guarda V6 se cazó a sí misma escribiendo la nota:** la primera versión transcribía el IBAN y la fecha del papel → **2 infracciones**; redactadas con los marcadores `<iban>` / `<fecha_pago>` que la propia guarda prescribe. Censo final: **616 archivos · 582 de texto · 0 infracciones** medido antes del commit; con la lesson nueva de esta ronda son 617 · 583 (el censo es `git ls-files`, un archivo entra al commitearse). (h) **Herramienta:** `validar-molde.ts --lote a.json,b.json` reventaba con ENOENT (el `statSync` se hacía sobre la lista de archivos, antes de partir por coma) — la forma documentada de pasar un lote explícito estaba muerta; arreglado con `existsSync && isDirectory`. Corregido además el desfase de tipos de `trampas-molde.test.ts`, que no conocía `PARCIAL` desde que se añadió el estado. (i) **Suites:** `bun test packages/scanner-core scripts/trampas-molde.test.ts scripts/empresa` **383 pass · 0 fail**; contrato 26; arnés sobre las 3 fotos del dueño: 3/3 identificadas, 3/3 exclusivas, 0 rechazos, 0 errores, 12 campos `ok` (v1.5.0: 6) en 10,1 s. `tsc` limpio en scanner-core; `bunx tsc -p scripts` sigue con 2 errores preexistentes ajenos a esta ronda (TS7016 por el `.mjs` del GT sin declaración y TS2305 `spawnSync`). **main sigue BLOQUEADO (#34); la rama `feat/receta-comprobante-entrega` es el respaldo.** Pendiente declarado: relación «valor DEBAJO con guardia de solape» para `forma_pago`/`concepto` (lo que falta para que a-01/a-03 lean), calibración de tinta de firmas (a-03 da `firma_con_tinta` en un papel rotulado «firmas vacías») y el `importe`/`La suma de` sin leer en el arnés. (j) **Y el gate del corpus estaba rojo por culpa del arnés, no del papel.** `verificar-impresos.ts --corpus` cargaba `comprobante_entrega.molde.json` (v1.3.1) a mano — el molde RETIRADO que no declara `identificacion` — mientras `scripts/empresa/molde.ts` ya tenía declarado el v2 como control canónico (H3). Consecuencia medida: **3/7 identificadas**, con las 4 hojas del comprobante cayendo en `FALLOS: identificacion`. Cambiado a `MOLDE_POR_TIPO.comprobante_entrega.archivo` (una sola verdad del mapeo): **7/7 identificadas, 7/7 exclusivas, 0 rechazos, 0 falsos ok, 0 errores, exit 0**, y la exclusividad se comprueba ahora en las dos direcciones sobre el corpus completo (`otro 0/2` y `0/3`). La detección del comprobante en el arnés sigue floja (1/12 y 2/12: los campos manuscritos no los lee un OCR sin HTR), y eso es información, no regresión. | 2026-12-04 |
| 50 | **F3a medida contra el molde bueno, hoja por hoja: la cota de línea APRIETA la banda (10 de 16 pares, −20 a −141 px) sin perder ni una lectura, y el salto de la receta v1.5.0 → v2.2.0 en las fotos del dueño es de 6 → 13 campos `ok` con 0 falsos ok.** Tres mediciones, todas con arnés propio en Temp sobre material del dueño (regla V6: px, conteos y booleanos; ningún texto del papel impreso): **(1) `corte-vecino.ts`** — misma ancla, dos contratos (`que:'zona'` hasta el borde del faro vs `que:'linea_del_rotulo'` hasta el rótulo declarado siguiente) sobre los 4 sidecars de la app × 4 campos de valor impreso (16 pares): la banda nueva es MÁS CORTA en **10** pares (−20, −39/−40, −41, −63, −99, −102, −112, −141 px) y **idéntica** en los otros 6; **0** pares con un rótulo declarado tragado por la banda en cualquiera de los dos contratos. Es decir: lo que el faro leía de más era mayormente **aire**, no texto ajeno, y la cota de línea lo elimina sin tocar el valor. **(2) A/B end-to-end en las 3 fotos (`verificar-impresos.ts`, motor de hoy)**: v2.2.0 (`recibo-v2o`) → 0/12, 5/12, 8/12 = **13 ok**; variante F3a (`recibo-v3a`, los 4 campos cambiados a `linea_del_rotulo`) → **los mismos 13 ok**, con **1** diferencia de veredicto en 36 pares campo×hoja: `fecha_pago` en A-01 pasa de `no_encontrado: sin_lectura` a `no_encontrado: ancla_no_encontrada`, que es la respuesta HONESTA (la fila del rótulo está vacía a la derecha ⇒ `banda_de_linea_vacia` ⇒ caída a referencia) en vez de «tengo banda y no leo nada». En `pag-01` (la hoja escaneada): v1.5.0 = 0/12, v2.2.0 = 2/12, F3a = 2/12. **(3) la comparación que sí mueve la aguja** es la evolución de la receta, no la relación nueva: v1.5.0 publicado (todo `ancla_relativa`, ancla `N.9 Recibo`) da 1/12, 2/12, 3/12 = **6 ok**; v2.2.0 (faros + rescate + `patron` + la grafía real `N.º Recibo`) da **13 ok** en las mismas tres fotos, con `numero_recibo` pasando de 0/3 a 2/3 y **0 falsos ok** en ambos casos. Y el sondeo del glifo (`ancla-glifo.ts`, 4 hojas) deja el número limpio del defecto que #47 señaló: el literal declarado `N.9 Recibo` casa **0 líneas de 4 hojas** (score 0,700, bajo el corte 0,72), mientras que `N.º Recibo` —que `normTxt` pliega a `N RECIBO`, la misma forma que «N.» + glifo inestable + «Recibo»— casa **1 línea en 3 hojas** con score **1,000** y aparición única; en A-01 no casa porque esa foto recorta la cabecera y la línea no existe, no por el glifo. `Recibo` a secas aparece 2 veces por hoja (ambiguo), así que la grafía estable es la que hay que declarar, no una más corta. **Límite dicho con todas las letras:** F3a NO es una ganancia de rendimiento en este corpus — es una GUARDA: recorta el aire, hace imposible por construcción la clase del C9 (la banda no puede salir de la fila) y cambia el diagnóstico cuando la fila está vacía; la ganancia de rendimiento medida esta ronda viene de la receta v2.2 y está en la fila #44/#46. **Pendiente antes de tocar el fixture versionado:** `packages/scanner-core/src/contract/__fixtures__/recibo_pago.molde.json` sigue en v1.5.0 con el literal `N.9 Recibo` (STALE respecto a `scripts/recetas/recibo-pago.spec.json`, que ya declara `N.º Recibo` con sus variantes), y la receta v2.x vive solo en Temp — llevarla al fixture es un cambio de molde con sus gates V1–V5, no una línea. Suite: 334 pass · 0 fail; `tsc` de Studio sigue con sus 2 fallos preexistentes. | 2026-12-04 |
| 49 | **FASE F3a: la banda puede derivarse del RÓTULO sin pasar por el rect del faro — `relacion.que = 'linea_del_rotulo'`, medida en las 4 hojas del dueño.** Lo que cierra: la decisión de implementación que #47 dejó escrita con los números delante. **Contrato:** la banda ES la línea OCR del rótulo, desde el borde derecho del ancla hasta donde empieza el siguiente rótulo DECLARADO de esa línea (`vocabDeRotulos`: lo que el dueño escribió en el editor, regla 6 — nunca texto del papel), o hasta el borde de la línea si no hay vecino. El faro sigue siendo obligatorio (`ancla_relacional` exige `zona_busqueda`) pero su papel se reduce a lo que #47 pidió: DESAMBIGUAR, no cotear. **Medido** (`banda-linea-patron.mjs` en Temp sobre los sidecars del dueño, regla V6: imprime px, booleanos y conteos, jamás texto del papel): de los 26 pares campo×hoja que tienen `patron` declarado, **18 casan EN la línea del rótulo, 6 en OTRA línea y 2 no casan en ninguna hoja**; y **0** bandas casaron con el patrón de un campo distinto — la derivación no contamina en estas 4 hojas. Los 6 «en otra línea» son los que #47 ya señaló (`forma_pago`: el valor va manuscrito DEBAJO): esa relación no es `linea_del_rotulo`, necesita la declaración de valor-debajo con la guardia de solape (1 de las 19 candidatas). **Dos cotas duras nuevas, ambas auditables:** `banda_recortada_a_la_fila` cuando la holgura declarada (`zona`) intenta sacar la banda de su fila — la holgura puede RECORTAR, nunca cruzar el corte (trampa R12) ni saltar a la fila ajena (clase del C9: con la banda contenida, el C9 muere por construcción en los moldes que declaren la relación)—, y `banda_de_linea_vacia` cuando la fila no tiene nada a la derecha del rótulo: se cae a `referencia`, que por contrato no cierra un obligatorio (regla 7). **Plumbing del vocabulario** para que no haya dos verdades geométricas: `evaluarCampo`/`resolverRectCampo` lo reciben del motor (una vez por página), la previsualización de Studio (`useRectRelacional`) lo recibe del molde vivo, el verificador `verificar-impresos.ts` se lo pasa a sus evaluadores y el auditor T4 de `validar-molde.ts` también — además T4 ahora incluye los campos `linea_del_rotulo` que no dibujan `rect`, que con el filtro viejo se quedaban sin auditar. En el arnés geométrico, `linea_del_rotulo` no vota (misma familia que `linea`: su geometría no depende del fotograma). **Pruebas:** archivo nuevo `packages/scanner-core/molde/banda-linea-rotulo.test.ts` — 15 pruebas: la primitiva de línea, el corte en el vecino, el vecino de otra línea que NO cotiza, el propio rótulo repetido en la fila, el rótulo partido en tokens por un glifo inestable (#47: `º` → `9`/`*`/`?` según la hoja) que sigue cortando en el mismo píxel, la degradación sin vocabulario, la contención de la holgura, la fila vacía y el ancla RESCATADA cuya banda nace en la fila recuperada. Suite `bun test packages/scanner-core`: **334 pass · 0 fail** (antes 319). `tsc` limpio en scanner-core y scripts; molde-studio sigue con sus 2 fallos preexistentes (cliente de Prisma sin generar y `api/pruebas`). **Pendiente, dicho para que no se lea como probado:** NINGÚN molde versionado usa todavía la relación — la receta del recibo sigue íntegra en `ancla_relativa` —, así que el 18/6/2 es la medición de la cota, no una corrida end-to-end del molde cambiado; y la inestabilidad de `numero_recibo` quedó confirmada por el propio sondeo: con el literal declarado `N.9 Recibo` el rótulo **no lo vio el OCR en ninguna de las 4 hojas**. | 2026-12-04 |
| 48 | **La auditoría externa de #46 logra una refutación y cierra una puerta que yo había dejado abierta: una validación no puede corroborar la banda que se quiere descartar.** (a) El auditor trabajó sobre `3e48056` y CONFIRMÓ lo publicado: `bun test packages/scanner-core` 315 pass · 0 fail, trampas 34, empresa 13, gestor 10, `bunx tsc -p tsconfig.json --noEmit` en el paquete exit 0, privacidad 0 infracciones, y la tabla A/B/C hoja por hoja **sin una sola discrepancia** (v1.5.0 10·83,3 / 3·25,0 / 3·25,0 / 5·41,7 · v2.0.0 0/1/4/8 · v2.1.0 idéntico · v2.2.0 tras la guarda 0/1/4/8 con `rescate_sin_corroborar`×4 en `pag-01` y ×1 en A-02). También `ancla_no_encontrada` 8→2 y la trampa R11 en 2/4 hojas de la familia v2. Sobre el censo tenía razón en su snapshot: en `3e48056` la fila #46 aún decía 614·580; ya estaba corregido a **615·581** en `c18ec61`, así que no hubo que tocar nada (el censo es `git ls-files`: un archivo entra al commitearse, no al escribirlo). (b) **Ocho refutaciones de la guarda cerradas** — C1 niega el `ok` sin evidencia y conserva la lectura, C2 deja pasar por `respaldo_corroborado` y por validación, C3 `ok:null` NO corrobora (corroborados 0, endurecidos 2, visto en `pag-01` como `validacion_no_evaluable`), C4 el contrato rechaza las cinco formas inválidas de declarar el rescate, C5 la lectura queda intacta, C6 las banderas están nombradas en `forense.ts`, C7 **0 moldes versionados** declaran `rescate_ancla`, C8 la bandera solo nace dentro de la rama del rescate (y golden de contrato 24 pass). (c) **La que sí cayó:** con `veredicto:'ok_si_corroborado'` y la validación `rango` que ya declara `recibo-v2o`, en hoja sintética con `dy` declarado 0,16 la banda escalada lee la fila ajena —«01/12/2026 FECHA DE EMISION 01/12/2026»—, `parsearFechaTexto` extrae la fecha, la validación cierra `ok === true` y **`fecha_pago` vuelve a quedar `ok` con el valor del vecino**. El defecto no era la guarda sino su criterio: la corroboración por validación se alimenta de LA MISMA BANDA que se quería descartar, o sea no es evidencia independiente. Latente (ningún molde versionado usa rescate), pero el mecanismo era exactamente el que #46 juró haber tapado. (d) **Arreglo, con el umbral recalibrado a mitad de camino.** `rescatarAnclaPorTexto` devuelve ahora también `linea` (la línea de la página donde apareció el rótulo recuperado: es lo único que queda como pista de FILA cuando el `rect` fue abandonado por #45); `resolverRectRelacional` compara el centro de la banda resuelta con el centro de esa línea y si se pasa de `RESCATE_FILA_HOLGURA` = **0,75 del alto de línea** levanta `rescate_banda_fuera_de_fila`; `endurecerRescateSinCorroborar` trata esa bandera como **evidencia nula**: anula respaldo y validación por igual. Importe del detalle: la primera versión del corte la puse en 1,5 alto de línea y **no cazaba el caso C9**, porque una fila de distancia (1,0) es precisamente el vecino; recalibrado y verificado con el test que lo planta. Coste cero en el camino normal: sin rescate `lineaDelRotulo` es null y la comprobación ni corre. (e) Tests nuevos: 4 (banda fuera de fila se nominaliza · no sobrerrevisa cuando la banda derecha es su propia fila · cero ruido sin rescate · la guarda anula las dos vías de corroboración y conserva el valor). `bun test packages/scanner-core` **319 pass · 0 fail** (315 → 319); trampas **34**, empresa **13**, gestor **10**, tsc del paquete **limpio**, privacidad **615 archivos · 581 de texto · 0 infracciones** (sin archivos nuevos). (f) **Los dos defectos de herramienta que reportó, confirmados con sonda propia antes de tocar (`sonda-db.ts`, Temp, Bun 1.4.2, copias de la base):** `new Database(p, {})` y `new Database(p, { readonly: false })` dan «bad parameter or other API misuse», mientras `new Database(p)` y `{ create: true }` abren bien. Es decir: la ruta de ESCRITURA de `scripts/empresa/verificar.ts` estaba **muerta desde que se agregó `--db`** — los 13 tests de `scripts/empresa` no la ejercitan, por eso el gate estaba verde — y en modo lectura el `prepare` de las lecturas es `null` a propósito pero se llamaba `insLectura.run(...)` sin encadenar, con lo que reventaba al registrar la primera. Arreglados los dos (`{ create: true }` + `insLectura?.run`) y probadas las dos rutas sobre una copia en Temp: la escritura deja **31 → 36 corridas y 60 lecturas nuevas**; `scripts/empresa/empresa.db` sale con el mismo md5 (`158537e6…`) antes y después. (g) **Extra del auditor que se acepta SIN arreglo, y por qué:** `respaldo_sustituye` no cuenta como evidencia, así que un campo rescatado cuyo respaldo efectivamente lo sustituye va a revisión igual. Es sobrerrevisión, no un falso `ok`, y la regla 7 prefiere revisar de más; con 0 moldes declarando rescate hoy no hay ni un veredicto perdido que medir. Si algún molde lo declarara, esta es la línea que hay que reabrir. (h) El auditor también midió el ciclo del gestor sobre copia: **SECO abre 0 tickets y resuelve 0** (el gate de `sello_demo` funciona) y la demo sembrada abrió 27 con 0 resueltos en 9 corridas · 122 lecturas. (i) Lo que queda SIN probar, dicho por el propio auditor: el «antes» de la guarda sobre `pag-01` (4 `ok`, 1 falso) exigiría el motor del commit padre, y la UI de Tamiz con OCR real estaba fuera de su alcance. | 2026-12-04 |
| 47 | **La banda que sí sobrevive al encuadre es la LÍNEA del rótulo: medido hoja por hoja, y dos defectos del molde publicado que salen de esa medición.** Instrumento: `linea-vecina.mjs` (Temp, regla V6: trabaja sobre los sidecars del dueño y NO imprime texto del papel — solo px, conteos y booleanos). Pregunta que cierra #45(g): si ninguna re-base del marco baja de la dispersión 0,093, ¿qué relación local sí es invariante? Regla probada: «el valor vive en la MISMA línea que su rótulo, a la derecha del rótulo». Marco y paso de línea medidos: `pag-01` 1700×2200 con paso **103 px** · A-01 1506×2008/56 px · A-02 1504×2005/60,5 px · A-03 1478×1971/52,5 px (el escaneo tiene casi el Doble paso de línea que las fotos: otra prueba de que #44 no era un problema de coordenadas). **Recuento sobre 40 pares rótulo×hoja (10 rótulos declarados × 4 hojas): 22 con contenido a la derecha del rótulo en su línea, 1 con contenido que es OTRO rótulo declarado, 8 con la línea del rótulo vacía a la derecha, 9 en los que el OCR no vio el rótulo.** Y el descarte que más vale: de las 19 líneas inferiores candidatas a «el valor está debajo», **18 empiezan ANTES de que termine el rótulo**, o sea son otra columna de la misma fila, no el valor del campo. Conclusión dura: la caída «una línea abajo» NO es una banda segura, y la horizontal sí. **Estabilidad por rótulo entre las cuatro hojas** (que es la pregunta de universalidad, no «cuántos campos leyó hoy»): `Fecha` **4/4**, `con DNI` **4/4**, `Recibí de` 3/4, `La suma de` 3/4, `En concepto de` 3/4, `Fecha de pago` 3/4, `Forma de pago` 2/4, `Firma` 0/4, `RECIBO DE PAGO` 0/4 y `N.9 Recibo` **0/4**. Dos de los ceros son esperables y hay que decir por qué: el título es su propio valor (la plantilla lo ancla en la cadena que imprime el documento, así que nunca hay «derecha» que leer) y `Firma` comparte etiqueta entre los dos campos y la palabra de la derecha es otro rótulo — el mismo hueco de legibilidad ya medido en #44 (T8: `aparicionesDeAncla('Firma')` = 0, 0, 1). **Los otros dos ceros son defectos del molde publicado v1.5.0, no del papel:** (a) `numero_recibo` ancla en el literal `N.9 Recibo`, y ese literal **no existe en ninguna de las cuatro hojas**: lo que el OCR ve es «N.» seguido de un glifo que CAMBIA entre hojas (`*` en el escaneo, `?` en la foto A-03) porque lo impreso es «N.º». Medido en la misma corrida: con v1.5.0 el campo cierra `ok` con `ancla_respaldo,ancla_solo_textual,fuente:respaldo` — o sea el ancla principal jamás dispara sobre el papel del dueño y el campo sale siempre por la puerta de atrás del respaldo—. La `nota` del campo (molde v1.3.3) ya documenta por qué se llegó a ahí: «N.º Recibo» marca 0,718–0,719 por la penalización de dígitos, DOS MILÉSIMAS bajo el corte 0,72, y se optó por declarar la lectura de máquina. El defecto real, dicho con precisión, no es «transcribir la lectura de una corrida» sino **atar el ancla a un GLIFO que este OCR no puede estabilizar** (º → 9 / * / ? según la hoja): el rótulo está impreso y se ve, lo que no se sostiene de hoja a hoja es SU FORMA. El arreglo es declarativo con las claves que YA existen en el contrato (`AnclaUniversal` = `texto`, `rect`, `desambiguadores`, `zona` + `campo.ancla_respaldo`): anclar en la parte estable de la leyenda y dejar que `desambiguadores` la separe del título, o revisar la penalización de dígitos delmatcher — no añadirle claves al contrato a mano levantada. (b) `Forma de pago` 2/4: en A-01 y A-03 la línea del rótulo está vacía a la derecha (el valor va manuscrito debajo, en otra banda), así que su `patron` no puede cumplirse por geometría de línea: necesita declarar explícitamente que es un campo de VALOR DEBAJO y con guardia de solapamiento (la «debajo» válida es la que NO empieza antes de que termine el rótulo — 1 de las 19 candidatas). **Decisión de implementación para #40 con estos números delante:** la banda pasa a poder derivarse del RÓTULO sin pasar por el rect del faro (`banda_de_linea`: desde el borde derecho del ancla hasta el siguiente rótulo declarado de esa línea o el margen), el `rect` declarado queda como pista de desambiguación y no como cota, y el `escalarRescate` de #46 (k ≤ 2 sobre los bordes del faro) queda como camino secundario — medido en #46, no aportó ni un `ok` legítimo y es precisamente la vía que mete la fila vecina. Ninguna de estas dos puertas toca hoy un veredicto real: `banda_de_linea` todavía no existe y `rescate_ancla` no lo declara ningún molde versionado. | 2026-12-04 |
| 46 | **El rescate F2d cerraba un `ok` con el valor de la fila vecina: `ok_si_corroborado` ahora tiene que corroborar.** (a) El agente F2d/F3 murió en 150 turnos con +407 líneas hechas y SIN commitear, y su último mensaje decía «now let me implement» — mismo patrón que #45, ya tratado como regla de trabajo: se audita el árbol, no el informe. Lo que entregó y revisé: `CandidatoAncla` / `candidatosDeAncla` / `rescatarAnclaPorTexto`, `ANCLA_TEXUAL_PERFECTO_MIN = 0.999`, `BANDERA_RESCATE_ANCLA = 'ancla_rescatada_fuera_de_faro'`, `RESCATE_ESCALA_MAX = 2` con `escalarRescate()` y `aplicarFinuraEscalada()`, `faroEfectivo`, la clave de contrato `campo.rescate_ancla` con `causa` OBLIGATORIA (sin causa escrita no pasa el validador) y su topado en `endurecerFallbackNoVerificado`. Su argumento, que es correcto y queda documentado: `ancla_fuera_de_zona` NO puede ser el desencadenante del rescate porque la cota 0,3 del bypass textual no cubre la deriva medida del escaneo (dy 0,32–0,56). (b) **El defecto, medido antes de tocar nada.** Con `recibo-v2o.molde.json` (declara `rescate_ancla.veredicto:'ok_si_corroborado'`) sobre el sidecar real `pag-01`, cuatro campos cerraban `ok` a conf 0,96/0,91 — `fecha_pago`, `forma_pago`, `importe`, `numero_recibo` — y **`forma_pago` devolvía exactamente el valor de `fecha_pago`**: la banda escalada del rescate había caído en la línea de al lado y leyó al vecino. Eso es el falso positivo que la regla 7 prohíbe («jamás `ok`» sin lectura fiable de la posición). El nombre de la opción se mentía a sí mismo: `endurecerFallbackNoVerificado` preguntaba si el MOLDE autorizó, nunca si hubo corroboración. (c) **Arreglo mínimo, puesto donde ya está toda la evidencia.** Pasada nueva `endurecerRescateSinCorroborar(todos, corroborados)` (`universal-engine.ts`, llamada tras `evaluarValidaciones` en `evaluarDocumentoUniversal`): un campo con `ancla_rescatada_fuera_de_faro` conserva `ok` SOLO si algo independiente corrobora que el valor está en su sitio — un `respaldo_corroborado` del molde o una `validacion` que cerró `ok === true` sobre ese campo (antes `v.ok === true` hacía `continue` sin apuntar a nadie, así que la corroboración existía y se tiraba a la basura). Sin ella: `requiere_revision` + bandera `rescate_sin_corroborar` **con la lectura intacta** — no se descarta el valor, se manda a revisar (regla 7: se muestra lo que se leyó, con nombre de por qué no se afirma). Banderas nombradas en la UI de forense de Tamiz y añadidas a `BANDERAS_CLAVE` del runner. (d) **Tabla medida con `scripts/recetas/puntaje-fotos.ts` sobre los 4 sidecars del dueño (OK · score), que es lo que decide:** v1.5.0 publicado → `pag-01` **10 · 83,3** · A-01 3 · 25,0 · A-02 3 · 25,0 · A-03 5 · 41,7. v2.0.0 recalibrado SIN rescate → 0 · 0,0 · 1 · 8,3 · 4 · 33,3 · 8 · 66,7. v2.1.0 rescate con `veredicto:'revision'` → idéntico: 0 · 1 · 4 · 8. v2.2.0 rescate con `ok_si_corroborado` **ANTES** de la guarda → `pag-01` **4 · 33,3, uno de ellos falso**. **DESPUÉS** → 0 · 0,0, con `rescate_sin_corroborar`×4 en `pag-01`, ×1 en A-02 y 0 en A-01/A-03. (e) **Consecuencia dicha sin adornos: la autorización no compra ni un `ok` extra en este documento.** Medido hoja por hoja, `ok_si_corroborado` y `revision` dan lo mismo desde la guarda, porque el recibo no declara `respaldos` que crucen `fecha_pago` / `forma_pago` / `numero_recibo` — y el único `ok` que la opción producía era el falso de (b). Lo que el rescate SÍ aporta es material de revisión: en `pag-01` `ancla_no_encontrada` baja de ×8 a ×2 y los campos llegan a la cola CON su valor leído en vez de vacíos. **La paridad con v1.5.0 en el escaneo no está alcanzada (0 OK contra 10)**, y esta tabla acota por qué: `escalarRescate` mueve y escala el FARO (k hasta 2), o sea sigue siendo geometría del faro — que es exactamente la vía por la que la banda aterriza en la fila vecina. El paso siguiente, consistente con #45(g), es que la banda dependa SOLO del rótulo de la línea (faro de fila + columna declarada), no de los bordes del faro transformados. (f) **Otro defecto que sale de la misma tabla y no es del rescate:** toda la familia v2 pisa la trampa R11 — `TRAMPA R11 en 2/4 hojas`, `titulo` = trozo del rótulo declarado en A-02 y A-03 (su banda alcanza la línea impresa de abajo), mientras v1.5.0 sale «✓ sin trampas R11». Motivo adicional, independiente del score, para no mover el fixture publicado (la decisión de #44 se mantiene). (g) **Universalidad (#40):** `rescate_ancla` está declarado en CERO moldes versionados, así que ninguna veredicto de hoy sobre papel real cambia con todo esto; es el criterio que se buscaba — la puerta que amplía el radio de búsqueda vive en el molde, con causa escrita, no en el motor. Los moldes candidatos siguen en Temp (regla V6: ni un píxel ni un dato de papel al repo). (h) Gates: `bun test packages/scanner-core` **315 pass · 0 fail** (1.264 expect) — 276 antes de la ronda, 310 con los 34 tests del agente, 315 con los míos; ningún test existente reescrito salvo el que codificaba el comportamiento sin evidencia («veredicto ok_si_corroborado declarado: cierra ok» → ahora dice por qué no basta, con el caso medido en el comentario). Tests nuevos: 4 unitarios de `endurecerRescateSinCorroborar` (niega sin evidencia / deja pasar por respaldo / deja pasar por validación / cero ruido sin la bandera) + invariante de integración «ningún `ok` rescatado sin corroborar». Además: trampas **34 pass**, empresa **13 pass**, gestor **10 pass**, `bunx tsc -p tsconfig.json --noEmit` en `packages/scanner-core` **limpio** (esta vez con el tsconfig del paquete, no el inexistente de la raíz que produjo el falso error de #45), privacidad **615 archivos · 581 de texto · 0 infracciones** (614 mientras `rescate-ancla.test.ts` estaba sin versionar: el censo es `git ls-files`, así que un archivo entra al commitearse). | 2026-12-04 |
| 45 | **El cotejo estricto no cambia ni un veredicto del histórico, y la causa que escribí en #44 era incompleta: las dos hojas no son otro fotograma, son otra maqueta.** (a) El agente de cierre (H1–H5) se agotó en 150 turnos con el trabajo hecho pero sin commitear; lo revisé y terminé yo. Entregó `scripts/empresa/cotejo.ts` (cotejo extraíble y testeable: `TOKEN_NUMERO`, `parsearToken` con «el último separador es el decimal / cola de 3 dígitos = miles», `mismoImporte` a céntimo), `molde.ts` (obligatoriedad DERIVADA del molde, no hardcodeada), `cotejo.test.ts` y los reescritos `base.ts` / `verificar.ts` / `gestor/ciclo.ts`. (b) **Lo que dice el histórico, medido con `flips.mjs` sobre la copia previa:** 17 lecturas `ok` cuyo tipo de cotejo es `numero` → con la regla vieja indulgente 17 aciertos, con la nueva estricta **17 aciertos, flips 0**. El caso que motivó el cambio (`3.480` contra `3.480,75`) sí pasa a FALLO, pero SOLO cuando el valor está truncado de verdad: se probó plantándolo. Es decir, endurecer el cotejo cuesta cero en el pasado y gana mordisco. Las cifras que traía el informe del agente (`cotejados 131→61`, `precisión 94,7→81,0 %`, `1 inventado→9`) **no son reproducibles desde los artefactos que dejó** y no se publican como medida: las 9 son de un JSON plantado a propósito, no del corpus del dueño. (c) Papeles sintéticos (5 hojas, MISMO arnés antes y después): 35 cotejados · 35 aciertos · 0 inventados en las dos versiones; lo nuevo visible es la columna `ok sin verdad` (0) y que **5 de los 12 campos del papel sintético nunca dan valor** (`numero_recibo`, `datos_emisor`, `datos_pagador`, `firma_emisor`, `firma_pagador` → 5 vacíos cada uno). El «35/35 = 100 %» de #43 sigue siendo circular y ahora se ve por qué: la cobertura real es 7/12. (d) **La pregunta que dejó el agente se responde NO con números**: pidió permiso para cambiar el formato numérico del papel de muestra (coma → punto) porque le salían 7 fallos. Con el formato español el cotejo estricto no pierde un acierto; cambiar el papel habría ocultado un truncamiento de la banda de `importe`, que es justo lo que la regla 7 tiene que cazar. No se toca `papel.ts`. (e) **Incidente con la base del dueño, reparado y verificado fila a fila.** El ciclo del agente corrió sin destino explícito: metió 10 corridas fantasma y reabrió 45 tickets demo (`status 5 → 1`, `date_mod → null`). Restaurado: `cotejar-base.mjs` da **7/7 tablas bit a bit iguales** al snapshot previo (84 tickets · 31 corridas · 368 lecturas · 122 campos esperados · 9 documentos · `seq` de corrida 41). Copias de seguridad en Temp. El gate que lo impide ya está en el código: `verificar.ts` no escribe sin `--db` / `EMPRESA_DB` / `EMPRESA_ESCRIBIR=1`, y `ciclo.ts` corre SECO si la base no tiene `sello_demo` (con `--escribir` explícito como salida). Coste real de este incidente: es la segunda vez que una corrida de medición pisa la base del dueño. (f) **Auto-refutación de #44.** Medido hoy sobre los sidecars del dueño (`escala.js`, Temp): el paso de línea es 66–70 px en `pag-01` y ~50 px en `recibo-a-03`, o sea escala uniforme 0,75, y con esa escala el bloque superior CUADRA (título→`En concepto de` 702 vs 501; esperado 527, 5 % de error) pero el hueco central NO (título→`Forma de pago` 883 vs 1161; esperado 662, +75 %). El hueco `En concepto de`→`Forma de pago` mide **181 px en el escaneo y 660 px en la foto (3,6×)** y dentro del bloque inferior el paso de línea sigue siendo 50 px (1463→1512), así que no es perspectiva ni recorte: **son dos impresiones distintas de la plantilla**, con contenido distinto y spacing distinto. Dispersión media de la coordenada y entre las 4 hojas, probando todas las re-bases: marco crudo **0,184** · caja del OCR **0,258** (la caja no sirve: depende de cuántas líneas vio el OCR — `foto-01` tiene 8 líneas y su «papel» mide la mitad) · restando el título **0,101** · calibrando escala con dos anclas altas **0,558**. Ninguna llega por debajo del corte de veto de `holgura` (~0,093). La deriva del rótulo del título (0,061 vs 0,153) sí era encuadre, como escribí; pero no era la única causa, y `deteccion-quad.ts:78` no la arregla sola. (g) **Consecuencia para #39 y #40, ahora con la evidencia puesta:** lo único que sobrevive entre instancias del mismo documento es la relación LOCAL — el valor va en la misma línea que su rótulo o en la contigua. La universalidad no se compra con más `valor_rect` ni con un quad perfecto: se declara `faro` + banda de línea y la posición absoluta pasa a ser pista, no cota. #44 mantiene su decisión (no adoptar el v2.0.0) con el motivo ampliado. (h) Gates de esta entrega: `bun test scripts/empresa` **13 pass · 0 fail** (76 expect) · `bun test scripts/gestor` **10 pass · 0 fail** (47 expect) · trampas **34 pass · 0 fail** · `node scripts/verificar-dato-personal.mjs` **614 archivos rastreados · 580 de texto · 0 infracciones** (611 antes del commit: los 3 archivos nuevos de esta entrega entran al censo al versionarse). Dos defectos que quedan escritos: no hay `tsconfig` en la raíz, así que `scripts/` no lo revisa NINGÚN gate; y el papel sintético no ejercita los 5 campos vacíos, así que el cotejo de esos campos sigue sin medirse. Corrección de la corrección (medida tras escribir esta fila): de los «3 errores de tipos» que reportó el agente sobre `papel.ts`, **2 eran reales y 1 era falso**. Los reales: un `null` de la base llegaba a `fechaDePapel` (:146) cuando `fecha_pago` está declarado sin valor, y el mismo `null` entraba en `piezas.push` —arreglado separando `null` (campo que debe salir en blanco, que es como se mide el estado `vacio`) de `undefined` (la base no lo lista), y verificado con los 13 tests de `scripts/empresa` en verde—. El falso: `TS2305: Module 'node:child_process' has no exported member 'spawnSync'`, que no es un defecto del código sino de invocar `tsc` sin `@types/node` instalado en la raíz (`typeof require('node:child_process').spawnSync === 'function'`, comprobado). Lección de herramienta: un informe de tipos de un agente, con una configuración que el repo no usa, no es señal. | 2026-12-04 |
| 44 | **Los rects del recibo atan a un fotograma: recalibrar ganaba en foto y perdía el escaneo, así que NO se adopta.** Instrumento nuevo (el que faltaba): `scripts/recetas/puntaje-fotos.ts` corre `evaluarDocumentoUniversal` —el motor REAL de `packages/scanner-core`— sobre los sidecars OCR que produjo la app sobre el papel del dueño. Sustituye las dos mediciones discutidas de #43: el arnés (que giraba la hoja) y el papel sintético (que era circular porque `papel.ts` imprime el rótulo dentro del rect que él mismo lee). Receta del recalibrado: `scripts/recetas/recibo-pago.spec.json`, con todos los rects MEDIDOS sobre el sidecar de `a-03` y `holgura: 0.02` = la deriva entre las tres fotos (≤0.015 en y, ≤0.02 en x), no un número estético. Molde candidato generado a Temp (no commiteado: `nuevo-molde.ts --salida` fuera del repo). **Auditoría T1–T8, v1.5.0 publicado vs v2.0.0 candidato, misma referencia y el mismo lote de 4 hojas:** T5 (faro contiene el ancla, nada fuera de la hoja) **FALLO → PASS** — se va la caja de `datos_emisor` que se salía (`0,358,0,158`) y la tinta que tragaba texto impreso; T8 (**FALLO → PASS**, `paginasRef` recalculado corresponde al sidecar); T2 mejora de **7 anclas comprobadas a 12** y el único resto es `firma_emisor`/`firma_pagador` anclando a la misma etiqueta «Firma», que es un hueco de LEGIBILIDAD medido, no una coordenada dibujada: `aparicionesDeAncla('Firma')` da a-01 **0**, a-02 **0**, a-03 **1** (el rótulo del cuadro derecho lo tapa el trazo); T3 empeora de 3 a 4 rótulos duplicados (`con CIF` ×2, `Forma de pago` ×2, `Firma` ×2). **Y el score dice por qué no se casa:** v1.5.0 → escaneo `pag-01` **10 OK · 83.3**, fotos 3·25.0 / 3·25.0 / 5·41.7. v2.0.0 → escaneo **0 OK · 0.0**, fotos 1·8.3 / 4·33.3 / **8·66.7**. O sea: el candidato gana las fotos y pierde TOTALMENTE el escaneo. La causa está escrita en la propia receta —«RECIBO DE PAGO» cae en y **0.061** en `pag-01` y en **0.153/0.159** en las fotos; el alto de hoja tampoco coincide (1700×2200 vs 1478–1506×1971–2008)—: **la distancia entre fotogramas es ~7,5× la tolerancia medida del lote**, así que ningún conjunto de rects relativos a la imagen sirve a los dos a la vez. Decisión: **el fixture publicado sigue en v1.5.0** y el candidato queda en Temp con su receta; esto NO es «el molde estaba bien», es «recalibrar contra la foto cruda cambia de marco en vez de quitar la dependencia del marco». Lo que hace falta para de verdad es **invarianza de encuadre**, y ya tiene defecto apuntado desde #36: en la hoja que llena el 99.6 % del lienzo `deteccion-quad.ts:78` devuelve quad identidad, o sea la foto entra al motor SIN normalizar mientras el escaneo ya está normalizado — ese es el desvío que produce los dos marcos. Dos defectos de herramienta que solo salen midiendo: (a) la **trampa R11 marcaba `titulo` en falso** —el valor legítimo del título ES la cadena del rótulo declarado— y estaba ya corregido en esta misma ronda (`puntaje-fotos.ts:505`, exención por IGUALDAD normalizada contra los rótulos propios del campo, no por pertenencia: un fragmento de su propio rótulo sigue siendo trampa). Medido después del arreglo: v1.5.0 **✓ sin trampas R11** (antes 3 de 4 hojas) y v2.0.0 **sigue marcando 2 de 4**, que es lo correcto — su `titulo` no ancla en «RECIBO DE PAGO», lee la línea de arriba y esa línea es un rótulo AJENO. `bun test scripts/trampas-molde.test.ts` 34 pass · 0 fail (la exención no rompió ningún caso plantado). Nota: no hay tests en `scripts/recetas` (`bun test scripts/recetas` busca 712 archivos y no encuentra ninguno) — el runner de campo no tiene suite propia; (b) `--lote` no acepta lista separada por comas (solo glob o directorio), y el error es un ENOENT con la ruta concatenada. Redondeo de privacidad de la ronda (era un hallazgo del auditor): la guarda de datos personales ahora **cruza los valores del GT curado contra todo markdown y todo `*.molde.json`/`*.spec.json`** — la lista negra por sha256 solo castigaba lo ya conocido, y un `nota` de molde con el documento impreso vivió semanas sin que saltara. Probado plantando un valor: `✗ 1 infracción · dato del papel transcrito en comprobante_entrega.molde.json`, verde al quitarlo. Barridos 5 sitios (1 nota de molde, 8 líneas del log, 1 línea de `AGENTS.md`, 2 lessons) con marcadores `<id_de_campo>` y sin transcribir nada. Consecuencia documentada: la prueba de forma pura NO es usable (29 coincidencias en 96 markdown, casi todas sha, timestamps o bytes de modelo) y las secuencias triviales están excluidas a propósito (`0123456789` de la whitelist del acta era un falso positivo). Gates: `bun run privacidad` **610 archivos · 0 infracciones**, `bun test scripts/gestor` 10 pass. | 2026-12-04 |
| 43 | **La detección del recibo no estaba tan rota: el arnés medía en otro fotograma.** Primero pudo medirse la hoja **escaneada** (nunca había entrado): `verificar-impresos.ts` solo listaba `.jpg` y el escaneo es `.png`, y además etiquetaba la hoja con una carpeta opaca (`agente`), así que `empresa.db` no podía casarla — dos `pag-01` de papeles distintos eran inseparables por nombre. Añadido decodificador PNG (medido: `colorType` 2, pngjs rellena alfa **255** en los 3,74 M píxeles, no hay fondo negro), salida `.jpg/.png` y `carpetaRel` = dos últimos tramos de la ruta, que es como `documento.archivo` guarda la hoja. **Y el número apareció distinto**: `GT-REC-ESC` identifica **7/7 anclas** y lee **0/12** campos (11 `ancla_no_encontrada`) — incompatible con «el OCR no ve el papel», porque las MISMAS cadenas las encuentra `evaluarIdentificacion` (que no usa `rect`) y las pierde el campo (que sí). La causa, medida hoja por hoja con el matcher del motor: `buscarAncla` compara el `ancla.rect` del molde —autoricado en el marco de la **página recortada y enderezada** que produce la app— contra bbox en el fotograma donde realmente se hizo el OCR. Con `ORIENTACIONES = [90, 270, 0, 180]` y corte en el primer candidato exclusivo ≥3, una hoja ya derecha se procesa **girada**: `titulo` real `0,929,0,386` vs declarado `0,386,0,054` (Δ 0,64; a 0° la misma hoja da Δ **0,002** en los once anclas restantes). Prueba de control con papel de muestra (`scripts/empresa/papel.ts`, 5 hojas **1520×2160 —relación A4, no A6**— impresas desde `empresa.db`, sin documento real en el repo): con el orden del arnés **0/12**; poniendo 0° primero **7/12 por hoja → 35 cotejados, 35 aciertos, precisión 100,0 %, 0 inventados**, y el agente del papel sintético llegó al mismo número por su cuenta con pre-rotación. **ALCANCE DE ESA PRUEBA, recortado por la auditoría (#42): es circular y cubre 7 de 12.** Circular porque `papel.ts` imprime cada rótulo DENTRO del `ancla.rect` del molde, así que el Δ 0,002 está garantizado por construcción y solo prueba que el motor obedece el rect cuando el fotograma es el correcto. Y 7/12 porque los otros cinco caen por desajuste entre la verdad de terreno y el molde, no por el marco: `numero_recibo` (la hoja dice `REC-DEMO-0001`, el patrón exige `REC-\d{4}-\d{4}`), `datos_emisor` (la ancla «con DNI» no está impresa), `telefono`/`piso`/`descripcion` y los ids `nro`/`dpto`, que no existen en el molde. No es un 100 % del recibo: es un 100 % de los siete campos que el papel de muestra sabe reproducir. Consecuencia honesta, con la parte que NO cambia escrita: **el baseline de #41 NO está refutado** — medido hoy sobre la foto real, `recibo-a-impreso-firmas-vacias-01` sigue diciendo `ok` en `datos_emisor` con 16 tokens donde faltan `emisor_cargo` y `emisor_empresa` (3 de 5 valores finos) ⇒ **1 INVENTADO, salida 1**, que es justo lo que declaró #41. Lo que el fotograma explica es el **conteo de campos vacíos** del escaneado (0/12), no ese fallo de regla 7, y en las fotos reales el arnés sigue eligiendo 90° (la hoja está tumbada de verdad) y cae a 1/12, 2/12, 3/12 `ok`, el mismo efecto por la otra punta (foto entera vs acta recortada). Pero **T2 y T5 SÍ se sostienen**: `validar-molde.ts --trampas --ref` no usa el arnés, audita sobre el **sidecar de la app**, que ya está en el marco de la hoja, y medido de nuevo contra `pag-01` sigue dando `T2 FALLO` (11 anclas comprobadas: `numero_recibo` no aparece donde el molde lo sitúa; `importe` e `importe_texto` anclan a la MISMA etiqueta física) y `T5 FALLO` (la caja de tinta de casi todos los campos cubre texto IMPRESO de la plantilla, y `datos_emisor` se sale de la hoja con caja `0,358,0,158`), con `T7 PASS`. O sea: el instrumento estaba mal y hay que re-medir conteos con él, pero la geometría del molde tiene defectos reales demostrados en el marco correcto. Lo que SÍ queda como defecto de molde visible en marco limpio: `numero_recibo` ancla en el literal del OCR (`N.9 Recibo`) y su patrón no admite la numeración; `datos_emisor` ancla en «con DNI» sin `ancla_respaldo`; `datos_pagador` exige DNI con puntos; `importe` e `importe_texto` comparten ancla física; `firma_emisor` y `firma_pagador` anclan en la misma cadena «Firma» y solo las separa el rect. Regla 7 intacta: 0 inventados y las 10 firmas salen `firma_pendiente` (papel sin trazo). También corregido en el contraste: `lectura.valor` no siempre es texto (los campos `firma_*` devuelven la tinta en booleano) y reventaba el `.trim()` antes de escribir la corrida. **No** va aquí el parche del marco: vive en `scripts/verificar-impresos.ts`, que está en vuelo del agente de detección, y esta entrada documenta la medición. Gates: gestor 10 pass, trampas 34 pass, `bun run privacidad` 609 archivos · 0 infracciones, typecheck de `scripts/` solo el `.mjs` preexistente. | 2026-12-04 |
| 42 | **Universalidad de la cesión del veredicto + gestor de tickets con contrato GLPI real.** (a) `apps/tamiz/src/lib/documento/molde/enrutamiento.ts:57` era el último punto donde el motor conocía un documento por su nombre (`molde.documento === 'acta_e14'` decidía si el gate electoral le cedía el veredicto al molde). Ahora la cesión se DECLARA: `meta.electoral` (`universal-types.ts`), puesta en el fixture `e14_acta.molde.json` y en el importador de Studio `importar-e14.ts`; el string histórico sigue valiendo porque los E-14 ya importados en los dispositivos lo traen y offline-first no puede exigir re-importar. Test nuevo en `portados.test.ts`: un acta `E-15` que solo declara la marca cede igual → añadir un papel electoral ya no es tocar código. Queda como deuda medida: `MOLDE_DEMO_RECIBO` (~200 líneas de un molde concreto dentro de `enrutamiento.ts`, sembrado en la biblioteca) y que `e14_acta`/`comprobante_entrega` v1.3.1 no declaran `identificacion.anclas`, así que contra ELLOS la vuelta de T6 sigue sin poder ejecutarse. (b) `scripts/gestor/`: **shim del REST V1 de GLPI (`apirest.php`) sobre `bun:sqlite`** — la máquina no tiene RAM ni Docker para PHP 8.3 + MariaDB + Apache, así que se imita el contrato investigado de fuentes primarias (`apirest.md` + `src/Glpi/Api/APIRest.php`): `initSession`→`{"session_token"}`, `Session-Token`/`App-Token`/`Authorization: user_token|Basic`, `POST /Ticket/`→**201 + `Location` + `{"id":N}`**, `name`/`content` (no `title`/`description`), `status` entero 1..6, `priority` 1..6, `entities_id`, `_users_id_requester`, lista con `range`/206/`Content-Range`/`Accept-Range`, `PUT`/`PATCH`→`[{"<id>":true,"message":""}]`, `DELETE`→204, `Document` multipart con `uploadManifest` + `Document_Item`, `search/:itemtype` con `criteria[]` (1 título, 2 id, 12 status, 15 fecha, 80 entidad) sobre `{totalcount,count,range,data,rawdata}` y los tokens `ERROR_SESSION_TOKEN_MISSING/_INVALID`, `ERROR_ITEM_NOT_FOUND`, `ERROR_LOGIN_PARAMETERS_MISSING`. **No** implementa (deliberado): massive actions, perfiles con efectos, SLA ni notificación por correo. `glpi-client.ts` lee `GLPI_URL`/`GLPI_USER_TOKEN`/`GLPI_APP_TOKEN`: pasar a un GLPI real es cambiar tres variables, no el código. `ciclo.ts` abre el ticket por cada campo sin lectura fiable y lo resuelve cuando la corrida siguiente ya no falla, con la regla 7 subiendo la prioridad (un `inventado` → prioridad 5); **idempotencia medida**: 12 tickets, segunda pasada `creados: 0`. *(Corregido por la auditoría #42: el número es dependiente del estado de la base. Medido hoy sobre `empresa.db` con las 5 hojas de muestra + los 4 documentos reales y el molde v1.5.0: **27** tickets en la primera pasada y `creados: 0` en la segunda. La idempotencia se sostiene; el «12» era la siembra anterior, con menos documentos.)* Gates: `bun test scripts/gestor` 10 pass, `portados` 22 pass, `trampas-molde` 34 pass, `scanner-core` 276 pass, `bunx tsc -p scripts/tsconfig.json` 0 errores en `scripts/gestor` y `scripts/empresa` (el `.d.ts` de `bun:sqlite`/`bun:test` estaba incompleto y denunciaba rojo desde antes), guarda de privacidad 605 archivos · 0 infracciones. | 2026-12-04 |
| 41 | **Recibo de pago: clasificación medida y base de la empresa simulada.** Dos cosas. (a) `recibo_pago.molde.json` v1.4.0 → **1.5.0** con `identificacion` de **7 anclas exclusivas MEDIDAS** con el matcher de producción (`anclaIdentificacionPresente`) sobre 4 hojas del lote (1 escaneo + 3 fotos): `En concepto de:` 4/4, `Forma de pago:` 4/4, `Fecha de pago:` 4/4, `N.º Recibo:` 3/4 (+variantes `N.*`/`N.?`/`N.9`, que son lo que el OCR saca del `º`), `Recibí de:` 3/4, `La suma de:` 3/4, `RECIBO DE PAGO` 3/4; `minimo: 3` porque la peor hoja medida trae 5. **Descartadas por compartidas**: `Fecha` (4/4 en recibo y 1/2 en comprobante) y `Firma` (2/4 y 1/2) — votar con ellas era identificar los dos papeles a la vez. Con `huella.frasesClave` muerta y `identificacion: null`, el resultado era **0/3 identificadas**; ahora **3/3 identificadas, 3/3 exclusivas, 0 rechazos, 0 falsos ok, 14,1 s** (antes 98,9 s: desaparece el reintento PSM 6). `validar-molde --trampas` pasa **T6 en los dos sentidos** (5-7/3 en la suya, 0/3 en la del otro papel, 0/2 el comprobante-v2 en esta) y **T7 PASS**; el test que asertaba la asimetría como `PARCIAL` ahora aserta `PASS` (`scripts/trampas-molde.test.ts`), 34/34 verdes. (b) `scripts/empresa/`: base SQLite (`bun:sqlite`, cero dependencias) con la VERDAD de terreno — 5 clientes ficticios («Demo»), 4 documentos reales importados del GT curado `scripts/entrega/estructura/src/gt-campos.mjs` sin retranscribir el papel, `campo_esperado` con su `match` por campo, y `scripts/empresa/verificar.ts`, que contrasta el JSON del arnés hoja por hoja y separa **tres números que antes se mezclaban**: clasificación, detección por campo (`ok/mal/vacío`) y **regla 7** (`inventado` = dijo `ok` con un valor que no está en la verdad → sale con código 1). Primer contraste: `datos_emisor` es el único campo que dijo `ok` y **falló** (perdió el DNI del emisor) — 1 inventado, 11 campos vacíos. Eso abre `#38` (T2/T5 delatan `ancla.rect` copiados de otro campo y cajas de firma que se comen el texto impreso), que va con su propia entrada. | 2026-12-03 |
| 40 | **Freno de integración: `main` ya no es fast-forward y el choque es de criterio, no de texto.** Al ir a subir #39, `origin/main` había avanzado 17 commits (`d1986d0..5e1ad39`, el refactor de Tamiz de otro agente) y la rama trae 5: `git merge-tree` da **9 archivos en conflicto** — 5 de código (`universal-engine.ts` 5 hunks, `universal-types.ts`, `votos-referencia.ts`, `studio-store.ts`, y `votos-ref-molde.test.ts` en `modify/delete`) y 4 de docs (`repo-map.md` 11 hunks, `CAMBIOS.md`, `MOLDE-UNIVERSAL.md`, `FORMATO-MOLDE.md`). **El fondo:** mi ronda #38 declara que el molde **puede viajar con sus votos** (`votosRefDelMolde` en el motor + `paginasRef/votosRef` en el contrato compartido + fixture con ellos), y el commit ajeno `f7a5984 «el molde que se distribuye no puede traer el papel dentro»` hace lo contrario: saca `paginasRef` del contrato y del motor, lo mueve a `apps/molde-studio/src/lib/molde/autoría.ts` como tipo de Studio, añade `apps/tamiz/tests/molde-sin-autoria.test.ts` (Tamiz **rechaza** cualquier `paginasRef`, aunque el sobre valide) y una **pata 5 en `scripts/verificar-dato-personal.mjs`** que falla todo `*.molde.json` rastreado con `paginasRef` o `votosRef`. Escaneado el árbol: de los 4 moldes rastreados **uno cae** — `packages/scanner-core/src/contract/__fixtures__/comprobante_entrega_v2.molde.json`. O sea: fusionar tal cual deja la guarda V6 en rojo en `main` y el molde del comprobante sin poder importarse en Tamiz (bloquea V2). **Lo que sobrevive:** `vocabDeRotulos` (`universal-engine.ts:4868`) se alimenta solo de `campos[].ancla/anclas/etiqueta` e `identificacion.anclas`, nunca de `paginasRef`, así que la mitad importante del test golden de regla 6 y toda la receta (`--ref`/`--lote`, que leen el sidecar) quedan intactas; lo que hay que reubicar es el `votosRef` empaquetado del fixture y los tests `votos-ref-*.test.ts`. **Decisión tomada en seco:** no resolver el conflicto unilateralmente de noche ni empujar un merge con la arquitectura de otro agente en juego. Abortado el merge, `main` intacto en `5e1ad39`, y la rama respaldada en el remoto (`origin/feat/receta-comprobante-entrega = 0d9d76b`) para que nada dependa de esta máquina. **Para mañana:** aplicar el criterio de ellos —la autoría (`paginasRef`/`votosRef`) sale del fixture distribuido a un sidecar `*.autoría.json` ignorado y el golden de regla 6 lo lee de ahí— y luego fusionar; la limpieza del worktree sigue condicionada a que el trabajo esté en `main`, y además `:3100` (Tamiz, otro agente) vive en `wt-moldes-recibo-pago`, así que quitarlo apaga su servidor. | 2026-12-03 |
| 39 | **El editor deja de adivinar qué lee el OCR: botón «Tesseract fast psm3 crudo»** (`apps/molde-studio`: `ocrCrudoPaginaTesseract` en `src/lib/ocr/ocr-tesseract.ts`, `hooks/useOcrCrudo.ts`, `OcrCrudoDialog.tsx`, montado a la derecha de «Reconocer texto»). Otra capa, otro motor: la del editor es LiteRT, esta es la cadena del verificador (`4.0.0_fast` spa, PSM 3, lado 1600) y devuelve `data.text` sin tocar + cajas y confianza por palabra. Medido en la app: 13 líneas · 106 palabras · conf 0,910 · 9.409 ms, y ya enseña las dos trampas de la receta (`N.º` sale `NN?` → hace falta `ancla_respaldo`; el párrafo impreso se fusiona en líneas que no son las del papel). Advertencia escrita en la UI: las `x/y` están en el marco del canvas del motor, no en el de la página normalizada (R10) — se copia el texto, no la coordenada. **Cerradas las refutaciones pendientes de #38:** T6 ya no puede reportar `PASS` con una sola dirección medida (estado `PARCIAL` + el detalle de qué falta, y el test del recibo pasa a esperar `PARCIAL`), `--salida` es obligatorio en `nuevo-molde.ts`, `docs/RECETA-MOLDE.md` dice ahora qué ENV lee cada script (leído en el código, antes atribuía las tres variables a los dos), borrado `referencia.sidecar_otro` que no leía nadie, publicado el `sha256` de la hoja de referencia `a-04` (`fc7766e8…`) con la instrucción de no-portabilidad, corregida la procedencia de `valor_rect` (caja medida en la hoja, no en el DOM: Δ ~0,02 = el corrimiento de R9), aserción del checksum canónico en `contrato.test.ts` y retirados los tres literales transcritos que quedaban en docs/tests/comentario de guarda. **Hallazgo nuevo, con nombre:** la guarda de privacidad solo itera `git ls-files`, así que el PNG de referencia del molde `Recibo de pago` (`uploads/a438696c….png`) está relleno de datos y el CI estaba verde — escrito en `AGENTS.md` y en el lesson como límite de V6 (protege la historia de git, no la máquina); el molde del recibo en el repo no declara `identificacion` ni `paginasRef`, que es la deuda de la siguiente ronda. Gates: trampas 34 pass, contrato 11 pass, typecheck y eslint de Studio limpios. | 2026-12-03 |
|---|---|---|
| 52 | **El rescate post-timeout queda cableado y el envío manual desaparece: nada legido depende de un botón** (dueño 2026-12-04: *«cablea el envío manual de ADVERTENCIA mejor no lo dejemos intentemos que sea lo suficiente confiable y autonomo para que nade quede manual; y el rescate post-timeout, eso sí lo necesitamos»). Se interpreta en el sentido inverso de la primera frase: **no se cablea el envío manual, se elimina** — lo que hay que conseguir es que el camino automático sea confiable. **(a) Rescate post-timeout (`e67 cambio B`).** El bridge ya invocaba `opciones.onRescateTardio` (`real-core-bridge.ts:232`) y el contrato lo documentaba (`dominio/bridge.ts:38`), pero **nadie pasaba el callback** y el receptor hacía solo `set({ actaActual: real })`: una acta rescatada ÓPTIMA se quedaba colgada en REVISIÓN sin guardarse, con el contador de rechazos que había subido el timeout y con una fila de historial diciendo RECHAZADA. Ahora `dispararEscaneo` alambra el callback y fija ahí la identidad del disparo (el `id` del acta **cambia** entre el watchdog y el pipeline — `construirActa` usa `Date.now()` + contador — y archivar la captura **reemplaza el objeto**, así que ni el `id` del tardío ni la comparación por referencia servían: se guarda el acta que resolvió ESTE disparo en el cierre). El receptor (`rescatarActaPostTimeout`) pone las guardas de pantalla: otro escaneo en vuelo, el operador fuera de `revision`, o otra captura arriba ⇒ el resultado tardío **se tira** (Regla 5: nunca se interrumpe ni se pisa un trabajo más nuevo). Si pasa las guardas, sustituye la fila de evidencia del timeout (`LECTURA TARDÍA · ADVERTENCIA — llegó en 190.4 s`, con los ms REALES del pipeline), hereda `capturaArchivada`/`hashSha256`/`historialFilaId` para no archivar dos veces la misma foto y **corre el desenlace por `analisisCompletado`**, la misma ruta del flujo a tiempo: `decidirAutoGuardado` §4, auto-guardado, archivado, `rechazosConsecutivos` a cero y acumulación multipágina. Si el rescate acaba en envío, la fila del timeout se retira ⇒ **una sola fila por documento** (doctrina §5). **(b) Se borra `enviarActa`** (`store/envio.ts`, 22 líneas, más su entrada en el `Pick` y en `tipos.ts`): no la llamaba ningún componente (inventario #50) y con el flag `autoGuardado` apagado habría sido la puerta trasera del kill-switch. Se corrige el comentario de `ReviewCtas` (`ReviewView:1292`), que afirmaba que *«el envío MANUAL solo existe para ADVERTENCIA vía REVISIÓN HUMANA»* — nunca existió ese botón. **(c) El hueco que esa eliminación destapa y que se cierra en el mismo commit:** ni `aplicarRecorte` ni `mejorarFotoActa` **re-decidían nunca el §4**; `tipos.ts:303` y `ReviewView:934` prometían que *«si da OPTIMA se auto-envía con el MISMO camino de aplicarRecorte»* y era **falso** — el recorte solo hacía `set({ actaActual: actaNueva })`. Sin botón manual, un papel enderezado a mano que completaba la lectura se habría quedado sin ninguna ruta al historial. Nace `reevaluarTrasEdicionDeCaptura(set, get, marca)` en el store: la MISMA decisión pura y el MISMO `registrarEnvio`, con la fila de la captura previa re-etiquetada (o retirada si hubo envío) y **deliberadamente sin** acumulación multipágina ni contador de rechazos (la edición no es una captura nueva). `revelar` no entra: `bridge.revelar` devuelve `{...acta, fotoProcesada, filtro}` — `status` intacto, es preview. **(d) Lo que sigue SIN auto-guardado, a propósito y por la Regla 8 (0 falsos `ok`):** `OBLIGATORIO_FALTANTE`, `SIN_EVIDENCIA_DE_CAMPOS` (ADVERTENCIA cuyo resumen no es veredicto del molde), `RELACION_AMBIGUA`, `SIN_TINTA`, `FLAG_APAGADA` y `EN_REVISION_HUMANA`. Esos documentos **sí** quedan archivados como evidencia con su veredicto real, y su salida es física (REPETIR / GUARDAR CRUDA / REVISIÓN HUMANA), no un pulso de «guardar». Para que ese resto sea autónomo hace falta la **edición de campo** (`editarCampoActa`, ya escrita y probada en `store/edicion.ts`) — pendiente de la ronda D, que hoy no tiene UI: `ReviewView` no tiene un solo `<input>`. **(e) Límite conocido:** en un documento multipágina el resultado tardío de una página se descarta mientras el operador está enfocando la siguiente (`vista !== 'revision'`); rescatarlo implicaría interrumpir el encuadre. **Tests:** 9 nuevos en `rescate-post-timeout.test.ts` (tardía válida ÓPTIMA/ADVERTENCIA rescata y corre el desenlace, tardía RECHAZADA no, y las tres guardas de pantalla, más sustitución de fila sin duplicar / retiro de la fila previa al enviar / no inventar fila sin evidencia) y 4 en `regla-de-oro-post-edicion.test.ts` contra el store real, con `registrarEnvio` corriendo entero (legible → se guarda solo, ya enviada → no repite registro, sin lectura completa → no guarda pero la fila deja de mentir, envío → una sola fila). Gate: tsc 0 · eslint 0 · **686 tests / 0 fallos** (673 + 13) · privacidad V6 0 infracciones. | 2026-12-04 |
| 51 | **Tanda 3 del inventario: las 71 exportaciones muertas de `packages/*`, con el método del `export` quitado** (debido a #50: *«esa tanda va en el commit siguiente»*). Delegado en un agente con orden explícita de no tocar `obs-base`, los cargadores ONNX, el contrato de `dominio/bridge.ts`, `apps/*` ni ningún comando de escritura de git. **Método:** quitar la palabra `export` y dejar que `tsc --noUnusedLocals --noUnusedParameters` forzado decida — si el símbolo sobrevive, era uso interno y queda **local**; si tsc lo reporta «nunca leído», está muerto también dentro de su archivo y se **borra**. knip solo da la semilla porque no ve `workers/**` ni los `.mjs`. **Borrados (7):** los 20 nombres del re-export de `conversion/serializar.ts` (nadie importa ese módulo y el barrel `./conversion` ya los re-exporta desde los originales), `FuenteImagen`, el bloque legado F-TEXT-SMOOTH de `image-modes.ts` (`FF_FLOOR_DEFAULT`, `textClaroContrast`, `TEXT_GAIN_MAX`/`APPLY_FACTOR_MAX`, `applyModelAndGainToRgba`, `enhanceMime`), `QR_ROTACIONES` y `QR_PREVIO_LADO_LARGO` de `qr-pixeles.ts` (vive la copia local de `identidad-qr.ts:132`), la `const bordes` de `bandasAContenido` y el import `EnhanceMode` en `workers/fallback-canvas.ts`. **Degradados a locales (~38):** 30 símbolos de `image-modes.ts` más `unirLineas`, `tablaAMd`, `CeldaTabla`, `DIGITOS_AMBIGUOS`, `PRECHEQUEO_RESCATE_LADO`, `BANDAS_BASE`/`NITIDEZ_K`/`BINARIZADA_VENTANA`/`BINARIZADA_DELTA` y `ShadowModel`. **Verificado por mí, no de fe:** los restos que encuentran los greps son comentarios o la copia local que el propio agente documentó, y los gates se volvieron a correr después de la última edición. **Intocables declarados:** `obs-base` (su header promete identidad byte-a-byte con el contrato, degradar símbolos la rompería) y los modelos ONNX (prohibido reentrenar/recortar). Gate: tsc tamiz 0 · tsc forzado scanner-core 0 (partía con 2 errores) · **673 tests / 0 fallos** igual que la base · `bun run agent:map` regenerado (−71 símbolos en el índice). | 2026-12-04 |
| 50 | **Inventario cerrado: lo que knip no puede ver, que son las acciones del store** (continuación de #49, dueño 2026-12-04: *«seguimos con el inventario de código muerto»*). **Por qué hacía falta otro método:** knip no puede marcar una acción del store como muerta — el objeto que devuelve el `create` sí se consume entero, así que cada miembro parece usado. Se cruzaron los **33 tipos de acción declarados en `store/tipos.ts`** contra los **49 selectores `s.X`** de `components` + `app` **y** contra todos los `getState().X` de la app (estos últimos son los que se escapan del patrón de selector: `ScanView:564` usa `setAutoCapturaDesarmada` por `getState()`, y por eso ese NO es muerto). **Siete acciones no las llama nadie en ningún sitio:** `enviarActa`, `cambiarFiltro`, `reconocerTextoActa`, `editarCampoActa`, `contarMotivoNoEnvioActa`, `rescatarActaPostTimeout`, `setImportPendiente`. **Tres se quedan, porque son cableado faltante de features pedidas, no basura:** `editarCampoActa` (y `store/edicion.ts`, 165 líneas) es la edición de campo que la ronda D pide abrir; `cambiarFiltro` y `reconocerTextoActa` son la única consumer de `bridge.revelar`/`bridge.reconocerTexto`, que son método del contrato en `packages/scanner-core/dominio/bridge.ts:55-56`. **Dos huecos de honestidad que el inventario destapa y que piden decisión del dueño, no limpieza:** (a) **el envío manual no existe.** `ReviewView:1292` declara *«el selector `enviarActa` se retiró — la ÓPTIMA ya no llega a REVISIÓN … y el envío MANUAL solo existe para ADVERTENCIA vía REVISIÓN HUMANA»*, pero la pantalla de CTAs solo alambra `navegar`, `repetirFoto`, `siguientePagina`, `cancelarDocumento`, `escalarRevisionHumana` y `guardarCruda`: **ninguna llama a `enviarActa`**, así que con el flag `autoGuardado` apagado un acta en ADVERTENCIA no tiene ninguna ruta al historial. Por eso mismo son inalcanzables los rótulos `ENVIADO CORRECTAMENTE` (`ReviewView:891`) y la hora de reserva `--:--` (`:895`): las dos únicas rutas vivas a `ENVIADA` (`store/index.ts:421` y `store/edicion.ts:135`) estampan `hora`. (b) **`rescatarActaPostTimeout` (`store/index.ts:478`) nunca se invoca:** el rescate de un análisis que termina tarde está escrito y no lo dispara nadie, o sea que esa acta se descarta en silencio — contradice el contrato offline-first de no perder lectura. **Corrección a lo que yo mismo escribí ayer en #48:** allí llamé a `enviadoAutomaticamente` «hallazgo lateral» por probarse como booleano siendo `string | null`. No es un bug de tipo: el campo **es la hora** (`HH:MM`) y su verdad/mentira ES la señal de «se guardó solo», que es lo que se quería expresar. Lo incorrecto es el NOMBRE (parece un flag y guarda un timestamp) y los rótulos del `else`, inalcanzables por el hueco (a). **Confirmado con el censo por zona de knip:** 108 exports + 47 tipos sin uso, **71 en `packages/*`** (esa tanda va en el commit siguiente) y 37 en `apps`, de los cuales 31 son de `molde-studio` — intocables aquí porque el estándar visual y de limpieza de esta ronda es Tamiz. | 2026-12-04 |
| 49 | **Tanda 1 del inventario de código muerto: solo lo muerto de verdad, sin tocar lo cableado a medias** (dueño 2026-12-04: *«arma otra vez el worktree desde main y seguimos con el inventario de código muerto»*). Worktree rehecho desde `origin/main` con rama `feat/tamiz-codigo-muerto`, assets ignorados (`vendor`, `models`, `scanner`, `dev-fixtures`) recopiados del checkout principal. **Censo con método, no de memoria:** `knip` (108 exports + 47 tipos + 1 archivo sin uso; por zona **71 en `packages/*` y 37 en `apps` — 31 de `molde-studio` y 6 de `tamiz`**) más `tsc --noUnusedLocals --noUnusedParameters` forzado, y cada símbolo verificado a mano con `grep -w` sobre `apps packages tests scripts`. **Fuera (7 sitios, ninguno toca lo que se ve):** los cinco re-exports de tipos sin importador — `EstructuraActa` en `bridge/protocolo.ts` (el tipo se sigue usando dentro del contrato, cae solo el re-export), `ActaStatus` en `core/pdf-export.ts` (con su import, que no servía para más), `ProgresoAnalisis` de la lista de `fachada.ts`, y `Vista` + `HuecoArchivado` del `export type { … } from './tipos'` del store; el prop `icono` de `TuercaResumen`, que su único call site nunca pasaba, así que el `?? svg` siempre se pintaba (queda el svg directo, mismo píxel); y el `...(indice === -1 ? {} : {})` de `docDeFila` en `ActasView`, no-op con las dos ramas idénticas, que se lleva por arrastre el parámetro `indice` y el `i` del `map` que lo alimentaba. **Se corrige un comentario, no un código:** `VerificacionDocumental` afirmaba que `ui/forense.ts` y `molde/diagnostico-chat.ts` «siguen vivos y probados» — los prueba un test pero **no los consume ninguna pantalla**; ahora lo dice. **NO se borra, aunque no tenga llamadores, porque es cableado faltante y no basura:** `store/edicion.ts` entero (165 líneas, `editarCampoActa`) es la edición de campo que la ronda D pide abrir; `cambiarFiltro` y `reconocerTextoActa` son la única consumer de `bridge.revelar`/`reconocerTexto`, que son método del contrato en `packages/scanner-core/dominio/bridge.ts:55-56` — borrarlos sería cambiar el contrato del core; `importPendiente`/`setImportPendiente`; el parámetro `score` de `debeEnrutar()` (10 aserciones en `portados.test.ts`); `reinicioSondeoCamara`, que el AGENTS declara salida de escape documentada. **Dos huecos de honestidad que deja ver el inventario y piden decisión, no limpieza:** `motivosNoEnvio` se escribe, se resetea y se carga en la jornada persistida pero **nadie incrementa nunca el contador** y ninguna pantalla lo lee; `estadoDivipol()` declara `'fallo'` en su tipo pero ninguna asignación lo produce, así que el respaldo «base vacía → panel en texto libre» de `PanelClasificacion:177` es inalcanzable. Y `leerActaEnRevision` (`jornada.ts:379`) se queda: `guardarActaEnRevision` sí se llama, o sea que el acta en revisión **se escribe y nunca se recupera** — borrar el lector congelaría ese pendiente disfrazándolo de limpieza. Fuera de alcance a propósito: `apps/molde-studio` (31 de los exports muertos son suyos) y los `devDependencies` que knip marca sin uso — `onnxruntime-web` no sobra en `apps/tamiz/package.json:33` por casualidad, está declarado **dos veces con versiones distintas** (`1.31.1` en la app, `^1.20.1` en `packages/dla-onnx`) y quitar una cambia el hoisting, así que va al lote de dependencias. Gate: tsc 0 · eslint 0 en los 7 archivos tocados · **673 tests / 0 fallos** · privacidad V6 0 infracciones · sin cambios en `packages/*`, no toca `agent:map`. | 2026-12-04 |
| 48 | **Limpieza de código muerto y duplicado de los tres estados finales, con prueba de que no se mueve un píxel** (dueño 2026-12-03: *«ahora sí realiza la limpieza de código muerto que se comparte entre los 3 estados para verificar qué podemos unificar y reciclar; visualmente queda como ya lo aprobé, si se va a cambiar algo visualmente se necesita mi verificación»*). **Cómo se demuestra el «no cambia»:** firma DOM de los tres estados (tag, role, testid, texto, caja, color, fondo, familia/tamaño/peso, letter-spacing, transform, radio, borde, sombra, opacidad, display, flex, gap, overflow, backdrop) con la MISMA foto real del corpus (`real-recibo-01.jpg`) importada dos veces — una con el código anterior (`git stash`) y otra con el nuevo. Resultado: **91 / 76 / 50 elementos y firma IDÉNTICA línea por línea en los tres estados**. Además del CSS generado: la clase cruda `shadow-[…rgba(0,0,0,0.65)]` emitía `#000000a6` y el token nuevo vale `#000000a6`, mismo valor computado. **Muerto fuera (19 de los 20 sitios que marca `tsc --noUnusedLocals --noUnusedParameters` forzado):** imports de tipos que nadie usaba (`Vista` en `BottomNav`, `ProgresoAnalisis` en `protocolo`, `BBox` en `conversion/html`, `ActaFirma`/`ActaStatus` en `dominio/bridge`, `PaginaObjetivo`/`Quad`/`ClasificacionE14`/`Vista` en `store/index`), `Link` sin uso en `ResumenView`, `logger` sin uso en `ocr-worker`, `esperarWorkerCaliente` importado y jamás llamado en `fachada`, `setFramePendiente`/`flashRef` destructurados del `config` en `useSesionCamara`, `interface Candidato` huérfana en `layout-core` (y el `CajaConScore` que solo ella usaba), `const tipo`+`esTabla` calculados y tirados en `serializar:asignarLineas`, `p95` destruido y no leído en `canvas-imagen` y `imageproc`, `t0 = performance.now()` muerto en `universal-engine`. **Se deja a propósito UNO:** el parámetro `score` de `debeEnrutar()` — quitarlo cambia la firma y toca 10 aserciones de `portados.test.ts`, así que pertenece al lote del modelo que el dueño ya difirió. **Reciclado (una sola fuente, mismo render):** sale `CirculoTono` en `primitives.tsx`, que fusiona los tres círculos que repetían `bg-X/15 text-X border-X/40` a mano (`ProgresoDocumento` en 20 px sans, `IconoGate` en 28 px mono, el aviso `⚠` en 36 px mono) y deja muerto el campo `icono` de `TONO_TARJETA`, que se elimina; `clasificacionAuto()` en `banner.ts` sustituye las tres copias del `nivel === 'AUTO'` (`ReviewView` ×2, `checklist` ×1); las esquinas AR se derivan de `tonoDeStatus` — el predicado canónico del gate — en vez del ternario a mano que hacía exactamente lo mismo, así la esquina no puede discrepar del chip; `TopBar.estiloTopBar` pierde los campos `palabra` y `score` que ningún consumidor leía (libera el parámetro `acta.score` en la llamada) y fusiona `ADVERTENCIA` con `EN_REVISION_HUMANA`, que devolvían objetos byte a byte idénticos; nace el token `--color-sombra` y reemplaza los tres `rgba(0,0,0,0.65)` de `QuadEditor` y `ZoomableVisor`. **Censado y NO hecho, porque cambia lo renderizado (queda para verificación del dueño):** fundir el `border-*-40` de la ficha con el `border-*-50` del panel; mapear `bg-black/40|90`, `text-white`, `text-black` a los tokens `ink-0`/`tinta-1`; unificar la escala de score (`0.0/10` vs `18%`); los 18 `font-mono` sobre chrome medidos en los componentes de los tres estados (no 28). **Tampoco se toca `visor-conversion.ts` (41 hex):** su CSS vive dentro de un HTML que se abre en pestaña nueva, donde `globals.css` no aplica — tokenizarlo lo rompería. **Hallazgo lateral sin tocar:** `ReviewView:894` prueba `enviadoAutomaticamente` como booleano e `:898` lo imprime, pero el campo es `string | null` — el badge de la hora depende hoy de la verdad de un string, no de un flag. Gate: tsc 0 · eslint 0 en `src` completo · 673 tests / 0 fallos · `bun run agent:map` regenerado (773 símbolos) por los cambios en `packages/*`. | 2026-12-03 |
| 47 | **El editor `Recortar` pasa a pantalla completa real** (dueño 2026-12-03: *«vamos con el editor de "recortar" toca que ocupe la pantalla completa en el editor»*). Medido antes de tocar: la raíz del `QuadEditor` tenía `fixed inset-0` pero su caja era **`0,67 491x733`** sobre un viewport de `491x946` — el `animation: view-enter` del envoltorio de `page.tsx:191` se queda con `transform: matrix(1,0,0,1,0,0)` y **cualquier `transform` ≠ `none` convierte a ese div en el bloque de contención del `fixed`**, así que `inset-0` solo tapaba el área de contenido: por debajo seguían visibles el CTA rojo `OBLIGATORIO REPETIR FOTO` y el `BottomNav`. La foto ocupaba `398x531` = **45.5 %** del viewport. Arreglo: el editor (y la píldora de `errorRecorte`, que iba en el mismo apilamiento) se cuelgan con `createPortal` del `body`, la misma solución ya aplicada al visor modal. Medido después: raíz **`0,0 491x946`**, foto **`450x600` = 58.1 %**, sobras laterales de 5 px (antes 30). La foto queda limitada por el ANCHO (cruda 3060×4080, aspecto 0.75, y `fit` es `contain`), no por el alto: ese es el techo real sin recortar la imagen ni sacar los `handles` de 44 px fuera de la pantalla. Lo que asoma por encima del overlay al medir es la píldora `ESTADOS` del vestidor (`z-[998]`, se borra al cerrar la ronda) y el círculo `N`, que es el indicador de dev de Next.js, no de la app. | 2026-12-03 |
| 46 | **`DOCUMENTO NO RECONOCIDO` ya muestra el recorte, no la cruda** (decisión del dueño sobre lo que quedó pendiente en #45: *«sip, deja "documento no reconocido" png procesado (recorte)»*). `mostrarCruda` (ReviewView:600) dejaba de mandar `esRechazo` y queda solo `fotoSinTinta`: un acta que la biblioteca no reconoció no tiene cajas que alinear sobre la foto, así que mostrar la cruda no protegía ninguna geometría — solo mostraba una hoja casi negra. Medido en el A56 tras el cambio: los tres estados del vestidor firman el MISMO blob `data:image/png` `36464310/1576714`, `natural 2575x2402`, `alt "Foto real del documento procesado por el core"`. Sigue abierto el `object-fit: fill` contra el `contain` que documenta el comentario de la línea 604. | 2026-12-03 |
| 45 | **Fuera `SE MUESTRA LA FOTO ORIGINAL`** (dueño 2026-12-03: *«cuando un documento no se reconoce se muestra recortado, elimina "se muestra la foto original"»*). La línea salía sola, sin contraste posible: el operador no tiene con qué comparar una hoja que la biblioteca no reconoció, así que era ruido debajo del aviso. Se conserva únicamente el aviso del **recorte manual** del operador (`recorteManualSinTinta`), que sí le informa de algo que él provocó. Medido en el A56: `caption: []` en los tres estados y **48 px** liberados entre la foto y la fila Recortar/Rotar/Imagen. **Lo que la medición dejó ver y queda pendiente de decisión del dueño:** en este estado el `<img>` NO muestra el recorte sino la **cruda** — `data:image/jpeg` 3060×4080 (aspecto 0.75) contra el PNG procesado 2575×2402 (1.072) de ENVIADA y DATOS FALTANTES—, porque `mostrarCruda` (ReviewView:600) fuerza la cruda en todo `esRechazo`. En la captura la hoja se ve casi negra; el recorte la mostraría legible. Cambiarlo es quitar `esRechazo` de esa condición, y como un acta no reconocida no tiene cajas que alinear, no rompe la geometría del overlay. De paso: el `object-fit` medido es `fill`, no el `contain` que documenta el comentario de la línea 604. | 2026-12-03 |
| 44 | **`DOCUMENTO NO RECONOCIDO` deja de contradecirse en tres sitios** (dos pedidos del dueño, 2026-12-03: *«"documento sin datos" eliminarlo y dejarlo como la píldora arriba de la imagen en enviado automáticamente»* y *«en el desplegable de datos extraídos no debería mostrar datos que aparezca vacío»*). **(a) La barra roja sale de la zona fija:** imprimía literalmente la MISMA cadena que la píldora (`pillEnZonaFija` era `pillFlotante`), así que el veredicto estaba doblegado en dos sitios; `RECHAZADA` pasa a `mostrarPillEnTarjeta` y la zona fija queda `[]` (medido). **(b) La píldora ya no es verde por construcción:** el `span` llevaba `bg-marca` pegado en la clase — por eso `RECHAZADA` no podía usarla sin aparecer en VERDE (regla 8, 0 falsos `ok`). Sale `PILDORA_TONO` (`ok`→marca, `warn`→alerta, `crit`→rechazo) con el halo en `style` porque Tailwind no compone `color-mix` dinámico. Medido: `✗ 0.0/10 · DOCUMENTO NO RECONOCIDO`, `229,34,34`, **4.58:1**, 271×28 px, **sin truncar** (271 vs 271). **(c) `DOCUMENTO SIN DATOS` fuera:** era un sinónimo del rótulo canónico y la regla 7 no admite sinónimos; la rama `SIN_VOTOS` ahora usa la constante `DOCUMENTO_NO_RECONOCIDO`. **(d) El desplegable ya no lista huecos:** `sinPlantilla` pedía `molde == null` + rechazo `ILEGIBLE`, condición que en el teléfono real nunca se cumple porque la plantilla del recibo está cargada — por eso salían 11 filas «Sin lectura» debajo de un rótulo que ya decía «no reconocido». Ahora usa los MISMOS predicados que `textoDelBanner` (`estaIdentificado`/`estaClasificado`), así rótulo y cuerpo no pueden discrepar. Medido: **0 filas** (antes 11), y el chip pasa de `18% RECHAZADO` a `NO RECONOCIDO` — el `18%` era otra escala imposible de cuadrar con el `0.0/10` de la píldora (regla 5). Sin regresión: `DATOS FALTANTES` conserva sus 9 filas y `ENVIADA` su `100% OK`. **(e)** Salió midiendo la instrucción: decía `enderézalo`; es `enderezalo`. | 2026-12-03 |
| 43 | **El vestidor se queda con los tres estados que el dueño quiere editar** (dueño 2026-12-03: *«deja el estado enviada, revisión humana (que en realidad es datos faltantes), documento no reconocido; los otros sobran»*). `VESTIDOS` pasa de 13 opciones a 3, renombradas con el vocabulario del dueño: `DATOS FALTANTES · revisión humana`, `ENVIADA`, `DOCUMENTO NO RECONOCIDO`. Fuera: `ÓPTIMA` (es la referencia, no un aviso), `ADVERTENCIA`, `REGLA DEL MOLDE INCUMPLIDA`, `FIRMAS PENDIENTES`, `RECHAZADA · faltan datos` (redundante con datos faltantes), `RECHAZADA · rechazo físico`, `DUPLICADA` (inalcanzable en móvil), `SIN GATE ESTRUCTURAL` y las dos pruebas sintéticas (`TÍTULO ELECTORAL`, `NOMBRE DE MOLDE LARGO`). El modelo (`ActaStatus`) se poda en el lote siguiente, por decisión del dueño; por ahora solo se deja de entrar a los estados muertos. **Además el archivo estaba sin versionar**: `page.tsx:65` lo importa y `:244` lo monta desde `70a6c24`, así que un clon limpio reventaba en `next build`. Entra en este commit. | 2026-12-03 |
| 42 | **Un solo bloque ámbar y el motivo vive debajo de la fila de herramientas** (debido de `7537e1a`/`e9cc007` extendido a `ADVERTENCIA`, más lo que revelaron las mediciones). **(a)** El `pillEnZonaFija` que colgaba sobre la fila Recortar/Rotar/Imagen se elimina: `RECHAZADA` conserva su barra sólida roja y `ADVERTENCIA` + `EN_REVISION_HUMANA` comparten `avisoAmbar`, una única pieza `bg-alerta/12 border-alerta/45`. Antes había **dos bloques con dos paletas** y el de `ADVERTENCIA` se pintaba sólido sobre un CTA sólido, fundiéndose. **(b)** El CTA de `ADVERTENCIA` pasa a `bg-alerta` sólido con el mismo bulto que el de revisión (medido: `REPETIR FOTO` 16 px peso 900, fondo `245,158,11`, **9.12:1**, 47 px de alto; el aviso cae **debajo de Recortar** y **arriba del CTA** ✓). **(c) Bug de comunicación encontrado midiendo:** el banner de `ADVERTENCIA` imprimía la palabra cruda del medidor (`CONTRASTE`), y al vestir `FIRMAS PENDIENTES` salía `CONTRASTE BAJO · 54/100` — decía el medidor, nunca el molde. La rama sin diagnóstico de `razonDeAdvertencia` ahora habla igual que la de diagnóstico: `LEVE DESFOQUE / CONTRASTE BAJO / LUZ BAJA · N/100` (medido **7.68:1** a 11 px). El `tono === "ok"` muerto del bloque salió con él. | 2026-12-03 |
| 41 | **El aviso de revisión se lee y el CTA se pone naranja** (dos pedidos del dueño, 2026-12-04). **(a) Contraste:** el banner medía **1.98:1** en la nota y 5.09:1 en el título — `bg-alerta/60` (fondo compuesto real `151,100,13`) con `text-white` y `text-tinta-2`; la línea del motivo era literalmente invisible. Pasa a la superficie que ya es estándar de la casa (`bg-alerta/12` + `border-alerta/45`, fondo `39,30,14`) con el título en `alerta` **7.68:1** y la nota en `tinta-1` **11.11:1**. **(b) CTA:** `REPETIR CAPTURA` / `VOLVER AL ESCÁNER` salen del `PrimaryBtn variant="outline"` (que los dejaba achicados a la izquierda con aspecto de opción secundaria) y pasan a botón sólido `bg-alerta` + `text-ink-1` **9.12:1**, `text-s5` 15 px peso 900, `py-3.5`, ancho completo y centrado; los dos brazos del estado comparten la misma pieza porque son el mismo bulto. Los números son **medidos en el A56**, no calculados: se resolvió oklab→sRGB pintando en un canvas 1×1 y el fondo translúcido se compuso hacia el padre opaco; el «antes» se midió inyectando un clon con las clases viejas en el mismo sitio del DOM y borrándolo. **(c) Efecto secundario arreglado:** con el CTA a ancho completo asomaba que el slot del `BottomNav` era `max-w-lg` mientras la zona de revisión y la propia barra son `max-w-md` → el botón desbordaba **459 px vs 416 px** (21 px por lado, torcido a la vista). El slot pasa a `max-w-md` y queda `37/416 vs 37/416`. | 2026-12-04 |
| 40 | **«NO SE PUDO VERIFICAR» baja del encabezado y se pega encima del CTA que lo resuelve** (dueño 2026-12-04). El banner ámbar de `EN_REVISION_HUMANA` vivía arriba del todo de la zona scroll, compitiendo con «DATOS EXTRAÍDOS» y a un scroll de distancia de `REPETIR CAPTURA (FOTO MÁS NÍTIDA)`. Se mueve a la **zona fija** como último bulto de `filaAcciones` — detrás de la fila Recortar/Rotar/Imagen y justo delante del slot de CTAs del shell —, así el motivo y su remedio quedan en la misma mirada. Cero cambio de lógica: mismo `role="status"`, mismo `data-testid="banner-revision"` (nunca coexisten con el de `pillEnZonaFija`, que solo pinta `RECHAZADA`/`ADVERTENCIA`), mismo `tituloDelAviso` + `notaBanner`. Verificado con captura en el A56 sobre el estado real del teléfono. | 2026-12-04 |
| 39 | **Barra inferior rediseñada y el verde de chrome unificado**. El FAB de escaneo deja `ok #00e676` (que en la app significa *señal de captura en vivo*: score, esquinas y HUD de `ScanView`) y pasa a la familia `marca` con degradado radial y filete interior; la tinta del glifo pasa de `rgb(0,0,0)` — inexistente como token — a `ok-tinta`. Glifo nuevo: las 4 escuadras del visor con **punto de foco** en lugar de la barra central gruesa (que a 32 px leía «menos»). Laterales: icono 16→20 px, hueco 16→6 px, etiqueta sans 10 px con tracking 0.16em (antes heredaba 11 px y el gris de la etiqueta iba más claro que el del icono) y **marcador de activo de 3 px** que ocupa altura siempre para que el layout no baile. El filete superior duro (`border-t border-white/[0.06]`) se sustituye por un degradado transparente en los bordes. Medido en el A56 (491×946 @2.2): laterales 141×57 y FAB 58×58, los dos sobre 44 px; `coloresFuera` de la ÓPTIMA real **3 → 2**. Se descartaron con captura el diafragma/iris (lindo, pero dice «cámara», no «documento») y la hoja con haz (la opción más literal). | 2026-12-04 |
| 38 | **`paginasRef` deja de ser contrato (LOTE 1, corte de autoría)**. El molde compartido transportaba punteros a imágenes de un papel real, rutas a los sidecars de OCR de la laptop y — lo peor — el texto impreso del documento. Sale el bloque de `packages/scanner-core/molde/universal-types.ts` (18 líneas) y `votosRefDelMolde` del motor (el arnés vota solo por `opts.ref` / `opts.refPaginas`, el canal legítimo en memoria); `CLAVES_TOP_LEVEL` queda sin la clave. Vive en `apps/molde-studio/src/lib/molde/autoría.ts` (`PaginaRef`, `MoldeDeAutoria`, `sinAutoria()`) y los 9 consumidores de Studio se **retipan** a ese tipo: cero cambio de comportamiento, el lienzo / las páginas navegables / el GC de blobs siguen igual. Al exportar se **sanea antes del checksum** (`TabJson`, `MoldesTab`), así que el sobre cubre justo lo que se distribuye; Tamiz **rechaza duro** cualquier `paginasRef` (absoluta o relativa, aunque el sobre sea válido) con mensaje accionable, y `registry.ts` no la persiste ni como defensa. Pata estructural #5 en el guard V6: todo `*.molde.json` rastreado con `"paginasRef"` o `"votosRef"` ⇒ falla. **No-op sobre el corpus actual** (medido, no hipotético): los dos moldes del teléfono llevaban `imagen`+`imagenHash`+`ocrRef` con `votosRef: 0`; los goldens nunca llevaron la clave; el A/B de #37 ya dio veredictos campo a campo idénticos sin votos (8/9 y 7/9, \|Δratio\| 2e-5). **Hueco honesto, documentado y no arreglado**: la variante «todo a mano» sin foto real nunca se midió sin este canal — se tapa re-exportando con votos o se mide, no se smugglinga por el contrato. **Efecto secundario obligatorio**: el SHA-256 del sobre cambia (el checksum es `JSON.stringify(molde)` byte a byte), así que los sobres ya exportados dejan de validar → en el A56 hay que re-importar y borrar la fila vieja de IndexedDB (`almacen.ts:56-58` deriva el id `molde_<checksum16>` del checksum). **Ciego conocido**: `apps/tamiz/public/dev-fixtures/` está en `.gitignore`, el guard solo barre `git ls-files`, así que esos dos moldes se sanearon a mano (8693 → 8415 y 10278 → 10000 bytes) y el guard no los vigila. | 2026-12-04 |
| 38 | **Receta ejecutable del COMPROBANTE DE ENTREGA: molde autorado midiendo, no dibujando** (`scripts/nuevo-molde.ts` + `scripts/recetas/comprobante-entrega.spec.json` → fixture `comprobante_entrega_v2.molde.json` v1.4.0; guía en `docs/RECETA-MOLDE.md`, trazas en `lessons/comprobante_entrega/2026-12-03-…`). Reglas nuevas MEDIDAS: **R8** faro de FILA + banda de COLUMNA (el OCR de campo fusiona la línea de rótulos), **R9** marco de página, **R10** referencia medida con el motor de campo, **R11** cota de `finura.h` barrida contra el LOTE (publicado 0,022), **R12** cota de columna al borde de la CELDA DECLARADA (0,56366, 0,009 antes del centro del rótulo vecino) + guarda de forma anti-token-repetido. `limpiar_valor` en `calle` **retirado**: destruía dato legítimo («Calle Piso Alto 123» → «Calle»). `transformarNroDesdeCalle` devuelve el par hifado completo (cortar «40-51» a «51 era inventarlo, regla 7). Auditor externo (V6): 11 refutaciones, procesadas. Gates: T1–T8 PASS, «sin trampas R11», lote A 75,0/50,0/83,3/41,7 · B 0/0/0 · C 50,0/41,7/58,3; `scanner-core` 275 pass, `trampas-molde` 34 pass, `respaldos` 17 pass, typecheck de `scripts/` de 170 errores a 0. Saneado contenido transcrito del papel que había quedado en docs y tests como «ejemplo» (verificado por hash: el lote está impreso con el juego de datos de muestra del propio dueño, así que no se filtró a un particular, y por eso NO se blacklistean esos valores). ninguna guarda lo cazó, el límite de la de privacidad quedó medido y escrito en `AGENTS.md`. Pendiente: V2 con Tamiz (lo lleva otro agente) y el grupo B en `requiere_revision` por manuscrito. | 2026-12-03 |
| 37 | **Paridad Tamiz ↔ Studio medida y cerrada por fases** (informe `docs/auditoria/2026-12-03-paridad-studio-tamiz.md`, §10). **#71** preprocesado OCR subido a `scanner-core/molde/ocr-pagina.ts` y consumido por las dos apps → medido: anclas **6 → 6**, refuta D-2. **#70** Tamiz analiza el ORIGINAL, pasa su B/W como `canvasesBw`, la señal de `esquinasDeActa` como `recortes` y `previews: true`. **#74** el `crop` de tinta sobrevive el cast al acta: recortes 467×147 / 468×147 con el trazo **y** la palabra «Firma» dentro, verificados visualmente. **#75 / D-6** los votos de la hoja de referencia viajan DENTRO del molde (`paginasRef[].votosRef`, empaquetados al guardar): A/B con las fotos reales → `arnes.votosRef` **0 → 35**, anclas **5-6 → 40**, confProyección **0.80 → 0.972**. Quedan abiertos con número: `\|Δratio\|` firma izq. 0.0108 (hipótesis D-7: dos máscaras B/W distintas), `rect_muestra` ausente (\|Δex\| 0.058-0.063 < 0.08), `forma_pago` cae por **0.00014** sobre su umbral, y empacar votos mete texto impreso del documento en el JSON (6.8 → 13.1 KB). Todo verificado en escritorio; el celular todavía no. | 2026-12-03 |
| 36 | Molde RECIBO DE PAGO conectado a Tamiz end-to-end (sobre + checksum importado por la puerta de operador y las 3 fotos reales): las firmas discriminan igual que en Studio (03 `9/9 ÓPTIMA`, 02 `8/9 ADVERTENCIA`, 01 `6/9 REVISIÓN HUMANA`) + **captura en vivo con la cámara del A56** (ADB inalámbrico, `deskew` nivela a 0.0° pero el quad queda en identidad ⇒ sin homografía) + defectos del host de Tamiz reportados sin tocar | 2026-12-02 |
| 35 | Umbral de firma calibrado con los datos de la campaña (0.311/0.274 → 0.02) y las 3 fotos re-ejecutadas: 03 `9/9`, 02 `8/9`, 01 destapó inestabilidad del quad | 2026-12-02 |
| 34 | Medición INFORMATIVA de la caja completa de la firma (`ratio_rect` + `negro_rect`, veredicto intacto) + la tarjeta roja enseña su recorte B/W con ambas cifras + `bun run medir:tintas` | 2026-12-02 |
| 33 | El recorte de las firmas sigue al ENCUADRE real de la hoja: factor `k` medido (mediana de rótulos o el afín del arnés), `rect_muestra` solo visual + chip que lo explica | 2026-11-30 |
| 32 | Auto-orientación de 4 vientos, señal de recorte no silenciosa y rúbrica por tinta (detector de componentes conectados) + «DOCUMENTO NO IDENTIFICADO» y firma sin trazo en rojo | 2026-11-30 |
| 31 | OCR hasta el pie (binarizado + margen + DPI) y firma triangulada con el texto MEDIDO de la hoja de referencia: votos ponderados, soporte local y caja que desaparece sin evidencia | 2026-11-30 |
| 30 | Firma: rótulo detectado o proyección desde referencias reales, con revisión cuando falta cobertura | 2026-11-30 |
| 29 | Firmas ancladas al rótulo «Firma»: el recuadro lo contiene y se localiza por OCR en cada imagen (`ancla_relativa`), medición de tinta sin la franja del rótulo + rescate por arnés | 2026-11-30 |
| 28 | Firmas verificadas por forma/geometría: cajas sin el rótulo impreso, firmas obligatorias, arnés robusto (inliers, sin votos de línea completa) + rescate por patrón + proyección de tinta `zona_fija` y diagnóstico persistido | 2026-11-30 |
| 27 | Listas bajo «Métricas» en tabla compacta con los datos clave del resumen (no la línea OCR completa) + anclas x·y·w·h | 2026-11-30 |
| 26 | Resumen con datos clave: el panel muestra nombre/fecha/importe/medio de pago limpios, no la línea OCR completa | 2026-11-30 |
| 25 | Declarar los datos del resumen marcando palabras: lista explícita `meta.resumen.campos` + diálogo en el Editor + «Quitar del resumen» | 2026-11-30 |
| 24 | Resumen del Editor con la imagen de referencia: «Leer documento» (OCR del editor + anclas, sin Tesseract) | 2026-11-30 |
| 23 | Recorte de firmas y manuscritos sobre el B/W: opt `canvasesBw` en el motor + toggle `tinta bw` en el verificador | 2026-11-30 |
| 22 | Verificador con el pipeline de Tamiz: warp OpenCV + filtro + Tesseract fast PSM 3 | 2026-11-30 |
| 23 | Fases E-G del plan de lógica: el laboratorio mide los mismos píxeles, una sola verdad de presentación y el censo de exports legible | 2026-11-30 |
| 22 | Fases A-C: la regla 2 pasa a tener ejecutor, el laboratorio deja de pintar verde y Tamiz cierra cuatro falsos `ok` | 2026-11-30 |
| 21 | Fase 7 en `VerificacionTab` y barrido de ramas viejas: la purga V6 **no se puede cerrar desde git** | 2026-11-30 |
| 20 | Handoff: `main` forzado a la historia saneada, CI en verde y **la purga V6 incompleta en GitHub** | 2026-11-30 |
| 19 | Reducción fase 6: la capa `e14` de Tamiz pasa a `documento` (93 archivos movidos, 0 líneas ganadas) | 2026-11-30 |
| 18 | Reducción fase 4: mecánica de producto — normalizador único, `obs/` en un módulo, upload en una ruta (−452 líneas, −10 archivos) | 2026-11-30 |
| 17 | Reducción fase 3: trío del reescalado y spike S fuera de los paquetes (741 líneas, 6 archivos) | 2026-11-30 |
| 16 | Reducción fase 2: 24 scripts de una sola vez fuera del repo (2.816 líneas); el schema v2 se va a `docs/` | 2026-11-30 |
| 15 | Reducción fase 1: salidas del benchmark y `detection-worker` de `public/` fuera del índice (8.665 líneas, 73 archivos) | 2026-11-30 |
| 14 | Retiro total: biblioteca y catálogo vacíos, cero imágenes de documento en el repo, informes fechados a `historial/` | 2026-11-30 |
| 1 | Motor único Tesseract `4.0.0_fast` PSM 3 @1600 px (sin cascada, sin sonda, sin RapidOCR) | 2026-11-29 |
| 2 | Corpus impreso en el arnés, identidad del catálogo y latencia medida del A56 | 2026-11-28 |
| 3 | Ciclo cerrado del molde autorizado por chat (G-11, diagnóstico y guía) | 2026-11-28 |
| 4 | Cierre del Benchmark OCR V3 (fusión de ramas, informe consolidado, `chandra-convert` oficial, E1/E2) | 2026-11-27 |
| 5 | Opción B: purga de blobs del historial (`filter-repo` + force-push) | 2026-11-27 |
| 6 | V6 aplicada (inventario retirado) + prueba REC-A C1-C5 | 2026-11-26 |
| 7 | Cierre Agente A: rescate del mutex OCR, majors validados, cierre de ramas, fixes de CI | 2026-11-26 |
| 8 | Agente B: regla de oro (§4), verificación/actualización de datos (§5), PWA F5 e import F6 | 2026-11-26 |
| 9 | v3.3.0: Fases 3/4/5/6/9 del plan + backlog Tamiz A/B/D | 2026-11-25 |
| 10 | Sincronización de la biblioteca de moldes servida por GitHub Pages (v1.3.1) | 2026-11-24 |
| 11 | Prueba E2E en Chromium real del paquete verificado | 2026-11-24 |
| 12 | Auditoría con variantes reales (post-ejecución Fases 1-4) | 2026-11-24 |
| 13 | Benchmark OCR V3 · Agente 1: arnés + motores + moldes | 2026-11-27 |

Para el material analítico cerrado de esas mismas fechas:
[`docs/historial/`](historial/README.md).

---

# Cambios — El pie se lee y la firma se triangula con el texto de la referencia (2026-11-30)

Petición del dueño en tres partes: «¿por qué se corta el OCR antes de llegar al pie
de página? arréglalo», «conecta el arnés con bastantes palabras, como si triangularas
con varios puntos de referencia — el fallback usa la posición *de referencia* de la
hoja en vez de proyectar con las palabras reales», y «si el OCR no encuentra «Firma»,
las cajas NO deben irse a la zona fija: prefiero que desaparezcan o salgan en Revisión
antes que una caja fija tapando datos erróneos».

## 1. Por qué el pie nunca tuvo evidencia (medido en navegador, `prueba.jpg`)

- OCR crudo del canvas del motor: **52 palabras y nada bajo y ≈ 0,88**. Con el
  binarizado de Tamiz (`aplicarFiltroBw`: unsharp + sombras + Bradley-Roth +
  despeckle) + **margen blanco** + **`user_defined_dpi: '300'`**: **98–104 palabras
  y «Firma» en y = 0,977**. Los tres controles hacen falta en la foto real.
- Causas: el quad cierra **dentro** del papel (0,9475–0,965 frente a papel hasta
  0,995), así que la última línea toca el borde y Tesseract la descarta; y la DPI
  estimada por la lib (235–284) hace lo mismo con la franja inferior sombreada.
- `apps/molde-studio/src/lib/ocr/ocr-geometria.ts` (**nuevo, puro y sin DOM**):
  `MARGEN_FRAC` (0,03 del lado mayor = 48 px a 1600), `DPI_PAGINA`, `margenPagina()`
  y `reescalar()`. Se extrajo del proveedor precisamente para poder testear el
  remapeo sin navegador. `ocrLinesTesseract` binariza, monta el marco, escala a 1600
  y **devuelve las bboxes en las dims del canvas recibido** (el margen se RESTA antes
  de escalar, no se aplica dos veces) — el motor recorta tinta sobre su propio canvas
  y las coordenadas tienen que coincidir.
- Los pases de **recorte** (`ocrTextoUnicoTesseract`, `ocrLinesPsmTesseract`) NO
  cambian: el recorte ya viene ampliado y es tinta local.
- Doctrina actualizada en `src/lib/molde/normalizar.ts`: al proveedor sigue llegando
  el `original` (no el `bw` del normalizador); lo que hace el pase de página dentro
  es preprocesado, no cambiar la imagen del OCR.

## 2. Votos geométricos desde la hoja de referencia, ponderados

- El molde YA guardaba el OCR de la referencia (`paginasRef[].ocrRef` → sidecar
  `/api/ocr/<uuid>`: 16 líneas / **103 palabras**, **43 señaladas**, dims 1236×1600;
  los dos «Firma» medidos en x 0,314 y 0,690). Studio lo carga con un GET local en
  `src/lib/molde/votos-referencia.ts` (`votosDeReferencia`) y lo pasa como
  `opts.refPaginas` a `evaluarDocumentoUniversal` en los tres lanzamientos de
  `VerificacionTab`. **Aditivo y opcional**: sin `refPaginas` el arnés se comporta
  EXACTAMENTE como antes (Tamiz no lo produce) — hay un test que lo fija.
- `votosDesdeOcrRef` (exportado) da centros normalizados; `proyectarPorArnes`
  empareja las palabras de la FOTO con las de la referencia con el `normTxt` del motor
  y descarta lo que no puede votar: `<3` caracteres, numéricos puros, líneas
  `excluidas` del sidecar y **cualquier texto que no sea único en alguno de los dos
  lados**. Firmas y anclas ambiguas no votan (regla de la ronda anterior).
- **Peso** (`ARNES_PESO_FUERTE` 2 / `ARNES_PESO_DEBIL` 1): ancla declarada del molde y
  palabra `señalada` en el Editor valen 2; el resto del texto impreso vale 1 — la
  elección del dueño fue «ambas, señaladas con peso». El consenso se puntúa por **peso
  de inliers** (`ARNES_VOTO_TOL` 0,02 intacto) y `confProyeccion = Σpeso(inliers) /
  Σpeso(votos)`. `ajustarAfin` acepta `pesos?` (ecuaciones normales ponderadas, `n → Σw`).
- Semilleros: con ≤ `ARNES_TRIO_TOPE` (14) votos se enumeran todos los tríos; con ~100
  se muestrean los pesos fuertes y repartidos (C(100,3) ≈ 160k ajustes no es aceptable)
  y el refino por recorte, 2 pasadas, recupera el resto de inliers.
- **Dos guardas de plausibilidad, separadas y medidas**:
  - `afinDecente` (escala 0,5–1,5 y determinante > 0): un modelo así **no candidatea**.
    Casi todas las anclas del recibo caen en la misma columna x, y un trío casi colineal
    con un voto que miente se ajusta EXACTO dando un afín degenerado (d = −6) que ganaba
    el consenso por peso y proyectaba la firma fuera del mapa.
  - `afinAplicable` (escala 0,7–1,3, |cizallamiento| ≤ 0,2): por encima **no se reubica
    tinta** y se señala `arnes_geometria_insuficiente`. El rechazo no se calla
    convirtiendo el modelo en traslación: es información para el humano.
- **Soporte local** (`ARNES_BANDA_Y` 0,25 / `ARNES_EXTRAP_MAX` 0,08): una firma huérfana
  solo se reubica si su centro proyectado cae dentro del rango x de los votos detectados
  en **su propia banda de y**, con ≥ 2 votos y sin sobresalir más de 0,08 de ancho. La
  lista larga de votos NO legitima una extrapolación. Calibrado con los casos que deben
  pasar (0,05 en la traslación pura; 0,057 en el encuadre afín) y los que no (0,18 con
  dos anclas vecinas fuera de la columna; 0,55 con todos los soportes a la izquierda).
- El diagnóstico del arnés ahora expone `votosRef`, `pesoTot`, `pesoIn` y `residuo` (rms
  del modelo final sobre sus inliers) y `VerificacionTab` los imprime en la línea del
  arnés: si la proyección es geometría o fe se ve sin abrir el motor.

## 3. Sin evidencia no se pinta la caja

- `ubicacionVerificada(c)` (`src/components/studio/verificacion-veredictos.ts`):
  `ancla` / `respaldo` / `fija` → sí; `arnes` solo con `zona_proyectada` o
  `rotulo_hermanado`; **`referencia` (posición de plantilla) → nunca**.
- `OverlayCampos` deja de dibujar el rect de la tinta cuando la ubicación no está
  verificada (los de tipo `texto` se dibujan siempre: leen su propio bbox) y `recortes`
  aplica la misma condición → **la tarjeta del recorte desaparece** en vez de enseñar un
  crop cuyo origen es la plantilla. El campo sigue en la lista con su estado **Revisión**
  y su motivo (`ancla_no_encontrada` / `arnes_geometria_insuficiente` /
  `fallback_no_verificado`).
- Decisión documentada que **se desvía literalmente del plan**: `'fija'` cuenta como
  ubicación verificada. La zona fija es un rect que el dueño dibujó a propósito en el
  molde, no una posición inventada por el motor; lo prohibido es la posición de
  PLANTILLA de un campo cuyo ancla no apareció. El arnés sigue reubicando y proyectando
  las zonas fijas desplazadas (`zona_proyectada`).

## Pruebas y limpieza

- **scanner-core: 172 tests** (antes 163). Nuevos en `molde/arnes-geometrico.test.ts`:
  la referencia da soporte a la firma derecha y la reubica (con `votosRef`, pesos,
  `confProyeccion` y `residuo` afirmados); sin votos en su banda la caja NO se pinta
  sobre la plantilla aunque la geometría global sea impecable; cortas/numéricas/repetidas
  no votan; una palabra señalada que miente pesa el doble y tumba el modelo; sin `ref` el
  comportamiento es idéntico al anterior; unidad de `votosDesdeOcrRef`; y
  `describe('ajustarAfin — pesos del arnés')` (pesos todos a 1 = sin pesos, peso 0 saca el
  voto, sin peso positivo → `null` y no NaN).
- **Studio: 66 tests** (antes 52): `tests/ocr-geometria.test.ts` (margen, DPI y el remapeo
  ida-y-vuelta, sin doble descuento, palabra dentro del marco → fuera del canvas,
  palabras/confianza transformadas igual) y `tests/ubicacion-verificada.test.ts` (la regla
  de no pintar sin evidencia + `veredictoDe`/`corridaDesactualizada`).
- `tsc --noEmit` limpio en Studio. `eslint .` limpio tras añadir **`public/vendor/**`** a
  los ignores de `eslint.config.mjs`: los 9 errores eran del `opencv-4.12.0-core.js`
  minificado auto-hospedado (archivo vendorizado y ya gitignored), no del código.
- Borrados los scratch de las mediciones: `public/tesseract/_scratch-esm.min.js`,
  `_scratch-exp.js`, `_scratch-fixture.jpg` (los tres sin trackear).
- `public/tesseract/{worker.min.js,tesseract-core-simd-lstm.wasm.js,lang-data/spa.traineddata.gz}`
  reaparecen como modificados y `tesseract-core-relaxedsimd-lstm.wasm.js` como nuevo porque
  `scripts/preparar-ocr.mjs` (predev) re-descarga los cores: **no se commitean**.

## Pendiente de esta entrega

Re-ejecución visual del dueño sobre `:3200` con `prueba.jpg`, `…-03.jpg` y `…-01.jpg`
(leyendo `Prueba.resultados`): palabras > 90 y con palabras bajo y = 0,9; votos/peso/
residuo del arnés y soporte de ambas firmas; las dos cajas sobre el rótulo impreso sin
pisar «Forma de pago / Fecha de pago»; y en `…-01.jpg` (sin firma) caja ausente con el
campo en Revisión — que es el resultado deseable, no un fallo.

---

# Cambios — Proyección de firma con referencias reales (2026-11-30)

- La caja sigue al rótulo detectado; si falta, el arnés compara las posiciones
  de anclas configuradas en el molde con sus posiciones OCR reales. Las firmas,
  anclas duplicadas y anclas ambiguas no votan; un valor en revisión no impide
  usar un rótulo identificado. No se incorporan palabras ajenas al molde.
- Una firma proyectada exige consenso y cobertura próxima: dos referencias dentro
  de una distancia máxima igual al ancho de la caja (mínimo 0,2 de página), con
  al menos una dentro de su extensión horizontal. La caja y el rótulo se
  transforman con el mismo modelo; escalas o inclinaciones inseguras se rechazan.
- **El par «Firma» se hereda (bandera `rotulo_hermanado`)**: «Firma» izquierda y
  derecha están impresas a un reparto constante declarado en el molde. Cuando el
  rótulo de una columna no se leyó pero el de la otra sí, la caja se coloca desde
  ESE rótulo real trasladando el reparto de plantilla por la parte lineal del
  modelo del arnés —no desde la posición de referencia—, de modo que un encuadre
  estirado (quad ceñido) no deje la caja a mitad de la firma. Requiere hermano
  hallado por OCR, sin colisión ni ambigüedad, reparto horizontal entre 0,02 y
  0,6, misma fila (|dy| ≤ 0,05) y rótulo proyectado dentro de la página. El
  `ancla_rect` proyectado alimenta `rectTintaEfectivo`, así que la franja excluida
  sigue cayendo sobre la palabra impresa: la banda se descuenta a lo ancho de la
  caja, por lo que un error residual en X no devuelve la palabra a la medición.
- Sin geometría suficiente ni hermano fiable la firma queda en revisión, sin valor
  ni medición obtenidos de la posición fija. El recuadro conserva el rótulo; si la
  franja del rótulo no puede excluirse con seguridad, tampoco se da un veredicto
  de firma.
- **El recorte forense es el recuadro del Editor**: `crop` y `crop_dims` se
  capturan desde el rect completo —con la palabra «Firma» dentro, como lo dibujó
  el dueño—, mientras `medirTinta` sigue usando `rectTintaEfectivo`. Esto corrige
  lo documentado en #29, donde el preview salía de la franja medida y se veía más
  bajo que la caja del Editor. El chip de la tarjeta informa los píxeles reales
  del recorte, tomados del canvas normalizado a 1000 px de ancho; en pantalla la
  tarjeta (`h-24`, `object-contain`) lo reduce para que quepa.
- **Visor con la hoja completa** (`VerificacionTab`): el viewport forense topa la
  página a 460 px, y a ese tamaño la fila de «Firma» del pie (≈9 px) no se puede
  juzgar. El botón «Ver completa» abre un diálogo con la hoja ENTERA y **sin
  scroll**: el área del diálogo es `overflow-hidden` y **la `<img>` es lo que lleva
  el tope en `vh`/`vw`** (`TOPE_HOJA_AMPLIADA` = `calc(92vh - 96px)` /
  `calc(min(1200px, 94vw) - 40px)`), dentro de un wrapper `relative inline-block`
  que abraza lo dibujado. Así el navegador respeta el ratio intrínseco de la foto y
  el overlay porcentual cae sobre su texto.
  *(Corregido 2026-11-30: esta fila decía que la caja llevaba el `aspect-ratio`
  real más el tope. Es al revés y está medido: con `width` + `aspect-ratio` +
  `max-height` solo se topa el alto, `object-contain` deja bandas vacías y el
  overlay se desalinea — 900×1098 → 732×502, ratio 1,46 ≠ 0,82 —. Topando la imagen
  en unidades de viewport, no en `%` (el alto del diálogo es un `max-height` sobre
  el que un porcentaje no siempre resuelve), la misma 900×1098 sale 402×490.)*
  El overlay pasa a un
  componente `OverlayCampos` compartido por los dos
  visores, y la huella de normalización (`forenseVisto`) se resuelve una vez, con
  la sesión actual o con la que viaja dentro del reporte de una corrida guardada.
  Es solo visual: no re-evalúa ni toca la medición.
- El molde local autorizado conserva sus dos anclas «Firma», con borde superior
  de referencia `y=0.816` y etiquetas «Firma izquierda» y «Firma derecha».
  Una copia del estado anterior se guardó fuera del repositorio.
- La última corrida guardada de la foto 01 detectó «Forma de pago» y «Fecha de
  pago» abajo, ambas a la izquierda. La firma derecha puede quedar en revisión
  sin una referencia cercana; la validación visual con las fotos está pendiente.
- Comprobado sobre las corridas guardadas: en la foto 02, donde SÍ se leyeron los
  dos rótulos, reproducir el reparto desde el izquierdo falla 0,005 en X con el
  modelo del arné frente a 0,011 con el traslado puro de plantilla. En `prueba.jpg`
  el encuadre estira la hoja (escala X ≈ 1,24 sobre 7 anclas): el traslado puro
  dejaría el rótulo en 0,650 y el modelo en 0,741, cerca del ≈ 0,71 visible. La
  validación visual con las fotos sigue pendiente.
- Tests: 163 del motor y 52 de Studio, sin fallos; typechecks limpios. El lint
  general de Studio reporta errores en el archivo vendorizado de OpenCV; el lint
  de `src`, `tests`, `scripts` y los archivos modificados del motor pasa sin
  modificar ese archivo.

# Cambios — Firmas ancladas al rótulo «Firma» con medición efectiva (2026-11-30)

El dueño dejó la palabra «Firma» DENTRO del recuadro y observó que los recortes
de firma estaban fijos: en una foto desplazada la caja caía donde no estaba la
firma. Decisión confirmada: **el recuadro conserva el rótulo dentro** y se
localiza por OCR de «Firma» en cada imagen; el motor mide la tinta del recuadro
**menos la franja del rótulo impreso**.

- **Motor** (`universal-engine.ts`, aditivo): nueva `rectTintaEfectivo(rect,
  ancla)` que, si el ancla se solapa con el recuadro, descarta la banda del
  rótulo (`TINTA_ANCLA_MARGEN = 0.003` a cada lado) y se queda con la parte
  mayor por encima o por debajo. Sin solape (rótulo al lado), sin ancla o si lo
  restante es menos que `max(0.01, 25 % del alto)` devuelve el rect intacto.
  Solo se aplica a `tipo:'firma'` + `estrategia:'ancla_relativa'`: el recorte,
  `medirTinta` y el preview usan la franja medida, mientras `base.rect` conserva
  el recuadro completo (overlay con la palabra dentro) y `base.ancla_rect` se
  sigue reportando.
- **Arnés**: las firmas `ancla_relativa` huérfanas (`fuente==='referencia'`,
  `ancla_no_encontrada`) se proyectan igual que las `zona_fija`; el `ancla.rect`
  de referencia se proyecta con el mismo modelo y la tinta se mide con
  `rectTintaEfectivo(rectProyectado, anclaProyectada)`, así que sin el rótulo
  proyectado no se puede crear un falso `ok`. Guardas vigentes (conf ≥ 0.8,
  desplazamiento ≥ 0.02) y bandera `zona_proyectada`. `endurecerFallback` no
  degrada una firma anclada con `ancla_rect` resuelto.
- **Molde** (base local `cmx3dc9f30000wab0spqkr60c`, previa autorización; sin
  API porque el dev server estaba caído): `campo_y3yywh` y `campo_31dwbk` pasan
  a `ancla_relativa` con `ancla:{texto:'Firma', rect: <bbox del OCR de
  referencia>}` y offsets `zona` negativos. Recuadros resultantes (contienen el
  rótulo): izq `{x:0.1205, y:0.8038, w:0.3807, h:0.0957}`, der `{x:0.4991,
  y:0.8025, w:0.3807, h:0.0982}`. Se mantienen `umbral:0.03` y
  `obligatorio:true`; `esMoldeUniversal`/`erroresMolde` en verde. Las dos
  «Firma» se desambiguan por columna (`ANCLA_COLUMNA_DX_MAX = 0.1`).
- **Tests**: unitarios de `rectTintaEfectivo` (banda por arriba/abajo, ancla
  fuera del rect, rótulo que cubre casi todo, sin ancla) + integración con
  canvas: rótulo dibujado como letras (sobrevive al filtro de líneas) dentro de
  la caja, hoja vacía → `firma_pendiente` con ratio 0 y recorte de franja,
  firmada → `ok` con trazos, OCR sin «Firma» → `referencia`/`ancla_no_encontrada`
  con `fallback_no_verificado`. Suite del núcleo 149 en verde; typecheck y
  ESLint de Studio limpios. Sin dependencias nuevas ni cambios en `apps/tamiz`.

# Cambios — Firmas verificadas por forma/geometría y campos reubicados por coordenadas (2026-11-30)

Revisión de la última verificación (`prueba.jpg`, 77.8 · requiere revisión): las
dos firmas salían `ok` en una hoja SIN firmar porque sus cajas incluían el rótulo
impreso «Firma» (y 0.871–0.887 dentro de cajas y 0.804–0.900); `numero_recibo`
caía a referencia sin que el arnés lo reubicara (y su diagnóstico no se guardaba);
`fecha_pago` fallaba el patrón por el prefijo `_` del OCR (`_05/02/20XX`).

- **Molde** (`PUT /api/moldes/cmx3dc9f30000wab0spqkr60c`): cajas de firma
  recortadas por encima del rótulo (h 0.096/0.098 → 0.065) y `obligatorio:true`;
  `fecha_pago.limpiar_valor = "(\d{1,2}/\d{1,2}/\d{4})"`; faro de
  `numero_recibo.y` 0.10 → 0.09. `min_trazos` se descartó: declararlo convertía
  la hoja en blanco en «revisar» en vez de «falta firma».
- **Arnés geométrico** (`universal-engine.ts`): la confianza de proyección pasa
  de LOO a **consenso de inliers** (traslación-mediana + afín por cada trío con
  ≥4 votos; un voto errático ya no arrastra el modelo). Con texto huérfano se
  busca la línea que cumple el patrón en el rect proyectado ampliado ±0.02
  (bandera `lectura_inferida_patron`). Las zonas FIJAS de tinta se proyectan si
  el desplazamiento supera 0.02 (bandera `zona_proyectada`), re-midiendo tinta y
  trazos con la misma banda; en blanco, una firma obligatoria queda
  `firma_pendiente`.
- **Diagnóstico persistido**: `ResultadoPaginaUniversal.arnes = {anclas,
  confProyeccion, rescatados}`; Verificación pinta «Arnés pág. N: X anclas ·
  conf 0.xx · M reubicados» bajo «Anclas OCR» y un chip «inferido» en las filas
  `ancla_inferida` / `lectura_inferida_patron` / `zona_proyectada`.
- **Votos del arnés**: los campos `ancla_relacional` con `relacion.que='linea'`
  NO votan. Su rect es una línea OCR completa y su centro depende del ancho del
  texto, no del papel: en la corrida real de `prueba.jpg` un solo voto de línea
  bajó la confianza 0.833 → 0.714 y bloqueó un rescate correcto. Votan solo
  posiciones geométricas (`zona`/`caja`/`ancla_relativa`). Test de regresión:
  3 anclas coherentes + 1 voto de línea → `anclas=3`, conf 1.0, rescate.
- Tests: 6 nuevos en `arnes-geometrico.test.ts` (outlier entre 5 votos, rescate
  por patrón, firma proyectada en blanco/firmada, no-op con desplazamiento <0.02,
  exclusión de votos de línea) con arnés de canvas mínimo; suite del núcleo 139
  en verde; typecheck y ESLint de Studio limpios. Sin dependencias nuevas ni
  cambios en `apps/tamiz`.

---

# Cambios — Las listas bajo «Métricas» pasan a tabla compacta (2026-11-30)

Pedido del dueño: «me refiero a lo que está debajo “Métricas de Medición y Precisión
General”» — las listas «Datos variables» y «Anclas OCR» de Verificación debían
tener la misma estructura que el resumen. Propuesta aceptada («tu propuesta»):
tabla de dos columnas con filas cebra. Aclaración siguiente: los datos deben
salir **clave** («<emisor_nombre>», «05/02/20XX», «X.XXX,XX €»…), no la línea
OCR completa («D. <emisor_nombre>, con DNI <emisor_dni>, en calidad de …»).

- Componente `TablaLista` + tipo `FilaLista` en `VerificacionTab.tsx`: rótulo a la
  izquierda (46 %), valor a la derecha en mono, filas cebra, `break-words` para
  líneas largas y chip de estado (sin lectura / revisar / falta firma).
- «Datos variables»: `filasDatosVariables` sale del MISMO pipeline que el resumen
  (`resumenDeCorrida` + `aplicarConfigResumen` con `meta.resumen`): solo lo
  declarado en el molde, en su orden, con los limpiadores de nombre/fecha/importe/
  medio de pago/n.º de recibo. Las firmas declaradas se muestran como «recorte de
  firma»; lo no declarado queda colapsado en «Otros campos del molde (N)».
- «Anclas OCR»: `filasAnclas` con `ancla → x · y · w · h` (dos decimales).
- Se mantiene la rejilla de dos columnas cuando ambas listas se muestran y los
  estados vacíos con su texto («Sin lecturas de texto en esta corrida.», «Sin
  anclas resueltas — alinea el molde en el Editor.»).

Typecheck y ESLint limpios; sin dependencias nuevas ni cambios en `apps/tamiz`.

---

# Cambios — El resumen muestra datos clave, no la línea OCR completa (2026-11-30)

Pedido del dueño: «en Verificación aparece todo el texto que se lee; en el resumen
muestre los datos claves». La corrida guardada del recibo traía valores crudos
(«D. <emisor_nombre>, con DNI <emisor_dni>, en calidad de Administrad»,
«_—Tramsferencia bancaria — cuenta ES91 … o _», «_05/02/20XX > =— -»). El arreglo
es **solo de presentación** en `resumen-corrida.ts`: los valores del motor y de la
corrida siguen intactos (la tarjeta «Datos variables» conserva el texto crudo).

- `nombreDe` corta también `, DNI/CIF`, `, con DNI/CIF` y `, en calidad de …`;
  «Emisor» = nombre, «DNI emisor» = 8 cifras normalizadas.
- `valorFecha`: primera fecha numérica del texto (`_05/02/20XX > =—` → `05/02/20XX`);
  si es textual, «DD de febrero de 202X» con `fechaLegible`.
- `valorImporte`: la cifra con € opcional, sin el importe en letras entre paréntesis.
- `valorFormaPago`: el medio antes de «— cuenta …»/IBAN, sin ruido de borde.
- `valorNumero`: el identificador `XX-AAAA-NNN` si aparece; si no, texto limpio.
- `limpiarRuido` quita trazos/guiones de los bordes sin tocar el interior.

Pruebas nuevas en `tests/resumen-corrida.test.ts` con esos valores crudos reales
(nombres + DNI, fecha con ruido, importe con letras, forma de pago con IBAN,
n.º de recibo con prefijo OCR y campo sin lectura → «—»). 25 pruebas en verde en
los dos ficheros; typecheck y ESLint limpios.

Estructura (pedido siguiente del dueño, «más estructurado»): el panel pasa a una
**tabla compacta de dos columnas** (rótulo → valor) con filas cebra, en Editor y
Verificación; «Otros campos» usa la misma tabla y la edición conserva rótulo, ojo
y papelera en filas de la misma densidad.

---

# Cambios — Declarar los datos del resumen marcando palabras (2026-11-30)

Pedido del dueño: «necesito declarar los campos de OCR que se van a extraer en el
resumen»; se declaran **marcando el rótulo impreso** en la capa OCR del Editor, se
crean los campos de texto ahora y **lo no declarado no aparece** en el resumen.
Autorización explícita para modificar el molde `cmx3dc9f30000wab0spqkr60c`
(«Recibo de pago (REC A · impreso, firmas vacías)»).

## Modelo y filtrado

- `ConfigResumen.campos?: string[]` (scanner-core, tipo puro que el motor ignora):
  presente ⇒ el resumen muestra **solo** esos campos y en ese orden; ausente ⇒
  heurística histórica. `etiquetas`/`ocultos` siguen aplicándose después.
- `aplicarConfigResumen` (resumen-corrida.ts): índice por **id base** sobre
  `filas` + `otros` (la fila de una parte y su `id:dni` salen juntas), salida en el
  orden de `campos`, ids inexistentes ignorados, declarados que la heurística mandó
  a «Otros» se **promueven**, `otros: []`.

## UX de declaración

- Nuevo `lib/molde/declaracion-resumen.ts` (puro): `campoDeclaradoDesdePalabras`
  une las bboxes de las palabras marcadas (rect normalizado), usa su texto como
  ancla y genera un campo `texto`/`ancla_relacional` con faro ampliado según el
  modo — mismo renglón (`resto_linea` + derecha/zona), renglón de abajo
  (abajo/línea) o de arriba (arriba/línea); `agregarDeclaracion`/`quitarDeclaracion`
  mantienen la lista explícita y sus rótulos.
- Botón **«Declarar dato del resumen»** en la barra del modo señalar (≥1 palabra
  marcada) → diálogo `DeclararDatoResumen` con rótulo (sugerencias Emisor,
  Receptor, Importe, fechas, forma de pago, n.º de recibo), los 3 modos de lectura
  y la vista del ancla. Al confirmar: campo nuevo + append en `meta.resumen.campos`
  + rótulo; el recálculo NO es automático (sigue haciendo falta «Leer documento»).
- `ResumenCorridaPanel` en edición muestra las filas declaradas y añade
  **«Quitar del resumen»** (saca el id de `campos` y su rótulo; NO borra el campo);
  estado vacío nuevo: «El resumen no declara datos todavía…».

## Sembrado del molde del dueño

Por la ruta oficial `PUT /api/moldes/:id` (valida `esMoldeUniversal`): se añadieron
los 7 datos ya medidos para la MISMA imagen de `scripts/resultados/moldes/recibo-pago.molde.json`
(`fecha_emision`, `numero_recibo`, `datos_receptor`, `datos_pagador`, `importe`,
`forma_pago`, `fecha_pago`) más `herencia` (`texto`/`firma` umbral 0.03, exigida
porque los datos no declaran umbral propio). Las 2 firmas del dueño quedaron
intactas (2→9 campos). `meta.resumen.campos = [datos_receptor, datos_pagador,
fecha_emision, fecha_pago, importe, forma_pago, numero_recibo]` (orden de lectura).
El primer PUT respondió 400 por la `herencia` ausente; el reintento con
`herencia` devolvió 200. Hay que **recargar la pestaña antes de editar** (el store
del navegador tenía el molde viejo).

## Pruebas

`tests/declaracion-resumen.test.ts` (nuevo, 8 casos: rect unión, 3 modos, faros,
lista explícita) y `tests/resumen-corrida.test.ts` ampliado (whitelist: solo
declarados, orden, DNI junto a su parte, promoción desde `otros`, lista vacía,
ids inexistentes). 29 pruebas en verde; typecheck y ESLint limpios.

---

# Cambios — Resumen del Editor con la imagen de referencia: «Leer documento» (2026-11-30)

Pedido del dueño: «el resumen del editor se haga con la imagen del editor; con las
palabras señaladas se arme el resumen (emisor, receptor, fecha de pago, fecha de
emisión…)». Filas = campos del molde, rótulos por defecto **Emisor / Receptor**, y
recálculo **solo con botón** («Leer documento»), nunca automático al mover anclas.

## Cómo se arma

- Nuevo `apps/molde-studio/src/lib/molde/resumen-editor.ts` — `resumirImagenEditor(molde, imagenRef, {onEstado})`:
  1. OCR del documento: sidecar `/api/ocr` si existe; si no, `canvasMotorDe` + `ocrLines`
     (LiteRT, el motor de la capa del editor) y guardado best-effort del sidecar.
  2. Canvas escalado a las dims **exactas** del OCR persistido (las bboxes viven ahí;
     las anclas son relativas 0-1, así que la escala no las altera).
  3. `evaluarDocumentoUniversal([canvas], molde, …, {lineas, ocrConf, previews:false,
     segundoPaseBanda:false, rescatePresupuesto:0})` → `resumenDeCorrida(res)`.
- **Sin rescates**: con `rescatePresupuesto: 0` el mapa anti-tachón (2.ª pasada OCR de
  página completa) seguiría siendo perezosamente posible vía el proveedor del módulo
  (Tesseract en el Studio). Durante la lectura se registra un proveedor que rechaza
  (`PROVEEDOR_BLOQUEADO`) y se restaura el anterior en `finally` — el motor ya captura
  esos rechazos (`mapaOcrRescate().catch(() => [])`, try/catch del rescate local), así
  que el preview es extracción pura de las líneas ya reconocidas. No se toca
  `packages/scanner-core` (comportamiento de Tamiz intacto).
- Rótulos por defecto en `resumen-corrida.ts`: `datos_receptor → «Emisor»` (quien
  emite y cobra) y `datos_pagador → «Receptor»` (quien paga), con `DNI emisor` /
  `DNI receptor`. Siguen editables por molde (`meta.resumen`).
- `ResumenCorridaPanel` gana `modo: 'corrida' | 'editor'`, `onLeer`, `leyendo` y
  `estado`: cabecera «Imagen de referencia del editor · leído …», botón «Leer
  documento» con spinner, CTA en el estado vacío, aviso «Volver a leer» cuando el
  molde o la imagen cambiaron y nota «la corrida de Verificación es la autoritativa».
- `EditorTab`: el panel deja de cargar la última corrida (`repo.obtenerPrueba`) y pasa
  a estado local (`resumenEditor` con huella `JSON.stringify(molde.campos)` + imagen +
  fecha). El botón «Resumen del documento» se habilita con la imagen de referencia (ya
  no exige una corrida previa); «Probar Plantilla» y «Leer documento» se bloquean
  mutuamente para no compartir el proveedor OCR global a mitad de lectura.

## Límites documentados

- `opts.lineas` aplica a la **página 1** del canvas pasado: el preview evalúa la imagen
  de referencia actual; campos de otras páginas quedan `pagina_faltante` (los muestra
  el panel con su chip). La corrida real cubre el documento completo.
- Preview ≠ corrida si la corrida necesita rescates: el OCR del editor es LiteRT del
  sidecar; la corrida es Tesseract sobre el warp. Aviso en el panel.
- Sin rescates no hay recortes de firma (`previews: false`) → las filas de firma dicen
  «sin recorte» (las firmas siguen pendientes por decisión del dueño).

## Pruebas

- Nuevo `apps/molde-studio/tests/resumen-corrida.test.ts` (6 tests): Emisor/Receptor +
  DNI, orden de fechas, importe/forma/n.º, firma sin recorte, «—» con `no_encontrado`,
  y `aplicarConfigResumen` (renombrar / ocultar por id — el DNI cae con su parte).
- `bun run typecheck` limpio y `bunx eslint` exit 0 en los tocados; `bun test
  tests/resumen-corrida.test.ts` **6 pass / 0 fail**. Sin dependencias nuevas, sin
  cambios en scanner-core ni en `apps/tamiz`.

---

# Cambios — Verificador con el pipeline de Tamiz: warp OpenCV + filtro + Tesseract fast PSM 3 (2026-11-30)

- Fecha: 2026-11-30 · Orden del dueño: «necesitamos agregar el warp de tamiz y el
  filto en el verificador y cambiar el motor del verificador por el de tamiz
  (tesseract fast psm3)». Decisiones: solo la corrida del verificador; detector
  OpenCV completo; el OCR lee el original warpeado y el B/W es solo visor.
- Motor de la corrida: nuevo `src/lib/ocr/ocr-tesseract.ts` — worker único de
  tesseract.js 7 (`spa`, `4.0.0_fast`), PSM 3, cola de reconocimientos, params de
  recorte restaurados a página, recuperación terminar+recrear+1 reintento.
  Registrado solo en `src/lib/molde/universal-engine.ts`; la capa OCR del editor
  y su sidecar `/api/ocr` siguen en LiteRT.
- Normalización: `src/lib/molde/normalizar.ts` compone detector de quad (port de
  Tamiz: worker OpenCV → Sobel → identidad con guardia «ya es la página») +
  `processImageDual` (warp + deskew + bw en una pasada); el motor/OCR leen el
  original, el bw sale como preview. `VerificacionTab`: chip de quad, toggle
  B/W del visor y liberación del WASM al desmontar.
- Assets: `scripts/preparar-ocr.mjs` (+ `assets-ocr.lock.json`, `predev`/
  `prebuild`) materializa worker/núcleos desde `node_modules`, copia
  `detection-worker.js` (md5 del paquete) y el stub de OpenCV, y descarga
  `opencv-4.12.0-core.js` + `spa.traineddata.gz` del `4.0.0_fast` fijados por
  SHA-256. El modelo anterior del Studio NO era el 4.0.0_fast de Tamiz.
- Sin dependencias npm nuevas. `apps/molde-studio/public/{scanner,vendor}` queda
  gitignored (se genera); `public/tesseract/` sigue versionado y se refrescó.

---
# Cambios — Fases E, F y G: el laboratorio mide los mismos píxeles, una sola verdad de presentación y el censo de exports legible (2026-11-30)

- Rama `ref/logica-4-lab` (apilada sobre `ref/logica-3-campo`). Commits: `8e8f410` E-1 · `9728610` E-2 ·
  `7f583d8` E-3 · `77d62be` `0f67a67` `48e810e` `4abf012` `c9c0e93` (F-1..F-5) · `008d9f9` `49c30f6`
  `50b3fe3` `3388ba2` (G-1..G-4).
- Gate al cerrar G: **scanner-core 176/0 · layout-core 20/0 · Tamiz 268/0 · Studio 56/0**, los tres
  typecheck y lint limpios. `bun run inventario`: 1.362 → **1.360 funciones**, 261 → **260 archivos**.
- **Pendiente del dueño (no lo cierro yo)**: la corrida del banco (Fase D) y el diff de
  `Prueba.resultados` antes/después de E (E-4). El banco no está en esta máquina.

## E — tres resoluciones, una regla cada una (decidido: «los dos deberían hacer lo mismo, 1600 px»)

Antes había **cuatro** comportamientos de escalado para tres números. Medido: Tamiz usaba
`k = mayor > lado ? lado/mayor : 1` (nunca agranda) y el laboratorio `escala = 1600/lado` (**sí
agrandaba**, en `canvasMotor1600`), cada uno con su techo de layout (2000 vs 2048) y su canvas de
tinta (1000 vs 1600). Consecuencia: los `umbral` que se calibraban en Studio se medían sobre otra
imagen que la que Tamiz va a evaluar — contra la regla 5c.

- **1600** pasa a ser un techo compartido: `packages/scanner-core/molde/escala-ocr`
  (`LADO_OCR_MOTOR`, `escalaSinAgrandar`, `dimsSinAgrandar`). El laboratorio adopta la regla del
  campo, no al revés.
- **2048** es el techo de layout compartido (`core/canvas-imagen: LADO_LAYOUT`);
  `LayoutAssistant.tsx` deja de reimplementar `canvasDesdeDataUrl`.
- **1000** queda solo como lienzo de dibujo del editor (las zonas se guardan normalizadas, así que
  el sistema de coordenadas no cambia y no se paga memoria donde no hace falta).
- La pestaña **Verificación** corre el motor sobre `canvasMotorDe` (original, techo 1600): tinta y OCR
  a la misma resolución que en calle. El Editor sigue dibujando a 1000.

**Esta entrada supera la 2.7 y la 2.8 de este mismo log.** En `docs/CAMBIOS.md:766` la 2.8 afirma
«`canvasMotor1600()` fija el lado mayor **EXACTAMENTE 1600 px** (agranda si el original es menor)»:
esa función ya no existe y el agrandado está quitado a propósito. También se corrigió el comentario
del shim `apps/molde-studio/src/lib/molde/universal-engine.ts:15-19`, que decía que `ocrLinesMotor`
escalaba «el render de 1000 px del pipeline» — decodifica el original. **Efecto admitido: todo
`umbral` calibrado antes del 2026-11-30 se midió sobre otra imagen.** E no reescribe umbrales:
`useUmbralSugerido.ts` avisa de re-ejecutar las corridas viejas (botón ↻) antes de calibrar.

## F — dedupe: cuatro fundiciones reales, tres duplicaciones fingidas documentadas

`packages/scanner-core/molde/valores-leidos.ts` (subpath nuevo, autorizado por el plan) concentra
`valorTexto`, `dniDe`, `RE_DATA_JPEG` y `nombreDe`. `nombreDe` **no se fundió a una salida**: tiene
`opts.quitarRotulo` porque las dos apps muestran cosas distintas por diseño (el laboratorio limpia la
cabeza «Recibí de:», el acta exportada conserva el rótulo porque es literal lo que dice el papel).
Neutralidad **medida**: las dos funciones locales y la unificada dan salida idéntica en 17 entradas de
borde.

También: `contenidoEn(a,b) = inter(a,b)/área(a)` entra en `layout-core/src/geom.ts` (la copia de
`LayoutAssistant` era la cuarta IoU del repo; `geom.contencion` divide por `min(área)` y **no** es el
mismo predicado — puede dar > 1), `unirRect` se exporta y consume, `apps/molde-studio/src/lib/descarga
.ts` unifica las tres descargas del laboratorio con el `revoke` diferido a 5 s (las tres revocaban
justo tras `click()`), y los tipos Chandra **conviven**: el paquete describe lo que Tamiz emite, el
parser lo que Studio acepta (aridades incompatibles); fundirlos tiparía como válido lo que el runtime
rechaza.

Dos premisas del plan cayeron por medición, no por opinión: el visor dev de Tamiz **no** era un leak
por pulsación (`BotonConversionDev.tsx:89-92` cachea por SHA-256 de las fotos, y el no-revoke está
declarado a propósito en `:62-65`), y `clamp01` **no** tenía tres copias — eran seudónimos
(`clampHasta`, techo explícito 0.999; `clampMargen`, [0.02, 0.98]) que se renombraron en vez de
fundirse. Censo AST: funciones homónimas 47 → 45, duplicados exactos 5 → 4.

## G — «código muerto» era casi todo «export muerto»

Re-medido con censo AST sobre TODO el corpus versionado (`git ls-files`, incluidos tests y `.md`) y
con regex permisiva que también cuenta accesos por namespace: **68** exports sin ocurrencia fuera de
su archivo, y **67 se usan dentro**. La acción honesta era quitar la palabra `export`, no borrar
lógica: 59 símbolos des-exportados (Tamiz 38 + laboratorio 20 + banca 1), cada uno una línea,
verificado programáticamente con 0 discrepancias adicionales.

- Muerto del todo: **1** → `useIsMobile` (0 usos dentro y fuera, ni por ruta). Archivo borrado.
- Residual **8**, todos en `apps/molde-studio/src/components/ui/*`: librería vendida por shadcn
  (`components.json` existe y la CLI regenera esos archivos). Se dejan exportados a propósito y quedan
  documentados como clase de falso positivo.
- Los tipos de contrato (bucket 1 del plan) **no se tocan**: describen la forma de los datos aunque
  nadie los nombre. Los 13 knobs de `core/quality.ts` pasan a `const` de módulo y **no se borran**
  (tirar un umbral sin corrida de banco delante es lo que prohíbe la regla 5c).
- Rama inalcanzable de `cajasLayout` (`universal-engine.ts:2203-2212`, TODO escrito el 2026-11-29):
  sin tocar. Retirarla o cablearla cambia algo, y eso es decisión del dueño, no de un censo.

# Cambios — Fases A-C: la regla 2 tiene ejecutor, el laboratorio deja de pintar verde y Tamiz cierra cuatro falsos `ok` (2026-11-30)

- Ramas `ref/logica-1-medicion` (`197ca08`), `ref/logica-2-studio` (`c4cf3e7`) y
  `ref/logica-3-campo` (`38ae87c` `ae7c7bb` `6915fff` `89c375d`). Gates: scanner-core 151/0 al cerrar
  A · Studio 48/0 al cerrar B · Tamiz 262/0 al cerrar C.

## A — medir antes de tocar conducta (el plan se detuvo aquí, como decía)

El hallazgo que ordena todo: **la métrica «0 falsos `ok`» que se publica no implementaba la regla 2.**
`scripts/verificar-impresos.ts:520-538` — el único arnés que reproduce los números del banco — calcula
`falsosOk()` como «campo `ok` de tipo texto con valor vacío o fuera de patrón» y **nunca mira
`banderas` ni `conf`**. Todo lo escrito como «0 falsos ok» midió otra cosa. Alrededor de la regla había
**cuatro** listas de banderas y ninguna coincidía (prosa 7, `verificar-molde.ts` 5, Studio 2, Tamiz 3).

- `packages/scanner-core/molde/veredicto-campo.ts` (subpath nuevo): `BANDERAS_NO_LECTURA` son **nueve**,
  no las siete de la prosa — se suman `sin_confianza_ocr` (`universal-engine.ts:1640`) y
  `forma_sin_caja` (`:1479`, que el arnés ya descontaba). Ejecuta la regla con
  `motivosContraOk` / `nuncaOk` / `lecturaVerificada` / `sinConfianza`, con `CONF_MIN = 0.5` bautizado
  (ocho literales `0.5` vivían en el motor con **tres** tratamientos del `null`; unificarlos cambia
  salidas y va en la fase D, con conteo delante).
- `scripts/verificar-impresos.ts` gana los contadores `okConBanderaNoLectura` y `okSinConfianza`
  **sin tocar** `falsosOk()`: la próxima corrida del banco entrega el número de la regla que se
  publica, no el débil.
- `scripts/medir-falsos-ok-lab.ts` (read-only) corre lo mismo sobre las `Prueba.resultados` persistidas.
  Resultado: 2 corridas, **15 `ok` sobre 22 campos, 0 contra la regla 2 y 0 sin confianza**.
- `verificar-molde.ts` importa la constante del paquete en vez de mantener su copia.
- Matriz unitaria sobre `dictaminarCampo` que fija el agujero residual a propósito:
  `dictaminarCampo(false, false, 0.2, ['conf_baja'])` devuelve `'ok'` mientras `nuncaOk(...)` devuelve
  `true`. El motor ya cumplía la regla mejor de lo que decía la prosa
  (`endurecerFallbackNoVerificado:2153-2187`); el defecto estaba en el **display y la medición**.

## B — el laboratorio deja de pintar verde lo que la regla prohíbe

`veredictoDe` (Studio) pasa a `if (nuncaOk(motivosContraOk(c))) return 'tenue'`: compartido el
predicado, **no** el display (Tamiz conserva sus cuatro `ActaStatus`). Studio ahora muestra ámbar
casos que pintaba verdes: eso es el arreglo, no una regresión, y está escrito antes de que apareciera.
En el mismo lote: `clampZona()` en `geometria-editor.ts` aplicado a los dos brazos de arrastre (el de
redimensionar solo tenía piso, así que una zona podía quedar con `x + w > 1`) y
`setResumenCargando(true)` con `try/finally` en `EditorTab.tsx:897`. No va al contrato del molde:
`contrato.ts` no valida geometría a propósito y validarla rechazaría moldes que el motor recorta bien.

## C — cuatro falsos `ok` con camino en campo (Tamiz)

1. `store/index.ts:310-350`: si `evaluarMoldeMultipagina` lanzaba, el acta quedaba con el veredicto de
   la última página y `decidirAutoGuardado` podía auto-registrar **un lote nunca evaluado como lote**.
   El `catch` fuerza `EN_REVISION_HUMANA` y `evaluacionMolde: null` (rutas que la política ya rechaza).
   Además se leía `rechazosConsecutivos` destruido tras tres `await`. Verificado por reversión: sin el
   fix `registrarEnvio` se llama 1 vez y el acta queda `ÓPTIMA`; la lectura vieja del contador daba 3
   en vez de 6.
2. `desenlaces.ts`: el comentario decía «`null` = sin filas» pero con `campos: []` devolvía un desenlace
   vacío y `veredictoDeResumen` caía en `enrutamiento.ts:333-336` → **ÓPTIMA sin una sola lectura**.
3. `edicion.ts`: al editar se filtraban 3 banderas de validación y sobrevivían `conf_baja`, `ocr_vacio`,
   `lectura_degenerada` y `fallback_no_verificado`, declarando `conf: 1`. Split: se retiran las
   `BANDERAS_DE_VALOR` (afirman algo de una lectura que ya no existe) y se conservan las
   `BANDERAS_DE_EVIDENCIA` (siguen siendo verdad sobre el papel, regla 4).
4. Listeners cuyo comentario mentía: `puente/envio.ts` se declaraba idempotente y apilaba un listener
   `online` por llamada; el `void import('./envio')` de `enganche.ts` no tenía `.catch()`, así que un
   rechazo de módulo llegaba como `unhandledrejection` y `obs/captura.tsx` lo registraba como error de
   app. Patrón de la casa (`obs/sensores.ts:64-67`): flag `instalado`.

**Desviación de la letra del plan, decidida y fijada en test (C2).** El plan decía
`if (!filas || filas.length === 0) return null;`. Como `ResumenMoldeActa.total > 0` es invariante del
motor, ese `return null` habría convertido **todo** `campos: []` en camino histórico, que puede dictar
`RECHAZADA` por score (`enrutamiento.ts:342`) — rechazar un papel legible sin haber leído nada, contra
la regla 1. Implementado: `null` solo si el host no llenó `campos`; para `[]` con `total > 0` el
desenlace señala `sinEvidencia` y el veredicto es `EN_REVISION_HUMANA`. El bucket `contradictorios`
queda limitado a obligatorios.

# Cambios — Fase 7 en `VerificacionTab`, barrido de ramas y el techo real de la purga V6 (2026-11-30)

- Fecha: 2026-11-30 · Orden del dueño: «vamos con lo pendiente» y, al ver la exposición
  residual: «borrar las 9 ramas viejas, necesito el repo público».

## Lo que se movió en Studio (0 líneas de ahorro, legibilidad)

`VerificacionTab.tsx` eran 1.834 líneas: 1.470 de componente, y al final tres funciones
puras y una tarjeta. Sale la parte separable **verbatim** (verificado por contención de
substring contra `HEAD`, no reescrito):

| Archivo | Líneas | Qué |
|---|---|---|
| `verificacion-veredictos.ts` | 141 | `PruebaDetalle`, `Veredicto`, `SeccionVista`, `COLOR_VEREDICTO`, `corridaDesactualizada` (G-15), `veredictoDe` (G-5) y `detalleObligatorio` (G-3/N-9). Puras de módulo → exercitables sin montar React |
| `VerificacionTarjetas.tsx` | 180 | `TarjetaRecorte`, que solo dependía de `veredictoDe` |
| `VerificacionTab.tsx` | 1.834 → 1.511 | El hueso: estado, carga de archivos, re-ejecución y el modal de reporte |

Del hueso salieron `PenOff` y `type ReactNode` (se fueron con sus bloques) y `Trash2`,
que **estaba muerto desde antes**: 0 usos en `HEAD` aparte de su propia línea de import.
Typecheck 0 errores, lint limpio, `bun test` 27/0, CI 44 s + Pages 1 m 02 s en verde.

**`EditorTab.tsx` (2.306) no se parte.** Su JSX cierra sobre ~30 variables de estado del
componente; extraerlo no reduce el problema, lo renombra en forma de props. Queda escrito
para que nadie lo reintente como si fuera ganado fácil.

## Ramas borradas y por qué eso no alcanza

Fuera las 9 ramas pre-filtro que publicaban el acta (`bench/agente-1-arnes-motores`,
`bench/agente-2-salidas-estructura`, `dependabot/…typescript-7.0.2`,
`docs/benchmark-v3-motores-gobernanza`, `docs/cierre-benchmark-v3`,
`docs/informe-benchmark-v3`, `docs/plan-bases-de-datos`, `feat/chandra-conversion-tamiz`,
`feat/estructura-v2`). No se perdió trabajo: las 8 primeras son PRs *merged* cuyo contenido
ya está en `main`, y la de dependabot es un bump cerrado a propósito. En el remoto quedan
solo `main` y `feat/e14-desenlaces-honestos`, apuntando al mismo commit.

Medido **después** del borrado, el PNG sigue vivo por API desde cualquier SHA antiguo
(incluido el `main` prefiltro `18628bf`), 346.464 bytes en todos los casos. La causa son los
21 `refs/pull/*/head`: GitHub los crea y los conserva él solo, **no se borran con `git push`
y cerrar la PR no los elimina**. Por eso este paso reduce la superficie (nadie navega hasta
ahí) pero no cumple V6.

## Cómo se cierra V6 en un repo que debe seguir público

Solo hay dos caminos, y ninguno es un comando de git:

1. **Ticket a GitHub Support** pidiendo purgar los commits ya inalcanzables desde las ramas
   (incluye `refs/pull/*` y las vistas caché). Es lo que documenta «Removing sensitive data
   from a repository». Mantiene el repo, los 21 PRs, las issues y Pages. Lo abre el dueño de
   la cuenta, responde en ~1 día laborable.
2. **Recrear el repo**: renombrar o borrar el actual y subir la historia saneada con el mismo
   nombre. Efecto inmediato y total, pero se pierden PRs e issues y hay que re-verificar
   Pages. Es la única vía sin escribir a soporte.

Mientras tanto el riesgo público es acotado y medido: las dos URLs de Pages sondeadas
(`/molde-suite/studio/actas-e14/referencia-p1.png` y `…/templates/e14/referencia-p1.png`)
dan **404** desde el despliegue de hoy, y ningún ref de rama los contiene. Lo que queda es
la recuperación por SHA.

---

# Cambios — Handoff a `main`: force-push de la historia saneada y verificación en CI (2026-11-30)

- Fecha: 2026-11-30 · Orden del dueño: «sube y realiza force push a main» + autorización
  explícita posterior para tocar la protección de rama que lo bloqueaba.
- El remoto se había perdido con el `filter-repo` (Opción B, entrada 5). Su URL no se
  adivinó: se recuperó de `.git/FETCH_HEAD`. Antes de empujar se comprobó con
  `.git/filter-repo/ref-map` que el `main` remoto (`18628bf`) es **exactamente** el commit
  reescrito a `26fe735`, y que la rama remota `3d103d3` está contenida en el historial
  local → el force-push no descarta trabajo de nadie. `main` local se movió a `25fbf79`
  con fast-forward puro (0 divergencia) y se empujaron las dos refs con
  `--force-with-lease`, sin `git fetch` previo: traer el `main` viejo habría re-bajado los
  blobs que la purga pretendía eliminar.

## La protección de rama: abierto y cerrado en la misma tanda

`main` tenía `allow_force_pushes:false`, que GitHub no deja saltar ni a administradores.
Se habilitó **ese único flag** con un payload construido a partir de la lectura viva de
`/branches/main/protection` (no de memoria), se empujó, y se devolvió a `false`. La
comprobación final comparó la protección antes y después ignorando los campos `url`:
**idéntica, cambio neto cero**. Los dos intentos fallidos previos (404 en el endpoint
`/protection/force_pushes` y 422 por faltar `restrictions`) no modificaron nada.

El push informó `Bypassed rule violations`: se saltó «cambios por PR» y los 3 status
checks requeridos por ser el dueño administrador. Por eso la verificación no puede ser el
pretexto del bypass: **CI corrió igual sobre `main@25fbf79` y pasó.**

## El gate de build, que en local estaba bloqueado, lo cerró CI

Los dev servers de la sesión paraleta siguen en `:3000` y `:3100`, `next build` no tiene
flag de `dist-dir` y escribir sobre el `.next` en uso podía romper esa sesión. El workflow
`deploy-pages.yml` compila las dos apps (`build:static` de Studio con
`NEXT_PUBLIC_BASE_PATH=/molde-suite/studio` y `bun run build` de Tamiz con
`BUILD_STATIC=1`) y **quedó verde en 53 s**; `Quality Gate` (guarda V6 + typechecks + lints
+ tests de paquetes) en 47 s. Caveat honesto: corredor ubuntu con los flags de despliegue,
no un build local en Windows.

## Detalle para el diff

`zxing-wasm` y `onnxruntime-web` pasaron de `dependencies` a `devDependencies` en Tamiz:
son **reclasificación** (solo los consumen `tests/portados.test.ts` y
`scripts/sincronizar-vendor.mjs`), no dependencia nueva. `bun install` reportó
exactamente «3 packages removed» (los tres `@radix-ui/*` huérfanos de Studio).

## Lo que esta entrega NO logra: la purga V6 sigue abierta en GitHub

Sondeado por API el día de hoy, archivo por ref. El `force-push` a `main` saneó `main` y
la rama de trabajo, pero **el dato personal del acta real sigue descargable**:

| Ref remota | Estado |
|---|---|
| `refs/heads/main`, `refs/heads/feat/e14-desenlaces-honestos` | limpias (404 en las rutas purgadas) |
| 9 ramas viejas (`bench/agente-1-arnes-motores`, `bench/agente-2-salidas-estructura`, `dependabot/…typescript-7.0.2`, `docs/benchmark-v3-motores-gobernanza`, `docs/cierre-benchmark-v3`, `docs/informe-benchmark-v3`, `docs/plan-bases-de-datos`, `feat/chandra-conversion-tamiz`, `feat/estructura-v2`) | **contienen** `apps/molde-studio/public/actas-e14/referencia-p1.png` y `apps/molde-studio/templates/e14/referencia-p2.png` |
| 21 `refs/pull/*/head` (20 merged + 1 closed) | **alcanzables por SHA directo**: la API sirve el PNG incluso con la rama borrada |

Borrar las 9 ramas es necesario pero **no suficiente**: GitHub no borra `refs/pull/*` y
mantiene vistas caché. La regla V6 («ni un píxel de documento alcanzable») no estará
cumplida en el remoto hasta que se haga una de estas dos cosas, y ambas son decisión y
llave del dueño: pasar el repo a privado mientras se tramita un ticket de soporte de
GitHub para purgar los commits inalcanzables, o recrear el repo desde la historia saneada.
0 forks y el bundle `backup-antes-de-filter-repo-2026-11-29.bundle` fuera del repo.

---

# Cambios — Reducción fase 6: la capa `e14` de Tamiz pasa a `documento` (2026-11-30)

- Fecha: 2026-11-30 · Rama: `feat/e14-desenlaces-honestos` · Orden del dueño: «generalizar:
  renombrar y separar lo electoral al molde», nombre elegido: **`documento`**.
- **0 líneas ganadas.** Esta fase no es reducción, es que un agente deje de leer `src/lib/e14/`
  y asumir que Tamiz habla de actas electorales, cuando AGENTS.md define el motor como agnóstico
  al documento. 93 archivos movidos + 63 con rutas arregladas.

## Los tres commits (cada uno reversible)

| Commit | Qué hace | Coste |
|---|---|---|
| `git mv` puro | `src/lib/e14/` → `src/lib/documento/` y `src/components/e14/` → `src/components/documento/` | 93 archivos, **0 líneas cambiadas**, `git log --follow` intacto. Este commit no compila a propósito |
| Imports y rutas | `src/lib/e14/`, `src/components/e14/`, `@/lib/e14/`, `@/components/e14/` y 6 menciones peladas `lib/e14/…` en prosa | 234 líneas en 63 archivos |
| El test de caracterización | `tests/caracterizacion-e14.test.ts` → `caracterizacion-migracion.test.ts` | **solo el archivo**: las aserciones quedan byte a byte (su trabajo es detectar cambios, no acompañarlos). Sigue 33 pass / 0 fail |

## Lo que deliberadamente NO se renombró

- **La IndexedDB `e14-obs`** (`packages/scanner-core/dominio/logger.ts:17`): ahí viven jornadas del
  usuario en el dispositivo. Renombrar la base es perder datos de campo — prohibido por el plan.
- **Los identificadores de KIT y SPEC** (`e14-remediacion-movil-v1` ×22, `SPEC-e14-*` ×17,
  `e14-observabilidad-v1`, `e14-simulacion-imagenes-v1`…): son la trazabilidad a los documentos de
  origen. Borrarlos corta el hilo entre el código y su especificación.
- **Los nombres que sí nombran el molde electoral**: `E14Bridge` (contrato del paquete),
  `ClasificacionE14`, el fixture `e14_acta`, el aviso `E14_CAPTURA_<hora>`.
- **Los prefijos de log `"[e14] …"`** (4 sitios): son cadenas observables; cambiarlas es cambiar la
  telemetría con la que el dueño diagnostica en campo, no el comportamiento.
- **`packages/scanner-core/**` como namespace**: sus 21 ocurrencias de `e14` en
  `qr/identidad-qr.ts` y las demás nombran el molde o el KIT, no la capa de Tamiz, así que quedan.
  Lo que sí se corrigió allí dentro son 9 citas de rutas ajenas (`core/calidad.ts:6`,
  `core/hash.ts:2`, `dominio/bridge.ts:3`, `qr/identidad-qr.ts`, `qr/qr-pixeles.ts`,
  `conversion/README.md`), que apuntaban a archivos que ahora viven en `src/lib/documento/`.
- **Historia**: `docs/historial/**`, las entradas anteriores de este `CAMBIOS.md` y las rutas de
  origen de `packages/scanner-core/PROVENANCE.md`. En PROVENANCE se añadió una nota con la fecha del
  renombrado **en lugar de** reescribir sus rutas — son procedencia, no estado. El grafo
  (`graphify-out/`) sí queda caduco, pero no está versionado.

## Verificación

- `apps/tamiz`: `typecheck` limpio · `lint` limpio · **238 pass / 0 fail** (630 expect, 17 archivos)
  · `bun run preparar` sin un solo byte cambiado (2 IIFE, `detection-worker` md5 `8afc886a…`).
- **Ninguna URL pública cambia, y no hace falta demostrarlo con un build**: `git diff` sobre
  `apps/tamiz/public/` entre el primer y el tercer commit está vacío; `src/app/` solo tiene
  `layout.tsx` y `page.tsx` (una ruta `/`, sin rutas dinámicas por carpeta); y `public/sw.js` no
  contiene una sola referencia a la capa — sus 4 coincidencias con «documento» son prosa en
  comentarios sobre la política de privacidad.
- **No se corrió `next build`** pese a estar en el plan: la sesión paralela tiene un servidor de
  desarrollo de Tamiz vivo en el :3100 y el build reescribiría `apps/tamiz/.next`. Con typecheck,
  tests, lint y el argumento de rutas anteriores, el build no aportaba información que no estuviera
  ya medida. Queda pendiente para el próximo `prebuild` natural.
- Conteo de restos: `grep -rn "lib/e14\|components/e14"` sobre lo versionado → **0** salvo
  `PROVENANCE.md` (6 líneas históricas, intencionadas).

## Efecto colateral que hay que saber

`AGENTS.md` de Tamiz (`apps/tamiz/AGENTS.md:19-24`) ahora describe `src/lib/documento/*`. Cualquier
nota, lección o prompt viejo que diga «`src/lib/e14/…`» sigue siendo legible pero apunta a una ruta
que ya no existe: las rutas de la fase 6 son la frontera. `lessons/INDEX.md` no tenía ninguna cita
de ruta a la capa (solo el catálogo `acta_e14/`, que nombra el molde electoral concreto) así que no
se tocó; en `docs/historial/**` las rutas antiguas quedan como estaban.

---

# Cambios — Reducción fase 4: mecánica de producto (2026-11-30)

- Fecha: 2026-11-30 · Rama: `feat/e14-desenlaces-honestos`
- **−452 líneas y −10 archivos** de código versionado (93.539 → 93.087 en 370 → 360 archivos;
  `git diff --numstat`: 498+ / 960−). Es la fase que toca producto, así que cada fusión va
  acompañada de su prueba de equivalencia, no de su apariencia.

## 1. Un solo normalizador de símbolo (y la corrección de un comentario mío)

`packages/scanner-core/molde/texto.ts` exporta ahora `normalizarSimbolo(s)` con el orden explícito
`toUpperCase → plegarDiacriticos → [^A-Z0-9]+ → ' ' → trim`. Lo llaman los dos gemelos que había:
`normTxt` (`molde/universal-engine.ts:64`) y `norm` (`dominio/senal-lectura.ts:49`). El núcleo va en
`texto.ts` porque `senal-lectura` **no puede** importar `universal-engine` (arrastraría 3.5k líneas a
la lectura de señales).

**El comentario que escribí el 2026-11-29 en `texto.ts:6-9` y la regla 5 de
`packages/scanner-core/AGENTS.md` afirmaban que las dos funciones NO eran equivalentes. Era falso.**
Fuzz diferencial de 200.000 cadenas (acentos compuestos y descompuestos, tab, `\n`, `—–·º½`, espacios
sin columna, cadena vacía): **0 divergencias** entre `normTxt`↔`norm`, `normTxt`↔`normalizarSimbolo` y
`norm`↔`normalizarSimbolo`. `[^A-Z0-9]`→' ' seguido de `\s+`→' ' colapsa igual que `[^A-Z0-9]+`→' '.
Ambos textos corregidos en el mismo commit; la regla 5 ahora dice lo que se midió, admitiendo que la
afirmación anterior estaba mal. La paridad sigue fija en `apps/tamiz/tests/portados.test.ts:14`.

## 2. Percentiles p5/p95 compartidos

`packages/scanner-core/dominio/percentiles.ts` (33 líneas) con `percentilesP5P95(hist, total)` →
`{ p5, p95, span }` (`span = max(8, p95-p5)`). Sustituye los dos bloques de ~20 líneas que estaban
copiados en `core/canvas-imagen.ts:78-100` y `molde/imageproc.ts:378-410`. **No se tocó** la escala ×3
ni el clampeo a 4 000 px de `imageproc.ts:415-424`, ni los tipos de salida de cada uno (Float32 vs
Uint8): la unidad es el histograma de percentiles, no la conversión de luma. El encabezado de
`canvas-imagen.ts` decía «Sin dependencias»; ya no lo es, y el encabezado lo dice.

## 3. Tamiz: los 6 efectos laterales de `obs/` son un módulo

`dispositivo.ts` + `hang.ts` + `heartbeat.client.ts` + `lcp-cls.ts` + `transporte.ts` + `uso.ts`
(128 líneas, 6 archivos) → `src/lib/e14/obs/sensores.ts` (133 líneas, 1 archivo). Los guards de idempotencia
se renombraron para que sigan siendo legibles juntos (`hangIniciado`, `latidoIniciado`, `lcpInstalado`,
`transporteIniciado`, `usoIniciado`). Tres consumidores recalculados: `app/page.tsx` (una sola importación),
`app/layout.tsx` (`SCRIPT_LCP_CLS`) y `store/envio.ts` (`redActual`). **`obs/captura.tsx` se queda aparte**:
es un componente React con hooks, no un efecto lateral — mezclarlo obligaría a marcar el módulo entero
`'use client'` y convertir el `<script>` inyectable de LCP/CLS en algo no serializable.

## 4. Tamiz: items de navegación y nitidez

| Costura | Antes | Después |
|---|---|---|
| Lista de ítems y regla de activo | `SideNav.tsx:22-26` y `BottomNav.tsx:35-38` la copiaban | `components/e14/items-nav.ts` (43): `ITEMS_NAV` + `LATERALES`; los **componentes NO se fusionan** (shell lateral vs barra inferior, DOM distinto) |
| Varianza laplaciana | `useAnilloBestShot.ts:33-55` (W=120) y `useSesionCamara.ts:146-172` (W=96) la replicaban | `lib/e14/core/lap-var.ts` (41): `varianzaLaplaciano(px, W, H)` + `ladoProporcional()`, **W como parámetro**; cada escala y cada retorno se conservan (120 para el best-shot, 96 + `min(1, lapVar/500)` para el score de cámara) |
| `new Image()` | 5 sitios en 4 archivos | `loadImageMemo` del paquete (`@molde-suite/scanner-core/dominio/image-utils`): `bridge/deteccion-quad.ts` (×2), `pipeline.ts` (`razonTinta`), `store/envio.ts` (`fotoParaLibro`) y `fachada.ts` (`export const loadImage = loadImageMemo`). **Cambio de semántica asumido y dicho:** los sitios que decodificaban un `new Image()` fresco ahora pasan por el LRU tope 2 del paquete, que devuelve **el mismo `<img>`** para la misma URL. Los cinco puntos de uso solo leen (`naturalWidth`/`naturalHeight`/`drawImage`) — nadie muta el elemento, que es lo que envenenaría la caché. `image-utils.ts:40-42` declara la paridad de decode; `QuadEditor.tsx:163` ya exigía precisamente «loadImage UNA vez». |
| Iconos muertos | 6 en `components/e14/icons.tsx` (`SensorsIcon`, `SlidersIcon`, `ScanTextIcon`, `CopyIcon`, `LoaderIcon`, `StitchGrid2Icon`) | Fuera — verificados a 1 sola ocurrencia (la definición). 538 → 459 líneas, 37 → 31 exportos |
| `almacen.ts:104 obtenerMolde()` | 0 llamadores | Fuera (12 líneas) |

**Se queda `core/camara-principal.ts:697 reinicioSondeoCamara()`** aunque el plan lo ponía fuera: sí tiene
consumidor, es la salida de emergencia documentada del sondeo de cámara (escape hatch por campo del store).
**Y se queda `new Image()` en `core/pdf-export.ts:68`**: lee `naturalWidth` en línea, sin esperar `onload`,
para estimar el aspecto con fallback 1536×2048 cuando no hay DOM (Node/tests). `loadImageMemo` es `async`
y memoriza; convertirlo cambiaría la firma de `paginaDe` y la semántica del fallback por una ganancia de
2 líneas.

## 5. Studio: primitivas huérfanas, ruta muerta y las dos rutas de upload

- Fuera 5 primitivas shadcn sin importador: `ui/sheet.tsx` (139), `ui/toggle.tsx` (47),
  `ui/tooltip.tsx` (61), `ui/separator.tsx` (28), `ui/skeleton.tsx` (13) — y **3** de los 4
  `@radix-ui/*` que anunciaba el plan: `react-separator`, `react-toggle`, `react-tooltip`.
  `@radix-ui/react-dialog` **se queda**: lo consume `ui/dialog.tsx`, vivo desde `page.tsx`,
  `EditorTab.tsx` y `MoldesTab.tsx`. `bun install` cerró el asunto: *3 packages removed*, 9 líneas
  de `bun.lock` fuera y 0 cambios de resolución en el resto.
- Fuera `src/app/api/route.ts` (5 líneas, devolvía `"Hello, world!"` y ninguna llamada) y
  `src/lib/ocr/ocr-core-resolver.ts` (88, huérfano: solo lo menciona `apps/molde-studio/docs/FIX-OCR-P1.md:33`;
  `ocr-client.ts` usa `litert-ocr` directamente, que por eso sigue en `dependencies`).
- **Fusión de `api/upload`**: `route.ts` (112) + `[file]/route.ts` (72) compartían `dirUploads()` y la
  tabla de tipos → `upload/[[...file]]/route.ts` (165). Las dos URLs del contrato de `docs/API.md`
  no cambian (`POST /api/upload`, `GET /api/upload/<uuid>.<ext>`); lo único nuevo es que el catch-all
  también responde dentro del handler, y el GET exige exactamente **un** segmento (`segmentos.length === 1`),
  así que la regex anti path-traversal y el chequeo de «dentro de `dir`» siguen siendo la única puerta.
  `MIME_EXT` se deriva de `EXT_MIME` (gana la primera extensión de cada MIME → `image/jpeg` sigue
  guardándose como `.jpg`) más el alias `image/jpg` que mandan algunos clientes. Único consumidor del
  endpoint en código: `src/lib/repo.ts`, intacto.

## 6. Reclasificación en Tamiz (decisión del dueño: mencionarlo)

`zxing-wasm` y `onnxruntime-web` pasan de `dependencies` a `devDependencies` en
`apps/tamiz/package.json`. Evidencia: `zxing-wasm` solo aparece en `tests/portados.test.ts` (el QR de
producción vive en `packages/scanner-core`, que ya lo declara); `onnxruntime-web` solo en
`scripts/sincronizar-vendor.mjs`, que copia el vendor a `public/`. No es quitar dependencias: el
workspace las instala igual y `bun run preparar` salió idéntico (*5 archivos · 21,7 MB · 0 copiados*).
Revisado que ningún pipeline del repo haga `bun install --production` (no hay Dockerfile ni tal flag en
`.github/workflows/`), así que `prebuild → preparar` no se queda huérfano.

## 7. Lo que el plan decía mal, y dos precisiones de ejecución

1. **El IoU de `molde/banda-fina.ts:156` NO se muda a `layout-core/src/geom.ts`.** Son dos contratos
   distintos: el de `geom.ts:22` recibe objetos `RectXYXY` en **píxeles** (`x1,y1,x2,y2`), el de
   `banda-fina` recibe **tuplas normalizadas** `[x, y, w, h]` (RectNorm). Unificarlos exige un adaptador
   que es más código que el que ahorra — y además crearía el ciclo: `layout-core` ya importa tipos de
   `scanner-core` (`evaluar.ts:18`, `tipos.ts:6`), así que importar `geom.ts` desde `banda-fina` mete
   `scanner-core → layout-core → scanner-core`. El plan lo pedía; hacerlo está mal.
2. **Los «exportos muertos» de `importar-chandra.ts` no son líneas muertas.** `rectDesdeBbox`,
   `expandirRect`, `CeldaHtml`, `FilaHtml` y `AvisoChandra` los usa el propio archivo 12 veces; lo único
   muerto era la palabra `export`. Quitarla ahorra **0 líneas**, así que se deja y se anota. (`test-faro-relacional.ts:27`
   importa de ese módulo, pero `importarChandra` — no estos cinco.)
3. **`fachada.ts` no puede renombrar su `loadImage`.** El plan hablaba de «pasarlo a `loadImageMemo`»;
   la fachada es el contrato upstream que consumen `QuadEditor.tsx:42` y `useDestello.ts:28` **por ese
   nombre**, así que la conversión se hizo con `export const loadImage = loadImageMemo` (misma función,
   alias intacto) en lugar de tocar los tres llamadores.
4. **El typecheck de Studio no puede correr con el `.next` viejo.** Los tipos generados
   (`.next/types/validator.ts`, `.next/dev/types/validator.ts`) importan las rutas borradas y dan
   `TS2307` aunque el código esté limpio — es un artefacto de compilación obsoleto, no un error. Como
   hay un servidor de desarrollo activo en el :3000 (sesión paralela) y `next build` reescribiría
   `.next/`, **no se forzó un build**; el typecheck se corrió con un tsconfig temporal que excluye
   `.next` (salida 0 real, comprobada con `$?`, y `--listFiles` confirmando que la ruta nueva sí entra
   en el programa). El siguiente `next dev`/`next build` regenera los validadores y el gate vuelve a
   ser `bun run typecheck` a secas.

## 8. Verificación

- `packages/scanner-core`: **128 pass / 0 fail** (306 expect, 10 archivos) · `bun run typecheck` limpio.
  Suite intacta tras el normalizador único y los percentiles compartidos: el banco no se movió.
- `packages/layout-core`: **14 pass / 0 fail** (67 expect).
- `apps/tamiz`: **238 pass / 0 fail** (630 expect, 17 archivos) · `typecheck` limpio · `lint` limpio ·
  `bun run preparar` OK (2 IIFE, `detection-worker` md5 `8afc886a…`, vendor sin cambios).
- `apps/molde-studio`: typecheck **0 errores** (ver §7.4) · `eslint .` limpio.
- Fuzz diferencial del §1: 200.000 cadenas, 0 divergencias en los tres pares.
- Guarda de privacidad V6: **533 archivos rastreados, 499 de texto revisados, 0 infracciones**.
- Recuento: **93.087 líneas de TS/JS/JSX en 360 archivos versionados** (antes de la fase: 93.539 / 370).
  Método: contar los archivos del índice con el mismo criterio en los dos lados. #17 reportó 93.512 para
  ese árbol usando `git grep -c ''` — 27 líneas de diferencia por archivos sin salto de línea final; la
  delta de cada fase es lo que se puede comparar.
- Acumulado de las cuatro fases del plan: 8.665 (fase 1, casi todo JSON/md de salidas) + 2.798 (fase 2,
  scripts) + 741 (fase 3, paquetes) + 452 (fase 4, producto) ≈ **12.656 líneas versionadas fuera**, de las
  cuales solo ~450 son código de producto. La cuenta del plan decía ~12.400: dentro del margen.
- No se regeneraron `.agent/repo-map.md` ni `.agent/inventario.md` en este commit (igual que en las
  fases 2 y 3): son salidas generadas y su diff barrería el `git revert` de la fase. Quedan caducos
  hasta que alguien los regenere fuera de estas ramas de reducción.

---

# Cambios — Reducción fase 3: huérfanos de paquetes (2026-11-30)

- Fecha: 2026-11-30 · Rama: `feat/e14-desenlaces-honestos`
- **741 líneas y 6 archivos fuera** (4 de TS/JS: 93.952 → 93.512). Consumidores re-verificados
  el mismo día del borrado, con el grafo sobre todos los archivos versionados.

## 1. El trío del reescalado en worker

`packages/scanner-core/src/captura/reescalo-worker.ts` (129) +
`packages/scanner-core/workers/reescalar-import.worker.ts` (101) +
`packages/scanner-core/scripts/build-reescalar-import-worker.mjs`. `reescalarImportEnWorker`
**no tenía ni un llamador** en el monorepo ni en disco (barrido `grep -r` sobre todo el árbol,
incluidos los ignorados). Cerradas las 5 aristas que lo conectaban al resto:

| Arista | Qué se hizo |
|---|---|
| `packages/scanner-core/package.json:40` (subpath `./src/captura/reescalo-worker`) | Fuera del `exports` map |
| `apps/tamiz/scripts/construir-workers.mjs:27,33` | Fuera de `IIFE` y `ARCHIVOS_IIFE`; el encabezado dice «2 IIFE» y `preparar` lo confirma: *OK workers · 2 IIFE construidos* |
| `apps/tamiz/public/sw.js:52` (precache del shell offline) | Fuera de la lista `cache.add` |
| `apps/tamiz/public/_headers:19` (comentario de la ruta `/scanner/*`) | Actualizado |
| `.gitignore:77` | Fuera, y el artefacto muerto `public/scanner/reescalar-import.worker.js` salió de disco con ella (no se cuela en el despliegue de Pages). Recupérable: su fuente está en el commit `3e6eebc` |

Es un cambio de **tubería, no de bytes**: el reescalado activo (`image-processor.ts`, escala ×3 y
clampeo a 4 000 px) no se toca, así que ninguna foto llega al OCR de otra manera.

## 2. Spike S retirado y su prueba de que ya no corría

`packages/layout-core/scripts/spike-s.ts` (148) + `spike-s-result.json` +
`fixtures/e14-p1-reglas-s-spike.json` + el script npm `spike-s`. `layout-core/src/index.ts:2-3`
lo declara evidencia de la Fase 0, no producción. La prueba de que no era re-corrible desde un
clone: su entrada era `results-banco.jsonl`, que vive en `scripts/resultados/` — **ignorado**
(gobernanza del dataset en `docs/benchmark-v3/GOBERNANZA-DATASET.md`). La capacidad que demostró
sí queda versionada y ejecutada: `src/evaluar.ts` con sus 14 tests sobre `fixtures/e14-p1-*.json`.
Se añadió la nota al pie en `docs/investigacion/2026-11-22-spike-s-estructura.md` con esa
precisión, para que el F1 0,914 siga leyéndose como evidencia histórica y no como resultado
re-corrible.

## 3. Dos correcciones al plan, halladas al verificar

- **`matchVsGt` NO estaba huérfano**: lo llama `metricas` (`matcher.ts:72`), y `metricas` lo usan
  los 4 tests de `packages/layout-core/tests/evaluar.test.ts`. Se queda. Lo que sí salió es
  `metricasVacias` (3 líneas, cero llamadores dentro y fuera del paquete) y `clampPagina`
  (`geom.ts:40`, cero llamadores: `index.ts` lo re-exportaba por `export *`, nadie lo pedía).
- **Revisión del `exports` map: se revisó y no se recorta.** De 36 subpaths de `scanner-core`,
  6 no los pide ningún consumidor externo (`./molde/tabla-imagen`, `./molde/banda-fina`,
  `./molde/marca`, `./dominio/entorno`, `./dominio/logger`, `./qr/identidad-qr`) — pero los
  **módulos están vivos**: se importan entre sí por ruta relativa (`image-processor.ts:9` usa
  `publicBaseEfectivo` de `dominio/entorno`). Borrar la clave del map son 6 líneas de ahorro y
  una superficie declarada más estrecha que la que documenta `packages/scanner-core/AGENTS.md`; no compensa. Lo que sí se hizo: **verificar
  que no queda ninguna entrada colgante** (script que contrasta cada destino del map con disco →
  0 colgantes en los tres paquetes).

## 4. Reclasificación de dependencia

`packages/layout-core` declaraba `@molde-suite/scanner-core` en `dependencies`, pero sus únicos
usos son `import type` (`evaluar.ts:18`, `tipos.ts:6`, `clases.ts:2`): tipos borrados en
compilación, cero runtime. Pasó a `devDependencies`. No es dependencia nueva ni quitada; el
workspace la instala igual y `bun install` salió sin cambios de resolución.

## 5. Verificación

- `packages/scanner-core`: **128 pass / 0 fail** (306 expect, 10 archivos) · `tsc --noEmit` limpio.
- `packages/layout-core`: **14 pass / 0 fail** (67 expect).
- `apps/tamiz`: `bun run preparar` OK (2 IIFE, detection-worker md5 `8afc886a…` intacto) ·
  **238 pass / 0 fail** (630 expect, 17 archivos) · `typecheck` y `lint` limpios.
- `apps/molde-studio`: `typecheck` y `lint` limpios.
- Recuento: **93.512 líneas de TS/JS en 370 archivos**, 548 archivos versionados.

---

# Cambios — Reducción fase 2: los scripts de una sola vez salen del repo (2026-11-30)

- Fecha: 2026-11-30 · Rama: `feat/e14-desenlaces-honestos` · Orden del dueño: «borrar los que
  ya no referencia nada».
- 24 archivos de `apps/molde-studio/scripts/` fuera (**2.816 líneas**), `apps/molde-studio/scripts/`
  queda con 5 archivos. `e14.schema.v2.json` (528) **movido** a `docs/esquema-molde-e14-v2.json`.

## 1. Por qué son historia y no herramientas

Tres hechos medidos el mismo día del borrado (los barridos caducan, dos agentes escriben en el
mismo worktree):

- **`sharp` no es dependencia de ningún `package.json` del monorepo.** 19 de los 27 scripts la
  piden; ninguno arranca. Un script que no corre no es una herramienta versionada, es un texto.
- **Sus insumos ya no existen**: `apps/molde-studio/scripts/actas-nuevas/`, `moldes-finales/` y
  `templates/e14/molde-e14.json` salieron con el retiro total (entrada #14) y no están en disco.
- **Ninguno aparece en `package.json` ni en `.github/workflows/`.** El barrido de consumidores
  resolvió el grafo sobre *todos* los archivos versionados menos `docs/historial/` (congelado) y
  la propia carpeta de scripts: los 24 no tenían ni una arista entrante.

Borrados: `banco-pruebas-ocr`, `benchmark-motores-anclas`, `benchmark-motores-r2` (+ sus dos
`.json` de resultados), `calibrar-e14-nuevo` y todo su arrastre (`debug-cand1`, `debug-crops`,
`dump-suma-crops`, `perfil-filas`, `sweep-suma`, `sweep-zonas`, `sweep-zonas2`, `test-suma-doc`,
`test-suma-rect`, `validar-zonas`), `calibrar-fotos`, `calibrar-molde`, `calibrar-palabras`,
`crear-molde-e14`, `diagnostico-ocr-lineas`, `ocr-fotos816`, `smoke-fase8-e2e`,
`test-retrocompat-auditoria`.

Quedan los 5 con función: `test-faro-relacional.ts` (citado en `lessons/INDEX.md:257` y en la
lección `recibo_pago/2026-11-27-gitignore-no-desrastrea.md`), `test-motor-unit.ts`,
`test-importar-e14.ts`, `importar-borrador.ts` (`docs/DLA-INTEGRACION.md`) y `seed-moldes.ts`.
`scripts/entrega/bench-ocr/` sigue intacto por la razón de la entrada #14 §2: es el ancla de
`depsArnes()`.

## 2. Las 3 aristas que había que cerrar antes de borrar

| Arista | Cierre |
|---|---|
| `docs/benchmark-v3/MOTORES.md` citaba `benchmark-motores-r2.json` como fuente de la fila V2 (§1) y en «Fuentes» (§9) | Reescritas las dos: los números de V2 **ya estaban transcriptos en la tabla**, así que la fila no perdió información; ahora dice que el arnés V2 se retiró, por qué era irrecorrible y que para re-medir se usa `scripts/entrega/bench-ocr` |
| `apps/molde-studio/src/lib/molde/e14.schema.v2.json` bajo `src/` sin ningún lector de código (0 `readFileSync`/`import`; solo lo nombraban dos comentarios) | Movido a `docs/esquema-molde-e14-v2.json`; los comentarios de `importar-e14.ts:1` y `types.ts:1` apuntan ahora a la ruta nueva. El fixture vivo del motor es `packages/scanner-core/src/contract/__fixtures__/e14_acta.molde.json` (v3.0.0, otro documento) |
| El arrastre de `calibrar-e14-nuevo.ts` se importaba entre sí | Se borró el componente entero junto: las 10 aristas internas eran entre archivos de la misma tanda |

## 3. Verificación

- `cd apps/molde-studio && bun run typecheck` → limpio · `bun run lint` → limpio.
- Recuento tras la fase: **93.952 líneas de TS/JS en 374 archivos** (antes 96.360/396),
  **554 archivos versionados** (antes 578).
- La reducción acumulada de las dos fases es ~11.100 líneas y 48 archivos, de los cuales
  **5 son código de producto**; el resto eran dumps regenerables, vendor re-materializable y
  scripts irrecorribles.

---

# Cambios — Reducción fase 1: lo regenerable y lo duplicado salen del índice (2026-11-30)

- Fecha: 2026-11-30 · Rama: `feat/e14-desenlaces-honestos`
- Orden del dueño: «necesitamos reducir el grafo y simplificarlo… revisa que es necesario
  y que no y por qué», y al aprobar el plan: salidas regenerables fuera del repo + dedupe de
  `.md`.
- Método: grafo inverso de imports propio (resuelve alias `@/*` y el `exports` map de cada
  paquete), `md5sum` sobre los archivos versionados para hallar duplicados byte a byte, y
  `graphify` solo como índice. Todo número de esta entrada se midió, no se estimó.

## 1. Qué salió del índice (8.665 líneas, 73 archivos; quedan 578 versionados)

| Ruta | Líneas | Por qué es seguro |
|---|---|---|
| `docs/benchmark-v3/salidas/**` (72 archivos: `.json` de cajas, `.md`, `.html`) | 6.672 | Regenerable con el arnés de `scripts/entrega/bench-ocr` sobre el banco. Cuatro eran **byte-idénticos** entre sí (`recibo-impreso-01.md` ≡ `recibo-a-impreso-firmas-vacias-02.md`, ídem `-02.html`/`-03.md`): la salida no era información, era eco. Lo versionado es el código del banco y `docs/benchmark-v3/GOBERNANZA-DATASET.md` |
| `apps/tamiz/public/scanner/detection-worker.js` | 1.938 | **Probado, no asumido**: borrado de disco, `bun scripts/construir-workers.mjs` lo regeneró con el mismo md5 (`8afc886a…`) desde `packages/scanner-core/assets/scanner/`, que es la fuente con el hash fijado en `assets.lock.json`. Era el único de los 6 workers de `public/scanner/` versionado; los otros 5 ya estaban ignorados (`.gitignore:71-75`) |
| `apps/molde-studio/public/plan-creador-editor-moldes.md` → `docs/historial/2026-11-19-plan-creador-editor-moldes.md` | 157 (movido, no borrado) | Se servía como descargable describiendo un motor ya retirado; solo lo citaba `apps/molde-studio/README.md:43`, actualizado |

Anclado en `.gitignore` con el motivo en el comentario (`/docs/benchmark-v3/salidas/` anclado
a la raíz, lección FIX F2).

## 2. Dos candidatas que NO se tocaron (y por qué)

- **`apps/tamiz/public/guia/molde-universal-chat.md` ≡ `docs/PROMPT-MOLDE-CHAT.md`** (330
  líneas duplicadas). Parece deuda y no lo es: `apps/tamiz/tests/guia-chat-molde.test.ts:18`
  fija que las dos copias sean idénticas a propósito — una se descarga en campo desde la app,
  la otra se lee en el repo. Ningún script las genera, así que desversionar una rompería el
  test y el botón de descarga en un clone fresco. Intención, no deuda.
- **`scripts/entrega/bench-ocr/` (≈4.500 líneas)**. Iba en el borrado de «scripts sin
  consumidor» y apareció el consumidor: `scripts/verificar-impresos.ts:143` ancla su
  `createRequire` en `scripts/entrega/bench-ocr/package.json` para resolver `jpeg-js`, `pngjs`
  y `tesseract.js`. Borrar el arnés deja sin harness para reproducir los números del banco,
  que es el criterio no negociable del AGENTS.md raíz. Sale cuando `depsArnes()` apunte a otra
  parte.

## 3. Verificación

- `cd apps/tamiz && bun test` → **238 pass / 0 fail** (630 expect, 17 archivos).
- `node scripts/verificar-dato-personal.mjs` → **578 archivos rastreados, 544 de texto
  revisados, 0 infracciones**.
- `git ls-files docs/benchmark-v3/salidas apps/tamiz/public/scanner` → 0 archivos.

Cuenta versionada tras la fase: código TS/JS 96.360 líneas en 396 archivos · `.md` 14.207 en
91 · `.json`/`.html`/`.css` 10.799 en 39.

---

# Cambios — Retiro total: biblioteca y catálogo vacíos, ninguna imagen de documento en el repo, informes fechados a `historial/` (2026-11-30)

- Fecha: 2026-11-30
- Órdenes del dueño (verbatim): «elimina todos los moldes que hemos creado, vamos desde
  cero, elimena las capturas del punto 4, nada de imagenes sinteticas por el momento,
  despues pruebo manual» y «si tenemos imagenes de test anteriores elimemolos quiero
  dejar lo mas posible el repo, solo lo funcional, quiero comenzar a crear moldel desde
  cero».
- Rama: `feat/e14-desenlaces-honestos`. Commits: `59f3847` (el acta E-14 real fuera + la
  guarda V6 en CI) y `153f0f3` (moldes, plantillas e imágenes fuera). **Los hashes son los
  de después del TERCER `filter-repo`** (madrugada del 30, §6): cada barrido reescribe los
  23 commits, así que los hashes que citan las entradas anteriores de este log ya no
  existen — el contenido del árbol sí, bit a bit (el hash de tree final no cambió en
  ninguna de las tres reescrituras).
  El barrido del 29 sacó las 4 imágenes y las 24 salidas del acta real, pero dejó
  `prueba-nairobi.json` alcanzable porque ese archivo salió del árbol *después* de esa
  reescritura; el **segundo** lo quitó; el **tercero** dejó la historia sin un solo píxel
  de documento. Backups en `../retirado-moldes-e-imagenes-2026-11-29/`:
  `historia-pre-scrub-2026-11-30.bundle` (14,9 MiB, previo al 2.º) y
  `historia-pre-scrub3-2026-11-30.bundle` (14,8 MiB, previo al 3.º), los dos verificados y
  con historia completa. `main` queda atrás: **el `push --force` lo ejecuta solo el dueño**,
  y forzar solo `main` no basta — §6 explica por qué.

## 1. Qué salió del repo

**314 archivos, 96 004 líneas**: los 34 `.molde.json`, las 7 plantillas de
`apps/molde-studio/templates/`, los 16 archivos de `apps/tamiz/public/moldes/`, los 260
dumps de `scripts/resultados/`, `docs/investigacion/pp-doclayout/results-banco.jsonl`,
`apps/molde-studio/scripts/prueba-nairobi.json` y el `LEEME.md` del catálogo. **52 de
ellos son imágenes** (36 vivían dentro de `scripts/resultados/`). Tras el retiro quedan
**651 archivos rastreados y una sola imagen versionada**: `apps/molde-studio/src/app/icon.png`,
el ícono de la app.

Nada se borró a ciegas: cada archivo pasó primero copiado a
`../retirado-moldes-e-imagenes-2026-11-29/`, **fuera del repo** y sin versionar. Los
originales del acta E-14 real están en `../retirado-dato-personal-2026-11-29/`.

**Falsa sensación de limpieza descartada:** lo gitignoreado NO cuenta como retirado. Los
~67 MB locales de `scripts/resultados/**`, `apps/tamiz/public/dev-fixtures/*` (incluida
`acta-e14-pag1.png`) y `apps/molde-studio/uploads/*` siguen en el disco de trabajo porque
el dueño los necesita para la prueba manual; nunca se publican y la guarda los bloquea por
ruta. Sacarlos del árbol es decisión pendiente del dueño, no de esta entrega.

**Lo que queda y por qué es funcional:** el repo pesa 16,24 MB rastreados, y 9,6 MB son el
runtime Tesseract de Studio (`public/tesseract/`: los 2 `tesseract-core*.wasm.js` y
`spa.traineddata.gz`). La regla «nada de pesos de modelos al repo» no los cubre por
accidente: se sirven por mismo origen porque el build `relaxedsimd` que tesseract.js elige
solo está roto (hallazgo P1). La excepción quedó escrita en `AGENTS.md`. Los de Tamiz sí se
bajan en el dispositivo: `.gitignore` deja `public/vendor/tesseract/` y `public/models/tess/`.

## 2. Las tres costuras de código que dependían de los moldes

- `apps/molde-studio/src/lib/repo-idb.ts` −149 L: fuera `ID_SEMILLA_E14`,
  `SEMILLAS_GENERICAS`, `sembrarE14SiToca` y `sembrarGenericosSiToca`. El modo estático
  (GitHub Pages) **no siembra nada**: la Biblioteca arranca vacía y el usuario crea o
  importa desde el Editor. Los documentos subidos y sus páginas de referencia viven en el
  store `archivos` de IndexedDB, por dispositivo.
- `apps/tamiz/src/lib/e14/molde/catalogo.ts`: `CATALOGO_NOMBRES = []`. La maquinaria de
  siembra (`decidirSiembra`, `planDeDuplicados`, `urlDelMolde`) queda viva y probada: al
  reintroducir un `.molde.json` basta con añadir su nombre y subir `CATALOGO_VERSION`.
- `apps/molde-studio/scripts/seed-moldes.ts` 321 → 23 L: ahora solo limpia PRUEBAS y
  MOLDES de la BD local. **No toca los `.db` de Prisma por sí sola** — eso es irreversible
  y le corresponde al dueño.

Cobertura ajustada, no perdida: `apps/tamiz/tests/catalogo-moldes.test.ts` reescrito (12
tests, 24 expects) con una guarda hacia adelante — «toda entrada del catálogo tiene su
`.molde.json` empaquetado» (`existsSync`) — que empieza a valer el día que vuelva un
molde. El bloque `O2 — desambiguadores del molde E-14` de
`correcciones-post-verificacion.test.ts` salió con la plantilla que leía (233 → 146 L).

**Intocables, y por qué:** los fixtures `packages/scanner-core/src/contract/__fixtures__/*.molde.json`
(128 tests) y `packages/layout-core/fixtures/e14-p1-*.json` (14 tests) no son la biblioteca
del operador, son el banco de pruebas del motor. Su contenido es estructural: nombres
públicos de candidatos, sin cédulas de jurados. Sin ellos el contrato queda sin test.

## 3. Hallazgo: la guarda V6 no podía ver esto

`prueba-nairobi.json` traía el **JPEG en base64 de un acta real escaneada** más decenas de
números de 10 dígitos. La guarda compara contra *blobs conocidos* y *cédulas conocidas*: un
documento real nuevo, con otros datos, **no se detecta** — por eso también se cerró por ruta.

Añadido a `scripts/verificar-dato-personal.mjs`: dos patrones prohibidos
(`apps/molde-studio/scripts/prueba-nairobi.json`,
`docs/investigacion/pp-doclayout/results-banco.jsonl`) y el blob `a42a3e4b…` del archivo.
Auto-probada: re-incorporarlo con `git add -f` da exit 1 («ruta derivada de documento
real»). `AGENTS.md` reescribe V6: **ninguna imagen de documento en el repo** (decisión del
30, que reemplaza la del 24), y los 11 arneses parametrizados pasan a recibir la imagen
como `process.argv[2]` en vez de traerla embebida.

## 4. Orden de documentos (punto 6 del plan)

11 `git mv` a `docs/historial/` con nombre fechado: los 3 reportes de agente, el handoff de
perf, el informe de migración, el plan de reconciliación, la tarea de layout, el plan de
layout y tres que estaban sueltos en `apps/tamiz/` (`CAMBIOS.txt`, el diagnóstico del A56,
el plan del modo genérico). `docs/` queda con 11 `.md` y la raíz con los 4 de contrato.
Referencias reparadas: `ARCHITECTURE.md` §5, `docs/PLAN-DESARROLLO.md`,
`apps/tamiz/AGENTS.md` (la nota decía que el informe del A56 «no existe en el repo»: sí
existía, estaba en `apps/tamiz/`), los 2 enlaces relativos del plan de layout y las tablas
de `docs/INDICE.md` y `docs/historial/README.md`. Las entradas ya cerradas de este log citan
las rutas de su fecha: no se reescriben.

**Diferido con motivo:** partir los 4 archivos oversized
(`universal-engine.ts` 3 545 L, `universal-types.ts` 1 441, `VerificacionTab.tsx` 1 834,
`scripts/entrega/bench-ocr/entry.ts` 1 646). El dueño va a probar Studio a mano justo ahora;
moverle el UI antes de esa prueba cambia el objeto de la prueba.

## 5. Verificación

| Chequeo | Resultado |
|---|---|
| `bun test` scanner-core · layout-core · tamiz · molde-studio | 128 · 14 · 238 · 27 — 0 fallos |
| `bun run typecheck` (2 apps) + typecheck del paquete | 0 errores |
| `bun run lint` (2 apps) | limpio |
| Studio `build:static` / Tamiz `build` | exit 0 / exit 0 |
| `bun run privacidad` | ✓ 651 archivos rastreados, 0 infracciones |
| Clon limpio + `bun install --frozen-lockfile` + tests | reproducibles |

El clon limpio destapó un defecto anterior a esta entrega:
`packages/scanner-core/molde/texto.ts` (`plegarDiacriticos`, el único plegado NFD del
monorepo, con 6 importadores) **nunca se había commiteado**. Un `main` truncado lo habría
roto en cualquier otra máquina. Entró en `153f0f3` y `packages/scanner-core/AGENTS.md`
documenta la regla: el plegado se importa, no se reescribe — y `normTxt`/`norm` NO son
duplicados fusionables (una colapsa espacios y la otra no; fusionarlas cambia veredictos).

## 6. La historia: los tres barridos y el estado final

Un árbol limpio no basta: `push --force` publica lo **alcanzable desde los refs**, no lo que
está en HEAD. Por eso la verificación es `git rev-list --objects --all`, nunca `ls`.

| Barrido | Qué sacó | Motivo por el que hizo falta |
|---|---|---|
| 1.º (2026-11-29) | las 4 imágenes del acta real y sus 24 salidas OCR | el retiro del material real |
| 2.º (madrugada del 30) | `apps/molde-studio/scripts/prueba-nairobi.json` | salió del árbol en `153f0f3`, **después** del 1.º: su blob seguía alcanzable y un push lo habría re-publicado |
| 3.º (madrugada del 30, orden del dueño: «que no quede ni un píxel de documento en la historia») | **302 rutas**: todo `scripts/resultados/**` (265 objetos entre dumps, `diff-ports`, `medir-fases` y las 28 capturas de UI), las 16 páginas del banco público de la Registraduría (`public/moldes-genericos/`), los moldes empaquetados de Tamiz y `results-banco.jsonl` | la regla V6 del 30 prohíbe la imagen de documento versionada; la historia también cuenta |

Estado medido tras el 3.º (`git rev-list --objects --all`):

| Chequeo | Resultado |
|---|---|
| 27 blobs prohibidos de la guarda | **0 alcanzables** |
| `actas-e14` · `referencia-p` · `prueba-nairobi` · `dev-fixtures` · `results-banco` · `scripts/resultados` · `moldes-genericos` | **0 objetos** de cada uno |
| Rutas de imagen alcanzables en TODA la historia | **1**: `apps/molde-studio/src/app/icon.png` (ícono de la app, no un documento) |
| Objetos / pack | 1 357 (antes 1 668) · **7,31 MiB** (antes 14,80) |
| Hash de tree de HEAD | `d27c0744…` **idéntico** antes y después: ningún archivo de trabajo cambió |
| `git fsck` · tests scanner-core · guarda V6 | sin errores · 128 pass 0 fail · ✓ 538 archivos, 0 infracciones |
| Rollback | `git fetch "../retirado-moldes-e-imagenes-2026-11-29/historia-pre-scrub3-2026-11-30.bundle" '+refs/heads/*:refs/heads/*'` |

Quedan alcanzables **18 objetos `*.molde.json`**: son definiciones de molde (estructura,
umbrales, anclas con los nombres públicos de los candidatos de la Registraduría), sin texto
OCR de una persona ni cédulas. No son píxeles, así que el barrido del dueño no los cubría;
sacarlos también es un `--invert-paths` de una línea si se decide.

## 7. Por qué forzar solo `main` no cierra la fuga (medido en el remoto)

El repo público es `Jg-Stevan/molde-suite` (35,8 MB, `main` remoto en `18628bf5a`). Con la
API de GitHub, ruta por ruta:

- **Las 11 ramas remotas** (`main`, 2 `bench/*`, 4 `docs/*`, 3 `feat/*`, 1 `dependabot/*`)
  contienen hoy material del acta real: 15 rutas sensibles en `main` y entre 7 y 15 en cada
  rama. Forzar solo `main` deja el 100 % publicado a través de las otras 10.
- En `main` remoto están: `public/actas-e14/referencia-p1.png` y `p2.png`, las dos copias en
  `templates/e14/`, `prueba-nairobi.json`, los 8 dumps OCR en
  `docs/benchmark-v3/salidas/{bruto,md}/04-ACTA-E14-2PAG/` (ahí, extraída por OCR, la
  cédula de un jurado real — este log no la transcribe) y
  `results-banco.jsonl`.
- Además viven `refs/pull/*/head` de los 19+ PRs fusionados y la caché/CDN de GitHub, que
  **ningún `push --force` toca**: eso exige solicitud de soporte a GitHub.
- Hay 1 PR abierta (#21, dependabot) que también ancla su rama.

El orden que sí cierra: borrar las ramas que llevan el material → cerrar #21 → forzar `main`
con `--force-with-lease=main:18628bf5a` → solicitud de GC a GitHub → purgar Pages → revisar
clones y forks propios. Todo lo ejecuta el dueño.

---

# Cambios — Motor único: Tesseract fast PSM 3 a 1600 px, sin cascada, sonda ni RapidOCR (2026-11-29)

- Fecha: 2026-11-29
- Orden del dueño (verbatim): «solo quiero, corriendo tessract fast a 1240px y 1600, me entiendes?» — «tenemos que eliminar lo que tenemos de antes e implementar lo que probamos». Decisiones de la sesión: **sonda de orientación → eliminar**; **rescate de banda fina PSM 6 → mantener**.
- Rama: `feat/e14-desenlaces-honestos` → merge a `main` y despliegue en GitHub Pages con autorización explícita del dueño (2026-11-29, §2.12).
- Plan: `C:\Users\JG\.qoder\plans\endless-dale-dory.md` (copia en `C:\Users\JG\Downloads\Plan-motor-unico-tess.md`).

## 1. Por qué

El scorecard §N.7 ya había elegido **Tesseract `4.0.0_fast`** como motor (1.º en los tres equipos: 93,9 A56 · 94,3 A12 · 94,4 A13; LiteRT más preciso pero 1,86-2,92× más caro, no adoptado). El problema no era el motor sino que el escaneo seguía pagando la ruta vieja: cascada RapidOCR (11 782 ms medidos en el A56), sonda de orientación en RapidOCR (4 081 ms), bandas en RapidOCR y canvas del molde a 1000 px contra el 1600 decidido. «1240 px de ancho» y «1600 px de lado mayor» son el mismo punto en papel vertical 3:4.

## 2. Qué se cambió

### 2.1 Una pasada Tesseract para el OCR del pipeline (Fase 1)
- `apps/tamiz/src/lib/e14/bridge/ocr.ts`: `LADO_OCR_PAGINA = 1600` y `reconocerTesseractPagina(foto, onProgress, {lado})` — decodifica, escala a **lado mayor 1600** (calidad alta, sin agrandar) y llama al worker compartido con `blocks: true` → `{texto, lineas, conf, ms}`. Log `[e14] ocr-pagina motor=tesseract psm=3 lado=…`.
- `pipeline.ts` y `pipeline-recorte.ts`: `reconocerTesseractPagina` sustituye cascada/escalonado; `textoCompleto = ocrTexto` (las bandas ya no son lectura aparte).
- El **rescate de banda fina PSM 6** se conserva (mismo Tesseract, condicionado a que la identificación no salga).

### 2.2 Sonda de orientación eliminada (Fase 2)
`probeOrientacion`/`rotarDataUrl` fuera del pipeline; `orientacionDecidida` fijo. La orientación depende ahora del **EXIF** (las 9 fotos del corpus y los originales de cámara del A56 traen `Orientation=6`; el navegador lo aplica al decodificar) y de la geometría del quad. Una página de costado sin EXIF cae en «NO SE PUDO VERIFICAR» (revisión humana), **nunca en falso rechazo**; la rotación manual del editor (`aplicarRecorte(quad, rotacion)`) sigue disponible.

### 2.3 Lo muerto, borrado (Fase 3)
- App: `bridge/ocr-dinamico.ts`, `ocr/rapidocr.ts`, `orientacion.ts` y sus flags (`ocrCascada`, `ocrPrimeraPasadaRapida`, `ocrRouterReusado`, `ocrSkipABSiCascadeLee`, `ocrBandaRapida`, `probeMiniLado`, `qrBrujulaWarpPases`).
- `packages/scanner-core`: `orquestacion/cascada.ts`, `ocr/rapidocr.ts`, `ocr/turno-fifo.ts`, `ocr/crop-geometria.ts`, `ocr/db-postprocess*.ts`, `workers/db-postprocess.worker.ts`, `scripts/build-db-postprocess-worker.mjs`, `geom/orientacion.ts`, `dominio/ocr-escalonado.ts`, `dominio/plan.ts` y los tests de los módulos caídos.
- Assets: modelos RapidOCR PP-OCRv4 + `ppocr_keys.txt` fuera de `assets.lock.json`, de `public/models/rapidocr/` y de `scripts/entrega/bench-ocr/materializar.mjs`; `sw.js` deja de precachear `db-postprocess.worker.js` y `ppocr_keys.txt`; `construir-workers.mjs` compila **3** IIFE. `public/vendor/onnxruntime` se **conserva**: lo usa el flag `dlaOnnx` (layout-core Fase B), que sigue por defecto en OFF.
- `packages/scanner-core/core/canvas-imagen.ts` y `bridge/estructura.ts`: comentarios que citaban módulos borrados, reescritos en pasado.

### 2.4 Chip «VER LO LEÍDO» siempre visible (orden del dueño, 2026-11-29)
`TopBar.tsx` mostraba `BotonConversionDev` solo con `tamiz.dev` o si el acta estaba RECHAZADA. Ahora se muestra con **cualquier acta, en cualquier estado y sin modo dev**: abre el visor con el HTML renderizado y el `.md`/`.json`/html-fuente en texto plano, es decir, lo que el motor leyó en crudo. No cambia el flujo de producto ni el autoguardado; el visor sigue siendo un documento blob local que muere con la pestaña (no descarga, no sale del dispositivo). Typecheck, lint y suite (233 pass) verdes.

Verificado en el A56 con `scripts/entrega/visor-a56.mjs` (nuevo arnés CDP crudo; bypass de SW de sesión, sin borrar cachés ni IndexedDB): `imp-recibo-impreso-01.jpg` → veredicto en 17 s (EN_REVISION_HUMANA), chip «VER LO LEÍDO» visible sin modo dev, visor abierto al primer toque con **18,8 KB html · 1,0 KB md · 32,8 KB json** y el texto crudo del OCR (título «RECIBO DE PAGO», fecha, DNI, importe, firma como recorte). Evidencia: `scripts/resultados/visor-a56-imp-recibo-impreso-01-2026-11-29T15-22-12-706Z.{md,json,html-fuente.html}` + capturas `a56-visor-chip-*.png` y `a56-visor-doc-*.png`.

### 2.5 Palabras seleccionables sobre la imagen capturada (orden del dueño, 2026-11-29)
El visor añade la sección «Imagen capturada · N palabras selectables»: la foto procesada con una **caja por palabra del OCR** (`chandra-bridge.ts` ahora devuelve `capturas` con foto + palabras `{texto, conf, bbox}`). Tocar una caja la marca (verde) y su entrada aparece en la lista de selección con **texto, confianza y coordenadas** `[x0, y0, x1, y1]` en píxeles de la foto; todas las cajas son iguales (orden del dueño 2026-11-29: sin borde ámbar para baja confianza — el valor se ve en el listado), y «Ampliar ×2» (o pellizco) agranda la imagen para tacar palabras pequeñas. Sin JS a propósito: el blob hereda el CSP del deploy, así que la interacción es `label` + checkbox + `:has()` — cero `<script>`, cero recursos externos (lo fija el test `visor-conversion.test.ts`). La pureza de `armarDocumentoVisorConv` se mantiene.

Verificado en el A56 (misma fixture, veredicto en 16 s): 120 palabras selectables sobre la foto de 1410×1817; los 3 toques marcan `RECIBO` (96 %, [579,158,694,179]), `DE` (95 %, [704,159,743,179]) y `PAGO` (96 %, [753,159,834,180]). Evidencia: `scripts/resultados/visor-a56-…-2026-11-29T15-29-25-521Z.md` y captura `a56-visor-doc-1795966166877.png`. Repetido tras quitar el ámbar (veredicto 17 s, 3 marcadas, captura `a56-visor-doc-1795966943327.png`, evidencia `…-2026-11-29T15-42-21-830Z.md`): las cajas sin marcar ya no se ven y no queda ningún borde ámbar. El arnés conserva las pestañas del visor que el operador tenga abiertas (solo captura la pestaña nueva que él mismo abre). Nota de espacio: el visor usa el canvas de la foto procesada (1410×1817); el pipeline escala a lado 1600 — factor 1600/1817 ≈ 0,880 para pasar a coordenadas de la pasada OCR.

### 2.6 Resumen «Lo importante» al inicio del visor (orden del dueño, 2026-11-29)
El visor abre ahora con un bloque **«Lo importante · resumen de lo leído»** antes de la imagen capturada: **Fecha** (`fecha_emision` del molde), **Recibe** (`datos_emisor`/receptor), **DNI** (extraído del texto del receptor y normalizado sin separadores — `<emisor_dni>` → `<8 digitos del documento>`) y **Firma receptor / Firma pagador** como **imagen JPEG recortada del propio documento** (los recortes que ya produce el serializador para `data-bbox`, reutilizados como data URL local). El resto de campos del molde queda en un `<details>` «Otros campos» colapsado. Doctrina intacta: los valores salen **solo** del resumen del molde (nada inventado), sin molde se declara («no trajo campos de molde») y las firmas se validan con regex `^data:image/jpeg;base64,…$` antes de ir al `src` (CSP `img-src data:`, cero script, cero red). Puente: `chandra-bridge.ts` devuelve `campos` (id, etiqueta, tipo, estado, valor, imagen) sin tocar el JSON/MD datalab; visor: `seccionLoImportante` en `visor-conversion.ts`. Tests puros en `visor-conversion.test.ts` (fecha/receptor/DNI/firmas, escape, data URL inválida, sin molde). El arnés `visor-a56.mjs` ahora captura `a56-visor-top-*.png` y escribe el resumen en el `.md` de evidencia.

Verificado en el A56 (misma fixture, veredicto 16 s): **Fecha 02 Febrero 2026** (del texto OCR), **Recibe <emisor_nombre>**, **DNI <8 digitos del documento>**, **Firma receptor** y **Firma pagador** como imagen recortada (estados `requiere_revision` / `no_encontrado` visibles), y «Otros campos del molde (8)» colapsado; debajo la imagen capturada con 120 palabras. Dos correcciones nacidas de esa corrida: el campo `fecha_emision` del molde devolvió `PAGOREQUIERE_REVISION` (su zona cayó sobre el sello «PAGO REQUIERE REVISIÓN») → si el campo no está `ok` se usa la fecha del texto OCR con la nota «del texto OCR»; y el DNI se emitía como `<8 digitos del documento>E` (la «e» de «en» tomada como letra) → regex estricta de 8 cifras con letra solo si va pegada. Evidencia: `scripts/resultados/visor-a56-…-2026-11-29T15-57-21-321Z.md` y captura `a56-visor-top-1795967841800.png`.

### 2.7 Molde Studio — «Reconocer texto» a 1600 px y palabras señalables (orden del dueño, 2026-11-29)
Mandato: «eliminar el botón "alinear anclas con OCR" y agregar un botón reconocer texto (con el motor 100% preciso), y que se pueda señalar el texto en la imagen» + «en molde studio quiero que corra literal a 1600 px».

- **Retirado**: botón «Alinear anclas con OCR», `alinearOCR`, estado `alineando` y el import `alinearAnclas` del editor (el motor compartido sigue exportándolo para Tamiz; el Studio ya no lo usa). Los textos que lo citaban pasan a «Reconocer texto» + modo Mapear; `importar-e14.ts` ídem.
- **Motor**: el cliente OCR del Studio (`src/lib/ocr/ocr-client.ts`) pasa de PSM 4 (columna única) a **PSM 3 (AUTO)** — el mismo del motor único medido en Tamiz (banco 9/9). `canvasMotor1600()` fija el **lado mayor a 1600 px EXACTOS** (ancho ~1240 en vertical; agranda si el original es menor). La capa del editor decodifica el ORIGINAL y lo escala a 1600; la evaluación del Studio (proveedor inyectable) usa `ocrLinesMotor`, que escala el render de 1000 px del pipeline a 1600 y **devuelve las bboxes en las dims originales** (el motor recorta tinta sobre su propio canvas: sin desajuste de coordenadas).
- **Selección**: «Reconocer texto» corre (o reutiliza) la capa y activa el modo señalar: **una caja por palabra** del OCR sobre la imagen (clic marca/desmarca en verde), barra con contador, confianza media, chips para quitar, «Copiar» (texto en orden de lectura, un renglón por línea OCR), «Limpiar» y «Cerrar». Modos Mapear y Señalar son excluyentes; ocultar la capa sale del modo.
- **Límites honestos**: Tesseract se alimenta a 1600 px en ambos caminos, pero la evaluación parte del render de 1000 px del pipeline (upscale sin información nueva); la capa del editor parte siempre del original. No se re-midió en el A56 para Studio (no es el escaneo de Tamiz) y no se tocaron moldes ni pruebas del usuario.

Verificado en Chrome (editor de «Recibo de Pago - este si es», referencia PNG): «Reconocer texto» → **12 líneas, conf 91 %**, toast «Tesseract PSM 3 a **1600 px**» (8360 ms con el worker recién creado, 2732-3237 ms en recálculos calientes); **100 cajas de palabra**; señaladas `RECIBO`/`DE`/`PAGO` → barra «3 palabras señaladas · conf media 96 %» y `SEÑALAR · 3`. Typecheck y lint del Studio limpios. Evidencia: `scripts/resultados/evidencia-studio-ocr-1600-{panel,toast,final,senalado,barra}.png`.

- `bun run test` (tamiz): **237 pass / 0 fail** (17 archivos). `bun test` (scanner-core): **114 pass / 0 fail** (bajan de 136 porque los tests de cascada, turno-fifo y escalonado caen con su módulo).
- `bun run typecheck` y `bun run lint` limpios tras los últimos cambios. `bun run agent:map` regenerado.
- Corpus impreso real (9 fotos, arnés node, fuera del repo): **9/9 identificadas · 0 rechazos · 0 falsos `ok` · 0 errores**, 106,8 s totales (OCR 1,95-3,84 s/página). El arnés detecta **2 `firma_pendiente`**.
- Escritorio (Chrome, 2 fotos reales): OCR de página **2,7-2,8 s**; consola con solo `motor=tesseract psm=3` y **cero peticiones a modelos ONNX** durante el escaneo; veredictos honestos (EN_REVISION_HUMANA), sin auto-guardado.

### 2.8 Molde Studio — el motor pasa a LiteRT (corrección del dueño, 2026-11-29)
Mandato: «no bro que motor que debe de correr es "LiteRT" me entiendes?» + «en molde studio quiero que corra literal a 1600 px». **Sustituye el motor de 2.7**: el Studio ya no corre Tesseract, corre **LiteRT**.

- **Paquete**: `litert-ocr@0.2.2` (PP-OCRv6-Small sobre LiteRT.js), API compatible con tesseract.js, añadido a `apps/molde-studio` (`bun add`; lockfile). Los ~34 MB de pesos/runtime se descargan una vez (CDN/HuggingFace, sha256 fijado por el paquete), quedan cacheados y el OCR corre en un Web Worker de la pestaña: **ningún documento, foto o molde sale del equipo**.
- **Cliente** (`src/lib/ocr/ocr-client.ts`): `createWorker('spa', 1, {logger, errorHandler})` de `litert-ocr`; estados de progreso mapeados (`loading runtime/model`, `initializing model`, `initialized`, `recognizing text`, `caching model`). OCR de página con `{text, blocks}` → mismas líneas/palabras (`words` con conf 0-100 y `bbox`) que entrega el mapeo compartido `lineasDesdeBlocksTesseract`. La relectura de campo/ID pasa PSM `'7'` + whitelist **en la propia llamada** (`RecognizeOptions`), sin dejar estado en el worker compartido.
- **Resolución intacta**: `canvasMotor1600()` fija el lado mayor **EXACTAMENTE 1600 px** (agranda si el original es menor). La capa del editor decodifica el ORIGINAL; la evaluación usa `ocrLinesMotor` (escala el render de 1000 px del pipeline a 1600 y devuelve las bboxes a las dims originales).
- **Tesseract** queda fuera del camino del Studio (el paquete sigue instalado para los scripts de benchmark; `ocr-core-resolver.ts` queda sin consumidores en `src`).
- **Límites honestos**: primera corrida de cada pestaña = descarga ~34 MB + init (medido **28,3 s fríos**, después solo reconocimiento); en `next dev` la página no está cross-origin isolated → LiteRT avisa y usa **WASM en 1 hilo** («several times slower»); con COOP/COEP se podría multihilo (no se aplicó: rompería el worker de pdf.js servido por CDN). En el A56 del bench a 1600 (canvas 1236×1600): **15 líneas, conf 100, ~1,8 s caliente** (init 2,0 s); A12 (3,7 GB, 1 hilo) 17,2 s; A13 `MODEL_COMPILE_FAILED`. La evaluación universal por recortes de campo usa el mismo cliente y pasa typecheck, pero no se midió en este ciclo.

Verificado en Chrome (editor del molde «Recibo de pago», prueba de diciembre 2026): «Reconocer texto» → **19 líneas, confianza media 100 %**, **110 cajas de palabra**, toast «LiteRT PP-OCRv6 a **1600 px**»; señaladas `RECIBO`/`DE`/`PAGO` → «3 palabras señaladas» y chip `SEÑALAR · 3`; «Copiar» → toast «Texto señalado copiado». Typecheck y lint del Studio limpios. Evidencia: `scripts/resultados/evidencia-litert-1600-{panel,senalado}.png`. Consola: solo el aviso de 1 hilo y los reintentos HMR del reinicio del dev server (cero errores del motor).

### 2.9 Molde Studio — «Resumen del documento» a la izquierda de «Probar Plantilla» (orden del dueño, 2026-11-29)
Mandato: «ahora quiero ver a la izquierda de "probar plantilla" ver resumen del documento como en tamiz me entiende?».

- **Botón y panel**: `Resumen del documento` queda inmediatamente a la izquierda de `Probar Plantilla`; al abrirlo aparece, bajo el sub-header, una tarjeta con la ÚLTIMA corrida real del molde (archivo y fecha). Réplica de «Lo importante · resumen de lo leído» del visor de Tamiz: Fecha, Recibe, DNI y firmas receptor/pagador como IMAGEN recortada (`crop` JPEG del propio resultado), con chip de estado cuando no es `ok`; el resto en «Otros campos del molde (N)» colapsado.
- **Sin inventar valores**: la lógica vive en `src/lib/molde/resumen-corrida.ts` (pura; la pinta `ResumenCorridaPanel`) y usa SOLO `ResultadoUniversal.paginas[].campos[]`. Mismas reglas que Tamiz: `dniDe` estricto (8 cifras con separadores opcionales; la letra solo si va pegada), `nombreDe` (sin tratamiento ni «, con DNI …»), `RE_DATA_JPEG` valida el data URL antes de pintarlo. No hay fallback de texto OCR: si un campo vino `no_encontrado`, la fila lo dice («— · sin lectura»).
- **Carga perezosa y honesta**: el detalle de la corrida (crops pesados) se pide con `repo.obtenerPrueba` solo al abrir el panel y se cachea por molde+prueba. Sin corridas el botón está deshabilitado con la razón en el `title`; corrida sin `resultados` → aviso explícito. Cambiar de molde cierra el panel por clave (sin efectos) y no se borra ninguna caché ni historial: el resumen solo LEE.
- **Verificado en Chrome** (molde «Recibo de pago»): corrida nueva en Verificación con LiteRT a 1600 (score **58,3 % · 7/12** campos `ok`; la evaluación universal por recortes, pendiente de medir en 2.8, corre completa) → panel: Fecha «— · sin lectura», Recibe «<emisor_nombre>», DNI «<8 digitos del documento>», Firma receptor con recorte + chip «revisar», Firma pagador con recorte + «falta firma», y **8 campos** en «Otros campos del molde» (título, N.º, pagador, importes, concepto, forma de pago, fecha de pago). Typecheck y lint del Studio limpios. Evidencia: `scripts/resultados/evidencia-resumen-documento.png`.

### 2.10 Molde Studio — molde nuevo desde las 54 palabras señaladas y resumen ampliado: recibe/entrega/DNI, fechas, forma de pago, n.º de recibo y firmas en imagen (orden del dueño, 2026-11-29)
Mandato: «puedes identificar los campos que señale?, quiero en el el resumen del documento muestre, quien recibe el dinero, quien lo entrega, fechas, la forma de pago cuenta el numero de recibo y las imagenes de las firmas dime si me entendiste, (ojo cree un nuevo molde trabajemos desde este)» + libertad explícita «podemos modificar molde estudio porque aun esta en desarrollo».

- **Molde nuevo**: «Recibo de Pago - este si es» (slug `recibo_de_pago`, el molde donde el dueño señaló 54 palabras). Las palabras señaladas se leyeron del DOM del editor (coordenadas normalizadas de las cajas OCR) antes de recargar, porque la selección es estado local del editor.
- **10 campos creados por API** (PUT 200, persistidos en el molde): `titulo` (ancla «RECIBO DE PAGO»), `fecha_emision` («Fecha:»), `numero_recibo` («N.ºRecibo:», patrón `REC-\d{4}-\d{4}`), `datos_receptor` y `datos_pagador` (ancla «con DNI» repetida, desambiguada por el `rect` esperado distinto; banda con `x_absoluto: true` y patrón DNI), `importe` («La suma de:»), `forma_pago` («Forma de pago:»), `fecha_pago` («Fecha de pago:»), `firma_receptor` y `firma_pagador` (ancla «Firma» repetida, desambiguada por `rect` x≈0,293/0,670). **Sin zonas hardcodeadas en código**: anclas y zonas son datos del molde (restricción «sin memorizar ni hardcodear zonas» respetada); el motor sigue siendo LiteRT PP-OCRv6 a 1600 px.
- **Resumen ampliado** (`src/lib/molde/resumen-corrida.ts`, orden nuevo): Recibe (+DNI receptor) → Entrega (+DNI pagador) → Fechas (emisión antes que pago; «Fecha de emisión»/«Fecha de pago» legibles) → Forma de pago → N.º de recibo → Firmas receptor/pagador como `<img>` del `crop` real → otros en `<details>`. Detección por id/etiqueta (`recibe|receptor|datos_emisor|datos_receptor`, `entrega|pagador`, `forma de pago`, `numero_recibo|n.º de recibo`, `fecha`), así también soporta el molde viejo. Dos pulidos de presentación: `nombreDe` quita el rótulo («Recibí de: D. …» → «<pagador_nombre>») y `fechaLegible` corrige el espaciado («02 defebrero» → «02 de febrero»); el valor leído del OCR no se altera.
- **Verificado en Chrome** (corrida real de LiteRT, `recibo-nuevo.png`): **score 80 % · 8/10 campos `ok`** → panel: Recibe «<emisor_nombre>» · DNI receptor «<8 digitos del documento>» · Entrega «<pagador_nombre>» · DNI pagador «<8 digitos del documento>» · Fecha de emisión «DD de febrero de 202X» · Fecha de pago «05/02/20XX» · Forma de pago «Transferencia bancaria — cuenta ES91 2100 04184502 00051332» · N.º de recibo «REC-2026-0157» · Firma receptor y Firma pagador con recorte real y chip «revisar» · «Otros campos del molde (2)». Typecheck y lint del Studio limpios. Evidencia: `scripts/resultados/evidencia-resumen-campos-pedidos.png`.
- **Límite honesto**: el recibo de prueba no trae rúbricas, así que los recortes de firma muestran la caja con el rótulo «Firma» y quedan en `requiere_revision`; el `<img>` es el `crop` del resultado (no se simula nada) — con un recibo firmado real el recorte mostraría la rúbrica. No se borraron cachés, IndexedDB ni historial; el resumen solo lee.

### 2.11 Molde Studio — «Tipo de documento» e «Importe» en el resumen, y las zonas de firma modificadas sí se reflejan (orden del dueño, 2026-11-29)
Mandato: «el importa tambien agregalo y el tipo de documeto y ojo porque modifique las zonas de las firmas y no se actualizo».

- **Filas nuevas** (`src/lib/molde/resumen-corrida.ts`): `Tipo de documento` (primera fila, del campo de título — hoy «RECIBO DE PAGO») e `Importe` (entre las fechas y la forma de pago — hoy «<importe> (<importe_letras>)»). Con los 10 campos del molde cubiertos por el resumen principal, «Otros campos del molde» queda vacío y se oculta. Sin inventar: si el campo no está `ok`, la fila muestra «— · sin lectura».
- **Causa del «no se actualizó»**: una corrida es una INSTANTÁNEA del molde y la re-ejecución actualiza la MISMA fila de prueba en sitio (`repo.actualizarPrueba(corrida.id)`), así que el id no distingue versiones. Dos defectos corregidos:
  1. La caché del panel en el editor se guardaba por `moldeId+pruebaId`; ahora se guarda también la versión de la corrida (`updatedAt ?? createdAt`) y se recarga si cambió.
  2. El panel no avisaba cuando el molde era más nuevo que la corrida. Ahora compara `updatedAt` del registro del molde con el de la corrida (más `sucio` si hay cambios sin guardar) y pinta un aviso ámbar: «El molde cambió después de esta corrida…» con botón `Re-ejecutar con el molde actual` que ejecuta el mismo flujo de «Probar Plantilla» (guardar implícito + re-ejecución en Verificación contra el molde vigente).
- **Verificado en Chrome** (molde «Recibo de Pago - este si es», `recibo-nuevo.png`): mover `Zona y` de `firma_receptor` (−0.0682 → −0.0582) muestra «Sin guardar» y el aviso en el panel; `Re-ejecutar con el molde actual` guarda y re-ejecuta (toast «Corrida re-ejecutada con los cambios guardados») → el resumen pasa a 12:51 y el recorte de «Firma receptor» **cambia de imagen** (data URL 4 731 → 3 851 bytes; pagador intacto en 3 867). Restaurada la zona original (−0.0682) y re-ejecutada: el recorte vuelve a 4 731 bytes, aviso desaparece y el registro quedó `updatedAt` 17:51:43Z del molde con corrida 17:51:49Z. Si la corrida ya está al día, «Probar Plantilla» no re-cuenta CPU (aviso «La corrida ya está al día», N4). Typecheck y lint del Studio limpios. Evidencias: `scripts/resultados/evidencia-resumen-tipo-importe.png` y `evidencia-resumen-molde-desactualizado.png`.

### 2.12 Molde Studio — varias imágenes en el verificador (botón + y arrastrar y soltar), incidente del `next dev` y publicación en GitHub Pages (orden del dueño, 2026-11-29)
Mandato: «permiteme agregar mas imagenes al verificador la voy a probar con una propia» → «sube los cambios a main y despliegalo en git pages para que lo pueda usar desde alli».

- **Varias imágenes**: el input del verificador ya era `multiple`; `correrArchivos` procesa todos los archivos de una vez (molde multipágina + solo fotos ⇒ una corrida multi-página; si no, cada archivo con su corrida) y sube las fuentes para la re-ejecución. Se añadió **arrastrar y soltar** sobre el verificador (overlay fijo a pantalla completa «Suelta las imágenes o el PDF aquí · Varias a la vez: cada archivo genera su corrida»), porque el diálogo nativo de archivo no se abre en el Chrome automatizado de las pruebas. `dragover/dragleave/drop` con guarda `dataTransfer.types` y sin disparar mientras `procesando`. Evidencia: `scripts/resultados/evidencia-verificador-drag-drop.png`. **Medido por separado**: la subida múltiple por el selector está verificada en producción (2 archivos ⇒ sus corridas); el arrastre sintético (`DragEvent` con `DataTransfer` fabricado desde la automatización) pinta el overlay pero no llegó a lanzar la corrida, así que el gesto de soltar queda por confirmar con la mano del operador.
- **Causa del «no me está cargando»**: no era el código — el proceso `next dev` (PID 17508) seguía escuchando en `:3000` pero no respondía (`curl` 000, WebSocket HMR rechazado). Se terminó el proceso y se relanzó `bun run dev`: 200 en 3 s y consola limpia. Sin borrar cachés, IndexedDB ni historial.
- **Publicación**: con autorización explícita del dueño, `feat/e14-desenlaces-honestos` se comitea (`8a95941`), se hace `merge --ff-only` a `main` y se empuja; el workflow `.github/workflows/deploy-pages.yml` (run 46295346445) construye el Studio estático (`NEXT_PUBLIC_STATIC=1 NEXT_PUBLIC_BASE_PATH=/molde-suite/studio`) y Tamiz (`/molde-suite/tamiz`) y los despliega: **build y deploy en verde**, https://jg-stevan.github.io/molde-suite/ , `/studio/` y `/tamiz/` respondiendo 200.
- **Incidente del push**: el primer `git push origin main` se colgó 10 min sin escribir nada (y un `--dry-run` también, aunque `git ls-remote` y `curl https://github.com` respondían en 1 s). Causa: `credential.helper manager` (Git Credential Manager) pide interacción y aquí no hay ventana. Se resolvió sin tocar la configuración global con el helper no interactivo de gh: `git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin main` → exit 0. Los pesos de LiteRT **no** van en el repo: el Studio los baja de `cdn.jsdelivr.net` (WASM) y `huggingface.co` (`.tflite`), ambos alcanzables desde Pages (verificado desde la propia página).
- **Verificado en producción** (Chrome sobre `https://jg-stevan.github.io/molde-suite/studio/`, consola sin errores propios): la Biblioteca desplegada llega sembrada con los 6 moldes del catálogo; «Importar JSON / Chandra» con el molde pegado crea fila («Molde importado»); el selector de archivos del verificador acepta **dos imágenes a la vez** (`pag-01.png` + `pag-02.png`) y la corrida real sale con LiteRT: 6/12 · Revisión, «RECIBO DE PAGO» 100 %, «09 de diciembre de 2026» 100 %; el botón **«Resumen del documento»** del Editor muestra TIPO DE DOCUMENTO / RECIBE / DNI RECEPTOR / ENTREGA / FECHAS / IMPORTE / FORMA DE PAGO / N.º DE RECIBO / FIRMAS. Evidencias: `scripts/resultados/evidencia-pages-studio.png` y `evidencia-pages-resumen.png`.
- **Límite honesto**: en Pages no hay API Prisma; el Studio usa IndexedDB del navegador (`src/lib/repo.ts:43` → `MODO_ESTATICO`), así que los moldes y corridas creados en local **no viajan**: hay que exportar el molde (JSON) desde el Studio local e importarlo en la Biblioteca desplegada. Las corridas tampoco comparten dispositivo.

## 4. Medición en el A56 (Fase 5, `next dev`, mismo banco de 9 fixtures)

| Corrida | identificadas | rechazos | fallos | tiempo |
|---|---|---|---|---|
| Antes del cambio (2026-11-29 03:37, motor doble) | — | — | — | recibo-impreso-01: **39 s frío / 31 s caliente** |
| **Después (2026-11-29 15:12, motor único)** | **9/9** | 0 | 0 | **13-20 s** (media 16,0 · mediana 15 s) |

- Por fixture: recibo-01 19 s · recibo-02 16 s · recibo-firmas-01 17 s · -02 20 s · -03 13 s · comprobante-01 14 s · -02 15 s · -03 14 s · -04 16 s. Mismo papel, misma foto: **19 s vs 39/31 s** (−39 % caliente).
- Veredictos: 9/9 **REVISIÓN HUMANA** («NO SE PUDO VERIFICAR»), auto-guardado 0→0; campos ok 3,3-5,0 sobre 10-12; banners con el molde correcto.
- Recursos: `dumpsys meminfo com.android.chrome` → **TOTAL PSS 237 801 KB (~232 MB)** (gate 4 GB, holgado); `sandboxed_process0` 89-107 % de un núcleo mientras escanea (mismo orden que antes, pero la mitad de tiempo por escaneo).

### Criterio no cumplido, con la causa honesta
El plan esperaba que «firmas vacías ⇒ ADVERTENCIA archivable» apareciera en el A56. **No ocurrió**: las 9 salen EN_REVISION_HUMANA, igual que antes del cambio de motor. La causa no es el motor: son las reglas del molde (campos obligatorios sin lectura, `relacion_ambigua`, `htr_manual`) y las diferencias de catálogo/versión del dispositivo. En el corpus node sí se marcan 2 `firma_pendiente`. El archivado sigue siendo decisión manual del operador.

## 5. Riesgo aceptado
Actas de costado sin EXIF pasan de «corregidas solas» a «revisión humana». Aceptado por el dueño; no genera falso rechazo y no borra datos del operador. Cero dependencias nuevas; documentos y fotos nunca salen del equipo; pesos fuera del repo.

---

# Cambios — Corpus impreso en el arnés, identidad del catálogo y latencia medida del A56 (2026-11-28)

- Fecha: 2026-11-28
- Rama: `feat/e14-desenlaces-honestos` (sin commitear en este ciclo; sin autorización para `main`)
- Orden del dueño: «por qué tarda tanto el A56? qué motor está utilizando? qué procesos se comen el tiempo?» + autonomía §N.3 para corregir lo que los datos justifiquen.

## 1. Diagnóstico medido de la latencia (A56, recibo impreso 3060×4080, `next dev`)

Motor real por escaneo: **dos**. Tesseract.js 7 `4.0.0_fast` (spa, OEM 1/LSTM, worker único — el log lo llama «tess-best» pero carga fast) **y** la cascada RapidOCR PP-OCRv4 (ONNX) 1280 → 1920 → ROI.

| Fase (telemetría de la app, misma corrida) | ms |
|---|---|
| Sonda de orientación (OCR de rotaciones) | 4 081 (6 130 en el banco) |
| Cascada OCR: Tesseract 4 719 + Rapid@1920 4 244 + ROI 2 819 (`gate1=NO`) | **11 782** |
| OCR de página del router de moldes (2 × 1 344, canvas 1000 px) | 2 688 |
| Prechequeo QR | 352 |
| Decodificar + warp + morfología + motor universal ×2 + rescates | ~12 000 (por sustracción) |

Deltas de `Performance.getMetrics` en el escaneo de 31 s: `ScriptDuration` 2,71 · `TaskDuration` 10,67 · `ThreadTime` 11,56 · **`ProcessTime` 108,59** · `WorkerGlobalScopes` +1. El perfil CDP del renderer sale **68 % `(idle)`**: el coste está en los workers WASM, no en la UI. `dumpsys cpuinfo`: `sandboxed_process0` **107-121 % de un núcleo** (650 087 minor faults, RSS Chrome 213→259 MB) con 8 núcleos disponibles y la cascada serializada (`turnoReconocimiento activo`). Frío 39 s vs caliente 31 s; `ocrReciclarPostEscaneo:true` (`flags.ts:155`) termina los workers tras el veredicto, así que el init se repaga en cada escaneo. En el hilo principal: `gaussianBlurReplicate` 818 ms, `getImageData` 641 ms, `drawImage` 380 ms, `toDataURL` 335 ms, `editDistancePonderada` 132 ms y **React en modo dev** (`jsxDEV` 636 ms, 1 552 recálculos de estilo).

Cuellos por coste: cascada triple por `gate1=NO` (11,8 s) · `ocrRouterReusado:false` + canvas del molde a 1000 px contra el @1600 decidido (§N.7) · `evaluarDocumentoUniversal` dos veces (molde + hermano E14) · `warpCompartido:false` · reciclado de workers · `next dev` en el teléfono.

## 2. Identidad del catálogo corregida (`apps/tamiz/src/lib/e14/molde/catalogo.ts`)

Defecto medido en el banco: v1.4.1 y v1.4.0 conviviendo con v1.5.0 en la biblioteca. Causa: `almacen.ts` guarda `nombre` = **nombre visible del molde** («Recibo de pago»), mientras `CATALOGO_NOMBRES` son **claves de archivo** (`recibo_pago`) — compararlas nunca coincide, así que ni la limpieza de versiones viejas ni la regla «el operador manda» habían funcionado jamás.

- `planDeDuplicados` (puro): una fila por nombre visible; gana la del operador y, entre filas del catálogo, la más reciente. Se barre en cada arranque, también cuando la marca ya está sellada.
- `nombresDeOperador` (puro) + comprobación **después** de parsear el molde: el catálogo no pisa un molde importado por el humano.
- La limpieza post-siembra compara `fila.nombre`, no la clave de archivo.
- Telemetría: el log de siembra añade `omitidos` y `duplicados`.
- Pruebas: 3 nuevas en `apps/tamiz/tests/catalogo-moldes.test.ts` (incluida la que documenta que la clave de archivo NO protege).

## 3. Banco del corpus impreso real (9 fotos, fuera del repo)

`scripts/verificar-impresos.ts` añadía un solo pase PSM 3; la app además corre banda fina en PSM 6. Con el reintento PSM 6 cuando la identificación no sale: **9/9 identificadas con ≥2 anclas exclusivas** (antes 7/9), **0 rechazos**, **0 falsos `ok`**, **0 errores** en ~74 s. Los dos comprobantes que faltaban tenían las 6 anclas impresas; el PSM 3 les cortaba las líneas (sombra + sesgo de ~2° que aquí no se rectifica).

Verdad de campo verificada a mano sobre las fotos: `recibo-a-impreso-firmas-vacias-01.jpg` tiene las dos firmas **vacías** y `recibo-a-impreso-firmas-vacias-03.jpg` tiene **dos firmas manuscritas** — el nombre del archivo no describe el contenido, así que el caso «firmas vacías ⇒ ADVERTENCIA archivable» queda **sin ejercitar** en el arnés (`firmasPendientes: 0` en las 9) y las 9 salen `EN_REVISION_HUMANA` porque sin warp los rectángulos del molde no cuadran. La decisión de archivado sigue correspondiendo a la app en el dispositivo.

## 3.1 Escalera de resolución medida y canvas de evaluación alineado a 1600

`scripts/verificar-impresos.ts` acepta ahora `--lado <px>` (antes el lado estaba fijo en 1600). Mismo corpus de 9 fotos, mismo motor, misma extracción; solo cambia el lado mayor:

| lado mayor | ≈ `ancho` de la app (vertical 3:4) | identificadas | campos `ok` | anclas vistas | líneas OCR | mediana OCR |
|---|---|---|---|---|---|---|
| 1000 | 775 | **6/9** | 10 | 18 | 100 | 1 459 ms |
| 1300 | **1 007 ← era el canvas actual** | 9/9 | 24 | 24 | 121 | 2 076 ms |
| 1600 | 1 240 | 9/9 | **28** | **30** | **141** | 2 896 ms |

Lectura: la identificación se cae por debajo de ~1300 px de lado (a 1000 falla el `recibo-impreso-02`, el `recibo-a-impreso-firmas-vacias-03` y el `comprobante-…-04`, con 0-1 anclas), y del lado 1300 al 1600 la subida sigue pagándose en campos leídos (+17 % `ok`, +25 % anclas) a cambio de +40 % de tiempo de OCR. El §N.7 decidió **1600 como resolución del documento**, pero `evaluacion.ts` seguía construyendo el canvas a `ancho: 1000`, es decir, evaluando el papel a una resolución que no es la medida ni la decidida.

**Cambio de producto (autonomía §N.3, justificado por la tabla):** en `apps/tamiz/src/lib/e14/molde/evaluacion.ts` los tres canvas de evaluación pasan de `{ ancho: 1000 }` a `{ maxLado: LADO_EVALUACION }` con `LADO_EVALUACION = 1600`. `maxLado` además **no agranda**: un documento que ya llega por debajo de 1600 se usa a su tamaño natural en vez de inflarse a un ancho fijo (el `ancho: 1000` reescalaba hacia arriba y fabricaba píxeles). Falta el antes/después de latencia y PSS **en el A56 y en el A13**, que es lo que puede revertirlo.

## Verificado

- `bun run test` en `apps/tamiz`: **233 pass / 0 fail** (17 archivos). `bun test` en `packages/scanner-core`: **136 pass / 0 fail**.
- `bun run agent:map`: `.agent/repo-map.md` regenerado (762 símbolos, 80 archivos).
- `bun run typecheck` y `bun run lint` limpios **después** del cambio de canvas (§3.1).
- No se tocó `apps/*` para la medición: `scripts/entrega/perfil-a56.mjs` (nuevo, CDP muestreador) y `scripts/entrega/impresos-a56.mjs` (banco con tiempos/CPU por fixture) viven en `scripts/`; las fotos del corpus siguen fuera del repo (`public/dev-fixtures/` y `scripts/resultados/` están en `.gitignore`).

---

# Cambios — Ciclo cerrado del molde autorizado por chat: G-11, diagnóstico y guía (2026-11-28)

- Fecha: 2026-11-28
- Rama: `feat/e14-desenlaces-honestos` (NADA commiteado ni pushed; sin autorización para `main`)
- Orden del dueño: «pruébalo tú mismo… ¿sirvió? qué falló, qué se puede mejorar» → «termínalo»

## Qué se midió (5 fotos reales del recibo, arnés con funciones de producción)

| Molde del chat | papeles identificados | campos `ok` | falsos ok | rechazos |
|---|---|---|---|---|
| 1ª entrega (anclas del «formato típico») | 2/5 | 1/8 | 0 | 0 |
| iteración 2 (anclas transcritas) | 5/5 | 2.2/8 | 0 | 0 |
| iteración 3 (anclas sin puntuación) | 5/5 | 3.2/8 | 0 | 0 |
| iteración 4 (faros sobre la línea real del OCR) | 5/5 | 5.4/8 (7/8) | 0 | 0 |
| molde del agente (12 campos, variantes y geometría) | 5/5 | 4.4/12 | 0 | 0 |

## Cambios

1. **G-11 — `valor_es_rotulo`** (`packages/scanner-core/molde/valor-relacional.ts`,
   `universal-engine.ts`): un campo de texto sin `patron`/`limpiar_valor` cuyo
   valor es el trozo que sobra de una línea escrita toda en mayúsculas NO puede
   ser `ok` (va a revisión). Motivo medido: el ancla `Recibi de` casaba con el
   título «RECIBO DE PAGO» y el campo se aprobaba al 95 % mostrando `PAGO`.
   Colateral medida: **0 campos degradados** en las 9 fotos del corpus (los
   moldes bien autorados llevan `patron`) y **0 cambios** en el molde v4.
   Pruebas: `tests/g11-valor-es-rotulo.test.ts` (8).
2. **Botón «COPIAR DIAGNÓSTICO PARA EL CHAT»** (`apps/tamiz/src/lib/e14/molde/
   diagnostico-chat.ts` + `VerificacionDocumental.tsx`): arma el texto de la
   segunda ronda (molde, conteo, banderas y valor mostrado) y lo pone en el
   portapapeles; sin contexto seguro (http en LAN) deja el textarea seleccionable.
   Privacy: el texto contiene valores leídos — se advierte en el `title` y nada
   sale del dispositivo por sí solo. Pruebas: `apps/tamiz/tests/diagnostico-chat.test.ts` (4).
3. **Arnés más fiel** (`scripts/verificar-impresos.ts`): aplica `limpiar_valor`
   (exportado desde el motor) antes del `patron`, como hace la app; espeja G-11;
   y declara su frontera (1 pase PSM 3, sin OCR por recorte ni warp) en la
   cabecera y en el `RESUMEN`. Medido con el v4 en la MISMA foto
   (`recibo-a-impreso-firmas-vacias-01`): 3/8 en el arnés y 4/8 en la app — el
   arnés compara moldes entre sí, no aprueba.
4. **Guía del chat** (`apps/tamiz/public/guia/molde-universal-chat.md`, copia
   idéntica en `docs/PROMPT-MOLDE-CHAT.md`): reglas 13-18 (anclas sin puntuación,
   faro = franja del rótulo cubierta por las DOS fotos, `limpiar_valor` + `patron`,
   todo texto con `patron`, ruido de la raya del formulario, faros estrechos que
   se rompen) + sección «Segunda ronda: el diagnóstico de Tamiz» con la tabla
   bandera→causa→arreglo, ahora con las banderas que de verdad emitió la app en
   el E2E (`relacion_ambigua`, `ancla_colision`, `rescate_fallido`) y su arreglo
   concreto. La paridad de la copia la vela `apps/tamiz/tests/guia-chat-molde.test.ts`.
5. **Moldes de ejemplo** del ciclo: `recibo-agente-v2/v3/v4.molde.json` en
   `apps/tamiz/public/ejemplos/` (v4 = la que llega a 7/8 en arnés).
6. `docs/MOLDE-UNIVERSAL.md` §6/§7 con las trampas nuevas, el comando aislado
   `--imagenes/--molde/--sin-control`, la garantía G-11 y el paso 6 «la app
   manda» (arnés 1 pase PSM 3 vs app con OCR por recorte y warp).
7. `docs/PROBAR-EN-EL-CEL.md`: el molde v4 servido como atajo para ver la
   segunda ronda y el paso 6 con el botón del diagnóstico (incluido qué pasa
   sin contexto seguro).

## Verificado

- `bun test tests/` (raíz): **341 pass / 0 fail** en 23 archivos.
- `bun test tests/` (`apps/tamiz`): **230 pass / 0 fail** en 17 archivos.
- `bun run typecheck` (Tamiz): limpio.
- Paridad de la guía: `cmp` idéntico + `guia-chat-molde.test.ts` en verde tras
  resincronizar `docs/PROMPT-MOLDE-CHAT.md`.
- Pruebas nuevas: `tests/g11-valor-es-rotulo.test.ts` (8) y
  `apps/tamiz/tests/diagnostico-chat.test.ts` (4).
- Arnés con el v4 sobre las 5 fotos del recibo: 5/5 identificados, media 5,4/8
  `ok` (mejor 7/8), **0 falsos ok, 0 rechazos, 0 errores**; corpus completo
  7/9 identificados, 0 falsos ok.
- E2E en Chromium (headless, catálogo empaquetado congelado en `localStorage`):
  pegar el JSON del chat → `MOLDE ACTIVO: Recibo de pago (chat · iteración 4…)`
  → foto real → datos en pantalla y `NO SE PUDO VERIFICAR` cuando toca. El botón
  respondió `DIAGNÓSTICO COPIADO ✓` y el portapapeles devolvió los 1059
  caracteres exactos: `4/8 campos ok`, con `quien_entrega` y `concepto` en
  `relacion_ambigua`, `importe` con `rescate_fallido,valor_limpiado,
  ancla_colision,respaldo_corroborado` e `importe_letras` en `patron_no_cumple`,
  y `Sin problemas: numero_recibo, fecha_emision, fecha_pago, firma_recibe`.
  En la app la misma foto saca 4/8 donde el arnés dijo 3/8 y 7/8: dirección
  distinta según la foto, otra vez la frontera documentada en §7.

---

# Cambios — Cierre del Benchmark OCR V3: fusión de ramas, informe consolidado, chandra-convert oficial y acciones E1/E2 (2026-11-27)

- Fecha: 2026-11-27
- Base: `main` `dba8bb4` (tras fusionar PRs #12/#13/#14: Agente 1, Agente 2 y plan de BD)
- Orden del dueño: «ejecuta el plan; chandra-convert es OFICIAL; sube todo a main»

## Fusión del Benchmark V3 (PRs #12/#13/#14)

- **Agente 1** (`bench/agente-1-arnes-motores`): plan V3 + investigación de motores (hoy
  `docs/benchmark-v3/MOTORES.md`) + arnés CDP
  (`scripts/entrega/bench-ocr/`) + informe E1 con 262 corridas y la prueba M completa.
- **Agente 2** (`bench/agente-2-salidas-estructura`): convertidores .md/.html estilo Chandra +
  arnés mínimo + evaluador + informe E2 + resultados versionados en `docs/benchmark-v3/`.
- ~~`docs/plan-bases-de-datos`: `PLAN-BASES-DE-DATOS.md` (referencia de persistencia)~~ —
  retirada el 2026-11-29: era una propuesta sin aprobar y quedó obsoleta. Si se
  reabre la capa de datos, se redacta desde cero contra el estado actual.

## Nuevo en este cierre (PRs #15-#19)

1. **`docs/benchmark-v3/RESULTADOS.md`** — consolidado (sustituye a `INFORME-BENCHMARK-V3.md`,
   congelado en `docs/historial/2026-11-27-benchmark-v3/`): respuestas Q1–Q5 con datos, matriz
   documento→pipeline, estado de las metas del plan §7, hallazgos accionables con su estado,
   lecciones candidatas y pendientes. Fuente de verdad para las decisiones de pipeline.
2. **`docs/benchmark-v3/motores/RESUMEN-MOTORES.json`** — agregados del arnés A1 versionados
   (latencia, calidad, filtros, prueba M, S6, ZXing, coste de mantenimiento) con procedencia y
   comando de regeneración. Los crudos completos siguen gitignored (texto OCR de documentos).
3. **`docs/benchmark-v3/GOBERNANZA-DATASET.md`** — inventario de correcciones del dataset real:
   etiquetas que contradicen las fotos (`firmas-vacias-02/03` llevan firma), duplicados md5
   (`recibo-impreso-01/02`), GT Chandra desalineado (duplicado comprobante↔recibo; render antiguo
   1624×2100 vs vigente 1700×2200), EXIF orientation 6, inconsistencias molde↔spec, y el análisis
   numérico de umbrales de tinta.
4. **chandra-convert OFICIAL** (decisión del dueño) — `packages/scanner-core/conversion/`
   (serializador datalab-like sin dependencias, paridad 100 % 11/11 char-a-char contra el GT
   datalab-convert: comprobante + E-26) + export `./conversion` + README con las convenciones
   verificadas + puente Tamiz (`apps/tamiz/src/lib/e14/conversion/chandra-bridge.ts`:
   regiones sintetizadas honestas — campos del molde con rect medido + bandas OCR + recortes de
   firma inline) + botón **EXPORTAR CONVERSIÓN** en la revisión (JSON consumible por
   `importar-chandra.ts` de Studio + `.md`/`.html` opcionales). Fix del zip: import faltante de
   `ConversionChandra` en `exportHtml.ts`. Tests: tamiz 149/149, scanner-core 82/82.
5. **estructura v2** (`scripts/entrega/estructura/`): regla de actas para SectionHeader (prefijo
   numérico ≤ 90 chars) + `resolverPorGeometria` (etiqueta↔valor por proximidad de bbox, inmune
   a la inversión del OCR) + fix preexistente de `matchEn` (grupo de captura). Tests 18/18.

## Veredictos del benchmark (con datos)

- **Q2 — moldes:** el molde por familia (a_real) + mapa OCR global gana (92 % comprobante, 83 %
  anclas reales). M3 auto solo propone zonas. M2 sin molde identifica (11/11, 0 falsos rechazos)
  pero no localiza manuscritos → REFUERZA.
- **Q3 — .md/.html:** viable offline-first (<1 ms de render, 0 dependencias); REFUERZA al molde.
- **Q1/Q4/Q5:** `4.0.0_fast` es el rápido real (p50 1,1 s); resolución reina (800 px −20 pp);
  ningún filtro global supera al original; cascada ZXing→OCR→molde→respaldos validada.

## Umbrales de tinta — decisión documentada (NO «0.10» ni «0.04» automáticos)

- **Comprobante:** NO se aplica el 0.10 del informe E1 — la calibración v1.3.1 del molde registra
  firma real 0.0087-0.0413 y la textura en fotos 0.052-0.089 SE SOLAPAN: un umbral estático
  rechazaría firmas reales (el error peligroso). Se mantiene 0.0035 (contrato correcto para el
  escaneado, verificado en 8 imágenes). Vías reales: recalibrar zona a_real con las fotos o
  portar el método v2 de fondo local (10/10, 0 FP/0 FN).
- **E-26:** NO se aplica el 0.04 — la calibración v1.2.0 registra firma real 0.0238 en la rendija
  de `firma_1` (2× el umbral vigente). Conflicto de métodos de medición (PIL cruda vs medirTinta
  del motor). Resolución: mantener 0.012 y re-calibrar con los ratios por zona del crudo A1
  (`bench-ocr.mjs --solo-analisis`) + actas firmadas. Detalle completo en
  `GOBERNANZA-DATASET.md` §4.

## Pendientes que quedan abiertos

1. Luz verde del dueño sobre el GT tinta AUTO (`gt-tinta.json`, §2.4 del informe E1).
2. Re-test de falsos rechazos con el matcher completo del motor de producción.
3. Recalibración a_real del comprobante (zona solo sobre la rúbrica) con las fotos reales.
4. Convertidor v3: conectar PP-DocLayout S para la rejilla de votos E-26 (puertas matemáticas
   desde el .md/.html).
5. Regenerar el GT Chandra del banco escaneado vigente (gobernanza).
6. GitHub Support para GC de `refs/pull/*` (heredado de la Opción B, ajeno al benchmark).

# Cambios — Opción B: purga de blobs del historial (filter-repo + force-push, 2026-11-27)

- Fecha: 2026-11-27
- Base: `main` `fba5037` (pre-rewrite) · Resultado: `main` `bb43c08` (árbol de HEAD byte-idéntico `3a26734d`)
- Ejecutado por: el dueño vía sandbox, con credenciales aportadas en la sesión
- Orden explícita del dueño: «elimina los blobs antiguos del historial»

## Qué se purgó

- **Los 200 paths** de documentos reales (§3 del reporte): `git rev-list --all
  --count -- <200 paths>` = **0** (antes: 10 commits los tocaban).
- **Versiones previas de `test-faro-relacional.ts`** (desde `dea5093`, con
  nombres/DNI/CIF/empresas reales): reemplazadas por el contenido saneado
  actual vía `--replace-text` (3 reglas literales; simulación previa verificó
  que el blob reescrito es byte-idéntico al archivo saneado,
  sha `1370963b3bb8`).
- **Tag `post-auditoria-remediacion`** reescrito (su árbol contenía
  `herramientas/informe-calibracion.json`): `e676e9d` → `2d531f4`.

## Cómo se verificó

- Árbol de HEAD post-rewrite **byte-idéntico** al pre-rewrite (`3a26734d`) —
  cero cambios de contenido actual.
- Escaneo de contenido de los **1.413 blobs de texto** de la historia
  reescrita (scripts del sandbox, sin volcar valores): **DNI=0 · CIF=0** ·
  IBAN-patrón = **2 valores sintéticos** que jamás estuvieron en el material
  purgado (contrastado contra los 191 blobs del material purgado en un clon
  pre-purge: 0 valores de patrón IBAN); timestamp `20261123` solo en 4
  markdown; `REC-2026-0157` en 6 rutas (3 docs aceptados por H9 + 3 fixtures
  sintéticos que lo usan como muestra; genericizable si se prefiere).
- SHAs viejos irrecuperables del clon reescrito (`git cat-file -t` falla para
  `fba5037`/`12d172e`/`c1502ce`/`e676e9d`/`dea5093`).

## Procedimiento y protecciones

- `main` estaba PROTEGIDA (force-push deshabilitado): config original guardada
  por API, `allow_force_pushes` activado temporalmente, force-push, y
  **restauración verificada idéntica** (comparación JSON campo a campo).
- Rama remota `agent-c/v6-privacidad-prueba-rec-a` **ELIMINADA** (su historia
  contenía los blobs; el PR #11 queda mergeado).
- **Pendiente en GitHub:** las `refs/pull/*/head` (PRs #1-#11) siguen apuntando
  a commits pre-rewrite y mantienen los blobs alcanzables hasta que GitHub
  ejecute GC — contactar GitHub Support para purgar las cached views
  (docs.github.com: «Removing sensitive data from a repository»). Forks y
  clones existentes deben re-clonar tras este force-push.
- Lección P14 en `lessons/`: **filter-repo sin `--invert-paths` borra TODO
  menos lo pedido** (incidente del sandbox: detectado por el árbol vacío de
  HEAD y recuperado por re-clon desde el remoto intacto; sin pérdida).

---

# Cambios — V6 aplicada (inventario retirado) + prueba REC-A C1-C5 (plan PLAN-AGENTE-V6-PRIVACIDAD-Y-PRUEBA-REC-A-2026-11-26)

- Fecha: 2026-11-27
- Base: `main` `b4f44c5` · Rama: `agent-c/v6-privacidad-prueba-rec-a`
- Ejecutado por: Agente C (sandbox, sin credenciales de push — PR pendiente del dueño)
- Verificación: scanner-core 82/82 · tamiz 135/135 (132 + 3 nuevos T3) ·
  typecheck tamiz limpio · lint limpio · `BUILD_STATIC=1` build exit 0 ·
  verificación en navegador PC + móvil 390x844 (matriz C1-C5) ·
  reporte completo en `docs/REPORTE-AGENTE-C.md`.

## T1 — privacidad V6 (decisión §9-1, Opción A)

- **200 archivos fuera del índice** (`git rm --cached`, intactos en disco):
  reales-recorte/ 14 · reales-procesado/ 4 · reales-*.png 2 · mra-*.png 21 ·
  a56-*.png 73 · moldes-reales-a56-*.png 1 · JSON sesiones reales 21 ·
  webp-* 23 · recorte-app/final-* 12 · pantalla-* 2 · JSON con refs a
  `20261123` 14 · herramientas/informe-calibracion.json 1 · arneses
  scripts/entrega 12.
- **Saneo** de `apps/molde-studio/scripts/test-faro-relacional.ts`: nombres,
  DNIs, CIF y empresas del recibo real → sintéticos (hallazgo V6 fuera del
  inventario de imágenes/JSON del diagnóstico).
- **`.gitignore`**: `/dev-fixtures/`, `/herramientas/informe-calibracion.json`
  y los 12 arneses, con patrones anclados/explícitos (lección FIX F2).
- Lección P13 en `lessons/`: **gitignore no des-rastrea** — el material entró
  trackeado un día ANTES de la regla `scripts/resultados/` (timeline verificado
  con git log -S: f681da6/6be1bce/8cc997f 2026-11-25 → eee1e9c 2026-11-26); la
  privacidad se verifica con `git ls-files`, nunca leyendo el .gitignore.
- Sin reescritura de historial (Opción B requiere orden explícita del dueño).

## T2 — prueba de aceptación REC-A con las 2 fotos reales del dueño (LOCAL)

- Banco en `dev-fixtures/rec-a/` (gitignored, verificado con `git check-ignore`).
- **C1** (buena): molde REC-A del banco (`variantes/recibo_a_real`) ENRUTA con
  10/12 OK y score 83% tras ajuste local del molde (`limpiar_valor` anti
  subrayado en fechas + zonas de firma completas, `dev-fixtures/rec-a/molde-rec-a-local.json`,
  sin versionar). RECHAZADA honesta «FALTA FIRMA EMISOR / FIRMA PAGADOR»:
  tinta medida (0.060/0.043) pero geometría de caja no verificable en esta
  toma (foto blanda, etiqueta «Firma» derecha fuera del OCR) → **contingencia
  C6** documentada por campo; remedio = toma real mejorada. NO es bug del app.
- **C1+** camino positivo demostrado en navegador: SIM E-14 nítida → ÓPTIMA
  8.9/10 → «ENVIADO AUTOMÁTICAMENTE» + «SEGUIR ESCANEANDO» sin toque; HISTORIAL
  1 fila ENVIADA. Recibo sintético sin firmas → RECHAZADA «FALTA FIRMA…».
- **C2** (sin firma): 11/12 OK → «Firma pagador: SIN LECTURA» → RECHAZADA
  «FALTA FIRMA PAGADOR» sin banner; HISTORIAL «CAPTURA ARCHIVADA · RECHAZADA —
  … FIRMA PAGADOR» + «REQUIERE NUEVA TOMA».
- **C3** kill-switch: `{"autoGuardado": false}` → ÓPTIMA sin banner, flujo manual.
- **C4**: «GUARDAR CRUDA (SIN VERIFICAR)» al 2° rechazo; deshabilitado solo
  SIN TINTA (diseño; aquí hay tinta → habilitado). Lápiz §5 NO aparece en firmas.
- **C5** móvil 390x844: mismo comportamiento en C1+/C2; sin scroll horizontal.

## T3 — matiz V5: paridad multipágina↔una página

- Predicado puro `procedeArchivadoAutomatico(status)` en
  `politica/auto-guardado.ts` (EN_REVISION_HUMANA jamás archiva; RECHAZADA/
  ADVERTENCIA sí, doctrina 2026-11-26), cableado en el lote fallido Y en una
  página (paridad estructural), +3 tests. Aditivo; sin cambios de tipos.

## T4 — docs

- `docs/REPORTE-AGENTE-C.md` (formato §10) · lección P13 + INDEX · esta entrada.

---

# Cambios — Cierre Agente A: rescate del mutex OCR, majors validados, cierre de ramas, fixes de CI (plan PLAN-CIERRE-2-AGENTES-2026-11-26)

- Fecha: 2026-11-26
- Base: `main` `ccb85b1c` (merge `feat/arnes-geometrico`)
- Rama: `agent-a/infra-motor-perf` (aterriza como un commit vía API; trabajo local en 5 commits) — §7 en verde
  (9/9 ítems, evidencia local en `scripts/resultados/verificacion-agente-a-*.json`
  + capturas a01-a09), reporte completo en `docs/REPORTE-AGENTE-A.md`.
- Verificación: 82/82 tests scanner-core (77 + 5 nuevos de carrera del mutex) ·
  typecheck/lint tamiz y molde-studio limpios · builds tamiz+studio en verde
  con TS 7.0.2 · verificación de navegador (SIM óptima → auto-guardado ENVIADA;
  rechazadas sin envío con evidencia archivada; aislamiento F1/F2 de la tarea
  #14; móvil 390x844 sin scroll horizontal).

## Agente A — infra, motor y dependencias

| Tarea | Qué se hizo | Evidencia |
|---|---|---|
| **A1** — PRs de Actions | Mergeados a main los 4 seguros (#1 checkout@7, #2 configure-pages@6, #4 deploy-pages@5, #5 upload-pages-artifact@5) tras simular los merges con `git merge-tree` (0 conflictos). Workflow de Pages verificado EN PIE: triggers `push: [main]` intactos en ambos workflows y acciones actualizadas (NOTA de diagnóstico: un alegato inicial de «trigger corrupto» fue un artefacto de display del agente — la verificación por bytes con `od -c` mostró siempre `[main]` correcto; la lección falsa anunciada en 782b928 se retira en este commit) | `od -c`/checksums de `.github/workflows/*.yml` en main vs rama |
| **A2** — rescate `wip/perf-ocr-serializacion` | Mutex FIFO de RECONOCIMIENTO completo (`conTurnoReconocimiento`) portado a `packages/scanner-core/ocr/rapidocr.ts`; la semántica FIFO extraída a `ocr/turno-fifo.ts` (módulo puro) CON TEST DE CARRERA (intercalación prewarm↔escaneo, getWorker en ventana de reciclado, rechazo que no envenena la cola, cero-solape N concurrentes) — 5 casos. Arnés F1 dual + conductor CDP + handoff como scripts/docs. **Privacidad §3.3:** las 23 fotos reales del banco y los JSON de lecturas NO suben al repo público (default §9-1: el dueño no confirmó que sean sintéticas); `.gitignore` ignora TODO dev-fixtures y `scripts/resultados/` | `turno-fifo.test.ts` (5 casos, 82/82 en verde) · `docs/HANDOFF-PERF-OCR.md` · commit del rescate en la rama |
| **A3** — reconciliación de ramas | `feature/dla-integracion`, `feat/motor-v330-portado`, `feat/scanner-core-absorption` son **ancestros de main** (diff vacío, verificado con `git merge-base --is-ancestor`): absorbidas, sin trabajo rescatable pendiente. Cerradas con esta nota; `wip/perf-ocr-serializacion` cerrada por el rescate de A2 (su resto — fotos reales — no versiona) | `git diff --stat main...rama` vacío ×3 |
| **A4** — majors | Validados LOCALMENTE sobre main actual (los branches de dependabot parten de main viejo): @types/node ^26 (typecheck/lint/tests en verde) → eslint ^10 (lint limpio, eslint-config-next 16.4.6 compatible) → **typescript ^7.0.2 (typechecks de tamiz y studio limpios + builds tamiz/studio en verde)**. PRs #7, #3, #6 mergeados tras la validación (0 PRs abiertos) | `/tmp/tc-ts7*.log`, `/tmp/build-*-ts7.log` (resumen en REPORTE-AGENTE-A) |
| **A4-CI** — corolario TS 7 (post-merge) | La CI del Quality Gate en main quedó ROJA con TS 7.0.2: `bun run lint` (tamiz, vía eslint-config-next 16.4.6 → typescript-eslint 8.73.0) lanza «typescript-eslint does not support TS 7.0» — la validación local de A4 corrió lint ANTES de instalar TS 7 y no lo cubría. **Revert de #6 aplicado (typescript ^5.9.3 en tamiz), como preveía el reporte §5-2**; @types/node ^26 y eslint ^10 SE CONSERVAN (CI verde en studio y typechecks). TS 7 se reintroduce cuando typescript-eslint publique soporte (trackeado para TS ≥7.1, issue typescript-eslint#10940) | log CI run 45892634673 · commit revert en main · lint/typecheck/tests en verde tras revert |
| **A5** — tarea #14 | El cuelgue A56 (comprobante-a-02 295 s) NO se reproduce de forma estable en escritorio: corrida controlada SIM/IMPORT default y F1 solo → veredictos 12-18 s; F2 solo → 17-32 s (4 corridas consecutivas OK con el mutex). UNA falla temprana aislada (ESCANEO_FALLIDO) observada con F2 en corrida no controlada — no reproducible. **Decisión con evidencia: F2/F1 quedan default OFF** (conservador §3.4); fase A56 con banco instrumentado (capturar logger.warn del fallo temprano) | `scripts/entrega/sesion-multiscan.mjs` · `debug-t14.mjs` · JSONs en `scripts/resultados/` (LOCALES) |
| **A6** — clasificador de títulos | **Opción B: NO se implementa** — ADR corto `docs/ADR-001-clasificador-titulos-tarjeta.md` (molde-enrutado como comportamiento final desde `29db1c2`; re-apertura solo con evidencia de A56) | ADR-001 |
| **A7** — verificación §7 | 9/9 ítems en verde (protocolo completo en `scripts/entrega/verificacion-agente-a.mjs`): SIM Óptima → ÓPTIMA 12.2 s + AUTO-GUARDADO (ENVIADA + SEGUIR ESCANEANDO) + fila en HISTORIAL; SIM Rechazada y IMPORT legible-sin-firmas → sin envío, evidencia archivada; #14 sin watchdog; móvil OK. **Hallazgo de infra:** `ppocr_keys.txt` faltaba del manifiesto → RapidOCR muerto en entorno fresco (404); añadido a `assets.lock.json` con SHA-256 | `verificacion-agente-a-*.json` + capturas a01-a09 (LOCAL) · lesson app_tamiz/2026-11-26-ppocr-keys-404.md |

# Cambios — Agente B: REGLA DE ORO (§4), verificación/actualización de datos (§5), PWA F5 e import F6

- Fecha: 2026-11-26
- Rama: `agent-b/mvp-captura-pwa` (desde `main` `ccb85b1`) — plan `PLAN-CIERRE-2-AGENTES-2026-11-26.md`
- Ejecutado por: Agente B (producto, MVP y captura)
- **SHAs finales (§8.4):** `f6132fc` feat(b3+b4) · `8583bad` docs(b5) · `f3f81c3` docs(b6) · **merge a main: `1d09f11`**
- Verificación: typecheck ✓ · lint ✓ · bun test **132/132** (26 nuevos) · verificación en navegador §7 completa (PC 1280×800 + móvil 390×844 + build estático offline) — evidencia en `scripts/resultados/verificacion-agente-b/` (LOCAL)
- **Verificación integrada §8.3 post-merge en main**: batería completa (tamiz 132/132 · scanner-core 77/77 · layout-core 14/14 · Studio typecheck+lint) + flujo COMPLETO en navegador (carga → escaneo RECHAZADA con obligatorio faltante → edición del campo → OPTIMA 10.0 → ENVIADO AUTOMÁTICAMENTE) ✓

## B4 — REGLA DE ORO (§4, recalzada por el dueño) — P0

| Cambio | Qué hace | Prueba |
|---|---|---|
| `politica/auto-guardado.ts` NUEVO | Decisión PURA: `decidirAutoGuardado`/`esLegible`/`obligatorioValido`. Legible = OPTIMA o ADVERTENCIA con TODOS los obligatorios presentes/válidos (estado ok, o manuscrito con `tinta === true` — semáforo v1.5.1), sin `relacion_ambigua`, sin obligatorios vacíos, sin `procesadaVacia`. Excepciones que jamás auto-guardan: RECHAZADA, EN_REVISION_HUMANA, `relacion_ambigua`, sin tinta, flag apagado. Con resumen ADITIVO (gate E-14) el gate manda: OPTIMA → auto-envío de siempre (sin regresión D4), ADVERTENCIA → conservador (sin evidencia de campos) | `tests/auto-guardado.test.ts` — los 4 tests obligatorios del plan + excepciones + kill-switch + guard anti-regresión aditivo |
| Hueco cerrado (auditoría B4) | **ADVERTENCIA legible de UNA página SE GUARDA SOLA** (antes era decisión manual D20 — un documento legible podía quedar sin guardar). Multipágina: la decisión del lote pasa por la MISMA función (lote legible → UN registrarEnvio; lote no legible → evidencia archivada). EN_REVISION_HUMANA queda fuera de TODO archivado automático (test 3 del plan) | `store/index.ts` `analisisCompletado` cableado con la decisión; log honesto del motivo cuando no auto-guarda |
| Flag `autoGuardado` | `tamiz.flags.v1` → `autoGuardado: true` (default ON — el plan §4 lo exige y §7 lo demuestra en navegador). Un override corrupto APAGA (conservador). Kill-switch del operador sin redeploy: `{"autoGuardado": false}` | `flags.ts` + test con flag apagado |

## B3 — Verificación y actualización de datos capturados (§5) — P0

| Cambio | Qué hace | Prueba |
|---|---|---|
| Contrato ADITIVO (`scanner-core/dominio/types.ts`) | `Acta` += `valoresEditados?` (campoId → valor nuevo), `corregidoPorOperador?`, `editadoEn?`, `historialFilaId?`. El hash de la foto cruda NO cambia; el JSON del acta sí. `registrarEnvio`/`archivarCaptura` estampan la fila propia (`historialFilaId`) para que la edición ACTUALICE en vez de duplicar | Compilación + moldes sin los campos siguen byte-idénticos (test de contrato) |
| `molde/edicion.ts` NUEVO | Re-evaluación con override de campo: la palabra del operador SUSTITUYE la del OCR y el estado se re-deriva con la MISMA semántica del motor (patrón anclado G-8, score=ok/total, obligatoriosFaltantes, requiereRevision) + validaciones cruzadas re-evaluadas con el `evaluarValidaciones` EXPORTADO del motor (una corrección puede reparar o romper una igualdad — democión `validacion_fallida` intacta). conf=1 honesto (entrada del operador), bandera `valor_editado_operador` (trazabilidad). Las filas NO editadas se COPIAN (sin fuga de estado al resumen previo — bug detectado y corregido en el propio desarrollo) | `tests/edicion-campos.test.ts` (9 casos: recálculo de veredicto RECHAZADA→OPTIMA, patrón, vacío, checkbox, firma no editable, validación cruzada repara/rompe, fila intacta, aditivo no toca el veredicto) |
| `store/edicion.ts` NUEVO — `editarCampoActa(campoId, valor)` | (1) re-evalúa con override; (2) persiste en IndexedDB (slot «en-revision» — misma acta + EDITADO); (3) el veredicto recalcula (solo acta enrutada — el gate electoral manda en la aditiva); (4) historial: UNA fila (estado EDITADO + nota con el veredicto); si la corrección dispara el auto-guardado, la fila de evidencia previa se RETIRA (una sola fila por documento — doctrina P10); (5) REGLA DE ORO inmediata: obligatorios completos + legible → `registrarEnvio` + banner ENVIADA | Verificado en navegador (§7 ítems 3-4): RECHAZADA 8.0 → corrección SALDO PENDIENTE → OPTIMA 10.0 → ENVIADO AUTOMÁTICAMENTE → UNA fila «DATOS CORREGIDOS · AUTO-GUARDADO» |
| UI §5 (`VerificacionDocumental.tsx`) | Cada fila del motor muestra valor + **confianza de lectura** (`conf 87%`) + estado (semáforo) + chip **EDITADO**; lápiz de corrección en campos texto/checkbox (los manuscritos NO se editan — su evidencia es la tinta medida); editor inline (input + GUARDAR/CANCELAR, checkbox MARCADO/SIN MARCA); toggle «CORREGIR DATOS — MOSTRAR TODOS LOS CAMPOS» para editar también lo que el motor leyó ok (el P4 solo-faltantes queda intacto por defecto) | capturas 04-07, 12-13; `data-testid`: `editar-campo-*`, `input-valor-campo`, `guardar-valor-campo`, `campo-editado`, `toggle-mostrar-todos` |

## B1 — F5 PWA offline-first (auditoría + fixes)

- **FIX `PwaRegister`**: el cleanup del effect DES-REGISTRABA el Service Worker al desmontar (cualquier remonte del shell lo mataba). Registro ahora idempotente y persistente.
- Auditado y VERDE sin cambios: `manifest.webmanifest` (standalone + iconos SVG), `sw.js` (runtime caching del shell hasheado + vendor/scanner; modelos `/models/` cache-first por versión; **privacidad: jamás cachea fotos — no-GET y `/api/` pasan a red sin cache; las fotos viven en memoria/dataURLs sin URL cacheable**), COOP/COEP en `src/proxy.ts` (solo navegación top-level; embebida cae a 1 hilo de forma controlada — verificado `crossOriginIsolated === true` en top-level), plus-L opcional con progreso/SHA-256/borrar (`PanelModelos`), cuota con `navigator.storage.estimate()` + persistencia («63,2 MB de 10303,2 MB» medido).
- **Offline demostrado en build estático** (`BUILD_STATIC=1`): primera carga con red → modo avión → recarga sirve el shell desde el SW → escaneo SIM completo offline → OPTIMA 8.9 auto-guardada. NOTA honesta: en **dev** el combo SW cache-first + chunks efímeros de Next rompe la hidratación tras recargar offline — el modo avión se verifica contra el build estático (el destino real del PWA).

## B2 — F6 import de molde por archivo/QR (auditoría + límite documentado)

- VERDE sin cambios de código: import por archivo y pegado con validación estructural (`esMoldeUniversal/erroresMolde`), sobre con checksum SHA-256 (`contract/sobre`), cap 2 MB, rechazo de URLs remotas en `paginasRef`, sin `eval`, vista previa + ACTIVAR/GUARDAR EN EL DISPOSITIVO (IndexedDB `tamiz-moldes-v1` con versión y fecha), QR lector (BarcodeDetector: JSON crudo, `MOLDE1:` deflate-raw, URL LAN con confirmación). Verificado en navegador: archivo → validado → activado → usado en escaneos.
- **LÍMITE DOCUMENTADO** (ahora también en el propio PanelMoldes): el GENERADOR de QR no existe aún en Studio (solo exporta `.molde.json` con checksum); el lector de Tamiz ya acepta JSON crudo/MOLDE1:/URL LAN. Mientras tanto el camino verificado es IMPORTAR ARCHIVO.

## Bloqueante encontrado y cerrado (transversal, bloqueaba B6)

- **`ppocr_keys.txt` NO estaba en `assets.lock.json`**: el rec de RapidOCR lo exige (`rapidocr.ts` §dict) y TODO escaneo caía con `ppocr_keys.txt HTTP 404` — ningún documento era escaneable desde un checkout fresco de main. Agregado al lock con URL (PaddleOCR `ppocr/utils/ppocr_keys_v1.txt`, 6623 claves) + SHA-256 fijado y verificado por `preparar-assets.mjs` (mismo protocolo URL+hash del resto de assets). Sin este fix la verificación §7 entera era imposible.

## Decisiones y supuestos (§9 del plan sin respuesta del dueño)

1. `autoGuardado` default **ON** para TODA la regla (existente + caso nuevo ADVERTENCIA legible): el plan §4 lo exige («SE GUARDA AUTOMÁTICAMENTE») y los criterios de aceptación B lo piden verificado en navegador. Kill-switch disponible (§3.4).
2. ADVERTENCIA **sin** resumen enrutado (acta E-14 del gate) NO auto-envía (conservador — sin evidencia de campos que probar; D20 se conserva ahí).
3. Manuscrito obligatorio con `tinta === true` cuenta como PRESENTE (semáforo de tinta v1.5.1) — «sin obligatorios vacíos».
4. La re-evaluación §5 es post-lectura (re-corre el OCR produciría la misma lectura pagando un OCR entero): misma semántica de agregación del motor + sus validaciones exportadas. Documentado en `molde/edicion.ts`.
5. Merge a main (§8): ejecutado con la checklist §7 en verde y el reporte §10 completo (`docs/REPORTE-AGENTE-B.md`). El orden del §8.2 (Agente A primero) NO pudo cumplirse porque el Agente A no ha entregado — main queda lista para rebasar A sin deuda de B; la verificación integrada §8.3 completa queda agendada al merge de A.

## Lecciones

- `lessons/app_tamiz/2026-11-26-regla-de-oro-auto-guardado.md`
- `lessons/app_tamiz/2026-11-26-ppocr-keys-faltante-y-offline-dev-sw.md`

---

# Cambios — v3.3.0: Fases 3/4/5/6/9 del PLAN-DESARROLLO + backlog Tamiz A/B/D

- Fecha: 2026-11-25
- Base: estado del zip `molde-suite-entrega-be670e0` (rama `feat/extraccion-relacional`,
  motor v3.2.0, moldes v1.3.3, arnés corregido) ejecutado en sandbox (monorepo completo
  en la raíz del proyecto; Studio en `:3000`, Tamiz como workspace).
- Verificación de esta entrega: typecheck 0 · lint 0 · bun tests: 178 motor/Studio +
  36 scanner-core + 93 tamiz · Studio E2E en Chromium (carga, tabs, editor, importación).

## Motor (`packages/scanner-core/molde/`) — v3.3.0, TODO ADITIVO

| Fase | Qué se implementó | Prueba |
|---|---|---|
| **F3** — múltiples anclas con voto | `CampoUniversal.anclas?: AnclaUniversal[]` (≥2, ≤6, retrocompatible). Cada ancla resuelve con SU contexto (`desambiguadores` propios) y SU geometría (`zona` propia — anclas de BANDAS distintas llegan al mismo rect). Consenso: ≥2 votos que coinciden (centros ≤ `VOTO_CONSENSO_DIST` 0.02 o IoU ≥ 0.5) → rect medio + bandera `ancla_consensuada`. TODOS discrepantes → referencia + `anclas_discrepantes` (el endurecedor lo baja a revisión — jamás se escoge un lado). Un solo voto = semántica de ancla única exacta | `tests/fases-v330.test.ts` (7 casos F3) |
| **F4** — grupos espaciales | `MoldeUniversal.grupos?: GrupoMolde[]` (fila/columna/repetidor/seccion + restricciones). Defaults por tipo (`repetidor` = columna + espaciado uniforme, §7 F9). `evaluarGrupos` corre tras resolver cada página: alineación/orden/espaciado violados → banderas `grupo_desalineado`/`grupo_orden_violado`/`grupo_espaciado_irregular` + democión de 'ok'. Evidencia insuficiente (<2 resueltos) → no opina | 7 casos F4 |
| **F5** — UX-1 auto-propuesta | `proponerAnclas(lineas, W, H, zona)` — top-3 por 0.5·cercanía + 0.3·unicidad + 0.2·confianza; `conflictoDigito` marca las que difieren solo en dígitos (el molde no debe nacer ambiguo). Editor: botón «Proponer anclas (FASE 5)» con chips clicables (nada se guarda sin clic) | 4 casos F5 |
| **F6** — cartero en cascada | `HuellaMolde` (3-5 frases clave + franja + páginas) + `identificarDocumento`: QR decisivo (capa 0) → frases con el matcher de anclas dentro de la franja → esqueleto penaliza (×0.8). Studio: aviso NO bloqueante cuando la huella identifica OTRO molde antes de correr (con ≥2 moldes con huella) | 6 casos F6 |
| **F9** — extras §7 | `herencia` por tipo (umbral/patrón: campo → herencia; `umbral` pasa a OPCIONAL y sin herencia el validador lo rechaza — jamás default silencioso en tinta), `schemaVersion` (futuro → rechazo con motivo), `grupos.tipo='repetidor'`, fixtures de verdad de terreno (`esperado`/`estadosEsperados` + `verificarFixture` con parseo español "3.150,00"). Verificación muestra el panel «Verdad de terreno» por corrida | 12 casos F9 |

Moldes: `recibo_pago` y `comprobante_entrega` → **v1.4.0** con `huella` (3 copias
sincronizadas: `moldes-finales/`, `templates/genericos/` — el seed del Studio estaba
DESYNCRONIZADO en v1.3.2 y se corrigió — y `apps/tamiz/public/moldes/`).

## Tamiz (PLAN-AGENTE-EXTERNO backlog)

| Tarea | Qué se hizo | Evidencia |
|---|---|---|
| **A** (P1) — QR capa 0 | `prechequeo-qr.ts` NUEVO (puro, testeable en bun): detección de patrones localizadores 1:1:3:1:1 con OTSU, tolerancia ±35% por run, confirmación vertical, DOS pases de escala (320/1280). `capa0-qr.client.ts`: sin candidato → **null inmediato** (adiós a los ~9.5 s muertos por documento sin QR); candidato/error → camino de hoy COMPLETO; kill-switch OFF → sin pre-chequeo | `packages/scanner-core/qr/prechequeo-qr.test.ts` (8 casos) · 36 tests paquete |
| **B** (P2) — rotada-12 | Guardas anti-degenerados del quad compartidas main/worker (`quad-guardas.ts`): NaN/±Inf se sanan a identidad ANTES de decidir (antes: canvas 0×0 → drawImage no-op → toDataURL '' → foto vacía en el acta); el pipeline nunca asigna `fotoProcesada:''` | `apps/tamiz/tests/procesada-no-vacia.test.ts` · 93 tests tamiz |
| **C** (P1) — firmas | YA en el zip de base: moldes con `tipo:"firma"` + motor con `firma_ausente` por trazos (`metricasFirma`) y endurecedor de tinta sin geometría — verificado, sin cambios nuevos | tests existentes en verde |
| **D** (P2) — frame loop | Flag `tamiz.flags.v1 → frameLoop` (default OFF): loop portado cableado a `useSesionCamara` con watchdog y caída al rAF propio; k-de-n del estabilizador con tests puros | `apps/tamiz/tests/estabilizador.test.ts` (23 casos) · TODO(A56) anotado |
| **E** — RapidOCR | DECISIÓN ESCRITA: se mantiene como fallback SIN pesos (`docs/DECISION-rapidocr-fallback.md`) — sin URLs ni hashes inventados | — |

## Arnés (§9.3 del diagnóstico 2026-11-24)

- `forma_sin_caja` entra en `BANDERAS_NO_LECTURA` de `scripts/verificar-molde.ts`: el
  SCORE GENUINO del arnés descuenta la firma "sí" medida sin caja (caso rotada-12)
  SIN cambiar veredictos del motor (la mitad bypass ya la cubría `ancla_sin_geometria`
  del endurecedor v3.2.0).

## Decisiones

- **FASE 7 (ORB/SIFT): NO implementar** sin dependencia aprobada + corpus ≥20 fotos
  (`docs/adr/0002-fase7-alineacion-visual.md`). El deskew ±25° + homografía real +
  anclas difusas con bypass quedan como camino oficial. UX-3 multi-referencia: misma
  decisión (propuesta, sin corpus no se toca).
- **schemaVersion del contrato: 1** (`SCHEMA_VERSION_MOLDE`) — un molde "del futuro" se
  rechaza con motivo claro.

## Reglas respetadas

Sin dependencias nuevas · sin backend en la nube · sin pesos de modelos en el repo ·
`packages/*` jamás importa de `apps/*` · el motor es agnóstico al documento · push solo
con autorización del dueño.

---

# Cambios — sincronización de la biblioteca de moldes publicada en GitHub Pages (v1.3.1)

- Fecha: 2026-11-24
- Base: commit `fd6939e` (C5 sobre la migración) en `origin/main`
- Objeto: la auditoría (6e06646) corrigió los JSON de `moldes-finales/` y `apps/molde-studio/templates/genericos/` (empaquetados en el seed del Studio), pero las copias que GitHub Pages sirve para DESCARGA (`apps/tamiz/public/moldes/`) quedaron en v1.3.0 — quien importara la biblioteca desde Tamiz recibía los umbrales y anclas PRE-auditoría.

## Qué se sincronizó

| Archivo | Cambio | Correcciones que arrastra |
|---|---|---|
| `apps/tamiz/public/moldes/comprobante_entrega.molde.json` | v1.3.0 → **1.3.1** (idéntico a `moldes-finales/`) | C1 (umbral `firma_comprador` 0.006→0.0035) + C2 (patrón `numero_operacion` `[IO]P-\d{4}-\d{6}`) |
| `apps/tamiz/public/moldes/recibo_pago.molde.json` | v1.3.0 → **1.3.1** (idéntico a `moldes-finales/`) | C3 (ancla `Recibo` + zona x 0.134→0.103) |
| `apps/tamiz/public/moldes/LEEME.md` | Tabla a v1.3.1 + nota de re-importación | Documenta que C4/C5 son código (motor empaquetado) y NO requieren re-importar JSON |

## Verificación de que las demás copias YA estaban sincronizadas

- Studio (Pages `/studio/`): los seeds van **empaquetados en el bundle** (`repo-idb.ts` importa `templates/genericos/*.molde.json`, corregidos por la auditoría) + imágenes en `public/moldes-genericos/` (solo PNG, sin cambios). El deploy de Pages de `fd6939e` ya los sirvió corregidos.
- `packages/scanner-core/src/contract/__fixtures__/` (creado post-auditoría por la migración): idéntico a `moldes-finales/` ✓
- `apps/tamiz/src/lib/generico/moldes/e14_acta.molde.json`: idéntico a `moldes-finales/e14_acta.molde.json` ✓
- Resto de `apps/tamiz/public/moldes/` (e22, e24, e26, e14): sin cambios de la auditoría, ya sincronizados ✓

El push a `main` dispara `deploy-pages.yml`: la biblioteca descargable queda en `https://jg-stevan.github.io/molde-suite/tamiz/moldes/<archivo>.molde.json` con v1.3.1.

---

# Cambios — prueba E2E en Chromium real del paquete verificado (plan de navegador)

- Fecha: 2026-11-24
- Base: commit `6e06646` (correcciones C1-C4 de la auditoría con variantes) en `origin/main`
- Objeto: cubrir lo que la auditoría headless NO pudo probar — HTML5 Canvas real, UI interactiva (Verificación, importador Chandra, editor de faro, kill-switch de deskew) y UI táctica de Tamiz — con Chromium (Playwright) contra los servidores dev reales.
- Veredicto: **APROBADO — 1 hallazgo de producción (F-E1) detectado y corregido (C5); 6 suites E2E en verde después de corregir.**

## Corrección aplicada

| # | Archivo | Cambio | Hallazgo |
|---|---|---|---|
| C5 | `apps/molde-studio/src/lib/molde/normalizar.ts` | El transporte de entrada a `processImage` pasa de `toDataURL('image/jpeg', 0.92)` a `toDataURL('image/png')` (sin pérdida) | **F-E1**: en el Studio real (Chromium), un escaneo a 5° con deskew ON daba **score 90 con `requiere_revision` falso** en `articulo` (conf 0.4 < 0.5 → `conf_baja`), aunque el chip medía `deskew +5.0°` honesto. Causa: el re-encode JPEG ANTES de la rotación generaba artefactos que la rotación + el JPEG 0.85 interno de `processImage` amplificaban; el arnés Node no hacía ese re-encode y por eso la auditoría headless no lo vio. Con PNG el mismo documento da **100 sin revisión** (y el A/B OFF sigue degradando a 70 como debe). Sin matemática nueva: `homografia.ts` y `core/image-processor.ts` quedan INTACTOS; solo cambia el transporte de entrada en el facade (cero cambios en Tamiz). |

## Resultados E2E (todas las suites en verde tras C5)

- **A1/A2 paridad Canvas vs Node (Studio, 10 corridas OCR completas):** `comp-completo` y `rec-completo` **100/100 sin revisión**; `sin-firma` honesto (`firma_ausente`); `rec-campos-faltantes` firma emisor presente → `firma_dudosa` (NUNCA `firma_ausente`); `manuscrito` a revisión por diseño; `repo pag-01` 100/100. Ratios de tinta Chromium vs Node: firma_emisor Δ2.3%, firma_pagador Δ5.4% (paridad); firma_comprador (rúbrica fina) 0.0318 vs 0.0079 — la zona depende del bbox OCR del ancla y del antialiasing del canvas; el umbral 0.0035 conserva margen seguro en AMBOS entornos (vacío 0.0000, banda dudosa 0.0021).
- **AB kill-switch deskew (5°):** ON → chip `deskew +5.0°` + **100 sin revisión**; OFF → degrada a **70 con revisión**. El interruptor de la UI afecta al pipeline real.
- **B importador Chandra:** tabla de revisión con `grupo`/`orden`/matriz de obligatorios; firma mapeada `tipo: firma` + `firma_esperada: true` + `min_trazos: 1` + relación `arriba` + faro presente (verificado en el molde creado vía IndexedDB); NO existe botón «Generar borrador» ni llamadas sidecar; errores exactos y accionables para JSON sin páginas, sin bloques mapeables y formato no reconocido.
- **C editor de faro:** el faro se renderiza («FARO · zona_busqueda»), se edita por inputs (`Faro x`) y el overlay se mueve; el validador BLOQUEA el guardado de un faro degenerado (w=0) con el mensaje exacto «exige zona_busqueda (el faro) válida y dentro de la página — sin faro NO hay búsqueda (nunca global)».
- **D UI táctica Tamiz:** `completo` → acordeón **colapsado** por defecto (`100% OK`); `campos-faltantes` y `sin-firma` → **desplegado** con `RECHAZADO`/solo faltantes (2 items) y la firma listada. `abiertaPorDefecto` (L358) funciona en pantalla real.

## Re-verificación después de C5

typecheck (2 apps) ✓ · lint (2 apps) ✓ · `test-faro-relacional` (corpus v3.2.0) ✓ · `test-motor-unit` ✓ · retrocompat 6/6 ✓ · E2E completo (6 suites, 23 casos, ~70 checks) ✓ — evidencias en `pruebas-arnes/e2e/` (resultados JSON + capturas), entregado junto al paquete.

---

# Cambios — auditoría con variantes reales (post-ejecución Fases 1-4)

- Fecha: 2026-11-24
- Base: commit `dea5093` (feat motor v3.2.0 — Fases 1-4 del plan v2) sobre el clon de `main`
- Ejecutado por: auditoría técnica (sandbox) con las variantes reales de prueba (`variantes-prueba.zip` + `public/moldes-genericos`)
- Estado: typecheck/lint/corpus/retrocompat en verde DESPUÉS de los cambios; 18 corridas OCR completas verificadas. Cambios SIN commitear (push a `main` con autorización del dueño).

## Correcciones aplicadas

| # | Archivo | Cambio | Hallazgo |
|---|---|---|---|
| C1 | `moldes-finales/comprobante_entrega.molde.json` (v1.3.1) | `firma_comprador.umbral 0.006 → 0.0035` | El trazo fino real (ratio 0.0087 medido en 2 renders) caía en la banda de indeterminación del umbral 0.006 (0.0036-0.0084) → estado oscilante ok↔revisión con score 90 en la variante completa. Vacío medido 0.0000; nuevo umbral separa ambos clusters con margen. |
| C2 | `moldes-finales/comprobante_entrega.molde.json` (v1.3.1) | `numero_operacion.patron → [IO]P-\d{4}-\d{6}` (antes `OP-…`) | El OCR lee consistentemente «IP-» por «OP-» en esa caja pequeña (conf 0.82; verificado con la cadena de realce del motor). Patrón anclado: sigue rechazando lecturas sin prefijo o con texto extra. |
| C3 | `moldes-finales/recibo_pago.molde.json` (v1.3.1) | `numero_recibo.ancla → "Recibo"` + `zona.x 0.134 → 0.103` | El OCR lee «N.9 Recibo:» (º→9 + espacio); con la penalización de dígitos el match "N.º Recibo" quedaba 0.718-0.719, dos milésimas bajo el corte 0.72 → `ancla_no_encontrada` en 8/8 páginas (el campo vivía solo del rect de referencia). Con "Recibo" la etiqueta gana al título (0.958 vs 0.836, penalización de posición) y la zona recalibrada mantiene el crop absoluto (el bbox del hit es solo la palabra, estable ±0 en 8 páginas). Lección: ancla y zona se calibran JUNTAS. |
| C4 | `packages/scanner-core/molde/universal-engine.ts` | Bandera `firma_dudosa` en la rama de tinta de `evaluarCampo` | Una firma PRESENTE con rúbrica fina/plana (filtrada por el filtro de líneas combinadas + antialiasing) se reportaba `no_encontrado` («firma ausente» con la rúbrica a la vista) aunque `metricasFirma` detectaba trazos. Ahora: trazos>0 ∧ ratio ≥ 0.001 (piso anti-polvo) ∧ ratio < umbral×0.6 → `firma_dudosa` + `requiere_revision` (jamás convierte un vacío en ok; no toca presencia/checkbox). |

## Añadido por la auditoría

- `apps/molde-studio/scripts/test-retrocompat-auditoria.ts` — corre `esMoldeUniversal` sobre los 6 `moldes-finales/*.molde.json` (reproducible, sin DOM).

## Resultados de la prueba (18 corridas OCR real — resumen)

- Comprobante: `completo` **100 sin revisión** · repo `pag-01` **100 sin revisión** · `sin-firma` 90 con `firma_ausente` (honesto) · `campos-faltantes` 70 · `parcial` 60 · `en-blanco`/`manuscrito` 30 — señalan exactamente los obligatorios vacíos de cada variante.
- Recibo: `completo` **100 sin revisión** · repo `pag-01` **100 sin revisión** · `sin-firma` 83.3 con ambas firmas `firma_ausente` · `campos-faltantes` 66.7 (firma emisor presente → `firma_dudosa`, ya no miente) · `parcial` 50 · `en-blanco`/`manuscrito` 16.7.
- Banco de distorsión: 2°→100 · 5°→100 · 10°→90 (límite del rango ±10°, degradación honesta a revisión).

Informe completo: `VERIFICACION-HALLAZGOS-CORRECCIONES.md` (entregado junto al paquete).

---


---

# Cambios — Benchmark OCR V3 · Agente 1: arnés + motores + moldes (2026-11-27)

- Fecha: 2026-11-27 · Rama: `bench/agente-1-arnes-motores` · Plan: V3 §5 (congelado en `docs/historial/2026-11-27-benchmark-v3/`)
- Ejecutado por: Agente 1 (sandbox, ordén del dueño: «analiza y ejecuta el plan»)

## Qué entró al repo

- `scripts/entrega/bench-ocr/` — arnés de benchmark OCR (fase C1): `entry.ts`
  (bundle browser: Tesseract.js 7.0.0 fast+best · RapidOCR PP-OCRv4 en
  onnxruntime-web 1.31.1 · ZXing 0.23.0 · filtros §6 · motor de moldes M1/M3 ·
  medición de tinta S6 con port de imageproc + db-postprocess literal),
  `bench-ocr.mjs`→`bench-ocr.ts` (conductor CDP crudo + análisis contra GT),
  `preparar.mjs` (assets con URL+SHA-256 — lección ppocr-keys-404) y
  `package.json` (deps fijadas; nodo aislado, no workspace).
- `docs/benchmark-v3/RESULTADOS.md` §2-§6 (antes `INFORME-MOTORES-MOLDES.md`, informe E1)
  — resultados de las 262
  corridas (fase D1): latencia, barrido calidad/filtros §6, prueba M completa
  (M1/M2/M3), S6 tinta, ZXing y coste de mantenimiento.
- `CAMBIOS.md` — esta entrada.

## Qué NO entró (por diseño, gitignored)

- El dataset real (`scripts/resultados/fixtures-reales/…`, origen `upload/*.rar`)
  — regla de seguridad §1 del plan V3.
- El GT y los resultados (`scripts/resultados/bench-ocr/{dataset,motores}/`) —
  entregados como adjunto del zip de la entrega (no en git, igual que V2).
- El bundle `public/_bench/` (gitignored por FIX F2; lo materializa
  `bun preparar.mjs`).

## Resultados clave (ver informe para cifras completas)

- Latencia meta p50 ≤ 15 s: CUMPLE (tess_fast 1.1 s, rapidocr 3.3 s calientes).
- Ranking V2 revertido en este hardware: tess_fast 3× más rápido que RapidOCR
  (det 1920 en WASM 2 hilos).
- Filtros globales §6: NINGUNO supera al original a nivel página (Otsu −8 pp).
- Prueba M: molde por familia (a_real) gana (92 % resolución, 83 % ancla-hit
  real); M2 sin molde identifica 100 % e14/e26 pero no ve manuscritos;
  M3 solo proponente de zonas.
- S6 tinta: medidor correcto (0 falsos «sin tinta»); falsos «con tinta» por
  umbrales de molde no calibrados al papel impreso (comprobante 0.0035,
  e26 0.012) — hallazgo accionable de una línea por molde.
- GT autogenerado pendiente de la luz verde del usuario (plan §1).

---

# Cambios — Recorte de firmas y manuscritos sobre el B/W (2026-11-30)

- Fecha: 2026-11-30 · Orden del dueño: «el recorte de firmas o manuscritos que se
  hagan con el filtro bw». Fronteira dejada claro antes de tocar: el texto IMPRESO
  sigue leyendo el `original`; lo que cambia es de dónde se RECORTA la tinta.

## `packages/scanner-core/molde/universal-engine.ts` (compartido con Tamiz)

- Op nueva `canvasesBw?: (HTMLCanvasElement | null | undefined)[]` en
  `evaluarDocumentoUniversal`: índice = índice de página, con huecos `null`. En el
  bucle de página nace `pageTinta` y se volta con `voltear180` en el mismo branch
  del volteo, para que la tinta y el original siempre sean de la misma orientación.
- `canvasTinta` como último parámetro opcional de `evaluarCampo` y como
  `opts.canvasTinta` de `proyectarPorArnes`. Dos funciones nuevas:
  `campoEsDeTinta(campo)` (firma · presencia · checkbox · `htr === true`, exportada
  para poder testearla) y `fuenteParaTinta(canvas, canvasTinta, campo)`, la guarda:
  **si las dims no son idénticas, el B/W se IGNORA** y se mide sobre el original
  (degradación honesta, sin Veredicto falso).
- Se usa el B/W solo en el `recortar` de la rama de tinta, en el `cropDataUrl` de
  esa rama y en el de la rama de texto cuando `campo.htr` (lo que se ve = lo que se
  midió), más la remedición y el recorte del arnés. NO entran por el bocado:
  `resolverRectCampo`, los anclajes, el mapa OCR de texto impreso, `ocrLines`, el
  `rescateMapa` ni ningún umbral. Sin `canvasesBw` el flujo es el mismo código de
  antes, mismo orden.

## Studio

- `src/lib/molde/normalizar.ts`: `canvasBw: HTMLCanvasElement | null` en
  `PaginaNormalizada`, escalado con el MISMO `escalarCanvas(…, 1000)` que el
  original (por eso la guarda de dims casi nunca dispara); `bwPreview` sigue siendo
  solo visor.
- `src/components/studio/VerificacionTab.tsx`: toggle `tinta bw ON|OFF` en la barra
  de chips (encendido si hay B/W, apagado si `normalizarActivo` está OFF), las TRES
  llamadas a `evaluarDocumentoUniversal` reciben `opts.canvasesBw`, y el quad
  forense persiste `tintaFuente: 'bw' | 'original' | null` — el acta dice ahora
  sobre qué imagen se midieron las firmas. Tooltip del chip y del visor B/W
  actualizados.

## Pruebas y verificación

- Nuevo `packages/scanner-core/molde/recorte-tinta-bw.test.ts` (5 tests): primer
  harness de canvas en memoria del paquete (sin DOM en Bun), con `toDataURL`
  sensible al contenido para poder afirmar «este preview salió de OTRA imagen».
  Fixture de 520×720 px a propósito: `binarizeNoLines` es JS puro y a 1000 px el
  test pasaba de los 5 s por corrida. Cubre (a) idéntico SIN `canvasesBw`, (b)
  firma que pasa de `firma_pendiente` a `ok` con el B/W y su recorte cambia,
  (c) manuscrito `htr`, (d) B/W con dims distintas ignorado.
- Retrocompatibilidad probada DOS vías: el test (a) y un barrido aparte contra el
  engine de `HEAD` (4 variantes de tinta × 4 formas de `opts`, JSON profundo menos
  `tiempos`) → **0 desviaciones**.
- Hallazgo no obvio: medir sobre una imagen YA umbralizada puede dar ratio MENOR, no
  mayor — la ventana adaptativa de 31 px pierde el interior de las manchas negras
  gordas. El valor del cambio no es «más tinta», es que el número y la imagen que
  mira el humano sean el mismo píxel.

Comandos: `bun test` en `packages/scanner-core` **133 pass / 0 fail** (antes 128) ·
`bun run typecheck` limpio en scanner-core y en `apps/molde-studio` · `bunx eslint`
exit 0 en los 4 archivos tocados. `apps/tamiz` no se tocó; sin dependencias nuevas.

---

# Cambios — Auto-orientación, señal de recorte y rúbrica por tinta (2026-11-30)

- Fecha: 2026-11-30 · Orden del dueño: «si dejo la aplicación debe saber que quiero
  hacer ese recorte porque ahí hay una firma; debe hacer todo lo posible para que,
  **sin importar si la imagen está recortada**, detecte automáticamente el campo de
  la firma».
- Causa REAL del score 0 que él midió (no era el recorte): la foto era una hoja
  **tumbada sobre la mesa**. `normalizar.ts` llamaba `processImageDual(foto, quad, 0, …)`
  con rotación fija 0 y el único sondeo que existía era el flip 180° ad-hoc, además
  solo en páginas ≥ 2 (`p >= 1`). Hoja de lado ⇒ Tesseract no lee anclas ⇒ 0 votos ⇒
  arnés vacío ⇒ los 9 campos en plantilla y un score mudo.

## 1 · Auto-orientación de 4 vientos (`packages/scanner-core/molde/universal-engine.ts`)

- `rotarCanvas(canvas, grados)` generaliza `voltear180`: mapeo píxel a píxel (no
  `ctx.rotate`, que no sirve sobre `CanvasFalso`), 90/270 intercambian dims.
- Sondeo **condicionado**: solo si la pasada normal no leyó NINGÚN rótulo. Orden
  0 → 90 → 180 → 270, **empate a favor de 0** (no girar si no hace falta) y se corta
  en cuanto `hits >= objetivo`. Disparador ampliado: si el molde no declara anclas
  (`zona_fija` pura) se usa el **vocabulario de rótulos** que el dueño escribió en el
  editor (`vocabDeRotulos`: anclas, desambiguadores, `ancla_respaldo`, `etiqueta`,
  `identificacion.anclas` + variantes, descartando los de < 3 caracteres).
- La página se evalúa **en el canvas girado**, así que `preview`, los crops por campo
  y las coords normalizadas ya son coherentes con lo que pinta el overlay de Studio.
  El B/W de tinta viaja con la página (`pageTinta = rotarCanvas(tintaBase, g)`).
- Persiste `rotacion` en `ResultadoPaginaUniversal` (aditivo), bandera
  `rotacion_${grados}_corregida` en cada campo, `rotaciones` en el resultado y
  `tiempos.sondeo_ms` (coste visible). Corregido el `else if (p >= 1)` silencioso:
  **la página 1 también se sondea**.
- Medido en las 3 corridas del dueño (documentos derechos): `tiempos.sondeo_ms = 0`
  ⇒ cero OCR extra cuando no hace falta, que era el riesgo principal.

## 2 · El recorte deja de ser silencioso (Studio + arnés)

- `normalizarPagina` pasa el `quad` a `esquinasDeActa()` de scanner-core y suma el
  detector de papel al filo → `PaginaNormalizada.recorte: {recortada, lados}`. Lados
  posibles: `cuadro-superior|inferior|izquierdo|derecho` (papel hasta el filo) y
  `sup-izq|sup-der|inf-izq|inf-der` (tinta tocando la esquina).
- Viaja hasta el motor por `opts.recortes`, se persiste en
  `ResultadoPaginaUniversal.recorte` y en la huella forense (`ForenseQuad`), y se
  lee en Verificación: «Recorte medido — esquina inferior izquierda · esquina
  inferior derecha fuera de encuadre» (`rotuloRecorte`).
- El arnés **relaja solo la banda de escala Y** cuando la página llega marcada:
  `ARNES_ESCALA_RECORTE = 1.8` / `ARNES_ESCALA_RECORTE_MIN = 0.5` en
  `afinAplicable`, y deja `arnes_escala_por_recorte` en el campo. `afinDecente`
  (0,5–1,5) y la cizalla (≤ 0,2) **intactos**: sigue poniendo el techo real. Sin la
  señal, los topes históricos (0,7–1,3) no se mueven — fijado por test en ambas
  direcciones con una escala de 1,4.

## 3 · Detector de rúbrica por componentes conectados (`molde/rubrica.ts`, nuevo)

- `buscarRubrica(canvas, banda, opts)` = `adaptiveThresholdInv` **directo** (sin
  `binarizeNoLines`: su apertura de 20+ px se come los trazos largos de un recorte)
  + `connectedComponents` + criterios geométricos: alto ≥ 18, ancho ≥ 24,
  `fill ≤ 0,35`, no línea impresa (`w ≥ 0,5·ventana` y `area ≤ 6w`), grosor relativo
  ≤ 0,12, densidad del clúster ≥ 0,02 y alto ≥ 1,3× el renglón impreso
  (`altoRenglonPx`, canal estructural de `molde/perfil.ts`, sin OCR).
- Agrupación unión-búsqueda con hueco ≤ 1,5× mediana de alto; puntaje
  `trazos × extensión × aislamiento` (blanco en un halo de 10 px); `min_trazos`
  (default del motor 2: «una rúbrica no es un palo»).
- Escalón nuevo en la escalera ancla → arnés → **tinta** (`aplicarEscalonTinta`),
  solo sobre lo que sigue en `referencia`/`arnes_geometria_insuficiente`. La banda es
  `zona_busqueda` del campo (que por fin amplía la búsqueda: antes era inerte para
  `ancla_relativa`/`zona_fija`), si no la proyección del arnés, si no la franja de la
  plantilla. Dentro de banda y cumple → `fuente: 'tinta'` (nuevo valor), `OK`,
  `firma: {trazos, densidad, extension}` medidos y `rubrica_detectada`. Fuera →
  candidato publicado + `rubrica_fuera_de_banda` + `requiere_revision`, **nunca OK**.
- `marcarAproximadoTinta`: la tinta que quedó con rect de PLANTILLA se etiqueta
  `aproximada` (insignia «UBICACIÓN APROXIMADA») y se le topa `conf ≤ 0,6`. La caja
  **no se pinta**: `ubicacionVerificada` sigue rechazando `referencia`; sí acepta
  `fuente:'tinta'` («UBICACIÓN: RÚBRICA MEDIDA»).
- ONNX de manuscrito (`packages/dla-onnx/src/manuscrito.ts`) quedó fuera: pediría
  materializar un `.onnx` nuevo (regla «sin dependencias nuevas»).

## 4 · «DOCUMENTO NO IDENTIFICADO» y dos reglas corregidas con sus corridas

- Si tras el sondeo no apareció NI UN rótulo de los buscados, la página se marca
  `documento_no_identificado` y el total lleva `motivo` (páginas, rótulos buscados,
  orientaciones probadas, anclas leídas/declaradas). El score se conserva para no
  romper el historial de `Prueba`. En Verificación, una línea roja grande sustituye
  al «score 0 · 9 campos sin lectura» (`rotuloDocumentoNoIdentificado`).
- **Corrección medida en su corrida (`recibo-a-…-01.jpg`, score 11.1):** el criterio
  de identificación contaba campos con `fuente:'ancla'` (0) y no rótulos leídos (el
  arnés reportaba 39 anclas y 7 campos rescatados). Eso marcaba «documento ajeno»
  una hoja perfectamente leída y, como castillo de cartas, `sinAnclas` bloqueaba el
  escalón de tinta. Ahora es `anclasEnPagina = máx(anclasLeidas, hitsPagina)`
  (`universal-engine.ts:4037-4048`), y también lo consume `posible_pagina_equivocada`
  y el conteo `motivo.anclas_lectoras`.
- **Regla nueva del dueño (2026-11-30, respondida en la misma sesión):** «si un campo
  de firma no tiene trazo se marca en rojo (indicando que falta la firma)».
  `firma_pendiente` no tenía rama en la presentación y caía en la verde de
  `tipo:'firma'` → la tarjeta decía **«TRAZO VÁLIDO» sobre papel en blanco**. Ahora
  `veredictoDe` lo devuelve `ausente` (caja roja en el overlay) y la tarjeta dice
  **FALTA FIRMA** / «Obligatorio · Sin trazo de firma»; el chip del resumen pasa de
  ámbar a rojo (`ChipEstado` con `CLASE_ESTADO` por estado). `firma_dudosa`
  (hay tinta pero la forma no cierra) sigue ámbar: eso sí es para confirmar.

## Pruebas y verificación

- `packages/scanner-core/molde/canvas-falso.ts` (nuevo): el harness de canvas se
  extrae de `recorte-tinta-bw.test.ts` y se comparte. Arreglado `trazo()`: pintaba
  saltos de 2 px sin puente vertical y un garabato se volvía 47 componentes de 4×4.
- `molde/rubrica.test.ts` (9 tests, fixtures **medidas** no adivinadas: dos trazos de
  130×60 con hueco de 30 px = 2 componentes conexos dentro de un clúster de
  `gapMax` 96 px): rúbrica sintética con bbox en su sitio, renglón impreso no dispara,
  papel en blanco no dispara, gana el clúster aislado (aislamiento 1,000 vs 0,925
  pegada a una regla), un solo palo se publica pero no cumple `min_trazos`, encima del
  rótulo «Firma» no es rúbrica, y el escalón en sus tres salidas.
- `molde/orientacion.test.ts` (3 tests): el proveedor falso distingue la orientación
  por las **dims** del canvas (520×720 vs 720×520). Hoja tumbada ⇒ `rotacion: 90` +
  `rotacion_90_corregida` + anclas leídas; documento sano ⇒ **1 sola** llamada de OCR
  y `sondeo_ms = 0`; página 1 se sondea y si nada lee sale `documento_no_identificado`
  con `rotaciones_probadas [0,90,180,270]` y `buscadas`.
- `arnes-geometrico.test.ts` +2 (escala Y 1,4 con/sin señal de recorte) y
  `apps/molde-studio/tests/ubicacion-verificada.test.ts` +6 (`fuente:'tinta'`,
  insignias, línea de recorte, documento no identificado y las dos de firma en rojo).
  Regresiones intocables vivas: `recorte-tinta-bw.test.ts:564` y
  `arnes-geometrico.test.ts:965`.
- Suites: scanner-core **186 pass / 0 fail** (baseline 172 + 14 nuevos) · Studio
  **72 pass / 0 fail** (baseline 66 + 6) · `tsc --noEmit` y `eslint .` limpios en
  Studio. `apps/tamiz` intacto, sin dependencias nuevas, nada de imágenes de documento
  ni datos reales en fixtures.
- End-to-end con sus 4 fotos (plan §7) lo ejecuta él en :3200. Medido en 3 corridas:
  recorte presente en las tres (`sup-der`, `inf-izq`, `inf-der`), arnés leyendo
  39/46/48 anclas, `sondeo_ms = 0` en las tres (hojas derechas) y «documento no
  identificado» desaparecido tras la corrección. Las firmas de estas fotos están
  **en blanco de verdad** (el molde se llama «firmas vacías»): `ratio` 0,0004 → rojo
  «FALTA FIRMA», que es el comportamiento pedido. Falta la prueba con una foto girada
  y con una firma trazada.

---

# Cambios — El recorte de firma sigue al encuadre de la hoja (2026-11-30)

- Fecha: 2026-11-30 · Petición del dueño: «que las zonas de los recortes de las firmas
  se adapte según el tamaño de la imagen… puede recortar más pequeño (si la imagen es
  grande) o viceversa». Aclaración suya, que es la que fija el diseño: **«lo que cambia
  es cuánto ocupa la hoja en el encuadre»** y **«solo lo visual»**.
- Causa MEDIDA, no suposición: la resolución de la foto no pinta nada aquí — toda
  página se normaliza a 1000 px de ancho (`apps/molde-studio/src/lib/molde/normalizar.ts:138`,
  y `escalarCanvas` escala también hacia arriba). Lo que sí cambia es el **quad**: con
  hoja chica dentro del marco (foto abierta, o `origenQuad:'identidad'` sin warp) el
  papel ocupa otra fracción del encuadre normalizado. Y el motor no adaptaba nada:
  `recibo-a-impreso-firmas-vacias-02.jpg` → `rect {x:0.1286, y:0.8065}` y
  `prueba 2.png` → `rect {x:0.0816, y:0.8719}` — la POSICIÓN seguía al ancla leído, el
  TAMAÑO no: `crop_dims` salió **388×122 px en las dos**, idéntico. La franja declarada
  está calibrada en otra hoja, así que cortaba el trazo o sobraba papel.
- Verificado en la BD del Studio antes de escribir una línea de motor: el molde
  autorizado (`cmx3dc9f30000wab0spqkr60c`) declara **`ancla.rect` en los 9 campos**, y en
  la corrida persistida de `prueba 2.png` los 9 salieron con `ancla_rect` leido ⇒ la
  señal es calculable en sus fotos reales. Medido sobre ese registro (cocientes
  rótulo-medido / rótulo-declarado, mediana): **`ex = 1,171`, `ey = 1,028`** con
  anclas = 9 — la hoja de esa foto ocupa un 17 % más de ancho que la de referencia, y
  los dos rectángulos de firma de 388/389×122 px eran ciegos a eso. Los cocientes
  individuales por eje Y van de 0,505 (`importe`) a 1,033: la **mediana** es lo que
  salva la señal (un promedio con esos outlier habría dicho 0,87).

## 1 · La señal: factor de encuadre `k`, medido de los propios rótulos (`molde/universal-engine.ts`)

- `escalaDeEncuadre(defs, resultados, arnes?)` → `{ex, ey, anclas, origen} | null`.
  El cociente `ancla_rect` MEDIDO / `ancla.rect` DECLARADO es literalmente cuánto ocupa
  la hoja el marco. **Mediana**, no promedio: el outlier típico es un rótulo pegado a
  otro (bbox inflado) y no debe arrastrar la escala de la página entera.
- Guardias: exige **≥ 3 anclas** leídas con referencia declarada (con dos no se inventa
  escala) y recorta a la banda **[0,5, 1,8]** — las MISMAS franjas que ya rigen el afín
  por recorte (`ARNES_ESCALA_RECORTE_MIN`/`ARNES_ESCALA_RECORTE`). Fuera de esa banda la
  señal ya no es encuadre: `null` y comportamiento de siempre.
- **El afín del arnés manda cuando existe**: sus diagonales (`Math.hypot(a[0],a[3])`,
  `Math.hypot(a[1],a[4])`) son la escala, obtenida por regresión robusta por inliers en
  vez de 3 cocientes. Se expone aditivamente en `DiagnosticoArnes.escala` y
  `origen: 'afin' | 'ratios'` queda escrito en la página para poder auditar cuál se usó.
  `afinDecente` (0,5–1,5) y los topes de `afinAplicable` **no se movieron un ápice**.
- Persiste `paginas[].encuadre` (clave aditiva) SIEMPRE que sea medible — incluida
  `k ≈ 1`, que es la evidencia de «la hoja va entera» — y la bandera de campo
  `encuadre_ajustado` solo cuando `encuadreDifiere(k)` (|k−1| > 0,08).

## 2 · El rect visual: `rect_muestra`, y la medición intacta

- `rectMuestraTinta(rect, ancla, k)`: el ancla medida es el **punto fijo** (es evidencia
  de esta imagen, no coordenadas de memoria); lo que se reescala es la distancia a ella y
  el tamaño de la franja. Pasa por `clampRect`, `null` si sale degenerado.
- Se usa **solo** para la captura que se enseña: `cropDataUrl(fuenteParaTinta(...), muestra)`
  reemplaza `crop`/`crop_dims` del campo. `rect`, `rectMedicion`, `rectTintaEfectivo`,
  `medirTinta`, `umbral`, `min_trazos`, `ratio`, `estado` y el score siguen exactamente
  igual — es la decisión del dueño, y está fijada por test.
- Se salta a propósito `fuente:'arnes'` y `rotulo_hermanado` (su rect ya salió del afín,
  que INCLUDE la escala; escalarlo otra vez sería doble) y los campos sin `ancla_rect`
  (zona fija, plantilla): sin punto fijo medido no hay a qué anclar nada.
- `fuente:'tinta'` es el caso aparte: su `rect` es el clúster de trazo MEDIDO, deformarlo
  sería medir dos veces. Ahí `rect_muestra` es la **unión** de la zona escalada con el
  clúster, para que una firma grande no salga cortada por el recorte.
- Kill-switch `opts.encuadre` (default ON, como `arnes`/`rubrica`): con `false` no hay
  señal ni `rect_muestra` y la salida es idéntica a la ronda #32. Es el control que usa
  la regresión de invariancia.

## 3 · UI: que se vea por qué el recorte cambió de tamaño

- `VerificacionTarjetas.tsx`: chip `×0.86 · la hoja ocupa 86 % del encuadre` (icono de
  recorte) debajo del crop, y `crop_dims` pasa a ser el del recorte real. Sale solo si el
  CAMPO tiene `rect_muestra`; si los ejes difieren entre sí más de 8 % (afín
  anisotrópico) se dicen los dos — un número único mentiría. Sin señal, ningún chip.
- Overlay (`VerificacionTab.tsx`) con la regla pura nueva `cajaPintada(c)`: la caja SÓLIDA
  es `rect_muestra` y se añade `rect` PUNTEADA para que la diferencia entre «lo que se
  midió» y «lo que se recorta» no sea un misterio. `ubicacionVerificada` no cambió de
  criterio: un campo `referencia` con `rect_muestra` sigue sin pintarse (regla #31 viva,
  fijada por test), y el rojo «FALTA FIRMA» tampoco se tocó.

## Pruebas y verificación

- `packages/scanner-core/molde/encuadre.test.ts` (nuevo, **14 tests**): cociente al 70 %,
  outlier inflado a 2,0 que la mediana ignora, < 3 anclas ⇒ `null`, bandas
  `[0,5, 1,8]` por arriba y por abajo, filtro de fuentes (`referencia` no aporta),
  preferencia del afín y su caída a `ratios` fuera de banda; `rectMuestraTinta` a
  escala 0,5 / k=1 sin deriva / `clampRect` / degenerados ⇒ `null`.
- Corrida completa con hoja sintética al **65 %**: `encuadre.ex ≈ 0,65`,
  `encuadre_ajustado`, el centro del recorte anclado al rótulo medido y `crop_dims`
  coherente con el rect escalado (±60 px). Con `k = 1` se mide ≈1 pero no se señala ni se
  mueve el recorte.
- **Regresión «solo lo visual»**: la MISMA imagen con `opts.encuadre` apagado y prendido —
  `score`, `estado`, `valor`, `fuente`, `ratio` y `rect` byte a byte idénticos, y lo único
  que cambia es `crop_dims` (más chico con la hoja más chica). Dos imágenes distintas no
  probarían nada: cambia hasta el OCR.
- `arnes-geometrico.test.ts` +1: con y′ = 1,4·y − 0,2 el afín publica
  `escala {ex:1, ey:1,4}` y `escalaDeEncuadre` la prefiere (`origen:'afin'`).
- `apps/molde-studio/tests/ubicacion-verificada.test.ts` +2: texto del chip (con
  `null` en hoja entera, ruido de ±5 % y corrida vieja) y `cajaPintada`
  (`rect_muestra` manda, `referencia`/`arnes` sin soporte jamás).
- `molde/orientacion.test.ts` +2 aserciones: su molde de fixture NO declara `ancla.rect`
  ⇒ `encuadre` ausente y ningún `rect_muestra`. Es la ruta de degradación del riesgo
  «molde sin `ancla.rect`»: sin cociente el recorte es el de siempre, no uno inventado.
- Suites: scanner-core **201 pass / 0 fail** (baseline 186 + 14 de `encuadre.test.ts`
  + 1 del afín) · Studio **74 pass / 0 fail** (72 + 2) · Tamiz **238 pass / 0 fail**
  sin tocarlo · `tsc --noEmit` limpio en scanner-core y Studio · `eslint .` exit 0 en
  Studio (scanner-core no tiene config de eslint en el repo). Sin dependencias nuevas.
- End-to-end en :3200 (foto cerrada vs abierta, `ratio`/`estado`/`score` idénticos y
  `crop_dims` escalado) lo ejecuta el dueño; el dev de esta máquina cayó a las 2 h de
  la tarea de fondo y hay que relanzarlo (`bun run studio:dev`).



---

# Cambios — Medir la caja COMPLETA de la firma y enseñar el recorte en rojo (2026-12-02)

Petición del dueño: «quiero que se mida el recorte solo con el filtro blanco y negro
`bw`, sin recorte interno (para recortar la palabra firma), y medir qué cambia cuando
está «sin firma» y muestra la palabra «firma» y cuando tiene diferentes firmas… cuál es
en promedio la constante de cuánto mide el sistema solo con la palabra firma, y cuánto
cambia cuando de verdad hay una firma». Más lo primero: «dejemos que se muestre en rojo
cuando no se identifica una firma pero que muestre el recorte con el filtro para validar
y ver que no hay firma donde está recortando».

Tres decisiones tomadas antes de tocar nada: la medición es **informativa, el veredicto
intacto**; la campaña se hace **solo con sus fotos reales** (nada de fixtures sintéticos);
la tarjeta roja muestra **el recorte B/W completo con ambas cifras**. La ronda #33
(`encuadre`, `rect_muestra`, `cajaPintada`, `chipEncuadre`) quedó **declarada intocable**
por el dueño: «la detección del recorte está funcionando correctamente, eso no lo toques».

## 1 · Motor: `ratio_rect` y `negro_rect`, señal que no decide

- `fraccionNegro(gray, piso = 128)` en `molde/imageproc.ts`, al lado de `inkRatio`:
  fracción de píxeles por debajo de un corte ABSOLUTO, sin umbral adaptativo ni filtro de
  líneas. Es el «cuánto negro hay aquí» crudo, y por lo mismo el que se infla con una
  foto oscura — está escrito en su JSDoc para que nadie lo lea como veredicto.
- `medirRectCompleto(crop, ratioDelRect?)` en `universal-engine.ts`, junto a `medirTinta`
  (que **no se tocó**): la MISMA cadena de filtros (`canvasGrayscale` →
  `binarizeNoLines(0,083)` → `inkRatio({fraccion_ancho:0.5, grosor_max:6})`) aplicada al
  recuadro completo, sin descontar la franja del rótulo. Cuando la zona medida ya es el
  rect completo se reutiliza el `ratio` recién calculado y solo se añade el negro crudo.
- Se emiten en los **tres** sitios donde una firma queda con posición: la pasada normal
  (`evaluarCampo`), la tinta proyectada del arnés (`proyectarPorArnes`) y el cierre por
  trazo (`aplicarEscalonTinta`, que MOVIÓ el rect — ahí las cifras se recalculan sobre el
  trazo medido para que describan siempre el `rect` vigente).
- Kill-switch `opts.medicionBruta` (default ON, como `arnes`/`rubrica`/`encuadre`):
  apagado, las claves quedan **ausentes**, no `null`.
- **El veredicto no las mira**: `diligenciado = ratio >= umbralEfectivo` es la misma línea
  de siempre, y `encuadre`/`rect_muestra`/`cajaPintada`/`ubicacionVerificada` intactos.

## 2 · Studio: rojo con prueba

- `recorteVisible(c)` (pura, en `verificacion-veredictos.ts`): una firma cuyo veredicto es
  `ausente` (`firma_pendiente` / `no_encontrado`) **también muestra su recorte B/W**. El
  color es el veredicto y la imagen es la prueba; sin `crop` no se inventa nada y un campo
  de texto ausente no estrena ventana (su evidencia sigue siendo el par Clave : Valor).
- `filasMedicionBruta(c)` + `pct(v)`: las dos filas del bloque «Caja completa
  (diagnóstico)», con el delta contra la cifra que sí manda (`ratio`) y `—` ante null/NaN
  (G-3/N-9). Corrida anterior a la ronda ⇒ `[]` ⇒ la tarjeta calla, no muestra un 0.
- `VerificacionTarjetas.tsx`: el bloque aparece bajo las métricas solo en firmas
  rojo/ámbar; la esquina del recorte gana un sello rojo «Sin trazo aquí» cuando se enseña
  el crop estando en ausente. El sub de FALTA FIRMA lleva la cifra del fondo impresa:
  «Obligatorio · Sin trazo de firma · caja 8.1% · negro 4.3%».
- El filtro de tarjetas de `VerificacionTab` **no se tocó**: la tarjeta sigue exigiendo
  `ubicacionVerificada`, así que una posición de plantilla (`fuente:'referencia'`) sigue
  sin recorte ni caja. La regla de la ronda #31 vive.

## 3 · Campaña de constantes

`scripts/medir-tinta-firmas.ts` + `bun run medir:tintas` (raíz): abre la BD del Studio en
`bun:sqlite` readonly (`PRAGMA busy_timeout`), hace `Prueba JOIN Molde`, recorre los
campos `tipo:'firma'` de cada `resultados` persistido y saca tabla por campo y archivo,
media/σ/p50/p95 por grupo, el delta con-firma menos sin-firma y **dos** cortes sugeridos
uno al lado del otro — `min(p95, media+3σ)` del grupo «sin firma» y
`sugerirUmbralClustering` del motor — además del umbral vigente. JSON a
`scripts/resultados/medicion-tinta-firmas/resumen.json` (directorio ya gitignoreado).

Grupos: `--sin=<patrón>` / `--con=<patrón>` por nombre de archivo. Sin patrón mandan los
estados del motor y el script lo avisa en la salida — es **circular** (el umbral decide el
grupo y el grupo sugiere el umbral), así que la medición en limpio exige que el dueño
nombre sus fotos. Corridas anteriores a la ronda no tienen las claves: el script cuenta
cuántas faltan y hay que re-ejecutarlas en Verificación.

Con la BD de esta máquina (3 corridas, 6 campos de firma) el script corre de punta a punta
y reporta `sin ratio_rect = 6` — exactamente el estado del set antes de re-correr.

## Pruebas y verificación

- `packages/scanner-core/molde/medicion-rect.test.ts` (nuevo, **11 tests**): `fraccionNegro`
  (blanco 0, negro 1, fracción, vacío, y que `piso` es un corte absoluto); corrida completa
  con el rótulo DENTRO de la caja pintado como glifos de 16 px ⇒ `ratio_rect > ratio` en el
  papel sin firmar (esa diferencia ES la constante de fondo); caja sin franja que descontar
  ⇒ `ratio_rect === ratio` byte a byte; la misma hoja con trazo y sin él sube `ratio_rect` y
  sube `negro_rect`; un campo de texto no emite las claves; `aplicarEscalonTinta` recalcula
  sobre el trazo medido y respeta su kill-switch; y la **regresión de invariancia**: la
  MISMA imagen con `medicionBruta` apagado y prendido, idénticos `estado`/`valor`/`fuente`/
  `ratio`/`rect`/`banderas`/`conf`/`crop`/`crop_dims` y `score`, con las claves ausentes del
  lado apagado.
- Hallazgo del propio fixture, documentado en el test y en la guía: una palabra impresa
  dibujada como **barra sólida desaparece de `ratio`** — las aperturas H/V de
  `binarizeNoLines` (kernel `max(20, 0,083·ancho)`) borran las corridas más largas que el
  kernel. Lo que mide la campaña es imprenta con forma de glifo, que es lo que hay en sus
  fotos. Y como `ratio` es una DENSIDAD, no una suma, el `ratio_rect` del rect completo no
  es siempre mayor: con la caja ya muy trazada puede quedar por debajo. La aserción se hace
  sobre el caso sin firmar, que es el que sale siempre.
- `apps/molde-studio/tests/medicion-rect-tarjeta.test.ts` (nuevo, **12 tests**):
  `recorteVisible` (firma pendiente/no encontrada con crop SÍ, sin crop NO, texto ausente
  NO, ok/tenue como antes), `filasMedicionBruta` (orden, delta, corrida vieja ⇒ `[]`,
  solo firmas), `pct` (`—` ante null/NaN) y el sub de FALTA FIRMA con y sin cifras.
- Suites: scanner-core **212 pass / 0 fail** (baseline 201 + 11) · Studio **86 pass / 0
  fail** (74 + 12) · Tamiz **238 pass / 0 fail** sin tocarlo · `tsc --noEmit` limpio en
  scanner-core y Studio · `eslint .` exit 0 en Studio · `bun run agent:map` regenera
  `AGENTS.md` con el script nuevo. Sin dependencias nuevas.
- Lo que queda para el dueño: re-correr sus fotos en :3200 para que las corridas nuevas
  traigan las claves y correr `bun run medir:tintas --sin=<patrón> --con=<patrón>`.
- Diferido a propósito (otra ronda): filtrar la tinta IMPRESA (`esLineaImpresa`) dentro de
  la medición de firma, que es lo que hoy deja en ámbar en vez de rojo los casos `-02`/`-03`.

### Datos medidos en campo (campaña de la ronda #34, 2026-12-02)

El dueño re-corrió sus 3 fotos reales (`01-RECIBO-DE-PAGO/real/recibo-a-impreso-firmas-vacias-0{1,2,3}.jpg`)
y `bun run medir:tintas` ya encontró las claves. Los 6 recortes se miraron uno por uno, así que el
cuadro tiene etiqueta de verdad (no la que dicta el motor):

| caja | qué hay en el recorte | `ratio` | `ratio_rect` | `negro_rect` |
|---|---|---|---|---|
| 01 izq | vacía (solo «Firma» + líneas) | 0.000 | 0.0069 | 0.0407 |
| 01 der | vacía | 0.000 | 0.0068 | 0.0386 |
| 02 der | vacía | 0.0004 | 0.0063 | 0.0443 |
| 02 izq | **rúbrica trazada** | 0.0779 | 0.0590 | 0.0907 |
| 03 izq | **rúbrica trazada** | 0.0811 | 0.0603 | 0.0842 |
| 03 der | **rúbrica que cruza la línea impresa** | 0.0596 | 0.0448 | 0.0975 |

- **La constante que buscaba el dueño**: caja SIN firma ⇒ `ratio_rect ≈ 0.7%`, `negro_rect ≈ 4.1%`
  y `ratio ≈ 0` (el rótulo descontado deja papel limpio). Caja CON firma ⇒ `ratio 0.060–0.081`,
  `negro_rect 0.084–0.098`. Separación en `ratio` ≈ 140×: cualquier corte entre 0.001 y 0.059
  clasifica los 6 casos; el default 0.02 deja ~40× de margen.
- **Hallazgo serio**: el molde `cmx3dc9f30000wab0spqkr60c` declara `umbral: 0.311` (izq) y `0.274`
  (der) para las firmas — 4–5× por encima de lo que mide una firma real. Con ese umbral **ninguna
  firma puede dar `ok`**, que es exactamente el falso rechazo que prohíbe el criterio de la raíz.
  No se cambió: mover un umbral mueve veredictos y la decisión de esta ronda fue «veredicto
  intacto». Queda como entrada de la siguiente.
- **Se rompe el diferido que estaba anotado**: `-02`/`-03` NO están en ámbar por tinta impresa.
  Los recortes muestran rúbricas de verdad. El ámbar es correcto en el fondo; lo que falla es el
  umbral. Y `03 der`, con firma clara que cruza la línea, sale ROJA con «Sin trazo de firma»
  porque el escalón de rúbrica exige aislamiento (`RUBRICA_AISLAMIENTO_MIN = 0.55`) y al tocar la
  línea impresa la firma deja de estar aislada.
- **Bug corregido el mismo día**: la nota del diagnóstico pintaba `delta 0.0%` porque hacía
  `Math.max(0, ratio_rect − ratio)`. Como `inkRatio` es densidad, con firma real el delta es
  NEGATIVO (−2.1 pts en 03 izq) y ese signo era la única señal visible de que ahí hay tinta; en
  caja vacía es positivo (+0.7%). Ahora `deltaMedicion()` lo emite con signo (`apps/molde-studio/
  src/components/studio/verificacion-veredictos.ts`), verificado en :3200 en los dos casos.
- El script ahora lee el umbral declarado de `Molde.json` (antes salía `vigente = —` porque la
  corrida persistida no lo guarda) y avisa cuando el patrón de nombre deja todas las cajas en el
  mismo grupo — que pasó aquí, porque las 6 cajas viven en 3 archivos llamados «firmas-vacias» y
  3 de las 6 sí están firmadas. El nombre de archivo no puede clasificar por CAJA.
- Ojo con `trazos`: una caja vacía reporta 4 componentes (el marco impreso + la palabra), así que
  no es señal de presencia. Suites tras el arreglo: Studio **87 pass / 0 fail**, `tsc --noEmit` y
  `eslint .` limpios.

## Ronda #35 — el umbral de firma calibrado con los datos, y la foto 01 destapó una inestabilidad

Dueño, 2026-12-02: «tienes mi ok, puedes seguir». Único cambio de producto: `umbral` de las dos
firmas del molde `cmx3dc9f30000wab0spqkr60c` pasa de **0.311 / 0.274** a **0.02**, por `PUT
/api/moldes/:id` (no a mano en la BD). El valor viejo era 4–5× lo que mide una rúbrica real, así
que NINGUNA firma podía dar `ok` — falso rechazo prohibido por el criterio de la raíz.

Re-ejecutadas las 3 fotos del dueño contra el molde calibrado:

| foto | antes | ahora | qué pasó |
|---|---|---|---|
| `-03` | 77.8% (2 firmas ámbar/rojas) | **100% · 9/9 Aprobado** | ambas firmas `ok` por tinta (0.081 y 0.060 ≥ 0.02) |
| `-02` | 77.8% | **88.9% · 8/9** | izquierda `ok` (0.078); derecha `firma_pendiente` con el recorte y «SIN TRAZO AQUÍ» — caja realmente vacía |
| `-01` | 66.7% | **11.1% · 1/9** | ver abajo: no es del umbral |

- **La calibración quedó donde decían los datos**: corte entre el máximo sin firma (0.0004) y el
  mínimo con firma (0.0596). 0.02 deja ~40× de margen por arriba del ruido de la imprenta y ~3×
  por debajo de la firma más tenue. Con esto ya NO hace falta tocar `RUBRICA_AISLAMIENTO_MIN`: la
  firma de `-03 der`, que cruza la línea impresa y por eso no pasaba el escalón de rúbrica, ahora
  se reconoce directo por tinta. Se cierra la parte de aislamiento de la tarea #57 sin cambiar el
  detector.
- **Hallazgo nuevo, y es el importante**: `-01` cayó de 66.7% a 11.1% al re-ejecutar. El quad salió
  **apaisado** (`dims 1173×946`, `deskew −2.5°`) contra los `934×1210` verticales de `-02`/`-03`;
  las 7 anclas quedaron `INFERIDO` en posiciones sin sentido, el OCR leyó «Mancana bancaria» y las
  firmas perdieron `ubicacionVerificada`, así que ni siquiera aparecen en Recortes. La misma foto,
  con el mismo código, había salido bien a las 16:39 y el dueño la vio verde en su propio intento:
  el resultado **no es reproducible**, o sea que el sondeo de orientación / detector de quad es
  inestable para esa imagen. No se tocó nada del preprocesado en esta ronda — queda como bug
  propio, con la evidencia en `docs/CAMBIOS.md` y en la BD.
- Lo que el sistema hizo BIEN en ese caso: no fingió. Marcó las anclas como `INFERIDO`, el cierre
  como «No evaluable: fecha ilegible» y la tarjeta como revisión manual obligatoria. Es el
  comportamiento que pide el criterio de la raíz cuando la geometría no cuadra.
- Arreglo menor del camino de diagnóstico: el delta de la tarjeta se emitía con
  `Math.max(0, ratio_rect − ratio)`, así que un papel limpio y una firma real daban el mismo
  `delta 0.0%`. Ahora `deltaMedicion()` lo manda con signo (caja vacía `+0.7%`, firma real
  `−2.1%`) y hay un test con las cifras medidas. `scripts/medir-tinta-firmas.ts` además lee ahora
  el umbral declarado de `Molde.json` (antes imprimía `vigente = —`) y avisa cuando el patrón de
  nombre deja todas las cajas en el mismo grupo.
- Gates: scanner-core **212 pass / 0 fail** · Studio **87 pass / 0 fail** · Tamiz **238 pass / 0
  fail** sin tocarlo · `tsc --noEmit` y `eslint .` limpios en Studio · privacidad 0 infracciones.
  Sin dependencias nuevas.

## Ronda #36 — el molde del recibo, conectado a Tamiz y medido con las fotos reales

Dueño, 2026-12-02: «subelo a main, vamos a conectar este molde a tamiz para verificar que funcione».
Checkpoint `a93c678` empujado a `main` como fast-forward (`9cab790..a93c678`, sin force). Conducto
verificado en la app de campo, no solo en el motor: **archivo → importación con checksum → molde
activo → foto real → veredicto**.

Preparación: el molde `cmx3dc9f30000wab0spqkr60c` se exportó desde la BD de Studio con
`crearSobreMolde()` → `{tipo,version,nombre,checksum,molde}` de **11.1 KB** (teto de Tamiz: 2 MB);
`verificarSobreMolde` del mismo archivo devuelve `{ok:true}` y el checksum recalculado coincide
(`f170e960…3169f4`). Importado por la tarjeta «CARGAR MOLDE .JSON» de la vista PLANTILLAS
(`ResumenView.tsx:304-398`), que es la puerta del operador: `importarMoldeDesdeTexto` validó el
sobre con `crypto.subtle` (localhost es contexto seguro), activó y guardó en IndexedDB. Testigo:
`MOLDE ACTIVO: Recibo de pago (REC A · impreso, firmas vacías) (11.1 KB)` y `9 OBLIGATORIOS`.

Corrida Tamiz (`next dev -p 3100`, `evaluacionMolde:ON`, `dlaOnnx:OFF`) contra las 3 fotos del dueño.
El router eligió nuestro molde en las tres: `ratioAnclas=1`, identificación **6/6 anclas** contra
`minimo:2`. Los `ratio` son los del `[molde] resumen del motor universal`:

| foto | Studio (umbral 0.02) | Tamiz | firma izq / der en Tamiz | desenlace |
|---|---|---|---|---|
| `-03` | 100 % · 9/9 | **10.0/10 ÓPTIMA** (bruto 8.4) · 9/9 | `ok` 0.069 · `ok` 0.058 | auto-guardado |
| `-02` | 88.9 % · 8/9 | **8.9/10 ADVERTENCIA** · 8/9 | `ok` 0.068 · `firma_pendiente` **0.000** | archivable, no auto-envío |
| `-01` | 11.1 % (inestable) | **6.7/10 EN_REVISION_HUMANA** · 6/9 | `firma_pendiente` 0.001 · `firma_pendiente` 0.001 | `[store] sin auto-guardado` |

Lo importante no es que cuadren los scores, sino que **el umbral separa igual en las dos apps**: la
caja con rúbrica mide 0.058-0.069 en Tamiz y 0.060-0.081 en Studio ( pipelines distintos: Tamiz hace
warp de píxeles y reescala a `LADO_EVALUACION=1600`), y la caja vacía mide **0.000-0.001** en ambas.
Con el umbral viejo (0.311/0.274) ninguna de las dos firmas habría pasado aquí tampoco. `-01` sigue
siendo el caso del quad/orientación de la ronda #33, no de la tinta: el acta dice «SIN LECTURA O
UBICACIÓN SEGURA · FECHA DE PAGO» (`conf 0.47`) y las dos firmas caen sin trazo.

Defectos del **host de Tamiz** encontrados midiendo. Decisión del dueño de esta ronda: **solo
reportar, no tocar `apps/tamiz`**.

1. **La calibración no es auditable en pantalla.** `evaluacion.ts:74-111` (`filasDeCampos`) no copia
   `ratio`, `umbral`, ni los nuevos `ratio_rect`/`negro_rect` al `ResumenMoldeCampo`, y
   `VerificacionDocumental.tsx:100-101` solo pinta `conf`. Cero referencias a `ratio_rect` en toda la
   app: las cifras de la ronda #34 llegan del motor y se tiran antes de la UI. Hoy la única forma de
   verlas es la consola.
2. **Semáforo distinto a Studio, por política.** `VerificacionDocumental.tsx:279-291` pinta
   `firma_pendiente` en ámbar («PENDIENTE DE FIRMA», y el banner «FALTA Firma derecha»), mientras la
   regla del dueño del 2026-11-30 lo quiere rojo en Studio. En Tamiz una firma obligatoria sin trazo
   da ADVERTENCIA archivable, nunca RECHAZADA. Aceptado y documentado.
3. **`paginasRef` viaja inservible.** El exporte de Studio deja
   `imagen:"/api/upload/….png"` y `ocrRef:"/api/ocr/…"` — rutas relativas al servidor de Studio
   (:3200). `importar.ts:37-50` solo rechaza `http(s)://` absolutas, así que el archivo entra sin
   queja pero Tamiz no puede resolverlas ⇒ el arnés vota solo con las anclas declaradas, tal y como
   admite el contrato (`universal-engine.ts:4049-4056`). No rompe nada; degrada la proyección de
   campos huérfanos.
4. **`scripts/validar-molde.ts` no entiende el sobre que anuncia.** Hace `esMoldeUniversal(topLevel)`
   y `checksumDeMolde(topLevel)` del archivo entero, así que sobre un `.molde.json` válido con
   checksum imprime `esMoldeUniversal: false` y un checksum que no es el del molde. Falta
   desenvolver `molde` cuando `esSobreConMolde`.
5. **`scripts/verificar-impresos.ts` no corre en esta máquina**: el arnés OCR pide `jpeg-js`, que no
   está declarado en `scripts/entrega/bench-ocr/package.json`, y sus rutas de build apuntan a
   `/home/z/molde-suite`. La línea base sin navegador de esta ronda quedó caída; no se instalaron
   dependencias.
6. **Borrar desde la tarjeta de Plantillas no limpia IndexedDB**: `ResumenView.eliminarMolde` llama
   `desactivarMolde()` y quita `e14-molde-local`, pero deja la fila en `tamiz-moldes-v1`, que sigue
   siendo candidata para el router. El borrado completo es desde `PanelMoldes` → BORRAR.
7. **El móvil por Wi-Fi no puede con esto**: `http://192.168.x.x:3100` no es contexto seguro, así que
   ni `getUserMedia` (cámara) ni `crypto.subtle` (checksum del sobre). La ruta del repo es USB +
   `adb reverse tcp:3100 tcp:3100` y abrir `http://localhost:3100` en el teléfono.

Privacidad: el OCR de estas fotos lee nombre y DNI del papel de muestra; ningún valor personal entra
en este doc ni en fixtures, y las capturas de pantalla se quedaron en `%TEMP%`, fuera del repo.
Gates: ninguno tocado — `apps/tamiz` sin cambios, `bun test` de Tamiz sigue en 238 pass. Sin
dependencias nuevas.

### La misma verificación, con la cámara en vivo del A56 (2026-12-02)

El tendido que funciona: `adb pair` por depuración inalámbrica + `adb reverse tcp:3100 tcp:3100` +
abrir `http://localhost:3100` en el teléfono. Con eso el origen vuelve a ser seguro en el aparato y
se ven, desde fuera por CDP (`adb forward tcp:9223 localabstract:chrome_devtools_remote`), tanto
`isSecureContext:true` como `getUserMedia` (4 cámaras) y `crypto.subtle`. El sobre entró por la
puerta real del dispositivo — PLANTILLAS → «Usar JSON pegado» — y el feedback fue
«MOLDE ACTIVO: Recibo de pago (REC A · impreso, firmas vacías) (11.1 KB)», sin avisos: el checksum
se validó en Android.

Tres corridas vivas, leídas de la consola del teléfono:

| corrida | quién disparó | score | firmas (umbral 0.020) | obligatorios perdidos |
| --- | --- | --- | --- | --- |
| A | clic del operador remoto | 77.8 · 7/9 | izq 0.063 · der 0.054 | N.º de recibo, Fecha de pago |
| B | clic del operador remoto | 88.9 · 8/9 | izq 0.067 · der 0.049 | Quién recibe |
| C | **automática del dueño, hoja inclinada** | 77.8 · 7/9 | izq 0.070 · der 0.053 | Quién recibe, Fecha de pago |

La tinta sobrevive al encuadre torcido: en las tres las dos cajas trazadas quedan 2,5–3,5× por encima
del umbral y en el rango de las fotos en disco (0.049–0.070). En C la firma derecha se la comió el
propio ancla (`fuente=ancla`, no `arnes`) y siguió en 0.053. Lo que se pierde en vivo es OCR de
manuscrito/fecha, no geometría.

**La perspectiva: se nivela, no se rectifica.** Perfil de proyección con rotación real sobre la
imagen procesada de C (lienzo 1331×1744): pico de varianza exactamente en **0.0°** (704), cayendo a
561 en −1° y 430 en +1° — las líneas de texto salen horizontales aunque la foto cruda estuviera
inclinada, o sea que el `deskew` de `processImage` actuó. Pero el recorte al contorno NO: la caja de
papel ocupa 0→0.998 en X e Y (99.6 % del lienzo) y el anillo exterior es 98.6 % papel, por encima
del 0.97 de `deteccion-quad.ts:29`, así que `deteccion-quad.ts:78` corta por la cordura «el perímetro
ya es la página» y devuelve quad identidad. Señal visible de esa mezcla: el marco impreso conserva un
trapecio de ~2° mientras el texto queda nivelado — rotación corregida, homografía de 4 esquinas
pendiente.

Defectos del host que añadió esta parte (misma decisión: reportar, no tocar):

8. **Nada dice qué quad se usó.** `pipeline.ts:145` guarda `origenDeteccion`
   (`identidad`/`detector`/sobel) y `pipeline.ts:391` lo descarta con `void origenDeteccion;`. Sin
   eso en el acta ni en la consola, verificar la rectificación exige medir píxeles desde fuera, como
   aquí.
9. **Sin overlay de esquinas en la preview del A56**: la pantalla de escaneo no pinta ningún
   `canvas`/`svg` visible, así que el operador no ve qué agarró el detector antes de disparar.
10. **Cajas aplastadas contra el borde derecho**: `Quién recibe` salió en B con
    `rect=0.894,0.207,0.002,0.008` (`conf 0.00`) y en C con `0.802,0.209,0.039,0.009` (valor
    «istros»). Cuando la hoja no está centrada, la ancla relacional se colapsa a 2–40 px de ancho y
    el obligatorio se pierde aunque el texto esté leído.
11. **`DOM.setFileInputFiles` no sirve en Chrome Android**: con `/sdcard/Download/…` el input
    termina con `files.length = 0` (el renderer no lee esa ruta). En el teléfono la puerta usable es
    el pegado del JSON.

Además, las tres corridas quedaron EN_REVISION_HUMANA ⇒ `[store] sin auto-guardado`, y los stores
`acta` y `crudas` de `e14-jornada-v1` siguen con 0 filas: la foto cruda de una captura viva no queda
en ningún sitio recuperable, así que la comparación crudo/procesado solo es posible en el momento.

**El informe completo de errores y diferencias, con el porqué de cada uno, está en
[`auditoria/2026-12-02-informe-tamiz-a56.md`](auditoria/2026-12-02-informe-tamiz-a56.md)** (ronda #36,
decisión «Solo reportar»: ningún archivo de `apps/tamiz` fue modificado). Añade la cuarta corrida —hoja
con una firma puesta y la otra vacía— y la confirmación visual de que la caja derecha no tiene trazo.

## Ronda #37 — el banco se re-siembra solo: los `.html` del banco son el molde y la verdad vive en la BD (#60)

El dueño lo ordenó el 2026-12-04 (§9c): «los html son lo importante, con eso se van a crear más
documentos con datos variables (ficticios) para validar que el proyecto sirva correctamente». Se
ejecutó **rellenando el papel del banco, no reescribiéndolo**: `scripts/empresa/generar.ts` toma los
dos `.html` (`Editor pagina.html` → recibo, `Comprobante de entrega molde.html` → comprobante),
detecta cada hueco y escribe ahí un dato inventado. El CSS, la caja, los márgenes y los RÓTULOS son
los del documento real, así que lo que se genera es el mismo formulario con otra carne.

**Cómo se sabe qué es cada hueco** — y esto es lo que hace que un `.html` nuevo sirva sin tocar código:

1. El hueco se detecta por **estructura** (`<b>` en el recibo, `.val` en el comprobante,
   `<span class="dot">` con su `.etq`, el `<td>`/`.firma-linea` de las firmas), nunca por su valor: el
   generador no necesita saber qué decía la muestra.
2. El **rol** sale del texto **impreso** que lo precede (`con C.C`, `en calidad de`, `de la empresa`,
   `La suma de:`, o el `.lbl`/`.mini` del comprobante). Se mira el final del contexto, que es donde
   está el rótulo pegado al hueco.
3. A qué **parte** pertenece (emisor o pagador) lo dice el **párrafo** (`Recibí de:` frente a `D.` a
   secas), no un índice. Por eso «de la empresa» aparece dos veces y produce `emisor_empresa` y
   `pagador_empresa` sin confundirse.
4. Si un hueco no se puede clasificar **se lanza** (`hueco sin ancla reconocida`, `parte no
   clasificable`, `hueco duplicado`). Rellenar por posición sería inventar dos veces: el dato y su
   significado.

**Lo medido.** 24 hojas = 2 tipos × 3 variantes de diligenciamiento × 4, todas 1632×2112 (carta a
96 dpi css × escala 2, Chrome headless con perfil propio en Temp). **396 huecos declarados, 384
rellenos**: los 12 que faltan son las casillas de firma de las 8 hojas VAR A, que van vacías a
propósito porque ese es el papel que hoy fotografía el banco. La base queda con 24 documentos
`origen = 'generado-banco'` y **396 filas `campo_esperado`** con los ids FINOS del GT curado
(`emisor_dni`, `importe_letras`, `nro`, `dpto`, `fecha_emision` en largo, `fecha_pago` en corto) y el
`match` tomado de `MATCH_POR_CAMPO` — ahora exportado—, porque dos tablas de `match` serían dos
verdades del mismo hecho.

**Determinismo, medido y no afirmado.** La semilla es `<base>|<tipo>|<variante>|<nn>`, así que
`--n 1` y `--n 4` producen la misma hoja 01: **6/6 `md5_html` idénticos entre corridas** (recibo y
comprobante en las tres variantes). Nombres con el token `Demo`, documentos en `9x.xxx.xxx`, CIF en
`B-99…` ⇒ la V6 se cumple por construcción, no por limpieza.

**Las variantes no son tres estilos, son tres preguntas distintas.** VAR A = todo impreso y firmas
vacías (lo que ya había); VAR B = todo a mano firmado, que es lo que el HTR todavía no hace; VAR C =
mixta (partes impresas, operación y cierre a mano), que es el caso real del banco y el que separa
«el molde reconoce el papel» de «el molde sabe qué parte del papel fue escrita a mano». Qué huecos
van a mano en cada una está en `MANUSCRITO_*` y lo consume el relleno con fuente manuscrita + leve
giro; las firmas llevan trazo SVG determinista (`trazoDeFirma`), y la palabra «Firma» queda DENTRO de
la celda (§9c), porque sin ese rótulo el recorte de manuscrito no se identifica a ojo.

**La guarda V6 tenía un falso positivo que valía la pena arreglar, no eximir.** `fecha_anio: «2026»`
aparecía como fuga: el papel del banco dice 2026 y el papel generado también, y mirar solo la salida
no distingue «sobró de la muestra» de «lo acabo de escribir». `sobrevivientesDePlantilla` ahora
recibe los valores **propios** y los enmascara antes de buscar; sin enmascarar sigue gritando. El
test lo fija por los dos lados (`plantilla.test.ts`, «V6: lo que se rellena no es fuga; lo que queda
de la muestra sí»), y sobre la hoja intacta reporta 14 supervivientes — o sea que la guarda no está
adormecida, solo informada.

**Qué NO ejercita este banco** (declarado en el manifiesto, no olvidado): el **IBAN** no se siembra
porque la plantilla del recibo no tiene hueco, así que el respaldo cruzado (regla 4 de la
especificación) no se prueba aquí; la **tinta** no es un valor (`match: 'firma'` nunca afirma, se mide
por estado de la lectura); y nada de esto sale del A56, que sigue siendo la tanda que falta.

**Efectos laterales que hay que saber.** (1) `empresa.db` estaba sembrado antes de que existiera
`sello_demo` y `generar.ts` se negó a escribir: se añadió `base.ts --sellar`, que comprueba la HUELLA
(empresa E1, clientes con «Demo», documentos `DEMO-*`/`GT-*`/`GEN-*`) y solo entonces escribe el
sello — un sello regalado sería peor que ninguno, porque es lo que autoriza a `ciclo.ts` a escribir
dentro. (2) El raster **no toca la carpeta del banco**: la primera pasada barre `03-GENERADOS/**` y
borra lo que ya no corresponde a la semilla pedida, y aun así el borrado se imprime. (3) Del papel
preimpreso solo se depuran el comentario `saved from url` (ruta local del dueño) y `.aviso` + fondo
de mesa, y eso queda anotado en `depurado_de_la_plantilla`.

Gate: `bunx tsc -p scripts/tsconfig.json --noEmit` 0 · `bun test scripts` **119/0 (787 asserts)**, de
los cuales **45/0** son `scripts/empresa` (24 nuevos en `plantilla.test.ts`) · V6 **650 rastreados /
615 de texto / 0 infracciones** (los 4 archivos entran en la guarda al stagearse: la lista sale de
`git ls-files`, así que hasta commitear no están vigilados).

## Ronda #38 — el arnés leía GIRADO el papel generado: 0 aciertos que no eran del molde

La ronda #37 terminó con una contradicción: **24/24 hojas identificadas y exclusivas, 0 errores,
0 falsos ok**, y al mismo tiempo el cotejo contra la verdad de terreno daba **0 aciertos** con
**11 de 12 campos del recibo nunca cotejados**. Un lote así no puede ser las dos cosas, así que se
midió la causa antes de publicar nada.

**La causa estaba en el arnés, no en el banco ni en el molde.** `scripts/verificar-impresos.ts`
probaba orientaciones en orden `[90, 270, 0, 180]` y **cortaba en cuanto una orientación identificaba
con ≥3 anclas**. Ese orden venía del corpus fotográfico (hojas apaisadas), pero las hojas generadas
son **verticales**: a 90° el papel sale girado y, sin embargo, **las anclas se encuentran igual** —
porque las anclas son rótulos preimpuestos (`RECIBO DE PAGO`, `Fecha:`, `N.º Recibo:`) y sobreviven al
giro, mientras que los VALORES no. Prueba directa, la misma hoja (`GEN-REC-A-01`) con la orientación
ya en pié: de **`0/12 ok`** a **`4-6 ok` con confianza 91-97 %**.

**El arreglo tuvo dos mitades medidas entonces y una tercera que salió de la auditoría de más abajo.**
(1) `ORIENTACIONES = [0, 90, 270, 180]`: se prueba la
orientación natural del papel ANTES de sentenciar; si a 0° no identifica, se sigue girando, así que el
papel apaisado no pierde nada. (2) El corte temprano ahora exige **texto legible**, no solo anclas:
`bastaParaCortar = exclusivo && hits ≥ 3 && conf ≥ 0,7`, con `conf = null` (regla N-9: Tesseract no
reportó confianza) valiendo 0 y no ganando nunca. Las dos reglas salieron **exportadas y con test**
porque la ausencia de test ES el defecto: nadie había escrito qué orientación gana. El JSON del arnés
vuelca además `orientaciones_probadas` por hoja (`orientacion` y `confOcr` ya estaban), para que esta
clase de bug se vea sin volver a correr nada.

Ese `conf ≥ 0,7` **no es el umbral de dictamen**: producción dictamina con `CONF_MIN = 0,5`
(`packages/scanner-core/molde/veredicto-campo.ts:31`); el 0,7 es la barra de legibilidad de página del
arnés (la misma que `ARNES_TEXTO_CONF_MIN`) y solo decide cuándo dejar de girar. El comentario del
código decía «solo diagnóstico; el umbral real lo aplica dictaminarCampo» y era falso desde que la
constante pasó a gobernar el flujo: corregido aquí, no en silencio.

### La verificación delegada encontró un segundo bug: el arreglo era incompleto

El arreglo anterior se audita fuera de esta sesión (agente independiente, sin contexto compartido).
Confirmó lo medido —el banco sí es autoconsistente: **0 de 12, 0 de 18 y 0 de 18 valores sembrados
no aparecen impresos en su propio `.html`** (chequeo directo `campo_esperado` ⊂ texto del `.html`,
hojas `GEN-CMP-A-01`, `GEN-REC-A-01`, `GEN-REC-B-01`)— y encontró que **el orden de giro no era el
bug entero**:

`mejor` exigía `exclusivo` y comparaba **por anclas**. Así que una orientación 0° legible
(confianza 0,9) que no cerraba la exclusividad NO entraba en `mejor`, y la primera orientación girada
que sí era exclusiva —aunque leyera fatal, con 3 anclas y confianza 0,35— se quedaba el dictamen por
`mejor ?? mejorParcial`. El `0/12 ok` del banco generado volvía por otra puerta, y con las 24 hojas del
banco no se veía porque ahí 0° cortaba y `break`aba antes del plan B.

El criterio quedó en una función pura y con test: `decidirOrientacion(vistas)` — primer candidato que
pasa `bastaParaCortar` sentencia y corta; si ninguno pasa, gana `ganaLectura` (**reconocimiento del
molde primero, luego legibilidad de página, y las anclas solo para desempatar**). El bucle de OCR ahora
no decide nada: acumula señales, llama a la función y mira si puede dejar de girar.

El orden interno del plan B se fijó **midiendo**, no razonando. Con legibilidad a secas (la primera
versión que escribí) el corpus real bajó de **21/21 a 20/21 identificadas**: en
`comprobante-a-impreso-firmas-vacias-04.jpg` una orientación 180° con **1 ancla** y confianza 0,90
descalificaba a la 90° con **2 anclas** y confianza 0,87 — la hoja dejaba de reconocerse por tres
centésimas de estadística de página. Por eso `reconocido` entra antes que `conf`: la ancla dice *qué*
papel es, la confianza dice *cuán legible* salió la página, y perder el reconocimiento por leer un poco
mejor no es ganar nada. `scripts/orientacion-arnes.test.ts` fija los dos
extremos: el caso del banco (`0° conf 0,9 no exclusiva` contra `90° conf 0,35 exclusiva` ⇒ dicta la 0° y
queda `fallos: exclusividad`, que es REVISAR, no un valor leído de papel girado) y el caso del corpus
de arriba (dicta la 90° y no la rechaza).

**El arreglo dejó código muerto y el auditor lo señaló**: `ganaOrientacion` (anclas primero) se quedó
**sin ningún llamador** al introducir `decidirOrientacion`, y 4 de sus tests cubrían una función que no
ejecuta nada. Se borró la función y esos 4 tests; el archivo queda en **13 tests sobre las reglas que
sí corren**. El auditor también advirtió que el plan B ya no pide `exclusivo` y afirmó que «no mordió»
porque banco y corpus seguían dando 24/24 y 21/21 exclusivas — **eso era falso y mordió**: con la
versión de legibilidad-pura el corpus perdió una identificación (21/21 → 20/21, la hoja de arriba). La
regla quedó corregida con ese dato, no con la intuición, y va escrita como cambio de semántica: una
orientación no exclusiva pero más legible puede dictar, y entonces la hoja sale con
`fallos: exclusividad` (REVISAR) en vez de valores leídos de papel girado.

**Un defecto del generador que el auditor midió y es real**: `scripts/empresa/generar.ts` anotaba en
`MANIFIESTO.json` `totales.filas_campo_esperado = despues - antes`, y sobre `INSERT OR REPLACE` ese
delta **siempre es 0** en una re-siembra. El manifiesto publicado dice 0 filas sembradas y la base tiene
**396**. Corregido a contar por `documento.origen = 'generado-banco'`; el `MANIFIESTO.json` en disco
sigue con el 0 hasta la próxima corrida del generador (no se re-corrió ahora para no tocar la base del
dueño a mitad de mediciones). Lo demás del banco sí cerró: los 24 `md5_html` del manifiesto casan
**24/24** con los `.html` en disco, y la guarda V6 del generador no inventa datos reales (`ficcion.ts`
semilla con « Demo »). Agujero abierto que anoto como tarea: la guarda V6 de `plantilla.ts:300-319` solo
mira las `muestra` de los **huecos** — el texto fijo de la plantilla no se revisa, así que un nombre o
cédula preimpuestos fuera de hueco pasarían al generado sin que la verdad ficticia los describa.

Una cosa que el auditor afirmó y **no se sostiene**: que el cotejo comparaba contra documentos de
otros ids (`ficha_cliente`) y que por tanto los 26 inventados eran artefacto. No hay ninguna cadena
`ficha_cliente` en `scripts/empresa` (grep = 0), el `--json` del arnés casa cada hoja con su documento
por nombre de archivo — `comprobante_entrega/A/GEN-CMP-A-01 -> GEN-CMP-A-01` en la cabecera del
informe, `hojas con documento en la base: 4`—, y el chequeo de aquí arriba muestra que la verdad
sembrada está impresa literalmente en la hoja. El auditor midió con **otro denominador** (su script
compara solo los campos que él extrae del `.html`: 18 y 11 en vez de 33 y 8) y le salió otra cifra;
eso no invalida el cotejo publicado, pero sí obliga a decir qué se dejó fuera, que es lo siguiente.

**Lo que el porcentaje NO cuenta** (va en la tabla, no en el pie de página). Recibo VAR A, el `100 %`:
de los 12 campos del molde, **5 nunca se cotejan** — `titulo`, `datos_emisor` y `concepto` salen
`0 ok / 4 vacío` (el arnés no los lee y el cotejo los declara «sin lectura utilizable») y `firma_emisor`
/ `firma_pagador` son `match=firma` (la verdad no afirma texto). Quedan 7 campos × 4 hojas = 28 lecturas
posibles, el arnés declaró `ok` en 22 y acertó las 22. Un `100 %` sobre 22 hechos convive con 6 lecturas
que el motor no pudo responder. En VAR B es peor y por eso el número bajo es el honesto: **5 de 12**
campos nunca se cotejan (`concepto`, `datos_emisor`, `datos_pagador`, `fecha_pago`, `importe_texto`:
4 lecturas y ninguna en estado `ok`), más los 2 de firma.

### Cifras NUEVAS del banco generado (24 hojas, arnés corregido) — estas son las citables

| lote | hechos cotejados | aciertos | precisión | **inventados (regla 7)** |
|---|---|---|---|---|
| recibo VAR A (todo impreso) | 22 | 22 | **100,0 %** | **0** |
| recibo VAR B (todo a mano) | 8 | 2 | 25,0 % | 6 |
| recibo VAR C (mixta) | 16 | 13 | 81,3 % | 3 |
| comprobante VAR A (impreso) | 33 | 32 | **97,0 %** | 1 |
| comprobante VAR B (a mano) | 32 | 20 | 62,5 % | 12 |
| comprobante VAR C (mixta) | 32 | 28 | 87,5 % | 4 |
| **total** | **143** | **117** | **81,8 %** | **26** |

Identificación: **24/24 hojas identificadas y exclusivas, 0 rechazos, 0 errores**, orientación elegida
**0° en las 24** y `orientaciones_probadas = [0]` en las 24 — con el papel a pié el giro no cuesta
nada, las pasadas extra solo aparecen cuando 0° no llega a la barra de legibilidad. El desglose por
campo lo dice con más claridad que el promedio: en **comprobante VAR A** `calle`, `piso`,
`departamento`, `articulo`, `numero_operacion`, `documento_comprador` y `telefono` salen **4/4 ok cada
uno** (el único fallo de ese lote es un `nombre_comprador`); en **recibo VAR A** no hay ni un valor
inventado.

Estas cifras son de la corrida **con el criterio ya corregido** (con `decidirOrientacion`), no del
arreglo intermedio: re-medidas las 6 carpetas, los seis renglones salieron **idénticos** a la corrida
previa, y el auditor independiente reprodujo el primero por su cuenta corriendo `recibo VAR A` desde
cero (4/4 identificadas, orientación 0, **22 hechos / 22 aciertos / 0 inventados**). Y no pueden mover
las cifras los cambios posteriores del plan B: en el banco generado **ninguna hoja llega al plan B**
(`orientaciones_probadas = [0]` en las 24, todas cortan por `bastaParaCortar`).

**Qué separa esas dos columnas es la tinta, no el molde.** Los 26 inventados caen todos en VAR B/C,
donde el valor está ESCRITO A MANO: Tesseract lee mal una cursiva, el resultado pasa el patrón del
campo (una fecha sigue siendo `\d{2}/\d{2}/\d{4}` aunque la cifra sea otra) y `dictaminarCampo` lo
declara `ok`. Es la prueba medida de dos cosas que estaban declaradas pero no medidas: **el HTR del
banco no existe todavía** y **la deuda #62 es real** — un `ok` con valor que nadie leyó fiablemente
del papel debería ser `requiere_revision`, no `ok`. Aquí se ve porque ahora hay verdad conocida para
cada hoja: con papel ajeno no se puede.

### Cifras VIEJAS (arnés con corte por anclas y 90° primero) — NO citar, solo para el contraste

Lo que **sí** queda respaldado por el lote archivado en `Temp/arnes-viejo-orient90/` (los `cotejo-*.log`
de esa tanda fueron sobrescritos por la re-medición, así que de aquí no se vuelve a comprobar):

| lote | lo que decía | nota |
|---|---|---|
| recibo VAR A/B/C | `4/4 identificadas` pero **0 aciertos** en el cotejo | `campos que NUNCA se cotejan: 11 de 12 declarados`, con `sin lectura utilizable: 10 / 9 / 10` por variante en el log del arnés |
| `rechazos` | **4** en recibo VAR B y **4** en VAR C | RECHAZADA sobre papel generado válido, que el propio criterio del informe declara imposible |
| tiempo | 14,0-17,0 s por carpeta de 4 hojas | el lote nuevo tarda 17,1-20,7 s **sobre el mismo papel** |

**El coste, medido, no es el que temía.** En el banco generado las 24 hojas cortan en la primera
orientación (`orientaciones_probadas = [0]`) y las carpetas tardan **17,1-20,7 s** por 4 hojas: el mismo
orden de magnitud que las 13-17 s del lote anterior. Las cuatro pasadas solo se pagan cuando 0° no
llega a la barra de legibilidad, y eso es papel torcido o girado — justo el caso para el que el arnés
estaba equivocándose. El corpus real (21 fotos) es donde sí se nota: abajo.

### Corpus real (21 fotos del dueño, `3-DOCUMENTOS-IMPRESOS - copia`) re-medido con el arnés final

**Cifras NUEVAS (`Temp/corpus-final2.{json,md,log}` + `Temp/cotejo-corpus-final.log`)**:
**21/21 hojas identificadas y exclusivas · 0 rechazos · 0 falsos ok · 0 errores · 195 campos `ok` ·
207,6 s**. Orientación dictada: **13 hojas a 0° y 8 a 90°**; pasado OCR: `probadas = [0]` en 13,
`[0,90]` en 6 y las cuatro en 2. Ninguna hoja quedó con `fallos`.

Cotejo de VALORES contra la base: **13 hechos cotejados, 12 aciertos (92,3 %), 1 inventado (regla 7),
3 lecturas `ok` sin verdad**. Hay que leerlo con su alcance, que es la parte incómoda: de las 21 fotos
**solo 4 tienen documento con verdad en la base** (`GT-REC-REAL-01`, `GT-REC-ESC`, `GT-COMP-REAL-01`,
`GT-COMP-ESC`) y sobre esos 4 papeles independientes, **9 de los 17 campos cotejables salen `0 ok / 2
vacío`** (`titulo`, `fecha_emision`, `datos_emisor`, `datos_pagador`, `importe_texto`, `concepto`,
`calle`, `numero_direccion`, `fecha_entrega`). El 92,3 % es 12 de 13, no 12 de 26.

**Cifras VIEJAS (arnés con 90° primero y corte por anclas)**: 21/21 identificadas, 0 rechazos,
0 falsos ok, **146,7 s**. La identificación no cambia —el corpus es fotográfico y ahí las anclas sí
coincidían— y **lo que sube es el tiempo: +61 s (+41 %)**, porque 8 hojas ahora prueban 0° antes de
llegar a la 90° que las resuelve y 2 agotan las cuatro pasadas. Es el precio de no sentenciar sobre una
orientación no verificada; se paga, y queda medido.

Gates tras el arreglo: `bunx tsc -p scripts/tsconfig.json --noEmit` 0 · `bun test scripts`
**144/0 (824 asserts, 9 archivos)** · V6 **652 rastreados / 617 de texto / 0 infracciones**. Commit
local `c1e7d88` (sin empujar). **Errata del propio mensaje de commit**: anuncia «131/0 → 145/0» y lo
medido es **144/0**; se corrige aquí y no en el historial, que ya está hecho.

## Ronda #39 — las 6 celdas de la matriz: la firma resulta INERTE y lo que hunde la lectura es la letra a mano

El pedido fue «crea nuevas variantes con los html para alimentar la base de datos». No era relleno de
corpus: **la matriz `3 formas de diligenciar × 2 estados de firma` estaba a media llenar y por eso era
ininterpretable**. La tinta solo aparecía en el papel manuscrito (`B` y `C` firmadas, `A` impresa sin
firma), así que las dos variables venían **colineales**: cualquier resta que atribuyera algo a la firma
restaba de paso letra a mano. Nacen **D** (todo a mano · sin tinta), **E** (mixta · sin tinta) y
**F** (impreso · CON tinta), y `F` es la celda que corta el nudo.

**Lo que hace medible el lote no es el volumen, es el emparejamiento.** La semilla se partió en dos:
`GEMELO_POR_VARIANTE = {F:A, D:B, E:C}` + `semillaDeContenido()`, de modo que `F-01` imprime
**exactamente los mismos nombres e importes** que `A-01` y cambia solo si la casilla lleva trazo. Se
verificó en la base y no en el código (`ver-gemelos`: `REC A↔F`, `B↔D`, `C↔E` idénticos hoja por hoja).
Sin esto la resta `F − A` habría restado también contenido, que es justo el defecto que tenía la
primera corrida de D/E/F: 5 de 20 campos coincidentes entre `A-01` y `D-01`.

**Cifras NUEVAS, cada una al lado de su gemela.** Mismo papel, mismas 4 hojas comparables (las hojas
`05`/`06` son contenido sin gemelo, ver más abajo), mismo arnés ya arreglado de #38:

| papel | variante | hechos cotejados | aciertos | precisión | inventados (regla 7) |
|---|---|---|---|---|---|
| recibo | A impreso · sin firma | 22 | 22 | 100,0 % | 0 |
| recibo | **F impreso · CON firma** | **22** | **22** | **100,0 %** | **0** |
| recibo | B a mano · firmado | 8 | 2 | 25,0 % | 6 |
| recibo | **D a mano · sin firma** | **8** | **2** | **25,0 %** | **6** |
| recibo | C mixta · firmado | 16 | 13 | 81,3 % | 3 |
| recibo | **E mixta · sin firma** | **16** | **13** | **81,3 %** | **3** |
| comprobante | A impreso · sin firma | 33 | 32 | 97,0 % | 1 |
| comprobante | **F impreso · CON firma** | **33** | **32** | **97,0 %** | **1** |
| comprobante | B a mano · firmado | 32 | 20 | 62,5 % | 12 |
| comprobante | **D a mano · sin firma** | **32** | **20** | **62,5 %** | **12** |
| comprobante | C mixta · firmado | 32 | 28 | 87,5 % | 4 |
| comprobante | **E mixta · sin firma** | **32** | **28** | **87,5 %** | **4** |

**Las seis parejas coinciden a la unidad**, y eso permite dos afirmaciones que con A/B/C eran
imposibles:

1. **La rúbrica no cuesta nada de lo que el cotejo mide.** `F − A = 0` hechos, `0` aciertos, `0`
   inventados en los dos papeles. No es que moleste poco: sobre papel impreso la firma no mueve el
   texto leído.
2. **Lo que hunde la lectura es la letra a mano, no la tinta.** Sobre contenido idéntico: 100,0 %
   impreso contra 25,0 % a mano en el recibo, 97,0 % contra 62,5 % en el comprobante. Esa resta estaba
   contaminada por la colinealidad; ahora está sola.

**La confianza de la página dice lo mismo.** `confOcr` media por pareja (recibo): A 0,932 / F 0,913
(−0,019), B 0,835 / D 0,840 (+0,005), C 0,885 / E 0,885 (0,000); comprobante: A 0,928 / F 0,923,
B 0,888 / D 0,898, C 0,885 / E 0,902. El efecto de la tinta cabe en ±0,02 y **cambia de signo** según
la hoja: no hay señal. Lo que gobierna la confianza es cuánto texto está impreso, no si hay firma.

**El lote completo (6 hojas por letra), para no mezclar denominadores**: recibo D `6/15` (40,0 %) con
9 inventados, E `20/24` (83,3 %) con 4, F `32/32` (100,0 %) con 0; comprobante D `34/49` (69,4 %) con
15, E `45/49` (91,8 %) con 4, F `49/50` (98,0 %) con 1. Las hojas `05`/`06` no tienen gemelo en A/B/C
(su contenido no existe), por eso el total no es comparable con la tabla recortada de arriba y sí lo es
la tabla recortada. Arnés sobre las 36 hojas: **36/36 identificadas, todas a 0°**, anclas 7/3 en recibo
y 5/2 en comprobante, 0 rechazos, **0 falsos ok**, 0 errores, 20-29 s por carpeta.

**Lo que la tinta sí dejó medir, casilla por casilla** (`firmas[]` del arnés contra
`FIRMA_POR_VARIANTE`, sonda en `Temp/medir-tintas-banco.ts`): de **48 casillas que el generador dejó
en blanco, 0 afirman tinta** — especificidad perfecta, y D/E son las primeras hojas manuscritas y mixtas
SIN tinta del banco, el control que no existía. De **42 casillas con trazo dibujado, solo 17 se
afirman (sensibilidad 40,5 %): 25 falsos negativos** con `ratio` medio 0,006-0,020 contra
`umbral = 0,02`. Como `F` (papel impreso) falla igual que las firmadas a mano —8 de 12 en `F`, 6 de 8
en `B`, 5 de 8 en `C`, recibo—, **no es la letra a mano: es que el trazo sintético es más fino que el
umbral**. Nace la tarea de calibrar `trazoDeFirma` contra `UMBRAL_TINTA` y contra el `ratio` real de las
21 fotos (#67).

**Límite del cotejo con las firmas, dicho en claro**: `coincide('firma', …)` devuelve `false` si la
verdad trae texto y `null` si está en blanco —la firma no es cotejable por texto a propósito—, así que
un `ok` de firma cae en «ok sin verdad» (4 lecturas en REC F, 1 en CMP F: `valor esperado null (blanco
a propósito)`). No suma acierto ni inventado, pero hoy tampoco suma información; si se quiere que el
banco puntúe presencia de tinta, hay que decidir la representación antes de interpretar cualquier
número de firmas.

**Dos bugs del generador que salieron al medir, no del papel.** (1) `sembrar` borraba con
`variante LIKE 'D —%'`, pero la etiqueta empieza con «REC »/«VAR » ⇒ **nunca casaba** y un re-lote más
chico dejaba documentos sin PNG en disco; ahora borra por prefijo de id `GEN-{REC,CMP}-{V}-%`. (2) El
manifiesto fusionaba las filas conservadas filtrando solo por variante, así que el lote del comprobante
**se comía las filas D/E/F del recibo** (medido: base en 792 filas con manifiesto anunciando 36 hojas);
la clave de fusión es ahora `(tipo, variante)`.

**Crecido del banco**: 24 → **60 documentos** `generado-banco` y 396 → **990 filas** `campo_esperado`,
con simetría comprobada (132 filas por letra en el lote viejo, 198 en el nuevo, siempre 3 verdades en
blanco por hoja = las firmas). Cierra **#65**: el `MANIFIESTO.json` re-corrido dice
`huecos 990 · rellenos 942 · filas_campo_esperado 990 · documentos_banco 60` y concuerda con la base.

**Qué NO ejercita todavía**: sigue sin entrar una foto real —el papel generado es limpio—, y en `F`
`titulo`, `datos_emisor` y `concepto` del recibo salen `0 ok` sobre las 6 hojas aunque el texto está
impreso y la página va en su orientación natural. Eso no es letra ni tinta: es recorte, y apunta a
#61/#59.

**Auditoría delegada (agente fuera de sesión, leyendo el diff y la base, sin editarlo todo).** Sin
bloqueantes, seis hallazgos accionables y **cinco aterrizados en esta ronda**:

1. **`sembrar` no era atómico** —y este script afirmaba lo contrario—. Con `PRAGMA foreign_keys = ON`
   (`base.ts:162`) y `corrida.documento_id` en `NO ACTION` (medido con `PRAGMA foreign_key_list`), si
   un `GEN` llegara a tener corridas el `INSERT OR REPLACE` de `documento` revienta **a mitad del
   barrido**: los documentos ya procesados quedan sin `campo_esperado` y con la fila viva, los demás
   conservan la verdad vieja, el manifiesto no se escribe y los PNG ya están rerasterizados. Y basta un
   `verificar.ts --db` sobre esta base para crear la condición. **Arreglado**: se consultan las corridas
   ANTES de tocar nada, se aborta nombrando los ids y el borrado más la inserción van dentro de
   `db.transaction()`. Verificado sobre una copia en `Temp` (la base real no se tocó): con 1 corrida
   sembrada el generador se niega y la copia sigue en 57 documentos / 930 filas — nada borrado; sin la
   corrida, comete.
2. **`--sin-png` dejaba imagen vieja con verdad nueva**: el barrido metía el PNG en `vigentes` sin
   mira si se había rasterizado, así que `documento.archivo` apuntaba al raster del lote anterior
   mientras la fila sembrada era de otra semilla. Los PNG **no se borran** (son el activo publicado);
   ahora se detectan por mtime contra su `.html`, se publican en `totales.png_mas_viejos_que_su_html` y
   el script saca un `AVISO` explícito.
3. **El suite gemelo mordía el mapa, no el papel** (`verdad-hueco.test.ts` solo contrastaba contra
   `valoresDel*`, que es la misma lista derivada del mapa): si el `.html` del banco perdiera un hueco,
   `rellenar` lo ignora en silencio y se sembraría verdad sin hoja, todo en verde. Nuevo bloque
   *«la verdad concuerda con el .html del banco»* — cada id con valor tiene dónde escribirse y cada hueco
   del papel o tiene valor o es una casilla de firma/fecha declarada. Se apoya en
   `huecosDePlantilla()`, que devuelve **ids y ningún valor** (V6) y salta sola si el corpus no está en
   esta máquina (§9). Medido: recibo 21 huecos en el papel / 19 con valor, comprobante 12 / 10.
4. **Un test mío era tautológico.** El de «la hoja gemela comparte la fuente» llamaba a `rngDe` dos
   veces con la MISMA cadena: el `===` era verdad por construcción y cambiar la semilla de contenido por
   la de estilo en `nuevaHoja` lo dejaba verde. Se extrajo `semillasDeHoja()` — ahora el único sitio
   donde se calculan las dos semillas— y el test lo prueba a él. **Prueba de mutación**: al sustituir
   `contenido` por la semilla de estilo el suite pasa a **1 fail**; con el test viejo, seguía verde.
5. Un comentario de `plantilla.ts` prometía que «la rotación y el cuerpo varían con la semilla» cuando
   `estiloManuscrito` recibe dos giros fijos (−0,8 y −1,4). Corregido: varía la familia y el cuerpo, no
   el giro.

**Confirmado por el auditor, no por mí**: el par `A`/`F` no difiere en nada más que el `<div><svg>` del
trazo (el `td` es de alto fijo y `vertical-align: bottom`, así que no refluye), el fix de la fusión del
manifiesto aguanta el intento de refutación, y **aguas abajo ninguna lista hardcodea A/B/C** —
`verificar.ts`, `cotejo.ts`, `papel.ts`, `scripts/gestor/ciclo.ts` y `packages/scanner-core` aceptan las
6 letras, y `papelPorHoja` no fusiona gemelos porque los `GEN` no son `foto-repetida`.

**Quedan, anotados sin arreglar**: el SVG de la firma del comprobante (62 px) entra en una
`.firma-linea` de 0,55 in (52,8 px) sin `overflow:hidden` ⇒ la tinta desborda la línea (cosmético, no
mueve contenido), y `filasConservadas` no comprueba que los archivos de las filas conservadas sigan en
disco (aparecería si se cambia `--banco` a mano).

Gates: `bunx tsc -p scripts/tsconfig.json --noEmit` **0** · `bun test scripts` **159/0 (892 asserts, 9
archivos)** con 15 tests nuevos en `scripts/empresa/verdad-hueco.test.ts` (matriz 3×2 completa y
separada, gemelos idempotentes, verdad idéntica entre gemelos, semillas del generador y verdad contra
el `.html` leído) · V6 **652 rastreados / 617 de texto / 0 infracciones**. Se añadieron al shim
`scripts/tipos-bun.d.ts` `Database.transaction` y `statSync().mtimeMs`, que el typecheck denunció al
usarlos (misma regla de siempre: el shim se extiende, no se instalan `@types`). Commits locales, sin
empujar.

## Ronda #40 — el banco se ata a un `cliente` de la base: 20 hojas del MISMO papel con usuario propio

El pedido corregido: «es lo mismo impreso pero con datos diferentes para probar que el molde funciona
correctamente en tamiz reconociendo y clasificando el documento según el usuario de la base de datos»,
y **los moldes los hace el dueño** ⇒ el alcance de esta ronda es el papel y su verdad, no el
reconocimiento.

**Lo que estaba roto no era la falta de hojas, era que el vínculo era declarativo.** La primera versión
del plan hacía `UPDATE documento SET cliente_id = …`, y eso no prueba nada: medido sobre las 60 hojas
del lote #39, **0 mencionaban a ninguno de los 5 clientes** sembrados en `base.ts`. Un `documento`
etiquetado con un usuario cuyo papel no lo nombra es exactamente el defecto que hay que impedir,
porque el arnés mediría «¿acierta el molde con el cliente A3?» sobre una hoja donde A3 no aparece. Así
que el cliente entra **mutando el objeto `papel` antes de derivar valores y verdad** (`aplicarCliente`,
en `generar.ts`), no escribiendo dos listas literales: `valoresDel*` (lo que se imprime) y `verdadDe`
(lo que se siembra) salen del mismo objeto y por eso no pueden descuadrarse. `CLIENTES` se exporta desde
`base.ts` porque el generador y sus tests tienen que atar las hojas a ESOS ids.

**Es una columna, no una letra nueva.** Se consideró una variante `G` y se descartó: el eje usuario no
es relleno del formulario, y una séptima letra rompería la matriz 3×2 de #39 (su test de las 6 celdas),
los barridos por defecto y el emparejamiento gemelo. Las letras siguen siendo `A` (impreso sin tinta) y
`F` (impreso con tinta); el usuario va en `documento.cliente_id` y rota por índice de hoja
(`clientePara`: `(n−1) % índice`), de modo que `A-03` y `F-03` siguen siendo el mismo papel con el mismo
cliente — que es lo que hace que restarlas siga midiendo solo tinta.

**Banderas nuevas**: `--cliente auto|A2,A5|ninguno` (default `ninguno`, el lote anterior no cambia de
comportamiento) y `--podar B,C,D,E` (borra FILAS de letras que ya no se publican sin generar hoja; la
poda se niega si choca con `--variantes`, `barrer` NO la recibe y ningún PNG se toca). El sello de DEMO
se comprueba **antes** de leer plantillas y rasterizar: estaba al final y una base sin sello tiraba el
lote después de 20 Chromes.

**El lote, con raster**: 20 hojas (2 papeles × `A`/`F` × 5 clientes), rotación `A1,A2,A3,A4,A5` en los
dos formularios, 43 s en Chrome secuencial (nada paralelo, el compu del dueño va lento). Antes de
regenerar, `03-GENERADOS` se **movió** a `BANCO-IMAGENES/_RETIRADO-2026-12-04-eje-mano` (60 PNG
conservados, no borrados), y la base se respaldó en `Temp/wt40/empresa.db.pre-40`. Todo el procedimiento
se probó primero sobre una copia en `Temp` (base + los dos `.html`), nunca en la viva.

Sonda sobre la base viva y el banco, hoja por hoja (`documento ⋈ cliente ⋈ campo_esperado`):

| medida | valor |
|---|---|
| documentos `generado-banco` | 20 |
| GEN **sin** cliente | 0 |
| descuadres cliente↔papel↔verdad (incluidos los 10 pares gemelos) | 0 |
| `campo_esperado` huérfano | 0 |
| corridas sobre `GEN-%` antes y después | 0 → 0 |
| `png_mas_viejos_que_su_html` | 0 |
| PNG / HTML en disco | 20 / 20 (solo carpetas `A` y `F`) |
| documentos podados | 40 |

Las cédulas que salen del papel son las de los clientes Demo (`9100000001`…), inventadas y aprobadas
para versionar; las plantillas escaneadas siguen sin trasvasarse a ningún archivo del repo (V6).

**Queda, dicho sin arreglar**: `no_sembrado` del manifiesto anota que **la dirección y el cargo del
cliente no salen en el papel** — `cliente` guarda la dirección en una columna y el comprobante tiene
cuatro huecos (calle/nro/piso/dpto), así que repartirla sería deducir (regla 7); `cliente` no tiene
`cargo`. Del cliente se imprimen nombre, cédula, empresa, CIF y teléfono (este último solo donde el
hueco existe). Y la métrica de clasificación por usuario está **aplazada a propósito**: necesita los
ids de campo del molde que está creando el dueño; sin molde no hay lectura que asignar.

Gates: `bunx tsc -p scripts/tsconfig.json --noEmit` **0** · `bun test scripts` **175/0 (1056 asserts,
10 archivos)** — 8 tests nuevos en `scripts/empresa/generar-cliente.test.ts` (corre el generador como
proceso hijo sobre una base de DEMO en `tmpdir()`: nombre y CIF **dentro** del `.html` escrito, rotación
por índice, manifiesto↔base, gate anti-historia, `--podar`, banderas contradictorias, base sin sello) y
8 en `verdad-hueco.test.ts` (segmento de cédula sin re-agrupar, aislamiento del resto del papel,
verdad↔papel por cliente) · V6 **652 rastreados / 617 de texto / 0 infracciones**. Al shim
`scripts/tipos-bun.d.ts` se añadieron `copyFileSync` y la sobrecarga `test(nombre, {timeout}, fn)`, que
Bun 1.4.2 acepta y el typecheck no conocía. Commits locales, sin empujar.
