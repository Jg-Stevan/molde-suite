// CONFIG del destino (plan de autonomía, fila #112): dónde vive el proxy GLPI.
//
// El deploy de Tamiz es ESTÁTICO (Cloudflare, `output: "export"` — sin API
// routes) y el token de GLPI NUNCA viaja en el bundle: el navegador solo necesita
// la URL del proxy (`services/gestor-glpi`), que corre en la máquina del
// operador. La URL se fija por entorno de build (`NEXT_PUBLIC_PROXY_DESTINO`) con
// el default local del servicio; sin proxy levantado, la operación falla VISIBLY
// (`destino_no_confirmado_bd`) y el documento se retiene — jamás se inventa.

export const PUERTO_PROXY_DEFAULT = 3290;

export function urlProxyDestino(): string {
  const url = (process.env.NEXT_PUBLIC_PROXY_DESTINO ?? '').replace(/\/+$/, '');
  return url.length > 0 ? url : `http://127.0.0.1:${PUERTO_PROXY_DEFAULT}`;
}
