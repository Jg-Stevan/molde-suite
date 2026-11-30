'use client';

// Capa OCR del editor (extraída de EditorTab.tsx).
//
// El toggle activa OCR de página completa (ocrLines, motor único LiteRT
// PP-OCRv6-Small a lado EXACTAMENTE 1600) y resalta cada línea reconocida sobre
// el lienzo (velo de color, SIN cajas): feedback visual de QUÉ ve el OCR y
// DÓNDE — imprescindible para calibrar anclas y decidir estrategias.
//
// La capa se cachea por clave `imagen@página`: alternar el toggle o cambiar de
// página no re-ejecuta OCR salvo que la referencia de esa página cambie (las
// URLs /uploads son UUID únicos e inmutables — misma garantía que canvasCache).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useToast } from '@/hooks/use-toast';
import { canvasMotorDe } from '@/lib/molde/canvas-url';
import type { LineaOcr } from '@/lib/molde/types';
import { ocrLines, setOcrProgress } from '@/lib/ocr/ocr-client';

/** Set compartido «sin cajas eliminadas»: identidad estable para memo/deps. */
const SIN_ELIMINADAS: ReadonlySet<number> = new Set();
/** Set compartido «sin palabras señaladas»: identidad estable para memo/deps. */
const SIN_PALABRAS: ReadonlySet<string> = new Set();

export interface OcrCapa {
  key: string;
  lines: LineaOcr[];
  dims: { w: number; h: number };
  conf: number | null;
  ms: number;
}

