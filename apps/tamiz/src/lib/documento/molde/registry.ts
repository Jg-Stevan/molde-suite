// FASE 0 (blueprint DLA): registro del MOLDE ACTIVO de Tamiz. El molde es el
// contrato Studio↔Tamiz (MoldeUniversal v3): el operador importa el JSON del
// molde (desde el Panel de diagnóstico, DEV) y el pipeline lo ejecuta tras el
// gate en CADA escaneo — evaluación de campos por zona/ancla con el motor
// universal compartido (packages/scanner-core/molde).
//
// Persistencia: localStorage (`tamiz.moldeActivo.v1`) — sobrevive recargas
// del PWA sin backend. El JSON de un molde E-14 v3 ronda los ~20-60 KB
// (imagen de referencia aparte): bajo el presupuesto de localStorage.

import { esMoldeUniversal, erroresMolde, type MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';

const CLAVE = 'tamiz.moldeActivo.v1';

let cache: MoldeUniversal | null | undefined = undefined;

/** Molde activo de la sesión (null = sin molde: el pipeline no evalúa nada). */
export function moldeActivo(): MoldeUniversal | null {
  if (cache !== undefined) return cache;
  if (typeof window === 'undefined') return null;
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    if (!crudo) {
      cache = null;
      return null;
    }
    const parsed: unknown = JSON.parse(crudo);
    cache = esMoldeUniversal(parsed) ? parsed : null;
  } catch {
    cache = null;
  }
  return cache;
}

/**
 * Fase 3 (multipágina): páginas esperadas de UN molde — `huella.paginas` si
 * está declarada; si no, la página MÁXIMA de sus campos (`campo.pagina` — los
 * moldes importados no siempre traen huella); sin molde → 1 (flujo de una
 * página de siempre). Pura: la llama tanto el molde ACTIVO como el IDENTIFICADO
 * por el router (AUTO), que no vive en localStorage.
 */
export function paginasEsperadasDe(molde: MoldeUniversal | null): number {
  if (!molde) return 1;
  const declaradas = molde.huella?.paginas;
  if (typeof declaradas === "number" && Number.isFinite(declaradas) && declaradas >= 1) {
    return Math.floor(declaradas);
  }
  let max = 1;
  for (const c of molde.campos) {
    const p = c.pagina ?? 1;
    if (p > max) max = p;
  }
  return max;
}

/**
 * Páginas esperadas del molde ACTIVO (comportamiento histórico del store).
 * Con AUTO siempre hay que preferir `paginasEsperadasDe(moldeIdentificado)`.
 */
export function paginasEsperadas(): number {
  return paginasEsperadasDe(moldeActivo());
}

/** Defense-in-depth: `paginasRef` puede venir en forma portable (`pagina` +
 *  `votosRef`) o con los punteros locales de Studio. Aquí no se persiste ni un
 *  puntero: se degrada el bloque a lo distribuible, y si no queda nada útil se
 *  quita la clave. Un molde ya portable sale idéntico, clave por clave.
 *  `geometriaRef` no se toca: son rótulos de plantilla ya sin punteros, y es lo
 *  que alimenta `refPaginas` en el teléfono. */
function sinAutoria(molde: MoldeUniversal): MoldeUniversal {
  const entradas = (molde as { paginasRef?: Record<string, unknown>[] }).paginasRef;
  if (!Array.isArray(entradas)) return molde;
  const limpias = entradas
    .map(({ imagen: _i, imagenHash: _h, ocrRef: _o, ...portable }) => portable)
    .filter((e) => (e.votosRef as unknown[] | undefined)?.length);
  if (!limpias.length) {
    const { paginasRef: fuera, ...contrato } = molde as MoldeUniversal & { paginasRef?: unknown };
    void fuera;
    return contrato;
  }
  return { ...molde, paginasRef: limpias } as MoldeUniversal;
}

/** Activa un molde (valida estructura v3 — un molde malformado NO se activa). */
export function activarMolde(json: unknown): { ok: boolean; errores: string[]; nombre?: string } {
  if (!esMoldeUniversal(json)) {
    return { ok: false, errores: erroresMolde(json) };
  }
  const molde = sinAutoria(json);
  cache = molde;
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(molde));
  } catch {
    /* localStorage lleno/indisponible: el molde vive solo en memoria */
  }
  return { ok: true, errores: [], nombre: molde.nombre };
}

/** Desactiva el molde activo (el pipeline vuelve al comportamiento de siempre). */
export function desactivarMolde(): void {
  cache = null;
  try {
    window.localStorage.removeItem(CLAVE);
  } catch {
    /* memoria ya queda limpiada */
  }
}
