// Fase #60 (primera mitad): detectar huecos y clasificarlos por su RÓTULO IMPRESO.
//
// Los fixtures son plantillas mínimas escritas aquí, con valores visiblemente de prueba:
// las del banco (`BANCO-IMAGENES/**`) NO se copian al repo — contienen nombre y cédula de
// una persona real, y la regla V6 del dueño no admite retranscribirlas ni como ejemplo. La
// estructura es la misma (`<b>` + `.lbl`/`.val` + `table.firmas` / `.firma-linea`), así que
// lo que se fija es la CLASIFICACIÓN, que es lo fácil de romper.
//
// Ejecutar: bun test scripts/empresa/plantilla.test.ts

import { describe, expect, test } from 'bun:test';

import {
  manuscritoDe, rellenar, slotsDeHoja, sobrevivientesDePlantilla, valoresDelComprobante,
  valoresDelRecibo, type Slot,
} from './plantilla.ts';
import { comprobanteFicticio, enteroALetras, importeALetras, reciboFicticio, rngDe, trazoDeFirma } from './ficcion.ts';

/** Recibo mínimo: las dos partes, la fecha en tres piezas, importe, concepto, las dos
 *  líneas de pago y la tabla de firmas. Los rótulos son LITERALMENTE los del banco. */
const RECIBO = `<div class="hoja">
  <h1>RECIBO DE PAGO</h1>
  <div class="fechas">
    Fecha: <b>01</b> de <b>maya</b> de <b>2019</b><br>
    N.º Recibo: <b>REC-2019-0001</b>
  </div>
  <p class="parrafo">
    D. <b>Nombre Uno</b>, con C.C <b>11.222.333</b>, en calidad de
    <b>Cargo Uno</b>, de la empresa <b>Empresa Uno</b>, con RUT <b>111-1</b>.
  </p>
  <p class="parrafo">
    Recibí de: D. <b>Nombre Dos</b>, con DNI <b>44.555.666</b>, en calidad
    de <b>Cargo Dos</b>, de la empresa <b>Empresa Dos</b>, con CIF <b>B-222</b>.
  </p>
  <p class="parrafo">La suma de: <b>10,00 €</b> (<b>Diez euros</b>)</p>
  <p class="parrafo">En concepto de: <b>Concepto uno.</b></p>
  <div class="bloque-bajo">
    <div class="fila-pago"><span class="etq">Forma de pago:</span><span class="dot">Efectivo</span></div>
    <div class="fila-pago"><span class="etq">Fecha de pago:</span><span class="dot">09/09/2019</span></div>
    <table class="firmas"><tbody><tr><td>Firma Emisor </td><td>Firma Receptor</td></tr></tbody></table>
  </div>
</div>`;

const COMPROBANTE = `<div class="hoja">
  <h1>COMPROBANTE DE ENTREGA DEL PRODUCTO</h1>
  <table class="grid"><tbody><tr>
    <td colspan="2"><span class="lbl">Nombre y apellido:</span><span class="val">Nombre Tres (Dato variable)</span></td>
  </tr><tr>
    <td><span class="lbl">Número de Documento:</span><span class="val">CC 1.111.222.333 (vari)</span></td>
    <td><span class="lbl">Teléfono:</span><span class="val">300 000 0000 (vari)</span></td>
  </tr><tr>
    <td colspan="2"><span class="lbl">Dirección de entrega</span>
      <table class="grid"><tbody><tr>
        <td><span class="mini">CALLE</span><span class="val">Calle 1 # 2-3 (vari)</span></td>
        <td><span class="mini">NRO.</span><span class="val">2-3 (vari)</span></td>
        <td><span class="mini">PISO</span><span class="val">4 (vari)</span></td>
        <td><span class="mini">DPTO.</span><span class="val">401 (vari)</span></td>
      </tr></tbody></table>
    </td>
  </tr><tr>
    <td><span class="lbl">Artículo:</span><span class="val">Nevera 100 L (vari)</span></td>
    <td><span class="lbl">N.º Operación:</span><span class="val">OP-2026-1 (vari)</span></td>
  </tr><tr>
    <td colspan="2"><span class="lbl">Descripción:</span><span class="val">Nuevo en caja. (vari)</span></td>
  </tr></tbody></table>
  <table class="firmas"><tbody><tr>
    <td><div class="firma-linea"></div><div class="firma-cap">Firma del comprador o autorizado</div></td>
    <td><div class="firma-linea"></div><div class="firma-cap">Fecha de entrega</div></td>
  </tr></tbody></table>
</div>`;

const ids = (s: readonly Slot[]): string[] => [...s].sort((a, b) => (a.id < b.id ? -1 : 1)).map((s) => s.id);

