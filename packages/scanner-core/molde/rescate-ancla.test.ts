// FASE F2d + F3 (2026-12-04) — RESCATE DECLARATIVO DEL ANCLA FUERA DEL FARO.
//
// Medido en `docs/CAMBIOS.md` #44/#45: dos capturas del MISMO papel no comparten
// fotograma. El hueco impreso entre «En concepto de» y «Forma de pago» mide 181 px en
// el escaneo plano y 660 px en la foto, y la deriva normalizada del centro de un rótulo
// entre ambas llega a ~0,28 en y. Ninguna re-base de coordenadas baja de ahí, así que un
// faro dibujado como COTA ABSOLUTA devolvía `pag-01` en 0 campos leídos (0 OK · 0,0)
// contra los 10 OK · 83,3 del mismo molde en modo `ancla_relativa`.
//
// Lo que fija este archivo (y nada más):
//   1. El reintento fuera del faro es DECLARATIVO (`campo.rescate_ancla` con causa).
//      Sin la clave, el comportamiento es EXACTAMENTE el de v3.4.0.
//   2. El reintento usa SOLO garantías de contenido que ya existían: match textual
//      PERFECTO + UNA aparición en la página (o una sola en la columna esperada) +
//      los `desambiguadores` del campo alrededor del hit. Jamás pick silencioso.
//   3. Todo campo rescatado sale con `ancla_rescatada_fuera_de_faro` (regla 4: toda
//      revisión explicable) y, con el veredicto por defecto, `requiere_revision`
//      (regla 7: sin lectura fiable del fotograma no se afirma). `ok` solo si el molde
//      autorizó `veredicto:'ok_si_corroborado'` Y algo independente corrobora el valor
//      (un `respaldo` que cuadra o una `validacion` que cerró bien) — ver §5b; y un campo
//      de TINTA nunca, porque su veredicto es geometría.
//   4. Si el rótulo NO existe en la página no se inventa nada (caso plantado).
//
// Los valores de muestra son SINTÉTICOS (regla 6 del dueño: cero dato de papel real,
// cero número de cédula, cero nombre de particular ni como ejemplo).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  ANCLA_COLUMNA_DX_MAX,
  ANCLA_FILA_DY_MAX,
  ANCLA_SCORE_MIN,
  BANDERA_RESCATE_ANCLA,
  BANDERA_RESCATE_FUERA_DE_FILA,
  RESCATE_ESCALA_MAX,
  buscarAncla,
  endurecerFallbackNoVerificado,
  endurecerRescateSinCorroborar,
  escalarRescate,
  evaluarDocumentoUniversal,
  rescatarAnclaPorTexto,
  resolverRectRelacional,
} from './universal-engine';
import { configurarProveedorOcr, type LineaOcr } from './ocr-tipos';
import {
  MOLDE_UNIVERSAL_VERSION,
  erroresMolde,
  esMoldeUniversal,
  type CampoUniversal,
  type MoldeUniversal,
  type RectNorm,
  type ResultadoCampoUniversal,
} from './universal-types';
import { comoCanvas, lienzo, montarDomFalso } from './canvas-falso';

const W = 1000;
const H = 1400;

/** Fila sintética: `texto` partido en palabras de 90 px comenzando en x0 (normal). */
function fila(texto: string, x0: number, cy: number, conf = 0.95): LineaOcr {
  const pals = texto.split(' ');
  const palabras = pals.map((t, i) => {
    const a = (x0 + (i * 90) / W) * W;
    const b = a + 90;
    return { texto: t, conf, bbox: [a, cy * H - 18, b, cy * H + 18] as [number, number, number, number] };
  });
  const x1 = x0 + (pals.length * 90) / W;
  return {
    texto,
    bbox: [x0 * W, cy * H - 18, x1 * W, cy * H + 18],
    palabras,
  };
}

/** Línea de UNA sola palabra/parámetro centrada en (cx, cy) — para valores. */
function valor(texto: string, cx: number, cy: number): LineaOcr {
  return fila(texto, cx - 45 / W, cy);
}

// ── 1. La primitiva: qué se necesita para rescatar y qué lo prohíbe ─────────

