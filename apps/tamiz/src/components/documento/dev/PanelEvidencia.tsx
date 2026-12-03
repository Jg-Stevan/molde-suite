'use client';

// VISOR DE EVIDENCIA LOCAL (ronda #37, F2) — solo panel DEV.
//
// Qué resuelve: tras un EN_REVISION_HUMANA el navegador se recargaba y la corrida
// desaparecía enteramente (acta y fotos a 0 filas, por política). Aquí se ve la
// FOTO PROCESADA de esa corrida y su diagnóstico copiable, leídos del anillo de 5
// que escribe `diagnostico/almacen-evidencia.ts`.
//
// Sin entrada en la navegación del operador: esto es mantenimiento, no flujo de
// trabajo. El botón BORRAR TODO es parte del trato de privacidad (tope 5, en un
// clic y sin salir del dispositivo).

import { useCallback, useEffect, useState } from 'react';
import {
  borrarEvidencia,
  blobADataUrl,
  listarCorridasEvidencia,
  type CorridaEvidencia,
} from '@/lib/documento/diagnostico/almacen-evidencia';
import { textoDiagnosticoChat } from '@/lib/documento/molde/diagnostico-chat';
import { lineasGeometria } from '@/lib/documento/ui/forense';

const HORA = new Intl.DateTimeFormat('es-ES', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function PanelEvidencia() {
  const [corridas, setCorridas] = useState<CorridaEvidencia[]>([]);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const refrescar = useCallback(async () => {
    setCargando(true);
    setCorridas(await listarCorridasEvidencia());
    setCargando(false);
  }, []);

  useEffect(() => {
    void refrescar();
  }, [refrescar]);

  // La foto se materializa al abrir una corrida (los Blobs no se tocan al listar).
  useEffect(() => {
    const registro = corridas.find((c) => c.id === abierto);
    if (!registro?.foto) {
      setFoto(null);
      return;
    }
    let vivo = true;
    void blobADataUrl(registro.foto).then((dataUrl) => {
      if (vivo) setFoto(dataUrl);
    });
    return () => {
      vivo = false;
    };
  }, [abierto, corridas]);

  return (
    <div className="mt-4 rounded-lg border border-brand-border p-2.5" data-testid="panel-evidencia">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] font-bold text-white/70">EVIDENCIA LOCAL</p>
        <button
          type="button"
          onClick={() => void refrescar()}
          className="font-mono text-[9px] text-white/50 hover:text-white"
          aria-label="Refrescar la lista de corridas"
        >
          RECARGAR
        </button>
      </div>
      <p className="mt-1 font-mono text-[9px] leading-tight text-white/40">
        Anillo de las últimas 5 corridas NO auto-guardadas. No sale del dispositivo.
      </p>
      {cargando ? (
        <p className="mt-2 font-mono text-[10px] text-white/50">leyendo IndexedDB…</p>
      ) : corridas.length === 0 ? (
        <p className="mt-2 font-mono text-[10px] text-white/50" data-testid="evidencia-vacia">
          sin corridas guardadas
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {corridas.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setAbierto(abierto === c.id ? null : c.id)}
                aria-expanded={abierto === c.id}
                className="w-full rounded-md border border-brand-border px-1.5 py-1 text-left font-mono text-[9px] leading-tight hover:border-brand-green"
              >
                <span className="text-white/70">{HORA.format(c.ts)}</span>{' '}
                <span className="text-brand-green">{c.status}</span>{' '}
                <span className="text-white/50">
                  {c.moldeNombre ?? 'sin molde'} · {c.ok}/{c.total} · cuadro {c.origenQuad ?? '—'}
                </span>
              </button>
              {abierto === c.id ? (
                <div className="mt-1 rounded-md border border-brand-border/60 p-1.5">
                  {foto ? (
                    <img
                      src={foto}
                      alt={`Foto procesada de la corrida del ${HORA.format(c.ts)}`}
                      className="max-h-48 w-full object-contain"
                    />
                  ) : (
                    <p className="font-mono text-[9px] text-white/40">
                      {c.foto ? 'materializando la foto…' : 'esta corrida no tenía foto procesada'}
                    </p>
                  )}
                  {c.resumen?.geometria ? (
                    <ul className="mt-1.5 space-y-0.5">
                      {lineasGeometria(c.resumen.geometria).map((l) => (
                        <li key={l} className="font-mono text-[9px] leading-tight text-white/60">
                          {l}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {c.resumen ? (
                    <textarea
                      readOnly
                      value={textoDiagnosticoChat(
                        {
                          moldeNombre: c.resumen.moldeNombre,
                          ok: c.resumen.ok,
                          total: c.resumen.total,
                          origenQuad: c.resumen.geometria?.origenQuad ?? null,
                        },
                        c.resumen.campos ?? [],
                      )}
                      rows={10}
                      aria-label="Diagnóstico de la corrida guardada"
                      className="mt-1.5 w-full rounded-md bg-black/50 p-1 font-mono text-[8.5px] leading-tight text-white/70"
                    />
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => {
          void borrarEvidencia().then(refrescar);
        }}
        className="mt-2 w-full rounded-lg border border-brand-border px-3 py-1.5 font-mono text-[10px] font-bold text-white/80 hover:border-brand-green"
      >
        BORRAR TODO
      </button>
    </div>
  );
}
