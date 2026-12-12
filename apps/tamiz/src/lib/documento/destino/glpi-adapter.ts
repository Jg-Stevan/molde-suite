// GlpiDestinoAdapter (plan de autonomía v2.1, fila #112): implementación HOY de
// la interfaz `DestinoTicket` del motor (`scanner-core/molde/destino.ts`).
// Mañana otro sistema de tickets = OTRO adaptador; el motor de decisión no se toca.
//
// Qué hace: manda los identificadores YA normalizados al proxy local
// (`services/gestor-glpi`, la capa con credenciales — el token jamás está en el
// navegador), recibe registros crudos y los PUNTÚA en el navegador con el MISMO
// `calcularScore` determinista del motor que usará `decidirDestino`. Con
// timeout ×1 y sin reintentos silenciosos: un fallo de canal es
// `ErrorCanalDestino` (`destino_no_confirmado_bd`) — retención con reintento
// manual, jamás un rechazo del documento ni un destino inventado (decisión del
// dueño para esta fase: sin cola offline).

import {
  ErrorCanalDestino,
  calcularScore,
  type CandidatoDestino,
  type DestinoTicket,
  type IdentificadorDestinoInput,
} from '@molde-suite/scanner-core/molde/destino';
import { identificadorValido } from '@molde-suite/scanner-core/molde/normalizadores';
import { urlProxyDestino } from './config';

/** Registro crudo que devuelve el proxy (`services/gestor-glpi/handlers.ts`). */
interface RegistroProxy {
  ticketId: string;
  name?: string;
  content?: string;
  llavePrimaria?: string;
  documentoCliente?: string;
  tipoDocumento?: string;
  tieneAdjuntoMismoTipo?: boolean;
}

export interface OpcionesGlpiDestinoAdapter {
  /** URL del proxy; default `urlProxyDestino()` (env o localhost:3290). */
  baseUrl?: string;
  /** fetch inyectable para los tests (bun test corre sin red). */
  fetchImpl?: typeof fetch;
}

export class GlpiDestinoAdapter implements DestinoTicket {
  private readonly baseUrl: string;
  private readonly pedir: typeof fetch;

  constructor(opciones: OpcionesGlpiDestinoAdapter = {}) {
    this.baseUrl = (opciones.baseUrl ?? urlProxyDestino()).replace(/\/+$/, '');
    this.pedir = opciones.fetchImpl ?? fetch;
  }

  async buscarCandidatos(params: {
    tipoMolde: string;
    identificadores: IdentificadorDestinoInput[];
    timeoutMs: number;
  }): Promise<CandidatoDestino[]> {
    // Trim + GUARDA de fragmento: un identificador que su normalizador rechaza
    // (`solo_digitos` con menos de `LONGITUD_MINIMA_IDENTIFICADOR` dígitos) NO
    // llega a la BD — rescate o inválido según el plan, jamás una consulta con
    // un fragmento que pegue el documento al ticket equivocado.
    const utiles = params.identificadores
      .map((i) => ({ ...i, valorNormalizado: i.valorNormalizado.trim() }))
      .filter((i) => {
        if (i.valorNormalizado.length === 0) return false;
        if (!i.normalizador) return true;
        return identificadorValido(i.valorNormalizado, i.normalizador).valido;
      });
    if (utiles.length === 0) return [];
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), Math.max(1, params.timeoutMs));
    let cuerpo: unknown;
    try {
      const res = await this.pedir(`${this.baseUrl}/buscar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipoMolde: params.tipoMolde,
          identificadores: utiles.map((i) => ({ rol: i.rol, valorNormalizado: i.valorNormalizado })),
        }),
        signal: control.signal,
      });
      if (!res.ok) {
        const detalle = await res.text().catch(() => '');
        throw new ErrorCanalDestino(`proxy ${res.status}: ${detalle.slice(0, 160)}`);
      }
      cuerpo = await res.json();
    } catch (e) {
      clearTimeout(reloj);
      if (e instanceof ErrorCanalDestino) throw e;
      const motivo = e instanceof Error && e.name === 'AbortError' ? `timeout ${params.timeoutMs} ms` : (e as Error).message;
      throw new ErrorCanalDestino(`canal de destino caído (${motivo})`);
    }
    clearTimeout(reloj);
    const registros = Array.isArray((cuerpo as { registros?: unknown })?.registros)
      ? ((cuerpo as { registros: RegistroProxy[] }).registros)
      : Array.isArray(cuerpo)
        ? (cuerpo as RegistroProxy[])
        : [];
    const candidatos: CandidatoDestino[] = [];
    for (const registro of registros) {
      const { score, camposCoincidentes } = calcularScore(utiles, registro);
      if (score > 0) {
        candidatos.push({
          ticketId: registro.ticketId,
          score,
          camposCoincidentes,
          tieneAdjuntoMismoTipo: registro.tieneAdjuntoMismoTipo === true ? true : undefined,
        });
      }
    }
    return candidatos.sort((a, b) => b.score - a.score);
  }
}
