/// <reference types="bun-types" />
// VOTOS CONSTRUÍDOS DESDE LAS ANCLAS DECLARADAS (orden del dueño, 2026-12-03).
//
// «Esos datos que votan son variables… debemos fijarnos y que voten las "anclas"
// de cada documento, cambia eso y lo comprobamos con datos variables para saber
// si lo hiciste bien.»
//
// El experimento que cierra el asunto está al final (`cero memoria`): dos fotos
// del MISMO formato con distinto contenido. Con el empaquetador crudo de palabras
// los pares de votos cambian —la geometría dependía del papel—; con los votos
// construidos desde `vocabDeRotulos` son idénticos.
//
// Ejecutar desde packages/scanner-core: bun test molde/votos-ref-anclas.test.ts

import { describe, expect, test } from 'bun:test';
import {
  ARNES_REF_MAX,
  buscarAncla,
  resolverRectCampo,
  vocabDeRotulos,
  votosAnclasRef,
  votosDeArnés,
  votosDesdeOcrRef,
  votosDesdeReferencia,
  votosRefDelMolde,
} from './universal-engine';
import { normalizarSimbolo } from './texto';
import type { CampoUniversal, MoldeUniversal } from './universal-types';
import type { LineaOcr, PalabraOcr } from './ocr-tipos';

const W = 1200;
const H = 1600;

/** Una línea OCR: `texto` empezando en `x0`, con una palabra por token de 90 px. */
function linea(texto: string, x0: number, y: number): LineaOcr {
  const pals = texto.split(' ');
  const palabras: PalabraOcr[] = pals.map((t, i) => ({
    texto: t,
    conf: 0.95,
    bbox: [x0 + i * 90, y - 13, x0 + (i + 1) * 90, y + 13],
  }));
  return { texto, bbox: [x0, y - 13, x0 + pals.length * 90, y + 13], palabras };
}

test('la banda de firma sigue la escala, el giro y el desplazamiento medidos en tres rótulos', () => {
  const rotulos = [['Origen', 200, 300], ['Destino', 800, 350], ['Importe', 300, 1100]] as const;
  const anclas = rotulos.map(([texto, x, y]) => ({
    texto, rect: { x: x/W, y: y/H, w: 90/W, h: 26/H },
    zona: { x: (500-x)/W, y: (1200-y)/H, w: 300/W, h: 80/H },
  }));
  const campo: CampoUniversal = {
    id: 'rubrica', etiqueta: 'Rúbrica', pagina: 1, obligatorio: true, tipo: 'firma',
    estrategia: 'ancla_relativa', ancla: anclas[0], anclas, zona: anclas[0].zona,
  };
  for (const [a,b,dx,dy] of [[1,0,0,0],[0.94,0.04,35,15],[1.06,-0.03,-25,-40]]) {
    const lineas = rotulos.map(([texto,x,y]) => linea(texto, a*x-b*y+dx, b*x+a*y+dy+13));
    const r = resolverRectCampo(campo, lineas, W, H);
    expect(r?.ancla_consensuada).toBe(true);
    expect(r!.rect.x*W).toBeCloseTo(a*500-b*1200+dx-Math.max(0,b*80), 4);
    expect(r!.rect.y*H).toBeCloseTo(b*500+a*1200+dy+Math.min(0,b*300), 4);
    expect(r!.rect.w*W).toBeCloseTo(a*300+Math.abs(b)*80, 4);
  }
  expect(resolverRectCampo(campo, [], W, H)?.ancla_encontrada).not.toBe(true);
});

// --- La hoja de referencia de Studio: el recibo YA IMPRESO CON DATOS ----------
// Es exactamente el caso que hizo el daño: una hoja legible cuyo OCR contiene el
// texto fijo del formato Y el contenido de un documento concreto.
const ROTULOS = [
  { texto: 'RECIBO DE PAGO', x0: 480, y: 60 },
  { texto: 'Numero de recibo', x0: 640, y: 140 },
  { texto: 'Recibi de', x0: 120, y: 300 },
  { texto: 'La suma de', x0: 120, y: 520 },
  { texto: 'Forma de pago', x0: 120, y: 1180 },
  { texto: 'Lugar y fecha', x0: 120, y: 1240 },
  // El par de firmas imprime la misma palabra dos veces: ninguna de las dos
  // anclas puede afirmar DÓNDE está la izquierda.
  { texto: 'Firma', x0: 200, y: 1400 },
];

