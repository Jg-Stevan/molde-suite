/**
 * KIT L6 (ROADMAP fase lógica): persistencia de la JORNADA — IndexedDB
 * VANILLA (cero dependencias nuevas — kit §0.3) para que un cierre de
 * navegador / pestaña matada / batería agotada
 * NO pierda el turno del operador.
 *
 * Qué persiste:
 *  · store «estado» (registro «jornada»): el estado LIVIANO del turno —
 *    historial (tope 200) y contadores. SIN fotos, SIN
 *    documentos completos.
 *  · store «acta» (registro «en-revision»): el documentoActual CON sus fotos
 *    para restaurar un crash a mitad de REVISIÓN. Solo actas reales
 *    (fuente CAMARA/ARCHIVO); SIMULACIÓN jamás ocupa el slot. KIT e69: las
 *    fotos ya NO duermen como dataURLs base64 (+33 % de inflación sobre los
 *    bytes reales, 2.4–16.9 MB por acta) sino como Blobs NATIVOS — patrón
 *    e68: compactar al escribir, materializar al
 *    leer; el contrato Documento en RAM queda INTACTO (consumidores con dataURLs).
 *    Desenlace ENVIADA → fotoOriginal fuera (liberada — §3 del plan e68).
 *
 * Qué NO persiste (documentado):
 *  · `fuente` («nunca se persiste la última fuente», §D1), `online`
 *    (toggle de sesión), `paginaObjetivo` (se recalcula por escaneo),
 *    overlays del SIM (D6: la simulación JAMÁS contamina la jornada real).
 *
 * Errores de IDB NUNCA tumban la app: la jornada vive mejor en RAM que
 * romper el escaneo (mismo criterio del kit carga-masiva §3).
 */
import type { Documento, EstadoDocumento } from "@molde-suite/scanner-core/dominio/types";
import type { HistorialRow } from "@molde-suite/scanner-core/dominio/types";
// Pedidos IDB promisifyados — helper compartido con molde/almacen.ts (gemelo
// fundido; cada callsite conserva su texto de contexto, ver ./idb.ts).
import { pedir } from "./idb";
import { logger } from "../logger";

/** DECISIÓN del dueño (inventario P1): la base deja de llamarse
 *  `e14-jornada-v1` (resto del dominio electoral) → `tamiz-jornada-v1`.
 *  IndexedDB no renombra bases: la PRIMERA lectura con la base nueva vacía
 *  copia los tres stores de la legada (cursor a cursor, ver
 *  `migrarBaseLegada`) y la borra. Fallo de la legada → la nueva sigue
 *  limpia (arranque fresco honesto, jamás tumba el escaneo). */
const DB_NOMBRE = "tamiz-jornada-v1";
const DB_NOMBRE_LEGADO = "e14-jornada-v1";
const DB_VERSION = 3;
const STORE_ESTADO = "estado";
const STORE_ACTA = "acta";
const STORE_CRUDAS = "crudas";
const STORE_DOCUMENTOS = "documentos";
const KEY_ESTADO = "jornada";
const KEY_ACTA = "en-revision";

/** Tope del historial persistido (filas livianas — KBs; crece sin control
 *  en una jornada de 100+ actas con re-escaneos). */
export const TOPE_HISTORIAL = 200;

/** v2 — renombre `actasSesion` → `documentosSesion` (inventario P1). Los
 *  registros v1 se normalizan EN CALIENTE al leer (mismo criterio del plan
 *  e68: normalizar solo al leer); versiones desconocidas → null. */
const VERSION_FORMATO = 2;

/** Estado liviano de la jornada (lo que sobrevive a una recarga). */
// knip C3: de-export — uso SOLO interno (cargar/guardarJornada).
interface EstadoJornada {
  version: number;
  historial: HistorialRow[];
  completadas: number;
  documentosSesion: number;
}

/** Registro del formato 1 (pre-renombre): el contador de la sesión se
 *  llamaba `actasSesion`. Lo normaliza `normalizarEstadoJornada`. */
type EstadoJornadaV1 = Omit<EstadoJornada, "documentosSesion"> & { actasSesion: number };

/** VERSION_FORMATO 2 en caliente: v1 llega con `actasSesion` y sale con
 *  `documentosSesion` (el store entero ya usa el nombre nuevo). */
