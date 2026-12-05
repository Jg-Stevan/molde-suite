// Índice del store e14 (zustand): compone los slices navegación + envío +
// captura/análisis/edición y expone useE14Store + tipos.

import { create } from 'zustand';
import type { Acta, ProgresoAnalisis } from '@molde-suite/scanner-core/dominio/types';
import type { PageFilter } from '@molde-suite/scanner-core/core/types';
import { getBridge } from '../get-bridge';
import { rotarDataUrl90 } from '@molde-suite/scanner-core/core/canvas-imagen';
import { rotarRect } from '@molde-suite/scanner-core/core/cuadre';
import { IMAGENES_SIMULADAS, type ImagenSimuladaId } from '../simulacion-imagenes';
import { esFalloMemoriaMotor, type AvisoOperador } from '../errores';
import { logger } from '../../logger';
import { crearNavegacion } from './navegacion';
import { archivarCaptura, crearEnvio, registrarEnvio, tituloPaginaActual } from './envio';
import { refrescarMesasDeArchivo } from './guion';
import { moldeActivo, paginasEsperadas } from '../molde/registry';
import { veredictoDeResumen } from '../molde/enrutamiento';
import type { ResumenMoldeActa } from '@molde-suite/scanner-core/dominio/types';
import type { DocumentoEnCurso } from './tipos';
import {
  borrarCrudasDeIdb,
  cargarJornada,
  enFalloEscrituraJornada,
  guardarActaEnRevision,
  guardarJornada,
  leerActaEnRevision,
  TOPE_HISTORIAL,
} from '../jornada';
import { ErrorRescateHeic } from '@molde-suite/scanner-core/core/image-processor';
import { reiniciarWorkerTesseractSiInactivo } from '../bridge/ocr-worker';
import { DETALLE_TIMEOUT } from '../bridge/protocolo';
import { leerFlags } from '../flags';
import { decidirAutoGuardado, procedeArchivadoAutomatico } from '../politica/auto-guardado';
import { editarCampoActa } from './edicion';
import type { E14Get, E14Set, E14Store } from './tipos';

export type { ActaArchivada, PuestoActual, E14Store } from './tipos';

// ---------------------------------------------------------------------------
// Slice de CAPTURA + ANÁLISIS + EDICIÓN (la parte que faltaba del store).
// ---------------------------------------------------------------------------

/** Guard anti doble-rotación (espejo del rotandoFotoEnVuelo del upstream
 *  store/edicion.ts:24 — la rotación rápida es async y un doble tap
 *  giraría 180°). */
let rotandoFotoEnVuelo = false;

/** Título humano del registro de archivo/envío. El `titulo` del acta solo es
 *  FIABLE cuando hay clasificación electoral AUTO (puesto/mesa reales); sin
 *  ella el clasificador deja «— · DOC — —» con huecos y el nombre del MOLDE
 *  enrutado identifica el documento (medido 2026-11-26 en el A56). */
function tituloDeArchivo(get: E14Get, respaldo?: string | null): string {
  const acta = get().actaActual;
  const tituloElectoral =
    acta?.clasificacion?.nivel === 'AUTO' && acta.titulo ? acta.titulo : '';
  return (
    tituloElectoral ||
    acta?.evaluacionMolde?.moldeNombre ||
    respaldo ||
    moldeActivo()?.nombre ||
    tituloPaginaActual(get)
  );
}

/** §4 TRAS UNA EDICIÓN DE LA CAPTURA en REVISIÓN (recorte manual, upgrade de la
 *  foto): la MISMA decisión pura y el MISMO registro de envío del flujo de
 *  captura — un documento que quedó legible gracias a la edición del operador se
 *  guarda SOLO, sin botón (decisión del dueño 2026-12-04: nada queda manual).
 *  NO es `analisisCompletado`: una edición no acumula página (la captura ya está
 *  en su sesión multipágina) ni mueve el contador de rechazos (la captura ya
 *  tuvo su desenlace). `capturaArchivada` viaja por el spread del bridge: la fila
 *  de evidencia de la captura ANTERIOR es el MISMO documento, así que pasa al
 *  veredicto real (si termina en envío, se retira) — una sola fila por documento
 *  (doctrina §5). */
export async function reevaluarTrasEdicionDeCaptura(
  set: E14Set,
  get: E14Get,
  marca: string,
): Promise<void> {
  const acta = get().actaActual;
  if (!acta || acta.status === 'ENVIADA') return;
  const decision = decidirAutoGuardado(acta, leerFlags().autoGuardado);
  const filaPrev = acta.capturaArchivada ? (acta.historialFilaId ?? null) : null;
  if (!decision.autoEnviar) {
    // Sin envío: la fila de evidencia de la captura previa pasa al veredicto
    // RE-EVALUADO (la misma foto, mejor recorte) — ACTAS no puede mostrar un
    // rechazo que el operador ya corrigió.
    if (filaPrev) {
      const nota = `${marca} · VEREDICTO ${acta.status} — NO GUARDADO`;
      set({
        historial: get().historial.map((h) =>
          h.id === filaPrev ? { ...h, estado: acta.status, nota } : h,
        ),
        pdfLibro: get().pdfLibro.map((p) => (p.id === filaPrev ? { ...p, estado: acta.status } : p)),
      });
    }
    logger.info('[store] edición re-evaluada sin auto-guardado', {
      motivo: decision.motivo,
      status: acta.status,
      marca,
    });
    return;
  }
  try {
    const { hora } = await registrarEnvio(set, get, tituloDeArchivo(get));
    const actual = get().actaActual;
    if (actual) {
      set({ actaActual: { ...actual, status: 'ENVIADA', enviadoAutomaticamente: hora } });
    }
    // El envío estampa SU fila: la de la captura previa (ya sin efecto) se retira.
    const nuevaFila = get().actaActual?.historialFilaId ?? null;
    if (filaPrev && nuevaFila !== filaPrev) {
      set({
        historial: get().historial.filter((h) => h.id !== filaPrev),
        pdfLibro: get().pdfLibro.filter((p) => p.id !== filaPrev),
      });
    }
    logger.info('[store] auto-guardado tras la edición del operador', { hora, marca });
  } catch (e) {
    // La edición jamás se rompe por el registro: el acta queda legible en
    // REVISIÓN y el motivo sale en log (registrarEnvio es no-lanzable hoy).
    logger.warn('[store] auto-guardado tras la edición falló', { mensaje: (e as Error).message });
  }
}

