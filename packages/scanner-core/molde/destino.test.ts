// Suite de la MATRIZ DE DECISIÓN del plan de autonomía (§4 de
// `docs/PLAN-AUTONOMIA.md`) contra `DestinoTicketMock` — determinista, sin red.
// Los 12 casos de la matriz del plan viven en DOS capas: los 8 de DESTINO aquí;
// los 4 de CAMPO (`campo_obligatorio_no_leido`, `confianza_baja_tras_rescate`,
// `firma_requiere_revision_humana`, `documento_no_identificado`) pertenecen a
// `veredicto-campo.ts`/router y YA tienen suite propia — no se duplican.

import { describe, expect, test } from 'bun:test';
import {
  DestinoTicketMock,
  ErrorCanalDestino,
  MARGEN_DESEMPATE_DEFAULT,
  PESO_DOCUMENTO_CLIENTE,
  PESO_LLAVE_PRIMARIA,
  PESO_TIPO_DOCUMENTO,
  UMBRAL_TRIANGULACION_DEFAULT,
  calcularScore,
  decidirDestino,
  type IdentificadorDestinoInput,
  type RegistroTicket,
} from './destino';

// FORMA sintética (regla 6): números de ticket y llaves inventados, ningún dato
// de documento real.

function id(rol: IdentificadorDestinoInput['rol'], valor: string, conf: number | null = 0.9): IdentificadorDestinoInput {
  return { campoId: `campo_${rol}`, rol, valorCrudo: valor, valorNormalizado: valor, confianzaOcr: conf };
}

const REGISTROS: RegistroTicket[] = [
  { ticketId: 'T-100', llavePrimaria: 'REC2024000007', documentoCliente: '12345678', tipoDocumento: 'RECIBO' },
  { ticketId: 'T-200', llavePrimaria: 'OP2024000002', documentoCliente: '800000001', tipoDocumento: 'ENTREGA' },
];

describe('calcularScore — pesos deterministas del plan', () => {
  test('llave primaria sola basta: 0.75 ≥ umbral 0.75', () => {
    const { score, camposCoincidentes } = calcularScore([id('llave_primaria', 'REC2024000007')], REGISTROS[0]);
    expect(score).toBe(PESO_LLAVE_PRIMARIA);
    expect(camposCoincidentes).toEqual(['llave_primaria']);
  });

  test('documento + tipo sin llave primaria: 0.25 < umbral (retención garantizada)', () => {
    const { score } = calcularScore([id('documento_cliente', '12345678'), id('tipo_documento', 'RECIBO')], REGISTROS[0]);
    expect(score).toBeCloseTo(PESO_DOCUMENTO_CLIENTE + PESO_TIPO_DOCUMENTO, 5);
    expect(score).toBeLessThan(UMBRAL_TRIANGULACION_DEFAULT);
  });

  test('los tres roles: 1.0', () => {
    const { score } = calcularScore(
      [id('llave_primaria', 'REC2024000007'), id('documento_cliente', '12345678'), id('tipo_documento', 'RECIBO')],
      REGISTROS[0],
    );
    expect(score).toBe(1);
  });

  test('varios campos del MISMO rol no suman dos veces', () => {
    const { score } = calcularScore([id('llave_primaria', 'REC2024000007'), id('llave_primaria', 'REC2024000007')], REGISTROS[0]);
    expect(score).toBe(PESO_LLAVE_PRIMARIA);
  });

  test('sin coincidencia: score 0', () => {
    expect(calcularScore([id('llave_primaria', 'NOEXISTE')], REGISTROS[0]).score).toBe(0);
  });
});

