# Formato de molde universal v3

Contrato entre Molde Studio (crea/calibra) y el motor de verificación (ejecuta).
Este documento describe el formato completo tras la Fase 2 del plan de
implementación (motor de lectura honesto) y define las métricas de salida.

**v3.2.0** agrega la estrategia `ancla_relacional` (el faro), los campos de
presentación `grupo`/`orden` (interfaz táctica, importador Chandra) y el
endurecimiento de firmas (`min_trazos`/`firma_esperada` + métricas de firma) —
ADITIVO: los moldes v3.0/3.1 (`zona_fija` / `ancla_relativa`) conservan su
semántica exacta y siguen validando sin cambios.

## Estructura

```jsonc
{
  "tipo": "universal",
  "version": "3.0.0",
  "nombre": "…",
  "documento": "recibo_pago",          // informativo
  "idioma": "es",
  "paginasRef": [                     // escaneos de referencia por página
    { "pagina": 1, "imagen": "/uploads/…o idb:… o ruta pública" },
    // Al guardar, Studio añade "ocrRef" (puntero al sidecar local) y "votosRef":
    // los RÓTULOS QUE EL MOLDE DECLARA, colocados donde el OCR de esa hoja los
    // leyó ({texto,x,y,senalada}). Jamás palabras del papel: un recibo de
    // referencia ya viene impreso con nombres e importes de UN documento, y esos
    // datos no pueden conducir la geometría de todos los papeles del formato.
  ],
  "campos": [ /* CampoUniversal[] */ ],
  "validaciones": [ /* ValidacionMolde[] — opcional, cierre aritmético y reglas iban/identidad */ ],
  "meta": {                           // SOLO presentación de la tarjeta
    "precision_declarada": 82,        // informativa: NUNCA sustituye el score real (G-1)
    "docs": 3, "unidadDocs": "actas de prueba",
    "estado": "validando",
    "etiquetas": { "texto": "…", "firma": "…" },
    "etiquetaCampos": "Campos Mapeados",
    "orden": 0,
    // Estándares del molde: Tamiz decide APTO/REVISAR y el guardado automático con ellos.
    "politica": { "scoreMinimo": 85, "autoGuardado": true }
  }
}
```

### `paginasRef`: autoría de Studio, no contrato (LOTE 1, 2026-12-04)

El Editor guarda en el JSON del molde sus hojas de referencia —`pagina`, `imagen`
(`/api/upload/…`, `idb:…` o ruta de `/public`), `imagenHash`, `ocrRef`
(`/api/ocr/<uuid>`) y `votosRef` (las palabras del papel con su centro 0-1)— para
pintar el lienzo, navegar páginas, resolver el sidecar y hacer GC de blobs. Eso es
**dato derivado del documento** y sale del contrato: el tipo vive en
`src/lib/molde/autoría.ts` (`PaginaRef`, `MoldeDeAutoria`), el paquete solo declara
`MoldeUniversal` sin la clave.

Consecuencia práctica: `sinAutoria()` se llama **antes** de `crearSobreMolde`, así el
checksum cubre exactamente lo que viaja; y Tamiz rechaza cualquier `paginasRef`,
absoluta o relativa. La guarda `scripts/verificar-dato-personal.mjs` falla si un
`.molde.json` rastreado trae `"paginasRef"` o `"votosRef"`.

### `geometriaRef`: la capa derivada SÍ viaja (2026-12-05, plan `stoic-lake-swan` F1)

`sinAutoria()` ya no tira el bloque entero: reempaqueta
`paginasRef[].votosRef` → **`geometriaRef: [{ pagina, votos: [{texto,x,y,senalada?}] }]`**,
que desde esa fecha es parte del contrato (`MoldeUniversal.geometriaRef`). Lo que se
queda en Studio son los punteros —`imagen`, `imagenHash`, `ocrRef`—; lo que viaja son
rótulos del **formato** con su centro 0-1, el mismo tipo de dato que
`identificacion.anclas[].texto`, que siempre viajó.

Por qué: el arnés geométrico vota con anclas de campo, anclas de identificación y
`opts.refPaginas`. Medido el 2026-12-05, Tamiz armaba **cero** `refPaginas` —necesita el
sidecar local, que solo existe aquí—: `votosRef` 17 en Studio / 0 en Tamiz. Por eso en un
pie de página sin rótulos a la derecha la tinta nunca se reubicaba. Con la clave en el
JSON, `apps/tamiz/src/lib/documento/molde/evaluacion.ts` arma `refPaginas` con
`votosRefPorPaginaDe(molde)` en los cuatro caminos de evaluación.

