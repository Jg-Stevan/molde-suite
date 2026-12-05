# F2 — `packages/scanner-core` (contrato del molde + motor universal v3) — Molde Suite

**Fecha:** 2026-12-05 · **Sesión:** agente-F2 (subagente) · **Dependencia:** F1 COMPLETA (leída antes de empezar)
**Método:** auditoría read-only del paquete completo. Todo lo citado fue leído o ejecutado EN ESTA SESIÓN (R1/R2/R3). Los repros viven en `AUDITORIA/repros/f2-*` con sus logs. Nada del repo fue modificado (R12); las únicas escrituras son este archivo y `AUDITORIA/repros/f2-*`.

## 0. Inventario del paquete (medido en esta sesión)

```
$ find . -name "*.ts" -not -path "*/node_modules/*" | wc -l        → 97
$ find . -name "*.test.ts" -not -path "*/node_modules/*" | wc -l   → 27
$ find . -name "*.ts" -not -path "*/node_modules/*" | xargs wc -l | sort -rn | head -3
   5790 ./molde/universal-engine.ts
   1781 ./molde/universal-types.ts
   1341 ./molde/arnes-geometrico.test.ts
   … 28200 total
```

Directorios reales del paquete: `assets/ assets.lock.json conversion/ core/ dominio/ molde/ obs-base/ qr/ scripts/ src/ workers/ tipos-entorno.d.ts AGENTS.md PROVENANCE.md package.json tsconfig.json`.

`bun test` completo del paquete (esta sesión):

```
$ cd packages/scanner-core && time bun test
 388 pass
 0 fail
 1484 expect() calls
Ran 388 tests across 27 files. [9.65s]
```

**Idéntico a la línea base F0** (388 pass / 0 fail / 27 files — R11 cumplido: se re-midió). Log: `AUDITORIA/repros/f2-bun-test-scanner-core.log`.

---

## 1. Mapa de exports real (paso 1 del plan)

`packages/scanner-core/package.json` (leído completo): `name: @molde-suite/scanner-core`, `version 0.3.0`, `private: true`, única dependencia runtime `zxing-wasm ^3.1.8`. El campo `exports` declara **45 entradas**.

**Verificación de que cada destino existe** (script bun sobre package.json, salida real):

```
=== EXPORTS DEL package.json (existe el destino?) ===
OK    . -> ./src/index.ts
OK    ./dominio/types -> ./dominio/types.ts
… (45 líneas)
```

Resultado: **las 45 rutas de `exports` apuntan a archivos que existen** — cero export roto.

**Inverso (archivos no exportados):** 23 archivos `.ts` no-test no aparecen en `exports`:

| Grupo | Archivos no exportados | ¿Código muerto? |
|---|---|---|
| conversion/ | exportHtml, html, lectura, md, md5, recortes, serializar, tablas, types | NO: `conversion/index.ts` los re-exporta (`export * from './types'`, `exportarMarkdown`, `md5Hex`… — leído en esta sesión); el índice sí está exportado (`./conversion`) |
| obs-base/ | tipos, buffer, eventos-lectura, config, digest, identidad | NO: `dominio/logger.ts` importa `../obs-base/buffer` lazy (logger.ts:18,68, leído) |
| molde/ | numero, canvas-falso, letras-numero | NO: `numero.ts` lo citan `valorNumerico` (universal-engine.ts:2580-2584: "El parseo de texto vive en `molde/numero.ts` (fuente única compartida con respaldos)"); `canvas-falso.ts` lo importan 8 tests; `letras-numero.ts` lo importa `arnes-geometrico.test.ts` |
| dominio/ | percentiles | NO: lo importa `molde/imageproc.ts:7` (`import { percentilesP5P95 } from '../dominio/percentiles'`) |
| qr/ | qr-pixeles, prechequeo-qr | `prechequeo-qr` tiene test propio; consumo runtime → NO REVISADO (ver §8) |
| workers/ | capa0-qr.worker | worker construido por `scripts/build-capa0-worker.mjs` (listado) |
| core/ | image-modes | consumo runtime → NO REVISADO (ver §8) |

**Veredicto del mapa de exports:** sin export huérfano roto. La frontera documentada en `src/index.ts` ("el barrel es LIGERO a propósito… las primitivas pesadas siguen disponibles SOLO por subpaths") se cumple tal cual está escrito. Observación Info: el barrel re-exporta `esMoldeUniversal` y `erroresMolde` desde `./contract/contrato` (src/index.ts:17-21), que a su vez los re-exporta de `molde/universal-types` (contrato.ts:20) — la duda del handoff F1 ("esMoldeUniversal no apareció como export") se resuelve: **existe, vive en universal-types.ts:1217 y viaja por dos rutas**.

---

## 2. Contrato del molde `.molde.json` (paso 2 del plan)

### 2.1 Cómo se construye el sobre y se calcula/verifica el checksum

`sobre.ts` (leído completo, 70 líneas). Claves verificadas de F0/F1 confirman sus líneas: `crearSobreMolde` = **sobre.ts:42** y `verificarSobreMolde` = **sobre.ts:59** (cita literal):

```ts
// sobre.ts:41-52
/** Crea el sobre firmado. null sin crypto.subtle (no inventa checksum). */
export async function crearSobreMolde(molde: MoldeUniversal): Promise<SobreMolde | null> {
  const checksum = await checksumDeMolde(molde);
  if (!checksum) return null;
  return { tipo: 'universal', version: molde.version, nombre: molde.nombre, checksum, molde };
}
```

El checksum es **SHA-256 hex de `JSON.stringify(molde)`** (sobre.ts:37-39 → `core/hash.ts:29-31 sha256HexDeTexto`). `hash.ts` (leído completo): WebCrypto puro; **`null` sin `crypto.subtle`** — "jamás inventa un hash" (hash.ts:4-5).

`verificarSobreMolde` (sobre.ts:59-70): recalcula y compara case-insensitive; sin crypto → `{ ok:false, motivo:'sin_crypto' }`; checksum distinto → `'checksum_invalido'`. El comentario de cabecera (sobre.ts:8-10) declara la filosofía: "sin crypto.subtle la verificación FALLA (jamás acepta un sobre sin verificar)".

### 2.2 Qué validan las guardas

Dos capas:

1. **Estructural (`molde/universal-types.ts`)** — `esMoldeUniversal` (:1217-1306) y `erroresMolde` (:1312-1426+). Validan: `tipo==='universal'`, `nombre` string, `campos` array; por campo: `id`/`etiqueta` strings, `pagina` entero ≥1, `zona` rect finito, `umbral` finito ∈[0,1] (o herencia del tipo — universal-types.ts:1252-1258, "jamás un default silencioso en tinta", :1356), `anclas` 2..6 (`MAX_ANCLAS_VOTO=6`, :178), `ancla.texto` no vacío para `ancla_relativa`/`ancla_relacional`, `zona_busqueda` obligatoria para relacional ("sin faro NO hay búsqueda (nunca global)", :1416), `rescate_ancla` solo en relacional (:1298-1299), `schemaVersion` entero ≤ `SCHEMA_VERSION_MOLDE=1` con rechazo del molde "DEL FUTURO" (:1327-1330), y validadores de grupos/herencia/huella/fixtures/layout/identificacion/respaldos (:1334-1340).

2. **De contrato de nivel superior (`src/contract/contrato.ts`)** — `CLAVES_TOP_LEVEL` = **contrato.ts:24** (10 claves, `as const`) y `erroresContrato` = **contrato.ts:44-55**:

```ts
// contrato.ts:44-55
export function erroresContrato(obj: unknown): string[] {
  const errores = erroresMolde(obj);
  if (typeof obj !== 'object' || obj === null) return errores;
  const m = obj as Record<string, unknown>;
  if (typeof m.version !== 'string' || !SEMVER.test(m.version)) {
    errores.push('version debe ser semver (por ejemplo "3.2.0")');
  }
  if (Array.isArray(m.campos) && m.campos.length === 0) {
    errores.push('campos no puede estar vacío: un molde sin campos no valida nada');
  }
  return errores;
}
```

### 2.3 ¿Puede un molde corrupto/truncado pasar la guarda?

Respuesta por vías (verificadas con el repro `f2-repro-contrato-guarda.ts`, ejecutado):

- **Truncado a nivel bytes** (JSON ilegible): `JSON.parse` falla → rechazado. El importador real de Tamiz (`apps/tamiz/src/lib/documento/molde/importar.ts:70-77`, leído) captura el error y devuelve `JSON ilegible: …`.
- **Alterado dentro de un sobre con checksum**: el SHA-256 no coincide → `checksum_invalido`. El propio test golden lo cubre (contrato.test.ts:146-156, "detecta alteración del cuerpo").
- **JSON válido pero con estructura inválida**: `esMoldeUniversal` lo rechaza con mensajes accionables (importar.ts:130-132).
- **El hueco real**: el importador de Tamiz **no llama `erroresContrato`** — importa solo `esMoldeUniversal`/`erroresMolde` (importar.ts:21-25). Un molde plano (sin sobre) con `version` no-semver o `campos: []` **pasa la importación**. Esto es el hallazgo **F2-001** (§9), reproducido con la función real de Tamiz:

