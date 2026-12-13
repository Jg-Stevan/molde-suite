# Molde universal — formato para autoría desde un chat de IA

> Versión vigente del formato: constante `MOLDE_UNIVERSAL_VERSION` en
> `packages/scanner-core/molde/universal-types.ts` (hoy `3.6.0`). Este doc no
> lleva la versión literal: citar la constante (auditoría F1-002).

Este documento define **el único archivo que Tamiz necesita para clasificar y
verificar un documento**: el molde `.json`. Está escrito para que se lo pases
tal cual a una IA (Gemini, Copilot, Claude…) **junto con dos fotos del mismo
documento con datos distintos**, y la IA devuelva un JSON que **Tamiz importa
directamente**, sin Studio y sin dibujar zonas. La guía lista para pegar se
descarga desde la propia app (RESUMEN → «Descargar guía para el chat») y vive
en `apps/tamiz/public/guia/molde-universal-chat.md` (copia de lectura en
`docs/PROMPT-MOLDE-CHAT.md`, verificada por test).

La fuente de verdad del contrato es el validador
`erroresMolde`/`esMoldeUniversal` de `packages/scanner-core/molde/universal-types.ts`.
Si este documento y el validador discrepan, manda el validador.

---

## 1. La idea en una frase

Un molde **no guarda coordenadas de píxeles**: guarda **qué frases identifican
el papel** y **de qué texto conocido cuelga cada valor** («el importe es lo que
está a la derecha de “La suma de”, en la misma línea»). Por eso un modelo de
lenguaje puede escribirlo **comparando dos ejemplos del mismo formato** (lo
fijo se repite, lo variable cambia), y por eso sobrevive a fotos desplazadas,
recortadas o escaneadas en otro equipo.

Tamiz solo hace tres cosas con el molde:

1. **Identificar**: contar cuántas anclas exclusivas del documento aparecen en
   el OCR. Con `minimo` (por defecto 2) presentes, el papel es de este molde.
2. **Leer**: por cada campo, encontrar su ancla dentro del «faro»
   (`zona_busqueda`) y resolver el valor **relativo** a ella.
3. **Dictaminar**: `ÓPTIMA` / `ADVERTENCIA` / `NO SE PUDO VERIFICAR` (revisión
   humana) / `RECHAZADA` — y una firma obligatoria sin tinta es
   `PENDIENTE DE FIRMA` (archivable), nunca un rechazo inventado.

Regla de oro, heredada del motor: **un campo del que no hay lectura segura se
reporta como incierto; jamás se rellena “a ojo”**.

---

## 2. Qué NO puede hacer una IA desde una foto (y cómo se resuelve)

| Limitación | Solución en el formato |
| --- | --- |
| No puede medir píxeles ni calibrar zonas | Usa `estrategia: "ancla_relacional"` + `zona_busqueda` aproximada + `relacion` + `extraccion`. La geometría fina la aporta el OCR en ejecución. |
| Lee rótulos que no existen (los inventa) | Prohibido: todo `texto` de ancla debe verse **literalmente** en la imagen. Si el OCR puede confundirlo, añade `variantes` (identificación) o `ancla_respaldo` (campo). |
| No puede decidir cuánta tinta es “firma” | `tipo: "firma"` + `firma_esperada: true`: el motor decide con el piso binario `PISO_TINTA_FIRMA` (0,003 desde r23) y el molde manda en `min_trazos`. El `umbral` solo calibra campos no-firma. |
| No puede leer manuscrito | Marca `htr: true`. Esos campos quedan siempre en revisión humana; es comportamiento correcto, no un fallo. |
| No conoce el corpus real | El molde se valida contra fotos reales con `scripts/verificar-impresos.ts --corpus "<ruta>"` **antes** de darlo por bueno. |

---

## 3. Esqueleto mínimo válido

Esto es lo mínimo que Tamiz acepta (validado contra `erroresMolde`). Con dos
campos más ya tienes un molde útil.

```json
{
  "tipo": "universal",
  "version": "3.4.0",
  "nombre": "Mi documento",
  "meta": { "origen": "operador" },
  "identificacion": {
    "anclas": [
      { "texto": "N.º Recibo", "variantes": ["No. Recibo"] },
      { "texto": "Recibí de" }
    ],
    "minimo": 2,
    "pagina": 1
  },
  "herencia": {
    "texto": { "umbral": 0.02 },
    "presencia": { "umbral": 0.02 },
    "firma": { "umbral": 0.02 },
    "checkbox": { "umbral": 0.02 }
  },
  "campos": [
    {
      "id": "importe",
      "etiqueta": "Importe",
      "pagina": 1,
      "tipo": "texto",
      "estrategia": "ancla_relacional",
      "zona": { "x": 0, "y": 0, "w": 0, "h": 0 },
      "obligatorio": true,
      "ancla": { "texto": "La suma de" },
      "zona_busqueda": { "x": 0, "y": 0.1, "w": 1, "h": 0.5 },
      "relacion": { "direccion": "derecha", "que": "zona", "orden": "mas_cercano" },
      "extraccion": { "modo": "resto_linea" }
    }
  ]
}
```

Notas de por qué cada pieza está ahí:

- `"tipo": "universal"` y `nombre` son los únicos obligatorios de nivel raíz.
- `version` no se valida; usa como convención el valor de la constante
  `MOLDE_UNIVERSAL_VERSION` del contrato (no lo cites literal en documentos:
  este doc tampoco lo hace, auditoría F1-002).
- `meta.origen: "operador"` es **obligatorio en la práctica**: sin él, la
  biblioteca trata el molde como sembrado por el catálogo y puede reemplazarlo
  al actualizarse la app. Con `"operador"`, nadie lo pisa.
- `identificacion.anclas` necesita **≥ 2** anclas exclusivas del papel.
- `herencia` evita repetir `umbral` en cada campo. Alternativa: `umbral` dentro
  de cada campo. **Un campo sin umbral y sin herencia invalida el molde.**
- `zona: {0,0,0,0}` en `ancla_relacional` = «sin geometría fina»: se hereda el
  tamaño del candidato resuelto por OCR.

---

## 4. Ejemplo completo (recibo de pago)

Validado contra el validador real. Es el nivel que puede producir un chat con
**dos fotos del mismo papel**: identificación por cabecera, valores relativos
al ancla, una firma y huella para identificación barata.

