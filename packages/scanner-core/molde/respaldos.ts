// v3.4.0 (plan §O fase 3) — RESPALDOS entre campos del molde.
//
// Un «respaldo» es un cruce DECLARADO en el molde: un valor que se puede
// DERIVAR de otro campo con una transformación determinista (cifra↔letras,
// IBAN, fecha, DNI/CIF, número desde la calle, código de documento desde su
// texto). Dos modos:
//   · `sustituir_si_falta`: completa el destino cuando no quedó `ok` y deja
//     `origen:'respaldo'` + `respaldo_de` (se muestra de dónde salió).
//   · `corroborar`: NO sustituye — si el destino y el derivado discrepan,
//     bandera `respaldo_discrepa` y el destino cae a `requiere_revision`
//     (jamás se escoge un lado en silencio).
//
// Se aplica ANTES de las validaciones aritméticas del motor. Módulo PURO:
// sin DOM ni OCR; solo texto ya leído. Toda transformación devuelve null si
// no puede derivar un valor VÁLIDO (checksum, gramática completa) — nunca
// inventa.

import type {
  RespaldoMolde,
  ResultadoCampoUniversal,
  TransformacionRespaldo,
} from './universal-types';
import { letrasANumero } from './letras-numero';
import { parsearNumeroEs } from './numero';
import { plegarDiacriticos } from './texto';

export interface RespaldoAplicado {
  id: string;
  destino: string;
  origen: string[];
  transformacion: TransformacionRespaldo;
  modo: 'sustituir_si_falta' | 'corroborar';
  /** Valor derivado (null = no se pudo derivar con validez). */
  valor: string | null;
  /** true si sustituyó el valor del destino. */
  aplicado: boolean;
  /** Para `corroborar`: null = no evaluable (destino sin lectura). */
  corroborado: boolean | null;
  motivo?: string;
}

function normAlnum(s: string): string {
  return plegarDiacriticos(s.toLowerCase()).replace(/[^a-z0-9]+/g, '');
}

/** Número de un texto: cifra en formato español o importe en letras. */
export function numeroDeTexto(s: string): number | null {
  // Parser compartido con el motor (molde/numero.ts). Antes este camino exigía
  // «1.234,56» SIN espacios y rechazaba «1 234», justo al revés que
  // `valorNumerico`: un importe respaldado se validaba distinto según la ruta.
  return parsearNumeroEs(s) ?? letrasANumero(s);
}

function formatImporte(n: number): string {
  return n.toFixed(2).replace('.', ',');
}

/** IBAN: normaliza, valida mod-97 y agrupa en bloques de 4. Null si inválido. */
function transformarIban(textos: string[]): string | null {
  const compacto = textos.join(' ').replace(/[\s-]/g, '').toUpperCase();
  const m = compacto.match(/[A-Z]{2}\d{2}[A-Z0-9]{10,30}/);
  if (!m) return null;
  const iban = m[0];
  // mod-97: mover 4 primeros al final y convertir letras A=10..Z=35.
  const reordenado = iban.slice(4) + iban.slice(0, 4);
  let resto = 0;
  for (const ch of reordenado) {
    const valor = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of valor) resto = (resto * 10 + Number(d)) % 97;
  }
  if (resto !== 1) return null;
  return (iban.match(/.{1,4}/g) ?? [iban]).join(' ');
}

/** Importe: acepta cifra o letras; devuelve el canónico «1250,00». */
function transformarImporte(textos: string[]): string | null {
  for (const t of textos) {
    const n = numeroDeTexto(t);
    if (n !== null && n > 0) return formatImporte(n);
    // v3.4.0 (medido con el recibo real): la línea del importe llega MIXTA —
    // «1.250,00 € (mil doscientos cincuenta euros)» — y numeroDeTexto exige el
    // texto COMPLETO como cifra o como letras (letrasANumero devuelve null con
    // dígitos). Se extrae la cifra monetaria española presente en la mezcla.
    const cifra = t.match(/\d{1,3}(?:\.\d{3})*,\d{2}/);
    if (cifra) {
      const valor = Number(cifra[0].replace(/\./g, '').replace(',', '.'));
      if (Number.isFinite(valor) && valor > 0) return formatImporte(valor);
    }
  }
  return null;
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

/** Fecha → «AAAA-MM». Acepta DD/MM/AAAA, AAAA-MM-DD y «D de mes de AAAA». */
function transformarFechaMesAnio(textos: string[]): string | null {
  for (const t of textos) {
    const limpio = plegarDiacriticos(t.toLowerCase());
    let y: number | null = null;
    let mm: number | null = null;
    let m = limpio.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
      y = Number(m[1]);
      mm = Number(m[2]);
    } else if ((m = limpio.match(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/))) {
      const año = Number(m[3]);
      y = año < 100 ? 2000 + año : año;
      mm = Number(m[2]);
    } else if ((m = limpio.match(/(\d{1,2})\s+de\s+([a-z]+)\s+(?:de|del)?\s*(\d{4})/))) {
      y = Number(m[3]);
      mm = MESES[m[2]] ?? null;
    }
    if (y !== null && mm !== null && mm >= 1 && mm <= 12 && y >= 1900 && y <= 2200) {
      return `${y}-${String(mm).padStart(2, '0')}`;
    }
  }
  return null;
}