```
--- B. Importación REAL de Tamiz (importarMoldeDesdeTexto) ---
version NO-semver ("tres"): ok=true (IMPORTADO SIN AVISO)
version NUMÉRICA (42): ok=true (IMPORTADO SIN AVISO)
campos: [] (vacío): ok=true (IMPORTADO SIN AVISO)
```

Nota: un molde **corrupto-consistente** (checksum recalculado por quien lo altera) también pasa — el checksum es integridad, no firma: cualquiera puede recomputar SHA-256 (`crearSobreMolde` no lleva clave). No es bug sino límite de diseño del protocolo (el propio sobre.ts:1 lo llama "checksum", no firma); se registra como observación para F6 (modelo de amenaza).

### 2.4 ¿Qué pasa si el `version` del molde no coincide?

- `esMoldeUniversal`/`erroresMolde` **no miran `version` para nada** (grep de ambas funciones: ninguna referencia a `m.version`). Un molde con `version:'tres'` o `version:42` es estructuralmente válido (`esMoldeUniversal=true`, repro §A).
- `erroresContrato` exige semver pero **no compara contra `MOLDE_UNIVERSAL_VERSION='3.6.0'`** (universal-types.ts:748). La retrocompatibilidad es explícita: contrato.ts:40-42 "Aditiva: todo molde que pase erroresMolde y sea semver con campos no vacíos pasa erroresContrato (retrocompatible v1.x+)", y los fixtures golden lo prueban con moldes v1.3.x, v2.0.0 y v4.0.0 (contrato.test.ts:19, 28, 36). El test `las guardas son ADITIVAS` (contrato.test.ts:110-118) afirma literalmente `expect(esMoldeUniversal(malaVersion)).toBe(true); // el motor aún lo acepta`.
- La única clave de futuro-proofing es `schemaVersion` (rechazo si > 1). **Conclusión:** el `version` del molde es metadato informativo; ningún código del paquete lo compara con la versión del motor. Sin bug, pero combinado con F2-001 (Tamiz ni siquiera exige semver) la versión queda sin guarda en el consumidor real.

### 2.5 Sobre: qué NO cubre el checksum

El checksum firma solo `sobre.molde`. Los campos `sobre.version`, `sobre.nombre` y `sobre.tipo` viajan **fuera** del hash (sobre.ts:45-51). Repro ejecutado:

```
--- C. Sobre con version/nombre ALTERADOS (checksum intacto) ---
verificarSobreMolde(sobre con version/nombre alterados): {"ok":true,"checksum":"3900177c…"}
```

Impacto contenido: el importador de Tamiz usa únicamente `sobre.molde` (importar.ts:104 `cuerpo = sobre.molde`), ignora `sobre.version`/`nombre`, y además exige `esSobreConMolde` que `checksum` sea string no vacío y `molde` objeto (sobre.ts:25-34) — sin validar `tipo==='universal'`. Hallazgo **F2-002** (Bajo).

### 2.6 Qué garantizan los fixtures golden (`src/contract/__fixtures__/`, 5 archivos)

Listados en esta sesión: `comprobante_entrega.molde.json`, `comprobante_entrega_v2.molde.json`, `e14_acta.molde.json`, `e26_acta_parcial.molde.json`, `recibo_pago.molde.json`. Los tests `contrato.test.ts` + `contrato-aditivo.test.ts` garantizan:

1. Los moldes vivos pasan validador y guardas (v4.0.0, v2.0.0, v1.3.x — retrocompatibilidad).
2. **El checksum publicado es un valor fijado**: comprobante_v2 → `48417f9b2e5e8f748af1e0d61e58225a69d48929f3e2a5aad61a3dd97b9fc47b` (contrato.test.ts:61-65) y recibo_pago → `3496ddcf…485` (:88). El comentario (:56-60) explica que sin esta aserción "cualquiera puede mover una cota y dejar los documentos afirmando un checksum que ya no existe".
3. Round-trip del sobre, detección de alteración, aceptación de checksum en mayúsculas (contrato.test.ts:122-163).
4. **Cero memoria de documento** (regla 6): `vocabDeRotulos(molde,1)` sin datos variables y `votosRef` todos dentro del vocabulario (contrato.test.ts:67-75, 91-102); para recibo además `Object.keys(ref) = ['pagina','votosRef']` — sin punteros de la máquina de autoría (:101).
5. Contrato aditivo v3.4.0: claves nuevas validadas con errores accionables (contrato-aditivo.test.ts:54-131: modo/radio de extracción, identificación con exclusividad real, respaldos con origen/destino/circular/ids duplicados).

---

## 3. Motor universal v3 (paso 3 del plan): flujo, veredictos y OCR vacío/parcial

### 3.1 Flujo de evaluación (entrada → gate → veredicto), con citas

Punto de entrada único: `evaluarDocumentoUniversal(canvases, molde, nombreArchivo, onProgreso?, renderMs?, opts?)` — **universal-engine.ts:4797**. Firma verificada; los `opts` documentan cada paso apagable (previews, lineas reutilizadas del router, cajasLayout DLA, arnes, rescatePresupuesto, htrConfDictamen, segundoPaseBanda, canvasesBw, refPaginas, recortes, sondeoOrientacion, rubrica, encuadre, medicionBruta — :4814-4890).

Flujo por página (:4916-5196), en orden real verificado leyendo el bloque completo:

1. **OCR** (:4924-4931): página 1 reutiliza las líneas del router si el host las pasó; si no, `proveedorOcr().ocrLines(canvas)`.
2. **Gate de identificación/orientación** (:4941-4999): si el vocabulario de anclas/rótulos del molde da **0 hits**, sondeo de orientación de 4 vientos (90/180/270, una pasada OCR extra por ángulo, corta al leer todo). Si no rota y la página ≥2 → `paginasEquivocadas` (:4998). El conteo se hace con `contarAnclas` (:5354-5373, umbral `ANCLA_SCORE_MIN=0.72`, :487).
3. **Por campo** (:5019-5030): `evaluarCampo` (:2071) → `resolverRectCampo` (:1334; dentro: zona_fija = rect de plantilla / ancla_relativa = buscar ancla y offset / ancla_relacional = faro + relación, `resolverRectRelacional` :1037) → lectura `textoEnRect` (:1918) → limpiado → patrón → **`dictaminarCampo`** (:2043-2069) → `endurecerFallbackNoVerificado` (:5028). Rescate de ancla sobre mapa OCR anti-tachón perezoso (:5011-5018, "documento limpio: costo 0").
4. **Segundo pase de banda fina** (:5037-5089, default ON; solo si `decidirBandaFina` dispara; "El segundo pase es ADITIVO: su fallo jamás cambia el resultado", :5085-5086).
5. **Arnés geométrico** (:5097-5109): re-ubica por proyección afín campos con ancla fallida; `proyectarPorArnes` (:3589).
6. **Escalón de tinta** (:5134-5151): "La escalera aprobada es: ancla → arnés → tinta" (:5112-5113); con `documento_no_identificado` "el escalón publica candidatos y jamás cierra OK" (:5113-5114).
7. **Encuadre visual** (:5157-5160): "NO toca `rect`, ni `ratio`, ni el veredicto" (:5152-5154).
8. **Colisiones de rects** (:5163): `marcarColisiones` con `IOU_COLISION=0.8` (:2941) — "DOS campos que miran el mismo pedazo de papel es la firma del falso positivo" (:5161-5162).
9. **Grupos** (:5168-5170) y **Regla 7** (:5172): `endurecerLecturaInferida` — "ningún 'ok' sobrevive si su lectura fue inferida".
10. Marcado de página no identificada (:5174-5183, bandera `anclas_de_la_pagina_ausentes`).
11. Post-loop: páginas equivalentes (:5200-5208), campos de páginas inexistentes como `no_encontrado`+`pagina_faltante` (:5218-5236), **respaldos ANTES de validaciones** (:5241-5245 "RESPALDOS declarados por el molde ANTES de las validaciones"), `evaluarValidaciones` (:5246), democión por validación fallida con el caso `ok:null` documentado (:5258-5273: "un operando ilegible NO impone un veredicto sobre el campo que SÍ se leyó bien"), `endurecerRescateSinCorroborar` (:5277), métricas (:5279-5306) y salida (:5324-5344).

### 3.2 Condiciones de cada veredicto de campo

`dictaminarCampo` (universal-engine.ts:2043-2069, leído completo):

- Obligatorio con `conf===null || conf<0.5` → `requiere_revision` (:2050-2052).
- Banderas `relacion_ambigua` o `valor_es_rotulo` → `requiere_revision` (:2053-2058).
- HTR obligatorio: solo `ok` con `htrConfDictamen` configurado y conf ≥ umbral (bandera `htr_conf_alta`, :2059-2066); "null = regla histórica: htr obligatorio siempre a revisión" (:4831-4833).
- Todo lo demás → `ok` (:2068).

