// Test de claves cruzadas (hueco ↔ verdad de terreno). El generador tiene dos listas literales
// gemelas — `valoresDel*` en `plantilla.ts` (lo que se IMPRIME) y `verdadDe` en `generar.ts` (lo que
// se SIEMBRA como verdad) — y nada las ataba: añadir un id a la verdad sin imprimirlo en el papel
// produce una fila que el cotejo reporta como «no cotejado», es decir NI suma acierto NI falla.
//
// Ejecutar: bun test scripts/empresa/verdad-hueco.test.ts

import { describe, expect, test } from 'bun:test';

import { comprobanteFicticio, reciboFicticio, rngDe } from './ficcion.ts';
import { CLIENTES } from './base.ts';
import { aplicarCliente, clientePara, documentoDelCliente, huecosDePlantilla, semillasDeHoja, verdadDe } from './generar.ts';
import {
  ESTILO_POR_VARIANTE, FIRMA_POR_VARIANTE, GEMELO_POR_VARIANTE, VARIANTES,
  firmasDe, manuscritoDe, rotuloVariante, semillaDeContenido,
  valoresDelComprobante, valoresDelRecibo,
  type Tipo, type Variante,
} from './plantilla.ts';

/** Ids de la verdad que llegan al papel por otro camino (preimpreso del formulario o la línea de
 *  fecha), no desde `valoresDel*`. Son legítimos, pero hay que declararlos: si alguien añade un id
 *  nuevo a la verdad sin escribirlo aquí, este test se pone rojo. */
const SIN_HUECO_DE_VALOR = new Set(['titulo', 'fecha_entrega']);

/** Un id de la verdad puede repartirse en varios huecos (la fecha en tres piezas). Clave: id de la
 *  verdad; valor: los huecos que lo imprimen. */
const HUECO_POR_ID_GT: Record<string, string[]> = {
  fecha_emision: ['fecha_dia', 'fecha_mes', 'fecha_anio'],
  emisor_dni: ['emisor_documento'],
  pagador_dni: ['pagador_documento'],
};
const GT_POR_HUECO = new Map(
  Object.entries(HUECO_POR_ID_GT).flatMap(([gt, huecos]) => huecos.map((h) => [h, gt] as [string, string])),
);

const casos = [
  { tipo: 'recibo_pago', doc: reciboFicticio('audit|recibo|1'), valores: valoresDelRecibo },
  { tipo: 'recibo_pago', doc: reciboFicticio('audit|recibo|2'), valores: valoresDelRecibo },
  { tipo: 'comprobante_entrega', doc: comprobanteFicticio('audit|comprobante|1'), valores: valoresDelComprobante },
  { tipo: 'comprobante_entrega', doc: comprobanteFicticio('audit|comprobante|2'), valores: valoresDelComprobante },
];

