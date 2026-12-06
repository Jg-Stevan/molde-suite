// Los destinos de la navegación, una sola vez. SideNav y BottomNav mantenían la
// MISMA lista duplicada (tres vistas, tres labels y tres iconos escritos dos
// veces). Lo distinto es el DOM: panel lateral con hint y el label tal cual,
// barra inferior sin hint y en mayúsculas — por eso el label canónico es el del
// lateral y BottomNav lo pinta con toUpperCase(), que reproduce exacto el texto
// que tenía hardcodeado ("Historial" → "HISTORIAL", "Plantillas" → "PLANTILLAS").

import type { Vista } from "@/lib/documento/store/tipos";
import { StitchCameraIcon, StitchClockIcon, StitchGridSolidIcon } from "./icons";

export type ItemNav = {
  vista: Vista;
  label: string;
  hint: string;
  Icon: typeof StitchCameraIcon;
};

const ESCANEAR: ItemNav = {
  vista: "escanear",
  label: "ESCANEAR",
  hint: "Cámara · sim · subir",
  Icon: StitchCameraIcon,
};

const ACTAS: ItemNav = {
  vista: "historial",
  label: "Historial",
  hint: "Documentos de la sesión",
  Icon: StitchClockIcon,
};

const PLANTILLAS: ItemNav = {
  vista: "resumen",
  label: "Plantillas",
  hint: "Jornada y análisis",
  Icon: StitchGridSolidIcon,
};

/** Panel lateral: los tres, con su hint. */
export const ITEMS_NAV: ItemNav[] = [ESCANEAR, ACTAS, PLANTILLAS];

/** Barra inferior: los dos que no son la cámara. */
export const LATERALES: readonly [ItemNav, ItemNav] = [ACTAS, PLANTILLAS];
