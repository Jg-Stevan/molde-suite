/**
 * §4 (REGLA DE ORO — plan cierre 2 agentes, 2026-11-26) — LOS 4 TESTS
 * OBLIGATORIOS del plan + excepciones + kill-switch. La función bajo prueba
 * es PURA (politica/auto-guardado.ts): la misma que cablea el store en
 * analisisCompletado y en la edición del operador (§5).
 *
 * F3 (3 estados): la decisión ya no se deriva de un `status` de 6 valores.
 * El productor (`construirActa`) escribe `legible` y `requiereRevision` en el
 * acta; `datosDeActa` los transporta y `decidirAutoGuardado` decide sobre
 * ellos. El estado que la UI muestra sigue siendo `EstadoDocumento`.
 */
import { describe, expect, test } from 'bun:test';

import type { Documento, ResumenMoldeDocumento, ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import {
  datosDeActa,
  decidirAutoGuardado,
  esLegible,
  obligatorioValido,
  procedeArchivadoAutomatico,
  type EntradaAutoGuardado,
} from '../src/lib/documento/politica/auto-guardado';

function campo(parciales: Partial<ResumenMoldeCampo> & { id: string; etiqueta: string }): ResumenMoldeCampo {
  return {
    id: parciales.id,
    etiqueta: parciales.etiqueta,
    tipo: 'texto',
    estado: 'ok',
    valor: 'X',
    conf: 0.9,
    rect: null,
    ancla_rect: null,
    fuente: 'ancla',
    banderas: [],
    ...parciales,
  };
}

function resumen(campos: ResumenMoldeCampo[], extra: Partial<ResumenMoldeDocumento> = {}): ResumenMoldeDocumento {
  const ok = campos.filter((c) => c.estado === 'ok').length;
  const faltantes = campos
    .filter((c) => c.obligatorio && c.estado !== 'ok')
    .map((c) => c.etiqueta);
  return {
    moldeNombre: 'RECIBO DE LUZ',
    total: campos.length,
    ok,
    score: campos.length ? Math.round((ok / campos.length) * 1000) / 10 : 0,
    requiereRevision: campos.some((c) => c.estado === 'requiere_revision'),
    obligatoriosFaltantes: faltantes,
    banderas: [],
    tiempos: { render_ms: 0, ocr_ms: 0, motor_ms: 0 },
    campos,
    enrutado: true,
    ...extra,
  };
}

/** Entrada ya resuelta: legible por defecto, sin revisión salvo que se pida. */
function entrada(
  parciales: Partial<EntradaAutoGuardado> = {},
): EntradaAutoGuardado {
  return {
    legible: true,
    requiereRevision: false,
    ...parciales,
  };
}

describe('§4 REGLA DE ORO — tests obligatorios del plan', () => {
  // (1) documento legible con obligatorios completos → guarda solo
  test('(1) legible con obligatorios completos → SE GUARDA SOLO', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
      campo({ id: 'valor', etiqueta: 'VALOR A PAGAR', obligatorio: true, estado: 'ok', valor: '45000' }),
      campo({ id: 'consumo', etiqueta: 'CONSUMO (kWh)', obligatorio: false, estado: 'ok', valor: '310' }),
    ]);
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(true);
    expect(d.motivo).toBe(null);
  });

  test('(1b) HUECO CERRADO B4: opcional dudoso no bloquea (solo los OBLIGATORIOS deciden)', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
      campo({ id: 'valor', etiqueta: 'VALOR A PAGAR', obligatorio: true, estado: 'ok', valor: '45000' }),
      // opcional ilegible — el documento sigue siendo legible §4.
      campo({ id: 'consumo', etiqueta: 'CONSUMO (kWh)', obligatorio: false, estado: 'requiere_revision', valor: null, conf: null }),
    ]);
    // El productor NO marca requiereRevision si solo falla un opcional.
    const d = decidirAutoGuardado(entrada({ requiereRevision: false, evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(true);
  });

  test('(1c) semáforo de tinta: manuscrito obligatorio CON trazo medido → presente y válido', () => {
    const conTinta = campo({ id: 'firma', etiqueta: 'FIRMA DEL CLIENTE', tipo: 'firma', obligatorio: true, estado: 'requiere_revision', valor: null, tinta: true, conf: null });
    expect(obligatorioValido(conTinta)).toBe(true);
    const sinTinta = campo({ id: 'firma', etiqueta: 'FIRMA DEL CLIENTE', tipo: 'firma', obligatorio: true, estado: 'no_encontrado', valor: null, tinta: false, conf: null });
    expect(obligatorioValido(sinTinta)).toBe(false);
  });

  test('(1d) resumen ADITIVO (no enrutado) no es el veredicto: no bloquea', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'no_encontrado', valor: null, conf: null }),
    ]);
    r.enrutado = false;
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(true);
  });

  // (2) legible pero con UN obligatorio faltante → NO guarda solo
  test('(2) UN obligatorio faltante (aunque el resumen no lo liste) → NO guarda solo', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
      campo({ id: 'valor', etiqueta: 'VALOR A PAGAR', obligatorio: true, estado: 'no_encontrado', valor: null, conf: null }),
    ]);
    r.obligatoriosFaltantes = []; // caso contrived: el resumen no lo demitó
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('OBLIGATORIO_FALTANTE');
  });

  test('(2b) obligatoriosFaltantes no vacío → NO guarda solo (defensa)', () => {
    const r = resumen([
      campo({ id: 'valor', etiqueta: 'VALOR A PAGAR', obligatorio: true, estado: 'no_encontrado', valor: null, conf: null }),
    ]);
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('OBLIGATORIO_FALTANTE');
  });

  test('(2c) obligatorio manuscrito SIN tinta (hoja en blanco) → NO guarda solo', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
      campo({ id: 'firma', etiqueta: 'FIRMA DEL CLIENTE', tipo: 'firma', obligatorio: true, estado: 'no_encontrado', valor: null, tinta: false, conf: null }),
    ]);
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('OBLIGATORIO_FALTANTE');
  });

  test('(2d) `relacion_ambigua` en un obligatorio → NO guarda solo (excepción §4)', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
      campo({ id: 'firma2', etiqueta: 'FIRMA 2', tipo: 'firma', obligatorio: true, estado: 'requiere_revision', valor: null, tinta: true, banderas: ['relacion_ambigua'] }),
    ]);
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('RELACION_AMBIGUA');
  });

  test('(2e) acta SIN TINTA (procesadaVacia) → NO guarda solo', () => {
    const d = decidirAutoGuardado(
      entrada({ procesadaVacia: true, evaluacionMolde: null }),
      true,
    );
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('SIN_TINTA');
  });

  test('(2f) sin lectura utilizable (legible=false) → NO guarda solo, gane quien gane', () => {
    const d = decidirAutoGuardado(entrada({ legible: false, evaluacionMolde: null }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('NO_LEGIBLE');
  });

  test('(2g) sin molde y con revisión pedida → conservador: NO auto-envía', () => {
    const d = decidirAutoGuardado(entrada({ requiereRevision: true, evaluacionMolde: null }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('SIN_EVIDENCIA_DE_CAMPOS');
  });

  test('(3) requiereRevision aunque todos los obligatorios estén ok → NO guarda solo', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
    ]);
    const d = decidirAutoGuardado(entrada({ requiereRevision: true, evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('REQUIERE_REVISION');
  });

  test('(3b) la falta de lectura manda sobre cualquier otra excusa', () => {
    const d = decidirAutoGuardado(entrada({ legible: false, requiereRevision: true, procesadaVacia: true }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('NO_LEGIBLE');
  });

  // (4) multipágina: lote 2/2 válido → un solo auto-guardado del acta
  test('(4) lote multipágina 2/2 válido (campos de ambas páginas ok) → auto-envía UNA vez', () => {
    const r = resumen([
      // página 1
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567', pagina: 1 }),
      campo({ id: 'periodo', etiqueta: 'PERIODO FACTURADO', obligatorio: true, estado: 'ok', valor: '2026-11', pagina: 1 }),
      // página 2
      campo({ id: 'valor', etiqueta: 'VALOR A PAGAR', obligatorio: true, estado: 'ok', valor: '45000', pagina: 2 }),
    ]);
    const e = entrada({ evaluacionMolde: r });
    expect(decidirAutoGuardado(e, true).autoEnviar).toBe(true);
    expect(esLegible(e)).toBe(true);
    // El «UNA sola vez» lo garantiza el store (una sola llamada
    // registrarEnvio por lote — analisisCompletado multipágina).
  });

  test('(4b) lote 2/2 con UN obligatorio de la pág. 2 faltante → NO auto-guarda', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567', pagina: 1 }),
      campo({ id: 'valor', etiqueta: 'VALOR A PAGAR', obligatorio: true, estado: 'no_encontrado', valor: null, conf: null, pagina: 2 }),
    ]);
    const e = entrada({ requiereRevision: true, evaluacionMolde: r });
    expect(decidirAutoGuardado(e, true).autoEnviar).toBe(false);
    expect(esLegible(e)).toBe(false);
  });

  // Kill-switch del operador (§3.4 — flag autoGuardado en tamiz.flags.v1)
  test('flag autoGuardado=false → NUNCA auto-guarda (kill-switch honesto)', () => {
    const r = resumen([
      campo({ id: 'suscriptor', etiqueta: 'NÚMERO DE SUSCRIPTOR', obligatorio: true, estado: 'ok', valor: '1234567' }),
    ]);
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), false);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('FLAG_APAGADA');
  });

  test('esLegible: legible sin resumen (ruta sin molde) → legible', () => {
    expect(esLegible(entrada({ evaluacionMolde: null }))).toBe(true);
  });
});

