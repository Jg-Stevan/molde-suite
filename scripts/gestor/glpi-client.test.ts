// Tests del cliente HL (API REST v2.3 de GLPI 12) — SIN red y SIN servidor: se stubbea
// `globalThis.fetch` y se assertiona la PETICIÓN que sale (URL, método, cabeceras, cuerpo)
// más de lo que sale por ella. Un servidor real aquí sería una sonda de otra mano, no un
// test: este archivo tiene que poder correr en CI, donde no hay GLPI.
//
//   bun test scripts/gestor/glpi-client.test.ts
//
// Lo que se fija es lo MEDIDO en vivo el 2026-12-10 (raíz `/api.php`, recursos bajo
// `/v2.3`, Bearer JWT, cuerpo plano sin `{input}`, listas en array o envueltas
// `{type,items}`, `status` escribible como entero y legible como objeto `{id,name}`, y
// CERO endpoints multipart). Los datos son ficticios (regla V6 del criterio): ni clientes,
// ni números, ni papeles reales.

import { afterAll, expect, test } from 'bun:test';
import { crearCliente, crearClienteHl } from './glpi-client.ts';

type Llamada = { url: string; metodo: string; cuerpo: any; cabeceras: Record<string, string> };
type Respuesta = { status?: number; cuerpo?: unknown; texto?: string };

const RAIZ = 'http://glpi.local/api.php';
const fetchOriginal = globalThis.fetch;
let llamadas: Llamada[] = [];

/** Stub de fetch: `respuestas` se consume por orden (la última se repite, para no
 *  escribir un `null` por cada petición de sobra que el cliente no debería hacer). */
function conRed(...respuestas: Respuesta[]) {
  llamadas = [];
  globalThis.fetch = (async (url: any, init: any = {}) => {
    llamadas.push({
      url: String(url),
      metodo: init.method ?? 'GET',
      // Se parsea aquí para que los tests asserten el CUERPO, no su serialización.
      cuerpo: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
      cabeceras: (init.headers ?? {}) as Record<string, string>,
    });
    const r = respuestas[Math.min(llamadas.length - 1, respuestas.length - 1)] ?? {};
    return {
      status: r.status ?? 200,
      async text() { return r.texto ?? (r.cuerpo === undefined ? '' : JSON.stringify(r.cuerpo)); },
    };
  }) as unknown as typeof fetch;
}

const cliente = (extra: Record<string, unknown> = {}) =>
  crearClienteHl({ baseUrl: RAIZ, accessToken: 'jwt-de-prueba', ...extra } as any);

test('V1 entrega el manifiesto a PHP como texto y la imagen como archivo', async () => {
  conRed({ status: 201, cuerpo: { id: 7 } }, { status: 201, cuerpo: { id: 8 } });
  const api = crearCliente({ baseUrl: RAIZ });
  await api.attachDocument(5, 'foto.jpg', new Uint8Array([255, 216, 255]));
  const form = llamadas[0].cuerpo as FormData;
  expect(form.get('uploadManifest')).toBe(JSON.stringify({ input: { name: 'foto.jpg', _filename: ['foto.jpg'] } }));
  expect((form.get('filename[0]') as File).name).toBe('foto.jpg');
  expect(llamadas[1].cuerpo.input.items_id).toBe(5);
});

test('la clave de XAMPP no viaja a un servidor ajeno', async () => {
  conRed();
  const api = crearCliente({ baseUrl: RAIZ, userToken: '', usuarioLocal: 'demo', claveLocal: 'ficticia' });
  const rechazo = await api.initSession().then(() => false, (error: Error) => error.message.includes('GLPI_USER_TOKEN'));
  expect(rechazo).toBe(true);
  expect(llamadas).toHaveLength(0);
});

afterAll(() => { globalThis.fetch = fetchOriginal; });

// ── sesión: no la hay, y eso es lo que hace initSession ────────────────────────

test('01 initSession SONDA el recurso HL, devuelve "" y no llama a /initSession', async () => {
  conRed({ status: 200, cuerpo: [{ id: 1 }] });
  expect(await cliente().initSession()).toBe('');
  expect(llamadas).toHaveLength(1);
  expect(llamadas[0].url).toBe(`${RAIZ}/v2.3/Assistance/Ticket?range=0-0`);
  expect(llamadas[0].url).not.toContain('initSession');
  expect(llamadas[0].metodo).toBe('GET');
});