describe('rescatarAnclaPorTexto — garantías de contenido, no de fotograma', () => {
  test('rótulo PERFECTO y ÚNICO lejos del rect declarado: rescata (texto_unico)', () => {
    const rect: RectNorm = { x: 0.1, y: 0.2, w: 0.2, h: 0.03 };
    const lineas = [fila('EN CONCEPTO DE', 0.13, 0.55), valor('SERVICIO-4242', 0.6, 0.55)];
    const r = rescatarAnclaPorTexto('En concepto de', lineas, W, H, rect);
    expect(r).not.toBeNull();
    expect(r!.garantia).toBe('texto_unico');
    expect(r!.apariciones).toBe(1);
    expect(r!.hit.solo_textual).toBe(true);
    // El ancla quedará en la posición LEÍDA, no en la declarada: eso es F2d.
    expect(r!.hit.rect.y).toBeCloseTo((0.55 * H - 18) / H, 6);
    // Y a propósito NO se le aplica la cota del bypass clásico (es lo que ata al
    // fotograma): el desplazamiento supera ANCLA_TEXUAL_DESPLAZAMIENTO_MAX.
    const esperado = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
    const hallado = { x: r!.hit.rect.x + r!.hit.rect.w / 2, y: r!.hit.rect.y + r!.hit.rect.h / 2 };
    expect(Math.abs(hallado.y - esperado.y)).toBeGreaterThan(0.3);
  });

  test('DOS ventanas que empiezan en la MISMA palabra son UNA aparición', () => {
    // Medido en el escaneo real: «Fecha:» produce dos ventanas perfectas porque el
    // token de los dos puntos se vacía en `normTxt`. Contar ventanas (como hace el
    // bypass de `buscarAncla`) mataría el rescate legítimo; se agrupa por
    // (línea, palabra inicial).
    const rect: RectNorm = { x: 0.1, y: 0.2, w: 0.1, h: 0.03 };
    const r = rescatarAnclaPorTexto('Fecha:', [fila('Fecha: de emision', 0.3, 0.66)], W, H, rect);
    expect(r).not.toBeNull();
    expect(r!.apariciones).toBe(1);
    expect(r!.garantia).toBe('texto_unico');
  });

  test('DOS apariciones en la MISMA columna: null (jamás pick silencioso)', () => {
    const rect: RectNorm = { x: 0.1, y: 0.2, w: 0.2, h: 0.03 };
    const r = rescatarAnclaPorTexto(
      'DUPLICADO AQUI',
      [fila('DUPLICADO AQUI', 0.1, 0.4), fila('DUPLICADO AQUI', 0.13, 0.62)],
      W,
      H,
      rect,
    );
    expect(r).toBeNull();
  });

  test('DOS apariciones, UNA en la columna esperada: rescata (garantia = columna)', () => {
    const rect: RectNorm = { x: 0.1, y: 0.2, w: 0.2, h: 0.03 };
    const rectCentroX = rect.x + rect.w / 2;
    const enColumna = fila('DUPLICADO AQUI', 0.1, 0.4); // centro 0,14 → dx 0,04
    const otraColumna = fila('DUPLICADO AQUI', 0.6, 0.62); // centro 0,64 → dx 0,54
    expect(Math.abs((enColumna.bbox[0] + enColumna.bbox[2]) / 2 / W - rectCentroX)).toBeLessThanOrEqual(
      ANCLA_COLUMNA_DX_MAX,
    );
    const r = rescatarAnclaPorTexto('DUPLICADO AQUI', [otraColumna, enColumna], W, H, rect);
    expect(r).not.toBeNull();
    expect(r!.garantia).toBe('columna');
    expect(r!.apariciones).toBe(2);
    expect(r!.hit.rect.y).toBeCloseTo((0.4 * H - 18) / H, 6);
  });

  test('sin rect esperado dos apariciones NUNCA ganan (no hay columna de referencia)', () => {
    expect(rescatarAnclaPorTexto('DUPLICADO AQUI', [fila('DUPLICADO AQUI', 0.1, 0.4), fila('DUPLICADO AQUI', 0.6, 0.62)], W, H)).toBeNull();
  });

  test('el rótulo NO está en la página: null (regla 7 — no se inventa)', () => {
    const rect: RectNorm = { x: 0.1, y: 0.2, w: 0.2, h: 0.03 };
    expect(rescatarAnclaPorTexto('ROSTRO AUSENTE', [fila('EN CONCEPTO DE', 0.13, 0.55)], W, H, rect)).toBeNull();
  });

  test('match difuso (no perfecto) no habilita el rescate', () => {
    // `buscarAncla` aceptaría 'EN CONCEPTO DEL' con score ≥ ANCLA_SCORE_MIN; el
    // rescate exige PERFECTO (0,999) porque su única red es la unicidad.
    const rect: RectNorm = { x: 0.1, y: 0.2, w: 0.2, h: 0.03 };
    const lineas = [fila('EN CONCEPTO DEL', 0.13, 0.55)];
    expect(buscarAncla('En concepto de', lineas, W, H, rect)).not.toBeNull();
    expect(rescatarAnclaPorTexto('En concepto de', lineas, W, H, rect)).toBeNull();
  });
});

// ── 2. El faro viaja con el rótulo: forma sí, fotograma no ──────────────────

describe('escalarRescate — la forma del faro acompaña, con techo', () => {
  test('rótulo impreso más angosto: el faro se estrecha igual', () => {
    expect(escalarRescate(0.2, 0.1)).toBeCloseTo(0.5, 6);
  });
  test('medido en el lote: el rótulo llega 1,3× más ancho (#45)', () => {
    expect(escalarRescate(0.2, 0.26)).toBeCloseTo(1.3, 6);
  });
  test('techo RESCATE_ESCALA_MAX en ambos sentidos (si no, la banda se traga al vecino = T4/R11)', () => {
    expect(escalarRescate(0.2, 1)).toBe(RESCATE_ESCALA_MAX);
    expect(escalarRescate(0.2, 0.001)).toBeCloseTo(1 / RESCATE_ESCALA_MAX, 6);
  });
  test('rect degenerado declarado (w/h 0) o no medido: sin escala, solo traslación', () => {
    expect(escalarRescate(0, 0.2)).toBe(1);
    expect(escalarRescate(0.2, 0)).toBe(1);
    expect(escalarRescate(Number.NaN, 0.2)).toBe(1);
  });
});

// ── 3. Contrato: la clave es aditiva, validada y solo en ancla_relacional ──

const BASE_CAMPO = {
  id: 'concepto',
  etiqueta: 'Concepto',
  tipo: 'texto',
  pagina: 1,
  obligatorio: true,
  umbral: 0.8,
  // Finura neutra: x/y = offset, w/h 0 = heredar el candidato.
  zona: { x: 0, y: 0, w: 0, h: 0 },
  estrategia: 'ancla_relacional',
  zona_busqueda: { x: 0.08, y: 0.2, w: 0.86, h: 0.05 },
  ancla: { texto: 'EN CONCEPTO DE', rect: { x: 0.1, y: 0.215, w: 0.2, h: 0.025 } },
  relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
} as const;

