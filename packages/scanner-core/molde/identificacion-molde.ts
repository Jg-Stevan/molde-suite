// v3.4.0 (plan §O, 2026-11-28) — IDENTIFICACIÓN del documento por anclas
// EXCLUSIVAS (fiel a las especificaciones de recibo de pago y comprobante de
// entrega: «si aparecen ≥2 de estas frases, el documento es este papel»).
//
// Antes la identificación dependía del ratio de anclas de CAMPO: un recibo
// con el importe ilegible o la forma de pago fuera de zona bajaba el ratio y
// el molde se descartaba aunque la CABECERA lo gritara. Estas anclas viven en
// `molde.identificacion` y se cuentan por PRESENCIA de texto en el OCR — leen
// el papel, no valores. Cuando un rótulo declara `rect` (posición en la hoja de
// referencia) ADEMÁS aporta un voto geométrico al arnés: ver `votosIdentificacion`.
//
// Matching deliberadamente simple y auditable:
//  1. texto del ancla (o variante) normalizado como substring de una línea;
//  2. si la frase se corta entre dos líneas contiguas, en la unión de ambas;
//  3. como último recurso, ≥80 % de sus tokens (≥2 letras) presentes en una
//     ventana de 3 líneas contiguas (frases largas partidas por el OCR).
// Una ancla cuenta UNA vez aunque aparezca repetida. PURA (bun-testable).

import type { IdentificacionMolde, MoldeUniversal, RectNorm } from './universal-types';
import type { LineaOcr } from './ocr-tipos';
import { normalizarSimbolo } from './texto';

export interface HitIdentificacionMolde {
  molde: MoldeUniversal;
  /** Anclas distintas encontradas. */
  hits: number;
  /** Anclas requeridas (minimo, default 2). */
  minimo: number;
  identificado: boolean;
  encontradas: string[];
  faltantes: string[];
}

/** Normaliza para comparar: minúsculas, sin acentos, signos → espacio.
 *  Un solo cuerpo en el paquete (inventario P1): la variante en minúsculas es
 *  `normalizarSimbolo` + lowercase — mismas reglas (el fuzz de texto.ts probó
 *  que el plegado y el colapso de separadores son case-agnósticos). */
export function normalizarTextoIdent(s: string): string {
  return normalizarSimbolo(s).toLowerCase();
}

function tokens(s: string): string[] {
  return normalizarTextoIdent(s)
    .split(' ')
    .filter((t) => t.length >= 2);
}

function contieneFrase(ventana: string, frase: string): boolean {
  if (!frase) return false;
  return ventana.includes(frase);
}

function contieneTokens(ventana: string, fraseTokens: string[]): boolean {
  if (fraseTokens.length < 2) return false;
  const set = new Set(ventana.split(' '));
  let presentes = 0;
  for (const t of fraseTokens) if (set.has(t)) presentes += 1;
  return presentes / fraseTokens.length >= 0.8;
}

/**
 * ¿El ancla (o alguna variante) aparece en el OCR? Acepta línea única, par de
 * líneas contiguas o ventana de 3 para frases largas partidas.
 */
export function anclaIdentificacionPresente(
  texto: string,
  variantes: readonly string[] | undefined,
  lineas: LineaOcr[],
): boolean {
  const grafias = [texto, ...(variantes ?? [])]
    .map((g) => normalizarTextoIdent(g))
    .filter((g) => g.length > 0);
  if (!grafias.length) return false;
  const lineasNorm = lineas.map((l) => normalizarTextoIdent(l.texto)).filter((t) => t.length > 0);
  for (let i = 0; i < lineasNorm.length; i++) {
    const u1 = lineasNorm[i];
    const u2 = i + 1 < lineasNorm.length ? `${u1} ${lineasNorm[i + 1]}` : u1;
    const u3 = i + 2 < lineasNorm.length ? `${u2} ${lineasNorm[i + 2]}` : u2;
    for (const g of grafias) {
      if (contieneFrase(u1, g) || contieneFrase(u2, g) || contieneFrase(u3, g)) return true;
    }
  }
  // Último recurso: tokens de la frase repartidos en 3 líneas contiguas.
  const ventanas = lineasNorm.map((_, i) =>
    lineasNorm.slice(i, i + 3).join(' '),
  );
  for (const g of grafias) {
    const tk = tokens(g);
    if (tk.length < 2) continue;
    if (ventanas.some((v) => contieneTokens(v, tk))) return true;
  }
  return false;
}

/**
 * Identificación de UN molde por conteo de anclas exclusivas. `null` si el
 * molde no declara `identificacion` (legacy: no opina).
 */
export function evaluarIdentificacion(
  molde: MoldeUniversal,
  lineas: LineaOcr[],
): HitIdentificacionMolde | null {
  const regla = molde.identificacion;
  if (!regla || !Array.isArray(regla.anclas) || regla.anclas.length === 0) return null;
  const encontradas: string[] = [];
  const faltantes: string[] = [];
  for (const a of regla.anclas) {
    if (anclaIdentificacionPresente(a.texto, a.variantes, lineas)) encontradas.push(a.texto);
    else faltantes.push(a.texto);
  }
  const minimo = Math.max(1, regla.minimo ?? 2);
  return {
    molde,
    hits: encontradas.length,
    minimo,
    identificado: encontradas.length >= minimo,
    encontradas,
    faltantes,
  };
}

