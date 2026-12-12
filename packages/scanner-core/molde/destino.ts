// TRIANGULACIÓN DE DESTINO (plan de autonomía v2.1, `docs/PLAN-AUTONOMIA.md` §2.4).
//
// La BD de tickets NO completa campos del documento: SOLO confirma a dónde va.
// El motor de decisión es PURO y determinista: recibe candidatos PUNTUADOS por el
// adaptador y decide según la matriz del plan. Los motivos de destino son estados
// de la CAPA DE ENVÍO — jamás un enum paralelo a `BANDERAS_NO_LECTURA` (regla del
// criterio: nadie mantiene su propia lista de banderas); los motivos de CAMPO
// (campo vacío, confianza baja, firma, documento no identificado) siguen viviendo
// en `veredicto-campo.ts`, que sigue siendo la única verdad del veredicto.
//
// Score determinista (el plan lo fija y el adaptador lo calcula — GLPI devuelve
// registros coincidentes, no probabilidades):
//     score = 0.75 · I_llave_primaria + 0.15 · I_documento_cliente + 0.10 · I_tipo_documento
// Consecuencia declarada (no es un bug): sin llave primaria el score máximo es
// 0.25 < umbral 0.75 ⇒ retención SIEMPRE. La triangulación con identificadores
// parciales solo puede retener o (si la llave primaria está) confirmar.

export type RolIdentificador = 'llave_primaria' | 'documento_cliente' | 'tipo_documento';

export interface IdentificadorDestinoInput {
  /** Id del campo del molde que aportó el valor (`esIdentificadorDestino: true`). */
  campoId: string;
  rol: RolIdentificador;
  /** Texto leído tal cual salió del acta. */
  valorCrudo: string;
  /** Texto YA normalizado (`normalizador` del campo aplicado). */
  valorNormalizado: string;
  /** Confianza OCR 0-1 del campo (null = sin confianza reportada). */
  confianzaOcr: number | null;
  /**
   * Normalizador declarado por el campo (v3.7.0): presente, el ADAPTADOR debe
   * descartar los identificadores que `identificadorValido` rechace (p. ej.
   * `solo_digitos` con menos de `LONGITUD_MINIMA_IDENTIFICADOR` dígitos) —
   * un fragmento jamás llega a la BD; rescate o inválido, según el plan.
   */
  normalizador?: import('./normalizadores').NormalizadorIdentificador;
}

/** Registro de ticket como lo ve el adaptador (GLPI devuelve registros, no scores). */
export interface RegistroTicket {
  ticketId: string;
  llavePrimaria?: string;
  documentoCliente?: string;
  tipoDocumento?: string;
  /** El ticket ya tiene un adjunto del mismo tipo de documento (idempotencia del gestor). */
  tieneAdjuntoMismoTipo?: boolean;
}

export interface CandidatoDestino {
  ticketId: string;
  /** 0..1, determinista según los pesos de abajo. */
  score: number;
  /** Roles que coincidieron exactamente sobre el valor normalizado. */
  camposCoincidentes: RolIdentificador[];
  tieneAdjuntoMismoTipo?: boolean;
}

export const PESO_LLAVE_PRIMARIA = 0.75;
export const PESO_DOCUMENTO_CLIENTE = 0.15;
export const PESO_TIPO_DOCUMENTO = 0.1;

export const UMBRAL_TRIANGULACION_DEFAULT = 0.75;
export const MARGEN_DESEMPATE_DEFAULT = 0.05;

/** Coincidencia EXACTA sobre el valor normalizado — la misma filosofía del
 *  diccionario de empresa (`scripts/empresa/diccionario.ts`): un destino dudoso
 *  es peor que «sin destino → revisión». */
function coincide(valorNormalizado: string, delTicket: string | undefined): boolean {
  return typeof delTicket === 'string' && delTicket.length > 0 && valorNormalizado === delTicket;
}

export function calcularScore(
  identificadores: IdentificadorDestinoInput[],
  registro: RegistroTicket,
): { score: number; camposCoincidentes: RolIdentificador[] } {
  const roles: RolIdentificador[] = [];
  let score = 0;
  const pesoDe: Record<RolIdentificador, number> = {
    llave_primaria: PESO_LLAVE_PRIMARIA,
    documento_cliente: PESO_DOCUMENTO_CLIENTE,
    tipo_documento: PESO_TIPO_DOCUMENTO,
  };
  for (const id of identificadores) {
    const delTicket =
      id.rol === 'llave_primaria'
        ? registro.llavePrimaria
        : id.rol === 'documento_cliente'
          ? registro.documentoCliente
          : registro.tipoDocumento;
    if (coincide(id.valorNormalizado, delTicket)) {
      // Varios campos con el MISMO rol no suman dos veces: un rol coincide o no.
      if (!roles.includes(id.rol)) {
        roles.push(id.rol);
        score += pesoDe[id.rol];
      }
    }
  }
  return { score: Math.round(score * 1000) / 1000, camposCoincidentes: roles };
}

