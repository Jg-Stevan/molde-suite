'use client';

// Previsualización en vivo del rect relacional (extraída de EditorTab.tsx).
// FASE 2 (v3.2.0 — faro): corre resolverRectRelacional (LA MISMA función que
// ejecuta la corrida) contra la capa OCR vigente de la página de referencia y
// deja el rect para pintarlo en el lienzo. Honestidad: muestra fuente, score y
// banderas — un fallback o una ambigüedad se ven, no se ocultan.

import { useEffect, useState } from 'react';

import { canvasMotorDe } from '@/lib/molde/canvas-url';
import { resolverRectRelacional } from '@/lib/molde/universal-engine';
import type { CampoUniversal, RectNorm } from '@/lib/molde/universal-types';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { useToast } from '@/hooks/use-toast';

export interface PruebaRelacional {
  rect: RectNorm;
  fuente: string;
  banderas: string[];
  score?: number;
}

export function useRectRelacional(
  campoSel: CampoUniversal | null,
  capa: { lines: LineaOcr[] } | null,
  excluidas: ReadonlySet<number>,
  imagenRef: string | null,
  campoId: string | null,
  /** FASE F3a: vocabulario de rótulos del molde (ver `resolverRectRelacional`). Sin él la
   *  previsualización de una banda `linea_del_rotulo` llegaría al borde de la línea y el
   *  dueño vería una banda más ancha que la que corre la corrida. */
  rotulos?: string[],
) {
  const { toast } = useToast();
  const [pruebaRelacional, setPruebaRelacional] = useState<PruebaRelacional | null>(null);

  // La previsualización caduca al cambiar de campo (el rect de OTRO campo
  // pintado en el lienzo sería un engaño). Antes del early return del editor:
  // reglas de hooks (orden fijo).
  useEffect(() => {
    void Promise.resolve().then(() => setPruebaRelacional(null));
  }, [campoId]);

  async function probarFaroRelacional() {
    if (!campoSel || campoSel.estrategia !== 'ancla_relacional') return;
    if (!capa || !imagenRef) {
      toast({
        title: 'Falta la capa OCR de la página de referencia',
        description: 'Pulsa «Reconocer texto» en la toolbar del lienzo y espera a que corra sobre el escaneo de referencia.',
        variant: 'destructive',
      });
      return;
    }
    try {
      // Mismo canvas que vio el motor (≤1600 px) y dims de la capa: las
      // bboxes OCR y el rect de referencia deben compartir coordenadas.
      const base = await canvasMotorDe(imagenRef);
      const vivas = capa.lines.filter((_, i) => !excluidas.has(i));
      const r = resolverRectRelacional(campoSel, vivas, base.width, base.height, base, rotulos);
      if (!r) {
        setPruebaRelacional(null);
        toast({
          title: 'El faro no resolvió rect',
          description: 'Falta ancla.rect de referencia o zona_busqueda — sin faro no hay resolución.',
          variant: 'destructive',
        });
        return;
      }
      setPruebaRelacional({
        rect: r.rect,
        fuente: r.fuente,
        score: r.score,
        banderas: [...(r.banderasRelacionales ?? []), ...(r.ambiguo ? ['relacion_ambigua'] : [])],
      });
      const detalles = r.banderasRelacionales?.length ? ` · ${r.banderasRelacionales.join(', ')}` : '';
      toast({
        title: `Faro resuelto (fuente: ${r.fuente}${r.score !== undefined ? `, score ${Math.round(r.score * 100)}%` : ''})${detalles}`,
        description: `Rect final: x ${r.rect.x.toFixed(3)}, y ${r.rect.y.toFixed(3)}, w ${r.rect.w.toFixed(3)}, h ${r.rect.h.toFixed(3)}`,
      });
    } catch (e) {
      toast({ title: 'Error probando el faro', description: (e as Error).message, variant: 'destructive' });
    }
  }

  return { pruebaRelacional, probarFaroRelacional };
}