/** F4 — reciclado best-effort del worker Tesseract tras el veredicto. Libera
 *  memoria nativa WASM; jamás bloquea la UI ni lanza. Kill-switch:
 *  ocrReciclarPostEscaneo=false ⇒ no-op (comportamiento histórico).
 *  Plan 2026-11-29: el motor ONNX (RapidOCR) ya no existe — queda Tesseract. */
function reciclarWorkersPostEscaneo(): void {
  if (!leerFlags().ocrReciclarPostEscaneo) return;
  void reiniciarWorkerTesseractSiInactivo().catch(() => {});
}

function crearCaptura(
  set: (partial: Partial<E14Store> | ((s: E14Store) => Partial<E14Store>)) => void,
  get: () => E14Store,
): Pick<
  E14Store,
  | 'actaActual'
  | 'paginaObjetivo'
  | 'fuente'
  | 'archivoPendiente'
  | 'importPendiente'
  | 'framePendiente'
  | 'progresoAnalisis'
  | 'analisisResuelto'
  | 'analisisEnVuelo'
  | 'recortando'
  | 'errorRecorte'
  | 'revelando'
  | 'rechazosConsecutivos'
  | 'documentoEnCurso'
  | 'siguientePagina'
  | 'cancelarDocumento'
  | 'modoSimulacion'
  | 'simCompleta'
  | 'simUltima'
  | 'avisoVisor'
  | 'autoCapturaDesarmada'
  | 'setFuente'
  | 'setArchivoPendiente'
  | 'setImportPendiente'
  | 'setFramePendiente'
  | 'dispararEscaneo'
  | 'destellar'
  | 'simularImagen'
  | 'alternarModoSimulacion'
  | 'avanzarSimulacion'
  | 'analisisCompletado'
  | 'rescatarActaPostTimeout'
  | 'repetirFoto'
  | 'aplicarRecorte'
  | 'cambiarFiltro'
  | 'reconocerTextoActa'
  | 'rotarFoto'
  | 'mejorarFotoActa'
  | 'mostrarAvisoVisor'
  | 'descartarAvisoVisor'
  | 'setAutoCapturaDesarmada'
  | 'editarCampoActa'
  | 'cancelarAnalisis'
  | 'interrumpirAnalisis'
