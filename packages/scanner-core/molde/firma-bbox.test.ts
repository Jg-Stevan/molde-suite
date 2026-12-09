// v2.7.0 — MetricasFirma expone el bbox del trazo (firma con tinta sin caja).

import { describe, expect, test } from 'bun:test';
import { metricasFirma } from './marca';
import { comoCanvas, lienzo, trazo } from './canvas-falso';

describe('metricasFirma — bbox del trazo', () => {
  test('crop vacío: sin trazos ni bbox', () => {
    const m = metricasFirma(comoCanvas(lienzo(160, 80)));
    expect(m.trazos).toBe(0);
    expect(m.bbox).toBeNull();
  });

  test('rúbrica sintética: bbox normalizado dentro del crop y extensión > 0', () => {
    const c = lienzo(160, 80);
    trazo(c, 20, 40, 110, 30, 2, 0, 2.5);
    const m = metricasFirma(comoCanvas(c));
    expect(m.trazos).toBeGreaterThan(0);
    expect(m.extension).toBeGreaterThan(0);
    expect(m.bbox).not.toBeNull();
    const b = m.bbox!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(1);
    expect(b.y + b.h).toBeLessThanOrEqual(1);
    expect(b.w).toBeGreaterThan(0);
    expect(b.h).toBeGreaterThan(0);
  });
});
