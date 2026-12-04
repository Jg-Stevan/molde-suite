// Cómo se coteja una lectura contra la verdad de terreno. Está aparte de
// `verificar.ts` para ser testeable sin tocar la base ni el papel (los tests de
// `scripts/empresa/cotejo.test.ts` plantan los casos que el dueño pidió demostrar).
//
// H1 — por qué ya no vale la racha de dígitos. La versión anterior de `numero`
// comparaba SOLO los dígitos pegados y aceptaba el arranque de la secuencia:
//   verdad `3.480,75` → dígitos `348075`; lectura `3.480` → dígitos `3480`
//   `348075`.startsWith(`3480`) === true  →  contaba ACIERTO
// Eso es un importe leído a medias pintado de verde, y con la regla 7 es un
// INVENTADO. Aquí se compara el VALOR NUMÉRICO (céntimo a céntimo), no la racha.

/** Plegado canónico del repo para comparar texto: minúsculas, sin diacríticos, sin
 *  símbolos, espacios colapsados. Mismo contrato que `normalizarSimbolo` del paquete,
 *  reimplementado aquí porque `scripts/*` no importa del `src/**` privado. */
export const norm = (s: string | number | null | undefined): string =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // diacríticos plegados (mismo contrato que el paquete)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Token numérico: racha de dígitos que puede llevar `,` y `.` internos. Así
 *  `3.480,75` es UN token y `21-43` son dos. */
const TOKEN_NUMERO = /\d[\d.,]*\d|\d/g;

/** Convierte la escritura en euros del papel (`1.250,00 €`, `475,60`, `12.000`) en
 *  número. Reglas, por orden:
 *   - si aparecen `,` y `.` a la vez, el ÚLTIMO de los dos es el separador decimal
 *     (el otro agrupa miles) → `1.250,00` = 1250.00 y `1,250.00` = 1250.00;
 *   - si aparece uno solo y el grupo de la derecha tiene EXACTAMENTE 3 dígitos, se
 *     lee como miles (convención del papel: los céntimos van de dos en dos) →
 *     `3.480` = 3480 y `1,250` = 1250;
 *   - si no, es decimal → `475,6` = 475.6, `1.50` = 1.5.
 *  El caso ambiguo (`1,250` en formato inglés) está decidido a favor del papel
 *  español y se deja escrito: si un día entra un lote anglosajón, esto cambia.
 *  Devuelve `null` cuando no hay ningún número: `null` NO es un valor, así que el
 *  cotejo no puede afirmarse (y se reporta aparte, ver `verificar.ts`). */
export function valorNumero(s: string | number | null | undefined): number | null {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  const t = String(s ?? '').replace(/\u00a0/g, ' ').trim();
  const tokens = t.match(TOKEN_NUMERO);
  if (!tokens) return null;
  return parsearToken(tokens[0]);
}

function parsearToken(p: string): number | null {
  const ultComa = p.lastIndexOf(',');
  const ultPunto = p.lastIndexOf('.');
  let sep = -1;
  if (ultComa > -1 && ultPunto > -1) sep = Math.max(ultComa, ultPunto);
  else if (ultComa > -1) sep = ultComa;
  else if (ultPunto > -1) sep = ultPunto;
  if (sep === -1) return Number(p.replace(/[^0-9]/g, ''));
  const cola = p.length - sep - 1;
  const soloMiles = cola === 3 && /^[0-9]{3}$/.test(p.slice(sep + 1));
  if (soloMiles) return Number(p.replace(/[^0-9]/g, ''));
  const ent = p.slice(0, sep).replace(/[^0-9]/g, '');
  const dec = p.slice(sep + 1).replace(/[^0-9]/g, '');
  const n = Number(`${ent || '0'}.${dec}`);
  return Number.isFinite(n) ? n : null;
}

const NBSP_RE = /\u00a0/g;   // nbsp: el OCR lo suelta en lugar del espacio

/** Todos los valores numéricos de un texto, en orden de aparición. Acepta `number`
 *  porque la verdad puede llegar ya parseada (y `numeroDentro` se la pasa tal cual). */
export function numerosDe(s: string | number | null | undefined): number[] {
  const tokens = String(s ?? '').replace(NBSP_RE, ' ').match(TOKEN_NUMERO) ?? [];
  return tokens.map(parsearToken).filter((n): n is number => n !== null && Number.isFinite(n));
}

/** Igualdad a céntimo limpio: `1.250,00` y `1250` son el mismo dinero; `3.480` y
 *  `3.480,75` no lo son (faltan 75 céntimos: es truncamiento, no formato). */
export function mismoImporte(a: number, b: number): boolean {
  return Math.round(a * 100) === Math.round(b * 100);
}

