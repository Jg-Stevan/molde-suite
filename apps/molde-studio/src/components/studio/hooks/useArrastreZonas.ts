'use client';

// Arrastre de zonas del lienzo (extraído de EditorTab.tsx).
//
// P2: handlers estables + actualizaciones no urgentes. El componente suscribe el
// store completo; con estos handlers estables las zonas memoizadas solo se
// re-renderizan cuando CAMBIA su parte. El movimiento se mantiene URGENTE para
// feedback visual inmediato; el inicio del drag y la selección son handlers
// estables para las zonas memoizadas.

import { useCallback, useEffect, useRef } from 'react';
import type * as React from 'react';

import { CLAMP, clampZona } from '@/lib/molde/geometria-editor';
import type { MoldeUniversal, RectNorm } from '@/lib/molde/universal-types';

export function useArrastreZonas(
  molde: MoldeUniversal | null,
  contenedorRef: React.RefObject<HTMLDivElement | null>,
  seleccionarCampo: (id: string | null) => void,
  setMoldeActual: (m: MoldeUniversal) => void,
) {
  const dragState = useRef<{
    campoId: string;
    modo: 'mover' | 'redimensionar';
    x0: number;
    y0: number;
    zona0: RectNorm;
  } | null>(null);

  // FIX: el pointerup puede ocurrir FUERA del viewport (soltar el mouse sobre
  // otro panel, dedo que sale del área táctil, pointercancel del sistema) y
  // entonces el drag queda "pegado": el siguiente movimiento del mouse seguía
  // arrastrando la zona sin querer. Un listener global limpia el estado del
  // arrastre en cuanto el pointer termina o se cancela. (Antes del early
  // return de "sin molde": los hooks deben correr en todo render.)
  useEffect(() => {
    const limpiar = () => {
      dragState.current = null;
    };
    window.addEventListener('pointerup', limpiar);
    window.addEventListener('pointercancel', limpiar);
    window.addEventListener('blur', limpiar);
    return () => {
      window.removeEventListener('pointerup', limpiar);
      window.removeEventListener('pointercancel', limpiar);
      window.removeEventListener('blur', limpiar);
    };
  }, []);

  const moldeRef = useRef(molde);
  // Sincronización en commit (no en render: react-hooks/refs). Los handlers
  // de drag solo leen la ref tras el commit → siempre ven el molde vigente.
  useEffect(() => {
    moldeRef.current = molde;
  });

  // P2: handler de arrastre estable (identidad fija para las zonas memoizadas).
  // El campo se resuelve vía ref para no depender de la identidad de `molde`.
  const onArrastreZona = useCallback(
    (e: React.PointerEvent, campoId: string, modo: 'mover' | 'redimensionar') => {
      e.stopPropagation();
      const campo = moldeRef.current?.campos.find((c) => c.id === campoId);
      if (!campo) return;
      dragState.current = { campoId, modo, x0: e.clientX, y0: e.clientY, zona0: { ...campo.zona } };
      seleccionarCampo(campoId);
      // FIX: setPointerCapture lanza NotFoundError si el pointer ya no está
      // activo (eventos sintéticos, dedo levantado en táctil antes del capture,
      // o el nodo re-renderizado entre el down y el capture). Sin captura el
      // arrastre igual funciona dentro del viewport, así que solo se ignora.
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* sin captura: el drag continúa vía los handlers del viewport */
      }
    },
    [seleccionarCampo],
  );

  function onPointerMoveZona(e: React.PointerEvent) {
    const d = dragState.current;
    const cont = contenedorRef.current;
    if (!d || !cont || !molde) return;
    const r = cont.getBoundingClientRect();
    const dxN = (e.clientX - d.x0) / r.width;
    const dyN = (e.clientY - d.y0) / r.height;
    const campo = molde.campos.find((c) => c.id === d.campoId);
    const ar = campo?.ancla?.rect ?? campo?.anclas?.[0]?.rect;
    // En `ancla_relativa` con ancla medida, zona.x/y son OFFSETS desde el ancla
    // (los dibuja `rectEditor`): el comprobante declara firma con y ≈ −0,08
    // porque su rótulo se imprime DEBAJO de la raya. Clamar el offset a ≥0 como
    // si fuera rect absoluto borraba el negativo al primer arrastre y la caja
    // caía sobre el rótulo. El clamp va sobre el rect DIBUJADO (ancla + offset).
    const relY = campo?.estrategia === 'ancla_relativa' && !!ar;
    const relX = relY && !campo?.x_absoluto;
    const campos = molde.campos.map((c) => {
      if (c.id !== d.campoId) return c;
      if (d.modo === 'mover') {
        // Mover conserva el tamaño: el techo del origen es `1 - w`, no un margen
        // libre. Antes se clampeaba a [-0.2, 0.98] y quedaban zonas guardadas con
        // x negativo, que no describen nada del papel.
        const nx = relX
          ? CLAMP(d.zona0.x + dxN, -ar!.x, Math.max(-ar!.x, 1 - d.zona0.w - ar!.x))
          : CLAMP(d.zona0.x + dxN, 0, 1 - d.zona0.w);
        const ny = relY
          ? CLAMP(d.zona0.y + dyN, -ar!.y, Math.max(-ar!.y, 1 - d.zona0.h - ar!.y))
          : CLAMP(d.zona0.y + dyN, 0, 1 - d.zona0.h);
        return { ...c, zona: { ...c.zona, x: nx, y: ny } };
      }
      if (relY) {
        // Redimensionar relativo: x/y (offsets) intactos; el techo de w/h es que
        // el rect dibujado no asome del bitmap.
        const baseX = (relX ? ar!.x : 0) + (c.zona?.x ?? 0);
        const baseY = ar!.y + (c.zona?.y ?? 0);
        return {
          ...c,
          zona: {
            ...c.zona,
            w: CLAMP(d.zona0.w + dxN, 0.008, Math.max(0.008, 1 - baseX)),
            h: CLAMP(d.zona0.h + dyN, 0.004, Math.max(0.004, 1 - baseY)),
          },
        };
      }
      // Redimensionar: el piso de tamaño ya estaba; faltaba el techo de contención
      // (`x + w ≤ 1`), que es lo que hacía que una zona asomara del bitmap.
      return { ...c, zona: clampZona({ ...c.zona, w: d.zona0.w + dxN, h: d.zona0.h + dyN }) };
    });
    setMoldeActual({ ...molde, campos });
  }

  function onPointerUpZona() {
    dragState.current = null;
  }

  return { onArrastreZona, onPointerMoveZona, onPointerUpZona };
}