> {
  return {
    actaActual: null,
    paginaObjetivo: null,
    fuente: 'CAMARA',
    archivoPendiente: null,
    importPendiente: false,
    framePendiente: null,
    progresoAnalisis: null,
    analisisResuelto: false,
    analisisEnVuelo: false,
    recortando: false,
    errorRecorte: null,
    revelando: false,
    rechazosConsecutivos: 0,
    documentoEnCurso: null,
    modoSimulacion: false,
    simCompleta: false,
    simUltima: null,
    avisoVisor: null,
    autoCapturaDesarmada: false,

    setFuente: (fuente) => set({ fuente }),
    setArchivoPendiente: (archivo) => set({ archivoPendiente: archivo }),
    setImportPendiente: (v) => set({ importPendiente: v }),
    setFramePendiente: (frame) => set({ framePendiente: frame }),

    destellar: () => set((s) => ({ destelloKey: s.destelloKey + 1 })),

    dispararEscaneo: async (intentoArg, sim) => {
      const estado = get();
      if (estado.analisisEnVuelo) return;
      const archivo = estado.archivoPendiente;
      const frame = estado.framePendiente ?? undefined;
      const fuente = sim ? 'SIMULACION' : estado.fuente;
      if (fuente !== 'CAMARA' && !archivo && fuente === 'ARCHIVO') {
        estado.mostrarAvisoVisor({ tipo: 'error', motivo: 'ARCHIVO_INVALIDO', accion: 'reintentar' });
        return;
      }
      set({
        vista: 'analizando',
        vistaPrevia: 'escanear',
        progresoAnalisis: { etapa: 'DETECTANDO', progreso: 0 },
        analisisResuelto: false,
        analisisEnVuelo: true,
        avisoVisor: null,
      });
      const bridge = getBridge();
      // e67 cambio B — CABLEADO del rescate post-timeout (2026-12-04). El
      // vínculo disparo→acta vive en ESTE cierre (cada disparo tiene el suyo):
      // el bridge entrega solo el acta tardía, y el `id` del acta cambia entre
      // el watchdog y el pipeline (construirActa usa Date.now + contador), así
      // que la identidad se fija aquí y no por referencia — archivar la captura
      // reemplaza el objeto en el store (espejo del guard de mejorarFotoActa).
      let vencidaDeEsteDisparo: Acta | null = null;
      const opciones: Parameters<typeof bridge.escanearActa>[0] = {
        archivo: archivo ?? undefined,
        fuente,
        frameActual: frame,
        intento: intentoArg ?? 1,
        maxIntentos: 3,
        objetivo: get().paginaObjetivo,
        imagenSimulada: sim?.imagenSimulada,
        onProgreso: (p: ProgresoAnalisis) => set({ progresoAnalisis: p }),
        onRescateTardio: (real, tiempoRealMs) => {
          const enPantalla = get().actaActual;
          // Identidad del DISPARO: el bridge entrega solo el acta tardía, así que
          // el cierre es el único que sabe a qué captura pertenece. Las guardas
          // de PANTALLA (otra captura en vuelo, operador fuera de REVISIÓN) las
          // pone el receptor — valen también si mañana llama otro camino.
          if (!vencidaDeEsteDisparo || !enPantalla) return;
          if (enPantalla.id !== vencidaDeEsteDisparo.id) return;
          if (vencidaDeEsteDisparo.rechazo?.detalle !== DETALLE_TIMEOUT) return;
          void get().rescatarActaPostTimeout(vencidaDeEsteDisparo, real, tiempoRealMs);
        },
      };
      try {
        // A4 (remediación móvil): el fallo de sesión del motor OCR (familia
        // bad_alloc de ONNX Runtime) conserva UN reintento; si vuelve a
        // fallar, el catch externo monta MEMORIA_AGOTADA (nunca una cadena de
        // reintentos condenados). Plan 2026-11-29: sin RapidOCR en el camino
        // no hay runtime ONNX que reiniciar — queda el reintento.
        const acta = await (async (): Promise<Acta> => {
          try {
            return await bridge.escanearActa(opciones);
          } catch (errPrimero) {
            if (!esFalloMemoriaMotor(errPrimero)) throw errPrimero;
            logger.error('[e14] sesión OCR caída (familia bad_alloc) — 1 reintento', {
              mensaje: errPrimero instanceof Error ? errPrimero.message : String(errPrimero),
            });
            // Desarmar la auto-captura hasta interacción del operador (fin del
            // bucle condenado). La bandera es persistente en la jornada.
            set({ autoCapturaDesarmada: true });
            return await bridge.escanearActa(opciones);
          }
        })();
        vencidaDeEsteDisparo = acta;
        set({ actaActual: acta, analisisResuelto: true, archivoPendiente: null, framePendiente: null });
      } catch (e) {
        logger.warn('[store] escaneo falló', { mensaje: (e as Error).message });
        // El decode clasifica la causa: HEIC (iPhone) merece SU aviso, no el
        // genérico ESCANEO_FALLIDO (upstream: guard HEIC_NO_SOPORTADO); el
        // motor sin memoria exige RECARGAR, no otro reintento.
        const esHeic = e instanceof ErrorRescateHeic;
        const esMemoria = esFalloMemoriaMotor(e);
        set({
          actaActual: null,
          analisisResuelto: true,
          avisoVisor: {
            tipo: 'error',
            motivo: esMemoria ? 'MEMORIA_AGOTADA' : esHeic ? 'HEIC_NO_SOPORTADO' : 'ESCANEO_FALLIDO',
            accion: esMemoria ? 'recargar' : esHeic ? 'entendido' : 'reintentar',
          },
        });
      } finally {
        set({ analisisEnVuelo: false });
      }
    },

    simularImagen: (id) => {
      set({ fuente: 'SIMULACION' });
      void get().dispararEscaneo(1, { imagenSimulada: id });
    },

    alternarModoSimulacion: () =>
      set((s) => ({
        modoSimulacion: !s.modoSimulacion,
        fuente: !s.modoSimulacion ? 'SIMULACION' : 'CAMARA',
      })),

    avanzarSimulacion: () => {
      const ids = IMAGENES_SIMULADAS.map((i) => i.id);
      const idxActual = get().simUltima ? ids.indexOf(get().simUltima as ImagenSimuladaId) : -1;
      if (idxActual === ids.length - 1) {
        set({ simCompleta: true });
        return;
      }
      const siguiente = ids[idxActual + 1];
      set({ simUltima: siguiente });
      get().simularImagen(siguiente);
    },

    analisisCompletado: async () => {
      const { actaActual, analisisEnVuelo, documentoEnCurso } = get();
      if (analisisEnVuelo) return;
      if (!actaActual) {
        set({ vista: 'escanear', progresoAnalisis: null, analisisResuelto: false });
        return;
      }
      // Fase 3 (multipágina REAL): con molde de >1 páginas, cada captura con
      // fotografía FÍSICAMENTE válida es una página del documento — se
      // acumula y, al completar las esperadas, `evaluarMoldeMultipagina`
      // evalúa el lote y su veredicto manda (misma ruta del pipeline:
      // veredictoDeResumen sobre el resumen enrutado). OJO: la evaluación
      // POR PÁGINA del bridge corre el molde COMPLETO sobre esa foto, así
      // que un `RECHAZADA` tipo MOLDE (faltan campos de OTRAS páginas) NO
      // descalifica la captura: solo los rechazos FÍSICOS (vacía, recorte
      // incompleto, ilegible, baja calidad, timeout) piden repetir.
      // AUTO: las páginas las declara el molde EVALUADO en esta acta (identificado
      // o activo como fallback); sin evaluación, el molde activo de siempre.
      const esperadas = actaActual.evaluacionMolde?.paginasDelMolde ?? paginasEsperadas();
      const rechazo = actaActual.rechazo;
      const rechazoFisico =
        rechazo != null &&
        (rechazo.tipo === 'INCOMPLETA' ||
          rechazo.tipo === 'ILEGIBLE' ||
          rechazo.tipo === 'SIN_VOTOS' ||
          rechazo.tipo === 'BAJO' ||
          rechazo.tipo === 'TIMEOUT');
      const fotoPagina = actaActual.fotoProcesada;
      if (esperadas > 1 && fotoPagina && !actaActual.procesadaVacia && !rechazoFisico) {
        const sesion: DocumentoEnCurso = documentoEnCurso ?? {
          // AUTO: la identidad del documento en curso es el molde que eligió el
          // router (no el activo de localStorage) — de ahí salen el nombre de
          // archivo y el batch del ZIP.
          moldeNombre: actaActual.evaluacionMolde?.moldeNombre || moldeActivo()?.nombre || '',
          esperadas,
          paginas: [],
        };
        const paginas = [
          ...sesion.paginas,
          {
            pagina: sesion.paginas.length + 1,
            fotoProcesada: fotoPagina,
            fotoOriginal: actaActual.fotoOriginal,
            quad: actaActual.quadDetectado,
            rotation: actaActual.rotation,
          },
        ];
        if (paginas.length < sesion.esperadas) {
          // 2026-11-26: cada PÁGINA capturada es evidencia — se archiva sola
          // con su veredicto antes de pedir la siguiente.
          try {
            await archivarCaptura(set, get, tituloDeArchivo(get, sesion.moldeNombre));
          } catch (e) {
            logger.warn('[store] archivado de página falló', { mensaje: (e as Error).message });
          }
          // Documento INCOMPLETO: la UI muestra PROGRESO (N/M) + CTA
          // ESCANEAR PÁGINA N+1; sin veredicto final todavía.
          set({
            documentoEnCurso: { ...sesion, paginas },
            vista: 'revision',
            progresoAnalisis: null,
            analisisResuelto: false,
            rechazosConsecutivos: 0,
          });
          return;
        }
        let resumen: ResumenMoldeActa | null = null;
        let loteSinEvaluar = false;
        try {
          const { evaluarMoldeMultipagina } = await import('../molde/evaluacion');
          resumen = await evaluarMoldeMultipagina(
            paginas.map((p) => p.fotoProcesada),
            sesion.moldeNombre,
          );
        } catch (e) {
          // El lote es el veredicto del documento, pero su fallo no debe
          // tumbar la sesión: queda el veredicto de la última página.
          loteSinEvaluar = true;
          logger.warn('[store] evaluación multipágina falló — queda el veredicto de la página', {
            mensaje: (e as Error).message,
          });
        }
        let actaFinal = actaActual;
        if (resumen) {
          // F1 (regla 5 de AGENTS.md): el motor gira la página que no lee en 0° y
          // entrega los rects en ESE cuadro. Sin hornear el mismo giro en cada foto,
          // la caja de un campo cae en espejo de su rótulo. Se hornea por página y se
          // reescribe el lote — las páginas archivadas/entregadas son las leídas.
          const giros = resumen.geometria?.rotaciones ?? [];
          if (giros.some((g) => g !== 0)) {
            const { rotarDataUrl } = await import('@molde-suite/scanner-core/core/canvas-imagen');
            for (let i = 0; i < paginas.length; i++) {
              const g = giros[i] ?? 0;
              if (!g) continue;
              try {
                paginas[i] = { ...paginas[i], fotoProcesada: await rotarDataUrl(paginas[i].fotoProcesada, g) };
              } catch (e) {
                logger.warn('[store] no se pudo hornear la rotación de la página', {
                  pagina: i + 1,
                  mensaje: (e as Error).message,
                });
              }
            }
            const ultima = paginas[paginas.length - 1];
            if (ultima) actaFinal = { ...actaFinal, fotoProcesada: ultima.fotoProcesada };
          }
          const veredicto = veredictoDeResumen(resumen);
          actaFinal = {
            ...actaActual,
            score: veredicto.score,
            status: veredicto.status,
            rechazo: veredicto.rechazo,
            evaluacionMolde: resumen,
          };
        } else if (loteSinEvaluar) {
          // HUECO CERRADO (2026-11-30): antes `actaFinal` era `actaActual` — el
          // veredicto de la ÚLTIMA PÁGINA — y `decidirAutoGuardado` lo tomaba por
          // bueno (:350 más abajo). Un lote de N páginas nunca evaluado como lote
          // podía auto-registrarse con una fila de historial. No se inventa
          // política: `EN_REVISION_HUMANA` ya está fuera de TODO archivado
          // automático (`politica/auto-guardado.ts`, test 3 y comentario de
          // :364-365). Lo que sí se afirma aquí es que NO HAY evidencia de lote.
          actaFinal = {
            ...actaActual,
            status: 'EN_REVISION_HUMANA',
            evaluacionMolde: null,
          };
        }
        set({
          actaActual: actaFinal,
          documentoEnCurso: { ...sesion, paginas },
          vista: 'revision',
          progresoAnalisis: null,
          analisisResuelto: false,
          // `rechazosConsecutivos` se lee AQUÍ, no al arrancar el handler: entre
          // medias hay tres `await` (archivar, evaluar, set) y el valor destruido
          // en la firma podía ser de otra captura. Es la regla 1 del AGENTS de
          // Studio, violada en Tamiz; el mismo archivo ya hace `get().actaActual`
          // bien en :397.
          rechazosConsecutivos:
            actaFinal.status === 'RECHAZADA' ? get().rechazosConsecutivos + 1 : 0,
        });
        // Documento multipágina COMPLETO: REGLA DE ORO §4 (plan cierre 2
        // agentes) — la decisión la toma decidirAutoGuardado (pura, testeada):
        // lote legible (ÓPTIMA o ADVERTENCIA con obligatorios completos y sin
        // relacion_ambigua) → UN solo registrarEnvio (una fila de historial);
        // lote NO legible (RECHAZADA / obligatorios faltantes / sin tinta) →
        // la última captura queda archivada con su veredicto real.
        const decisionLote = decidirAutoGuardado(actaFinal, leerFlags().autoGuardado);
        if (decisionLote.autoEnviar) {
          try {
            await registrarEnvio(set, get, tituloDeArchivo(get, sesion.moldeNombre));
          } catch (e) {
            logger.warn('[store] registro del documento multipágina falló', {
              mensaje: (e as Error).message,
            });
          }
        } else {
          logger.info('[store] lote multipágina sin auto-guardado', {
            motivo: decisionLote.motivo,
            status: actaFinal.status,
          });
          // T3 (matiz V5, 2026-11-26): alineación con el flujo de UNA página —
          // EN_REVISION_HUMANA queda fuera de TODO archivado automático
          // (requiere humano). Ocurre cuando la evaluación del lote falló y
          // el veredicto vigente es el de la última página en revisión.
          // RECHAZADA/ADVERTENCIA sí archivan su evidencia (regla 2026-11-26).
          if (procedeArchivadoAutomatico(actaFinal.status) && !actaFinal.capturaArchivada) {
            try {
              await archivarCaptura(set, get, tituloDeArchivo(get, sesion.moldeNombre));
            } catch (e) {
              logger.warn('[store] archivado del lote rechazado falló', {
                mensaje: (e as Error).message,
              });
            }
          }
        }
        reciclarWorkersPostEscaneo();
        return;
      }
      // REGLA DE ORO §4 (recalcada por el dueño 2026-11-26) — documento de UNA
      // página: la decisión del auto-guardado sale de decidirAutoGuardado:
      //  · ÓPTIMA legible → auto-envío (regla existente D4/G4, ahora bajo el
      //    flag `autoGuardado`).
      //  · ADVERTENCIA legible (obligatorios completos, sin
      //    `relacion_ambigua`) → HUECO CERRADO (B4): antes era decisión
      //    manual (D20) y un documento legible podía quedar sin guardar.
      //  · RECHAZADA / EN_REVISION_HUMANA / `relacion_ambigua` / sin tinta /
      //    flag apagado → NO auto-guarda (excepciones del plan).
      // Al enviar: status ENVIADA para que REVISIÓN muestre el banner
      // «GUARDADO AUTOMÁTICAMENTE» + CTA SEGUIR ESCANEANDO.
      const decision = decidirAutoGuardado(actaActual, leerFlags().autoGuardado);
      if (decision.autoEnviar) {
        try {
          const { hora } = await registrarEnvio(set, get, tituloDeArchivo(get));
          const actual = get().actaActual;
          if (actual) {
            set({
              actaActual: { ...actual, status: 'ENVIADA', enviadoAutomaticamente: hora },
            });
          }
        } catch (e) {
          // registrarEnvio es no-lanzable (hash null honesto, fotoLibro en
          // try) — si algo fallara, el acta queda ÓPTIMA/ADVERTENCIA y
          // REVISIÓN da la salida (no se pierde en silencio).
          logger.warn('[store] auto-guardado del acta legible falló', {
            mensaje: (e as Error).message,
          });
        }
        set({
          vista: 'revision',
          progresoAnalisis: null,
          analisisResuelto: false,
          rechazosConsecutivos: 0,
        });
        reciclarWorkersPostEscaneo();
        return;
      }
      logger.info('[store] sin auto-guardado', { motivo: decision.motivo, status: actaActual.status });
      // RECHAZADA también va a REVISIÓN: el veredicto y su motivo (incluido
      // el corte temprano del gate estructural) deben llegar al operador —
      // volver a ESCANEAR en silencio ocultaba la regla que faltó.
      // 2026-11-26 («aceptar y guardar automáticamente las imágenes»):
      // ADVERTENCIA y RECHAZADA se ARCHIVAN solas con su veredicto real antes
      // de mostrar REVISIÓN — el operador decide repetir/revisar, pero la
      // imagen ya no se pierde. (La legible se envió arriba por §4.)
      // §4 test obligatorio (3): EN_REVISION_HUMANA NO guarda solo — queda
      // fuera de TODO archivado automático (requiere humano). T3: el MISMO
      // predicado puro gobierna el lote multipágina (paridad garantizada).
      if (
        procedeArchivadoAutomatico(actaActual.status) &&
        !actaActual.capturaArchivada &&
        (actaActual.fotoProcesada || actaActual.fotoOriginal)
      ) {
        try {
          await archivarCaptura(set, get, tituloDeArchivo(get));
        } catch (e) {
          logger.warn('[store] archivado automático de la captura falló', {
            mensaje: (e as Error).message,
          });
        }
      }
      set({
        vista: 'revision',
        progresoAnalisis: null,
        analisisResuelto: false,
        // Fase 2 (guardar cruda): contador de rechazos CONSECUTIVOS — cruza
        // capturas (repetirFoto NO lo toca); cualquier desenlace distinto lo
        // pone a cero. ≥ 2 → REVISIÓN ofrece GUARDAR CRUDA.
        rechazosConsecutivos:
          actaActual.status === 'RECHAZADA' ? get().rechazosConsecutivos + 1 : 0,
      });
      reciclarWorkersPostEscaneo();
    },

    rescatarActaPostTimeout: async (vencida, real, tiempoRealMs) => {
      // Solo actas válidas rescatan el rechazo por tiempo (e67 cambio B): el
      // gate ya decidió DENTRO del pipeline, aquí no se inventa veredicto.
      if (real.status !== 'OPTIMA' && real.status !== 'ADVERTENCIA') return;
      const enPantalla = get().actaActual;
      // Guardas de pantalla: con otro escaneo en vuelo, con el operador fuera de
      // REVISIÓN o con otra captura arriba, el resultado tardío se TIRA y la
      // vencida queda RECHAZADA (nunca se pisa un trabajo más nuevo — Regla 5).
      if (get().analisisEnVuelo || get().vista !== 'revision') return;
      if (!enPantalla || enPantalla.id !== vencida.id) return;
      const ms = Math.round(tiempoRealMs);
      logger.info('[store] rescate post-timeout', { ms, id: vencida.id, status: real.status });
      // La vencida YA archivó su evidencia como RECHAZADA (regla 2026-11-26).
      // La lectura tardía la SUSTITUYE: la fila pasa al veredicto real — un
      // rechazo que se sabe falso no puede quedar en el historial — y se
      // heredan sus marcas para que el desenlace NO archive la misma foto dos
      // veces. Fuera de ese caso (sin fila, o fila GUARDADO_CRUDO/ENVIADO) no
      // se toca nada: el flujo normal archive lo suyo.
      // LAS MARCAS SE LEEN DEL ACTA EN PANTALLA, no del objeto del cierre:
      // `archivarCaptura` (envio.ts:292) estampa `historialFilaId`/`hashSha256`
      // sobre una COPIA nueva del mismo `id`. El `vencida` que trajo
      // `onRescateTardio` es el objeto ANTERIOR al archivado y no las tiene:
      // leerlo de ahí dejaba la fila RECHAZADA vigente y el desenlace archivaba
      // una segunda fila por la misma captura (dos filas, un documento).
      const filaId = enPantalla.historialFilaId ?? null;
      const sustituye =
        filaId != null && get().historial.some((h) => h.id === filaId && h.estado === 'RECHAZADA');
      if (sustituye && filaId) {
        const nota = `LECTURA TARDÍA · ${real.status} — llegó en ${(ms / 1000).toFixed(1)} s`;
        set({
          historial: get().historial.map((h) =>
            h.id === filaId ? { ...h, estado: real.status, nota } : h,
          ),
          pdfLibro: get().pdfLibro.map((p) => (p.id === filaId ? { ...p, estado: real.status } : p)),
        });
      }
      set({
        actaActual: {
          ...real,
          ...(sustituye
            ? {
                capturaArchivada: true,
                hashSha256: enPantalla.hashSha256,
                historialFilaId: filaId ?? undefined,
              }
            : {}),
        },
        analisisResuelto: true,
        progresoAnalisis: null,
        avisoVisor: null,
      });
      // EL DESENLACE VA POR LA MISMA RUTA del flujo normal: decidirAutoGuardado
      // §4, el auto-guardado, el archivado de evidencia y el contador de
      // rechazos. Antes el rescate hacía solo `set({ actaActual })` y dejaba un
      // documento legible colgado en REVISIÓN sin guardar (decisión duplicada).
      await get().analisisCompletado();
      // Una sola fila por documento (doctrina §5 de la edición): si el rescate
      // terminó en envío, registrarEnvio estampa SU fila y la del timeout se
      // retira — quedó un documento guardado, no un rechazo fantasma.
      const final = get().actaActual;
      if (sustituye && filaId && final?.status === 'ENVIADA' && final.historialFilaId !== filaId) {
        set({
          historial: get().historial.filter((h) => h.id !== filaId),
          pdfLibro: get().pdfLibro.filter((p) => p.id !== filaId),
        });
      }
    },

    repetirFoto: () =>
      set((s) => {
        // Fase 3 (multipágina): repetir DESCARTAR la última página capturada
        // del documento — solo si el acta actual ES esa página (una captura
        // RECHAZADA nunca se acumuló y conserva las anteriores). Documento
        // completo (veredicto final) → repetir empieza un documento nuevo.
        let docNuevo = s.documentoEnCurso;
        if (docNuevo) {
          if (docNuevo.paginas.length < docNuevo.esperadas) {
            const ultima = docNuevo.paginas[docNuevo.paginas.length - 1];
            if (s.actaActual && ultima && ultima.fotoProcesada === s.actaActual.fotoProcesada) {
              const paginas = docNuevo.paginas.slice(0, -1);
              docNuevo = paginas.length > 0 ? { ...docNuevo, paginas } : null;
            }
          } else {
            docNuevo = null;
          }
        }
        return {
          vista: 'escanear',
          vistaPrevia: s.vista,
          actaActual: null,
          progresoAnalisis: null,
          analisisResuelto: false,
          documentoEnCurso: docNuevo,
        };
      }),

    siguientePagina: () =>
      set({
        vista: 'escanear',
        actaActual: null,
        progresoAnalisis: null,
        analisisResuelto: false,
      }),

    cancelarDocumento: () =>
      set({
        documentoEnCurso: null,
        vista: 'escanear',
        actaActual: null,
        progresoAnalisis: null,
        analisisResuelto: false,
      }),

    aplicarRecorte: async (quad, rotacionNueva) => {
      const acta = get().actaActual;
      if (!acta?.fotoOriginal) return false;
      // Guard SIMÉTRICO (upstream edicion.ts FIX M5): un revelado/mejora en
      // vuelo compite por el motor y su resolve tardío sobrescribiría el
      // recorte recién aplicado.
      if (get().recortando || get().revelando) return false;
      set({ recortando: true, progresoAnalisis: null, errorRecorte: null });
      try {
        const bridge = getBridge();
        const actaNueva = await bridge.recortar(
          acta,
          quad,
          (p) => set({ progresoAnalisis: p }),
          rotacionNueva,
          undefined,
          true,
        );
        set({ actaActual: actaNueva, progresoAnalisis: null, recortando: false });
        // §4 también tras el recorte a mano: si enderezar el papel completó la
        // lectura, el documento SE GUARDA SOLO — no existe botón de envío.
        await reevaluarTrasEdicionDeCaptura(set, get, 'RECORTE MANUAL');
        return true;
      } catch (e) {
        // Upstream T2: el fallo DEJA DE SER SILENCIOSO — píldora con copy fijo
        // (nunca el message crudo del Error) y el editor se queda abierto.
        logger.error('[store] aplicarRecorte falló:', { mensaje: e instanceof Error ? e.message : String(e) });
        set({
          recortando: false,
          progresoAnalisis: null,
          errorRecorte: 'NO SE PUDO RECORTAR — INTENTA DE NUEVO',
        });
        return false;
      }
    },

    cambiarFiltro: async (filtro) => {
      const acta = get().actaActual;
      if (!acta?.fotoOriginal) return;
      if (get().revelando) return; // guard de reentrada (upstream edicion.ts:154)
      set({ revelando: true });
      try {
        const bridge = getBridge();
        const actaNueva = await bridge.revelar(acta, filtro as PageFilter);
        // Identidad al resolver (upstream FIX M5): un recorte aplicado durante
        // el revelado NO debe ser sobrescrito por este resolve.
        if (get().actaActual !== acta) return;
        set({ actaActual: actaNueva });
      } catch (e) {
        // El revelado es un preview: al fallar, el acta conserva la foto y el
        // filtro anterior (upstream edicion.ts:168-174) — sin rechazo propagado.
        logger.debug('[store] revelado del filtro falló — la foto anterior queda', {
          mensaje: (e as Error).message,
        });
      } finally {
        set({ revelando: false });
      }
    },

    reconocerTextoActa: async () => {
      const acta = get().actaActual;
      // Guard (upstream spec §F2.1): sin foto procesada no hay nada que reconocer.
      if (!acta?.fotoProcesada) return;
      try {
        const bridge = getBridge();
        const texto = await bridge.reconocerTexto(acta);
        // ocrTextIsValid del upstream (edicion.ts:189): una lectura vacía NO
        // sobrescribe el OCR previo válido.
        if (texto.trim().length > 0) {
          set({ actaActual: { ...acta, ocrTexto: texto } });
        }
      } catch (e) {
        logger.debug('[store] re-OCR falló — el texto previo queda', {
          mensaje: (e as Error).message,
        });
      }
    },

    rotarFoto: async () => {
      const acta = get().actaActual;
      // F-ROT-RAPID (upstream edicion.ts:123-147): gira la PROCESADA sin
      // re-ejecutar el pipeline (rápido, sin OCR) y la rotación queda HORNEADA.
      if (!acta?.fotoProcesada) return;
      if (rotandoFotoEnVuelo) return;
      rotandoFotoEnVuelo = true;
      try {
        const url = await rotarDataUrl90(acta.fotoProcesada);
        // Regla 5 (un solo cuadro): girar la foto SIN girar los rects deja cada
        // caja en otro cuadro — chips y recuadros apuntando a píxeles que ya no
        // son el texto leído. La rotación de un rect 0-1 es aritmética exacta, así
        // que la lectura conserva su evidencia sin gastar un OCR.
        const e = acta.evaluacionMolde;
        const evaluacion = e
          ? {
              ...e,
              campos: (e.campos ?? []).map((c) => ({
                ...c,
                ...(c.rect ? { rect: rotarRect(c.rect, 90) } : {}),
                ...(c.ancla_rect ? { ancla_rect: rotarRect(c.ancla_rect, 90) } : {}),
                ...(c.rect_muestra ? { rect_muestra: rotarRect(c.rect_muestra, 90) } : {}),
              })),
            }
          : undefined;
        // Las `cajas` del gate estructural están en el MISMO cuadro 0-1 y el
        // overlay de ZONAS las pinta sobre la procesada: sin girarlas, tras
        // «Rotar 90°» los recuadros de regla apuntan al cuadro viejo (regla 5).
        const estructura = acta.estructura
          ? {
              ...acta.estructura,
              reglas: acta.estructura.reglas.map((r) => ({
                ...r,
                cajas: r.cajas.map((c) => rotarRect(c, 90)),
              })),
            }
          : undefined;
        set({
          actaActual: {
            ...acta,
            fotoProcesada: url,
            ...(evaluacion ? { evaluacionMolde: evaluacion } : {}),
            ...(estructura ? { estructura } : {}),
            rotation: ((acta.rotation ?? 0) + 90) % 360,
          },
        });
      } catch {
        // La rotación fallida no cambia estado — el acta conserva su foto.
      } finally {
        rotandoFotoEnVuelo = false;
      }
    },

    mejorarFotoActa: async (fotoNueva, objetivo) => {
      // Guardas del lab (upstream edicion.ts:199-205 — silenciosas: el upgrade
      // JAMÁS rompe nada): identidad de captura, acta ya enviada, recorte o
      // revelado en vuelo.
      const acta = get().actaActual;
      if (!acta || acta !== objetivo) return;
      if (acta.status === 'ENVIADA') return;
      if (get().recortando || get().revelando) return;
      if (!acta.fotoOriginal) return;
      set({ revelando: true });
      try {
        const bridge = getBridge();
        const actaNueva = await bridge.mejorarResolucion(objetivo, fotoNueva, (p) =>
          set({ progresoAnalisis: p }),
        );
        // El usuario pudo actuar mientras el upgrade volaba: solo escribo si
        // el acta SIGUE siendo la misma (identidad por referencia).
        if (get().actaActual !== objetivo) return;
        set({ actaActual: actaNueva, progresoAnalisis: null });
        // Misma regla que el recorte (tipos.ts lo prometía desde gate-v2): la
        // foto mejorada que resulta legible se auto-guarda, sin intervención.
        await reevaluarTrasEdicionDeCaptura(set, get, 'FOTO MEJORADA');
      } catch (e) {
        logger.debug('[store] upgrade silencioso falló — el acta queda como está', {
          mensaje: (e as Error).message,
        });
      } finally {
        set({ revelando: false });
      }
    },

    mostrarAvisoVisor: (aviso) => set({ avisoVisor: aviso as AvisoOperador }),
    descartarAvisoVisor: () => set({ avisoVisor: null }),
    setAutoCapturaDesarmada: (v) => set({ autoCapturaDesarmada: v }),
    editarCampoActa: (campoId, valor) => editarCampoActa(set, get, campoId, valor),
    cancelarAnalisis: () =>
      set({ vista: 'escanear', progresoAnalisis: null, analisisResuelto: false, analisisEnVuelo: false }),
    interrumpirAnalisis: () =>
      set({ vista: 'escanear', progresoAnalisis: null, analisisResuelto: false, analisisEnVuelo: false }),
  };
}

