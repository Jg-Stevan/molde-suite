// v2.7.0 — validaciones ESPECIALES del molde: `iban` e `identidad`.
//
// Mismo principio que el resto del motor: NUNCA inventar. Si el dato no se
// puede verificar (DNI impreso sin letra, campo sin lectura) la validación
// queda `ok: null` + `aplicable: false` — el documento no se castiga por algo
// que el papel no permite comprobar. Si el dato SÍ se puede verificar y no
// cuadra (IBAN con mod-97 roto, CIF con control incorrecto) es `ok: false`
// con el motivo medido; la severidad declarada por el molde decide si eso
// bloquea (demueve a revisión) o solo advierte.
//
// Módulo PURO: texto ya leído; sin DOM ni OCR.

import type {
  ResultadoCampoUniversal,
  ResultadoValidacion,
  ValidacionMolde,
} from './universal-types';

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
/** Letra de control del CIF indexada por el dígito calculado (0-9). */
const LETRAS_CIF = 'JABCDEFGHI';

// ---- IBAN ------------------------------------------------------------------

/** Candidatos IBAN presentes en un texto (compactos, sin separadores). */
export function candidatosIban(texto: string): string[] {
  const up = texto.toUpperCase();
  const out = new Set<string>();
  for (const m of up.matchAll(/[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]){4,32}/g)) {
    const compacto = m[0].replace(/[ -]/g, '');
    if (compacto.length >= 15 && compacto.length <= 34) out.add(compacto);
  }
  return [...out];
}

/** IBAN (compacto) supera mod-97: resto 1 tras mover los 4 primeros al final. */
export function ibanValido(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const reordenado = iban.slice(4) + iban.slice(0, 4);
  let resto = 0;
  for (const ch of reordenado) {
    const valor = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of valor) resto = (resto * 10 + Number(d)) % 97;
  }
  return resto === 1;
}

/** Agrupa un IBAN compacto en bloques de 4 (formato de lectura). */
export function formatearIban(iban: string): string {
  return (iban.match(/.{1,4}/g) ?? [iban]).join(' ');
}

function mencionaIban(texto: string): boolean {
  return /\biban\b|transferenc|\bcuenta\b/i.test(texto);
}

// ---- Identidad -------------------------------------------------------------

export function letraDni(numero: number): string {
  return LETRAS_DNI[numero % 23];
}

export function dniValido(digitos: string, letra: string): boolean {
  return /^\d{8}$/.test(digitos) && letraDni(Number(digitos)) === letra;
}

export function nieValido(prefijo: 'X' | 'Y' | 'Z', digitos: string, letra: string): boolean {
  if (!/^\d{7}$/.test(digitos)) return false;
  const numero = Number({ X: '0', Y: '1', Z: '2' }[prefijo] + digitos);
  return letraDni(numero) === letra;
}

/** Control del CIF: dígito (10 − Σ mod 10) y su letra equivalente. */
export function controlCif(siete: string): { digito: string; letra: string } {
  let suma = 0;
  for (let i = 0; i < 7; i++) {
    const d = Number(siete[i]);
    if (i % 2 === 0) {
      const doble = d * 2;
      suma += Math.floor(doble / 10) + (doble % 10);
    } else {
      suma += d;
    }
  }
  const control = (10 - (suma % 10)) % 10;
  return { digito: String(control), letra: LETRAS_CIF[control] };
}

/** CIF completo (letra + 7 dígitos + control) con checksum correcto. */
export function cifValido(compacto: string): boolean {
  const m = compacto.match(/^([A-Z])(\d{7})([A-Z0-9])$/);
  if (!m) return false;
  const { digito, letra } = controlCif(m[2]);
  return /\d/.test(m[3]) ? m[3] === digito : m[3] === letra;
}

export interface IdentidadDetectada {
  tipo: 'dni' | 'nie' | 'cif';
  /** Forma compacta leída (p. ej. «48221907» o «B87654321»). */
  compacto: string;
  /** true = checksum correcto; false = incorrecto; null = no verificable. */
  valido: boolean | null;
  motivo?: string;
}