test('02 solo viaja Bearer + Accept: ni Session-Token ni App-Token (HL no los define)', async () => {
  conRed({ status: 200, cuerpo: [] });
  await cliente().initSession();
  const h = llamadas[0].cabeceras;
  expect(h.Authorization).toBe('Bearer jwt-de-prueba');
  expect(h.Accept).toBe('application/json');
  expect(h['Session-Token']).toBeUndefined();
  expect(h['App-Token']).toBeUndefined();
  // En GET no se declara Content-Type: el cuerpo no existe y algunos servidores lo castigan.
  expect(h['Content-Type']).toBeUndefined();
});

test('03 initSession con 401/403 lanza con el detalle del servidor', async () => {
  conRed({ status: 401, cuerpo: { status: 'ERROR_UNAUTHORIZED', title: 'Access token is missing', detail: null } });
  let err = '';
  try { await cliente().initSession(); } catch (e) { err = (e as Error).message; }
  expect(err).toContain('GLPI HL 401');
  expect(err).toContain('caducado o sin scope');
  conRed({ status: 403, cuerpo: { status: 'ERROR_RIGHT_MISSING', title: 'Forbidden', detail: 'sin derecho' } });
  err = '';
  try { await cliente().initSession(); } catch (e) { err = (e as Error).message; }
  expect(err).toContain('GLPI HL 403');
  expect(err).toContain('sin derecho');
});

test('04 token vacío: se falla antes de abrir boca (ni una petición)', async () => {
  conRed({ status: 200, cuerpo: [] });
  let err = '';
  try { await crearClienteHl({ baseUrl: RAIZ, accessToken: '' }).initSession(); } catch (e) { err = (e as Error).message; }
  expect(err).toContain('falta el accessToken');
  expect(llamadas).toHaveLength(0);
});

test('05 killSession es no-op: la API HL no tiene sesión que matar', async () => {
  conRed({ status: 200, cuerpo: [] });
  await cliente().killSession();
  expect(llamadas).toHaveLength(0);
});

// ── escritura: cuerpo PLANO y saneado de la entrada del shim ───────────────────

test('06 createTicket → POST plano (sin wrapper {input}) y 201 → id numérico', async () => {
  conRed({ status: 201, cuerpo: { id: 42, href: '/Assistance/Ticket/42' } });
  const id = await cliente().createTicket({ name: 'recibo_pago · REC-DEMO-0001 · A1', content: 'acta' });
  expect(id).toBe(42);
  expect(llamadas[0].metodo).toBe('POST');
  expect(llamadas[0].url).toBe(`${RAIZ}/v2.3/Assistance/Ticket`);
  expect(llamadas[0].cuerpo.input).toBeUndefined();
  expect(llamadas[0].cuerpo.name).toBe('recibo_pago · REC-DEMO-0001 · A1');
  expect(llamadas[0].cabeceras['Content-Type']).toBe('application/json');
});

test('07 la entrada exacta de envio.ts se traduce al esquema HL (mapeo medido en vivo)', async () => {
  conRed({ status: 201, cuerpo: { id: 7 } });
  // Payload tal cual lo arma `envio.ts` contra el shim V1.
  await cliente().createTicket({
    name: 'recibo_pago · REC-DEMO-0002 · A2',
    content: 'acte simulat',
    entities_id: 1,
    status: 1,
    priority: 3,
    urgency: 3,
    impact: 2,
    _users_id_requester: 4,
    _users_id_assign: 2,
    cliente_id: 'A2',
    tipo_documento: 'recibo_pago',
  });
  const cuerpo = llamadas[0].cuerpo;
  expect(cuerpo).toEqual({
    name: 'recibo_pago · REC-DEMO-0002 · A2',
    content: 'acte simulat',
    entity: { id: 1 },          // entities_id escalare → objeto (medido: se acepta)
    status: 1,                  // ENTERO: el POST lo toma (leer sale {id,name})
    priority: 3, urgency: 3, impact: 2,
    user_editor: 4,             // _users_id_requester
    user_recipient: 2,          // _users_id_assign
  });
  // Lo que NO tiene equivalente en el esquema Ticket: viaja dentro de `content`.
  expect(cuerpo.cliente_id).toBeUndefined();
  expect(cuerpo.tipo_documento).toBeUndefined();
  expect(cuerpo._users_id_requester).toBeUndefined();
  expect(cuerpo.entities_id).toBeUndefined();
});

test('08 status escribe entero y objeto: lo que manda el llamador se respeta', async () => {
  conRed({ status: 201, cuerpo: { id: 8 } }, { status: 200, cuerpo: { id: 8 } });
  const c = cliente();
  await c.createTicket({ name: 'n', status: 1 });
  expect(llamadas[0].cuerpo.status).toBe(1);
  await c.updateTicket(8, { status: { id: 4 } });
  expect(llamadas[1].cuerpo.status).toEqual({ id: 4 }); // PATCH con {id} medido: pasó a «En espera»
});