// ---------------------------------------------------------------------------
// Slice de JORNADA (arranque/reinicio + persistencia).
// ---------------------------------------------------------------------------

function crearJornada(
  set: (partial: Partial<E14Store> | ((s: E14Store) => Partial<E14Store>)) => void,
  get: () => E14Store,
): Pick<E14Store, 'arrancarJornada' | 'reiniciarJornada' | 'contarMotivoNoEnvioActa'> {
  return {
    arrancarJornada: async () => {
      try {
        const registro = await cargarJornada();
        if (registro) {
          set({
            archivadas: registro.archivadas,
            puestoActual: registro.puestoActual,
            historial: registro.historial.slice(-TOPE_HISTORIAL),
            completadas: registro.completadas,
            asignadasHoy: registro.asignadasHoy,
            actasSesion: registro.actasSesion,
            colaOffline: registro.colaOffline,
            solicitudesRescaneo: registro.solicitudesRescaneo,
            motivosNoEnvio: registro.motivosNoEnvio,
          });
          refrescarMesasDeArchivo(set as never, get);
        }
      } catch {
        logger.warn('[store] jornada ilegible: arranca limpia');
      }
      // F4-002 (auditoría): la mitad lectora del slot en-revisión, cableada.
      // El slot persiste el actaActual REAL (CAMARA/ARCHIVO — la regla del
      // módulo jornada excluye SIMULACIÓN y MASIVA) para sobrevivir a un
      // crash; ahora se recupera al arrancar: el operador encuentra la
      // revisión donde la dejó, en vez de que las fotos se escriban MB a MB
      // y jamás se lean. Fallo de IDB ≠ arranque roto: sin slot legible, la
      // revisión arranca vacía (mismo criterio del bloque de arriba).
      try {
        const actaEnRevision = await leerActaEnRevision();
        if (actaEnRevision) {
          set({ actaActual: actaEnRevision, vista: 'revision' });
        }
      } catch {
        logger.warn('[store] slot en-revisión ilegible: revisión arranca vacía');
      }
    },
    reiniciarJornada: async () => {
      set({
        archivadas: {},
        puestoActual: null,
        historial: [],
        mesas: [],
        completadas: 0,
        asignadasHoy: 0,
        actasSesion: 0,
        colaOffline: 0,
        solicitudesRescaneo: 0,
        motivosNoEnvio: {},
        rechazosConsecutivos: 0,
        documentoEnCurso: null,
        actaActual: null,
        vista: 'escanear',
      });
      await guardarJornada({
        version: 1,
        archivadas: {},
        puestoActual: null,
        historial: [],
        completadas: 0,
        asignadasHoy: 0,
        actasSesion: 0,
        colaOffline: 0,
        solicitudesRescaneo: 0,
        motivosNoEnvio: {},
      });
      await guardarActaEnRevision(null);
      // F4-001 (auditoría): reiniciar la jornada TAMBIÉN vacía el store
      // «crudas» — las fotos originales archivadas sin verificación ya no
      // quedan huérfanas para siempre (derecho al olvido local completo).
      await borrarCrudasDeIdb();
    },
    contarMotivoNoEnvioActa: (acta) => {
      const motivo = acta.status === 'RECHAZADA' ? 'RECHAZADA' : acta.status;
      set((s) => ({
        motivosNoEnvio: { ...s.motivosNoEnvio, [motivo]: (s.motivosNoEnvio[motivo] ?? 0) + 1 },
      }));
    },
  };
}

