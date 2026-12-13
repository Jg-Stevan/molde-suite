import { expect, mock, test } from 'bun:test';
import { IDBFactory } from 'fake-indexeddb';
import type { Documento, ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import { cancelarPendiente, consultarPendientes, datosDeEntrega, encolarCaptura, procesarPendientes, verCapturaPendiente } from '../src/lib/documento/destino/cola';

function captura() {
  const campos: ResumenMoldeCampo[] = [
    { id: 'op', etiqueta: 'Operación', tipo: 'texto', estado: 'ok', valor: 'OP-DEMO-909', conf: 0.9, obligatorio: true },
    { id: 'cliente', etiqueta: 'Cliente', tipo: 'texto', estado: 'ok', valor: '99.0001', conf: 0.9, obligatorio: true },
    { id: 'firma', etiqueta: 'Firma', tipo: 'firma', estado: 'ok', valor: true, conf: 0.9, obligatorio: true },
  ];
  return {
    id: 'captura-demo', titulo: '', tipo: '', pagina: null, candidatos: [], firmas: [],
    score: 100, status: 'ENVIADA', rechazo: null, intento: 1, maxIntentos: 1, fuente: 'CAMARA',
    fotoProcesada: 'data:image/jpeg;base64,/9j/2Q==',
    evaluacionMolde: {
      moldeNombre: 'Demo', identificado: true, paginasDelMolde: 1,
      total: 3, ok: 3, score: 100, requiereRevision: false, obligatoriosFaltantes: [], banderas: [], campos,
      tiempos: { render_ms: 0, ocr_ms: 0, motor_ms: 0 },
      entregaAutomatica: { version: '1.0.0', llaveCampo: 'op', clienteCampo: 'cliente' },
    },
  } satisfies Documento;
}

test('una captura válida prepara solo sus identificadores verificados', () => {
  const datos = datosDeEntrega(captura());
  expect(datos?.llave).toBe('OPDEMO909');
  expect(datos?.clienteId).toBe('990001');
});

test('el estado global ENVIADA no supera una firma pendiente o un identificador inferido', () => {
  const sinFirma = captura();
  sinFirma.evaluacionMolde.campos[2].estado = 'firma_pendiente';
  expect(datosDeEntrega(sinFirma)).toBeNull();
  const inferida = captura();
  inferida.evaluacionMolde.campos[0].banderas = ['fallback_no_verificado'];
  expect(datosDeEntrega(inferida)).toBeNull();
  const manual = captura();
  manual.evaluacionMolde.campos[1].origen = 'operador';
  expect(datosDeEntrega(manual)).toBeNull();
});

test('la cola conserva ambos envíos con la red caída y los elimina solo al confirmar', async () => {
  const anteriores = Object.getOwnPropertyDescriptors(globalThis);
  let enLinea = false;
  class Lector {
    result = '';
    onload?: () => void;
    readAsDataURL() {
      this.result = 'data:image/jpeg;base64,/9j/2Q==';
      this.onload?.();
    }
  }
  const originalFetch = fetch;
  const enviar = mock(async (_url: string, init?: RequestInit) => {
    const entrada = JSON.parse(String(init?.body));
    return Response.json({ estado: 'entregado', ticketId: entrada.llave === 'OPDEMO909' ? 5 : 6, documentoId: 9 });
  });
  Object.defineProperties(globalThis, {
    indexedDB: { value: new IDBFactory(), configurable: true },
    window: { value: new EventTarget(), configurable: true },
    navigator: {
      value: { get onLine() { return enLinea; }, locks: { request: (_: string, opt: unknown, fn: (lock: object) => Promise<void>) => typeof opt === 'function' ? opt() : fn({}) } },
      configurable: true,
    },
    FileReader: { value: Lector, configurable: true },
    fetch: { value: (url: string, init?: RequestInit) => url.startsWith('data:') ? originalFetch(url) : enviar(url, init), configurable: true },
  });
  try {
    const primera = captura();
    const segunda = captura();
    segunda.id = 'captura-demo-2';
    segunda.evaluacionMolde.campos[0].valor = 'OP-DEMO-910';
    await encolarCaptura(primera);
    await encolarCaptura(primera);
    await encolarCaptura({ ...primera, id: 'otra-importacion' });
    await encolarCaptura(segunda);
    const tickets: number[] = [];
    await procesarPendientes((id) => tickets.push(id));
    expect((await consultarPendientes()).map((p) => p.id)).toEqual([primera.id, segunda.id]);
    expect(enviar).not.toHaveBeenCalled();
    enLinea = true;
    await procesarPendientes((id) => tickets.push(id));
    expect(tickets).toEqual([5, 6]);
    expect(await consultarPendientes()).toEqual([]);

    const otra = { ...primera, id: 'otra-foto', fotoProcesada: 'data:image/jpeg;base64,/9j/ANk=' };
    await encolarCaptura(primera);
    await encolarCaptura(otra);
    await encolarCaptura(segunda);
    const entregados: number[] = [];
    await procesarPendientes(id => entregados.push(id));
    expect(entregados).toEqual([6]);
    const pausadas = await consultarPendientes();
    expect(pausadas.map(p => p.repetida?.total)).toEqual([2, 2]);
    expect((await verCapturaPendiente(otra.id))?.size).toBe(5);
    await cancelarPendiente(otra.id);
    expect(await verCapturaPendiente(otra.id)).toBeUndefined();
    expect((await consultarPendientes())[0].repetida).toBeUndefined();
    await procesarPendientes(id => entregados.push(id));
    expect(entregados).toEqual([6, 5]);
    expect(await consultarPendientes()).toEqual([]);
  } finally {
    for (const clave of ['indexedDB', 'window', 'navigator', 'FileReader', 'fetch']) {
      const anterior = anteriores[clave];
      if (anterior) Object.defineProperty(globalThis, clave, anterior);
      else Reflect.deleteProperty(globalThis, clave);
    }
  }
});