const hojaReferencia = {
  dims: { w: W, h: H },
  lineas: [
    ...ROTULOS.map((r) => linea(r.texto, r.x0, r.y)),
    linea('Firma', 800, 1400),
    linea('R-0001', 1000, 140),
    linea('Doña Fulana De Tal', 330, 300),
    linea('4.321,00', 330, 520),
    linea('Giro', 450, 1180),
    linea('04/04/2044', 450, 1240),
  ],
};

// --- El molde: SOLO declara rótulos del formato --------------------------------
const anclaDe = (texto: string, id = texto): CampoUniversal =>
  ({ id, etiqueta: id, pagina: 1, ancla: { texto } }) as CampoUniversal;

const molde = {
  tipo: 'universal',
  version: '3.4.0',
  nombre: 'recibo',
  campos: [
    ...ROTULOS.map((r) => anclaDe(r.texto, r.texto)),
    // Etiqueta de UI que la plantilla NO imprime: no puede votar.
    { id: 'datos_entrega', etiqueta: 'Quién entrega', pagina: 1, ancla: { texto: 'Entrega efectuada por' } } as CampoUniversal,
  ],
  identificacion: { anclas: [{ texto: 'RECIBO DE PAGO' }], minimo: 1, pagina: 1 },
} as unknown as MoldeUniversal;

describe('votosAnclasRef: el voto es un rótulo declarado, la posición la mide el OCR', () => {
  const votos = votosAnclasRef(molde, 1, hojaReferencia);

  test('todo texto votado está en el vocabulario declarado del molde', async () => {
    const { vocabDeRotulos } = await import('./universal-engine');
    const autorizadas = new Set(vocabDeRotulos(molde, 1).map((t) => t.toLowerCase()));
    for (const v of votos) expect(autorizadas.has(v.texto.toLowerCase())).toBe(true);
  });

  test('no entra NINGÚN dato del papel: ni nombres, ni importes, ni fechas, ni IBAN', () => {
    const prohibido = ['Doña', 'Fulana', 'Tal', '4.321,00', 'Giro', 'R-0001', '04/04/2044'];
    for (const v of votos) expect(prohibido).not.toContain(v.texto);
  });

  test('los rótulos señalados por construcción votan con peso fuerte', () => {
    expect(votos.length).toBeGreaterThan(0);
    for (const v of votos) expect(v.senalada).toBe(true);
  });

  test('un rótulo declarado que la plantilla no imprime no vota', () => {
    expect(votos.map((v) => v.texto)).not.toContain('Entrega efectuada por');
  });

  test('la posición viene del OCR de la referencia, no de un rect dibujado', () => {
    // 'RECIBO DE PAGO' se imprime de x=480 a x=750 sobre 1200 px ⇒ centro 0,5125.
    const hit = votos.find((v) => v.texto === 'RECIBO DE PAGO');
    expect(hit).toBeTruthy();
    expect(hit!.x).toBeCloseTo((480 + 480 + 3 * 90) / 2 / W, 3);
    expect(hit!.y).toBeCloseTo(60 / H, 3);
  });

  test('variantes del mismo rótulo impreso colapsan en un solo voto', () => {
    const conVariantes = {
      ...molde,
      campos: [anclaDe('Forma de pago', 'forma_pago')],
      identificacion: {
        anclas: [{ texto: 'Forma de pago', variantes: ['Forma del pago'] }],
        minimo: 1,
        pagina: 1,
      },
    } as unknown as MoldeUniversal;
    const v = votosAnclasRef(conVariantes, 1, hojaReferencia);
    expect(v.filter((x) => /pago$/i.test(x.texto))).toHaveLength(1);
  });

  test('un rótulo impreso dos veces en la hoja no vota: ninguna posición es suya', () => {
    // «Firma» sale dos veces (una por firma): elegir una al azar pondría peso
    // fuerte sobre una posición que la hoja no afirma.
    expect(votos.map((v) => v.texto)).not.toContain('Firma');
    expect(votos.some((v) => Math.abs(v.y - 1400 / H) < 0.01)).toBe(false);
  });

  test('la línea física vota una vez, con el rótulo más específico', () => {
    // «La suma de» y su ancla de respaldo «suma de» están en la misma línea impresa.
    const conRespaldo = {
      ...molde,
      campos: [anclaDe('La suma de', 'c_suma'), anclaDe('suma de', 'c_suma_corta')],
      identificacion: { anclas: [], minimo: 1, pagina: 1 },
    } as unknown as MoldeUniversal;
    const v = votosAnclasRef(conRespaldo, 1, hojaReferencia);
    expect(v.map((x) => x.texto)).toEqual(['La suma de']);
  });

  test('un rótulo que solo casaba por fuzzing no vota (patrón P1: la etiqueta vecina)', () => {
    // Medido en la referencia real: «Recibo:», «N.º de recibo» y «N.9 Recibo»
    // superaban el umbral difuso de `buscarAncla` y caían los tres sobre el título
    // «RECIBO DE PAGO». Aquí la búsqueda es exacta palabra a palabra.
    const fantasma = {
      ...molde,
      campos: [anclaDe('Recibi del', 'c_recibi_del'), anclaDe('Recibo:', 'c_recibo_corto')],
      identificacion: { anclas: [{ texto: 'Recibo del pago' }], minimo: 1, pagina: 1 },
    } as unknown as MoldeUniversal;
    expect(votosAnclasRef(fantasma, 1, hojaReferencia)).toEqual([]);
  });
});