test('09 usuarios como {id} o array también se resuelven (V1 admitía listas)', async () => {
  conRed({ status: 201, cuerpo: { id: 9 } });
  await cliente().createTicket({ name: 'n', _users_id_requester: { id: 5 }, _users_id_assign: [7, 8] });
  expect(llamadas[0].cuerpo.user_editor).toBe(5);
  expect(llamadas[0].cuerpo.user_recipient).toBe(7); // HL tiene UNA propiedad por usuario
});

test('10 updateTicket → PATCH plano a /Ticket/{id}', async () => {
  conRed({ status: 200, cuerpo: { id: 12 } });
  await cliente().updateTicket(12, { content: 'actualizado', cliente_id: 'A1' });
  expect(llamadas[0].metodo).toBe('PATCH');
  expect(llamadas[0].url).toBe(`${RAIZ}/v2.3/Assistance/Ticket/12`);
  expect(llamadas[0].cuerpo).toEqual({ content: 'actualizado' });
});

test('11 getTicket: sin el expand de V1 (los dropdowns ya salen como objeto)', async () => {
  conRed({ status: 200, cuerpo: { id: 5, status: { id: 1, name: 'Nuevo' } } });
  const t = await cliente().getTicket(5, { expand: true });
  expect(llamadas[0].url).toBe(`${RAIZ}/v2.3/Assistance/Ticket/5`);
  expect(llamadas[0].url).not.toContain('expand');
  expect(t.status.id).toBe(1);
});

test('12 el error HL ({status,title,detail}) sale en el mensaje, no un objeto crudo', async () => {
  conRed({ status: 400, cuerpo: { status: 'ERROR_INVALID_PARAMETER', title: 'Invalid OAuth token', detail: 'el JWT caducó' } });
  let err = '';
  try { await cliente().createTicket({ name: 'n' }); } catch (e) { err = (e as Error).message; }
  expect(err).toContain('GLPI HL 400');
  expect(err).toContain('el JWT caducó');
});

// ── lectura de listas: siempre array, venga envuelto o como mapa ───────────────

test('13 list → ?range=0-999 y unwrap del ARRAY medido en vivo', async () => {
  conRed({ status: 200, cuerpo: [{ id: 1, name: 'a' }, { id: 2, name: 'b' }] });
  const fila = await cliente().list('Ticket');
  expect(llamadas[0].url).toBe(`${RAIZ}/v2.3/Assistance/Ticket?range=0-999&start=0&limit=1000`);
  expect(fila.map((t: any) => t.id)).toEqual([1, 2]);
});

test('14 list desarrolla el envoltorio estilo JSON:API {type,items}', async () => {
  conRed({ status: 200, cuerpo: { type: 'TicketList', items: [{ id: 3 }] } });
  expect(await cliente().list('Ticket')).toEqual([{ id: 3 }]);
});

test('15 list desarrolla `items` como MAPA {id: objeto} y el mapa pelado', async () => {
  conRed({ status: 200, cuerpo: { type: 'TicketList', items: { 4: { id: 4 }, 5: { id: 5 } } } });
  expect((await cliente().list('Ticket')).map((t: any) => t.id)).toEqual([4, 5]);
  conRed({ status: 200, cuerpo: { 6: { id: 6 }, 7: { id: 7 } } });
  expect((await cliente().list('Ticket')).map((t: any) => t.id)).toEqual([6, 7]);
});

test('16 el query del llamador gana sobre los defaults de paginación', async () => {
  conRed({ status: 200, cuerpo: [] });
  await cliente().list('Ticket', { range: '0-9', filter: 'name=like=*demo*' });
  const q = new URL(llamadas[0].url).searchParams;
  expect(q.get('range')).toBe('0-9');
  expect(q.get('filter')).toBe('name=like=*demo*');
  expect(q.get('limit')).toBe('1000'); // lo que no se pisa sigue yendo
});

test('17 itemtype sin ruta conocida → error claro con el mapa, no un 404', async () => {
  conRed({ status: 200, cuerpo: [] });
  let err = '';
  try { await cliente().list('Contract'); } catch (e) { err = (e as Error).message; }
  expect(err).toContain('sin ruta conocida');
  expect(err).toContain('ITILCategory'); // el mensaje ENUMA lo que sí está medido
  expect(err).toContain('`rutas`');      // y cómo ampliarlo
  expect(llamadas).toHaveLength(0); // el fallo es local: no se sale a la red adivinando
});