// ---------------------------------------------------------------------------
// Composición del store.
// ---------------------------------------------------------------------------

export const useE14Store = create<E14Store>()((set, get) => ({
  ...crearNavegacion(set, get),
  ...crearEnvio(set, get),
  ...crearCaptura(set, get),
  ...crearJornada(set, get),
  // Estado derivado restante (contadores de sesión).
  actasSesion: 0,
    pdfLibro: [],
  mesas: [],
  archivadas: {},
  puestoActual: null,
  completadas: 0,
  asignadasHoy: 0,
  colaOffline: 0,
  solicitudesRescaneo: 0,
  historial: [],
  motivosNoEnvio: {},
}));

/** §6.10 — fallos de escritura de la jornada EXPUESTOS: sin este cable, un
 *  QuotaExceededError (almacenamiento lleno / modo incógnito) se tragaba en
 *  silencio y el turno se perdía sin señal (kit upstream store/persistencia). */
if (typeof window !== 'undefined') {
  enFalloEscrituraJornada((fallo) => {
    useE14Store.setState({
      avisoVisor: {
        tipo: 'warning',
        motivo: 'ALMACENAMIENTO_LLENO',
        accion: 'entendido',
      },
    });
    logger.warn('[store] escritura de jornada falló', {
      contexto: fallo.contexto,
      quota: fallo.quota,
    });
  });
}

/** Persistencia de la jornada al cerrar (best-effort). */
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    const s = useE14Store.getState();
    void guardarJornada({
      version: 1,
      archivadas: s.archivadas,
      puestoActual: s.puestoActual,
      historial: s.historial.slice(-TOPE_HISTORIAL),
      completadas: s.completadas,
      asignadasHoy: s.asignadasHoy,
      actasSesion: s.actasSesion,
      colaOffline: s.colaOffline,
      solicitudesRescaneo: s.solicitudesRescaneo,
      motivosNoEnvio: s.motivosNoEnvio,
    }).catch(() => undefined);
  });
}