/** Motivos de la DECISIÓN DE DESTINO (capa de envío). Los motivos de campo viven
 *  en banderas/veredictos del motor; los de red (`destino_no_confirmado_bd`) los
 *  declara el adaptador ante timeout/fallo, no este motor. */
export type MotivoDestino =
  | 'enviado'
  | 'enviado_por_confianza'
  | 'destino_ambiguo'
  | 'destino_confianza_insuficiente'
  | 'destino_no_encontrado'
  | 'documento_ya_presente'
  | 'molde_sin_identificadores_destino';

export interface DecisionDestino {
  motivo: MotivoDestino;
  /** Ticket elegido (presente solo con `enviado`/`enviado_por_confianza`). */
  ticketId?: string;
  score1?: number;
  score2?: number;
  /** El molde declara N identificadores de destino y solo K superaron confianza. */
  identificadoresParciales: boolean;
  detalle: string;
}

export interface EntradaDecision {
  candidatos: CandidatoDestino[];
  umbralTriangulacion?: number;
  margenDesempate?: number;
  /** Cuántos campos `esIdentificadorDestino` declara el molde. */
  identificadoresDeclarados: number;
  /** Cuántos de ellos llegaron válidos (normalizados y con confianza). */
  identificadoresValidos: number;
}

/** ¿Alguno de los candidatos ya tiene el adjunto de este tipo? (fila «documento_ya_presente»
 *  de la matriz: retener, no sobrescribir — el asesor decide). */
function adjuntoDuplicado(candidatos: CandidatoDestino[]): boolean {
  return candidatos.some((c) => c.tieneAdjuntoMismoTipo === true);
}

/**
 * Matriz de decisión (plan §4). Orden EXACTO de evaluación:
 *  1. molde sin identificadores de destino declarados ⇒ retención;
 *  2. adjunto duplicado en el ticket ⇒ retención (`documento_ya_presente`);
 *  3. cero candidatos ⇒ `destino_no_encontrado`;
 *  4. uno solo: ≥ umbral ⇒ enviado; < umbral ⇒ `destino_confianza_insuficiente`;
 *  5. varios: `score1 ≥ umbral` Y `score1 − score2 ≥ margen` ⇒ `enviado_por_confianza`;
 *     si no ⇒ `destino_ambiguo` (empate técnico o exacto — dos tickets con la misma
 *     llave primaria no se desempatan solos).
 */
export function decidirDestino(entrada: EntradaDecision): DecisionDestino {
  const umbral = entrada.umbralTriangulacion ?? UMBRAL_TRIANGULACION_DEFAULT;
  const margen = entrada.margenDesempate ?? MARGEN_DESEMPATE_DEFAULT;
  const parciales = entrada.identificadoresDeclarados > entrada.identificadoresValidos;

  if (entrada.identificadoresDeclarados === 0) {
    return {
      motivo: 'molde_sin_identificadores_destino',
      identificadoresParciales: parciales,
      detalle: 'el molde no declara ningún campo con esIdentificadorDestino: no hay con qué cruzar',
    };
  }
  // Ordenar PRIMERO: la interfaz no exige candidatos ordenados (mock y adapter
  // ordenan, pero un tercer adaptador no está obligado) — la decisión nunca
  // depende del orden de llegada.
  const ordenadosEntrada = [...entrada.candidatos].sort((a, b) => b.score - a.score);
  if (ordenadosEntrada.length > 0 && adjuntoDuplicado(ordenadosEntrada)) {
    const elegido = ordenadosEntrada[0];
    return {
      motivo: 'documento_ya_presente',
      ticketId: elegido.ticketId,
      score1: elegido.score,
      identificadoresParciales: parciales,
      detalle: 'el ticket destino ya tiene un adjunto del mismo tipo: no se sobrescribe, decide el asesor',
    };
  }
  if (ordenadosEntrada.length === 0) {
    return {
      motivo: 'destino_no_encontrado',
      identificadoresParciales: parciales,
      detalle: 'la BD no devolvió ningún ticket que coincida con los identificadores normalizados',
    };
  }
  const primero = ordenadosEntrada[0];
  const segundo = ordenadosEntrada[1];
  if (ordenadosEntrada.length === 1) {
    if (primero.score >= umbral) {
      return {
        motivo: 'enviado',
        ticketId: primero.ticketId,
        score1: primero.score,
        identificadoresParciales: parciales,
        detalle: `un único candidato con score ${primero.score} ≥ umbral ${umbral}`,
      };
    }
    return {
      motivo: 'destino_confianza_insuficiente',
      score1: primero.score,
      identificadoresParciales: parciales,
      detalle: `un único candidato con score ${primero.score} < umbral ${umbral}`,
    };
  }
  const diferencia = Math.round((primero.score - segundo.score) * 1000) / 1000;
  if (primero.score >= umbral && diferencia >= margen) {
    return {
      motivo: 'enviado_por_confianza',
      ticketId: primero.ticketId,
      score1: primero.score,
      score2: segundo.score,
      identificadoresParciales: parciales,
      detalle: `el mayor (${primero.score}) supera el umbral y saca ${diferencia} ≥ margen ${margen} al segundo (${segundo.score})`,
    };
  }
  return {
    motivo: 'destino_ambiguo',
    score1: primero.score,
    score2: segundo.score,
    identificadoresParciales: parciales,
    detalle:
      primero.score >= umbral
        ? `diferencia ${diferencia} < margen ${margen}: empate técnico o exacto, no se desempata solo`
        : `ningún candidato llega al umbral ${umbral}`,
  };
}