describe('la matriz de variantes (relleno × tinta) está completa y separada', () => {
  const celdas = VARIANTES.map((v) => `${ESTILO_POR_VARIANTE[v]}|${FIRMA_POR_VARIANTE[v] ? 'firmado' : 'en blanco'}`);

  test('las 6 letras son 6 celdas distintas: 3 rellenos × 2 estados de firma', () => {
    expect(new Set(celdas).size).toBe(6);
    expect(new Set(VARIANTES.map((v) => ESTILO_POR_VARIANTE[v]))).toEqual(new Set(['impreso', 'mano', 'mixta']));
    expect(new Set(VARIANTES.map((v) => FIRMA_POR_VARIANTE[v]))).toEqual(new Set([true, false]));
  });

  test('la tinta ya no depende de la letra: hay hoja impresa CON firma y hoja a mano SIN firma', () => {
    // Sin estas dos celdas, cualquier medida que separe «hay tinta» de «está escrito a mano»
    // es imposible con el banco: en A/B/C venían pegadas.
    expect(celdas).toContain('impreso|firmado');
    expect(celdas).toContain('mano|en blanco');
    expect(celdas).toContain('mixta|en blanco');
  });

  test('dos letras del mismo relleno escriben EXACTAMENTE los mismos huecos a mano', () => {
    for (const tipo of ['recibo_pago', 'comprobante_entrega'] as Tipo[]) {
      expect([...manuscritoDe(tipo, 'F')].sort()).toEqual([...manuscritoDe(tipo, 'A')].sort());
      expect([...manuscritoDe(tipo, 'D')].sort()).toEqual([...manuscritoDe(tipo, 'B')].sort());
      expect([...manuscritoDe(tipo, 'E')].sort()).toEqual([...manuscritoDe(tipo, 'C')].sort());
    }
  });

  test('cada id manuscrito de cada variante es un hueco con valor (nada de id inventado)', () => {
    // Esta es la clase de errata que el resto del archivo no caza: `emisor_document` escrito
    // en la lista de una variante nueva no rompe nada — el hueco simplemente no se pinta a
    // mano, y la hoja sale convincente.
    for (const tipo of ['recibo_pago', 'comprobante_entrega'] as Tipo[]) {
      const doc = tipo === 'recibo_pago' ? reciboFicticio('audit|matriz|1') : comprobanteFicticio('audit|matriz|1');
      const huecos = new Set(Object.keys((tipo === 'recibo_pago' ? valoresDelRecibo : valoresDelComprobante)(doc as never)));
      const malos: string[] = [];
      for (const v of VARIANTES) for (const id of manuscritoDe(tipo, v)) if (!huecos.has(id)) malos.push(`${v}/${id}`);
      expect(malos).toEqual([]);
    }
  });

  test('firmasDe da las tres casillas en las variantes firmadas y ninguna en las demás', () => {
    const mal = VARIANTES.filter((v) => firmasDe(v).length !== (FIRMA_POR_VARIANTE[v] ? 3 : 0)).map((v) => v);
    expect(mal).toEqual([]);
  });

  test('toda casilla de firma de la verdad está cubierta cuando la variante lleva tinta', () => {
    // `firmasDe` es común a los dos papeles: lo que tiene que casar con la verdad de cada uno.
    for (const tipo of ['recibo_pago', 'comprobante_entrega'] as Tipo[]) {
      const doc = tipo === 'recibo_pago' ? reciboFicticio('audit|matriz|2') : comprobanteFicticio('audit|matriz|2');
      const firmas = Object.keys(verdadDe(doc as never)).filter((k) => k.startsWith('firma_'));
      expect(firmas.length).toBeGreaterThan(0);
      const hueco: string[] = [];
      for (const v of VARIANTES.filter((x) => FIRMA_POR_VARIANTE[x])) {
        for (const f of firmas) if (!firmasDe(v).includes(f)) hueco.push(`${v}/${f}`);
      }
      expect(hueco).toEqual([]);
    }
  });

  test('la etiqueta que se guarda en `documento.variante` describe los dos ejes', () => {
    const doc = reciboFicticio('audit|matriz|3');
    const nombres: Record<string, string> = { impreso: 'datos impresos', mano: 'todo a mano', mixta: 'mixta' };
    const minte: string[] = [];
    for (const v of VARIANTES) {
      const r = rotuloVariante('recibo_pago', v, doc.fecha);
      if (!r.includes(`${v} —`) || !r.includes(nombres[ESTILO_POR_VARIANTE[v]]) || r.includes('firmado') !== FIRMA_POR_VARIANTE[v]) {
        minte.push(r);
      }
    }
    expect(minte).toEqual([]);
  });
});