/** Moldes cuyo `identificacion` se cumple, ordenados por hits (desc). El
 *  desempate por ratio de campos lo hace el router (que conoce el canvas). */
export function moldesIdentificados(
  moldes: MoldeUniversal[],
  lineas: LineaOcr[],
): HitIdentificacionMolde[] {
  const hits: HitIdentificacionMolde[] = [];
  for (const m of moldes) {
    const h = evaluarIdentificacion(m, lineas);
    if (h?.identificado) hits.push(h);
  }
  // sort estable: empate de hits conserva el orden de la biblioteca (activo primero).
  return hits.sort((a, b) => b.hits - a.hits);
}

/**
 * Posición (normalizada) del rótulo de identificación en ESTA imagen: el span
 * contiguo de palabras de UNA sola línea cuyo texto normalizado contiene la
 * grafía, en frontera de palabra. `null` cuando el único match posible es
 * multi-línea o por tokens — la posición de una frase partida no es defendible
 * como voto geométrico, aunque la frase siga contando para identificar.
 */
export function localizarAnclaIdentificacion(
  texto: string,
  variantes: readonly string[] | undefined,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): RectNorm | null {
  const grafias = [texto, ...(variantes ?? [])]
    .map((g) => normalizarTextoIdent(g))
    .filter((g) => g.length > 0);
  if (!grafias.length || canvasW <= 0 || canvasH <= 0) return null;
  for (const l of lineas) {
    const ws = l.palabras ?? [];
    for (let i = 0; i < ws.length; i++) {
      let acum = '';
      for (let j = i; j < ws.length; j++) {
        const t = normalizarTextoIdent(ws[j].texto);
        acum = acum ? `${acum} ${t}` : t;
        if (!acum) continue;
        const forrado = ` ${acum} `;
        if (!grafias.some((g) => forrado.includes(` ${g} `))) continue;
        const tramo = ws.slice(i, j + 1);
        return {
          x: Math.min(...tramo.map((p) => p.bbox[0])) / canvasW,
          y: Math.min(...tramo.map((p) => p.bbox[1])) / canvasH,
          w: (Math.max(...tramo.map((p) => p.bbox[2])) - Math.min(...tramo.map((p) => p.bbox[0]))) / canvasW,
          h: (Math.max(...tramo.map((p) => p.bbox[3])) - Math.min(...tramo.map((p) => p.bbox[1]))) / canvasH,
        };
      }
    }
  }
  return null;
}

/**
 * Declara la posición de los rótulos de identificación que no la tienen: se mide
 * en la capa OCR de la HOJA DE REFERENCIA y se guarda en el molde, que es lo que
 * hace votable el rótulo en TAMIZ (allí no hay `paginasRef`). Derivado y
 * recalculable: Studio lo corre en cada guardado, igual que los votos de
 * referencia. Un rótulo que no se localiza como span de una línea se queda sin
 * `rect` (identifica, no vota) y se reporta en `sin_posicion`.
 */
export function declararRectsIdentificacion(
  molde: MoldeUniversal,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): { molde: MoldeUniversal; declaradas: number; sin_posicion: string[] } {
  const regla = molde.identificacion;
  if (!regla || !Array.isArray(regla.anclas) || !regla.anclas.length) {
    return { molde, declaradas: 0, sin_posicion: [] };
  }
  let declaradas = 0;
  const sin_posicion: string[] = [];
  const anclas = regla.anclas.map((a) => {
    if (a.rect) return a;
    const rect = localizarAnclaIdentificacion(a.texto, a.variantes, lineas, canvasW, canvasH);
    if (!rect) {
      sin_posicion.push(a.texto);
      return a;
    }
    declaradas++;
    return { ...a, rect };
  });
  if (!declaradas) return { molde, declaradas: 0, sin_posicion };
  return { molde: { ...molde, identificacion: { ...regla, anclas } }, declaradas, sin_posicion };
}

/**
 * Votos geométricos de las anclas de identificación: par (posición declarada en
 * la hoja de referencia, posición medida en ESTA imagen). Votan igual que el
 * ancla de un campo, así que un molde puede sostener la geometría de su pie de
 * página con rótulos que no son campo de ningún dato. Sin `rect` declarado no
 * hay de qué votar.
 */
export function votosIdentificacion(
  regla: IdentificacionMolde | undefined,
  lineas: LineaOcr[],
  canvasW: number,
  canvasH: number,
): { origen: { x: number; y: number }; encontrado: { x: number; y: number }; texto: string }[] {
  if (!regla || !Array.isArray(regla.anclas)) return [];
  const out: { origen: { x: number; y: number }; encontrado: { x: number; y: number }; texto: string }[] = [];
  for (const a of regla.anclas) {
    if (!a.rect) continue;
    const real = localizarAnclaIdentificacion(a.texto, a.variantes, lineas, canvasW, canvasH);
    if (!real) continue;
    out.push({
      origen: { x: a.rect.x + a.rect.w / 2, y: a.rect.y + a.rect.h / 2 },
      encontrado: { x: real.x + real.w / 2, y: real.y + real.h / 2 },
      texto: a.texto,
    });
  }
  return out;
}