"use client";

/**
 * TopBar — solo en REVISIÓN. MOCK del mantenedor (2026-11-16): [retro ← w-10
 * h-10] · [píldora de estado: dot ping del color + NOMBRE del documento
 * font-sans uppercase; contenedor con borde del color (rechazada
 * border-rechazo/40 · advertencia bg-alerta/60 + glow · óptima
 * border-marca/30 + glow verde)] · [botón circular derecho: nube de
 * transmisión verde (online+transmitida) · roja offline/rechazada · ámbar
 * pendiente de envío — mapeo §6.4/AC11].
 * Dueño 2026-12-03: el SCORE se fue de acá (vive sobre la foto, en la píldora
 * de la tarjeta de ReviewView) y la píldora pasó a nombrar el documento; el
 * nombre reemplazó además al banner de ubicación, para devolverle altura a la
 * hoja. La lógica de datos (palabra real por estado, score real, alternar
 * conexión) queda INTACTA de D1 — solo re-vestida.
 */
import { useE14Store } from "@/lib/documento/store";
import type { Acta, ActaStatus } from "@/lib/documento/fachada";
import { textoDelBanner } from "@/lib/documento/ui/banner";
import { StitchArrowLeftIcon, StitchCloudCheckIcon } from "./icons";
// KIT e14-observabilidad-v1 (agente 2 · C2): badge DEV — chip no intrusivo
// que recuerda que el modo de diagnóstico está activo. Re-render barato:
// evento DOM intra-pestaña + storage cross-pestaña (CERO timers — dev/puente).
import { useModoDev } from "./dev/puente";
// TEMPORAL-DEV-CONVERSION: chip espejo del badge DEV — abre el visor de la
// conversión datalab en una pestaña nueva (reemplaza al bloque de exportación
// retirado de ReviewView). Visible en modo dev y, SIN modo dev, en capturas
// RECHAZADAS (debido 2026-11-27: ver qué se leyó cuando el documento se cayó).
// Retirable borrando esta línea y el JSX del bloque.
import { BotonConversionDev } from "./dev/BotonConversionDev";

/** D1: estilo por estado — palabra + colores del mock vinculante.
 *  C-26 — dead code fuera: el case «DUPLICADA» se retiró (SOLO lo estampaba
 *  el runner MASIVA retirado — en el flujo del móvil el status es
 *  inalcanzable); sin caso la función devuelve undefined y PillEstado no
 *  pinta píldora. */
function estiloTopBar(status: ActaStatus, score: number) {
  switch (status) {
    case "ENVIADA":
    case "OPTIMA":
      // Misma regla del consumidor canónico (ReviewView ENVIADA): ≥8 ÓPTIMA,
      // <8 ENVIADA CON ADVERTENCIA (envío observado).
      return {
        palabra: score >= 8 ? "ÓPTIMA" : "ENVIADA CON ADVERTENCIA",
        pill: "bg-ink-2 border border-marca/30 shadow-[0_0_12px_color-mix(in_srgb,_var(--color-ok)_15%,_transparent)]",
        dot: "bg-marca",
        ping: true,
        score: "text-marca",
      };
    case "ADVERTENCIA":
      // Mock 4: píldora ámbar con glow (bg amber-950/60).
      return {
        palabra: "ADVERTENCIA",
        pill:
          "bg-alerta/60 border border-alerta shadow-[0_0_12px_color-mix(in srgb, var(--color-alerta) 25%, transparent)]",
        dot: "bg-alerta",
        ping: false,
        score: "text-alerta",
      };
    case "RECHAZADA":
      return {
        palabra: "RECHAZADA",
        pill: "bg-ink-2 border border-rechazo/40 shadow-sm",
        dot: "bg-rechazo",
        ping: true,
        score: "text-rechazo",
      };
    case "EN_REVISION_HUMANA":
      return {
        palabra: "REVISIÓN HUMANA",
        pill:
          "bg-alerta/60 border border-alerta shadow-[0_0_12px_color-mix(in srgb, var(--color-alerta) 25%, transparent)]",
        dot: "bg-alerta",
        ping: false,
        score: "text-alerta",
      };
    default:
      // C-26 — «DUPLICADA» inalcanzable en el móvil: sin píldora (no se
      // fabrica un estilo para un estado que no se produce).
      return undefined;
  }
}

/** Nube de transmisión (§6.4/AC11 — mapeo implementado):
 *  · VERDE  = online y (ENVIADA u ÓPTIMA a punto de auto-enviarse)
 *  · ROJA   = offline (cola pendiente) o RECHAZADA (no se transmite)
 *  · ÁMBAR  = ADVERTENCIA / EN_REVISION_HUMANA online (pendiente de envío) */
