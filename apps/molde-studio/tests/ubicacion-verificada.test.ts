/// <reference types="bun-types" />
// Regla del dueño (2026-11-30): una caja SOLO se pinta si su posición salió de
// evidencia real de ESTA imagen. `ubicacionVerificada` es esa regla; el resto del
// archivo son presentaciones. Ejecutar desde apps/molde-studio:
//   bun test tests/ubicacion-verificada.test.ts

import { describe, expect, test } from 'bun:test';

import {
  corridaDesactualizada,
  cajaPintada,
  chipEncuadre,
  detalleObligatorio,
  insigniaUbicacion,
  rotuloDocumentoNoIdentificado,
  rotuloRecorte,
  ubicacionVerificada,
  veredictoDe,
} from '@/components/studio/verificacion-veredictos';
import type { CampoUniversal, ResultadoCampoUniversal, ResultadoUniversal } from '@/lib/molde/universal-types';

function campo(
  parcial: Partial<ResultadoCampoUniversal> & { id: string },
): ResultadoCampoUniversal {
  return {
    etiqueta: parcial.id,
    pagina: 1,
    tipo: 'firma',
    valor: null,
    estado: 'ok',
    conf: null,
    rect: { x: 0.1, y: 0.6, w: 0.2, h: 0.1 },
    banderas: [],
    ...parcial,
  } as ResultadoCampoUniversal;
}

describe('ubicacionVerificada — la caja de plantilla jamás se pinta sola', () => {
  test('ancla leída, respaldo y zona fija declarada SÍ se pintan', () => {
    expect(ubicacionVerificada(campo({ id: 'a', fuente: 'ancla' }))).toBe(true);
    expect(ubicacionVerificada(campo({ id: 'b', fuente: 'respaldo' }))).toBe(true);
    // Zona fija: la caja la dibujó el dueño a propósito, no es una invención del motor.
    expect(ubicacionVerificada(campo({ id: 'c', fuente: 'fija' }))).toBe(true);
  });

  test('arnés con soporte (zona proyectada o rótulo hermano) SÍ se pinta', () => {
    expect(
      ubicacionVerificada(campo({ id: 'd', fuente: 'arnes', banderas: ['zona_proyectada'] })),
    ).toBe(true);
    expect(
      ubicacionVerificada(campo({ id: 'e', fuente: 'arnes', banderas: ['rotulo_hermanado'] })),
    ).toBe(true);
  });

  test('arnés sin reubicar NO se pinta (la proyección no llegó a nada)', () => {
    expect(ubicacionVerificada(campo({ id: 'f', fuente: 'arnes' }))).toBe(false);
    expect(
      ubicacionVerificada(
        campo({ id: 'g', fuente: 'arnes', banderas: ['arnes_geometria_insuficiente'] }),
      ),
    ).toBe(false);
  });

  test('rúbrica MEDIDA por tinta (`fuente:tinta`) SÍ se pinta: es evidencia de esta foto', () => {
    // Plan 2026-11-30 §3: el escalón de tinta produce un bbox del clúster de trazo,
    // medido sobre el B/W de ESTA página — no una posición de plantilla.
    expect(ubicacionVerificada(campo({ id: 't', fuente: 'tinta' }))).toBe(true);
    expect(insigniaUbicacion(campo({ id: 't', fuente: 'tinta' }))).toBe('UBICACIÓN: RÚBRICA MEDIDA');
  });

  test('posición de PLANTILLA (referencia) NO se pinta nunca: tapa datos erróneos', () => {
    expect(
      ubicacionVerificada(
        campo({ id: 'h', fuente: 'referencia', banderas: ['ancla_no_encontrada', 'fallback_no_verificado'] }),
      ),
    ).toBe(false);
    expect(ubicacionVerificada(campo({ id: 'i', fuente: null }))).toBe(false);
    expect(ubicacionVerificada(campo({ id: 'j' }))).toBe(false);
  });

  test('un texto no anclado se pinta igual: la regla es para la tinta', () => {
    // VerificacionTab pinta los de tipo texto siempre (leen su propio bbox), así que
    // no depende de la fuente; aquí solo se deja constancia del contrato del filtro.
    expect(ubicacionVerificada(campo({ id: 'k', tipo: 'texto', fuente: 'referencia' }))).toBe(false);
  });
});