function moldeCon(campo: Record<string, unknown>): Record<string, unknown> {
  return {
    version: MOLDE_UNIVERSAL_VERSION,
    tipo: 'universal',
    nombre: 'fixture-rescate',
    tipo_documento: 'recibo',
    campos: [{ ...BASE_CAMPO, ...campo }],
  };
}

describe('contrato del rescate (F3): declarar sin causa no vale', () => {
  test('rescate_ancla válido pasa el contrato y es aditivo', () => {
    const m = moldeCon({ rescate_ancla: { causa: 'el rótulo manda; el faro solo desambigua la columna' } });
    expect(esMoldeUniversal(m)).toBe(true);
    expect(erroresMolde(m)).toEqual([]);
  });
  test('sin `causa` (vacía o ausente) se rechaza: el rescate sin motivo escrito es memoria de documento disfrazada', () => {
    for (const bad of [{}, { causa: '' }, { causa: '   ' }]) {
      const m = moldeCon({ rescate_ancla: bad });
      expect(esMoldeUniversal(m)).toBe(false);
      expect(erroresMolde(m).join(' ')).toContain('rescate_ancla');
    }
  });
  test('`veredicto` fuera del enum se rechaza', () => {
    const m = moldeCon({ rescate_ancla: { causa: 'x', veredicto: 'ok_sin_mas' } });
    expect(esMoldeUniversal(m)).toBe(false);
    expect(erroresMolde(m).join(' ')).toContain('veredicto');
  });
  test('veredicto \'ok_si_corroborado\' es válido (es la autorización explícita de cerrar ok)', () => {
    const m = moldeCon({ rescate_ancla: { causa: 'x', veredicto: 'ok_si_corroborado' } });
    expect(erroresMolde(m)).toEqual([]);
  });
  test('declarado en ancla_relativa se rechaza: fuera del faro no hay nada que rescatar', () => {
    // `ancla_relativa` ya busca en toda la página y no declara `zona_busqueda`, así
    // que la clave sería decorativa (y mentiría sobre lo que hizo el motor).
    const molde = moldeCon({
      rescate_ancla: { causa: 'x' },
      estrategia: 'ancla_relativa',
      zona_busqueda: undefined,
      relacion: undefined,
    });
    expect(esMoldeUniversal(molde)).toBe(false);
    expect(erroresMolde(molde).join(' ')).toContain('ancla_relacional');
  });
  test('sin la clave (todos los moldes publicados hoy) el contrato sigue pasando', () => {
    expect(erroresMolde(moldeCon({}))).toEqual([]);
  });
});

// ── 4. El resolver: bandera, faro efectivo y camino intacto ─────────────────

