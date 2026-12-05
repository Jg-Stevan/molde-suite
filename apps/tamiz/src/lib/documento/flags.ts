// Flags de runtime (overridables por el operador desde localStorage) —
// kill-switches del mantenedor y afinado del piso escénico.

export interface Flags {
  /** Piso del progreso escénico durante el análisis (ms). */
  pisoEscenicoMs: number;
  /** Cierra la animación de análisis apenas resuelve el pipeline. */
  cierreInstantaneo: boolean;
  /** FASE 0 (blueprint DLA): ejecutar el molde activo tras el gate. */
  evaluacionMolde: boolean;
  /** FASE A3 (blueprint DLA): corrección de inclinación residual (deskew ≤10°). */
  deskew: boolean;
  /** FASE B (blueprint DLA): señales ONNX en el navegador (casillas/layout). */
  dlaOnnx: boolean;
  /** KIT velocidad-5s: dims de JPEG desde el contenedor (sin decodificar) y
   *  re-escalado fuera del hilo para imports/capturas por encima del tope. */
  importRutaCorta: boolean;
  /** Rescate F-HEIC (sin heic2any en Tamiz: hoy solo clasifica el rechazo). */
  heicTopeMp: number;
  heicLimiteMs: number;
  /** P2-D (plan agente externo, tarea D) — usar el bucle de frames del CORE
   *  (CameraFrameLoop: rVFC + detección OpenCV en worker + disparo k-de-n +
   *  compuerta de quietud MotionStabilizer) en lugar del rAF propio de 250 ms
   *  de useSesionCamara. ON por defecto (digielect14: es el funcionamiento
   *  aprobado — marcas en vivo + disparo k-de-n). El rAF propio queda como
   *  red de seguridad automática; kill-switch del operador sin redeploy:
   *  localStorage `tamiz.flags.v1` = {"frameLoop":false}. */
  frameLoop: boolean;
  /** F4 — pre-warm de Tesseract (único motor) al montar la vista de escaneo
   *  (no solo al importar). Reduce el arranque frío de la 1.ª foto. */
  ocrProwarmScanView: boolean;
  /** F4 — reciclar el worker Tesseract tras cada veredicto para liberar
   *  memoria nativa WASM y evitar el cuelgue del 2.º escaneo. */
  ocrReciclarPostEscaneo: boolean;
  /** F1 — warp compartido: un solo warp (original) y bw derivado.
   *  Default-off hasta pasar fixture de equivalencia pixel-a-pixel. */
  warpCompartido: boolean;
  /** F3 — tope de variantes de realce por campo en el motor universal
   *  (histórico: 6). Menos variantes = menos latencia en fotos difíciles. */
  ocrRescatePresupuesto: number;
  /** Dictamen HTR por confianza: umbral mínimo (0-1) para que un campo
   *  `htr && obligatorio` con patrón cumplido pueda ser ok. null = regla
   *  histórica (manuscritos siempre a revisión). */
  htrConfDictamen: number | null;
  /** v3.4.0 (plan §O fase 5): segundo pase de BANDA FINA con Tesseract PSM 6
   *  cuando ≥2 obligatorios quedan sin ancla o ≥1 con conf < 0.7 (medido:
   *  cierra cabecera del recibo; 1,86-2,92× más rápido que cambiar de motor).
   *  Default ON; kill-switch {"segundoPaseBanda": false}. Es el MISMO motor
   *  del escaneo (Tesseract fast), solo condicionado. */
  segundoPaseBanda: boolean;
  /** §4 (REGLA DE ORO, plan cierre 2 agentes 2026-11-26): documento LEGIBLE
   *  (ÓPTIMA, o ADVERTENCIA con TODOS los obligatorios presentes/válidos y
   *  sin `relacion_ambigua`) SE GUARDA SOLO — registrarEnvio + banner ENVIADA
   *  + «SEGUIR ESCANEANDO», sin toque del operador. Excepciones (jamás
   *  auto-envían): RECHAZADA, EN_REVISION_HUMANA, `relacion_ambigua`, actas
   *  sin tinta. Kill-switch: {"autoGuardado": false} → ADVERTENCIA vuelve a
   *  decidirse a mano (la ÓPTIMA conserva su auto-envío histórico… apagada
   *  también: el flag gobierna TODA la regla — comportamiento pre-kit). */
  autoGuardado: boolean;
}

const CLAVE = 'tamiz.flags.v1';

