'use client';

// Diálogo «Crear campo desde palabras» (2026-12-08): el usuario marca palabras
// del OCR en el lienzo y la app YA derivó ancla y lectura. Aquí solo confirma
// nombre, modo de lectura, recorte por delimitadores y obligatoriedad; nunca se
// piden coordenadas ni se dibuja una caja.

import { useState } from 'react';
import { ScanText } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  aplicarRecorte,
  compilarRecorte,
  vistaRecorte,
} from '@/lib/molde/recorte-delimitadores';
import {
  lecturaConRecorte,
  type ModoLecturaCampo,
  type PropuestaCampo,
  type PruebaLectura,
  type RecorteDelimitadores,
} from '@/lib/molde/campo-desde-palabras';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

const SUGERENCIAS = [
  'Título del documento',
  'Fecha del documento',
  'Fecha de pago',
  'N.º de documento',
  'Forma de pago',
];

const MODOS: { id: ModoLecturaCampo; titulo: string; ayuda: string }[] = [
  {
    id: 'resto_linea',
    titulo: 'Resto de la línea',
    ayuda: 'El valor es lo que sigue al rótulo en su misma línea (p. ej. «RÓTULO: …»).',
  },
  {
    id: 'linea_ancla',
    titulo: 'Línea completa',
    ayuda: 'El valor es toda la línea donde esté el texto marcado (títulos y frases fijas).',
  },
];

interface Props {
  abierto: boolean;
  propuesta: PropuestaCampo;
  /** Capa OCR vigente: la vista previa del recorte se calcula sobre ella. */
  lineas: LineaOcr[];
  /** Corre el motor sobre la hoja sin tocar la capa vigente (no pisa caché,
   *  exclusiones ni marcas) y devuelve su lectura para la prueba. */
  onCorrerOcr: () => Promise<{
    lines: LineaOcr[];
    dims: { w: number; h: number };
    conf: number | null;
  } | null>;
  onCerrar: () => void;
  onConfirmar: (
    etiqueta: string,
    modo: ModoLecturaCampo,
    obligatorio: boolean,
    recorte: RecorteDelimitadores,
  ) => void;
}

