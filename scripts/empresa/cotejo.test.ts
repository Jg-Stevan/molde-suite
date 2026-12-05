// Tests del cotejo y del puente verdad↔molde. No leen el DB ni el papel: plantan los
// casos con los valores SINTÉTICOS de `base.ts` (prefijo 9100, token «Demo»), que son
// los únicos que pueden escribirse. Regla V6: ni un valor de un papel real aquí.

import { expect, test } from 'bun:test';
import {
  ORIGEN_FOTO_REPETIDA, coincide, lineaDenominador, numeroDentro, papelPorHoja,
  resumenHechos, mismoImporte, valorNumero, type Hoja, type Voto,
} from './cotejo.ts';
import { origenDeFilaGT } from './base.ts';
import {
  GRUPO_FINO, MAPA_ID_GT_A_MOLDE, destinoDeCampo, esObligatorio, leerMolde,
  moldeDeTipo, obligatoriosDelMolde, resumenMapa,
} from './molde.ts';

// ── H1: `numero` compara VALOR, no racha de dígitos ───────────────────────────────
test('H1 · el caso que pidió el dueño: 3.480 contra 3.480,75 es FALLO', () => {
  // Antes: dígitos 3480 vs 348075 → `348075`.startsWith('3480') → contaba ACIERTO.
  expect(valorNumero('3.480')).toBe(3480);
  expect(valorNumero('3.480,75 €')).toBe(3480.75);
  expect(coincide('numero', '3.480,75 €', '3.480')).toBe(false);
});

test('H1 · truncar los céntimos sigue siendo FALLO, cerrar el céntimo es ACIERTO', () => {
  expect(coincide('numero', '3.480,75 €', '3.480,7')).toBe(false); // falta un céntimo
  expect(coincide('numero', '3.480,75 €', '3.480,75')).toBe(true);
  expect(coincide('numero', '1.250,00 €', '1.250,0')).toBe(true);  // misma plata, otro formato
  expect(coincide('numero', '1.250,00 €', '1250')).toBe(true);
  expect(coincide('numero', '475,60 €', '475,6 €')).toBe(true);
});

test('H1 · la lectura sin separadores deja de colar por arranque de racha', () => {
  // `348075` empieza por los dígitos de `348075`: antes era `on === en` → ACIERTO.
  // Es el mismo número SOLO si se interpretan los separadores; sin ellos son 348 mil.
  expect(coincide('numero', '3.480,75 €', '348075')).toBe(false);
  expect(mismoImporte(348075, 3480.75)).toBe(false);
});

test('H1 · lectura vacía o sin número no afirma nada', () => {
  expect(coincide('numero', '1.250,00 €', '')).toBe(false);
  expect(coincide('numero', '1.250,00 €', 'la suma de')).toBe(false);
  expect(coincide('numero', 'sin importe', '1.250,00 €')).toBe(null); // la VERDAD no es número
});

test('H1 · `numeroDentro` busca el número COMPLETO dentro del campo agrupado', () => {
  // El valor fino llega rodeado de palabras: hay que buscar, pero buscando el valor.
  expect(numeroDentro('3.480,75 €', 'La suma de 3.480,75 euros')).toBe(true);
  expect(numeroDentro('3.480,75 €', 'La suma de 3.480 euros')).toBe(false);   // ← el truncado
  expect(numeroDentro('3.480,75 €', 'La suma de 3.480,75 euros, IVA incluido')).toBe(true);
  expect(numeroDentro('1.250,00 €', 'REC-DEMO-0002 · 1.250,00 euros')).toBe(true);
  expect(numeroDentro('12.000,00 €', 'doce mil euros')).toBe(false);          // letras ≠ número
});

test('H1 · límites del parseo (escrita española)', () => {
  expect(valorNumero('12.000,00 €')).toBe(12000);
  expect(valorNumero('990,40')).toBe(990.4);
  expect(valorNumero('1.098.234.567')).toBe(1098234567); // miles punteados sin decimales
  expect(valorNumero('1,250.00')).toBe(1250);            // formato inglés: el último manda
  expect(valorNumero(null)).toBe(null);
});

