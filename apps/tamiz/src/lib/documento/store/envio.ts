/**
 * R-27 (H-17, auditoría 2026-11-16) — SLICE ENVÍO/ARCHIVO: el registro del
 * envío (registrarEnvio — punto único G.1), el título de la página en curso
 * y las acciones de envío/escalación. Extraído de la ex tienda-dios:
 * registrarEnvio y tituloPaginaActual eran cierres del create — ahora son
 * funciones exportadas que reciben el set/get de la tienda (los slices
 * análisis/edición/captura las reutilizan SIN importar la fachada).
 */
import { getBridge } from "../get-bridge";
import { redActual } from "../obs/sensores";
import { sha256HexDeDataUrl } from "../hash";
import type { HistorialRow } from "@molde-suite/scanner-core/dominio/types";
import { loadImageMemo } from "@molde-suite/scanner-core/dominio/image-utils";
import { guardarCrudaEnIdb, guardarDocumentoEnIdb } from "../jornada";
import type { DocumentoGet, DocumentoSet, DocumentoStore } from "./tipos";

/** FIX (auditoría 2-a #10): contador de ids de historial — dos filas creadas
 *  en el MISMO milisegundo (envío auto + escalación) colisionaban como React
 *  keys. Mismo patrón del contador de construirActa. */
let contadorHistorial = 0;
/** Id de fila de historial. */
function idHistorial(): string {
  return `h-${Date.now()}-${contadorHistorial++}`;
}

/** C-08 — async: el hash REAL del acta (SHA-256 de la foto procesada) exige
 *  crypto.subtle. Los callers hacen await (analisisCompletado/
 *  aplicarRecorte/mejorarFotoActa) — el registro del envío sigue atómico
 *  para la UI porque el set ocurre al final. */
export async function registrarEnvio(
  set: DocumentoSet,
  get: DocumentoGet,
  tituloPagina: string,
): Promise<{ online: boolean; hora: string }> {
  const bridge = getBridge();
  const { online, historial, completadas, documentoActual } = get();
  const actaFuente = documentoActual;
  // §G.1 — ORDEN-WAVE3-add-envio-individual-v1 (obs-envio-individual-v1):
  // telemetría del envío INDIVIDUAL. t0 al ENTRAR (el costo del armado del
  // set — hash + archivarHueco incluido — es parte del envío observable).
  const t0 = performance.now();
  const hora = bridge.horaHistorial();
  const fila: HistorialRow = {
    id: idHistorial(),
    titulo: tituloPagina,
    // Bloque 2.6 — HONESTO: nada se transmite (sin hub); el documento se
    // GUARDA LOCALMENTE y queda exportable a PDF.
    estado: "GUARDADO_LOCAL",
    hora,
  };
  // Bloque 2.6 — SIN servidor: no hay cola falsa ni dicotomía online. El
  // hash SHA-256 REAL es integridad LOCAL de la evidencia (C-08 intacto:
  // jamás un relleno — doctrina sin-relleno).
  const hash = actaFuente?.fotoProcesada
    ? ((await sha256HexDeDataUrl(actaFuente.fotoProcesada)) ?? undefined)
    : undefined;

  // Libro de PDF de la sesión: JPEG DOWNSCALADO (≤1280, q0.8) del documento —
  // RAM acotada (tope FIFO 30). Nada de dataURLs de 12 MP (lección D23).
  const fotoLibro = actaFuente?.fotoProcesada
    ? await fotoParaLibro(actaFuente.fotoProcesada)
    : actaFuente?.fotoOriginal
      ? await fotoParaLibro(actaFuente.fotoOriginal)
      : null;
  // v2.7.0 — evidencia DURABLE: el documento aceptado (acta sin fotos +
  // JPEG del libro) queda en IDB y sobrevive a recargar. Best-effort: un
  // fallo de cuota/callback NO rompe el envío (el estado ya está en RAM).
  if (actaFuente) {
    fila.documentoId = fila.id;
    void guardarDocumentoEnIdb({
      id: fila.id,
      titulo: fila.titulo,
      estado: fila.estado,
      veredicto: actaFuente.status ?? null,
      score: actaFuente.score ?? null,
      hora,
      acta: actaFuente,
      imagenDataUrl: fotoLibro,
    });
  }
  const pdfLibro = [
    {
      id: fila.id,
      titulo: fila.titulo,
      estado: fila.estado,
      score: actaFuente?.score ?? null,
      hora,
      foto: fotoLibro,
    },
    ...get().pdfLibro,
  ].slice(0, 30);
  // KIT sin-relleno-v1: conteo HONESTO de envíos reales (antes el cap
  // «Math.min(+1, asignadasHoy)» era herencia del seed demo 12/9 — con
  // asignadasHoy 0 congelaba el contador a cero para siempre).
  set({
    historial: [fila, ...historial],
    pdfLibro,
    completadas: completadas + 1,
    documentoActual:
      actaFuente === documentoActual && documentoActual
        ? {
            ...documentoActual,
            hashSha256: hash,
            // §5 (plan cierre 2 agentes): la fila que registró este envío — la
            // edición del operador ACTUALIZA esta fila (una sola, EDITADO).
            historialFilaId: fila.id,
            // §G.1 — envioMs SOLO flujo INDIVIDUAL (el envío SIEMPRE es
            // del documentoActual). Regla de contrato: envioMs != null ⇔ había
            // red al enviar
            // (offline → SIN campo — null honesto, misma disciplina del
            // runner D61). El número ES el tiempo de registro local
            // (hash SHA-256 real incluido): cuando §A (ledger D1)
            // aterrice, el MISMO campo captura la latencia de red real.
            // §G.2 — la red del momento viaja en el MISMO parche
            // (envioRedTipo/envioDownlinkMbps — nulls honestos sin dato).
            ...(documentoActual.diagnostico != null && online
              ? {
                  diagnostico: {
                    ...documentoActual.diagnostico,
                    tiempos: {
                      ...documentoActual.diagnostico.tiempos,
                      envioMs: Math.round(performance.now() - t0),
                    },
                    envioRedTipo: redActual()?.tipo ?? null,
                    envioDownlinkMbps: redActual()?.downlinkMbps ?? null,
                  },
                }
              : {}),
          }
        : documentoActual,
  });
  return { online: true, hora }; // compat de firma — ya no hay red que consultar
}

