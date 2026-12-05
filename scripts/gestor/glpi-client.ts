// Cliente mínimo del contrato GLPI V1 (apirest.php) para el ciclo simulado.
//
// Todo se configura por entorno, así que cambiar del shim a un GLPI real NO toca
// código: GLPI_URL (p. ej. https://servidor/glpi/apirest.php), GLPI_USER_TOKEN
// (la "Remote access key" del usuario) y GLPI_APP_TOKEN (el de Setup > API).
// Sin reintentos infinitos ni dependencias: fetch nativo y un error por
// respuesta, con el token de error de GLPI en el mensaje.

const BASE_URL = process.env.GLPI_URL ?? 'http://127.0.0.1:3210/apirest.php';
const USER_TOKEN = process.env.GLPI_USER_TOKEN ?? '';
const APP_TOKEN = process.env.GLPI_APP_TOKEN ?? '';

export interface ClienteGlpi {
  baseUrl: string;
  initSession(): Promise<string>;
  killSession(): Promise<void>;
  createTicket(input: Record<string, unknown>): Promise<number>;
  getTicket(id: number, opts?: { expand?: boolean }): Promise<any>;
  updateTicket(id: number, input: Record<string, unknown>): Promise<any>;
  /** Dos pasos del contrato: subir el Document (multipart) y enlazarlo. */
  attachDocument(ticketId: number, nombre: string, bytes: Uint8Array | string): Promise<number>;
  search(itemtype: string, criteria: { field: number; searchtype: string; value: string | number }[]): Promise<any>;
  list(itemtype: string, query?: Record<string, string>): Promise<any[]>;
}

export function crearCliente(opts?: { baseUrl?: string; userToken?: string; appToken?: string }): ClienteGlpi {
  const baseUrl = (opts?.baseUrl ?? BASE_URL).replace(/\/$/, '');
  const userToken = opts?.userToken ?? USER_TOKEN;
  const appToken = opts?.appToken ?? APP_TOKEN;
  let sesion = '';

  async function pedir(metodo: string, ruta: string, cuerpo?: unknown, extra?: HeadersInit): Promise<Response> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json', ...(extra as Record<string, string>),
    };
    // El App-Token solo viaja si existe: en GLPI es opcional según config.
    if (appToken) headers['App-Token'] = appToken;
    if (sesion) headers['Session-Token'] = sesion;
    const res = await fetch(`${baseUrl}${ruta}`, {
      method: metodo, headers,
      body: metodo === 'GET' ? undefined : (cuerpo as any),
    });
    return res;
  }

  /** Error de contrato: el mensaje lleva el token textual de GLPI (ERROR_*). */
  async function oError(res: Response, esperado: number[]): Promise<any> {
    const texto = await res.text();
    if (!esperado.includes(res.status)) {
      let mensaje = texto.slice(0, 200);
      try { mensaje = JSON.parse(texto).message ?? mensaje; } catch { /* respuesta no JSON */ }
      throw new Error(`GLPI ${res.status} ${mensaje}`);
    }
    return texto ? JSON.parse(texto) : null;
  }

  return {
    baseUrl,
    async initSession() {
      if (!userToken) throw new Error('falta GLPI_USER_TOKEN (remote access key)');
      const res = await fetch(`${baseUrl}/initSession`, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `user_token ${userToken}`,
          ...(appToken ? { 'App-Token': appToken } : {}),
        },
      });
      const cuerpo = await oError(res, [200]);
      sesion = String(cuerpo.session_token ?? '');
      if (!sesion) throw new Error('initSession sin session_token');
      return sesion;
    },
    async killSession() {
      if (!sesion) return;
      await pedir('GET', '/killSession');
      sesion = '';
    },
    async createTicket(input) {
      const res = await pedir('POST', '/Ticket/', JSON.stringify({ input }));
      const cuerpo = await oError(res, [201]);
      return Number(cuerpo.id);
    },
    async getTicket(id, o) {
      const q = o?.expand ? '?expand_dropdowns=true' : '';
      const res = await pedir('GET', `/Ticket/${id}${q}`);
      return oError(res, [200]);
    },
    async updateTicket(id, input) {
      const res = await pedir('PATCH', `/Ticket/${id}`, JSON.stringify({ input }));
      return oError(res, [200]);
    },
    async attachDocument(ticketId, nombre, bytes) {
      // Verbatim del caso especial de apirest.md: uploadManifest (JSON string
      // con input.name e input._filename) + el archivo en filename[0].
      const fd = new FormData();
      fd.append('uploadManifest', new Blob(
        [JSON.stringify({ input: { name: nombre, _filename: [nombre] } })],
        { type: 'application/json' },
      ));
      fd.append('filename[0]', new Blob([bytes as any], { type: 'text/plain' }), nombre);
      const headers: Record<string, string> = {};
      if (appToken) headers['App-Token'] = appToken;
      if (sesion) headers['Session-Token'] = sesion;
      const res = await fetch(`${baseUrl}/Document/`, { method: 'POST', headers, body: fd });
      const doc = await oError(res, [201]);
      const enl = await pedir('POST', '/Document_Item/', JSON.stringify({
        input: { documents_id: doc.id, itemtype: 'Ticket', items_id: ticketId, use_notification: 0 },
      }));
      await oError(enl, [201]);
      return Number(doc.id);
    },
    async search(itemtype, criteria) {
      const q = new URLSearchParams();
      criteria.forEach((c, i) => {
        q.set(`criteria[${i}][field]`, String(c.field));
        q.set(`criteria[${i}][searchtype]`, c.searchtype);
        q.set(`criteria[${i}][value]`, String(c.value));
      });
      q.set('range', '0-999');
      const res = await pedir('GET', `/search/${itemtype}/?${q.toString()}`);
      return oError(res, [200, 206]);
    },
    async list(itemtype, query) {
      const q = new URLSearchParams({ range: '0-999', ...(query ?? {}) });
      const res = await pedir('GET', `/${itemtype}/?${q.toString()}`);
      return oError(res, [200, 206]);
    },
  };
}
