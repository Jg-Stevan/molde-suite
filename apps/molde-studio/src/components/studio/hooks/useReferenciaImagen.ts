'use client';

// Referencia de imagen de la página (extraído de EditorTab.tsx).
//
// El escaneo de referencia es lo que alimenta el lienzo y la capa OCR: se sube
// con `repo.subirArchivo` y se guarda en `molde.paginasRef` como URL (clave
// idb: en modo estático). `useUrlResuelta` convierte esa clave en una URL que
// `<img>` puede pintar.

import { useRef, useState } from 'react';

import { useToast } from '@/hooks/use-toast';
import { renderDocumento } from '@/lib/ocr/pdf-client';
import { repo, useUrlResuelta } from '@/lib/repo';
import { useStudio } from '@/lib/studio-store';
import type { MoldeDeAutoria } from '@/lib/molde/autoría';

export function useReferenciaImagen(
  molde: MoldeDeAutoria | null,
  pagina: number,
  setMoldeActual: (m: MoldeDeAutoria) => void,
) {
  const { toast } = useToast();
  const [subiendo, setSubiendo] = useState(false);
  const inputImagenRef = useRef<HTMLInputElement>(null);

  const imagenRef = molde?.paginasRef?.find((p) => p.pagina === pagina)?.imagen ?? null;
  // URL lista para <img> (resuelve claves idb: a object URLs en modo estático).
  const imagenRefVisual = useUrlResuelta(imagenRef);
  // Un `imagen` que no es URL resoluble (nombre suelto heredado de un sidecar, p.
  // ej.) pinta un lienzo vacío SIN decir nada: el `onError` del <img> lo marca y el
  // editor cae en el panel «Sube el escaneo de referencia», que es la salida honesta.
  // El flag va CLAVEADO a la URL: cambiar de escaneo lo apaga solo, sin efecto
  // (react-hooks/set-state-in-effect).
  const [rotaEn, setRotaEn] = useState<{ img: string | null; v: boolean }>({
    img: imagenRef,
    v: false,
  });
  const refRota = rotaEn.img === imagenRef && rotaEn.v;
  const setRefRota = (v: boolean) => setRotaEn({ img: imagenRef, v });

  /** Sube el escaneo de referencia de la página actual. Si el archivo es un
      PDF multipágina, importa TODAS sus páginas de una sola vez: la página 1
      del PDF cae en la página actual del molde y las siguientes se encadenan
      a continuación (cada una con su escaneo listo para su capa OCR). */
  async function subirImagen(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f || !molde) return;
    // Fase 3.2 (G-12): aceptar también PDF como referencia — se rasteriza a
    // PNG antes de subirla, así el editor siempre trabaja con imagen.
    setSubiendo(true);
    try {
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
        const doc = await renderDocumento(f);
        if (doc.canvases.length === 0) throw new Error('El PDF no tiene páginas');
        const base = f.name.replace(/\.pdf$/i, '');
        const entradas: { pagina: number; imagen: string }[] = [];
        for (let i = 0; i < doc.canvases.length; i++) {
          const blob = await new Promise<Blob | null>((res) => doc.canvases[i].toBlob(res, 'image/png'));
          if (!blob) throw new Error(`No se pudo rasterizar la página ${i + 1} del PDF`);
          const archivo = new File([blob], `${base}-p${pagina + i}.png`, { type: 'image/png' });
          const subida = await repo.subirArchivo(archivo, archivo.name);
          if (!subida.ok) throw new Error(subida.error);
          entradas.push({ pagina: pagina + i, imagen: subida.data.url });
        }
        const desde = pagina;
        const hasta = pagina + doc.canvases.length - 1;
        // getState(): hemos esperado (rasterizar + subir N páginas). El closure
        // `molde` es el snapshot de cuando entró el usuario; escribir sobre él
        // borraría lo que se editó mientras duraba la subida. Mismo criterio que
        // onGuardarLayout más abajo.
        const actual = useStudio.getState().molde;
        if (!actual) throw new Error('El molde se cerró durante la subida');
        const otras = (actual.paginasRef ?? []).filter((p) => p.pagina < desde || p.pagina > hasta);
        setMoldeActual({
          ...actual,
          // Se reemplaza SOLO `imagen`: `votosRef`, `ocrRef` y `imagenHash` de la
          // página sobrevivieron a la rasterización y son lo que sostiene las
          // anclas del arnés (regla 5 — perderlos deja el editor sin capa mapeada).
          paginasRef: [
            ...otras,
            ...entradas.map((e) => ({
              ...(actual.paginasRef?.find((q) => q.pagina === e.pagina) ?? {}),
              ...e,
            })),
          ].sort((a, b) => a.pagina - b.pagina),
        });
        toast({
          title:
            entradas.length > 1
              ? `PDF importado: ${entradas.length} páginas → molde ${desde}–${hasta}`
              : `Escaneo de referencia cargado (página ${pagina})`,
          description:
            entradas.length > 1
              ? 'Cada página del molde recibió su escaneo. Activa la Capa OCR página por página para mapearlas.'
              : undefined,
        });
      } else {
        if (f.type && !/^image\/(png|jpe?g|webp|heic|heif)$/.test(f.type)) {
          // Fase 3.2 (N-13): rechazo explícito, nunca silencioso.
          toast({ title: 'Formato no soportado', description: `${f.name} (${f.type}) — usa PNG, JPEG, WebP, HEIC o PDF.`, variant: 'destructive' });
          return;
        }
        const subida = await repo.subirArchivo(f, f.name);
        if (!subida.ok) {
          toast({ title: 'Error al subir imagen', description: subida.error, variant: 'destructive' });
          return;
        }
        const url = subida.data.url;
        const actual = useStudio.getState().molde;
        if (!actual) throw new Error('El molde se cerró durante la subida');
        const otras = (actual.paginasRef ?? []).filter((p) => p.pagina !== pagina);
        const anterior = actual.paginasRef?.find((p) => p.pagina === pagina) ?? {};
        setMoldeActual({
          ...actual,
          paginasRef: [...otras, { ...anterior, pagina, imagen: url }].sort((a, b) => a.pagina - b.pagina),
        });
        toast({ title: `Escaneo de referencia cargado (página ${pagina})` });
      }
    } catch (err) {
      toast({ title: 'Error al procesar el archivo', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSubiendo(false);
      if (inputImagenRef.current) inputImagenRef.current.value = '';
    }
  }

  return { subiendo, inputImagenRef, imagenRef, imagenRefVisual, refRota, setRefRota, subirImagen };
}
