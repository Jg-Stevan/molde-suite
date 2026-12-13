# Proxy GLPI — `services/gestor-glpi` (plan de autonomía, fila #112)

## Ensayo con envío pendiente

El 13 de diciembre de 2026 se probó en XAMPP la ruta V1
`http://127.0.0.1:8080/api.php/v1`. Para la demo local, si no hay tokens
configurados, el proxy admite `GLPI_USUARIO_LOCAL` y `GLPI_CLAVE_LOCAL`
solo en el entorno del proceso, con origen y tickets de prueba configurados
y escucha en 127.0.0.1. Mantén las credenciales fuera del historial, del
cliente web y de los archivos. La API debe permitir acceso con credenciales.

### Evidencia del ensayo de escritorio del 13 de diciembre

Con el servicio de entrega inaccesible, se importaron ambos F-01 sintéticos
en el navegador integrado. Los dos mostraron 100 % y siguieron pendientes al
cerrar y abrir la pestaña. La primera carga devolvió HTTP 500 porque PHP
recibió el manifiesto como archivo. Se verificó que ambos tickets seguían
nuevos. Tras enviar el manifiesto como texto, Tamiz reintentó automáticamente.

| Molde | Ticket nuevo sin adjuntos | Documento abierto desde GLPI | Resultado |
| --- | --- | --- | --- |
| Recibo 2.7.15 | 24 | 11 | Cerrado |
| Comprobante 1.4.3 | 25 | 12 | Cerrado |

Ambas vistas ampliadas decodificaron imágenes de 1625 × 2105. El registro
de Apache mostró dos altas de documento, dos enlaces y un cambio de estado
por ticket. Tamiz mostró 0 pendientes y 2 confirmados. Estos tickets ya
están cerrados. Para el siguiente ensayo usa otras claves ficticias únicas
con sus propios tickets. Quedan por probar el cierre completo de Chrome sin
red, la captura física en el A56 y la repetición por el operador.

Configura V1 (`GLPI_URL`, `GLPI_USER_TOKEN` y, si aplica, `GLPI_APP_TOKEN`) en
el entorno del proxy. Selecciona una sola credencial de cliente. Define
`GLPI_TICKETS_DEMO` como los dos números autorizados separados por coma y
`TAMIZ_ORIGEN_DEMO` como el origen exacto de Tamiz en el navegador.
El servicio abre la sesión V1 al primer uso. En modo demo exige ese origen,
desactiva el endpoint de escritura anterior y habilita `POST /entregar`.

En la descripción de cada ticket de prueba coloca una marca
`[TAMIZ_LLAVE:VALOR]` y una `[TAMIZ_CLIENTE:VALOR]` con los identificadores
normalizados de su propia hoja. La llave debe identificar un solo ticket en GLPI.
Mantén dos tickets separados por pasada y reserva los del dueño.

Construye Tamiz con `NEXT_PUBLIC_TAMIZ_COLA_DEMO=1` y
`NEXT_PUBLIC_PROXY_DESTINO` apuntando al servicio. En cámara usa un origen
seguro. Para un ensayo local con Android también se puede usar
`adb reverse tcp:3100 tcp:3100` y `adb reverse tcp:3290 tcp:3290` y abrir
`http://127.0.0.1:3100`. Para simular el corte con ADB, corta el acceso
del navegador al proxy o detén el proxy de la demo, porque ADB puede
seguir transportando tráfico con el wifi apagado.

Para escritorio en PowerShell, desde `apps/tamiz`:

```powershell
$env:BUILD_STATIC='1'
$env:NEXT_PUBLIC_TAMIZ_COLA_DEMO='1'
$env:NEXT_PUBLIC_PROXY_DESTINO='http://127.0.0.1:3290'
bun run build
bun scripts/servir-demo.mjs
```

El servidor estático escucha en loopback. Usa exactamente el origen
`http://127.0.0.1:3100` en el navegador y en `TAMIZ_ORIGEN_DEMO`. Antes de
cortar la conexión, abre Tamiz, importa los moldes y completa el arranque
de los recursos OCR y de revisión para que el Service Worker pueda servirlos.

Desde la raíz, `bun scripts/gestor/preparar-moldes-demo.ts` genera dos candidatos
en `scripts/resultados/moldes-demo/` a partir de los fixtures de contrato.
Importa versiones de prueba de los dos moldes con `envioAutomatico: true`.
Cada uno declara exactamente dos campos obligatorios con
`esIdentificadorDestino: true`: el número de operación/recibo con
`alfanumerico_mayus` y el cliente con `solo_digitos`. Revisa cada resultado
en Tamiz antes de habilitar esos moldes para una pasada de envío.