function normalizarEstadoJornada(registro: EstadoJornada): EstadoJornada | null {
  // Poda al leer (inventario P1): registros viejos pueden traer campos ya
  // retirados del estado (asignadasHoy/colaOffline/solicitudesRescaneo/
  // motivosNoEnvio) — se descartan: el formato vivo es solo lo de abajo.
  const podado = (r: {
    version: number;
    historial: HistorialRow[];
    completadas: number;
    documentosSesion: number;
  }): EstadoJornada => ({
    version: r.version,
    historial: r.historial,
    completadas: r.completadas,
    documentosSesion: r.documentosSesion,
  });
  if (registro.version === VERSION_FORMATO) return podado(registro);
  if (registro.version === 1) {
    const { actasSesion } = registro as unknown as EstadoJornadaV1;
    return podado({
      version: VERSION_FORMATO,
      historial: registro.historial,
      completadas: registro.completadas,
      documentosSesion: actasSesion ?? 0,
    });
  }
  return null;
}

let dbSingleton: IDBDatabase | null = null;

function abrirJornada(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (dbSingleton) {
      resolve(dbSingleton);
      return;
    }
    if (typeof indexedDB === "undefined") {
      reject(new Error("SIN_INDEXEDDB"));
      return;
    }
    const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
    // Ola 6 §6.11 (F18) — ESCALERA de migración con `e.oldVersion`. Regla de
    // casa: cada cambio de esquema sube DB_VERSION y añade un bloque
    // `if (vieja < N)` NUEVO; los bloques anteriores JAMÁS se editan (una base
    // recién creada corre TODOS los bloques < N en orden — igual que hoy).
    req.onupgradeneeded = (e: IDBVersionChangeEvent) => {
      const db = req.result;
      // Defensivo (`e?.oldVersion ?? 0`): stubs sin argumento → trata como
      // base nueva; en navegadores siempre llega el evento con oldVersion.
      const vieja = e?.oldVersion ?? 0;
      if (vieja < 1) {
        // v1 — creación original (lo que hoy hace contains()).
        if (!db.objectStoreNames.contains(STORE_ESTADO)) {
          db.createObjectStore(STORE_ESTADO);
        }
        if (!db.objectStoreNames.contains(STORE_ACTA)) {
          db.createObjectStore(STORE_ACTA);
        }
      }
      if (vieja < 2) {
        // v2 — guardar cruda: fotos ORIGINALES archivadas SIN verificación
        // (auto-recorte mal / rechazo persistente). keyPath id autoIncrement.
        if (!db.objectStoreNames.contains(STORE_CRUDAS)) {
          db.createObjectStore(STORE_CRUDAS, { keyPath: "id", autoIncrement: true });
        }
      }
      if (vieja < 3) {
        // v3 (v2.7.0) — documentos ACEPTADOS durables: acta sin fotos + JPEG
        // del libro de PDF como Blob, para que el guardado automático
        // sobreviva a recargar. Índice `ts` para podar los más viejos.
        if (!db.objectStoreNames.contains(STORE_DOCUMENTOS)) {
          const store = db.createObjectStore(STORE_DOCUMENTOS, { keyPath: "id" });
          store.createIndex("ts", "ts");
        }
      }
    };
    req.onsuccess = () => {
      dbSingleton = req.result;
      dbSingleton.onclose = () => {
        dbSingleton = null;
      };
      resolve(dbSingleton);
    };
    req.onerror = () => reject(req.error ?? new Error("IDB_JORNADA_NO_ABRIO"));
    req.onblocked = () => reject(new Error("IDB_JORNADA_BLOQUEADA"));
  });
}

// ─── Ola 6 §6.10 (F13) — fallos de escritura EXPUESTOS, no tragados ────────
// Hoy las escrituras de la jornada eran fire-and-forget silencioso: un
// QuotaExceededError (almacenamiento lleno / modo incógnito) perdía el turno
// SIN señal. El bloque 6.10 lo pide: el error debe llegar CLASIFICABLE al
// store. Como los llamadores actuales esperan no-lanzar (las llamadas son
// `void guardarJornada(...)`), no se relanza: se expone por CALLBACK opcional
// con el error ORIGINAL — el store se conecta con
// `enFalloEscrituraJornada(...)` y clasifica (motivo ALMACENAMIENTO_LLENO del
// clasificador 3.1). Si nadie se conectó, el comportamiento es el de siempre.
export type FalloEscrituraJornada = {
  /** Qué escritura falló. */
  contexto: "jornada" | "acta";
  /** true = QuotaExceededError (almacenamiento lleno). */
  quota: boolean;
  /** El error ORIGINAL (DOMException de IDB) para clasificar arriba. */
  error: unknown;
};