// ── H1-b: `contiene` ya no afirma sobre valores sin token exigible ────────────────
test('H1-b · valores de uno o dos caracteres: antes `[].every()` daba ACIERTO a todo', () => {
  expect(coincide('contiene', '21-43', '21-43')).toBe(true);
  expect(coincide('contiene', '21-43', 'Nro. 21-43')).toBe(true);
  expect(coincide('contiene', '21-43', '21')).toBe(false);        // truncado
  expect(coincide('contiene', '21-43', '43 21')).toBe(false);     // el orden import
  expect(coincide('contiene', '3', 'Piso 3')).toBe(true);
  expect(coincide('contiene', '3', 'B-3301')).toBe(false);        // el 3 está dentro de otro token
  expect(coincide('contiene', '   ', 'lo que sea')).toBe(null);   // verdad vacía = nada que exigir
});

// ── H3: la obligatoriedad se deriva del molde, no se hardcodea ────────────────────
test('H3 · lo que el molde declara es lo que la verdad marca como obligatorio', () => {
  const comp = leerMolde('comprobante_entrega_v2.molde.json');
  const oblig = obligatoriosDelMolde('comprobante_entrega');
  // Coincidencia estructural contra el JSON leído (no contra un número fijo): el
  // fixture lo está editando otro agente y el puente debe seguir leyéndolo.
  expect([...oblig].sort()).toEqual(comp.campos.filter((c) => c.obligatorio).map((c) => c.id).sort());
  // Los tres casos que estaban contradichos en `campo_esperado`:
  expect(esObligatorio('telefono', 'comprobante_entrega')).toBe(false);
  expect(esObligatorio('piso', 'comprobante_entrega')).toBe(false);
  expect(esObligatorio('descripcion', 'comprobante_entrega')).toBe(false);
  expect(esObligatorio('calle', 'comprobante_entrega')).toBe(true);
  expect(esObligatorio('fecha_entrega', 'comprobante_entrega')).toBe(true);
  // Un id fino hereda la exigencia de su grupo; uno huérfano no la tiene.
  expect(esObligatorio('pagador_dni', 'recibo_pago')).toBe(true);
  expect(esObligatorio('iban', 'recibo_pago')).toBe(false);
});

test('H3 · el recibo mantiene el conjunto duro del molde', () => {
  expect(esObligatorio('numero_recibo', 'recibo_pago')).toBe(true);
  expect(esObligatorio('importe', 'recibo_pago')).toBe(true);
  expect(esObligatorio('firma_emisor', 'recibo_pago')).toBe(true);
  expect(esObligatorio('importe_texto', 'recibo_pago')).toBe(false);
});

// ── H4: ids de la verdad ↔ ids del molde, con los huérfanos contados ──────────────
test('H4 · los renombres declarados casan con el molde', () => {
  // (se comprueba campo y via por separado: el shim de `bun:test` del repo no declara `toMatchObject`)
  const nro = destinoDeCampo('nro', 'comprobante_entrega');
  expect(nro.campo).toBe('numero_direccion');
  expect(nro.via).toBe('renombrado');
  const dpto = destinoDeCampo('dpto', 'comprobante_entrega');
  expect(dpto.campo).toBe('departamento');
  expect(dpto.via).toBe('renombrado');
  expect(destinoDeCampo('calle', 'comprobante_entrega').via).toBe('directo');
  expect(MAPA_ID_GT_A_MOLDE.nro).toBe('numero_direccion');
});

test('H4 · los campos finos caen en su grupo y `iban` queda huérfano', () => {
  const dni = destinoDeCampo('emisor_dni', 'recibo_pago');
  expect(dni.campo).toBe('datos_emisor');
  expect(dni.via).toBe('grupo');
  const letras = destinoDeCampo('importe_letras', 'recibo_pago');
  expect(letras.campo).toBe('importe_texto');
  expect(letras.via).toBe('grupo');
  expect(destinoDeCampo('iban', 'recibo_pago').via).toBe('huerfano');
  expect(GRUPO_FINO.datos_emisor).toContain('emisor_cif');
});

test('H4 · ningún id de la verdad desaparece del conteo', () => {
  for (const tipo of ['recibo_pago', 'comprobante_entrega'] as const) {
    const ids = [
      ...Object.keys(MAPA_ID_GT_A_MOLDE), ...Object.values(GRUPO_FINO).flat(),
      ...(moldeDeTipo(tipo)?.campos.map((c) => c.id) ?? []), 'iban', 'titulo',
    ];
    const r = resumenMapa(ids, tipo);
    const sumado = r.porVia.directo + r.porVia.renombrado + r.porVia.grupo + r.porVia.huerfano;
    expect(sumado).toBe(r.total);                       // todo id clasificado
    expect(r.total).toBe(ids.length);
    for (const h of r.huerfanos) expect(h.motivo.length).toBeGreaterThan(10); // y explicado
  }
});

