// Puente VERDAD ↔ MOLDE. Lo que guarda `empresa.db` es la verdad de terreno con los
// ids del GT curado; lo que devuelve el motor son los ids del `.molde.json`. Si los
// dos nombres no se casan, el cotejo se cae en silencio y el informe dice «nada que
// objetar» sobre un vacío (eso es exactamente lo que la regla 7 no permite afirmar).
//
// Dos decisiones están escritas aquí en vez de repartidas por los scripts:
//
//  1. LA OBLIGATORIEDAD SE LE DEL MOLDE (H3). `scripts/empresa/base.ts` insertaba
//     las filas del GT real con `obligatorio = 1` a mano y tenía su propio conjunto
//     `oblig` para los sintéticos: dos verdades del mismo hecho, y contradichas
//     (medido 2026-12-04: `telefono`, `piso`, `dpto` y `descripcion` figuraban
//     obligatorias en la base mientras el molde las declara opcionales, y
//     `firma_comprador` es obligatoria en el molde sin fila ninguna en la verdad).
//     El molde es la única fuente: se lee `campos[].obligatorio` del fixture.
//
//  2. LOS IDS QUE NO CASAN SE NOMBRAN (H4). Un id de la verdad sin destino en el
//     molde no puede desaparecer del conteo: se etiqueta `huerfano` y se informa.
//
// Cero dependencias: `node:fs` + `JSON.parse` (AGENTS.md: «sin dependencias nuevas»).

import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));

/** Carpeta de los moldes golden del paquete (la única fuente de contratos). */
export const RUTA_FIXTURES = join(AQUI, '..', '..', 'packages', 'scanner-core', 'src', 'contract', '__fixtures__');

export type CampoMolde = { id: string; obligatorio: boolean; tipo: string | null };
export type MoldeInfo = { id: string; version: string; archivo: string; campos: CampoMolde[] };

const CACHE = new Map<string, MoldeInfo>();

/** Lee un `*.molde.json` de los fixtures. El `id` del molde es el nombre de archivo
 *  sin sufijo: es la cadena que `verificar.ts` guarda en `corrida.molde_id` cuando se
 *  pasa la ruta por `--molde`, y la que ya está en la base (`recibo_pago`). */
export function leerMolde(archivo: string): MoldeInfo {
  const cache = CACHE.get(archivo);
  if (cache) return cache;
  const ruta = join(RUTA_FIXTURES, archivo);
  if (!existsSync(ruta)) throw new Error(`molde no encontrado: ${ruta}`);
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(ruta, 'utf8'));
  } catch (e) {
    // No se inventa una estructura: si el molde no se lee, el puente se cae a voces.
    throw new Error(`no se pudo parsear ${ruta}: ${(e as Error).message}`);
  }
  const m = (json as { molde?: Record<string, unknown> }).molde ?? (json as Record<string, unknown>);
  // `obligatorio` se lee como `unknown`: los fixtures lo escriben `true`/`false`, pero un
  // edição a mano (o un export que arrastre 1/0 del sqlite) lo deja como número o cadena.
  const campos = ((m.campos ?? []) as { id: string; obligatorio?: unknown; tipo?: string }[]).map((c) => ({
    id: String(c.id),
    // El flag puede venir como booleano o como 1/0 según quién editó el molde.
    obligatorio: c.obligatorio === true || c.obligatorio === 1 || c.obligatorio === '1',
    tipo: c.tipo == null ? null : String(c.tipo),
  }));
  const info: MoldeInfo = {
    id: basename(archivo).replace(/\.molde\.json$/, ''),
    version: String(m.version ?? '?'),
    archivo,
    campos,
  };
  CACHE.set(archivo, info);
  return info;
}