// Las hojas gemelas son lo que hace MEDIBLE el lote nuevo: sin el mismo papel detrás, restar
// «impreso con firma» menos «impreso sin firma» resta también otros nombres y otros importes.
describe('hojas gemelas (mismo papel, un solo eje distinto)', () => {
  const GEMELOS: [Variante, Variante][] = [['F', 'A'], ['D', 'B'], ['E', 'C']];

  test('cada letra nueva comparte el relleno de su gemela y le cambia SOLO la tinta', () => {
    for (const [v, g] of GEMELOS) {
      expect(GEMELO_POR_VARIANTE[v]).toBe(g);
      expect(ESTILO_POR_VARIANTE[g]).toBe(ESTILO_POR_VARIANTE[v]);
      expect(FIRMA_POR_VARIANTE[g]).not.toBe(FIRMA_POR_VARIANTE[v]);
    }
    // A/B/C siguen siendo su propio contenido: el lote publicado (#38) no se re-imprime.
    for (const v of ['A', 'B', 'C'] as Variante[]) expect(GEMELO_POR_VARIANTE[v]).toBe(v);
  });

  test('la relación es idempotente: el gemelo del gemelo es el gemelo', () => {
    for (const v of VARIANTES) expect(GEMELO_POR_VARIANTE[GEMELO_POR_VARIANTE[v]]).toBe(GEMELO_POR_VARIANTE[v]);
  });

  test('dos hojas gemelas siembran la MISMA verdad y una hoja de otro relleno no', () => {
    for (const tipo of ['recibo_pago', 'comprobante_entrega'] as Tipo[]) {
      const hecho = (v: Variante, n: string) => verdadDe(
        (tipo === 'recibo_pago' ? reciboFicticio : comprobanteFicticio)(semillaDeContenido('gem', tipo, v, n)) as never,
      );
      for (const [v, g] of GEMELOS) expect(hecho(v, '01'), `${tipo}: ${v} no imprime el papel de ${g}`).toEqual(hecho(g, '01'));
      expect(hecho('A', '01')).not.toEqual(hecho('B', '01'));
      expect(hecho('D', '02')).toEqual(hecho('B', '02'));
    }
  });

  test('el generador sortea contenido y letra de la semilla GEMELA, no de la letra', () => {
    // Se prueba contra `semillasDeHoja`, que ya es el único sitio donde se calculan: si alguien
    // devuelve el papel a la semilla de estilo, esto se pone rojo. La versión anterior de este test
    // llamaba dos veces a `semillaDeContenido` y comparaba — `===` por construcción, verde siempre.
    for (const [v, g] of GEMELOS) {
      const a = semillasDeHoja('gem', 'recibo_pago', v, '03');
      const b = semillasDeHoja('gem', 'recibo_pago', g, '03');
      expect(a.contenido).toBe(b.contenido);
      expect(a.contenidoDe).toBe(g);
      expect(rngDe(`${a.contenido}|fuente`)()).toBe(rngDe(`${b.contenido}|fuente`)());
      // El eje que SÍ cambia: la semilla de estilo, que es la que dibuja el trazo.
      expect(a.estilo).not.toBe(b.estilo);
    }
    // Dos letras de relleno distinto no comparten papel: si lo hicieran, la resta F−A restaría datos.
    expect(semillasDeHoja('gem', 'recibo_pago', 'F', '01').contenido)
      .not.toBe(semillasDeHoja('gem', 'recibo_pago', 'D', '01').contenido);
    expect(semillasDeHoja('gem', 'comprobante_entrega', 'E', '04').contenido)
      .not.toBe(semillasDeHoja('gem', 'comprobante_entrega', 'B', '04').contenido);
  });
});

describe('verdad de terreno ↔ papel impreso', () => {
  for (const { tipo, doc, valores } of casos) {
    const huecos = new Set(Object.keys(valores(doc as never)));
    const verdad = verdadDe(doc as never);

    test(`${tipo}: ningún id sembrado con valor queda sin hueco que lo imprima`, () => {
      const huerfanos = Object.entries(verdad)
        .filter(([id, v]) => v != null && !SIN_HUECO_DE_VALOR.has(id))
        .filter(([id]) => !(HUECO_POR_ID_GT[id] ?? [id]).some((h) => huecos.has(h)))
        .map(([id]) => id);
      expect(huerfanos).toEqual([]);
    });

    test(`${tipo}: ningún hueco impreso queda sin verdad que lo coteje`, () => {
      // La otra dirección del mismo descuadre: rellenos sin fila siembran papel con un dato que nada
      // comprueba, que es el «ok sin verdad» (H2) que el informe separatea a propósito.
      const sinVerdad = [...huecos].filter((h) => !(h in verdad) && !GT_POR_HUECO.has(h));
      expect(sinVerdad).toEqual([]);
    });

    test(`${tipo}: la firma es tinta y se siembra en blanco a propósito, nunca con texto`, () => {
      const firmas = Object.keys(verdad).filter((k) => k.startsWith('firma_'));
      expect(firmas.length).toBeGreaterThan(0);
      for (const f of firmas) expect(verdad[f]).toBeNull();
    });
  }
});

