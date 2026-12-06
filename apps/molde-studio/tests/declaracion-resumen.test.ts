/// <reference types="bun-types" />
// Pruebas del constructor puro de declaraciones del resumen (§8): convierte
// palabras marcadas de la capa OCR en un campo `ancla_relacional`.

import { describe, expect, test } from 'bun:test';

import {
  agregarDeclaracion,
  campoDeclaradoDesdePalabras,
  faroDeDeclaracion,
  quitarDeclaracion,
} from '@/lib/molde/declaracion-resumen';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

const DIMS = { w: 1000, h: 1600 };

/** Línea OCR con palabras en x consecutivas (px). */
function lineaCon(texto: string, x0: number, y0: number, anchoPalabra = 80, h = 18): LineaOcr {
  const palabras = texto.split(' ').map((t, i) => ({
    texto: t,
    conf: 0.99,
    bbox: [x0 + i * anchoPalabra, y0, x0 + (i + 1) * anchoPalabra, y0 + h] as [number, number, number, number],
  }));
  const x1 = x0 + palabras.length * anchoPalabra;
  return { texto, bbox: [x0, y0, x1, y0 + h], palabras };
}

const LINEAS: LineaOcr[] = [
  lineaCon('Forma de pago:', 100, 900), // línea 0
  lineaCon('Transferencia bancaria', 100, 940), // línea 1
  lineaCon('05/02/2026', 100, 860), // línea 2 (valor ENCIMA de su rótulo)
];

describe('campoDeclaradoDesdePalabras — geometría y relación', () => {
  test('mismo renglón: ancla = palabras unidas, resto_linea y relación derecha/zona', () => {
    const r = campoDeclaradoDesdePalabras({
      lineas: LINEAS,
      palabras: [
        { id: '0:0', texto: 'Forma' },
        { id: '0:1', texto: 'de' },
        { id: '0:2', texto: 'pago:' },
      ],
      dims: DIMS,
      pagina: 1,
      rotulo: 'Forma de pago',
      modo: 'mismo_renglon',
    });
    expect(r).not.toBeNull();
    const { campo, rotulo } = r!;
    expect(rotulo).toBe('Forma de pago');
    expect(campo.etiqueta).toBe('Forma de pago');
    expect(campo.tipo).toBe('texto');
    expect(campo.estrategia).toBe('ancla_relacional');
    expect(campo.pagina).toBe(1);
    expect(campo.obligatorio).toBe(false);
    expect(campo.ancla?.texto).toBe('Forma de pago:');
    expect(campo.extraccion?.modo).toBe('resto_linea');
    expect(campo.relacion).toEqual({ direccion: 'derecha', que: 'zona', orden: 'mas_cercano' });
    // Unión de bboxes: x=100..340, y=900..918 → normalizado.
    expect(campo.zona.x).toBeCloseTo(0.1, 6);
    expect(campo.zona.y).toBeCloseTo(900 / 1600, 6);
    expect(campo.zona.w).toBeCloseTo(240 / 1000, 6);
    expect(campo.zona.h).toBeCloseTo(18 / 1600, 6);
    expect(campo.ancla?.rect).toEqual(campo.zona);
    // Faro del mismo renglón: empieza un pelín a la izquierda y llega al borde.
    expect(campo.zona_busqueda!.x).toBeLessThan(campo.zona.x);
    expect(campo.zona_busqueda!.x + campo.zona_busqueda!.w).toBeLessThanOrEqual(1);
  });

  test('abajo: relación abajo/linea y faro que baja respecto del ancla', () => {
    const r = campoDeclaradoDesdePalabras({
      lineas: LINEAS,
      palabras: [{ id: '0:0', texto: 'Forma' }],
      dims: DIMS,
      pagina: 1,
      rotulo: '',
      modo: 'abajo',
    })!;
    expect(r.campo.relacion).toEqual({ direccion: 'abajo', que: 'linea', orden: 'mas_cercano' });
    expect(r.campo.extraccion).toBeUndefined();
    // Sin rótulo, etiqueta = texto del ancla.
    expect(r.rotulo).toBe('Forma');
    expect(r.campo.zona_busqueda!.y).toBeLessThanOrEqual(r.campo.zona.y);
    expect(r.campo.zona_busqueda!.y + r.campo.zona_busqueda!.h).toBeGreaterThan(
      r.campo.zona.y + r.campo.zona.h,
    );
  });

  test('arriba: relación arriba/linea y faro que sube respecto del ancla', () => {
    const r = campoDeclaradoDesdePalabras({
      lineas: LINEAS,
      palabras: [{ id: '0:0', texto: 'Forma' }],
      dims: DIMS,
      pagina: 1,
      rotulo: 'Fecha de pago',
      modo: 'arriba',
    })!;
    expect(r.campo.relacion?.direccion).toBe('arriba');
    expect(r.campo.zona_busqueda!.y).toBeLessThan(r.campo.zona.y);
  });

  test('sin palabras válidas o dims inválidas → null (no inventa campo)', () => {
    const base = { lineas: LINEAS, dims: DIMS, pagina: 1, rotulo: 'x', modo: 'abajo' as const };
    expect(campoDeclaradoDesdePalabras({ ...base, palabras: [] })).toBeNull();
    expect(campoDeclaradoDesdePalabras({ ...base, dims: { w: 0, h: 0 }, palabras: [{ id: '0:0', texto: 'Forma' }] })).toBeNull();
    // Ids de una capa OCR vieja (línea fuera de rango) → null.
    expect(campoDeclaradoDesdePalabras({ ...base, palabras: [{ id: '9:9', texto: 'X' }] })).toBeNull();
  });

  test('faroDeDeclaracion respeta los límites de la página', () => {
    const faro = faroDeDeclaracion({ x: 0.02, y: 0.01, w: 0.9, h: 0.03 }, 'mismo_renglon');
    expect(faro.x).toBeGreaterThanOrEqual(0);
    expect(faro.x + faro.w).toBeLessThanOrEqual(1);
    const faroArriba = faroDeDeclaracion({ x: 0.5, y: 0.01, w: 0.1, h: 0.02 }, 'arriba');
    expect(faroArriba.y).toBe(0);
  });
});

describe('agregarDeclaracion / quitarDeclaracion — lista explícita', () => {
  test('append en orden, rótulo por id y limpieza de ocultos', () => {
    const c1 = agregarDeclaracion(undefined, 'campo_a', 'Emisor');
    expect(c1.campos).toEqual(['campo_a']);
    expect(c1.etiquetas).toEqual({ campo_a: 'Emisor' });
    const c2 = agregarDeclaracion(c1, 'campo_b', 'Receptor');
    expect(c2.campos).toEqual(['campo_a', 'campo_b']);
    expect(c2.etiquetas).toEqual({ campo_a: 'Emisor', campo_b: 'Receptor' });
    // Re-declarar el mismo id no lo duplica.
    const c3 = agregarDeclaracion(c2, 'campo_a', 'Pagador');
    expect(c3.campos).toEqual(['campo_b', 'campo_a']);
    expect(c3.etiquetas).toEqual({ campo_a: 'Pagador', campo_b: 'Receptor' });
  });

  test('quitar saca el id y su rótulo; la lista queda vacía, no ausente', () => {
    const c = agregarDeclaracion(undefined, 'campo_a', 'Emisor');
    const q = quitarDeclaracion(c, 'campo_a');
    expect(q.campos).toEqual([]);
    expect(q.etiquetas).toBeUndefined();
  });

  test('sin config previa, quitar devuelve lista vacía (no undefined)', () => {
    expect(quitarDeclaracion(null, 'campo_x').campos).toEqual([]);
  });
});
