// Leer la PLANTILLA del banco y rellenarla con datos ficticios, sin reescribir el papel.
// Los `.html` de `BANCO-IMAGENES/**` son el activo (directiva del dueño 2026-12-04):
// conservan tipografía, márgenes, cajas y RÓTULOS del documento real, y aquí solo se
// cambia el CONTENIDO de cada hueco.
//
// Cómo se sabe QUÉ es cada hueco — la lógica que pidió el dueño, por orden:
//   1. El hueco se detecta por ESTRUCTURA (`<b>` en el recibo, `.val` en el comprobante).
//      Nunca por su valor: el generador no necesita saber qué decía la muestra.
//   2. El ROL se clasifica por el TEXTO IMPRESO que lo precede («con C.C», «en calidad
//      de», «de la empresa», «La suma de:», o el `.lbl`/`.mini` del comprobante). Una
//      plantilla nueva con los mismos rótulos sirve sin tocar código.
//   3. A qué parte pertenece (emisor o pagador) sale del ancla de PÁRRAFO («Recibí de:»
//      frente a «D.» a secas), no de un índice hardcodeado.
//   4. Las casillas de firma se buscan por su rótulo («Firma …»), así la palabra «Firma»
//      queda DENTRO del recorte (§9c de COORDINACION: sin ese rótulo el recorte de
//      manuscrito no se puede identificar a ojo).
//
// Si un hueco no se puede clasificar se LANZA: rellenar por posición sería inventar.

import type { ComprobanteFicticio, Fecha, Parte, ReciboFicticio } from './ficcion.ts';

export type Tipo = 'recibo_pago' | 'comprobante_entrega';

/** Variante de diligenciamiento de las especificaciones del banco (§3 de
 *  `comprobante entrega.md`, y su equivalente en el recibo): qué va IMPRESO y qué va
 *  A MANO, y si las casillas llevan TINTA.
 *
 *  Son las dos cosas que distinguen un papel de otro, y hasta aquí el banco solo tenía
 *  tres de las seis combinaciones: A (impreso, sin firmar), B (todo a mano, firmado) y C
 *  (mixta, firmado). Faltaban las otras tres, y la que duele es **F**: como la tinta solo
 *  aparecía en papel manuscrito, ninguna medición del banco puede separar «hay firma» de
 *  «está escrito a mano» — los dos efectos vienen juntos en B y C. D y E sueltan la tinta
 *  del manuscrito por el otro lado. */
export type Variante = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

/** Cómo está escrito el CONTENIDO de los huecos. */
export type Estilo = 'impreso' | 'mano' | 'mixta';

/** Las letras del banco, dichas como lo que son. `A`/`B`/`C` son las históricas. */
export const ESTILO_POR_VARIANTE: Record<Variante, Estilo> = {
  A: 'impreso', F: 'impreso',
  B: 'mano', D: 'mano',
  C: 'mixta', E: 'mixta',
};

/** Si las casillas de firma llevan trazo. `A` es la hoja que fotografía el banco hoy. */
export const FIRMA_POR_VARIANTE: Record<Variante, boolean> = {
  A: false, B: true, C: true, D: false, E: false, F: true,
};

/** Las seis celdas de la matriz, en el orden en que se generan. */
export const VARIANTES: readonly Variante[] = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Qué letra aporta los DATOS de cada variante: las hojas gemelas reimprimen EL MISMO papel
 *  cambiando un solo eje. `D` es `B` sin tinta, `E` es `C` sin tinta, `F` es `A` con ella. Sin
 *  esto, restar dos variantes para atribuirle un efecto a la firma restaba también nombres,
 *  importes y fechas distintos (medido 2026-12-04: A-01 y D-01 solo coincidían en 5 de sus 20
 *  campos). `A`, `B` y `C` son su propio contenido: el lote publicado en #38 no se mueve. */
export const GEMELO_POR_VARIANTE: Record<Variante, Variante> = {
  A: 'A', B: 'B', C: 'C', D: 'B', E: 'C', F: 'A',
};

/** La semilla de los DATOS de una hoja. Vive aquí, y no escrita dentro de `generar.ts`, para
 *  que el test pueda exigir que dos letras gemelas salen del mismo papel: si la fórmula se
 *  duplica, se desincroniza. */
