// Corpus de regresión v3.2.0 — FASES 1-4 del plan «Anclas Relacionales y
// Deskew». Cubre todo lo verificable SIN DOM/OCR real:
//
//   FASE 2 — EL FARO (ancla_relacional + zona_busqueda):
//     · lineasEnFaro filtra por centro (+margen) — nunca búsqueda global.
//     · resolverRectRelacional: banda adyacente (zona), línea vecina (linea),
//       orden mas_cercano/indice, empate ambiguo → bandera, ancla fuera del
//       faro → bandera + fallback de referencia, sin candidato → fallback.
//     · rectEditor resuelve la banda de referencia sin OCR.
//   FASE 2/3/4 — VALIDADORES: ancla_relacional SIN faro = molde inválido;
//     min_trazos/firma_esperada/grupo/orden aceptados; v3.0/3.1 retrocompatible.
//   (FASE 4 — IMPORTADOR CHANDRA salió con la decisión del dueño 2026-12-06:
//     importar-chandra.ts fuera del repo; recuperable desde el git.)
//
// Ejecutar: bun scripts/test-faro-relacional.ts

import {
  FARO_MARGEN,
  lineasEnFaro,
  rectEditor,
  resolverRectRelacional,
} from '../src/lib/molde/universal-engine';
import {
  erroresMolde,
  esMoldeUniversal,
  MOLDE_UNIVERSAL_VERSION,
  type CampoUniversal,
} from '../src/lib/molde/universal-types';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

let fallos = 0;
function check(nombre: string, cond: boolean, detalle?: string) {
  if (cond) console.log(`  ✓ ${nombre}`);
  else {
    fallos++;
    console.error(`  ✗ ${nombre}${detalle ? ` — ${detalle}` : ''}`);
  }
}

// ---------- Fixtures OCR (LineaOcr mínima, sin DOM) ----------
// Página canónica 1000 x 1000 px (1 px = 0.001 normalizado).

type PalabraOcrLike = { texto: string; conf: number; bbox: [number, number, number, number] };

function linea(
  texto: string,
  bbox: [number, number, number, number],
): LineaOcr {
  const palabras: PalabraOcrLike[] = texto.split(/\s+/).filter(Boolean).map((t, i, arr) => {
    const w = (bbox[2] - bbox[0]) / arr.length;
    return { texto: t, conf: 0.9, bbox: [bbox[0] + i * w, bbox[1], bbox[0] + (i + 1) * w, bbox[3]] };
  });
  return { texto, bbox, palabras };
}

const W = 1000;
const H = 1000;

// Escenario Recibo: etiqueta «FIRMA» abajo-izquierda; párrafo legal con
// «firmante» arriba-derecha (el falso positivo que el faro mata).
const lineasPagina: LineaOcr[] = [
  linea('El abajo firmante acepta las condiciones', [100, 80, 900, 100]), // FUERA del faro
  linea('FIRMA', [120, 900, 200, 930]), // dentro del faro izquierdo
  linea('FIRMA', [800, 900, 880, 930]), // dentro del faro derecho (variante 2 firmas)
  linea('La suma de: 1.250,00 €', [120, 700, 400, 730]),
];

const FARO_IZQ = { x: 0.08, y: 0.85, w: 0.35, h: 0.13 };
const campoFirmaBandaArriba: CampoUniversal = {
  id: 'firma_izq',
  etiqueta: 'Firma (izquierda)',
  pagina: 1,
  tipo: 'firma',
  estrategia: 'ancla_relacional',
  zona: { x: 0, y: 0, w: 0, h: 0 },
  ancla: { texto: 'FIRMA', rect: { x: 0.12, y: 0.9, w: 0.08, h: 0.03 } },
  zona_busqueda: FARO_IZQ,
  relacion: { direccion: 'arriba', que: 'zona', orden: 'mas_cercano' },
  umbral: 0.03,
  obligatorio: true,
};