let alFallarEscritura: ((fallo: FalloEscrituraJornada) => void) | null = null;

/** Conecta el receptor de fallos de escritura (idempotente: la última gana;
 *  `null` = desactivar). El receptor JAMÁS lanza por contrato del llamador. */
export function enFalloEscrituraJornada(
  receptor: ((fallo: FalloEscrituraJornada) => void) | null
): void {
  alFallarEscritura = receptor;
}

/** Expone el fallo (best-effort: el receptor no puede tumbar el flujo). */
function notificarFallo(contexto: FalloEscrituraJornada["contexto"], err: unknown): void {
  if (!alFallarEscritura) return;
  try {
    alFallarEscritura({
      contexto,
      quota: err instanceof DOMException && err.name === "QuotaExceededError",
      error: err,
    });
  } catch {
    /* el receptor roto jamás rompe la persistencia */
  }
}

/** Migración de la base LEGADA (`e14-jornada-v1`) a la nueva. Copia SOLO los
 *  huecos (estado/slot/crudas vacíos en la nueva — si el operador ya escribió
 *  algo, lo nuevo manda y la legada se descarta), cierra y borra la legada.
 *  Naturalmente idempotente: tras el primer éxito la legada ya no existe y
 *  las siguientes llamadas son no-ops baratos (open que aborta su creación). */
async function migrarBaseLegada(nueva: IDBDatabase): Promise<void> {
  let legada: IDBDatabase | null = null;
  try {
    legada = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NOMBRE_LEGADO);
      // La legada solo DEBE existir: si no existe, open() sin versión
      // dispararía una creación vacía — abortar el upgrade lo impide.
      req.onupgradeneeded = () => req.transaction?.abort();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("SIN_BASE_LEGADA"));
    });
    const vacio = async (nombre: string): Promise<boolean> => {
      if (!nueva.objectStoreNames.contains(nombre)) return true;
      const total = await pedir<number>(
        nueva.transaction(nombre, "readonly").objectStore(nombre).count(),
        "IDB_NUEVA_CONTAR",
      );
      return total === 0;
    };
    // LEE todo primero (cursor sobre la legada) y escribe DESPUÉS en una tx
    // nueva: la tx de escritura debe recibir su primer put síncronamente en
    // su tarea de creación — si se abre vacía esperando el cursor, se
    // auto-commitea antes del primer put (pitfall clásico de IndexedDB).
    const base = legada;
    const leerTodo = (nombre: string) =>
      new Promise<{ clave: IDBValidKey; valor: unknown }[]>((resolve, reject) => {
        const pares: { clave: IDBValidKey; valor: unknown }[] = [];
        const req = base.transaction(nombre, "readonly").objectStore(nombre).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return resolve(pares);
          pares.push({ clave: cursor.key, valor: cursor.value });
          cursor.continue();
        };
        req.onerror = () => reject(req.error ?? new Error("IDB_LEGADA_LEER"));
      });
    const copiarStore = async (nombre: string) => {
      const pares = await leerTodo(nombre);
      if (!pares.length) return;
      await new Promise<void>((resolve, reject) => {
        const tx = nueva.transaction(nombre, "readwrite");
        const destino = tx.objectStore(nombre);
        for (const { clave, valor } of pares) {
          // «crudas» tiene keyPath «id» (la clave viaja DENTRO del valor y
          // put() con clave externa lanzaría DataError); «estado» y «acta»
          // son de clave fuera de línea: hay que pasarla explícita.
          if (nombre === STORE_CRUDAS) destino.put(valor);
          else destino.put(valor, clave);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IDB_LEGADA_COPIAR"));
        tx.onabort = () => reject(tx.error ?? new Error("IDB_LEGADA_COPIAR_ABORTADA"));
      });
    };
    if (await vacio(STORE_ESTADO)) await copiarStore(STORE_ESTADO);
    if (await vacio(STORE_ACTA)) await copiarStore(STORE_ACTA);
    if (await vacio(STORE_CRUDAS)) await copiarStore(STORE_CRUDAS);
    legada.close();
    indexedDB.deleteDatabase(DB_NOMBRE_LEGADO);
  } catch {
    // sin base legada / ilegible / bloqueada: la nueva sigue limpia
  } finally {
    legada?.close();
  }
}