describe('resolverRectRelacional — el rescate promotado desde ancla_fuera_de_zona', () => {
  const campo = (extra: Record<string, unknown>): CampoUniversal =>
    ({ ...BASE_CAMPO, ...extra } as unknown as CampoUniversal);
  const lineas = [fila('EN CONCEPTO DE', 0.13, 0.55), valor('SERVICIO-4242', 0.6, 0.55)];

  test('sin declarar rescate: fuente referencia + ancla_fuera_de_zona, como v3.4.0', () => {
    // Rótulo DENTRO de la cota del bypass (dy ~0,22): el diagnóstico clásico se
    // levanta y el campo cae al fallback de referencia — sin la clave no hay rescate.
    const cerca = [fila('EN CONCEPTO DE', 0.13, 0.45), valor('SERVICIO-4242', 0.6, 0.45)];
    const r = resolverRectRelacional(campo({}), cerca, W, H);
    expect(r).not.toBeNull();
    expect(r!.fuente).toBe('referencia');
    expect(r!.banderasRelacionales).toContain('ancla_fuera_de_zona');
    expect(r!.banderasRelacionales).not.toContain(BANDERA_RESCATE_ANCLA);
    expect(r!.ancla_solo_textual).toBeFalsy();
  });

  test('declarado: fuente ancla, bandera del rescate y el faro trasladado cubre la fila leída', () => {
    const cerca = [fila('EN CONCEPTO DE', 0.13, 0.45), valor('SERVICIO-4242', 0.6, 0.45)];
    const r = resolverRectRelacional(campo({ rescate_ancla: { causa: 'x' } }), cerca, W, H);
    expect(r!.fuente).toBe('ancla');
    expect(r!.ancla_encontrada).toBe(true);
    expect(r!.ancla_solo_textual).toBe(true);
    expect(r!.banderasRelacionales).toContain('ancla_fuera_de_zona');
    expect(r!.banderasRelacionales).toContain(BANDERA_RESCATE_ANCLA);
    // El rect final es la banda DERECHA del rótulo encontrado, no el hueco declarado
    // en y 0,2: si alguien vuelve a anclar la banda a la posición absoluta, esto cae.
    expect(r!.rect.y).toBeCloseTo((0.45 * H - 18) / H, 3);
    expect(r!.rect.x).toBeGreaterThan(0.25);
  });

  test('el rescate no está acotado por ANCLA_TEXUAL_DESPLAZAMIENTO_MAX (eso es F2d)', () => {
    // MEDIDO: `ancla_fuera_de_zona` solo se levanta si el rótulo fuera del faro sigue
    // dentro de la cota del bypass (0,3), así que promover ESA bandera como
    // desencadenante habría apagado el rescate justo en los corrimientos grandes —
    // que son el caso del escaneo del dueño. El desencadenante real es «el ancla no
    // cayó en el faro»; la bandera queda como diagnóstico.
    const lejos = [fila('EN CONCEPTO DE', 0.13, 0.62), valor('SERVICIO-4242', 0.9, 0.62)];
    const fuera = buscarAncla('EN CONCEPTO DE', lejos, W, H, BASE_CAMPO.ancla.rect);
    // Hay lectura del rótulo pero la posición lo descarta: score < ANCLA_SCORE_MIN.
    expect(fuera).not.toBeNull();
    expect(fuera!.score).toBeLessThan(ANCLA_SCORE_MIN);
    expect(fuera!.solo_textual).toBeFalsy();
    const r = resolverRectRelacional(campo({ rescate_ancla: { causa: 'x' } }), lejos, W, H);
    expect(r!.fuente).toBe('ancla');
    expect(r!.banderasRelacionales).toContain(BANDERA_RESCATE_ANCLA);
    expect(r!.banderasRelacionales).not.toContain('ancla_fuera_de_zona');
  });

  test('rect declarado sin w/h: el faro se traslada sin escalar (no se divide por cero)', () => {
    const c = campo({
      ancla: { texto: 'EN CONCEPTO DE', rect: { x: 0.1, y: 0.215, w: 0, h: 0 } },
      rescate_ancla: { causa: 'x' },
    });
    const r = resolverRectRelacional(c, lineas, W, H);
    expect(r!.fuente).toBe('ancla');
    expect(r!.banderasRelacionales).toContain(BANDERA_RESCATE_ANCLA);
  });

  test('REFUTACIÓN C9 del auditor: banda rescatada que cae en OTRA fila se nominaliza', () => {
    // El error medido: `fecha_pago` cerró `ok` con la fecha de la fila de arriba porque
    // la banda escalada se salió de la fila del rótulo, y la validación de rango —que se
    // alimenta de esa misma banda— lo corroboró. Sin la bandera no hay forma de anular la
    // evidencia aguas abajo, así que la salida de fila tiene que nombrarse AQUÍ.
    const abajo = campo({
      zona_busqueda: { x: 0.08, y: 0.2, w: 0.86, h: 0.15 },
      relacion: { direccion: 'abajo', que: 'zona', orden: 'mas_cercano' },
      rescate_ancla: { causa: 'x', veredicto: 'ok_si_corroborado' },
    });
    const hoja = [fila('EN CONCEPTO DE', 0.13, 0.55), valor('SERVICIO-4242', 0.6, 0.63)];
    const r = resolverRectRelacional(abajo, hoja, W, H);
    expect(r!.fuente).toBe('ancla');
    expect(r!.banderasRelacionales).toContain(BANDERA_RESCATE_ANCLA);
    expect(r!.banderasRelacionales).toContain(BANDERA_RESCATE_FUERA_DE_FILA);
    // La banda quedó a más de media fila de su rótulo: es el vecino, no una lectura propia.
    const centroBanda = r!.rect.y + r!.rect.h / 2;
    expect(Math.abs(centroBanda - 0.55)).toBeGreaterThan(0.75 * (36 / H));
  });

  test('sin salir de fila NO se sobrerrevisa: la banda derecha del rótulo es su propia fila', () => {
    // El caso bueno (el de arriba): el rótulo manda y la banda es su línea. Si esta
    // bandera saltara aquí, el rescate declarado no serviría para nada.
    const cerca = [fila('EN CONCEPTO DE', 0.13, 0.45), valor('SERVICIO-4242', 0.6, 0.45)];
    const r = resolverRectRelacional(campo({ rescate_ancla: { causa: 'x' } }), cerca, W, H);
    expect(r!.banderasRelacionales).toContain(BANDERA_RESCATE_ANCLA);
    expect(r!.banderasRelacionales).not.toContain(BANDERA_RESCATE_FUERA_DE_FILA);
  });

  test('camino normal (ancla dentro del faro): la bandera de fila no aparece nunca', () => {
    // Sin rescate no hay fila que controlar: coste cero para los moldes publicados.
    const dentro = [fila('EN CONCEPTO DE', 0.13, 0.22), valor('SERVICIO-4242', 0.6, 0.22)];
    const r = resolverRectRelacional(campo({}), dentro, W, H);
    expect(r!.fuente).toBe('ancla');
    expect(r!.banderasRelacionales ?? []).not.toContain(BANDERA_RESCATE_FUERA_DE_FILA);
  });
});

// ── 5. El endurecedor: quién puede cerrar ok ───────────────────────────────

function res(p: Partial<ResultadoCampoUniversal>): ResultadoCampoUniversal {
  return {
    id: 'concepto',
    etiqueta: 'Concepto',
    tipo: 'texto',
    pagina: 1,
    estado: 'ok',
    valor: 'SERVICIO-4242 y algo mas para pasar el minimo',
    conf: 0.95,
    rect: { x: 0.3, y: 0.5, w: 0.3, h: 0.04 },
    crop: null,
    crop_dims: null,
    fuente: 'ancla',
    banderas: ['ancla_solo_textual', 'ancla_fuera_de_zona', BANDERA_RESCATE_ANCLA],
    ...p,
  } as unknown as ResultadoCampoUniversal;
}

