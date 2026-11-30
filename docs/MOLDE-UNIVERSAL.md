# Molde universal v3.4.0 — formato para autoría desde un chat de IA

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
| No puede decidir cuánta tinta es “firma” | `tipo: "firma"` + `firma_esperada: true` + `umbral` conservador (0.02). El umbral fino se calibra después con ejemplos (Studio o sonda). |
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
- `version` no se valida, pero usa `"3.4.0"` (la versión del contrato).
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
| `validaciones` | array | no | `regla` ∈ `igualdad` (sumas: `"a == b + c"`) o `rango` (fechas: `"fecha_pago >= fecha_emision"`). Parser seguro: IDs y números, no código. |
| `huella` | objeto | no | `frasesClave` **3 a 5** frases de cabecera + `paginas?`, `franja?`, `minFrases?`. Identificación barata (1-2 s). |
| `meta` | objeto | recomendada | `{ origen: "operador", orden?, etiquetas?, etiquetaCampos? }`. `origen: "operador"` evita que el catálogo pise el molde. |
| `paginasRef` | array | no | Imágenes de referencia. **Prohibidas las URL http(s)**; usa dataURL o rutas locales. El archivo completo ≤ 2 MB. |
| `grupos`, `layout`, `fixtures`, `schemaVersion` | — | no | Avanzados (voto, layout estructural, verdad de terreno). `schemaVersion` ≤ 1. Se documentan en `apps/molde-studio/docs/FORMATO-MOLDE.md`. |

### Campo (`campos[]`)

| Clave | Tipo | Requerida | Notas |
| --- | --- | --- | --- |
| `id` | string único | **sí** | Sin espacios; se referencia en `respaldos`/`validaciones`. |
| `etiqueta` | string | **sí** | Nombre visible. |
| `pagina` | entero ≥ 1 | **sí** | |
| `tipo` | `texto` \| `presencia` \| `firma` \| `checkbox` | **sí** | `texto` = OCR; los otros = medición de tinta. |
| `estrategia` | `zona_fija` \| `ancla_relativa` \| `ancla_relacional` | **sí** | Desde chat usa `ancla_relacional` (las otras dos necesitan calibración en Studio). |
| `zona` | `{x,y,w,h}` números | **sí** | En `ancla_relacional` es «finura»: `{0,0,0,0}` = heredar el candidato. |
| `umbral` | número en [0,1] | **sí**, salvo `herencia[tipo].umbral` | Densidad de tinta. Los moldes reales usan `0.02`. |
| `obligatorio` | boolean | no (recomendado) | Un obligatorio ausente de verdad ⇒ `RECHAZADA`; incierto ⇒ revisión. |
| `ancla` | `{texto, rect?, desambiguadores?}` | **sí** en estrategias con ancla | `texto` literal de la imagen, no vacío. `rect` es opcional (solo dibujo/fallback); sin él, si el ancla no aparece en el OCR el campo queda incierto. |
| `ancla_respaldo` | string | no | Grafía alternativa del rótulo cuando la principal no aparece. |
| `zona_busqueda` | `{x,y,w,h}` 0-1 | **sí** en `ancla_relacional` | EL FARO: zona aproximada donde vive el ancla. Debe estar dentro de la página (`x+w ≤ 1`, `y+h ≤ 1`, `w>0`, `h>0`). Fuera del faro no existe nada. |
| `relacion` | `{direccion, que, orden, indice?}` | muy recomendada | `direccion` ∈ `arriba`/`abajo`/`izquierda`/`derecha`; `que` ∈ `zona` (banda adyacente, caso normal) / `linea` / `caja`; `orden` ∈ `mas_cercano` / `indice` (1-indexado). **Si la omites, el motor asume `arriba/zona/mas_cercano`** — para un valor a la derecha hay que declararlo. |
| `extraccion` | `{modo, radio?}` | muy recomendada | `modo` ∈ `rect` (default), `linea_ancla` (valor antes o alrededor del rótulo), `resto_linea` (valor a la derecha en la misma línea), `siguiente_linea` (valor en la línea de abajo). `radio` ∈ (0, 0.5]. |
| `patron` | regex string | no | Se evalúa **anclado** (`^(?:…)$`). Escapa las barras en JSON (`\\d`, `\\s`). |
| `limpiar_valor` | regex string | no | Si el OCR pega la etiqueta al valor, extrae el primer grupo de captura antes de validar `patron`. |
| `desambiguadores` | string[] | no | Textos que deben aparecer **cerca** del ancla para aceptar el hit (evita confundir «Fecha» de cabecera con «Fecha de pago» del pie). |
| `htr` | boolean | no | Campo manuscrito: nunca se da por bueno automáticamente. |
| `realce` | boolean | no | Reintento con realce si la primera lectura falla (fotos de baja calidad). |
| `firma_esperada` / `min_trazos` | boolean / entero ≥ 1 | no | Endurecimiento de firmas: sin tinta suficiente ⇒ bandera, nunca `ok` silencioso. |
| `destacado` | boolean | no | Resalta el valor en la lista de datos. |

Para `ancla_relativa` (calibrada), `zona.{x,y}` es el **offset desde el ancla**;
para `zona_fija`, `zona` es el rectángulo absoluto. Ambas requieren medir la
referencia en Studio: desde un chat, no las uses.

---

## 6. Trampas medidas (no las repitas)

Salió de medir con papeles reales (ver `lessons/INDEX.md`, patrones P1–P15):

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
  se aplica **antes** del `patron` (por eso `_05/02/2026` pasa con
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

---

## 7. Cómo importarlo en Tamiz

Ciclo completo desde el celular:

1. **Descargar la guía** en RESUMEN (botón «Descargar guía para el chat (.md)»,
   servida en `/guia/molde-universal-chat.md`).
2. **Chat de IA**: adjuntar la guía + **dos fotos del mismo documento con datos
   distintos**. La FASE A muestra qué es fijo vs variable, propone campos y
   **recomienda cuáles deben ser obligatorios**; con la confirmación, la FASE B
   entrega el `.molde.json`.
3. **Cargar en Tamiz** — dos caminos, ambos validan con
   `importarMoldeDesdeTexto` (límite 2 MB, sin `eval`, sin URLs remotas):
   - **Pantalla RESUMEN**: «Seleccionar archivo local», o pegar el JSON en
     «o pega el JSON (generado por un chat de IA)» → «Usar JSON pegado».
   - **Panel DEV → «MOLDES (UNIVERSAL v3)»**: IMPORTAR ARCHIVO o «APLICAR JSON
     PEGADO» → GUARDAR EN EL DISPOSITIVO → ACTIVAR.
4. **Probar**: el escáner identifica el papel y muestra los datos extraídos
   campo por campo.
5. **Segunda ronda (casi siempre hace falta)**: no escribas la lista a mano. En
   el panel de verificación de Tamiz pulsa **«COPIAR DIAGNÓSTICO PARA EL CHAT»**
   y pégalo tal cual en el chat: ya trae el molde, cuántos campos salió `ok`, y
   por cada campo que falló el valor que Tamiz mostró y sus banderas
   (`ancla_no_encontrada`, `patron_no_cumple`, `relacion_ambigua`, `ancla_colision`,
   `valor_es_rotulo`). Pide que corrija **solo** eso. Medido en 5 fotos reales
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
- `lessons/INDEX.md` — patrones de fallo medidos (P1-P15); sustituyen al
  retirado `MOLDE-SPEC.md`. Regla de documentación: un molde solo se documenta
  cuando funciona y está verificado en Tamiz.
- `lessons/INDEX.md` — patrones de fallo medidos (P1–P15) y sus mitigaciones.