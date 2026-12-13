import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { esMoldeUniversal } from '@molde-suite/scanner-core/contract';

const fixtures = 'packages/scanner-core/src/contract/__fixtures__';
const destino = process.argv.includes('--destino');
const fotos = destino || process.argv.includes('--fotos');
const salida = destino ? 'scripts/resultados/moldes-destino' : fotos ? 'scripts/resultados/moldes-fotos' : 'scripts/resultados/moldes-demo';
const casos = [
  ['recibo_pago', 'numero_recibo', 'pagador_dni'],
  ['comprobante_entrega_v2', 'numero_operacion', 'documento_comprador'],
] as const;

for (const [archivo, llave, cliente] of casos) {
  const molde: unknown = JSON.parse(readFileSync(join(fixtures, `${archivo}.molde.json`), 'utf8'));
  if (!esMoldeUniversal(molde)) throw new Error(`Fixture inválido: ${archivo}`);
  const campoLlave = molde.campos.find((c) => c.id === llave && c.obligatorio);
  const campoCliente = molde.campos.find((c) => c.id === cliente && c.obligatorio);
  if (!campoLlave || !campoCliente) throw new Error(`Identificadores obligatorios incompletos: ${archivo}`);
  campoLlave.esIdentificadorDestino = true;
  campoLlave.normalizador = 'alfanumerico_mayus';
  campoCliente.esIdentificadorDestino = true;
  campoCliente.normalizador = 'solo_digitos';
  if (archivo === 'recibo_pago' && campoCliente.limpiar_valor) {
    // El DNI del pagador sigue al encabezado de su párrafo. Una caja fija
    // puede caer en el párrafo del emisor cuando cambia el encuadre.
    campoCliente.estrategia = 'ancla_relativa';
    campoCliente.ancla = { texto: 'Recibí de' };
    campoCliente.zona = { x: 0, y: 0, w: 0.07, h: 0.018 };
    campoCliente.limpiar_valor = `^\\s*Recib[ií]\\s+de\\b[^;]*?${campoCliente.limpiar_valor}`;
    // Los cinco documentos de cliente del lote F tienen diez dígitos.
    // Se valida la pieza extraída completa antes de normalizarla para GLPI.
    campoCliente.patron = '^(?:\\d{1,3}(?:[.,]\\d{3}){1,2}|\\d[.,]\\d{3}[.,]\\d{3}[.,]\\d{3}|\\d{7,10})[A-Za-z]?$';
    const nombre = molde.campos.find((c) => c.id === 'pagador_nombre');
    if (!nombre?.limpiar_valor) throw new Error('Falta el contrato del nombre del pagador');
    nombre.estrategia = 'ancla_relativa';
    nombre.ancla = { ...campoCliente.ancla };
    nombre.zona = { ...campoCliente.zona };
    // El nombre debe venir del párrafo del pagador y terminar antes del rótulo del documento.
    nombre.limpiar_valor = '^\\s*Recib[ií]\\s+de\\s*[:.]?\\s*(?:(?:D[.,]|Dña\\.|Don|Doña)\\s*)?([^,;]+?),\\s*(?:con\\s+)?(?:DN[I1J\\]\\)\\}]|NIF|NIE|C\\.?\\s?C\\.?)';
    // En este formato el párrafo que emite declara RUT y el del pagador CIF.
    // Cada pieza se lee a la derecha de su propio rótulo medido.
    for (const [id, rotulo] of [['emisor_cif', 'con RUT'], ['pagador_cif', 'con CIF']] as const) {
      const fiscal = molde.campos.find((c) => c.id === id);
      if (!fiscal) throw new Error(`Falta el identificador fiscal: ${id}`);
      fiscal.estrategia = 'ancla_relativa';
      fiscal.ancla = { texto: rotulo };
      fiscal.zona = { x: 0, y: 0, w: 0.07, h: 0.018 };
      fiscal.extraccion = { modo: 'resto_linea' };
      fiscal.limpiar_valor = '^\\s*[:.]?\\s*([A-Za-z]-?\\d{7,9}|\\d{7,10}-\\d)(?=[\\s.,;]|$)';
    }
    const emisorNombre = molde.campos.find((c) => c.id === 'emisor_nombre');
    const emisorDocumento = molde.campos.find((c) => c.id === 'emisor_dni');
    if (!emisorNombre || !emisorDocumento) throw new Error('Faltan los campos de identidad del emisor');
    for (const campo of [emisorNombre, emisorDocumento]) {
      campo.estrategia = 'ancla_relativa';
      campo.ancla = { texto: 'con C.C' };
      campo.zona = { x: 0, y: 0, w: 0.07, h: 0.018 };
      campo.extraccion = { modo: 'linea_ancla' };
    }
    // El nombre precede al rótulo y el número lo sigue. El fragmento debe
    // contener la apertura del párrafo del emisor y el rótulo completo.
    const rotuloEmisor = ',\\s*con\\s+C\\.?\\s*C\\.?';
    const inicioEmisor = '^\\s*(?:D[.,]|Dña\\.|Don|Doña)\\s*';
    emisorNombre.limpiar_valor = `${inicioEmisor}([^,;]+?)${rotuloEmisor}`;
    emisorDocumento.limpiar_valor = `${inicioEmisor}[^,;]+?${rotuloEmisor}\\s*[:.]?\\s*((?:\\d[.,:]?){6,11}\\d)`;
    emisorDocumento.patron = campoCliente.patron;
    for (const [parte, fiscal, identidad, inicio] of [
      ['emisor', 'RUT', emisorNombre, `${inicioEmisor}[^,;]+?${rotuloEmisor}`],
      ['pagador', 'CIF', nombre, '^\\s*Recib[ií]\\s+de\\b[^;]*?\\bDNI'],
    ] as const) {
      const cargo = molde.campos.find((c) => c.id === `${parte}_cargo`);
      const empresa = molde.campos.find((c) => c.id === `${parte}_empresa`);
      if (!cargo?.patron || !empresa?.patron || !identidad.ancla) throw new Error(`Falta el contrato de partes: ${parte}`);
      for (const [campo, patron] of [[cargo, cargo.patron], [empresa, empresa.patron]] as const) {
        campo.estrategia = 'ancla_relativa';
        campo.ancla = { ...identidad.ancla };
        campo.zona = { ...identidad.zona };
        campo.extraccion = { modo: 'linea_ancla' };
        // Si no casa el recorte declarado, el párrafo crudo debe quedar en revisión.
        campo.patron = patron.replace(/^\^/, '^(?!.*\\b(?:calidad|empresa|RUT|CIF|DNI)\\b)');
      }
      const antesCargo = `${inicio}\\s*[:.]?\\s*[0-9.,]{7,16}\\s*,\\s*en\\s+calidad\\s+de\\s+`;
      const antesEmpresa = ',\\s*de\\s+la\\s+(?:empresa|compa[ñn][ií]a)\\s+';
      const despuesEmpresa = `\\s*,\\s*con\\s+${fiscal}\\b`;
      cargo.limpiar_valor = `${antesCargo}([^,;]+?)${antesEmpresa}`;
      empresa.limpiar_valor = `${antesCargo}[^,;]+?${antesEmpresa}([^,;]+?)${despuesEmpresa}`;
    }
  }
  if (archivo === 'comprobante_entrega_v2') {
    // El lote generado imprime la fecha en cursiva. Para manuscritos se mantiene
    // el molde original con revisión HTR. Un mes y año solos nunca bastan.
    const fecha = molde.campos.find(c => c.id === 'fecha_entrega');
    if (!fecha) throw new Error('Falta el campo de fecha de entrega');
    fecha.htr = false;
    // El OCR agrupa los rótulos de la dirección. Buscar en la misma fila que
    // PISO, pero leer únicamente la celda entre CALLE y PISO.
    const numero = molde.campos.find(c => c.id === 'numero_direccion');
    const piso = molde.campos.find(c => c.id === 'piso');
    if (!numero?.zona_busqueda || !piso?.zona_busqueda || !piso.zona) throw new Error('Fila incompleta');
    const x = numero.zona_busqueda.x - piso.zona_busqueda.x;
    numero.zona_busqueda = { ...piso.zona_busqueda };
    numero.zona = { x, y: 0, w: piso.zona.x - x, h: piso.zona.h };
    // La primera palabra de estas celdas empieza en el margen interior del
    // faro. Conservar el límite derecho para no invadir la columna siguiente.
    for (const c of molde.campos) {
      if ((c.id === 'calle' || c.id === 'articulo') && c.zona) {
        c.zona.w += c.zona.x;
        c.zona.x = 0;
      }
    }
    fecha.patron = '^(?:0?[1-9]|[12]\\d|3[01])\\s+de\\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\\s+de\\s+\\d{4}$';
    campoLlave.patron = '^OP-\\d{4}-\\d{6}$';
  }
  if (fotos) {
    for (const c of molde.campos) {
      // Los dos párrafos de esta variante usan DNI y CIF. Distinguir el
      // párrafo por su inicio y exigir que el CIF pertenezca a ese párrafo.
      if (c.id.startsWith('emisor_')) {
        c.ancla = { texto: 'con DNI', rect: { x: 0.29, y: 0.218, w: 0.057, h: 0.012 } };
        c.limpiar_valor = c.limpiar_valor?.replace('C\\.?\\s*C\\.?', 'DNI').replace('con\\s+RUT', 'con\\s+CIF');
      }
      if (c.id === 'emisor_cif' || c.id === 'pagador_cif') {
        const emisor = c.id === 'emisor_cif';
        if (!emisor) c.ancla = { texto: 'Recibí de' };
        c.extraccion = { modo: 'linea_ancla' };
        const inicio = emisor ? '(?:D[.,]|Dña\\.|Don|Doña)' : 'Recib[ií]\\s+de\\b';
        c.limpiar_valor = '^\\s*' + inicio + '[^;]*?\\bDNI\\b[^;]*?,\\s*con\\s+CIF\\s+([A-Za-z]-?\\d{7,9})(?=[\\s.,;]|$)';
      }
      if (c.id === 'firma_emisor' || c.id === 'firma_pagador') {
        // Ambas cajas dicen «Firma». El rótulo de la fila superior es único.
        c.estrategia = 'ancla_relativa';
        c.ancla = { texto: 'Fecha de pago', rect: { x: 0.129, y: 0.768, w: 0.11, h: 0.012 } };
        c.zona = { x: c.id === 'firma_emisor' ? 0.018 : 0.398, y: 0.026, w: 0.326, h: 0.052 };
        c.margen_muestra = c.id === 'firma_emisor'
          ? [0.074, 0.14, 0.074, 0.55]
          : [0.105, 0.38, 0.05, 0.55];
        delete c.relacion;
        delete c.zona_busqueda;
        delete c.ancla_respaldo;
      }
      if (c.id === 'firma_comprador') {
        c.ancla = { texto: 'Fecha de entrega', rect: { x: 0.64, y: 0.526, w: 0.11, h: 0.012 } };
        c.zona = { x: -0.49, y: -0.074, w: 0.29, h: 0.062 };
        c.margen_muestra = [0.15, 0.09, 0.20, 0.48];
      }
      if (c.id === 'documento_comprador') {
        // El OCR puede alternar punto y coma en los grupos de miles.
        // Nunca extraer un sufijo numérico suelto después de un separador.
        const identidad = '(?:CC|CE|TI|PE|PPT)\\s*(?:\\d{1,3}(?:[.,]\\d{3}){2,3}|\\d{7,12})';
        c.limpiar_valor = '^\\s*(' + identidad + ')\\s*$';
        c.patron = '^' + identidad + '$';
        const extraer = new RegExp(c.limpiar_valor, 'i');
        if (extraer.exec('CC 9,876.543.210')?.[1].replace(/\D/g, '') !== '9876543210' ||
            extraer.test('CC ?,876.543.210') || extraer.test('876.543.210') ||
            extraer.test('CC 9.876.543.210 123')) {
          throw new Error('El identificador debe conservar todos los grupos y no admitir sufijos');
        }
      }
      if (c.id === 'fecha_entrega') {
        c.htr = true;
        c.patron = c.patron?.replaceAll('\\s+de\\s+', '\\s+(?:de\\s+)?').replace('\\d{4}', '(?:\\d{2}|\\d{4})');
      }
      if (c.tipo === 'firma' || c.id === 'fecha_entrega') {
        const recibo = archivo === 'recibo_pago';
        const anclas = recibo ? [
          { texto: 'Fecha de pago', rect: { x: 0.129, y: 0.768, w: 0.11, h: 0.012 } },
          { texto: 'Forma de pago', rect: { x: 0.13, y: 0.740, w: 0.11, h: 0.013 } },
          { texto: 'En concepto de', rect: { x: 0.117, y: 0.372, w: 0.106, h: 0.012 } },
        ] : [
          { texto: 'Fecha de entrega', rect: { x: 0.64, y: 0.526, w: 0.11, h: 0.012 } },
          { texto: 'Descripción', rect: { x: 0.115, y: 0.357, w: 0.08, h: 0.011 } },
          { texto: 'N.º Operación', rect: { x: 0.585, y: 0.324, w: 0.105, h: 0.011 } },
        ];
        if (c.id === 'fecha_entrega') {
          c.estrategia = 'ancla_relativa';
          c.zona = { x: -0.10, y: -0.045, w: 0.32, h: 0.041 };
          c.margen_muestra = [0.09, 0.78, 0.09, 0.58];
          delete c.rescate_ancla;
          delete c.relacion;
          delete c.zona_busqueda;
        }
        c.ancla = anclas[0];
        const zona = c.zona;
        c.anclas = anclas.map(({ texto, rect }) => ({
          texto, rect, zona: { ...zona, x: zona.x + anclas[0].rect.x - rect.x, y: zona.y + anclas[0].rect.y - rect.y },
        }));
      }
    }
  }
  molde.envioAutomatico = true;
  const partes = /^(\d+)\.(\d+)\.(\d+)/.exec(molde.version);
  if (!partes) throw new Error(`Versión de referencia inválida: ${archivo}`);
  molde.version = `${partes[1]}.${partes[2]}.${Number(partes[3]) + (archivo === 'recibo_pago' ? 8 : 3)}`;
  if (fotos) molde.version = archivo === 'recibo_pago' ? '2.7.19' : '1.4.8';
  if (destino) {
    const recibo = archivo === 'recibo_pago';
    molde.version = recibo ? '2.8.0' : '1.5.3';
    molde.descripcion = recibo
      ? 'Destino GLPI por número de recibo y documento del pagador. Exige ambas firmas.'
      : 'Destino GLPI por operación y documento del comprador. Exige la firma del comprador o autorizado.';
    // Los rótulos fijos ubican las firmas aunque su contenido no se extraiga.
    const identificacion = molde.identificacion;
    if (!identificacion) throw Error('Falta la identificación de ' + archivo);
    const normalizar = (s: string) => s.replace(/[\s:]/g, '').toLowerCase();
    for (const campo of molde.campos) {
      const a = campo.ancla;
      if (!a?.rect || campo.tipo !== 'texto' || campo.esIdentificadorDestino) continue;
      const existente = identificacion.anclas.find(r => normalizar(r.texto) === normalizar(a.texto));
      if (existente) existente.rect = a.rect;
      else if (['nombre_comprador', 'telefono', 'descripcion'].includes(campo.id)) {
        identificacion.anclas.push({ texto: a.texto, rect: a.rect });
      }
    }
    if (!recibo) {
      identificacion.minimo = 4;
      // El recorte inferior de la hoja cambia la escala vertical. Leer la
      // línea del valor por columna, sin cortar letras en una banda fija.
      for (const campo of [campoLlave, campoCliente]) {
        campo.extraccion = { modo: 'siguiente_linea', radio: 0.055 };
      }
      // La fila de operación baja hasta y=0.44 cuando falta el pie blanco.
      // Ampliar la búsqueda del rótulo, manteniendo la columna del valor.
      campoLlave.zona_busqueda = { x: 0.113, y: 0.22, w: 0.79254, h: 0.34 };
      campoCliente.zona_busqueda = { x: 0.09446, y: 0.09, w: 0.46954, h: 0.24 };
      const firma = molde.campos.find(c => c.id === 'firma_comprador');
      if (!firma?.anclas?.[0]) throw Error('Falta la referencia de la fecha de entrega');
      // Todas las referencias apuntan a la misma caja. Las leyendas del pie
      // siguen cerca aunque se recorte el margen blanco de la página.
      const locales = [
        { texto: 'Fecha de entrega', rect: { x: 0.64, y: 0.526, w: 0.11, h: 0.012 } },
        { texto: 'Firma del comprador o autorizado', rect: { x: 0.196, y: 0.525, w: 0.22, h: 0.012 } },
        { texto: 'Al firmar el comprobante', rect: { x: 0.105, y: 0.552, w: 0.149, h: 0.011 } },
        { texto: 'IMPORTANTE', rect: { x: 0.105, y: 0.579, w: 0.092, h: 0.011 } },
      ];
      for (const id of ['nombre_comprador', 'telefono']) {
        const rotulo = molde.campos.find(c => c.id === id)?.ancla;
        if (!rotulo?.rect) throw Error('Falta la referencia de ' + id);
        locales.push({ texto: rotulo.texto, rect: rotulo.rect });
      }
      firma.anclas = locales.map(({ texto, rect }) => ({
        texto, rect, zona: { ...firma.zona, x: 0.15 - rect.x, y: 0.452 - rect.y },
      }));
    }
    molde.campos = molde.campos.filter(c => c === campoLlave || c === campoCliente || c.tipo === 'firma');
    if (molde.campos.length !== (recibo ? 4 : 3)) throw Error('Revisar las firmas de ' + archivo);
    for (const campo of molde.campos) campo.obligatorio = true;
    molde.validaciones = molde.validaciones?.filter(v => v.regla === 'identidad' && v.expresion === cliente);
    delete molde.respaldos;
    if (molde.meta?.resumen) {
      const resumen = molde.meta.resumen;
      resumen.campos = molde.campos.map(c => c.id);
      if (resumen.etiquetas) {
        for (const id of Object.keys(resumen.etiquetas)) {
          if (!resumen.campos.includes(id)) delete resumen.etiquetas[id];
        }
      }
    }
  }
  if (!esMoldeUniversal(molde)) throw new Error(`Molde de demo inválido: ${archivo}`);
  mkdirSync(salida, { recursive: true });
  const ruta = join(salida, `${archivo}.molde.json`);
  writeFileSync(ruta, JSON.stringify(molde, null, 2) + '\n', 'utf8');
  console.log(`${ruta} · ${molde.version}`);
}
