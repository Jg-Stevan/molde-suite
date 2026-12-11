// Tests de los helpers puros de `scripts/gestor/envio.ts`.
//
// Solo funciones puras: NUNCA aquí el arnés (Tesseract tarda segundos por hoja), el
// shim (arranca un servidor y migra la base) ni la empresa.db real — importing este
// archivo no puede dejar nada abierto. Lo que sí se fija es lo que sostiene el flujo:
// de dónde sale el tipo, cómo se nombra el ticket (idempotencia) y qué se considera
// «papel válido». Sin subprocess y sin I/O, así que corre en milisegundos.

import { expect, test } from 'bun:test';
import { esValida, extraerCampos, inferirTipo, nombreTicket } from './envio.ts';

test('01-RECIBO-DE-PAGO → recibo_pago (aunque la ruta venga en minúsculas)', () => {
  expect(inferirTipo('C:/banco/3-DOCUMENTOS-IMPRESOS/01-RECIBO-DE-PAGO/real/recibo-01.jpg')).toBe('recibo_pago');
  expect(inferirTipo('banco/01-recibo-de-pago/escaneado/pag-01.png')).toBe('recibo_pago');
});

test('02-RECIBO-DE-ENTREGA → comprobante_entrega', () => {
  expect(inferirTipo('C:\\banco\\02-RECIBO-DE-ENTREGA\\real\\entrega-01.jpg')).toBe('comprobante_entrega');
});

test('03-GENERADOS/<tipo>/ → el tipo que declara el molde, con separadores Windows', () => {
  expect(inferirTipo('banco/03-GENERADOS/recibo_pago/A/REC-DEMO-0001.png')).toBe('recibo_pago');
  expect(inferirTipo('banco\\03-GENERADOS\\comprobante_entrega\\F\\ENT-DEMO-0002.png')).toBe('comprobante_entrega');
});

test('03-GENERADOS con carpeta que no es un tipo del molde → null (no se adivina)', () => {
  expect(inferirTipo('banco/03-GENERADOS/e26_acta_parcial/A/pag-01.png')).toBeNull();
});

test('ruta sin convención conocida → null', () => {
  expect(inferirTipo('C:/Users/JG/Downloads/fotos/pag-01.png')).toBeNull();
  expect(inferirTipo('')).toBeNull();
});

test('nombreTicket es determinista: el mismo papel siempre el mismo nombre', () => {
  expect(nombreTicket('recibo_pago', 'REC-DEMO-0001', 'A1')).toBe('recibo_pago · REC-DEMO-0001 · A1');
  // La idempotencia del gestor depende de que dos pasadas den la MISMA cadena.
  expect(nombreTicket('recibo_pago', 'REC-DEMO-0001', 'A1')).toBe(
    nombreTicket('recibo_pago', 'REC-DEMO-0001', 'A1'),
  );
  expect(nombreTicket('comprobante_entrega', 'ENT-DEMO-0002', 'A2')).not.toBe(
    nombreTicket('recibo_pago', 'ENT-DEMO-0002', 'A2'),
  );
});

test('extraerCampos conserva los strings con contenido y descarta el resto', () => {
  const campos = extraerCampos([
    { id: 'numero_recibo', valor: ' REC-DEMO-0001 ' },
    { id: 'importe', valor: '1.250,00 €' },
    { id: 'firma_pagador', valor: true }, // una firma NO es un dato que se pueda archivar
    { id: 'datos_emisor', valor: null },
    { id: 'concepto', valor: '   ' },
    { id: 'forma_pago', valor: 1 },
  ]);
  expect(campos).toEqual({ numero_recibo: ' REC-DEMO-0001 ', importe: '1.250,00 €' });
});

test('extraerCampos sobre una acta vacía → mapa vacío, nunca undefined', () => {
  expect(extraerCampos([])).toEqual({});
});

test('esValida solo admite el veredicto ENVIADA, no la bandera de archivado', () => {
  expect(esValida({ veredicto: 'ENVIADA' })).toBeTruthy();
  // `archivable` es la política de la FOTO de Tamiz (`status !== 'ENVIADA'`): es cierta justo
  // cuando el papel NO cerró, así que como admisión ticketeaba el incompleto y vetaba el válido.
  expect(esValida({ veredicto: 'DATOS_FALTANTES', archivable: true })).toBeFalsy();
  expect(esValida({ archivable: true })).toBeFalsy();
  expect(esValida({ archivable: undefined })).toBeFalsy();
  expect(esValida({})).toBeFalsy();
  expect(esValida({ veredicto: 'DOCUMENTO_NO_RECONOCIDO' })).toBeFalsy();
  // El nombre del dominio, exacto: nada de comparaciones tolerantes que se coman un estado nuevo.
  expect(esValida({ veredicto: 'enviada' })).toBeFalsy();
  expect(esValida({ veredicto: 'ENVIADA ' })).toBeFalsy();
});