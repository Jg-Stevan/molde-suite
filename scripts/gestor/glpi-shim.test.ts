// Tests de contrato del shim GLPI V1: se arranca en puerto EFÍMERO sobre una
// BD en memoria y se le habla con fetch crudo (sin el cliente) — si el cliente
// mintiera sobre el contrato, estos tests lo ven.
//
//   bun test scripts/gestor
//
// Cobre lo pedido: initSession con user_token y rechazo sin él, crear Ticket
// (201 + Location + {"id":N}), leerlo, PATCH de status, search por campo 12,
// Document multipart + Document_Item, y los tokens ERROR_SESSION_TOKEN_MISSING
// y ERROR_ITEM_NOT_FOUND. Además de rango/206 y killSession (la sesión muerta
// no puede volver a hablar).

import { test, expect, beforeAll, afterAll } from 'bun:test';
import { iniciarShim, type Shim } from './glpi-shim.ts';

let shim: Shim;
let api = '';
let sesion = '';

beforeAll(async () => {
  shim = iniciarShim({ puerto: 0, dbPath: ':memory:', appToken: '' });
  api = `http://127.0.0.1:${shim.port}/apirest.php`;
  const res = await fetch(`${api}/initSession`, {
    headers: { 'Content-Type': 'application/json', Authorization: 'user_token token-de-prueba' },
  });
  expect(res.status).toBe(200);
  const cuerpo = await res.json();
  sesion = String(cuerpo.session_token);
  expect(sesion.length).toBeGreaterThan(10);
});

afterAll(() => shim.parada());

const cab = (extra: Record<string, string> = {}): Record<string, string> => ({
  'Content-Type': 'application/json', 'Session-Token': sesion, ...extra,
});

test('GET /apirest.php devuelve texto de la doc (señal de autenticidad)', async () => {
  const res = await fetch(api);
  expect(res.status).toBe(200);
  const txt = await res.text();
  expect(txt.includes('initSession')).toBeTruthy();
});

test('initSession sin Authorization se rechaza con ERROR_LOGIN_PARAMETERS_MISSING', async () => {
  const res = await fetch(`${api}/initSession`);
  expect(res.status).toBe(401);
  expect((await res.json()).message).toBe('ERROR_LOGIN_PARAMETERS_MISSING');
});

test('sin Session-Token el endpoint responde ERROR_SESSION_TOKEN_MISSING', async () => {
  const res = await fetch(`${api}/Ticket/`);
  expect(res.status).toBe(400);
  expect((await res.json()).message).toBe('ERROR_SESSION_TOKEN_MISSING');
});

test('crear Ticket → 201 + Location + {"id":N} y leerlo devuelve name/content', async () => {
  const res = await fetch(`${api}/Ticket/`, {
    method: 'POST', headers: cab(),
    body: JSON.stringify({
      input: {
        name: 'recibo_pago · GT-DEMO · campo importe',
        content: 'detalle de la evidencia',
        entities_id: 1, priority: 5, status: 1,
        _users_id_requester: 2, _users_id_assign: 4,
      },
    }),
  });
  expect(res.status).toBe(201);
  const cuerpo = await res.json();
  expect(typeof cuerpo.id).toBe('number');
  const location = res.headers.get('Location') ?? '';
  expect(location.includes(`/Ticket/${cuerpo.id}`)).toBeTruthy();

  const g = await fetch(`${api}/Ticket/${cuerpo.id}`, { headers: cab() });
  expect(g.status).toBe(200);
  const t = await g.json();
  expect(t.name).toBe('recibo_pago · GT-DEMO · campo importe');
  expect(t.content).toBe('detalle de la evidencia');
  expect(t.status).toBe(1);
  expect(t.priority).toBe(5);
  // Actores mágicos: ida y vuelta, y expand_dropdowns da nombres, no enteros.
  expect(JSON.stringify(t._users_id_requester)).toContain('2');
  const e = await (await fetch(`${api}/Ticket/${cuerpo.id}?expand_dropdowns=true`, { headers: cab() })).json();
  expect(e.status).toBe('new');
  expect(e.entities_id).toBe('Root Entity/Grupo Demo');

  const no = await fetch(`${api}/Ticket/999999`, { headers: cab() });
  expect(no.status).toBe(404);
  expect((await no.json()).message).toBe('ERROR_ITEM_NOT_FOUND');
});

test('PATCH de status → [{"<id>":true,"message":""}] y se persiste', async () => {
  const creado = await (await fetch(`${api}/Ticket/`, {
    method: 'POST', headers: cab(),
    body: JSON.stringify({ input: { name: 'a cerrar', content: 'x' } }),
  })).json();
  const res = await fetch(`${api}/Ticket/${creado.id}`, {
    method: 'PATCH', headers: cab(), body: JSON.stringify({ input: { status: 5 } }),
  });
  expect(res.status).toBe(200);
  const r = await res.json();
  expect(r[0][String(creado.id)]).toBe(true);
  expect(r[0].message).toBe('');
  const t = await (await fetch(`${api}/Ticket/${creado.id}`, { headers: cab() })).json();
  expect(t.status).toBe(5);
});

