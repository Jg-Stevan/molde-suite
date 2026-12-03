// FORENSE de las FILAS y de la PÁGINA (ronda #37, F1.4) — módulo PURO: tipos del
// dominio y strings, cero `window`, cero React (el mismo criterio de `banner.ts`,
// así se prueba sin DOM).
//
// Aquí vive lo que Tamiz sabía y callaba: el informe de auditoría tuvo que leer
// `fuente`, `ratio` y `origenQuad` conectando el teléfono por CDP porque la
// pantalla no los decía. Las REGLAS (qué se pinta, qué delta, qué insignia) están
// en `scanner-core/molde/presentacion.ts` y se comparten con Molde Studio; lo que
// se añade acá son solo las PALABRAS con las que Tamiz las nombra.

import type {
  ResumenMoldeActa,
  ResumenMoldeCampo,
} from '@molde-suite/scanner-core/dominio/types';
import {
  chipEncuadre,
  filasMedicionBruta,
  insigniaUbicacion,
  pct,
  rotuloRecorte,
} from '@molde-suite/scanner-core/molde/presentacion';

/** Nombre legible de la FUENTE del rect (la tabla del overlay, 2026-11-30). Se
 *  necesita PODER NOMBRAR «posición de plantilla»: es justo la que jamás se pinta
 *  y la que el dueño tenía que adivinar porque Tamiz no la decía. */
const FUENTE_LEIBLE: Record<NonNullable<ResumenMoldeCampo['fuente']>, string> = {
  ancla: 'ancla leída',
  respaldo: 'ancla de respaldo',
  fija: 'zona fija',
  tinta: 'rúbrica medida',
  arnes: 'proyectada por arnés',
  referencia: 'posición de plantilla',
};

/** Banderas del motor que explican un veredicto. Solo se escriben las que el
 *  motor EMITIÓ (nunca se inventa una); las no listadas salen tal cual. */
const BANDERA_LEIBLE: Record<string, string> = {
  ancla_no_encontrada: 'ancla no encontrada',
  umbral_al_borde: 'umbral al borde',
  zona_vacia: 'zona vacía',
  rubrica_detectada: 'rúbrica detectada',
  firma_dudosa: 'firma dudosa',
  arnes_geometria_insuficiente: 'geometría insuficiente',
  rotulo_hermanado: 'rótulo hermanado',
  zona_proyectada: 'zona proyectada',
};

/** ORIGEN del quad de recorte (ronda #37, defecto 1 del informe): «identidad» es
 *  la respuesta a «¿se corrigió la perspectiva?» — NO se corrigió. */
const ORIGEN_QUAD_LEIBLE: Record<string, string> = {
  identidad: 'cuadro SIN rectificar (la foto entera)',
  detector: 'cuadro detectado (bordes)',
  auto: 'cuadro rectificado',
  manual: 'cuadro trazado a mano',
};

/** Línea FORENSE de una fila del molde: cómo se ubicó y qué midió el motor. `null`
 *  = corrida anterior a la ronda #37 (acta sin ninguna de estas claves): la fila
 *  no se ensucia con un «sin dato» en cada campo. */
export function detalleForense(c: ResumenMoldeCampo): string | null {
  const banderas = (c.banderas ?? []).map((b) => BANDERA_LEIBLE[b] ?? b);
  if (!c.fuente && !c.rect && typeof c.ratio !== 'number' && !banderas.length) return null;
  const partes: string[] = [
    c.fuente ? FUENTE_LEIBLE[c.fuente] : 'ubicación sin resolver',
  ];
  if (typeof c.ratio === 'number') {
    // El UMBRAL solo significa algo en FIRMAS: es la densidad que decide si hay
    // trazo. En texto/presencia `ratio` es densidad informativa, y decir «vs
    // umbral» le daría al dueño un criterio de veredicto que el motor no aplica.
    partes.push(
      c.tipo === 'firma' && typeof c.umbral === 'number'
        ? `tinta ${pct(c.ratio)} vs umbral ${pct(c.umbral)}`
        : `tinta ${pct(c.ratio)}`,
    );
  }
  for (const f of filasMedicionBruta(c)) {
    // De la nota de Studio («Mismos filtros, sin descontar el rótulo · delta …»)
    // se toma solo el DELTA: es el número, y la frase completa no cabe en una
    // fila de teléfono.
    const delta = f.nota.match(/delta \S+/)?.[0];
    partes.push(`${f.etiqueta.toLowerCase()} ${f.valor}${delta ? ` · ${delta}` : ''}`);
  }
  if (typeof c.candidatos === 'number') partes.push(`${c.candidatos} trazo(s)`);
  if (c.rect) partes.push(`caja ${c.rect.w.toFixed(2)}×${c.rect.h.toFixed(2)}`);
  const ins = insigniaUbicacion(c);
  if (ins) partes.push(ins.toLowerCase());
  if (banderas.length) partes.push(banderas.join(' · '));
  return partes.join(' · ');
}

/** Líneas de la FRANGA GEOMÉTRICA de la página — equivalente Tamiz de
 *  `lineasArnes` de Studio. Cada línea es UNA señal medida; ausencia de señal =
 *  ninguna línea (silencio, no ceros). */
export function lineasGeometria(
  g: NonNullable<ResumenMoldeActa['geometria']>,
): string[] {
  const out: string[] = [];
  if (g.origenQuad) out.push(ORIGEN_QUAD_LEIBLE[g.origenQuad] ?? `cuadro: ${g.origenQuad}`);
  const chip = chipEncuadre(g.encuadre);
  if (chip) out.push(chip);
  if (g.arnes) {
    const a = g.arnes;
    const partes = [
      `${a.anclas} anclas`,
      typeof a.confProyeccion === 'number' ? `conf ${a.confProyeccion.toFixed(2)}` : null,
      typeof a.rescatados === 'number' ? `rescatados ${a.rescatados}` : null,
      typeof a.residuo === 'number' ? `residuo ${a.residuo.toFixed(3)}` : null,
      typeof a.votosRef === 'number' ? `votos ${a.votosRef}` : null,
    ].filter((x): x is string => Boolean(x));
    out.push(`arnés: ${partes.join(' · ')}`);
  }
  if (g.recorte?.recortada) {
    const rec = rotuloRecorte(g.recorte.lados);
    if (rec) out.push(rec);
  }
  if (typeof g.rotacion === 'number' && g.rotacion !== 0) out.push(`hoja rotada ${g.rotacion}°`);
  return out;
}
