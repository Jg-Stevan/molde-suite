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
import { detalleForense, lineasGeometria, banderasLegibles } from '@/lib/documento/ui/forense';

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

  // Ronda #35 llevada al producto (fila #55 de CAMBIOS): la cifra que NEGÓ el `ok` tiene
  // que leerse en la fila del teléfono. Si el puente dejara de traer `negro_banda`, esta
  // línea pierde el número y se cae — el mismo agujero que cegó el `fuente:'tinta'`.
  test('el fondo de la banda se nombra y sale con su número cuando negó la firma', () => {
    const l = detalleForense(
      fila({
        id: 'firma_pagador',
        estado: 'requiere_revision',
        fuente: 'tinta',
        ratio: 0.063,
        umbral: 0.02,
        negro_banda: 0.971,
        banderas: ['firma_fuera_de_papel'],
      }),
    );
    expect(l).toContain('fondo de la banda 97.1%');
    expect(l).toContain('la caja no cayó sobre papel');
    // Sobre papel la misma fila dice lo contrario y sin bandera: el número acusa o absuelve.
    const papel = detalleForense(
      fila({ id: 'firma_emisor', fuente: 'tinta', ratio: 0.047, negro_banda: 0.041 }),
    );
    expect(papel).toContain('fondo de la banda 4.1%');
    expect(papel).not.toContain('sombra');
  });
});

describe('franja de geometría de la página', () => {
  test('origen del cuadro, encuadre, arnés y recorte, una línea por señal', () => {
    const lineas = lineasGeometria({
      pagina: 1,
      origenQuad: 'identidad',
      encuadre: { ex: 0.9, ey: 0.88, anclas: 4, origen: 'ratios' },
      arnes: { anclas: 5, confProyeccion: 0.72, rescatados: 2, residuo: 0.011, votosRef: 9 },
      recorte: { recortada: true, lados: ['cuadro-inferior', 'inf-der'] },
    });
    // «identidad» es la respuesta a «¿se corrigió la perspectiva?»: tiene que decirlo.
    expect(lineas[0]).toBe('cuadro SIN rectificar (la foto entera)');
    expect(lineas.join(' | ')).toContain('la hoja ocupa 89 % del encuadre');
    expect(lineas.join(' | ')).toContain('arnés: 5 anclas · conf 0.72 · rescatados 2');
    expect(lineas.join(' | ')).toContain('pie · esquina inferior derecha fuera de encuadre');
  });

  test('sin señales medidas la franja se calla (no imprime ceros)', () => {
    expect(lineasGeometria({ pagina: 1 })).toEqual([]);
    // Recorte sin lados listados: no hay qué nombrar.
    expect(lineasGeometria({ pagina: 1, recorte: { recortada: true } })).toEqual([]);
  });

  test('un origenQuad desconocido se muestra tal cual, no se traduce a nada', () => {
    expect(lineasGeometria({ pagina: 1, origenQuad: 'warp-vendor' })).toEqual([
      'cuadro: warp-vendor',
    ]);
  });
});

describe('banderas → palabras (diagnóstico de corrida)', () => {
  test('traduce en el MISMO orden y conserva las desconocidas crudas', () => {
    const out = banderasLegibles([
      'ancla_no_encontrada',
      'bandera_de_un_motor_futuro',
      'forma_borrosa',
    ]);
    expect(out).toEqual([
      'ancla no encontrada',
      'bandera_de_un_motor_futuro',
      'trazo borroso, no decide firma',
    ]);
  });

  test('las banderas con dato inserto llevan el valor en la frase', () => {
    expect(banderasLegibles(['si_no_diferencial_no'])).toEqual([
      'sí/no por delta de tinta: ganó NO',
    ]);
  });

  test('sin banderas no inventa nada (null/undefined ⇒ lista vacía)', () => {
    expect(banderasLegibles(null)).toEqual([]);
    expect(banderasLegibles(undefined)).toEqual([]);
    expect(banderasLegibles([])).toEqual([]);
  });
});

// ── La revisión tiene que entenderse SIN abrir la consola ──────────────────
//
// Medido en el banco real (2026-12-02): las filas en español llevaban las banderas
// del motor en crudo — `conf_baja`, `forma_borrosa`, `ancla_rescate_anti_tachon` —
// y había que saberse el pipeline para entender por qué un campo pedía revisión.
// El escáner lee el motor y exige que TODO nombre que se emite tenga palabra aquí:
// si alguien añade una bandera y no la nombra, esta prueba se cae.

import { readdirSync, readFileSync } from 'node:fs';

const SRC_MOTOR = new URL('../../../packages/scanner-core/', import.meta.url);

/** Valores que el motor puede insertar en una bandera PLANTILLA. Una variable sin
 *  muestra aquí hace que el test falle: obliga a quien añade un valor nuevo a
 *  nombrarlo también en `forense.ts`. */
const MUESTRAS: Record<string, string[]> = {
  // `diferencialSiNo()` devuelve 'si' | 'no' | null.
  lado: ['si', 'no'],
};

function banderasEmitidas(): string[] {
  const found = new Set<string>();
  const sinMuestra: string[] = [];
  const pila = [SRC_MOTOR];
  while (pila.length) {
    const dir = pila.pop()!;
    for (const e of readdirSync(dir, { withFileTypes: true, encoding: 'utf8' })) {
      if (e.isDirectory()) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        pila.push(new URL(`./${e.name}/`, dir));
        continue;
      }
      if (!e.name.endsWith('.ts') || e.name.endsWith('.d.ts')) continue;
      if (e.name.endsWith('.test.ts') || e.name.includes('canvas-falso')) continue;
      const src = readFileSync(new URL(`./${e.name}`, dir), 'utf8');
      for (const m of src.matchAll(/banderas\??\.push\('([a-z0-9_]+)'\)/g)) found.add(m[1]);
      for (const t of src.matchAll(/banderas\??\.push\(`([^`]+)`\)/g)) {
        let salidas = [t[1]];
        for (const v of new Set([...t[1].matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((x) => x[1]))) {
          const muestra = MUESTRAS[v];
          if (!muestra) {
            sinMuestra.push(`\`${t[1]}\` (variable ${v})`);
            continue;
          }
          salidas = salidas.flatMap((s) => muestra.map((x) => s.replace(`\${${v}}`, x)));
        }
        for (const s of salidas) if (!s.includes('${')) found.add(s);
      }
    }
  }
  if (sinMuestra.length) throw new Error(`plantillas sin muestra: ${sinMuestra.join(', ')}`);
  return [...found].sort();
}

describe('banderas del motor → palabra en español', () => {
  const banderas = banderasEmitidas();

  test('el escáner del motor no se quedó ciego', () => {
    expect(banderas.length).toBeGreaterThan(30);
    // Si la expansión de plantillas se rompiera, la puerta anti-snake_case se
    // quedaría mirando solo la mitad de las banderas.
    expect(banderas).toContain('si_no_diferencial_si');
  });

  test('ninguna bandera sale en snake_case a la pantalla', () => {
    // `detalleForense` escribe `BANDERA_LEIBLE[b] ?? b`: si el identificador crudo
    // aparece en la línea, es que no tiene palabra.
    const crudas = banderas.filter((b) =>
      (detalleForense(fila({ id: 'campo', fuente: 'ancla', banderas: [b] })) ?? '').includes(b),
    );
    expect(crudas).toEqual([]);
  });
});
