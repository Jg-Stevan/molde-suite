# AGENTS.md — packages/scanner-core

> Visión de producto y **criterio de verificación autónoma** (un documento con
> todos los datos definidos y legibles NUNCA se rechaza; solo se detiene si falta
> o no se entiende un dato o una firma) en el `AGENTS.md` de la raíz. Todo cambio
> del motor debe cumplirlo: nada de falsos `ok` y ninguna revisión por geometría
> cuando el dato está en el OCR global.

## Papel del paquete

`@molde-suite/scanner-core` es la **fuente compartida** de Molde Suite: el
contrato del molde `.json`, el motor universal v3 de evaluación, y las
primitivas de imagen/OCR/calidad/hash. Studio (autoria) y Tamiz (campo) lo
consumen por `workspace:*`. Sin React, sin Next, sin zustand: lógica pura o
canvas/WebCrypto estándar.

## API pública (exports map, la ÚNICA frontera)

Los consumidores solo pueden importar por subpath (el lint de las apps bloquea
`@molde-suite/scanner-core/src/*`):

| Subpath | Contenido |
|---|---|
| `.` (barrel `src/index.ts`) | API de alto nivel: contrato (`esMoldeUniversal`, `erroresContrato`), sobre con checksum y tipos de dominio (Acta). Ligero a propósito; el resto solo por subpaths |
| `./contract` | Contrato del molde: `esMoldeUniversal`, `erroresMolde`, `erroresContrato`, `MOLDE_UNIVERSAL_VERSION`, `CLAVES_TOP_LEVEL` |
| `./contract/sobre` | Sobre con checksum: `crearSobreMolde`, `verificarSobreMolde`, `esSobreConMolde`, `checksumDeMolde` |
| `./dominio/types` · `./dominio/bridge` · `./dominio/clasificador` | Tipos del documento (Acta), puente de análisis, clasificador E-14 |
| `./core/types` · `./core/image-processor` · `./core/ocr` | Quad/filtros/calidad, procesado y warp, validación de texto OCR |
| `./core/calidad` · `./core/canvas-imagen` · `./core/hash` | Scoring de calidad, primitivas de canvas (dataURL, grises, contraste p5-p95) y el techo de layout compartido `LADO_LAYOUT` (2048), SHA-256 |
| `./molde/universal-types` · `./molde/universal-engine` | MoldeUniversal + motor de evaluación v3 |
| `./molde/ocr-tipos` · `./molde/ocr-mapeo` | Proveedor OCR inyectable + mapeo compartido de Tesseract |
| `./molde/imageproc` · `./molde/tabla-detect` · `./molde/tabla-imagen` · `./molde/homografia` · `./molde/marca` | Primitivas de visión (retícula, deskew, marcas) |
| `./molde/texto` | `plegarDiacriticos`: el ÚNICO plegado de diacríticos (NFD + marca combinante) del monorepo |
| `./molde/veredicto-campo` | Regla 2 ejecutable: `BANDERAS_NO_LECTURA`, `motivosContraOk`, `nuncaOk`, `lecturaVerificada`, `CONF_MIN`. La verdad de qué anula un `ok` para motor, apps y arneses |
| `./molde/escala-ocr` | Regla de escalado compartida: `LADO_OCR_MOTOR` (techo, no objetivo) y `escalaSinAgrandar`/`dimsSinAgrandar` — la misma en laboratorio y campo |
| `./molde/valores-leidos` | Presentación compartida de lo leído: `valorTexto`, `dniDe`, `nombreDe` (con `quitarRotulo` solo para el laboratorio) y `RE_DATA_JPEG` (la guarda del `src` de una firma) |
| `./obs-base/breadcrumbs` | Trazas ligeras de breadcrumbs |

## Flujo de datos del contrato

```
Studio (EditorTab) ──crearSobreMolde──▶ .molde.json {sobre+checksum}
                                              │
Tamiz (molde/importar) ──verificarSobreMolde──▶ esMoldeUniversal/erroresContrato
                                              │
                              registry/almacen (host Tamiz)
                                              │
                    universal-engine + proveedor OCR inyectado ──▶ veredicto
```

- El motor NO sabe de dónde viene el texto: cada app registra su proveedor con
  `configurarProveedorOcr({ ocrLines, ocrTextoUnico })` (worker propio).
- El sobre con checksum es protocolo byte a byte: `JSON.stringify(molde)` +
  SHA-256. NO cambies la serialización sin migración de sobres existentes.

## Reglas de extensión

1. **Nueva primitiva compartida**: entra aquí solo si Studio y Tamiz la usan
   (o lo harán de inmediato). La política de producto se queda en la app.
2. **Cambio del contrato `.json`**: aditivo primero (v3.x retrocompatible),
   con fixtures golden actualizadas en `src/contract/__fixtures__/` y
   `docs/MOLDE-UNIVERSAL.md` + `apps/molde-studio/docs/FORMATO-MOLDE.md` al
   día. Romper la retrocompatibilidad
   exige migración explícita y aprobación del dueño.