El arnés de escritorio acepta `--imagenes <carpeta> --archivo <nombre>` junto a
`--molde <ruta>` para repetir un control sin exportar lecturas. Usa los dos
F-01 firmados del lote generado. El comprobante 1.4.3 exige la operación
impresa con formato OP-AAAA-NNNNNN y fecha completa impresa en cursiva.
Para fechas manuscritas conserva el molde original con revisión HTR.
Comprueba el documento del comprador y la firma del comprador o autorizado.
En el recibo 2.7.15 comprueba el número de recibo, el documento del pagador
y las firmas requeridas. Contrasta los datos con los originales antes de
preparar los tickets. Nunca derives el destino esperado de la lectura OCR.
El arnés comprueba cortes de columna y revisión HTR. Repite la prueba en
Chrome porque el navegador hace su propia lectura y verifica la cola real.

Con Tamiz preparado y el proxy inaccesible, captura las hojas, verifica los
dos pendientes y recarga sin red. Reconecta y verifica en GLPI cada adjunto
y el estado cerrado. Tamiz borra la copia pendiente después de confirmar los
dos pasos y permite cancelar un pendiente antes de un intento posterior.

Servicio LOCAL de la máquina del operador que le da a Tamiz **confirmación de
destino y envío** sin que el token de GLPI jamás viva en el navegador ni en el
bundle. Tamiz se despliega ESTÁTICO (`output: "export"` — sin API routes), así
que la capa con credenciales tiene que estar FUERA de la app: este proxy es esa
capa (mismo patrón que `services/sidecar-dla` y el shim efímero de
`scripts/gestor/glpi-shim.ts`).

## Uso

```bash
GLPI_URL=http://localhost:8080/api.php \
GLPI_ACCESS_TOKEN=<jwt-oauth-scope-api> \
bun services/gestor-glpi/index.ts
# → [gestor-glpi] proxy en :3290 — /buscar · /enviar
```

Credenciales SOLO por entorno del servicio (jamás versionadas — `.env` ignorado):

| Variables | Cliente usado | Qué puede |
| --- | --- | --- |
| `GLPI_URL` + `GLPI_ACCESS_TOKEN` | `crearClienteHl` (API HL GLPI 12, Bearer) | buscar y actualizar tickets |
| `GLPI_URL` + `GLPI_USER_TOKEN` (+ `GLPI_APP_TOKEN`) | `crearCliente` (V1 `apirest.php`) | buscar, actualizar **y adjuntar** (multipart) |
| ninguna | — | el servicio levanta y responde **503** con el motivo |

`PUERTO_GESTOR_GLPI` cambia el puerto (default 3290) y `HOST_GESTOR_GLPI` el
interfaces escuchadas (default `127.0.0.1` SOLO localhost — el proxy adjunta
documentos, no es un servicio de LAN). En Tamiz la URL se fija con
`NEXT_PUBLIC_PROXY_DESTINO` en el build (default `http://127.0.0.1:3290`).
Nota de entorno: si Tamiz se sirve por HTTPS el navegador bloquea el
también llamado «mixed content» hacia `http://127.0.0.1` — sirve Tamiz por
HTTP en la LAN de la demo (o túnel TLS delante del proxy). El proxy responde
OPTIONS + CORS (`Access-Control-Allow-Origin` reflejado) para el preflight.

## Contrato

- `POST /buscar` `{ identificadores: [{ rol, valorNormalizado }] }` →
  `RegistroProxy[]` (registros crudos unidos por id). El **score** y la
  **decisión** no viven aquí: los calcula el motor puro
  (`@molde-suite/scanner-core/molde/destino` — `calcularScore` + `decidirDestino`)
  en el mismo lado que decide, con los pesos `0.75 / 0.15 / 0.10` del plan.
- `POST /enviar` `{ ticketId, nombre, bytesBase64, actualizacion? }` →
  `{ ticketId, documentoId?, actualizado? }`. El adjunto de bytes exige
  **credenciales V1**: por la API HL de GLPI 12 es **imposible MEDIDO** (sin
  multipart, `filename` readOnly — el propio `glpi-client.ts` lo documenta y
  falla ruidosamente; jamás un adjunto fantasma, regla 2).
- **HUECO DECLARADO (no bloqueante):** `documento_ya_presente` (el ticket ya trae un adjunto del mismo tipo) hoy solo es alcanzable con el mock en CI — el proxy no consulta todavía los adjuntos del ticket (haría falta `Document_Item` por ticket y una definición estable de «tipo»). Mientras tanto, la idempotencia de la segunda copia depende del operador en la pantalla de envío. Queda registrado como pendiente del plan (`PLAN-AUTONOMIA.md` §3).
- Errores: el texto del servidor GLPI (`ERROR_*`) sube completo con status 502.
  Fallo de red/timeout en Tamiz ⇒ `destino_no_confirmado_bd` ⇒ **retención con
  reintento manual** — jamás un rechazo del documento ni un destino inventado.

## Tests

