# F0 — Línea base ejecutable — Molde Suite

**Fecha:** 2026-12-05 · **Sesión:** sesión-principal (auditoría centralizada) · **Rama:** `auditoria`
**Repositorio:** clon fresco `git clone --depth 1 https://github.com/Jg-Stevan/molde-suite.git` · **HEAD:** `a1d8c32` ("Merge pull request #23 from Jg-Stevan/feat/base-empresa-tickets")

## 1. Entorno

| Paso | Comando exacto | Resultado | Duración |
|---|---|---|---|
| Clon | `git clone --depth 1 https://github.com/Jg-Stevan/molde-suite.git molde-suite` | OK, HEAD `a1d8c32` | — |
| Rama de auditoría | `git checkout -b auditoria` | OK, rama `auditoria` creada | — |
| Bun | `bun --version` | `1.3.14` | — |
| Node | `node --version` | `v24.23.0` | — |
| Git | `git --version` | `git version 2.47.3` | — |
| Dependencias | `(time bun install)` | `1281 packages installed [7.36s]` — salida: `+ knip@6.50.0`, `+ typescript@5.9.3 (v7.0.2 available)` | 7.36 s |

Log completo: `AUDITORIA/repros/f0-env-bun-install.log`.

**Nota de ejecución (transparencia del auditor):** un primer intento de registrar los logs con rutas relativas falló (`No such file or directory`) por redirección con `../../` fuera del repo; se repitió con rutas absolutas. Fue un error del auditor, no del repo (R5). Además, un primer `bun test molde/ dominio/` ejecutado por descuido **desde la raíz** igualmente resolvió los mismos 343 tests (bun matchea `molde/` como subcadena de `packages/scanner-core/molde/…`); se re-ejecutó desde el directorio del paquete como pide el plan, con el mismo resultado.

## 2. Verificación de cordura (paso 4.4 de §4)

| Comando | Resultado literal | Referencia Anexo A | ¿Coincide? |
|---|---|---|---|
| `cd packages/scanner-core && bun test molde/ dominio/` | `343 pass` / `0 fail` / `Ran 343 tests across 22 files. [8.99s]` | 343 pass (22 files) | ✅ idéntico |
| `bun test packages/layout-core/ packages/scanner-core/src/contract/` (desde raíz) | `47 pass` / `0 fail` / `Ran 47 tests across 4 files. [70.00ms]` | 47 pass (4 files) | ✅ idéntico |

La línea base del Anexo A se reproduce exactamente en este clon de 2026-12-05 (R11 cumplido: se re-midió, no se copió).

## 3. Línea base por workspace (F0 paso 2)

| Workspace | Comando exacto | Resultado literal | Duración | Fecha |
|---|---|---|---|---|
| packages/scanner-core | `bun test` (desde el paquete; molde/, dominio/, core/, qr/, src/) | `388 pass` / `0 fail` / `Ran 388 tests across 27 files. [9.12s]` | 9.12 s | 2026-12-05 |
| packages/layout-core | `bun test` (desde el paquete) | `20 pass` / `0 fail` / `Ran 20 tests across 2 files. [22.00ms]` | 0.02 s | 2026-12-05 |
| tests/ (raíz) | `bun test tests/` (desde la raíz) | `525 pass` / `0 fail` / `Ran 525 tests across 40 files. [2.76s]` | 2.76 s | 2026-12-05 |
| apps/tamiz | `bun run typecheck` (= `tsc --noEmit`) | exit `0`, sin errores | 5.62 s | 2026-12-05 |
| apps/tamiz | `bun run lint` (= `eslint .`) | exit `0`, sin errores | 8.09 s | 2026-12-05 |
| apps/molde-studio | `bun run db:generate` (= `prisma generate`) | exit `0` (client generado; no requiere BD) | 1.29 s | 2026-12-05 |
| apps/molde-studio | `bun run typecheck` (= `tsc --noEmit`) | exit `0`, sin errores | 6.71 s | 2026-12-05 |
| apps/molde-studio | `bun run lint` (= `eslint .`) | exit `0`, sin errores | 9.54 s | 2026-12-05 |

Logs literales en `AUDITORIA/repros/f0-test-*.log`, `f0-tamiz-*.log`, `f0-studio-*.log`.

**Total de tests verificados en esta línea base:** 388 + 20 + 525 = **933 tests pasando, 0 fallando** (suma aritmética de las salidas literales de arriba), más los 47 de la cordura (subset parcialmente solapado: la cordura incluyó los 20 de layout-core y 27 de contract, ambos contados dentro de sus suites).

## 4. Guarda de privacidad (F0 paso 4)

```
$ bun run privacidad
$ node scripts/verificar-dato-personal.mjs
✓ Privacidad V6: 653 archivos rastreados, 618 de texto revisados, 0 infracciones
```
exit `0` · duración 0.26 s · log: `AUDITORIA/repros/f0-privacidad.log`

