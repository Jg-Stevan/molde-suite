'use client';

// «Resumen del documento» del editor: la última corrida real del molde, al
// estilo «Lo importante» del visor de Tamiz — tipo de documento, importe,
// fechas, partes con DNI y firmas como imagen recortada del propio documento;
// el resto, colapsado. Solo LEE el resultado guardado: no inventa valores ni
// recorta nada nuevo. Si el molde cambió después de la corrida, lo avisa y
// ofrece re-ejecutar (la corrida es una instantánea del molde de su momento).
//
// Editable (petición del dueño 2026-11-30): con `onGuardarConfig` el panel
// entra en modo edición para cambiar los RÓTULOS de las filas y OCULTAR/MOSTRAR
// datos del resumen. La config vive en `molde.meta.resumen` y se guarda con el
// molde; los valores y estados nunca se editan (siguen saliendo del OCR).

import { useState } from 'react';
import { AlertTriangle, Check, Eye, EyeOff, FileText, Loader2, Minus, Pencil, RefreshCw, X } from 'lucide-react';

import {
  aplicarConfigResumen,
  type FilaResumenCorrida,
  type ResumenCorrida,
} from '@/lib/molde/resumen-corrida';
import type { ConfigResumen } from '@/lib/molde/universal-types';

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
  /** Config guardada en el molde (`meta.resumen`): rótulos y filas ocultas. */
  config?: ConfigResumen | null;
  /** Presente = el panel permite editar rótulos/visibilidad y guardarlos. */
  onGuardarConfig?: (config: ConfigResumen) => void;
  /**
   * `corrida` (Verificación): resumen de la corrida guardada.
   * `editor`: vista previa armada con la imagen de referencia y su OCR —
   * recálculo solo con la acción «Leer documento».
   */
  modo?: 'corrida' | 'editor';
  /** Solo modo editor: ejecuta (o repite) la lectura del documento. */
  onLeer?: () => void;
  /** Solo modo editor: lectura en curso (spinner). */
  leyendo?: boolean;
  /** Solo modo editor: paso en curso («Recuperando el OCR…»). */
  estado?: string | null;
}

const ETIQUETA_ESTADO: Record<NonNullable<FilaResumenCorrida['estado']>, string> = {
  no_encontrado: 'sin lectura',
  requiere_revision: 'revisar',
  firma_pendiente: 'falta firma',
};

/** Rojo = algo FALTA (lectura ausente, firma sin trazo — regla del dueño
 *  2026-11-30); ámbar = existe pero hay que confirmarlo. Un solo tono para los
 *  tres estados convertía «falta la firma» en un aviso suave. */
const CLASE_ESTADO: Record<NonNullable<FilaResumenCorrida['estado']>, string> = {
  no_encontrado: 'border-danger/40 bg-danger/10 text-danger-text',
  requiere_revision: 'border-amber-500/40 bg-amber-500/10 text-amber-400',
  firma_pendiente: 'border-danger/40 bg-danger/10 text-danger-text',
};

