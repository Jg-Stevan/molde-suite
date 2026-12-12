// GlpiDestinoAdapter (fila #112): puntuación en el navegador con el motor puro,
// timeout honesto y canal caído ⇒ ErrorCanalDestino. fetch INYECTADO — cero red
// en CI; la prueba REAL contra GLPI es skippable sin GLPI_URL (precondición del
// dueño, fila #103 precedent: sin corpus, "no medido").

import { describe, expect, test } from 'bun:test';
import {
  ErrorCanalDestino,
  decidirDestino,
  type IdentificadorDestinoInput,
} from '@molde-suite/scanner-core/molde/destino';
import { GlpiDestinoAdapter } from '../src/lib/documento/destino/glpi-adapter';

function id(rol: IdentificadorDestinoInput['rol'], valor: string): IdentificadorDestinoInput {
  return { campoId: `campo_${rol}`, rol, valorCrudo: valor, valorNormalizado: valor, confianzaOcr: 0.9 };
}

function fetchJson(cuerpo: unknown, ok = true, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(cuerpo), { status: ok ? status : 500 })) as typeof fetch;
}

describe('GlpiDestinoAdapter', () => {
  test('puntúa los registros del proxy con calcularScore y ordena desc', async () => {
    const adapter = new GlpiDestinoAdapter({
      baseUrl: 'http://proxy.local:3290',
      fetchImpl: fetchJson([
        { ticketId: 'T-1', llavePrimaria: 'REC2024000007', documentoCliente: '12345678' },
        { ticketId: 'T-2', documentoCliente: '12345678' },
      ]),
    });
    const candidatos = await adapter.buscarCandidatos({
      tipoMolde: 'Recibo de pago',
      identificadores: [id('llave_primaria', 'REC2024000007'), id('documento_cliente', '12345678')],
      timeoutMs: 3000,
    });
    expect(candidatos.map((c) => c.ticketId)).toEqual(['T-1', 'T-2']);
    expect(candidatos[0].score).toBe(0.9);
  });

  test('sin identificadores útiles no llama al proxy', async () => {
    let llamadas = 0;
    const adapter = new GlpiDestinoAdapter({
      fetchImpl: (async () => {
        llamadas += 1;
        return new Response('[]');
      }) as typeof fetch,
    });
    const candidatos = await adapter.buscarCandidatos({
      tipoMolde: 'x',
      identificadores: [id('llave_primaria', '  ')],
      timeoutMs: 1000,
    });
    expect(candidatos).toEqual([]);
    expect(llamadas).toBe(0);
  });

  test('proxy caído (500) ⇒ ErrorCanalDestino con el detalle', async () => {
    const adapter = new GlpiDestinoAdapter({
      fetchImpl: fetchJson({ error: 'GLPI 502 ERROR_LOGIN' }, false, 502),
    });
    await expect(
      adapter.buscarCandidatos({ tipoMolde: 'x', identificadores: [id('llave_primaria', 'REC2024000007')], timeoutMs: 1000 }),
    ).rejects.toBeInstanceOf(ErrorCanalDestino);
  });

  test('red caída ⇒ ErrorCanalDestino (retención, jamás rechazo)', async () => {
    const adapter = new GlpiDestinoAdapter({
      fetchImpl: (async () => {
        throw new Error('ECONNREFUSED');
      }) as typeof fetch,
    });
    try {
      await adapter.buscarCandidatos({ tipoMolde: 'x', identificadores: [id('llave_primaria', 'R')], timeoutMs: 1000 });
      throw new Error('debía lanzar');
    } catch (e) {
      expect(e).toBeInstanceOf(ErrorCanalDestino);
      expect((e as ErrorCanalDestino).codigo).toBe('destino_no_confirmado_bd');
    }
  });

  test('timeout con AbortController ⇒ ErrorCanalDestino de timeout', async () => {
    const adapter = new GlpiDestinoAdapter({
      fetchImpl: ((_url: any, init: any) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new DOMException('abort', 'AbortError')));
        })) as unknown as typeof fetch,
    });
    await expect(
      adapter.buscarCandidatos({ tipoMolde: 'x', identificadores: [id('llave_primaria', 'R')], timeoutMs: 20 }),
    ).rejects.toThrow('timeout');
  });

  test('el canal caído alimenta la RETENCIÓN de la matriz (destino_no_confirmado_bd ≠ rechazo)', async () => {
    // El motivo de canal vive en la capa de envío: decidirDestino jamás lo ve —
    // aquí solo se fija que el código del error es el motivo del plan.
    const adapter = new GlpiDestinoAdapter({ fetchImpl: fetchJson([], false, 503) });
    const d = await adapter
      .buscarCandidatos({ tipoMolde: 'x', identificadores: [id('llave_primaria', 'R')], timeoutMs: 1000 })
      .catch((e: ErrorCanalDestino) => e);
    expect((d as ErrorCanalDestino).codigo).toBe('destino_no_confirmado_bd');
    expect(decidirDestino({ candidatos: [], identificadoresDeclarados: 1, identificadoresValidos: 1 }).motivo).toBe(
      'destino_no_encontrado',
    );
  });
});

// ── Prueba REAL contra el proxy/GLPI — SOLO con credenciales en el entorno ──
const GLPI_URL = process.env.GLPI_URL ?? '';
const tieneCredenciales = Boolean(GLPI_URL && (process.env.GLPI_ACCESS_TOKEN ?? process.env.GLPI_USER_TOKEN));

describe.skipIf(!tieneCredenciales)('integración REAL contra el proxy local (GLPI_URL presente)', () => {
  test('el proxy responde /buscar con registros (o vacío honesto)', async () => {
    const adapter = new GlpiDestinoAdapter({ baseUrl: process.env.NEXT_PUBLIC_PROXY_DESTINO ?? 'http://127.0.0.1:3290' });
    const candidatos = await adapter.buscarCandidatos({
      tipoMolde: 'Recibo de pago',
      identificadores: [id('llave_primaria', 'REC2024000007')],
      timeoutMs: 5000,
    });
    // Sin tickets semilla el resultado honesto es vacío: destino_no_encontrado.
    expect(Array.isArray(candidatos)).toBe(true);
  });
});