describe('cero memoria — datos variables (la prueba que pidió el dueño)', () => {
  // Dos fotos del MISMO formato: idéntica impresión, distinto contenido.
  const foto = (datos: string[]): { lineas: LineaOcr[] } => ({
    lineas: [
      ...ROTULOS.map((r) => linea(r.texto, r.x0, r.y)),
      linea('Firma', 800, 1400),
      ...datos.map((d, i) => linea(d, [1000, 330, 330, 450, 450][i], [140, 300, 520, 1180, 1240][i])),
    ],
  });
  const fotoA = foto(['R-0001', 'Doña Fulana De Tal', 'novecientos', 'Giro', 'abril']);
  const fotoB = foto(['R-0009', 'Don Menganito Perez', 'ochocientos', 'Efectivo', '2044']);

  test('con el empaquetador CRUDO de palabras, los datos cambian la geometría', () => {
    // Este es el camino prohibido, y así queda fijado el porqué: los nombres y las
    // fechas del papel entran como votos y el afín se ajusta con ellos.
    const crudos = votosDesdeOcrRef({ ...hojaReferencia, señaladas: [] });
    const a = votosDesdeReferencia(crudos, fotoA.lineas, W, H);
    const b = votosDesdeReferencia(crudos, fotoB.lineas, W, H);
    expect(a.length).toBeGreaterThan(0);
    expect(a).not.toEqual(b);
  });

  test('con votos de anclas, dos documentos con otros datos dan los MISMOS pares', () => {
    const anclas = votosAnclasRef(molde, 1, hojaReferencia);
    const a = votosDesdeReferencia(anclas, fotoA.lineas, W, H);
    const b = votosDesdeReferencia(anclas, fotoB.lineas, W, H);
    expect(a.length).toBeGreaterThan(3);
    expect(a).toEqual(b);
  });

  test('un rótulo único en la hoja pero duplicado en la foto no empareja', () => {
    // Regla del lado foto, intacta: «n === 1» sigue siendo condición de voto.
    const hoja = { dims: { w: W, h: H }, lineas: [linea('Firma del recibidor', 200, 1400)] };
    const m = {
      ...molde,
      campos: [anclaDe('Firma del recibidor', 'firma_x')],
      identificacion: { anclas: [], minimo: 1, pagina: 1 },
    } as unknown as MoldeUniversal;
    const anclas = votosAnclasRef(m, 1, hoja);
    expect(anclas).toHaveLength(1);
    const foto = [linea('Firma del recibidor', 200, 1400), linea('Firma del recibidor', 800, 1400)];
    expect(votosDesdeReferencia(anclas, foto, W, H)).toEqual([]);
  });

  test('un molde ajeno que traiga el paquete crudo no consigue votar datos', () => {
    // La puerta de verdad: `votosRefDelMolde` sobre un `paginasRef` tal cual llega
    // de un molde autorado antes del filtro. Del centenar de palabras del papel
    // sobreviven los rótulos, y esos votos no dependen del contenido.
    const crudos = votosDesdeOcrRef({ ...hojaReferencia, señaladas: [] });
    expect(crudos.length).toBeGreaterThan(20);
    const conPaqueteCrudo = {
      ...molde,
      paginasRef: [{ pagina: 1, imagen: '/api/upload/abc.png', votosRef: crudos }],
    } as unknown as MoldeUniversal;
    const admitidos = votosRefDelMolde(conPaqueteCrudo, 1) ?? [];
    expect(admitidos.length).toBeLessThan(crudos.length);
    expect(admitidos.map((v) => v.texto)).not.toContain('4.321,00');
    expect(admitidos.map((v) => v.texto)).not.toContain('Doña');
    expect(
      votosDesdeReferencia(admitidos, fotoA.lineas, W, H),
    ).toEqual(
      votosDesdeReferencia(admitidos, fotoB.lineas, W, H),
    );
  });

  test('el host tampoco puede inyectar el papel por `refPaginas`', () => {
    // `opts.refPaginas` tenía prioridad sobre el JSON y entraba crudo: por ahí se
    // saltaba la regla 6 sin tocar el molde. Ahora pasa por la misma admisión.
    const crudos = votosDesdeOcrRef({ ...hojaReferencia, señaladas: [] });
    const declarados = new Set(vocabDeRotulos(molde, 1).map(normalizarSimbolo));
    const soloPapel = crudos.filter((c) => !declarados.has(normalizarSimbolo(c.texto)));
    expect(soloPapel.length).toBeGreaterThan(6);
    expect(soloPapel.map((v) => v.texto)).toContain('4.321,00');
    expect(votosDeArnés(molde, 1, soloPapel)).toBeNull();
    // Un paquete MIXTO pierde el papel y conserva exactamente los rótulos.
    const limpio = votosAnclasRef(molde, 1, hojaReferencia);
    expect(votosDeArnés(molde, 1, [...limpio, ...soloPapel])).toEqual(limpio);
    expect(votosDesdeReferencia(limpio, fotoA.lineas, W, H)).toEqual(
      votosDesdeReferencia(limpio, fotoB.lineas, W, H),
    );
  });

  test('el cupo de votos no abandona el tercio inferior de la hoja', () => {
    // Con más rótulos que `ARNES_REF_MAX`, cortar por orden de línea dejaba fuera
    // las firmas: el muestreo es con paso uniforme, así que entran la primera y la
    // última línea declarada.
    const densos = Array.from({ length: ARNES_REF_MAX + 8 }, (_, i) => ({
      texto: `Rotulo numero ${i + 1}`,
      x0: 120,
      y: 60 + i * 40,
    }));
    const hojaDensa = { dims: { w: W, h: H }, lineas: densos.map((r) => linea(r.texto, r.x0, r.y)) };
    const moldeDenso = {
      ...molde,
      campos: densos.map((r) => anclaDe(r.texto, r.texto)),
      identificacion: { anclas: [], minimo: 1, pagina: 1 },
    } as unknown as MoldeUniversal;
    const v = votosAnclasRef(moldeDenso, 1, hojaDensa);
    expect(v).toHaveLength(ARNES_REF_MAX);
    expect(v.map((x) => x.texto)).toContain(densos[0].texto);
    expect(v.map((x) => x.texto)).toContain(densos[densos.length - 1].texto);
  });
});

describe('buscarAncla sobre la referencia: el umbral manda', () => {
  test('un rótulo que no está impreso no devuelve hit', () => {
    expect(buscarAncla('Sello del registro', hojaReferencia.lineas, W, H)).toBeNull();
  });
});