export default function CrearCampoDesdeSeleccion({
  abierto,
  propuesta,
  lineas,
  onCorrerOcr,
  onCerrar,
  onConfirmar,
}: Props) {
  // El padre monta el diálogo al abrirlo: el estado nace ya con la propuesta.
  const [etiqueta, setEtiqueta] = useState(propuesta.campo.etiqueta);
  const [modo, setModo] = useState<ModoLecturaCampo>(propuesta.modoLectura);
  const [obligatorio, setObligatorio] = useState(Boolean(propuesta.campo.obligatorio));
  const [recorte, setRecorte] = useState<RecorteDelimitadores>(
    propuesta.sugerenciaRecorte ?? { desde: '', hasta: '' },
  );
  const [corriendo, setCorriendo] = useState(false);
  const [pruebaOcr, setPruebaOcr] = useState<PruebaLectura | null>(null);
  const [errorOcr, setErrorOcr] = useState<string | null>(null);
  /** Resumen de la corrida: «21 líneas · 99%» — prueba de que el motor leyó la
   *  hoja que hay cargada, no un caché. */
  const [infoOcr, setInfoOcr] = useState<string | null>(null);

  /** Corre el motor sobre la hoja y prueba el recorte contra ESA lectura. */
  async function correrYProbar() {
    setCorriendo(true);
    setPruebaOcr(null);
    setErrorOcr(null);
    setInfoOcr(null);
    try {
      const capa = await onCorrerOcr();
      if (!capa?.lines?.length) {
        setErrorOcr('El motor no devolvió ninguna lectura para esta página.');
        return;
      }
      setInfoOcr(
        `${capa.lines.length} líneas leídas · ${
          capa.conf === null ? 'conf no reportada' : `conf media ${(capa.conf * 100).toFixed(0)}%`
        } · ${capa.dims.w}×${capa.dims.h} px`,
      );
      setPruebaOcr(
        lecturaConRecorte({
          lineas: capa.lines,
          dims: capa.dims,
          anclaRect: propuesta.campo.ancla?.rect ?? null,
          anclaTexto: propuesta.anclaTexto,
          modo,
          desde: recorte.desde,
          hasta: recorte.hasta,
        }),
      );
    } catch (e) {
      setErrorOcr((e as Error).message || 'El OCR no se pudo correr.');
    } finally {
      setCorriendo(false);
    }
  }

  const compiled = compilarRecorte(recorte.desde, recorte.hasta);
  const vista = vistaRecorte(compiled, lineas);
  const hayRecorte = Boolean(compiled);
  // La prueba se hace sobre LO QUE EL MOTOR VA A LEER en esta línea (el
  // valorPreview de la propuesta: resto de línea o línea completa), no sobre
  // la capa entera: así el «desde/hasta» se juzga con el dato de una.
  const base = (propuesta.valorPreview || '').replace(/\s+/g, ' ').trim();
  const prueba = aplicarRecorte(compiled, base);
  const sinEfecto = prueba.casa && prueba.valor.trim() === base;

  return (
    <Dialog open={abierto} onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="max-w-lg border-slate-800 bg-slate-900 text-slate-100">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm font-bold text-white">
            <ScanText className="h-4 w-4 text-emerald-400" aria-hidden />
            Crear campo desde palabras
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            La app ya ubicó el ancla y la forma de leer. No hay que dibujar nada: el valor sale del
            texto reconocido al verificar el documento.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-lg border border-emerald-700/40 bg-emerald-950/25 px-2.5 py-1.5 font-mono text-[11px] text-emerald-200">
            Ancla: «{propuesta.anclaTexto}»
          </div>

          {propuesta.aviso ? (
            <p className="rounded border border-amber-700/50 bg-amber-950/30 px-2 py-1.5 text-[11px] leading-4 text-amber-200">
              {propuesta.aviso}
            </p>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="campo-etiqueta" className="font-mono text-[11px] text-slate-300">
              Nombre del campo
            </Label>
            <Input
              id="campo-etiqueta"
              value={etiqueta}
              onChange={(e) => setEtiqueta(e.target.value)}
              placeholder="Título, Fecha de pago, N.º de documento…"
              className="border-slate-700 bg-slate-950 font-mono text-xs"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              {SUGERENCIAS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setEtiqueta(s)}
                  className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300 transition hover:border-emerald-500/60 hover:text-emerald-200"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="font-mono text-[11px] text-slate-300">¿Qué se lee como valor?</span>
            <div className="grid gap-1">
              {MODOS.map((m) => {
                const activo = modo === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModo(m.id)}
                    aria-pressed={activo}
                    className={`rounded-lg border px-2.5 py-1.5 text-left transition ${
                      activo
                        ? 'border-emerald-500/70 bg-emerald-500/15'
                        : 'border-slate-700 bg-slate-950 hover:border-slate-600'
                    }`}
                  >
                    <span className="block font-mono text-[11px] font-bold text-slate-100">
                      {m.titulo}
                    </span>
                    <span className="block text-[11px] text-slate-400">{m.ayuda}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg border border-slate-700 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Leer desde … hasta …
              </span>
              {hayRecorte ? (
                <button
                  type="button"
                  onClick={() => setRecorte({ desde: '', hasta: '' })}
                  className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
                >
                  quitar recorte
                </button>
              ) : null}
            </div>
            <p className="text-[11px] leading-4 text-slate-400">
              Recorta lo que sobra dentro de la línea: el valor se queda con lo que hay entre los
              dos. Déjalos vacíos si la línea ya es el valor.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="space-y-0.5">
                <Label htmlFor="alta-desde" className="font-mono text-[10px] text-slate-400">
                  Empieza tras
                </Label>
                <Input
                  id="alta-desde"
                  value={recorte.desde}
                  onChange={(e) => setRecorte((r) => ({ ...r, desde: e.target.value }))}
                  placeholder="Ej: Fecha:"
                  className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                />
              </div>
              <div className="space-y-0.5">
                <Label htmlFor="alta-hasta" className="font-mono text-[10px] text-slate-400">
                  Termina en
                </Label>
                <Input
                  id="alta-hasta"
                  value={recorte.hasta}
                  onChange={(e) => setRecorte((r) => ({ ...r, hasta: e.target.value }))}
                  placeholder="Ej: ,"
                  className="h-7 border-slate-700 bg-slate-900 px-1 font-mono text-[11px] text-slate-100"
                />
              </div>
            </div>
            <FilasPrueba
              titulo="prueba con la capa actual"
              hayRecorte={hayRecorte}
              base={base}
              valor={prueba.valor}
              casa={prueba.casa}
              sinEfecto={sinEfecto}
              invalida={prueba.invalida}
            />
            {corriendo ? (
              <p className="font-mono text-[10px] leading-3 text-teal-300">
                leyendo la hoja con el motor…
              </p>
            ) : null}
            {infoOcr ? (
              <p className="font-mono text-[10px] leading-3 text-teal-300">{infoOcr}</p>
            ) : null}
            {pruebaOcr ? (
              pruebaOcr.encontrada ? (
                <FilasPrueba
                  titulo={`OCR recién corrido · línea #${pruebaOcr.lineaIdx}`}
                  clase="border-teal-700/60 bg-teal-950/30"
                  hayRecorte={hayRecorte}
                  base={pruebaOcr.base}
                  valor={pruebaOcr.valor}
                  casa={pruebaOcr.casa}
                  sinEfecto={pruebaOcr.sinEfecto}
                  invalida={pruebaOcr.invalida}
                />
              ) : (
                <p className="rounded border border-amber-700/60 bg-amber-950/30 px-2 py-1.5 text-[10px] leading-3 text-amber-200">
                  El OCR recién corrido no encontró el ancla «{propuesta.anclaTexto}»: con esta
                  lectura el campo no resolvería.
                </p>
              )
            ) : null}
            {errorOcr ? (
              <p className="rounded border border-red-800/60 bg-red-950/30 px-2 py-1.5 text-[10px] leading-3 text-red-200">
                {errorOcr}
              </p>
            ) : null}
            {lineas.length ? (
              <div className="space-y-0.5">
                <p
                  className={`font-mono text-[10px] leading-3 ${
                    !hayRecorte
                      ? 'text-slate-500'
                      : vista.invalida || vista.casadas === 0
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }`}
                >
                  {!hayRecorte
                    ? 'sin recorte: el valor es la línea tal como la da la lectura'
                    : vista.invalida
                      ? 'recorte inválido: el motor marcará limpiar_invalido'
                      : vista.casadas === 0
                        ? 'no casa en NINGUNA línea: el motor devuelve el texto CRUDO'
                        : `recorta ${vista.casadas} de ${vista.totales} líneas de la capa OCR`}
                </p>
                {hayRecorte
                  ? vista.vistas.slice(0, 2).map((v) => (
                      <p key={v.i} className="break-all font-mono text-[10px] leading-3 text-slate-400">
                        <span className={v.casa && !v.sinEfecto ? 'text-emerald-400' : 'text-amber-400'}>
                          {v.casa ? (v.sinEfecto ? '~' : '✓') : '⚠'}
                        </span>{' '}
                        #{v.i} {v.formaLinea.slice(0, 26)}
                        {v.casa && !v.sinEfecto
                          ? ` → ${v.formaValor.slice(0, 20)} (${v.largo})`
                          : v.sinEfecto
                            ? ' → sin efecto'
                            : ' → crudo'}
                      </p>
                    ))
                  : null}
              </div>
            ) : (
              <p className="font-mono text-[10px] leading-3 text-slate-500">
                Sin capa OCR a la vista: el recorte se guarda igual y se comprueba en el inspector
                del campo.
              </p>
            )}
            <p className="text-[10px] leading-snug text-slate-500">
              Se guarda como <span className="font-mono">limpiar_valor</span>, el recorte normal del
              molde. El valor se muestra aquí en texto real para comprobarlo; no se guarda en el
              molde.
            </p>
          </div>

          <label className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
            <Checkbox
              checked={obligatorio}
              onCheckedChange={(v) => setObligatorio(Boolean(v))}
              aria-label="Campo obligatorio"
            />
            Campo obligatorio (exige lectura válida al verificar)
          </label>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void correrYProbar()}
            disabled={corriendo}
            className="border-teal-600/60 text-teal-200 hover:bg-teal-900/40"
          >
            {corriendo ? 'corriendo OCR…' : 'Correr OCR'}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              onConfirmar(etiqueta.trim() || propuesta.anclaTexto, modo, obligatorio, recorte)
            }
            disabled={!etiqueta.trim()}
            className="bg-emerald-600 text-white hover:bg-emerald-500"
          >
            Crear campo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** El valor que el motor entregaría, en TEXTO REAL, siempre visible (pedido del
 *  dueño 2026-12-08: hay que ver qué lee para comprobar que funciona). Solo se
 *  pinta en pantalla mientras el diálogo está abierto: no entra al molde. */
function FilasPrueba({
  titulo,
  clase,
  hayRecorte,
  base,
  valor,
  casa,
  sinEfecto,
  invalida,
}: {
  titulo: string;
  clase?: string;
  hayRecorte: boolean;
  base: string;
  valor: string;
  casa: boolean;
  sinEfecto: boolean;
  invalida: boolean;
}) {
  return (
    <div
      className={`space-y-0.5 rounded border px-2 py-1.5 ${
        clase ?? 'border-slate-700 bg-slate-950/60'
      }`}
    >
      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {titulo}
      </p>
      <p className="break-all font-mono text-[11px] leading-4 text-slate-300">
        {!hayRecorte ? (
          <>
            <span className="text-slate-400">valor · {base.length} car · </span>«
            {base || '∅ vacío'}»
          </>
        ) : invalida ? (
          <>
            <span className="text-amber-400">recorte inválido · el motor marcará limpiar_invalido</span>
            <br />
            <span className="text-slate-400">leería · {base.length} car · </span>«{base || '∅ vacío'}»
          </>
        ) : !casa ? (
          <>
            <span className="text-amber-400">
              ⚠ no casa · el motor devuelve el CRUDO · {base.length} car
            </span>
            <br />
            «{base || '∅ vacío'}»
          </>
        ) : sinEfecto ? (
          <>
            <span className="text-amber-400">
              ~ sin efecto · los delimitadores no quitan nada · {valor.length} car
            </span>
            <br />
            «{valor || '∅ vacío'}»
          </>
        ) : (
          <>
            <span className="text-emerald-400">✓ valor final · {valor.length} car · </span>«
            {valor || '∅ vacío'}»
          </>
        )}
      </p>
    </div>
  );
}
