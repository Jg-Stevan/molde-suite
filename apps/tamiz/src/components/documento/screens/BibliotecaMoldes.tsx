"use client";

/**
 * BIBLIOTECA de moldes del dispositivo — tarjetas visuales (estilo Molde
 * Studio) con la versión REAL de cada molde guardado. Presentacional: no toca
 * IndexedDB ni el registry; todo pasa por `onActivar`/`onEliminar`, que en
 * ResumenView re-leen la biblioteca y refrescan `FilaBiblioteca[]`.
 *
 * ELIMINAR pide doble toque (sin confirm() nativo: rompe el flujo en campo y
 * bloquea el hilo). El estado armado se limpia solo tras 4 s.
 */

import { useEffect, useState } from "react";
import type { TipoCampo } from "@molde-suite/scanner-core/molde/universal-types";
import type { FilaBiblioteca } from "@/lib/documento/molde/biblioteca";

const ETIQUETA_TIPO: Record<TipoCampo, string> = {
  texto: "TEXTO",
  presencia: "PRESENCIA",
  firma: "FIRMA",
  checkbox: "CHECKBOX",
};

interface Props {
  filas: readonly FilaBiblioteca[];
  cargando: boolean;
  aviso: string | null;
  error: string | null;
  onActivar: (fila: FilaBiblioteca) => void;
  onEliminar: (fila: FilaBiblioteca) => void;
}

