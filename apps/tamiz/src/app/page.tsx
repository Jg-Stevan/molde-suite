"use client";

/**
 * Shell único (D3): TopBar (solo REVISIÓN) + vista activa por estado (zustand)
 * + BottomNav. Transiciones 150 ms.
 * STITCH REDESIGN (SPEC-redesign-stitch §4/D2): el sistema de
 * notificaciones flotantes queda ELIMINADO — FloatingBanner ya NO se monta
 * (archivo borrado) y `notificar` desaparece del store. El feedback vive
 * SIEMPRE en la UI persistente de estado (píldora/nube/bloque ENVIADO/
 * franja del visor/feedback en botón).
 *
 * SHELL RESPONSIVO (Task 2-a — remodelado Z.ai):
 *  · lg+ (≥1024px): SideNav fija a la izquierda (240px) + columna de
 *    contenido; BottomNav se oculta y las CTAs de REVISIÓN (ReviewCtas)
 *    viven al fondo de la columna en desktop.
 *  · <lg: comportamiento móvil original (BottomNav + CTAs encima).
 *  · Atajos de teclado (desktop): 1/2/3 cambian de vista (escanear/actas/
 *    resumen) · «?»/«h» abre la guía. Se desactivan mientras haya un dialog
 *    abierto (editores, visor de foto, ayuda) o el foco esté en un input.
 */
import { useEffect } from "react";
// Ola 5 §5.1 (R3+F12) — code-splitting de vistas: las 4 vistas PESADAS (las
// que arrastran OCR/pipeline/PDF) salen del bundle inicial con next/dynamic.
// S-5 verificado: este archivo ES "use client" (línea 1), así que
// `dynamic(..., { ssr: false })` es válido aquí (en un Server Component sería
// error). ScanView queda EAGER a propósito: es la vista inicial del flujo
// (cargarla con un import diferido retrasaría el primer paint útil).
// Los props/firmas de cada vista NO cambian: dynamic los transmite tal cual.
import dynamic from "next/dynamic";
import { useDocumentoStore } from "@/lib/documento/store";
import { TopBar } from "@/components/documento/TopBar";
import { ColaEntregas } from "@/components/documento/ColaEntregas";
import { COLA_DEMO } from "@/lib/documento/destino/cola";
import { BottomNav } from "@/components/documento/BottomNav";
import { SideNav } from "@/components/documento/SideNav";
import { ScanView } from "@/components/documento/screens/ScanView"; // vista inicial — EAGER
const AnalyzingView = dynamic(
  () => import("@/components/documento/screens/AnalyzingView").then((m) => m.AnalyzingView),
  { ssr: false }
);
// ReviewCtas viaja en el MISMO módulo que ReviewView: ambos dynamic apuntan al
// mismo chunk (el módulo se evalúa una sola vez y el bundler lo deduplica).
const ReviewView = dynamic(
  () => import("@/components/documento/screens/ReviewView").then((m) => m.ReviewView),
  { ssr: false }
);
const ReviewCtas = dynamic(
  () => import("@/components/documento/screens/ReviewView").then((m) => m.ReviewCtas),
  { ssr: false }
);
const HistorialView = dynamic(
  () => import("@/components/documento/screens/HistorialView").then((m) => m.HistorialView),
  { ssr: false }
);
const ResumenView = dynamic(
  () => import("@/components/documento/screens/ResumenView").then((m) => m.ResumenView),
  { ssr: false }
);
// F-PWA (kit H6): registro del Service Worker + banner E-04 «Nueva versión
// lista» — montaje único, no renderiza nada. La instalación la ofrece el
// banner OFICIAL de Chrome (sin píldora propia).
import { PwaRegister } from "@/components/documento/PwaRegister";
// Task 4: guía de uso (onboarding 1.ª visita + «?»/«h» + SideNav).
import { AyudaOverlay, abrirAyuda } from "@/components/documento/AyudaOverlay";
// KIT observabilidad-v1 (A1-C7): bootstrap del rastreo — captura de
// errores + ErrorBoundary + breadcrumbs + uso + salud (modo dev) +
// transporte (stub → agente 3) + refresco de flags. TODO idempotente y
// silencioso (§2.4): la app se comporta IDÉNTICA con esto en marcha.
import { ErrorBoundaryObs, instalarCaptura } from "@/lib/documento/obs/captura";
import { iniciarBreadcrumbs } from "@molde-suite/scanner-core/obs-base/breadcrumbs";
import {
  iniciarDetectorHang, // ANEXO Agente C (Pieza 2) — sensor de congelones
  iniciarMuestreoSalud,
  iniciarSensorHangEnCurso, // KIT tamiz-obs-hang-atribucion-v1 (§C.7) — heartbeat + WAL (idempotente, silencioso, kill-switch hangEnCurso)
  iniciarTransporte,
  iniciarUso,
  // KIT remediacion-movil-v1 (D3 — #13 · P2): LCP/CLS observables —
  // consume la publicación del script de <head> (o instala observers propios
  // con buffered:true si el script no corrió) y publica el evento obs perf
  // "obs:lcp-cls" al buffer + window.__tamizLcpCls. Idempotente y silencioso.
  instalarObserverLcpCls,
} from "@/lib/documento/obs/sensores";
// KIT puente-supervision-v1 (§7): auto-push de actas ENVIADAS hacia el
// panel de supervisión (hub Workers) — idempotente, silencioso, con cola
// propia; jamás rompe el bootstrap (misma regla §2.4 del rastreo).
import { iniciarPuenteSupervision } from "@/lib/documento/puente/enganche";
import { refrescarFlags } from "@/lib/documento/flags";
// KIT rastreo-tiempos-v1: bootstrap del rastreo de tiempos (idempotente,
// silencioso) — retoma la sesión activa si quedó de una recarga. La sesión
// se activa/detiene desde el modo desarrollador (PanelDev §9).
import { iniciarRastreo } from "@/lib/documento/rastreo/motor";
import { sembrarCatalogo } from "@/lib/documento/molde/catalogo";