/** Carga la jornada persistida. null si no hay registro o la versión del
 *  formato es desconocida (arranque fresco honesto). El formato 1 (contador
 *  `actasSesion`) se normaliza al leer; la base legada `e14-jornada-v1` se
 *  migra en la primera lectura con huecos. */
export async function cargarJornada(): Promise<EstadoJornada | null> {
  try {
    const db = await abrirJornada();
    // La base dejó de llamarse e14-jornada-v1: la primera lectura copia la
    // legada antes de leer (migración P1; no-op si ya migró o nunca existió).
    await migrarBaseLegada(db);
    const registro = await pedir<EstadoJornada | undefined>(
      db.transaction(STORE_ESTADO, "readonly").objectStore(STORE_ESTADO).get(KEY_ESTADO),
      "IDB_JORNADA_LEER",
    );
    if (!registro) return null;
    return normalizarEstadoJornada(registro);
  } catch {
    return null; // IDB caída → arranque fresco (honesto)
  }
}

export async function guardarJornada(estado: EstadoJornada): Promise<void> {
  try {
    const db = await abrirJornada();
    const tx = db.transaction(STORE_ESTADO, "readwrite");
    // FIX (hallazgo E2E): el store «estado» nació SIN keyPath → la clave va
    // EXPLÍCITA en el put (sin ella, put() lanza DataError síncrono y el
    // catch lo tragaba en silencio: la jornada jamás se persistía).
    tx.objectStore(STORE_ESTADO).put(estado, KEY_ESTADO);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IDB_JORNADA_GUARDAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_JORNADA_GUARDAR_ABORTADA"));
    });
  } catch (err) {
    // §6.10 — la jornada vive en RAM y nunca tumba el flujo, pero el fallo
    // (en particular QuotaExceededError) sale por el callback con el error
    // original para que el store lo clasifique y avise al operador.
    notificarFallo("jornada", err);
  }
}

// ─── e69-blob-jornada-v1 — MIGRACIÓN base64 → Blob (fotos del slot) ───
// Patrón e68 (compactar al escribir, materializar al leer) — helpers
// DUPLICADOS a propósito: son la frontera IDB de ESTE archivo; moverlos a un
// módulo compartido tocaría suites que escanean literales de código aquí
// (jamás romper suites por una refactorización). El contrato Documento NO cambia (consumidores con
// dataURLs en RAM) — la transformación vive SOLO en la frontera IDB.

/** e69 — envoltorio del slot: el acta DUERME sin dataURLs (salen del
 *  structured clone) y las fotos al lado como Blobs nativos. Los registros
 *  previos a e69 guardaban el Documento CRUDO con Strings base64 — se detectan
 *  por ausencia de la llave «acta» (Documento jamás tiene un campo `acta`). */
interface SlotActa {
  acta: Documento;
  fotoOriginalBlob?: Blob;
  fotoProcesadaBlob?: Blob;
}

function esSlotActa(registro: unknown): registro is SlotActa {
  if (typeof registro !== "object" || registro === null) return false;
  const conActa = registro as { acta?: unknown };
  return typeof conActa.acta === "object" && conActa.acta !== null;
}

/** dataURL → Blob: los bytes EXACTOS del base64 (Uint8Array → Blob con su
 *  MIME). null si no parsea (el caller CONSERVA el string — jamás perder
 *  una foto por un parseo). Conversión e68 de la frontera IDB (comentario arriba). */
function dataUrlABlob(dataUrl: string): Blob | null {
  // Sin flag `s` (target < es2018): el base64 de canvas/FileReader jamás
  // trae saltos de línea.
  const m = /^data:([^;,]+);base64,(.*)$/.exec(dataUrl);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: m[1] });
  } catch {
    // base64 corrupto: null y el caller conserva el string — jamás perder la foto
    return null;
  }
}

/** Blob → dataURL (FileReader del navegador — determinista: mismos bytes +
 *  MIME ⇒ mismo string; null si falla — el caller sigue sin foto y los
 *  guards existentes degradan honesto). Conversión e68 inversa. */
function blobADataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const lector = new FileReader();
      lector.onload = () =>
        resolve(typeof lector.result === "string" ? lector.result : null);
      lector.onerror = () => resolve(null);
      lector.readAsDataURL(blob);
    } catch {
      // FileReader roto: null → el caller sigue sin foto y los guards degradan honesto
      resolve(null);
    }
  });
}