/** `numero` dentro de un campo AGRUPADO (H1, segundo frente). El importe fino llega
 *  rodeado de palabras — «La suma de 3.480,75 euros», «FAC-DEMO-0002» — así que no se
 *  puede exigir que la lectura empiece por el número: hay que BUSCARLO dentro. Lo que
 *  sí se exige, y es el arreglo, es buscar el NÚMERO COMPLETO (decimales incluidos)
 *  comparando valores: antes alcanzaba con la racha de dígitos truncada, que casaba
 *  con `3.480` contra `3.480,75` y pintaba de `ok` un importe leído a medias. */
export function numeroDentro(esperado: string | number, obtenido: string | number | null | undefined): boolean {
  const e = valorNumero(esperado);
  if (e === null) return false;
  return numerosDe(obtenido).some((n) => mismoImporte(e, n));
}

export type Match = 'exacto' | 'contiene' | 'numero' | 'fecha' | 'firma';

// ── hoja ≠ papel: el denominador publicable ──────────────────────────────────────
// `cotejados` cuenta LECTURAS, y el corpus fotografía el MISMO papel varias veces.
// Medido 2026-12-04 sobre el lote real: las tres fotos del recibo comparten la fila
// del GT curado (`GT_ALIAS` en `scripts/empresa/base.ts`), así que cuatro pares
// (`titulo`, `fecha_emision`, `numero_recibo`, `fecha_pago`) se votan tres veces
// contra la MISMA verdad: el numerador contaba fotos, no hechos. Estas funciones
// devuelven el conteo que sí se puede publicar: cuántos HECHOS distintos hay, sobre
// cuántos PAPELES independientes, y cuántas de las hojas eran otra foto del mismo.
// Va aquí y no en `verificar.ts` para ser testeable sin base ni papel.

/** Valor de `documento.origen` que `base.ts` pone a las filas sembradas por `GT_ALIAS`.
 *  No es un papel nuevo: es OTRA FOTO de un papel ya declarado en la verdad. La columna
 *  existe desde el esquema original (`origen TEXT NOT NULL`), así que no hace migración. */
export const ORIGEN_FOTO_REPETIDA = 'foto-repetida';

export type Hoja = { doc: string; tipo: string; variante: string | null; origen: string | null };

/** Agrupación hoja→papel. `ambiguo` nombra las claves (tipo, variante) donde hay MÁS de
 *  una hoja independiente: la verdad las describe igual pero son hojas distintas, así que
 *  fusionarlas sería inventar un papel. `sinVariante` nombra las fotos repetidas cuya fila
 *  no trae variante: se cuentan como papel propio y el recuento queda inflado. Se informa
 *  en vez de decidir a ciegas. */
export type Agrupacion = { papel: Map<string, string>; ambiguo: string[]; sinVariante: string[] };

const clavePapel = (h: Hoja): string => `${h.tipo}|${(h.variante ?? '').trim()}`;

/** Dos hojas son el mismo papel SOLO si alguna de ellas está marcada como foto repetida y
 *  comparten (tipo, variante) — la variante es lo que `base.ts` hereda de la fila del GT,
 *  y por construccion es identica entre el original y sus alias (ambas filas nacen de la
 *  misma entrada de `GT_CAMPOS`). Las hojas independientes
 *  NUNCA se fusionan entre sí: cada una es su propio papel, aunque se parezcan. */
export function papelPorHoja(hojas: Hoja[]): Agrupacion {
  const porDoc = new Map<string, Hoja>();
  for (const h of hojas) if (!porDoc.has(h.doc)) porDoc.set(h.doc, h);
  const orden = [...porDoc.values()].sort((a, b) => (a.doc < b.doc ? -1 : 1));
  const independientes = orden.filter((h) => h.origen !== ORIGEN_FOTO_REPETIDA);
  const repetidas = orden.filter((h) => h.origen === ORIGEN_FOTO_REPETIDA);
  const papel = new Map<string, string>();
  const ambiguo: string[] = [];
  const sinVariante: string[] = [];
  for (const rep of repetidas) {
    const k = clavePapel(rep);
    if (!rep.variante?.trim()) {
      // Sin variante no hay con qué casar la fila alias con su original: la hoja cuenta
      // como papel propio y se avisa, porque el recuento de papeles queda inflado.
      papel.set(rep.doc, rep.doc);
      sinVariante.push(rep.doc);
      continue;
    }
    const mismasIndependientes = independientes.filter((ind) => clavePapel(ind) === k);
    if (mismasIndependientes.length > 1) {
      ambiguo.push(`${k} — ${mismasIndependientes.length} hojas independientes comparten variante`);
    }
    const otrasRepetidas = repetidas.filter((o) => clavePapel(o) === k);
    // Representante: la primera hoja independiente; si la corrida no vio ninguna, la
    // primera repetida (las alias se agrupan entre sí: siguen siendo el mismo papel
    // aunque el original no esté en el lote).
    const jefe = mismasIndependientes[0] ?? otrasRepetidas[0];
    papel.set(rep.doc, jefe ? jefe.doc : rep.doc);
  }
  for (const ind of independientes) papel.set(ind.doc, ind.doc);
  return { papel, ambiguo, sinVariante };
}