/**
 * 2026-11-26 («aceptar y guardar automáticamente las imágenes»): archiva la
 * CAPTURA analizada (procesada u original) con su VEREDICTO REAL — también
 * RECHAZADA/ADVERTENCIA/EN_REVISION_HUMANA, que no pasan por registrarEnvio.
 * La evidencia deja de perderse sin que el operador pulse nada; el veredicto
 * y su motivo quedan honestos (la fila NO cuenta como envío: completadas,
 * mesas y huecos no se tocan). Idempotente por acta (capturaArchivada).
 */
export async function archivarCaptura(
  set: DocumentoSet,
  get: DocumentoGet,
  titulo: string,
): Promise<boolean> {
  const acta = get().documentoActual;
  if (!acta || acta.capturaArchivada) return false;
  // Procesada VACÍA (recorte fallido) no es evidencia útil: manda la original.
  const foto = (!acta.procesadaVacia && acta.fotoProcesada) || acta.fotoOriginal;
  if (!foto) return false;
  const hash = (await sha256HexDeDataUrl(foto)) ?? undefined;
  const fotoLibro = await fotoParaLibro(foto);
  const hora = getBridge().horaHistorial();
  const motivo = acta.rechazo?.detalle ?? acta.rechazo?.tipo ?? null;
  const fila: HistorialRow = {
    id: idHistorial(),
    titulo,
    // Estado REAL del veredicto (no «enviado»): HistorialView lo pinta por tono
    // y la nota dice exactamente qué pasó con la captura.
    estado: acta.status,
    hora,
    nota: `CAPTURA ARCHIVADA · ${acta.status}${motivo ? ` — ${motivo}` : ''}`,
  };
  const pdfLibro = [
    {
      id: fila.id,
      titulo,
      estado: fila.estado,
      score: acta.score ?? null,
      hora,
      foto: fotoLibro,
    },
    ...get().pdfLibro,
  ].slice(0, 30);
  const actual = get().documentoActual;
  set({
    historial: [fila, ...get().historial],
    pdfLibro,
    ...(actual && actual.id === acta.id
      ? {
          documentoActual: {
            ...actual,
            hashSha256: hash,
            capturaArchivada: true,
            // §5: la fila que archivó esta captura — la edición la actualiza.
            historialFilaId: fila.id,
          },
        }
      : {}),
  });
  return true;
}

