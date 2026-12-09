'use client';

// Autoría del recorte por DELIMITADORES (2026-12-08, pedido del dueño: «inicia
// desde «D.» y termina en «,»»). El motor solo conoce `limpiar_valor` (una
// regex cuyo GRUPO 1 es el valor: universal-engine.ts `limpiarValor`), así que
// esta hoja traduce los dos delimitadores a esa regex y vuelta. No añade claves
// al contrato del molde: lo que viaja al teléfono sigue siendo un
// `limpiar_valor` normal y Tamiz no cambia nada.
//
// Por qué azúcar y no un `extraccion.desde/hasta` nuevo: el fallo medido no era
// de motor sino de autoría. `limpiarValor` devuelve el CRUDO cuando la regex no
// casa (`if (!m) return valor`) y sin bandera de aviso, así que un recorte que
// deja de casar se traga el rótulo entero y el `patron` lo rechaza después como
// `patron_no_cumple` (medido 2026-12-08 en el A56: un campo de documento
// devolvió 10 caracteres con CERO dígitos). La vista previa de este módulo hace
// visible ese caso.

import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

/** Escapa un literal para usarlo dentro de una regex. */
export function escaparLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Espacios interiores colapsados: el OCR une palabras con un solo espacio. */
const normalizar = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * `(?:^|\s)DESDE\s*(.+?)(?:\s*HASTA|\s*$)`
 *  - `(?:^|\s)` — el delimitador arranca de palabra, no a mitad («2026.D.» no
 *    dispara «D.»).
 *  - `\s*` tras el arranque — tolera que el OCR pegue el valor al rótulo.
 *  - `(.+?)` perezoso con `|\s*$` — cierra en el delimitador o, si el impreso
 *    lo omite, en el final de línea recortado. Sin la alternativa final un
 *    delimitador ausente significa "no casa" y el motor devuelve el crudo.
 * `desde` vacío ⇒ recorta desde el principio de la línea; `hasta` vacío ⇒ hasta
 * el final. Los dos vacíos ⇒ sin recorte (`undefined` en el molde).
 */
export function compilarRecorte(desde: string, hasta: string): string | undefined {
  const d = normalizar(desde);
  const h = normalizar(hasta);
  if (!d && !h) return undefined;
  const E = escaparLiteral;
  if (d && h) return `(?:^|\\s)${E(d)}\\s*(.+?)(?:\\s*${E(h)}|\\s*$)`;
  if (d) return `(?:^|\\s)${E(d)}\\s*(.+?)\\s*$`;
  return `^(.+?)(?:\\s*${E(h)}|\\s*$)`;
}

export interface Delimitadores {
  desde: string;
  hasta: string;
  /** El `limpiar_valor` guardado no es de esta forma: es una regex a mano. */
  personal: boolean;
}

const SOLO_DESDE = /^\(\?:\^\|\\s\)([\s\S]+?)\\s\*\(\.\+\?\)\\s\*\$/;
const DESDE_HASTA = /^\(\?:\^\|\\s\)([\s\S]+?)\\s\*\(\.\+\?\)\(\?:\\s\*([\s\S]+?)\|\\s\*\$\)$/;
const SOLO_HASTA = /^\^\(\.\+\?\)\(\?:\\s\*([\s\S]+?)\|\\s\*\$\)$/;

const desmarcar = (lit: string) => lit.replace(/\\(.)/g, '$1');

/** Inverso de `compilarRecorte` para prellenar los dos inputs. */
export function leerDelimitadores(limpiarValor?: string | null): Delimitadores {
  const v = (limpiarValor ?? '').trim();
  if (!v) return { desde: '', hasta: '', personal: false };
  const dos = DESDE_HASTA.exec(v);
  if (dos) return { desde: desmarcar(dos[1]), hasta: desmarcar(dos[2]), personal: false };
  const uno = SOLO_DESDE.exec(v);
  if (uno) return { desde: desmarcar(uno[1]), hasta: '', personal: false };
  const fin = SOLO_HASTA.exec(v);
  if (fin) return { desde: '', hasta: desmarcar(fin[1]), personal: false };
  return { desde: '', hasta: '', personal: true };
}

/** Mismo contrato que `limpiarValor` del motor: grupo 1, flag `i`, y si no casa
 *  se devuelve el crudo SIN aviso (por eso `casa` se devuelve aparte). */
export function aplicarRecorte(
  limpiarValor: string | undefined | null,
  texto: string,
): { valor: string; casa: boolean; invalida: boolean } {
  if (!limpiarValor) return { valor: texto, casa: false, invalida: false };
  let m: RegExpExecArray | null;
  try {
    m = new RegExp(limpiarValor, 'i').exec(texto);
  } catch {
    return { valor: texto, casa: false, invalida: true };
  }
  if (!m) return { valor: texto, casa: false, invalida: false };
  return { valor: m[1] ?? m[0], casa: true, invalida: false };
}

/** FORMA del texto, nunca el texto: letras→x, dígitos→9, puntuación intacta
 *  (regla V6 — la vista previa no transcribe lo que dice el papel). */
export function formaSegura(v: string): string {
  return v.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, 'x').replace(/\d/g, '9');
}

export interface VistaRecorte {
  i: number;
  formaLinea: string;
  casa: boolean;
  /** Valor recortado en forma; igual a `formaLinea` cuando no casa (crudo). */
  formaValor: string;
  largo: number;
  /** El recorte devolvió la línea entera: no acortó nada. */
  sinEfecto: boolean;
}

export interface VistaRecorteResumen {
  vistas: VistaRecorte[];
  casadas: number;
  totales: number;
  invalida: boolean;
}

/** Previsualización sobre la capa OCR vigente: solo las líneas donde cae el
 *  delimitador de arranque (o las más largas, si el recorte va `desde` vacío). */
export function vistaRecorte(
  limpiarValor: string | undefined | null,
  lineas: LineaOcr[],
  max = 4,
): VistaRecorteResumen {
  const invalida = !!limpiarValor && (() => { try { new RegExp(limpiarValor, 'i'); return false; } catch { return true; } })();
  const filas = lineas.map((l, i) => {
    const texto = String(l.texto ?? '').replace(/\s+/g, ' ').trim();
    const { valor, casa } = aplicarRecorte(limpiarValor, texto);
    return {
      i,
      formaLinea: formaSegura(texto),
      casa,
      formaValor: formaSegura(valor),
      largo: valor.length,
      sinEfecto: casa && valor.trim() === texto,
    } satisfies VistaRecorte;
  });
  // Orden: primero lo que el recorte ACORTA de verdad, luego lo que no casa (el
  // caso silencioso que hay que ver), y dentro de cada grupo por longitud.
  const rango = (f: VistaRecorte) => (f.casa && !f.sinEfecto ? 2 : f.casa ? 1 : 0);
  const vistas = filas
    .sort((a, b) => rango(b) - rango(a) || b.largo - a.largo)
    .slice(0, max);
  return {
    vistas,
    casadas: filas.filter((f) => rango(f) === 2).length,
    totales: filas.length,
    invalida,
  };
}