describe('endurecerFallbackNoVerificado — el rescate no regala un ok', () => {
  const campoCon = (rescate?: unknown): CampoUniversal =>
    ({ ...BASE_CAMPO, rescate_ancla: rescate } as unknown as CampoUniversal);

  test('obligatorio rescatado, veredicto por defecto: requiere_revision y la bandera intacta', () => {
    const r = res({});
    endurecerFallbackNoVerificado(campoCon({ causa: 'x' }), r);
    expect(r.estado).toBe('requiere_revision');
    expect(r.banderas).toContain(BANDERA_RESCATE_ANCLA);
    // Regla 4: se explica con la bandera que produce la revisión, sin duplicarla.
    expect(r.banderas).not.toContain('rescate_no_verificado');
  });

  test('OPCIONAL rescatado: también a revisión (aquí SÍ hay lectura, lo que falta es posición)', () => {
    const r = res({});
    endurecerFallbackNoVerificado({ ...campoCon({ causa: 'x' }), obligatorio: false } as CampoUniversal, r);
    expect(r.estado).toBe('requiere_revision');
  });

  test('sin bandera de rescate el barrido no interviene (cero ruido en documentos completos)', () => {
    const r = res({ banderas: [] });
    endurecerFallbackNoVerificado(campoCon({ causa: 'x' }), r);
    expect(r.estado).toBe('ok');
  });

  test('veredicto ok_si_corroborado declarado: puede cerrar ok CON la bandera visible', () => {
    const r = res({});
    endurecerFallbackNoVerificado(campoCon({ causa: 'x', veredicto: 'ok_si_corroborado' }), r);
    expect(r.estado).toBe('ok');
    expect(r.banderas).toContain(BANDERA_RESCATE_ANCLA);
  });

  test('campo de TINTA rescatado: nunca ok, ni con veredicto autorizado', () => {
    for (const veredicto of [undefined, 'ok_si_corroborado'] as const) {
      const r = res({
        tipo: 'firma',
        valor: 'true',
        banderas: ['ancla_solo_textual', 'forma_sin_caja', BANDERA_RESCATE_ANCLA],
      });
      endurecerFallbackNoVerificado({ ...campoCon(veredicto ? { causa: 'x', veredicto } : { causa: 'x' }), tipo: 'firma' } as CampoUniversal, r);
      expect(r.estado).toBe('requiere_revision');
      expect(r.banderas).toContain('ancla_sin_geometria');
    }
  });
});

// ── 5b. `ok_si_corroborado` significa CORROBORADO, no «autorizado a cerrar» ────
//
// El caso que lo motivó es medido, no hipotético: sobre el sidecar real `pag-01` del
// dueño, con un molde que declaraba `veredicto:'ok_si_corroborado'`, `forma_pago` cerró
// `ok` a conf 0,96 con «05/12/2026» — el valor de `fecha_pago`, porque la banda escalada
// del rescate cayó en la fila de al lado. Regla 7: un `ok` así es un dato inventado.

describe('endurecerRescateSinCorroborar — la autorización no sustituye la evidencia', () => {
  test('rescate autorizado pero sin corroboración: requiere_revision y la lectura intacta', () => {
    const r = res({});
    expect(endurecerRescateSinCorroborar([r], new Set())).toBe(1);
    expect(r.estado).toBe('requiere_revision');
    expect(r.banderas).toContain('rescate_sin_corroborar');
    expect(r.banderas).toContain(BANDERA_RESCATE_ANCLA);
    // Se revisa, no se pierde: el valor leído sigue siendo lo que dice el papel.
    expect(r.valor).toContain('SERVICIO-4242');
  });

  test('corroborado por un respaldo del molde (respaldo_corroborado): el ok se mantiene', () => {
    const r = res({ banderas: [BANDERA_RESCATE_ANCLA, 'respaldo_corroborado'] });
    expect(endurecerRescateSinCorroborar([r], new Set())).toBe(0);
    expect(r.estado).toBe('ok');
    expect(r.banderas).not.toContain('rescate_sin_corroborar');
  });

  test('corroborado por una validación que cerró ok===true: el ok se mantiene', () => {
    const r = res({});
    expect(endurecerRescateSinCorroborar([r], new Set(['concepto']))).toBe(0);
    expect(r.estado).toBe('ok');
  });

  test('REFUTACIÓN C9: con la banda fuera de la fila, la corroboración queda anulada', () => {
    // Lo que el auditor logró refutar: `fecha_pago` en papel sintético cerró `ok` con la
    // fecha de EMISIÓN porque la validación de rango se alimenta de la misma banda que se
    // quiso rescatar. No es evidencia independiente: anula las dos vías.
    const conRespaldo = res({
      banderas: [BANDERA_RESCATE_ANCLA, BANDERA_RESCATE_FUERA_DE_FILA, 'respaldo_corroborado'],
    });
    const conValidacion = res({
      id: 'fecha_pago',
      banderas: [BANDERA_RESCATE_ANCLA, BANDERA_RESCATE_FUERA_DE_FILA],
    });
    expect(endurecerRescateSinCorroborar([conRespaldo, conValidacion], new Set(['fecha_pago']))).toBe(2);
    expect(conRespaldo.estado).toBe('requiere_revision');
    expect(conValidacion.estado).toBe('requiere_revision');
    // Regla 7: se revisa con lo que dice el papel, no se descarta la lectura.
    expect(conValidacion.valor).toContain('SERVICIO-4242');
    expect(conValidacion.banderas).toContain('rescate_sin_corroborar');
  });

  test('INARIANTE: sin la bandera de rescate el barrido no toca nada (coste cero hoy)', () => {
    const limpia = res({ banderas: ['ancla_solo_textual'] });
    const tinta = res({ id: 'firma', tipo: 'firma', banderas: [] });
    expect(endurecerRescateSinCorroborar([limpia, tinta], new Set())).toBe(0);
    expect(limpia.estado).toBe('ok');
    expect(tinta.banderas).toEqual([]);
  });
});