/** e69 §3 — ¿el desenlace ya NO necesita la foto original? ENVIADA: el envío
 *  realizó y reintento/recorte manual pasan a ser raros (plan §3 del e68). */
function desenlaceSinOriginal(acta: Documento): boolean {
  return acta.status === "ENVIADA";
}

/** e69 §2 — COMPACTAR para IDB: las dataURLs del acta (base64, +33 % en el
 *  structured clone) se HOISTEAN a Blobs nativos del slot y salen de la
 *  copia persistida del acta. Reglas:
 *  · String presente → se convierte; fallo de parseo → el string SE QUEDA
 *    (jamás perder la foto) — salvo cleanup (abajo), que manda sobre todo.
 *  · Cleanup (§3): ENVIADA → fotoOriginal FUERA (blob Y string —
 *    «fotoOriginal = null» literal del plan; libera 2.4–16.9 MB/acta).
 *    fotoProcesada SE CONSERVA (REVISIÓN muestra la enviada).
 *  · Actas sin fotos (PENDIENTE de análisis, RECHAZADA temprana) → slot
 *    sin Blobs, sin cambios de forma. */
function compactarActa(acta: Documento): SlotActa {
  let fotoOriginalBlob: Blob | undefined;
  let fotoProcesadaBlob: Blob | undefined;
  let fotoOriginal: string | undefined = acta.fotoOriginal;
  let fotoProcesada: string | undefined = acta.fotoProcesada;
  if (fotoOriginal) {
    const blob = dataUrlABlob(fotoOriginal);
    if (blob) {
      fotoOriginalBlob = blob;
      fotoOriginal = undefined; // sale del acta — duerme como Blob
    }
  }
  if (fotoProcesada) {
    const blob = dataUrlABlob(fotoProcesada);
    if (blob) {
      fotoProcesadaBlob = blob;
      fotoProcesada = undefined; // ídem
    }
  }
  if (desenlaceSinOriginal(acta)) {
    // Cleanup §3: el desenlace ya no necesita la ORIGINAL (blob o string
    // que fuera — «fotoOriginal = null» del plan). Masiva solo baja el
    // Blob (M-e68-2); aquí el string también sale porque el cleanup es el
    // ÚNICO punto donde soltarlo es seguro y explícito.
    fotoOriginalBlob = undefined;
    fotoOriginal = undefined;
  }
  const actaCompacta: Documento = { ...acta };
  if (fotoOriginal) actaCompacta.fotoOriginal = fotoOriginal;
  else delete actaCompacta.fotoOriginal;
  if (fotoProcesada) actaCompacta.fotoProcesada = fotoProcesada;
  else delete actaCompacta.fotoProcesada;
  const slot: SlotActa = { acta: actaCompacta };
  if (fotoOriginalBlob) slot.fotoOriginalBlob = fotoOriginalBlob;
  if (fotoProcesadaBlob) slot.fotoProcesadaBlob = fotoProcesadaBlob;
  // §4 — observabilidad: bytes REALES que duermen en IDB (Blob.size = el
  // monitor de IDB deja de reportar len×4/3 del base64). Solo con foto.
  if (slot.fotoOriginalBlob || slot.fotoProcesadaBlob || fotoOriginal || fotoProcesada) {
    logger.info("[tamiz] memoria acta", {
      statusActa: acta.status,
      fuente: acta.fuente ?? null,
      fotoOriginalBytes: slot.fotoOriginalBlob?.size ?? 0,
      fotoProcesadaBytes: slot.fotoProcesadaBlob?.size ?? 0,
      originalLiberada: !slot.fotoOriginalBlob && !fotoOriginal && desenlaceSinOriginal(acta),
    });
  }
  return slot;
}

/** e69 — MATERIALIZAR al leer: reconstruye las dataURLs del acta desde los
 *  Blobs (contrato Documento en RAM INTACTO — REVISIÓN/recorte/UI las consumen
 *  como siempre). Fallo del FileReader → el campo queda ausente (guards
 *  existentes degradan honesto — jamás inventar). */