// Todo lo de arriba contrasta la verdad contra `valoresDel*`, que es la MISMA lista derivada del
// mapa de huecos: se mide contra sí misma. Este bloque baja a la plantilla leída del banco, que es
// el papel de verdad. Si el `.html` perdiera un hueco, `rellenar` lo ignora en silencio y se sembraría
// una fila de `campo_esperado` que ninguna hoja imprime — con el suite actual, en verde.
describe('la verdad concuerda con el .html del banco (no solo con el mapa de huecos)', () => {
  /** Huecos del papel que legítimamente no llevan valor: las casillas de firma (llevan trazo, no
   *  cadena) y la línea de fecha preimpresa del comprobante. Cualquier otro es un descuadre. */
  const SIN_VALOR_ESPERABLE = new Set(['firma_emisor', 'firma_pagador', 'firma_comprador', 'fecha_entrega']);

  for (const tipo of ['recibo_pago', 'comprobante_entrega'] as Tipo[]) {
    const doc = tipo === 'recibo_pago' ? reciboFicticio('audit|papel|1') : comprobanteFicticio('audit|papel|1');
    const valores = Object.keys((tipo === 'recibo_pago' ? valoresDelRecibo : valoresDelComprobante)(doc as never));
    const papel = huecosDePlantilla(tipo);

    test(`${tipo}: cada hueco con valor tiene dónde escribirse en el papel`, () => {
      if (!papel) return; // el corpus vive fuera del repo (§9): en otra máquina no hay `.html` que leer
      expect(papel.filter((h) => !valores.includes(h) && !SIN_VALOR_ESPERABLE.has(h))).toEqual([]);
      expect(valores.filter((h) => !papel.includes(h))).toEqual([]);
    });

    test(`${tipo}: cada id sembrado como verdad tiene dónde imprimirse en este papel`, () => {
      if (!papel) return;
      const sinPapel = Object.entries(verdadDe(doc as never))
        .filter(([id, v]) => v != null && !SIN_HUECO_DE_VALOR.has(id))
        .flatMap(([id]) => HUECO_POR_ID_GT[id] ?? [id])
        .filter((h) => !papel.includes(h));
      expect([...new Set(sinPapel)]).toEqual([]);
    });
  }
});

