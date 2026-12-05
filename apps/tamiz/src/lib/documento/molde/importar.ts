'use client';

// F6 (PLAN-AGENTE-LAYOUT) — Importación de moldes UNIVERSALES a Tamiz.
//
// Acepta DOS formas (retrocompatible con los exportes viejos de Studio):
//  1) Molde plano: { tipo: 'universal', version, nombre, campos, ... } —
//     exactamente lo que Studio siempre descargó.
//  2) Sobre con checksum (nuevo botón "Descargar .molde.json (con checksum)"):
//     { tipo: 'universal', version, nombre, checksum: <sha256 hex>, molde: {...} }
//     → se recalcula el SHA-256 del cuerpo y se compara con el declarado.
//
// Seguridad (decisión del plan):
//  · Límite de entrada: 2 MB — lo que exceda se rechaza ANTES de parsear.
//  · JAMÁS eval: validación puramente estructural (esMoldeUniversal/erroresMolde
//    de scanner-core) + chequeos de campo.
//  · paginasRef (la referencia de autoría de Studio: imágenes y sidecars de OCR
//    locales) → rechazo DURO, absoluta o relativa. Un molde distribuido no puede
//    traer punteros a un archivo real: re-exporta.
//  · geometriaRef (LOS NÚMEROS que Studio derivó de esa hoja: rótulos de plantilla
//    con centro normalizado, 2026-12-05) sí viaja: es dato del formato y es lo que
//    permite al arnés ubicar la tinta sin extrapolar. Ilegible ⇒ se ignora (aviso),
//    nunca invalida el molde.

import {
  esMoldeUniversal,
  erroresMolde,
  votosRefPorPaginaDe,
  type MoldeUniversal,
} from '@molde-suite/scanner-core/molde/universal-types';
import { esSobreConMolde, verificarSobreMolde } from '@molde-suite/scanner-core/contract/sobre';

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export type ResultadoImportacion =
  | { ok: true; molde: MoldeUniversal; avisos: string[]; checksum?: string }
  | { ok: false; errores: string[] };

/** ¿El JSON trae la referencia de autoría de Studio? Con cualquier forma del
 *  bloque (una página, ninguna, URL relativa) el molde no es distribuible. */
function traeAutoria(molde: unknown): boolean {
  if (typeof molde !== 'object' || molde === null) return false;
  return 'paginasRef' in (molde as Record<string, unknown>);
}

/**
 * Importa un molde desde texto JSON (archivo o textarea). Devuelve el molde
 * validado + avisos, o errores legibles en español. Async por crypto.subtle
 * (verificación de checksum del sobre).
 */
export async function importarMoldeDesdeTexto(texto: string): Promise<ResultadoImportacion> {
  if (!texto || !texto.trim()) {
    return { ok: false, errores: ['El texto está vacío: no hay molde que importar.'] };
  }
  const bytesTexto = new TextEncoder().encode(texto).length;
  if (bytesTexto > MAX_BYTES) {
    return {
      ok: false,
      errores: [
        `El archivo pesa ${(bytesTexto / (1024 * 1024)).toFixed(1)} MB y supera el límite de 2 MB.`,
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(texto);
  } catch (err) {
    return {
      ok: false,
      errores: [`JSON ilegible: ${(err as Error).message.slice(0, 120)}`],
    };
  }

  let cuerpo: unknown = parsed;
  const avisos: string[] = [];
  let checksum: string | undefined;

  // Sobre con checksum: recalcular SHA-256 del cuerpo y comparar (protocolo
  // compartido en scanner-core/contract/sobre — Fase 3, D5).
  if (esSobreConMolde(parsed)) {
    const sobre = parsed;
    // Sobre "medio": checksum presente pero 'molde' ausente se detecta arriba;
    // el caso inverso (molde sin checksum) cae al molde plano más abajo.
    const v = await verificarSobreMolde(sobre);
    if (!v.ok) {
      if (v.motivo === 'sin_crypto') {
        return {
          ok: false,
          errores: [
            'Este contexto no permite verificar el checksum (requiere HTTPS o localhost). Importación cancelada.',
          ],
        };
      }
      return {
        ok: false,
        errores: ['El checksum no coincide (archivo corrompido o alterado).'],
      };
    }
    cuerpo = sobre.molde;
    checksum = v.checksum;
  } else if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'molde' in parsed &&
    typeof (parsed as Record<string, unknown>).molde === 'object'
  ) {
    return {
      ok: false,
      errores: ['El archivo trae un sobre con "molde" pero sin checksum: reexporta desde Studio con el botón de checksum.'],
    };
  }

  // Rechazo duro: la referencia de autoría de Studio nunca viaja en un molde, ni
  // siquiera con rutas relativas — Tamiz no la lee y sería papel dentro del JSON.
  if (traeAutoria(cuerpo)) {
    return {
      ok: false,
      errores: [
        'El molde trae referencias de Studio ("paginasRef": imágenes, OCR de la hoja y palabras del papel). Tamiz no las usa. Ábrelo en Molde Studio y re-exporta con «Descargar .molde.json (con checksum)».',
      ],
    };
  }

  // Validación estructural del contrato universal v3 (motor compartido).
  if (!esMoldeUniversal(cuerpo)) {
    return { ok: false, errores: erroresMolde(cuerpo) };
  }

  // La geometría de referencia es ADITIVA: si no trae ni un voto usable el molde sigue
  // siendo válido, pero hay que decirlo — sin votos la tinta queda en su zona declarada
  // y desde la app eso se parece demasiado a un fallo del motor.
  if (cuerpo.geometriaRef !== undefined && !votosRefPorPaginaDe(cuerpo)) {
    avisos.push(
      'El molde trae "geometriaRef" vacía o ilegible: los recortes de tinta quedan en su zona declarada (re-guarda desde Studio).',
    );
  }

  return { ok: true, molde: cuerpo, avisos, checksum };
}
