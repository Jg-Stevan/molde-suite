// Puente LECTURA → DESTINO del diccionario (2026-12-09). La simulación de entrega
// física parte de una lectura de Tamiz (`campos[]` con ids del MOLDE), no de un
// `documento.id` sembrado: dado `(tipo, campos leídos)`, ¿a qué cliente pertenece el
// papel y dónde se guarda si el veredicto es válido?
//
// Reglas (fijadas en el plan aprobado y en `diccionario.test.ts`):
//   · La clave es el id del MOLDE declarado en `IDENTIFICADORES_POR_TIPO` — el motor
//     devuelve esos ids, no los del GT.
//   · Comparación EXACTA normalizada (trim + mayúsculas), nunca «contiene»: la
//     identidad no puede colisionar por subcadena (a diferencia del match de cotejo).
//   · Si varias filas casan y se contradicen en el cliente, NO resuelve: un destino
//     dudoso es peor que «sin destino → revisión».
//   · Función pura sobre una `Database` ya abierta: no crea bases ni escribe (H5).

import type { Database } from 'bun:sqlite';
import { IDENTIFICADORES_POR_TIPO, obligatoriosDelMolde } from './molde.ts';

export type Resolved = { cliente_id: string; nombre: string; destino: string };
export type MotivoSinResolver =
  | 'tipo_desconocido'
  | 'sin_claves'
  | 'clave_sin_valor'
  | 'papel_no_registrado';
export type SinResolver = { motivo: MotivoSinResolver; detalle: string };
export type ResultadoDestino = Resolved | SinResolver;

type FilaDic = { campo_id: string; valor: string; cliente_id: string | null; destino: string | null };

function normalizar(valor: string): string {
  return valor.trim().toUpperCase();
}

export function resolverDestino(
  db: Database,
  tipo: string,
  campos: Record<string, string>,
): ResultadoDestino {
  const identificadores = IDENTIFICADORES_POR_TIPO[tipo];
  if (!identificadores?.length) {
    return {
      motivo: 'tipo_desconocido',
      detalle: `'${tipo}' no tiene identificadores en IDENTIFICADORES_POR_TIPO`,
    };
  }
  const tieneTabla = db
    .prepare("SELECT 1 t FROM sqlite_master WHERE type='table' AND name='diccionario'")
    .get();
  if (!tieneTabla) {
    return { motivo: 'papel_no_registrado', detalle: 'la base no tiene tabla diccionario (sembrada con `--crear`)' };
  }

  const declarados = identificadores.filter((c) => c in campos);
  if (!declarados.length) {
    return { motivo: 'sin_claves', detalle: `ningún identificador de ${tipo} vino en la lectura` };
  }
  const conValor = declarados.filter((c) => normalizar(campos[c] ?? '').length > 0);
  if (!conValor.length) {
    return { motivo: 'clave_sin_valor', detalle: 'los identificadores llegaron vacíos' };
  }

  const buscar = db.prepare(
    'SELECT campo_id, valor, cliente_id, destino FROM diccionario WHERE tipo = ? AND campo_id = ?',
  );
  const coincidencias: FilaDic[] = [];
  for (const campo of conValor) {
    const objetivo = normalizar(campos[campo]);
    const filas = buscar.all(tipo, campo) as FilaDic[];
    // Normalización en JS, no `UPPER(TRIM(...))` en SQL: el UPPER de SQLite es ASCII y
    // los rótulos del diccionario no tienen por qué serlo para siempre.
    for (const fila of filas) {
      if (normalizar(fila.valor) === objetivo) coincidencias.push(fila);
    }
  }
  if (!coincidencias.length) {
    return { motivo: 'papel_no_registrado', detalle: 'ninguna fila del diccionario casa con la lectura' };
  }

  const clientes = new Set(coincidencias.map((f) => f.cliente_id));
  if (clientes.size !== 1 || clientes.has(null)) {
    return {
      motivo: 'papel_no_registrado',
      detalle: `las coincidencias se contradicen en el cliente (${[...clientes].join(' / ') ?? 'sin cliente'})`,
    };
  }
  const cliente_id = [...clientes][0] as string;
  const cliente = db.prepare('SELECT nombre FROM cliente WHERE id = ?').get(cliente_id) as
    | { nombre: string }
    | null;
  if (!cliente) {
    return { motivo: 'papel_no_registrado', detalle: `la fila aponta al cliente ${cliente_id}, que no existe` };
  }
  const destino =
    coincidencias.find((f) => f.destino)?.destino ?? `clientes/${cliente_id}`;
  return { cliente_id, nombre: cliente.nombre, destino };
}