// ── 6. INTEGRACIÓN: el motor completo sobre una hoja sintética ──────────────
//
// La hoja está dibujada a PROPÓSITO desplazada: todos los rótulos viven lejos del faro
// declarado (como el escaneo plano del dueño contra el molde calibrado con fotos).
// `sin_declarar` tiene idéntica geometría que `concepto` pero NO declaró el rescate:
// es la prueba de que la puerta sigue cerrada por defecto. `ausente` planta la regla 7.

const HOJA: LineaOcr[] = [
  fila('ENCABEZADO SINTETICO', 0.1, 0.06),
  // El desambiguador de `fecha_emision` vive en la posición DECLARADA de su rótulo
  // (fuera de la banda de lectura, para que el fixture no lea un rótulo por dato),
  // no junto al único 'Fecha:' de la hoja (que es el de pago): el rescate debe caer.
  fila('DE EMISION', 0.3, 0.175),
  // concepto: rótulo único en la fila 0,55 + valor a la derecha.
  fila('EN CONCEPTO DE', 0.13, 0.55),
  valor('SERVICIO-4242', 0.6, 0.55),
  // sin_declarar: mismo patrón, sin clave declarada.
  fila('SIN DECLARAR', 0.13, 0.62),
  valor('VALOR-SINRESCATE', 0.6, 0.62),
  // repetido: dos apariciones perfectas demasiado juntas en x (ambas en la columna
  // esperada) → ambigüedad real, no se elige.
  fila('DUPLICADO AQUI', 0.1, 0.4),
  fila('DUPLICADO AQUI', 0.13, 0.44),
  // columna: dos apariciones, una sola en la columna esperada → sí rescata.
  fila('COLUMNAS UNO', 0.1, 0.34),
  fila('COLUMNAS UNO', 0.62, 0.84),
  valor('VALOR-COLUMNA', 0.45, 0.34),
  // fecha: el único 'Fecha:' de la hoja es el de PAGO (el caso medido A-01).
  fila('Fecha: de pago', 0.5, 0.7),
  // forma de pago: rótulo único, valor en la misma fila.
  fila('FORMA DE PAGO', 0.1, 0.76),
  valor('TRANSFERENCIA-01', 0.6, 0.76),
  // firma: rótulo de tinta fuera del faro, sin caja encima.
  fila('FIRMA RECIBI', 0.1, 0.9),
];

function camposDe(rescate: Record<string, unknown> | undefined): Record<string, unknown>[] {
  const r = (extra: Record<string, unknown>) =>
    ({
      umbral: 0.8,
      zona: { x: 0, y: 0, w: 0, h: 0 },
      ...extra,
      // `sin_declarar` es EL CONTROL: nunca lleva la clave, ni en el molde estricto
      // ni en el autorizado (es lo que prueba que la puerta sigue cerrada por defecto).
      ...(rescate && extra.id !== 'sin_declarar' ? { rescate_ancla: rescate } : {}),
    });
  return [
    r({
      id: 'concepto',
      etiqueta: 'Concepto',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.2, w: 0.86, h: 0.05 },
      ancla: { texto: 'EN CONCEPTO DE', rect: { x: 0.1, y: 0.215, w: 0.2, h: 0.025 } },
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
    }),
    r({
      id: 'sin_declarar',
      etiqueta: 'Sin declarar',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.24, w: 0.86, h: 0.05 },
      ancla: { texto: 'SIN DECLARAR', rect: { x: 0.1, y: 0.255, w: 0.2, h: 0.025 } },
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
      rescate_ancla: undefined,
    }),
    r({
      id: 'repetido',
      etiqueta: 'Repetido',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.5, w: 0.86, h: 0.05 },
      ancla: { texto: 'DUPLICADO AQUI', rect: { x: 0.1, y: 0.515, w: 0.2, h: 0.025 } },
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
    }),
    r({
      id: 'columna',
      etiqueta: 'Columna',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.6, w: 0.5, h: 0.05 },
      ancla: { texto: 'COLUMNAS UNO', rect: { x: 0.1, y: 0.615, w: 0.2, h: 0.025 } },
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
    }),
    r({
      id: 'fecha_emision',
      etiqueta: 'Fecha de emision',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.1, w: 0.5, h: 0.06 },
      ancla: { texto: 'Fecha:', rect: { x: 0.1, y: 0.12, w: 0.12, h: 0.025 } },
      desambiguadores: ['DE EMISION'],
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
    }),
    r({
      id: 'forma_pago',
      etiqueta: 'Forma de pago',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.44, w: 0.86, h: 0.05 },
      ancla: { texto: 'FORMA DE PAGO', rect: { x: 0.1, y: 0.455, w: 0.22, h: 0.025 } },
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
    }),
    r({
      id: 'ausente',
      etiqueta: 'Rotulo ausente',
      tipo: 'texto',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      // Faro y banda de lectura sobre espacio EN BLANCO de la hoja sintética: si el
      // motor inventara, aquí es donde se vería.
      zona_busqueda: { x: 0.08, y: 0.94, w: 0.4, h: 0.03 },
      ancla: { texto: 'ROSTRO QUE NO EXISTE', rect: { x: 0.1, y: 0.95, w: 0.2, h: 0.02 } },
      relacion: { direccion: 'derecha', que: 'zona', orden: 'mas_cercano' },
    }),
    r({
      id: 'firma_recibi',
      etiqueta: 'Firma recibi',
      tipo: 'firma',
      pagina: 1,
      obligatorio: true,
      estrategia: 'ancla_relacional',
      zona_busqueda: { x: 0.08, y: 0.66, w: 0.4, h: 0.1 },
      ancla: { texto: 'FIRMA RECIBI', rect: { x: 0.1, y: 0.72, w: 0.2, h: 0.025 } },
      relacion: { direccion: 'arriba', que: 'zona', orden: 'mas_cercano' },
    }),
  ];
}