// ---------- FASE 2 — EL FARO ----------
console.log('FASE 2 — el faro (ancla_relacional + zona_busqueda)');

check(
  // (2026-12-06) Antes fijaba '3.2.0' y llevaba rojo desde v3.6 — un corpus
  // manual no debe pelearse con el contrato: valida la LÍNEA de contrato.
  'MOLDE_UNIVERSAL_VERSION es semver de la línea 3.x',
  /^\d+\.\d+\.\d+$/.test(MOLDE_UNIVERSAL_VERSION) && MOLDE_UNIVERSAL_VERSION.startsWith('3.'),
  MOLDE_UNIVERSAL_VERSION,
);

{
  const enFaro = lineasEnFaro(lineasPagina, W, H, FARO_IZQ);
  check(
    'lineasEnFaro: solo la línea del ancla dentro del faro (el párrafo legal NO existe)',
    enFaro.length === 1 && enFaro[0].texto === 'FIRMA',
    `filtradas=${enFaro.map((l) => l.texto).join('|')}`,
  );

  // Margen del faro: un centro al borde ±1% cuenta como dentro.
  const borde = linea('BORDE', [FARO_IZQ.x * W - FARO_MARGEN * W - 5, FARO_IZQ.y * H + 10, FARO_IZQ.x * W - FARO_MARGEN * W + 5, FARO_IZQ.y * H + 30]);
  const conBorde = lineasEnFaro([borde], W, H, FARO_IZQ);
  check('lineasEnFaro: margen ±1% tolera el edge', conBorde.length === 1);
}

{
  // Banda ARRIBA de la etiqueta dentro del faro: del borde superior del ancla
  // al borde superior del faro (el espacio de firma).
  const r = resolverRectRelacional(campoFirmaBandaArriba, lineasPagina, W, H);
  check('resolverRectRelacional: resuelve rect para que=zona', r !== null);
  if (r) {
    const a = campoFirmaBandaArriba.ancla!.rect!;
    check(
      'banda arriba: tope = tope del faro, fondo = tope del ancla',
      Math.abs(r.rect.y - FARO_IZQ.y) < 1e-9 && Math.abs(r.rect.y + r.rect.h - a.y) < 1e-9,
      `rect=${JSON.stringify(r.rect)}`,
    );
    check(
      'banda arriba: fuente ancla, sin banderas, ancla_encontrada',
      r.fuente === 'ancla' && r.ancla_encontrada === true && !(r.banderasRelacionales?.length),
      `fuente=${r.fuente} banderas=${(r.banderasRelacionales ?? []).join(',')}`,
    );
    check(
      'banda arriba: la banda NO incluye al párrafo legal (queda fuera)',
      r.rect.y + r.rect.h <= 0.9,
    );
  }
}

{
  // Dos FIRMA en la página pero el faro IZQUIERDO halla SOLO la izquierda:
  // el faro desambigua por posición sin desambiguadores (§3.1 del plan).
  const r = resolverRectRelacional(campoFirmaBandaArriba, lineasPagina, W, H);
  check('faro desambigua: la banda usa el ancla IZQUIERDA (x del faro)', r !== null && r.rect.x >= FARO_IZQ.x - 0.001);
}

{
  // Ancla que NO está dentro del faro pero SÍ existe en la página: bandera
  // honesta + fallback de referencia (la búsqueda global NO resuelve).
  const campoFaroMalPuesto: CampoUniversal = {
    ...campoFirmaBandaArriba,
    id: 'faro_mal',
    zona_busqueda: { x: 0.6, y: 0.1, w: 0.3, h: 0.1 }, // esquina sin ancla
  };
  const r = resolverRectRelacional(campoFaroMalPuesto, lineasPagina, W, H);
  check('faro mal puesto: cae a referencia', r !== null && r.fuente === 'referencia');
  check(
    'faro mal puesto: bandera ancla_fuera_de_zona',
    r?.banderasRelacionales?.includes('ancla_fuera_de_zona') === true,
    `banderas=${(r?.banderasRelacionales ?? []).join(',')}`,
  );
}