Reglas de la casa:

- `votosRefPorPaginaDe` filtra **por lectura**: un bloque ilegible no invalida el molde,
  simplemente no vota (y el importado avisa). Tope `GEOMETRIA_REF_VOTOS_MAX` por página.
- El exporte es determinista: `sinAutoria` preserva el orden de claves y añade
  `geometriaRef` al final, para que `JSON.stringify` del sobre sea idéntico byte a byte.
- Al entrar la clave cambia el checksum ⇒ el molde re-importado ocupa una **fila nueva**
  en la biblioteca (`almacen.ts` deriva el id del checksum).
- Commitear un `.molde.json` con `geometriaRef` falla el guard V6: la hoja de referencia
  puede haberse fotografiado rellena. Lista de permitidas con causa en
  `scripts/verificar-dato-personal.mjs`.

## Campo

| Campo | Tipo | Notas |
| --- | --- | --- |
| `id` | string | único dentro del molde |
| `etiqueta` | string | legible |
| `pagina` | int ≥ 1 | 1-indexada |
| `tipo` | `texto \| presencia \| firma \| checkbox` | texto = OCR; los demás = tinta |
| `estrategia` | `zona_fija \| ancla_relativa \| ancla_relacional` | ancla_relativa exige `ancla.texto` no vacío (N-4). **ancla_relacional** (v3.2.0) exige además `zona_busqueda` (el faro) y `relacion` válida — sin faro el molde es inválido (regla del dueño: no hay búsqueda global) |
| `zona` | `{x,y,w,h}` 0–1 | zona_fija: absoluto; ancla_relativa: `{x,y}` = offset desde el ancla (`x_absoluto: true` → x absoluto); **ancla_relacional**: finura sobre el candidato resuelto — `{x,y}` = offset, `{w,h}` = tamaño FINAL (0 = heredar del candidato) |
| `zona_busqueda` | `{x,y,w,h}` 0–1? | **v3.2.0, SOLO ancla_relacional — EL FARO**: zona aproximada donde vive el ancla. El motor filtra las líneas OCR por su CENTRO dentro del faro (+1% margen `FARO_MARGEN`) y resuelve la caja relativa dentro de ese contexto. Lo que queda fuera NO existe para el campo |
| `relacion` | `{direccion, que, orden, indice?}`? | **v3.2.0, SOLO ancla_relacional**: `direccion` = `arriba\|abajo\|izquierda\|derecha`; `que` = `zona` (banda adyacente del borde del ancla al borde del faro — recomendado, casos firma y valores «al lado») \| `linea` (línea OCR vecina del faro) \| `caja` (recuadro impreso hueco del faro); `orden` = `mas_cercano` \| `indice` (el N-ésimo, 1-indexado; si excede los candidatos → `relacion_sin_candidato`, jamás «el último que haya») |
| `min_trazos` | int ≥ 1? | **v3.2.0, campos de tinta (firma/presencia)**: mínimo de trazos (componentes conexos de tinta, `metricasFirma`). Menos trazos → bandera `trazos_insuficientes` + requiere_revision (jamás ok silencioso) |
| `firma_esperada` | bool? | **v3.2.0**: declara firma esperada aunque el `tipo` no sea `firma`; con cero trazos medidos → bandera `firma_ausente`. Con `tipo: 'firma'` se aplica por defecto |
| `grupo` | string? | **v3.2.0, presentación**: grupo de lectura del campo (Encabezado → Identificación → Cuerpo económico → Cierre/firmas); Datos Variables (Studio) y el checklist (Tamiz) se agrupan por él |
| `orden` | int? | **v3.2.0, presentación**: índice de lectura 1-based del campo; ordena dentro del grupo |
| `ancla` | `{texto, rect?}` | `rect` = posición de referencia para dibujar/fallback. (El campo `rectRespaldo` y su escritor `alinearAnclas` salieron con la decisión D4 del dueño 2026-12-06 — API prevista sin host; recuperable desde el git) |
| `ancla_respaldo` | string? | texto alternativo |
| `umbral` | 0–1 | densidad de tinta; en campos de texto se usa para `zona_vacia` |
| `patron` | regex? | **se evalúa ANCLADO**: el motor lo envuelve con `^(?:…)$` si no trae `^…$` (G-8). "ZONA: 05" ya no pasa contra `\d{2}` |
| `limpiar_valor` | regex? | extracción previa a la validación: primer grupo de captura (ej. `(\d{2})` sobre "ZONA: 05" → "05") |
| `whitelist` | string? | caracteres permitidos en el OCR del recorte |
| `realce` | bool? | reintentos con realce (gris ampliado, contraste, Otsu, psm 8/13) |
| `htr` | bool? | campo MANUSCRITO: si es obligatorio, la lectura SIEMPRE queda en `requiere_revision` (opción C, Fase 2.5 — honestidad por encima de invención) |
| `destacado` | bool? | resalta el valor en Datos Variables (G-7; sustituye la heurística de facturas) |
| `confianzaOcrMinima` | 0–1? | **v3.7.0 (plan de autonomía)**: piso de confianza OCR propio del campo (default de la casa `CONF_MIN` 0.5). Por debajo, el campo entra al canal de rescate de palabra clave (`zonasReescalables`). Amplía el rescate; jamás cambia un veredicto por sí solo |
| `esIdentificadorDestino` | bool? | **v3.7.0**: el valor del campo es LLAVE para confirmar el DESTINO (ticket en la BD). La BD solo confirma a dónde va — jamás completa campos. Prioriza el rescate y dispara la triangulación |
| `normalizador` | `ninguno \| solo_digitos \| alfanumerico_mayus`? | **v3.7.0**: normalización de TRIANGULACIÓN (lo que se consulta a la BD), distinta de la limpieza de lectura (`patron`/`limpiar_valor`, que sigue mandando para el acta). `solo_digitos` exige ≥ 6 dígitos (`LONGITUD_MINIMA_IDENTIFICADOR`: «C.C 12.345.678» → «12345678»; bajo el mínimo, rescate o inválido — jamás consulta); `alfanumerico_mayus` quita guiones/espacios y sube a mayúsculas («OP-2024-000001» → «OP2024000001»). Deriva whitelist para el re-OCR como fallback de `whitelistDePatron` |
| `obligatorio` | bool | falta → `requiere_revision` de la corrida |

