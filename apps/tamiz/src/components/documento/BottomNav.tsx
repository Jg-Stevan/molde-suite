"use client";

/**
 * BottomNav — barra inferior de tres piezas sobre `bg-ink-0` con filete
 * superior degradado (no línea dura) y `backdrop-blur`:
 *  · Izquierda: HISTORIAL (reloj) → vista `actas` (el control de documentos
 *    ES el historial de lo escaneado).
 *  · Centro: pastilla de 58px con degradado radial `marca` → `marca-oscura`
 *    (más oscuro cuando el escáner no es la vista activa), filete interior
 *    blanco y glifo de escaneo en `ok-tinta` (4 escuadras de visor + punto de
 *    foco) → vista `escanear`. La REVISIÓN sigue contando como ESCANEAR activo
 *    (el flujo de revisión ES el flujo del escáner) — solo presentación,
 *    `navegar` intacto. NOTA (eliminación del módulo masiva): el ítem MASIVA y
 *    la regla de origen (`masivaOrigen`) se retiraron con el módulo.
 *  · Derecha: PLANTILLAS (cuadrícula sólida 2×2) → vista `resumen`.
 * Etiquetas UPPERCASE en sans 10px con tracking ancho: el nombre de la vista es
 * chrome de la app, no dato del papel. Activo = `marca` con puntito de 3px;
 * inactivo = `tinta-2`. El marcador ocupa altura siempre para que el layout no
 * baile. SIN indicador home — `pb-safe` conserva la zona segura iOS. El badge
 * de conteo de la sesión sobrevive sobre HISTORIAL (data-driven, solo si
 * documentosSesion > 0). El slot `children` (CTAs de ReviewCtas en REVISIÓN) se
 * conserva sobre la barra, igual que antes.
 */
import type { ReactNode } from "react";
import { useDocumentoStore } from "@/lib/documento/store";
import { StitchScanGlyphIcon } from "./icons";
import { LATERALES, type ItemNav } from "./items-nav";

export function BottomNav({
  mode = "dark",
  children,
}: {
  mode?: "dark" | "app";
  children?: ReactNode;
}) {
  const vista = useDocumentoStore((s) => s.vista);
  const navegar = useDocumentoStore((s) => s.navegar);
  const documentosSesion = useDocumentoStore((s) => s.documentosSesion);

  const itemLateral = ({ vista: v, label, Icon }: ItemNav) => {
    const activo = vista === v;
    return (
      <button
        type="button"
        onClick={() => navegar(v)}
        aria-current={activo ? "page" : undefined}
        className={`group flex min-h-[52px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-1.5 select-none transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca/60 ${
          activo ? "text-marca" : "text-tinta-2 hover:text-tinta-1"
        }`}
      >
        <span className="relative">
          <Icon className="h-5 w-5" />
          {v === "historial" && documentosSesion > 0 && (
            <span className="absolute -right-2.5 -top-1.5 rounded-full bg-marca px-1.5 py-px font-mono text-s1 font-bold text-ok-tinta tabular-nums">
              {documentosSesion}
            </span>
          )}
        </span>
        <span
          className={`text-s2 leading-none tracking-[0.16em] transition-colors ${
            activo ? "text-marca" : "text-tinta-2 group-hover:text-tinta-1"
          }`}
        >
          {label.toUpperCase()}
        </span>
        {/* Marcador de activo: ocupa altura siempre, para que el resto no baile. */}
        <span
          aria-hidden
          className={`h-[3px] w-[3px] rounded-full transition-opacity duration-150 ${
            activo ? "bg-marca opacity-100" : "opacity-0"
          }`}
        />
      </button>
    );
  };

  const escaneoActivo = vista === "escanear" || vista === "revision";

  return (
    <footer className="relative z-30 shrink-0 pb-safe">
      {/* Slot de CTAs (REVISIÓN): sobre la barra, como siempre. Mismo ancho
          de columna que la zona de revisión y la propia barra (`max-w-md`);
          con `max-w-lg` el botón desbordaba ~21 px por lado al banner y a la
          foto que tiene encima (medido 459 vs 416 en el A56). */}
      {children && <div className="max-w-md mx-auto px-4 pt-1 pb-2">{children}</div>}
      <nav
        className="relative bg-ink-0/92 backdrop-blur-xl"
        aria-label="Navegación principal"
        data-mode={mode}
      >
        {/* Filete superior: degradado en lugar de línea dura. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-linea to-transparent"
        />
        <div className="mx-auto grid max-w-md grid-cols-3 items-center px-3 py-2.5">
          {itemLateral(LATERALES[0])}

          {/* Botón central: pastilla verde con glifo de escaneo */}
          <button
            type="button"
            onClick={() => navegar("escanear")}
            aria-current={escaneoActivo ? "page" : undefined}
            aria-label="Escanear documento"
            title="Escanear documento"
            className={`justify-self-center relative flex h-[58px] w-[58px] items-center justify-center rounded-full text-ok-tinta bg-[radial-gradient(115%_115%_at_30%_16%,color-mix(in_srgb,var(--color-marca)_88%,white)_0%,var(--color-marca)_42%,var(--color-marca-oscura)_100%)] transition-[transform,box-shadow] duration-200 hover:scale-[1.04] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca focus-visible:ring-offset-2 focus-visible:ring-offset-ink-0 ${
              escaneoActivo
                ? "shadow-[0_8px_22px_-8px_color-mix(in_srgb,var(--color-marca)_70%,transparent),0_0_30px_color-mix(in_srgb,var(--color-marca)_26%,transparent)]"
                : "shadow-[0_6px_18px_-10px_color-mix(in_srgb,var(--color-marca)_60%,transparent)]"
            }`}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/15"
            />
            <StitchScanGlyphIcon className="relative h-[30px] w-[30px]" />
          </button>

          {itemLateral(LATERALES[1])}
        </div>
      </nav>
    </footer>
  );
}
