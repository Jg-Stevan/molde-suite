"use client";

/**
 * SideNav — Task 2-a (shell responsive): navegación lateral de escritorio
 * (lg+). En móvil/ tablet la navegación la sigue dando BottomNav (oculto
 * en lg desde page.tsx). Reglas de activo idénticas a BottomNav: la vista
 * `revision` cuenta como ESCANEAR activo. NOTA (eliminación del módulo
 * masiva): el ítem MASIVA y la regla de origen (`masivaOrigen`) se
 * retiraron junto con el módulo.
 * Estado vivo del store (solo lectura): online + cola, actas de sesión.
 * «CÓMO FUNCIONA» abre el AyudaOverlay (módulo propio, cero lógica de
 * negocio).
 */
import { useDocumentoStore } from "@/lib/documento/store";
import { ITEMS_NAV } from "./items-nav";
import { abrirAyuda } from "./AyudaOverlay";

/** Marca: documento con brackets de encuadre + línea de escaneo. */
function MarcaSuite() {
  return (
    <span
      className="relative w-10 h-10 rounded-xl bg-ink-2 border border-linea flex items-center justify-center shrink-0"
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none">
        <path
          d="M5 4.5V4a1 1 0 0 1 1-1h1.5M16.5 3H18a1 1 0 0 1 1 1v1.5M19 16.5V18a1 1 0 0 1-1 1h-1.5M7.5 19H6a1 1 0 0 1-1-1v-1.5"
          stroke="var(--color-marca)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M8.5 9.5h7M8.5 12.5h4.5M8.5 15h5.5"
          stroke="var(--color-tinta-3)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="M7 7.2C10.5 6.4 14 6.4 17 7.2" stroke="var(--color-alerta)" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function SideNav() {
  const vista = useDocumentoStore((s) => s.vista);
  const navegar = useDocumentoStore((s) => s.navegar);
  const documentosSesion = useDocumentoStore((s) => s.documentosSesion);
  const online = useDocumentoStore((s) => s.online);
  const colaOffline = useDocumentoStore((s) => s.colaOffline);

  return (
    <aside
      className="hidden lg:flex w-60 shrink-0 flex-col bg-ink-1 border-r border-linea/80"
      aria-label="Navegación de escritorio"
    >
      {/* Marca */}
      <div className="px-5 pt-6 pb-5 border-b border-linea/60 flex items-center gap-3">
        <MarcaSuite />
        <div className="min-w-0">
          <p className="text-s4 font-extrabold tracking-tight text-white leading-tight">
            DIGITALIZADOR
            <span className="text-marca"> DE DOCUMENTOS</span>
          </p>
          <p className="text-s2 text-tinta-2 uppercase tracking-[0.18em] mt-0.5">
            Precisión documental
          </p>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 min-h-0 overflow-y-auto thin-scroll px-3 pt-4 pb-3 flex flex-col gap-1.5">
        {ITEMS_NAV.map(({ vista: v, label, hint, Icon }) => {
          const activo =
            vista === v ||
            (vista === "revision" && v === "escanear");
          return (
            <button
              key={v}
              type="button"
              onClick={() => navegar(v)}
              aria-current={activo ? "page" : undefined}
              className={`group relative flex items-center gap-3.5 w-full text-left rounded-xl px-3.5 min-h-11 transition-all duration-150 border ${
                activo
                  ? "bg-marca/12 border-marca/30 text-marca shadow-[inset_0_0_20px_color-mix(in_srgb,_var(--color-marca)_6%,_transparent)]"
                  : "border-transparent text-tinta-2 hover:text-tinta-1 hover:bg-white/5"
              }`}
            >
              {/* Barra indicadora */}
              <span
                aria-hidden
                className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full transition-all ${
                  activo ? "h-6 bg-marca" : "h-0 bg-transparent"
                }`}
              />
              <Icon className={`w-5 h-5 shrink-0 transition-transform ${activo ? "scale-105" : ""}`} />
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-s3 font-bold uppercase tracking-wider leading-tight ${
                    activo ? "text-marca" : ""
                  }`}
                >
                  {label}
                </span>
                <span className="block text-s2 text-tinta-2 leading-tight mt-0.5 truncate">
                  {hint}
                </span>
              </span>
              {v === "historial" && documentosSesion > 0 && (
                <span className="shrink-0 px-1.5 py-0.5 bg-marca text-black font-mono font-bold text-s2 rounded-full shadow-sm tabular-nums">
                  {documentosSesion}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Estado de sesión + ayuda */}
      <div className="px-4 pb-5 pt-4 border-t border-linea/60 flex flex-col gap-3">
        <div className="flex flex-col gap-2 rounded-2xl bg-ink-2 border border-linea px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2 w-2 shrink-0">
                {online && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-marca opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    online ? "bg-marca" : "bg-rechazo"
                  }`}
                />
              </span>
              <span
                className={`text-s2 font-bold uppercase tracking-wider truncate ${
                  online ? "text-marca" : "text-rechazo"
                }`}
              >
                {online ? "En línea" : "Sin conexión"}
              </span>
            </span>
            <span className="font-mono text-s2 text-tinta-2 tabular-nums shrink-0">
              {online ? "" : `COLA ${colaOffline}`}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-linea/80 pt-2">
            <span className="text-s2 uppercase tracking-wider text-tinta-2">
              Documentos de sesión
            </span>
            <span className="font-mono text-s5 font-extrabold text-white tabular-nums">
              {String(documentosSesion).padStart(2, "0")}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={abrirAyuda}
          className="flex items-center justify-center gap-2 min-h-11 rounded-xl border border-linea bg-ink-2 text-tinta-1 text-s3 font-bold uppercase tracking-wider hover:text-white hover:border-marca/40 hover:bg-marca/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-marca/60"
        >
          <span aria-hidden className="text-marca font-extrabold">
            ?
          </span>
          Cómo funciona
        </button>

        <p className="text-center text-s1 text-tinta-2 uppercase tracking-[0.2em]">
          Precisión documental
        </p>
      </div>
    </aside>
  );
}