## Triangulación de destino (nivel molde, v3.7.0 — plan de autonomía)

Claves OPCIONALES a nivel raíz; sin ellas el molde corre exacto como 3.6.0:

| Clave | Tipo | Default | Notas |
| --- | --- | --- | --- |
| `umbralTriangulacion` | número (0,1] | 0.75 | Score mínimo que confirma destino. Score determinista del adaptador: `0.75·llave_primaria + 0.15·documento_cliente + 0.10·tipo_documento`. Sin llave primaria el máximo es 0.25 ⇒ **retención siempre** (correcto, no bug) |
| `margenDesempate` | número ≥ 0 | 0.05 | Con varios candidatos: `score1 − score2 ≥ margenDesempate` para elegir el mayor; menos que eso ⇒ `destino_ambiguo` (retención, jamás escoger en silencio) |
| `maxPalabrasClaveRescate` | entero ≥ 0 | 3 | Cuota PROPIA de rescate de los campos `esIdentificadorDestino` (peor confianza primero), separada del tope de zonas de relectura (`MAX_ZONAS_REESCALA` 6) |
| `envioAutomatico` | bool | false | `false` = modo asistido: pre-asignación de 1 clic; `true` = el documento confirmado se envía solo (decisión del dueño 2026-12-12; activar solo tras validar el molde en modo asistido) |

## Validaciones de cierre (Fase 2.2 · ampliadas en v2.7)

```jsonc
"validaciones": [
  {
    "id": "cierre_suma",
    "regla": "igualdad",
    "expresion": "suma_total == votos_candidato_1 + votos_candidato_2 + votos_en_blanco + votos_nulos + votos_no_marcados",
    "tolerancia": 0,
    "descripcion": "La suma total debe cuadrar con sus componentes"
  },
  {
    "id": "forma_pago_iban",
    "regla": "iban",                     // mod-97 sobre el texto del campo citado
    "expresion": "forma_pago",
    "descripcion": "El IBAN leído debe pasar mod-97"
  },
  {
    "id": "emisor_cif_valido",
    "regla": "identidad",                // checksum DNI/NIE (mod 23) y CIF (control)
    "expresion": "emisor_cif",
    "severidad": "advertencia",          // no bloquea; queda como aviso explicable
    "descripcion": "El CIF del emisor debe pasar el dígito de control"
  }
]
```

