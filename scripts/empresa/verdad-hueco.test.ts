// Test de claves cruzadas (hueco ↔ verdad de terreno). El generador tiene dos listas literales
// gemelas — `valoresDel*` en `plantilla.ts` (lo que se IMPRIME) y `verdadDe` en `generar.ts` (lo que
// se SIEMBRA como verdad) — y nada las ataba: añadir un id a la verdad sin imprimirlo en el papel
// produce una fila que el cotejo reporta como «no cotejado», es decir NI suma acierto NI falla.
//
// Ejecutar: bun test scripts/empresa/verdad-hueco.test.ts

import { describe, expect, test } from 'bun:test';

import { comprobanteFicticio, reciboFicticio } from './ficcion.ts';
import { verdadDe } from './generar.ts';
import { valoresDelComprobante, valoresDelRecibo } from './plantilla.ts';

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