```json
{
  "tipo": "universal",
  "version": "3.4.0",
  "nombre": "Recibo de pago",
  "descripcion": "Molde autorizado desde una foto con IA: identifica el papel por anclas exclusivas y lee cada valor RELATIVO a su ancla (sin coordenadas calibradas).",
  "documento": "recibo_pago",
  "idioma": "es",
  "identificacion": {
    "anclas": [
      { "texto": "N.º Recibo", "variantes": ["N.9 Recibo", "Nº Recibo", "No. Recibo"] },
      { "texto": "Recibí de", "variantes": ["Recibi de"] },
      { "texto": "La suma de" },
      { "texto": "En concepto de" },
      { "texto": "Forma de pago" }
    ],
    "minimo": 2,
    "pagina": 1
  },
  "campos": [
    {
      "id": "fecha_emision",
      "etiqueta": "Fecha de emisión",
      "pagina": 1,
      "tipo": "texto",
      "estrategia": "ancla_relacional",
      "zona": { "x": 0, "y": 0, "w": 0, "h": 0 },
      "umbral": 0.02,
      "obligatorio": true,
      "ancla": { "texto": "Fecha" },
      "zona_busqueda": { "x": 0, "y": 0, "w": 1, "h": 0.25 },
      "relacion": { "direccion": "derecha", "que": "zona", "orden": "mas_cercano" },
      "extraccion": { "modo": "resto_linea" },
      "patron": "\\d{1,2}\\s+de\\s+[A-Za-zÁÉÍÓÚáéíóúñ]+\\s+de\\s+\\d{4}",
      "desambiguadores": ["Recibo"],
      "realce": true
    },
    {
      "id": "numero_recibo",
      "etiqueta": "N.º de recibo",
      "pagina": 1,
      "tipo": "texto",
      "estrategia": "ancla_relacional",
      "zona": { "x": 0, "y": 0, "w": 0, "h": 0 },
      "umbral": 0.02,
      "obligatorio": true,
      "ancla": { "texto": "N.º Recibo" },
      "ancla_respaldo": "N.9 Recibo",
      "zona_busqueda": { "x": 0, "y": 0, "w": 1, "h": 0.25 },
      "relacion": { "direccion": "derecha", "que": "zona", "orden": "mas_cercano" },
      "extraccion": { "modo": "resto_linea" },
      "patron": "[A-Z]{2,5}\\s*-?\\s*\\d{4}\\s*-?\\s*\\d{3,4}"
    },
    {
      "id": "importe",
      "etiqueta": "Importe",
      "pagina": 1,
      "tipo": "texto",
      "estrategia": "ancla_relacional",
      "zona": { "x": 0, "y": 0, "w": 0, "h": 0 },
      "umbral": 0.02,
      "obligatorio": true,
      "destacado": true,
      "ancla": { "texto": "La suma de" },
      "zona_busqueda": { "x": 0, "y": 0.1, "w": 1, "h": 0.5 },
      "relacion": { "direccion": "derecha", "que": "zona", "orden": "mas_cercano" },
      "extraccion": { "modo": "resto_linea" },
      "patron": "\\d{1,3}(?:[.,]\\d{3})*(?:[.,]\\d{2})?\\s*(?:€|EUR)?"
    },
    {
      "id": "firma_receptor",
      "etiqueta": "Firma de quien recibe",
      "pagina": 1,
      "tipo": "firma",
      "estrategia": "ancla_relacional",
      "zona": { "x": 0, "y": 0, "w": 0.3, "h": 0.05 },
      "umbral": 0.02,
      "obligatorio": true,
      "firma_esperada": true,
      "ancla": { "texto": "Firma" },
      "zona_busqueda": { "x": 0, "y": 0.5, "w": 0.5, "h": 0.3 },
      "relacion": { "direccion": "arriba", "que": "zona", "orden": "mas_cercano" }
    }
  ],
  "huella": {
    "frasesClave": ["RECIBO DE PAGO", "La suma de", "En concepto de", "Forma de pago"],
    "paginas": 1,
    "franja": { "x": 0, "y": 0, "w": 1, "h": 0.5 },
    "minFrases": 2
  },
  "meta": {
    "origen": "operador",
    "orden": 50,
    "etiquetaCampos": "Campos"
  }
}
```

Snippets opcionales (van dentro del objeto raíz):

```json
"respaldos": [
  {
    "id": "importe_desde_letras",
    "origen": ["importe_texto"],
    "destino": "importe",
    "transformacion": "importe_letras",
    "modo": "sustituir_si_falta",
    "obligatorio": false
  }
],
"validaciones": [
  {
    "id": "fechas_coherentes",
    "regla": "rango",
    "expresion": "fecha_pago >= fecha_emision",
    "descripcion": "La fecha de pago no puede ser anterior a la de emisión"
  },
  {
    "id": "forma_pago_iban",
    "regla": "iban",
    "expresion": "forma_pago",
    "descripcion": "El IBAN leído debe pasar mod-97"
  },
  {
    "id": "emisor_cif_valido",
    "regla": "identidad",
    "expresion": "emisor_cif",
    "severidad": "advertencia",
    "descripcion": "El CIF del emisor debe pasar el dígito de control"
  }
]
```

---

## 5. Referencia de claves

### Nivel raíz