// ── COMPLETACIÓN POST-VEREDICTO (H6 / D1) ────────────────────────────────────────
//
// Tras el veredicto del arnés, algunos campos OPCIONALES que el molde declara pueden no
// llegar en la lectura. El maestro de la empresa simulada (la tabla `cliente`) tiene esos
// valores — el papel se imprime con el nombre, documento y teléfono del cliente.
// `contextoDelCliente` completa desde el maestro SOLO lo que el molde declara opcional y
// que no sea firma, y NUNCA toca obligatorios ni firmas: completar esos sería fabricar el
// veredicto. Función pura, de solo lectura, y devuelve el ORIGEN de cada dato para que
// `contenidoTicket` lo marque `[origen: diccionario]` y no finja que vino del OCR.
//
// Además CRUCEA: si un campo sí se leyó y el maestro trae un valor DISTINTO, se reporta
// como conflicto (no se sobreescribe). La lectura manda; el maestro solo es pista.
//
// D1: `departamento` NO está en `CRUCE_MAESTRO` — el maestro simulado no tiene esa columna
// y el papel no la imprime, así que no hay nada que completar sin inventar un dato.

export type CampoConOrigen = { valor: string; origen: 'ocr' | 'diccionario' };
export type ContextoCliente = {
  completados: Record<string, CampoConOrigen>;
  conflictos: string[];
};

/** Campos del maestro cruzables con el papel y completables. Clave = id del MOLDE;
 *  `columna` = columna de `cliente`; `tipos` = tipos que declaran ese campo. */
const CRUCE_MAESTRO: Record<string, { columna: string; tipos: string[] }> = {
  nombre_comprador: { columna: 'nombre', tipos: ['comprobante_entrega'] },
  documento_comprador: { columna: 'documento', tipos: ['comprobante_entrega'] },
  telefono: { columna: 'telefono', tipos: ['comprobante_entrega'] },
};

/** Un dato de identidad (firma/rúbrica/sello) nunca se completa desde el maestro: la tinta
 *  se mide en la foto, no se deduce de una tabla. */
const CAMPOS_FIRMA = /firma|rubrica|sello/;

export function contextoDelCliente(
  db: Database,
  tipo: string,
  clienteId: string,
  campos: Record<string, string>,
): ContextoCliente {
  const completados: Record<string, CampoConOrigen> = {};
  const conflictos: string[] = [];
  const obligatorios = obligatoriosDelMolde(tipo);
  const cliente = db.prepare('SELECT * FROM cliente WHERE id = ?').get(clienteId) as
    | Record<string, unknown>
    | undefined;
  if (!cliente) return { completados, conflictos };

  for (const [campo, { columna, tipos }] of Object.entries(CRUCE_MAESTRO)) {
    if (!tipos.includes(tipo)) continue;
    const maestro = cliente[columna];
    const leido = (campos[campo] ?? '').trim();
    // (1) CRUCE — vale también para obligatorios: si lectura y maestro discrepan, es un
    // conflicto que conviene decir (la lectura manda; jamás se sobreescribe).
    if (leido && typeof maestro === 'string' && maestro.trim() && normalizar(leido) !== normalizar(maestro)) {
      conflictos.push(`${campo}: leído «${leido}» ≠ maestro «${maestro.trim()}»`);
    }
    // (2) COMPLETACIÓN — solo opcional, no firma, y solo si la lectura no lo trajo ya.
    if (leido) continue;
    if (obligatorios.has(campo)) continue;
    if (CAMPOS_FIRMA.test(campo)) continue;
    if (typeof maestro !== 'string' || !maestro.trim()) continue;
    completados[campo] = { valor: maestro.trim(), origen: 'diccionario' };
  }
  return { completados, conflictos };
}