```bash
bun services/gestor-glpi/handlers.test.ts   # 7 casos, cliente falso, sin red
```

La prueba real contra GLPI vive en `apps/tamiz/tests/glpi-adapter.test.ts` y es
**skippable**: corre solo con `GLPI_URL` + token en el entorno (sin ellos se
declara omitida, no «aprobada»).

### Ensayo de escritorio del 13 de diciembre de 2026

Para reproducir la lectura, ejecutar `bun scripts/gestor/preparar-moldes-demo.ts --fotos`,
cargar los dos moldes de `scripts/resultados/moldes-fotos` e importar los JPG
03 sin recortar de las carpetas `real`. Para repetir el envío, preparar tickets
de prueba autorizados con destino único y comprobar su estado antes de importar.

- Recibo 2.7.17 · 20/20. El ticket local 26 pasó de En espera a Cerrado.
  Se abrió el único adjunto (13). Tras el reintento automático, Tamiz mostró
  cero pendientes y una confirmación.
- Entrega 1.4.5 · 11/12. La firma se detectó. La lectura del mes manuscrito
  quedó en revisión. El ticket local 27 permaneció en espera sin adjuntos.

### Segunda pasada con encuadre por anclas

- Recibo 2.7.19 · 20/20. Se inspeccionaron las dos celdas de firma y su
  división. El trazo derecho rebasa el marco y necesita margen superior.
  La nueva captura se retuvo porque el ticket 26 ya estaba cerrado.
  El adjunto 13 sigue correspondiendo a la primera pasada.
- Entrega 1.4.8 · 12/12. Se verificaron visualmente firma, fecha, líneas
  y rótulos. Un intento anterior perdió un grupo del identificador por un
  separador mixto. GLPI lo retuvo. Con el molde corregido se compararon
  operación e identidad completas con la foto. El ticket 27 pasó de En
  espera a Cerrado y se abrió su único adjunto (14) desde el ticket.
- El reintento de la misma imagen y destino se agrupa en la cola. Las dos
  pruebas rechazadas se dejaron visibles para revisión. La prueba de corte
  de esta pasada consistió en detener el proxy y recargar el navegador.
  Falta cerrar Chrome por completo sin red y repetir con dos tickets nuevos
  y la cámara del A56. No reutilizar los tickets cerrados.

Para verificar en el visor, abrir el diagnóstico de la corrida y revisar
los recortes. Comprobar en cada uno el trazo, la raya o el marco, el
rótulo propio y la ausencia de datos vecinos. El número de campos con
estado OK por sí solo no acredita estos límites.

### Chrome de escritorio con cierre de proceso · 13 de diciembre de 2026

El export estático `7adcefd0a2371074` preparó 55 recursos. En un perfil aislado
de Chrome en el puerto 3111 se importaron los dos moldes. Se detuvo el servidor
estático antes de importar las dos fotos 03 y se mantuvo el proxy detenido.
Se recargó Tamiz, se validaron ambos JPG, se cerró el proceso completo y se
reabrió el perfil con los dos servicios todavía apagados. Se vieron las dos
filas en la cola. El equipo mantuvo su conexión general de Windows.

| Documento | Molde | Antes | Después | Adjunto abierto |
| --- | --- | --- | --- | --- |
| Recibo | 2.7.19 | 28 en espera, 0 documentos | 28 cerrado | 15, 1352 × 1798 |
| Entrega | 1.4.8 | 29 en espera, 0 documentos | 29 cerrado | 16, 1358 × 1744 |

Al habilitar el proxy, GLPI confirmó ambos cierres. Los reintentos de Chrome
recuperaron los adjuntos existentes. Se comprobó un solo documento por ticket,
cero pendientes y dos confirmaciones en ese perfil. Esta prueba pasó con 45 s
de espera en el cliente. En el código se ampliaron los tiempos para XAMPP
lento después del ensayo. Ese ajuste no forma parte del export probado.

`bun scripts/gestor/preparar-tickets-demo.ts` solo usa XAMPP local. Requiere
`GLPI_LOTE_DEMO`, `GLPI_USUARIO_LOCAL`, `GLPI_CLAVE_LOCAL`, `DEMO_RECIBO`,
`DEMO_ENTREGA`, `DEMO_CLIENTE_RECIBO` y `DEMO_CLIENTE_ENTREGA` en el entorno
de preparación. Usa solo controles ficticios normalizados. El formato
de la marca de llave con lote es `[TAMIZ_LLAVE:LOTE.CLAVE]`. El proxy forma
la clave con el lote del entorno y la lectura enviada. Rechaza una coincidencia
ambigua antes de comparar los tickets autorizados. Sin lote mantiene el
formato anterior. Usa un origen, un lote y tickets exclusivos por pasada.

[Guía de cámara, versiones y tickets reservados](../../docs/ENSAYO-A56.md).