describe('slotsDeHoja — el rol sale del rótulo impreso', () => {
  test('recibo: los 21 huecos clasificados, con la parte resuelta por el párrafo', () => {
    expect(ids(slotsDeHoja('recibo_pago', RECIBO))).toEqual([
      'concepto',
      'emisor_cargo',
      'emisor_cif',
      'emisor_documento',
      'emisor_empresa',
      'emisor_nombre',
      'fecha_anio',
      'fecha_dia',
      'fecha_mes',
      'fecha_pago',
      'firma_emisor',
      'firma_pagador',
      'forma_pago',
      'importe',
      'importe_letras',
      'numero_recibo',
      'pagador_cargo',
      'pagador_cif',
      'pagador_documento',
      'pagador_empresa',
      'pagador_nombre',
    ].sort());
  });

  test('la empresa del EMISOR no se confunde con la del PAGADOR (párrafo, no índice)', () => {
    const slots = slotsDeHoja('recibo_pago', RECIBO);
    const porId = new Map(slots.map((s) => [s.id, s]));
    // «de la empresa» aparece dos veces: cada una pertenece al párrafo donde está.
    expect(porId.has('empresa')).toBe(false);
    expect(porId.has('emisor_empresa')).toBe(true);
    expect(porId.has('pagador_empresa')).toBe(true);
    expect(porId.get('emisor_empresa')!.start).toBeLessThan(porId.get('pagador_empresa')!.start);
  });

  test('fecha en tres piezas: «de» solo significa fecha dentro de la línea de fecha', () => {
    expect(ids(slotsDeHoja('recibo_pago', RECIBO))).toContain('fecha_dia');
    expect(ids(slotsDeHoja('recibo_pago', RECIBO))).toContain('fecha_mes');
    expect(ids(slotsDeHoja('recibo_pago', RECIBO))).toContain('fecha_anio');
  });

  test('comprobante: los 10 datos + firma + fecha de entrega, y cero marcas «(vari)»', () => {
    expect(ids(slotsDeHoja('comprobante_entrega', COMPROBANTE))).toEqual([
      'articulo', 'calle', 'descripcion', 'documento_comprador', 'dpto', 'fecha_entrega',
      'firma_comprador', 'nombre_comprador', 'nro', 'numero_operacion', 'piso', 'telefono',
    ]);
  });

  test('un hueco sin rótulo reconocible NO se rellena por posición: se lanza', () => {
    const huerfano = RECIBO.replace(
      '<p class="parrafo">En concepto de: <b>Concepto uno.</b></p>',
      '<p class="parrafo">Observaciones: <b>Cosa sin ancla.</b></p>',
    );
    expect(() => slotsDeHoja('recibo_pago', huerfano)).toThrow(/hueco sin ancla reconocida en recibo_pago/);
  });

  test('quitar el «D.» deja el párrafo sin dueño: se lanza, no se asigna por orden', () => {
    const huerfano = RECIBO.replace('D. <b>Nombre Uno</b>', '<b>Nombre Uno</b>');
    expect(() => slotsDeHoja('recibo_pago', huerfano)).toThrow(/parte no clasificable|hueco duplicado/);
  });

  test('un párrafo de parte sin «D.» ni «Recibí de» es un error, no un adivinar', () => {
    const sinAncla = RECIBO.replace('Recibí de: D.', 'Recibí de');
    expect(() => slotsDeHoja('recibo_pago', sinAncla)).toThrow(/parte no clasificable|hueco sin ancla/);
  });

  test('los `.dot` vacíos (línea de puntos del concepto) no son huecos', () => {
    const conPuntos = RECIBO.replace(
      '<p class="parrafo">En concepto de: <b>Concepto uno.</b></p>',
      '<div class="fila-concepto"><span>En concepto de:</span><span class="dot"></span></div>',
    );
    expect(ids(slotsDeHoja('recibo_pago', conPuntos))).not.toContain('');
    expect(sobrevivientesDePlantilla(slotsDeHoja('recibo_pago', conPuntos), conPuntos).some((v) => /dot/.test(v))).toBe(false);
  });
});