/**
 * Número de la calle: «CALLE MAYOR Nº 15, 2ºB» → «15»; «Carrera 99 # 40-51» → «40-51».
 *
 * El par hifado es UN número, no dos. Medido en el lote del comprobante de entrega
 * (2026-12-03, auditoría externa): la versión anterior barría `\b(\d{1,4})\b` y tomaba
 * el último, así que «40-51» salía como «51» — la mitad del dato, presentada como
 * valor completo en `ok`. Cortar un número por la mitad es inventarlo.
 */
function transformarNroDesdeCalle(textos: string[]): string | null {
  for (const t of textos) {
    const conRotulo = t.match(/\b(?:n[ºo°.]*|numero|nro\.?)\s*(\d{1,4}(?:\s*-\s*\d{1,4})?)\b/i);
    if (conRotulo) return conRotulo[1].replace(/\s+/g, '');
    // Sin rótulo: último número de 1-4 cifras (o par hifado) que no sea un año.
    const numeros = [...t.matchAll(/\b(\d{1,4}(?:-\d{1,4})?)\b/g)].map((x) => x[1]);
    for (let i = numeros.length - 1; i >= 0; i--) {
      const cabeza = Number(numeros[i].split('-')[0]);
      if (cabeza >= 1900 && cabeza <= 2200) continue; // «2026-01» es fecha, no nº de casa
      return numeros[i];
    }
  }
  return null;
}

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';

/** DNI/NIE/CIF normalizado y (DNI/NIE) validado. Null si no es identidad. */
function transformarIdentidad(textos: string[]): string | null {
  for (const t of textos) {
    const comp = t.replace(/[\s.\-/]/g, '').toUpperCase();
    let m = comp.match(/^(\d{8})([A-Z])$/);
    if (m) {
      const letra = LETRAS_DNI[Number(m[1]) % 23];
      return letra === m[2] ? comp : null;
    }
    m = comp.match(/^([XYZ])(\d{7})([A-Z])$/);
    if (m) {
      const digito = { X: '0', Y: '1', Z: '2' }[m[1]] + m[2];
      const letra = LETRAS_DNI[Number(digito) % 23];
      return letra === m[3] ? comp : null;
    }
    // CIF: letra + 7 dígitos + control (sin checksum estricto: solo formato).
    if (/^[A-Z]\d{7}[A-Z0-9]$/.test(comp)) return comp;
  }
  return null;
}

