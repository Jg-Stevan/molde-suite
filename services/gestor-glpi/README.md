# Proxy GLPI — `services/gestor-glpi` (plan de autonomía, fila #112)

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