/** Qué molde hace de control por tipo de documento. La clave es el `documento.tipo` que
 *  usa la verdad de la empresa y, para los papeles que solo viven en el banco de hojas, la
 *  misma cadena que `CARPETA_TIPO` del arnés — es la UNA verdad carpeta→tipo→molde (H3).
 *  No se deriva de `molde.documento` (`generico/recibo_pago`, `acta/e26_parcial`), que es la
 *  etiqueta del formulario, no la clave del registro.
 *
 *  `comprobante_entrega` apunta a **v2** y no a `comprobante_entrega.molde.json`
 *  (1.3.1): medido 2026-12-04, el GT curado del comprobante declara `calle`, `nro`,
 *  `piso` y `dpto`, y esos cuatro ids NO existen en el 1.3.1 ( ahí la dirección es un
 *  solo campo `direccion`). Son ids del 1.4.0, así que el 1.4.0 es el molde con el que
 *  se coteja esa verdad. Coste de la elección, y se informa: el 1.3.1 declara
 *  `titulo` obligatorio y el 1.4.0 no lo declara, así que `titulo` queda huérfano en
 *  los documentos de comprobante. */
export const MOLDE_POR_TIPO: Record<string, { archivo: string; porQue: string }> = {
  recibo_pago: {
    archivo: 'recibo_pago.molde.json',
    porQue: 'único molde de recibo de pago del repo; sus 12 ids son los que devuelve el motor',
  },
  comprobante_entrega: {
    archivo: 'comprobante_entrega_v2.molde.json',
    porQue: 'el GT curado del comprobante declara calle/nro/piso/dpto, ids que solo existen en el v2 (1.4.0)',
  },
  // Las actas entran al registro por la misma puerta que los recibos: `verificar-impresos`
  // lee el archivo de aquí y el motor no tiene ninguna rama especial por papel. No tienen
  // filas en la verdad de la empresa simulada (esa base modela una empresa con recibos), así
  // que su control es de clasificación y detección, no de cotejo contra base de datos.
  e26_acta_parcial: {
    archivo: 'e26_acta_parcial.molde.json',
    porQue: 'acta E26 saneada con `scripts/recetas/sanear-molde.ts`: anclas de rol, cero dato de papel',
  },
  e14_acta: {
    archivo: 'e14_acta.molde.json',
    porQue: 'acta E14 saneada con `scripts/recetas/sanear-molde.ts`: antes versionaba nombres de candidatos',
  },
};

export function moldeDeTipo(tipo: string): MoldeInfo | null {
  const conf = MOLDE_POR_TIPO[tipo];
  return conf ? leerMolde(conf.archivo) : null;
}

/** Renombres de id entre el GT curado y el molde. Se aplica solo si el destino existe
 *  en el molde del tipo (si no, el id sigue siendo huérfano y se cuenta como tal).
 *
 *  - `nro`  → `numero_direccion`: el GT abrevia el número de la calle; el molde v2 lo
 *    declara entero. Sin el renombre, la lectura `numero_direccion` del motor no tenía
 *    con qué cotejarse y el campo contaba como «no declarado».
 *  - `dpto` → `departamento`: ídem abreviatura. */
export const MAPA_ID_GT_A_MOLDE: Record<string, string> = {
  nro: 'numero_direccion',
  dpto: 'departamento',
};

/** El GT es más fino que el molde a propósito: un campo agrupado del molde
 *  (`datos_emisor`) lleva dentro nombre, DNI, cargo, empresa y CIF, que la verdad
 *  declara por separado. Id molde → ids de la verdad que deben aparecer en la lectura.
 *  Es un destino legítimo (no huérfano): el valor fino SÍ se coteja, pero contra el
 *  texto del campo agrupado, no como campo independiente. */
export const GRUPO_FINO: Record<string, string[]> = {
  datos_emisor: ['emisor_nombre', 'emisor_dni', 'emisor_cargo', 'emisor_empresa', 'emisor_cif'],
  datos_pagador: ['pagador_nombre', 'pagador_dni', 'pagador_cargo', 'pagador_empresa', 'pagador_cif'],
  importe_texto: ['importe_letras'],
};

/** Campos de la verdad que son «relleno de cabecera», no un dato exigible: la variante
 *  del papel. No tienen id en ningún molde y no deben contarse como huérfanos. */
export const IDS_NO_COTEJABLES = new Set(['variante']);

