# Plan de autonomía — reconocimiento con segunda pasada y triangulación a destino

## Envío pendiente para la demo de campo (decisión posterior)

Tamiz conserva en IndexedDB la imagen ya verificada y los dos identificadores de destino para
completar una entrega GLPI aun si se cierra Chrome. El motor de lectura no consulta esta cola.
La entrega elimina el registro solo tras comprobar en GLPI el enlace al ticket, recuperar los
mismos bytes y confirmar el estado cerrado. El operador puede cancelar un pendiente retenido.
Esta excepción de salida temporal sustituye la decisión anterior de reintento manual para
la demo habilitada con `NEXT_PUBLIC_TAMIZ_COLA_DEMO=1`. Fuera de ese modo se conserva el flujo
existente. Ver la configuración y las pruebas en `services/gestor-glpi/README.md`.

> **Clase:** `vigente` (plan de trabajo; se cierra con sus filas en `docs/CAMBIOS.md`, #107–#113).
> **Origen:** decisión del dueño (2026-12-12): el objetivo del producto pasa a **enviar automáticamente**
> el documento al destino correcto (ticket GLPI). La BD de tickets deja de ser solo destino y pasa a
> ser **fuente auxiliar de confirmación de destino** (no completa campos del documento).
> **Ajuste v2.1 (misma fecha):** prueba REAL contra GLPI con arquitectura ABIERTA (interfaz
> `DestinoTicket`; hoy `GlpiDestinoAdapter`; mañana otro sistema = otro adaptador, el motor no se toca),
> **cero persistencia** (todo el diagnóstico vive en memoria de sesión, guarda V6 intacta) y el token
> de GLPI NUNCA en el bundle del navegador (proxy fuera de Tamiz).
> **Alcance:** `packages/scanner-core/molde/` + apps `tamiz` y `molde-studio` + `services/`.

## 0. Contrato en una frase

*El documento se envía solo donde la BD confirma que va; la BD no completa campos del documento,
solo confirma el destino; el diagnóstico técnico vive en memoria durante la sesión y nunca se
persiste ni se expone como payload.*

## 1. Lo que YA existe (verificado en `main @ ea0fa4f`, no se reinventa)

| Pieza | Dónde | Uso en este plan |
| --- | --- | --- |
| OCR global de página (upscale → B/W → margen 3% → DPI 300) | `molde/ocr-pagina.ts` | Base de la lectura; conf por palabra (`PalabraOcr.conf`) ya disponible |
| Mapa OCR global (`textoEnRect`/`extraccion`/`relacion`) | `molde/universal-engine.ts` | Fuente de la primera lectura |
| Relectura de zonas de baja confianza (la «segunda pasada» del motor, 2026-12-08) | `molde/reescala-zonas.ts` + `apps/tamiz/.../bridge/ocr-zonas.ts` | El canal palabra-clave SE EXTIENDE desde aquí: `cajaDePalabras` (unión de bboxes), modo palabra con PSM 7→8 + `whitelistDePatron`, fusión por reemplazo (`fusionarPalabras`), adopción solo si no empeora |
| Rescate declarativo del ancla | `campo.rescate_ancla` (v3.5.0) | Modelo de canal acotado con bandera y veredicto propio |
| Acta con palabras y crop por campo | `ResultadoCampoUniversal.palabras` / `.crop` | Base de la evidencia (`evidenciaDeCampo`, derivada — sin tocar el motor) |
| Cliente GLPI V1 (adjunto multipart) + HL GLPI 12 (Bearer, búsqueda RSQL) | `scripts/gestor/glpi-client.ts` | Reutilizado por el proxy; `attachDocument` HL es imposible MEDIDO (sin multipart; `filename` readOnly) → adjunto por V1 o falla ruidosamente |
| Gestor foto→GLPI + diccionario de empresa | `scripts/gestor/envio.ts` + `scripts/empresa/diccionario.ts` (fila #100) | Arquitectura de referencia; regla del dueño «al gestor solo `ENVIADA`» |
| Veredictos y banderas | `molde/veredicto-campo.ts` (`BANDERAS_NO_LECTURA`, `nuncaOk()`) | Única verdad de los veredictos; los motivos de destino viven en la capa de envío, jamás como enum paralelo |

## 2. Lo que se construye

### 2.1 Evidencia ajustada a la palabra (F1)
`EvidenciaCampo { fuenteEvidencia: 'ocr_global' | 'segunda_pasada' | 'sin_lectura'; bboxUsado; bboxesPalabras; cropUsado }`,
DERIVADA del acta por `evidenciaDeCampo()` (pura): la palabra usada (`palabras` rol `valor`), unión de
bboxes si fueron varias, rect fijo + «sin lectura» si no leyó (nunca inventar), `segunda_pasada` cuando
el campo trae la bandera `zona_reescalada`. Formato legible en `forense.ts` + consumidor en `ReviewView.tsx`.

### 2.2 Canal `rescatePalabraClave` + normalizadores (F2)
Sobre `zonasReescalables`: (a) disparo por campo con `confianzaOcrMinima` (default declarado `0.70`; sin declaración manda el piso global `CONF_MIN` 0.5) además del
piso global `CONF_MIN`; (b) priorización estricta: campos con `esIdentificadorDestino: true` primero
(de menor `conf` a mayor), resto después; (c) presupuesto PROPIO `maxPalabrasClaveRescate` (default `3`,
separado del tope `MAX_ZONAS_REESCALA = 6`); (d) whitelist derivada del `normalizador` declarado
(`solo_digitos` → `0123456789`, `alfanumerico_mayus` → `A-Z0-9`) como fallback de `whitelistDePatron`.
**Doctrina:** una relectura REPLACEA sus palabras en el mapa único (ya implementado); un campo SIN
tokens se relee por LÍNEA (comportamiento medido 2026-12-08 que rescató 4 campos reales) — la
prohibición del plan original («vacío ⇒ sin segunda pasada») aplica a escalaciones más allá de la
línea del rótulo, que quedan FUERA de alcance.

### 2.3 Contrato 3.7.0 (F3)
Siete propiedades declarables (aditivas; sin ellas el motor corre idéntico):
- **Campo:** `confianzaOcrMinima` (default DECLARADO en Studio 0.70; sin declaración el piso efectivo es el global `CONF_MIN` 0.5) · `esIdentificadorDestino` (false) · `normalizador: 'ninguno' | 'solo_digitos' | 'alfanumerico_mayus'` ('ninguno')
- **Molde:** `umbralTriangulacion` (0.75) · `margenDesempate` (0.05) · `maxPalabrasClaveRescate` (3) · `envioAutomatico` (false)
Bump `MOLDE_UNIVERSAL_VERSION` 3.6.0 → 3.7.0 + validaciones de rango en `esMoldeUniversal`/`erroresMolde`
+ fixtures golden + `docs/MOLDE-UNIVERSAL.md` + `FORMATO-MOLDE.md` (invariante 2, mismo commit).

### 2.4 Triangulación de destino (F4)
Interfaz `DestinoTicket` + `DestinoTicketMock` determinista (CI sin red) + motor puro `decidirDestino`:

```
score = 0.75 · I_llave_primaria + 0.15 · I_documento_cliente + 0.10 · I_tipo_documento
```

Sin llave primaria el score máximo es 0.25 < 0.75 ⇒ **retención siempre** (comportamiento correcto,
no bug; declarado para la demo). Los 8 motivos de destino (`enviado`, `enviado_por_confianza`,
`destino_ambiguo`, `destino_confianza_insuficiente`, `destino_no_encontrado`, `documento_ya_presente`,
`destino_no_confirmado_bd`, `molde_sin_identificadores_destino`) son **estados de la capa de envío**;
los motivos de campo (`campo_obligatorio_no_leido`, `confianza_baja`, firma, documento no identificado)
siguen viviendo en banderas/veredictos existentes — cero listas paralelas.

### 2.5 Adaptador GLPI + proxy (F5)
- **Proxy fuera de Tamiz:** `services/gestor-glpi/` (servidor bun, patrón `sidecar-dla` + shim efímero del
  gestor) que importa `scripts/gestor/glpi-client.ts`. Credenciales SOLO en su env (`GLPI_URL`,
  `GLPI_ACCESS_TOKEN` HL / `GLPI_USER_TOKEN` V1). Tamiz (estático en Cloudflare, `output: "export"` —
  sin API routes, precedent: la api `e14` se retiró) llama al proxy por URL configurable; nada de tokens
  en el bundle.
- **Adjunto:** por V1 (`crearCliente()`, multipart medido) cuando haya `GLPI_USER_TOKEN`; por HL es
  **imposible MEDIDO** (el propio cliente lo documenta y falla ruidosamente) — no se inventa un camino.
- **Sin cola offline en esta fase** (decisión del dueño para la demo): fallo de red ⇒ fallo visible de la
  operación, reintento manual desde la pantalla de revisión.

## 3. Pendientes declarados de esta fase

* **`documento_ya_presente` con GLPI real:** el proxy aún no consulta los adjuntos del ticket; el motivo está probado contra el mock (CI) y con GLPI real la segunda copia la frena el operador en la pantalla de envío. Pendiente: `Document_Item` por ticket + definición estable de «tipo».
* **Contador shadow→autónomo:** sin hogar medido; la bandera se activa a mano por molde (ver §3 abajo).
* **Medición física:** exige corpus firmado, tickets semilla y moldes medidos — «no medido» hasta entonces (§5).

## 3b. Activación del envío automático

Todo molde nace `envioAutomatico: false` (pre-asignación de 1 clic). El plan original pedía 30 corridas
shadow sin correcciones antes de `true`; el contador no tiene hogar medido aún (candidato: `meta` del
molde en Studio, alimentado por el gestor) — **queda como pendiente abierto**, la bandera se activa
manualmente por molde.

## 4. Fuera de alcance (explícito)

* Persistir diagnóstico o documento (IndexedDB/localStorage/ficheros) — guarda V6.
* Token GLPI en el navegador.
* Nivel 3 (re-OCR de página entera con otro PSM/resolución) — ya existe como sondeo de 2200, no se toca.
* Cambiar el criterio de tinta (r23), D-7/F-E, la regla 7, el gate estructural (`pipeline.ts` etapa LAYOUT).
* Cola persistente offline con reintentos (fase posterior, requiere decisión de privacidad propia).

## 5. Verificación y cierre

* Gate completo por fase (`bun run verificar` — la UNIÓN de los 20 bloques), fila #107–#113.
* Fixture golden actualizados con DEFAULTS (jamás datos de documento: regla 6, FORMA no DATO).
* Físico: la demo end-to-end exige corpus firmado del dueño, tickets semilla en GLPI y moldes medidos
  en Studio — mientras no existan, todo lo físico se declara **no medido** (fila #103 precedent).