describe('encuadre del recorte (ronda #33) — se explica y se pinta, la medición no se toca', () => {
  const plantilla = { x: 0.1, y: 0.6, w: 0.2, h: 0.1 };
  const ajustado = { x: 0.13, y: 0.63, w: 0.13, h: 0.065 };

  test('el chip sale SOLO con encuadre que explicar (mismo tope de 8 % que el motor)', () => {
    expect(chipEncuadre({ ex: 0.86, ey: 0.86, anclas: 4, origen: 'ratios' })).toBe(
      '×0.86 · la hoja ocupa 86 % del encuadre',
    );
    expect(chipEncuadre({ ex: 1.25, ey: 1.25, anclas: 3, origen: 'afin' })).toBe(
      '×1.25 · la hoja ocupa 125 % del encuadre',
    );
    // Hoja entera, o dos rótulos medidos con ±5 % de ruido de bbox: silencio, no «×1.00».
    expect(chipEncuadre({ ex: 1, ey: 1, anclas: 4, origen: 'ratios' })).toBeNull();
    expect(chipEncuadre({ ex: 1.05, ey: 0.97, anclas: 4, origen: 'ratios' })).toBeNull();
    // Corrida vieja sin la clave, o página sin señal (menos de 3 anclas): ningún chip.
    expect(chipEncuadre(null)).toBeNull();
    expect(chipEncuadre(undefined)).toBeNull();
    // Escala disparada por eje (afín anisotrópico): un número único mentiría, se dicen dos.
    expect(chipEncuadre({ ex: 0.5, ey: 2, anclas: 3, origen: 'afin' })).toBe(
      '×0.50/×2.00 · el recorte se escaló distinto por eje',
    );
  });

  test('la caja pintada es `rect_muestra` cuando existe; la plantilla sigue sin dibujarse', () => {
    // Regla #31 VIVA: `rect_muestra` no abre la puerta a un campo sin evidencia — primero
    // pasa por `ubicacionVerificada`, y un `referencia` no pasa aunque traiga recorte.
    expect(
      cajaPintada(campo({ id: 'u', fuente: 'ancla', rect: plantilla, rect_muestra: ajustado })),
    ).toEqual(ajustado);
    expect(cajaPintada(campo({ id: 'v', fuente: 'ancla', rect: plantilla }))).toEqual(plantilla);
    expect(
      cajaPintada(campo({ id: 'w', fuente: 'referencia', rect: plantilla, banderas: ['ancla_no_encontrada'] })),
    ).toBeNull();
    expect(
      cajaPintada(campo({ id: 'x', fuente: 'referencia', rect: plantilla, rect_muestra: ajustado })),
    ).toBeNull();
    expect(
      cajaPintada(campo({ id: 'y', fuente: 'arnes', rect: plantilla, rect_muestra: ajustado })),
    ).toBeNull();
    // El texto conserva su caja (es la fila que hay que ir a mirar), anclada o no.
    expect(
      cajaPintada(campo({ id: 'z', tipo: 'texto', fuente: 'referencia', rect: plantilla })),
    ).toEqual(plantilla);
    expect(cajaPintada(campo({ id: 'aa', fuente: 'ancla', rect: null, rect_muestra: null }))).toBeNull();
    // La regla de pintura NO depende del chip: un campo con `rect_muestra` sigue siendo de
    // ubicación verificada (y su `rect` sigue siendo lo que se midió).
    const c = campo({ id: 'ab', fuente: 'ancla', rect: plantilla, rect_muestra: ajustado });
    expect(ubicacionVerificada(c)).toBe(true);
    expect(c.rect).toEqual(plantilla);
  });
});