export function tituloPaginaActual(get: DocumentoGet): string {
  const { documentoActual } = get();
  const nombre = documentoActual?.evaluacionMolde?.moldeNombre || documentoActual?.titulo || "DOCUMENTO";
  // El selector de página objetivo se retiró de REVISIÓN (FASE 5 §6.1): el
  // registro de fila es siempre de la página 1 del documento en curso.
  return `${nombre} — P1`;
}

/** Slice envío: estado inicial (jornada a cero — KIT sin-relleno-v1) +
 *  acciones de envío/escalación. */
export function crearEnvio(
  set: DocumentoSet,
  get: DocumentoGet,
): Pick<
  DocumentoStore,
  | "completadas"
  | "historial"
  | "guardarCruda"
  | "escalarRevisionHumana"
> {
  const bridge = getBridge();
  return {
    completadas: 0,
    historial: [],

    guardarCruda: async () => {
      const acta = get().documentoActual;
      // Solo DOCUMENTO_NO_RECONOCIDO con foto ORIGINAL (la cruda ES el papel
      // completo — recortes automáticos malos conservan firmas; la procesada no sirve).
      if (!acta || acta.status !== "DOCUMENTO_NO_RECONOCIDO" || !acta.fotoOriginal) return false;
      if (acta.guardadaCruda) return true; // idempotente: ya archivada
      const hash = (await sha256HexDeDataUrl(acta.fotoOriginal)) ?? undefined;
      const guardada = await guardarCrudaEnIdb({
        fotoOriginalDataUrl: acta.fotoOriginal,
        titulo: acta.titulo || tituloPaginaActual(get),
        hora: bridge.horaHistorial(),
        hashSha256: hash,
        score: acta.score,
      });
      if (!guardada) return false; // cuota/IDB — el aviso del visor ya salió (§6.10)
      const fila: HistorialRow = {
        id: idHistorial(),
        titulo: acta.titulo || tituloPaginaActual(get),
        // Fase 2: NO es envío ni escalación — evidencia SIN verificar (ámbar).
        estado: "GUARDADO_CRUDO",
        hora: guardada.hora,
        nota: `CRUDA · NO VERIFICADA (score ${acta.score.toFixed(1)})`,
      };
      set({
        documentoActual: { ...acta, guardadaCruda: true, hashSha256: hash },
        historial: [fila, ...get().historial],
      });
      return true;
    },

    escalarRevisionHumana: () => {
      const acta = get().documentoActual;
      // Guard del mantenedor: cualquier acta sin envío (DATOS_FALTANTES o
      // DOCUMENTO_NO_RECONOCIDO) puede escalarse a revisión humana. ENVIADA: no-op.
      if (!acta || acta.status === "ENVIADA") return;
      const fila: HistorialRow = {
        id: idHistorial(),
        titulo: tituloPaginaActual(get),
        estado: "REVISION_HUMANA",
        hora: bridge.horaHistorial(),
      };
      set({
        documentoActual: { ...acta, status: "DATOS_FALTANTES", requiereRevision: true, intento: acta.maxIntentos },
        historial: [fila, ...get().historial],
      });
    },
  };
}

/** JPEG ≤1280 px para el libro de PDF (memoria acotada — nunca 12 MP). */
async function fotoParaLibro(dataUrl: string): Promise<string | null> {
  try {
    const img = await loadImageMemo(dataUrl);
    const long = Math.max(img.naturalWidth, img.naturalHeight);
    if (!long) return null;
    const escala = Math.min(1, 1280 / long);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * escala));
    c.height = Math.max(1, Math.round(img.naturalHeight * escala));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}