async function materializarActa(slot: SlotActa): Promise<Documento> {
  const acta = slot.acta;
  const necesitaOriginal = !acta.fotoOriginal && slot.fotoOriginalBlob;
  const necesitaProcesada = !acta.fotoProcesada && slot.fotoProcesadaBlob;
  if (!necesitaOriginal && !necesitaProcesada) return acta;
  const [fotoOriginal, fotoProcesada] = await Promise.all([
    necesitaOriginal ? blobADataUrl(slot.fotoOriginalBlob as Blob) : Promise.resolve(null),
    necesitaProcesada ? blobADataUrl(slot.fotoProcesadaBlob as Blob) : Promise.resolve(null),
  ]);
  return {
    ...acta,
    ...(fotoOriginal ? { fotoOriginal } : {}),
    ...(fotoProcesada ? { fotoProcesada } : {}),
  };
}

/** Slot del acta en REVISIÓN (null = limpiar el slot). e69: el acta real
 *  se compacta ANTES del put (dataURLs → Blobs — ver compactarActa). */
export async function guardarActaEnRevision(acta: Documento | null): Promise<void> {
  try {
    const db = await abrirJornada();
    const tx = db.transaction(STORE_ACTA, "readwrite");
    tx.objectStore(STORE_ACTA).put(acta ? compactarActa(acta) : null, KEY_ACTA);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IDB_ACTA_GUARDAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_ACTA_GUARDAR_ABORTADA"));
    });
  } catch (err) {
    // §6.10 — idem guardarJornada: sin slot persistido la REVISIÓN no se
    // restaura, y un QuotaExceededError (las fotos son MB) sale por callback.
    notificarFallo("acta", err);
  }
}

/**
 * F4-002 (auditoría): la mitad lectora del slot en-revisión, CABLEADA. El
 * store (`arrancarJornada`) la llama al arrancar y recupera `documentoActual` +
 * vista «revision» si hay acta en el slot: la escritura por edición de
 * `guardarActaEnRevision` (store/edicion.ts) deja de ser write-only de MB
 * que nadie lee — es la persistencia de crash de la REVISIÓN que ahora sí
 * restaura. El dueño puede cerrar la mitad contraria (no restaurar) borrando
 * esta llamada y el slot se limpia solo en `reiniciarJornada`.
 */
export async function leerActaEnRevision(): Promise<Documento | null> {
  try {
    const db = await abrirJornada();
    // Misma migración que cargarJornada: el slot «acta» de la legada debe
    // estar en la nueva ANTES de leerlo (arrancarJornada lee estado → slot).
    await migrarBaseLegada(db);
    const registro = await pedir<SlotActa | Documento | null>(
      db.transaction(STORE_ACTA, "readonly").objectStore(STORE_ACTA).get(KEY_ACTA),
      "IDB_ACTA_LEER",
    );
    if (!registro) return null;
    // Compat pre-e69: registro con dataURLs String dentro del acta (formato
    // anterior) pasa TAL CUAL — el suscriptor del store re-persiste por
    // referencia y su próximo write lo compacta (mismo criterio §2.1 del
    // plan e68: normalizar solo al leer, migración en caliente aparte).
    if (esSlotActa(registro)) return await materializarActa(registro);
    return registro;
  } catch {
    // slot ilegible o IDB caído: nada que restaurar — la REVISIÓN arranca vacía
    return null;
  }
}

// ---------- GUARDAR CRUDA (fase 2 — store «crudas») ----------
/**
 * Registro liviano de una foto ORIGINAL archivada SIN verificación (botón
 * GUARDAR CRUDA — rechazos consecutivos ≥ 2 con auto-recorte sospechoso).
 * La foto duerme como Blob nativo (mismo patrón e68/e69 — dataUrlABlob arriba;
 * si el parseo falla el registro NO se escribe: jamás una cruda sin foto).
 * `null` = fallo (cuota / IDB caída — ya notificado por el callback §6.10).
 */
 interface CrudaGuardada {
  id: number;
  titulo: string;
  hora: string | null;
  hashSha256?: string;
  score: number;
}

