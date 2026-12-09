"use client";

/**
 * PLANTILLAS (mock del mantenedor, 2026-11-16) — reconstrucción de la vista
 * RESUMEN según el mock:
 *
 *  · Cabecera: «PLANTILLAS» + chip MODO LOCAL (+ tuerca de diagnóstico).
 *  · Tarjeta CARGAR MOLDE .JSON (borde punteado): input de archivo REAL con
 *    drag & drop + ruta PEGAR (el JSON de un chat de IA se pega directo, sin
 *    pasar por el gestor de archivos del celular) + descarga de la GUÍA
 *    (public/guia/molde-universal-chat.md) para que un chat externo arme el
 *    molde con 2 fotos — ambas entradas pasan por la MISMA puerta que
 *    PanelMoldes retirado (inventario P1): la puerta de carga es
 *    registrarMolde (importarMoldeDesdeTexto → activarMolde en el registry +
 *    guardado en IndexedDB); los metadatos (nombre, tamaño, fecha) quedan en
 *    localStorage.
 *  · MOLDE VINCULADO AL DISPOSITIVO: la plantilla ACTIVA leída del registry
 *    (el mismo molde que ejecuta el pipeline) o la base integrada, con chips
 *    de estado, tamaño en caché, PREVIEW (campos reales de la plantilla) y
 *    tipos de campo presentes. Acciones: REEMPLAZAR .JSON · ELIMINAR · PROBAR.
 *  · AJUSTES DE SISTEMA (colapsado al pie): puente a supervisión + reiniciar
 *    jornada — la operativa del mantenedor sale del flujo visual del mock
 *    pero NO se pierde.
 *
 * DATOS HONESTOS: los conteos del preview salen de construirChecklist() con
 * un acta mínima (SOLO para LISTAR los campos que la plantilla define — los
 * estados por documento viven en REVISIÓN). Nada de cifras decorativas.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Documento } from "@/lib/documento/fachada";
import { useDocumentoStore } from "@/lib/documento/store";
import { downloadBlob, nombrePdf, pdfConsolidadoDeActas, type DocPdf } from "@/lib/documento/core/pdf-export";
import { construirChecklist } from "@/lib/documento/checklist";
// KIT puente-supervision-v1 (§7): tarjeta del puente al panel de
// supervisión — estado del singleton + sincronización manual inline.
import type { EstadoPuente } from "@/lib/documento/puente/tipos";
import {
  estadoPuente,
  sincronizarAhora,
  hubEnUso,
  esOrigenLocal,
  fijarHubLocal,
} from "@/lib/documento/puente/envio";
import { DocLineIcon, StitchDocIcon } from "../icons";
import { importarMoldeDesdeTexto } from "@/lib/documento/molde/importar";
import { activarMolde, desactivarMolde, moldeActivo } from "@/lib/documento/molde/registry";
import {
  borrarMolde,
  guardarMolde,
  listarMoldes,
  mismoPapel,
  type GuardadoMolde,
} from "@/lib/documento/molde/almacen";
import { resumenBiblioteca, type FilaBiblioteca } from "@/lib/documento/molde/biblioteca";
import { BibliotecaMoldes } from "./BibliotecaMoldes";
import type { MoldeUniversal } from "@molde-suite/scanner-core/molde/universal-types";
import { rutaPublica } from "@/lib/rutas";

/** Registro LOCAL del molde personalizado (localStorage del dispositivo). */
interface MoldeLocal {
  nombre: string;
  tamanoKb: number;
  fecha: string;
}

const CLAVE_MOLDE = "tamiz-molde-local";

function leerMoldeLocal(): MoldeLocal | null {
  try {
    const crudo = window.localStorage.getItem(CLAVE_MOLDE);
    if (!crudo) return null;
    const parseado = JSON.parse(crudo) as MoldeLocal;
    if (typeof parseado?.nombre !== "string") return null;
    return parseado;
  } catch {
    return null;
  }
}

