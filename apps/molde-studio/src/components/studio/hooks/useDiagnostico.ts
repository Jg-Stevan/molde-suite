'use client';

// Diagnóstico de robustez del Editor Visual (extraído de EditorTab.tsx).
// Corre la MISMA lógica del motor (buscarAncla/resolverRectCampo) y SIMULA
// fallos de campo: ¿qué fuente usa cada campo si mañana el OCR NO lee la
// ancla? ¿Y si tampoco lee el respaldo? La capa auditada es la vigente SIN
// las líneas eliminadas (mismo criterio del tab OCR y del motor en corridas
// con exclusión). Memoizada por capa/página/campos: no recomputa en cada render.

import { useMemo } from 'react';

import { auditarCamposPagina, type InformePagina } from '@/lib/molde/auditoria';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import type { MoldeUniversal } from '@/lib/molde/universal-types';

export function useDiagnostico(
  molde: MoldeUniversal | null,
  capa: { lines: LineaOcr[]; dims: { w: number; h: number } } | null,
  excluidas: ReadonlySet<number>,
  pagina: number,
): InformePagina | null {
  return useMemo(() => {
    if (!molde || !capa) return null;
    const camposPagina = molde.campos.filter((c) => c.pagina === pagina);
    if (camposPagina.length === 0) return null;
    const { lines, dims } = capa;
    const vivas = lines.filter((_, i) => !excluidas.has(i));
    return auditarCamposPagina(camposPagina, vivas, dims.w, dims.h, pagina);
  }, [molde, capa, excluidas, pagina]);
}
