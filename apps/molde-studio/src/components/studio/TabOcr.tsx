'use client';

// Pestaña «OCR» del Editor Visual, extraída de EditorTab.tsx sin cambiar el
// comportamiento. Hoja de presentación: la capa OCR, la búsqueda, la línea
// destacada y los mutadores del molde siguen viviendo en EditorTab porque los
// consume también el lienzo (overlay de líneas y palabras).

import { useState } from 'react';
import { Crosshair, Link2, Loader2, Magnet, Plus, RotateCw, ScanLine, Trash2 } from 'lucide-react';

import SearchIcon from '@/components/studio/SearchIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { volcadoCrudo } from '@/lib/ocr/ocr-crudo';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

 interface TabOcrProps {
  pagina: number;
  /** Capa OCR vigente (clave imagen@página): null si aún no hay resultado. */
  capa: { lines: LineaOcr[]; conf: number | null; motor?: string | null } | null;
  lineasFiltradas: { l: LineaOcr; i: number }[];
  busqueda: string;
  onBusqueda: (v: string) => void;
  /** Líneas excluidas de la capa vigente y líneas sin texto aún no excluidas. */
  nExcluidas: number;
  nVaciasPendientes: number;
  destacada: number | null;
  onDestacar: (i: number) => void;
  ocrEstado: 'inactivo' | 'cargando' | 'listo' | 'error';
  ocrProgreso: number;
  ocrError: string | null;
  puedeAnalizar: boolean;
  onAnalizar: () => void;
  onRestaurar: () => void;
  onQuitarVacias: () => void;
  onCrearCampo: (l: LineaOcr, modo: 'fija' | 'anclada') => void;
  onUsarComoAncla: (l: LineaOcr) => void;
  onAjustarZona: (l: LineaOcr) => void;
}

