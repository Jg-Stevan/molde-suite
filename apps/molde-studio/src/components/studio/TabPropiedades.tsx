'use client';

// Pestaña «Propiedades» del Editor Visual, extraída de EditorTab.tsx sin cambiar
// el comportamiento. Es una hoja de presentación: el campo seleccionado, el
// recorte 300 DPI y la prueba del faro viven en EditorTab (son estado local del
// editor y lo comparte el lienzo), así que entran por props. `herencia` sí viene
// del store: solo la necesita este label de umbral efectivo.

import { useEffect, useRef, useState } from 'react';

import { Copy, GripVertical, ScanSearch, Trash2 } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { umbralTinta } from '@/lib/molde/universal-engine';
import { NOMBRE_TIPO, TIPOS } from '@/lib/molde/tipos-campo';
import { faroDesdeRect } from '@/lib/molde/geometria-editor';
import { problemasEstructurales } from '@/lib/molde/gate-lectura';
import {
  compilarRecorte,
  leerDelimitadores,
  vistaRecorte,
  type Delimitadores,
} from '@/lib/molde/recorte-delimitadores';
import type { PruebaRelacional } from '@/components/studio/hooks/useRectRelacional';
import type {
  CampoUniversal,
  EstrategiaCampo,
  RelacionAncla,
  TipoCampo,
} from '@/lib/molde/universal-types';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { useStudio } from '@/lib/studio-store';

 interface TabPropiedadesProps {
  campoSel: CampoUniversal | null;
  campoSelOtraPagina: boolean;
  dimsPx: string;
  cropPreview: string | null;
  ocrEstado: 'inactivo' | 'cargando' | 'listo' | 'error';
  hayCapaOcr: boolean;
  pruebaRelacional: PruebaRelacional | null;
  sugerenciasAncla: { i: number; l: LineaOcr; score: number }[];
  /** Capa OCR vigente de la página (para la vista previa del recorte). */
  lineasOcr: LineaOcr[];
  onUpdate: (id: string, cambios: Partial<CampoUniversal>) => void;
  onEliminar: (id: string) => void;
  onAplicarSugerencia: (s: { l: LineaOcr }) => void;
  onProbarFaro: () => void | Promise<void>;
  onSugerirUmbral: () => void | Promise<void>;
}

