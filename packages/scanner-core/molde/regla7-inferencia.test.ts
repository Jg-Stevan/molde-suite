// REGLA 7 de AGENTS.md (2026-12-02): «sin lectura no se afirma».
//
// Medido en el banco real sobre el acta al revés: `datos_receptor` cerraba 'ok'
// con `fuente:'arnes'` y valor «N2 Recibo: REC-2026-0187» — el motor había
// proyectado la zona, había caído encima del RÓTULO vecino y la app pintaba ese
// texto como si fuera el dato leído. `numero_recibo` hacía lo mismo desde
// `fuente:'respaldo'` con conf 0,39. Ninguna de las dos lecturas existió nunca en
// el papel en esa posición: eran hipótesis del motor con chip verde.
//
// Lo que se fija aquí:
//   1. `endurecerLecturaInferida` convierte todo 'ok' inferido en
//      `requiere_revision` con la bandera legible `lectura_inferida`, y NO toca
//      una lectura anclada de verdad (cero ruido en documentos completos).
//   2. El barrido está CABLEADO en el bucle de página: corre DESPUÉS del arnés,
//      así que una proyección que habría cerrado 'ok' termina en revisión con su
//      recorte delante. Si alguien mueve la llamada de sitio, este test se cae.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { evaluarDocumentoUniversal, endurecerLecturaInferida } from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import type { MoldeUniversal, ResultadoUniversal } from './universal-types';
import { comoCanvas, lienzo, montarDomFalso } from './canvas-falso';

const CW = 600;
const CH = 900;

function res(
  id: string,
  extras: Partial<import('./universal-types').ResultadoCampoUniversal> = {},
): import('./universal-types').ResultadoCampoUniversal {
  return {
    id,
    etiqueta: id,
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor: 'x',
    conf: 0.95,
    rect: { x: 0.1, y: 0.1, w: 0.3, h: 0.03 },
    crop: null,
    crop_dims: null,
    fuente: 'ancla',
    banderas: [],
    ...extras,
  };
}