test('18 `rutas` y `apiVersion` amplían el mapa sin tocar el archivo', async () => {
  conRed({ status: 200, cuerpo: [] }, { status: 200, cuerpo: [] });
  const c = cliente({ rutas: { Contract: '/Management/Contract' }, apiVersion: 'v2.4' });
  await c.list('Contract');
  expect(llamadas[0].url).toBe(`${RAIZ}/v2.4/Management/Contract?range=0-999&start=0&limit=1000`);
  await c.list('Ticket');
  expect(llamadas[1].url).toContain('/v2.4/Assistance/Ticket');
});

test('19 la barra final del baseUrl no duplica segmentos', async () => {
  conRed({ status: 200, cuerpo: [{ id: 1 }] });
  await crearClienteHl({ baseUrl: 'http://glpi.local/api.php/', accessToken: 't' }).initSession();
  expect(llamadas[0].url).toBe('http://glpi.local/api.php/v2.3/Assistance/Ticket?range=0-0');
});

// ── búsqueda RSQL ─────────────────────────────────────────────────────────────

test('20 search traduce los searchtype de V1 a RSQL con el valor COMILLADO (medido)', async () => {
  conRed({ status: 200, cuerpo: [] }, { status: 200, cuerpo: [] });
  const c = cliente();
  await c.search('Ticket', [
    { field: 'name' as any, searchtype: 'equals', value: 'recibo · X (A1)' },
    { field: 'content' as any, searchtype: 'contains', value: 'demo' },
    { field: 'name' as any, searchtype: 'not contains', value: 'borrador' },
  ] as any);
  // Sin comillas, un valor con espacios NO falla: devuelve 0 filas (el parser tira el
  // resto) y un valor con paréntesis lanza «grupos sin cerrar» — ambas medidas en vivo.
  expect(new URL(llamadas[0].url).searchParams.get('filter'))
    .toBe(`name=='recibo · X (A1)';content=like='*demo*';name=notlike='*borrador*'`);
  // El `=like=` es el único operador que honra el comodín (medido: `name==*x*` da 0).
  expect(llamadas[0].url).toContain('range=0-999');
  await c.search('Ticket', [{ field: 'name' as any, searchtype: 'equals', value: "o'connor" }] as any);
  expect(new URL(llamadas[1].url).searchParams.get('filter')).toBe("name=='o\\'connor'");
});

test('21 search con número de opción (V1) lanza: en HL eso no existe', async () => {
  conRed({ status: 200, cuerpo: [] });
  let err = '';
  try { await cliente().search('Ticket', [{ field: 12, searchtype: 'contains', value: 'x' }]); }
  catch (e) { err = (e as Error).message; }
  expect(err).toContain('no hay números');
  expect(llamadas).toHaveLength(0);
});

// ── evidencia binaria: SIN camino en v2.3 (medido) ────────────────────────────

test('22 attachDocument falla ruidosamente en vez de adjuntar un papel fantasma', async () => {
  conRed({ status: 200, cuerpo: [] });
  let err = '';
  try { await cliente().attachDocument(3, 'hoja-01.png', new Uint8Array([1, 2, 3])); }
  catch (e) { err = (e as Error).message; }
  expect(err).toContain('no se pueden subir los bytes');
  expect(err).toContain('hoja-01.png');
  expect(err).toContain('crearCliente()'); // la salida alternativa, en el propio mensaje
  // Nada de peticiones de relleno: no se crea un Document con `link` que luego descargue aire.
  expect(llamadas).toHaveLength(0);
});

// ── no regresión del contrato V1 (envio.ts depende de él tal cual) ─────────────

test('23 crearCliente (V1) sigue como estaba: {input} envuelto y user_token, sin Bearer', async () => {
  conRed(
    { status: 200, cuerpo: { session_token: 'sesion-abc' } },
    { status: 201, cuerpo: { id: 1 } },
  );
  const v1 = crearCliente({ baseUrl: 'http://127.0.0.1:3210/apirest.php', userToken: 'tk', appToken: 'app' });
  expect(await v1.initSession()).toBe('sesion-abc');
  expect(llamadas[0].url).toBe('http://127.0.0.1:3210/apirest.php/initSession');
  expect(llamadas[0].cabeceras.Authorization).toBe('user_token tk');
  expect(llamadas[0].cabeceras['App-Token']).toBe('app');
  await v1.createTicket({ name: 'n' });
  expect(llamadas[1].url).toBe('http://127.0.0.1:3210/apirest.php/Ticket/');
  expect(llamadas[1].cuerpo).toEqual({ input: { name: 'n' } });
  expect(llamadas[1].cabeceras['Session-Token']).toBe('sesion-abc');
});
