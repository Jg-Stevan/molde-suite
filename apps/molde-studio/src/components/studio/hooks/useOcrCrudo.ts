'use client';

// Vista del OCR CRUDO del motor de campo: Tesseract.js `4.0.0_fast` (spa) en
// PSM 3, la cadena que usa la corrida del verificador (`ocr-tesseract.ts`).
//
// Es una lectura INDEPENDIENTE: no toca la capa del editor (LiteRT
// PP-OCRv6-Small), ni sus líneas excluidas, ni las palabras señaladas, ni el
// sidecar guardado. Se ve el texto tal cual sale del motor porque las trampas
// de la receta son del OCR, no del molde — R8 (el motor fusiona la fila impresa
// en UNA línea), las tildes que se caen y las palabras partidas. Sin esto,
// declarar `fila` o `limpiar_valor` es adivinar.
//
// Marco de las cajas: el canvas del motor (lado mayor 1600 px), que NO es el
// marco de la página normalizada en el que vive el molde (R10). Se dice en la UI
// para que nadie copie un `x` de aquí al spec.

import { useCallback, useState } from 'react';
import { canvasMotorDe } from '@/lib/molde/canvas-url';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { ocrCrudoPaginaTesseract } from '@/lib/ocr/ocr-tesseract';

export interface OcrCrudo {
  key: string;
  texto: string;
  lines: LineaOcr[];
  conf: number | null;
  ms: number;
  dims: { w: number; h: number };
}

export function useOcrCrudo(imagenRef: string | null, pagina: number) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<'inactivo' | 'cargando' | 'listo' | 'error'>('inactivo');
  const [error, setError] = useState<string | null>(null);
  const [crudo, setCrudo] = useState<OcrCrudo | null>(null);
  const clave = imagenRef ? `${imagenRef}@p${pagina}` : null;

  /** Botón «ver tesseract fast psm3 crudo»: abre con lo ya medido si no cambió la
   *  imagen/página; si no hay capa para esta clave, corre el motor y abre. */
  const verCrudo = useCallback(async () => {
    if (!imagenRef) {
      setError('No hay imagen de referencia en esta página: sube el escaneo primero.');
      setEstado('error');
      setAbierto(true);
      return;
    }
    const key = `${imagenRef}@p${pagina}`;
    if (crudo && crudo.key === key) {
      setAbierto(true);
      return;
    }
    setAbierto(true);
    setEstado('cargando');
    setError(null);
    const t0 = performance.now();
    try {
      const canvas = await canvasMotorDe(imagenRef);
      const res = await ocrCrudoPaginaTesseract(canvas);
      setCrudo({
        key,
        texto: res.texto,
        lines: res.lines,
        conf: res.conf,
        ms: Math.round(performance.now() - t0),
        dims: { w: canvas.width, h: canvas.height },
      });
      setEstado('listo');
    } catch (e) {
      // El worker avisa de su propio fallo por consola; aquí manda el mensaje de
      // `conRecuperación`, que ya trae la causa del segundo intento.
      setError(e instanceof Error ? e.message : String(e));
      setEstado('error');
    }
  }, [imagenRef, pagina, crudo]);

  return { abierto, setAbierto, estado, error, crudo, verCrudo, clave };
}