test('H4 · `titulo` es huérfano en el comprobante (el v2 no lo declara) y directo en el recibo', () => {
  expect(destinoDeCampo('titulo', 'comprobante_entrega').via).toBe('huerfano');
  expect(destinoDeCampo('titulo', 'recibo_pago').via).toBe('directo');
});

// ── DENOMINADOR PUBLICABLE: hoja ≠ papel ──────────────────────────────────────────
// El corpus fotografía el MISMO papel varias veces (`GT_ALIAS` en `base.ts`), así que
// «N cotejados, M aciertos, X %» puede salir de UN papel votado tres veces. Estos tests
// fijan el criterio: los hechos compartidos cuentan UNA vez, y el reporte distingue
// 1 papel de 3 hojas. Ningún valor del papel: solo claves y conteos (regla V6).

/** Las tres fotos del recibo real, como las siembra `base.ts`: una hoja independiente
 *  (la declarada en `GT_CAMPOS`) y dos filas alias marcadas como foto repetida, las tres
 *  con la MISMA variante porque la heredan de la misma entrada del GT. */
const VAR_COMPARTIDA = 'variante compartida — las tres fotos del mismo papel';
const TRES_FOTOS: Hoja[] = [
  { doc: 'HOJA-A', tipo: 'recibo_pago', variante: VAR_COMPARTIDA, origen: 'foto-real' },
  { doc: 'HOJA-B', tipo: 'recibo_pago', variante: VAR_COMPARTIDA, origen: ORIGEN_FOTO_REPETIDA },
  { doc: 'HOJA-C', tipo: 'recibo_pago', variante: VAR_COMPARTIDA, origen: ORIGEN_FOTO_REPETIDA },
];
/** Los cuatro pares que el lote real vota dos o tres veces contra la misma verdad. */
const HECHOS_COMPARTIDOS = ['titulo', 'fecha_emision', 'numero_recibo', 'fecha_pago'];

test('criterio · la siembra marca alias con origen propio, no con el de la hoja original', () => {
  // Es lo que permite al cotejo separar hoja independiente de otra foto del mismo papel.
  expect(origenDeFilaGT('papel-01', 'papel-01', 'foto-real')).toBe('foto-real');
  expect(origenDeFilaGT('papel-02', 'papel-01', 'foto-real')).toBe(ORIGEN_FOTO_REPETIDA);
  expect(origenDeFilaGT('papel-03', 'papel-01', 'foto-real')).toBe(ORIGEN_FOTO_REPETIDA);
  // Y el marcador no es un tipo de papel nuevo: `verificar.ts` lo lee de la columna
  // `documento.origen`, que ya existe (no hace migración).
  expect(ORIGEN_FOTO_REPETIDA).toBe('foto-repetida');
});

test('criterio · 3 hojas del mismo papel son 1 papel, y siguen siendo 3 hojas', () => {
  const { papel, ambiguo, sinVariante } = papelPorHoja(TRES_FOTOS);
  expect(ambiguo).toEqual([]);
  expect(sinVariante).toEqual([]);
  expect(papel.size).toBe(3);                              // las hojas del lote
  expect(papel.get('HOJA-B')).toBe('HOJA-A');              // alias → papel del original
  expect(papel.get('HOJA-C')).toBe('HOJA-A');
  expect(new Set(papel.values()).size).toBe(1);            // papeles independientes
});

test('criterio · los hechos compartidos votados 3 veces cuentan UNO, no tres', () => {
  const { papel } = papelPorHoja(TRES_FOTOS);
  const votos: Voto[] = TRES_FOTOS.flatMap((h) => HECHOS_COMPARTIDOS.map((campo) => ({
    papel: papel.get(h.doc) as string, campo, acierto: true,
  })));
  expect(votos.length).toBe(12);                 // lo que hoy suma `cotejados`
  const r = resumenHechos(votos);
  expect(r.hechos).toBe(4);                      // lo que se puede publicar
  expect(r.hechosCorrectos).toBe(4);
  expect(r.papeles).toBe(1);
  expect(r.desacuerdos).toBe(0);
  // El reporte nombra las dos magnitudes: 4 hechos / 1 papel / 2 fotos repetidas.
  expect(lineaDenominador(r, 2))
    .toBe('4 hechos cotejados sobre 1 papel independiente (2 fotos repetidas del mismo papel)');
});

