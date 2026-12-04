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
