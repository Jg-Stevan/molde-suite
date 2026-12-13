import { crearCliente } from './glpi-client';
import { crearManejadores } from '../../services/gestor-glpi/handlers';
import { claveDeEnsayo } from '../../services/gestor-glpi/entrega';

// Solo XAMPP local. Las entradas son valores ficticios de control, separados
// de la aplicación que debe volver a leerlos por sí misma.
async function preparar() {
  const { GLPI_LOTE_DEMO: lote, GLPI_USUARIO_LOCAL: usuarioLocal, GLPI_CLAVE_LOCAL: claveLocal } = process.env;
  if (!lote || !usuarioLocal || !claveLocal) throw Error('Falta el lote o el acceso local');
  const cliente = crearCliente({ baseUrl: 'http://127.0.0.1:8080/api.php/v1', usuarioLocal, claveLocal });
  const { buscar } = crearManejadores({ cliente, modo: 'v1' });
  const pruebas = ['RECIBO', 'ENTREGA'].map(tipo => {
    const llave = process.env['DEMO_' + tipo];
    const persona = process.env['DEMO_CLIENTE_' + tipo];
    if (!llave || !/^[A-Z0-9]{4,50}$/.test(llave) || !persona || !/^\d{6,20}$/.test(persona)) {
      throw Error('Faltan controles ficticios normalizados para ' + tipo);
    }
    return { tipo, clave: claveDeEnsayo(llave, lote), persona };
  });
  if (pruebas[0].clave === pruebas[1].clave) throw Error('Las claves de control deben ser distintas');
  await cliente.initSession();
  try {
    for (const { tipo, clave, persona } of pruebas) {
      const name = 'Tamiz DEMO ' + lote + ' ' + tipo;
      const content = '[TAMIZ_LLAVE:' + clave + '] [TAMIZ_CLIENTE:' + persona + ']';
      const coincidencias = await buscar({ identificadores: [{ rol: 'llave_primaria', valorNormalizado: clave }] });
      if (coincidencias.length > 1) throw Error('Clave ambigua para ' + tipo);
      const id = coincidencias.length === 1 ? Number(coincidencias[0].ticketId)
        : await cliente.createTicket({ name, content, status: 4, type: 2 });
      const t = await cliente.getTicket(id);
      if (t.name !== name || !String(t.content).includes(content)) throw Error('Destino distinto para ' + tipo);
      const docs = await cliente.listSubItems(id, 'Document_Item');
      console.log(tipo, id, 'estado', t.status, 'adjuntos', docs.length);
      if (Number(t.status) !== 4 || docs.length !== 0) throw Error('El lote ya fue utilizado');
    }
  } finally { await cliente.killSession(); }
}

preparar().catch(e => {
  console.error('Preparación interrumpida', /^(Falta|Clave |Destino |El lote|Las claves)/.test(e.message) ? e.message : 'Revisar acceso V1 y servidor local');
  process.exitCode = 1;
});