/** Una lectura cotejada (`match !== null`) sobre un papel y un campo: el hecho atómico. */
export type Voto = { papel: string; campo: string; acierto: boolean };

export type ResumenHechos = {
  /** Votos emitidos: lo que hoy cuenta `cotejados` (hojas, no hechos). */
  votos: number;
  /** Pares (papel, campo) distintos: el denominador publicable. */
  hechos: number;
  /** Hechos donde TODAS las fotos acertaron. Uno leido a medias no es un acierto limpio. */
  hechosCorrectos: number;
  /** Hechos votados distinto en dos fotos del mismo papel: lectura inestable, no redondeo. */
  desacuerdos: number;
  /** Papeles independientes que aportaron al menos un hecho. */
  papeles: number;
};

export function resumenHechos(votos: Voto[]): ResumenHechos {
  const hechos = new Map<string, Map<string, { ok: number; mal: number }>>();
  for (const v of votos) {
    const porCampo = hechos.get(v.papel) ?? new Map<string, { ok: number; mal: number }>();
    const h = porCampo.get(v.campo) ?? { ok: 0, mal: 0 };
    if (v.acierto) h.ok += 1;
    else h.mal += 1;
    porCampo.set(v.campo, h);
    hechos.set(v.papel, porCampo);
  }
  let correctos = 0;
  let desacuerdos = 0;
  let n = 0;
  for (const porCampo of hechos.values()) {
    for (const h of porCampo.values()) {
      n += 1;
      if (h.mal === 0) correctos += 1;
      if (h.ok > 0 && h.mal > 0) desacuerdos += 1;
    }
  }
  return { votos: votos.length, hechos: n, hechosCorrectos: correctos, desacuerdos, papeles: hechos.size };
}

/** La línea del denominador publicable, tal como se imprime (y como la fija el test). */
export function lineaDenominador(r: ResumenHechos, fotosRepetidas: number): string {
  const plural = (n: number, uno: string, otros: string) => (n === 1 ? uno : otros);
  const hechos = `${r.hechos} hecho${plural(r.hechos, '', 's')} cotejado${plural(r.hechos, '', 's')}`;
  const papeles = `${r.papeles} papel${plural(r.papeles, '', 'es')} independiente${plural(r.papeles, '', 's')}`;
  const fotos = `${fotosRepetidas} foto${plural(fotosRepetidas, '', 's')} repetida${plural(fotosRepetidas, '', 's')} del mismo papel`;
  return `${hechos} sobre ${papeles} (${fotos})`;
}

/** `null` = no hay nada que exigir (verdad en blanco a propósito, o verdad que no se
 *  puede parsear con esta regla). Es distinto de `false`, que es lectura fallada. */
export function coincide(match: Match | string, esperado: string | null, obtenido: string | null | undefined): boolean | null {
  if (esperado === null) return null; // nada que exigir (p. ej. firma en blanco del papel de muestra)
  const e = norm(esperado);
  const o = norm(obtenido);
  if (!o) return false;
  switch (match) {
    case 'exacto':
      return e === o;
    case 'contiene': {
      const exigibles = e.split(' ').filter((t) => t.length > 2);
      // H1-b (mismo defecto, otra regla): con valores de uno o dos caracteres
      // (`piso` = un dígito, `nro` = `##-##`) la lista de tokens exigibles queda VACÍA
      // y `[].every(...)` es `true` — cualquier lectura, incluida la basura, contaba
      // como ACIERTO. Medido en `campo_esperado`: 4 filas así (y 0 corridas del
      // comprobante, así que todavía no habían mordido). Se exige la cadena completa
      // acotada por espacios: `21-43` sigue casando y `21` (truncado) ya no.
      if (exigibles.length) return exigibles.every((t) => o.includes(t));
      return e ? ` ${o} `.includes(` ${e} `) : null;
    }
    case 'numero': {
      // VALOR, no racha de dígitos: ver el comentario de la cabecera (H1).
      const en = valorNumero(esperado);
      if (en === null) return null; // la verdad no es un número: no se puede cotejar, no se inventa
      const on = valorNumero(obtenido);
      return on !== null && mismoImporte(en, on);
    }
    case 'fecha': {
      const dia = e.match(/\b(\d{1,2})\b/)?.[1];
      const anio = e.match(/\b(20\d{2})\b/)?.[1];
      return !!dia && !!anio ? o.includes(dia) && o.includes(anio) : e === o;
    }
    case 'firma':
      return false;
    default:
      return e === o;
  }
}