## 5. Versiones de dependencias clave (leídas de `bun.lock`, no de memoria)

Extracción: `sed -n '/"packages": {/,$p' bun.lock | grep -oE '"(next|prisma|@prisma/client|onnxruntime-web|tesseract\.js|…)@…"' | sort -u`

| Dependencia | Versión resuelta en `bun.lock` | Declarada en `package.json` (Anexo A / apps) |
|---|---|---|
| `next` | **16.4.6** | `^16.1.1` (ambas apps) |
| `prisma` | **6.19.3** | `^6.11.1` |
| `@prisma/client` | **6.19.3** | `^6.11.1` |
| `onnxruntime-web` | **1.31.1** | `1.31.1` (devDep de tamiz; `dla-onnx` declara `^1.20.1`) |
| `tesseract.js` | **7.0.0** | `^7.0.0` |
| `react` | 19.3.1 | react 19 |
| `jspdf` | 4.2.1 | `^4.2.1` (tamiz) |
| `litert-ocr` | 0.2.2 | `0.2.2` (studio) |
| `pdfjs-dist` | **6.4.299 y 6.5.438 (¡dos versiones resueltas!)** | `^6.5.438` (studio) |
| `zxing-wasm` | 3.1.8 | `^3.1.8` (tamiz devDep) |

**Observación para handoff (no hallazgo aún):** `pdfjs-dist` resuelve en **dos versiones** distintas (6.4.299 y 6.5.438) en el mismo lockfile; quién importa cada una se verifica en F5 (Studio la declara). También se registra para F7 (cadena de suministro/duplicación). La discrepancia `onnxruntime-web` (declara `^1.20.1` en `dla-onnx` pero resuelve 1.31.1 porque tamiz lo fija) se examina en F3.

## 6. Fallos pre-existentes

**Ninguno detectado en esta línea base.** Todos los comandos ejecutados terminaron con exit 0 y 0 tests fallando. Lo que se decidió NO ejecutar (y por qué) está en §8, y no cuenta como fallo.

## 7. Estados/dependencias del plan verificadas

- Estructura raíz confirmada por `ls -A`: `AGENTS.md ARCHITECTURE.md README.md SECURITY.md apps bun.lock docs herramientas index.html knip.json lessons package.json packages scripts services tests` (+ `.agent .gitattributes .github .gitignore .graphifyignore` ocultos). **No existe `moldes-finales/`** — consistente con Anexo A.
- Workspaces reales: `packages/{dla-onnx,layout-core,scanner-core}` y `apps/{molde-studio,tamiz}`.

## 8. Lo que NO se hizo

- **NO se ejecutó `bun test apps/tamiz/` ni `bun test apps/molde-studio/`** en F0: el plan F0 solo pide typecheck+lint para las apps; los tests de apps corresponden a F4/F5 (paso 7 de cada fase).
- **NO se ejecutó `bun run dev`/`build` de ninguna app** (auditoría de solo-lectura; el build de Tamiz requiere `bun run preparar` y el de Studio requiere BD en `db:push`; no son parte del DoD de F0).
- **NO se inició servidor de Studio** ni se creó `.env` (F5 decide si hace falta con repros; análisis estático no lo requiere).
- **NO se ejecutó** `bun run db:push` (requiere BD y destruiría el modelo read-only del entorno).
- **NO se corrió knip ni conteos de deuda** (F7).
- La duración reportada por `time` en cada caso es la de esta máquina; es medida real pero dependiente del hardware (R7: el valor absoluto es estimación de entorno, el resultado pass/fail es hecho literal).

## 9. Checklist DoD (F0)

- [x] Los 4 workspaces tienen fila en la tabla con salida literal (o fallo registrado). — scanner-core, layout-core, tamiz, studio (+ tests/ raíz).
- [x] Verificación de cordura reproducida y anotada (valores nuevos vs Anexo A). — idénticos: 343/22 y 47/4.
- [x] `bun run privacidad` ejecutado con su salida. — V6: 653 archivos, 618 de texto, 0 infracciones, exit 0.
- [x] Versiones de las 4 dependencias clave registradas desde `bun.lock`. — next 16.4.6, prisma 6.19.3, onnxruntime-web 1.31.1, tesseract.js 7.0.0 (+ extras).
- [x] Ritual de cierre completo. — ESTADO.md actualizado y commit `auditoria: fase F0 COMPLETA`.

## 10. Handoff para las siguientes fases

- **Todo está verde hoy**: cualquier test que falle en F2–F7 NO es pre-existente de la línea base salvo diferencia de entorno; comparar contra esta tabla.
- Logs crudos disponibles en `AUDITORIA/repros/f0-*.log` para re-verificación sin re-ejecutar.
- `bun.lock` con `pdfjs-dist` doble versión → F5/F7.
- Herramientas disponibles: bun 1.3.14, node v24.23.0; `bun install` ya está hecho (node_modules presente en la copia local).