export function BibliotecaMoldes({ filas, cargando, aviso, error, onActivar, onEliminar }: Props) {
  const [armadoId, setArmadoId] = useState<string | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const activos = filas.filter((f) => f.activo).length;

  useEffect(() => {
    if (armadoId === null) return;
    const t = window.setTimeout(() => setArmadoId(null), 4000);
    return () => window.clearTimeout(t);
  }, [armadoId]);

  const pedirEliminar = (fila: FilaBiblioteca): void => {
    if (armadoId === fila.id) {
      setArmadoId(null);
      onEliminar(fila);
      return;
    }
    setArmadoId(fila.id);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-s2 font-bold uppercase tracking-[0.14em] text-tinta-2">
          Moldes en este dispositivo
        </span>
        <span className="shrink-0 inline-flex items-center gap-1 text-s2 font-bold text-marca uppercase tracking-wider">
          <span className="w-1.5 h-1.5 rounded-full bg-marca" aria-hidden />
          {activos} ACTIVO
        </span>
      </div>

      {aviso && (
        <p
          role="status"
          className={`rounded-lg border px-3 py-2 text-s2 font-bold uppercase tracking-wider ${
            /^(ACTIVO|ELIMINADO)/i.test(aviso)
              ? "border-marca/40 bg-marca/10 text-marca"
              : "border-linea-dim bg-ink-2/60 text-tinta-2"
          }`}
        >
          {aviso}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rechazo/40 bg-rechazo/10 px-3 py-2 text-s2 font-bold text-rechazo"
        >
          {error}
        </p>
      )}

      {cargando && filas.length === 0 && (
        <p className="rounded-2xl border border-dashed border-linea-dim bg-ink-2/40 p-4 text-s2 text-tinta-3">
          Leyendo moldes del dispositivo…
        </p>
      )}
      {!cargando && filas.length === 0 && (
        <p className="rounded-2xl border border-dashed border-linea-dim bg-ink-2/40 p-4 text-s2 text-tinta-3 leading-relaxed">
          Aún no hay moldes guardados en este dispositivo. Carga un .JSON arriba o pega el JSON de
          un chat de IA: la biblioteca los muestra aquí con su versión.
        </p>
      )}

      {filas.map((f) => {
        const detalle = detalleId === f.id;
        const armado = armadoId === f.id;
        return (
          <article
            key={f.id}
            className={`rounded-2xl p-4 flex flex-col gap-3 shadow-sm ${
              f.activo ? "bg-ink-2 border border-marca/30" : "bg-ink-2/60 border border-linea"
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-marca/40 bg-marca/10 text-s1 font-bold text-marca uppercase tracking-wider">
                V{f.version}
              </span>
              {f.activo && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-marca/40 bg-marca/10 text-s1 font-bold text-marca uppercase tracking-wider">
                  <span className="w-1 h-1 rounded-full bg-marca" aria-hidden />
                  Activo
                </span>
              )}
              <span className="inline-flex items-center px-2 py-1 rounded-md border border-linea-dim bg-ink-1 text-s1 font-bold text-tinta-1 uppercase tracking-wider">
                {f.origen === "operador" ? "Del operador" : "Catálogo"}
              </span>
            </div>

            <div>
              <h3 className={`text-s4 font-bold leading-snug ${f.activo ? "text-marca" : "text-tinta-1"}`}>
                {f.nombre}
              </h3>
              <p className="font-mono text-s2 text-tinta-3 mt-0.5 break-all">{f.documento}</p>
              {f.descripcion && (
                <p className="text-s2 text-tinta-2 leading-relaxed mt-1 line-clamp-3">{f.descripcion}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-s1 font-bold uppercase tracking-wider text-tinta-2">
              <span>{f.campos} campos</span>
              <span className="text-tinta-3" aria-hidden>
                ·
              </span>
              <span>{f.obligatorios} oblig.</span>
              <span className="text-tinta-3" aria-hidden>
                ·
              </span>
              <span>{f.opcionales} opc.</span>
              <span className="text-tinta-3" aria-hidden>
                ·
              </span>
              <span>{f.anclas} anclas</span>
              <span className="ml-auto font-mono text-tinta-1">{f.tamanoKb} KB</span>
            </div>

            <button
              type="button"
              aria-expanded={detalle}
              onClick={() => setDetalleId(detalle ? null : f.id)}
              className="self-start inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-linea-dim bg-ink-1 text-s1 font-bold text-tinta-1 uppercase tracking-wider hover:border-marca/50 hover:text-marca transition min-h-[44px] cursor-pointer"
            >
              {detalle ? "Ocultar detalle" : "Ver detalle"}
            </button>

            {detalle && (
              <div className="flex flex-col gap-2 rounded-lg bg-ink-1/70 border border-linea/80 px-3 py-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(ETIQUETA_TIPO) as TipoCampo[])
                    .filter((t) => f.porTipo[t] > 0)
                    .map((t) => (
                      <span
                        key={t}
                        className="px-2 py-1 rounded-md border border-linea-dim bg-ink-1 font-mono text-s1 font-bold text-tinta-1 uppercase tracking-wide"
                      >
                        {ETIQUETA_TIPO[t]} {f.porTipo[t]}
                      </span>
                    ))}
                </div>
                <p className="font-mono text-s1 text-tinta-3 break-all">
                  ID {f.claveDocumento}
                  {f.checksumCorto ? ` · CHECKSUM ${f.checksumCorto}` : ""}
                </p>
                <p className="font-mono text-s1 text-tinta-3">
                  {f.fechaCorta ? `Guardado: ${f.fechaCorta}` : f.guardadoEn}
                </p>
              </div>
            )}

            <div className={`grid gap-2 border-t border-linea/80 pt-3 ${f.activo ? "grid-cols-1" : "grid-cols-2"}`}>
              {!f.activo && (
                <button
                  type="button"
                  onClick={() => onActivar(f)}
                  className="px-2 py-2.5 rounded-lg bg-marca text-ok-tinta text-s2 font-bold uppercase tracking-wider shadow-[0_2px_12px_color-mix(in_srgb,var(--color-marca)_30%,transparent)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer min-h-[44px]"
                >
                  Activar
                </button>
              )}
              <button
                type="button"
                aria-label={armado ? `Confirmar eliminación de ${f.nombre}` : `Eliminar ${f.nombre}`}
                onClick={() => pedirEliminar(f)}
                className={`px-2 py-2.5 rounded-lg border text-s2 font-bold uppercase tracking-wider transition cursor-pointer min-h-[44px] ${
                  armado
                    ? "border-rechazo bg-rechazo text-ok-tinta"
                    : "border-rechazo/40 bg-ink-1 text-rechazo hover:border-rechazo hover:bg-rechazo/10"
                }`}
              >
                {armado ? "¿Seguro? Toca otra vez" : "Eliminar"}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