export default function Page() {
  const vista = useDocumentoStore((s) => s.vista);
  const navegar = useDocumentoStore((s) => s.navegar);
  // Destello de captura en el SHELL: sobrevive al cambio a ANALIZANDO (antes
  // vivía en ScanView y la navegación lo cortaba, así que se retrasaba 260 ms).
  const destelloKey = useDocumentoStore((s) => s.destelloKey);

  // KIT L6: arranque de la jornada persistida — UNA vez por carga (la
  // acción es idempotente: guarda de doble montaje incluida). Sin registro
  // persistido la app arranca fresca exactamente como hoy.
  const arrancarJornada = useDocumentoStore((s) => s.arrancarJornada);
  useEffect(() => {
    void arrancarJornada();
  }, [arrancarJornada]);

  // Catálogo demo (v11, 2026-12-13): los moldes empaquetados se siembran TAMBIÉN
  // al abrir la app, no solo al evaluar: en Pages el operador ve «Recibo de pago»
  // y «Comprobante de entrega del producto» en el Panel MOLDES sin haber escaneado
  // nunca. Best-effort: si la red falla, la llamada de `evaluacion.ts` reintenta
  // en el siguiente escaneo y el molde del operador nunca se pisa.
  useEffect(() => {
    void sembrarCatalogo();
  }, []);

  // KIT observabilidad-v1 (A1-C7): bootstrap del rastreo — UNA vez por
  // carga, TODAS las piezas idempotentes. El muestreo de salud NO crea
  // timer si el modo dev está OFF (cero costo); el transporte es no-op sin
  // endpoint (D1). Nada de esto renderiza ni toca la UI.
  useEffect(() => {
    try {
      instalarCaptura();
      iniciarBreadcrumbs();
      iniciarUso();
      iniciarMuestreoSalud();
      iniciarDetectorHang(); // ANEXO Agente C — longtask + drift (idempotente, silencioso)
      iniciarSensorHangEnCurso(); // KIT tamiz-obs-hang-atribucion-v1 (§C.7) — drena el WAL + heartbeat del hang-en-curso (idempotente, silencioso, kill-switch hangEnCurso)
      iniciarTransporte();
      instalarObserverLcpCls(); // KIT remediacion-movil-v1 (D3 — #13): LCP/CLS — publicar la medición al buffer (idempotente, silencioso)
      iniciarPuenteSupervision(); // KIT puente-supervision-v1 (§7) — auto-push al panel de supervisión (idempotente, silencioso)
      void refrescarFlags();
      iniciarRastreo(); // KIT rastreo-tiempos-v1 — idempotente y silencioso
    } catch {
      /* el rastreo jamás rompe la app (§2.4) */
    }
  }, []);

  // KIT esquinas-suaves-v1 (T-R): tick del SIM VIVO en el SHELL — corre en
  // TODAS las vistas (el mantenedor mira RESUMEN y el puesto se llena a la vista).
  // Antes vivía en ACTAS (se pausaba al navegar). Misma cadencia 5 s, mismo
  // guard: OFF o guion completo → sin ticks (AC-SIM1). D6 intocable: solo lee.
  const modoSimulacion = useDocumentoStore((s) => s.modoSimulacion);
  const simCompleta = useDocumentoStore((s) => s.simCompleta);
  const avanzarSimulacion = useDocumentoStore((s) => s.avanzarSimulacion);
  useEffect(() => {
    if (!modoSimulacion || simCompleta) return;
    const t = window.setInterval(avanzarSimulacion, 5000);
    return () => window.clearInterval(t);
  }, [modoSimulacion, simCompleta, avanzarSimulacion]);

  // Task 4: atajos de teclado (desktop-friendly). Guard: nada de atajos
  // mientras un dialog esté abierto (editores/visor/ayuda) o el foco esté
  // escribiendo en un input/textarea.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      )
        return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "1") navegar("escanear");
      else if (e.key === "2") navegar("historial");
      else if (e.key === "3") navegar("resumen");
      else if (e.key === "?" || e.key === "h" || e.key === "H") abrirAyuda();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navegar]);

  return (
    <ErrorBoundaryObs>
      {/* KIT observabilidad-v1 (A1-C7): ErrorBoundaryObs envuelve el
          shell COMPLETO — un error de render → evento en el buffer + UI de
          fallo sobria con Recargar (nada de pantalla blanca muda). */}
      {/* D38 (F5): shell candado a h-dvh (NO min-h) — la cadena de alturas
          de REVISIÓN queda DEFINITA (main flex-1 → tarjeta flex-1 → img
          h-full) y la barra de controles vive SIEMPRE pegada a los CTAs/
          BottomNav, sin importar la orientación del documento. Cada vista
          gestiona su propio scroll (Actas/Resumen ya son overflow-y-auto;
          ScanView cabe por diseño). Task 2-a: en lg+ el shell se vuelve
          horizontal — SideNav + columna. */}
      <div className="h-dvh bg-ink-1 text-tinta-1 flex font-sans overflow-hidden">
        {/* Navegación de escritorio (lg+) — en móvil la da BottomNav */}
        <SideNav />

        <div className="flex-1 min-w-0 flex flex-col relative">
          {vista === "revision" && <TopBar />}
          {COLA_DEMO && <ColaEntregas />}

          <main className="flex-1 min-h-0 flex flex-col relative overflow-hidden">
            <div
              key={vista}
              className="flex-1 min-h-0 flex flex-col animate-view-enter"
            >
              {vista === "escanear" && <ScanView />}
              {vista === "analizando" && <AnalyzingView />}
              {vista === "revision" && <ReviewView />}
              {vista === "historial" && <HistorialView />}
              {vista === "resumen" && <ResumenView />}
            </div>
          </main>

          {/* Navegación móvil (<lg). Las CTAs de REVISIÓN viajan dentro del
            BottomNav (encima de la barra), como siempre.
            MOCK 2026-11-16 (escaneo libre y limpio): la vista ESCANEAR es una
            pantalla inmersiva — SIN barra inferior (HISTORIAL/círculo/
            PLANTILLAS ocultas); la salida es el botón VOLVER del visor.
            REVISIÓN/HISTORIAL/PLANTILLAS conservan la barra. */}
          {vista !== "analizando" && vista !== "escanear" && (
            <div className="lg:hidden shrink-0">
              <BottomNav
                mode={vista === "historial" || vista === "resumen" ? "app" : "dark"}
              >
                {vista === "revision" && <ReviewCtas />}
              </BottomNav>
            </div>
          )}

          {/* CTAs de REVISIÓN en escritorio: al fondo de la columna (no hay
            barra inferior en lg+). Misma pieza (ReviewCtas), sin duplicar
            estado — es presentacional pura. */}
          {vista === "revision" && (
            <div className="hidden lg:flex shrink-0 justify-center px-6 pb-4">
              <div className="w-full max-w-2xl xl:max-w-3xl">
                <ReviewCtas />
              </div>
            </div>
          )}
        </div>

        {/* Destello blanco de captura (320 ms, spec §7) — en el shell para que
            el paso a ANALIZANDO no lo corte. */}
        {destelloKey > 0 && (
          <div
            key={destelloKey}
            className="animate-capture-flash pointer-events-none fixed inset-0 z-[999] bg-white"
            aria-hidden
          />
        )}
        {/* F-PWA (H6): SW offline + instalación — SIEMPRE montado (todas las
          vistas) porque el registro vive en el shell, no en una pantalla. */}
        <PwaRegister />
        {/* Task 4: guía de uso — montada única, se abre en 1.ª visita. */}
        <AyudaOverlay />
      </div>
    </ErrorBoundaryObs>
  );
}