export default function TabPropiedades({
  campoSel,
  campoSelOtraPagina,
  dimsPx,
  cropPreview,
  ocrEstado,
  hayCapaOcr,
  pruebaRelacional,
  sugerenciasAncla,
  lineasOcr,
  onUpdate,
  onEliminar,
  onAplicarSugerencia,
  onProbarFaro,
  onSugerirUmbral,
}: TabPropiedadesProps) {
  const { molde } = useStudio();
  const { toast } = useToast();

  // Avisos de colisión de ESTE campo (mismo criterio que el gate de lectura y
  // que el motor: rótulo igual + cajas solapadas ⇒ ancla_colision).
  const avisosFirma =
    molde && campoSel
      ? problemasEstructurales(molde).filter(
          (b) => b.campoId === campoSel.id && b.motivo === 'ancla_compartida',
        )
      : [];

  // Recorte por delimitadores (2026-12-08): los dos inputs se compilan a
  // `limpiar_valor` y se releen de él, que es la fuente de verdad del molde.
  // `ultimoCompilado` corta el ciclo: lo que acabamos de escribir no debe
  // re-sembrar el estado (borraría el espacio que el usuario está escribiendo).
  const [delim, setDelim] = useState<Delimitadores>(() =>
    leerDelimitadores(campoSel?.limpiar_valor),
  );
  const ultimoCompilado = useRef<string | undefined>(undefined);
  useEffect(() => {
    const actual = campoSel?.limpiar_valor;
    if (actual === ultimoCompilado.current) return;
    ultimoCompilado.current = actual;
    setDelim(leerDelimitadores(actual));
  }, [campoSel?.id, campoSel?.limpiar_valor]);

  if (!campoSel) {
    return (
      <div className="m-3 rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
        Selecciona una zona en el lienzo o en la lista para editar sus propiedades y ver el recorte
        forense.
      </div>
    );
  }

  const vista = vistaRecorte(campoSel.limpiar_valor, lineasOcr);

  /** Escribe el par de delimitadores en el molde como `limpiar_valor`. */
  function aplicarDelimitadores(parcial: Partial<Pick<Delimitadores, 'desde' | 'hasta'>>) {
    const siguiente = { ...delim, ...parcial, personal: false };
    const re = compilarRecorte(siguiente.desde, siguiente.hasta);
    ultimoCompilado.current = re;
    setDelim(siguiente);
    onUpdate(campoSel!.id, { limpiar_valor: re });
  }

  return (
    <div className="space-y-3 p-3">
      {/* Recorte 300 DPI */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Recorte 300 DPI
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">{dimsPx}</span>
        </div>
        <div className="flex h-28 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-canvas-paper p-1.5 dark:bg-[#1a1712]">
          {campoSelOtraPagina ? (
            <span className="max-w-full px-2 text-center font-mono text-[10px] leading-4 text-slate-500">
              Campo de la página {campoSel.pagina} — cambia a esa página para ver su recorte.
            </span>
          ) : cropPreview ? (
            <img src={cropPreview} alt={`Recorte de ${campoSel.etiqueta}`} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="font-mono text-[10px] text-slate-500">sin recorte disponible</span>
          )}
        </div>
      </div>

      {/* Campo activo */}
      <div className="space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">Campo activo</span>
        <div className="flex items-center justify-between gap-1 rounded-lg bg-slate-950 px-2.5 py-2">
          <span className="truncate font-mono text-xs font-semibold text-indigo-400">{campoSel.id}</span>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              aria-label="Copiar ID"
              title="Copiar ID"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              onClick={() => navigator.clipboard.writeText(campoSel.id).then(() => toast({ title: 'ID copiado' }))}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Eliminar campo"
              title="Eliminar campo"
              className="rounded p-1 text-rose-400 hover:bg-rose-950/60"
              onClick={() => onEliminar(campoSel.id)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        </div>
        <p className="truncate text-[11px] text-slate-400">{campoSel.etiqueta}</p>
      </div>

      {/* 'anclas' abierto por defecto: el flujo de mapeo con la capa
          OCR edita anclas constantemente y las sugerencias deben ser
          visibles sin un clic extra. */}
      <Accordion type="multiple" defaultValue={['general', 'anclas']} className="space-y-2">
        {/* General & Tipo */}
        <AccordionItem value="general" className="rounded-lg border border-slate-800 bg-slate-950/60 px-3">
          <AccordionTrigger className="py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-200 hover:no-underline">
            General &amp; Tipo
          </AccordionTrigger>
          <AccordionContent className="space-y-3 pb-3">
            <div className="space-y-1">
              <Label htmlFor="insp-etiqueta" className="text-[11px] text-slate-400">Etiqueta legible</Label>
              <Input
                id="insp-etiqueta"
                value={campoSel.etiqueta}
                onChange={(e) => onUpdate(campoSel.id, { etiqueta: e.target.value })}
                className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-400">Tipo</Label>
                <Select value={campoSel.tipo} onValueChange={(v) => onUpdate(campoSel.id, { tipo: v as TipoCampo })}>
                  <SelectTrigger className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        <span className="inline-flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${t.dot}`} aria-hidden />
                          {NOMBRE_TIPO[t.id]}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-400">Estrategia</Label>
                <Select
                  value={campoSel.estrategia}
                  onValueChange={(v) => {
                    const nueva = v as EstrategiaCampo;
                    // FASE 2 (v3.2.0): al pasar a relacional el campo nace CON faro
                    // (sin faro el validador rechaza — no hay búsqueda global) y con
                    // relación de banda adyacente. Faro por defecto: generoso alrededor
                    // del ancla de referencia si existe (el mapa del humano se respeta).
                    if (nueva === 'ancla_relacional' && campoSel.estrategia !== 'ancla_relacional') {
                      onUpdate(campoSel.id, {
                        estrategia: nueva,
                        ancla: campoSel.ancla ?? { texto: '' },
                        zona_busqueda:
                          campoSel.zona_busqueda ??
                          (campoSel.ancla?.rect
                            ? faroDesdeRect(campoSel.ancla.rect)
                            : { x: 0.08, y: 0.72, w: 0.55, h: 0.14 }),
                        relacion: campoSel.relacion ?? { direccion: 'arriba', que: 'zona', orden: 'mas_cercano' },
                      });
                      return;
                    }
                    onUpdate(campoSel.id, {
                      estrategia: nueva,
                      ancla: nueva === 'zona_fija' ? campoSel.ancla : campoSel.ancla ?? { texto: '' },
                    });
                  }}
                >
                  <SelectTrigger className="h-8 border-slate-700 bg-slate-900 font-mono text-xs text-slate-100">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="zona_fija">zona_fija</SelectItem>
                    <SelectItem value="ancla_relativa">ancla_relativa</SelectItem>
                    <SelectItem value="ancla_relacional">ancla_relacional</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {/* Modo de lectura (plan 2026-12-07): el texto IMPRESO se lee de la
                pasada OCR completa; el recorte solo certifica tinta/firma. El
                modo se deriva del tipo — no es una clave nueva del contrato. */}
            <div className="rounded-lg border border-slate-700/70 bg-slate-900/60 px-2 py-1.5">
              <div className="flex items-center justify-between">
                <Label className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  Modo de lectura
                </Label>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                    campoSel.tipo === 'texto'
                      ? 'bg-sky-950 text-sky-300'
                      : campoSel.tipo === 'firma'
                        ? 'bg-violet-950 text-violet-300'
                        : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {campoSel.tipo === 'texto'
                    ? 'texto impreso · OCR'
                    : campoSel.tipo === 'firma'
                      ? 'firma/tinta · recorte CV'
                      : campoSel.tipo === 'checkbox'
                        ? 'OMR · marca'
                        : 'presencia · tinta'}
                </span>
              </div>
              {campoSel.tipo === 'texto' ? (
                <>
                  <p className="mt-1 font-mono text-[9px] leading-3 text-slate-500">
                    El valor sale del mapa OCR de la página (una pasada). El recorte de arriba es
                    solo vista forense: no se re-OCRa.
                  </p>
                  <div className="mt-1.5 space-y-0.5">
                    <span className="font-mono text-[9px] uppercase text-slate-500">
                      extraccion (cómo se toma el texto)
                    </span>
                    <Select
                      value={campoSel.extraccion?.modo ?? 'rect'}
                      onValueChange={(v) => {
                        if (v === 'rect') {
                          onUpdate(campoSel.id, { extraccion: undefined });
                          return;
                        }
                        const modo = v as NonNullable<CampoUniversal['extraccion']>['modo'];
                        onUpdate(campoSel.id, {
                          extraccion: {
                            modo,
                            ...(modo === 'siguiente_linea' ? { radio: campoSel.extraccion?.radio ?? 0.05 } : {}),
                          },
                        });
                      }}
                    >
                      <SelectTrigger className="h-7 border-slate-700 bg-slate-900 font-mono text-[10px] text-slate-100">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="rect">rect (la caja del ancla)</SelectItem>
                        <SelectItem value="resto_linea">resto_linea (a la derecha del rótulo)</SelectItem>
                        <SelectItem value="linea_ancla">linea_ancla (la línea exacta)</SelectItem>
                        <SelectItem value="siguiente_linea">siguiente_linea (valor debajo)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {campoSel.extraccion?.modo === 'siguiente_linea' ? (
                    <div className="mt-1 space-y-0.5">
                      <span className="font-mono text-[9px] uppercase text-slate-500">radio (0–0.5)</span>
                      <Input
                        type="number"
                        step={0.005}
                        min={0.001}
                        max={0.5}
                        aria-label="Radio de la siguiente línea"
                        value={campoSel.extraccion.radio ?? 0.05}
                        onChange={(e) =>
                          onUpdate(campoSel.id, {
                            extraccion: {
                              modo: 'siguiente_linea',
                              radio: Math.min(0.5, Math.max(0.001, parseFloat(e.target.value) || 0.05)),
                            },
                          })
                        }
                        className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                      />
                    </div>
                  ) : null}
                  {campoSel.estrategia === 'zona_fija' ? (
                    <p className="mt-1 rounded border border-amber-600/50 bg-amber-950/20 px-2 py-1 font-mono text-[9px] leading-3 text-amber-300">
                      zona_fija no tiene ancla: el texto se toma del rect y el motor marca
                      valor_cortado si la banda corta la línea. Mejor ancla_relativa/relacional.
                    </p>
                  ) : null}
                  {!campoSel.patron ? (
                    <p className="mt-1 rounded border border-slate-600/60 bg-slate-950 px-2 py-1 font-mono text-[9px] leading-3 text-slate-400">
                      Sin regex de validación: un valor truncado solo se detecta por geometría
                      (valor_cortado). Declara un patrón o una longitud mínima.
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="mt-1 font-mono text-[9px] leading-3 text-slate-500">
                  La lectura es evidencia de tinta sobre el recorte (binarizado, bordes impresos
                  descontados). El OCR de recorte no existe: el texto impreso sale del mapa.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="insp-pagina" className="text-[11px] text-slate-400">Página</Label>
                <Input
                  id="insp-pagina"
                  type="number"
                  min={1}
                  value={campoSel.pagina}
                  onChange={(e) => onUpdate(campoSel.id, { pagina: Math.max(1, Number(e.target.value) || 1) })}
                  className="h-8 border-slate-700 bg-slate-900 font-mono text-xs text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="insp-obligatorio" className="text-[11px] text-slate-400">Obligatorio</Label>
                <div className="flex h-8 items-center justify-between rounded-lg border border-slate-700 bg-slate-900 px-2.5">
                  <span className="font-mono text-[10px] text-slate-400">{campoSel.obligatorio ? 'SÍ' : 'NO'}</span>
                  <Switch
                    id="insp-obligatorio"
                    checked={campoSel.obligatorio}
                    onCheckedChange={(v) => onUpdate(campoSel.id, { obligatorio: v })}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="insp-nota" className="text-[11px] text-slate-400">Nota</Label>
              <Textarea
                id="insp-nota"
                className="min-h-14 border-slate-700 bg-slate-900 text-xs text-slate-100"
                value={campoSel.nota ?? ''}
                onChange={(e) => onUpdate(campoSel.id, { nota: e.target.value || undefined })}
              />
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Anclas OCR */}
        {campoSel.estrategia === 'ancla_relativa' || campoSel.estrategia === 'ancla_relacional' ? (
          <AccordionItem value="anclas" className="rounded-lg border border-amber-600/50 bg-amber-950/10 px-3">
            <AccordionTrigger className="py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300 hover:no-underline">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-amber-400/40" aria-hidden />
                Anclas OCR ({campoSel.estrategia === 'ancla_relacional' ? 'Relacional' : 'Relativa'})
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-2 pb-3">
              <Input
                placeholder="Texto del ancla (ej: MESA)"
                value={campoSel.ancla?.texto ?? ''}
                onChange={(e) =>
                  onUpdate(campoSel.id, {
                    ancla: { texto: e.target.value, rect: campoSel.ancla?.rect },
                  })
                }
                className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100"
                aria-label="Texto del ancla"
              />
              {sugerenciasAncla.length > 0 ? (
                <div className="space-y-1 rounded-md border border-teal-700/50 bg-teal-950/20 p-2">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-teal-300">
                    Sugerencias capa OCR
                  </span>
                  <div className="space-y-1">
                    {sugerenciasAncla.map((s) => (
                      <button
                        key={`sug-ancla-${s.i}`}
                        type="button"
                        className="flex w-full items-center justify-between gap-2 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-left transition hover:border-teal-500 hover:bg-slate-800"
                        onClick={() => onAplicarSugerencia(s)}
                        title="Aplicar este texto como ancla (fija texto + rect de la línea reconocida)"
                      >
                        <span className="truncate text-[11px] text-slate-200">{s.l.texto}</span>
                        <span className="shrink-0 font-mono text-[9px] text-teal-400">
                          {Math.round(s.score * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="font-mono text-[8px] leading-3 text-slate-500">
                    Similitud difusa con el texto del ancla (o cercanía al rect esperado). Un clic fija texto + rect.
                  </p>
                </div>
              ) : null}
              <Input
                placeholder="Ancla de respaldo (opcional)"
                value={campoSel.ancla_respaldo ?? ''}
                onChange={(e) => onUpdate(campoSel.id, { ancla_respaldo: e.target.value || undefined })}
                className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100"
                aria-label="Ancla de respaldo"
              />
              <p className="font-mono text-[10px] text-slate-400">
                Rect de referencia{' '}
                {campoSel.ancla?.rect
                  ? `(x ${campoSel.ancla.rect.x.toFixed(3)}, y ${campoSel.ancla.rect.y.toFixed(3)})`
                  : '(sin capturar)'}
              </p>
              {campoSel.ancla?.rect ? (
                <div className="grid grid-cols-4 gap-1.5">
                  {(['x', 'y', 'w', 'h'] as const).map((k) => (
                    <Input
                      key={k}
                      type="number"
                      step={0.005}
                      aria-label={`Ancla ${k}`}
                      value={campoSel.ancla!.rect![k]}
                      onChange={(e) =>
                        onUpdate(campoSel.id, {
                          ancla: {
                            ...campoSel.ancla!,
                            rect: { ...campoSel.ancla!.rect!, [k]: parseFloat(e.target.value) || 0 },
                          },
                        })
                      }
                      className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                    />
                  ))}
                </div>
              ) : null}
              <p className="flex items-start gap-1.5 text-[10px] leading-4 text-slate-500">
                <GripVertical className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                Usa «Reconocer texto» en la barra del lienzo, abre el modo Mapear y elige
                «Ancla del campo activo» sobre la línea reconocida.
              </p>
              {/* Firma sin ancla o con ancla compartida: el motor separa las
                  ocurrencias SOLO si cada firma fija su propio rect. Un clic en
                  la sugerencia correcta fija texto+rect de ESA línea. */}
              {campoSel.tipo === 'firma' ? (
                !campoSel.ancla?.rect ? (
                  <p className="rounded border border-rose-600/60 bg-rose-950/20 px-2 py-1 font-mono text-[9px] leading-3 text-rose-300">
                    Firma sin rect de ancla: no se puede distinguir de otra firma con el mismo
                    rótulo. Elige su ocurrencia en las sugerencias (fija texto + rect).
                  </p>
                ) : avisosFirma.length > 0 ? (
                  <p className="rounded border border-rose-600/60 bg-rose-950/20 px-2 py-1 font-mono text-[9px] leading-3 text-rose-300">
                    {avisosFirma.map((b) => b.mensaje).join(' ')}
                  </p>
                ) : null
              ) : null}
            </AccordionContent>
          </AccordionItem>
        ) : null}

        {/* FASE 2 (v3.2.0 — «EL MOLDE ES EL MAPA»): FARO + RELACIÓN */}
        {campoSel.estrategia === 'ancla_relacional' ? (
          <AccordionItem value="faro" className="rounded-lg border border-cyan-600/50 bg-cyan-950/10 px-3">
            <AccordionTrigger className="py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-300 hover:no-underline">
              <span className="flex items-center gap-2">
                <ScanSearch className="h-3.5 w-3.5" aria-hidden />
                Faro y relación
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 pb-3">
              <p className="text-[10px] leading-4 text-slate-400">
                EL FARO es la zona aproximada donde vive el ancla: el motor busca SOLO dentro
                (nunca global — el «El abajo firmante acepta…» del párrafo legal jamás compite)
                y resuelve la caja relativa en ese contexto pequeño.
              </p>

              {/* zona_busqueda (EL FARO) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    zona_busqueda (faro)
                  </Label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!campoSel.ancla?.rect) {
                        toast({
                          title: 'Sin ancla de referencia',
                          description: 'Captura primero el ancla (modo Mapear sobre la capa OCR) para expandir el faro desde ella.',
                          variant: 'destructive',
                        });
                        return;
                      }
                      onUpdate(campoSel.id, { zona_busqueda: faroDesdeRect(campoSel.ancla.rect) });
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-300 transition hover:bg-slate-800"
                    title="Expande un faro generoso alrededor del ancla de referencia (el faro es generoso, la caja relativa es fina)"
                  >
                    Faro desde el ancla
                  </button>
                </div>
                {campoSel.zona_busqueda ? (
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['x', 'y', 'w', 'h'] as const).map((k) => (
                      <div key={k} className="space-y-0.5">
                        <span className="font-mono text-[9px] uppercase text-slate-500">{k}</span>
                        <Input
                          type="number"
                          step={0.005}
                          aria-label={`Faro ${k}`}
                          value={campoSel.zona_busqueda![k]}
                          onChange={(e) =>
                            onUpdate(campoSel.id, {
                              zona_busqueda: {
                                ...campoSel.zona_busqueda!,
                                [k]: parseFloat(e.target.value) || 0,
                              },
                            })
                          }
                          className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded border border-rose-600/50 bg-rose-950/20 px-2 py-1 font-mono text-[10px] text-rose-300">
                    SIN FARO: el validador rechaza el molde (sin faro NO hay búsqueda).
                  </p>
                )}
              </div>

              {/* relacion */}
              <div className="space-y-1">
                <Label className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  relacion (caja relativa)
                </Label>
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="space-y-0.5">
                    <span className="font-mono text-[9px] uppercase text-slate-500">direccion</span>
                    <Select
                      value={campoSel.relacion?.direccion ?? 'arriba'}
                      onValueChange={(v) =>
                        onUpdate(campoSel.id, {
                          relacion: {
                            ...(campoSel.relacion ?? { que: 'zona', orden: 'mas_cercano' }),
                            direccion: v as RelacionAncla['direccion'],
                          },
                        })
                      }
                    >
                      <SelectTrigger className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[10px] text-slate-100">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="arriba">arriba</SelectItem>
                        <SelectItem value="abajo">abajo</SelectItem>
                        <SelectItem value="izquierda">izquierda</SelectItem>
                        <SelectItem value="derecha">derecha</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-0.5">
                    <span className="font-mono text-[9px] uppercase text-slate-500">que</span>
                    <Select
                      value={campoSel.relacion?.que ?? 'zona'}
                      onValueChange={(v) =>
                        onUpdate(campoSel.id, {
                          relacion: {
                            ...(campoSel.relacion ?? { direccion: 'arriba', orden: 'mas_cercano' }),
                            que: v as RelacionAncla['que'],
                            // `linea_del_rotulo` no admite otra dirección: la banda ES el
                            // trozo de la fila que queda a la derecha del rótulo.
                            ...(v === 'linea_del_rotulo' ? { direccion: 'derecha' as const } : {}),
                          },
                        })
                      }
                    >
                      <SelectTrigger className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[10px] text-slate-100">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="zona">zona (banda)</SelectItem>
                        <SelectItem value="linea">linea OCR</SelectItem>
                        <SelectItem value="caja">caja impresa</SelectItem>
                        <SelectItem value="linea_del_rotulo">linea del rótulo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-0.5">
                    <span className="font-mono text-[9px] uppercase text-slate-500">orden</span>
                    <Select
                      value={campoSel.relacion?.orden ?? 'mas_cercano'}
                      onValueChange={(v) =>
                        onUpdate(campoSel.id, {
                          relacion: {
                            ...(campoSel.relacion ?? { direccion: 'arriba', que: 'zona' }),
                            orden: v as RelacionAncla['orden'],
                          },
                        })
                      }
                    >
                      <SelectTrigger className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[10px] text-slate-100">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mas_cercano">mas_cercano</SelectItem>
                        <SelectItem value="indice">indice</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {campoSel.relacion?.orden === 'indice' ? (
                  <div className="space-y-0.5">
                    <span className="font-mono text-[9px] uppercase text-slate-500">indice (1 = más cercano)</span>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      aria-label="Índice del candidato"
                      value={campoSel.relacion.indice ?? 1}
                      onChange={(e) =>
                        onUpdate(campoSel.id, {
                          relacion: {
                            ...campoSel.relacion!,
                            indice: Math.max(1, Math.round(parseFloat(e.target.value) || 1)),
                          },
                        })
                      }
                      className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                    />
                  </div>
                ) : null}
                <p className="font-mono text-[9px] leading-3 text-slate-500">
                  zona (banda) = del borde del ancla al borde del faro · linea = línea vecina del OCR del faro ·
                  caja = recuadro impreso hueco del faro. La finura fina va en «zona» de Coordenadas
                  (w/h en 0 = heredar del candidato). Empate ambiguo = revisión, jamás pick silencioso.
                </p>
              </div>

              {/* Previsualización en vivo contra la capa OCR */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => void onProbarFaro()}
                  disabled={ocrEstado !== 'listo' || !hayCapaOcr}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-600/60 bg-cyan-950/40 py-1.5 font-mono text-[10px] font-bold text-cyan-200 transition hover:bg-cyan-900/40 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Corre resolverRectRelacional (LA MISMA función del motor) contra la capa OCR de la página de referencia y pinta el rect resuelto"
                >
                  <ScanSearch className="h-3.5 w-3.5" aria-hidden /> Probar faro (OCR de referencia)
                </button>
                {ocrEstado !== 'listo' ? (
                  <p className="font-mono text-[9px] text-slate-500">
                    Activa «Reconocer texto» en la toolbar del lienzo para habilitar la prueba.
                  </p>
                ) : null}
                {pruebaRelacional ? (
                  <div className="rounded-md border border-cyan-700/50 bg-cyan-950/20 p-2">
                    <p className="font-mono text-[10px] font-bold text-cyan-300">
                      {pruebaRelacional.fuente}
                      {pruebaRelacional.score !== undefined
                        ? ` · score ${Math.round(pruebaRelacional.score * 100)}%`
                        : ''}
                    </p>
                    <p className="font-mono text-[9px] leading-3 text-slate-400">
                      x {pruebaRelacional.rect.x.toFixed(3)} · y {pruebaRelacional.rect.y.toFixed(3)} · w{' '}
                      {pruebaRelacional.rect.w.toFixed(3)} · h {pruebaRelacional.rect.h.toFixed(3)}
                    </p>
                    {pruebaRelacional.banderas.length ? (
                      <p className="font-mono text-[9px] leading-3 text-amber-300">
                        {pruebaRelacional.banderas.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </AccordionContent>
          </AccordionItem>
        ) : null}

        {/* Coordenadas */}
        <AccordionItem value="coords" className="rounded-lg border border-slate-800 bg-slate-950/60 px-3">
          <AccordionTrigger className="py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-200 hover:no-underline">
            Coordenadas Normalizadas
          </AccordionTrigger>
          <AccordionContent className="space-y-2 pb-3">
            <p className="text-[10px] text-slate-500">
              {campoSel.estrategia === 'ancla_relacional'
                ? 'Finura sobre el candidato: x/y = offset · w/h = tamaño final (0 = heredar del candidato)'
                : campoSel.estrategia === 'ancla_relativa'
                  ? 'x/y = offset desde el ancla · w/h = tamaño de la zona'
                  : 'Rectángulo absoluto sobre la página (0–1)'}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <div key={k} className="space-y-0.5">
                  <span className="font-mono text-[9px] uppercase text-slate-500">{k}</span>
                  <Input
                    type="number"
                    step={0.005}
                    aria-label={`Zona ${k}`}
                    value={campoSel.zona[k]}
                    onChange={(e) =>
                      onUpdate(campoSel.id, {
                        zona: { ...campoSel.zona, [k]: parseFloat(e.target.value) || 0 },
                      })
                    }
                    className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                  />
                </div>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Umbral & Reglas CV */}
        <AccordionItem value="cv" className="rounded-lg border border-slate-800 bg-slate-950/60 px-3">
          <AccordionTrigger className="py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-200 hover:no-underline">
            Umbral &amp; Reglas CV
          </AccordionTrigger>
          <AccordionContent className="space-y-3 pb-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="insp-umbral" className="text-[11px] text-slate-400">
                  {/* v3.3.0 (F9): el campo puede heredar el umbral del tipo —
                      el inspector muestra el EFECTIVO del motor. r23: una firma
                      se decide con el piso binario del motor; el molde manda en
                      `min_trazos`, no en este control. */}
                  {campoSel.tipo === 'firma' ? 'Piso tinta (firma): ' : 'Umbral tinta: '}
                  <span className="font-mono text-indigo-400">{umbralTinta(campoSel, molde?.herencia).toFixed(3)}</span>
                </Label>
                {campoSel.tipo !== 'firma' && (
                  <button
                    type="button"
                    onClick={() => void onSugerirUmbral()}
                    className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300 transition hover:bg-slate-800"
                    title="Calcula el umbral a partir de los ratios de tinta medidos en las corridas guardadas (trazo más fino × 0.7)"
                  >
                    ✨ Sugerir umbral
                  </button>
                )}
              </div>
              <Slider
                id="insp-umbral"
                value={[umbralTinta(campoSel, molde?.herencia)]}
                min={0.001}
                max={0.4}
                step={0.001}
                disabled={campoSel.tipo === 'firma'}
                onValueChange={(v) => {
                  if (campoSel.tipo !== 'firma') onUpdate(campoSel.id, { umbral: v[0] });
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="insp-patron" className="text-[11px] text-slate-400">
                Regex de validación (tipo texto)
              </Label>
              <Input
                id="insp-patron"
                className="h-8 border-slate-700 bg-slate-900 font-mono text-xs text-slate-100"
                placeholder={'Ej: \\d{3}'}
                value={campoSel.patron ?? ''}
                onChange={(e) => onUpdate(campoSel.id, { patron: e.target.value || undefined })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="insp-limpiar" className="text-[11px] text-slate-400">
                Recorte del valor (tipo texto)
              </Label>
              <Input
                id="insp-limpiar"
                className="h-8 border-slate-700 bg-slate-900 font-mono text-xs text-slate-100"
                placeholder={'Ej: (\\d{2}/\\d{2}/\\d{4})'}
                value={campoSel.limpiar_valor ?? ''}
                onChange={(e) => onUpdate(campoSel.id, { limpiar_valor: e.target.value || undefined })}
              />
              <p className="text-[10px] leading-snug text-slate-500">
                Extrae el primer grupo de captura del texto leído ANTES de validar: si la línea
                sigue con texto de más, el valor queda solo con lo capturado.
              </p>
              {/* Delimitadores (2026-12-08): «empieza tras … / termina en …» se
                  compila a la regex de arriba. Si el recorte guardado está escrito
                  a mano NO se toca: sustituirlo tiene que ser un gesto explícito. */}
              {delim.personal ? (
                <div className="mt-1.5 rounded-lg border border-amber-600/50 bg-amber-950/20 px-2 py-1.5">
                  <p className="font-mono text-[9px] leading-3 text-amber-300">
                    Recorte escrito a mano: los delimitadores lo reemplazarían. Úsalos solo si
                    quieres pasar este campo a la forma «empieza tras / termina en».
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      ultimoCompilado.current = undefined;
                      setDelim({ desde: '', hasta: '', personal: false });
                      onUpdate(campoSel.id, { limpiar_valor: undefined });
                      toast({
                        title: 'Recorte a mano retirado',
                        description: 'Escribe los dos delimitadores para reconstruirlo.',
                      });
                    }}
                    className="mt-1 rounded border border-amber-600/60 bg-amber-900/40 px-1.5 py-0.5 font-mono text-[9px] text-amber-200 hover:bg-amber-900/70"
                  >
                    Pasar a delimitadores
                  </button>
                </div>
              ) : (
                <div className="mt-1.5 space-y-1.5 rounded-lg border border-slate-700/70 bg-slate-900/60 px-2 py-1.5">
                  <span className="font-mono text-[9px] uppercase text-slate-500">
                    recorte por delimitadores
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="space-y-0.5">
                      <Label htmlFor="insp-desde" className="font-mono text-[9px] text-slate-400">
                        Empieza tras
                      </Label>
                      <Input
                        id="insp-desde"
                        placeholder="Ej: Fecha:"
                        value={delim.desde}
                        onChange={(e) => aplicarDelimitadores({ desde: e.target.value })}
                        className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <Label htmlFor="insp-hasta" className="font-mono text-[9px] text-slate-400">
                        Termina en
                      </Label>
                      <Input
                        id="insp-hasta"
                        placeholder="Ej: ,"
                        value={delim.hasta}
                        onChange={(e) => aplicarDelimitadores({ hasta: e.target.value })}
                        className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                      />
                    </div>
                  </div>
                  {lineasOcr.length ? (
                    <div className="space-y-0.5">
                      <p
                        className={`font-mono text-[9px] leading-3 ${
                          !campoSel.limpiar_valor
                            ? 'text-slate-500'
                            : vista.invalida || vista.casadas === 0
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }`}
                      >
                        {!campoSel.limpiar_valor
                          ? 'sin recorte: el valor es la línea tal como la da la lectura'
                          : vista.invalida
                            ? 'regex de recorte inválida: el motor marcará limpiar_invalido'
                            : vista.casadas === 0
                              ? 'no casa en NINGUNA línea: el motor devuelve el texto CRUDO'
                              : `recorta ${vista.casadas} de ${vista.totales} líneas de la capa OCR`}
                      </p>
                      {campoSel.limpiar_valor
                        ? vista.vistas.map((v) => (
                            <p
                              key={v.i}
                              className="break-all font-mono text-[9px] leading-3 text-slate-400"
                              title={`línea OCR ${v.i}`}
                            >
                              <span className={v.casa && !v.sinEfecto ? 'text-emerald-400' : 'text-amber-400'}>
                                {v.casa ? (v.sinEfecto ? '~' : '✓') : '⚠'}
                              </span>{' '}
                              #{v.i} {v.formaLinea.slice(0, 30)}
                              {v.casa && !v.sinEfecto
                                ? ` → ${v.formaValor.slice(0, 24)} (${v.largo})`
                                : v.sinEfecto
                                  ? ' → sin efecto'
                                  : ' → crudo'}
                            </p>
                          ))
                        : null}
                    </div>
                  ) : (
                    <p className="font-mono text-[9px] leading-3 text-slate-500">
                      Pulsa «Reconocer texto» en la barra del lienzo para ver dónde cae el corte
                      sobre esta hoja.
                    </p>
                  )}
                  <p className="text-[9px] leading-snug text-slate-500">
                    Se guarda como <span className="font-mono">limpiar_valor</span>: el molde sigue
                    siendo normal para Tamiz. V6 — la vista muestra FORMAS (x/9), nunca lo que dice
                    el papel.
                  </p>
                </div>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