3. **Dependencias**: cero dependencias nuevas sin confirmar. El paquete corre
   como fuente TS directa (sin build): cada app lo compila con su tsconfig.
4. **Invariantes**: prohibido importar de `apps/*` o de la raíz; prohibido
   acoplarse a DOM específico de una app (canvas/WebCrypto estándar sí).
5. **Normalización de texto**: el plegado de diacríticos se importa de
   `./molde/texto` (`plegarDiacriticos`), nunca se reescribe el par
   `normalize('NFD')` + marca combinante. El plegado **completo** —mayúsculas →
   diacríticos → no-alfanumérico a espacio → recorta— es `normalizarSimbolo` del
   mismo módulo: `normTxt` (motor) y `norm` (señal de lectura) son wrappers suyas.
   Durante un tiempo este archivo afirmó que no se podían fusionar «porque una
   colapsa espacios y la otra no»; era falso — un fuzz de 200.000 cadenas dio
   0 divergencias (2026-11-30). Si alguien necesita **otra orden**, va a
   `./molde/texto` y se declara, no se copia en el llamador.
6. **Cadena de tinta de una firma**: `fuenteParaTinta` (página B/W de la app, mismas
   dims) → `rectTintaEfectivo` (descuenta la franja del rótulo SOLO para medir) →
   `recortar` → `medirTinta` = `canvasGrayscale` + `binarizeNoLines(0,083)` +
   `inkRatio({fraccion_ancho:0.5, grosor_max:6})`. `diligenciado` es `ratio >=
   umbralEfectivo` y nada más. Las señales informativas de la ronda #34 (`ratio_rect` =
   la caja completa con los MISMOS filtros, `negro_rect` = `fraccionNegro` crudo) se
   emiten en los tres sitios donde la firma queda con posición — `evaluarCampo`,
   `proyectarPorArnes` y `aplicarEscalonTinta` — y **jamás entran en el veredicto**: si
   alguien las usa para decidir, se rompe la decisión del dueño de 2026-12-02. Ojo con
   la física del filtro: `binarizeNoLines` abre con kernel `max(20, 0,083·ancho)` y XOR,
   así que borra corridas largas (una barra impresa sólida desaparece de `ratio`), y
   `inkRatio` es densidad, no suma.
7. **Votos del arnés geométrico = rótulos declarados.** `proyectarPorArnes`
   ajusta el afín contra `arnes.votosRef`, y esos votos los produce
   `votosAnclasRef` desde `vocabDeRotulos(molde, pagina)`; la puerta es **una sola**
   (`votosDeArnés`): readmite por `normTxt` tanto el `paginasRef[].votosRef` del JSON
   (`votosRefDelMolde`) como el paquete que el host inyecte por `opts.refPaginas`.
   Filtrar solo el JSON no basta — `refPaginas` tenía prioridad sobre él y entraba
   crudo, que es exactamente como se salta la regla sin tocar el molde. El OCR de la
   hoja de referencia **nunca** es la fuente del conjunto de textos: la hoja es un
   papel ya impreso con los datos de UN documento, y votar esas palabras endereza la
   geometría con memoria (regla 6 del criterio de la raíz; medido 2026-12-03 sobre el
   sidecar real: de 103 votos empaquetados, 97 no eran ningún rótulo declarado).
   La posición sí sale del OCR de la referencia, buscándola **exacta palabra a
   palabra** (`ocurrenciasDeFrase`), con **una sola aparición** en la hoja y **un
   voto por línea física**: `buscarAncla` es difusa (umbral 0,72) y en la referencia
   real anclaba tres votos fantasma al título, mientras «Firma» —impreso dos veces,
   uno por firma— votaba desde una posición que la hoja no afirma. Con más rótulos que
   `ARNES_REF_MAX` el recorte es con **paso uniforme**: cortar por orden de línea
   dejaba el tercio inferior (firmas) sin soporte. `votosDesdeOcrRef`
   queda solo para tests y hojas en blanco — no es el empaquetador.
   Lo único que ya no se puede cerrar por contrato es DECLARAR un dato como ancla
   (la autoría manda): `sospechaDeDatoVariable` lo pilla por cifras, IBAN, fechas y
   saludos, y Studio lo avisa al guardar. No avisa de nombres sueltos — «Fecha De
   Pago» y «Lucía Torres» tienen la misma forma y un aviso ruidoso no se lee.
   El arreglo se comprobó por MUTACIÓN: quitar la admisión rompe 4 tests, la
   aparición única 2, el un-voto-por-línea 1 y el cupo 1.

## Verificación

```bash
bun test          # en este directorio: tests golden del contrato (fixtures reales)
bun run agent:map # desde la raíz, para dejar .agent/repo-map.md al día
```
