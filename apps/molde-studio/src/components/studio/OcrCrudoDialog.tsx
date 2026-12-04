'use client';

// Diálogo «ver tesseract fast psm3 crudo» (toolbar del lienzo, a la derecha de
// «Reconocer texto»). Muestra la salida TAL CUAL del motor de campo sobre la
// imagen de referencia de la página: la cadena de texto sin tocar, línea por
// línea con su confianza y su caja, y las palabras con su confianza individual.
//
// Para qué sirve, en una frase: para decidir la receta con evidencia. R8 dice que
// el OCR de campo FUSIONA la fila impresa en una sola línea; este panel es el
// lugar donde se VE esa fusión (y las tildes que se caen, las palabras partidas,
// los rótulos que entran en el valor), que es lo que hay que declarar en `fila`,
// `limpiar_valor` y `patron`.
//
// Ojo con el marco: las cajas están normalizadas sobre el canvas del motor
// (lado mayor 1600 px), NO sobre la página normalizada (eje + quad + deskew) en
// la que vive el molde (R10). Son sistemas de coordenadas distintos y la
// diferencia se mide en décimas: lo que se copia de aquí es el TEXTO y sus
// banderas, nunca una `x`/`y` para el spec.

import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Loader2, RotateCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { OcrCrudo } from '@/components/studio/hooks/useOcrCrudo';

interface Props {
  abierto: boolean;
  onAbierto: (v: boolean) => void;
  estado: 'inactivo' | 'cargando' | 'listo' | 'error';
  error: string | null;
  crudo: OcrCrudo | null;
  onReintentar: () => void;
}

const r3 = (n: number) => n.toFixed(3);
const r4 = (n: number) => n.toFixed(4);

/** Color por confianza de palabra/línea: lo que el motor usa para decidir, a la vista. */
function tonoConf(conf: number): string {
  if (conf >= 0.75) return 'text-emerald-300';
  if (conf >= 0.45) return 'text-amber-300';
  return 'text-rose-300';
}

