/// <reference types="bun-types" />
// Fase B: el laboratorio no pinta de verde lo que la regla 2 prohíbe.
//
// Cobre las tres cosas que cambiaron en `verificacion-veredictos.ts` y
// `geometria-editor.ts`:
//   · las 9 banderas de `BANDERAS_NO_LECTURA` sacan al campo del verde;
//   · `firma_pendiente` dejó de caer en el último `return` (se pintaba OK);
//   · `clampZona` cierra `x + w > 1` y `x < 0`, que el arrastre permitía.
//
// Ejecutar desde apps/molde-studio:  bun test tests/veredicto-campo.test.ts
// (CI no corre los tests de las apps: typecheck + lint nada más.)

import { describe, expect, test } from 'bun:test';

import { BANDERAS_NO_LECTURA } from '@molde-suite/scanner-core/molde/veredicto-campo';
import type { ResultadoCampoUniversal } from '@/lib/molde/universal-types';
import { detalleObligatorio, veredictoDe } from '@/components/studio/verificacion-veredictos';
import { clampZona } from '@/lib/molde/geometria-editor';

function campo(p: Partial<ResultadoCampoUniversal>): ResultadoCampoUniversal {
  return {
    id: 'importe',
    etiqueta: 'Importe',
    tipo: 'texto',
    estado: 'ok',
    valor: '1.234,56',
    conf: 0.98,
    banderas: [],
    ...p,
  } as ResultadoCampoUniversal;
}

describe('veredictoDe — regla 2 en la pantalla', () => {
  test.each(BANDERAS_NO_LECTURA.map((b) => [b]))('"%s" sobre un ok sale ámbar, nunca verde', (bandera) => {
    expect(veredictoDe(campo({ banderas: [bandera as string] }))).toBe('tenue');
  });

  test('ok limpio sale verde', () => {
    expect(veredictoDe(campo({}))).toBe('ok');
  });

  test('umbral_al_borde sigue ámbar (era así antes y no es de la regla 2)', () => {
    expect(veredictoDe(campo({ banderas: ['umbral_al_borde'] }))).toBe('tenue');
  });

  test('firma_pendiente no es verde: el dueño manda ROJO (2026-11-30)', () => {
    // La Fase B escribió «tenue» porque lo que se probaba era «no verde». La regla
    // del dueño es más dura que eso: «si un campo de firma no tiene trazo se marca
    // en ROJO (indicando que falta la firma)». `ausente` es rojo, así que el agujero
    // del último `return` sigue cerrado y la palabra del dueño se respeta.
    expect(veredictoDe(campo({ estado: 'firma_pendiente', banderas: ['firma_ausente'] }))).toBe('ausente');
    expect(veredictoDe(campo({ estado: 'firma_pendiente', banderas: [] }))).toBe('ausente');
  });

  test('no_encontrado manda sobre las banderas (es ausencia, no lectura dudosa)', () => {
    expect(veredictoDe(campo({ estado: 'no_encontrado', banderas: ['ocr_vacio', 'zona_vacia'] }))).toBe('ausente');
  });

  test('campo corregido por el operador vuelve a verde (regla 5b)', () => {
    // Si esto se rompiera, cada corrección humana dejaría el documento en ámbar
    // permanente y la pestaña de Verificación perdería su utilidad.
    expect(veredictoDe(campo({ banderas: ['conf_baja', 'valor_editado_operador'], conf: 1, origen: 'operador' }))).toBe('ok');
  });

  test('la tarjeta dice POR QUÉ es revisión (regla 4)', () => {
    const d = detalleObligatorio({
      def: { tipo: 'texto', obligatorio: true } as never,
      res: campo({ banderas: ['ancla_no_encontrada', 'conf_baja'] }),
    });
    expect(d.badge).toBe('A REVISAR');
    expect(d.sub).toContain('ancla_no_encontrada');
    expect(d.sub).toContain('conf_baja');
  });

  test('la tarjeta de una firma pendiente es roja: «FALTA FIRMA»', () => {
    // Mismo criterio que arriba, en la capa estética: no hay nada que confirmar, hay
    // una firma que falta. La tarjeta roja ADEMÁS enseña la caja y el negro crudo
    // (ronda #34) para poder validar que ahí no hay trazo.
    const d = detalleObligatorio({
      def: { tipo: 'firma', obligatorio: true } as never,
      res: campo({ estado: 'firma_pendiente', tipo: 'firma', banderas: [] }),
    });
    expect(d.badge).toBe('FALTA FIRMA');
    expect(d.iconoCls).toBe('text-danger');
    expect(d.sub).toContain('Sin trazo de firma');
  });
});

describe('clampZona — la zona describe el papel', () => {
  test('borde derecho fuera: x + w ≤ 1', () => {
    const z = clampZona({ x: 0.8, y: 0.1, w: 0.5, h: 0.05 });
    expect(z.x + z.w).toBeLessThanOrEqual(1 + 1e-9);
    // `1 - 0.8` en binario es 0.19999999999999996: se comprueba la contención, no
    // la igualdad de coma flotante.
    expect(z.w).toBeCloseTo(0.2, 12);
  });

  test('origen negativo no es una zona', () => {
    const z = clampZona({ x: -0.2, y: -0.05, w: 0.3, h: 0.04 });
    expect(z.x).toBe(0);
    expect(z.y).toBe(0);
  });

  test('respeta el piso de tamaño del arrastre', () => {
    expect(clampZona({ x: 0.5, y: 0.5, w: 0.0001, h: 0.0001 }).w).toBe(0.008);
    expect(clampZona({ x: 0.5, y: 0.5, w: 0.2, h: 0.0001 }).h).toBe(0.004);
  });

  test('una zona válida no se toca (el arrastre no debe saltar)', () => {
    const z = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };
    expect(clampZona(z)).toEqual(z);
  });

  test('idempotente: clampear dos veces da lo mismo', () => {
    const una = clampZona({ x: 1.4, y: -0.9, w: 2.2, h: 0.001 });
    expect(clampZona(una)).toEqual(una);
  });
});
