'use client';

// Pestaña «Diagnóstico» del Editor Visual, extraída de EditorTab.tsx sin cambiar
// el comportamiento. Es una HOJA DE PRESENTACIÓN: todo el estado sigue viviendo
// en EditorTab (la capa OCR, el informe y los mutadores del molde se reciben por
// props) porque `ejecutarOcrCapa`, `fortalecerCampo` y `fortalecerTodo` dependen
// del closure del editor y del store.

import { AlertTriangle, ChevronRight, Loader2, ShieldAlert, ShieldCheck, Wand2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { InformePagina } from '@/lib/molde/auditoria';
import type { BloqueoLectura } from '@/lib/molde/gate-lectura';

 interface TabDiagProps {
  pagina: number;
  /** ¿Hay capa OCR vigente para la página/referencia actual? */
  hayCapaOcr: boolean;
  informe: InformePagina | null;
  ocrEstado: 'inactivo' | 'cargando' | 'listo' | 'error';
  ocrProgreso: number;
  /** Sin imagen de referencia (o ya cargando) no se puede analizar. */
  puedeAnalizar: boolean;
  onAnalizar: () => void;
  onFortalecerTodo: () => void;
  onFortalecerRespaldo: (id: string, respaldo: string) => void;
  /** Gate de lectura estructural (sin OCR): lo que impedirá «Probar Plantilla». */
  bloqueos: BloqueoLectura[];
}

export default function TabDiag({
  pagina,
  hayCapaOcr,
  informe,
  ocrEstado,
  ocrProgreso,
  puedeAnalizar,
  onAnalizar,
  onFortalecerTodo,
  onFortalecerRespaldo,
  bloqueos,
}: TabDiagProps) {
  const duros = bloqueos.filter((b) => b.bloqueante);
  // El gate ESTRUCTURAL no depende del OCR de la página: se muestra aunque la
  // capa no exista todavía (es justo cuando el autor está mapeando).
  const avisoGate = duros.length ? (
    <div className="space-y-1.5 rounded-lg border border-rose-600/60 bg-rose-950/20 p-3">
      <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
        Gate de lectura ({duros.length}) — bloquea «Probar Plantilla»
      </span>
      {duros.map((b) => (
        <p key={`${b.campoId}-${b.motivo}`} className="font-mono text-[10px] leading-4 text-rose-200/90">
          <span className="text-rose-300">{b.etiqueta}</span>: {b.mensaje}
        </p>
      ))}
    </div>
  ) : null;
  if (!hayCapaOcr) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
        {avisoGate}
        <ShieldCheck className="h-8 w-8 text-emerald-400" aria-hidden />
        <p className="max-w-[250px] text-xs leading-5 text-slate-400">
          Ejecuta la capa OCR de la página {pagina} para auditar la robustez del molde: qué pasa si mañana el
          OCR de campo no lee una ancla.
        </p>
        <Button size="sm" disabled={!puedeAnalizar} onClick={onAnalizar}>
          {ocrEstado === 'cargando' ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <ShieldCheck className="mr-2 h-4 w-4" aria-hidden />
          )}
          {ocrEstado === 'cargando' ? `Analizando… ${ocrProgreso}%` : 'Analizar página'}
        </Button>
      </div>
    );
  }

  if (!informe) {
    return (
      <div className="space-y-3">
        {avisoGate}
        <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
          Esta página no tiene campos que auditar. Mapea campos o cambia a una página con zonas.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {avisoGate}
      {/* Resumen de robustez de la página */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Robustez página {pagina}
          </span>
          <Badge
            className={
              informe.conteo.alto > 0
                ? 'bg-rose-950 text-rose-300 hover:bg-rose-950'
                : informe.conteo.medio > 0
                  ? 'bg-amber-950 text-amber-300 hover:bg-amber-950'
                  : 'bg-emerald-950 text-emerald-300 hover:bg-emerald-950'
            }
          >
            {informe.score}/100
          </Badge>
        </div>
        <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
          <span className="rounded bg-emerald-950/80 px-1.5 py-0.5 text-emerald-300">{informe.conteo.ok} sólidos</span>
          <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-amber-300">{informe.conteo.medio} medios</span>
          <span className="rounded bg-rose-950/80 px-1.5 py-0.5 text-rose-300">{informe.conteo.alto} frágiles</span>
        </div>
        <p className="text-[11px] leading-4 text-slate-400">
          La auditoría corre el MISMO motor y simula fallos de campo. Escalera de degradación:{' '}
          <span className="text-slate-200">ancla → respaldo → referencia guardada</span>. Caer un peldaño NO
          descuadra el formato; solo <span className="text-rose-300">colapso</span> (sin nada que resolver)
          lo rompe.
        </p>
        {(() => {
          const sugerencias = informe.campos.filter((i) => i.respaldoSugerido && !i.tieneRespaldo);
          if (sugerencias.length === 0) return null;
          return (
            <Button
              size="sm"
              variant="outline"
              className="w-full border-emerald-700 text-emerald-300 hover:bg-emerald-950/60"
              onClick={onFortalecerTodo}
            >
              <Wand2 className="mr-2 h-4 w-4" aria-hidden />
              Fortalecer {sugerencias.length} campo{sugerencias.length === 1 ? '' : 's'} sin respaldo
            </Button>
          );
        })()}
      </div>

      {/* Informe por campo */}
      <div className="max-h-[460px] space-y-2 overflow-y-auto scroll-fino pr-1">
        {informe.campos.map((inf) => (
          <div
            key={inf.id}
            className={`space-y-1.5 rounded-lg border p-2.5 ${
              inf.nivel === 'alto'
                ? 'border-rose-800 bg-rose-950/20'
                : inf.nivel === 'medio'
                  ? 'border-amber-800 bg-amber-950/15'
                  : 'border-slate-800 bg-slate-950/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-slate-100">{inf.etiqueta}</span>
              {inf.nivel === 'alto' ? (
                <Badge className="shrink-0 bg-rose-900 text-rose-100 hover:bg-rose-900">
                  <ShieldAlert className="mr-1 h-3 w-3" aria-hidden />
                  frágil
                </Badge>
              ) : inf.nivel === 'medio' ? (
                <Badge className="shrink-0 bg-amber-900 text-amber-100 hover:bg-amber-900">medio</Badge>
              ) : (
                <Badge className="shrink-0 bg-emerald-900 text-emerald-100 hover:bg-emerald-900">
                  <ShieldCheck className="mr-1 h-3 w-3" aria-hidden />
                  sólido
                </Badge>
              )}
            </div>

            {inf.estrategia === 'ancla_relativa' ? (
              <>
                {/* Escalera de degradación: ancla / respaldo / referencia */}
                <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      inf.anclaEncontrada ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
                    }`}
                  >
                    ancla {inf.anclaEncontrada ? 'ok' : 'ausente'}
                    {inf.anclaConf !== null ? ` · ${(inf.anclaConf * 100).toFixed(0)}%` : ''}
                    {inf.ocurrencias >= 2 ? ` · ×${inf.ocurrencias}` : ''}
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-600" aria-hidden />
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      inf.simSinAncla === 'respaldo'
                        ? 'bg-emerald-950 text-emerald-300'
                        : inf.tieneRespaldo
                          ? 'bg-amber-950 text-amber-300'
                          : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {inf.tieneRespaldo
                      ? inf.simSinAncla === 'respaldo'
                        ? 'respaldo actúa'
                        : 'respaldo no actúa'
                      : 'sin respaldo'}
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-600" aria-hidden />
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      inf.simSinAnclaYRespaldo === 'referencia' ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
                    }`}
                  >
                    {inf.simSinAnclaYRespaldo === 'referencia'
                      ? 'referencia salvaguarda'
                      : inf.simSinAnclaYRespaldo === 'fija'
                        ? 'zona fija'
                        : 'colapso'}
                  </span>
                </div>

                {inf.problemas.map((p) => (
                  <p key={p} className="text-[10px] leading-4 text-amber-300/90">
                    <AlertTriangle className="mr-1 inline h-3 w-3" aria-hidden />
                    {p}
                  </p>
                ))}

                {inf.respaldoSugerido &&
                  !inf.tieneRespaldo &&
                  (() => {
                    const sug = inf.respaldoSugerido;
                    return (
                      <div className="flex items-center justify-between gap-2 rounded bg-slate-900 px-2 py-1.5">
                        <div className="min-w-0">
                          <span className="font-mono text-[9px] uppercase tracking-widest text-slate-500">
                            respaldo sugerido
                          </span>
                          <p className="truncate font-mono text-[11px] text-emerald-300">
                            {sug.texto}{' '}
                            <span className="text-slate-500">({(sug.conf * 100).toFixed(0)}%)</span>
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 shrink-0 border-emerald-700 text-emerald-300 hover:bg-emerald-950/60"
                          onClick={() => onFortalecerRespaldo(inf.id, sug.texto)}
                        >
                          Usar
                        </Button>
                      </div>
                    );
                  })()}
              </>
            ) : (
              <p className="text-[10px] text-slate-400">
                Zona fija: no depende de OCR, se resuelve siempre con el rect del molde.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