Antes del dictamen (evaluarCampo, :2512-2556): sin valor → `no_encontrado` con banderas honestas; patrón incumplido → `patron_no_cumple` y obligatorio → `requiere_revision` (:2520-2525); `confBaja` → bandera `conf_baja` (:2518-2519); manuscrito → `htr_manual` (:2546).

Endurecedores posteriores (leídos completos): `endurecerFallbackNoVerificado` (:2955-3012 — demueve `ok` por `fallback_no_verificado`/`ancla_sin_geometria`/`lectura_degenerada`; opcional honesto → `no_encontrado`, obligatorio → `requiere_revision`, :3011), `endurecerRescateSinCorroborar` (:3037-3054 — el rescate fuera del faro exige respaldo/validación independiente; "la corroboración es EVIDENCIA INDEPENDIENTE… no de que existe en la página", :3024-3027), `endurecerLecturaInferida` (:3111+, `BANDERAS_INFERIDAS` :3079-3088).

### 3.3 `statusDeScore` y UMBRAL_ADMISIBLE_SCORE=8.5 — la pregunta del plan

`dominio/types.ts` (leído :302-421 y :1-30). Constante y función (**types.ts:413-421**, cita literal):

```ts
/**
 * Status por score (escala del mantenedor 0..10): ≥ UMBRAL_ADMISIBLE → OPTIMA,
 * ≥ UMBRAL_RECHAZO_SCORE → ADVERTENCIA, si no RECHAZADA.
 */
export const UMBRAL_ADMISIBLE_SCORE = 8.5;

export function statusDeScore(score: number): ActaStatus {
  if (score >= UMBRAL_ADMISIBLE_SCORE) return "OPTIMA";
  return "ADVERTENCIA";
}
```

Repro ejecutado (`f2-repro-status-de-score.ts`): `statusDeScore(0)→ADVERTENCIA`, `(6.4)→ADVERTENCIA`, `(8.5)→OPTIMA`. **La función jamás devuelve `RECHAZADA`** y `UMBRAL_RECHAZO_SCORE` no existe en scanner-core (grep en todo el repo: solo `apps/tamiz/src/lib/documento/politica/umbrales.ts:5` y su consumidor `real-core-bridge.ts`). La respuesta a "¿qué pasa entre 8.5 y el umbral de rechazo?": esa banda (6.5–8.4) la divide **el puente de Tamiz**, no el paquete — `real-core-bridge.ts:498-500` (`if (score >= UMBRAL_RECHAZO_SCORE) { … return { status: statusDeScore(score), … } }`) y por debajo rechaza o escala a revisión según intentos (:505-519). El docstring del paquete describe un contrato de 3 ramas que la función no implementa → hallazgo **F2-003**.

También en dominio: `senal-lectura.ts:26` define `PISO_LECTURA_FUERTE = 8.5` (misma escala, otro concepto — cita: "lectura fuerte = documento útil; banca por encima de ADVERTENCIA") y `TECHO_LECTURA_DEBIL = 5.9` (:30). El 8.5 aparece así dos veces en el paquete con nombres distintos (Info, sin contradicción de valores).

### 3.4 Manejo de OCR vacío/parcial (verificado por lectura)

- **Vacío**: sin líneas → anclas 0 hits → sondeo de orientación (§3.1.2) → si sigue 0: `noIdentificado` y bandera `anclas_de_la_pagina_ausentes` en TODOS los campos de la página (:5174-5183); el motivo del documento se llena con lo buscado y las rotaciones probadas (:5308-5322, "hay que poder DECIR por qué").
- **Campo con valor pero ruido**: `ocrTextIsValid` (core/ocr.ts:5-10, "al menos 8 caracteres alfanuméricos") alimenta el detector de `lectura_degenerada` (:2962-2974, "1-2 caracteres ruido de OCR… el score premia el ruido").
- **Valor sin confianza reportada**: bandera `sin_confianza_ocr` (:2414: `if (valorFinal && confFinal === null) base.banderas.push('sin_confianza_ocr')`).
- **Parcial**: validación con operando ilegible → `ok:null` "NO EVALUABLE" que no demueve lecturas buenas (:5258-5273); respaldo sustituye solo si falta y corrobora dejando bandera (:5241-5245).
- El umbral de lectura fuerte/debil del gate OCR vive en Tamiz (no en este paquete): `senal-lectura.ts` es "PURO… consume el texto YA leído por el pipeline" (:9-10).

### 3.5 Pistas de F0/F1 re-verificadas (líneas actuales, no las históricas)

| Pista heredada | Valor citado entonces | Verificado HOY en esta sesión |
|---|---|---|
| `crearSobreMolde` sobre.ts:42 | :42 | ✅ exacto |
| `verificarSobreMolde` sobre.ts:59 | :59 | ✅ exacto |
| `CLAVES_TOP_LEVEL` contrato.ts:24 | :24 | ✅ exacto |
| `erroresContrato` contrato.ts:44 | :44 | ✅ exacto |
| `BANDERAS_NO_LECTURA` = 9 (veredicto-campo.ts:50-60) | 9 | ✅ exacto: 9 strings (:50-60) |
| `nuncaOk`:210 / `lecturaVerificada`:216 / `motivosContraOk`:203 | :203/:210/:216 | ✅ exacto |
| `UMBRAL_ADMISIBLE_SCORE` types.ts:416 | :416 | ✅ exacto |
| `MOLDE_UNIVERSAL_VERSION` universal-types.ts:748 | '3.6.0' | ✅ exacto |
| IoU ×4: banda-fina.ts:159, geom.ts:22, engine IOU_COLISION:2126, worker.ts:429 | — | ✅ módulos correctos, **2 líneas caducadas**: banda-fina.ts:159 ✅, geom.ts:22 ✅, worker.ts:429 ✅; `IOU_COLISION=0.8` hoy en **universal-engine.ts:2941** (no :2126) |
| MESES respaldos.ts:93 vs engine:1949 | — | ✅ duplicación real, **línea caducada**: `MESES` (array abreviado) hoy en **universal-engine.ts:2723-2726**; Record con `setiembre` en respaldos.ts:93-96 |

---

## 4. Matemática (paso 4 del plan)

### 4.1 `molde/homografia.ts` (leído completo, 347 líneas)

- `resolverHomografia` (:23-43) construye el sistema 8×8 y lo resuelve con `gauss8` (:46-76) con pivoteo parcial y **rechazo explícito de degenerados**: `if (Math.abs(A[piv][col]) < 1e-12) throw new Error('Homografía degenerada (puntos colineales o repetidos)')` (:54-55).
- `aplicarHomografia` (:79-82) **no protege el denominador**: `const d = H[6]*x + H[7]*y + 1; return { x: (…)/d, y: (…)/d }` — con `d→0` produce ±Infinity/NaN. En `warpPerspectiva` el punto se clampea (`Math.min(w-1.001, Math.max(0, p.x-0.5))` :145-146); con NaN el clamp devuelve NaN y el índice `sd[NaN]` es `undefined` → el píxel sale NaN y la escritura final `od[o+c] = v<0?0:v>255?255:v` deja NaN (putImageData lo trata como 0). No encontré llamador que llegue a `d=0` con quads de documento reales (el mapeo rect→quad interno de `warpPerspectiva` parte de esquinas dentro del canvas); riesgo teórico → **Baja confianza, no hallazgo formal**.
- `warpPerspectiva` (:111-169): guarda de alto de salida `anchoMedio > 0 ? altoMedio/anchoMedio : 1` (:124) — sin div/0. Muestreo bilineal con clamp de coordenadas.
- `ajustarAfin` (:294-324) + `gauss3` (:332-347): devuelve `null` si <3 pares, matriz singular, o pesos todos ≤0 — degradación honesta sin throw.
- **Hallazgo F2-005**: el throw de degenerados es la vía de escape SÓLO para no-finitos está blindada. Cadena reproducida (§9): quad finito 4-colineal → `sanearQuad` no lo sanea (guarda §B cubre "coordenadas NO finitas", quad-guardas.ts:20-29) → `quadSesgado=true` → la ruta de `core/image-processor.ts:977` llama `warpPerspectiva` → `resolverHomografia` **lanza**, y ese bloque (:968-993) **no tiene try/catch** (verificado leyendo `processImage` :931-1061 completa: solo `processImagePrecise` devuelve `null` en su catch interno :924-928).

### 4.2 `molde/imageproc.ts` (leído completo, 473 líneas)

- `inkRatio` (:236-273) y `medidaCelda` (:316-355): guardas de zona vacía `if (zw <= 0 || zh <= 0) return 0` (:249, :330); recorte clampeado a los límites del bin; divisiones sobre `crop.length` garantizado >0 tras la guarda. Sin división por cero alcanzable.
- `adaptiveThresholdInv` (:86-103): binarización gaussiana invertida con réplica de bordes (:44-67); kernel con `sigma` idéntica a cv2 documentada (:69-71).
- `otsuThreshold` (:358-383): protege clases vacías (`wB===0 continue`, `wF===0 break`) y default `thr=127`.
- `fraccionNegro` (:285-290): `if (!gray.length) return 0`.
- `canvasRealce` (:408-449): estiramiento p5-p95 — la división `((d[p]-p5)*255)/span` (:420) está protegida **en la fuente**: `percentilesP5P95` devuelve `span: Math.max(8, p95-p5)` (dominio/percentiles.ts:9-32, leído completo; su docstring: "una imagen casi plana daría p95-p5 = 0 y dividiría por cero").
- `opening1D` (:116-162): deque monótono con ventanas centradas; `k` siempre impar ≥21 desde `binarizeNoLines` (:172 `Math.max(20, …) | 1`).
- `PISO_NO_PAPEL = 0.5` (:307): **umbral con fuente medida** — el comentario (:292-306) documenta el banco de 13 cajas de firma con rangos medidos (0,000–0,081 papel vs 0,553–1,000 sombra) y señala el script `scripts/medir-tinta-firmas.ts` para re-medir. Es el ejemplo de umbra CON procedencia.