export async function guardarCrudaEnIdb(entrada: {
  fotoOriginalDataUrl: string;
  titulo: string;
  hora: string | null;
  hashSha256?: string;
  score: number;
}): Promise<CrudaGuardada | null> {
  try {
    const blob = dataUrlABlob(entrada.fotoOriginalDataUrl);
    if (!blob) return null;
    const db = await abrirJornada();
    const tx = db.transaction(STORE_CRUDAS, "readwrite");
    const store = tx.objectStore(STORE_CRUDAS);
    const req = store.put({
      foto: blob,
      titulo: entrada.titulo,
      hora: entrada.hora,
      hashSha256: entrada.hashSha256,
      score: entrada.score,
    });
    const id = await new Promise<IDBValidKey>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IDB_CRUDA_GUARDAR"));
    });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IDB_CRUDA_GUARDAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_CRUDA_GUARDAR_ABORTADA"));
    });
    return {
      id: Number(id),
      titulo: entrada.titulo,
      hora: entrada.hora,
      hashSha256: entrada.hashSha256,
      score: entrada.score,
    };
  } catch (err) {
    // §6.10 — las fotos son MB: un QuotaExceededError sale por el callback.
    notificarFallo("acta", err);
    return null;
  }
}

/**
 * F4-001 (auditoría): ruta de BORRADO para el store «crudas» — las fotos
 * originales archivadas sin verificación no tenían ninguna salida. La llama
 * `reiniciarJornada` (store/index.ts) junto al resto de vaciados: derecho al
 * olvido local completo. Devuelve cuántos registros había; fallo de IDB
 * sale por el callback §6.10 y devuelve 0 (no tumba el reinicio).
 */
export async function borrarCrudasDeIdb(): Promise<number> {
  try {
    const db = await abrirJornada();
    const total = await pedir<number>(
      db.transaction(STORE_CRUDAS, "readonly").objectStore(STORE_CRUDAS).count(),
      "IDB_CRUDAS_CONTAR",
    );
    if (total === 0) return 0;
    const tx = db.transaction(STORE_CRUDAS, "readwrite");
    tx.objectStore(STORE_CRUDAS).clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IDB_CRUDAS_BORRAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_CRUDAS_BORRAR_ABORTADA"));
    });
    return total;
  } catch (err) {
    notificarFallo("acta", err);
    return 0;
  }
}

// ---------- DOCUMENTOS ACEPTADOS (v3 — store «documentos») ----------
/**
 * v2.7.0 — registro DURABLE de un documento ACEPTADO (guardado automático o
 * «aceptar y guardar»): el acta sin dataURLs de fotos completas + el JPEG del
 * libro de PDF como Blob. Es lo que permite que la evidencia sobreviva a
 * recargar (el pdfLibro en RAM es FIFO 30 y muere con la pestaña). Los crops
 * del molde SÍ viajan dentro del acta: son la prueba documental del veredicto.
 */
export interface DocumentoGuardado {
  id: string;
  /** ms epoch — orden de retención (índice «ts»). */
  ts: number;
  titulo: string;
  /** Estado de la fila de historial (GUARDADO_LOCAL / REVISION_HUMANA / …). */
  estado: string;
  /** Veredicto del acta al guardarse (ENVIADA / DATOS_FALTANTES / …). */
  veredicto: EstadoDocumento | null;
  score: number | null;
  hora: string | null;
  acta: Omit<Documento, "fotoOriginal" | "fotoProcesada">;
  /** JPEG del libro de PDF (Blob nativo — structured clone barato). */
  imagen?: Blob;
}

/** Techo de documentos durables (mismo orden que TOPE_HISTORIAL: los más
 *  viejos por `ts` salen primero; el historial visible no se toca). */
export const TOPE_DOCUMENTOS = 200;

/**
 * Escribe (o reemplaza por id) un documento durable y poda los más viejos
 * por encima de TOPE_DOCUMENTOS. Devuelve false si no se pudo (IDB caída /
 * cuota — ya notificado por el callback §6.10): el llamador NO debe romper
 * el flujo de envío por esto. `imagenDataUrl` se convierte a Blob en ESTA
 * frontera; si no parsea, el registro se escribe sin imagen (el acta sigue).
 */
export async function guardarDocumentoEnIdb(entrada: {
  id: string;
  titulo: string;
  estado: string;
  veredicto: EstadoDocumento | null;
  score: number | null;
  hora: string | null;
  acta: Documento;
  imagenDataUrl?: string | null;
}): Promise<boolean> {
  try {
    const { fotoOriginal: _o, fotoProcesada: _p, ...actaSinFotos } = entrada.acta;
    const imagen = entrada.imagenDataUrl ? dataUrlABlob(entrada.imagenDataUrl) : null;
    const registro: DocumentoGuardado = {
      id: entrada.id,
      ts: Date.now(),
      titulo: entrada.titulo,
      estado: entrada.estado,
      veredicto: entrada.veredicto,
      score: entrada.score,
      hora: entrada.hora,
      acta: actaSinFotos,
      ...(imagen ? { imagen } : {}),
    };
    const db = await abrirJornada();
    const tx = db.transaction(STORE_DOCUMENTOS, "readwrite");
    tx.objectStore(STORE_DOCUMENTOS).put(registro);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IDB_DOCUMENTO_GUARDAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_DOCUMENTO_GUARDAR_ABORTADA"));
    });
    await podarDocumentos(db);
    return true;
  } catch (err) {
    notificarFallo("acta", err);
    return false;
  }
}