describe('rellenar — solo cambia el contenido del hueco', () => {
  const recibo = reciboFicticio('r1');
  const v = valoresDelRecibo(recibo);

  test('los rótulos preimpuestos siguen y los valores de la muestra no', () => {
    const slots = slotsDeHoja('recibo_pago', RECIBO);
    const { hoja, aplicados } = rellenar(RECIBO, slots, v);
    for (const rótulo of ['La suma de:', 'En concepto de:', 'Recibí de:', 'de la empresa', 'Firma Emisor', 'Forma de pago:']) {
      expect(hoja).toContain(rótulo);
    }
    expect(slots.length).toBe(21);
    // Sin `trazos`, las dos casillas de firma quedan vacías: 19 huecos escritos.
    expect(aplicados.length).toBe(19);
    expect(sobrevivientesDePlantilla(slots, hoja)).toEqual([]);
  });

  test('cada valor generado aparece en su sitio (el del emisor NO en el párrafo del pagador)', () => {
    const { hoja } = rellenar(RECIBO, slotsDeHoja('recibo_pago', RECIBO), v);
    const parrafo = (empieza: string): string => {
      const i = hoja.indexOf(empieza);
      return hoja.slice(i, hoja.indexOf('</p>', i));
    };
    expect(parrafo('D. ')).toContain(v.emisor_nombre);
    expect(parrafo('D. ')).not.toContain(v.pagador_nombre);
    expect(parrafo('Recibí de:')).toContain(v.pagador_nombre);
    expect(parrafo('Recibí de:')).not.toContain(v.emisor_nombre);
  });

  test('manuscrito: el hueco sale con fuente de letra y el impreso sin ella', () => {
    const { hoja } = rellenar(RECIBO, slotsDeHoja('recibo_pago', RECIBO), v, {
      manuscrito: manuscritoDe('recibo_pago', 'C'),
      fuente: 'Ink Free',
    });
    expect(hoja).toContain(`font-family:'Ink Free'`);
    // VAR C = operación y cierre a mano: el nombre del emisor sigue IMPRESO.
    const i = hoja.indexOf(v.emisor_nombre);
    expect(hoja.slice(Math.max(0, i - 200), i)).not.toContain('font-family:');
    const j = hoja.indexOf(v.importe);
    expect(hoja.slice(Math.max(0, j - 260), j)).toContain('font-family:');
  });

  test('VAR A no escribe nada en las casillas de firma; VAR B sí', () => {
    const slots = slotsDeHoja('recibo_pago', RECIBO);
    const sinTinta = rellenar(RECIBO, slots, v, { trazos: {} });
    expect(sinTinta.aplicados).not.toContain('firma_emisor');
    const conTinta = rellenar(RECIBO, slots, v, { trazos: { firma_emisor: trazoDeFirma('x'), firma_pagador: trazoDeFirma('y') }, manuscrito: manuscritoDe('recibo_pago', 'B') });
    expect(conTinta.aplicados).toContain('firma_emisor');
    expect(conTinta.hoja).toContain('<svg');
    // La palabra «Firma» sigue dentro de la celda, después del trazo (§9c del dueño).
    const celda = conTinta.hoja.slice(conTinta.hoja.indexOf('<td>'), conTinta.hoja.indexOf('</td>') + 5);
    expect(celda).toContain('<svg');
    expect(celda).toContain('Firma Emisor');
  });

  test('comprobante: las marcas «(vari)» desaparecen y el documento queda legible', () => {
    const x = comprobanteFicticio('c1');
    const slots = slotsDeHoja('comprobante_entrega', COMPROBANTE);
    const { hoja } = rellenar(COMPROBANTE, slots, { ...valoresDelComprobante(x) });
    expect(hoja).not.toContain('(vari)');
    expect(hoja).not.toContain('Dato variable');
    expect(hoja).toContain(`${x.docEtiqueta} ${x.comprador.documento}`);
    expect(sobrevivientesDePlantilla(slots, hoja)).toEqual([]);
  });

  test('fecha de entrega manuscrita dentro de su línea, antes del rótulo', () => {
    const x = comprobanteFicticio('c2');
    const slots = slotsDeHoja('comprobante_entrega', COMPROBANTE);
    const { hoja } = rellenar(COMPROBANTE, slots, valoresDelComprobante(x), {
      fechaEntrega: x.fecha_entrega.largo,
      trazos: { firma_comprador: trazoDeFirma('f') },
    });
    const linea = hoja.indexOf('<div class="firma-linea">');
    const cap = hoja.indexOf('Fecha de entrega');
    const escrito = hoja.slice(linea, cap);
    expect(escrito).toContain(x.fecha_entrega.largo);
    expect(hoja).toContain('Firma del comprador o autorizado');
  });

  test('V6: lo que se rellena no es fuga; lo que queda de la muestra sí', () => {
    const slots = slotsDeHoja('recibo_pago', RECIBO);
    // El fixture lleva «2019» preimpreso y el banco real también: si el valor generado
    // coincide con la muestra, la guarda no puede pararlo mirando solo la salida.
    const conAnio: Record<string, string> = { ...v, fecha_anio: '2019' };
    const { hoja } = rellenar(RECIBO, slots, conAnio);
    expect(sobrevivientesDePlantilla(slots, hoja, Object.values(conAnio))).toEqual([]);
    expect(sobrevivientesDePlantilla(slots, hoja)).toContain('fecha_anio: «2019»');
    // La hoja SIN rellenar, con el mismo registro de valores propios: la muestra ajena
    // («Nombre Uno», «Empresa Dos»…) tiene que seguir apareciendo como fuga.
    const intacta = sobrevivientesDePlantilla(slots, RECIBO, Object.values(conAnio));
    expect(intacta.length).toBeGreaterThan(10);
    expect(intacta.some((x) => x.startsWith('emisor_nombre:'))).toBe(true);
    expect(intacta.some((x) => x.startsWith('fecha_anio:'))).toBe(false);
  });

  test('un hueco sin valor en el registro es un error ruidoso (no se deja la muestra)', () => {
    const slots = slotsDeHoja('recibo_pago', RECIBO);
    const incompleto: Record<string, string> = { ...v };
    delete incompleto.concepto;
    expect(() => rellenar(RECIBO, slots, incompleto)).toThrow(/sin valor para el hueco concepto/);
  });

  test('hueco con valor vacío se deja EN BLANCO a propósito (el banco necesita casillas opcionales vacías)', () => {
    const slots = slotsDeHoja('comprobante_entrega', COMPROBANTE);
    const { hoja } = rellenar(COMPROBANTE, slots, { ...valoresDelComprobante(comprobanteFicticio('c3')), dpto: '' });
    expect(hoja).not.toContain('401 (vari)');
    expect(hoja).toContain('<span class="mini">DPTO.</span><span class="val"></span>');
  });
});