test('criterio · una foto que falla no deja pintar el hecho de acierto', () => {
  // Tres lecturas del mismo dato NO son tres oportunidades de acertar: si dos fotos del
  // mismo papel discrepan, el hecho no es un acierto limpio y se cuenta como desacuerdo.
  const r = resumenHechos([
    { papel: 'P1', campo: 'numero_recibo', acierto: true },
    { papel: 'P1', campo: 'numero_recibo', acierto: false },
    { papel: 'P1', campo: 'titulo', acierto: true },
  ]);
  expect(r).toEqual({ votos: 3, hechos: 2, hechosCorrectos: 1, desacuerdos: 1, papeles: 1 });
  expect(lineaDenominador(r, 1))
    .toBe('2 hechos cotejados sobre 1 papel independiente (1 foto repetida del mismo papel)');
});

test('criterio · hojas independientes nunca se fusionan, aunque compartan variante', () => {
  const hojas: Hoja[] = [
    { doc: 'DEMO-1', tipo: 'recibo_pago', variante: 'misma etiqueta', origen: 'sintetico' },
    { doc: 'DEMO-2', tipo: 'recibo_pago', variante: 'misma etiqueta', origen: 'sintetico' },
    { doc: 'DEMO-3', tipo: 'recibo_pago', variante: 'otra etiqueta', origen: 'sintetico' },
  ];
  const { papel, ambiguo } = papelPorHoja(hojas);
  expect(papel.get('DEMO-1')).toBe('DEMO-1');
  expect(papel.get('DEMO-2')).toBe('DEMO-2');
  expect(new Set(papel.values()).size).toBe(3);
  expect(ambiguo).toEqual([]);   // sin fotos repetidas no hay nada que agrupar ni que avisar
});

test('criterio · si el lote no vio la hoja original, las alias siguen siendo UN papel', () => {
  // El papel no cambia de identidad por qué fotos entraron en la corrida.
  const soloAlias = TRES_FOTOS.slice(1);
  const { papel } = papelPorHoja(soloAlias);
  expect(papel.get('HOJA-C')).toBe('HOJA-B');
  expect(new Set(papel.values()).size).toBe(1);
});

test('criterio · foto repetida sin variante no puede casarse y se avisa', () => {
  // Base sembrada antes del marcador, o fila alias sin etiqueta de variante: contar la
  // hoja como papel propio es lo honesto, pero hay que decirlo (el recuento se infla).
  const { papel, sinVariante } = papelPorHoja([
    { doc: 'HOJA-A', tipo: 'recibo_pago', variante: VAR_COMPARTIDA, origen: 'foto-real' },
    { doc: 'HOJA-B', tipo: 'recibo_pago', variante: null, origen: ORIGEN_FOTO_REPETIDA },
  ]);
  expect(sinVariante).toEqual(['HOJA-B']);
  expect(new Set(papel.values()).size).toBe(2);
});

test('criterio · dos papeles reales con votos desiguales se cuentan aparte', () => {
  // El lote publicado: el recibo (3 fotos) y un comprobante (1 foto). Hechos = 4 del
  // recibo + 1 del comprobante fallado → 2 papeles, y el acierto del comprobante no existe.
  const votos: Voto[] = [
    ...HECHOS_COMPARTIDOS.map((campo) => ({ papel: 'GT-REC-REAL-01', campo, acierto: true })),
    { papel: 'GT-REC-REAL-01', campo: 'datos_emisor', acierto: true },
    { papel: 'GT-COMP-REAL-01', campo: 'descripcion', acierto: false },
  ];
  const r = resumenHechos(votos);
  expect({ ...r }).toEqual({ votos: 6, hechos: 6, hechosCorrectos: 5, desacuerdos: 0, papeles: 2 });
  expect(lineaDenominador(r, 0))
    .toBe('6 hechos cotejados sobre 2 papeles independientes (0 fotos repetidas del mismo papel)');
});