/** Inversa de `GRUPO_FINO`: id fino de la verdad → id del campo agrupado en el molde. */
const FINO_A_GRUPO: Record<string, string> = Object.entries(GRUPO_FINO)
  .flatMap(([grupo, finos]) => finos.map((f) => [f, grupo] as [string, string]))
  .reduce<Record<string, string>>((acc, [f, g]) => { acc[f] = g; return acc; }, {});

export type Via = 'directo' | 'renombrado' | 'grupo' | 'huerfano';
export type Destino = { campo: string; via: Via; motivo: string };

/** Adónde cae un id de la verdad en el molde de un tipo dado. */
export function destinoDeCampo(gtId: string, tipo: string): Destino {
  if (IDS_NO_COTEJABLES.has(gtId)) return { campo: gtId, via: 'huerfano', motivo: 'no es un campo del molde (relleno de cabecera)' };
  const molde = moldeDeTipo(tipo);
  const ids = new Set(molde?.campos.map((c) => c.id) ?? []);
  const renombrado = MAPA_ID_GT_A_MOLDE[gtId];
  if (renombrado && ids.has(renombrado)) return { campo: renombrado, via: 'renombrado', motivo: `MAPA_ID_GT_A_MOLDE: ${gtId} → ${renombrado}` };
  if (ids.has(gtId)) return { campo: gtId, via: 'directo', motivo: 'el molde declara el mismo id' };
  const grupo = FINO_A_GRUPO[gtId];
  if (grupo && ids.has(grupo)) return { campo: grupo, via: 'grupo', motivo: `GRUPO_FINO: va dentro del campo agrupado ${grupo}` };
  return {
    campo: renombrado ?? gtId,
    via: 'huerfano',
    motivo: renombrado
      ? `el renombre ${gtId} → ${renombrado} no existe en ${molde ? molde.id : 'ningún molde del tipo'}`
      : `${molde ? molde.id : tipo} no declara el id ${gtId}`,
  };
}

/** Conjunto de ids del molde que el molde declara obligatorios (H3: la obligatoriedad
 *  del GT se DERIVA de aquí, ya no se hardcodea). */
export function obligatoriosDelMolde(tipo: string): Set<string> {
  const molde = moldeDeTipo(tipo);
  return new Set((molde?.campos ?? []).filter((c) => c.obligatorio).map((c) => c.id));
}

/** ¿Es obligatorio el dato que declara esta fila de la verdad? Se responde por el
 *  DESTINO en el molde, no por el id de la verdad (un campo fino hereda la exigencia
 *  de su grupo; uno huérfano no la tiene, porque el molde no lo pide). */
export function esObligatorio(gtId: string, tipo: string): boolean {
  const d = destinoDeCampo(gtId, tipo);
  if (d.via === 'huerfano') return false;
  return obligatoriosDelMolde(tipo).has(d.campo);
}

/** Identidad del control que se está evaluando: es lo que `corrida` debe llevar para
 *  que una lectura cuente (ver `scripts/gestor/ciclo.ts`). */
export function controlDeTipo(tipo: string): { moldeId: string | null; version: string | null } {
  const molde = moldeDeTipo(tipo);
  return { moldeId: molde?.id ?? null, version: molde?.version ?? null };
}

/** Resumen del puente para el informe: cuántos ids de la verdad casan directo, por
 *  renombre, por grupo, y cuáles son huérfanos (con el motivo). */
export function resumenMapa(gtIds: string[], tipo: string): {
  total: number; porVia: Record<Via, number>; huerfanos: { campo: string; motivo: string }[];
} {
  const porVia: Record<Via, number> = { directo: 0, renombrado: 0, grupo: 0, huerfano: 0 };
  const huerfanos: { campo: string; motivo: string }[] = [];
  for (const id of gtIds) {
    const d = destinoDeCampo(id, tipo);
    porVia[d.via] += 1;
    if (d.via === 'huerfano') huerfanos.push({ campo: id, motivo: d.motivo });
  }
  return { total: gtIds.length, porVia, huerfanos };
}