export const semillaDeContenido = (base: string, tipo: Tipo, variante: Variante, sufijo: string): string =>
  `${base}|${tipo}|${GEMELO_POR_VARIANTE[variante]}|${sufijo}`;


export type Slot = {
  /** Rol del hueco: `nombre` | `documento` | `cargo` | `empresa` | `cif` (con el prefijo
   *  de la parte: `emisor_nombre`, `pagador_dni`…), `fecha_dia`/`fecha_mes`/`fecha_anio`,
   *  `numero_recibo`, `importe`, `importe_letras`, `concepto`, `forma_pago`, `fecha_pago`
   *  y los ids del comprobante (`nombre_comprador`, `calle`, `nro`, `piso`, `dpto`,
   *  `articulo`, `numero_operacion`, `descripcion`, `telefono`). */
  id: string;
  /** Índice del CONTENIDO del hueco dentro de la cadena de la hoja. */
  start: number;
  end: number;
  /** Qué etiqueta lo envuelve: `b`, `val`, `dot`, `firma-hoja` (el `<td>` del recibo) o
   *  `firma-linea` (el `<div>` del comprobante). */
  soporte: 'b' | 'val' | 'dot' | 'firma-hoja' | 'firma-linea';
  /** Texto del hueco tal como venía en la plantilla (para la guarda de V6). */
  muestra: string;
};

const ESCAPA = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Texto impreso que precede a un hueco, con los VALORES de la muestra ya quitados: si no
 *  se quitaran, el «ancla» del segundo hueco sería el nombre de la persona. */