export function ResumenView() {
  const navegar = useDocumentoStore((s) => s.navegar);
  const reiniciarJornada = useDocumentoStore((s) => s.reiniciarJornada);
  const [reiniciarArmado, setReiniciarArmado] = useState(false);
  const pdfLibro = useDocumentoStore((s2) => s2.pdfLibro);
  const [pdfEnVuelo, setPdfEnVuelo] = useState(false);
  // Bloque 2.6 — exportar la SESIÓN a PDF multipágina (una página por
  // documento del libro; jspdf, sin ZIP).
  const exportarPdf = () => {
    if (pdfLibro.length === 0 || pdfEnVuelo) return;
    setPdfEnVuelo(true);
    try {
      const docs: DocPdf[] = pdfLibro.map((e) => ({
        titulo: e.titulo, estado: e.estado, score: e.score, foto: e.foto, hora: e.hora,
      }));
      downloadBlob(pdfConsolidadoDeActas(docs), nombrePdf(docs.length, "documentos-tamiz"));
    } finally {
      setPdfEnVuelo(false);
    }
  };

  // Molde personalizado registrado en el dispositivo (REAL: localStorage).
  const [moldeLocal, setMoldeLocal] = useState<MoldeLocal | null>(null);
  const [feedbackMolde, setFeedbackMolde] = useState<string | null>(null);
  const [textoPegadoMold, setTextoPegadoMold] = useState("");
  const inputArchivo = useRef<HTMLInputElement>(null);
  // BIBLIOTECA del dispositivo (IndexedDB): filas crudas + aviso/error de las
  // acciones. `activoVivo` es el snapshot del registry (no es reactivo): se
  // re-lee tras guardar/activar/eliminar.
  const [crudas, setCrudas] = useState<GuardadoMolde[]>([]);
  const [bibliotecaCargando, setBibliotecaCargando] = useState(true);
  const [bibliotecaAviso, setBibliotecaAviso] = useState<string | null>(null);
  const [bibliotecaError, setBibliotecaError] = useState<string | null>(null);
  const [activoVivo, setActivoVivo] = useState<MoldeUniversal | null>(null);

  const refrescarBiblioteca = useCallback(async (): Promise<void> => {
    setBibliotecaCargando(true);
    setCrudas(await listarMoldes());
    setBibliotecaCargando(false);
  }, []);

  useEffect(() => {
    void refrescarBiblioteca();
  }, [refrescarBiblioteca]);

  // AJUSTES DE SISTEMA (colapsado al pie del mock).
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);

  // KIT puente-supervision-v1 (§7): estado del puente leído del
  // singleton (snapshot COPIA) + cola pendiente real + feedback inline del
  // botón (sin modales ni toasts — D2 del redesign).
  const [puenteEstado, setPuenteEstado] = useState<EstadoPuente | null>(null);
  const [puenteSincronizando, setPuenteSincronizando] = useState(false);
  const [puenteFeedback, setPuenteFeedback] = useState<string | null>(null);
  // E2E LOCAL — el flujo celular → computador del mismo equipo. Solo aparece
  // en red local, nunca en la demo pública.
  const [enRedLocal, setEnRedLocal] = useState(false);
  const [hubUsado, setHubUsado] = useState<string | null>(null);

  useEffect(() => {
    try {
      setMoldeLocal(leerMoldeLocal());
      setActivoVivo(moldeActivo());
      setEnRedLocal(esOrigenLocal());
      setHubUsado(hubEnUso());
      setPuenteEstado(estadoPuente());
    } catch {
      /* silencioso — la vista jamás rompe por almacenamiento bloqueado */
    }
  }, []);

  const apuntarHubLocal = () => {
    const origen = window.location.origin;
    const nuevo = fijarHubLocal(hubUsado !== origen);
    setHubUsado(nuevo ?? origen);
    setPuenteFeedback(
      nuevo === null
        ? "El navegador bloqueó el almacenamiento: el hub no se pudo cambiar."
        : nuevo === origen
          ? "Puente apuntando a este equipo. Los documentos llegan al panel en /supervision."
          : "Puente devuelto al hub de producción."
    );
  };

  const sincronizarPuente = async (): Promise<void> => {
    if (puenteSincronizando) return; // un ciclo a la vez (debounce del kit)
    setPuenteSincronizando(true);
    setPuenteFeedback("Sincronizando…");
    try {
      const resumen = await sincronizarAhora();
      setPuenteFeedback(resumen.detalle);
      setPuenteEstado(estadoPuente());
    } catch {
      // el fallo ya sube a la tarjeta del puente como feedback visible
      setPuenteFeedback("Error: no se pudo sincronizar");
    } finally {
      setPuenteSincronizando(false);
    }
  };

  useEffect(() => {
    if (!reiniciarArmado) return;
    const t = window.setTimeout(() => setReiniciarArmado(false), 4000);
    return () => window.clearTimeout(t);
  }, [reiniciarArmado]);

  const origenEquipo = typeof window === "undefined" ? "" : window.location.origin;
  const hubEsLocal = hubUsado === origenEquipo;

  // ── PREVIEW de la plantilla ACTIVA (REAL): si hay molde universal activo
  // (registry, misma fuente que usa el pipeline) el preview lista SUS campos
  // agrupados; si no, los grupos de la plantilla base documento. Antes se llamaba
  // siempre a construirChecklist({} as Documento) y el panel mentía con un molde
  // importado activo.
  const previewMolde = useMemo(() => {
    const activo = activoVivo;
    if (activo) {
      const porGrupo = new Map<string, number>();
      for (const c of activo.campos) {
        const g = (c.grupo ?? "").trim() || "Campos";
        porGrupo.set(g, (porGrupo.get(g) ?? 0) + 1);
      }
      return {
        custom: true,
        nombre: activo.nombre,
        version: activo.version,
        grupos: Array.from(porGrupo, ([titulo, total]) => ({ titulo, total })),
        obligatorios: activo.campos.filter((c) => c.obligatorio).length,
        opcionales: activo.campos.filter((c) => !c.obligatorio).length,
      };
    }
    const pl = construirChecklist({} as Documento);
    const grupos = pl.grupos.map((g) => ({ titulo: g.titulo, total: g.items.length }));
    const totalVerificaciones = grupos.reduce((n, g) => n + g.total, 0);
    const obligatorios = grupos
      .filter((g) => g.titulo === "Huellas / Firmas" || g.titulo === "Campos Obligatorios")
      .reduce((n, g) => n + g.total, 0);
    return {
      custom: false,
      nombre: null as string | null,
      version: null as string | null,
      grupos,
      obligatorios,
      opcionales: totalVerificaciones - obligatorios,
    };
  }, [activoVivo]);
  const previewPlantilla = previewMolde.grupos;
  const obligatorios = previewMolde.obligatorios;
  const opcionales = previewMolde.opcionales;

  const resumen = useMemo(() => resumenBiblioteca(crudas, activoVivo), [crudas, activoVivo]);
  const activos = resumen.filter((f) => f.activo).length;
  const filaActiva = resumen.find((f) => f.activo) ?? null;
  // Fallback honesto al registro legacy si la fila de IndexedDB no existe.
  const nombreActivo =
    filaActiva?.nombre ??
    (moldeLocal ? moldeLocal.nombre.replace(/\.json$/i, "") : previewMolde.nombre);
  const kbActivo = filaActiva?.tamanoKb ?? moldeLocal?.tamanoKb ?? null;
  const fechaActiva = filaActiva?.fechaCorta ?? moldeLocal?.fecha ?? null;

  // ── Carga del molde personalizado: la misma puerta que tenía PanelMoldes
  // (retirado, inventario P1) — registrarMolde abajo.
  // (importarMoldeDesdeTexto valida el sobre/checksum del contrato). Antes
  // solo se guardaba nombre/tamaño/fecha en localStorage y el JSON se
  // descartaba: el motor nunca veía el molde y Tamiz seguía en la base documento.
  // El texto puede venir de un archivo .json o PEGADO desde un chat de IA —
  // mismo camino, mismos rechazos, mismo registro en el dispositivo.
  const registrarMolde = async (
    texto: string,
    nombreArchivo: string,
    tamanoKb: number,
  ): Promise<boolean> => {
    try {
      const r = await importarMoldeDesdeTexto(texto);
      if (!r.ok) {
        setFeedbackMolde(`Molde rechazado: ${r.errores.join(" · ")}`);
        return false;
      }
      const act = activarMolde(r.molde);
      if (!act.ok) {
        setFeedbackMolde(`Molde inválido: ${act.errores.join(" · ")}`);
        return false;
      }
      await guardarMolde(
        { ...r.molde, meta: { ...r.molde.meta, origen: 'operador' as const } },
        r.checksum,
      );
      const registro: MoldeLocal = {
        nombre: nombreArchivo,
        tamanoKb: Math.max(0.1, Math.round(tamanoKb * 10) / 10),
        fecha: new Date().toLocaleString("es-CO"),
      };
      window.localStorage.setItem(CLAVE_MOLDE, JSON.stringify(registro));
      setMoldeLocal(registro);
      setActivoVivo(moldeActivo());
      void refrescarBiblioteca();
      const avisos = r.avisos.length > 0 ? ` Avisos: ${r.avisos.join(" · ")}` : "";
      setFeedbackMolde(`MOLDE ACTIVO: ${act.nombre} (${registro.tamanoKb} KB).${avisos}`);
      return true;
    } catch (err) {
      setFeedbackMolde(`No se pudo cargar el molde: ${(err as Error).message}`);
      return false;
    }
  };

  const registrarArchivo = async (file: File): Promise<void> => {
    if (!file.name.toLowerCase().endsWith(".json")) {
      setFeedbackMolde("Archivo inválido: se espera un .json de definición.");
      return;
    }
    await registrarMolde(await file.text(), file.name, file.size / 1024);
  };

  const registrarPegado = async (): Promise<void> => {
    const texto = textoPegadoMold.trim();
    if (!texto) return;
    const kb = new TextEncoder().encode(texto).length / 1024;
    const ok = await registrarMolde(texto, "JSON pegado", kb);
    if (ok) setTextoPegadoMold("");
  };

  // ELIMINAR real: borra del dispositivo todas las filas del mismo PAPEL que el
  // activo (la biblioteca absorbe duplicados, pero el borrado se defiende) y
  // desactiva el registry.
  const eliminarMolde = async (): Promise<void> => {
    const activo = moldeActivo();
    if (activo) {
      for (const g of crudas) {
        if (mismoPapel(g.json, activo)) {
          try {
            await borrarMolde(g.id);
          } catch {
            /* fila ya ausente: el resultado visible es el mismo */
          }
        }
      }
    }
    desactivarMolde();
    try {
      window.localStorage.removeItem(CLAVE_MOLDE);
    } catch {
      /* sin almacenamiento no hay molde que quitar */
    }
    setMoldeLocal(null);
    setActivoVivo(null);
    setBibliotecaAviso(null);
    setFeedbackMolde("Molde eliminado del dispositivo. Activo: plantilla base integrada.");
    await refrescarBiblioteca();
  };

  const activarDesdeBiblioteca = (fila: FilaBiblioteca): void => {
    const molde = crudas.find((g) => g.id === fila.id)?.json;
    if (!molde) {
      setBibliotecaError("Ese molde ya no está en el dispositivo: recarga la lista.");
      return;
    }
    const r = activarMolde(molde);
    if (!r.ok) {
      setBibliotecaError(`Molde inválido: ${r.errores.join(" · ")}`);
      return;
    }
    setBibliotecaError(null);
    setBibliotecaAviso(`ACTIVO: ${molde.nombre} v${molde.version}.`);
    setActivoVivo(moldeActivo());
    void refrescarBiblioteca();
  };

  const eliminarDeBiblioteca = async (fila: FilaBiblioteca): Promise<void> => {
    const cruda = crudas.find((g) => g.id === fila.id);
    const activo = moldeActivo();
    const eraActivo = !!cruda && activo !== null && mismoPapel(cruda.json, activo);
    try {
      await borrarMolde(fila.id);
    } catch (err) {
      setBibliotecaError(`No se pudo borrar: ${(err as Error).message}`);
      return;
    }
    setBibliotecaError(null);
    if (eraActivo) {
      desactivarMolde();
      try {
        window.localStorage.removeItem(CLAVE_MOLDE);
      } catch {
        /* sin almacenamiento no hay molde que quitar */
      }
      setMoldeLocal(null);
      setActivoVivo(null);
      setBibliotecaAviso(`ELIMINADO: ${fila.nombre}. Activo: plantilla base integrada.`);
    } else {
      setBibliotecaAviso(`ELIMINADO: ${fila.nombre} (${fila.version}).`);
    }
    await refrescarBiblioteca();
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto thin-scroll bg-ink-1 flex flex-col">
      <header className="sticky top-0 z-40 w-full bg-ink-1/92 backdrop-blur-xl border-b border-linea/80 px-4 h-14 shrink-0 shadow-xs">
        <div className="max-w-md lg:max-w-2xl mx-auto w-full h-full flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <StitchDocIcon className="w-4 h-4 text-marca shrink-0" />
            <h1 className="text-s5 font-bold tracking-widest text-marca uppercase truncate">
              PLANTILLAS
            </h1>
          </div>
          <span className="text-s2 font-bold text-tinta-1 bg-ink-2/60 px-2 py-1 rounded-md border border-linea-dim/60 uppercase tracking-wider whitespace-nowrap shrink-0">
            MODO LOCAL
          </span>
        </div>
      </header>

      <div className="flex-grow flex flex-col gap-4 px-4 pt-4 pb-8 max-w-md lg:max-w-2xl mx-auto w-full">
        {/* ── CARGAR MOLDE .JSON (mock: borde punteado + botón verde). */}
        <section
          className="rounded-2xl border-2 border-dashed border-linea-dim bg-ink-2/60 p-5 flex flex-col items-center gap-3 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) void registrarArchivo(file);
          }}
        >
          <span className="w-14 h-14 rounded-xl bg-marca/15 border border-marca/40 text-marca flex items-center justify-center">
            <StitchDocIcon className="w-6 h-6" />
          </span>
          <h2 className="text-s5 font-bold tracking-wider text-white uppercase">
            Cargar Molde .JSON
          </h2>
          <p className="text-s3 text-tinta-2 leading-relaxed">
            Arrastra o selecciona el archivo de definición (.json)
          </p>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-linea-dim bg-ink-1 text-s1 font-bold text-tinta-2 uppercase tracking-wider">
            <DocLineIcon className="w-3 h-3" />
            Almacenamiento local en dispositivo
          </span>
          <button
            type="button"
            onClick={() => inputArchivo.current?.click()}
            className="mt-1 px-5 py-2.5 rounded-lg bg-marca text-ok-tinta text-s3 font-bold uppercase tracking-wider shadow-[0_2px_14px_color-mix(in srgb, var(--color-marca) 35%, transparent)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer min-h-[44px]"
          >
            Seleccionar archivo local
          </button>
          <input
            ref={inputArchivo}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Seleccionar archivo de molde .json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void registrarArchivo(file);
              e.target.value = ""; // permite re-cargar el mismo archivo
            }}
          />
          {/* Guía descargable: la persona la lleva a su chat de IA junto con
              DOS fotos del mismo documento; el chat pregunta qué campos son
              obligatorios y devuelve el .molde.json para cargar aquí. */}
          <a
            href={rutaPublica("/guia/molde-universal-chat.md")}
            download="molde-universal-chat.md"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-linea-dim bg-ink-1 text-s1 font-bold text-tinta-1 uppercase tracking-wider hover:border-marca/50 hover:text-marca transition min-h-[36px]"
          >
            <DocLineIcon className="w-3 h-3" />
            Descargar guía para el chat (.md)
          </a>
          <p className="text-s1 text-tinta-3 leading-relaxed">
            Pásale la guía + 2 fotos del mismo documento (datos distintos) a tu
            chat de IA. Te preguntará qué campos son obligatorios y devolverá el
            .molde.json para cargar aquí.
          </p>
          {/* Ruta PEGAR: el molde lo genera un chat de IA (Gemini, Copilot,
              Claude) a partir de una foto; en el celular copiar/pegar es más
              simple que salvar un archivo. Misma puerta de importación. */}
          <details className="w-full text-left">
            <summary className="cursor-pointer select-none text-center text-s2 font-bold text-tinta-2 uppercase tracking-wider hover:text-marca transition">
              o pega el JSON (generado por un chat de IA)
            </summary>
            <textarea
              value={textoPegadoMold}
              onChange={(e) => setTextoPegadoMold(e.target.value)}
              placeholder={'Pega aquí el JSON del molde: { "tipo": "universal", … }'}
              aria-label="Pegar JSON del molde"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              rows={6}
              className="mt-2 w-full rounded-lg border border-linea-dim bg-ink-1 p-2.5 font-mono text-s2 leading-relaxed text-tinta-1 placeholder:text-tinta-3 focus:border-marca/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void registrarPegado()}
              disabled={!textoPegadoMold.trim()}
              className="mt-1.5 w-full px-4 py-2.5 rounded-lg border border-marca/40 bg-marca/10 text-s2 font-bold text-marca uppercase tracking-wider hover:bg-marca/20 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer min-h-[44px]"
            >
              Usar JSON pegado
            </button>
          </details>
          {feedbackMolde && (
            <p
              role="status"
              className={`font-mono text-s2 leading-relaxed ${
                feedbackMolde.startsWith("MOLDE ACTIVO") ? "text-marca" : "text-alerta"
              }`}
            >
              {feedbackMolde}
            </p>
          )}
        </section>

        {/* ── MOLDE VINCULADO AL DISPOSITIVO (mock: sección + 1 ACTIVO). */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-s2 font-bold uppercase tracking-[0.14em] text-tinta-2">
            Molde vinculado al dispositivo
          </span>
          <span className="shrink-0 inline-flex items-center gap-1 text-s2 font-bold text-marca uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-marca" aria-hidden />
            {activos} {activos === 1 ? "ACTIVO" : "ACTIVOS"}
          </span>
        </div>

        <section className="bg-ink-2 border border-marca/30 rounded-2xl p-4 lg:p-5 flex flex-col gap-3 shadow-sm">
          {/* Chips de estado (mock: ACTIVO EN DISPOSITIVO · SCHEMA · COMPATIBLE). */}
          <div className="flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-marca/40 bg-marca/10 text-s1 font-bold text-marca uppercase tracking-wider">
              <span className="w-1 h-1 rounded-full bg-marca" aria-hidden />
              {previewMolde.custom ? "Molde personalizado" : "Activo en dispositivo"}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-linea-dim bg-ink-1 text-s1 font-bold text-tinta-1 uppercase tracking-wider">
              {previewMolde.version ? `Molde v${previewMolde.version}` : "Esquema base v1"}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-linea-dim bg-ink-1 text-s1 font-bold text-tinta-1 uppercase tracking-wider">
              ✓ Compatible motor OCR
            </span>
          </div>

          {/* Título + archivo. */}
          <div>
            <h2 className="text-s5 lg:text-s6 font-bold text-marca leading-snug">
              {previewMolde.custom
                ? nombreActivo ?? previewMolde.nombre
                : "Documento · Plantilla base integrada"}
            </h2>
            <p className="font-mono text-s2 text-tinta-3 mt-0.5 break-all">
              {previewMolde.custom
                ? filaActiva
                  ? `${filaActiva.documento} · guardado en este dispositivo`
                  : moldeLocal?.nombre ?? "molde activo · importado en este dispositivo"
                : "plantilla base · integrada en la app"}
            </p>
          </div>

          {/* Tamaño en caché (mock: fila interna). */}
          <div className="flex items-center justify-between rounded-lg bg-ink-1/70 border border-linea/80 px-3 py-2.5">
            <span className="text-s2 font-bold uppercase tracking-wider text-tinta-2">
              Tamaño en caché:
            </span>
            <span className="font-mono text-s3 font-bold text-white">
              {kbActivo !== null ? `${kbActivo} KB` : previewMolde.custom ? "JSON ACTIVO" : "INTEGRADA"}
            </span>
          </div>
          {fechaActiva && (
            <p className="font-mono text-s1 text-tinta-3 -mt-1.5">
              {filaActiva ? "Guardado" : "Registrado"}: {fechaActiva}
            </p>
          )}

          {/* Preview del molde (REAL: campos definidos por la plantilla). */}
          <div className="flex items-center gap-2 border-t border-linea/80 pt-3">
            <span className="w-4 h-4 rounded border border-marca/40 bg-marca/10 text-marca flex items-center justify-center font-mono text-s1 font-black shrink-0">
              ⚙
            </span>
            <span className="text-s2 font-bold text-white uppercase tracking-wide">
              Preview del molde
            </span>
            <span className="font-mono text-s2 font-bold text-marca ml-auto whitespace-nowrap">
              {obligatorios} OBLIGATORIOS / {opcionales} OPCIONALES
            </span>
          </div>
          <p className="text-s1 font-bold uppercase tracking-wider text-tinta-3">
            Campos que verifica la plantilla:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {previewPlantilla.map((g) => (
              <span
                key={g.titulo}
                className="px-2 py-1 rounded-md border border-linea-dim bg-ink-1 font-mono text-s1 font-bold text-tinta-1 uppercase tracking-wide"
              >
                {g.titulo} ({g.total})
              </span>
            ))}
          </div>

          {/* Acciones (mock: REEMPLAZAR · ELIMINAR · PROBAR). */}
          <div className="grid grid-cols-3 gap-2 border-t border-linea/80 pt-3">
            <button
              type="button"
              onClick={() => inputArchivo.current?.click()}
              className="px-2 py-2.5 rounded-lg border border-linea-dim bg-ink-1 text-s2 font-bold text-tinta-1 hover:border-marca/50 hover:text-marca uppercase tracking-wider transition cursor-pointer min-h-[40px]"
            >
              Reemplazar .JSON
            </button>
            <button
              type="button"
              onClick={() => void eliminarMolde()}
              disabled={!previewMolde.custom}
              aria-disabled={!previewMolde.custom}
              className="px-2 py-2.5 rounded-lg border border-rechazo/40 bg-ink-1 text-s2 font-bold text-rechazo hover:border-rechazo hover:bg-rechazo/10 uppercase tracking-wider transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed min-h-[40px]"
            >
              Eliminar
            </button>
            <button
              type="button"
              onClick={() => navegar("escanear")}
              className="px-2 py-2.5 rounded-lg bg-marca text-ok-tinta text-s2 font-bold uppercase tracking-wider shadow-[0_2px_12px_color-mix(in srgb, var(--color-marca) 30%, transparent)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer min-h-[40px]"
            >
              Probar
            </button>
          </div>
        </section>

        {/* ── BIBLIOTECA: todos los moldes guardados en el dispositivo (una
            tarjeta por PAPEL, con la versión real del molde). */}
        <BibliotecaMoldes
          filas={resumen}
          cargando={bibliotecaCargando}
          aviso={bibliotecaAviso}
          error={bibliotecaError}
          onActivar={activarDesdeBiblioteca}
          onEliminar={(fila) => void eliminarDeBiblioteca(fila)}
        />

        {/* ── AJUSTES DE SISTEMA (colapsado al pie — operativa del
            mantenedor: puente a supervisión + reiniciar jornada). */}
        <section className="rounded-2xl border border-linea bg-ink-2/60 overflow-hidden">
          <button
            type="button"
            onClick={() => setAjustesAbiertos((v) => !v)}
            aria-expanded={ajustesAbiertos}
            className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none text-left hover:bg-ink-3 transition-colors"
          >
            <span className="text-s2 font-bold uppercase tracking-[0.14em] text-tinta-2">
              Ajustes de sistema
            </span>
            <span className="flex items-center gap-2">
              <span
                className={`text-s1 font-bold uppercase ${
                  puenteEstado && !puenteEstado.activo ? "text-rechazo" : "text-marca"
                }`}
              >
                {puenteEstado ? (puenteEstado.activo ? "PUENTE ACTIVO" : "PUENTE DETENIDO") : "—"}
              </span>
              <span
                className={`font-mono text-s2 text-tinta-2 transition-transform duration-200 ${
                  ajustesAbiertos ? "rotate-180" : ""
                }`}
                aria-hidden
              >
                ▼
              </span>
            </span>
          </button>

          {ajustesAbiertos && (
            <div className="px-4 pb-4 flex flex-col gap-3 border-t border-linea/80 pt-3">
              {/* Puente a supervisión. */}
              <div className="flex flex-col gap-2.5">
                <p className="text-s4 text-tinta-2">
                  Envía los documentos ENVIADOS al panel de supervisión en vivo.
                </p>
                {hubUsado && (
                  <p className="text-s3 font-mono text-tinta-2 break-all">
                    hub: {hubUsado}
                  </p>
                )}
                <div className="text-s3 font-mono text-tinta-2 flex flex-col gap-1">
                  <span>
                    {puenteEstado?.enviadasOk ?? 0} enviadas
                    {puenteEstado?.ultimaSyncTs
                      ? ` · última ${new Date(puenteEstado.ultimaSyncTs).toLocaleTimeString()}`
                      : ""}
                  </span>
                  {puenteEstado?.ultimoError && (
                    <span className="text-alerta break-words">
                      Último error: {puenteEstado.ultimoError}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void sincronizarPuente();
                  }}
                  disabled={puenteSincronizando}
                  aria-label="Sincronizar ahora con el panel de supervisión"
                  className="w-full min-h-[44px] px-4 rounded-xl border text-s3 font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-wait border-marca/40 bg-ink-2 text-marca hover:border-marca hover:bg-marca/10"
                >
                  {puenteSincronizando ? "SINCRONIZANDO…" : "SINCRONIZAR AHORA"}
                </button>
                {enRedLocal && (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={apuntarHubLocal}
                      aria-pressed={hubEsLocal}
                      aria-label="Apuntar el puente al hub local de este equipo"
                      className="w-full min-h-[44px] px-4 rounded-xl border text-s3 font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer border-info/40 bg-ink-2 text-info hover:border-info hover:bg-info/10"
                    >
                      {hubEsLocal
                        ? "HUB LOCAL: ESTE EQUIPO · tocar para producción"
                        : "USAR HUB LOCAL (ESTE EQUIPO)"}
                    </button>
                    <a
                      href="/supervision/"
                      className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-linea-dim text-center text-s3 font-bold uppercase tracking-wider text-tinta-1 no-underline hover:border-tinta-3"
                    >
                      abrir panel de supervisión
                    </a>
                  </div>
                )}
                {puenteFeedback && (
                  <span className="text-s3 font-mono text-tinta-1">
                    {puenteFeedback}
                  </span>
                )}
              </div>

              {/* Bloque 2.6 — exportar la sesión a PDF multipágina. */}
              <button
                type="button"
                onClick={exportarPdf}
                disabled={pdfLibro.length === 0 || pdfEnVuelo}
                aria-label={`Exportar ${pdfLibro.length} documentos a PDF`}
                className="w-full min-h-[44px] px-4 rounded-xl border text-s3 font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer border-marca-oscura/60 bg-marca/10 text-marca hover:bg-marca/20 disabled:opacity-40"
              >
                {pdfEnVuelo
                  ? "GENERANDO PDF…"
                  : `EXPORTAR PDF${pdfLibro.length > 0 ? ` (${pdfLibro.length})` : ""}`}
              </button>

              {/* Reiniciar jornada. */}
              <button
                type="button"
                onClick={() => {
                  if (!reiniciarArmado) {
                    setReiniciarArmado(true);
                    return;
                  }
                  setReiniciarArmado(false);
                  void reiniciarJornada();
                }}
                aria-label={
                  reiniciarArmado
                    ? "Confirmar reiniciar la jornada completa"
                    : "Reiniciar la jornada completa"
                }
                className={`w-full min-h-[44px] px-4 rounded-xl border text-s3 font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer ${
                  reiniciarArmado
                    ? "border-rechazo text-rechazo bg-rechazo/15 shadow-sm shadow-rechazo/20"
                    : "border-linea bg-ink-2 text-tinta-2 hover:border-rechazo/50 hover:text-rechazo"
                }`}
              >
                {reiniciarArmado
                  ? "¿SEGURO? TOQUE DE NUEVO PARA REINICIAR JORNADA"
                  : "REINICIAR JORNADA"}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
