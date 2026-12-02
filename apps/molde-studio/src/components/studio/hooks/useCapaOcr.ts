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
import { cargarOcr, guardarAnotaciones, guardarOcr, ocrRefDe, uuidDeImagen } from '@/lib/ocr/ocr-persistencia';
import { useStudio } from '@/lib/studio-store';

/** Identidad del motor en el sidecar OCR (mismo que ejecuta la capa). */
const MOTOR_OCR = 'litert-ppocrv6-small@1600';
const IDIOMA_OCR = 'es';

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

  /** Anota el puntero del OCR en `molde.paginasRef` (best-effort). Lee el molde
      del store en el momento (el OCR tarda; el closure puede estar viejo) y
      solo toca la entrada de ESTA imagen — si el usuario cambió el escaneo de
      la página mientras corría el OCR, el puntero viejo no se escribe. */
  const anotarOcrEnMolde = useCallback(
    (url: string, imagenHash: string) => {
      const actual = useStudio.getState().molde;
      const idx = actual?.paginasRef?.findIndex((p) => p.pagina === pagina && p.imagen === imagenRef) ?? -1;
      if (!actual || !actual.paginasRef || idx < 0) return;
      const entrada = actual.paginasRef[idx];
      const paginasRef = actual.paginasRef.map((p, i) =>
        i === idx ? { ...p, ocrRef: url, imagenHash } : p,
      );
      // Sin cambios reales no se escribe (evita rerenders/estado sucio inútil).
      if (entrada.ocrRef === url && entrada.imagenHash === imagenHash) return;
      useStudio.getState().setMoldeActual({ ...actual, paginasRef });
    },
    [imagenRef, pagina],
  );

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
      // Reuso primero: si el documento ya tiene OCR guardado (sidecar servido
      // por /api/ocr y ligado a ESTA imagen), se usa sin re-ejecutar el motor.
      const guardado = await cargarOcr(imagenRef);
      if (guardado) {
        const clave = `${imagenRef}@p${pagina}`;
        setOcrCapa({
          key: clave,
          lines: guardado.lineas,
          dims: guardado.dims,
          conf: guardado.conf,
          ms: Math.round(performance.now() - t0),
        });
        // Anotaciones del mapeo: solo se recuperan las que siguen apuntando a la
        // MISMA palabra (si el OCR cambió, los índices ya no significan lo mismo).
        const ids = (guardado.señaladas ?? [])
          .filter((s) => {
            const [i, j] = s.id.split(':').map(Number);
            return guardado.lineas[i]?.palabras[j]?.texto === s.texto;
          })
          .map((s) => s.id);
        const excluidas = (guardado.excluidas ?? []).filter(
          (n) => Number.isInteger(n) && n >= 0 && n < guardado.lineas.length,
        );
        setPalabrasMarcadas(ids.length ? { key: clave, set: new Set(ids) } : null);
        setOcrExcluidas(excluidas.length ? { key: clave, set: new Set(excluidas) } : null);
        setOcrEstado('listo');
        setOcrProgreso(100);
        // El molde puede no conocer el sidecar (OCR guardado antes de anotar el
        // puntero, o molde restaurado sin él): se escribe ahora.
        const ref = ocrRefDe(imagenRef);
        if (ref) anotarOcrEnMolde(ref, guardado.imagenHash);
        const extras =
          (ids.length ? `${ids.length} palabra${ids.length === 1 ? '' : 's'} señalada${ids.length === 1 ? '' : 's'}` : '') +
          (excluidas.length ? `${ids.length ? ' y ' : ''}${excluidas.length} línea${excluidas.length === 1 ? '' : 's'} excluida${excluidas.length === 1 ? '' : 's'}` : '');
        toast({
          title: `Capa OCR recuperada: ${guardado.lineas.length} línea${guardado.lineas.length === 1 ? '' : 's'} del documento`,
          description:
            `Guardada con el escaneo (${guardado.motor}) — sin re-ejecutar OCR.` +
            (extras ? ` Restauradas ${extras}.` : ''),
        });
        return;
      }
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
      // Persistencia por documento (recomendación 1): sidecar + puntero ocrRef.
      // No se espera para no retrasar el feedback; los errores se avisan.
      void (async () => {
        if (!uuidDeImagen(imagenRef)) return; // modo estático: no hay sidecar
        const res = await guardarOcr(imagenRef, {
          motor: MOTOR_OCR,
          idioma: IDIOMA_OCR,
          conf,
          dims: { w: canvas.width, h: canvas.height },
          lineas: lines,
        });
        if (!res) {
          toast({
            title: 'No se pudo guardar el OCR con el documento',
            description: 'La capa funciona igual; se volverá a reconocer la próxima vez.',
            variant: 'destructive',
          });
          return;
        }
        anotarOcrEnMolde(res.url, res.imagenHash);
      })();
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
  }, [imagenRef, pagina, moldeId, toast, anotarOcrEnMolde]);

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

  // ---- Persistencia de las ANOTACIONES del mapeo (señaladas / excluidas) ----
  // Van al mismo sidecar del documento (fuera del repo): así lo que el operador
  // marcó sobrevive a recargar, y el texto del documento no entra al .molde.json.
  // Se agrupa con debounce: cada clic no dispara un PUT.
  const ultimasAnotaciones = useRef<string | null>(null);
  useEffect(() => {
    if (!imagenRef || !ocrCapaVigente) return;
    // Nada tocado todavía: no se escribe (no sea que se borren las guardadas).
    if (!palabrasMarcadas && !ocrExcluidas) return;
    if (uuidDeImagen(imagenRef) === null) return; // modo estático: no hay sidecar
    const ids = [...palabrasMarcadasVigentes].sort().map((id) => {
      const [i, j] = id.split(':').map(Number);
      return { id, texto: ocrCapaVigente.lines[i]?.palabras[j]?.texto ?? '' };
    });
    const idx = [...ocrExcluidasVigentes].sort((a, b) => a - b);
    const firma = JSON.stringify([ids, idx]);
    if (firma === ultimasAnotaciones.current) return;
    const t = setTimeout(() => {
      ultimasAnotaciones.current = firma;
      void guardarAnotaciones(imagenRef, { señaladas: ids, excluidas: idx });
    }, 400);
    return () => clearTimeout(t);
  }, [
    imagenRef,
    ocrCapaVigente,
    palabrasMarcadas,
    ocrExcluidas,
    palabrasMarcadasVigentes,
    ocrExcluidasVigentes,
  ]);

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