describe('endurecerLecturaInferida — lo inferido no se afirma', () => {
  test('lectura anclada de verdad: intacta (cero revisiones de más)', () => {
    const r = res('fecha', { fuente: 'ancla', conf: 0.94 });
    expect(endurecerLecturaInferida([r])).toBe(0);
    expect(r.estado).toBe('ok');
    expect(r.banderas).not.toContain('lectura_inferida');
  });

  test('zona fija del molde y rúbrica medida: intactas', () => {
    const fija = res('caja', { fuente: 'fija' });
    const tinta = res('firma1', { fuente: 'tinta', tipo: 'firma', conf: 0.8 });
    expect(endurecerLecturaInferida([fija, tinta])).toBe(0);
    expect(fija.estado).toBe('ok');
    expect(tinta.estado).toBe('ok');
  });

  test('PROYECTADO POR ARNÉS: pasa a revisión con su bandera (el caso medido)', () => {
    const r = res('datos_receptor', { fuente: 'arnes', banderas: ['ancla_inferida', 'lectura_inferida_patron'] });
    expect(endurecerLecturaInferida([r])).toBe(1);
    expect(r.estado).toBe('requiere_revision');
    expect(r.banderas).toContain('lectura_inferida');
    // La evidencia NO se tira: el valor hipótesis y su caja siguen ahí para que el
    // operador los contraste con el recorte.
    expect(r.valor).toBe('x');
    expect(r.rect).not.toBeNull();
  });

  test('respaldo por debajo del piso de confianza: revisión; por encima, no', () => {
    // `numero_recibo` salió 'ok' desde respaldo a conf 0,39 en el banco real.
    const baja = res('numero_recibo', { fuente: 'respaldo', conf: 0.39 });
    const alta = res('importe', { fuente: 'respaldo', conf: 0.91 });
    expect(endurecerLecturaInferida([baja, alta])).toBe(1);
    expect(baja.estado).toBe('requiere_revision');
    expect(alta.estado).toBe('ok');
  });

  test('rescate anti-tachón y rótulo hermano: también son inferencia', () => {
    const tachon = res('voto', { banderas: ['ancla_rescate_anti_tachon'] });
    const hermano = res('mesa', { banderas: ['rotulo_hermano'] });
    expect(endurecerLecturaInferida([tachon, hermano])).toBe(2);
    expect(tachon.estado).toBe('requiere_revision');
    expect(hermano.estado).toBe('requiere_revision');
  });

  test('un campo ya en revisión o sin lectura no se re-etiqueta', () => {
    const revision = res('a', { estado: 'requiere_revision', fuente: 'arnes' });
    const ausente = res('b', { estado: 'no_encontrado', valor: null, conf: null, fuente: 'referencia' });
    expect(endurecerLecturaInferida([revision, ausente])).toBe(0);
    expect(revision.banderas).not.toContain('lectura_inferida');
    expect(ausente.banderas).not.toContain('lectura_inferida');
  });

  test('el barrido es idempotente (dos pasadas no duplican la bandera)', () => {
    const r = res('c', { fuente: 'arnes' });
    endurecerLecturaInferida([r]);
    expect(endurecerLecturaInferida([r])).toBe(0);
    expect(r.banderas.filter((b) => b === 'lectura_inferida').length).toBe(1);
  });

  test('OCR papagayo: el valor repetido no cierra ok aunque ancle de verdad', () => {
    // Medido en el banco real con la foto vertical: «Forma de pago» = `transferencia
    // bancaria bancaria — — cuenta cuenta es91 es91 1332 1332` a conf 0,60, fuente
    // ancla, y salió con chip verde. No es inferencia de posición: es basura.
    const papagayo = res('forma_pago', {
      conf: 0.6,
      valor: 'transferencia bancaria bancaria cuenta cuenta es91 es91 1332 1332',
    });
    const limpio = res('concepto', { valor: 'alquiler del local calle mayor catorce' });
    // Un solo tropiezo del OCR no es motivo de revisión: se exigen dos repeticiones.
    const tropiezo = res('direccion', { valor: 'calle calle numero catorce' });
    // En firmas el `valor` es booleano de diligenciamiento, no texto leído.
    const firma = res('firma1', { tipo: 'firma', fuente: 'tinta', valor: true });
    expect(endurecerLecturaInferida([papagayo, limpio, tropiezo, firma])).toBe(1);
    expect(papagayo.estado).toBe('requiere_revision');
    expect(papagayo.banderas).toContain('lectura_repetida');
    expect(limpio.estado).toBe('ok');
    expect(tropiezo.estado).toBe('ok');
    expect(firma.estado).toBe('ok');
  });
});

// ── INTEGRACIÓN: el barrido corre dentro del motor, después del arnés ──────
//
// Hoja con TRES rótulos presentes y el CUARTO ausente: el arnés ajusta el afín con
// los tres votos fiables y PROYECTA la zona del huérfano, dentro de la cual vive un
// número que cumple el patrón ⇒ antes de la regla 7 ese campo cerraba 'ok' con su
// valor pintado, sin haber leído jamás su rótulo.

/** (cx, cy) en normal; el bbox se arma en píxeles. */
function pal(texto: string, cx: number, cy: number, conf = 0.95): LineaOcr {
  const bbox: [number, number, number, number] = [
    (cx - 0.07) * CW,
    (cy - 0.018) * CH,
    (cx + 0.07) * CW,
    (cy + 0.018) * CH,
  ];
  return { texto, bbox, palabras: [{ texto, conf, bbox }] };
}