test('search por status (campo 12) sobre el sobre {totalcount,count,range,data,rawdata}', async () => {
  const q = new URLSearchParams();
  q.set('criteria[0][field]', '12');
  q.set('criteria[0][searchtype]', 'equals');
  q.set('criteria[0][value]', '1');
  const res = await fetch(`${api}/search/Ticket/?${q.toString()}`, { headers: cab() });
  expect(res.status).toBe(200);
  const s = await res.json();
  expect(typeof s.totalcount).toBe('number');
  expect(s.totalcount >= 1).toBeTruthy();
  expect(s.data.length >= 1).toBeTruthy();
  // field 12 es status: cada fila devuelve la columna 12 pedida (informe §4).
  expect(s.data[0]['12']).toBe(1);
  expect(s.rawdata[0].status).toBe(1);
});

test('Document multipart (uploadManifest) + Document_Item + descarga octet-stream', async () => {
  const fd = new FormData();
  const manifiesto = JSON.stringify({ input: { name: 'evidencia.txt', _filename: ['evidencia.txt'] } });
  fd.append('uploadManifest', new Blob([manifiesto], { type: 'application/json' }));
  fd.append('filename[0]', new Blob(['lectura fallida de muestra'], { type: 'text/plain' }), 'evidencia.txt');
  const invalido = await fetch(`${api}/Document/`, { method: 'POST', headers: { 'Session-Token': sesion }, body: fd });
  expect(invalido.status).toBe(400);
  fd.set('uploadManifest', manifiesto);
  const res = await fetch(`${api}/Document/`, { method: 'POST', headers: { 'Session-Token': sesion }, body: fd });
  expect(res.status).toBe(201);
  const doc = await res.json();
  expect(doc.message).toBe('Document move succeeded.');
  expect((res.headers.get('Location') ?? '').includes(`/Document/${doc.id}`)).toBeTruthy();

  const ticket = (await (await fetch(`${api}/Ticket/`, {
    method: 'POST', headers: cab(), body: JSON.stringify({ input: { name: 'con adjunto' } }),
  })).json()).id;
  const enl = await fetch(`${api}/Document_Item/`, {
    method: 'POST', headers: cab(),
    body: JSON.stringify({ input: { documents_id: doc.id, itemtype: 'Ticket', items_id: ticket, use_notification: 0 } }),
  });
  expect(enl.status).toBe(201);
  const sub = await (await fetch(`${api}/Ticket/${ticket}/Document_Item`, { headers: cab() })).json();
  expect(sub.length).toBe(1);
  // El sub-ítem expone `filename`/`name` por JOIN con el adjunto: es lo que lee el dedupe
  // de `envio.ts` al cerrar un ticket (PENDIENTES §5 — el ciclo de vida del adjunto V1).
  expect(sub[0].filename).toBe('evidencia.txt');
  expect(sub[0].name).toBe('evidencia.txt');

  const dl = await fetch(`${api}/Document/${doc.id}`, {
    headers: { 'Session-Token': sesion, Accept: 'application/octet-stream' },
  });
  expect(await dl.text()).toBe('lectura fallida de muestra');
});

test('lista con range truncado → 206 + Content-Range/Accept-Range; solo_id funciona', async () => {
  await fetch(`${api}/Ticket/`, { method: 'POST', headers: cab(), body: JSON.stringify({ input: { name: 'extra-uno' } }) });
  const res = await fetch(`${api}/Ticket/?range=0-0`, { headers: cab() });
  expect(res.status).toBe(206);
  expect((res.headers.get('Content-Range') ?? '').startsWith('0-0/')).toBeTruthy();
  expect((res.headers.get('Accept-Range') ?? '').startsWith('Ticket')).toBeTruthy();
  const ids = await fetch(`${api}/Ticket/?only_id=true`, { headers: cab() }).then((r) => r.json());
  expect(Array.isArray(ids)).toBeTruthy();
});

test('DELETE → 204 y el ítem desaparece (papelera); itemtype falso da ERROR_RESOURCE_NOT_FOUND_NOR_COMMONDBTM', async () => {
  const creado = await (await fetch(`${api}/Ticket/`, {
    method: 'POST', headers: cab(), body: JSON.stringify({ input: { name: 'a la papelera' } }),
  })).json();
  const del = await fetch(`${api}/Ticket/${creado.id}?force_purge=true`, { method: 'DELETE', headers: cab() });
  expect(del.status).toBe(204);
  const g = await fetch(`${api}/Ticket/${creado.id}`, { headers: cab() });
  expect(g.status).toBe(404);
  const raro = await fetch(`${api}/Pato/`, { headers: cab() });
  expect(raro.status).toBe(400);
  expect((await raro.json()).message).toBe('ERROR_RESOURCE_NOT_FOUND_NOR_COMMONDBTM');
});

test('killSession: tras cerrarla, la sesión vieja produce ERROR_SESSION_TOKEN_INVALID', async () => {
  const antes = await fetch(`${api}/Entity/0`, { headers: cab() });
  expect(antes.status).toBe(200); // la entidad raíz (id 0) es el caso especial de APIRest::getId
  const kill = await fetch(`${api}/killSession`, { headers: cab() });
  expect(kill.status).toBe(200);
  const despues = await fetch(`${api}/Ticket/`, { headers: cab() });
  expect(despues.status).toBe(400);
  expect((await despues.json()).message).toBe('ERROR_SESSION_TOKEN_INVALID');
});