- Reglas: `igualdad` (sumas), `rango` (fechas) y las especiales `iban` / `identidad`. En las especiales `expresion` es el **id del campo** que se valida, no una fórmula.
- `severidad` ∈ `bloqueante` (default) \| `advertencia`: un fallo bloqueante demota a `requiere_revision` con `validacion_fallida`; uno de advertencia marca `validacion_advertencia` y el campo conserva su lectura (se explica sin bloquear).
- `aplicable`: `ok: null` + `aplicable: false` significa «la regla no rige para este papel» (no hay IBAN que comprobar) y **no** pide revisión; `ok: null` con `aplicable: true` es «no evaluable» y sí pide revisión.
- Parser **seguro**: solo IDs (`[a-z_][a-z0-9_]*`), números, `+` y `==`. No evalúa JS.
- Conversión a número: texto → se normalizan espacios/separadores de miles ("17 000", "1.234"); presencia/firma/checkbox → 1 con trazo, 0 sin trazo (útil para cierres por conteo de casillas).
- Si la igualdad falla → bandera `validacion_fallida` en los campos implicados, estado `requiere_revision`, y la corrida NO puede ser «Aprobada». Es la defensa principal contra lecturas inventadas (las "2"≠17 de la auditoría mueren aquí).

## Estados de un campo

| estado | significado |
| --- | --- |
| `ok` | leído y dentro de todas las reglas |
| `no_encontrado` | sin lectura válida |
| `requiere_revision` | lectura dudosa: umbral al borde (banda 0.6×–1.4×), confianza baja/ausente en obligatorio, manuscrito (`htr`) obligatorio, o validación de cierre fallida |

Banderas: `ancla_no_encontrada`, `ancla_respaldo`, `sin_rect`, `zona_invalida` (molde malformado — la corrida sobrevive, N-4), `umbral_al_borde`, `ocr_vacio`, `zona_vacia`, `realce_retry`, `patron_no_cumple`, `patron_invalido`, `valor_limpiado`, `conf_baja`, `sin_confianza_ocr`, `htr_manual`, `validacion_fallida`, `pagina_faltante`, `posible_pagina_equivocada` (3.3).

Banderas **v3.2.0 (modo relacional)**: `ancla_fuera_de_zona` (el texto del ancla existe PERO fuera del faro — el mapa está mal puesto o el documento es otra variante; el campo cae al rect de referencia, la búsqueda global NO resuelve), `relacion_sin_candidato` (nada en la dirección pedida dentro del faro → fallback de referencia), `relacion_ambigua` (2 candidatos a <10% de distancia — **jamás pick silencioso**: el campo termina en `requiere_revision`).

Banderas **v3.2.0 (firmas)**: `firma_ausente` (firma esperada — `tipo: 'firma'` o `firma_esperada: true` — sin NINGÚN trazo significativo), `trazos_insuficientes` (trazos < `min_trazos`) — ambas solo endurecen: un `ok` con estas banderas degrada a `requiere_revision`; jamás convierten un vacío en ok. El resultado del campo incluye `firma: { trazos, densidad, extension }` para el forense.

Banderas **FASE 2 (ancla local, 2026-12-05)**: `recorte_guiado_por_regla` y
`recorte_guiado_por_caja` — la caja de tinta se apoyó en la impresión del PROPIO papel
(la raya `______` sobre la que se firma, o el recuadro entre dos rayas), con su número en
`recorteDelta`; `recorte_declarado_incoherente` cuando ese desplazamiento pasa de 0,12
(manda el papel, pero el campo no se certifica). Y **`recorte_confirmado_por_papel`**
(2026-12-09): la raya cae donde el molde ya declaraba la caja (`|delta| < 0,015`) — no se
mueve nada, pero la franja deja de ser plantilla y **se mide**, así que una hoja sin firmar
puede sentenciarse «FALTA FIRMA» en vez de quedarse sin evaluar. Ninguna es editable desde
Studio: es lectura de píxeles en tiempo de evaluación, así que **no hay nada que calibrar** —
aplica por igual a los moldes existentes y a los que se creen mañana. El Editor dibuja la zona
como siempre; el motor la corrige contra el papel y lo dice.

## Importación desde Chandra (datalab-convert) — flujo v3.2.0

El humano entrega la SALIDA de Chandra (`{ children: [Page…], metadata }`) y
su matriz de obligatorios; el importador (Biblioteca → «Importar JSON /
Chandra») TRANSLADA el mapa — no lo inventa:

