// v3.4.0 (plan §O, 2026-11-28) — IDENTIFICACIÓN del documento por anclas
// EXCLUSIVAS (fiel a las especificaciones de recibo de pago y comprobante de
// entrega: «si aparecen ≥2 de estas frases, el documento es este papel»).
//
// Antes la identificación dependía del ratio de anclas de CAMPO: un recibo
// con el importe ilegible o la forma de pago fuera de zona bajaba el ratio y
// el molde se descartaba aunque la CABECERA lo gritara. Estas anclas viven en
// `molde.identificacion` y se cuentan por PRESENCIA de texto en el OCR — no
// resuelven zonas ni leen valores: sólo reconocen el papel.
//
// Matching deliberadamente simple y auditable:
//  1. texto del ancla (o variante) normalizado como substring de una línea;
//  2. si la frase se corta entre dos líneas contiguas, en la unión de ambas;
//  3. como último recurso, ≥80 % de sus tokens (≥2 letras) presentes en una
//     ventana de 3 líneas contiguas (frases largas partidas por el OCR).
// Una ancla cuenta UNA vez aunque aparezca repetida. PURA (bun-testable).

import type { MoldeUniversal } from './universal-types';
import type { LineaOcr } from './ocr-tipos';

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

/** Normaliza para comparar: minúsculas, sin acentos, signos → espacio. */
export function normalizarTextoIdent(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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