### 4.3 Umbrales mágicos: inventario con y sin fuente (muestreo del motor, no exhaustivo)

| Umbral | Ubicación (línea actual) | Fuente documentada en el propio código |
|---|---|---|
| `ANCLA_SCORE_MIN = 0.72` | universal-engine.ts:487 | Comentario de contexto (:483-494, leído) sin medición explícita — sin fuente numérica |
| `ANCLA_TEXUAL_PERFECTO_MIN = 0.999` | :495 | sin medición citada |
| `IOU_COLISION = 0.8` | :2941 | ✅ con caso medido: "Frankfurt J1≡J3 midieron el mismo pedazo de papel pixel a pixel; IoU = 1" (:2938-2940) |
| `CONF_MIN = 0.5` | veredicto-campo.ts:31 | ✅ inventario de 8 literales históricos con líneas (hoy caducadas → F2-010) |
| `ARNES_ANCLAS_MIN=3 / VOTO_TOL=0.02 / CONF_PROY_MIN=0.8 / TEXTO_CONF_MIN=0.7 / RESCATE_MARGEN=0.02 / DESPLAZAMIENTO_MIN=0.02` | :3173-3186 | declarados como constantes nombradas; VOTO_CONSENSO_DIST=0.02 y MAX_ANCLAS_VOTO=6 en universal-types.ts:174-178 |
| `RESCATE_FILA_HOLGURA=0.75`, `ANCLA_TEXUAL_DESPLAZAMIENTO_MAX=0.3`, `ANCLA_COLUMNA_DX_MAX=0.1`, `RADIO_DESAMBIGUACION=0.3`, `FARO_MARGEN=0.01` | :519, :531, :541, :546, :766 | sin medición citada (constantes nombradas) |
| `SUMA_EPS_REL = 1e-9` | :2574 | ✅ con medición: "eso volvía «no cuadra» a ~21,6% de las sumas" (:2566-2569) |
| `TECHO_RUIDO = 0.02` | :5568 | (solo visto en el grep de exports; contenido NO REVISADO) |
| `PISO_NO_PAPEL = 0.5` | imageproc.ts:307 | ✅ banco medido de 13 cajas |

---

## 5. Los 6 `ActaStatus` rastreados en TODO el repo (paso 5 del plan)

Definición (dominio/types.ts:10-16, leída):

```ts
export type ActaStatus =
  | "OPTIMA" | "ADVERTENCIA" | "RECHAZADA"
  | "EN_REVISION_HUMANA" | "ENVIADA" | "DUPLICADA";
```

Metodología: `grep -rn "<estado>" --include="*.ts" --include="*.tsx" apps packages tests scripts` (excluido node_modules). Conteos brutos (R2): OPTIMA 31 · ADVERTENCIA 73 · RECHAZADA 104 · EN_REVISION_HUMANA 47 · ENVIADA 41 · **DUPLICADA 9**. Productores/consumidores verificados leyendo los puntos citados:

| Estado | Productor (quién lo estampa) | Consumidores principales |
|---|---|---|
| `OPTIMA` | Tamiz `real-core-bridge.ts:500` vía `statusDeScore(score)` (score ≥ 8.5 + clasificación AUTO, :498-500) | TopBar.tsx:45,82; ReviewView.tsx:787,1350; ActasView.tsx:227,244 |
| `ADVERTENCIA` | Mismo `statusDeScore` (score 6.5–8.4) :500; Tamiz `store/envio.ts:420` (re-envío tras edición) | checklist.ts:325; TopBar.tsx:51; ReviewView.tsx:763,1387; ActasView.tsx:242; AyudaOverlay.tsx:105 |
| `RECHAZADA` | Tamiz `real-core-bridge.ts:180,390,519` (score < 6.5 con intentos restantes, y rutas de error de pipeline) | checklist.ts:324; TopBar.tsx:61,79; ReviewView.tsx:586,741; envio.ts:352,382 |
| `EN_REVISION_HUMANA` | Tamiz `real-core-bridge.ts:505,511` (clasificación SUGERIDA/MANUAL, o calidad insuficiente al agotar intentos); `store/envio.ts:390` | checklist.ts:325; TopBar.tsx:52; ReviewView.tsx:1032,1459; ActasView.tsx:226 |
| `ENVIADA` | Tamiz `store/index.ts:106,513-522` (`registrarEnvio`) y `store/edicion.ts:135` | jornada.ts:268; TopBar.tsx:44; ReviewView.tsx:787,1367 |
| `DUPLICADA` | **NINGUNO en el repo** (ver abajo) | jornada.ts:268 (check defensivo `status === "DUPLICADA"`); test tamiz auto-guardado.test.ts:279 |

**Estado sin dueño: `DUPLICADA`.** En los 9 matches no hay ninguna asignación `status: "DUPLICADA"` ni `"DUPLICADA"` como valor de retorno de productor. El propio repo lo documenta: jornada.ts:262-263 (leído): *"DUPLICADA (gemela copiada — su foto ES la de la original). HOY solo ENVIADA es alcanzable en este slot: DUPLICADA es concepto del runner"*; TopBar.tsx:38: *"C-26 — dead code fuera: el case «DUPLICADA» se retiró (SOLO lo estampaba…"*. Es un estado vivo en el tipo del contrato (scanner-core) pero muerto en los dos productores que existen hoy → hallazgo **F2-006** (Bajo: contract surface sin dueño, con justificación interna).

Nota de frontera: el `Acta.status` del gate (OPTIMA/ADVERTENCIA/RECHAZADA/EN_REVISION_HUMANA) lo produce **Tamiz**, no el motor — el motor produce `ResultadoUniversal` (ok/requiere_revision/no_encontrado por campo + score %). El pipeline del molde produce además veredictos `VeredictoMolde` en `enrutamiento.ts:304+` (`veredictoDeResumen`).

---

## 6. Calidad: duplicaciones, consistencia y deuda visible

- **4 implementaciones de IoU** (claim de AGENTS.md re-verificado con líneas actuales): `universal-engine.ts:2928-2936` (RectNorm, protege union≤0 → 0), `molde/banda-fina.ts:159` (bbox [x0,y0,x1,y1]), `packages/layout-core/src/geom.ts:22`, `packages/dla-onnx/src/worker.ts:429` ({x,y,w,h}). El claim del AGENTS.md del repo es correcto en módulos; dos de sus números de línea caducaron (2126→2941). Además existe una **5ª matemática de homografía duplicada** en el worker canvas: `workers/fallback-canvas.ts:83 resolverHomografiaDstASrc` (solo vista en grep; contenido NO REVISADO). → hallazgo **F2-007** (Bajo).
- **Tabla de meses duplicada**: `respaldos.ts:93-96` (Record con `setiembre: 9`) y `universal-engine.ts:2723-2726` (array abreviado + alias `'set'` en :2731). Dos parsers de fecha que comparten dominio pero no código → incluido en **F2-007**.
- **Tratamientos de `conf===null` inconsistentes** — el propio paquete lo declara y hoy sigue igual: veredicto-campo.ts:21-30 documenta "tres tratamientos distintos del null" con 8 literales `0.5`; verificado HOY: estricto (`confFinal === null || confFinal < 0.5`) en :2050, :2431, :2488, :2518; **`"conf ?? 1"` (null tratado como confianza MÁXIMA)** en :2974 dentro de `endurecerFallbackNoVerificado`. La cita de líneas del comentario caducó (habla de :1346…:2742; hoy :2050…:2974) → hallazgo **F2-010** (Bajo; el paquete dice "unificar los tratamientos cambia salidas y va en la fase de motor, con conteo delante" :26-28 — deuda autodeclarada, no corregida, R12).
- **`PATRON_CABECERA`** (dominio/clasificador.ts:42, `/E[\s.-]?14|ELECTORA[LN]|ESCUTINIO/i`) **no matchea la escritura correcta "ESCRUTINIO"** (con R). Repro ejecutado: `ESCRUTINIO → false`, `ESCUTINIO → true`. El propio código acota el daño ("traza/log — el gate NO decide solo con esto", :41; afecta `parciales.cabecera` en `clasificarDesdeOcr:107,123`). → hallazgo **F2-008** (Bajo).
- **Comentario con caracteres chinos** en `src/contract/contrato.test.ts:26`: "El gate de隐私/rotularía vive en…" (leído en esta sesión). glitches de encoding en doc de contrato → hallazgo **F2-009** (Info).
- **Shim de Studio correcto**: `apps/molde-studio/src/lib/molde/universal-types.ts` (8 líneas, leído) es un shim `export * from '@molde-suite/scanner-core/molde/universal-types'` — Studio valida con el MISMO validador del paquete (API routes: `route.ts:28` / `[id]/route.ts:36`), no una copia. Sin hallazgo.

