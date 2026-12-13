// Proxy GLPI del plan de autonomía (fila #112) — la mitad de SERVIDOR.
//
// Por qué existe: Tamiz se despliega ESTÁTICO (Cloudflare, `output: "export"` —
// sin API routes; precedent: la api `e14` se retiró) y el token de GLPI NUNCA
// vive en el navegador ni en el bundle. Este servicio (bun, patrón
// `services/sidecar-dla` y el shim efímero de `scripts/gestor/glpi-shim.ts`)
// corre en la máquina del operador y expone DOS operaciones de solo lo mínimo:
//
//   POST /buscar  { identificadores: [{ rol, valorNormalizado }] }
//                 → RegistroTicket[] (registros crudos; el SCORE lo calcula
//                   el adaptador en el navegador con `calcularScore` del motor —
//                   determinista y auditable en el mismo lado que decide)
//   POST /enviar  { ticketId, nombre, bytesBase64, actualizacion? }
//                 → adjunta el documento y actualiza el ticket
//
// Credenciales SOLO por entorno del servicio (jamás versionadas):
//   GLPI_URL + GLPI_ACCESS_TOKEN            → GLPI 12 real por API HL (Bearer)
//   GLPI_URL(apirest.php) + GLPI_USER_TOKEN → V1 clásico (sesión + multipart)
//   GLPI_APP_TOKEN                          → opcional (V1)
//
// El ADJUNTO por la API HL de GLPI 12 es IMPOSIBLE MEDIDO (el propio
// `glpi-client.ts` lo documenta y falla ruidosamente: sin multipart, `filename`
// readOnly, Timeline/Document 403). Por eso `/enviar` exige credenciales V1
// para los bytes; con solo HL, actualiza el ticket y falla HONESTO en el adjunto.
// Sin credenciales el servicio levanta pero responde 503 con el motivo.

import { crearCliente, crearClienteHl } from '../../scripts/gestor/glpi-client.ts';
import { crearManejadores } from './handlers.ts';
import { crearEntrega } from './entrega.ts';

const PUERTO = Number(process.env.PUERTO_GESTOR_GLPI ?? 3290);
// El default ESCUCHA SOLO en localhost: el proxy puede adjuntar documentos —
// no es un servicio de LAN. Para servir a otro equipo del operador,
// HOST_GESTOR_GLPI=<ip> es una decisión explícita (con password vía túnel/reverse
// proxy a cargo del operador).
const HOST = process.env.HOST_GESTOR_GLPI ?? '127.0.0.1';
// CORS: Tamiz vive en otro origen (estático en Cloudflare o :3000 local) y el
// POST JSON hace preflight. Se refleja el Origin pedido (el proxy no es público:
// solo escucha donde el operador lo levanta) y se responden los OPTIONS.
function cabecerasCors(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin ?? '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

/** Cliente según el entorno (misma decisión que `scripts/gestor/envio.ts`:
 *  HL con `GLPI_ACCESS_TOKEN`, V1 con `GLPI_USER_TOKEN`, nada → null honesto). */
function clientePorEntorno() {
  const url = (process.env.GLPI_URL ?? '').replace(/\/+$/, '');
  const accessToken = process.env.GLPI_ACCESS_TOKEN ?? '';
  const userToken = process.env.GLPI_USER_TOKEN ?? '';
  const appToken = process.env.GLPI_APP_TOKEN ?? '';
  if (url && accessToken) {
    return { cliente: crearClienteHl({ baseUrl: url, accessToken }), modo: 'hl' as const };
  }
  if (url && userToken) {
    return { cliente: crearCliente({ baseUrl: url, userToken, appToken }), modo: 'v1' as const };
  }
  const { GLPI_USUARIO_LOCAL: usuarioLocal, GLPI_CLAVE_LOCAL: claveLocal } = process.env;
  if (url && usuarioLocal && claveLocal && HOST === '127.0.0.1' &&
      process.env.GLPI_TICKETS_DEMO && process.env.TAMIZ_ORIGEN_DEMO) {
    return { cliente: crearCliente({ baseUrl: url, usuarioLocal, claveLocal, appToken }), modo: 'v1' as const };
  }
  return null;
}

const conexion = clientePorEntorno();
const manejadores = conexion ? crearManejadores(conexion) : null;
const permitidos = new Set((process.env.GLPI_TICKETS_DEMO ?? '').split(',').map(Number).filter((id) => Number.isSafeInteger(id) && id > 0));
const origenDemo = process.env.TAMIZ_ORIGEN_DEMO;
const entregar = conexion?.modo === 'v1' && manejadores && permitidos.size
  ? crearEntrega(conexion.cliente, manejadores.buscar, permitidos, process.env.GLPI_LOTE_DEMO)
  : null;
let sesion: Promise<string> | undefined;

async function asegurarSesion() {
  if (conexion?.modo !== 'v1') return;
  sesion ??= conexion.cliente.initSession();
  const actual = sesion;
  try {
    await actual;
  } catch (error) {
    if (sesion === actual) sesion = undefined;
    throw error;
  }
}

Bun.serve({
  port: PUERTO,
  idleTimeout: entregar ? 195 : 60,
  hostname: HOST,
  maxRequestBodySize: 16_500_000,
  async fetch(req) {
    const ruta = new URL(req.url).pathname;
    const origin = req.headers.get('origin');
    if (permitidos.size && (!origenDemo || origin !== origenDemo)) {
      return new Response('Origen de demo no autorizado', { status: 403 });
    }
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cabecerasCors(origin) });
    }
    if (req.method !== 'POST') {
      return new Response('solo POST /buscar y /enviar', { status: 405, headers: cabecerasCors(origin) });
    }
    if (!manejadores) {
      return Response.json(
        {
          error: 'sin credenciales GLPI en el entorno del proxy (GLPI_URL + GLPI_ACCESS_TOKEN | GLPI_USER_TOKEN)',
        },
        { status: 503, headers: cabecerasCors(origin) },
      );
    }
    try {
      await asegurarSesion();
      const cuerpo = req.body ? await req.json() : {};
      if (ruta === '/buscar') {
        return Response.json(await manejadores.buscar(cuerpo), { headers: cabecerasCors(origin) });
      }
      if (ruta === '/enviar') {
        if (permitidos.size) return new Response('Usa /entregar en el entorno de demo', { status: 403, headers: cabecerasCors(origin) });
        return Response.json(await manejadores.enviar(cuerpo), { headers: cabecerasCors(origin) });
      }
      if (ruta === '/entregar' && entregar) {
        return Response.json(await entregar(cuerpo), { headers: cabecerasCors(origin) });
      }
      return new Response('ruta desconocida', { status: 404, headers: cabecerasCors(origin) });
    } catch (e) {
      if (/ERROR_SESSION_TOKEN_(?:INVALID|MISSING)/.test((e as Error).message)) sesion = undefined;
      // El error textual del cliente GLPI (ERROR_* del servidor) sale completo:
      // es el diagnóstico que el operador necesita, jamás se maquilla a éxito.
      return Response.json({ error: (e as Error).message }, { status: 502, headers: cabecerasCors(origin) });
    }
  },
});

console.log(`[gestor-glpi] proxy en ${HOST}:${PUERTO} — /buscar · /enviar`);
