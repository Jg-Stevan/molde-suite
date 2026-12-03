/// <reference types="bun-types" />
// Ronda #37 (F2): el anillo local de evidencia.
//
// El IndexedDB no se puede ejercitar en `bun test` (no hay navegador ni stub, y el
// dueño no autoriza dependencias nuevas), así que se prueba lo que decide el
// almacén: QUÉ corridas entran, con qué cabecera se listan y que el diagnóstico que
// ve el panel DEV es el MISMO texto que sale del botón de la pantalla (comparten
// `textoDiagnosticoChat`, y esa es la razón de que la evidencia sirva para el chat).
//
// Ejecutar desde apps/tamiz: bun test tests/evidencia-local.test.ts

import { describe, expect, test } from 'bun:test';

import type { Acta, ResumenMoldeActa } from '@molde-suite/scanner-core/dominio/types';
import {
  TOPE_EVIDENCIA,
  cabeceraEvidencia,
  mereceEvidencia,
} from '@/lib/documento/diagnostico/almacen-evidencia';
import { textoDiagnosticoChat } from '@/lib/documento/molde/diagnostico-chat';

const acta = (p: Partial<Acta>): Acta =>
  ({ titulo: 'REC-1', status: 'EN_REVISION_HUMANA', fuente: 'CAMARA', score: 6.7, ...p }) as Acta;

const EVALUACION = {
  moldeNombre: 'RECIBO DE PAGO — C (MIXTO)',
  total: 12,
  ok: 8,
  score: 67,
  requiereRevision: true,
  obligatoriosFaltantes: ['firma_emisor'],
  banderas: [],
  tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
  geometria: { origenQuad: 'identidad', arnes: { anclas: 9, confProyeccion: 1, rescatados: 0 } },
  campos: [
    {
      id: 'firma_emisor',
      etiqueta: 'Firma emisor',
      tipo: 'firma',
      estado: 'requiere_revision',
      valor: null,
      conf: 0.59,
      obligatorio: true,
      fuente: 'ancla',
      rect: { x: 0.13, y: 0.79, w: 0.34, h: 0.06 },
      ratio: 0.022,
      umbral: 0.02,
      banderas: ['umbral_al_borde'],
    },
  ],
} as unknown as ResumenMoldeActa;

describe('qué entra al anillo de evidencia', () => {
  test('el tope es 5 por orden del dueño, no por convención del código', () => {
    expect(TOPE_EVIDENCIA).toBe(5);
  });

  test('una corrida real con foto procesada entra', () => {
    expect(mereceEvidencia(acta({ fotoProcesada: 'data:image/jpeg;base64,AA' }))).toBe(true);
  });

  test('sin foto pero con molde evaluado también entra (el resumen es la evidencia)', () => {
    expect(mereceEvidencia(acta({ evaluacionMolde: EVALUACION }))).toBe(true);
  });

  test('un acta sin foto y sin molde no ocupa el anillo', () => {
    expect(mereceEvidencia(acta({}))).toBe(false);
  });

  // Doctrina de `jornada.ts`: la simulación jamás contamina lo persistido. Aquí se
  // verifica porque el visor DEV no distingue después el origen de una corrida.
  test('la SIMULACIÓN nunca deja evidencia', () => {
    expect(
      mereceEvidencia(
        acta({ fuente: 'SIMULACION', fotoProcesada: 'data:image/jpeg;base64,AA', evaluacionMolde: EVALUACION }),
      ),
    ).toBe(false);
  });
});

describe('la cabecera que se lista en el panel DEV', () => {
  test('dice molde, campos ok y el origen del quad que el motor usó', () => {
    const c = cabeceraEvidencia(acta({ evaluacionMolde: EVALUACION }));
    expect(c.moldeNombre).toBe('RECIBO DE PAGO — C (MIXTO)');
    expect([c.ok, c.total]).toEqual([8, 12]);
    expect(c.origenQuad).toBe('identidad');
    expect(c.status).toBe('EN_REVISION_HUMANA');
  });

  test('sin molde no inventa ni nombre ni cifras', () => {
    const c = cabeceraEvidencia(acta({ fotoProcesada: 'data:image/jpeg;base64,AA' }));
    expect(c.moldeNombre).toBeNull();
    expect([c.ok, c.total]).toEqual([0, 0]);
    expect(c.origenQuad).toBeNull();
  });
});

describe('la evidencia restaurada habla igual que la pantalla', () => {
  // El criterio F2 no es «hay una foto en IDB», es: recargar y poder describir ESA
  // corrida. Si el texto del visor fuera otro, la evidencia no serviría para el chat.
  test('el diagnóstico se arma del resumen guardado, con su CUADRO y su firma', () => {
    const c = cabeceraEvidencia(acta({ evaluacionMolde: EVALUACION }));
    const t = textoDiagnosticoChat(
      {
        moldeNombre: c.moldeNombre ?? '',
        ok: c.ok,
        total: c.total,
        origenQuad: c.origenQuad,
      },
      EVALUACION.campos ?? [],
    );
    expect(t).toContain('CUADRO: identidad');
    expect(t).toContain('- firma_emisor (Firma emisor) · requiere_revision');
    expect(t).toContain('fuente: ancla');
    expect(t).toContain('tinta: 0.022 / umbral 0.020');
  });
});