function campo(id: string, anclaY: number, anclaX: number): Record<string, unknown> {
  return {
    id,
    etiqueta: id,
    pagina: 1,
    // `tipo:'texto'` + patrón: la rama de TEXTO del arnés (:3177) es la que relee
    // infiere valores. Con `tipo:'numero'` el motor trata el campo como tinta y el
    // fixture no probaría nada.
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    // Un número de recibo REAL, no «1234»: el rescate del arnés exige
    // `ocrTextIsValid` (core/ocr.ts) = 8+ caracteres alfanuméricos, así que un
    // candidato corto jamás llega a cerrar 'ok' y el fixture no probaría nada.
    patron: '^REC-\\d{4}-\\d{4}$',
    // El valor vive UNA franja debajo del rótulo (offset de `ancla_relativa`).
    zona: { x: 0, y: 0.025, w: 0.24, h: 0.03 },
    ancla: {
      texto: `ROTULO ${id}`,
      rect: { x: anclaX, y: anclaY, w: 0.26, h: 0.025 },
    },
    obligatorio: true,
  };
}

// El molde declara la posición EXACTA en la que el OCR va a encontrar cada rótulo:
// así los tres anclados cierran 'ok' por ancla real (sin `ancla_solo_textual`) y la
// proyección del huérfano queda donde vive su número.
const ANCLAS = [
  { id: 'uno', x: 0.08, y: 0.1, valor: 'REC-2026-0111' },
  { id: 'dos', x: 0.55, y: 0.3, valor: 'REC-2026-0222' },
  { id: 'tres', x: 0.12, y: 0.52, valor: 'REC-2026-0333' },
  { id: 'cuatro', x: 0.6, y: 0.72, valor: 'REC-2026-9911' },
];

const molde = {
  version: '3.4.0',
  tipo_documento: 'recibo',
  campos: ANCLAS.map((a) => campo(a.id, a.y, a.x)),
} as unknown as MoldeUniversal;

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

configurarProveedorOcr({
  ocrLines: async () => {
    const lines: LineaOcr[] = [];
    for (const a of ANCLAS) {
      if (a.id === 'cuatro') continue; // su rótulo NO está en el papel
      lines.push(pal(`ROTULO ${a.id}`, a.x + 0.13, a.y + 0.0125));
      lines.push(pal(a.valor, a.x + 0.12, a.y + 0.04));
    }
    // El número que cae DENTRO de la zona proyectada de `cuatro`: es lo que el
    // arnés va a encontrar y (sin la regla 7) afirmar.
    lines.push(pal('REC-2026-9911', ANCLAS[3].x + 0.12, ANCLAS[3].y + 0.04));
    return { lines, conf: 0.93 };
  },
  ocrTextoUnico: async () => ({ texto: '', conf: null }),
});

let resultado: ResultadoUniversal;

describe('regla 7 dentro del motor — la proyección no cierra ok', () => {
  test('el arnés reubica el campo huérfano y el barrido lo pasa a revisión', async () => {
    resultado = await evaluarDocumentoUniversal([comoCanvas(lienzo(CW, CH, 250))], molde, 'fixture-regla7.png', undefined, 0, {
      previews: true,
    });
    const campos = resultado.paginas[0].campos;
    const leidos = ['uno', 'dos', 'tres'].map((id) => campos.find((c) => c.id === id)!);
    // Los anclados de verdad siguen 'ok': la regla 7 no convierte documentos
    // completos en revisiones (criterio de no-negociable del dueño).
    for (const c of leidos) expect(c.estado).toBe('ok');

    const cuatro = campos.find((c) => c.id === 'cuatro')!;
    expect(cuatro.fuente).toBe('arnes');
    expect(cuatro.banderas).toContain('lectura_inferida');
    expect(cuatro.estado).toBe('requiere_revision');
    // Sigue habiendo evidencia que enseñar: valor candidato + caja + recorte.
    expect(cuatro.valor).toBeTruthy();
    expect(cuatro.rect).not.toBeNull();
  }, 60_000);

  test('INARIANTE: ningún campo del resultado sale ok con fuente arnés o bandera inferida', () => {
    const sucios = resultado.paginas
      .flatMap((p) => p.campos)
      .filter(
        (c) =>
          c.estado === 'ok' &&
          (c.fuente === 'arnes' ||
            ['ancla_inferida', 'lectura_inferida_patron', 'ancla_rescate_anti_tachon', 'lectura_inferida'].some((b) =>
              c.banderas.includes(b),
            )),
      );
    expect(sucios.map((c) => c.id)).toEqual([]);
  });
});
