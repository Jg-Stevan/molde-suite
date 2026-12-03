'use client';

// Pestaña «JSON» del Editor Visual, extraída de EditorTab.tsx sin cambiar el
// comportamiento: copiar, descargar plano, descargar con sobre + SHA-256 y
// reemplazar el molde pegando JSON. `jsonAplicar` es estado LOCAL de la pestaña
// (antes vivía en EditorTab y no lo usaba nada más); el único contacto con el
// editor es `setMoldeActual`, la misma ruta que ya usaba el botón.

import { useState } from 'react';
import { crearSobreMolde } from '@molde-suite/scanner-core/contract/sobre';
import { Copy, Download, FileDown, ScanLine } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { erroresMolde, esMoldeUniversal } from '@/lib/molde/universal-types';
import { sinAutoria } from '@/lib/molde/autoría';
import { useStudio } from '@/lib/studio-store';

export default function TabJson() {
  const { molde, setMoldeActual } = useStudio();
  const { toast } = useToast();
  const [jsonAplicar, setJsonAplicar] = useState('');

  function aplicarJson() {
    // G-9: validador REAL — antes un JSON sin `zona` pasaba el chequeo de
    // forma y reventaba el editor al renderizar (campoSel.zona[k], .umbral.toFixed).
    let obj: unknown;
    try {
      obj = JSON.parse(jsonAplicar);
    } catch (e) {
      toast({ title: 'JSON inválido', description: (e as Error).message, variant: 'destructive' });
      return;
    }
    if (!esMoldeUniversal(obj)) {
      const problemas = erroresMolde(obj).slice(0, 3).join(' · ');
      toast({
        title: 'Estructura de molde inválida',
        description: problemas || 'Se espera { tipo: "universal", nombre, campos[] }',
        variant: 'destructive',
      });
      return;
    }
    setMoldeActual(obj);
    setJsonAplicar('');
    toast({ title: 'JSON aplicado al editor', description: 'Recuerda guardar.' });
  }

  function descargarJson() {
    if (!molde) return;
    const blob = new Blob([JSON.stringify(sinAutoria(molde), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${molde.nombre.replace(/\s+/g, '_')}.molde.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // F6: exporte con SOBRE + checksum. Retrocompatible: el botón de arriba sigue
  // exportando el MOLDE PLANO; este produce
  // { tipo, version, nombre, checksum: <sha256 hex del cuerpo>, molde } —
  // Tamiz recalcula el SHA-256 del cuerpo al importar (importarMoldeDesdeTexto)
  // y rechaza si no coincide ("archivo corrompido o alterado"). El checksum se
  // calcula sobre el molde SANO (`sinAutoria`), para que el sobre cubra justo lo
  // que se distribuye.
  async function descargarJsonConChecksum() {
    if (!molde) return;
    try {
      const sobre = await crearSobreMolde(sinAutoria(molde));
      if (!sobre) throw new Error('contexto sin crypto.subtle');
      const blob = new Blob([JSON.stringify(sobre, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${molde.nombre.replace(/\s+/g, '_')}.molde.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast({
        title: 'Descargado con checksum',
        description: 'Tamiz verificará el SHA-256 del molde al importarlo.',
      });
    } catch {
      toast({ title: 'No se pudo calcular el checksum', variant: 'destructive' });
    }
  }

  const jsonVivo = JSON.stringify(molde, null, 2);

  return (
    <>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          className="flex-1 border-slate-700 bg-slate-950 text-xs text-slate-200 hover:bg-slate-800"
          onClick={() => navigator.clipboard.writeText(jsonVivo).then(() => toast({ title: 'JSON copiado' }))}
        >
          <Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="flex-1 border-slate-700 bg-slate-950 text-xs text-slate-200 hover:bg-slate-800"
          onClick={descargarJson}
        >
          <Download className="mr-1.5 h-3.5 w-3.5" /> Descargar
        </Button>
        {/* F6: exporte con sobre + SHA-256 (Tamiz verifica al importar). */}
        <Button
          size="sm"
          variant="outline"
          className="w-full border-slate-700 bg-slate-950 text-xs text-slate-200 hover:bg-slate-800"
          onClick={descargarJsonConChecksum}
          disabled={!molde}
        >
          <FileDown className="mr-1.5 h-3.5 w-3.5" /> Descargar .molde.json (con checksum)
        </Button>
      </div>
      <pre className="scroll-fino max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[10px] leading-relaxed text-slate-300">
        {jsonVivo}
      </pre>
      <div className="space-y-1">
        <Label htmlFor="json-aplicar" className="text-[11px] text-slate-400">Reemplazar por JSON</Label>
        <Textarea
          id="json-aplicar"
          className="min-h-24 border-slate-700 bg-slate-950 font-mono text-[10px] text-slate-100"
          placeholder='{ "tipo": "universal", ... }'
          value={jsonAplicar}
          onChange={(e) => setJsonAplicar(e.target.value)}
        />
        <Button
          size="sm"
          className="w-full bg-indigo-600 text-xs hover:bg-indigo-700"
          onClick={aplicarJson}
          disabled={!jsonAplicar.trim()}
        >
          <ScanLine className="mr-1.5 h-3.5 w-3.5" /> Aplicar al editor
        </Button>
      </div>
    </>
  );
}