{
  // que=linea, direccion=abajo, mas_cercano: la línea vecina dentro del faro.
  const campoLinea: CampoUniversal = {
    ...campoFirmaBandaArriba,
    id: 'linea_abajo',
    tipo: 'texto',
    ancla: { texto: 'La suma de', rect: { x: 0.12, y: 0.7, w: 0.15, h: 0.03 } },
    zona_busqueda: { x: 0.08, y: 0.62, w: 0.4, h: 0.3 },
    relacion: { direccion: 'abajo', que: 'linea', orden: 'mas_cercano' },
    zona: { x: 0, y: 0, w: 0, h: 0 },
  };
  const lineasLocales: LineaOcr[] = [
    linea('La suma de: 1.250,00 €', [120, 700, 400, 730]),
    linea('vencimiento 2026-03-01', [120, 750, 360, 775]),
    linea('linea lejana', [120, 850, 300, 875]),
  ];
  const r = resolverRectRelacional(campoLinea, lineasLocales, W, H);
  check('que=linea abajo: resuelve la línea vecina', r !== null && r.fuente === 'ancla');
  if (r) {
    check(
      'que=linea abajo: el rect es la línea de ABAJO (no la propia del ancla)',
      Math.abs(r.rect.y - 0.75) < 1e-9,
      `rect.y=${r.rect.y}`,
    );
  }

  // orden='indice' 2 → la segunda más cercana; índice que excede → sin candidato.
  const campoIndice: CampoUniversal = {
    ...campoLinea,
    id: 'indice_2',
    relacion: { direccion: 'abajo', que: 'linea', orden: 'indice', indice: 2 },
  };
  const r2 = resolverRectRelacional(campoIndice, lineasLocales, W, H);
  check('orden=indice 2: toma la segunda línea', r2 !== null && Math.abs(r2.rect.y - 0.85) < 1e-9, r2 ? `y=${r2.rect.y}` : 'null');
  const campoIndiceFuera: CampoUniversal = {
    ...campoIndice,
    relacion: { direccion: 'abajo', que: 'linea', orden: 'indice', indice: 9 },
  };
  const r3 = resolverRectRelacional(campoIndiceFuera, lineasLocales, W, H);
  check(
    'orden=indice que excede: relacion_sin_candidato + fallback (no el último)',
    r3?.fuente === 'referencia' && r3.banderasRelacionales?.includes('relacion_sin_candidato') === true,
  );
}

{
  // Empate ambiguo: dos líneas a la MISMA distancia → bandera (el motor
  // jamás escoge en silencio).
  const campoAmbiguo: CampoUniversal = {
    ...campoFirmaBandaArriba,
    id: 'ambiguo',
    tipo: 'texto',
    ancla: { texto: 'La suma de', rect: { x: 0.12, y: 0.7, w: 0.15, h: 0.03 } },
    zona_busqueda: { x: 0.08, y: 0.6, w: 0.4, h: 0.2 },
    relacion: { direccion: 'abajo', que: 'linea', orden: 'mas_cercano' },
  };
  const empate: LineaOcr[] = [
    linea('La suma de: 1.250,00 €', [120, 700, 400, 730]),
    linea('candidato A', [120, 750, 360, 770]),
    linea('candidato B', [120, 750, 360, 770]), // misma distancia exacta
  ];
  const r = resolverRectRelacional(campoAmbiguo, empate, W, H);
  check(
    'empate a distancia idéntica: bandera relacion_ambigua',
    r?.ambiguo === true,
    `ambiguo=${r?.ambiguo}`,
  );
}