export default function TabOcr({
  pagina,
  capa,
  lineasFiltradas,
  busqueda,
  onBusqueda,
  nExcluidas,
  nVaciasPendientes,
  destacada,
  onDestacar,
  ocrEstado,
  ocrProgreso,
  ocrError,
  puedeAnalizar,
  onAnalizar,
  onRestaurar,
  onQuitarVacias,
  onCrearCampo,
  onUsarComoAncla,
  onAjustarZona,
}: TabOcrProps) {
  // Volcado crudo del motor OCR (comprobación del dueño): vista alterna del
  // MISMO `capa.lines`, sin filtro, con la geometría que hace visible por qué
  // una fila visual sale partida en dos líneas OCR.
  const [crudo, setCrudo] = useState(false);
  if (!capa) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center">
        <ScanLine className="h-8 w-8 text-teal-400" aria-hidden />
        <p className="max-w-[240px] text-xs leading-5 text-slate-400">
          Ejecuta la capa OCR sobre la página {pagina} para ver, buscar y mapear la estructura reconocida
          del documento.
        </p>
        <Button size="sm" disabled={!puedeAnalizar} onClick={onAnalizar}>
          {ocrEstado === 'cargando' ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <ScanLine className="mr-2 h-4 w-4" aria-hidden />
          )}
          {ocrEstado === 'cargando' ? `Analizando… ${ocrProgreso}%` : 'Analizar página'}
        </Button>
        {ocrEstado === 'error' && ocrError ? (
          <p className="max-w-[260px] font-mono text-[10px] leading-4 text-rose-400">{ocrError.slice(0, 120)}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-slate-800 p-2">
        <div className="relative">
          <SearchIcon />
          <Input
            value={busqueda}
            onChange={(e) => onBusqueda(e.target.value)}
            placeholder="Filtrar líneas reconocidas…"
            aria-label="Filtrar líneas OCR"
            className="h-8 border-slate-700 bg-slate-900 pl-8 text-xs text-slate-100"
          />
        </div>
        <p className="mt-1.5 px-0.5 font-mono text-[9px] text-slate-500">
          {lineasFiltradas.length === capa.lines.length
            ? `${capa.lines.length} líneas`
            : `${lineasFiltradas.length} de ${capa.lines.length} líneas`}
          {capa.conf !== null ? ` · conf ${(capa.conf * 100).toFixed(0)}%` : ''}
          {capa.motor ? ` · ${capa.motor}` : ''}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 px-0.5">
          <button
            type="button"
            onClick={() => setCrudo((v) => !v)}
            title={
              crudo
                ? 'Volver a la lista de líneas mapeada'
                : 'Volcado del motor OCR que produjo esta capa: cajas en px, alturas, huecos y qué fila visual partió en dos líneas'
            }
            aria-pressed={crudo}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] transition ${
              crudo
                ? 'border-teal-500 bg-teal-800/70 text-white'
                : 'border-teal-700/60 bg-teal-950/60 text-teal-300 hover:bg-teal-900/60'
            }`}
          >
            <ScanLine className="h-3 w-3" aria-hidden /> {crudo ? 'OCR CRUDO' : 'OCR MAPEADO'}
          </button>
          {crudo ? (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(volcadoCrudo(capa.lines, capa.motor));
              }}
              title="Copiar el volcado crudo al portapapeles"
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] text-slate-300 transition hover:bg-slate-800"
            >
              COPIAR
            </button>
          ) : null}
        </div>
        {nExcluidas > 0 || nVaciasPendientes > 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 px-0.5">
            {nExcluidas > 0 ? (
              <button
                type="button"
                onClick={onRestaurar}
                title="Devuelve todas las líneas eliminadas a la capa OCR"
                className="inline-flex items-center gap-1 rounded border border-teal-700/60 bg-teal-950/60 px-1.5 py-0.5 font-mono text-[9px] text-teal-300 transition hover:bg-teal-900/60"
              >
                <RotateCw className="h-3 w-3" aria-hidden /> Restaurar ({nExcluidas})
              </button>
            ) : null}
            {nVaciasPendientes > 0 ? (
              <button
                type="button"
                onClick={onQuitarVacias}
                title="Elimina de la capa todas las líneas sin texto reconocido"
                className="inline-flex items-center gap-1 rounded border border-rose-800/60 bg-rose-950/50 px-1.5 py-0.5 font-mono text-[9px] text-rose-300 transition hover:bg-rose-900/50"
              >
                <Trash2 className="h-3 w-3" aria-hidden /> Quitar vacías ({nVaciasPendientes})
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="scroll-fino min-h-0 flex-1 overflow-y-auto p-1.5">
        {crudo ? (
          <pre className="scroll-fino whitespace-pre-wrap break-words font-mono text-[9px] leading-[13px] text-slate-300">
            {volcadoCrudo(capa.lines, capa.motor)}
          </pre>
        ) : lineasFiltradas.length === 0 ? (
          <p className="p-3 text-center text-xs text-slate-500">Ninguna línea coincide con la búsqueda.</p>
        ) : (
          <div className="space-y-1">
            {lineasFiltradas.map(({ l, i }) => {
              const confMediaFila =
                l.palabras.length > 0
                  ? l.palabras.reduce((acc, w) => acc + (w.conf >= 0 ? w.conf : 0), 0) / l.palabras.length
                  : null;
              const activa = destacada === i;
              return (
                <div
                  key={`ocr-fila-${i}`}
                  className={`group rounded-md border px-2 py-1.5 transition ${
                    activa
                      ? 'border-teal-500/70 bg-teal-950/40'
                      : 'border-transparent hover:border-slate-700 hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    className="block w-full text-left"
                    onClick={() => onDestacar(i)}
                    aria-label={`Destacar la línea ${i + 1} en el lienzo`}
                  >
                    <span className="line-clamp-2 text-[11px] leading-4 text-slate-200">{l.texto}</span>
                    <span className="mt-0.5 flex items-center gap-2 font-mono text-[9px] text-slate-500">
                      <span>#{i + 1}</span>
                      {confMediaFila !== null ? (
                        <span
                          className={
                            confMediaFila >= 0.85
                              ? 'text-teal-400'
                              : confMediaFila >= 0.6
                                ? 'text-amber-400'
                                : 'text-rose-400'
                          }
                        >
                          {Math.round(confMediaFila * 100)}%
                        </span>
                      ) : null}
                    </span>
                  </button>
                  <div className="mt-1 flex items-center gap-0.5 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
                    <button
                      type="button"
                      title="Crear campo (zona fija) con el rect de esta caja"
                      aria-label="Crear campo zona fija aquí"
                      className="rounded p-1 text-slate-400 transition hover:bg-slate-700 hover:text-emerald-300"
                      onClick={() => onCrearCampo(l, 'fija')}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      title="Crear campo anclado a esta línea (ancla_relativa)"
                      aria-label="Crear campo anclado aquí"
                      className="rounded p-1 text-slate-400 transition hover:bg-slate-700 hover:text-sky-300"
                      onClick={() => onCrearCampo(l, 'anclada')}
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      title="Usar esta línea como ancla del campo activo"
                      aria-label="Usar como ancla del campo activo"
                      className="rounded p-1 text-slate-400 transition hover:bg-slate-700 hover:text-amber-300"
                      onClick={() => onUsarComoAncla(l)}
                    >
                      <Crosshair className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      title="Ajustar la zona del campo activo al rect de esta caja"
                      aria-label="Ajustar zona del campo activo a esta caja"
                      className="rounded p-1 text-slate-400 transition hover:bg-slate-700 hover:text-violet-300"
                      onClick={() => onAjustarZona(l)}
                    >
                      <Magnet className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="border-t border-slate-800 p-2">
        <p className="font-mono text-[9px] leading-4 text-slate-500">
          Activa «Mapear» en la barra del lienzo para cliquear los resaltados OCR directamente. Las acciones
          sobre el campo activo exigen que sea de esta página.
        </p>
      </div>
    </div>
  );
}
