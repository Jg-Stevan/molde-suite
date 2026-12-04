// Datos FICTICIOS para el banco de papel (tarea #60). Todo lo que sale de aquí es
// inventado por construcción y se anuncia como tal: los nombres llevan el token
// «Demo» en el medio (convención ya fijada en `base.ts`, clientes A1..A5) y los
// documentos de identidad empiezan por 9, igual que los `CC 910000000x` de la base
// de demo. Así ninguna hoja generada puede confundirse con el papel de un particular.
//
// Es un módulo PURO: cero `fs`, cero `process`. La determinancia es lo que lo hace
// útil — la misma semilla produce las mismas hojas, y por eso el manifiesto, el PNG
// y las filas `campo_esperado` de la base siempre hablan del mismo papel.

/** RNG determinista (mulberry32). La semilla es TEXTO: `hash` de la cadena, para que
 *  «recibo-A-01» y «recibo-A-01» den lo mismo sin depender del orden de `Object.keys`. */
export function rngDe(semilla: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < semilla.length; i += 1) {
    h ^= semilla.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
const entero = (r: () => number, min: number, max: number): number => min + Math.floor(r() * (max - min + 1));
const digitos = (r: () => number, n: number): string => Array.from({ length: n }, () => String(entero(r, 0, 9))).join('');

/** Nombres inventados: el token «Demo» va SIEMPRE en el medio. No es cosmético — es la
 *  guarda que permite distinguir a ojo, y en el `campo_esperado`, un particular de un
 *  personaje de prueba (la regla del dueño: nada de datos de personas reales). */
const PILAS = ['Nuria', 'Iago', 'Marisol', 'Ander', 'Eulalia', 'Sixto', 'Candelas', 'Rubén', 'Alba', 'Teodoro', 'Jimena', 'Baldomero'];
const APELLIDOS = ['Vera', 'Quintana', 'Sotelo', 'Ibarra', 'Requena', 'Oliván', 'Beltrán', 'Fausto', 'Mendieta', 'Zaragoza', 'Cunill', 'Arriaga'];
const CARGOS = ['Administradora', 'Representante legal', 'Gerente', 'Técnica de compras', 'Apoderada', 'Encargada de almacén'];
const SOCIEDADES = ['Comercial Aurora', 'Suministros Delta', 'Transportes Sur', 'Almacenes Verdes', 'Servicios Azules', 'Logística Ibérica', 'Ferretería Faro', 'Distribuciones Norte'];
const SUFIJOS = ['S.L.', 'S.A.', 'Ltda.', 'S.C.'];

export type Parte = {
  /** Nombre Impreso Como En El Papel, con el token Demo. */
  nombre: string;
  /** Documento de identidad con sus puntos de miles (`98.442.107`). */
  documento: string;
  /** Rótulo impreso que acompaña al documento (`C.C` o `DNI`): el papel los mezcla. */
  etiquetaDocumento: string;
  cargo: string;
  empresa: string;
  /** Identificador fiscal de la empresa (`B-99104578`). */
  cif: string;
  /** Rótulo impreso del fiscal (`CIF` o `RUT`). */
  etiquetaCif: string;
};

export type Persona = Omit<Parte, 'etiquetaDocumento' | 'etiquetaCif'> & { telefono: string };

function personaFicticia(r: () => number): Persona {
  return {
    nombre: `${pick(r, PILAS)} Demo ${pick(r, APELLIDOS)}`,
    documento: `${entero(r, 91, 99)}.${digitos(r, 3)}.${digitos(r, 3)}`,
    cargo: pick(r, CARGOS),
    empresa: `${pick(r, SOCIEDADES)} ${pick(r, SUFIJOS)}`,
    cif: `${pick(r, ['B', 'A', 'B'])}-${String(entero(r, 9900, 9999))}${digitos(r, 4)}`,
    telefono: `3${entero(r, 10, 19)} ${digitos(r, 3)} ${digitos(r, 4)}`,
  };
}

/** Una `Parte` del recibo. `r` y `p` son RNG y persona ya sorteados: el generador de
 *  hojas decide los rótulos (el molde no los lee, pero el papel sí los imprime). */
export function parteDe(r: () => number, p: Persona, etiquetaDocumento: string, etiquetaCif: string): Parte {
  return {
    nombre: p.nombre,
    documento: p.documento,
    etiquetaDocumento,
    cargo: p.cargo,
    empresa: p.empresa,
    cif: p.cif,
    etiquetaCif,
  };
}

// ── fechas ──────────────────────────────────────────────────────────────────────
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Días por mes (2026 no es bisiesto; el banco solo imprime papeles de 2026-2027). */
const DIAS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export type Fecha = { dia: string; mes: string; anio: string; largo: string; corta: string };

export function fechaFicticia(r: () => number, anio = 2026): Fecha {
  const m = entero(r, 0, 11);
  const d = entero(r, 1, DIAS[m]);
  return {
    dia: String(d).padStart(2, '0'),
    mes: MESES[m],
    anio: String(anio),
    largo: `${String(d).padStart(2, '0')} de ${MESES[m]} de ${anio}`,
    corta: `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${anio}`,
  };
}

/** `fechaFicticia` sumándole días, para que la fecha de pago sea posterior a la de
 *  emisión (el papel real lo es, y la regla 3 del banco lo usa como respaldo cruzado). */
export function fechaSiguiente(r: () => number, base: Fecha): Fecha {
  const d = new Date(Date.UTC(Number(base.anio), MESES.indexOf(base.mes), Number(base.dia) + entero(r, 1, 9)));
  return {
    dia: String(d.getUTCDate()).padStart(2, '0'),
    mes: MESES[d.getUTCMonth()],
    anio: String(d.getUTCFullYear()),
    largo: `${String(d.getUTCDate()).padStart(2, '0')} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`,
    corta: `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`,
  };
}

// ── importes y su escritura en letras ───────────────────────────────────────────
const UNIDADES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const DIEZONCE = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
const VEINTE = ['veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

function hasta999(n: number): string {
  if (n < 0 || n > 999 || !Number.isInteger(n)) throw new Error(`hasta999: ${n} fuera de rango`);
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c) partes.push(c === 1 && resto === 0 ? 'cien' : CENTENAS[c]);
  if (resto >= 21 && resto <= 29) partes.push(VEINTE[resto - 20]);
  else if (resto >= 10 && resto <= 19) partes.push(DIEZONCE[resto - 10]);
  else if (resto >= 30) partes.push(DECENAS[Math.floor(resto / 10)] + (resto % 10 ? ` y ${UNIDADES[resto % 10]}` : ''));
  else if (resto >= 1) partes.push(UNIDADES[resto]);
  return partes.filter(Boolean).join(' ');
}

/** Entero a palabras en español (0..999 999). `un mil` no se dice: 1000 es «mil», y
 *  21 000 es «veintiún mil» (la forma apocopada va antes de sustantivo). El último grupo
 *  NO se apocopa: «uno» a secas es como lo escribe el papel dentro de los céntimos. */
export function enteroALetras(n: number): string {
  if (n === 0) return 'cero';
  if (n < 0 || n > 999_999) throw new Error(`enteroALetras: ${n} fuera de rango (0..999999)`);
  const miles = Math.floor(n / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (miles) partes.push(miles === 1 ? 'mil' : `${apocopar(hasta999(miles))} mil`);
  if (resto) partes.push(hasta999(resto));
  return partes.filter(Boolean).join(' ');
}

/** Apocope de «uno» delante de sustantivo: `veintiuno` → `veintiún`, `uno` → `un`. */
function apocopar(t: string): string {
  return t.replace(/\bveintiuno$/g, 'veintiún').replace(/\buno$/g, 'un');
}

/** Importe del papel a letras, con la forma que usa el GT curado: «mil doscientos
 *  cincuenta euros», «… euros con cincuenta céntimos». Sin céntimos la cola no va. La
 *  apócope («un euro», «un céntimo») se aplica AQUÍ, delante del sustantivo. */
export function importeALetras(euros: number, centimos: number): string {
  const unidad = euros === 1 ? 'euro' : 'euros';
  const cent = `${apocopar(enteroALetras(euros))} ${unidad}`;
  if (!centimos) return cent;
  return `${cent} con ${apocopar(enteroALetras(centimos))} céntimo${centimos === 1 ? '' : 's'}`;
}

export type Importe = {
  /** Como se imprime: `3.480,75 €`. */
  texto: string;
  /** `3.480` — la parte que va en `<b>` antes de los decimals. */
  cifras: string;
  /** `75` — los céntimos, separados porque el papel los pinta en otro `<b>`? No: van
   *  en el mismo token. Se guarda para construir `importeALetras`. */
  decimales: string;
  letras: string;
  /** `8000.00` — el valor numérico, por si alguien quiere cotejar a céntimo. */
  valor: number;
};

export function importeFicticio(r: () => number): Importe {
  const euros = pick(r, [
    entero(r, 120, 990),
    entero(r, 1000, 9999),
    entero(r, 10000, 48000),
  ]);
  const centimos = pick(r, [0, 0, 0, 50, entero(r, 1, 99)]);
  const cifras = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimales = String(centimos).padStart(2, '0');
  return {
    texto: `${cifras}${centimos ? `,${decimales}` : ''} €`,
    cifras,
    decimales,
    letras: importeALetras(euros, centimos),
    valor: euros + centimos / 100,
  };
}

// ── textos de relleno ───────────────────────────────────────────────────────────
const CONCEPTOS = [
  'Anticipo del {p} % por suministro de material de obra, según pedido {ref}.',
  'Pago de la factura {fac}, por servicio de transporte de mercancía.',
  'Segunda cuota del servicio de mantenimiento anual del equipo {ref}.',
  'Liquidación de honorarios por los trabajos de {mes}, según presupuesto {fac}.',
  'A cuenta de la reparación de {art}, presupuesto aceptado {fac}.',
];
const ARTICULOS = [
  'Nevera no frost {l} L, modelo NF-{m}',
  'Lavadora secadora {kg} kg, modelo LS-{m}',
  'Helmo industrial {mm} mm, referencia H-{m}',
  'Impresora térmica de etiquetas, modelo ET-{m}',
  'Silla de oficina ergonómica, referencia SO-{m}',
];
const DESCRIPCIONES = [
  'Electrodoméstico nuevo en caja, con garantía de {g} meses. Entrega a domicilio con verificación de identidad del comprador.',
  'Unidad probada y encendida delante del receptor. Garantía de {g} meses del fabricante, sin instalación.',
  'Material precintado y contado en el acto. El receptor declara haberlo revisado y recibido conforme.',
];
const FORMAS = ['Transferencia bancaria', 'En efectivo', 'Bizum', 'Domiciliación', 'Tarjeta de crédito'];

const rellena = (r: () => number, plantilla: string): string =>
  plantilla
    .replace('{p}', String(pick(r, [30, 50, 25, 40])))
    .replace('{ref}', `P-${entero(r, 2026, 2027)}-${String(entero(r, 100, 999))}`)
    .replace('{fac}', `FAC-${entero(r, 2026, 2027)}-${String(entero(r, 1000, 9999))}`)
    .replace('{mes}', pick(r, MESES))
    .replace('{art}', pick(r, ['la caldera', 'el portón', 'el grupo electrógeno', 'la nevera']))
    .replace('{l}', String(pick(r, [220, 320, 410, 180])))
    .replace('{kg}', String(pick(r, [12, 15, 20, 8])))
    .replace('{mm}', String(pick(r, [400, 600, 800])))
    .replace('{m}', String(entero(r, 100, 999)))
    .replace('{g}', String(pick(r, [12, 24, 36])));

/** Dirección de entrega al modo del banco: `Calle 45 # 12-34` + nº corto. */
export function direccionFicticia(r: () => number): { calle: string; nro: string; piso: string; dpto: string } {
  const via = pick(r, ['Calle', 'Carrera', 'Avenida', 'Diagonal']);
  const n1 = entero(r, 3, 98);
  const n2 = entero(r, 2, 56);
  const portal = entero(r, 1, 120);
  const piso = String(entero(r, 0, 9) || pick(r, [1, 2, 3, 5]));
  return {
    calle: `${via} ${n1} # ${portal}-${n2}`,
    nro: `${portal}-${n2}`,
    piso,
    dpto: `${piso}${String(entero(r, 1, 9)).padStart(2, '0')}`,
  };
}

// ── los dos papeles ─────────────────────────────────────────────────────────────
export type ReciboFicticio = {
  tipo: 'recibo_pago';
  titulo: string;
  numero_recibo: string;
  fecha: Fecha;
  emisor: Parte;
  pagador: Parte;
  importe: Importe;
  concepto: string;
  forma_pago: string;
  fecha_pago: Fecha;
};

export type ComprobanteFicticio = {
  tipo: 'comprobante_entrega';
  titulo: string;
  comprador: Persona;
  docEtiqueta: string;
  direccion: { calle: string; nro: string; piso: string; dpto: string };
  articulo: string;
  numero_operacion: string;
  descripcion: string;
  fecha_entrega: Fecha;
};

/** Recibo de pago: dos personas jurídicas que se nombran (emisor = párrafo 1, pagador
 *  = párrafo «Recibí de:», la convención del GT curado y de las especificaciones). */
export function reciboFicticio(semilla: string): ReciboFicticio {
  const r = rngDe(`recibo|${semilla}`);
  const p1 = personaFicticia(r);
  const p2 = personaFicticia(r);
  const fecha = fechaFicticia(r);
  return {
    tipo: 'recibo_pago',
    titulo: 'RECIBO DE PAGO',
    numero_recibo: `REC-${fecha.anio}-${String(entero(r, 100, 9999)).padStart(4, '0')}`,
    fecha,
    // El papel del banco imprime «con C.C … con RUT» en el párrafo 1 y «con DNI … con
    // CIF» en el 2. Se respeta: son los rótulos ancla con los que el molde busca.
    emisor: parteDe(r, p1, 'C.C', 'RUT'),
    pagador: parteDe(r, p2, 'DNI', 'CIF'),
    importe: importeFicticio(r),
    concepto: rellena(r, pick(r, CONCEPTOS)),
    forma_pago: pick(r, FORMAS),
    fecha_pago: fechaSiguiente(r, fecha),
  };
}

export function comprobanteFicticio(semilla: string): ComprobanteFicticio {
  const r = rngDe(`comprobante|${semilla}`);
  const comprador = personaFicticia(r);
  return {
    tipo: 'comprobante_entrega',
    titulo: 'COMPROBANTE DE ENTREGA DEL PRODUCTO',
    comprador,
    docEtiqueta: 'CC',
    direccion: direccionFicticia(r),
    articulo: rellena(r, pick(r, ARTICULOS)),
    numero_operacion: `OP-${entero(r, 2026, 2027)}-${String(entero(r, 100000, 999999))}`,
    descripcion: rellena(r, pick(r, DESCRIPCIONES)),
    fecha_entrega: fechaFicticia(r),
  };
}

/** Trazo de firma en SVG: un garabato de 3 tramos con curva, dentro de una caja.
 *  No es biometría — es TINTA medible, que es lo que el molde del recibo exige
 *  (`firma_*` se evalúa por densidad de negro, no por quién firma). */
export function trazoDeFirma(semilla: string, w = 220, h = 70): string {
  const r = rngDe(`firma|${semilla}`);
  const x0 = Math.round(w * (0.05 + r() * 0.08));
  const y0 = Math.round(h * (0.45 + r() * 0.2));
  const alto = h * (0.35 + r() * 0.4);
  let d = `M ${x0} ${y0}`;
  let x = x0;
  for (let i = 0; i < 4; i += 1) {
    const dx = (w - x0) / 4.4;
    const arriba = i % 2 === 0 ? -alto : alto * 0.55;
    d += ` C ${Math.round(x + dx * 0.3)} ${Math.round(y0 + arriba)} ${Math.round(x + dx * 0.7)} ${Math.round(y0 - arriba * 0.7)} ${Math.round(x + dx)} ${Math.round(y0 + arriba * 0.1)}`;
    x += dx;
  }
  d += ` l ${Math.round(w * 0.06)} ${Math.round(alto * 0.3)}`;
  const giro = (r() * 14 - 7).toFixed(1);
  return `<svg class="trazo" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" style="transform:rotate(${giro}deg)"><path d="${d}" fill="none" stroke="#141414" stroke-width="${(1.8 + r() * 1.6).toFixed(1)}" stroke-linecap="round"/></svg>`;
}
