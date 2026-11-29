'use client';

// «Resumen del documento» del editor: la última corrida real del molde, al
// estilo «Lo importante» del visor de Tamiz — tipo de documento, importe,
// fechas, partes con DNI y firmas como imagen recortada del propio documento;
// el resto, colapsado. Solo LEE el resultado guardado: no inventa valores ni
// recorta nada nuevo. Si el molde cambió después de la corrida, lo avisa y
// ofrece re-ejecutar (la corrida es una instantánea del molde de su momento).

import { AlertTriangle, FileText, Loader2, RefreshCw, X } from 'lucide-react';

import type { FilaResumenCorrida, ResumenCorrida } from '@/lib/molde/resumen-corrida';

interface Props {
  cargando: boolean;
  error: string | null;
  resumen: ResumenCorrida | null;
  archivo: string | null;
  fecha: string | null;
  /** El molde guardado es más nuevo que la corrida (o hay cambios sin guardar). */
  desactualizado?: boolean;
  onReejecutar?: () => void;
  onCerrar: () => void;
}

const ETIQUETA_ESTADO: Record<NonNullable<FilaResumenCorrida['estado']>, string> = {
  no_encontrado: 'sin lectura',
  requiere_revision: 'revisar',
  firma_pendiente: 'falta firma',
};

function ChipEstado({ estado }: { estado: FilaResumenCorrida['estado'] }) {
  if (!estado) return null;
  return (
    <span className="ml-2 inline-block rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 align-middle font-mono text-[9px] font-bold uppercase tracking-wide text-amber-400">
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}

function Fila({ f }: { f: FilaResumenCorrida }) {
  return (
    <div className="grid grid-cols-[minmax(96px,max-content)_1fr] gap-x-4 gap-y-1 border-b border-slate-800/70 py-1.5 last:border-b-0">
      <dt className="pt-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-slate-500">
        {f.etiqueta}
      </dt>
      <dd className="m-0 whitespace-pre-wrap break-words text-[13px] font-semibold text-slate-100">
        {f.imagen ? (
          <img
            src={f.imagen}
            alt={`Recorte de ${f.etiqueta}`}
            className="block max-h-24 max-w-[320px] rounded-md bg-white p-1"
          />
        ) : (
          f.valor
        )}
        <ChipEstado estado={f.estado} />
      </dd>
    </div>
  );
}

export default function ResumenCorridaPanel({
  cargando,
  error,
  resumen,
  archivo,
  fecha,
  desactualizado = false,
  onReejecutar,
  onCerrar,
}: Props) {
  const fechaTexto = fecha
    ? new Date(fecha).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="border-b border-slate-800 bg-slate-950/80 px-4 py-3 sm:px-6">
      <section
        aria-label="Resumen del documento"
        className="mx-auto w-full max-w-5xl rounded-xl border border-slate-800 bg-slate-900 p-3 shadow-lg sm:p-4"
      >
        <header className="mb-2 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" aria-hidden />
            <div>
              <h2 className="text-sm font-bold text-white">Resumen del documento</h2>
              <p className="font-mono text-[11px] text-slate-400">
                {archivo ? `Última corrida · ${archivo}` : 'Última corrida de verificación'}
                {fechaTexto ? ` · ${fechaTexto}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            aria-label="Cerrar resumen"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>

        {desactualizado && (
          <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
            El molde cambió después de esta corrida: los valores y recortes son de la
            versión anterior (por ejemplo, las zonas de las firmas movidas no se reflejan
            aquí hasta re-ejecutar).
            {onReejecutar && (
              <button
                type="button"
                onClick={onReejecutar}
                className="inline-flex items-center gap-1 rounded border border-amber-500/50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-100 transition hover:bg-amber-500/20"
              >
                <RefreshCw className="h-3 w-3" aria-hidden />
                Re-ejecutar con el molde actual
              </button>
            )}
          </p>
        )}

        {cargando ? (
          <p className="flex items-center gap-2 py-3 font-mono text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Leyendo la última corrida…
          </p>
        ) : error ? (
          <p className="flex items-start gap-2 py-2 text-xs text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : resumen ? (
          resumen.totalCampos === 0 ? (
            <p className="py-2 font-mono text-xs text-slate-400">
              La corrida no trajo campos del molde: no hay resumen que mostrar.
            </p>
          ) : (
            <>
              {resumen.filas.length ? (
                <dl className="m-0">
                  {resumen.filas.map((f) => (
                    <Fila key={f.clave} f={f} />
                  ))}
                </dl>
              ) : (
                <p className="py-1 font-mono text-xs text-slate-400">
                  El molde no declara tipo de documento, fecha, partes, importe ni firmas legibles.
                </p>
              )}
              {resumen.otros.length > 0 && (
                <details className="mt-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                  <summary className="cursor-pointer select-none font-mono text-[11px] font-semibold text-slate-300">
                    Otros campos del molde ({resumen.otros.length})
                  </summary>
                  <dl className="m-0 mt-1">
                    {resumen.otros.map((f) => (
                      <Fila key={f.clave} f={f} />
                    ))}
                  </dl>
                </details>
              )}
            </>
          )
        ) : (
          <p className="py-2 font-mono text-xs text-slate-400">
            Ejecuta «Probar Plantilla» para generar una corrida con la que armar el resumen.
          </p>
        )}
      </section>
    </div>
  );
}