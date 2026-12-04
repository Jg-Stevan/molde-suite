// Enganche del puente: inicialización (hoy sin hub backend — ver envio.ts).

export function iniciarPuenteSupervision(): void {
  // Re-exporta la supervisión real (escucha 'online') del módulo de envío.
  // AUTO (ref/logica-3 C4): el `.catch()` no estaba. Un import dinámico que
  // rechaza NO lo captura el `try/catch` del llamador (page.tsx) — termina en
  // `unhandledrejection`, y `obs/captura.tsx` lo registra como error de app por
  // algo que es una degradación esperable (módulo no cargable sin red de
  // servicio). Sin supervisión el puente igual funciona: `sincronizarAhora()` se
  // llama al enviar.
  void import('./envio')
    .then((m) => m.iniciarPuenteSupervision())
    .catch(() => {
      /* puente sin escucha de 'online': se sincroniza al enviar */
    });
}