/** Código de documento desde su texto: «REC-2026-0157», «REC/2026/157». */
function transformarDocumentoDesdeTexto(textos: string[]): string | null {
  for (const t of textos) {
    const up = t.toUpperCase();
    const m = up.match(/\b([A-Z]{2,6})[-/ ]?(\d{3,4})[-/ ]?(\d{2,8})\b/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const soloDigitos = up.match(/\b(\d{6,})\b/);
    if (soloDigitos) return soloDigitos[1];
  }
  return null;
}

const TRANSFORMACIONES: Record<TransformacionRespaldo, (textos: string[]) => string | null> = {
  iban: transformarIban,
  importe_letras: transformarImporte,
  fecha_mes_anio: transformarFechaMesAnio,
  nro_desde_calle: transformarNroDesdeCalle,
  identidad_alterna: transformarIdentidad,
  documento_desde_texto: transformarDocumentoDesdeTexto,
};

/** ¿Dos lecturas representan el mismo dato? Alnum igual o número igual. */
export function equivalenRespaldo(a: string, b: string): boolean {
  if (normAlnum(a) === normAlnum(b)) return true;
  const na = numeroDeTexto(a);
  const nb = numeroDeTexto(b);
  return na !== null && nb !== null && Math.abs(na - nb) < 0.005;
}

function textoValor(c: ResultadoCampoUniversal): string | null {
  return typeof c.valor === 'string' && c.valor.trim() ? c.valor.trim() : null;
}

/**
 * Aplica los respaldos declarados por el molde sobre los resultados de una
 * pasada (muta `campos` en su lugar: valor/estado/origen/banderas del destino
 * y banderas de corroboración). Devuelve la traza para telemetría.
 */
export function aplicarRespaldos(
  respaldos: RespaldoMolde[] | undefined,
  campos: ResultadoCampoUniversal[],
): RespaldoAplicado[] {
  if (!respaldos || respaldos.length === 0) return [];
  const porId = new Map(campos.map((c) => [c.id, c]));
  const traza: RespaldoAplicado[] = [];
  for (const rb of respaldos) {
    const fuentes = rb.origen
      .map((id) => porId.get(id))
      .filter((c): c is ResultadoCampoUniversal => c != null);
    const textos = fuentes.map(textoValor).filter((t): t is string => t != null);
    const valor = textos.length > 0 ? TRANSFORMACIONES[rb.transformacion](textos) : null;
    const destino = porId.get(rb.destino) ?? null;
    const base = {
      id: rb.id,
      destino: rb.destino,
      origen: rb.origen,
      transformacion: rb.transformacion,
      modo: rb.modo,
    };
    if (valor === null) {
      traza.push({ ...base, valor: null, aplicado: false, corroborado: null, motivo: 'sin_origen_transformable' });
      if (destino && rb.obligatorio) destino.banderas.push('respaldo_obligatorio_ausente');
      continue;
    }
    if (rb.modo === 'sustituir_si_falta') {
      const falta =
        !destino ||
        destino.estado === 'no_encontrado' ||
        destino.estado === 'firma_pendiente' ||
        textoValor(destino) === null;
      if (destino && falta) {
        const origenFiable = fuentes.every((f) => f.estado === 'ok');
        // El otro extremo, que la nota de abajo no cubría: si el DESTINO perdió su
        // ancla, no hay lectura de ESTE campo — lo que llega es un valor derivado de
        // otro rótulo, y afirmarlo sería inventar la posición en el papel. Medido en
        // el corpus 2026-12-04: `numero_direccion` cerraba `ok` (conf 0,74) con
        // `ancla_no_encontrada` + `respaldo_sustituye`. La lectura se conserva intacta;
        // lo que no se concede es el `ok` (regla 7 del dueño: sin lectura fiable, revisión).
        const sinAnclaPropia = destino.banderas.includes('ancla_no_encontrada');
        destino.valor = valor;
        // Un respaldo NO lava una lectura que el motor ya rechazó: si el origen
        // está en revisión (o ausente), el valor derivado es una inferencia y se
        // marca como tal. Medido en el lote del comprobante de entrega (2026-12-03):
        // `calle` en `requiere_revision` conf 0,21 dejaba `numero_direccion` en `ok`.
        // (`endurecerLecturaInferida` corre ANTES de `aplicarRespaldos` en el
        // pipeline de `evaluarDocumentoUniversal`, así que el barrido de durezas
        // ya no alcanza a este campo.)
        destino.estado = origenFiable && !sinAnclaPropia ? 'ok' : 'requiere_revision';
        if (sinAnclaPropia) destino.banderas.push('respaldo_sin_ancla_propia');
        destino.origen = 'respaldo';
        destino.respaldo_de = [...rb.origen];
        const confs = fuentes
          .map((c) => c.conf)
          .filter((c): c is number => typeof c === 'number' && c >= 0);
        if (destino.conf === null && confs.length > 0) destino.conf = Math.min(...confs);
        destino.banderas.push('respaldo_sustituye');
        if (!origenFiable) destino.banderas.push('valor_de_respaldos');
        traza.push({ ...base, valor, aplicado: true, corroborado: null });
      } else {
        traza.push({
          ...base,
          valor,
          aplicado: false,
          corroborado: null,
          motivo: destino ? 'destino_ya_leido' : 'destino_inexistente',
        });
      }
      continue;
    }
    // corroborar
    const actual = destino ? textoValor(destino) : null;
    if (!destino || actual === null) {
      traza.push({ ...base, valor, aplicado: false, corroborado: null, motivo: 'destino_sin_lectura' });
      continue;
    }
    const coincide = equivalenRespaldo(actual, valor);
    destino.banderas.push(coincide ? 'respaldo_corroborado' : 'respaldo_discrepa');
    if (!coincide && destino.estado === 'ok') destino.estado = 'requiere_revision';
    traza.push({ ...base, valor, aplicado: false, corroborado: coincide });
  }
  return traza;
}