const desmontar = montarDomFalso();
beforeAll(() => desmontar);
afterAll(() => desmontar());

configurarProveedorOcr({
  ocrLines: async () => ({ lines: HOJA, conf: 0.94 }),
  ocrTextoUnico: async () => ({ texto: '', conf: null }),
});

async function correr(rescate?: Record<string, unknown>): Promise<Record<string, ResultadoCampoUniversal>> {
  const molde = {
    version: MOLDE_UNIVERSAL_VERSION,
    tipo_documento: 'recibo',
    campos: camposDe(rescate),
  } as unknown as MoldeUniversal;
  const out = await evaluarDocumentoUniversal([comoCanvas(lienzo(W, H, 250))], molde, 'fixture-rescate.png', undefined, 0, {
    previews: false,
    arnes: false,
  });
  const map: Record<string, ResultadoCampoUniversal> = {};
  for (const c of out.paginas[0].campos) map[c.id] = c;
  return map;
}

let estricto: Record<string, ResultadoCampoUniversal>;
let autorizado: Record<string, ResultadoCampoUniversal>;

describe('motor completo — el rescate levanta su bandera y su revisión', () => {
  test('veredicto por defecto: los campos rescatados van a revisión con su bandera', async () => {
    estricto = await correr({ causa: 'el rótulo manda, el faro solo desambigua' });
    const rescatados = Object.values(estricto).filter((c) => c.banderas.includes(BANDERA_RESCATE_ANCLA));
    // `columna` entra por el desempate de columna; `repetido`, `fecha_emision`,
    // `ausente` y `sin_declarar` quedan FUERA (ambigüedad, desambiguador huérfano,
    // rótulo inexistente y clave no declarada, respectivamente).
    expect(rescatados.map((c) => c.id).sort()).toEqual(['columna', 'concepto', 'firma_recibi', 'forma_pago']);
    for (const c of rescatados) {
      expect(c.estado).not.toBe('ok');
      expect(c.fuente).toBe('ancla');
      // Regla 4: la revisión llega explicada por la ausencia de geometría declarada.
      expect(c.banderas).toContain('ancla_solo_textual');
    }
    // Con lectura en la banda ⇒ revisión (no vacío): el valor es lo que dice el papel.
    for (const id of ['concepto', 'forma_pago', 'columna']) {
      expect(estricto[id].estado).toBe('requiere_revision');
    }
    expect(estricto.concepto.valor).toContain('SERVICIO-4242');
    expect(estricto.forma_pago.valor).toContain('TRANSFERENCIA-01');
    expect(estricto.columna.valor).toContain('VALOR-COLUMNA');
  }, 60_000);

  test('INARIANTE: ningún campo rescatado sale ok con el veredicto por defecto', () => {
    const sucios = Object.values(estricto).filter((c) => c.estado === 'ok' && c.banderas.includes(BANDERA_RESCATE_ANCLA));
    expect(sucios.map((c) => c.id)).toEqual([]);
  });

  test('el diagnóstico ancla_fuera_de_zona sigue vivo y no es la condición del rescate', () => {
    // `concepto` está a dy ~0,32 (fuera de la cota del bypass): se rescata SIN
    // `ancla_fuera_de_zona`. `repetido` está a dy ~0,19: levanta el diagnóstico y NO
    // se rescata (dos apariciones en la columna esperada). Si alguien vuelve a usar la
    // bandera como desencadenante, la primera aserción se cae.
    expect(estricto.concepto.banderas).toContain(BANDERA_RESCATE_ANCLA);
    expect(estricto.concepto.banderas).not.toContain('ancla_fuera_de_zona');
    expect(estricto.repetido.banderas).toContain('ancla_fuera_de_zona');
    expect(estricto.repetido.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
  });

  test('caso plantado (regla 7): rótulo ausente ⇒ sin bandera y SIN dato inventado', () => {
    const a = estricto.ausente;
    expect(a.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
    expect(a.estado).not.toBe('ok');
    expect(a.valor ?? '').toBe('');
  });

  test('ambigüedad real (dos apariciones en la columna esperada) no se resuelve en silencio', () => {
    const r = estricto.repetido;
    expect(r.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
    expect(r.fuente).toBe('referencia');
    expect(r.valor ?? '').toBe('');
  });

  test('desambiguador que no acompaña al hit: el rescate se rechaza (el fecha_emision medido en A-01)', () => {
    const f = estricto.fecha_emision;
    expect(f.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
    // El único 'Fecha:' de la hoja es el de PAGO: afirmarlo sería el falso positivo
    // que el dueño midió en la foto A-01 (ancla rescatada en la banda equivocada).
    expect(f.valor ?? '').not.toContain('pago');
  });

  test('campo sin la clave declarada: puerta cerrada, cero recuperación', () => {
    const s = estricto.sin_declarar;
    expect(s.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
    expect(s.fuente).toBe('referencia');
    expect(s.valor ?? '').not.toContain('VALOR-SINRESCATE');
  });

  test('veredicto ok_si_corroborado SIN respaldo ni validación: no hay ok (el nombre obliga)', async () => {
    // El fixture no declara `validaciones` ni `respaldos`: nada corrobora la posición del
    // valor rescatado, así que la autorización del molde NO basta para cerrar `ok`. Este
    // es el falso positivo medido en `pag-01` (`forma_pago` = la fecha de la fila vecina).
    autorizado = await correr({ causa: 'x', veredicto: 'ok_si_corroborado' });
    expect(autorizado.concepto.estado).toBe('requiere_revision');
    expect(autorizado.concepto.banderas).toContain(BANDERA_RESCATE_ANCLA);
    expect(autorizado.concepto.banderas).toContain('rescate_sin_corroborar');
    // El desempate por columna hereda la autorización y también exige corroboración.
    expect(autorizado.columna.banderas).toContain('rescate_sin_corroborar');
    // La lectura NO se descarta: va a revisión con el valor que dice el papel.
    expect(autorizado.concepto.valor).toContain('SERVICIO-4242');
    expect(autorizado.columna.valor).toContain('VALOR-COLUMNA');
    // Un campo de TINTA jamás cierra ok por este camino: su veredicto ES geometría.
    expect(autorizado.firma_recibi.estado).not.toBe('ok');
    expect(autorizado.firma_recibi.banderas).toContain(BANDERA_RESCATE_ANCLA);
    // Y los casos honestos siguen honestos con la autorización puesta.
    expect(autorizado.ausente.valor ?? '').toBe('');
    expect(autorizado.repetido.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
    expect(autorizado.sin_declarar.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
    expect(autorizado.fecha_emision.banderas).not.toContain(BANDERA_RESCATE_ANCLA);
  }, 60_000);

  test('INARIANTE: con el veredicto autorizado tampoco sale un ok sin corroborar', () => {
    const falsos = Object.values(autorizado).filter(
      (c) => c.estado === 'ok' && c.banderas.includes(BANDERA_RESCATE_ANCLA),
    );
    expect(falsos.map((c) => c.id)).toEqual([]);
  });
});

// ── 4. Bypass por FILA (2026-12-08): el wrap mueve la x, no la fila ────────
//
// Medido en el recibo recalibrado: «empresa» se imprime dos veces (emisor y
// receptor) y su x cambia con la variante — 0.16 cuando el rótulo abre línea,
// 0.78 cuando la misma fila va en una sola línea OCR —. La columna no puede
// desempatar; la FILA del formulario sí. Valores SINTÉTICOS (regla 6).

describe('buscarAncla — desempate por FILA cuando la columna no distingue', () => {
  const ANCLA_EMPRESA: RectNorm = {
    x: 0.136,
    y: 0.2954369682907966,
    w: 0.056,
    h: 0.016241299303944315,
  };

  test('rótulo al final de la fila (variante recortada): acepta el único perfecto de su fila', () => {
    // Emisor en SU fila (y 0.221) y receptor en la suya (y 0.301); ambas x lejos.
    const emisor = valor('EMPRESA', 0.74, 0.221);
    const receptor = valor('EMPRESA', 0.778, 0.301);
    const hit = buscarAncla('empresa', [emisor, receptor], W, H, ANCLA_EMPRESA);
    expect(hit).not.toBeNull();
    expect(hit!.solo_textual).toBe(true);
    expect(hit!.score).toBe(1);
    // El hit es la aparición del RECEPTOR (su fila), no la del emisor.
    expect(hit!.rect.y + hit!.rect.h / 2).toBeCloseTo(0.301, 6);
    expect(hit!.rect.x + hit!.rect.w / 2).toBeCloseTo(0.778, 6);
  });

  test('rótulo abriendo línea (variante impresa): el de su fila y columna gana por score', () => {
    const emisor = valor('EMPRESA', 0.734, 0.23);
    const receptor = valor('EMPRESA', 0.161, 0.312);
    const hit = buscarAncla('empresa', [emisor, receptor], W, H, ANCLA_EMPRESA);
    expect(hit).not.toBeNull();
    // dx/dy mínimos: alcanza el corte del llamador sin necesidad de bypass.
    expect(hit!.rect.x + hit!.rect.w / 2).toBeCloseTo(0.161, 6);
    expect(hit!.score).toBeGreaterThanOrEqual(ANCLA_SCORE_MIN);
  });

  test('DOS perfectos en la MISMA fila: sigue ambiguo (jamás pick silencioso)', () => {
    const a = valor('EMPRESA', 0.3, 0.301);
    const b = valor('EMPRESA', 0.778, 0.301);
    const hit = buscarAncla('empresa', [a, b], W, H, ANCLA_EMPRESA);
    // Devuelve el mejor por score como siempre, pero SIN conceder el bypass…
    expect(hit).not.toBeNull();
    expect(hit!.solo_textual).toBeUndefined();
    // …y su score no alcanza el corte del llamador: cae a referencia.
    expect(hit!.score).toBeLessThan(ANCLA_SCORE_MIN);
  });

  test('un único perfecto fuera de la banda de fila no gana el bypass', () => {
    const emisor = valor('EMPRESA', 0.74, 0.221); // |dy| ≈ 0.082 > banda
    expect(Math.abs(0.221 - (ANCLA_EMPRESA.y + ANCLA_EMPRESA.h / 2))).toBeGreaterThan(ANCLA_FILA_DY_MAX);
    const hit = buscarAncla('empresa', [emisor], W, H, ANCLA_EMPRESA);
    expect(hit).not.toBeNull();
    expect(hit!.solo_textual).toBeUndefined();
    expect(hit!.score).toBeLessThan(ANCLA_SCORE_MIN);
  });
});
