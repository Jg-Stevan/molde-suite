/// <reference types="bun-types" />
// Resumen «Lo importante» de una corrida (fixture, sin OCR): rótulos por
// defecto Emisor/Receptor + DNI de cada parte, orden de fechas, importe y la
// config del molde (`meta.resumen`) que oculta filas y cambia rótulos.
// Ejecutar desde apps/molde-studio:  bun test tests/resumen-corrida.test.ts

import { describe, expect, test } from 'bun:test';

import { aplicarConfigResumen, resumenDeCorrida } from '@/lib/molde/resumen-corrida';import type { ResultadoCampoUniversal, ResultadoUniversal } from '@/lib/molde/universal-types';

function campo(parcial: Partial<ResultadoCampoUniversal> & { id: string }): ResultadoCampoUniversal {
  return {
    etiqueta: parcial.id,
    pagina: 1,
    tipo: 'texto',
    valor: null,
    estado: 'ok',
    conf: null,
    banderas: [],
    ...parcial,
  } as ResultadoCampoUniversal;
}

const CORRIDA = {
  paginas: [
    {
      pagina: 1,
      campos: [
        campo({ id: 'datos_receptor', etiqueta: 'Quién recibe', valor: 'Óptica Visión S.L., con DNI 48.221.907, en calidad de emisor' }),
        campo({ id: 'datos_pagador', etiqueta: 'Quién entrega', valor: 'Recibí de: D. Marcos Río, con DNI 12.345.678, como particular' }),
        campo({ id: 'fecha_pago', etiqueta: 'Fecha de pago', valor: '05/02/2026' }),
        campo({ id: 'fecha_emision', etiqueta: 'Fecha de emisión', valor: '03 de febrero de 2026' }),
        campo({ id: 'importe', etiqueta: 'Importe', valor: '1.250,00 €' }),
        campo({ id: 'forma_pago', etiqueta: 'Forma de pago', valor: 'Transferencia ES91 2100 0418 4502 0005 1332' }),
        campo({ id: 'numero_recibo', etiqueta: 'N.º de recibo', valor: 'REC-2026-014' }),
        campo({ id: 'firma_receptor', etiqueta: 'Firma del receptor', tipo: 'firma', valor: null, estado: 'firma_pendiente' }),
      ],
    },
  ],
} as unknown as ResultadoUniversal;

const resumen = resumenDeCorrida(CORRIDA);
const valorDe = (etiqueta: string) => resumen.filas.find((f) => f.etiqueta === etiqueta)?.valor;

describe('resumenDeCorrida', () => {
  test('partes con rótulos Emisor/Receptor y su DNI al lado', () => {
    expect(valorDe('Emisor')).toContain('Óptica Visión');
    expect(valorDe('DNI emisor')).toBe('48221907');
    expect(valorDe('Receptor')).toContain('Marcos Río');
    expect(valorDe('DNI receptor')).toBe('12345678');
  });

  test('fechas en orden emisión → pago y resto de datos declarados', () => {
    const etiquetas = resumen.filas.map((f) => f.etiqueta);
    expect(etiquetas.indexOf('Fecha de emisión')).toBeLessThan(etiquetas.indexOf('Fecha de pago'));
    expect(valorDe('Fecha de emisión')).toBe('03 de febrero de 2026');
    expect(valorDe('Fecha de pago')).toBe('05/02/2026');
    expect(valorDe('Importe')).toBe('1.250,00 €');
    expect(valorDe('Forma de pago')).toContain('Transferencia');
    expect(valorDe('N.º de recibo')).toBe('REC-2026-014');
  });

  test('la firma sin recorte no inventa imagen y conserva su estado', () => {
    const firma = resumen.filas.find((f) => f.etiqueta.startsWith('Firma'));
    expect(firma?.imagen).toBeNull();
    expect(firma?.estado).toBe('firma_pendiente');
  });

  test('un campo no leído se muestra «—» con estado sin lectura', () => {
    const sinLectura = resumenDeCorrida({
      paginas: [
        {
          pagina: 1,
          campos: [campo({ id: 'importe', etiqueta: 'Importe', valor: null, estado: 'no_encontrado' })],
        },
      ],
    } as unknown as ResultadoUniversal);
    const fila = sinLectura.filas.find((f) => f.etiqueta === 'Importe');
    expect(fila?.valor).toBe('—');
    expect(fila?.estado).toBe('no_encontrado');
  });
});

