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
  /** Sub-ítems de un ticket. En este flujo solo se usa `Document_Item` (los adjuntos)
   *  para no volver a adjuntar la misma hoja al cerrar un ticket. V1/shim:
   *  GET /Ticket/{id}/Document_Item (el shim une `filename` por JOIN). HL no tiene el
   *  endpoint (devuelve `[]`): `attachDocument` falla después y `envio.ts` lo degrada a aviso. */
  listSubItems(ticketId: number, subitemtype: string): Promise<any[]>;
}

export function crearCliente(opts?: { baseUrl?: string; userToken?: string; appToken?: string; usuarioLocal?: string; claveLocal?: string }): ClienteGlpi & {
  getDocument(id: number): Promise<{ filename?: string; name?: string }>;
  descargarDocumento(id: number): Promise<Uint8Array>;
} {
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
      const local = opts?.usuarioLocal && opts.claveLocal &&
        /^http:\/\/(127\.0\.0\.1|localhost):8080\/(api\.php\/v1|apirest\.php)$/.test(baseUrl);
      if (!userToken && !local) throw new Error('falta GLPI_USER_TOKEN (remote access key)');
      const res = await fetch(`${baseUrl}/initSession`, {
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          Authorization: userToken ? `user_token ${userToken}`
            : 'Basic ' + Buffer.from(`${opts?.usuarioLocal}:${opts?.claveLocal}`).toString('base64'),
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
    async getDocument(id) {
      return oError(await pedir('GET', `/Document/${id}`), [200]);
    },
    async descargarDocumento(id) {
      const res = await pedir('GET', `/Document/${id}?alt=media`, undefined, { Accept: 'application/octet-stream' });
      if (!res.ok) await oError(res, [200]);
      return new Uint8Array(await res.arrayBuffer());
    },
    async attachDocument(ticketId, nombre, bytes) {
      // Verbatim del caso especial de apirest.md: uploadManifest (JSON string
      // con input.name e input._filename) + el archivo en filename[0].
      const fd = new FormData();
      // PHP lee uploadManifest como campo de texto. Un Blob lo coloca entre
      // los archivos y GLPI V1 devuelve 500 antes de interpretar el JSON.
      fd.append('uploadManifest', JSON.stringify({ input: { name: nombre, _filename: [nombre] } }));
      const tipo = nombre.endsWith('.jpg') ? 'image/jpeg' : nombre.endsWith('.png') ? 'image/png' : 'application/octet-stream';
      fd.append('filename[0]', new Blob([bytes as any], { type: tipo }), nombre);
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
    async listSubItems(ticketId, subitemtype) {
      // Sub-ítems del ticket (enlace Document_Item de GLPI). El shim une `filename`/`name`
      // desde `glpi_documento_adjunto`, así que el dedupe por nombre de hoja funciona.
      const res = await pedir('GET', `/Ticket/${ticketId}/${subitemtype}`);
      const cuerpo = await oError(res, [200, 206]);
      return Array.isArray(cuerpo) ? cuerpo : [];
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// API REST High-Level (v2.3) de GLPI 12 — la que SUSTITUYE a apirest.php.
//
// GLPI 12 eliminó apirest.php (V1) y dejó la API HL servida en `{base}/v2.3/...`
// con OAuth2 (JWT Bearer, caduca a 1 h). Este bloque habla ese contrato MEDIDO EN
// VIVO el 2026-12-10 contra la instancia local (:8080) y contra su OpenAPI oficial
// (`info.version` = 2.3.0, 1214 rutas), no contra la documentación V1 de
// `apirest.md`, que ya no describe este servidor.
//
// Diferencias que obligan a un cliente aparte (cada una es una medición, no una
// suposición): no hay sesión (initSession/killSession no existen), el cuerpo de
// ESCRITURA es PLANO (sin el wrapper `{input}` de V1), las listas salen como array
// bajo el ítem raíz, los dropdowns se LEEN como objeto `{id,name}` (y se ESCRIBEN
// escalares o `{id}` — medido: las dos formas entran) y no hay ningún endpoint que
// admita bytes.
//
// El contrato devuelto es el MISMO `ClienteGlpi` de arriba: `envio.ts` no cambia una
// línea para pasar del shim V1 a un GLPI 12 real.
// ─────────────────────────────────────────────────────────────────────────────

/** Versión HL activa en el servidor medido (OpenAPI `info.version`). Va en la ruta,
 *  no en una cabecera: si GLPI sube a 2.4 esto es lo único que toca mudar — o se pasa
 *  `apiVersion` por parámetro sin tocar código. */
const VERSION_HL = '2.3';

/** Itemtype → ruta bajo el prefijo HL, medida en vivo. Mapeo MÍNIMO (lo que consume
 *  el flujo de envío) y EXTENSIBLE por parámetro (`rutas`). No se adivina: en HL el
 *  prefijo depende del espacio de nombres PHP del itemtype (`/Assistance/*`,
 *  `/Management/*`, `/Administration/*`, `/Dropdowns/*`, `/Assets/*`) y no se deduce
 *  del nombre — inventárselo daría 404 con cara de «no hay datos». */
const RUTAS_HL: Record<string, string> = {
  Ticket: '/Assistance/Ticket',
  Change: '/Assistance/Change',
  Problem: '/Assistance/Problem',
  Document: '/Management/Document',
  User: '/Administration/User',
  Entity: '/Administration/Entity',
  ITILCategory: '/Dropdowns/ITILCategory',
};

/** Propiedades ESCRITURABLES de Ticket según `components/schemas/Ticket` (las que NO
 *  llevan `readOnly`). Filtrar por lista y no por veto suelto porque la API HL IGNORA
 *  en silencio las claves desconocidas (medido: 201 con `cliente_id` dentro y el dato
 *  perdido): sin whitelist el flujo ticketearía creyendo que guardó algo. */
const CAMPOS_TICKET_ESCRITURA = new Set([
  'name', 'content', 'user_recipient', 'user_editor', 'is_deleted', 'category',
  'location', 'urgency', 'impact', 'priority', 'resolution_date', 'date_creation',
  'date_mod', 'date', 'date_solve', 'date_close', 'type', 'external_id',
  'request_type', 'take_into_account_date', 'sla_ttr', 'sla_tto', 'sla_level_ttr',
  'global_validation', 'status', 'entity', 'team', 'costs',
]);

/** Renombrado shim/V1 → HL. `_users_id_*` era la forma de V1 de inyectar
 *  participantes; en HL son propiedades del propio ticket. */
const RENOMBRES_TICKET: Record<string, string> = {
  _users_id_requester: 'user_editor',
  _users_id_assign: 'user_recipient',
};

/** Dropdown escalar del shim → propiedad-objeto de HL. Medido: `entity: {id: 0}` se
 *  acepta; `entities_id` a secas no existe en el esquema. */
const OBJETO_DROPDOWN: Record<string, string> = { entities_id: 'entity' };

export interface OpcionesClienteHl {
  /** Raíz de la API HL, p. ej. `http://localhost:8080/api.php` (SIN `/v2.3`). */
  baseUrl: string;
  /** JWT OAuth (`POST /api.php/token`, scope `api`). Caduca a 1 h: se regenerate fuera. */
  accessToken: string;
  apiVersion?: string;
  /** Itemtypes extra (o rutas que sustituyen) fuera del mapa medido. */
  rutas?: Record<string, string>;
}

/** Id numérico de un dropdown venga como escalar, `{id}` o array. V1 admitía varios
 *  `_users_id_*`; HL tiene UNA propiedad por usuario en el ticket, así que se queda
 *  con el primero en vez de inventarse un campo que el esquema no declara. */
function comoId(valor: unknown): number | undefined {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string' && /^\d+$/.test(valor)) return Number(valor);
  if (Array.isArray(valor)) return valor.length ? comoId(valor[0]) : undefined;
  if (valor && typeof valor === 'object') {
    const id = (valor as Record<string, unknown>).id;
    return id == null ? undefined : comoId(id);
  }
  return undefined;
}

/** De la entrada estilo shim/V1 (la que arma `envio.ts`) al cuerpo plano HL. NO se
 *  exporta: se ejerce a través de `createTicket`/`updateTicket`, que es lo que consume
 *  el flujo — así el test fija la petición real que sale por la red. */
function sanearTicket(input: Record<string, unknown>): Record<string, unknown> {
  const salida: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(input ?? {})) {
    if (valor === undefined) continue;
    if (clave in RENOMBRES_TICKET) {
      // El id viaja ENTERO: medido en POST (status/users escalares → 201) y en PATCH.
      const id = comoId(valor);
      if (id !== undefined) salida[RENOMBRES_TICKET[clave]] = id;
      continue;
    }
    if (clave in OBJETO_DROPDOWN) {
      const id = comoId(valor);
      if (id !== undefined) salida[OBJETO_DROPDOWN[clave]] = { id };
      continue;
    }
    // `cliente_id` y `tipo_documento` (y cualquier `_x` sobrante) son columnas del shim,
    // no del esquema Ticket: en un GLPI real el dato del cliente ya VIAJA dentro de
    // `content`, que es lo que lee el gestor. Se descartan explícitamente.
    if (clave.startsWith('_')) continue;
    if (CAMPOS_TICKET_ESCRITURA.has(clave)) salida[clave] = valor;
  }
  return salida;
}

/** Las listas HL salen como array (medido y declarado en el OpenAPI), pero el envoltorio
 *  estilo JSON:API `{type:'TicketList', items:…}` está en el aire del contrato del
 *  proyecto y `items` puede ser MAP `{id: objeto}`: se desarrolla SIEMPRE a array para
 *  que `envio.ts` itere sin saber qué forma salió hoy del servidor. */
function desenvolverLista(cuerpo: unknown): any[] {
  if (Array.isArray(cuerpo)) return cuerpo;
  if (!cuerpo || typeof cuerpo !== 'object') return [];
  const raiz = cuerpo as Record<string, unknown>;
  const items = 'items' in raiz ? raiz.items : raiz;
  if (Array.isArray(items)) return items;
  if (items && typeof items === 'object') return Object.values(items as Record<string, unknown>);
  return [];
}

/** Comillas de un valor RSQL. NO es cosmético: medido, `name==Entrega de computador` SIN
 *  comillas no falla pero devuelve 0 filas (el parser se queda con el primer término y el
 *  resto lo descarta), y un valor con paréntesis lanza «grupos sin cerrar». Con comillas los
 *  tres casos responden bien (medido en vivo): `name=='…(DEMO)…'`, `name=like='*computador*'`
 *  y `name=notlike='*x*'`. Los nombres que arma `envio.ts` llevan espacios y a veces
 *  paréntesis, así que sin comillar `search()` mentiría con un «no existe» silencioso. */
function comillarRsql(valor: unknown): string {
  return `'${String(valor).replace(/[\\']/g, (m) => `\\${m}`)}'`;
}

export function crearClienteHl(opts: OpcionesClienteHl): ClienteGlpi {
  const baseUrl = opts.baseUrl.replace(/\/+$/, '');
  const version = (opts.apiVersion ?? VERSION_HL).replace(/^v?/, '');
  const rutas = { ...RUTAS_HL, ...(opts.rutas ?? {}) };
  const accessToken = opts.accessToken;
  const prefijo = `${baseUrl}/v${version}`;

  function rutaDe(itemtype: string): string {
    const r = rutas[itemtype];
    if (!r) {
      throw new Error(
        `glpi-client HL: itemtype «${itemtype}» sin ruta conocida (en HL el prefijo depende del `
        + `espacio de nombres PHP, no del nombre). Mapa medido: ${Object.keys(rutas).join(', ')}; `
        + 'amplíalo con la opción `rutas` del cliente.',
      );
    }
    return r;
  }

  async function pedir(metodo: string, rutaHl: string, cuerpo?: unknown): Promise<Response> {
    if (!accessToken) throw new Error('glpi-client HL: falta el accessToken (JWT OAuth con scope «api»)');
    // HL no acepta `session_token` ni `App-Token`: SOLO Bearer. El Content-Type viaja
    // únicamente cuando hay cuerpo — en GET una cabecera de tipo vacía es lo que hace
    // que algunos servidores respondan 400 en lugar de la lista.
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
    };
    return fetch(`${prefijo}${rutaHl}`, {
      method: metodo, headers,
      body: metodo === 'GET' ? undefined : (cuerpo as any),
    });
  }

  /** Error de contrato HL. Lee la respuesta UNA vez y lanza con el token GLPI en el
   *  mensaje (el cuerpo medido es `{status:'ERROR_*', title, detail}`, no el `{message}`
   *  de V1): si no, el log dice «400» y nada más. `sufijo` permite anteponer el
   *  diagnóstico propio (autenticación) sin duplicar el parseo. */
  async function oError(res: Response, esperado: number[], sufijo = ''): Promise<any> {
    const texto = await res.text();
    let cuerpo: any = null;
    try { cuerpo = texto ? JSON.parse(texto) : null; } catch { /* respuesta no JSON */ }
    if (!esperado.includes(res.status)) {
      const detalle = cuerpo?.detail ?? cuerpo?.title ?? cuerpo?.message ?? cuerpo?.status
        ?? texto.slice(0, 200);
      throw new Error(`GLPI HL ${res.status} ${sufijo}${detalle ?? ''}`);
    }
    return cuerpo;
  }

  return {
    baseUrl: prefijo,
    async initSession() {
      // HL NO tiene sesión: el Bearer basta. Se SONDA el recurso (parámetro del contrato:
      // `GET Assistance/Ticket?range=0-0`) en vez de cambiar la firma que espera
      // `envio.ts`, y devuelve '' — no hay session_token que reutilizar, y mentir con uno
      // sintético taparía que aquí la autenticación es el JWT.
      const res = await pedir('GET', `${rutaDe('Ticket')}?range=0-0`);
      if (res.status === 401 || res.status === 403) {
        // 401 = sin Bearer (medido); 403 = token válido sin derecho. Se fuerza el throw con
        // una lista de códigos esperados IMPOSIBLE para que el detalle lo saque `oError` del
        // cuerpo: así el mensaje lleva el `ERROR_*` del servidor y el diagnóstico propio.
        await oError(res, [], 'el Bearer token no autoriza la API (caducado o sin scope «api»). ');
      }
      // Con el JWT CADUCADO el servidor responde además 400 (`Invalid OAuth token`, medido),
      // que captura el `oError` de abajo con su detalle.
      await oError(res, [200, 206]);
      return '';
    },
    async killSession() {
      // No-op deliberado: matar una sesión que no existe sería una petición inventada.
    },
    async createTicket(input) {
      // Cuerpo PLANO (sin `{input: …}`) → 201 `{id, href}` (medido).
      const res = await pedir('POST', rutaDe('Ticket'), JSON.stringify(sanearTicket(input)));
      const cuerpo = await oError(res, [201]);
      return Number(cuerpo.id);
    },
    async getTicket(id, o) {
      // `expand` es V1 (`?expand_dropdowns=true`): en HL los dropdowns YA salen como
      // objeto `{id,name}` (medido), así que se ignora en vez de mandar un par que el
      // servidor no define.
      void o;
      const res = await pedir('GET', `${rutaDe('Ticket')}/${id}`);
      return oError(res, [200]);
    },
    async updateTicket(id, input) {
      // PATCH plano → 200 con el recurso actualizado (medido; `status: {id:4}` entró así).
      const res = await pedir('PATCH', `${rutaDe('Ticket')}/${id}`, JSON.stringify(sanearTicket(input)));
      return oError(res, [200]);
    },
    async attachDocument(ticketId, nombre, _bytes) {
      // SIN CAMINO BINARIO — medido el 2026-12-10, no una limitación de este cliente:
      //   · el OpenAPI HL 2.3.0 (1214 rutas) no declara NINGUNA petición con
      //     `multipart/form-data` (0 ocurrencias de la cadena en todo el documento),
      //   · en `components/schemas/Document`, `filename`, `filepath`, `mime`, `sha1sum` y
      //     `download_url` son `readOnly`: lo escribible son metadatos (`name`, `comment`,
      //     `link`, `category`, `tag`, `checksum_sha1`…),
      //   · `POST /Assistance/Ticket/{id}/Timeline/Document` (application/json) responde
      //     403 `ERROR_RIGHT_MISSING` al perfil `glpi` local con CUALQUIER cuerpo probado
      //     ({name}, {filename,filepath}, {id} de un Document ya creado),
      //   · los únicos controladores de subida del código de GLPI 12
      //     (`src/Glpi/Controller/Knowbase/UploadDocumentsController.php` y
      //     `UI/Illustration/UploadController.php`) son rutas WEB con sesión PHP, y su
      //     cuerpo JSON referencía un archivo VOLCADO ANTES en `GLPI_TMP_DIR`
      //     (`_filename`/`_prefix_filename`/`_tag_filename`): no están en la API HL.
      // Crear el Document solo con `link` daría un id con `filename: null` (medido en
      // vivo): papel fantasma adjunto, justo el falso ok que la regla 2 del criterio de
      // la casa prohíbe. Se FALLA ruidosamente y quien adjunta decide: `crearCliente()`
      // (V1/shim) o GraphQL.
      throw new Error(
        `glpi-client HL: no se pueden subir los bytes de «${nombre}» al ticket ${ticketId} por la `
        + `API v${version} de GLPI 12 — no hay endpoint multipart ni escritura de Document con `
        + 'archivo (medido: Timeline/Document responde 403 y filename/filepath son readOnly). '
        + 'Usa crearCliente() (V1 apirest.php) o GraphQL para la evidencia binaria.',
      );
    },
    // La firma del contrato V1 fija `field: number` (número de opción); en HL eso no
    // existe y hay que pasar el NOMBRE, así que el parámetro se acepta más amplio de lo
    // que promete `ClienteGlpi` (los métodos TS son bivariantes: sigue siendo asignable).
    async search(itemtype: string, criteria: { field: string | number; searchtype: string; value: string | number }[]) {
      // HL no tiene `/search/{itemtype}` con números de opción: filtra con RSQL (`filter`)
      // sobre NOMBRES de propiedad. Medido: `name=='x'` exacto y `name=like='*x*'` parcial
      // (el comodín SOLO funciona dentro de `like`; `name==*x*` y `name=~x` no valen).
      const partes = criteria.map((c) => {
        if (typeof c.field !== 'string' || !c.field) {
          throw new Error(
            `glpi-client HL: search() recibe «${String(c.field)}» como campo y en HL no hay números `
            + 'de opción (eso es V1). Pasa el nombre de la propiedad, p. ej. "name".',
          );
        }
        const v = comillarRsql(c.value);
        const t = c.searchtype.toLowerCase();
        // Operadores medidos en vivo contra `/Assistance/Ticket?filter=…`:
        //   == igual · != distinto · =like= parcial con `*` · =notlike= su negación.
        // Ojo con `not contains`: `name!=*x*` NO niega (el `!=` no usa comodines y
        // devuelve TODO); lo que niega un parcial es `=notlike=`.
        if (t === 'equals') return `${c.field}==${v}`;
        if (t === 'not equals') return `${c.field}!=${v}`;
        if (t === 'contains') return `${c.field}=like=${comillarRsql(`*${c.value}*`)}`;
        if (t === 'not contains') return `${c.field}=notlike=${comillarRsql(`*${c.value}*`)}`;
        throw new Error(`glpi-client HL: searchtype «${c.searchtype}» sin equivalente RSQL medido`);
      });
      const q = new URLSearchParams({ filter: partes.join(';'), range: '0-999', limit: '1000' });
      const res = await pedir('GET', `${rutaDe(itemtype)}?${q.toString()}`);
      return oError(res, [200, 206]);
    },
    async list(itemtype, query) {
      // `range` es la costumbre V1 y el servidor la acepta, pero NO recorta la ventana en
      // HL (medido: `range=0-0` devolvió 2 filas); `start`/`limit` son los del OpenAPI y
      // sí acotan. Van los tres: el contrato que espera `envio.ts` se respeta y el techo
      // real lo pone `limit`.
      const q = new URLSearchParams({ range: '0-999', start: '0', limit: '1000', ...(query ?? {}) });
      const res = await pedir('GET', `${rutaDe(itemtype)}?${q.toString()}`);
      return desenvolverLista(await oError(res, [200, 206]));
    },
    async listSubItems(ticketId, subitemtype) {
      // La HL NO tiene endpoint de sub-ítems para Document_Item (medido: OpenAPI 2.3.0 sin
      // multipart, `filename`/`filepath` readOnly). Se devuelve `[]` para que el dedupe de
      // `envio.ts` prosiga hasta `attachDocument`, que falla ruidosamente y se degrada a
      // aviso — mismo efecto de hoy, sin inventar una ruta que el servidor no define.
      void ticketId;
      void subitemtype;
      return [];
    },
  };
}
