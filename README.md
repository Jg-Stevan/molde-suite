# Molde Suite

Suite de herramientas para **digitalización documental guiada por moldes**: un editor para crear y calibrar el *molde* de cada tipo de documento, y un digitalizador automático que usa ese molde para identificar, verificar y aceptar (o rechazar) documentos capturados con cámara o importados como archivo.

El proyecto es una **plataforma genérica de validación documental**, no una app de un formulario concreto. Un molde declara los **requisitos de validez** de un tipo de documento (campos obligatorios y opcionales, anclas/zonas, patrones, HTR, reglas de layout y validaciones semánticas/aritméticas); el motor es **agnóstico al tipo de documento**. El **banco de pruebas** del motor son documentos reales (multipágina, manuscritos, firmas, aritmética — hoy: recibos de pago y comprobantes de entrega), **ningún tipo concreto define el alcance del producto**: otros documentos se añaden como moldes adicionales. **Tamiz funciona íntegramente sin red**: ese es su contrato de producto (sin servidor remoto, sin cuentas, sin subir documentos). Molde Studio sí tiene backend, pero **local**: Prisma + SQLite y rutas `/api/*` de Next.js. Una futura sincronización entre dispositivos o multiusuario sería **aditiva** — nunca requisito para digitalizar (ver `AGENTS.md`, R1).

## Las dos aplicaciones

| App | Carpeta | Qué es |
| --- | --- | --- |
| **Molde Studio** | `apps/molde-studio/` | Editor de moldes y plantillas de documentos: diseño visual sobre documentos escaneados, calibración asistida por OCR y generación del molde `.json` que describe cada tipo de documento. App completa (Next.js 16 + Prisma + SQLite). |
| **Tamiz** | `apps/tamiz/` | El **digitalizador automático**: escaneo inmersivo (cámara / importación / simulación), análisis con detección de bordes, calidad y OCR, verificación documental contra el molde e historial de escaneos con los 3 estados de `EstadoDocumento` (**ENVIADA / DATOS_FALTANTES / DOCUMENTO_NO_RECONOCIDO** — ver ARCHITECTURE §3). Ejecutable (decisión D8-B: núcleo mínimo `packages/scanner-core` + módulos de runtime propios). |

## Apps publicadas (GitHub Pages)

- **Hub:** https://jg-stevan.github.io/molde-suite/
- **Molde Studio:** https://jg-stevan.github.io/molde-suite/studio/
- **Tamiz:** https://jg-stevan.github.io/molde-suite/tamiz/

El despliegue lo hace [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) en cada push a `main`: compila las dos apps y publica el hub con los enlaces.

## Flujo entre las apps

El molde `.json` es el contrato entre las dos aplicaciones:

```
Molde Studio                       Tamiz
┌─────────────────────┐            ┌─────────────────────────────┐
│ editor de moldes    │   molde    │ ESCANEAR → ANALIZANDO →     │
│ diseño + calibración│  .json     │ REVISIÓN → HISTORIAL/ENVÍO  │
│ OCR + campos        │ ─────────▶ │ (ÓPTIMA/ADVERTENCIA/        │
└─────────────────────┘            │  RECHAZADA)                 │
                                   └─────────────────────────────┘
```

Molde Studio crea y calibra el molde de cada tipo de documento (zonas, campos, anclas). Tamiz lo consume en su vista **PLANTILLAS** (con plantilla base integrada) y lo usa para decidir si un documento escaneado encaja: identificación de cabecera, campos obligatorios y opcionales, y el *gate* de calidad/OCR y de estructura (reglas de layout con cajas) que produce el estado del documento en el historial.

## Estructura del monorepo

```
molde-suite/
├── apps/
│   ├── molde-studio/   ← editor de moldes (app completa, ejecutable)
│   └── tamiz/          ← digitalizador automático (capa UI)
├── packages/
│   ├── scanner-core/   ← contrato del molde + motor universal v3 (compartido)
│   ├── layout-core/    ← gate de estructura (reglas de layout, NMS, dividir)
│   └── dla-onnx/       ← detector PP-DocLayout sobre onnxruntime-web
├── lessons/            ← causas raíz por tipo de documento (P1…P19)
├── docs/               ← toda la documentación (índice en docs/INDICE.md)
├── scripts/            ← arnés de verificación, benchmarks y guardas de CI
├── services/
│   └── sidecar-dla/    ← sidecar Python OPCIONAL de calibración (Tamiz no depende de él)
├── tests/              ← pruebas del paquete y de las fases
├── index.html          ← landing del proyecto (GitHub Pages)
└── package.json        ← manifiesto de workspaces (bun/npm)
```