function contextoPrevio(hoja: string, hasta: number, ventana = 400): string {
  const trozo = hoja
    .slice(Math.max(0, hasta - ventana), hasta)
    .replace(/<b>[\s\S]*?<\/b>/g, ' ')
    .replace(/<span class="val">[\s\S]*?<\/span>/g, ' ');
  return trozo.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Texto del párrafo (`<p>`) que contiene el hueco, sin los valores de la muestra. */
function parrafoDe(hoja: string, i: number): string {
  const abierto = hoja.lastIndexOf('<p', i);
  if (abierto < 0) return '';
  const desde = hoja.indexOf('>', abierto) + 1;
  const cierra = hoja.indexOf('</p>', i);
  return hoja
    .slice(desde, cierra < 0 ? i : cierra)
    .replace(/<b>[\s\S]*?<\/b>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Regla = { re: RegExp; id: string };

/** Anclas del RECIBO, de la más específica a la menos. Se prueba el FINAL del texto
 *  impreso: el rótulo pegado al hueco es el que dice qué es. `C.C|DNI` y `RUT|CIF` van
 *  alternados porque el papel del banco mezcla convenciones (párrafo 1 «con C.C … con
 *  RUT», párrafo 2 «con DNI … con CIF») y el molde busca por «con DNI». */
const ANCLAS_RECIBO: Regla[] = [
  { re: /Fecha:$/, id: 'fecha_dia' },
  { re: /N\.º Recibo:$/, id: 'numero_recibo' },
  { re: /La suma de:$/, id: 'importe' },
  { re: /En concepto de:$/, id: 'concepto' },
  { re: /\($/, id: 'importe_letras' },
  { re: /de la empresa$/, id: 'empresa' },
  { re: /en calidad de$/, id: 'cargo' },
  { re: /con (?:C\.?\s?C\.?|DNI|NIE)$/, id: 'documento' },
  { re: /con (?:RUT|CIF|NIF)$/, id: 'cif' },
  { re: /\bD\.$/, id: 'nombre' },
];

/** Anclas del COMPROBANTE: el rótulo del `.lbl`/`.mini` queda al final del contexto. */
const ANCLAS_COMPROBANTE: Regla[] = [
  { re: /Nombre y apellido:$/, id: 'nombre_comprador' },
  { re: /N[uú]mero de Documento:$/, id: 'documento_comprador' },
  { re: /Tel[eé]fono:$/, id: 'telefono' },
  { re: /CALLE$/, id: 'calle' },
  { re: /NRO\.$/, id: 'nro' },
  { re: /PISO$/, id: 'piso' },
  { re: /DPTO\.$/, id: 'dpto' },
  { re: /Art[ií]culo:$/, id: 'articulo' },
  { re: /N\.?º?\s*Operaci[oó]n:$/, id: 'numero_operacion' },
  { re: /Descripci[oó]n:$/, id: 'descripcion' },
];

/** «de» suelto solo significa algo dentro de la línea de fecha («02 de febrero de 2026»);
 *  en otro sitio es un ancla desconocida y hay que gritar (regla 7). */
function reglaFecha(previo: string, anterior: string | undefined): string | null {
  if (!/de$/.test(previo)) return null;
  if (anterior === 'fecha_dia') return 'fecha_mes';
  if (anterior === 'fecha_mes') return 'fecha_anio';
  return null;
}

/** El párrafo 1 («D. …, con C.C …») es el EMISOR y el que empieza «Recibí de:» es el
 *  PAGADOR: la convención de `especificaci_n_de_extracci_n_recibo_de_pago.md` §2 y del GT
 *  curado (`emisor_*` = párrafo 1). Se decide por el texto del párrafo, no por la posición. */
function prefijoParte(parrafo: string): string {
  if (/^Recib[ií]\s+de\b/i.test(parrafo)) return 'pagador_';
  if (/\bD\./.test(parrafo)) return 'emisor_';
  throw new Error(`párrafo de parte no clasificable: «${parrafo.slice(0, 60)}»`);
}

const ROLES_PARTE = new Set(['nombre', 'documento', 'cargo', 'empresa', 'cif']);

function slotsDeValor(tipo: Tipo, hoja: string): Slot[] {
  const re = tipo === 'recibo_pago' ? /<b>([\s\S]*?)<\/b>/g : /<span class="val">([\s\S]*?)<\/span>/g;
  const out: Slot[] = [];
  let anterior: string | undefined;
  let m: RegExpExecArray | null;
  while ((m = re.exec(hoja))) {
    const start = m.index + m[0].indexOf('>') + 1;
    const ctx = contextoPrevio(hoja, start);
    const parrafo = tipo === 'recibo_pago' ? parrafoDe(hoja, m.index) : '';
    const fecha = tipo === 'recibo_pago' ? reglaFecha(ctx, anterior) : null;
    let id: string | null = fecha;
    if (!id) {
      for (const r of tipo === 'recibo_pago' ? ANCLAS_RECIBO : ANCLAS_COMPROBANTE) {
        if (r.re.test(ctx)) {
          id = r.id;
          break;
        }
      }
    }
    if (!id) throw new Error(`hueco sin ancla reconocida en ${tipo}: «…${ctx.slice(-70)}»`);
    if (tipo === 'recibo_pago' && ROLES_PARTE.has(id)) id = `${prefijoParte(parrafo)}${id}`;
    out.push({ id, start, end: start + m[1].length, soporte: tipo === 'recibo_pago' ? 'b' : 'val', muestra: m[1] });
    anterior = id;
  }
  return out;
}

/** Las dos líneas de pago del recibo son `<span class="dot">` CON texto, precedidas por su
 *  `.etq` («Forma de pago:», «Fecha de pago:»). Los `.dot` vacíos son la línea de puntos
 *  del concepto: no son huecos. */
function slotsDePago(hoja: string): Slot[] {
  const out: Slot[] = [];
  const re = /<span class="dot"[^>]*>([\s\S]*?)<\/span>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(hoja))) {
    if (!m[1].trim()) continue;
    const previo = contextoPrevio(hoja, m.index, 160);
    const id = /Forma de pago:$/.test(previo) ? 'forma_pago' : /Fecha de pago:$/.test(previo) ? 'fecha_pago' : null;
    if (!id) throw new Error(`línea de pago sin rótulo: «${previo.slice(-60)}»`);
    const start = m.index + m[0].indexOf('>') + 1;
    out.push({ id, start, end: start + m[1].length, soporte: 'dot', muestra: m[1] });
  }
  return out;
}

/** Casillas de firma, buscadas por su RÓTULO. El hueco NO es el rótulo sino el sitio donde
 *  va el trazo: el principio del `<td>` (recibo) o el `<div class="firma-linea">` hermano
 *  (comprobante). Así la palabra «Firma» queda dentro del recorte (§9c). */
function slotsDeFirma(tipo: Tipo, hoja: string): Slot[] {
  const out: Slot[] = [];
  if (tipo === 'recibo_pago') {
    const re = /<td>([\s\S]*?)<\/td>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(hoja))) {
      const texto = m[1].replace(/<[^>]+>/g, ' ').trim();
      if (!/firma/i.test(texto)) continue;
      const id = /emisor/i.test(texto) ? 'firma_emisor' : /pagador|receptor/i.test(texto) ? 'firma_pagador' : null;
      if (!id) throw new Error(`casilla de firma sin dueño: «${texto}»`);
      const start = m.index + m[0].indexOf('>') + 1;
      out.push({ id, start, end: start, soporte: 'firma-hoja', muestra: '' });
    }
    return out;
  }
  const re = /<div class="firma-cap">([\s\S]*?)<\/div>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(hoja))) {
    const texto = m[1].replace(/<[^>]+>/g, ' ').trim();
    const linea = hoja.lastIndexOf('<div class="firma-linea"></div>', m.index);
    if (linea < 0) throw new Error(`«${texto}» no tiene línea de firma donde escribir`);
    const id = /fecha/i.test(texto) ? 'fecha_entrega' : /firma/i.test(texto) ? 'firma_comprador' : null;
    if (!id) throw new Error(`capítulo de firma no clasificable: «${texto}»`);
    const start = linea + '<div class="firma-linea">'.length;
    out.push({ id, start, end: start, soporte: 'firma-linea', muestra: '' });
  }
  return out;
}