/** Tras un rótulo (DNI/NIF/NIE/CIF) toma el primer bloque hasta espacio o coma. */
function bloqueTrasRotulo(texto: string, indiceFin: number): string {
  const resto = texto.slice(indiceFin).replace(/^[\s:.\-]+/, '');
  const bloque = resto.split(/[\s,;()\n]/)[0] ?? '';
  return bloque.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Identidades etiquetadas (DNI/NIF/NIE/CIF) presentes en un texto libre.
 * Sin rótulo no se buscan: un número suelto no es una identidad comprobable.
 */
export function identidadesEnTexto(texto: string): IdentidadDetectada[] {
  const out: IdentidadDetectada[] = [];
  const vistos = new Set<string>();
  const push = (x: IdentidadDetectada) => {
    const clave = `${x.tipo}:${x.compacto}`;
    if (vistos.has(clave)) return;
    vistos.add(clave);
    out.push(x);
  };

  for (const m of texto.matchAll(/\b(DNI|NIF|NIE)\b/gi)) {
    const bloque = bloqueTrasRotulo(texto, (m.index ?? 0) + m[0].length);
    let mm = bloque.match(/^(\d{8})([A-Z])$/);
    if (mm) {
      const valido = dniValido(mm[1], mm[2]);
      push({
        tipo: 'dni',
        compacto: bloque,
        valido,
        motivo: valido ? undefined : `letra impresa ${mm[2]} ≠ ${letraDni(Number(mm[1]))}`,
      });
      continue;
    }
    mm = bloque.match(/^([XYZ])(\d{7})([A-Z])$/);
    if (mm) {
      const valido = nieValido(mm[1] as 'X' | 'Y' | 'Z', mm[2], mm[3]);
      push({
        tipo: 'nie',
        compacto: bloque,
        valido,
        motivo: valido ? undefined : 'letra de control incoherente',
      });
      continue;
    }
    if (/^(?:[XYZ]\d{7}|\d{8})$/.test(bloque)) {
      push({ tipo: 'dni', compacto: bloque, valido: null, motivo: 'sin letra de control' });
    }
  }

  for (const m of texto.matchAll(/\bCIF\b/gi)) {
    const bloque = bloqueTrasRotulo(texto, (m.index ?? 0) + m[0].length).slice(0, 9);
    const mm = bloque.match(/^([A-Z])(\d{7})([A-Z0-9])$/);
    if (!mm) continue;
    const valido = cifValido(bloque);
    const ctrl = controlCif(mm[2]);
    push({
      tipo: 'cif',
      compacto: bloque,
      valido,
      motivo: valido
        ? undefined
        : `control impreso ${mm[3]} ≠ ${ctrl.digito}/${ctrl.letra}`,
    });
  }

  return out;
}

// ---- Evaluadores -----------------------------------------------------------

function base(v: ValidacionMolde): Omit<ResultadoValidacion, 'ok' | 'detalle'> {
  return {
    id: v.id,
    expresion: v.expresion,
    campos: [v.expresion],
    severidad: v.severidad ?? 'bloqueante',
  };
}

function valorDe(
  porId: Map<string, ResultadoCampoUniversal>,
  id: string,
): string | null {
  const r = porId.get(id);
  return r && typeof r.valor === 'string' && r.valor.trim() ? r.valor.trim() : null;
}

/** `regla: 'iban'` — expresión = id del campo que debe contener el IBAN. */
export function evaluarValidacionIban(
  v: ValidacionMolde,
  porId: Map<string, ResultadoCampoUniversal>,
): ResultadoValidacion {
  const texto = valorDe(porId, v.expresion);
  if (texto === null) {
    return {
      ...base(v),
      ok: null,
      aplicable: false,
      detalle: `No evaluable: sin lectura de ${v.expresion}`,
    };
  }
  const candidatos = candidatosIban(texto);
  const bueno = candidatos.find(ibanValido);
  if (bueno) {
    return { ...base(v), ok: true, detalle: `IBAN ${formatearIban(bueno)} · mod-97 OK` };
  }
  if (candidatos.length) {
    return {
      ...base(v),
      ok: false,
      detalle: `IBAN ${formatearIban(candidatos[0])} no supera mod-97 — dígitos de control incoherentes`,
    };
  }
  if (mencionaIban(texto)) {
    return {
      ...base(v),
      ok: false,
      detalle: 'menciona transferencia/cuenta/IBAN pero no hay un IBAN legible que validar',
    };
  }
  return {
    ...base(v),
    ok: null,
    aplicable: false,
    detalle: 'el valor no menciona cuenta ni IBAN — validación no aplicable',
  };
}

/** `regla: 'identidad'` — expresión = id del campo con los datos de la parte. */
export function evaluarValidacionIdentidad(
  v: ValidacionMolde,
  porId: Map<string, ResultadoCampoUniversal>,
): ResultadoValidacion {
  const texto = valorDe(porId, v.expresion);
  if (texto === null) {
    return {
      ...base(v),
      ok: null,
      aplicable: false,
      detalle: `No evaluable: sin lectura de ${v.expresion}`,
    };
  }
  const ids = identidadesEnTexto(texto);
  if (ids.length === 0) {
    return {
      ...base(v),
      ok: null,
      aplicable: false,
      detalle: `sin identidad etiquetada (DNI/NIE/CIF) en ${v.expresion} — no verificable`,
    };
  }
  const invalidos = ids.filter((x) => x.valido === false);
  if (invalidos.length) {
    return {
      ...base(v),
      ok: false,
      detalle: invalidos
        .map((x) => `${x.tipo.toUpperCase()} ${x.compacto}: ${x.motivo ?? 'control inválido'}`)
        .join('; '),
    };
  }
  const validos = ids.filter((x) => x.valido === true);
  if (validos.length) {
    return {
      ...base(v),
      ok: true,
      detalle: validos.map((x) => `${x.tipo.toUpperCase()} ${x.compacto}: control OK`).join('; '),
    };
  }
  return {
    ...base(v),
    ok: null,
    aplicable: false,
    detalle: ids
      .map((x) => `${x.tipo.toUpperCase()} ${x.compacto} sin letra de control`)
      .join('; ') + ' — no verificable',
  };
}