// El productor escribe `legible`/`requiereRevision`; el store NO los re-deriva.
describe('datosDeActa — el acta transporta la decisión, el store la consume', () => {
  function acta(parciales: Partial<Documento>): Documento {
    return { status: 'DATOS_FALTANTES', ocrTexto: '', ...parciales } as Documento;
  }

  test('usa las banderas del productor cuando vienen', () => {
    const e = datosDeActa(acta({ status: 'ENVIADA', legible: true, requiereRevision: false }));
    expect(e.legible).toBe(true);
    expect(e.requiereRevision).toBe(false);
  });

  test('sin banderas (acta de host viejo) deriva de status y OCR', () => {
    const e = datosDeActa(acta({ status: 'ENVIADA', ocrTexto: 'texto legible con 8+' }));
    expect(e.legible).toBe(true);
    expect(e.requiereRevision).toBe(false);
    const r = datosDeActa(acta({ status: 'DOCUMENTO_NO_RECONOCIDO', ocrTexto: 'ab' }));
    expect(r.legible).toBe(false);
    expect(r.requiereRevision).toBe(true);
  });
});

// v3.4.0 (plan §O fase 3): una firma obligatoria EN BLANCO deja el documento
// archivable con advertencia (DATOS_FALTANTES), pero NUNCA habilita el
// auto-envío: el papel se entrega aún por firmar.
describe('firma_pendiente — archivable con advertencia, jamás auto-envío', () => {
  test('solo firmas pendientes → NO auto-envía y el archivado SÍ procede', () => {
    const r = resumen([
      campo({ id: 'importe', etiqueta: 'IMPORTE', obligatorio: true, estado: 'ok', valor: '1.250,00' }),
      campo({
        id: 'firma_comprador',
        etiqueta: 'FIRMA COMPRADOR',
        tipo: 'firma',
        obligatorio: true,
        estado: 'firma_pendiente',
        valor: null,
        conf: null,
        tinta: false,
      }),
    ]);
    const d = decidirAutoGuardado(entrada({ requiereRevision: true, evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('OBLIGATORIO_FALTANTE');
    // La evidencia no se pierde: DATOS_FALTANTES se archiva, solo no se envía.
    expect(procedeArchivadoAutomatico('DATOS_FALTANTES')).toBe(true);
  });

  test('con la firma YA rubricada (tinta) el mismo documento sí se guarda solo', () => {
    const r = resumen([
      campo({ id: 'importe', etiqueta: 'IMPORTE', obligatorio: true, estado: 'ok', valor: '1.250,00' }),
      campo({
        id: 'firma_comprador',
        etiqueta: 'FIRMA COMPRADOR',
        tipo: 'firma',
        obligatorio: true,
        estado: 'requiere_revision',
        valor: null,
        conf: null,
        tinta: true,
      }),
    ]);
    // Una firma CON tinta no es faltante para el motor aunque no quede 'ok'.
    r.obligatoriosFaltantes = [];
    const d = decidirAutoGuardado(entrada({ requiereRevision: false, evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(true);
  });
});

// T3 (matiz V5, plan PLAN-AGENTE-V6-PRIVACIDAD-Y-PRUEBA-REC-A-2026-11-26):
// alineación multipágina ↔ una página del ARCHIVADO automático tras un lote
// sin auto-guardado. El mismo predicado puro gobierna ambos flujos del store.
describe('T3 — archivado automático de todo lo que no salió', () => {
  test('(T3-a) un documento enviado no se archiva como evidencia', () => {
    expect(procedeArchivadoAutomatico('ENVIADA')).toBe(false);
  });

  test('(T3-b) DATOS_FALTANTES y NO_RECONOCIDO → SÍ archiva la evidencia (doctrina 2026-11-26)', () => {
    expect(procedeArchivadoAutomatico('DOCUMENTO_NO_RECONOCIDO')).toBe(true);
    expect(procedeArchivadoAutomatico('DATOS_FALTANTES')).toBe(true);
  });

  test('(T3-c) paridad: el predicado no distingue flujos (una sola regla para los dos)', () => {
    // La regla depende EXCLUSIVAMENTE del status — ni de la cantidad de
    // páginas ni de la ruta del store: paridad estructural por construcción.
    const casos: Array<Parameters<typeof procedeArchivadoAutomatico>[0]> = [
      'DATOS_FALTANTES',
      'ENVIADA',
      'DOCUMENTO_NO_RECONOCIDO',
    ];
    for (const s of casos) {
      expect(procedeArchivadoAutomatico(s)).toBe(s !== 'ENVIADA');
    }
  });
});

describe('v2.7.0 — estándares declarados por el molde (meta.politica)', () => {
  const okDos = () => [
    campo({ id: 'a', etiqueta: 'A', obligatorio: true, estado: 'ok', valor: '1' }),
    campo({ id: 'b', etiqueta: 'B', obligatorio: true, estado: 'ok', valor: '2' }),
  ];

  test('autoGuardado:false del molde → no guarda aunque todo esté ok', () => {
    const r = resumen(okDos(), { politica: { autoGuardado: false } });
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('AUTO_GUARDADO_DESHABILITADO');
  });

  test('score < scoreMinimo del molde → SCORE_BAJO', () => {
    const r = resumen(okDos(), { score: 90, politica: { scoreMinimo: 95 } });
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('SCORE_BAJO');
  });

  test('score == scoreMinimo → guarda (el mínimo se cumple)', () => {
    const r = resumen(okDos(), { score: 85, politica: { scoreMinimo: 85 } });
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), true);
    expect(d.autoEnviar).toBe(true);
    expect(d.motivo).toBeNull();
  });

  test('el kill-switch global manda por encima de la política del molde', () => {
    const r = resumen(okDos(), { politica: { autoGuardado: true } });
    const d = decidirAutoGuardado(entrada({ evaluacionMolde: r }), false);
    expect(d.autoEnviar).toBe(false);
    expect(d.motivo).toBe('FLAG_APAGADA');
  });
});