describe('aplicarConfigResumen (meta.resumen)', () => {
  test('renombra una fila sin tocar el valor', () => {
    const r = aplicarConfigResumen(resumen, { etiquetas: { datos_receptor: 'Cobrador' } });
    const fila = r.filas.find((f) => f.clave === 'datos_receptor');
    expect(fila?.etiqueta).toBe('Cobrador');
    expect(fila?.valor).toContain('Óptica Visión');
  });

  test('ocultar por id de campo esconde también su DNI', () => {
    const r = aplicarConfigResumen(resumen, { ocultos: ['datos_pagador'] });
    const claves = r.filas.map((f) => f.clave);
    expect(claves).not.toContain('datos_pagador');
    expect(claves).not.toContain('datos_pagador:dni');
    expect(claves).toContain('datos_receptor');
  });

  test('lista explícita: solo los declarados, en su orden, con su DNI al lado', () => {
    const r = aplicarConfigResumen(resumen, {
      campos: ['importe', 'datos_pagador', 'fecha_emision'],
    });
    expect(r.filas.map((f) => f.clave)).toEqual([
      'importe',
      'datos_pagador',
      'datos_pagador:dni',
      'fecha_emision',
    ]);
    // La firma no se declaró: no aparece; `otros` queda vacío.
    expect(r.filas.some((f) => f.clave.startsWith('firma'))).toBe(false);
    expect(r.otros).toEqual([]);
  });

  test('lista explícita vacía = resumen sin datos declarados', () => {
    const r = aplicarConfigResumen(resumen, { campos: [] });
    expect(r.filas).toEqual([]);
    expect(r.otros).toEqual([]);
  });

  test('declarar un campo que la heurística mandó a «otros» lo promueve', () => {
    // `fecha_emision` acaba en `otros` cuando la heurística no lo considera
    // «lo importante»; declararlo debe traerlo a las filas.
    const r = aplicarConfigResumen(resumen, { campos: ['fecha_emision'] });
    expect(r.filas.map((f) => f.clave)).toEqual(['fecha_emision']);
    expect(r.filas[0].valor).toBe('03 de febrero de 2026');
  });

  test('ids inexistentes en la lista se ignoran en silencio', () => {
    const r = aplicarConfigResumen(resumen, { campos: ['no_existe', 'importe'] });
    expect(r.filas.map((f) => f.clave)).toEqual(['importe']);
  });

  test('etiqueta y oculto se aplican también con lista explícita', () => {
    const r = aplicarConfigResumen(resumen, {
      campos: ['datos_receptor', 'importe'],
      etiquetas: { datos_receptor: 'Cobrador' },
      ocultos: ['datos_receptor'],
    });
    expect(r.filas.map((f) => f.clave)).toEqual(['importe']);
  });
});

// Valores CRUDOS de una corrida real (recibo imprimido, Firmas vacías):
// el resumen debe mostrar el dato clave, no la línea entera del OCR.
const CRUDA = {
  paginas: [
    {
      pagina: 1,
      campos: [
        campo({ id: 'datos_receptor', etiqueta: 'Quién recibe', valor: 'D. Lucía Torres Medina, con DNI 48.221.907, en calidad de Administrad' }),
        campo({ id: 'datos_pagador', etiqueta: 'Quién entrega', valor: 'D. Andrés Molina Castaño, con DNI 79,554,312, en calidad d el' }),
        campo({ id: 'fecha_emision', etiqueta: 'Fecha de emisión', valor: '02 de febrero de 2026' }),
        campo({ id: 'fecha_pago', etiqueta: 'Fecha de pago', valor: '_05/02/2026 > =— -' }),
        campo({ id: 'importe', etiqueta: 'Importe', valor: '1.250,00 € (mil doscientos cincuenta euros)' }),
        campo({ id: 'forma_pago', etiqueta: 'Forma de pago', valor: '_—Tramsferencia bancaria — cuenta ES91 2100 0418 4502 0005 1332 o _' }),
        campo({ id: 'numero_recibo', etiqueta: 'N.º de recibo', valor: ' N.º REC-2026-0157 ' }),
      ],
    },
  ],
} as unknown as ResultadoUniversal;

describe('datos clave del resumen sobre valores crudos del OCR', () => {
  const r = resumenDeCorrida(CRUDA);
  const fila = (clave: string) => r.filas.find((f) => f.clave === clave);

  test('partes: solo el nombre; el DNI va aparte y limpio', () => {
    expect(fila('datos_receptor')?.valor).toBe('Lucía Torres Medina');
    expect(fila('datos_receptor:dni')?.valor).toBe('48221907');
    expect(fila('datos_pagador')?.valor).toBe('Andrés Molina Castaño');
    expect(fila('datos_pagador:dni')?.valor).toBe('79554312');
  });

  test('fechas: la fecha numérica, sin el ruido de la línea', () => {
    expect(fila('fecha_pago')?.valor).toBe('05/02/2026');
    expect(fila('fecha_emision')?.valor).toBe('02 de febrero de 2026');
  });

  test('importe: la cifra, sin el importe en letras', () => {
    expect(fila('importe')?.valor).toBe('1.250,00 €');
  });

  test('forma de pago: el medio, sin la cuenta', () => {
    expect(fila('forma_pago')?.valor).toBe('Tramsferencia bancaria');
  });

  test('n.º de recibo: el identificador impreso', () => {
    expect(fila('numero_recibo')?.valor).toBe('REC-2026-0157');
  });

  test('campo sin lectura → «—» sin inventar nada', () => {
    const vacia = resumenDeCorrida({
      paginas: [{ pagina: 1, campos: [campo({ id: 'forma_pago', etiqueta: 'Forma de pago', valor: null, estado: 'no_encontrado' })] }],
    } as unknown as ResultadoUniversal);
    expect(vacia.filas.find((f) => f.clave === 'forma_pago')?.valor).toBe('—');
  });
});
