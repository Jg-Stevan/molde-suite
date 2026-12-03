/// <reference types="bun-types" />
// Ronda #37 (F1.4): la PALABRA de Tamiz sobre la corrida.
//
// `proyeccion-forense.test.ts` fija que los NÚMEROS sobreviven el puente; este fija
// que esos números SE VEN: la línea forense de la fila y la franja de geometría son
// lo que el dueño iba a tener que adivinar por CDP. Se prueban sin DOM porque el
// módulo es puro (`src/lib/documento/ui/forense.ts`, el mismo criterio de `banner.ts`).
//
// Ejecutar desde apps/tamiz: bun test tests/forense-fila.test.ts

import { describe, expect, test } from 'bun:test';

import type { ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import { detalleForense, lineasGeometria } from '@/lib/documento/ui/forense';

const fila = (p: Partial<ResumenMoldeCampo> & { id: string }): ResumenMoldeCampo =>
  ({
    etiqueta: p.id,
    tipo: 'firma',
    estado: 'ok',
    valor: null,
    conf: null,
    ...p,
  }) as ResumenMoldeCampo;

describe('línea forense de la fila', () => {
  // La corrida D/F del informe: rúbrica medida, umbral del campo, ambas cifras de
  // la caja y las banderas que explican por qué la vecina dice «sin lectura».
  const tinta = detalleForense(
    fila({
      id: 'firma_izq',
      fuente: 'tinta',
      ratio: 0.047,
      umbral: 0.02,
      ratio_rect: 0.031,
      negro_rect: 0.08,
      candidatos: 1,
      rect: { x: 0.095, y: 0.751, w: 0.8, h: 0.138 },
      banderas: ['rubrica_detectada', 'ancla_no_encontrada'],
    }),
  );

  test('nombra la fuente con la palabra del dueño, no con el enum', () => {
    expect(tinta).toContain('rúbrica medida');
  });

  test('dice tinta contra umbral, ambas cifras de la caja y el delta con signo', () => {
    expect(tinta).toContain('tinta 4.7% vs umbral 2.0%');
    expect(tinta).toContain('caja completa 3.1%');
    expect(tinta).toContain('delta −1.6%');
    expect(tinta).toContain('negro crudo 8.0%');
  });

  test('la caja de 0,800 de ancho se puede leer sin consola (criterio F1)', () => {
    expect(tinta).toContain('caja 0.80×0.14');
    expect(tinta).toContain('rúbrica detectada · ancla no encontrada');
  });

  test('la plantilla sin ancla se nombra como tal y se marca aproximada', () => {
    const l = detalleForense(
      fila({
        id: 'firma_der',
        estado: 'requiere_revision',
        fuente: 'referencia',
        aproximada: true,
        rect: { x: 0.499, y: 0.816, w: 0.381, h: 0.086 },
        banderas: ['ancla_no_encontrada'],
      }),
    );
    expect(l).toContain('posición de plantilla');
    expect(l).toContain('ubicación aproximada');
    // `filasMedicionBruta` solo habla de firmas CON medición; aquí no hay cifras.
    expect(l).not.toContain('caja completa');
  });

  test('acta de una corrida anterior: ninguna línea, ningún cero inventado', () => {
    expect(detalleForense(fila({ id: 'concepto', tipo: 'texto', valor: 'Anticipo' }))).toBeNull();
  });

  // Medido en la corrida real de `-01`: la fila FECHA decía «tinta 6.9% vs umbral
  // 2.0%» y ese umbral es el de TRAZO de firma — el motor no lo aplica al texto,
  // así que la comparación inventaba un criterio de veredicto.
  test('en un campo de texto la tinta es informativa, no se compara con el umbral de firmas', () => {
    const l = detalleForense(
      fila({
        id: 'fecha',
        tipo: 'texto',
        fuente: 'ancla',
        ratio: 0.069,
        umbral: 0.02,
        rect: { x: 0.715, y: 0.15, w: 0.3, h: 0.028 },
      }),
    );
    expect(l).toContain('tinta 6.9%');
    expect(l).not.toContain('umbral');
    // Y la medición bruta es exclusiva de firmas: un texto no la lleva.
    expect(l).not.toContain('caja completa');
  });

  test('la nota larga de Studio se recorta al delta (la fila es de teléfono)', () => {
    const l = detalleForense(
      fila({
        id: 'firma_izq',
        fuente: 'tinta',
        ratio: 0.047,
        ratio_rect: 0.031,
        negro_rect: 0.08,
      }),
    );
    expect(l).toContain('caja completa 3.1% · delta −1.6%');
    expect(l).toContain('negro crudo 8.0%');
    expect(l).not.toContain('Mismos filtros');
    expect(l).not.toContain('Píxeles < 128');
  });
});

describe('franja de geometría de la página', () => {
  test('origen del cuadro, encuadre, arnés, recorte y rotación, una línea por señal', () => {
    const lineas = lineasGeometria({
      pagina: 1,
      origenQuad: 'identidad',
      encuadre: { ex: 0.9, ey: 0.88, anclas: 4, origen: 'ratios' },
      arnes: { anclas: 5, confProyeccion: 0.72, rescatados: 2, residuo: 0.011, votosRef: 9 },
      recorte: { recortada: true, lados: ['cuadro-inferior', 'inf-der'] },
      rotacion: 90,
    });
    // «identidad» es la respuesta a «¿se corrigió la perspectiva?»: tiene que decirlo.
    expect(lineas[0]).toBe('cuadro SIN rectificar (la foto entera)');
    expect(lineas.join(' | ')).toContain('la hoja ocupa 89 % del encuadre');
    expect(lineas.join(' | ')).toContain('arnés: 5 anclas · conf 0.72 · rescatados 2');
    expect(lineas.join(' | ')).toContain('pie · esquina inferior derecha fuera de encuadre');
    expect(lineas.join(' | ')).toContain('hoja rotada 90°');
  });

  test('sin señales medidas la franja se calla (no imprime ceros)', () => {
    expect(lineasGeometria({ pagina: 1 })).toEqual([]);
    // Recorte sin lados listados: no hay qué nombrar.
    expect(lineasGeometria({ pagina: 1, recorte: { recortada: true } })).toEqual([]);
    // Rotación 0 no es un hecho que haya que anunciar.
    expect(lineasGeometria({ pagina: 1, rotacion: 0 })).toEqual([]);
  });

  test('un origenQuad desconocido se muestra tal cual, no se traduce a nada', () => {
    expect(lineasGeometria({ pagina: 1, origenQuad: 'warp-vendor' })).toEqual([
      'cuadro: warp-vendor',
    ]);
  });
});