/** Contrato del ADAPTADOR de destino (interfaz abierta: hoy GLPI, mañana otro
 *  sistema = otro adaptador; el motor no se toca). La implementación de referencia
 *  para CI es `DestinoTicketMock`; la real, `GlpiDestinoAdapter` en Tamiz. */
export interface DestinoTicket {
  buscarCandidatos(params: {
    tipoMolde: string;
    identificadores: IdentificadorDestinoInput[];
    timeoutMs: number;
  }): Promise<CandidatoDestino[]>;
}

/** Error de CANAL (timeout ×2 o red caída): la capa de envío lo traduce a
 *  `destino_no_confirmado_bd` — retención con reintento manual, jamás rechazo
 *  del documento (un fallo de red no hace inválido un papel válido). */
export class ErrorCanalDestino extends Error {
  readonly codigo = 'destino_no_confirmado_bd';
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorCanalDestino';
  }
}

interface DestinoTicketMockOpciones {
  registros?: RegistroTicket[];
  /** Fallos de canal ANTES de responder (para probar timeout ×2 → retención). */
  fallosAntesDeResponder?: number;
  /** Retraso simulado por consulta (ms). */
  latenciaMs?: number;
}

/** Adaptador determinista EN MEMORIA para CI y pruebas de la matriz: sin red,
 *  sin IO, resultados reproducibles. Puntúa con el MISMO `calcularScore` que
 *  usará el adaptador real — el mock prueba el motor, no la red. */
export class DestinoTicketMock implements DestinoTicket {
  readonly registros: RegistroTicket[];
  private fallosRestantes: number;
  private latenciaMs: number;
  /** Consultas recibidas (telemetría de test). */
  consultas = 0;

  constructor(opciones: DestinoTicketMockOpciones = {}) {
    this.registros = opciones.registros ?? [];
    this.fallosRestantes = opciones.fallosAntesDeResponder ?? 0;
    this.latenciaMs = opciones.latenciaMs ?? 0;
  }

  async buscarCandidatos(params: {
    tipoMolde: string;
    identificadores: IdentificadorDestinoInput[];
    timeoutMs: number;
  }): Promise<CandidatoDestino[]> {
    this.consultas += 1;
    if (this.fallosRestantes > 0) {
      this.fallosRestantes -= 1;
      throw new ErrorCanalDestino(`mock: canal caído (queda ${this.fallosRestantes} fallo(s) programado(s))`);
    }
    if (this.latenciaMs > 0) await new Promise((r) => setTimeout(r, this.latenciaMs));
    void params.timeoutMs; // el mock nunca tarda; el timeout lo ejerce el adaptador real
    // Mismo trim que el adapter y el proxy: los valores con espacios solos no
    // participan (un barrido por «  » sería ruido de consulta).
    const utiles = params.identificadores.filter((i) => i.valorNormalizado.trim().length > 0);
    const candidatos: CandidatoDestino[] = [];
    for (const registro of this.registros) {
      const { score, camposCoincidentes } = calcularScore(utiles, registro);
      if (score > 0) {
        candidatos.push({
          ticketId: registro.ticketId,
          score,
          camposCoincidentes,
          ...(registro.tieneAdjuntoMismoTipo !== undefined
            ? { tieneAdjuntoMismoTipo: registro.tieneAdjuntoMismoTipo }
            : {}),
        });
      }
    }
    return candidatos.sort((a, b) => b.score - a.score);
  }
}