| Bloque Chandra | → MoldeUniversal | Relación/faro |
| --- | --- | --- |
| `Page.bbox` | Denominador para normalizar todos los bboxes | px → `RectNorm` |
| `SectionHeader` (h1) | Campo texto `zona_fija` (cabecera rígida, drift <1% entre variantes) + grupo «Encabezado» | — |
| `Form` (tabla con `<b>` etiquetas) | Un campo texto por celda con `<b>` etiqueta; rect de celda ESTIMADO por retícula uniforme (marcado «≈») | faro = celda ampliada; `relacion.direccion: 'abajo'` (etiqueta arriba, valor `<br/>` abajo) o `'derecha'` en línea única |
| `Text` «Etiqueta: <b>valor</b>» | Campo texto, ancla = prefijo antes de «:» (o la propia negrilla) | faro = bloque ampliado ~2%; banda DERECHA del ancla |
| `Text` «_____ + <b>Firma/Fecha…</b>» | Campo `firma` (o texto con `realce`) | banda ARRIBA de la etiqueta — calibración v1.3.0 del dueño |
| `Table` de firmas (Recibo) | Un campo `firma` por `<td>` con faro PROPIO por celda — dos firmas, sin ambigüedad | banda ARRIBA de la etiqueta dentro de la celda |
| párrafo multi-valor («D. <b>Nombre</b>, con DNI <b>DNI</b>…») | Un campo por `<b>`: ancla = prefijo anterior («con DNI», «de la empresa»…), nombres semánticos de la matriz (Receptor/Pagador · Nombre/DNI/Cargo/Empresa/CIF) | banda DERECHA con anchura de lectura ESTIMADA (ajustar con «Probar faro») |
| `PageFooter` | IGNORADO (metadato de variante) — listado en la revisión | — |
| bloques no reconocidos | «no mapeado» — nunca descartados en silencio (§8 del plan) | — |
| `metadata.failed_pages` / `inference_failed` | Aviso en la importación — honesto, no se inventan zonas | — |

Los obligatorios llegan PRECARGADOS con las matrices del dueño (Comprobante:
críticos N.º Operación / Número de Documento / Firma / Fecha de entrega;
Recibo: críticos Fecha / nombres+DNI / La suma de / ambas Firmas; B2B
condicional) y el humano los confirma en la tabla. Cada campo importado lleva
`grupo` + `orden` → Verificación (Datos Variables) y el checklist de Tamiz se
presentan AGRUPADOS y ordenados, críticos arriba de cada grupo.

## Métricas de una corrida (G-2/G-5)

- `score` = campos en `ok` / total × 100. `requiere_revision` **no** cuenta como ok.
- `pct_diligenciado` = campos de tinta con trazo / total de campos de tinta.
- `pct_lectura` = campos de texto en `ok` / total de campos de texto.
- `ok_count` = número de `ok` — el mismo número que muestra el chip «GT OK» de la UI (criterio único).
- `requiere_revision` (corrida) = faltan obligatorios ∨ validación fallida/no evaluable ∨ algún campo en `requiere_revision` ∨ página equivocada.
- Umbral de aprobación: `UMBRAL_APROBADO = 98` (constante compartida, N-6). Una corrida que requiere revisión jamás se muestra como «Aprobada».

## Confianza (G-3/N-9)

`conf` puede ser `null` cuando el OCR no reporta confianza — la UI muestra
«sin confianza». Jamás se fabrica un 0.5/0.6. `conf < 0.5` en un campo
obligatorio → `requiere_revision`.

## Render y calibración (Matiz 2)

Toda página (foto o PDF) se renderiza a **1000 px de ancho** antes de evaluar
(`pdf-client.ts`); el editor calibra y alinea sobre ese MISMO render. Una foto
de 640 px se evalúa al mismo tamaño de calibración (antes el clamp `Math.min(1,…)`
la dejaba pequeña y las medidas no eran comparables).

### Contexto de los recortes por ancla

En firmas y campos manuscritos con ancla, `margen_muestra` admite cuatro fracciones entre 0 y 1 en orden izquierda, arriba, derecha y abajo. Se multiplican por el ancho o el alto de la zona localizada en la foto. Por ejemplo, `[0.1, 0, 0.1, 0.5]` extiende el recorte visible un 10 % a cada lado y un 50 % hacia abajo para incluir la línea y el rótulo. La zona interior determina la lectura. El contexto visible se limita al borde de la foto y no aporta tinta al dictamen. Sin esta propiedad se conserva el encuadre anterior.
