'use client';

// Diálogo «Declarar dato del resumen» (plan §8): el dueño marca el RÓTULO
// impreso en la capa OCR, pone el nombre del dato y elige por dónde se lee el
// valor. Todo lo resuelve el builder puro de lib/molde/declaracion-resumen.ts.

import { useState } from 'react';
import { ScanText } from 'lucide-react';

import { Button } from '@/components/ui/button';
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
import type { ModoLectura } from '@/lib/molde/declaracion-resumen';

const SUGERENCIAS = [
  'Emisor',
  'Receptor',
  'Importe',
  'Fecha de emisión',
  'Fecha de pago',
  'Forma de pago',
  'N.º de recibo',
];

const MODOS: { id: ModoLectura; titulo: string; ayuda: string }[] = [
  {
    id: 'mismo_renglon',
    titulo: 'Mismo renglón',
    ayuda: 'Lo que sigue al rótulo en la misma línea (p. ej. «N.º Recibo: REC-…»).',
  },
  {
    id: 'abajo',
    titulo: 'El renglón de abajo',
    ayuda: 'El valor está en la línea siguiente (p. ej. bajo «Forma de pago:»).',
  },
  {
    id: 'arriba',
    titulo: 'El renglón de arriba',
    ayuda: 'El valor está encima del rótulo (la fecha sobre «Fecha de pago:»).',
  },
];

interface Props {
  abierto: boolean;
  /** Texto de las palabras marcadas (el rótulo impreso). */
  textoAncla: string;
  onCerrar: () => void;
  onConfirmar: (rotulo: string, modo: ModoLectura) => void;
}

export default function DeclararDatoResumen({ abierto, textoAncla, onCerrar, onConfirmar }: Props) {
  // El padre monta el diálogo al abrirlo: el estado nace ya con el ancla
  // marcada (sin efectos que resincronicen).
  const [rotulo, setRotulo] = useState(textoAncla);
  const [modo, setModo] = useState<ModoLectura>('mismo_renglon');

  return (
    <Dialog open={abierto} onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="max-w-lg border-slate-800 bg-slate-900 text-slate-100">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm font-bold text-white">
            <ScanText className="h-4 w-4 text-indigo-400" aria-hidden />
            Declarar dato del resumen
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            Marca el <strong className="text-slate-200">rótulo impreso</strong>, no el valor: el
            dato se lee del texto OCR reconocido al pulsar «Leer documento».
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-lg border border-emerald-700/40 bg-emerald-950/25 px-2.5 py-1.5 font-mono text-[11px] text-emerald-200">
            Ancla marcada: «{textoAncla || '—'}»
          </div>

          <div className="space-y-1">
            <Label htmlFor="rotulo-dato" className="font-mono text-[11px] text-slate-300">
              Nombre del dato en el resumen
            </Label>
            <Input
              id="rotulo-dato"
              value={rotulo}
              onChange={(e) => setRotulo(e.target.value)}
              placeholder="Emisor, Importe, Fecha de pago…"
              className="border-slate-700 bg-slate-950 font-mono text-xs"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              {SUGERENCIAS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRotulo(s)}
                  className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300 transition hover:border-indigo-500/60 hover:text-indigo-200"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="font-mono text-[11px] text-slate-300">¿Dónde está el valor?</span>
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
                        ? 'border-indigo-500/70 bg-indigo-500/15'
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
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => onConfirmar(rotulo.trim() || textoAncla, modo)}
            disabled={!textoAncla}
            className="bg-emerald-600 text-white hover:bg-emerald-500"
          >
            Declarar dato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