/** Todos los huecos de una hoja, ORDENADOS DE DERECHA A IZQUIERDA para poder sustituir sin
 *  invalidar offsets. Un id duplicado es un error de plantilla (o de clasificación), no un
 *  caso a resolver a ciegas. */
export function slotsDeHoja(tipo: Tipo, hoja: string): Slot[] {
  const slots = [...slotsDeValor(tipo, hoja), ...slotsDePago(hoja), ...slotsDeFirma(tipo, hoja)];
  const vistos = new Map<string, number>();
  for (const s of slots) vistos.set(s.id, (vistos.get(s.id) ?? 0) + 1);
  for (const [id, n] of vistos) if (n > 1) throw new Error(`hueco duplicado en la plantilla: ${id} (${n})`);
  return slots.sort((a, b) => b.start - a.start);
}

export type OpcionesRelleno = {
  /** Huecos que se escriben A MANO (fuente manuscrita + leve giro). */
  manuscrito?: ReadonlySet<string>;
  /** Trazo de tinta (SVG) por casilla de firma. Sin clave = casilla en blanco. */
  trazos?: Readonly<Record<string, string>>;
  /** Fecha manuscrita de la casilla «Fecha de entrega» del comprobante. */
  fechaEntrega?: string;
  /** Fuente manuscrita (se sortea por semilla en `generar.ts`). */
  fuente?: string;
};

/** Cuerpo según lo largo del valor y familia según la semilla, para que el banco no tenga 12 hojas
 *  con la misma letra. El giro NO varía con la semilla: son dos valores fijos en los sitios de
 *  llamada (−0,8 y −1,4), y decirlo aquí era prometer una variabilidad que no existe. */
function estiloManuscrito(valor: string, fuente: string, giro: number): string {
  const largo = valor.length > 60;
  return [
    `font-family:'${fuente}','Segoe Script','Lucida Handwriting',cursive`,
    `font-size:${largo ? 10 : valor.length > 24 ? 11.5 : 13}pt`,
    `line-height:1.25`,
    `display:inline-block`,
    `transform:rotate(${giro.toFixed(2)}deg)`,
  ].join(';');
}

export type Relleno = { hoja: string /** `hueco=id del slot` → sustituciones aplicadas. */; aplicados: string[] };

/** Sustituye los huecos (de mayor a menor índice). Devuelve la hoja con los datos ficticios
 *  puestos: el CSS, la caja y los RÓTULOS siguen siendo los de la plantilla. */
