// Unitarios del evaluador estructural: los casos inline no necesitan modelo ni DOM.
// Los golden con detecciones grabadas salieron del repo con los moldes E-14
// (2026-12-05); quedan los contratos que se sostienen sin fixture.

import { describe, expect, test } from 'bun:test';
import { evaluarEstructura } from '../src/evaluar';
import { normalizarClase } from '../src/clases';
import { nmsClaseAgnostico } from '../src/nms';
import type { ReglaLayout } from '@molde-suite/scanner-core/molde/universal-types';

const W = 676;
const H = 2048;

describe('retrocompatibilidad y unitarios del evaluador', () => {
  test('regla con margen: caja desplazada dentro de la tolerancia cuenta (2% clave del dossier)', () => {
    const regla: ReglaLayout = {
      id: 'zona_ajustada',
      etiqueta: 'Zona con caja al filo',
      zona: { x: 0.1, y: 0.1, w: 0.5, h: 0.2 },
      clases: ['text'],
      obligatorio: true,
    };
    // Caja que se sale 1.5% de la zona por arriba — entra por el margen 2%.
    const caja = { clase: 'text', score: 0.9, x1: 0.11 * W, y1: 0.086 * H, x2: 0.55 * W, y2: 0.28 * H };
    const res = evaluarEstructura([caja], [regla], W, H);
    expect(res.reglas[0].estado).toBe('ok');
  });

  test('baja confianza: candidato en zona con score 0.16 (minScore 0.2) → baja_confianza', () => {
    const regla: ReglaLayout = {
      id: 'franja',
      etiqueta: 'Franja débil',
      zona: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
      clases: ['text'],
      obligatorio: true,
    };
    const caja = { clase: 'text', score: 0.16, x1: 0.2 * W, y1: 0.45 * H, x2: 0.7 * W, y2: 0.5 * H };
    const res = evaluarEstructura([caja], [regla], W, H);
    expect(res.reglas[0].estado).toBe('baja_confianza');
    expect(res.obligatorias_faltantes).toContain('franja');
    expect(res.ok).toBe(false);
  });

  test('sobrante (estricto): 2 bloques distintos donde maximo 1 → sobrante', () => {
    const regla: ReglaLayout = {
      id: 'unica',
      etiqueta: 'Bloque único',
      zona: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
      clases: ['text'],
      maximo: 1,
      obligatorio: true,
      // El prototipo validado IGNORA sobrantes por defecto (zonas con ruido);
      // `estricto` lo vuelve señal de rechazo para reglas que lo declaran.
      estricto: true,
    };
    const a = { clase: 'text', score: 0.9, x1: 0.15 * W, y1: 0.42 * H, x2: 0.6 * W, y2: 0.5 * H };
    const b = { clase: 'text', score: 0.7, x1: 0.3 * W, y1: 0.55 * H, x2: 0.8 * W, y2: 0.58 * H };
    const res = evaluarEstructura([a, b], [regla], W, H);
    expect(res.reglas[0].estado).toBe('sobrante');
    expect(res.ok).toBe(false);
    // No está en faltantes (es sobrante), pero el gate no da ok.
    expect(res.obligatorias_faltantes).toEqual([]);
  });

  test('NMS interno: duplicado con IoU alto se suprime aunque cambie de clase', () => {
    const regla: ReglaLayout = {
      id: 'dup',
      etiqueta: 'Un bloque',
      zona: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
      clases: ['text', 'table'],
      maximo: 1,
      obligatorio: true,
    };
    const a = { clase: 'text', score: 0.9, x1: 0.15 * W, y1: 0.42 * H, x2: 0.6 * W, y2: 0.5 * H };
    const b = { clase: 'table', score: 0.85, x1: 0.15 * W, y1: 0.421 * H, x2: 0.6 * W, y2: 0.5 * H };
    const res = evaluarEstructura([a, b], [regla], W, H);
    expect(res.reglas[0].cajas.length).toBe(1);
    expect(res.reglas[0].estado).toBe('ok');
  });

  test('dividir: 1 corte relativo → 2 partes, conteo 2, etiquetas mapeadas', () => {
    const regla: ReglaLayout = {
      id: 'dos',
      etiqueta: 'Contenedor partido',
      zona: { x: 0.1, y: 0.3, w: 0.8, h: 0.4 },
      clases: ['image', 'table'],
      minimo: 2,
      maximo: 2,
      obligatorio: true,
      dividir: { eje: 'y', cortes: [0.5], etiquetas: ['Arriba', 'Abajo'] },
    };
    const cont = { clase: 'table', score: 0.8, x1: 0.15 * W, y1: 0.35 * H, x2: 0.85 * W, y2: 0.6 * H };
    const res = evaluarEstructura([cont], [regla], W, H);
    expect(res.reglas[0].estado).toBe('ok');
    expect(res.reglas[0].partes?.length).toBe(2);
    expect(res.reglas[0].partes?.[0].etiqueta).toBe('Arriba');
    expect(res.reglas[0].partes?.[0].caja.y2).toBeCloseTo(res.reglas[0].partes?.[1].caja.y1 ?? 0, 3);
  });

  test('pagina: reglas de otra página se omiten del resultado', () => {
    const reglas2: ReglaLayout[] = [
      { id: 'p1', etiqueta: 'Página 1', zona: { x: 0, y: 0, w: 1, h: 1 }, clases: ['text'], obligatorio: true },
      { id: 'p2', etiqueta: 'Página 2', pagina: 2, zona: { x: 0, y: 0, w: 1, h: 1 }, clases: ['text'], obligatorio: true },
    ];
    const caja = { clase: 'text', score: 0.9, x1: 0.1 * W, y1: 0.1 * H, x2: 0.5 * W, y2: 0.2 * H };
    const res = evaluarEstructura([caja], reglas2, W, H, { pagina: 1 });
    expect(res.reglas.map((r) => r.reglaId)).toEqual(['p1']);
    expect(res.ok).toBe(true);
  });
});

describe('NMS clase-agnóstico (contrato plus-L)', () => {
  test('dedupe entre clases ordena por score', () => {
    const a = { score: 0.3, x1: 0, y1: 0, x2: 10, y2: 10 };
    const b = { score: 0.9, x1: 1, y1: 1, x2: 11, y2: 11 };
    const c = { score: 0.5, x1: 50, y1: 50, x2: 60, y2: 60 };
    const keep = nmsClaseAgnostico([a, b, c], 0.5);
    expect(keep.map((k) => k.score)).toEqual([0.9, 0.5]);
  });
});

describe('clases — normalización de alias (jamás índices)', () => {
  test('Picture/Table/SectionHeader → canónicas', () => {
    expect(normalizarClase('Picture')).toBe('image');
    expect(normalizarClase('Table')).toBe('table');
    expect(normalizarClase('PageFooter')).toBe('footer');
    expect(normalizarClase('SectionHeader')).toBe('doc_title');
    expect(normalizarClase('paragraph_title')).toBe('paragraph_title');
    expect(normalizarClase('content')).toBe('content');
  });
});