---

## 7. Tests: mapa módulo↔test del paquete (paso 7 del plan)

Suite: **388 pass / 0 fail / 27 files / 1484 expect** (salida literal §0). Los 27 archivos de test y a quién cubren (mapa construido con grep de imports de cada test, comandos en sesión):

| Test | Módulo(s) que ejercita |
|---|---|
| molde/arnes-geometrico.test.ts | universal-engine (proyectarPorArnes/votos), homografia (`ajustarAfin`), letras-numero, universal-types |
| molde/banda-fina.test.ts | banda-fina.ts (adyacente) + universal-types |
| molde/banda-linea-rotulo.test.ts | universal-engine (finBandaLineaDelRotulo), universal-types, ocr-tipos |
| molde/dictamen-htr.test.ts | universal-engine (`dictaminarCampo`) |
| molde/encuadre.test.ts | universal-engine (escalaDeEncuadre/aplicarEncuadreVisual), canvas-falso |
| molde/escala-ocr.test.ts | escala-ocr.ts (adyacente) |
| molde/extraccion-relacional.test.ts | universal-engine (resolverRectRelacional), universal-types, ocr-tipos |
| molde/fondo-papel.test.ts | universal-engine (aplicarEscalonTinta), imageproc (`PISO_NO_PAPEL`), canvas-falso |
| molde/identificacion-impresos.test.ts | universal-engine + identificacion-molde.ts |
| molde/medicion-rect.test.ts | universal-engine (aplicarEscalonTinta), imageproc (`fraccionNegro`), canvas-falso |
| molde/numero.test.ts | numero.ts (adyacente) + universal-engine/universal-types |
| molde/ocr-pagina.test.ts | ocr-pagina.ts (adyacente) + canvas-falso |
| molde/orientacion.test.ts | universal-engine (sondeo de orientación), canvas-falso |
| molde/recorte-tinta-bw.test.ts | universal-engine (fuenteParaTinta/campoEsDeTinta), canvas-falso |
| molde/regla7-inferencia.test.ts | universal-engine (endurecerLecturaInferida + evaluarDocumentoUniversal) |
| molde/rescate-ancla.test.ts | universal-engine (rescatarAnclaPorTexto/arnés) |
| molde/respaldos.test.ts | respaldos.ts (adyacente) |
| molde/rubrica.test.ts | rubrica.ts (adyacente) + canvas-falso |
| molde/sospecha-dato.test.ts | universal-engine (`sospechaDeDatoVariable`) |
| molde/valores-leidos.test.ts | valores-leidos.ts (adyacente) |
| molde/veredicto-campo.test.ts | veredicto-campo.ts (adyacente) + universal-engine |
| molde/votos-ref-anclas.test.ts | universal-engine (votosAnclasRef/votosDesdeReferencia), texto.ts |
| core/canvas-imagen.test.ts | canvas-imagen.ts (adyacente) |
| core/cuadre.test.ts | cuadre.ts (adyacente) |
| qr/prechequeo-qr.test.ts | prechequeo-qr.ts (adyacente) |
| src/contract/contrato.test.ts | contrato.ts + sobre.ts + universal-engine (`vocabDeRotulos`) |
| src/contract/contrato-aditivo.test.ts | contrato.ts (guardas aditivas) |
| (raíz) tests/fases-v330.test.ts, tests/g11-valor-es-rotulo.test.ts | universal-engine/universal-types/ocr-tipos/valor-relacional/obs-base-tipos/core-types/conversion-types (cobertura externa al paquete) |
| (apps) tamiz tests: procesada-no-vacia, filtros-paridad, visor-cache-revision, molde-sin-autoria, regla-de-oro-post-edicion, portados, visor-conversion | homografia, quad-guardas, image-processor, fallback-canvas, hash, sobre, src/index, dominio/senal-lectura, dominio/bridge, conversion/{lectura,index} |
| (apps) studio tests: escala-motor, ocr-geometria, veredicto-campo, votos-referencia | escala-ocr, core/ocr, ocr-tipos, veredicto-campo, universal-types |

**Hallazgo F2-011 (Medio, calidad):** con test adyacente cubren solo **12 de 68** módulos no-test. Computando TODOS los tests del repo (paquete + `tests/` raíz + `apps/*/tests`, grep por módulo ejecutado en esta sesión): 25 módulos reciben cobertura indirecta y **31 no aparecen importados por NINGÚN test del repo**: `obs-base/{buffer,eventos-lectura,config,breadcrumbs,digest,identidad}` (6), `molde/{marca,perfil,tabla-imagen,presentacion,ocr-mapeo,tabla-detect}` (6), `dominio/{image-utils,logger,entorno,clasificador,percentiles}` (5), `qr/{capa0-qr.client,qr-pixeles,identidad-qr}` (3), `workers/capa0-qr.worker` (1), `core/{image-modes,calidad,detector-client}` (3), `conversion/{serializar,exportHtml,tablas,md5,html,md,recortes}` (7). Los críticos `core/image-processor`, `core/quad-guardas`, `core/hash`, `src/contract/sobre` SÍ tienen referencia de test (vía Tamiz: procesada-no-vacia, filtros-paridad, visor-cache-revision, molde-sin-autoria), pero **ninguno tiene test adyacente ni directo dentro del paquete** y su cobertura externa es de integración, no unitaria. Detalle completo en §9.

---

## 8. Análisis por módulo (clasificación obligatoria)

Leyenda: **FONDO** = leído completo o con secciones clave verificadas y hallazgos; **PARCIAL** = propósito + funciones citadas revisadas, resto sin leer; **NO REVISADO** = con motivo.

