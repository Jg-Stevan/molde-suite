import type { Documento } from '@molde-suite/scanner-core/dominio/types';
import { identificadorValido } from '@molde-suite/scanner-core/molde/normalizadores';
import { lecturaVerificada } from '@molde-suite/scanner-core/molde/veredicto-campo';
import { pedir } from '../idb';
import { urlProxyDestino } from './config';

export const COLA_DEMO = process.env.NEXT_PUBLIC_TAMIZ_COLA_DEMO === '1';
const DB_NOMBRE = 'tamiz-entregas-pendientes-v1';
const ALMACEN = 'pendientes';
const BLOQUEO = 'tamiz-procesar-entregas';

interface Pendiente {
  id: string;
  huella?: string;
  molde: string;
  version: string;
  llave: string;
  clienteId: string;
  captura: Blob;
  retencion?: string;
}

export type FilaPendiente = Pick<Pendiente, 'id' | 'molde' | 'version' | 'retencion'> & {
  repetida?: { orden: number; total: number; terminacion: string };
};
type Resultado = { estado: 'entregado'; ticketId: number; documentoId: number }
  | { estado: 'retenido'; motivo: string };

export function datosDeEntrega(acta: Documento) {
  const resumen = acta.evaluacionMolde;
  const reglas = resumen?.entregaAutomatica;
  if (!reglas || !resumen.identificado || resumen.requiereRevision || resumen.obligatoriosFaltantes.length
    || resumen.paginasDelMolde !== 1 || acta.status !== 'ENVIADA' || acta.rechazo
    || acta.fuente === 'SIMULACION' || !acta.fotoProcesada || acta.procesadaVacia) return null;
  const obligatorios = resumen.campos?.filter((campo) => campo.obligatorio) ?? [];
  if (!obligatorios.some((campo) => campo.tipo === 'firma')) return null;
  if (obligatorios.some((campo) => campo.estado !== 'ok' || campo.origen === 'operador'
    || !lecturaVerificada(campo)
    || (campo.tipo === 'firma' && campo.valor !== true))) return null;
  function leer(id: string, modo: 'alfanumerico_mayus' | 'solo_digitos') {
    const campo = obligatorios.find((fila) => fila.id === id);
    if (campo?.conf == null || campo.origen === 'respaldo' || typeof campo.valor !== 'string') return null;
    const lectura = identificadorValido(campo.valor, modo);
    return lectura.valido ? lectura.valor : null;
  }
  const llave = leer(reglas.llaveCampo, 'alfanumerico_mayus');
  const clienteId = leer(reglas.clienteCampo, 'solo_digitos');
  if (!llave || !/^[A-Z0-9][A-Z0-9./]{3,63}$/.test(llave) || !clienteId) return null;
  return { id: acta.id, molde: resumen.moldeNombre, version: reglas.version, llave, clienteId, imagen: acta.fotoProcesada };
}

async function transaccion<T>(modo: IDBTransactionMode, operacion: (store: IDBObjectStore) => IDBRequest<T>) {
  const abrir = indexedDB.open(DB_NOMBRE, 1);
  abrir.onupgradeneeded = () => abrir.result.createObjectStore(ALMACEN, { keyPath: 'id' });
  const db = await pedir(abrir);
  try {
    const tx = db.transaction(ALMACEN, modo);
    const terminado = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Transacción de entregas interrumpida'));
    });
    const [resultado] = await Promise.all([pedir(operacion(tx.objectStore(ALMACEN))), terminado]);
    return resultado;
  } finally {
    db.close();
  }
}

const listar = () => transaccion<Pendiente[]>('readonly', (store) => store.getAll());
const guardar = (p: Pendiente) => transaccion('readwrite', (store) => store.put(p));
const borrar = (id: string) => transaccion('readwrite', (store) => store.delete(id));

async function huellaDe(captura: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await captura.arrayBuffer());
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

// Las filas previas sin huella siguen siendo entregables. Solo se agrupan
// capturas idénticas con el mismo destino, nunca dos fotos distintas.
async function grupos() {
  const porDestino = new Map<string, Pendiente[]>();
  for (const p of await listar()) {
    const clave = JSON.stringify([p.llave, p.clienteId, p.retencion, p.huella ?? await huellaDe(p.captura)]);
    const grupo = porDestino.get(clave);
    if (grupo) grupo.push(p);
    else porDestino.set(clave, [p]);
  }
  return [...porDestino.values()];
}