describe('ficcion — determinancia y formas de escribir del papel', () => {
  test('enteroALetras fija los casos que el papel escribe con apocope y irregulares', () => {
    expect(enteroALetras(1)).toBe('uno');
    expect(enteroALetras(100)).toBe('cien');
    expect(enteroALetras(101)).toBe('ciento uno');
    expect(enteroALetras(1000)).toBe('mil');
    expect(enteroALetras(21_000)).toBe('veintiún mil');
    expect(enteroALetras(999_999)).toBe('novecientos noventa y nueve mil novecientos noventa y nueve');
  });

  test('las cifras del GT curado, escritas como las escribe el papel', () => {
    expect(importeALetras(2480, 50)).toBe('dos mil cuatrocientos ochenta euros con cincuenta céntimos');
    expect(importeALetras(1250, 0)).toBe('mil doscientos cincuenta euros');
    expect(importeALetras(990, 40)).toBe('novecientos noventa euros con cuarenta céntimos');
    expect(importeALetras(12_000, 0)).toBe('doce mil euros');
    expect(importeALetras(475, 60)).toBe('cuatrocientos setenta y cinco euros con sesenta céntimos');
    expect(importeALetras(1, 1)).toBe('un euro con un céntimo');
  });

  test('misma semilla → mismo papel; semilla distinta → otro papel', () => {
    expect(reciboFicticio('S9')).toEqual(reciboFicticio('S9'));
    expect(reciboFicticio('S9').emisor.nombre).not.toBe(reciboFicticio('S10').emisor.nombre);
    expect(comprobanteFicticio('S9').articulo).not.toBe(comprobanteFicticio('S10').articulo);
  });

  test('todo nombre lleva el token Demo y todo documento empieza por 9 (V6 por construcción)', () => {
    for (let i = 0; i < 40; i += 1) {
      const r = reciboFicticio(`v${i}`);
      for (const p of [r.emisor, r.pagador]) {
        expect(p.nombre).toContain(' Demo ');
        expect(p.documento).toMatch(/^9[0-9]\.\d{3}\.\d{3}$/);
        expect(p.cif).toMatch(/^[BA]-99\d{6}$/);
      }
      const c = comprobanteFicticio(`v${i}`);
      expect(c.comprador.nombre).toContain(' Demo ');
      expect(c.comprador.documento).toMatch(/^9/);
      expect(c.numero_operacion).toMatch(/^OP-\d{4}-\d{6}$/);
    }
  });

  test('la fecha de pago es posterior a la de emisión (regla 3 del banco: respaldo cruzado)', () => {
    for (let i = 0; i < 30; i += 1) {
      const r = reciboFicticio(`f${i}`);
      const emision = Date.UTC(Number(r.fecha.anio), ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'].indexOf(r.fecha.mes), Number(r.fecha.dia));
      const [dd, mm, yyyy] = r.fecha_pago.corta.split('/').map(Number);
      expect(Date.UTC(yyyy, mm - 1, dd)).toBeGreaterThan(emision);
    }
  });

  test('el trazo de firma es SVG determinista y no es una caja rellena', () => {
    const a = trazoDeFirma('k');
    expect(a).toBe(trazoDeFirma('k'));
    expect(a).toContain('<path d="M');
    expect(a).toContain('fill="none"');
    expect(trazoDeFirma('otra')).not.toBe(a);
  });

  test('rngDe no depende del orden de nada y cae en [0,1)', () => {
    const r = rngDe('abc');
    const xs = Array.from({ length: 500 }, () => r());
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(new Set(xs).size).toBeGreaterThan(450);
  });
});