function ChipEstado({ estado }: { estado: FilaResumenCorrida['estado'] }) {
  if (!estado) return null;
  return (
    <span className={`ml-2 inline-block rounded border px-1.5 py-0.5 align-middle font-mono text-[9px] font-bold uppercase tracking-wide ${CLASE_ESTADO[estado]}`}>
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}

/** Tabla compacta dato→valor (petición del dueño 2026-11-30: «más
 *  estructurado»): una sola tabla de dos columnas con filas cebra. Todo el
 *  resumen usa el mismo formato — también «Otros campos». */
function TablaDatos({ filas }: { filas: FilaResumenCorrida[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-800">
      <table className="w-full table-fixed border-collapse">
        <tbody>
          {filas.map((f, i) => (
            <tr key={f.clave} className={i % 2 ? 'bg-slate-950/50' : 'bg-slate-900/30'}>
              <th
                scope="row"
                className="w-[132px] border-b border-slate-800/60 px-2.5 py-1.5 text-left align-top font-mono text-[10px] font-bold uppercase tracking-wide text-slate-500"
              >
                {f.etiqueta}
              </th>
              <td className="border-b border-slate-800/60 px-2.5 py-1.5 align-top text-[13px] font-semibold text-slate-100">
                {f.imagen ? (
                  <img
                    src={f.imagen}
                    alt={`Recorte de ${f.etiqueta}`}
                    className="block max-h-20 max-w-[280px] rounded bg-white p-0.5"
                  />
                ) : (
                  <span className="whitespace-pre-wrap break-words">{f.valor}</span>
                )}
                <ChipEstado estado={f.estado} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FilaEditable({
  f,
  etiqueta,
  oculto,
  onEtiqueta,
  onToggleOculto,
  onQuitar,
}: {
  f: FilaResumenCorrida;
  etiqueta: string;
  oculto: boolean;
  onEtiqueta?: (v: string) => void;
  onToggleOculto?: () => void;
  /** Solo con lista explícita: saca el dato del resumen (no borra el campo). */
  onQuitar?: () => void;
}) {
  return (
    <div className="grid grid-cols-[132px_1fr_auto_auto] items-center gap-1.5 border-b border-slate-800/60 px-2.5 py-1 last:border-b-0">
      <input
        value={etiqueta}
        onChange={(e) => onEtiqueta?.(e.target.value)}
        aria-label={`Rótulo de la fila ${f.etiqueta}`}
        className="w-full min-w-0 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-slate-200 outline-none focus:border-indigo-500"
      />
      <span
        className={`min-w-0 truncate text-[12px] ${
          oculto ? 'text-slate-600 line-through' : 'font-semibold text-slate-200'
        }`}
      >
        {f.imagen ? 'recorte de firma' : f.valor}
      </span>
      <button
        type="button"
        onClick={onToggleOculto}
        aria-pressed={!oculto}
        title={oculto ? 'Mostrar esta fila en el resumen' : 'Ocultar esta fila del resumen'}
        className="shrink-0 rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
      >
        {oculto ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
      </button>
      {onQuitar ? (
        <button
          type="button"
          onClick={onQuitar}
          title="Quitar este dato del resumen (no borra el campo del molde)"
          className="shrink-0 rounded p-1 text-slate-400 transition hover:bg-rose-950 hover:text-rose-300"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : (
        <span className="w-[22px]" aria-hidden />
      )}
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
  config = null,
  onGuardarConfig,
  modo = 'corrida',
  onLeer,
  leyendo = false,
  estado = null,
}: Props) {
  const editor = modo === 'editor';
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState<ConfigResumen>({});

  const abrirEdicion = () => {
    setBorrador({
      etiquetas: { ...(config?.etiquetas ?? {}) },
      ocultos: [...(config?.ocultos ?? [])],
      ...(config?.campos !== undefined ? { campos: [...config.campos] } : {}),
    });
    setEditando(true);
  };

  const guardarEdicion = () => {
    if (!onGuardarConfig) return;
    const etiquetas = Object.fromEntries(
      Object.entries(borrador.etiquetas ?? {}).filter(([, v]) => v.trim()),
    );
    const ocultos = (borrador.ocultos ?? []).filter(Boolean);
    onGuardarConfig({
      ...(borrador.campos !== undefined ? { campos: borrador.campos } : {}),
      etiquetas: Object.keys(etiquetas).length ? etiquetas : undefined,
      ocultos: ocultos.length ? ocultos : undefined,
    });
    setEditando(false);
  };

  // En edición se muestran TODAS las filas (también las ocultas) para poder
  // recuperarlas; los rótulos del borrador mandan en los inputs. Con lista
  // explícita, la edición muestra solo los datos declarados (en su orden).
  const mostrar = aplicarConfigResumen(resumen ?? { filas: [], otros: [], totalCampos: 0 }, editando ? null : config);
  const filasEdit = borrador.campos !== undefined
    ? aplicarConfigResumen(resumen ?? { filas: [], otros: [], totalCampos: 0 }, { campos: borrador.campos }).filas
    : resumen?.filas ?? [];
  const declara = config?.campos !== undefined;
  const quitarDelResumen = (clave: string) => {
    const id = clave.split(':')[0];
    setBorrador((b) => ({
      ...b,
      ...(b.campos !== undefined ? { campos: b.campos.filter((x) => x !== id) } : {}),
      etiquetas: Object.fromEntries(
        Object.entries(b.etiquetas ?? {}).filter(([k]) => k !== id),
      ),
      ocultos: (b.ocultos ?? []).filter((x) => x !== id),
    }));
  };
  const ocultoDe = (clave: string) => (borrador.ocultos ?? []).includes(clave.split(':')[0]);
  const etiquetaDe = (clave: string, porDefecto: string) =>
    borrador.etiquetas?.[clave] ?? porDefecto;
  const setEtiqueta = (clave: string, v: string) =>
    setBorrador((b) => ({ ...b, etiquetas: { ...(b.etiquetas ?? {}), [clave]: v } }));
  const toggleOculto = (clave: string) => {
    const id = clave.split(':')[0];
    setBorrador((b) => {
      const set = new Set(b.ocultos ?? []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...b, ocultos: [...set] };
    });
  };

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
                {editor
                  ? `Imagen de referencia del editor${fechaTexto ? ` · leído ${fechaTexto}` : ''}`
                  : `${archivo ? `Última corrida · ${archivo}` : 'Última corrida de verificación'}${
                      fechaTexto ? ` · ${fechaTexto}` : ''
                    }`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {editor && onLeer && (
              <button
                type="button"
                onClick={onLeer}
                disabled={leyendo}
                title="Armar el resumen leyendo la imagen de referencia con las anclas del molde"
                className="inline-flex items-center gap-1 rounded border border-indigo-500/50 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-indigo-200 transition hover:bg-indigo-500/20 disabled:opacity-60"
              >
                {leyendo ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                ) : (
                  <RefreshCw className="h-3 w-3" aria-hidden />
                )}
                Leer documento
              </button>
            )}
            {onGuardarConfig &&
              (editando ? (
                <>
                  <button
                    type="button"
                    onClick={guardarEdicion}
                    title="Guardar rótulos y filas del resumen en el molde"
                    className="inline-flex items-center gap-1 rounded border border-indigo-500/50 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-indigo-200 transition hover:bg-indigo-500/20"
                  >
                    <Check className="h-3 w-3" aria-hidden />
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditando(false)}
                    title="Cancelar la edición del resumen"
                    className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-slate-300 transition hover:bg-slate-800"
                  >
                    <X className="h-3 w-3" aria-hidden />
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={abrirEdicion}
                  title="Editar rótulos y qué filas salen en el resumen"
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-slate-300 transition hover:bg-slate-800"
                >
                  <Pencil className="h-3 w-3" aria-hidden />
                  Editar
                </button>
              ))}
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
              aria-label="Cerrar resumen"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        {desactualizado && (
          <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {editor
              ? 'El molde cambió después de leer el documento: esta vista es de la versión anterior hasta volver a leer.'
              : 'El molde cambió después de esta corrida: los valores y recortes son de la versión anterior (por ejemplo, las zonas de las firmas movidas no se reflejan aquí hasta re-ejecutar).'}
            {onReejecutar && (
              <button
                type="button"
                onClick={onReejecutar}
                disabled={editor && leyendo}
                className="inline-flex items-center gap-1 rounded border border-amber-500/50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-100 transition hover:bg-amber-500/20 disabled:opacity-60"
              >
                <RefreshCw className="h-3 w-3" aria-hidden />
                {editor ? 'Volver a leer' : 'Re-ejecutar con el molde actual'}
              </button>
            )}
          </p>
        )}

        {cargando ? (
          <p className="flex items-center gap-2 py-3 font-mono text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {editor ? estado ?? 'Leyendo el documento…' : 'Leyendo la última corrida…'}
          </p>
        ) : error ? (
          <p className="flex items-start gap-2 py-2 text-xs text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : resumen ? (
          resumen.totalCampos === 0 ? (
            <p className="py-2 font-mono text-xs text-slate-400">
              {editor
                ? 'El molde no declara campos: nada que resumir.'
                : 'La corrida no trajo campos del molde: no hay resumen que mostrar.'}
            </p>
          ) : (
            <>
              {editando ? (
                <p className="mb-1 font-mono text-[10px] text-indigo-300">
                  Edita el rótulo de cada fila, usa el ojo para ocultarla y la papelera para sacar
                  el dato del resumen (no borra el campo). Se guarda con el molde («Guardar
                  Plantilla»).
                </p>
              ) : null}
              {editando ? (
                filasEdit.length ? (
                  <div className="overflow-hidden rounded-lg border border-slate-800">
                    {filasEdit.map((f) => (
                      <FilaEditable
                        key={f.clave}
                        f={f}
                        etiqueta={etiquetaDe(f.clave, f.etiqueta)}
                        oculto={ocultoDe(f.clave)}
                        onEtiqueta={(v) => setEtiqueta(f.clave, v)}
                        onToggleOculto={() => toggleOculto(f.clave)}
                        onQuitar={borrador.campos !== undefined ? () => quitarDelResumen(f.clave) : undefined}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="py-1 font-mono text-xs text-slate-400">
                    {borrador.campos !== undefined
                      ? 'El resumen no declara datos todavía. Marca el rótulo en la capa OCR y usa «Declarar dato del resumen».'
                      : 'El molde no declara tipo de documento, fecha, partes, importe ni firmas legibles.'}
                  </p>
                )
              ) : mostrar.filas.length ? (
                <TablaDatos filas={mostrar.filas} />
              ) : (
                <p className="py-1 font-mono text-xs text-slate-400">
                  {declara
                    ? 'El resumen no declara datos todavía. Marca el rótulo en la capa OCR y usa «Declarar dato del resumen».'
                    : 'El molde no declara tipo de documento, fecha, partes, importe ni firmas legibles.'}
                </p>
              )}
              {!editando && mostrar.otros.length > 0 && (
                <details className="mt-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-2">
                  <summary className="cursor-pointer select-none px-1 font-mono text-[11px] font-semibold text-slate-300">
                    Otros campos del molde ({mostrar.otros.length})
                  </summary>
                  <div className="mt-1.5">
                    <TablaDatos filas={mostrar.otros} />
                  </div>
                </details>
              )}
            </>
          )
        ) : editor ? (
          <div className="flex flex-col items-start gap-2 py-2">
            <p className="m-0 font-mono text-xs text-slate-400">
              Pulsa «Leer documento» para armar el resumen con la imagen de referencia y las anclas
              del molde. Los valores salen del OCR ya reconocido; mover un ancla exige volver a leer.
            </p>
            {onLeer && (
              <button
                type="button"
                onClick={onLeer}
                disabled={leyendo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/60 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20 disabled:opacity-60"
              >
                {leyendo ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <FileText className="h-4 w-4" aria-hidden />
                )}
                Leer documento
              </button>
            )}
          </div>
        ) : (
          <p className="py-2 font-mono text-xs text-slate-400">
            Ejecuta «Probar Plantilla» para generar una corrida con la que armar el resumen.
          </p>
        )}
        {editor && (
          <p className="mt-2 border-t border-slate-800 pt-1.5 font-mono text-[10px] text-slate-500">
            Vista previa con el OCR del editor. La corrida de Verificación es la autoritativa.
          </p>
        )}
      </section>
    </div>
  );
}