## Documentación

La raíz tiene **solo los cuatro documentos de contrato**; el resto está en
[`docs/INDICE.md`](docs/INDICE.md).

| Doc | Para qué |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Reglas de trabajo: doctrina de veredictos, qué no se toca, límites de datos. **Leer primero.** |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Capas, frontera `packages/` ↔ `apps/` y contrato del molde. |
| [`SECURITY.md`](SECURITY.md) | Superficie expuesta, tokens de API y política de datos. |
| [`docs/MOLDE-UNIVERSAL.md`](docs/MOLDE-UNIVERSAL.md) | Esquema vigente del molde (versión: constante `MOLDE_UNIVERSAL_VERSION`) y sus validadores. |
| [`docs/CAMBIOS.md`](docs/CAMBIOS.md) | Log de entregas (una entrada por ronda). |
| [`docs/historial/`](docs/historial/README.md) | Informes cerrados: causa raíz, mediciones y decisiones de fechas pasadas. |

## Estado de las entregas (léelo antes de clonar)

- **Molde Studio** está completo: se instala y ejecuta como cualquier app Next.js
  (instrucciones en
  [`apps/molde-studio/README.md`](apps/molde-studio/README.md)). La base de datos
  local y los entornos (`.env`) no se publican en este repositorio. **Tampoco**
  se publica ninguna imagen de documento (decisión del dueño, 2026-11-30): el
  banco de pruebas se rehace desde cero y el repo quedó sin PNG/JPG de
  documentos, **ni sintéticos**. Lo que se versiona es el código que los genera
  (`scripts/entrega/generar-fixture-mesa.mjs`, `generar-fixture-optimo.mjs`); el
  banco se produce en `scripts/resultados/fixtures/`, ruta ignorada. Los 36
  moldes `.molde.json` y las plantillas de `apps/molde-studio/templates/`
  salieron con las imágenes: la Biblioteca de Studio y el catálogo empaquetado
  de Tamiz arrancan vacías y cada molde nuevo nace en el Editor y se verifica en
  Tamiz antes de documentarse. El acta E-14 real (firmas y cédulas de jurados,
  `public/actas-e14/` y `templates/e14/`) se retiró el 2026-11-29; la guarda
  `bun run privacidad` rompe el build si reaparece. Regla completa: V6 en
  `AGENTS.md`.
- **Tamiz** es **ejecutable** desde el plan de implementación de 2026-11 (decisión D8, opción B): el contrato vive en `packages/scanner-core` y los módulos de runtime (`pipeline`, `captura`, `calidad`, `ocr`, `politica/umbrales`, observabilidad, puente, hooks de cámara…) están implementados en `apps/tamiz/src/lib/documento/`. `typecheck`, `lint` y el build estático están en verde. Los límites del núcleo mínimo (detector sin perspectivas completas, OCR de bandas sin calibrar con el corpus, puente sin hub) están documentados en [`docs/auditoria/03-informe-final.md`](docs/auditoria/03-informe-final.md) y [`apps/tamiz/README.md`](apps/tamiz/README.md).

## Motor universal compartido + DLA (rama feature/dla-integracion)

El motor universal v3 vive en `packages/scanner-core/molde/` y lo ejecutan las
DOS apps (proveedor OCR inyectable). Tamiz evalúa el molde activo tras el gate
(`acta.evaluacionMolde`); tablas por retícula de imagen (port SPARTAN), marcas
de casilla por forma (port checkbox-extractor + SÍ/NO diferencial v2), homografía
real + deskew, y señales ONNX opcionales (`@jg-stevan/dla-onnx`) con kill-switch.
Detalles: [`docs/DLA-INTEGRACION.md`](docs/DLA-INTEGRACION.md). Sidecar Python
OPCIONAL de calibración: [`services/sidecar-dla/`](services/sidecar-dla/).

## Ejecutar Molde Studio

```bash
bun install          # desde la raíz del monorepo (resuelve el workspace)
bun run studio:db    # crea la base de datos SQLite
bun run studio:dev   # arranca en http://localhost:3000
```

Requiere `DATABASE_URL` en `apps/molde-studio/.env` (SQLite local). El script `db:push` del app sincroniza el esquema de Prisma.