export function rellenar(
  hoja: string,
  slots: readonly Slot[],
  valores: Readonly<Record<string, string>>,
  opts: OpcionesRelleno = {},
): Relleno {
  let out = hoja;
  const aplicados: string[] = [];
  for (const s of slots) {
    const esFirma = s.id.startsWith('firma_');
    if (s.soporte === 'firma-hoja') {
      const trazo = opts.trazos?.[s.id];
      if (trazo) {
        out = `${out.slice(0, s.start)}<div style="text-align:center;line-height:0">${trazo}</div>${out.slice(s.start)}`;
        aplicados.push(s.id);
      }
      continue;
    }
    if (s.soporte === 'firma-linea') {
      const contenido =
        s.id === 'firma_comprador'
          ? (opts.trazos?.firma_comprador ?? '')
          : s.id === 'fecha_entrega' && opts.fechaEntrega
            ? `<span style="display:block;text-align:center;padding-top:4px;${estiloManuscrito(opts.fechaEntrega, opts.fuente ?? 'Segoe Script', -1.4)}">${ESCAPA(opts.fechaEntrega)}</span>`
            : '';
      if (contenido) {
        out = `${out.slice(0, s.start)}${contenido}${out.slice(s.start)}`;
        aplicados.push(s.id);
      }
      continue;
    }
    const texto = valores[s.id];
    if (texto === undefined) throw new Error(`sin valor para el hueco ${s.id}`);
    const manuscrito = opts.manuscrito?.has(s.id) ?? false;
    // Un hueco con valor vacío NO se escribe: se deja en blanco a propósito (el banco
    // necesita hojas con casillas opcionales sin rellenar) y se cuenta como aplicado.
    const contenido = !texto
      ? ''
      : manuscrito
        ? `<span class="mg" style="${estiloManuscrito(texto, opts.fuente ?? 'Segoe Script', esFirma ? 0 : -0.8)}">${ESCAPA(texto)}</span>`
        : ESCAPA(texto);
    if (s.end < s.start) throw new Error(`hueco ${s.id} con rango inválido`);
    out = out.slice(0, s.start) + contenido + out.slice(s.end);
    aplicados.push(s.id);
  }
  return { hoja: out, aplicados };
}

/** Guarda V6: ningún valor (ni anotación) de la plantilla puede sobrevivir en la hoja
 *  generada. Se comparan los CONTENIDOS detectados, no el archivo: los rótulos («La suma
 *  de:», «Firma Emisor») sí deben seguir, porque son el papel preimpreso.
 *
 *  `propios` son los valores que SE ACABAN DE ESCRIBIR: se enmascaran antes de buscar,
 *  porque una coincidencia con algo generado no es una fuga. Sin esto, el año del papel
 *  («2026») y el año generado son el mismo texto y la guarda paraba un lote legítimo
 *  (medido 2026-12-04 con `generar.ts --n 1 --sin-png`). */
export function sobrevivientesDePlantilla(
  slots: readonly Slot[],
  salida: string,
  propios: readonly string[] = [],
): string[] {
  const fuera = (t: string): string => t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  let terreno = salida;
  for (const v of propios) {
    if (fuera(v).length < 4) continue;
    terreno = terreno.split(v).join(' ').split(ESCAPA(v)).join(' ');
  }
  const vivos: string[] = [];
  for (const s of slots) {
    const v = fuera(s.muestra);
    if (v.length < 4) continue;
    if (terreno.includes(v)) vivos.push(`${s.id}: «${v}»`);
  }
  for (const nota of ['(vari)', 'Dato variable']) if (salida.includes(nota)) vivos.push(`anotación: «${nota}»`);
  return vivos;
}

// ── verdad ↔ hueco ──────────────────────────────────────────────────────────────
/** Los huecos del recibo se rellenan con los ids FINOS del GT curado (`emisor_nombre`,
 *  `pagador_dni`…) y la fecha en tres piezas. `titulo` no es hueco: es el `h1` preimpreso
 *  de la plantilla, y viaje solo a la verdad. */