describe('matriz de decisión — casos de destino', () => {
  const base = { identificadoresDeclarados: 2, identificadoresValidos: 2 };

  test('1: un candidato ≥ umbral ⇒ enviado', () => {
    const d = decidirDestino({ ...base, candidatos: [{ ticketId: 'T-100', score: 0.75, camposCoincidentes: ['llave_primaria'] }] });
    expect(d.motivo).toBe('enviado');
    expect(d.ticketId).toBe('T-100');
    expect(d.identificadoresParciales).toBe(false);
  });

  test('2: varios candidatos, margen suficiente ⇒ enviado_por_confianza', () => {
    const d = decidirDestino({
      ...base,
      candidatos: [
        { ticketId: 'T-100', score: 1, camposCoincidentes: ['llave_primaria', 'documento_cliente'] },
        { ticketId: 'T-300', score: 0.25, camposCoincidentes: ['documento_cliente', 'tipo_documento'] },
      ],
    });
    expect(d.motivo).toBe('enviado_por_confianza');
    expect(d.ticketId).toBe('T-100');
    expect(d.score2).toBe(0.25);
  });

  test('3: empate técnico (diferencia < margen) ⇒ destino_ambiguo, jamás escoger en silencio', () => {
    const d = decidirDestino({
      ...base,
      candidatos: [
        { ticketId: 'T-100', score: 0.75, camposCoincidentes: ['llave_primaria'] },
        { ticketId: 'T-200', score: 0.75, camposCoincidentes: ['llave_primaria'] },
      ],
    });
    expect(d.motivo).toBe('destino_ambiguo');
    expect(d.ticketId).toBeUndefined();
    expect(d.detalle).toContain('margen');
  });

  test('3b: varios candidatos, NINGUNO llega al umbral ⇒ destino_ambiguo (retención)', () => {
    const d = decidirDestino({
      ...base,
      candidatos: [
        { ticketId: 'T-100', score: 0.25, camposCoincidentes: ['documento_cliente'] },
        { ticketId: 'T-200', score: 0.15, camposCoincidentes: ['documento_cliente'] },
      ],
    });
    expect(d.motivo).toBe('destino_ambiguo');
    expect(d.detalle).toContain('umbral');
  });

  test('4: un candidato < umbral ⇒ destino_confianza_insuficiente', () => {
    const d = decidirDestino({ ...base, candidatos: [{ ticketId: 'T-900', score: 0.25, camposCoincidentes: ['documento_cliente'] }] });
    expect(d.motivo).toBe('destino_confianza_insuficiente');
    expect(d.score1).toBe(0.25);
  });

  test('5: cero candidatos ⇒ destino_no_encontrado', () => {
    expect(decidirDestino({ ...base, candidatos: [] }).motivo).toBe('destino_no_encontrado');
  });

  test('6: adjunto duplicado ⇒ documento_ya_presente (retener, no sobrescribir)', () => {
    const d = decidirDestino({
      ...base,
      candidatos: [
        { ticketId: 'T-100', score: 1, camposCoincidentes: ['llave_primaria'], tieneAdjuntoMismoTipo: true },
        { ticketId: 'T-300', score: 0.25, camposCoincidentes: ['tipo_documento'] },
      ],
    });
    expect(d.motivo).toBe('documento_ya_presente');
    expect(d.ticketId).toBe('T-100');
  });

  test('12: molde sin identificadores de destino ⇒ molde_sin_identificadores_destino', () => {
    const d = decidirDestino({ candidatos: [], identificadoresDeclarados: 0, identificadoresValidos: 0 });
    expect(d.motivo).toBe('molde_sin_identificadores_destino');
  });

  test('identificadores parciales: se marca y la decisión usa solo los válidos', () => {
    const d = decidirDestino({
      identificadoresDeclarados: 2,
      identificadoresValidos: 1,
      candidatos: [{ ticketId: 'T-100', score: PESO_LLAVE_PRIMARIA, camposCoincidentes: ['llave_primaria'] }],
    });
    expect(d.motivo).toBe('enviado');
    expect(d.identificadoresParciales).toBe(true);
  });

  test('umbrales del molde sobreescriben los defaults', () => {
    const d = decidirDestino({
      identificadoresDeclarados: 1,
      identificadoresValidos: 1,
      umbralTriangulacion: 0.2,
      margenDesempate: MARGEN_DESEMPATE_DEFAULT,
      candidatos: [{ ticketId: 'T-900', score: 0.25, camposCoincidentes: ['documento_cliente'] }],
    });
    expect(d.motivo).toBe('enviado');
  });
});

describe('DestinoTicketMock — búsqueda determinista y canal', () => {
  test('busca por coincidencia exacta del valor normalizado y puntúa con calcularScore', async () => {
    const mock = new DestinoTicketMock({ registros: REGISTROS });
    const candidatos = await mock.buscarCandidatos({
      tipoMolde: 'Recibo de pago',
      identificadores: [id('llave_primaria', 'REC2024000007'), id('documento_cliente', '999999999')],
      timeoutMs: 3000,
    });
    expect(candidatos).toHaveLength(1);
    expect(candidatos[0].ticketId).toBe('T-100');
    expect(candidatos[0].score).toBe(PESO_LLAVE_PRIMARIA);
  });

  test('orden desc por score', async () => {
    const mock = new DestinoTicketMock({
      registros: [REGISTROS[0], { ticketId: 'T-300', documentoCliente: '12345678' }],
    });
    const candidatos = await mock.buscarCandidatos({
      tipoMolde: 'Recibo de pago',
      identificadores: [id('llave_primaria', 'REC2024000007'), id('documento_cliente', '12345678'), id('tipo_documento', 'RECIBO')],
      timeoutMs: 3000,
    });
    expect(candidatos.map((c) => c.ticketId)).toEqual(['T-100', 'T-300']);
    expect(candidatos[0].score).toBe(1);
    expect(candidatos[1].score).toBe(PESO_DOCUMENTO_CLIENTE);
  });

  test('canal caído N veces ⇒ ErrorCanalDestino (destino_no_confirmado_bd) y luego se recupera', async () => {
    const mock = new DestinoTicketMock({ registros: REGISTROS, fallosAntesDeResponder: 2 });
    for (let i = 0; i < 2; i++) {
      await expect(
        mock.buscarCandidatos({ tipoMolde: 'x', identificadores: [id('llave_primaria', 'REC2024000007')], timeoutMs: 1000 }),
      ).rejects.toBeInstanceOf(ErrorCanalDestino);
    }
    const candidatos = await mock.buscarCandidatos({
      tipoMolde: 'x',
      identificadores: [id('llave_primaria', 'REC2024000007')],
      timeoutMs: 1000,
    });
    expect(candidatos).toHaveLength(1);
    expect(mock.consultas).toBe(3);
  });

  test('identificadores con valor normalizado vacío no participan', async () => {
    const mock = new DestinoTicketMock({ registros: REGISTROS });
    const candidatos = await mock.buscarCandidatos({
      tipoMolde: 'x',
      identificadores: [id('llave_primaria', ''), id('documento_cliente', '   ')],
      timeoutMs: 1000,
    });
    expect(candidatos).toEqual([]);
  });
});
