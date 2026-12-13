import { createHash } from 'node:crypto';
import type { crearCliente } from '../../scripts/gestor/glpi-client.ts';
import type { Manejadores } from './handlers.ts';

type Cliente = ReturnType<typeof crearCliente>;
const CERRADO = 6;
const ESTADOS_ABIERTOS = [1, 2, 3, 4];

/** Cada rol tiene una marca propia en el ticket de prueba. */
function marca(contenido: string, rol: 'LLAVE' | 'CLIENTE'): string | undefined {
  const coincidencias = [...contenido.matchAll(new RegExp(`\\[TAMIZ_${rol}:([A-Z0-9./]{4,64})\\]`, 'g'))];
  return coincidencias.length === 1 ? coincidencias[0][1] : undefined;
}

/** El lote de ensayo lo fija el operador en el proxy. Permite repetir el
 * mismo papel físico sin reabrir ni reutilizar los tickets de otro ensayo. */
export function claveDeEnsayo(llave: string, lote?: string) {
  if (lote === undefined) return llave;
  if (!/^[A-Z0-9]{3,12}$/.test(lote) || lote.length + 1 + llave.length > 64) {
    throw new Error('Lote o longitud de clave de prueba inválidos');
  }
  return lote + '.' + llave;
}

export function crearEntrega(cliente: Cliente, buscar: Manejadores['buscar'], permitidos: ReadonlySet<number>, lote?: string) {
  const ocupados = new Set<number>();
  return async (entrada: unknown) => {
    const e = (entrada ?? {}) as Record<string, unknown>;
    const { llave, clienteId, bytesBase64 } = e;
    if (typeof llave !== 'string' || !/^[A-Z0-9][A-Z0-9./]{3,63}$/.test(llave)
      || typeof clienteId !== 'string' || !/^\d{6,64}$/.test(clienteId)
      || typeof bytesBase64 !== 'string' || bytesBase64.length > 16_000_000
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(bytesBase64)) {
      return { estado: 'retenido', motivo: 'Datos de entrega incompletos' } as const;
    }
    const bytes = Buffer.from(bytesBase64, 'base64');
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
    if (!jpg && !png) return { estado: 'retenido', motivo: 'La captura no es una imagen JPEG o PNG' } as const;

    const clave = claveDeEnsayo(llave, lote);
    const encontrados = await buscar({ identificadores: [{ rol: 'llave_primaria', valorNormalizado: clave }] });
    const candidatos = [];
    for (const registro of encontrados) {
      const id = Number(registro.ticketId);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      const ticket = await cliente.getTicket(id);
      if (marca(String(ticket?.content ?? ''), 'LLAVE') === clave) candidatos.push({ id, ticket });
    }
    if (candidatos.length !== 1) return { estado: 'retenido', motivo: 'El número no identifica un ticket único' } as const;
    const { id } = candidatos[0];
    if (!permitidos.has(id)) return { estado: 'retenido', motivo: 'Ticket fuera del conjunto de prueba autorizado' } as const;
    if (ocupados.has(id)) throw new Error('Entrega en curso para este ticket');
    ocupados.add(id);
    try {
      const ticket = await cliente.getTicket(id);
      const contenido = String(ticket?.content ?? '');
      if (marca(contenido, 'LLAVE') !== clave || marca(contenido, 'CLIENTE') !== clienteId) {
        return { estado: 'retenido', motivo: 'El cliente o el número no coincide con el ticket' } as const;
      }
      const nombre = `tamiz-${createHash('sha256').update(bytes).digest('hex')}.${jpg ? 'jpg' : 'png'}`;
      async function adjuntosCoincidentes() {
        const ids = new Set<number>();
        let otraCaptura = false;
        for (const enlace of await cliente.listSubItems(id, 'Document_Item')) {
          const docId = Number(enlace.documents_id);
          if (!Number.isSafeInteger(docId) || docId < 1) throw new Error('GLPI devolvió un enlace sin documento');
          const doc = await cliente.getDocument(docId);
          if (doc.filename === nombre || doc.name === nombre) ids.add(docId);
          else if ([doc.filename, doc.name].some(valor => /^tamiz-[a-f0-9]{64}\.(jpg|png)$/i.test(String(valor)))) {
            otraCaptura = true;
          }
        }
        return { ids: [...ids], otraCaptura };
      }
      const estado = Number(ticket.status);
      const conflicto = { estado: 'retenido', motivo: 'El ticket ya tiene otra captura de Tamiz. Revisa las fotos antes de continuar.' } as const;
      let { ids, otraCaptura } = await adjuntosCoincidentes();
      if (otraCaptura) return conflicto;
      if (ids.length > 1) throw new Error('GLPI tiene más de un documento de esta captura');
      if (ids.length === 0) {
        if (!ESTADOS_ABIERTOS.includes(estado)) return { estado: 'retenido', motivo: 'El ticket no está abierto o pendiente' } as const;
        const creado = await cliente.attachDocument(id, nombre, bytes);
        ({ ids, otraCaptura } = await adjuntosCoincidentes());
        if (otraCaptura) return conflicto;
        if (ids.length !== 1 || ids[0] !== creado) throw new Error('GLPI no confirmó el enlace del adjunto');
      }
      const documentoId = ids[0];
      const descargado = await cliente.descargarDocumento(documentoId);
      if (bytes.length !== descargado.length || !bytes.every((byte, i) => byte === descargado[i])) {
        throw new Error('El archivo recuperado en GLPI difiere de la captura');
      }
      if (estado !== CERRADO) {
        if (!ESTADOS_ABIERTOS.includes(estado)) return { estado: 'retenido', motivo: 'Estado del ticket no autorizado' } as const;
        await cliente.updateTicket(id, { status: CERRADO });
      }
      if (Number((await cliente.getTicket(id)).status) !== CERRADO) throw new Error('GLPI no confirmó el cierre');
      return { estado: 'entregado', ticketId: id, documentoId } as const;
    } finally {
      ocupados.delete(id);
    }
  };
}