export function valoresDelRecibo(x: ReciboFicticio): Record<string, string> {
  const parte = (p: Parte, k: string): Record<string, string> => ({
    [`${k}_nombre`]: p.nombre,
    [`${k}_documento`]: p.documento,
    [`${k}_cargo`]: p.cargo,
    [`${k}_empresa`]: p.empresa,
    [`${k}_cif`]: p.cif,
  });
  return {
    fecha_dia: x.fecha.dia,
    fecha_mes: x.fecha.mes,
    fecha_anio: x.fecha.anio,
    numero_recibo: x.numero_recibo,
    importe: x.importe.texto,
    importe_letras: x.importe.letras,
    concepto: x.concepto,
    forma_pago: x.forma_pago,
    fecha_pago: x.fecha_pago.corta,
    ...parte(x.emisor, 'emisor'),
    ...parte(x.pagador, 'pagador'),
  };
}

export function valoresDelComprobante(x: ComprobanteFicticio): Record<string, string> {
  return {
    nombre_comprador: x.comprador.nombre,
    documento_comprador: `${x.docEtiqueta} ${x.comprador.documento}`,
    telefono: x.comprador.telefono,
    calle: x.direccion.calle,
    nro: x.direccion.nro,
    piso: x.direccion.piso,
    dpto: x.direccion.dpto,
    articulo: x.articulo,
    numero_operacion: x.numero_operacion,
    descripcion: x.descripcion,
  };
}

/** Qué huecos van A MANO en cada forma de diligenciar (especificaciones del banco §3). Son
 *  ids de HUECO, no ids de la verdad: `fecha_entrega` y `firma_comprador` del comprobante
 *  siempre se diligencian en el sitio, incluso con el relleno impreso. */
const MANUSCRITO_RECIBO: Record<Estilo, string[]> = {
  impreso: [],
  mano: [
    'fecha_dia', 'fecha_mes', 'fecha_anio', 'numero_recibo',
    'emisor_nombre', 'emisor_documento', 'emisor_cargo', 'emisor_empresa', 'emisor_cif',
    'pagador_nombre', 'pagador_documento', 'pagador_cargo', 'pagador_empresa', 'pagador_cif',
    'importe', 'importe_letras', 'concepto', 'forma_pago', 'fecha_pago',
  ],
  mixta: ['importe', 'importe_letras', 'concepto', 'forma_pago', 'fecha_pago'],
};

const MANUSCRITO_COMPROBANTE: Record<Estilo, string[]> = {
  impreso: [],
  mano: [
    'nombre_comprador', 'documento_comprador', 'telefono', 'calle', 'nro', 'piso', 'dpto',
    'articulo', 'numero_operacion', 'descripcion',
  ],
  mixta: ['numero_operacion', 'articulo', 'descripcion'],
};

export function manuscritoDe(tipo: Tipo, variante: Variante): Set<string> {
  const estilo = ESTILO_POR_VARIANTE[variante];
  return new Set(tipo === 'recibo_pago' ? MANUSCRITO_RECIBO[estilo] : MANUSCRITO_COMPROBANTE[estilo]);
}

/** Las casillas que llevan TINTA por variante. `fecha_entrega` del comprobante no es tinta:
 *  es la fecha manuscrita de la segunda línea, y se escribe en todas las variantes. */
export function firmasDe(variante: Variante): string[] {
  return FIRMA_POR_VARIANTE[variante] ? ['firma_emisor', 'firma_pagador', 'firma_comprador'] : [];
}

/** La fila `documento.variante` que se guarda en la base: dice QUÉ es el papel, no solo la
 *  letra, para que el cotejo pueda agrupar por hoja sin adivinar. Se compone de las dos
 *  tablas de arriba — no hay texto por variante que se pueda quedar desincronizado. */
export function rotuloVariante(tipo: Tipo, variante: Variante, fecha: Fecha): string {
  const relleno =
    ESTILO_POR_VARIANTE[variante] === 'impreso' ? 'datos impresos'
      : ESTILO_POR_VARIANTE[variante] === 'mano' ? 'todo a mano'
        : 'mixta: partes impresas, operación y cierre a mano';
  return `${tipo === 'recibo_pago' ? 'REC' : 'VAR'} ${variante} — ${relleno} · ${
    FIRMA_POR_VARIANTE[variante] ? 'firmado' : 'firmas vacías'
  } (${fecha.largo})`;
}