| Clave | Tipo | Requerida | Notas |
| --- | --- | --- | --- |
| `tipo` | `"universal"` | **sí** | Literal. Cualquier otro valor se rechaza. |
| `version` | string | no (convención `"3.4.0"`) | No se valida; úsala para trazabilidad. |
| `nombre` | string no vacío | **sí** | Si coincide con un molde del catálogo, el importado con `meta.origen: "operador"` manda. |
| `descripcion`, `documento`, `idioma` | string | no | Informativos. |
| `campos` | array | **sí** | Ver tabla de campo. |
| `identificacion` | objeto | recomendada | `{ anclas: [{texto, variantes?}, …≥2], minimo?, pagina? }`. `minimo` por defecto 2. |
| `herencia` | objeto | no | `{ texto|presencia|firma|checkbox: { umbral?, patron? } }`. Sustituye al `umbral` por campo. |
| `respaldos` | array | no | Cruces entre campos. Cada entrada: `id` único, `origen` **arreglo** de ids existentes (≥1), `destino` (id existente, distinto de los de `origen`), `transformacion` ∈ `iban`, `importe_letras`, `fecha_mes_anio`, `nro_desde_calle`, `identidad_alterna`, `documento_desde_texto`; `modo` ∈ `sustituir_si_falta`, `corroborar`. |
| `validaciones` | array | no | `regla` ∈ `igualdad` (sumas: `"a == b + c"`), `rango` (fechas: `"fecha_pago >= fecha_emision"`) y las especiales `iban` (mod-97 sobre el campo citado en `expresion`) e `identidad` (checksum DNI/NIE/CIF). Parser seguro: IDs y números, no código. `severidad` ∈ `bloqueante` (default) \| `advertencia`: un `ok:false` advertencia marca `validacion_advertencia` sin democión. `ok:null` con `aplicable:false` («el papel no trae ese dato», p. ej. ni mención de IBAN) no bloquea; `ok:null` con `aplicable:true` es «no evaluable» y pide revisión. |
| `huella` | objeto | no | `frasesClave` **3 a 5** frases de cabecera + `paginas?`, `franja?`, `minFrases?`. Identificación barata (1-2 s). |
| `meta` | objeto | recomendada | `{ origen: "operador", orden?, etiquetas?, etiquetaCampos?, politica?: { scoreMinimo?, autoGuardado? }, resumen? }`. `politica.scoreMinimo` (0–100, default 85) y `politica.autoGuardado` (bool, default true) son los estándares del molde con los que Tamiz decide APTO/REVISAR y el guardado automático; `resumen` fija los ids y sus etiquetas. `origen: "operador"` evita que el catálogo pise el molde. |
| `paginasRef` | array | no | Solo en su forma portable `{pagina, votosRef}`: `votosRef[]` (`{texto,x,y,senalada?}`) alimenta el arnés geométrico y `texto` es un **rótulo declarado** por el molde, nunca una palabra leída del papel (§6). `imagen`/`imagenHash`/`ocrRef` no viajan — son autoría de Studio y Tamiz los rechaza al importar. El archivo completo ≤ 2 MB. |
| `grupos`, `layout`, `fixtures`, `schemaVersion` | — | no | Avanzados (voto, layout estructural, verdad de terreno). `schemaVersion` ≤ 1. Se documentan en `apps/molde-studio/docs/FORMATO-MOLDE.md`. |
| `geometriaRef` | array | no | **2026-12-05.** `[{ pagina, votos: [{texto, x, y, senalada?}] }]`: los rótulos de la PLANTILLA que Studio derivó de su hoja de referencia, ya sin punteros. Son el tercer aporte de votos del arnés — sin ellos, un pie de página sin rótulos a la derecha no reubica nunca su tinta. Ilegible ⇒ se ignora con aviso (`votosRefPorPaginaDe`). |
| `umbralTriangulacion`, `margenDesempate`, `maxPalabrasClaveRescate`, `envioAutomatico` | número (0,1] / número ≥ 0 / entero ≥ 0 / boolean | no | **v3.7.0 — plan de autonomía.** Umbrales de TRIANGULACIÓN de destino: el score del adaptador es determinista (`0.75·llave_primaria + 0.15·documento_cliente + 0.10·tipo_documento`); confirma con `score ≥ umbralTriangulacion` (default 0.75) y con varios candidatos exige `score1 − score2 ≥ margenDesempate` (default 0.05) o se RETIENE (`destino_ambiguo` — jamás se escoge en silencio). `maxPalabrasClaveRescate` (default 3) es la cuota PROPIA de rescate de los campos con `esIdentificadorDestino`, separada del tope de zonas de relectura. `envioAutomatico` (default `false`) = pre-asignación de 1 clic; `true` = el documento confirmado se envía solo (decisión del dueño 2026-12-12). Sin las claves, el molde corre EXACTO como 3.6.0. |

