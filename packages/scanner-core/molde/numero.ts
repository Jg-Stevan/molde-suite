/**
 * Parseo único de números escritos en formato hispanohablante.
 *
 * Por qué existe: el repo tenía DOS implementaciones que se contradecían.
 * `valorNumerico` (universal-engine) aceptaba «1 234» y rechazaba «1.234,56»;
 * `numeroDeTexto` (respaldos) aceptaba «1.234,56» y rechazaba «1 234». El mismo
 * dato de la misma foto se validaba distinto según llegara por el campo o por
 * su respaldo, y las banderas resultantes no eran comparables.
 *
 * Convenio (es-ES): «.» y «␠» agrupan millares de tres; «,» es el decimal.
 * Deliberadamente NO se interpreta «1,234» como millar: el motor siempre lo leyó
 * como 1.234 decimal y cambiarlo reescribiría veredictos de moldes ya publicados.
 */

/** Símbolos de moneda que el OCR pega al número. */
const limpiar = (s: string): string => s.replace(/[€$]/g, '').trim();

/** Millares agrupados con «.» o «␠», con decimal «,» opcional: 1.234 · 1 234 · 1.234,56 */
const MILRES = /^-?\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?$/;
/** Sin agrupar, con decimal «,» o «.»: 1234 · 12,5 · 12.5 */
const SIMPLE = /^-?\d+(?:[.,]\d+)?$/;

/** Número en formato es-ES, o null si el texto no es una cifra legible. */
export function parsearNumeroEs(texto: string): number | null {
  const s = limpiar(texto);
  if (!s) return null;

  if (MILRES.test(s)) {
    // El decimal va siempre tras «,»; los agrupadores se eliminan.
    const n = Number(s.replace(/[ .]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  if (SIMPLE.test(s)) {
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
