// Valores leídos: los tres primitivos de presentación que Studio (autoría) y
// Tamiz (campo) tenían copiados, palabra por palabra, en su capa de resumen.
//
// Fase F (dedupe): `apps/molde-studio/src/lib/molde/resumen-corrida.ts` y
// `apps/tamiz/src/lib/documento/conversion/visor-conversion.ts` definen hoy el
// mismo `valorTexto`, el mismo `dniDe` (solo cambiaba `m[1]!` vs `(m[1] ?? '')`)
// y la MISMA `RE_DATA_JPEG` que guardia el `src` de una firma. Dos copias de una
// regla de exhibición significa dos oportunidades de que el HTML exportado y el
// panel del laboratorio digan cosas distintas del mismo papel.
//
// `nombreDe` NO entra aquí a propósito: las dos copias difieren (Studio limpia
// además los rótulos «recibe/entrega») y unificarlo cambia el texto que se ve en
// el acta exportada de Tamiz. Va en commit propio.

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