**dominio/** (DoD: clasificados todos)
| Módulo | Nivel | Nota |
|---|---|---|
| types.ts (421 l.) | FONDO (parcial) | leído :1-30 y :302-421 (ActaStatus, statusDeScore, Acta, HistorialRow, Mesa); resto de interfaces (PaginaActa :100-300) vistas en la lectura parcial del archivo — sin hallazgo, no línea a línea |
| clasificador.ts | FONDO | completo; F2-008 (PATRON_CABECERA) |
| bridge.ts | FONDO | completo — solo interfaz E14Bridge (contrato D8) |
| senal-lectura.ts | FONDO | completo; PISO/TECHO (§3.3) |
| percentiles.ts | FONDO | completo; guarda span (§4.2) |
| entorno.ts | PARCIAL | leído :1-40 (configuración publicBase, sin hallazgo) |
| logger.ts | PARCIAL | leído :1-30 (política de logging y transporte lazy a obs-base) |
| image-utils.ts | PARCIAL | leído :1-50 (encode/memo decode; el resto NO leído) |

**molde/** (DoD: clasificados todos)
| Módulo | Nivel | Nota |
|---|---|---|
| universal-engine.ts (5.790 l.) | FONDO (parcial) | leído completo el flujo principal :4797-5382, dictaminarCampo/evaluarCampo :2043-2557, endurecedores :2955-3110, validaciones :2749-2883, iou :2927-2941, fechas :2707-2746, exportación de símbolos (grep completo de `export`); las ~2.600 líneas restantes (proyectarPorArnes :3589-4157, aplicarEscalonTinta :4157-4442, evaluarGrupos, identificarDocumento :4546, verificarFixture :4735, rescate/ancla-geo detallado) SOLO tocadas por grep → resto declarado no leído línea a línea |
| universal-types.ts (1.781 l.) | FONDO (parcial) | validadores :1217-1430 leídos, constantes :174-520 y :748-778 verificadas por grep/lectura; interfaces de datos :555-1216 recorridas parcialmente |
| homografia.ts | FONDO | completo (F2-005) |
| imageproc.ts | FONDO | completo (§4.2) |
| veredicto-campo.ts | FONDO | completo (F2-004, F2-010) |
| respaldos.ts | PARCIAL | leído :85-105 (MESES) y citado en el flujo :5245; el resto NO leído línea a línea |
| numero.ts, letras-numero.ts, texto.ts, valor-relacional.ts, valores-leidos.ts, identificacion-molde.ts, escala-ocr.ts, ocr-mapeo.ts, ocr-pagina.ts, perfil.ts, presentacion.ts, marca.ts, tabla-detect.ts, tabla-imagen.ts, banda-fina.ts, rubrica.ts, canvas-falso.ts | PARCIAL | cabecera/propósito leído (§7 del entregable) + los puntos citados por el flujo; con test adyacente o indirecto según mapa §7 |
| arnes-geometrico.test.ts etc. | (tests) | 27 archivos: ver mapa §7 |

**src/contract/** — contrato.ts, sobre.ts: FONDO (completos). src/index.ts, conversion/index.ts: FONDO (barrels leídos completos). src/contract/__fixtures__/: garantías auditadas vía tests (§2.6); contenido JSON de los 5 fixtures NO parseado campo a campo en esta sesión (los tests golden citan sus versiones/reglas — F1 ya midió e14=28 reglas/21 campos, e26=42 campos).

**core/** — hash.ts, ocr.ts, types.ts, quad-guardas.ts: FONDO (completos). image-processor.ts: PARCIAL (ruta de proceso :931-1083 leída completa + greps; las 930 líneas iniciales de decodificar/filtros NO leídas línea a línea). calidad.ts, canvas-imagen.ts (solo test adyacente), cuadre.ts (solo test adyacente), image-modes.ts, detector-client.ts: **NO REVISADO** (motivo: capauxiliares del pipeline de imagen/OCR fuera del foco contrato+motor; sin test directo — quedan para F4/F7 con el mapa §7).

**qr/** — identidad-qr.ts, qr-pixeles.ts, capa0-qr.client.ts, prechequeo-qr.ts, vendor/jsQR.js: **NO REVISADO** (motivo: capa QR completa fuera del foco F2; prechequeo tiene test propio; identidad-qr es el 2º archivo mayor de qr y merece revisión propia — handoff F7). workers/ — capa0-qr.worker.ts, fallback-canvas.ts: **NO REVISADO** a fondo (solo verificado que fallback-canvas duplica la homografía en :83 y que `processImageViaFallbackWorker` devuelve null en catch — image-processor.ts:924-928).

**obs-base/** (7 archivos) y **conversion/** (10 archivos): **NO REVISADO** (motivo: observabilidad y conversión datalike; sin ningún test que los importe — mapa §7; conversión = módulo datalab-like con API pública propia `conversion/index.ts`). scripts/ (build de workers .mjs): NO REVISADO (build tooling).

---

## 9. Hallazgos (plantilla §5 completa)

### [F2-001] La guarda de contrato `erroresContrato` no la llama ningún consumidor real: Tamiz importa moldes con `version` no-semver y `campos: []`
- **Severidad:** Medio
- **Área:** contrato
- **Ubicación:** packages/scanner-core/src/contract/contrato.ts:44-55; apps/tamiz/src/lib/documento/molde/importar.ts:21-25,130-132
- **Evidencia:** contrato.ts:51-52 `if (Array.isArray(m.campos) && m.campos.length === 0) { errores.push('campos no puede estar vacío: un molde sin campos no valida nada'); }`. El importador real importa `import { esMoldeUniversal, erroresMolde, type MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';` y valida solo `if (!esMoldeUniversal(cuerpo)) { return { ok: false, errores: erroresMolde(cuerpo) }; }` (importar.ts:130-132). Grep de `erroresContrato` en todo el repo: solo definición, barrel y sus propios tests.
- **Reproducción:** `bun AUDITORIA/repros/f2-repro-contrato-guarda.ts` → `version NO-semver ("tres"): ok=true (IMPORTADO SIN AVISO)` · `campos: [] (vacío): ok=true (IMPORTADO SIN AVISO)` (log en AUDITORIA/repros/f2-repro-contrato-guarda.log).
- **Impacto:** el molde que Tamiz carga puede quedar fuera de la política del contrato declarada (ARCHITECTURE §2-3 presenta las guardas como parte del protocolo Studio→Tamiz): un molde sin campos "no valida nada" pero se importa como válido; el `version` queda sin ninguna guarda (ni semver ni comparación con 3.6.0). El motor con 0 campos produce score 0/total 0 (`score: todos.length ? … : 0`, engine:5329) y `pct_*` null — no revienta, pero el contrato de "molde usable" se debilita.
- **Recomendación:** en `importar.ts` añadir `erroresContrato(cuerpo)` tras `esMoldeUniversal` (o mover la guarda semver/campos a `esMoldeUniversal` con un aviso retrocompatible documentado). Sin implementar (R12).
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-002] El checksum del sobre no cubre `sobre.version` ni `sobre.nombre` (ni valida `tipo`)
- **Severidad:** Bajo
- **Área:** contrato
- **Ubicación:** packages/scanner-core/src/contract/sobre.ts:45-51 (creación), :25-34 (detección), :59-70 (verificación)
- **Evidencia:** `crearSobreMolde` arma `{ tipo, version: molde.version, nombre: molde.nombre, checksum, molde }` y `verificarSobreMolde` recalcula solo `checksumDeMolde(sobre.molde)` (:65). `esSobreConMolde` exige `checksum` string no vacío y `molde` objeto, sin mirar `tipo` (:28-33).
- **Reproducción:** repro F2-001 §C: `verificarSobreMolde(sobre con version/nombre alterados): {"ok":true,"checksum":"3900177c…"}`.
- **Impacto:** la metainformación del sobre puede corromperse/falsificarse sin detecto (el hash solo amarra el cuerpo). Hoy sin efecto en Tamiz (usa `sobre.molde` únicamente, importar.ts:104), pero cualquier consumidor futuro que muestre `sobre.nombre`/`version` confiará en datos no integros.
- **Recomendación:** o incluir `{tipo,version,nombre}` en el material firmado (cambiaría checksums existentes — requiere migración documentada), o validar `sobre.version === sobre.molde.version` en `verificarSobreMolde`.
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-003] `statusDeScore` nunca devuelve RECHAZADA: su docstring documenta un contrato de 3 ramas con `UMBRAL_RECHAZO_SCORE` que no existe en el paquete
- **Severidad:** Bajo
- **Área:** motor · docs
- **Ubicación:** packages/scanner-core/dominio/types.ts:413-421
- **Evidencia:** docstring (cita completa en §3.3) vs cuerpo de 2 ramas (`if (score >= 8.5) return "OPTIMA"; return "ADVERTENCIA";`). Grep `UMBRAL_RECHAZO` en todo el repo: solo `apps/tamiz/.../politica/umbrales.ts:5` (`export const UMBRAL_RECHAZO_SCORE = 6.5;`) y su consumidor `real-core-bridge.ts:115,498,519`.
- **Reproducción:** `bun AUDITORIA/repros/f2-repro-status-de-score.ts` → `statusDeScore(0) → ADVERTENCIA` … `statusDeScore(8.5) → OPTIMA` (log f2-repro-status-de-score.log).
- **Impacto:** un mantenedor que reutilice `statusDeScore` esperando la semántica documentada (3 ramas) obtendrá ADVERTENCIA para score 0; el RECHAZO por score vive repartido en Tamiz y solo por vía del gate de captura (`evaluarGate`), no en la función del paquete.
- **Recomendación:** corregir el docstring (documentar el reparto real: 8.5+ OPTIMA / resto ADVERTENCIA; <6.5 lo decide el gate de Tamiz) o mover el umbral de rechazo al paquete con la firma de 3 ramas.
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-004] La regla 2 del paquete (BANDERAS_NO_LECTURA) no la aplica el motor al puntuar: `ok_count`/`score`/`pct_lectura` cuentan campos `ok` con `conf_baja`/`sin_confianza_ocr`
- **Severidad:** Medio
- **Área:** motor · calidad
- **Ubicación:** packages/scanner-core/molde/universal-engine.ts:2043-2069 (dictaminarCampo), :2518-2519 (conf_baja), :2414 (sin_confianza_ocr), :5282-5288 y :5329 (métricas); molde/veredicto-campo.ts:34-35,50-60
- **Evidencia:** `dictaminarCampo` solo exige conf para obligatorios (:2050 `if (obligatorio && (confFinal === null || confFinal < 0.5)) return { estado: 'requiere_revision' };`) y en :2518-2519 `const confBaja = confFinal === null || confFinal < 0.5; if (confBaja) base.banderas.push('conf_baja');` — el campo opcional queda `estado:'ok'` CON bandera. La regla 2 declarada: "Banderas que anulan la lectura: si alguna está presente, un `estado === 'ok'` es falso" (veredicto-campo.ts:34-35; `conf_baja` y `sin_confianza_ocr` están en la lista :50-60). Las métricas del motor cuentan estado crudo: `const ok = todos.filter((r) => r.estado === 'ok');` (:5282) y `score: todos.length ? Math.round((ok.length / todos.length) * 1000) / 10 : 0` (:5329).
- **Reproducción:** `bun AUDITORIA/repros/f2-repro-dictamen-conf-null.ts` → `obligatorio=false, conf=null → {"estado":"ok"}`; `nuncaOk({estado:"ok", banderas:[conf_baja,sin_confianza_ocr]}) = true`; `lecturaVerificada(mismo campo) = false` (log f2-repro-dictamen-conf-null.log).
- **Impacto:** el score % del resumen (y `pct_lectura`) infla lecturas que el propio paquete define como no verificadas. Atenuación verificada en Tamiz: los OBLIGATORIOS contradictorios van a revisión (`desenlaces.ts:91` `contradictorios: filas.filter((c) => c.obligatorio === true && c.estado === 'ok' && nuncaOk(c))` y `enrutamiento.ts:298-302` "obligatorio declarado `ok` que el predicado de la regla 2 no admite… → EN_REVISION_HUMANA"), y `r.score` solo actúa como piso `UMBRAL_RUTA_SCORE=65` (enrutamiento.ts:41,349). El hueco queda en opcionales y en cualquier consumidor del score que no aplique el predicado.
- **Recomendación:** que el motor compute `ok_count`/`score`/`pct_lectura` con `lecturaVerificada()` (ya exportada) en lugar de `estado==='ok'`, midiendo antes el cambio sobre el corpus (como exige el propio comentario veredicto-campo.ts:26-29). Sin implementar (R12).
- **Confianza:** Alta (repro del nivel motor; el efecto end-to-end en veredictos de acta es Media) · **Estado:** Confirmado

### [F2-005] Un quad finito pero degenerado atraviesa las guardas y hace lanzar a la homografía: `processImage` no atrapa el throw
- **Severidad:** Medio
- **Área:** motor · matemática
- **Ubicación:** packages/scanner-core/core/quad-guardas.ts:20-29 (guarda), packages/scanner-core/molde/homografia.ts:54-55 (throw), packages/scanner-core/core/image-processor.ts:968-977 (ruta warp sin catch)
- **Evidencia:** `sanearQuad` solo sustituye el quad si alguna coordenada NO es finita (`const finito = quad.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));` :26-27). `gauss8` lanza: `if (Math.abs(A[piv][col]) < 1e-12) { throw new Error('Homografía degenerada (puntos colineales o repetidos)'); }` (homografia.ts:54-56). En `processImage`, tras sanear (:959-965), `if (sesgado) { … out = warpPerspectiva(src, quadSano, Math.max(200, anchoDoc)); }` (:968-977) — bloque sin try/catch (verificado leyendo :931-1061 completo; el único catch de la función-precisa está en :924-928 y devuelve null).
- **Reproducción:** `bun AUDITORIA/repros/f2-repro-homografia-degenerada.ts` → `sanearQuad: {…saneado:false}` · `quadSesgado: true` · `resolverHomografia: LANZÓ "Homografía degenerada (puntos colineales o repetidos)"` (log f2-repro-homografia-degenerada.log). Contrastes documentados en el mismo log: quad 4-esquinas-iguales → quadSesgado false (ruta recorte 1×1, no lanza); 2 esquinas coincidentes → no lanza pero devuelve H degenerada de facto sin error.
- **Impacto:** el throw escala por `processImage`/`processImageDual` (no atrapado en el paquete). Si el llamador (pipeline de Tamiz) no tiene catch, el procesamiento de esa página muere en lugar de degradar a recorte recto como hacen los quads no-finitos. Alcance del daño fuera del paquete → verificación en F4 (SUPUESTO: los quads finito-degenerados son alcanzables vía quad manual o detector con errores de esquina; no se demostró un disparo end-to-end desde captura real).
- **Recomendación:** extender `sanearQuad`/guarda §B a degenerados finitos (colinealidad total, esquinas coincidentes) o envolver el warp de :977 con degradación al recorte recto + warn del logger. Sin implementar (R12).
- **Confianza:** Alta (cadena interna reproducida) · **Estado:** Confirmado (dentro del paquete; propagación a UI → F4)

### [F2-006] `DUPLICADA` es un estado del contrato sin productor en todo el repo (estado muerto con justificación interna)
- **Severidad:** Bajo
- **Área:** motor · docs
- **Ubicación:** packages/scanner-core/dominio/types.ts:16; apps/tamiz/src/lib/documento/jornada.ts:262-268; apps/tamiz/src/components/documento/TopBar.tsx:38
- **Evidencia:** definición `| "DUPLICADA";` (types.ts:16). Consumo defensivo: `return acta.status === "ENVIADA" || acta.status === "DUPLICADA";` (jornada.ts:268). El propio repo lo confiesa: *"DUPLICADA (gemela copiada — su foto ES la de la original). HOY solo ENVIADA es alcanzable en este slot: DUPLICADA es concepto del runner"* (jornada.ts:262-263) y *"C-26 — dead code fuera: el case «DUPLICADA» se retiró"* (TopBar.tsx:38). Grep de los 9 matches: ninguna asignación productora.
- **Reproducción:** grep `DUPLICADA` completo (§5); ningún `status: "DUPLICADA"` ni retorno.
- **Impacto:** superficie de contrato que promete un estado que nada produce (mismo patrón que F1-009: docs y tipo por encima de la realidad). Un integrador nuevo podría esperar DUPLICADAs del runner que no existe.
- **Recomendación:** o retirar `DUPLICADA` del union (cambio de contrato), o documentar en ARCHITECTURE los 6 estados con dueño y marcar DUPLICADA como reservado-futuro.
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-007] Duplicaciones matemáticas heredadas: tabla de meses ×2 (y parser de fecha por duplicación) + 4 implementaciones de IoU + homografía duplicada en el worker
- **Severidad:** Bajo
- **Área:** calidad
- **Ubicación:** packages/scanner-core/molde/universal-engine.ts:2723-2731 y :2928-2941; molde/respaldos.ts:93-96; molde/banda-fina.ts:159; packages/layout-core/src/geom.ts:22; packages/dla-onnx/src/worker.ts:429; workers/fallback-canvas.ts:83
- **Evidencia:** `const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];` (engine:2723-2726) con alias `const idx = mesTxt === 'set' ? 8 : MESES.indexOf(mesTxt);` (:2731) frente a `const MESES: Record<string, number> = { enero: 1, …, setiembre: 9, … };` (respaldos.ts:93-96). IoU en 4 módulos con 3 firmas distintas (RectNorm / bbox xyxy / xywh). `workers/fallback-canvas.ts:83: function resolverHomografiaDstASrc(` — quinta copia de la matemática de homografía (contenido NO REVISADO, solo existencia).
- **Reproducción:** greps citados en §6 y §3.5 (salidas en sesión).
- **Impacto:** riesgo de divergencia: los dos parsers de fecha ya difieren en el alias de `setiembre` (`set` 3 letras vs palabra completa) — una fecha «setiembre» completa la parsea respaldos y no `parsearFechaTexto` (que solo mira 3 letras tras plegar). Los 4 IoU tienen contratos de forma distintos que obligan a conversions al compartir lógica.
- **Recomendación:** unificar en un módulo `molde/fechas.ts` (meses + parser) y decidir una única implementación de IoU por firma de datos. Sin implementar (R12).
- **Confianza:** Alta (duplicación) · Media (divergencia setiembre: leída en ambos, no repro end-to-end) · **Estado:** Confirmado

### [F2-008] `PATRON_CABECERA` del clasificador no matchea "ESCRUTINIO" (escritura correcta del término)
- **Severidad:** Bajo
- **Área:** motor (dominio)
- **Ubicación:** packages/scanner-core/dominio/clasificador.ts:42,107
- **Evidencia:** `export const PATRON_CABECERA = /E[\s.-]?14|ELECTORA[LN]|ESCUTINIO/i;` (:42) y `const cabecera = PATRON_CABECERA.test(plano);` (:107). El propio código acota: "Patrón de la cabecera E-14 (traza/log — el gate NO decide solo con esto)" (:41).
- **Reproducción:** `bun -e` ejecutado en sesión: `re.test("ACTA DE ESCRUTINIO") → false`; `re.test("ACTA DE ESCUTINIO") → true`; `E-14 → true`; `JUNTA ELECTORAL → true`.
- **Impacto:** en una cabecera impresa correcta "ACTA DE ESCRUTINIO" sin "E14"/"ELECTORAL" legible, `parciales.cabecera` sale false (traza engañosa); el nivel AUTO no depende de ella sola (`if (!cabecera && !tipo && mesa === null) return null;` :116).
- **Recomendación:** ampliar la regex a `/ES(C|CR)UTINIO/` y re-testear contra el corpus de cabeceras. Sin implementar (R12).
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-009] Comentario de la documentación del contrato con texto en caracteres chinos ("隐私")
- **Severidad:** Info
- **Área:** calidad · docs
- **Ubicación:** packages/scanner-core/src/contract/contrato.test.ts:26
- **Evidencia:** comentario leído en esta sesión: "El gate de隐私/rotularía vive en `scripts/recetas/sanear-molde.test.ts`…".
- **Reproducción:** lectura directa (R3); visible en el Read del archivo.
- **Impacto:** puramente cosmético, pero está en la suite de tests que documenta el CONTRATO (archivo que un integrador lee primero).
- **Recomendación:** reemplazar por "privacidad" en una próxima edición del test. Sin implementar (R12).
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-010] Tratamientos inconsistentes de `conf === null` (regla pendiente autodeclarada) y citas de línea caducadas dentro del propio paquete
- **Severidad:** Bajo
- **Área:** motor · calidad
- **Ubicación:** packages/scanner-core/molde/veredicto-campo.ts:21-31 (declaración), :23-26 (citas caducadas); molde/universal-engine.ts:2050,2431,2488,2518 (estricto) y :2974 (`(r.conf ?? 1) < 0.5`)
- **Evidencia:** el comentario fundacional: "Ocho literales `0.5` vivían en el motor (universal-engine.ts:1346, 1657, 1714, 1724, 1744, 1866, 2172, 2742) con tres tratamientos distintos del null: … `(r.conf ?? 1) < 0.5` (:2172, que lee «sin confianza» como confianza máxima)… El valor sigue donde está — unificar los tratamientos cambia salidas" (veredicto-campo.ts:22-29). Verificado HOY: las líneas citadas caducaron (los literales hoy viven en :2050/:2431/:2488/:2518/:2974 — greps en sesión) y el patrón `(r.conf ?? 1) < 0.5` sigue en :2974 dentro de `endurecerFallbackNoVerificado`.
- **Reproducción:** greps de `conf ?? 1|conf === null|CONF_MIN` sobre universal-engine.ts (salida en sesión).
- **Impacto:** la deuda sigue viva y su documentación interna ya no es localizable (mismo patrón de doc-rot que F1-004); el tratamiento `?? 1` sigue leyendo "sin confianza" como confianza máxima en el disparador de `lectura_degenerada`.
- **Recomendación:** cita por símbolo (como hizo el propio paquete con `CONF_MIN`), y la unificación pendiente con conteo del corpus delante. Sin implementar (R12).
- **Confianza:** Alta · **Estado:** Confirmado

### [F2-011] 31 de 68 módulos del paquete no son importados por NINGÚN test del repo; el grueso de conversion/, obs-base/, qr/ y dominio/ corre sin red de tests
- **Severidad:** Medio
- **Área:** calidad
- **Ubicación:** packages/scanner-core/conversion/{serializar,exportHtml,tablas,md5,html,md,recortes}.ts; obs-base/{buffer,eventos-lectura,config,breadcrumbs,digest,identidad}.ts; molde/{marca,perfil,tabla-imagen,presentacion,ocr-mapeo,tabla-detect}.ts; dominio/{image-utils,logger,entorno,clasificador,percentiles}.ts; qr/{capa0-qr.client,qr-pixeles,identidad-qr}.ts; workers/capa0-qr.worker.ts; core/{image-modes,calidad,detector-client}.ts
- **Evidencia:** mapa §7 construido con `bun test` (388 pass / 27 files) + grep de imports por módulo sobre TODOS los test del repo (paquete, `tests/` raíz, `apps/molde-studio/tests`, `apps/tamiz/tests`): 12 módulos con test adyacente, 25 con cobertura indirecta y 31 con referencia cero (lista completa en §7). Los críticos `core/image-processor`, `core/quad-guardas`, `core/hash` y `src/contract/sobre` solo tienen cobertura externa de integración (Tamiz), ningún test unitario dentro del paquete.
- **Reproducción:** bucle `for f in <68 módulos>; do grep -rl "from ['\"].*$b['\"]" --include="*.test.ts" tests apps/molde-studio/tests apps/tamiz/tests packages/scanner-core` (ejecutado en sesión; conteo: 12/25/31).
- **Impacto:** los módulos sin red de tests incluyen el clasificador de cabecera (`dominio/clasificador.ts` — donde vive F2-008), `percentiles` (guarda del span de `canvasRealce`), los helpers de `conversion/` y todo `obs-base`; una regresión ahí no rompe el gate de CI. Los cuatro críticos sin test unitario propio (image-processor, quad-guardas, hash, sobre) dependen de que los tests de Tamiz se ejecuten — y F1-003 demostró que el CI no corre los tests de las apps.
- **Recomendación:** priorizar tests adyacentes para `dominio/clasificador`, `dominio/percentiles`, `core/image-modes`, `core/detector-client` y los 7 de `conversion/`; los críticos con cobertura solo-externa (image-processor, quad-guardas, hash) ganan un test unitario dentro del paquete para no depender del CI de las apps (F1-003). El resto al mapa de F7. Sin implementar (R12).
- **Confianza:** Alta · **Estado:** Confirmado

**Conteo de hallazgos F2: Crítico 0 · Alto 0 · Medio 4 (F2-001, F2-004, F2-005, F2-011) · Bajo 6 (F2-002, F2-003, F2-006, F2-007, F2-008, F2-010) · Info 1 (F2-009) → 11 hallazgos.**

---

## 10. Repros ejecutados (todos en esta sesión)

| Script | Qué demuestra | Resultado |
|---|---|---|
| AUDITORIA/repros/f2-repro-contrato-guarda.ts | F2-001 + F2-002 (guardas no aplicadas por el consumidor real; campos del sobre fuera del checksum) | ejecutado, salida en f2-repro-contrato-guarda.log |
| AUDITORIA/repros/f2-repro-status-de-score.ts | F2-003 (nunca RECHAZADA) | ejecutado, salida en f2-repro-status-de-score.log |
| AUDITORIA/repros/f2-repro-homografia-degenerada.ts | F2-005 (cadena guardas→throw sin catch) | ejecutado, salida en f2-repro-homografia-degenerada.log (2 iteraciones: la primera con un quad 3-colineal no lanzó — hipótesis corregida por evidencia, R5/R7) |
| AUDITORIA/repros/f2-repro-dictamen-conf-null.ts | F2-004 (ok con conf null + regla 2) | ejecutado, salida en f2-repro-dictamen-conf-null.log |
| AUDITORIA/repros/f2-bun-test-scanner-core.log | línea base 388/0/27 | ejecutado |

Comandos fallidos registrados (R5): ninguno — todos los comandos usados terminaron con exit 0. La única corrección de hipótesis fue la del repro de homografía (3-colineal no es singular; 4-colineal y 4-coincidentes sí).

---

## 11. Lo que NO se hizo

- **NO REVISADO a fondo (con motivo, detalle en §8):** `qr/` completo (4 módulos + vendor jsQR — capa fuera del foco contrato+motor; identidad-qr = 558 LOC, handoff a F7), `workers/` (2), `obs-base/` (7), `conversion/` (10), `core/calidad|canvas-imagen|cuadre|detector-client|image-modes`, `scripts/` de build de workers. `dominio/image-utils.ts` y `dominio/logger.ts` solo cabecera.
- **NO se leyó línea a línea la totalidad de `universal-engine.ts`** (5.790 líneas): se leyeron completos el flujo principal, dictamen, endurecedores, validaciones y matemática citada; las secciones arnés/escalón-tinta/grupos (:3111-4796 aprox.) se recorrieron por grep de símbolos, no línea a línea.
- **NO se parsearon campo a campo los 5 fixtures golden** (sus garantías se auditaron vía contrato.test.ts/contrato-aditivo.test.ts).
- **NO se ejecutó ningún repro end-to-end con imágenes reales** (el paquete no trae banco de imágenes; la detección de quads y OCR requieren assets que el repo no publica — Anexo A). La alcanzabilidad del quad degenerado desde captura real queda como SUPUESTO en F2-005 y para F4.
- **NO se verificó la propagación del throw de F2-005 hasta la UI de Tamiz** (llamadores: `real-core-bridge` recortar/mejorarResolución — frontera F4).
- **NO se corrió knip ni el conteo de deuda del repo** (F7). **NO se descargó nada, no se arrancaron servidores, no se tocó ningún archivo del repo fuera de AUDITORIA/** (R12).

## 12. Supuestos (R7)

- SUPUESTO: los quads finito-degenerados (F2-005) son alcanzables en producción vía quad manual o detección defectuosa de esquinas; el repro demuestra la cadena interna (guardas→throw), no un disparo desde captura real.
- SUPUESTO: `erroresContrato` fue diseñado como guarda de niveles superiores (editor/API de Studio) y Tamiz omitió adoptarlo — se infiere del comentario ARCHITECTURE L39 citado por F1 ("guardas esMoldeUniversal + erroresContrato"); Studio hoy tampoco lo llama (valida con `esMoldeUniversal` vía shim, §6).
- SUPUESTO: la severidad Medio de F2-004 considera la mitigación existente en Tamiz (obligatorios a revisión vía regla 2); si F4 encuentra consumidores del score sin el predicado, subir a Alto.
- SUPUESTO (entorno): los tiempos de test (9.65 s) dependen de esta máquina; el resultado pass/fail es el hecho literal.

---

## 13. Checklist DoD de la fase F2 (plan §6)

- [x] Todos los módulos de `molde/` y `dominio/` clasificados (analizado | NO REVISADO con motivo). — §8 (dominio 8/8, molde 28/28; resto del paquete también clasificado).
- [x] Flujo del motor descrito con citas (entrada → gate → veredicto). — §3.1 (11 pasos con ruta:línea), veredictos §3.2, OCR vacío/parcial §3.4.
- [x] Los 6 estados rastreados con `grep` (productor/consumidor). — §5 (tabla + conteos R2; DUPLICADA sin dueño → F2-006).
- [x] ≥ 1 repro ejecutado. — §10: 4 repros ejecutados con logs.
- [x] Mapa módulo↔test completo del paquete. — §7 (27 archivos de test, cobertura directa/indirecta/nula; hallazgo F2-011).
- [x] Ritual de cierre completo. — este entregable + reporte al coordinador (ESTADO.md y commit los centraliza la sesión principal según la desviación operativa documentada en ESTADO.md).

**Conteo final de hallazgos por severidad:** Crítico **0** · Alto **0** · Medio **4** · Bajo **6** · Info **1** — **Total: 11**.
