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

## Verificación

```bash
bun test          # en este directorio: tests golden del contrato (fixtures reales)
bun run agent:map # desde la raíz, para dejar .agent/repo-map.md al día
```