export function useCapaOcr(imagenRef: string | null, pagina: number, moldeId: string | null) {
  const { toast } = useToast();

  const [verOcr, setVerOcr] = useState(false);
  const [ocrCapa, setOcrCapa] = useState<OcrCapa | null>(null);
  const [ocrEstado, setOcrEstado] = useState<'inactivo' | 'cargando' | 'listo' | 'error'>('inactivo');
  const [ocrProgreso, setOcrProgreso] = useState(0);
  const [ocrError, setOcrError] = useState<string | null>(null);
  // Reintento manual de la capa (botón «Reconocer texto» tras un error): cada
  // incremento vuelve a disparar el efecto de ejecución para la misma clave.
  const [ocrIntento, setOcrIntento] = useState(0);
  // Líneas eliminadas de la capa OCR (ruido: mal ubicadas o sin texto), por clave
  // imagen@página: cambiar de página/referencia arranca con la capa limpia y
  // re-ejecutar OCR resetea (los índices apuntaban al resultado anterior).
  const [ocrExcluidas, setOcrExcluidas] = useState<{ key: string; set: Set<number> } | null>(null);
  // ---- Modo señalar texto: cajas por PALABRA clickeables sobre el escaneo,
  // marca verde por palabra y barra con lo señalado (copiar/limpiar). ----
  const [senalarTexto, setSenalarTexto] = useState(false);
  const [palabrasMarcadas, setPalabrasMarcadas] = useState<{ key: string; set: Set<string> } | null>(null);
  // ---- Capa OCR EDITABLE (mapear estructura): modo mapeo con resaltados clicables,
  // menú contextual por línea, lista buscable y sugerencias de ancla. ----
  const [mapearOcr, setMapearOcr] = useState(false);

  const ocrCapaKey = imagenRef ? `${imagenRef}@p${pagina}` : null;

  const ejecutarOcrCapa = useCallback(async () => {
    if (!imagenRef || !moldeId) return;
    setOcrEstado('cargando');
    setOcrProgreso(0);
    setOcrError(null);
    setOcrProgress((m) => {
      if (m.status === 'recognizing text') setOcrProgreso(Math.min(99, Math.round(m.progress * 100)));
    });
    const t0 = performance.now();
    try {
      // Motor único: LiteRT PP-OCRv6-Small (el más preciso del scorecard:
      // 10/10 etiquetas, 9/9 campos) sobre el ORIGINAL escalado a lado mayor
      // EXACTAMENTE 1600 (no sobre el render de 1000 px del editor, que sigue
      // siendo el sistema de coordenadas de calibración).
      const canvas = await canvasMotorDe(imagenRef);
      const { lines, conf } = await ocrLines(canvas);
      setOcrCapa({
        key: `${imagenRef}@p${pagina}`,
        lines,
        dims: { w: canvas.width, h: canvas.height },
        conf,
        ms: Math.round(performance.now() - t0),
      });
      // Nueva lectura → índices nuevos: las líneas eliminadas y las palabras
      // señaladas apuntaban al resultado anterior.
      setOcrExcluidas(null);
      setPalabrasMarcadas(null);
      setOcrEstado('listo');
      setOcrProgreso(100);
      const lado = Math.max(canvas.width, canvas.height);
      toast({
        title: `Capa OCR: ${lines.length} línea${lines.length === 1 ? '' : 's'} reconocidas`,
        description:
          conf !== null
            ? `Confianza media ${(conf * 100).toFixed(0)}% · ${Math.round(performance.now() - t0)} ms · LiteRT PP-OCRv6 a ${lado} px. El resaltado es lo que el OCR ve en esta página.`
            : `Confianza no reportada por el motor · ${Math.round(performance.now() - t0)} ms · LiteRT PP-OCRv6 a ${lado} px.`,
      });
    } catch (e) {
      setOcrEstado('error');
      setOcrError((e as Error).message);
      toast({
        title: 'La capa OCR falló',
        description: (e as Error).message,
        variant: 'destructive',
      });
    } finally {
      setOcrProgress(null);
    }
  }, [imagenRef, pagina, moldeId, toast]);

  // Guarda de re-ejecución vía ref: solo corre el OCR cuando la clave
  // imagen@página NO tiene resultado cacheado (activar toggle, cambiar de
  // página o reemplazar la referencia dispara una clave nueva). El sync de la
  // ref va en SU propio efecto para que corra antes del trigger en cada commit.
  const ocrCapaKeyHecha = useRef<string | null>(null);
  useEffect(() => {
    ocrCapaKeyHecha.current = ocrCapa?.key ?? null;
  });

  // Al activar el toggle (o cambiar página/referencia con la capa activa) se
  // ejecuta el OCR si no hay resultado cacheado para esa clave. Patrón .then
  // (F5.3): nunca setState síncrono dentro del efecto. ocrIntento permite
  // reintentar desde «Reconocer texto» tras un error sin cambiar la clave.
  useEffect(() => {
    if (!verOcr || !ocrCapaKey) return;
    if (ocrCapaKeyHecha.current === ocrCapaKey) return;
    void Promise.resolve().then(ejecutarOcrCapa);
  }, [verOcr, ocrCapaKey, ejecutarOcrCapa, ocrIntento]);

  // Capa OCR vigente para la página/referencia actual. NO depende del toggle
  // del overlay: el tab «OCR» y las sugerencias de ancla usan el caché aunque
  // las líneas estén ocultas en el lienzo.
  const ocrCapaVigente = ocrCapa && ocrCapa.key === ocrCapaKey ? ocrCapa : null;

  // Índices eliminados de la capa VIGENTE (sobre ocrCapa.lines). Si la clave no
  // coincide (otra página/referencia), la capa arranca sin eliminadas.
  const ocrExcluidasVigentes: ReadonlySet<number> =
    ocrExcluidas && ocrCapaKey !== null && ocrExcluidas.key === ocrCapaKey ? ocrExcluidas.set : SIN_ELIMINADAS;

  // Líneas sin texto reconocido aún NO eliminadas — alimenta la acción «Quitar vacías».
  const nVaciasPendientes = useMemo(() => {
    if (!ocrCapaVigente) return 0;
    return ocrCapaVigente.lines.reduce(
      (n, l, i) => (l.texto.trim() === '' && !ocrExcluidasVigentes.has(i) ? n + 1 : n),
      0,
    );
  }, [ocrCapaVigente, ocrExcluidasVigentes]);

  // Palabras señaladas de la capa VIGENTE (id = línea:palabra). Igual que las
  // excluidas, la marca vive por clave imagen@página.
  const palabrasMarcadasVigentes: ReadonlySet<string> =
    palabrasMarcadas && ocrCapaKey !== null && palabrasMarcadas.key === ocrCapaKey
      ? palabrasMarcadas.set
      : SIN_PALABRAS;
  const palabrasMarcadasLista = useMemo(() => {
    if (!ocrCapaVigente || palabrasMarcadasVigentes.size === 0) return [];
    const out: { id: string; texto: string; conf: number }[] = [];
    ocrCapaVigente.lines.forEach((l, i) => {
      if (ocrExcluidasVigentes.has(i)) return;
      l.palabras.forEach((w, j) => {
        const id = `${i}:${j}`;
        if (palabrasMarcadasVigentes.has(id) && w.texto.trim() !== '') {
          out.push({ id, texto: w.texto, conf: w.conf });
        }
      });
    });
    return out;
  }, [ocrCapaVigente, ocrExcluidasVigentes, palabrasMarcadasVigentes]);
  const confMarcadas = palabrasMarcadasLista.length
    ? palabrasMarcadasLista.reduce((acc, p) => acc + (p.conf >= 0 ? p.conf : 0), 0) / palabrasMarcadasLista.length
    : null;

  /** Texto señalado en orden de lectura (una línea por renglón del OCR). */
  function textoMarcado(): string {
    if (!ocrCapaVigente) return '';
    const lineas: string[] = [];
    ocrCapaVigente.lines.forEach((l, i) => {
      if (ocrExcluidasVigentes.has(i)) return;
      const ws = l.palabras
        .filter((w, j) => palabrasMarcadasVigentes.has(`${i}:${j}`) && w.texto.trim() !== '')
        .map((w) => w.texto);
      if (ws.length) lineas.push(ws.join(' '));
    });
    return lineas.join('\n');
  }

  function alternarPalabra(id: string) {
    if (!ocrCapaKey) return;
    setPalabrasMarcadas((prev) => {
      const base = prev && prev.key === ocrCapaKey ? prev.set : new Set<string>();
      const next = new Set(base);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { key: ocrCapaKey, set: next };
    });
  }

  /** Botón «Reconocer texto»: corre (o reutiliza) la capa OCR del motor único y
      activa el modo señalar; un segundo clic sale del modo. */
  function reconocerTexto() {
    if (!imagenRef) {
      toast({ title: 'Falta la imagen de referencia', description: 'Sube el escaneo de esta página.', variant: 'destructive' });
      return;
    }
    if (senalarTexto) {
      setSenalarTexto(false);
      return;
    }
    setMapearOcr(false);
    setVerOcr(true);
    setSenalarTexto(true);
    // Sin capa vigente (o tras un error) fuerza la ejecución aunque verOcr ya
    // estuviera activo: el efecto depende de ocrIntento además de la clave.
    if (!ocrCapaVigente && ocrEstado !== 'cargando') setOcrIntento((n) => n + 1);
  }

  return {
    verOcr, setVerOcr,
    ocrEstado, ocrProgreso, ocrError,
    ocrCapa, ocrCapaKey, ocrCapaVigente, ocrExcluidasVigentes, ejecutarOcrCapa,
    setOcrExcluidas, setPalabrasMarcadas,
    senalarTexto, setSenalarTexto,
    mapearOcr, setMapearOcr,
    palabrasMarcadasLista, palabrasMarcadasVigentes, confMarcadas,
    nVaciasPendientes,
    textoMarcado, alternarPalabra, reconocerTexto,
  };
}
