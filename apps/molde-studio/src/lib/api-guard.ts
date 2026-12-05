import { NextRequest, NextResponse } from 'next/server';

// Hardening de la API (Fase 6.2 / N-14 residual; endurecido por la auditoría
// F5-001 / F5-007 / F5-008): mientras el despliegue público sea Pages
// (estático, sin API) el CRUD queda abierto por diseño LOCAL. Si se define
// X_API_TOKEN en el entorno, TODAS las escrituras lo exigen y cada IP tiene
// un rate-limit por ventana deslizante.
//
// Capas que aplica protegerEscritura a POST/PUT/DELETE:
//   1. SAME-ORIGIN (F5-001): un navegador manda SIEMPRE Origin en escrituras
//      (fetch y form). Si el Origin no coincide con el Host que sirve la
//      respuesta → 403: mata CSRF cross-site. Sin Origin (curl, scripts,
//      DNS rebinding de form simple) se acepta solo si el Host es local
//      (localhost / 127.0.0.1 / [::1]) — mata DNS rebinding — o si el
//      operador declara X_HOST_PUBLICO=1, que entonces EXIGE X_API_TOKEN
//      (deploy público real). Sin token configurado, un Host público
//      sigue rechazado: no hay API pública sin credencial.
//   2. Token opcional (X_API_TOKEN) → 401 si no coincide.
//   3. Rate-limit por IP. F5-007: x-forwarded-for lo FORJA el cliente
//      (rotar IPs saltaría el límite); solo se cree si el operador declara
//      un proxy de confianza con X_TRUST_PROXY=1. Sin proxy, un solo cubo
//      'local' (deploy monousuario).
//
// Uso en cada route handler de escritura:
//   const denegado = protegerEscritura(req);
//   if (denegado) return denegado;

const VENTANA_MS = 60_000;
const MAX_ESCRITURAS_POR_VENTANA = 60;

/** Rate-limit en memoria por IP (suficiente para un deploy mono-instancia). */
const golpes = new Map<string, number[]>();

/** Hosts de máquina local (cualquier puerto). */
const HOST_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|::1)(:\d+)?$/i;

/**
 * F5-001: motivo de rechazo por origen de una escritura, o null si pasa.
 * Exportado para testearlo sin tocar el rate-limit.
 */
export function motivoRechazoOrigen(req: NextRequest): string | null {
  const host = req.headers.get('host');
  if (!host) return 'petición sin Host';
  const origin = req.headers.get('origin');
  if (origin) {
    let autoridad: string;
    try {
      autoridad = new URL(origin).host;
    } catch {
      return 'Origin malformado';
    }
    return autoridad === host ? null : 'Origin no coincide con el Host (cross-site)';
  }
  if (HOST_LOCAL.test(host)) return null;
  if (process.env.X_HOST_PUBLICO === '1') {
    return process.env.X_API_TOKEN
      ? null
      : 'X_HOST_PUBLICO=1 sin X_API_TOKEN configurado: no hay API pública sin credencial';
  }
  return 'Host no local sin Origin (posible DNS rebinding)';
}

function ipDe(req: NextRequest): string {
  if (process.env.X_TRUST_PROXY === '1') {
    return (
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'local'
    );
  }
  // Sin proxy declarado, XFF y x-real-ip son controlados por el cliente:
  // ignorados (F5-007).
  return 'local';
}

function sobreLimite(ip: string): boolean {
  const ahora = Date.now();
  const previos = (golpes.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  if (previos.length >= MAX_ESCRITURAS_POR_VENTANA) {
    golpes.set(ip, previos);
    return true;
  }
  previos.push(ahora);
  golpes.set(ip, previos);
  // Limpieza oportunista del mapa (no crece sin límite).
  if (golpes.size > 10_000) {
    for (const [k, v] of golpes) {
      if (v.every((t) => ahora - t >= VENTANA_MS)) golpes.delete(k);
    }
  }
  return false;
}

/**
 * Protege una escritura (POST/PUT/DELETE): same-origin (F5-001) + token si
 * está configurado + rate-limit por IP (F5-007). Devuelve una respuesta de
 * error o null si pasa. F5-008: los mensajes NO incluyen texto de excepciones
 * internas (eso va al log del servidor).
 */
export function protegerEscritura(req: NextRequest): NextResponse | null {
  const motivo = motivoRechazoOrigen(req);
  if (motivo) {
    return NextResponse.json({ error: `Escritura rechazada: ${motivo}` }, { status: 403 });
  }
  const token = process.env.X_API_TOKEN;
  if (token) {
    if (req.headers.get('x-api-token') !== token) {
      return NextResponse.json({ error: 'X-API-Token ausente o inválido' }, { status: 401 });
    }
  }
  if (sobreLimite(ipDe(req))) {
    return NextResponse.json(
      { error: `Demasiadas escrituras: máximo ${MAX_ESCRITURAS_POR_VENTANA}/min por IP` },
      { status: 429 },
    );
  }
  return null;
}

/** Error interno → respuesta genérica (F5-008: sin .message crudo, que filtra
 * rutas y estructura interna) + log completo en el servidor. */
export function errorInterno(contexto: string, e: unknown): NextResponse {
  console.error(`[api] ${contexto}:`, e);
  return NextResponse.json({ error: 'Error interno' }, { status: 500 });
}

/**
 * F5-005: una referencia de documento/imagen que viaje en un body solo puede
 * apuntar a esta misma API (la forma que genera el POST de /api/upload).
 * Nada de URLs externas ni rutas arbitrarias.
 */
export function esUrlUploadLocal(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^\/api\/upload\/[a-zA-Z0-9-]{8,}\.(png|jpe?g|webp|heic|heif|pdf)$/.test(v)
  );
}
