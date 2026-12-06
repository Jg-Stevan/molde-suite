/**
 * R-27 (H-17, auditoría 2026-11-16) — SLICE NAVEGACIÓN/CONEXIÓN: la vista
 * activa, el destello de captura del shell y el estado de red (con su
 * alternancia y el re-estampado del hash al volver online). Extraído de la
 * ex tienda-dios `src/lib/documento/store.ts` — mismo estado, mismas acciones,
 * cero cambio de comportamiento.
 */
import type { DocumentoGet, DocumentoSet, DocumentoStore } from "./tipos";

/** Slice navegación: estado inicial + acciones de vista/conexión. */
export function crearNavegacion(
  set: DocumentoSet,
  get: DocumentoGet,
): Pick<
  DocumentoStore,
  | "vista"
  | "vistaPrevia"
  | "destelloKey"
  | "online"
  | "navegar"
  | "destellar"
  | "alternarConexion"
> {
  return {
    vista: "escanear",
    vistaPrevia: null,
    destelloKey: 0,
    online: true,

    // MOCK 2026-11-16 (escaneo libre): la vista anterior se estampa SIEMPRE
    // que cambia el destino (guard: re-navegar a la MISMA vista no borra el
    // historial — p. ej. «Escanear documento» en el visor ya activo).
    navegar: (vista) =>
      set((s) => ({
        vista,
        vistaPrevia: s.vista === vista ? s.vistaPrevia : s.vista,
      })),

    destellar: () => set((s) => ({ destelloKey: s.destelloKey + 1 })),

    alternarConexion: () => {
      // Toggle de sesión (mock): la app es offline-first y NO transmite —
      // sin cola falsa (registrarEnvio guarda local; el hash es SHA-256
      // real desde el envío). `online` solo alimenta la píldora de red
      // del shell; el desenlace nunca dependió de ella (C-08 intacto).
      const online = get().online;
      set({ online: !online });
    },
  };
}