function nubeTransmision(status: ActaStatus, online: boolean) {
  if (!online || status === "RECHAZADA") {
    return "bg-rechazo/20 border border-rechazo/40 text-rechazo";
  }
  if (status === "ENVIADA" || status === "OPTIMA") {
    return "bg-marca-oscura border border-marca/40 text-marca";
  }
  return "bg-alerta/60 border border-alerta text-alerta shadow-[0_0_12px_color-mix(in srgb, var(--color-alerta) 25%, transparent)]";
}

function PillEstado({ acta }: { acta: Acta }) {
  // C-26 — estiloTopBar devuelve undefined para estados no producidos por el
  // móvil (DUPLICADA): sin píldora, sin fabricar estilos muertos.
  const est = estiloTopBar(acta.status, acta.score);
  if (!est) return null;
  const nombre = textoDelBanner(acta);
  return (
    <div
      className={`flex items-center gap-2 min-w-0 max-w-full px-3.5 py-1.5 rounded-full text-s4 transition-all ${est.pill}`}
      role="status"
    >
      {est.ping ? (
        <span className="relative flex h-2 w-2">
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${est.dot} opacity-75`} />
          <span className={`relative inline-flex rounded-full h-2 w-2 ${est.dot}`} />
        </span>
      ) : (
        <span className={`w-2 h-2 rounded-full shrink-0 ${est.dot}`} aria-hidden />
      )}
      {/* Dueño 2026-12-03: la píldora de arriba muestra el NOMBRE del documento,
          no el score (el score vive sobre la foto, en la píldora de la tarjeta).
          El dot y el tono de `est.pill` siguen comunicando el veredicto. El nombre
          es chrome de la app, no un dato leído del papel → sans (regla tipográfica
          del dueño). `truncate` recorta en pantalla, así que `title`/`aria-label`
          llevan el nombre completo para el operador. */}
      <span
        title={nombre}
        aria-label={nombre}
        className="font-sans font-bold text-s4 uppercase tracking-wider text-white truncate min-w-0"
      >
        {nombre}
      </span>
    </div>
  );
}

export function TopBar() {
  const online = useE14Store((s) => s.online);
  const alternarConexion = useE14Store((s) => s.alternarConexion);
  const navegar = useE14Store((s) => s.navegar);
  const acta = useE14Store((s) => s.actaActual);
  // KIT e14-observabilidad-v1 (agente 2 · C2): modo dev reactivo.
  const modoDev = useModoDev();

  const nube = acta ? nubeTransmision(acta.status, online) : null;

  return (
    <header className="relative z-30 pt-safe shrink-0 bg-ink-1/95 backdrop-blur border-b border-linea/60">
      <div className="max-w-md lg:max-w-2xl mx-auto px-4 pt-4 pb-2.5 flex items-center justify-between gap-2">
        <button
          aria-label="Volver al menú de escaneo"
          type="button"
          onClick={() => navegar("escanear")}
          className="w-10 h-10 rounded-full flex items-center justify-center text-marca hover:bg-ink-3 tap-action transition-colors"
        >
          <StitchArrowLeftIcon />
        </button>
        {/* KIT e14-observabilidad-v1 (agente 2 · C2): badge DEV en la esquina
            del contenido central — jamás intrusivo, solo recuerda el modo. */}
        <div className="relative min-w-0">
          {acta ? (
            <PillEstado acta={acta} />
          ) : (
            <h1 className="font-bold text-s3 uppercase tracking-wider text-marca text-center">
              REVISIÓN DE DOCUMENTO
            </h1>
          )}
          {modoDev && (
            <span
              title="Modo desarrollador activo"
              className="absolute -top-2 -right-2 pointer-events-none font-mono text-s1 font-black tracking-widest px-1.5 py-px rounded-md border border-marca/60 bg-ink-1 text-marca shadow-sm"
            >
              DEV
            </span>
          )}
          {/* TEMPORAL-DEV-CONVERSION — chip espejo (-bottom-2) del badge DEV.
              Dueño 2026-11-29: visible SIEMPRE que haya acta, en cualquier
              estado y sin modo dev — es cómo se ve qué leyó el motor en crudo
              (HTML renderizado + .md/.json en texto plano). */}
          {acta && <BotonConversionDev />}
        </div>
        {nube ? (
          <button
            type="button"
            onClick={alternarConexion}
            aria-pressed={online}
            aria-label={
              online
                ? "En línea — tocar para simular sin conexión"
                : "Sin conexión — tocar para reconectar"
            }
            title={
              online
                ? "En línea — los envíos salen al servidor"
                : "Sin conexión — los envíos se acumulan en cola local"
            }
            className={`flex w-10 h-10 items-center justify-center rounded-full border tap-action transition-colors hover:bg-ink-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60 ${nube}`}
          >
            <StitchCloudCheckIcon className="w-4.5 h-4.5" />
          </button>
        ) : (
          <div className="w-10 h-10" aria-hidden />
        )}
      </div>
    </header>
  );
}