/** Retención: borra los registros más viejos por índice `ts` cuando el store
 *  excede TOPE_DOCUMENTOS. Best-effort: un fallo aquí no invalida el write. */
async function podarDocumentos(db: IDBDatabase): Promise<void> {
  try {
    const total = await pedir<number>(
      db.transaction(STORE_DOCUMENTOS, "readonly").objectStore(STORE_DOCUMENTOS).count(),
      "IDB_DOCUMENTOS_CONTAR",
    );
    let sobran = total - TOPE_DOCUMENTOS;
    if (sobran <= 0) return;
    const tx = db.transaction(STORE_DOCUMENTOS, "readwrite");
    const indice = tx.objectStore(STORE_DOCUMENTOS).index("ts");
    await new Promise<void>((resolve, reject) => {
      const cursor = indice.openCursor();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c || sobran <= 0) {
          resolve();
          return;
        }
        c.delete();
        sobran -= 1;
        c.continue();
      };
      cursor.onerror = () => reject(cursor.error ?? new Error("IDB_DOCUMENTOS_PODAR"));
      tx.onerror = () => reject(tx.error ?? new Error("IDB_DOCUMENTOS_PODAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_DOCUMENTOS_PODAR_ABORTADA"));
    });
  } catch (err) {
    notificarFallo("acta", err);
  }
}

export interface DocumentoGuardadoLeido extends DocumentoGuardado {
  /** JPEG materializado a dataURL (null = sin imagen o FileReader caído). */
  foto: string | null;
}

/**
 * Lee los documentos durables más RECIENTES (índice `ts`, dirección prev) y
 * materializa su imagen a dataURL para rehidratar el libro de PDF al
 * arrancar. Orden: más nuevo primero (el mismo que pinta el libro).
 */
export async function leerDocumentosGuardados(
  limite = 30,
): Promise<DocumentoGuardadoLeido[]> {
  try {
    const db = await abrirJornada();
    const registros = await new Promise<DocumentoGuardado[]>((resolve, reject) => {
      const leidos: DocumentoGuardado[] = [];
      const tx = db.transaction(STORE_DOCUMENTOS, "readonly");
      const cursor = tx.objectStore(STORE_DOCUMENTOS).index("ts").openCursor(null, "prev");
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c || leidos.length >= limite) {
          resolve(leidos);
          return;
        }
        leidos.push(c.value as DocumentoGuardado);
        c.continue();
      };
      cursor.onerror = () => reject(cursor.error ?? new Error("IDB_DOCUMENTOS_LEER"));
    });
    return await Promise.all(
      registros.map(async (r) => ({
        ...r,
        foto: r.imagen ? await blobADataUrl(r.imagen) : null,
      })),
    );
  } catch {
    return []; // sin documentos durables legibles: el libro arranca vacío
  }
}

/** Derecho al olvido local: vacía «documentos» (lo llama reiniciarJornada).
 *  Devuelve cuántos había; fallo → 0 sin tumbar el reinicio. */
export async function borrarDocumentosDeIdb(): Promise<number> {
  try {
    const db = await abrirJornada();
    const total = await pedir<number>(
      db.transaction(STORE_DOCUMENTOS, "readonly").objectStore(STORE_DOCUMENTOS).count(),
      "IDB_DOCUMENTOS_CONTAR",
    );
    if (total === 0) return 0;
    const tx = db.transaction(STORE_DOCUMENTOS, "readwrite");
    tx.objectStore(STORE_DOCUMENTOS).clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IDB_DOCUMENTOS_BORRAR"));
      tx.onabort = () => reject(tx.error ?? new Error("IDB_DOCUMENTOS_BORRAR_ABORTADA"));
    });
    return total;
  } catch (err) {
    notificarFallo("acta", err);
    return 0;
  }
}