const DEFAULTS: Flags = {
  pisoEscenicoMs: 300,
  cierreInstantaneo: true,
  // FASE 0: la evaluación de molde SOLO corre si hay molde activo
  // (molde/registry.ts) — activa por defecto es segura.
  evaluacionMolde: true,
  // FASE A3: el deskew corrige ángulos pequeños medidos por proyección;
  // kill-switch disponible para el operador.
  deskew: true,
  // FASE B: OFF por defecto — requiere modelo configurado (URL) y su primera
  // validación contra el banco (lessons/). F3-004 (auditoría): el comentario
  // anterior decía «Activable desde el Panel DEV», pero NADIE escribe este
  // flag todavía (solo se puede apagar editando estos defaults) — cuando el
  // Panel DEV gane el toggle, este comentario vuelve a decirlo.
  dlaOnnx: false,
  importRutaCorta: true,
  heicTopeMp: 24,
  heicLimiteMs: 15_000,
  // P2-D: el lazo k-de-n del core es el funcionamiento de digielect14
  // (marcas en vivo + auto-disparo). El rAF propio retoma solo si el bucle
  // cae (watchdog en useSesionCamara).
  frameLoop: true,
  // F4: warm-up al montar ScanView y reciclado post-veredicto del worker
  // Tesseract. Kill-switch: {"ocrProwarmScanView":false,...} → histórico.
  ocrProwarmScanView: true,
  ocrReciclarPostEscaneo: true,
  // F1: warp compartido — OFF hasta pasar fixture de equivalencia bw.
  warpCompartido: false,
  ocrRescatePresupuesto: 3,
  // Dictamen HTR por confianza: OFF (null) hasta validarlo con el banco.
  htrConfDictamen: null,
  // Plan §O fase 5: banda fina ON por defecto (medición §N.10: 9/9 campos con
  // la dependencia ya instalada; el disparador evita coste en documentos
  // limpios). Kill-switch: {"segundoPaseBanda": false}.
  segundoPaseBanda: true,
  // §4 REGLA DE ORO (recalzada por el dueño 2026-11-26): default ON — el
  // plan exige que un documento legible con obligatorios completos SE
  // GUARDE SOLO y lo demuestre en navegador (§7). Kill-switch del operador
  // disponible sin redeploy: localStorage tamiz.flags.v1 = {"autoGuardado": false}.
  autoGuardado: true,
};

let cache: Flags | null = null;

/** Saneo de los knobs numéricos OCR (clamps idénticos a digielect14 — un
 *  override corrupto del operador no puede romper el motor). */
function sanearFlags(f: Flags): Flags {
  const num = (v: unknown, def: number, min: number, max: number, paso = 1): number =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v / paso) * paso))
      : def;
  f.ocrRescatePresupuesto = num(f.ocrRescatePresupuesto, DEFAULTS.ocrRescatePresupuesto, 1, 6);
  // Dictamen HTR: null = OFF. Un override corrupto apaga (nunca enciende solo).
  f.htrConfDictamen =
    typeof f.htrConfDictamen === 'number' && Number.isFinite(f.htrConfDictamen)
      ? num(f.htrConfDictamen, 0.8, 0.5, 1, 0.01)
      : null;
  // §4 REGLA DE ORO: un override corrupto APAGA (conservador — jamás
  // auto-guarda por accidente de parseo).
  f.autoGuardado = f.autoGuardado === true;
  // Banda fina: corrupto → OFF (conservador; el default ON vive en DEFAULTS).
  f.segundoPaseBanda = f.segundoPaseBanda === true;
  return f;
}

export function refrescarFlags(): void {
  cache = null;
  if (typeof window === 'undefined') return;
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    if (crudo) cache = sanearFlags({ ...DEFAULTS, ...(JSON.parse(crudo) as Partial<Flags>) });
  } catch {
    cache = null;
  }
}

export function leerFlags(): Flags {
  if (!cache) refrescarFlags();
  return cache ?? DEFAULTS;
}

/** Opciones del rescate F-HEIC para los DOS lectores de File (useDestello y
 *  la memo del bridge) — un único lector de flags (upstream flags.ts:344). */
export type OpcionesRescateHeic = { topeMpHeic?: number; limiteMsHeic?: number };
export function opcionesRescateHeic(): OpcionesRescateHeic {
  const f = leerFlags();
  return { topeMpHeic: f.heicTopeMp, limiteMsHeic: f.heicLimiteMs };
}
