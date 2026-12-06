'use client';

// Sugerencia de umbral de tinta (extraída de EditorTab.tsx).
//
// Fase 2.1 + Fase 8: reúne los ratios del campo en TODAS las corridas del molde
// y separa ruido/tinta por clustering (k-means k=2 en log10) en vez del corte
// fijo 0.002. Con < 3 corridas el motor conserva el comportamiento anterior
// (primera corrida que sugiere, mismas guardas F4/F4-1).
// F4-1 (informe de verificación §6.1, mitigación c): cuando la guarda NO
// sugiere, el toast explica POR QUÉ — nunca el mensaje genérico.
//
// FASE E-3: las ratios que alimenta aquí la pestaña Verificación se miden desde
// entonces sobre el techo del motor (1600 px, sin agrandar) — las corridas
// guardadas ANTES de E-3 midieron tinta sobre el render de 1000 px. Un umbral
// sugerido con corridas mezcladas mezcla dos resoluciones: re-ejecuta las
// corridas viejas (botón ↻, que re-evalúa desde `fuente_url`) antes de calibrar.

import { repo } from '@/lib/repo';
import { sugerirUmbralClustering } from '@/lib/molde/universal-engine';
import type { CampoUniversal, ResultadoUniversal } from '@/lib/molde/universal-types';
import { useStudio } from '@/lib/studio-store';
import { useToast } from '@/hooks/use-toast';

export function useUmbralSugerido(
  campoSel: CampoUniversal | null,
  moldeId: string | null,
  onUpdate: (id: string, cambios: Partial<CampoUniversal>) => void,
) {
  const { toast } = useToast();

  async function sugerirUmbralClick() {
    if (!campoSel || !moldeId) return;
    const estado = useStudio.getState();
    const candidatas = estado.pruebas.filter((p) => p.moldeId === moldeId);
    if (!candidatas.length) {
      toast({
        title: 'Sin corridas para calibrar',
        description: 'Corre al menos una verificación con este molde y vuelve a intentarlo.',
        variant: 'destructive',
      });
      return;
    }
    const resultadosCorridas: ResultadoUniversal[] = [];
    // Tope de descarga (revisión externa 2026-12-06): la calibración descarga
    // las corridas una a una; 40 recientes bastan para separar ruido/tinta con
    // k=2 en log10 y acotan el coste de un campo con historial largo.
    // `pruebas` llega ordenado por createdAt desc (ver cargarPruebas).
    const TOPE_CORRIDAS_UMBRAL = 40;
    for (const p of candidatas.slice(0, TOPE_CORRIDAS_UMBRAL)) {
      const r = await repo.obtenerPrueba(p.id);
      if (!r.ok || !r.data.resultados) continue;
      resultadosCorridas.push(r.data.resultados as ResultadoUniversal);
    }
    const s = sugerirUmbralClustering(resultadosCorridas, campoSel.id);
    if (s.sugerido !== null) {
      onUpdate(campoSel.id, { umbral: s.sugerido });
      const trazos = `trazo más fino: ${((s.minConTinta as number) * 100).toFixed(2)}%`;
      const ruido = s.maxSinTinta !== null ? ` · ruido máximo: ${((s.maxSinTinta as number) * 100).toFixed(2)}%` : '';
      toast({
        title: `Umbral sugerido: ${(s.sugerido * 100).toFixed(2)}%`,
        description:
          s.metodo === 'clustering'
            ? `${trazos}${ruido} · clasificación por clustering (k=2) sobre ${s.corridasConMediciones} corridas · criterio: trazo × 0.7.`
            : `${trazos}${ruido} · criterio: trazo × 0.7 · corridas con mediciones: ${s.corridasConMediciones} (con ${3 - s.corridasConMediciones} más se calibra por clustering).`,
      });
      return;
    }
    const medicion = (v: number | null | undefined) =>
      v === null || v === undefined ? '—' : `${(v * 100).toFixed(2)}%`;
    if (s.motivo === 'sin_celdas_vacias') {
      toast({
        title: 'No se puede verificar la separación contra el ruido',
        description: `El campo SÍ tiene mediciones con tinta (trazo más fino ${medicion(s.minConTinta)}) pero ninguna celda VACÍA medida en ${s.corridasConMediciones} corridas: sin el ruido real no se puede garantizar que el umbral quede por encima de él (guarda F4-1). Corre una verificación con la casilla vacía y vuelve a calibrar.`,
        variant: 'destructive',
      });
      return;
    }
    if (s.motivo === 'clases_entrelazadas') {
      toast({
        title: 'Ruido y tinta entrelazados: no se sugiere umbral',
        description: `La celda vacía más «sucia» (${medicion(s.maxSinTinta)}) NO queda por debajo de la mitad del trazo más fino (${medicion(s.minConTinta)}): un umbral aquí marcaría casillas vacías como firmadas (guarda F4).`,
        variant: 'destructive',
      });
      return;
    }
    if (s.motivo === 'sin_tinta') {
      toast({
        title: 'Ningún nivel de tinta demostrado en este campo',
        description:
          s.minConTinta !== null
            ? `Las ${s.corridasConMediciones} corridas con mediciones NO demuestran tinta real: el nivel más alto medido (${medicion(s.minConTinta)}) no supera el techo de ruido del corpus (2%). Calibra manualmente o con un corpus con trazos más marcados.`
            : `Las ${s.corridasConMediciones} corridas con mediciones midieron la zona a nivel de ruido (máximo ${medicion(s.maxSinTinta)}). Corre una verificación con la casilla diligenciada.`,
        variant: 'destructive',
      });
      return;
    }
    toast({
      title: 'Este campo no tiene mediciones',
      description: 'Ninguna corrida guardada midió tinta en esta zona. Corre una verificación primero.',
      variant: 'destructive',
    });
  }

  return { sugerirUmbralClick };
}
