'use client';

// Zona memoizada del lienzo del Editor, extraída de EditorTab.tsx sin cambio de
// comportamiento.
//
// P2 (diagnóstico 2026-11-21 §3): props PRIMITIVAS + memo — seleccionar o mover
// un campo ya NO re-renderiza todo el árbol de overlays (pointerdown de 640 ms
// medido en la sesión trazada). Solo la zona cuyo rect o estado `activo` cambia
// se re-renderiza; el resto compara props y descarta. Por eso el rect se pasa
// descompuesto (rx/ry/rw/rh) y no como objeto.

import { memo } from 'react';
import type * as React from 'react';

interface ZonaCampoProps {
  campoId: string;
  etiqueta: string;
  color: string;
  activo: boolean;
  verEtiquetas: boolean;
  /** En modo Detectar tabla las zonas NO capturan puntero: el arrastre
      sobre el lienzo es para delimitar la tabla, no para mover zonas. */
  inerte: boolean;
  rx: number;
  ry: number;
  rw: number;
  rh: number;
  onArrastreZona: (e: React.PointerEvent, campoId: string, modo: 'mover' | 'redimensionar') => void;
  onSeleccion: (id: string | null) => void;
}

const ZonaCampo = memo(function ZonaCampo({
  campoId,
  etiqueta,
  color,
  activo,
  verEtiquetas,
  inerte,
  rx,
  ry,
  rw,
  rh,
  onArrastreZona,
  onSeleccion,
}: ZonaCampoProps) {
  return (
    <div
      role="button"
      tabIndex={inerte ? -1 : 0}
      aria-label={`Zona ${etiqueta}`}
      className={`absolute border-2 transition-shadow ${inerte ? 'pointer-events-none' : 'cursor-move'} ${activo ? 'z-10 shadow-[0_0_0_2px_rgba(255,255,255,0.85),0_0_18px_rgba(99,102,241,0.65)]' : 'opacity-85'}`}
      style={{
        left: `${rx * 100}%`,
        top: `${ry * 100}%`,
        width: `${rw * 100}%`,
        height: `${rh * 100}%`,
        color,
        borderColor: color,
        backgroundColor: `${color}26`,
        borderWidth: activo ? 3 : 1.6,
      }}
      onPointerDown={(e) => onArrastreZona(e, campoId, 'mover')}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onSeleccion(campoId);
      }}
    >
      {verEtiquetas ? (
        <span
          className="absolute -top-5 left-0 max-w-full truncate rounded px-1.5 py-0.5 font-mono text-[9px] font-bold text-white"
          style={{ backgroundColor: color }}
        >
          {etiqueta}
        </span>
      ) : null}
      {activo ? (
        <span
          role="button"
          aria-label="Redimensionar zona"
          className="absolute -bottom-2 -right-2 h-4 w-4 cursor-se-resize rounded-full border-2 border-white shadow"
          style={{ backgroundColor: color }}
          onPointerDown={(e) => onArrastreZona(e, campoId, 'redimensionar')}
          onClick={(e) => e.stopPropagation()}
        />
      ) : null}
    </div>
  );
});

export default ZonaCampo;
