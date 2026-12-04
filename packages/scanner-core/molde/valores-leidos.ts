// Valores leídos: los primitivos de presentación (cuatro) que Studio (autoría) y
// Tamiz (campo) tenían copiados, palabra por palabra, en su capa de resumen.
//
// Fase F (dedupe): `apps/molde-studio/src/lib/molde/resumen-corrida.ts` y
// `apps/tamiz/src/lib/documento/conversion/visor-conversion.ts` definían el mismo
// `valorTexto`, el mismo `dniDe` (solo cambiaba `m[1]!` vs `(m[1] ?? '')`) y la
// MISMA `RE_DATA_JPEG` que guardia el `src` de una firma. Dos copias de una regla
// de exhibición significa dos oportunidades de que el HTML exportado y el panel
// del laboratorio digan cosas distintas del mismo papel.

/** data URL JPEG canónica: lo único que puede terminar en un `src` de firma.
 *  Tamiz exporta HTML y la CSP permite `img-src data:`, así que la guarda tiene
 *  que ser estricta — ni PNG, ni `;charset`, ni comas de más. */
export const RE_DATA_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

/** Presentación de un valor leído: `true`/`false` a «sí»/«no» y vacío a «—».
 *  Nunca inventa un valor: lo que no hay se muestra como raya, no como ''. */
export function valorTexto(v: string | boolean | null | undefined): string {
  if (v === true) return 'sí';
  if (v === false) return 'no';
  const t = (v ?? '').toString().trim();
  return t || '—';
}

/** DNI/NIF extraído del texto de la parte, normalizado (sin puntos ni comas).
 *  Estricto: 8 cifras con separadores opcionales y letra final solo si va
 *  pegada (en «48.221.907, en calidad…» la «e» de «en» no es la letra del DNI). */
export function dniDe(texto: string): string | null {
  const m = /(?:DNI|NIF|NIE)\s*[:.]?\s*((?:\d[.,:\s-]?){7}\d)\s*([A-Za-z])?/.exec(texto);
  if (!m) return null;
  const cifras = (m[1] ?? '').replace(/\D/g, '');
  if (cifras.length !== 8) return null;
  return cifras + (m[2] ? m[2].toUpperCase() : '');
}

const TRATAMIENTO = /^(D\.|Dña\.|Don|Doña)\s+/i;
// Dos reemplazos SECUENCIALES (no una alternación): así «Recibí de: entrega X» se
// desploma igual que lo hacía la copia del laboratorio.
const ROTULO_RECIBI_DE = /^.*?\brecib[ií]\s+de\b\s*:?\s*/i;
const ROTULO_PARTE = /^.*?\b(?:recibe|entrega)\b\s*:?\s+/i;

/** Nombre de una parte (quién recibe / quién entrega): sin el tratamiento
 *  («D./Dña./Don/Doña») y sin la cola que ya tiene fila propia — el DNI/CIF y el
 *  cargo («, en calidad de …»), que son otro dato del acta, no el nombre.
 *
 *  El corte es el del laboratorio (rama A), medido contra el de Tamiz (rama C):
 *  `[,;] … (DNI|NIF|NIE|CIF)` más la cola de cargo. Sobre las entradas fijadas en
 *  `valores-leidos.test.ts` y `apps/tamiz/tests/visor-conversion.test.ts:180` la
 *  salida es IDÉNTICA — `split()[0]` corta en la primera coincidencia y «, con DNI»
 *  siempre precede a «, en calidad» en el papel—, así que ensancharno cuesta nada
 *  y evita que un acta sin DNI imprima el cargo pegado al nombre.
 *
 *  `opts.quitarRotulo` es la diferencia REAL que había entre las dos copias: el
 *  laboratorio limpia además la cabeza «Recibí de:», «recibe» o «entrega»; el acta
 *  exportada de Tamiz NO — el rótulo forma parte del HTML que ve el operador. Por
 *  eso es un parámetro con default conservador y no una fundición a secas.
 *
 *  Fundición NEUTRA, medida (no afirmada): 17 entradas de borde — tratamiento solo
 *  («D. », «Don »), rótulo sin nombre («Recibe:  »), cadena vacía, cadena que
 *  empieza por la cola (', con DNI 1…') — dan en las dos apps exactamente la misma
 *  salida antes y después. Las colas `|| sinRotulo || corte` del return son
 *  inalcanzables con el `trim` previo (un tratamiento suelto nunca queda vacío);
 *  se dejan por fidelidad con las copias que reemplazan. */
export function nombreDe(texto: string, opts?: { quitarRotulo?: boolean }): string {
  const corte =
    texto.split(/[,;]\s*(?:con\s+)?(?:DNI|NIF|NIE|CIF)\b|,\s*en\s+calidad\b/i)[0]?.trim() ?? '';
  const sinRotulo = opts?.quitarRotulo
    ? corte.replace(ROTULO_RECIBI_DE, '').replace(ROTULO_PARTE, '').trim()
    : corte;
  const limpio = sinRotulo.replace(TRATAMIENTO, '');
  return limpio || sinRotulo || corte || texto;
}
