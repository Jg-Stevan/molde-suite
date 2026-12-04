'use client';

// Primitivas de UI del digitalizador (diseño Stitch oscuro).

import type { ReactNode } from 'react';

interface PrimaryBtnProps {
  variant?: 'solid' | 'outline' | 'ok';
  onClick?: () => void;
  icon?: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  children: ReactNode;
}

export function PrimaryBtn({ variant = 'solid', onClick, icon, ariaLabel, disabled, children }: PrimaryBtnProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-s4 font-bold transition active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100';
  const estilo =
    variant === 'outline'
      ? 'border border-linea bg-ink-2 text-white hover:bg-ink-3'
      : variant === 'ok'
        ? 'bg-marca text-black hover:brightness-110'
        : 'bg-marca text-black hover:brightness-110';
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} disabled={disabled} className={`${base} ${estilo}`}>
      {icon}
      {children}
    </button>
  );
}

interface ToolbarBtnProps {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  'aria-label'?: string;
}

export function ToolbarBtn({ icon, label, onClick, ...rest }: ToolbarBtnProps) {
  const etiqueta = rest['aria-label'] ?? label;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      title={label}
      disabled={!onClick}
      className="inline-flex flex-col items-center gap-1 rounded-lg px-3 py-2 text-s2 font-semibold text-white/80 transition hover:bg-white/10 disabled:opacity-30"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export type TonoUI = 'ok' | 'warn' | 'crit';

/** Paleta del círculo por tono — la MISMA expresión `bg-X/15 text-X
 *  border-X/40` que estaba escrita a mano en tres sitios. */
const CIRCULO_TONO: Record<TonoUI, string> = {
  ok: 'bg-marca/15 text-marca border-marca/40',
  warn: 'bg-alerta/15 text-alerta border-alerta/40',
  crit: 'bg-rechazo/15 text-rechazo border-rechazo/40',
};

/** Tamaño → caja + rampa tipográfica. El de 20 px (`w-5`, «Progreso de
 *  digitalización») va en SANS y los dos de la ficha (28 y 36 px) en MONO,
 *  que es como estaban ya pintados. */
const CIRCULO_TAMANO = {
  5: 'w-5 h-5 text-s2',
  7: 'w-7 h-7 text-s5 font-mono',
  9: 'w-9 h-9 text-s5 font-mono',
} as const;

/** CÍRCULO DE TONO (limpieza 2026-12-03). Recicla las tres copias que
 *  repetían la paleta con glifo y tamaño propios: `ReviewView` (aviso ámbar
 *  de progreso, `!` en 5), `VerificacionDocumental` (chip del checklist,
 *  ✓/!/✗ en 7) y el aviso «Documento no reconocido» (`⚠` en 9). Mismo
 *  render: las clases resultantes son el mismo conjunto. */
export function CirculoTono({
  tono,
  tamano = 7,
  glifo,
}: {
  tono: TonoUI;
  tamano?: keyof typeof CIRCULO_TAMANO;
  glifo: ReactNode;
}) {
  return (
    <span
      aria-hidden
      className={`shrink-0 rounded-full border flex items-center justify-center font-black ${CIRCULO_TAMANO[tamano]} ${CIRCULO_TONO[tono]}`}
    >
      {glifo}
    </span>
  );
}