describe('insignias legibles del veredicto (plan §2, §3, §4)', () => {
  test('UBICACIÓN APROXIMADA: rect de plantilla etiquetado, no dibujado', () => {
    expect(insigniaUbicacion(campo({ id: 'q', aproximada: true, fuente: 'referencia' }))).toBe('UBICACIÓN APROXIMADA');
    // Una caja ya verificada no lleva insignia de aproximación (aunque traiga rect).
    expect(insigniaUbicacion(campo({ id: 'r', fuente: 'ancla' }))).toBeNull();
    expect(insigniaUbicacion(campo({ id: 's', fuente: 'arnes' }))).toBeNull();
  });

  test('DOCUMENTO NO IDENTIFICADO: la línea dice QUÉ se buscaba y en QUÉ orientación', () => {
    const res = {
      motivo: {
        paginas: [1],
        buscadas: ['Fecha:', 'N.º Recibo', 'Recibí de', 'suma de', 'Forma de pago', 'Fecha de pago', 'Firma'],
        rotaciones_probadas: [0, 90, 180, 270],
        anclas_lectoras: { declaradas: 9, encontradas: 0 },
      },
    } as unknown as ResultadoUniversal;
    const txt = rotuloDocumentoNoIdentificado(res)!;
    expect(txt).toContain('DOCUMENTO NO IDENTIFICADO');
    expect(txt).toContain('página 1');
    expect(txt).toContain('Fecha:');
    expect(txt).toContain('(+1)'); // tope de 6 rótulos listados, el resto contado
    expect(txt).toContain('0/90/180/270°');
    expect(txt).toContain('intentó enderezar');
    expect(txt).toContain('0/9');
    // Documento identificado ⇒ no se dice nada (silencio = no hay fallo que explicar).
    expect(rotuloDocumentoNoIdentificado({} as ResultadoUniversal)).toBeNull();
  });

  test('recorte medido: cada lado tiene nombre legible y se deduplican', () => {
    expect(rotuloRecorte(['inf-izq', 'inf-der'])).toBe('esquina inferior izquierda · esquina inferior derecha fuera de encuadre');
    expect(rotuloRecorte(['cuadro-inferior', 'cuadro-inferior'])).toBe('pie fuera de encuadre');
    expect(rotuloRecorte(['cuadro-superior'])).toBe('cabeza fuera de encuadre');
    // Hoja completa o corrida sin huella de recorte: línea ausente, no «fuera de encuadre» vacío.
    expect(rotuloRecorte([])).toBeNull();
    expect(rotuloRecorte(null)).toBeNull();
  });
});

describe('firma sin trazo = ROJO (regla del dueño 2026-11-30)', () => {
  const defFirma = { id: 'f1', tipo: 'firma', obligatorio: true, umbral: 0.02 } as unknown as CampoUniversal;

  test('firma_pendiente: veredicto ausente y tarjeta «FALTA FIRMA», no «TRAZO VÁLIDO»', () => {
    // Medición real de `recibo-a-…-03.jpg`: ancla ubicada (conf 0,97) y tinta 0,0004
    // — el papel no está firmado. Antes caía en la rama verde de `tipo:'firma'`.
    const c = campo({
      id: 'f1', tipo: 'firma', estado: 'firma_pendiente', fuente: 'ancla', conf: 0.97, ratio: 0.0004,
    });
    expect(veredictoDe(c)).toBe('ausente');
    const d = detalleObligatorio({ def: defFirma, res: c });
    expect(d.badge).toBe('FALTA FIRMA');
    expect(d.iconoCls).toBe('text-danger');
    expect(d.sub).toBe('Obligatorio · Sin trazo de firma');
  });

  test('firma CON trazo sigue verde y la tenue al borde sigue ámbar (no se toca)', () => {
    const ok = campo({ id: 'f2', tipo: 'firma', estado: 'ok', fuente: 'ancla', conf: 0.9, ratio: 0.09 });
    expect(veredictoDe(ok)).toBe('ok');
    expect(detalleObligatorio({ def: defFirma, res: ok }).badge).toBe('TRAZO VÁLIDO');
    const dudosa = campo({
      id: 'f3', tipo: 'firma', estado: 'requiere_revision', fuente: 'ancla', conf: 0.77,
      ratio: 0.081, banderas: ['forma_borrosa', 'firma_dudosa'],
    });
    expect(veredictoDe(dudosa)).toBe('tenue');
    expect(detalleObligatorio({ def: defFirma, res: dudosa }).badge).toBe('REVISAR');
  });
});

describe('veredictoDe y corridaDesactualizada (G-5 / G-15)', () => {
  test('criterio único: no_encontrado ausente, requiere_revision tenue, banderas tenue', () => {
    expect(veredictoDe(campo({ id: 'l', estado: 'no_encontrado' }))).toBe('ausente');
    expect(veredictoDe(campo({ id: 'm', estado: 'requiere_revision' }))).toBe('tenue');
    expect(veredictoDe(campo({ id: 'n', banderas: ['umbral_al_borde'] }))).toBe('tenue');
    expect(veredictoDe(campo({ id: 'o', banderas: ['zona_vacia'] }))).toBe('tenue');
    expect(veredictoDe(campo({ id: 'p' }))).toBe('ok');
  });

  test('versión por comparación de instantáneas, no por reloj del navegador', () => {
    const t = new Date('2026-11-30T10:00:00Z').getTime();
    expect(corridaDesactualizada(t + 1000, '2026-11-30T09:00:00Z')).toBe(true);
    expect(corridaDesactualizada(t, '2026-11-30T10:00:00Z')).toBe(false);
    expect(corridaDesactualizada(0, '2026-11-30T09:00:00Z')).toBe(false);
    expect(corridaDesactualizada(t, null)).toBe(false);
    expect(corridaDesactualizada(t, 'no-es-fecha')).toBe(false);
  });
});