> **`paginasRef` ya NO es contrato** (limpieza LOTE 1, 2026-12-04). Era el bloque
> **Las dos mitades de `paginasRef`** (juntado del 2026-12-04; LOTE 1 de la limpieza
> y #75 de la receta convergen aquí). El bloque entero
> `{ pagina, imagen, imagenHash?, ocrRef?, votosRef?[] }` es **autoría de Studio**:
> vive en `apps/molde-studio/src/lib/molde/autoría.ts` (`PaginaRef`, `MoldeDeAutoria`)
> porque apunta a imágenes del papel, a sidecars locales `/api/ocr/<uuid>` y a lo que
> el OCR leyó. Nada de eso puede viajar: un molde distribuido no memoriza dato del
> documento (regla 6) ni la máquina de una persona (V6).
>
> Lo que **sí** es contrato es su proyección portable, `{ pagina, votosRef }`, y solo
> con `votosRef` de **rótulos declarados por el propio molde** (`vocabDeRotulos`) con
> la posición que midió el OCR de la referencia. Ese paquete es el prior geométrico del
> teléfono: medido el 2026-12-04, sin él el arnés de Tamiz votaba `votosRef: 0` frente a
> los 46-48 votos de la verificación en Studio.
>
> **Desde 2026-12-05 Studio exporta esa proyección como `geometriaRef`** (plan
> `stoic-lake-swan` F1): su `sinAutoria()` reempaqueta `paginasRef[].votosRef` en
> `[{ pagina, votos: [{texto,x,y,senalada?}] }]` y quita el bloque de autoría ANTES de
> calcular el checksum, así el sobre cubre justo lo que viaja. No es dato del documento:
> es el formato, del mismo modo que `identificacion.anclas[].texto` siempre viajó.
>
> Quién hace cumplir cada corte: el importador de Tamiz (`traeAutoria`) rechaza con error
> duro cualquier `imagen`/`imagenHash`/`ocrRef` —absoluta o relativa— y también el bloque
> vacío; `registry.sinAutoria` degrada lo que llega a la biblioteca, de modo que ningún
> puntero se persiste; `verificar-dato-personal.mjs` (patas 5 y 5b) rompe el build si un
> `.molde.json` del índice trae esas claves o `geometriaRef` sin estar listado con su
> causa; al leer, `votosRefDelMolde` y `admitirRotulosDeclarados` filtran lo que no esté
> declarado, así un JSON ajeno o anterior a esta regla consigue votar menos, nunca algo
> prohibido. El canal legítimo para votar con el texto de la hoja en memoria sigue siendo
> `opts.refPaginas` del motor, que Tamiz arma desde `votosRefPorPaginaDe(molde)`.

### Campo (`campos[]`)

| Clave | Tipo | Requerida | Notas |
| --- | --- | --- | --- |
| `id` | string único | **sí** | Sin espacios; se referencia en `respaldos`/`validaciones`. |
| `etiqueta` | string | **sí** | Nombre visible. |
| `pagina` | entero ≥ 1 | **sí** | |
| `tipo` | `texto` \| `presencia` \| `firma` \| `checkbox` | **sí** | `texto` = OCR; los otros = medición de tinta. |
| `estrategia` | `zona_fija` \| `ancla_relativa` \| `ancla_relacional` | **sí** | Desde chat usa `ancla_relacional` (las otras dos necesitan calibración en Studio). |
| `zona` | `{x,y,w,h}` números | **sí** | En `ancla_relacional` es «finura»: `{0,0,0,0}` = heredar el candidato. |
| `umbral` | número en [0,1] | **sí**, salvo `herencia[tipo].umbral` | Densidad de tinta para `texto`/`presencia`/`checkbox`. Los moldes reales usan `0.02`. **Desde r23 no decide la tinta de `tipo: firma`**: ahí el motor usa `PISO_TINTA_FIRMA` (0,003) y el molde solo aporta `min_trazos`. |
| `obligatorio` | boolean | no (recomendado) | Un obligatorio ausente de verdad ⇒ `RECHAZADA`; incierto ⇒ revisión. |
| `ancla` | `{texto, rect?, desambiguadores?}` | **sí** en estrategias con ancla | `texto` literal de la imagen, no vacío. `rect` es opcional (solo dibujo/fallback); sin él, si el ancla no aparece en el OCR el campo queda incierto. |
| `ancla_respaldo` | string | no | Grafía alternativa del rótulo cuando la principal no aparece. |
| `zona_busqueda` | `{x,y,w,h}` 0-1 | **sí** en `ancla_relacional` | EL FARO: zona aproximada donde vive el ancla. Debe estar dentro de la página (`x+w ≤ 1`, `y+h ≤ 1`, `w>0`, `h>0`). Fuera del faro no existe nada. **En campos de tinta (`firma`/`checkbox`) desde 2026-11-30 SÍ amplía la búsqueda**: es la banda donde el escalón de rúbrica (§3 de `docs/CAMBIOS.md` #32) puede cerrar OK; sin ella se usa la franja que declara la plantilla. |
| `relacion` | `{direccion, que, orden, indice?}` | muy recomendada | `direccion` ∈ `arriba`/`abajo`/`izquierda`/`derecha`; `que` ∈ `zona` (banda adyacente, caso normal) / `linea` / `caja`; `orden` ∈ `mas_cercano` / `indice` (1-indexado). **Si la omites, el motor asume `arriba/zona/mas_cercano`** — para un valor a la derecha hay que declararlo. |
| `extraccion` | `{modo, radio?}` | muy recomendada | `modo` ∈ `rect` (default), `linea_ancla` (valor antes o alrededor del rótulo), `resto_linea` (valor a la derecha en la misma línea), `siguiente_linea` (valor en la línea de abajo). `radio` ∈ (0, 0.5]. |
| `patron` | regex string | no | Se evalúa **anclado** (`^(?:…)$`). Escapa las barras en JSON (`\\d`, `\\s`). |
| `limpiar_valor` | regex string | no | Si el OCR pega la etiqueta al valor, extrae el primer grupo de captura antes de validar `patron`. |
| `desambiguadores` | string[] | no | Textos que deben aparecer **cerca** del ancla para aceptar el hit (evita confundir «Fecha» de cabecera con «Fecha de pago» del pie). |
| `htr` | boolean | no | Campo manuscrito: nunca se da por bueno automáticamente. |
| `realce` | boolean | no | Reintento con realce si la primera lectura falla (fotos de baja calidad). |
| `firma_esperada` / `min_trazos` | boolean / entero ≥ 1 | no | Endurecimiento de firmas: sin tinta suficiente ⇒ bandera, nunca `ok` silencioso. En el escalón de rúbrica, si el molde no declaró `min_trazos` el piso de la casa es **2** (constante `RUBRICA_FIRMA_MIN_TRAZOS` en `molde/rubrica.ts` — citar por símbolo, no por línea); los candidatos que solo se *publican* sí admiten 1 trazo, para que el operador los vea. |
| `destacado` | boolean | no | Resalta el valor en la lista de datos. |
| `confianzaOcrMinima` | número en [0,1] | no | **v3.7.0.** Piso de confianza OCR PROPIO del campo (default de la casa `CONF_MIN` 0.5): por debajo, el campo entra al canal de rescate de palabra clave (`zonasReescalables`). Amplía el rescate, jamás cambia un veredicto por sí solo. |
| `esIdentificadorDestino` | boolean | no | **v3.7.0.** El valor del campo es LLAVE para confirmar el DESTINO (ticket en la BD). La BD solo confirma a dónde va — jamás completa campos. Prioriza el rescate y dispara la triangulación. |
| `normalizador` | `ninguno` \| `solo_digitos` \| `alfanumerico_mayus` | no | **v3.7.0.** Normalización de TRIANGULACIÓN (lo que se consulta), distinta de la limpieza de lectura (`patron`/`limpiar_valor`, que sigue mandando para el acta). `solo_digitos` exige ≥ 6 dígitos (`LONGITUD_MINIMA_IDENTIFICADOR`: bajo ella rescate o inválido, jamás consulta); `alfanumerico_mayus` quita guiones/espacios y sube a mayúsculas («OP-2024-000001» → «OP2024000001»). Deriva whitelist para el re-OCR como fallback de `whitelistDePatron`. |

### Salida (`resultados` de una corrida)

Lo que el motor devuelve por campo es **evidencia, no posición de plantilla**. La
regla del dueño: la caja de plantilla (`fuente:'referencia'`) jamás se pinta en el
visor, porque taparía datos erróneos.

| `fuente` | Qué significa | ¿Se pinta la caja? |
| --- | --- | --- |
| `ancla` | El rótulo apareció en el OCR de ESTA imagen y el valor se leyó de ahí. | **sí** |
| `respaldo` | Idem con `ancla_respaldo`. | **sí** |
| `fija` | `zona_fija`: el dueño dibujó la caja a propósito. | **sí** |
| `arnes` | Reubicada por el arnés: proyección afín desde anclas hermanas (requiere soporte ≥ 3/4 anclas; bandera `zona_proyectada` o `rotulo_hermanado`) **o apoyada en la impresión del propio papel** (FASE 2, 2026-12-05 — banderas `recorte_guiado_por_regla` / `recorte_guiado_por_caja` / `recorte_confirmado_por_papel`). | **sí** |
| `tinta` | **Nuevo (2026-11-30).** Rect MEDIDO del clúster de trazo (`packages/scanner-core/molde/rubrica.ts`) sobre el B/W de ESTA página. Insignia «UBICACIÓN: RÚBRICA MEDIDA». | **sí** |
| `referencia` / ausente | Posición de plantilla, sin evidencia de esta imagen. | **nunca** |

Banderas de campo que pueden aparecer en `banderas[]`:

| Bandera | Cuándo |
| --- | --- |
| `rubrica_detectada` | El clúster cayó **dentro** de la banda y cumple `min_trazos`/extensión/umbral ⇒ veredicto OK con `firma:{trazos,densidad,extension}` medidos. |
| `rubrica_fuera_de_banda` | Hay rúbrica pero fuera de la banda declarada (o banda no derivable): se publica el candidato, estado `requiere_revision`. Nunca OK. |
| `rubrica_sin_anclas` | La página salió `documento_no_identificado`: el escalón de tinta **no** puede cerrar OK (sin anclas no hay banda fiable). |
| `trazos_insuficientes` | Clúster con menos trazos que `min_trazos`. |
| `rubrica_poco_aislada` | Blanco insuficiente alrededor del clúster (`aislamiento < 0,55`): está pegado a texto o líneas impresas ⇒ no cierra OK. |
| `umbral_al_borde` | **Retirada en r23 (2026-12-11).** Densidad de tinta al borde del `umbral` ⇒ ámbar «REVISAR». El motor y el arnés ya no la emiten para firmas: una firma sobre `PISO_TINTA_FIRMA` es `ok` sin revisión por tinta. |
| `arnes_escala_por_recorte` | El arnés relajó la banda de escala Y (0,5–1,8 en vez de 0,7–1,3) **porque la página venía marcada como recortada**. Sin señal de recorte los topes viejos siguen intactos. |
| `ubicacion_aproximada` | Campo con `aproximada:true`: rect de plantilla **etiquetado**, no dibujado ⇒ insignia «UBICACIÓN APROXIMADA». |
| `arnes_geometria_insuficiente` | El arnés no pudo reubicar (soporte o afín insuficientes): queda en plantilla, no se pinta. **No aparece** si la caja la puso la impresión del papel (`recorte_guiado_por_*` / `recorte_confirmado_por_papel`): esa ubicación no depende del modelo global. |
| `recorte_guiado_por_regla` | **Nuevo (FASE 2, plan `stoic-lake-swan`).** El canto inferior del recorte de tinta se apoyó en la RAYA IMPRESA que el propio documento lleva en su franja (`reglasHorizontales`). Se conserva el `w`/`h`/`x` del molde: la caja se reubica, no se redibuja. Prioridad sobre la proyección afín y sobre el sello de layout. |
| `recorte_guiado_por_caja` | **Nuevo (FASE 2).** Dos rayas impresas encuadran la franja (recuadro o celda de tabla): el contenido queda ENTRE ellas. Es también la única lectura de reglas válida para `presencia`/`checkbox`, donde una sola raya es el separador de la fila y no ubica nada. |
| `recorte_confirmado_por_papel` | **Nuevo (2026-12-09).** La raya o el recuadro impreso caen donde el molde YA declaraba la caja (`|delta| < 0,015`): no se movió nada, pero la franja dejó de ser plantilla y **sí se mide**. Antes este caso devolvía `null` — confundir «el papel coincide» con «el papel no dice nada» dejaba al campo sin medir y sin caja pintada (medido en el recorte del dueño: `firma_emisor` nunca se evaluaba). |
| `recorte_declarado_incoherente` | **Nuevo (FASE 2).** La ancla local y la caja declarada difieren en `recorteDelta > 0,12`: se sigue el papel (decisión del dueño) pero el campo NO se certifica — queda en `requiere_revision` porque el mapa del molde y el documento no describen la misma franja. |
| `encuadre_ajustado` | **Nuevo (ronda #33).** El RECORTE de este campo se reescaló porque la hoja ocupa otra fracción del encuadre (`|k−1| > 0,08`). Solo en campos de tinta con ancla medida; **visual**: no cambió `rect`, ni `ratio`, ni el veredicto. |

Claves nuevas de `paginas[]` (aditivas):

| Clave | Tipo | Notas |
| --- | --- | --- |
| `recorte` | `{recortada, lados[]}` | Señal de `esquinasDeActa` (tinta en la esquina) + `papelPorLado` (papel hasta el filo). `lados` ∈ `cuadro-superior`/`cuadro-inferior`/`cuadro-izquierdo`/`cuadro-derecho`/`sup-izq`/`sup-der`/`inf-izq`/`inf-der`; el visor lo traduce («pie fuera de encuadre · esquina inferior derecha fuera de encuadre»). |
| `documento_no_identificado` | boolean | **0 rótulos del molde leídos** en la página tal como llegó. Sustituye el «score 0» mudo. |
| `encuadre` | `{ex, ey, anclas, origen}` | **Nuevo (ronda #33).** CUÁNTO ocupa la hoja el encuadre respecto a la hoja donde se calibró el molde: mediana de `ancla_rect` medido / `ancla.rect` declarado (`origen:'ratios'`, exige ≥ 3 anclas y cae a `null` fuera de [0,5, 1,8]) o diagonales del afín del arnés cuando corrió (`origen:'afin'`). Se persiste también con `k ≈ 1` — es la evidencia de «hoja entera» — y **solo mueve el recorte que se enseña**: `umbral`, `ratio`, `estado` y score intactos. Requiere `ancla.rect` declarado en el molde; sin él no hay cociente y el comportamiento es idéntico al de #32. |

En el campo, la compañera de `rect` es **`rect_muestra`** (ronda #33, aditiva): el rect del
RECORTE que se muestra —`rect` reescalado por `encuadre` alrededor del ancla medida, o la
unión de la zona escalada con el clúster cuando `fuente:'tinta'`. Existe solo en campos de
tinta con ancla leída y `|k−1| > 0,08`; cuando existe, `crop`/`crop_dims` salen de ella y el
campo lleva `encuadre_ajustado`. **No es la zona medida**: `rect` sigue mandando en
`medirTinta`, en el `umbral` y en el veredicto.

La compañera de las banderas `recorte_guiado_por_*` es **`recorteDelta`** (FASE 2,
aditiva, SOLO en campos de tinta reubicados por el papel): distancia 0-1 de página
entre el centro de la caja que el molde declaró y el de la caja que salió de la raya
impresa. Es el número que hace defendible el aviso — sin él, «el papel mandó» es una
opinión del motor. Debajo de `ANCLA_INSIGNIA` (0,015) el recorte NO se toca: un molde
bien calibrado sale con los mismos píxeles de siempre.

Las compañeras informativas de `ratio` son **`ratio_rect`** y **`negro_rect`** (ronda #34,
aditivas, SOLO en campos `tipo:'firma'` con rect medible):

| Clave | Qué mide | Para qué |
| --- | --- | --- |
| `ratio_rect` | La densidad del **recuadro completo** (`rect`, con la palabra «Firma» y sus líneas dentro) con la MISMA cadena de filtros que `ratio`: B/W de `processImageDual` → `canvasGrayscale` → `binarizeNoLines(0.083)` → `inkRatio({fraccion_ancho:0.5, grosor_max:6})`. | Separar cuánto aporta la imprenta de la caja. Donde `rectTintaEfectivo` no descuenta nada (sin ancla o sin solape) es **idéntico** a `ratio`; no es un número nuevo que contradiga al viejo. |
| `negro_rect` | Fracción de píxeles con gris < 128 del recuadro completo, **sin** umbral adaptativo ni filtro de líneas (`fraccionNegro`). | El negro crudo. Es un corte ABSOLUTO: una foto oscura lo infla todo. |
| `negro_banda` | Fracción de píxeles con gris < 128 de la **banda que deja el rótulo** (`rectTintaEfectivo`), o sea la zona donde realmente se midió `ratio` (ronda #35). | **Sí decide**, y solo para negar: sobre `PISO_NO_PAPEL` la caja no afirma firma. |

**`ratio_rect` y `negro_rect` no tocan el veredicto** (decisión del dueño: «informativa,
veredicto intacto»): `diligenciado` es `ratio >= umbralTinta(campo)` — firma → `PISO_TINTA_FIRMA`
(0,003 desde r23); resto → campo → herencia → 0,02. Se apagan con
`opts.medicionBruta:false` y entonces las claves quedan **ausentes**, no `null`.
`negro_banda` comparte el apagado de la CLAVE, no el de la DECISIÓN: con
`medicionBruta:false` el número desaparece del acta pero `firma_fuera_de_papel` y su
`requiere_revision` siguen dictándose — una señal de veredicto no puede depender de un
interruptor de diagnóstico (lo fija `packages/scanner-core/molde/fondo-papel.test.ts`).
En la tarjeta, el recorte B/W ahora se enseña también en rojo (`recorteVisible`) con ambas
cifras, para poder validar que efectivamente no hay nada firmado donde el motor recorta.

Aviso medido: `ratio` es una **densidad** (tinta / área), no una suma. Bajar la franja del
rótulo sube la densidad si lo que quedaba estaba trazado, y la baja si lo que se añade es
solo imprenta; con la caja ya muy trazada el rect completo puede quedar por debajo de `ratio`.
Un rótulo dibujado como barra sólida desaparece de `ratio` entero: las aperturas H/V de
`binarizeNoLines` (kernel `max(20, 0,083·ancho)`) borran las corridas más largas que el
kernel — eso es exactamente lo que hace con las líneas del papel.

Medido en fotos reales (2026-12-02, recibo REC A, 6 cajas de firma etiquadas a mano viendo el
recorte): caja **vacía** ⇒ `ratio ≈ 0.000`, `ratio_rect ≈ 0.007`, `negro_rect ≈ 0.041`; caja
**con rúbrica** ⇒ `ratio 0.060–0.081`, `ratio_rect 0.045–0.060`, `negro_rect 0.084–0.098`. O sea
que el delta (`ratio_rect − ratio`, que la tarjeta pinta **con signo**) es positivo en papel limpio
y NEGATIVO cuando hay trazo: la caja completa diluye la densidad. Ese signo es la lectura útil de
la señal — sin él, una firma real y un papel en blanco daban el mismo `delta 0.0%`.

Las constantes del set se agregan con `bun scripts/medir-tinta-firmas.ts --informe <json>` —o
`bun run medir:tintas` si el informe está en el Temp por defecto— sobre el `--json` que vuelca
`scripts/verificar-impresos.ts`: tabla por campo y hoja, media/σ/p50/p95 por grupo, y el CORTE
del fondo con su margen (papel máximo frente a no-papel mínimo). Antes leía la BD del Studio,
que ya no existe; leer corridas persistidas tampoco calibraba nada, porque lo que hay que mirar
es lo que mide el papel de hoy con el motor de hoy. Grupo «sin/con firma» =
`--sin=<patrón>`/`--con=<patrón>` sobre el NOMBRE DEL ARCHIVO (lo que el dueño controla); sin
patrón manda la GEOMETRÍA medida (`firma_fuera_de_papel`), nunca el estado del motor, que es
circular: el umbral decide el estado y el estado sugeriría el umbral. El agregado NO se escribe
en el repo (V6): solo con `--salida "<ruta en Temp>"`.

Lo que midió la ronda #35 —publicada como fila #53 de `CAMBIOS.md`— sobre las 13 cajas de
firma del corpus (9 hojas, 2026-12-04): el negro CRUDO del fondo de la banda separa **6,8×** lo
que es papel de lo que es sombra — sobre papel `0.000–0.081` en fotos y `0.007–0.041` en
escaneados, fuera de papel `0.553–1.000`. Con ese corte (`PISO_NO_PAPEL = 0.5`) las dos cajas que
cerraban `firma_con_tinta` sobre la sombra del escritorio pasan a `requiere_revision
[firma_fuera_de_papel]`; la densidad de trazo no significa nada si el fondo no es papel, porque el
binarizador adaptativo llama «trazo» a cualquier cosa oscura cuando media caja es sombra.

**La guarda vive en el motor desde la ronda #35**, no solo en el arnés: `PISO_NO_PAPEL` se declara
una sola vez en `packages/scanner-core/molde/imageproc.ts` y lo importan el motor
(`medirFondoZona`, aplicado en los tres sitios donde una caja de firma puede cerrar `ok` —
`evaluarCampo`, la posición proyectada y `aplicarEscalonTinta`), el arnés
(`scripts/verificar-impresos.ts`, que sigue midiendo el fondo POR SU CUENTA sobre el papel
decodificado: dos caminos independientes sobre el mismo corte, si divergen el gate lo ve) y el
agregado `scripts/medir-tinta-firmas.ts`, que lee la constante vigente en vez de copiarla. Es
guarda NEGATIVA: niega `ok` y dicta `requiere_revision`, jamás convierte un vacío en firma. Versión
del contrato: `MOLDE_UNIVERSAL_VERSION 3.6.0` (aditiva; `SCHEMA_VERSION_MOLDE` no cambia).

El detalle del «no identificado» vive en el total, no en la página: `res.motivo` =
`{paginas, buscadas[], anclas_lectoras:{declaradas,encontradas}}`
— qué se buscaba y cuántas anclas lectoras aparecieron, para
distinguir «no es este documento» de «no se lee».

Veredictos del visor (`apps/molde-studio/src/components/studio/verificacion-veredictos.ts`):
`ok` verde, `tenue` ámbar (`requiere_revision`, `umbral_al_borde`, `zona_vacia`),
`ausente` rojo (`no_encontrado`, `firma_pendiente`). Regla del dueño (2026-11-30):
**una firma sin trazo se marca en ROJO** — `estado:'firma_pendiente'` ⇒ chip rojo,
tarjeta «FALTA FIRMA», sublínea «Obligatorio · Sin trazo de firma». No es «para
revisar» ni «TRAZO VÁLIDO».

Para `ancla_relativa` (calibrada), `zona.{x,y}` es el **offset desde el ancla**;
para `zona_fija`, `zona` es el rectángulo absoluto. Ambas requieren medir la
referencia en Studio: desde un chat, no las uses.

---

## 6. Trampas medidas (no las repitas)

Salió de medir con papeles reales (ver `lessons/INDEX.md`, patrones P1–P19):

- **El molde no es el papel.** Los rótulos del molde pueden no existir en la
  variante real: se midió un comprobante sin «DATOS DEL COMPRADOR» y sin
  «N.º Operación», y un recibo donde «La suma de» se lee «1 de:» y «N.º Recibo»
  se lee «N.* Recibo». Por eso: anclas que se ven **de verdad** + `variantes`.
- **Un obligatorio sin geometría segura no es «falta», es «no se pudo
  verificar».** El motor lo distingue; no fuerces un rechazo con patrones
  estrictos sobre campos rotados o cortados.
- **Las firmas no se leen por OCR.** Van como `tipo: "firma"` + `umbral`; una
  firma obligatoria sin rúbrica es `PENDIENTE DE FIRMA` (archivable).
- **La tinta no tiene umbral universal.** `0.02` es el valor de los moldes
  reales; si calibras con una foto, verifica con al menos una con tinta y una
  vacía del **mismo papel**.
- **Nada de datos personales en el repo.** Las fotos de prueba quedan fuera
  del repositorio; los moldes no llevan URLs remotas ni dataURLs pesadas.
- **El `:` de un rótulo no protege nada.** Tamiz normaliza acentos y puntuación
  antes de buscar, así que el ancla `Recibo:` compite con el título «RECIBO DE
  PAGO» y el campo devolvía `PAGO` (también `Recibi de:` → `PAGO`). Anclas de
  tres o más palabras y faro que empiece **debajo** del título.
- **Campo de texto sin `patron` puede decir `ok` a una basura.** Medido: el
  campo «Recibí de» marcó `ok` al 95 % sobre el valor `PAGO`. El `patron` es la
  única señal que separa «leyeron bien» de «leyeron otra cosa»; `limpiar_valor`
  se aplica **antes** del `patron` (por eso `_31/12/2024` pasa con
  `([0-9]{2}/[0-9]{2}/[0-9]{4})`).
- **Un faro de página entera es un faro sin información.** Con `y: 0, h: 1`
  gana la cabecera. Los faros se derivan de **las dos fotos**: si el rótulo cae
  en bandas distintas, el faro tiene que cubrir las dos.
- **G-11: Tamiz ya no aprueba el sobrante de un rótulo.** Si un campo de texto
  no declara `patron` (ni `limpiar_valor`) y su valor resulta ser el trozo que
  sobra de una línea escrita toda en mayúsculas, el motor marca
  `valor_es_rotulo` y el campo va a revisión humana en vez de `ok`. Coste para
  el molde: un valor legítimo que pueda ir en mayúsculas (`BOGOTÁ`,
  `TRANSFERENCIA`) necesita su `patron` declarado para poder aprobarse. Medido
  en las 9 fotos del corpus: 0 campos degradados — los moldes cuidados ya
  traían patrones.
- **Los votos del arnés son rótulos, no memoria de papel.** Medido 2026-12-03 sobre
  el sidecar real de Studio: empaquetar «todas las palabras del OCR de la
  referencia» metía **103 votos**, de los cuales **97 no son ningún rótulo
  declarado** —son contenido de UN documento ya impreso (nombres, números de
  identidad, importes, IBAN)—; votados así, solo casaban 26 en otro recibo del
  mismo formato (esta última cifra es de la pantalla de verificación: en el repo no
  hay más que un sidecar, así que no es reproducible). El arnés se enderezaba con
  memoria del papel: regla 6 del criterio. Desde aquí `votosAnclasRef`
  **construye** los votos desde `vocabDeRotulos(molde, pagina)` y `votosDeArnés`
  **readmite** por ese vocabulario tanto el paquete del JSON como el que el host
  pase por `opts.refPaginas` — la primera versión filtraba solo el JSON, y como
  `refPaginas` tenía prioridad el agujero seguía abierto por esa puerta. El
  contrato no decide qué vota; lo decide la autoría. La prueba es de datos
  variables: dos hojas del MISMO formato con otro contenido tienen que dar **los
  mismos pares de votos** (`packages/scanner-core/molde/votos-ref-anclas.test.ts`;
  comprobado por mutación: quitar la admisión, la aparición única, el
  un-voto-por-línea o el cupo rompe tests).
  Dos trampas dentro del arreglo, ambas medidas en la referencia real del recibo:
  buscar el rótulo con `buscarAncla` (umbral difuso 0,72) anclaba **tres votos
  fantasma al título** («Recibo:», «N.º de recibo» y «N.9 Recibo» casaban con
  «RECIBO DE PAGO»: es el patrón P1) y un rótulo impreso dos veces («Firma», una
  por firma; «Fecha:», en cabecera y en «Fecha de pago:») votaba desde una
  posición que la hoja no afirma. Por eso la búsqueda del productor es EXACTA
  palabra a palabra (`ocurrenciasDeFrase`, que arma la secuencia token a token
  porque «N.ºRecibo:» se normaliza en dos palabras), exige **una sola aparición** y
  **un voto por línea física**, donde gana el rótulo más largo.
  Coste honesto: el recibo real pasa de 103 votos a **7 declarados** (0 de papel),
  y si una plantilla densa pasa el cupo (`ARNES_REF_MAX = 24`) el recorte se hace
  con paso uniforme: cortar por orden de línea dejaba la zona de firmas sin
  soporte, que es justo donde más falta hace.

---

## 7. Cómo importarlo en Tamiz

Ciclo completo desde el celular:

1. **Descargar la guía** en RESUMEN (botón «Descargar guía para el chat (.md)»,
   servida en `/guia/molde-universal-chat.md`).
2. **Chat de IA**: adjuntar la guía + **dos fotos del mismo documento con datos
   distintos**. La FASE A muestra qué es fijo vs variable, propone campos y
   **recomienda cuáles deben ser obligatorios**; con la confirmación, la FASE B
   entrega el `.molde.json`.
3. **Cargar en Tamiz** — por `importarMoldeDesdeTexto` (límite 2 MB, sin `eval`,
   sin URLs remotas), desde la pantalla RESUMEN: «Seleccionar archivo local», o
   pegar el JSON en «o pega el JSON (generado por un chat de IA)» → «Usar JSON
   pegado». (El panel DEV de moldes salió del repo con la limpieza del
   2026-12-06: la puerta de carga es la de RESUMEN, `registrarMolde`.)
4. **Probar**: el escáner identifica el papel y muestra los datos extraídos
   campo por campo.
5. **Segunda ronda (casi siempre hace falta)**: no escribas la lista a mano.
   Abre el documento en REVISIÓN y cópiale al chat, por cada campo que falló,
   el valor mostrado y sus banderas (`ancla_no_encontrada`, `patron_no_cumple`,
   `relacion_ambigua`, `ancla_colision`, `valor_es_rotulo`) — todo eso está en
   el panel de verificación. Pide que corrija **solo** eso. (El botón «COPIAR
   DIAGNÓSTICO PARA EL CHAT» salió del panel por decisión del dueño
   2026-12-03 — va al visor «VER LO LEÍDO», aún pendiente — y con la limpieza
   del 2026-12-06 su módulo de texto se retiró con D1.) Medido en 5 fotos reales
   de un recibo: molde de chat de primera entrega → 2/5 papeles identificados y
   1/8 campos `ok`; tras una ronda de diagnóstico con las líneas OCR de verdad →
   5/5 identificados y 5-7/8 campos `ok`. En ambos casos **0 falsos `ok`**:
   Tamiz nunca aprobó un dato que no podía justificar, así que la primera
   entrega ya era segura, solo era torpe.
6. **La app manda.** El arnés de consola hace **un solo pase PSM 3**, sin OCR
   por recorte ni `warp`; la app sí los usa. Medido con el mismo molde en la
   misma foto: 7/8 en el arnés contra 3/8 en la app (`…-firmas-vacias-02`) y
   3/8 contra 4/8 en `…-firmas-vacias-01`. El arnés sirve para comparar moldes
   entre sí y para ver qué anclas nunca aparecen; el veredicto que vale es el
   del panel de Tamiz en el dispositivo.

Para comprobar un molde concreto contra fotos reales, sin que el catálogo
empaquetado influya:

```bash
# desde la raíz del monorepo; el corpus queda fuera del repo
bun scripts/verificar-impresos.ts --imagenes "C:/ruta/al/corpus" \
  --molde apps/tamiz/public/ejemplos/mi-molde.molde.json --sin-control
```

`--sin-control` desactiva el control de exclusividad contra la plantilla del
catálogo (útil para evaluar un molde de chat huérfano); el arnés imprime además
`anclas H/M · seen=[…] · missing=[…]` por foto, que es exactamente el texto que
hay que devolverle al chat.

En modo AUTO, la app elige la plantilla por sus anclas; el molde activo solo
desempata. Con `meta.origen: "operador"` tu molde nunca es reemplazado por el
catálogo empaquetado.

### Un papel, una fila (invariante desde 2026-12-05)

La biblioteca IndexedDB (`almacen.ts`) clavea cada fila por el **papel que
describe**, no por los bytes del archivo: `idDe(molde) = molde_<slug(último
segmento de documento || nombre)>`. El `documento` del catálogo viene con prefijo
de familia (`generico/recibo_pago`) y el molde escrito a mano suele decir
`recibo_pago`: el prefijo es el anaquel, no la hoja, por eso la clave toma solo el
último segmento. `mismoPapel(a, b)` es la única regla de identidad — clave de
documento igual **o** `slug(nombre)` igual — y la comparten `guardarMolde`, el
barrido del catálogo (`absorberDuplicados`) y el router (`dedupPapel`), para que no
puedan contradecirse.

Por qué: mientras la fila se claveó por `checksum`, cada re-guardado del mismo
recibo abrió una fila nueva (el `geometria_ref` de la ronda #53 cambió el hash).
Medido en el A56: **9 filas, tres del mismo recibo**, y la copia de Studio —sin
`geometriaRef` y con anclas sin `rect`— ganaba el acta y tapaba al molde bueno.
Un papel con dos candidatos no es «más robusto», es una lotería.

Reglas que de ahí siguen:

- Volver a guardar el mismo papel **actualiza la fila** en vez de acumularla, y
  absorbe las filas huérfanas del mismo papel.
- **La fila del operador gana**: un molde con `meta.origen: "operador"` no se
  absorbe ni se pisa; `guardarMolde` responde `intactaPorOperador: true` y la app
  lo dice en pantalla.
- El `slug` es tolerante a tildes, mayúsculas, barras y espacios, así que
  `generico/recibo_pago` y `Generico / Recibo Pago` son el mismo papel; **no** lo
  son dos textos de documento distintos, y la autoría se corrige a mano, no
  adivinando.
- Duplicar un molde en Studio (`duplicar()`) **conserva** `documento` a propósito:
  la copia declara el mismo papel y el dispositivo la absorbe, que es lo que se
  quiere cuando estás iterando sobre una plantilla.
- Borrar el duplicado del celular es una decisión del operador (botón BORRAR del
  panel), no del catálogo: la protección del operador es justo lo que impide que
  una siembra borre trabajo ajeno.

Para comprobar un molde contra fotos reales antes de confiar en él:

```bash
# desde la raíz del monorepo; el corpus queda fuera del repo
bun scripts/verificar-impresos.ts --corpus "C:/ruta/al/corpus"
```

---

## 8. Documentos hermanos

- `apps/tamiz/public/guia/molde-universal-chat.md` — la guía que se descarga
  desde la app para autoría por chat (2 fotos + confirmación de obligatorios).
- `docs/PROBAR-EN-EL-CEL.md` — checklist de prueba real en el celular por LAN.
- `apps/molde-studio/docs/FORMATO-MOLDE.md` — referencia completa del contrato
  (incluye `grupos`, `layout`, `fixtures`, `si_no`, voto de anclas).
- `lessons/INDEX.md` — patrones de fallo medidos (P1–P19) y sus mitigaciones,
  con la tabla de fichas condensadas (D5 2026-12-06); sustituyen al retirado
  `MOLDE-SPEC.md`. Regla de documentación: un molde solo se documenta
  cuando funciona y está verificado en Tamiz.
### Contexto de los recortes por ancla

En firmas y campos manuscritos con ancla, `margen_muestra` admite cuatro fracciones entre 0 y 1 en orden izquierda, arriba, derecha y abajo. Se multiplican por el ancho o el alto de la zona localizada en la foto. Por ejemplo, `[0.1, 0, 0.1, 0.5]` extiende el recorte visible un 10 % a cada lado y un 50 % hacia abajo para incluir la línea y el rótulo. La zona interior determina la lectura. El contexto visible se limita al borde de la foto y no aporta tinta al dictamen. Sin esta propiedad se conserva el encuadre anterior.