export default function OcrCrudoDialog({ abierto, onAbierto, estado, error, crudo, onReintentar }: Props) {
  const [busca, setBusca] = useState('');
  const [copiado, setCopiado] = useState(false);

  const lineas = useMemo(() => {
    if (!crudo) return [];
    const q = busca.trim().toLowerCase();
    return crudo.lines
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => !q || l.texto.toLowerCase().includes(q));
  }, [crudo, busca]);

  const nPalabras = crudo?.lines.reduce((a, l) => a + l.palabras.length, 0) ?? 0;

  async function copiar() {
    if (!crudo?.texto) return;
    try {
      await navigator.clipboard.writeText(crudo.texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      // Clipboard bloqueado (permiso/insecure context): el <pre> es seleccionable,
      // el usuario copia a mano. No hay nada que arrojar.
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbierto}>
      <DialogContent className="max-h-[88vh] max-w-4xl overflow-hidden text-slate-200">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-100">
            OCR crudo del motor de campo
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-normal text-teal-300">
              tesseract 4.0.0_fast · spa · PSM 3
            </span>
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            Lo que el OCR devuelve de esta página, sin el molde de por medio. Las{' '}
            <span className="font-mono text-slate-300">x/y</span> están normalizadas sobre el canvas del
            motor ({crudo?.dims.w ?? '—'}×{crudo?.dims.h ?? '—'} px), que no es el marco de la página
            normalizada del molde: copia el texto y las confianzas, no las coordenadas.
          </DialogDescription>
        </DialogHeader>

        {estado === 'cargando' && (
          <div className="flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-900/60 p-4 text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-teal-300" aria-hidden />
            Reconociendo la página… el worker de Tesseract es único y se serializa con la corrida del
            verificador, así que si hay una corrida en marcha esto espera su turno.
          </div>
        )}

        {estado === 'error' && (
          <div className="rounded-lg border border-rose-800 bg-rose-950/40 p-4 text-sm text-rose-200">
            <div className="mb-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              No se pudo leer el OCR crudo.
            </div>
            <p className="font-mono text-xs text-rose-300">{error}</p>
            <Button type="button" size="sm" variant="outline" className="mt-3 gap-1.5" onClick={onReintentar}>
              <RotateCw className="h-3.5 w-3.5" aria-hidden /> Reintentar
            </Button>
          </div>
        )}

        {crudo && estado !== 'cargando' && (
          <div className="-mx-1 flex max-h-[62vh] flex-col gap-3 overflow-y-auto px-1 pb-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] text-slate-400">
              <span>{crudo.lines.length} líneas</span>
              <span>{nPalabras} palabras</span>
              <span>conf página {crudo.conf === null ? '—' : r3(crudo.conf)}</span>
              <span>{crudo.ms} ms</span>
              <span className="text-slate-500">{crudo.key}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto h-6 gap-1.5 px-2 text-[11px]"
                onClick={copiar}
                title="Copiar la cadena de texto tal como la devolvió el motor"
              >
                {copiado ? <Check className="h-3 w-3 text-emerald-400" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
                {copiado ? 'Copiado' : 'Copiar crudo'}
              </Button>
            </div>

            <div>
              <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Texto crudo (línea del motor = línea de texto)
              </div>
              <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 selection:bg-teal-600/40">
                {crudo.texto || '— el motor no devolvió ninguna línea de texto —'}
              </pre>
            </div>

            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Líneas con caja y confianza
                </span>
                <Input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="filtrar por texto…"
                  className="h-6 w-48 border-slate-700 bg-slate-950 text-[11px]"
                  aria-label="Filtrar líneas del OCR crudo"
                />
                {busca && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {lineas.length}/{crudo.lines.length}
                  </span>
                )}
              </div>
              <table className="w-full border-collapse font-mono text-[11px]">
                <thead className="text-left text-slate-500">
                  <tr className="border-b border-slate-800">
                    <th className="w-8 py-1 pr-2 font-normal">#</th>
                    <th className="py-1 pr-3 font-normal">línea reconocida</th>
                    <th className="w-14 py-1 pr-3 font-normal">conf</th>
                    <th className="w-52 py-1 font-normal">x,y,w,h (normalizadas)</th>
                  </tr>
                </thead>
                <tbody>
                  {lineas.map(({ l, i }) => {
                    const [x0, y0, x1, y1] = l.bbox;
                    // `LineaOcr` no trae confianza de línea: es la media de sus
                    // palabras, que es lo que el motor usa al decidir.
                    const cs = l.palabras.map((w) => w.conf).filter((c) => c >= 0);
                    const conf = cs.length ? cs.reduce((a, c) => a + c, 0) / cs.length : -1;
                    return (
                      <tr key={i} className="border-b border-slate-800/70 align-top">
                        <td className="py-1 pr-2 text-slate-600">{i}</td>
                        <td className="py-1 pr-3">
                          <div className="break-words text-slate-200">{l.texto || '(sin texto)'}</div>
                          <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                            {l.palabras.map((w, j) => (
                              <span key={j} className={tonoConf(w.conf ?? 0)}>
                                {w.texto || '·'}
                                {w.conf >= 0 ? ` ${r3(w.conf)}` : ''}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className={`py-1 pr-3 ${tonoConf(conf)}`}>{conf >= 0 ? r3(conf) : '—'}</td>
                        <td className="py-1 text-slate-500">
                          {r4(x0 / crudo.dims.w)}, {r4(y0 / crudo.dims.h)},{' '}
                          {r4((x1 - x0) / crudo.dims.w)}, {r4((y1 - y0) / crudo.dims.h)}
                        </td>
                      </tr>
                    );
                  })}
                  {!lineas.length && (
                    <tr>
                      <td colSpan={4} className="py-3 text-slate-500">
                        Ninguna línea casa con el filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