// Tarea #40: el banco se ata a un `cliente` de la base. Que la fila `documento.cliente_id` exista no
// prueba nada si el papel no lo nombra (medido: las 60 hojas del lote #39 no mencionaban a ninguno de
// los 5), así que lo que se exige aquí es que el nombre del cliente esté IMPRESO y SEMBRADO a la vez,
// derivado del mismo objeto. Un `aplicarCliente` que tocara `verdadDe` y no el papel volvería rojo.
describe('hoja atada a un cliente de la base', () => {
  test('la cédula se separa de su etiqueta y NO se re-agrupa con puntos', () => {
    // Re-agrupar («9100000001» → «910.000.001») sería escribir la verdad a medida de lo que se
    // cree que va a leer el OCR, que es exactamente lo que prohíbe la regla 7.
    for (const c of CLIENTES) {
      const { etiqueta, numero } = documentoDelCliente(c.documento);
      expect(etiqueta).toBe('CC');
      expect(numero).toBe(c.documento.replace(/^CC /, ''));
      expect(numero).not.toContain('.');
      expect(numero).not.toContain(' ');
    }
    // Formas que también llegan: sin etiqueta, vacía y nula.
    expect(documentoDelCliente('98.442.107')).toEqual({ etiqueta: null, numero: '98.442.107' });
    expect(documentoDelCliente('')).toEqual({ etiqueta: null, numero: '' });
    expect(documentoDelCliente(null)).toEqual({ etiqueta: null, numero: '' });
  });

  for (const c of CLIENTES) {
    test(`${c.id}: su nombre sale del papel Y de la verdad, del mismo objeto`, () => {
      for (const tipo of ['recibo_pago', 'comprobante_entrega'] as Tipo[]) {
        const doc = (tipo === 'recibo_pago' ? reciboFicticio : comprobanteFicticio)(`cli|${c.id}|1`) as never;
        aplicarCliente(doc, c);
        const imprime = (tipo === 'recibo_pago' ? valoresDelRecibo : valoresDelComprobante)(doc);
        const verdad = verdadDe(doc);
        const campo = tipo === 'recibo_pago' ? 'pagador_nombre' : 'nombre_comprador';
        expect(verdad[campo]).toBe(c.nombre);
        // El hueco que lo imprime lleva el MISMO string: si `valoresDel*` y `verdadDe` derivaran de
        // listas separadas, aquí aparecería la diferencia.
        expect(imprime[campo]).toBe(verdad[campo]);
        // Y la cédula, en la forma que imprime cada papel (el recibo pone solo el número porque el
        // rótulo «DNI» va preimpreso; el comprobante compone etiqueta + número en un hueco).
        const { numero } = documentoDelCliente(c.documento);
        if (tipo === 'recibo_pago') {
          expect(imprime.pagador_documento).toBe(numero);
          expect(verdad.pagador_dni).toBe(numero);
        } else {
          expect(imprime.documento_comprador).toBe(`CC ${numero}`);
          expect(verdad.documento_comprador).toBe(`CC ${numero}`);
        }
      }
    });
  }

  test('el cliente no se disfaza de otras partes del papel: emisor, importe y artículo intactos', () => {
    const antes = reciboFicticio('iso|recibo|1');
    const despues = reciboFicticio('iso|recibo|1');
    aplicarCliente(despues, CLIENTES[2]!);
    expect(despues.emisor).toEqual(antes.emisor);
    expect(despues.importe).toEqual(antes.importe);
    expect(despues.numero_recibo).toBe(antes.numero_recibo);
    expect(despues.concepto).toBe(antes.concepto);
    expect(despues.fecha).toEqual(antes.fecha);
    expect(despues.pagador.nombre).toBe(CLIENTES[2]!.nombre);
    // `cliente` no tiene columna `cargo`, y `direccion` está en una sola columna mientras el
    // comprobante tiene cuatro huecos: forcejearlos sería deducir (regla 7).
    expect(despues.pagador.cargo).toBe(antes.pagador.cargo);
    expect(despues.pagador.empresa).toBe(CLIENTES[2]!.empresa);
    expect(despues.pagador.cif).toBe(CLIENTES[2]!.cif);

    const compAntes = comprobanteFicticio('iso|comp|1');
    const comp = comprobanteFicticio('iso|comp|1');
    const direccion = { ...comp.direccion };
    aplicarCliente(comp, CLIENTES[0]!);
    expect(comp.direccion).toEqual(direccion);
    expect(comp.articulo).toBe(compAntes.articulo);
    expect(comp.numero_operacion).toBe(compAntes.numero_operacion);
    expect(comp.comprador.nombre).toBe(CLIENTES[0]!.nombre);
    expect(comp.comprador.telefono).toBe(CLIENTES[0]!.telefono);
  });

  test('la rotación cubre a todos los clientes y solo depende del índice de la hoja', () => {
    const ids = [1, 2, 3, 4, 5].map((n) => clientePara(CLIENTES, n)!.id);
    expect([...ids].sort()).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
    expect(clientePara(CLIENTES, 6)!.id).toBe('A1');
    expect(clientePara([], 1)).toBeNull();
    // Una posición distinta cambia de cliente; la misma posición, no (es lo que hace que `A-03` y
    // `F-03` sigan siendo el mismo papel con y sin tinta, el par que mide #39).
    expect(clientePara(CLIENTES, 3)!.id).not.toBe(clientePara(CLIENTES, 4)!.id);
  });
});