// Una segunda toma no sustituye a la primera. La pausa se calcula en memoria
// para que desaparezca al cancelar la repetida, incluso tras reabrir Chrome.
async function entregas() {
  const capturas = await grupos();
  const porLlave = new Map<string, Pendiente[]>();
  for (const [p] of capturas) {
    const lista = porLlave.get(p.llave) ?? [];
    lista.push(p);
    porLlave.set(p.llave, lista);
  }
  return capturas.map(grupo => {
    const p = grupo[0];
    const lista = porLlave.get(p.llave)!;
    const repetida = lista.length > 1
      ? { orden: lista.indexOf(p) + 1, total: lista.length, terminacion: p.llave.slice(-4) }
      : undefined;
    return { grupo, repetida };
  });
}

export async function consultarPendientes(): Promise<FilaPendiente[]> {
  return (await entregas()).map(({ grupo: [{ id, molde, version, retencion }], repetida }) =>
    ({ id, molde, version, retencion, repetida }));
}

export async function verCapturaPendiente(id: string): Promise<Blob | undefined> {
  const fila = await transaccion<Pendiente | undefined>('readonly', store => store.get(id));
  return fila?.captura;
}

export async function encolarCaptura(acta: Documento) {
  const datos = datosDeEntrega(acta);
  if (!datos) return;
  const { imagen, ...datosMinimos } = datos;
  const captura = await (await fetch(imagen)).blob();
  if (!['image/jpeg', 'image/png'].includes(captura.type)) throw new Error('Formato de imagen incompatible con el envío');
  try {
    const huella = await huellaDe(captura);
    await navigator.locks.request(BLOQUEO + '-alta', async () => {
      for (const p of await listar()) {
        if (p.llave === datos.llave && p.clienteId === datos.clienteId &&
            (p.huella ?? await huellaDe(p.captura)) === huella) return;
      }
      await transaccion('readwrite', (store) => store.add({ ...datosMinimos, captura, huella }));
    });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'ConstraintError')) throw error;
  }
  window.dispatchEvent(new Event('tamiz-cola-cambio'));
}

export async function cancelarPendiente(id: string) {
  await navigator.locks.request(BLOQUEO, async () => {
    const grupo = (await grupos()).find(g => g[0].id === id);
    for (const p of grupo ?? []) await borrar(p.id);
  });
  window.dispatchEvent(new Event('tamiz-cola-cambio'));
}

async function enviar(p: Pendiente): Promise<Resultado> {
  const bytesBase64 = await new Promise<string>((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(p.captura);
  });
  // En XAMPP el alta, enlace, descarga y cierre son varias operaciones
  // consecutivas. Soltar el bloqueo en cuanto el navegador pierde la red.
  const control = new AbortController();
  const cortar = () => control.abort();
  const reloj = setTimeout(cortar, 180_000);
  window.addEventListener('offline', cortar);
  let r: Resultado;
  try {
    if (!navigator.onLine) throw new Error('Sin conexión');
    const response = await fetch(`${urlProxyDestino()}/entregar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llave: p.llave, clienteId: p.clienteId, bytesBase64 }),
      signal: control.signal,
    });
    if (!response.ok) throw new Error('El servicio de entrega todavía no confirmó la operación');
    r = await response.json() as Resultado;
  } finally {
    clearTimeout(reloj);
    window.removeEventListener('offline', cortar);
  }
  if (r.estado === 'retenido' && typeof r.motivo === 'string') return r;
  if (r.estado === 'entregado' && Number.isSafeInteger(r.ticketId) && r.ticketId > 0
    && Number.isSafeInteger(r.documentoId) && r.documentoId > 0) return r;
  throw new Error('Confirmación de entrega inválida');
}

export async function procesarPendientes(confirmar: (ticketId: number, pendienteId: string) => void) {
  if (!navigator.onLine) return;
  await navigator.locks.request(BLOQUEO, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    let sinConfirmar = false;
    for (const { grupo, repetida } of await entregas()) {
      const pendiente = grupo[0];
      if (pendiente.retencion || repetida) continue;
      let resultado: Resultado;
      try {
        resultado = await enviar(pendiente);
      } catch {
        sinConfirmar = true;
        continue;
      }
      if (resultado.estado === 'retenido') {
        for (const p of grupo) await guardar({ ...p, retencion: resultado.motivo });
      } else {
        for (const p of grupo) await borrar(p.id);
        confirmar(resultado.ticketId, pendiente.id);
      }
    }
    if (sinConfirmar) throw new Error('Hay envíos pendientes de confirmación en GLPI');
  });
}
