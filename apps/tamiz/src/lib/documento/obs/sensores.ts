// Sensores de observabilidad: seis módulos de 13-33 líneas que hacían lo mismo —
// un inicializador idempotente con su bandera `iniciado` — cada uno en su
// archivo. Unificados el 2026-11-30; `captura.tsx` sigue aparte porque es un
// componente de React, no un sensor.

import { breadcrumb } from '@molde-suite/scanner-core/obs-base/breadcrumbs';

// ---- dispositivo: red (Network Information API) y salud ----------------------

export interface RedInfo {
  tipo: string;
  downlinkMbps: number | null;
}

/** Snapshot de la red actual (null sin API). */
export function redActual(): RedInfo | null {
  if (typeof navigator === 'undefined') return null;
  const conn = (navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number };
  }).connection;
  if (!conn) return null;
  return { tipo: conn.effectiveType ?? 'desconocida', downlinkMbps: conn.downlink ?? null };
}

let muestreo = false;

/** Idempotente: muestrea la salud del dispositivo (memoria/nivel de batería). */
export function iniciarMuestreoSalud(): void {
  if (muestreo || typeof window === 'undefined') return;
  muestreo = true;
  // La primera muestra se toma al arrancar; luego por evento visibilitychange.
  document.addEventListener('visibilitychange', () => {
    const memoria = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    if (memoria) {
      console.debug('[obs] salud', { heapMb: Math.round(memoria.usedJSHeapSize / 1e6) });
    }
  });
}

// ---- hang: tareas largas y bloqueos del hilo ---------------------------------

let hangIniciado = false;

/** Idempotente: suscribe PerformanceObserver de longtask. */
export function iniciarDetectorHang(): void {
  if (hangIniciado || typeof window === 'undefined') return;
  hangIniciado = true;
  try {
    const po = new PerformanceObserver((lista) => {
      for (const entrada of lista.getEntries()) {
        if (entrada.duration > 200) {
          console.debug('[obs] longtask', { ms: Math.round(entrada.duration) });
        }
      }
    });
    po.observe({ entryTypes: ['longtask'] });
  } catch {
    /* navegador sin soporte de longtask: sin detector, no rompe nada */
  }
}

// ---- heartbeat: señal de que el hilo principal sigue vivo --------------------

let latidoIniciado = false;

/** Idempotente: publica el latido en el dataset del documento (lo lee un
 *  watchdog externo). INOFENSIVO si nadie lo lee. */
export function iniciarSensorHangEnCurso(): void {
  if (latidoIniciado || typeof document === 'undefined') return;
  latidoIniciado = true;
  document.documentElement.dataset.hangHeartbeat = String(Date.now());
  window.setInterval(() => {
    document.documentElement.dataset.hangHeartbeat = String(Date.now());
  }, 2000);
}

// ---- lcp-cls: medición pre-hidratación --------------------------------------

/** Fuente JS inyectada en <head> ANTES de hidratar (mide LCP/CLS real). */
export const SCRIPT_LCP_CLS = `(function(){try{
var lcp=0,cls=0,po;
if(window.PerformanceObserver){
po=new PerformanceObserver(function(list){
for(var i=0;i<list.getEntries().length;i++){
var e=list.getEntries()[i];
if(e.entryType==='largest-contentful-paint')lcp=e.startTime;
if(e.entryType==='layout-shift'&&!e.hadRecentInput)cls+=e.value;
}});
po.observe({type:'largest-contentful-paint',buffered:true});
po.observe({type:'layout-shift',buffered:true});
}
window.__tamizLcpCls={lcp:function(){return lcp},cls:function(){return cls}};
window.dispatchEvent(new CustomEvent('tamiz-lcp-cls'));
}catch(e){/* la medición jamás rompe la app */}})();`;

let lcpInstalado = false;

/** Idempotente: lee la medición del script inline y la reporta. */
export function instalarObserverLcpCls(): void {
  if (lcpInstalado || typeof window === 'undefined') return;
  lcpInstalado = true;
  const reportar = () => {
    const m = (window as Window & { __tamizLcpCls?: { lcp(): number; cls(): number } }).__tamizLcpCls;
    if (m) console.debug('[obs] lcp/cls', { lcp: Math.round(m.lcp()), cls: Math.round(m.cls() * 1000) / 1000 });
  };
  if ((window as Window & { __tamizLcpCls?: unknown }).__tamizLcpCls) reportar();
  else window.addEventListener('tamiz-lcp-cls', reportar, { once: true });
}

// ---- transporte y uso --------------------------------------------------------

let transporteIniciado = false;

/** Idempotente: enruta los breadcrumbs al transporte disponible (hoy consola,
 *  prefijo [obs]; el hub HTTP real se enchufa cuando exista endpoint). */
export function iniciarTransporte(): void {
  if (transporteIniciado || typeof window === 'undefined') return;
  transporteIniciado = true;
  breadcrumb('obs.transporte', { modo: 'consola' });
}

let usoIniciado = false;

/** Idempotente: registra los eventos de uso (clicks en botones con data-uso). */
export function iniciarUso(): void {
  if (usoIniciado || typeof window === 'undefined') return;
  usoIniciado = true;
  document.addEventListener('click', (e) => {
    const objetivo = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-uso]');
    if (objetivo?.dataset.uso) breadcrumb('uso.click', { accion: objetivo.dataset.uso });
  });
  window.addEventListener('hashchange', () => breadcrumb('uso.hash', { hash: window.location.hash }));
}
