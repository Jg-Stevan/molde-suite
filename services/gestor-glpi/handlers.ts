// Manejadores PUROS del proxy GLPI (fila #112) — sin `Bun.serve`, probables con
// un cliente falso (mismo criterio que los tests de `scripts/gestor`).
//
// `/buscar`: para cada identificador normalizado pregunta a la BD por tickets que
// lo CONTENGAN (V1: `search` con opciones numéricas — título 1, contenido 21;
// HL: nombres de propiedad con RSQL — `name`, `content`). Los tickets que
// responden a MÁS de un identificador se unen por id. El registro sale con los
// valores por rol cuando el ticket COINCIDE EXACTO con alguno de los valores
// consultados — la coincidencia EXACTA y el score los fija el motor
// (`molde/destino.ts`), que es quien decide; el proxy solo trae papel.

export interface IdentificadorConsulta {
  rol: 'llave_primaria' | 'documento_cliente' | 'tipo_documento';
  valorNormalizado: string;
}

export interface ClienteEnvio {
  search(
    itemtype: string,
    criteria: { field: string | number; searchtype: string; value: string | number }[],
  ): Promise<any>;
  updateTicket(id: number, input: Record<string, unknown>): Promise<any>;
  attachDocument(ticketId: number, nombre: string, bytes: Uint8Array | string): Promise<number>;
}

export interface RegistroProxy {
  ticketId: string;
  name?: string;
  content?: string;
  llavePrimaria?: string;
  documentoCliente?: string;
  tipoDocumento?: string;
}

/** Campos de búsqueda según el sabor del cliente (MEDIDO en `glpi-client.ts`:
 *  HL no tiene números de opción; V1 no acepta nombres). */
const CAMPOS_BUSQUEDA: Record<'hl' | 'v1', { contenido: string | number; titulo: string | number }> = {
  hl: { contenido: 'content', titulo: 'name' },
  v1: { contenido: 21, titulo: 1 },
};

export interface Manejadores {
  buscar(cuerpo: { identificadores?: IdentificadorConsulta[] }): Promise<RegistroProxy[]>;
  enviar(cuerpo: {
    ticketId: number;
    nombre: string;
    bytesBase64: string;
    /** Campos del ticket a actualizar tras el adjunto (solo escriturables HL). */
    actualizacion?: Record<string, unknown>;
  }): Promise<{ ticketId: number; documentoId?: number; actualizado?: boolean }>;
}

export function crearManejadores(opts: { cliente: ClienteEnvio; modo: 'hl' | 'v1' }): Manejadores {
  const campos = CAMPOS_BUSQUEDA[opts.modo];

  function plano(id: unknown, fila: Record<string, unknown>): Record<string, unknown> {
    // HL entrega dropdowns como objetos {id,name}; V1, escalares. El id va aparte.
    return { ...(fila as Record<string, unknown>), id: Number(id) };
  }

  async function ticketsQueContienen(valor: string): Promise<Map<number, Record<string, unknown>>> {
    const salida = new Map<number, Record<string, unknown>>();
    for (const campo of [campos.contenido, campos.titulo]) {
      const res = await opts.cliente.search('Ticket', [{ field: campo, searchtype: 'contains', value: valor }]);
      const filas = Array.isArray(res) ? res : (res?.data ?? []);
      for (const fila of filas as Record<string, unknown>[]) {
        const id = Number((fila as any)?.id ?? (fila as any)?.['2']);
        if (Number.isFinite(id)) salida.set(id, plano(id, fila));
      }
    }
    return salida;
  }

  return {
    async buscar(cuerpo) {
      // trim: un identificador de espacios no dispara ningún barrido.
      const identificadores = (cuerpo.identificadores ?? []).filter((i) => i.valorNormalizado.trim().length > 0);
      if (identificadores.length === 0) return [];
      const unicos = new Map<number, Record<string, unknown>>();
      const rolesPorTicket = new Map<number, Set<string>>();
      for (const ident of identificadores) {
        const tickets = await ticketsQueContienen(ident.valorNormalizado);
        for (const [id, fila] of tickets) {
          unicos.set(id, fila);
          if (!rolesPorTicket.has(id)) rolesPorTicket.set(id, new Set());
          rolesPorTicket.get(id)!.add(ident.rol);
        }
      }
      const registros: RegistroProxy[] = [];
      for (const [id, fila] of unicos) {
        const roles = rolesPorTicket.get(id)!;
        const contenido = String(fila.content ?? fila['21'] ?? '');
        const titulo = String(fila.name ?? fila['1'] ?? '');
        registros.push({
          ticketId: String(id),
          name: titulo,
          content: contenido,
          // El valor EXACTO consultado va como llave del rol: el motor compara
          // exacto contra él (el ticket contiene el identificador consultado).
          ...(roles.has('llave_primaria') ? { llavePrimaria: identificadores.find((i) => i.rol === 'llave_primaria')!.valorNormalizado } : {}),
          ...(roles.has('documento_cliente') ? { documentoCliente: identificadores.find((i) => i.rol === 'documento_cliente')!.valorNormalizado } : {}),
          ...(roles.has('tipo_documento') ? { tipoDocumento: identificadores.find((i) => i.rol === 'tipo_documento')!.valorNormalizado } : {}),
        });
      }
      return registros;
    },

    async enviar(cuerpo) {
      const ticketId = Number(cuerpo.ticketId);
      if (!Number.isFinite(ticketId) || !cuerpo.nombre) {
        throw new Error('enviar exige ticketId y nombre del documento');
      }
      const bytes = typeof cuerpo.bytesBase64 === 'string' && cuerpo.bytesBase64.length > 0
        ? Buffer.from(cuerpo.bytesBase64, 'base64')
        : null;
      let documentoId: number | undefined;
      if (bytes) {
        // V1 = multipart MEDIDO. HL = imposible MEDIDO (el cliente lo explica y
        // lanza): el error sube completo — jamás un adjunto fantasma (regla 2).
        documentoId = await opts.cliente.attachDocument(ticketId, cuerpo.nombre, bytes);
      } else if (opts.modo === 'hl') {
        throw new Error(
          'sin bytes no se adjunta nada, y con solo credenciales HL el adjunto es imposible medido (sin multipart) — usa GLPI_USER_TOKEN (V1) o GraphQL',
        );
      }
      if (cuerpo.actualizacion && Object.keys(cuerpo.actualizacion).length > 0) {
        await opts.cliente.updateTicket(ticketId, cuerpo.actualizacion);
        return { ticketId, ...(documentoId !== undefined ? { documentoId } : {}), actualizado: true };
      }
      return { ticketId, ...(documentoId !== undefined ? { documentoId } : {}) };
    },
  };
}
