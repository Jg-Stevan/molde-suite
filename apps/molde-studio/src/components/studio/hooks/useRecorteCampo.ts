'use client';

// Recorte 300 DPI del campo activo (extraído de EditorTab.tsx).

import { useCallback, useEffect, useState } from 'react';

import { canvasDe } from '@/lib/molde/canvas-url';
import { rectEditor } from '@/lib/molde/universal-engine';
import type { CampoUniversal } from '@/lib/molde/universal-types';

// FIX: para campos `ancla_relativa`, zona.x/y es un OFFSET desde el ancla (no
// coordenada absoluta de página). Hay que resolver el rect final igual que lo
// hace el lienzo (rectEditor): ancla.rect + offset (o x_absoluto). Antes se
// usaba `zona` en crudo, por lo que el recorte del panel derecho salía
// desplazado (apuntaba a otra región de la página) para TODOS los campos con
// ancla — el bug reportado de "el recorte no muestra el recorte correctamente".
// FIX 2: el campo activo puede pertenecer a OTRA página (se seleccionó en la
// pág. 1 y se cambió a la 2). Recortar la imagen visible con coordenadas de
// otra página producía un recorte sin sentido (área vacía equivocada). Ahora
// solo se recorta si campoSel.pagina === pagina; si no, se limpia y la UI
// avisa en lugar de mostrar un recorte engañoso.
export function useRecorteCampo(
  campoSel: CampoUniversal | null,
  imagenRef: string | null,
  pagina: number,
) {
  const [cropPreview, setCropPreview] = useState<string | null>(null);
  const [cropDims, setCropDims] = useState<{ w: number; h: number } | null>(null);

  const recortarPreview = useCallback(async () => {
    // F5.3: primera espera para que ningún setState corra síncronamente dentro
    // del efecto que invoca esta función (react-hooks/set-state-in-effect).
    await Promise.resolve();
    if (!campoSel || !imagenRef || !campoSel.zona || campoSel.pagina !== pagina) {
      setCropPreview(null);
      setCropDims(null);
      return;
    }
    const rect = rectEditor(campoSel);
    if (!rect) {
      setCropPreview(null);
      setCropDims(null);
      return;
    }
    try {
      const base = await canvasDe(imagenRef);
      // Recorte acotado a los límites del canvas de referencia.
      const x0 = Math.max(0, Math.min(rect.x, 1)) * base.width;
      const y0 = Math.max(0, Math.min(rect.y, 1)) * base.height;
      const x1 = Math.max(0, Math.min(rect.x + rect.w, 1)) * base.width;
      const y1 = Math.max(0, Math.min(rect.y + rect.h, 1)) * base.height;
      const sx = x0;
      const sy = y0;
      const sw = Math.max(2, x1 - x0);
      const sh = Math.max(2, y1 - y0);
      if (sw < 2 || sh < 2) {
        setCropPreview(null);
        setCropDims(null);
        return;
      }
      const escala = Math.min(3, Math.max(1, 300 / (base.width / 8.5))); // aprox 300 DPI de referencia
      const c = document.createElement('canvas');
      c.width = Math.round(sw * escala);
      c.height = Math.round(sh * escala);
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(base, sx, sy, sw, sh, 0, 0, c.width, c.height);
      setCropPreview(c.toDataURL('image/png'));
      // FIX: dimensiones REALES del recorte generado (antes se mostraba un
      // cálculo fijo sobre 2480x3508 que no coincidía con el recorte real).
      setCropDims({ w: c.width, h: c.height });
    } catch {
      setCropPreview(null);
      setCropDims(null);
    }
  }, [campoSel, imagenRef, pagina]);

  useEffect(() => {
    // F5.3: el recorte se calcula en callback (patrón .then aceptado por
    // react-hooks/set-state-in-effect).
    void Promise.resolve().then(recortarPreview);
  }, [recortarPreview]);

  return { cropPreview, cropDims };
}
