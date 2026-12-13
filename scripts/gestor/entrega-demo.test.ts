import { describe, expect, test } from 'bun:test';
import { claveDeEnsayo, crearEntrega } from '../../services/gestor-glpi/entrega.ts';
import { crearCliente } from './glpi-client.ts';
import { iniciarShim } from './glpi-shim.ts';
import { crearManejadores } from '../../services/gestor-glpi/handlers.ts';

const numero = 'OPDEMO090';
const clienteId = '990001';
const captura = Buffer.from(Uint8Array.of(255, 216, 255, 217));
const solicitud = { llave: numero, clienteId, bytesBase64: captura.toString('base64') };

function entorno() {
  let status = 4;
  let documento: { filename: string; bytes: Uint8Array } | undefined;
  let cargas = 0;
  let cierres = 0;
  let fallaDescarga = false;
  let pierdeRespuesta = false;
  let doble = false;
  const cliente = {
    async getTicket() { return { status, content: `[TAMIZ_LLAVE:${numero}] [TAMIZ_CLIENTE:${clienteId}]` }; },
    async listSubItems() { return documento ? [{ documents_id: 99 }] : []; },
    async getDocument() { return documento!; },
    async attachDocument(_ticket: number, filename: string, bytes: Uint8Array) {
      cargas++;
      documento = { filename, bytes };
      return 99;
    },
    async descargarDocumento() {
      if (fallaDescarga) throw new Error('falló la recuperación del adjunto');
      return documento!.bytes;
    },
    async updateTicket(_id: number, datos: Record<string, unknown>) {
      cierres++;
      status = Number(datos.status);
      if (pierdeRespuesta) throw new Error('se perdió la respuesta del cierre');
    },
  } as unknown as ReturnType<typeof crearCliente>;
  const entregar = crearEntrega(cliente, async () => doble
    ? [{ ticketId: '5' }, { ticketId: '6' }] : [{ ticketId: '5' }], new Set([5]));
  return {
    entregar,
    estado: () => ({ status, cargas, cierres }),
    fallo: (valor: boolean) => { fallaDescarga = valor; },
    perderRespuesta: () => { pierdeRespuesta = true; },
    ambiguo: () => { doble = true; },
  };
}

describe('entrega offline a GLPI', () => {
  test('el lote separa ensayos del mismo papel y una clave ajena no se entrega', async () => {
    const { entregar } = entorno();
    expect(claveDeEnsayo(numero)).toBe(numero);
    expect(() => claveDeEnsayo(numero, '')).toThrow();
    expect(() => claveDeEnsayo(numero, '../')).toThrow();
    const llave = claveDeEnsayo(numero, 'MOVIL');
    expect(llave).toBe('MOVIL.' + numero);
    expect((await entregar({ ...solicitud, llave })).estado).toBe('retenido');
  });
  test('V1 multipart, lectura del archivo y cierre se completan por HTTP en el shim', async () => {
    const shim = iniciarShim({ puerto: 0, dbPath: ':memory:', appToken: '' });
    const cliente = crearCliente({ baseUrl: `http://127.0.0.1:${shim.port}/apirest.php`, userToken: 'token-demo', appToken: '' });
    try {
      await cliente.initSession();
      const id = await cliente.createTicket({
        name: 'Ensayo de entrega',
        content: `[TAMIZ_LLAVE:${numero}] [TAMIZ_CLIENTE:${clienteId}]`,
        status: 4,
      });
      const entregar = crearEntrega(cliente, crearManejadores({ cliente, modo: 'v1' }).buscar, new Set([id]));
      const antes = await cliente.getTicket(id);
      expect(antes.status).toBe(4);
      const primera = await entregar(solicitud);
      expect(primera.estado).toBe('entregado');
      expect(await entregar(solicitud)).toEqual(primera);
      expect((await cliente.listSubItems(id, 'Document_Item')).length).toBe(1);
      expect((await cliente.getTicket(id)).status).toBe(6);
      const prueba = await cliente.createTicket({
        name: 'Repetición de ensayo',
        content: `[TAMIZ_LLAVE:MOVIL.${numero}] [TAMIZ_CLIENTE:${clienteId}]`,
        status: 4,
      });
      const conLote = crearEntrega(cliente, crearManejadores({ cliente, modo: 'v1' }).buscar, new Set([prueba]), 'MOVIL');
      const res = await conLote(solicitud);
      expect(res.estado).toBe('entregado');
      expect(res.estado === 'entregado' && res.ticketId).toBe(prueba);
      expect((await cliente.listSubItems(id, 'Document_Item')).length).toBe(1);
      expect((await cliente.listSubItems(prueba, 'Document_Item')).length).toBe(1);
      await cliente.createTicket({
        name: 'Conflicto en el mismo lote',
        content: `[TAMIZ_LLAVE:MOVIL.${numero}] [TAMIZ_CLIENTE:${clienteId}]`,
        status: 4,
      });
      expect((await conLote(solicitud)).estado).toBe('retenido');
    } finally {
      shim.parada();
    }
  });

  test('falla al recuperar el adjunto, conserva abierto y reutiliza el adjunto al reintentar', async () => {
    const demo = entorno();
    demo.fallo(true);
    const error = await demo.entregar(solicitud).catch((e: Error) => e.message);
    expect(error).toBe('falló la recuperación del adjunto');
    expect(demo.estado()).toEqual({ status: 4, cargas: 1, cierres: 0 });
    demo.fallo(false);
    expect(await demo.entregar(solicitud)).toEqual({ estado: 'entregado', ticketId: 5, documentoId: 99 });
    expect(demo.estado()).toEqual({ status: 6, cargas: 1, cierres: 1 });
  });

  test('otra foto del mismo papel no duplica un adjunto pendiente de confirmación', async () => {
    const demo = entorno();
    demo.fallo(true);
    const error = await demo.entregar(solicitud).catch((e: Error) => e.message);
    expect(error).toBe('falló la recuperación del adjunto');
    demo.fallo(false);
    const bytesBase64 = Buffer.from(Uint8Array.of(255, 216, 255, 1, 217)).toString('base64');
    expect((await demo.entregar({ ...solicitud, bytesBase64 })).estado).toBe('retenido');
    expect(demo.estado()).toEqual({ status: 4, cargas: 1, cierres: 0 });
    expect((await demo.entregar(solicitud)).estado).toBe('entregado');
    expect(demo.estado()).toEqual({ status: 6, cargas: 1, cierres: 1 });
  });

  test('el cierre cuyo resultado se perdió se confirma en el siguiente intento', async () => {
    const demo = entorno();
    demo.perderRespuesta();
    const error = await demo.entregar(solicitud).catch((e: Error) => e.message);
    expect(error).toBe('se perdió la respuesta del cierre');
    expect((await demo.entregar(solicitud)).estado).toBe('entregado');
    expect(demo.estado()).toEqual({ status: 6, cargas: 1, cierres: 1 });
  });

  test('cliente discrepante y número ambiguo dejan intacto el ticket', async () => {
    const demo = entorno();
    expect((await demo.entregar({ ...solicitud, clienteId: '990002' })).estado).toBe('retenido');
    demo.ambiguo();
    expect((await demo.entregar(solicitud)).estado).toBe('retenido');
    expect(demo.estado()).toEqual({ status: 4, cargas: 0, cierres: 0 });
  });
});
