// Normalizadores de IDENTIFICADORES para la triangulación de destino
// (plan de autonomía v2.1, `docs/PLAN-AUTONOMIA.md` §2.2 / fila #108 de CAMBIOS).
//
// Qué resuelven: el OCR sobre documentos reales devuelve ruido tipográfico en las
// llaves que cruzan contra la BD de tickets — «CC 800000001», «C.C 12.345.678»,
// «OP-2024-000001», «REC-2024-000007». El campo ya tiene su capa de limpieza de
// LECTURA (`patron` + `limpiar_valor`, regla 9 del criterio: lo que muestra el
// acta); el normalizador es la capa de TRIANGULACIÓN: lo que se CONSULTA, declarado
// por campo en el molde y ejecutado AQUÍ (puro, sin DOM) antes de hablar con la BD.
//
// Reglas del dueño (plan §2.4): `solo_digitos` NO exige prefijo a propósito — un
// mismo cliente aparece con «CC» en un papel y con «DNI» en otro y el cruce debe
// seguir viable; lo que SÍ exige es longitud mínima, porque una cédula de tres
// dígitos es ruido de OCR, no un identificador.

/** Modos declarables por campo (`campo.normalizador`). Default 'ninguno'. */
export type NormalizadorIdentificador = 'ninguno' | 'solo_digitos' | 'alfanumerico_mayus';

export const NORMALIZADORES: readonly NormalizadorIdentificador[] = [
  'ninguno',
  'solo_digitos',
  'alfanumerico_mayus',
];

/** Longitud mínima de un identificador normalizado para cruzar contra la BD.
 *  Por debajo, el campo dispara rescate o se marca inválido — jamás se consulta
 *  un fragmento (un «98» suelto pega el documento al ticket equivocado). */
export const LONGITUD_MINIMA_IDENTIFICADOR = 6;

export function esNormalizadorValido(v: unknown): v is NormalizadorIdentificador {
  return typeof v === 'string' && (NORMALIZADORES as readonly string[]).includes(v);
}

/**
 * Aplica el normalizador declarado. Puro y determinista:
 *  · 'solo_digitos': «C.C 12.345.678» → «12345678» · «CC 800000001» → «800000001»
 *    (quita prefijos, puntos, guiones y espacios: todo lo que no sea dígito);
 *  · 'alfanumerico_mayus': «OP-2024-000001» → «OP2024000001» · «REC-2024-000007» →
 *    «REC2024000007» (mayúsculas, sin guiones ni espacios; el punto se conserva —
 *    los RUT/NIT con dígito veredor lo usan y quitarlo unificaría mal);
 *  · 'ninguno': el texto limpio (trim), sin tocar nada más.
 */
export function normalizarIdentificador(valor: string, normalizador: NormalizadorIdentificador): string {
  const limpio = valor.trim();
  switch (normalizador) {
    case 'solo_digitos':
      return limpio.replace(/[^0-9]/g, '');
    case 'alfanumerico_mayus':
      return limpio.toUpperCase().replace(/[\s-]/g, '');
    default:
      return limpio;
  }
}

/**
 * ¿El valor normalizado sirve para cruzar? `solo_digitos` exige
 * `LONGITUD_MINIMA_IDENTIFICADOR`; los otros dos modos aceptan lo que quedó tras
 * el trim (un identificador alfanumérico corto legítimo — «REC-96»— es cosa del
 * `patron` del campo, no del normalizador, negarlo aquí sería una segunda verdad).
 */
export function identificadorValido(
  valor: string,
  normalizador: NormalizadorIdentificador,
): { valido: boolean; valor: string; motivo?: string } {
  const normalizado = normalizarIdentificador(valor, normalizador);
  if (normalizador === 'solo_digitos' && normalizado.length < LONGITUD_MINIMA_IDENTIFICADOR) {
    return {
      valido: false,
      valor: normalizado,
      motivo: `solo_digitos: ${normalizado.length} dígito(s) < mínimo ${LONGITUD_MINIMA_IDENTIFICADOR} — rescate o inválido, jamás consulta`,
    };
  }
  return { valido: normalizado.length > 0, valor: normalizado };
}

/**
 * Whitelist de caracteres para el re-OCR del rescate, derivada del normalizador
 * (misma idea que `whitelistDePatron` de `reescala-zonas.ts`, que esta función
 * COMPLEMENTA: el patrón manda y esta entra solo si aquel no derivó nada).
 * `null` = no restringir (`ninguno`).
 */
export function whitelistDeNormalizador(normalizador: NormalizadorIdentificador): string | null {
  switch (normalizador) {
    case 'solo_digitos':
      return '0123456789';
    case 'alfanumerico_mayus':
      return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    default:
      return null;
  }
}