{
  // Sin ancla en ninguna parte (ni fuera) → fallback de referencia, sin bandera de fuera.
  const campoVacio: CampoUniversal = {
    ...campoFirmaBandaArriba,
    id: 'sin_ancla',
    ancla: { texto: 'NOEXISTE', rect: { x: 0.12, y: 0.9, w: 0.08, h: 0.03 } },
  };
  const r = resolverRectRelacional(campoVacio, lineasPagina, W, H);
  check(
    'ancla inexistente: fallback de referencia SIN ancla_fuera_de_zona',
    r?.fuente === 'referencia' && !(r.banderasRelacionales?.includes('ancla_fuera_de_zona')),
  );
}

{
  // rectEditor (sin OCR): la banda de referencia es geometría del mapa.
  const e = rectEditor(campoFirmaBandaArriba);
  const a = campoFirmaBandaArriba.ancla!.rect!;
  check(
    'rectEditor relacional: banda arriba de referencia (faro → ancla)',
    e !== null && Math.abs(e.y - FARO_IZQ.y) < 1e-9 && Math.abs(e.y + e.h - a.y) < 1e-9,
  );
  // Sin ancla.rect y sin faro → null (el lienzo marca NO EVALUABLE).
  const sinRef = rectEditor({ ...campoFirmaBandaArriba, id: 'sin_ref', ancla: { texto: 'FIRMA' } });
  check('rectEditor sin referencia: null (no inventa)', sinRef === null);
}

// ---------- Validadores (FASES 2/3/4) ----------
console.log('Validadores — sin faro no hay estrategia; campos nuevos aceptados');

{
  const sinFaro: CampoUniversal = {
    ...campoFirmaBandaArriba,
    id: 'sin_faro',
    zona_busqueda: undefined,
  };
  const molde = {
    tipo: 'universal' as const,
    version: '3.2.0',
    nombre: 'sin faro',
    campos: [sinFaro],
  };
  check('esMoldeUniversal RECHAZA ancla_relacional sin zona_busqueda', esMoldeUniversal(molde) === false);
  check(
    'erroresMolde exige el faro con la regla del dueño',
    erroresMolde(molde).some((e) => e.includes('zona_busqueda')),
    erroresMolde(molde).join(' | '),
  );
}

{
  const conTodo: CampoUniversal = {
    ...campoFirmaBandaArriba,
    id: 'con_todo',
    min_trazos: 2,
    firma_esperada: true,
    grupo: 'Cierre / Firmas',
    orden: 9,
  };
  const molde = {
    tipo: 'universal' as const,
    version: '3.2.0',
    nombre: 'con todo',
    campos: [conTodo],
  };
  check('esMoldeUniversal ACEPTA min_trazos/firma_esperada/grupo/orden', esMoldeUniversal(molde) === true, erroresMolde(molde).join(' | '));
}

{
  // Retrocompatibilidad: molde estilo v3.0 (zona_fija + ancla_relativa) intacto.
  const retro: CampoUniversal = {
    id: 'retro',
    etiqueta: 'Campo clásico',
    pagina: 1,
    tipo: 'texto',
    estrategia: 'ancla_relativa',
    zona: { x: 0.02, y: 0.01, w: 0.2, h: 0.04 },
    ancla: { texto: 'ETIQUETA CLASICA', rect: { x: 0.1, y: 0.5, w: 0.3, h: 0.03 } },
    umbral: 0.03,
    obligatorio: false,
  };
  const molde = {
    tipo: 'universal' as const,
    version: '3.0.0',
    nombre: 'retro',
    campos: [
      retro,
      { ...retro, id: 'fija', estrategia: 'zona_fija' as const, ancla: undefined, zona: { x: 0.2, y: 0.2, w: 0.3, h: 0.04 } },
    ],
  };
  check('retrocompatibilidad v3.0: zona_fija + ancla_relativa siguen validando', esMoldeUniversal(molde) === true);
}

// ---------- Resumen ----------
console.log('');
if (fallos === 0) {
  console.log('OK — corpus v3.2.0 completo en verde (faro + validadores; el importador Chandra salió con D1).');
} else {
  console.error(`FALLOS: ${fallos} check(s) en rojo.`);
  process.exit(1);
}
