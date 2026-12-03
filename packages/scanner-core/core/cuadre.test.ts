import { describe, expect, test } from 'bun:test';
import { desrotarRect, rotarRect, type RectNg } from './cuadre';

// Regla 5 de AGENTS.md (un solo cuadro): la aritmética de rotación tiene que ser
// exacta y cerrada — si girar y desgirar no devuelve el rect original, hornear la
// orientación en la foto mueve las cajas en vez de seguirlas.

describe('rotarRect — gira CON la imagen', () => {
  test('0° es identidad', () => {
    expect(rotarRect({ x: 0.2, y: 0.3, w: 0.1, h: 0.05 }, 0)).toEqual({ x: 0.2, y: 0.3, w: 0.1, h: 0.05 });
  });

  test('180° espeja el centro y conserva el tamaño', () => {
    const r = rotarRect({ x: 0.7, y: 0.8, w: 0.2, h: 0.1 }, 180);
    expect(r.w).toBeCloseTo(0.2);
    expect(r.h).toBeCloseTo(0.1);
    // centro viejo (0.8, 0.85) → centro nuevo (0.2, 0.15)
    expect(r.x + r.w / 2).toBeCloseTo(0.2);
    expect(r.y + r.h / 2).toBeCloseTo(0.15);
  });

  test('90° y 270° intercambian ancho por alto', () => {
    const r90 = rotarRect({ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }, 90);
    expect(r90.w).toBeCloseTo(0.05);
    expect(r90.h).toBeCloseTo(0.3);
    const r270 = rotarRect({ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }, 270);
    expect(r270.w).toBeCloseTo(0.05);
    expect(r270.h).toBeCloseTo(0.3);
  });

  test('los 4 cuartos son la rotación del punto: (x,y)→(1−y,x)', () => {
    // El caso medido el 2026-12-02: `forma_pago` a y=0,724 con el rótulo real a
    // y≈0,25 — la fórmula de 180° es justo la que reconcilia los dos números.
    const rect = { x: 0.55, y: 0.724, w: 0.3, h: 0.06 };
    const girado = rotarRect(rect, 180);
    expect(girado.y).toBeCloseTo(1 - 0.724 - 0.06);
    expect(girado.x).toBeCloseTo(1 - 0.55 - 0.3);
  });

  test('cuatro giros de 90° devuelven el rect original', () => {
    const r: RectNg = { x: 0.13, y: 0.61, w: 0.22, h: 0.07 };
    let g = r;
    for (let i = 0; i < 4; i++) g = rotarRect(g, 90);
    expect(g.x).toBeCloseTo(r.x);
    expect(g.y).toBeCloseTo(r.y);
    expect(g.w).toBeCloseTo(r.w);
    expect(g.h).toBeCloseTo(r.h);
  });

  test('girar y desgirar cancelan', () => {
    const r: RectNg = { x: 0.4, y: 0.05, w: 0.5, h: 0.03 };
    for (const g of [90, 180, 270]) {
      const vuelta = desrotarRect(rotarRect(r, g), g);
      expect(vuelta.x).toBeCloseTo(r.x);
      expect(vuelta.y).toBeCloseTo(r.y);
      expect(vuelta.w).toBeCloseTo(r.w);
      expect(vuelta.h).toBeCloseTo(r.h);
    }
  });

  test('el rect nunca sale del lienzo (la caja dibujada sigue siendo visible)', () => {
    const casos: RectNg[] = [
      { x: 0, y: 0, w: 1, h: 1 },
      { x: 0.9, y: 0.95, w: 0.1, h: 0.05 },
      { x: 0, y: 0.5, w: 0.25, h: 0.5 },
    ];
    for (const r of casos) {
      for (const g of [0, 90, 180, 270]) {
        const s = rotarRect(r, g);
        expect(s.x).toBeGreaterThanOrEqual(-1e-9);
        expect(s.y).toBeGreaterThanOrEqual(-1e-9);
        expect(s.x + s.w).toBeLessThanOrEqual(1 + 1e-9);
        expect(s.y + s.h).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  test('grados fuera de rango se redondean al cuarto más cercano', () => {
    expect(rotarRect({ x: 0.2, y: 0.3, w: 0.1, h: 0.1 }, 181)).toEqual(
      rotarRect({ x: 0.2, y: 0.3, w: 0.1, h: 0.1 }, 180),
    );
    expect(rotarRect({ x: 0.2, y: 0.3, w: 0.1, h: 0.1 }, -90)).toEqual(
      rotarRect({ x: 0.2, y: 0.3, w: 0.1, h: 0.1 }, 270),
    );
  });
});
