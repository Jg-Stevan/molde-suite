'use client';

// Verificación — Universal Document Inspector (diseño Stitch v3 "mejor así"):
// izquierda: overlay forense por corrida/página con estados GT/Tenue/Ausente
// y botón "Volver al Editor";
// derecha: barra de filtros de sección + panel fijo "Métricas de Medición y
// Precisión General" (campos obligatorios + regla crítica), listas planas de
// datos variables y anclas OCR, recortes forenses con chip de veredicto
// global + modal de reporte JSON para el agente de código.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AlertTriangle, ArrowLeft, Braces, ChartColumn, CheckCircle2, ChevronLeft, ChevronRight, Circle, ClipboardCopy, Crosshair, Crop, FileJson, ListChecks, Loader2, Maximize2, Pencil, Plus, RefreshCw, ShieldAlert, Shuffle, Terminal, Upload, X, XCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { setOcrProgress } from '@/lib/ocr/ocr-client';
import { terminarOcrTesseract } from '@/lib/ocr/ocr-tesseract';
import { renderArchivos, renderDocumento } from '@/lib/ocr/pdf-client';
// Fase E-3: Verificación evalúa sobre el techo del motor (1600, sin agrandar),
// la imagen que Tamiz mide en campo. El editor sigue dibujando a 1000 px.
import { LADO_OCR_MOTOR } from '@molde-suite/scanner-core/molde/escala-ocr';
import { evaluarDocumentoUniversal } from '@/lib/molde/universal-engine';
import type { OrigenQuad } from '@molde-suite/scanner-core/core/image-processor';
// Normalización (plan warp+OCR 2026-11-30): detector OpenCV → warp + deskew +
// filtro de Tamiz en UNA pasada; el motor/OCR leen el original warpeado.
import { normalizarPagina, type SenalRecorte } from '@/lib/molde/normalizar';
import { votosDeReferencia } from '@/lib/molde/votos-referencia';
import { UMBRAL_APROBADO, type ResultadoCampoUniversal } from '@/lib/molde/universal-types';
import { repo } from '@/lib/repo';
import { aplicarConfigResumen, resumenDeCorrida, type FilaResumenCorrida } from '@/lib/molde/resumen-corrida';
import ResumenCorridaPanel from '@/components/studio/ResumenCorridaPanel';
import { TarjetaRecorte } from './VerificacionTarjetas';
import {
  COLOR_VEREDICTO,
  corridaDesactualizada,
  detalleObligatorio,
  insigniaUbicacion,
  cajaPintada,
  rotuloDocumentoNoIdentificado,
  rotuloRecorte,
  ubicacionVerificada,
  veredictoDe,
  type PruebaDetalle,
  type SeccionVista,
  type Veredicto,
} from './verificacion-veredictos';
import { useStudio, type PruebaDB } from '@/lib/studio-store';
import type { Quad } from '@molde-suite/scanner-core/core/types';

/** Huella de la normalización de UNA página, persistida dentro del reporte:
 *  responde sin ambigüedad si hubo warp de perspectiva y de dónde salió el quad. */
interface ForenseQuad {
  origen: OrigenQuad | null;
  warped: boolean;
  deskew: number | null;
  quad: [number, number][] | null;
  dims: { w: number; h: number } | null;
  /**
   * Imagen con la que se MIDIERON las firmas/checks/manuscritos de esta página:
   * 'bw' = recorte sobre el filtro de Tamiz (`opts.canvasesBw`), 'original' =
   * recorte sobre el warpeado a escala de grises (comportamiento histórico),
   * null = sin normalización (kill-switch apagado, no hay huella que reportar).
   */
  tintaFuente: 'bw' | 'original' | null;
  /**
   * Lados del encuadre por donde el papel SE SALE (2026-11-30): `inf-izq`,
   * `inferior` (esquinas de `esquinasDeActa`) y `cuadro-<lado>` (anillo de
   * `papelPorLado`). `null` = corrida sin huella de normalización; `[]` = la hoja
   * entra entera. Es la señal que deja de ser silenciosa: sin ella el warp
   * normaliza el quad a 0-1 y un pie cortado comprime todas las `y` sin rastro.
   */
  recorteLados: string[] | null;
  /** Grados que el PERFIL DE PROYECCIÓN enderezó antes del warp (0 o 90). Es el
   *  único giro: el motor no sondea el SENTIDO de la hoja, las fotos llegan
   *  derechas y lo que se muestra es lo que se leyó (regla 5). */
  ejesGrados: number | null;
}

const SIN_WARP: ForenseQuad = {
  origen: null,
  warped: false,
  deskew: null,
  quad: null,
  dims: null,
  tintaFuente: null,
  recorteLados: null,
  ejesGrados: null,
};

/** Tope de la hoja ampliada: va DIRECTO sobre la imagen, no sobre una caja con
 *  `aspect-ratio`. Con `width` explícito + `aspect-ratio` + `max-height` solo el
 *  alto se topa, `object-contain` deja bandas vacías y el overlay porcentual se
 *  desalinea (medido: 900×1098 → 732×502, ratio 1,46 ≠ 0,82). Topando la imagen
 *  en vh/vw el navegador respeta su ratio intrínseca (→ 402×490) y la caja
 *  inline-block abraza lo dibujado: las marcas caen sobre su texto. Descuenta
 *  cabecera (~52px) y padding del área (32px), con algo de margen. */
const TOPE_HOJA_AMPLIADA: CSSProperties = {
  maxHeight: 'calc(92vh - 96px)',
  maxWidth: 'calc(min(1200px, 94vw) - 40px)',
};

/** Quad → 4 esquinas [x,y] en 0-1 (cuatro decimales bastan para auditar). */
function serializarQuad(q: Quad): [number, number][] {
  return q.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4] as [number, number]);
}

interface FilaLista {
  clave: string;
  etiqueta: string;
  valor: string;
  destacado?: boolean;
  /** Estado del campo cuando no es 'ok' (mismo chip que el resumen). */
  estado?: FilaResumenCorrida['estado'];
  /** Posición inferida por el arnés geométrico (no leída del ancla). */
  inferido?: boolean;
}

const ESTADO_LISTA: Record<NonNullable<FilaResumenCorrida['estado']>, string> = {
  no_encontrado: 'sin lectura',
  requiere_revision: 'revisar',
  firma_pendiente: 'falta firma',
};

/** Cajas de los campos sobre la hoja ya normalizada (porcentajes del `rect`).
 *  Se usa en el visor forense y en la hoja ampliada, con las mismas cajas: allí
 *  es donde se ve si una fila —p. ej. la de «Firma» pegada al borde inferior del
 *  quad— está dentro de la página o amputada por el warp.
 *
 *  La tinta (firmas, checks, presencia, manuscritos) SOLO se dibuja donde hay
 *  evidencia de su posición (`ubicacionVerificada`): una caja de plantilla sobre
 *  un campo cuyo ancla no se leyó tapa datos y miente. El texto conserva su caja
 *  aunque caiga en fallback — es la fila que hay que ir a mirar.
 *
 *  ENCUADRE (ronda #33, decisión del dueño: «solo lo visual»): cuando el motor
 *  reencuadró el recorte porque la hoja ocupa otra fracción del marco, la caja
 *  SÓLIDA es `rect_muestra` (lo que se recorta y se ve en la tarjeta) y la
 *  PUNTEADA es `rect` (lo que se midió). `rect_muestra` solo existe si la
 *  diferencia pasa del 8 %, así que el doble rectángulo nunca es ruido. */
function OverlayCampos({
  campos,
  resaltarPalabras,
}: {
  campos: ResultadoCampoUniversal[];
  /** Pintar ancla/valor palabra a palabra cuando la corrida las trae (2026-12-08). */
  resaltarPalabras: boolean;
}) {
  return (
    <>
      {campos.map((c) => {
        // Palabras declaradas (aditivo 2026-12-08): el motor ya no guarda solo
        // la caja del campo, también las palabras exactas que sostienen la
        // lectura. Se pintan por palabra —ancla azul sin relleno, valor en el
        // color del veredicto— y la caja del campo deja de dibujarse.
        const palabras = resaltarPalabras ? c.palabras ?? [] : [];
        if (palabras.length > 0) {
          const colorCampo = COLOR_VEREDICTO[veredictoDe(c)];
          const primeraValor = palabras.find((p) => p.rol === 'valor') ?? palabras[0];
          return (
            <div key={c.id}>
              {palabras.map((p, i) => {
                const esValor = p.rol === 'valor';
                const color = esValor ? colorCampo : '#3b82f6';
                return (
                  <div
                    key={`${c.id}-p${i}`}
                    className="absolute"
                    style={{
                      left: `${p.x * 100}%`,
                      top: `${p.y * 100}%`,
                      width: `${p.w * 100}%`,
                      height: `${p.h * 100}%`,
                      border: `${esValor ? 1.6 : 1.2}px solid ${color}`,
                      backgroundColor: esValor ? color + '26' : 'transparent',
                      borderRadius: 2,
                    }}
                    title={`${c.etiqueta} · ${esValor ? 'valor' : 'ancla'}: «${p.texto}»${
                      p.conf !== null ? ` · ${Math.round(p.conf * 100)}%` : ''
                    }`}
                  >
                    {p === primeraValor ? (
                      <span
                        className="absolute -top-4 left-0 max-w-full truncate rounded-sm px-1 font-mono text-[8px] font-bold text-white"
                        style={{ backgroundColor: colorCampo }}
                      >
                        {c.etiqueta}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        }
        const pinta = cajaPintada(c);
        if (!pinta) return null;
        const color = COLOR_VEREDICTO[veredictoDe(c)];
        const muestra = c.rect_muestra ?? null;
        return (
          <div key={c.id}>
            {muestra ? (
              <div
                className="absolute"
                style={{
                  left: `${c.rect!.x * 100}%`,
                  top: `${c.rect!.y * 100}%`,
                  width: `${c.rect!.w * 100}%`,
                  height: `${c.rect!.h * 100}%`,
                  border: `1.2px dashed ${color}`,
                  borderRadius: 2,
                }}
                title={`Zona de recorte (${c.rect!.w.toFixed(3)}×${c.rect!.h.toFixed(3)}): la caja sólida es el recorte, ajustado al encuadre de la hoja. La tinta se mide sin la franja del rótulo impreso`}
              />
            ) : null}
            <div
              className="absolute"
              style={{
                left: `${pinta.x * 100}%`,
                top: `${pinta.y * 100}%`,
                width: `${pinta.w * 100}%`,
                height: `${pinta.h * 100}%`,
                border: '1.6px solid ' + color,
                backgroundColor: color + '24',
                borderRadius: 2,
              }}
            >
              <span
                className="absolute -top-4 left-0 max-w-full truncate rounded-sm px-1 font-mono text-[8px] font-bold text-white"
                style={{ backgroundColor: color }}
              >
                {c.etiqueta}
              </span>
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Listas de diagnóstico («Datos Variables» / «Anclas OCR») con la MISMA
 *  estructura que el resumen: tabla compacta de dos columnas con filas cebra
 *  (pedido del dueño 2026-11-30). Datos variables usa los valores clave del
 *  resumen (nombre, fecha, importe…), no la línea OCR completa. */
function TablaLista({ filas, vacio }: { filas: FilaLista[]; vacio: string }) {
  if (filas.length === 0) {
    return <p className="px-2 py-6 text-center text-xs text-on-surface-variant">{vacio}</p>;
  }
  return (
    <div className="overflow-hidden rounded-lg border border-surface-container dark:border-slate-800">
      <table className="w-full table-fixed border-collapse">
        <tbody>
          {filas.map((f, i) => (
            <tr key={f.clave} className={i % 2 ? 'bg-surface-container-low/60 dark:bg-slate-800/40' : ''}>
              <th
                scope="row"
                className="w-[46%] border-b border-surface-container px-2.5 py-1.5 text-left align-top text-xs font-medium text-on-surface-variant dark:border-slate-800"
              >
                {f.etiqueta}
              </th>
              <td
                className={`border-b border-surface-container px-2.5 py-1.5 text-right align-top font-mono text-xs font-bold dark:border-slate-800 ${
                  f.destacado ? 'text-brand dark:text-indigo-300' : 'text-on-surface'
                }`}
              >
                <span className="break-words">{f.valor}</span>
                {f.estado ? (
                  <span className="ml-2 inline-block rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 align-middle font-mono text-[9px] font-bold uppercase tracking-wide text-warning-text">
                    {ESTADO_LISTA[f.estado]}
                  </span>
                ) : null}
                {f.inferido ? (
                  <span className="ml-2 inline-block rounded border border-indigo-400/40 bg-indigo-400/10 px-1.5 py-0.5 align-middle font-mono text-[9px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">
                    inferido
                  </span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function VerificacionTab() {
  const {
    moldeId,
    molde,
    moldes,
    pruebas,
    pruebaId,
    setPruebaId,
    setPestana,
    cargarPruebas,
    guardarMoldeActual,
    pendienteReejecutar,
    consumirReejecucion,
  } = useStudio();
  const { toast } = useToast();
  const [detalleCargado, setDetalleCargado] = useState<PruebaDetalle | null>(null);
  const [cargando, setCargando] = useState(false);
  // F5.3: selección derivada — sin corrida elegida se muestra la primera
  // (antes lo fijaba un efecto con setPruebaId síncrono). Además, el reset de
  // página al cambiar de corrida usa el patrón "ajustar estado durante el render".
  const pruebaIdEfectiva = pruebaId ?? (pruebas.length > 0 ? pruebas[0].id : null);
  const detalle = pruebaIdEfectiva ? detalleCargado : null;
  const [paginacion, setPaginacion] = useState<{ p: string; i: number }>({ p: '', i: 0 });
  const paginaIdx = paginacion.p === (pruebaIdEfectiva ?? '') ? paginacion.i : 0;
  const setPaginaIdx = useCallback(
    (idx: number | ((i: number) => number)) =>
      setPaginacion({ p: pruebaIdEfectiva ?? '', i: typeof idx === 'function' ? idx(paginaIdx) : idx }),
    [pruebaIdEfectiva, paginaIdx],
  );
  const [vista, setVista] = useState<SeccionVista>('todos');
  const [modalReporte, setModalReporte] = useState(false);
  /** Resumen del documento («Lo importante») visible sobre la corrida. */
  const [verResumen, setVerResumen] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [progresoMsg, setProgresoMsg] = useState<string | null>(null);
  const [guardandoBanner, setGuardandoBanner] = useState(false);
  const [arrastrandoArchivos, setArrastrandoArchivos] = useState(false);
  const inputArchivoRef = useRef<HTMLInputElement>(null);
  /** Corrida en re-ejecución (guarda anti doble-disparo entre efectos/handlers). */
  const reejecutandoRef = useRef<string | null>(null);

  // ---- Normalización warp + filtro (plan 2026-11-30) ----
  // La corrida normaliza cada página como Tamiz en campo: detector de quad
  // (OpenCV → Sobel → identidad), warp + deskew y filtro B/W en una pasada.
  // El OCR y el motor leen SIEMPRE el original warpeado; el B/W es solo visor.
  // Kill-switch A/B (toggle, ON por defecto): apagarlo desactiva detector,
  // warp, deskew y filtro para comparar contra la corrida cruda.
  const [normalizarActivo, setNormalizarActivo] = useState(true);
  /** Ángulo deskew por página de la ÚLTIMA corrida ejecutada en esta sesión
   *  (métrica informativa del chip forense — §2.1.4 del plan). */
  const [deskewPorPagina, setDeskewPorPagina] = useState<(number | null)[] | null>(null);
  /** Huella de normalización por página ('detector' = OpenCV, 'sobel',
   *  'identidad'), con las esquinas del quad y las dims de salida. */
  const [forensePorPagina, setForensePorPagina] = useState<ForenseQuad[] | null>(null);
  /** Preview B/W por página (filtro de Tamiz) — NUNCA se evalúa, solo se ve. */
  const [bwPorPagina, setBwPorPagina] = useState<(string | null)[] | null>(null);
  const [verBw, setVerBw] = useState(false);
  /** Resaltado por palabras declaradas (2026-12-08): si la corrida trae
   *  `palabras`, pinta el ancla y el valor palabra a palabra en lugar de la
   *  caja del campo. ON por defecto; sin palabras se cae a la caja clásica. */
  const [resaltarPalabras, setResaltarPalabras] = useState(true);
  /** Hoja completa en diálogo (petición del dueño 2026-11-30): el visor forense
   *  topa a 460 px, y a ese tamaño la fila de «Firma» del pie queda ilegible. */
  const [hojaAmpliada, setHojaAmpliada] = useState(false);
  /** Métrica de normalización de la última corrida (se persiste con el
   *  reporte: sin ella una corrida guardada no dice si hubo warp real). */
  const forenseRef = useRef<ForenseQuad[] | null>(null);
  /**
   * Toggle del RECORTE DE TINTA en B/W (petición del dueño): ON = las firmas,
   * checks, presencia y manuscritos se recortan y miden sobre el canvas B/W del
   * filtro de Tamiz (`opts.canvasesBw` del motor). El OCR del texto IMPRESO y
   * las anclas siguen leyendo el original. ON por defecto; sin B/W producido
   * (normalización apagada o fallback) no hay nada que pasar y se mide el
   * original, como siempre.
   */
  const [tintaBw, setTintaBw] = useState(true);
  /** ¿La última normalización produjo B/W en alguna página? (UI del toggle). */
  const [hayBwPorPagina, setHayBwPorPagina] = useState(false);

  /** FASE 1: normaliza cada página con el facade de reutilización. Con el
   *  toggle apagado devuelve las páginas tal cual (A/B honesto, sin ocultar
   *  que no se aplicó). */
  const normalizarCanvases = useCallback(
    async (
      canvases: HTMLCanvasElement[],
    ): Promise<{
      canvases: HTMLCanvasElement[];
      canvasesBw: (HTMLCanvasElement | null)[];
      recortes: (SenalRecorte | null)[];
      deskew: (number | null)[];
      origenQuad: (OrigenQuad | null)[];
      bw: (string | null)[];
      forense: ForenseQuad[];
    }> => {
      if (!normalizarActivo)
        return {
          canvases,
          canvasesBw: canvases.map(() => null),
          recortes: canvases.map(() => null),
          deskew: canvases.map(() => null),
          origenQuad: canvases.map(() => null),
          bw: canvases.map(() => null),
          forense: canvases.map(() => ({ ...SIN_WARP })),
        };
      const salida: HTMLCanvasElement[] = [];
      const salidaTinta: (HTMLCanvasElement | null)[] = [];
      const recortes: (SenalRecorte | null)[] = [];
      const deskew: (number | null)[] = [];
      const origenQuad: (OrigenQuad | null)[] = [];
      const bw: (string | null)[] = [];
      const forense: ForenseQuad[] = [];
      for (let i = 0; i < canvases.length; i++) {
        setProgresoMsg(`Normalizando página ${i + 1}/${canvases.length} (warp + deskew)...`);
        try {
          const n = await normalizarPagina(canvases[i], { lado: LADO_OCR_MOTOR });
          salida.push(n.canvas);
          recortes.push(n.recorte);
          deskew.push(n.deskewGrados);
          origenQuad.push(n.origenQuad);
          bw.push(n.bwPreview);
          // El B/W viaja al motor SOLO si el toggle está ON y la página lo
          // produjo; la fuente realmente usada queda persistida en la huella.
          const tinta = tintaBw ? n.canvasBw : null;
          salidaTinta.push(tinta);
          forense.push({
            origen: n.origenQuad,
            warped: n.warped,
            deskew: n.deskewGrados,
            quad: serializarQuad(n.quad),
            dims: n.dimsWarp,
            tintaFuente: tinta ? 'bw' : 'original',
            recorteLados: n.recorte.lados,
            ejesGrados: n.ejesGrados,
          });
        } catch {
          // Degradación honesta: la página sin normalizar sigue a evaluación.
          salida.push(canvases[i]);
          recortes.push(null);
          deskew.push(null);
          origenQuad.push(null);
          bw.push(null);
          salidaTinta.push(null);
          forense.push({ ...SIN_WARP, tintaFuente: 'original' });
        }
      }
      return {
        canvases: salida,
        canvasesBw: salidaTinta,
        recortes,
        deskew,
        origenQuad,
        bw,
        forense,
      };
    },
    [normalizarActivo, tintaBw],
  );

  /** Re-ejecuta la normalización y publica las métricas del chip forense.
   *  Devuelve TAMBIÉN los canvas B/W para `opts.canvasesBw` del motor. */
  const normalizarCorrida = useCallback(
    async (
      canvases: HTMLCanvasElement[],
    ): Promise<{
      canvases: HTMLCanvasElement[];
      canvasesBw: (HTMLCanvasElement | null)[];
      recortes: (SenalRecorte | null)[];
    }> => {
      const norm = await normalizarCanvases(canvases);
      setDeskewPorPagina(norm.deskew);
      setForensePorPagina(norm.forense);
      setBwPorPagina(norm.bw);
      setHayBwPorPagina(norm.canvasesBw.some((c) => c !== null));
      forenseRef.current = norm.forense;
      return { canvases: norm.canvases, canvasesBw: norm.canvasesBw, recortes: norm.recortes };
    },
    [normalizarCanvases],
  );

  /** Deja la métrica de normalización dentro del reporte que se persiste: sin
   *  esto, una corrida guardada no dice si hubo warp de perspectiva real ni con
   *  qué imagen se midieron las firmas (`tintaFuente`). `normalizacion` es
   *  METADATO del Studio, no del contrato del motor (`ResultadoPaginaUniversal`
   *  no lo declara), por eso viaja como propiedad añadida y no como campo del
   *  tipo compartido con Tamiz. */
  const anotarNormalizacion = <T extends { paginas?: unknown[] }>(res: T): T => {
    const f = forenseRef.current;
    (res.paginas as Record<string, unknown>[] | undefined)?.forEach((p, i) => {
      p.normalizacion = f?.[i] ?? null;
    });
    return res;
  };

  // ---- Corridas desactualizadas vs versión guardada del molde ----
  // Cada corrida guardada es una INSTANTÁNEA: se evaluó con la versión del
  // molde vigente en el momento de correrse y sus rects quedaron guardados en
  // `resultados`. Si después se movió una zona en el editor y se guardó, las
  // corridas viejas NO se recalculan — el cambio solo aparece en corridas
  // nuevas. Fix: detectarlo (corrida.createdAt < molde.updatedAt) y avisarlo
  // en la UI, que era la causa del bug "muevo la zona, guardo, pruebo y no
  // aparece el cambio de lugar".
  const moldeDB = moldes.find((m) => m.id === moldeId) ?? null;
  const tMolde = moldeDB ? new Date(moldeDB.updatedAt).getTime() : 0;
  const esCorridaDesactualizada = (ejecutadaEn: string | null | undefined) =>
    corridaDesactualizada(tMolde, ejecutadaEn);
  const corridaActualDesactualizada = detalle
    ? esCorridaDesactualizada(detalle.updated_at ?? detalle.createdAt)
    : false;
  // El «sucio» compara por JSON pero memoizado (patrón de EditorTab): sin el
  // useMemo, cada render de Verificación re-serializa el molde completo.
  const moldeJson = useMemo(() => (molde ? JSON.stringify(molde) : null), [molde]);
  const moldeSucio = Boolean(moldeJson && moldeDB && moldeJson !== moldeDB.json);

  const guardarDesdeBanner = async () => {
    setGuardandoBanner(true);
    try {
      await guardarMoldeActual();
    } finally {
      setGuardandoBanner(false);
    }
  };

  const cargar = useCallback(async (id: string) => {
    // F5.3: primera espera — ningún setState síncrono para quien llame cargar().
    await Promise.resolve();
    setCargando(true);
    try {
      const r = await repo.obtenerPrueba(id);
      // El servidor guarda los resultados como JSON opaco: se interpretan como
      // resultados del motor universal v3 (null si vienen corruptos/vacíos).
      if (r.ok)
        setDetalleCargado({
          ...r.data,
          resultados: (r.data.resultados as PruebaDetalle['resultados']) ?? null,
        });
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // F5.3: carga en callback (.then) — nunca setState síncrono en el efecto.
    if (pruebaIdEfectiva) void Promise.resolve().then(() => cargar(pruebaIdEfectiva));
  }, [pruebaIdEfectiva, cargar]);

  // Libera el WASM de Tesseract al salir de Verificación: la capa OCR del
  // editor (LiteRT) sigue viva y dos runtimes calientes solo consumen memoria.
  useEffect(() => () => void terminarOcrTesseract(), []);

  // Cierra el modal de reporte con Escape
  useEffect(() => {
    if (!modalReporte) return;
    const cerrar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalReporte(false);
    };
    window.addEventListener('keydown', cerrar);
    return () => window.removeEventListener('keydown', cerrar);
  }, [modalReporte]);

  const res = detalle?.resultados ?? null;
  const paginasVisibles = useMemo(
    () => (res ? res.paginas.filter((p) => p.pagina > 0 && p.preview) : []),
    [res],
  );
  /** Página vista (el índice se recalcula igual en el banner y en el efecto del B/W:
   *  `pagina` se declara más abajo, después del retorno por `!moldeId`, y un hook no
   *  puede vivir ahí). */
  const idxVisto = Math.min(paginaIdx, Math.max(0, paginasVisibles.length - 1));
  const bwVista = bwPorPagina?.[idxVisto] ?? null;

  const campos = useMemo(() => (res ? res.paginas.flatMap((p) => p.campos) : []), [res]);
  /** Resumen del documento: proyecta SOLO lo declarado en el molde (anclas +
   *  reglas) sobre los valores ya leídos del OCR de esta corrida. No recorta
   *  ni inventa nada; los estados salen del motor. */
  const resumen = useMemo(() => (res ? resumenDeCorrida(res) : null), [res]);
  // G-5: mismos criterios que el motor — GT OK = estado 'ok' (= ok_count).
  const okCount = campos.filter((c) => c.estado === 'ok').length;
  const tenueCount = campos.filter((c) => c.estado === 'requiere_revision' || (c.estado === 'ok' && (c.banderas.includes('umbral_al_borde') || c.banderas.includes('zona_vacia')))).length;
  const ausenteCount = campos.filter((c) => c.estado === 'no_encontrado').length;
  const anclas = campos.filter((c) => c.rect && c.fuente);

  const defsPorId = useMemo(
    () => new Map((molde?.campos ?? []).map((c) => [c.id, c])),
    [molde],
  );

  // Evidencia visual SOLO para marcas físicas no impresas: firmas, casillas y
  // marcas de presencia, y texto manuscrito (HTR). El recorte de texto impreso
  // es ruido: su verificación es el par Clave : Valor del panel de datos.
  // Y sin posición verificada no hay tarjeta: un recorte de la zona de plantilla
  // (ancla no encontrada, proyección sin soporte) muestra papel que no es el del
  // campo. El campo sigue listado, con su estado y su motivo.
  const recortes = campos.filter(
    (c) =>
      c.crop &&
      (c.tipo !== 'texto' || defsPorId.get(c.id)?.htr === true) &&
      ubicacionVerificada(c),
  );

  // ENCUADRE por página (ronda #33): cuánto ocupa la hoja el marco, medido por el motor.
  // Lo consume la tarjeta para explicar por qué el recorte cambió de tamaño; si la página
  // no dio señal (menos de 3 anclas, o escala fuera de banda) no hay chip.
  const encuadres = useMemo(
    () => new Map((res?.paginas ?? []).map((p) => [p.pagina, p.encuadre])),
    [res],
  );

  // Umbrales por campo (definidos en el molde) para las tarjetas forenses.
  // N-11: si la definición del campo no está disponible (molde cambió, corrida
  // vieja) se muestra «—» en vez de inventar un 0.12.
  const umbrales = useMemo(() => {
    const map = new Map<string, number>();
    // v3.3.0: `umbral` puede ser undefined (herencia por tipo) — sin valor
    // propio no se pinta umbral (la tarjeta cae a «—», nunca NaN).
    (molde?.campos ?? []).forEach((c) => {
      if (typeof c.umbral === 'number') map.set(c.id, c.umbral);
    });
    return map;
  }, [molde]);

  // G-7: campos que el molde marca como destacados (sustituye la heurística
  // /total|pagar|valor|iva|precio/ de facturas).
  const destacados = useMemo(() => {
    const set = new Set<string>();
    (molde?.campos ?? []).forEach((c) => {
      if (c.destacado) set.add(c.id);
    });
    return set;
  }, [molde]);

  // Campos cuya posición salió del arnés geométrico (no del ancla impresa):
  // se marcan «inferido» en las listas para que el operador lo vea.
  const inferidos = useMemo(() => {
    const set = new Set<string>();
    campos.forEach((c) => {
      if (
        c.banderas.some(
          (b) =>
            b === 'ancla_inferida' ||
            b === 'lectura_inferida_patron' ||
            b === 'zona_proyectada',
        )
      ) {
        set.add(c.id);
      }
    });
    return set;
  }, [campos]);

  // Listas debajo de «Métricas» en formato compacto dato→valor, con la MISMA
  // estructura y los MISMOS valores clave que el resumen (pedido del dueño
  // 2026-11-30: nada de «D. Lucía Torres Medina, con DNI …, en calidad de …»).
  // Pasa por el pipeline del resumen: solo lo declarado en el molde, con sus
  // estados; lo demás queda colapsado en «Otros campos del molde».
  const resumenDeclarado = useMemo(
    () => (resumen ? aplicarConfigResumen(resumen, molde?.meta?.resumen ?? null) : null),
    [resumen, molde],
  );
  const aFilaLista = (f: FilaResumenCorrida): FilaLista => ({
    clave: f.clave,
    etiqueta: f.etiqueta,
    valor: f.imagen ? 'recorte de firma' : f.valor,
    destacado: destacados.has(f.clave.split(':')[0]),
    estado: f.estado ?? undefined,
    inferido: inferidos.has(f.clave.split(':')[0]),
  });
  const filasDatosVariables: FilaLista[] = (resumenDeclarado?.filas ?? []).map(aFilaLista);
  const filasOtrosDatos: FilaLista[] = (resumenDeclarado?.otros ?? []).map(aFilaLista);

  const filasAnclas: FilaLista[] = anclas.map((c) => ({
    clave: `${c.pagina}-${c.id}`,
    etiqueta: c.etiqueta,
    valor: `x ${(c.rect?.x ?? 0).toFixed(2)} · y ${(c.rect?.y ?? 0).toFixed(2)} · w ${(
      c.rect?.w ?? 0
    ).toFixed(2)} · h ${(c.rect?.h ?? 0).toFixed(2)}`,
    inferido: inferidos.has(c.id),
  }));

  // Diagnóstico del arnés por página (ausente en corridas anteriores). Con los
  // votos de la referencia el número que manda es el PESO: `conf` es
  // peso(inliers)/peso(votos) y `residuo` la desviación rms de ese consenso —
  // geometría medida, no fe.
  const lineasArnes = (res?.paginas ?? []).flatMap((p) =>
    p.arnes
      ? [
          `Arnés pág. ${p.pagina}: ${p.arnes.anclas} votos` +
            (p.arnes.votosRef ? ` (${p.arnes.votosRef} de la referencia)` : '') +
            ` · peso ${p.arnes.pesoIn?.toFixed(0) ?? '—'}/${p.arnes.pesoTot?.toFixed(0) ?? '—'}` +
            ` · conf ${p.arnes.confProyeccion.toFixed(2)}` +
            (p.arnes.residuo !== undefined ? ` · residuo ${p.arnes.residuo.toFixed(4)}` : '') +
            // `ex` delata la hoja cortada: completa mide ~0,96; cortada al pie 1,24
            // y 1,41 (medido 2026-12-04). Sin geometría sólida es el único rastro.
            (p.arnes.escala
              ? ` · escala x${p.arnes.escala.ex.toFixed(2)}·y${p.arnes.escala.ey.toFixed(2)}`
              : '') +
            ` · ${p.arnes.rescatados} reubicados`,
        ]
      : [],
  );

  // Campos obligatorios del molde + su resultado en esta corrida
  const mapaResultados = useMemo(() => new Map(campos.map((c) => [c.id, c])), [campos]);
  const obligatorios = useMemo(
    () =>
      (molde?.campos ?? [])
        .filter((def) => def.obligatorio)
        .map((def) => ({ def, res: mapaResultados.get(def.id) ?? null })),
    [molde, mapaResultados],
  );
  const obligTotal = obligatorios.length;
  const obligCumplidos = obligatorios.filter((o) => o.res && o.res.estado === 'ok').length;
  const pctCritico = obligTotal > 0 ? Math.round((obligCumplidos / obligTotal) * 100) : 0;
  const reglaSatisfecha = obligTotal > 0 && obligCumplidos === obligTotal;

  const scoreVal = detalle?.score ?? 0;
  const veredictoGlobal = useMemo(() => {
    // N-6: umbral único compartido con la Biblioteca (antes 80 aquí vs ≥98/>98
    // allí). Además, una corrida que requiere revisión (obligatorios faltantes,
    // validación aritmética fallida, HTR pendiente) JAMÁS es «Aprobado».
    if (detalle?.requiere_revision) {
      return { icono: AlertTriangle, texto: 'Revisión · Verificación Pendiente', cls: 'bg-warning-surface text-warning-text' };
    }
    if (scoreVal >= UMBRAL_APROBADO) {
      return { icono: CheckCircle2, texto: 'Aprobado · Listo Producción', cls: 'bg-success-surface text-success-text' };
    }
    if (scoreVal >= 50) {
      return { icono: AlertTriangle, texto: 'Revisión · Ajustes Menores', cls: 'bg-warning-surface text-warning-text' };
    }
    return { icono: XCircle, texto: 'Rechazado · Requiere Calibración', cls: 'bg-danger-surface text-danger-text' };
  }, [scoreVal, detalle?.requiere_revision]);

  // Chip de veredicto global: mixto para el panel de métricas, mayúsculas para las tarjetas
  const IconoVeredicto = veredictoGlobal.icono;
  const chipVeredicto = (mayus: boolean) => (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono font-bold ${
        mayus ? 'text-[9px] uppercase' : 'text-[10px]'
      } ${veredictoGlobal.cls}`}
    >
      <IconoVeredicto className="h-3 w-3" aria-hidden />
      {okCount}/{campos.length} · {veredictoGlobal.texto}
    </span>
  );

  const reporteJson = useMemo(() => {
    if (!detalle) return '';
    const reporte = {
      molde: detalle.moldeId,
      archivo: detalle.archivo,
      score: detalle.score,
      requiere_revision: detalle.requiere_revision,
      fecha: detalle.createdAt,
      campos: campos.map((c) => ({
        id: c.id,
        etiqueta: c.etiqueta,
        tipo: c.tipo,
        pagina: c.pagina,
        estado: c.estado,
        valor: c.valor,
        ratio: c.ratio ?? null,
        conf: typeof c.conf === 'number' ? Math.round(c.conf * 100) / 100 : null,
        rect: c.rect,
        fuente: c.fuente ?? null,
        banderas: c.banderas,
      })),
    };
    return JSON.stringify(reporte, null, 2);
  }, [detalle, campos]);

  const copiarReporte = () => {
    navigator.clipboard
      .writeText(reporteJson)
      .then(() => toast({ title: 'Reporte JSON copiado', description: 'Listo para el agente de código.' }));
  };

  const anadirFoto = () => {
    if (procesando) return;
    inputArchivoRef.current?.click();
  };

  // Pipeline directo desde Verificación: render → OCR → motor → guardar corrida.
  const correrArchivos = async (files: FileList | File[]) => {
    let archivos = Array.from(files);
    if (!archivos.length || !molde || !moldeId) return;
    // Fase 3.2: nada de silencio — los tipos que el navegador no puede decodificar
    // se avisan explícitamente (HEIC de iPhone según navegador, formatos raros).
    const ACEPTADOS = /^image\/(png|jpe?g|webp|heic|heif)$|^application\/pdf$/;
    const rechazados = archivos.filter(
      (f) => !(ACEPTADOS.test(f.type) || f.name.toLowerCase().endsWith('.pdf') || f.type === ''),
    );
    if (rechazados.length) {
      toast({
        title: `Archivo(s) ignorado(s) por tipo`,
        description: `${rechazados.map((f) => f.name).join(', ')} — usa PNG, JPEG, WebP, PDF o HEIC (si tu navegador lo soporta).`,
        variant: 'destructive',
      });
    }
    archivos = archivos.filter((f) => !rechazados.includes(f));
    if (!archivos.length) return;
    const hayHeic = archivos.some((f) => /image\/hei[cf]/.test(f.type));
    if (hayHeic) {
      toast({
        title: 'Foto HEIC detectada',
        description: 'Safari la procesa nativamente; en Chrome/Firefox conviértela a JPEG si la corrida falla al renderizar.',
      });
    }
    setProcesando(true);
    let ultimoId: string | undefined;
    setOcrProgress((m) => {
      if (m.status.includes('recognizing')) setProgresoMsg(`OCR ${Math.round(m.progress * 100)}%`);
    });
    try {
      // Fase 3.1 (N-3): varias imágenes + molde multi-página → UNA sola corrida
      // con todas las páginas (renderArchivos ya existía pero tenía 0 usos).
      // Orden asumido: por nombre de archivo (pág. 1 antes que pág. 2).
      const moldeMultipagina = molde.campos.some((c) => c.pagina >= 2);
      const soloImagenes = archivos.every((f) => !f.type.includes('pdf') && !f.name.toLowerCase().endsWith('.pdf'));
      if (archivos.length >= 2 && soloImagenes && moldeMultipagina) {
        const ordenados = [...archivos].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
        setProgresoMsg(`Renderizando ${ordenados.length} páginas (${ordenados.map((f) => f.name).join(' → ')})...`);
        try {
          const doc = await renderArchivos(ordenados);
          // Normalizar (warp + deskew + filtro) antes de evaluar — misma
          // condición que Tamiz en campo. El B/W se pasa al motor para el
          // recorte de firmas/manuscritos (toggle `tinta bw`).
          const norm = await normalizarCorrida(doc.canvases);
          const canvasesNorm = norm.canvases;
          const refPaginas = await votosDeReferencia(molde, canvasesNorm.length);
          const nombreCorrida = `${ordenados[0].name} (+${ordenados.length - 1})`;
          const res = await evaluarDocumentoUniversal(
            canvasesNorm,
            molde,
            nombreCorrida,
            (msg) => setProgresoMsg(msg),
            // F3: telemetría honesta — el render medido llega al reporte.
            doc.renderMsPorPagina.reduce((a, b) => a + b, 0),
            { canvasesBw: norm.canvasesBw, refPaginas, recortes: norm.recortes },
          );
          // D1 (informe de verificación §6.2, P0): subir TODAS las páginas del
          // documento fuente, no solo la primera. Antes `subirFuente(ordenados[0])`
          // dejaba la página 1 como única fuente y la re-ejecución reconstruía un
          // documento incompleto: los campos de las páginas 2+ quedaban
          // `pagina_faltante` y el score caía (33.3% con el molde).
          // La corrida solo se declara re-ejecutable multi-página con el SET
          // COMPLETO — un set parcial reproduciría el defecto en silencio.
          const fuentes: string[] = [];
          for (let i = 0; i < ordenados.length; i++) {
            setProgresoMsg(`Guardando página fuente ${i + 1}/${ordenados.length}...`);
            const url = await subirFuente(ordenados[i]);
            if (!url) break; // fuente incompleta: corrida NO re-ejecutable
            fuentes.push(url);
          }
          const fuentesCompletas = fuentes.length === ordenados.length ? fuentes : null;
          const guardar = await repo.crearPrueba({
            moldeId,
            archivo: nombreCorrida,
            // Compat: la página 1 queda como marcador de "es re-ejecutable";
            // fuente_urls lleva el set completo para la re-ejecución.
            fuenteUrl: fuentesCompletas ? fuentesCompletas[0] : null,
            fuenteUrls: fuentesCompletas,
            resultados: anotarNormalizacion(res),
            score: res.score,
            requiereRevision: res.requiere_revision,
          });
          if (guardar.ok) ultimoId = guardar.data.id;
          const faltantes = res.paginas.flatMap((p) => p.campos).filter((c) => c.banderas.includes('pagina_faltante')).length;
          toast({
            title: `Corrida multi-página completada: ${nombreCorrida}`,
            description: `Score ${res.score}% · ${res.ok_count}/${res.total} campos OK${faltantes ? ` · ATENCIÓN: ${faltantes} campos de páginas no subidas` : ''}${!fuentesCompletas ? ' · ATENCIÓN: sin todas las páginas fuente guardadas, esta corrida NO podrá re-ejecutarse automáticamente.' : ''}`,
          });
        } catch (e) {
          toast({ title: 'Error en la corrida multi-página', description: (e as Error).message, variant: 'destructive' });
        }
      } else {
        if (archivos.length >= 2 && moldeMultipagina) {
          toast({
            title: 'Cada archivo se corre por separado',
            description: 'Hay un PDF en la selección: un PDF ya trae sus páginas propias.',
          });
        }
        if (archivos.length === 1 && moldeMultipagina && !archivos[0].type.includes('pdf') && !archivos[0].name.toLowerCase().endsWith('.pdf')) {
          // Fase 3.1: 1 foto + molde de 2 páginas → el documento parece incompleto.
          toast({
            title: 'El documento parece incompleto',
            description: 'Este molde define campos en la página 2: sube también esa foto (juntas) para una corrida completa.',
          });
        }
        for (const f of archivos) {
          setProgresoMsg(`Renderizando ${f.name}...`);
          try {
            const doc = await renderDocumento(f);
            // Normalizar (warp + deskew + filtro) antes de evaluar — misma
            // condición que Tamiz en campo. El B/W alimenta el recorte de
            // firmas/manuscritos del motor (toggle `tinta bw`).
            const norm = await normalizarCorrida(doc.canvases);
            const canvasesNorm = norm.canvases;
            const refPaginas = await votosDeReferencia(molde, canvasesNorm.length);
            const res = await evaluarDocumentoUniversal(
              canvasesNorm,
              molde,
              f.name,
              (msg) => setProgresoMsg(msg),
              // F3: telemetría honesta — el render medido llega al reporte.
              doc.renderMsPorPagina.reduce((a, b) => a + b, 0),
              { canvasesBw: norm.canvasesBw, refPaginas, recortes: norm.recortes },
            );
            // Persiste el documento fuente en el servidor para que esta corrida
            // sea re-ejecutable desde "Probar Plantilla" sin volver a subirlo.
            const fuenteUrl = await subirFuente(f);
            const guardar = await repo.crearPrueba({
              moldeId,
              archivo: f.name,
              fuenteUrl,
              resultados: anotarNormalizacion(res),
              score: res.score,
              requiereRevision: res.requiere_revision,
            });
            if (guardar.ok) ultimoId = guardar.data.id;
            toast({
              title: `Corrida completada: ${f.name}`,
              description: !fuenteUrl
                ? `Score ${res.score}% · ${res.ok_count}/${res.total} campos OK — ATENCIÓN: sin archivo fuente, esta corrida NO podrá re-ejecutarse automáticamente.`
                : `Score ${res.score}% · ${res.ok_count}/${res.total} campos OK`,
            });
          } catch (e) {
            toast({ title: `Error procesando ${f.name}`, description: (e as Error).message, variant: 'destructive' });
          }
        }
      }
    } finally {
      setOcrProgress(null);
      setProcesando(false);
      setProgresoMsg(null);
      setVerResumen(true);
      await cargarPruebas(moldeId);
      if (ultimoId) setPruebaId(ultimoId);
    }
  };

  /** Sube el documento fuente con reintento (habilita la re-ejecución). */
  const subirFuente = async (f: File): Promise<string | null> => {
    setProgresoMsg('Guardando archivo fuente...');
    for (let intento = 0; intento < 2; intento++) {
      try {
        const subida = await repo.subirArchivo(f, f.name);
        if (subida.ok) return subida.data.url;
      } catch {
        // Reintento: la fuente es lo que habilita la re-ejecución
        // automática con los cambios guardados del molde.
      }
    }
    return null;
  };

  const onArchivosInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) void correrArchivos(e.target.files);
    e.target.value = '';
  };

  // Arrastrar y soltar: misma vía que el + (correrArchivos), sin depender del
  // diálogo nativo del sistema. Acepta varias imágenes a la vez; con un molde
  // multipágina y solo fotos, forman UNA corrida (mismo criterio del input).
  const onDragOverArchivos = (e: React.DragEvent<HTMLDivElement>) => {
    if (procesando || !molde || !moldeId) return;
    if (!Array.from(e.dataTransfer.types ?? []).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setArrastrandoArchivos(true);
  };
  const onDragLeaveArchivos = (e: React.DragEvent<HTMLDivElement>) => {
    const destino = e.relatedTarget as Node | null;
    if (destino && e.currentTarget.contains(destino)) return;
    setArrastrandoArchivos(false);
  };
  const onDropArchivos = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setArrastrandoArchivos(false);
    if (procesando) return;
    if (e.dataTransfer.files?.length) void correrArchivos(e.dataTransfer.files);
  };

  // Re-ejecuta una corrida EXISTENTE contra el molde actual SIN pedir archivos:
  // descarga el documento fuente persistido en el servidor, corre el mismo
  // pipeline (render → OCR → motor universal) y ACTUALIZA la corrida en sitio
  // (PUT): misma posición en la lista, resultados y score refrescados.
  //
  // N3 (conversación de mejora): `opts.consumirBandera` (la bandera one-shot
  // de "Probar Plantilla") SOLO se consume cuando el disparo REALMENTE ocurre:
  // las guardas de ocupado devuelven SIN consumir (el efecto reintenta cuando
  // `procesando` cambia). La decisión de SI conviene re-correr (N4: la corrida
  // ya refleja el molde guardado) la toma el EFECTO con el booleano derivado
  // `corridaActualDesactualizada` — computado aquí en el cuerpo del componente
  // (F5.3: función plana donde el compiler no puede preservar el useCallback
  // con valores mutados después).
  const reejecutarCorrida = useCallback(
    async (
      corrida: { id: string; archivo: string; fuente_url?: string | null; fuente_urls?: string[] | null },
      opts?: { consumirBandera?: () => void },
    ) => {
      if (!molde || !moldeId || procesando) return; // N3: NO consume — se reintenta
      if (reejecutandoRef.current) return; // N3: NO consume — ya hay una en curso
      if (!corrida.fuente_url && !(corrida.fuente_urls && corrida.fuente_urls.length >= 2)) {
        // Sin fuente no hay reintento posible hasta que el usuario suba el
        // documento: se consume la bandera Y se dice qué hacer.
        opts?.consumirBandera?.();
        toast({
          title: 'Esta corrida no tiene archivo fuente guardado',
          description: 'Súbela una última vez con el botón + y desde entonces se re-ejecutará automáticamente.',
          variant: 'destructive',
        });
        return;
      }
      opts?.consumirBandera?.(); // N3: AHORA sí — el disparo va a ocurrir
      reejecutandoRef.current = corrida.id;
      setProcesando(true);
      setOcrProgress((m) => {
        if (m.status.includes('recognizing')) setProgresoMsg(`OCR ${Math.round(m.progress * 100)}%`);
      });
      try {
        // D1 (informe de verificación §6.2, P0): si la corrida persistió el set
        // COMPLETO de páginas fuente (fuente_urls), el documento se reconstruye
        // ENTERO — antes se descargaba solo la página 1 (fuente_url) y los
        // campos de las páginas 2+ quedaban `pagina_faltante` (score 33.3% con
        // el molde). Las corridas antiguas (pre-corrección) siguen el
        // camino de 1 fuente y su aviso de faltantes queda honesto en el toast.
        const urlsPaginas = corrida.fuente_urls && corrida.fuente_urls.length >= 2 ? corrida.fuente_urls : null;
        let doc: Awaited<ReturnType<typeof renderArchivos>>;
        if (urlsPaginas) {
          const archivos: File[] = [];
          for (let i = 0; i < urlsPaginas.length; i++) {
            setProgresoMsg(`Recuperando página fuente ${i + 1}/${urlsPaginas.length}...`);
            const urlPagina = await repo.resolverUrl(urlsPaginas[i]);
            const paginaRes = await fetch(urlPagina);
            if (!paginaRes.ok) throw new Error(`No se pudo recuperar la página ${i + 1} del documento fuente`);
            const blob = await paginaRes.blob();
            // Nombre/extension: derivados de la URL persistida (<uuid>.<ext>);
            // el nombre solo importa para la detección PDF/etiqueta en el render.
            const ext = (urlsPaginas[i].split('?')[0].split('.').pop() || 'png').toLowerCase();
            const tipo =
              blob.type || (ext === 'pdf' ? 'application/pdf' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`);
            archivos.push(new File([blob], `pagina-${i + 1}.${ext}`, { type: tipo }));
          }
          setProgresoMsg(`Renderizando ${archivos.length} páginas...`);
          doc = await renderArchivos(archivos, { lado: LADO_OCR_MOTOR });
        } else {
          setProgresoMsg('Recuperando archivo fuente guardado...');
          const urlFuente = await repo.resolverUrl(corrida.fuente_url as string);
          const fuenteRes = await fetch(urlFuente);
          if (!fuenteRes.ok) throw new Error('No se pudo recuperar el archivo fuente del servidor');
          const blob = await fuenteRes.blob();
          const tipo =
            blob.type ||
            (corrida.fuente_url!.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
          const f = new File([blob], corrida.archivo, { type: tipo });
          setProgresoMsg(`Renderizando ${f.name}...`);
          doc = await renderDocumento(f, { lado: LADO_OCR_MOTOR });
        }
        // F3 (telemetría): el render YA se medía en renderMsPorPagina pero se
        // descartaba — ahora llega a tiempos.render_ms del reporte.
        const renderMsTotal = doc.renderMsPorPagina.reduce((a, b) => a + b, 0);
        // Normalizar (warp + deskew + filtro) antes de evaluar — misma
        // condición que Tamiz en campo. El B/W alimenta el recorte de
        // firmas/manuscritos (toggle `tinta bw`), igual que en la corrida nueva.
        const norm = await normalizarCorrida(doc.canvases);
        const canvasesNorm = norm.canvases;
        const refPaginas = await votosDeReferencia(molde, canvasesNorm.length);
        const res = await evaluarDocumentoUniversal(
          canvasesNorm,
          molde,
          corrida.archivo,
          (msg) => setProgresoMsg(msg),
          renderMsTotal,
          { canvasesBw: norm.canvasesBw, refPaginas, recortes: norm.recortes },
        );

        // Actualiza la corrida EN SITIO; si ya no existe (p. ej. eliminada en
        // otra pestaña), la vuelve a crear para no perder el resultado.
        const actualizar = await repo.actualizarPrueba(corrida.id, {
          resultados: anotarNormalizacion(res),
          score: res.score,
          requiereRevision: res.requiere_revision,
        });
        let idFinal = corrida.id;
        if (!actualizar.ok) {
          const crear = await repo.crearPrueba({
            moldeId,
            archivo: corrida.archivo,
            fuenteUrl: corrida.fuente_url ?? null,
            fuenteUrls: urlsPaginas,
            resultados: anotarNormalizacion(res),
            score: res.score,
            requiereRevision: res.requiere_revision,
          });
          if (crear.ok) idFinal = crear.data.id;
        }
        // D1: el aviso de páginas no recuperables queda explícito — un score
        // bajo por `pagina_faltante` nunca vuelve a ser un misterio.
        const faltantes = res.paginas
          .flatMap((p) => p.campos)
          .filter((c) => c.banderas.includes('pagina_faltante')).length;
        toast({
          title: 'Corrida re-ejecutada con los cambios guardados',
          description: `${corrida.archivo} · Score ${res.score}% · ${res.ok_count}/${res.total} campos OK${faltantes ? ` · ATENCIÓN: ${faltantes} campos de páginas no recuperables (fuente incompleta de una corrida anterior)` : ''}`,
        });
        await cargarPruebas(moldeId);
        setPruebaId(idFinal);
        await cargar(idFinal);
      } catch (e) {
        toast({ title: 'Error re-ejecutando la corrida', description: (e as Error).message, variant: 'destructive' });
      } finally {
        reejecutandoRef.current = null;
        setOcrProgress(null);
        setProcesando(false);
        setProgresoMsg(null);
      }
    },
    [molde, moldeId, procesando, toast, cargarPruebas, setPruebaId, cargar, normalizarCorrida],
  );

  // "Probar Plantilla" (Editor) pidió re-ejecución automática: cuando la
  // corrida seleccionada termine de cargar, se re-ejecuta EN SITIO con el
  // molde recién guardado — sin volver a subir ningún archivo.
  // N3 (conversación de mejora): la bandera one-shot se pasa como callback a
  // reejecutarCorrida, que la consume SOLO cuando el disparo ocurre. Si hay
  // otra cosa procesándose, el efecto se re-dispara solo (deps de
  // reejecutarCorrida incluyen `procesando`) y el reintento no se pierde.
  // N4 (conversación de mejora): re-ejecución CONDICIONAL — si la corrida YA
  // refleja la última versión guardada del molde, no se gasta CPU re-corréndola
  // (10-40 s en tier medio-bajo): se consume la bandera con un aviso claro.
  // `corridaActualDesactualizada` es un booleano derivado (compiler-safe en deps).
  useEffect(() => {
    if (!pendienteReejecutar || cargando) return;
    if (!detalle) return; // espera la carga de la corrida seleccionada
    // F5.3: el flag one-shot se consume en callback (.then), no síncrono.
    void Promise.resolve().then(() => {
      // N4: ya al día → NO re-correr (el guardado no cambió nada que la corrida
      // no refleje ya). Se consume y se avisa — nunca un no-op silencioso.
      if (!corridaActualDesactualizada) {
        consumirReejecucion();
        toast({
          title: 'La corrida ya está al día',
          description: `${detalle.archivo} ya refleja la última versión guardada del molde — no se re-ejecuta.`,
        });
        return;
      }
      void reejecutarCorrida(detalle, { consumirBandera: consumirReejecucion });
    });
  }, [pendienteReejecutar, detalle, cargando, corridaActualDesactualizada, consumirReejecucion, reejecutarCorrida]);

  // Selección de corrida en la barra "Comparar Molde": además de mostrar sus
  // resultados, si quedó DESACTUALIZADA (se ejecutó antes del último guardado
  // del molde) y es re-ejecutable (fuente guardada), la re-ejecuta
  // automáticamente con el molde vigente — sin pulsar nada más ni crear
  // corridas nuevas. Las corridas al día NO se re-ejecutan (ya reflejan la
  // versión guardada actual).
  // F5.3: función plana (el compiler no puede preservar el useCallback con
  // setters de zustand dentro). La primera corrida ya no necesita efecto: la
  // selección derivada (pruebaIdEfectiva) la muestra automáticamente.
  function seleccionarCorrida(p: PruebaDB) {
    setPruebaId(p.id);
    const reejecutable =
      Boolean(p.fuenteUrl) || Boolean(p.fuente_urls && p.fuente_urls.length >= 2);
    if (
      !procesando &&
      reejecutable &&
      corridaDesactualizada(tMolde, p.updatedAt ?? p.createdAt)
    ) {
      // D1: se pasan también las páginas fuente para que la re-ejecución
      // reconstruya el documento multi-página completo.
      void reejecutarCorrida({
        id: p.id,
        archivo: p.archivo,
        fuente_url: p.fuenteUrl,
        fuente_urls: p.fuente_urls,
      });
    }
  }

  async function eliminarCorrida(id: string) {
    const del = await repo.eliminarPrueba(id);
    if (!del.ok) {
      toast({ title: 'No se pudo eliminar la corrida', variant: 'destructive' });
      return;
    }
    await cargarPruebas(moldeId ?? undefined);
    if (pruebaId === id) {
      const restantes = pruebas.filter((p) => p.id !== id);
      setPruebaId(restantes.length ? restantes[0].id : null);
    }
    toast({ title: 'Corrida de comparación eliminada' });
  }

  if (!moldeId) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6">
        <Card className="rounded-xl">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <FileJson className="h-10 w-10 text-outline-dim" aria-hidden />
            <p className="font-medium">Sin molde abierto</p>
            <p className="max-w-md text-sm text-on-surface-variant">
              Abre un molde desde la Biblioteca y corre pruebas para ver la verificación visual forense.
            </p>
            <Button size="sm" variant="outline" onClick={() => setPestana('moldes')}>
              Ir a la Biblioteca
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const pagina = paginasVisibles[idxVisto];
  // Huella de normalización de la página vista: la de la sesión actual, o la que
  // viaja dentro del reporte cuando se mira una corrida guardada.
  const forenseVisto: ForenseQuad | null =
    forensePorPagina?.[idxVisto] ??
    ((paginasVisibles[idxVisto] as unknown as Record<string, unknown> | undefined)
      ?.normalizacion as ForenseQuad | undefined) ??
    null;
  /** Aviso §4: «score 0 · N campos sin lectura» mudo → la frase con QUÉ rótulos
   *  buscaba el molde y en QUÉ orientaciones. Sale de `res.motivo`, que el motor solo
   *  publica cuando una página se quedó con CERO anclas reconocidas. */
  const noIdentificado = res ? rotuloDocumentoNoIdentificado(res) : null;
  /** Señal §2: el lado por donde el papel se sale del encuadre. La publica el motor en
   *  la página (`recorte`); para una corrida anterior a ese metadato cae la huella de
   *  la sesión (`forenseVisto.recorteLados`), que es lo que midió `normalizarPagina`. */
  const recorteTxt = rotuloRecorte(
    pagina?.recorte?.lados?.length ? pagina.recorte.lados : forenseVisto?.recorteLados,
  );
  const nombreVista = (molde?.nombre ?? 'Molde').split('(')[0].trim() || 'Molde';
  const mostrarVariables = vista === 'todos' || vista === 'variables';
  const mostrarAnclas = vista === 'todos' || vista === 'anclas';
  const mostrarCrops = vista === 'todos' || vista === 'crops';
  const ambasListas = mostrarVariables && mostrarAnclas;

  const filtroCls = (activo: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-all ${
      activo
        ? 'bg-surface-lowest font-semibold text-brand shadow-2xs dark:bg-slate-900'
        : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface dark:hover:bg-slate-800'
    }`;

  return (
    <div
      className={`relative mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 ${
        arrastrandoArchivos ? 'rounded-2xl ring-2 ring-inset ring-indigo-500/60' : ''
      }`}
      onDragOver={onDragOverArchivos}
      onDragLeave={onDragLeaveArchivos}
      onDrop={onDropArchivos}
    >
      {arrastrandoArchivos && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/70 p-8">
          <div className="flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-indigo-400 px-10 py-8 text-center">
            <span className="font-mono text-sm font-bold text-indigo-200">Suelta las imágenes o el PDF aquí</span>
            <span className="font-mono text-[11px] text-indigo-300/80">Varias a la vez: cada archivo genera su corrida</span>
          </div>
        </div>
      )}
      {/* Resumen del documento: quién recibe, quién paga, importe, fechas…
          Leído del OCR de ESTA corrida; cada fila con su estado honesto. */}
      {res && resumen && (
        verResumen ? (
          <ResumenCorridaPanel
            cargando={cargando}
            error={null}
            resumen={resumen}
            archivo={detalle?.archivo ?? null}
            fecha={detalle?.createdAt ?? null}
            desactualizado={corridaActualDesactualizada}
            onReejecutar={detalle ? () => void reejecutarCorrida(detalle) : undefined}
            onCerrar={() => setVerResumen(false)}
            config={molde?.meta?.resumen ?? null}
          />
        ) : (
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => setVerResumen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-600/50 bg-indigo-950/40 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wide text-indigo-300 transition hover:bg-indigo-900/50"
            >
              <ListChecks className="h-3.5 w-3.5" aria-hidden />
              Ver resumen del documento
            </button>
          </div>
        )
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* ================= Inspección forense (izquierda) ================= */}
        <section className="flex flex-col overflow-hidden rounded-xl bg-surface-lowest shadow-sm lg:col-span-5">
          {/* Encabezado: volver al editor + molde + telemetría GT */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container-low px-4 py-2.5 dark:bg-slate-800/60">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPestana('editor')}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-surface-lowest px-3 text-xs font-medium text-on-surface shadow-2xs transition-all hover:bg-surface-low hover:text-brand dark:border-slate-700 dark:bg-slate-900 dark:hover:text-indigo-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                Volver al Editor
              </button>
              <span className="truncate text-sm font-bold text-on-surface">{nombreVista}</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px] font-bold">
              <span className="inline-flex items-center gap-1 text-success-text">
                <span className="h-2 w-2 rounded-full bg-success" aria-hidden /> {okCount} GT OK
              </span>
              <span className="inline-flex items-center gap-1 text-warning-text">
                <span className="h-2 w-2 rounded-full bg-warning" aria-hidden /> {tenueCount} Tenue
              </span>
              <span className="inline-flex items-center gap-1 text-danger-text">
                <span className="h-2 w-2 rounded-full bg-danger" aria-hidden /> {ausenteCount} Ausente
              </span>
            </div>
          </div>

          {/* Barra Comparar Molde: corridas + paginación */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-highest bg-surface-container px-4 py-1.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Comparar Molde
              </span>
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-surface-lowest p-0.5 dark:bg-slate-900">
                {/* Plan warp+OCR 2026-11-30: kill-switch A/B de la normalización — ON por defecto.
                    Apagar = correr SIN detector de quad, warp, deskew ni filtro. */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={normalizarActivo}
                  title="Normalización de Tamiz — detector de quad (OpenCV → Sobel → identidad) + warp + deskew + filtro B/W en una pasada. El OCR lee el original warpeado; el B/W es solo visor. Apágalo para comparar A/B sin corrección."
                  disabled={procesando}
                  onClick={() => setNormalizarActivo((v) => !v)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-mono text-[10px] font-bold transition-all disabled:opacity-50 ${
                    normalizarActivo
                      ? 'border-teal-600/60 bg-teal-950/40 text-teal-300'
                      : 'border-outline-variant bg-transparent text-on-surface-variant'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${normalizarActivo ? 'bg-teal-400' : 'bg-outline-variant'}`}
                    aria-hidden
                  />
                  warp {normalizarActivo ? 'ON' : 'OFF'}
                </button>
                {/* Recorte de tinta en B/W (petición del dueño): las firmas,
                    checks, presencia y manuscritos se miden sobre el filtro de
                    Tamiz. Apagado = miden sobre el original (comportamiento
                    histórico). Sin normalización no hay B/W que pasar. */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={tintaBw && normalizarActivo}
                  title={
                    normalizarActivo
                      ? 'Recorte de TINTA en B/W — firmas, checks, presencia y manuscritos se recortan y miden sobre el filtro de Tamiz (unsharp + sombras + Bradley-Roth + despeckle) en vez del original. El OCR del texto IMPRESO y las anclas siguen leyendo el original. Apágalo para comparar A/B con la tinta medida sobre el warpeado.' +
                        (hayBwPorPagina
                          ? ''
                          : ' (la última corrida no produjo B/W: el toggle actúa en la siguiente)')
                      : 'Necesita la normalización ON: sin warp no hay canvas B/W que pasarle al motor.'
                  }
                  disabled={procesando || !normalizarActivo}
                  onClick={() => setTintaBw((v) => !v)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-mono text-[10px] font-bold transition-all disabled:opacity-50 ${
                    tintaBw && normalizarActivo
                      ? 'border-teal-600/60 bg-teal-950/40 text-teal-300'
                      : 'border-outline-variant bg-transparent text-on-surface-variant'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      tintaBw && normalizarActivo ? 'bg-teal-400' : 'bg-outline-variant'
                    }`}
                    aria-hidden
                  />
                  tinta bw {tintaBw && normalizarActivo ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  title="Añadir foto de comparación (foto o PDF)"
                  aria-label="Añadir foto de comparación"
                  disabled={procesando}
                  onClick={anadirFoto}
                  className="flex h-7 items-center justify-center rounded-md border border-dashed border-outline-variant px-1.5 text-on-surface-variant transition-all hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {procesando ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
                </button>
                {pruebas.map((p, i) => {
                  const activo = pruebaId ? p.id === pruebaId : i === 0;
                  const desactualizada = esCorridaDesactualizada(p.updatedAt ?? p.createdAt);
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-center overflow-hidden rounded-md ${
                        activo
                          ? 'bg-brand text-white shadow-2xs'
                          : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <button
                        type="button"
                        title={`${p.archivo} · ${p.score ?? '—'}%${desactualizada
                          ? ` · DESACTUALIZADA (última ejecución antes del último cambio del molde — ${new Date(
                              p.updatedAt ?? p.createdAt,
                            ).toLocaleString()})`
                          : ''}`}
                        aria-pressed={activo}
                        aria-label={`Corrida ${i + 1}: ${p.archivo}${desactualizada ? ' — desactualizada' : ''}`}
                        onClick={() => seleccionarCorrida(p)}
                        className="relative h-7 px-2 font-mono text-[11px] font-bold transition-all"
                      >
                        {i + 1}
                        {desactualizada ? (
                          <span
                            className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                            title="Corrida desactualizada"
                            aria-hidden
                          />
                        ) : null}
                      </button>
                      <button
                        type="button"
                        title={`Eliminar corrida ${i + 1} (${p.archivo})`}
                        aria-label={`Eliminar corrida ${i + 1}: ${p.archivo}`}
                        disabled={procesando}
                        onClick={() => eliminarCorrida(p.id)}
                        className="flex h-7 w-5 items-center justify-center opacity-55 transition hover:opacity-100 disabled:opacity-25"
                      >
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
            {paginasVisibles.length > 0 ? (
              <div className="flex items-center gap-1 rounded-lg border border-surface-container bg-surface-lowest px-1.5 py-0.5 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  aria-label="Página anterior"
                  disabled={paginaIdx === 0}
                  onClick={() => setPaginaIdx((i) => Math.max(0, i - 1))}
                  className="flex h-6 w-6 items-center justify-center rounded text-on-surface-variant transition hover:bg-surface-high hover:text-on-surface disabled:opacity-30 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </button>
                <span className="px-1 font-mono text-[11px] font-bold text-on-surface">
                  Pág. {paginaIdx + 1} de {paginasVisibles.length}
                </span>
                {/* Plan warp+OCR: chip informativo de la normalización de esta
                    página — ángulo, origen del quad, fuente de la tinta y visor
                    B/W. */}
                {(() => {
                  const d = deskewPorPagina?.[paginaIdx] ?? null;
                  const f: ForenseQuad | null = forenseVisto;
                  const oq = f?.origen ?? null;
                  const fuenteTinta = f?.tintaFuente ?? null;
                  const tieneBw = Boolean(bwPorPagina?.[idxVisto]);
                  if (d === null && !f && !tieneBw) return null;
                  const esquinas = f?.quad
                    ? f.quad.map(([x, y]) => `${x},${y}`).join(' · ')
                    : 'sin quad';
                  return (
                    <>
                      {d !== null ? (
                        <span
                          className="ml-1 rounded bg-teal-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-teal-300 ring-1 ring-teal-600/50"
                          title="Ángulo corregido por el deskew de la normalización (anguloDeskew + corregirDeskew de scanner-core)"
                        >
                          deskew {d > 0 ? '+' : ''}
                          {d.toFixed(1)}°
                        </span>
                      ) : null}
                      {oq ? (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ring-1 ${
                            f?.warped
                              ? 'bg-violet-950/70 text-violet-300 ring-violet-600/50'
                              : 'bg-surface-high text-amber-300 ring-amber-600/50'
                          }`}
                          title={`Warp de perspectiva ${f?.warped ? 'APLICADO' : 'NO aplicado (identidad — la foto ya era la página o el quad quedó fuera de área)'}.\nOrigen del quad: ${oq === 'detector' ? 'worker OpenCV de Tamiz' : oq}\nEsquinas 0-1: ${esquinas}\nDims de salida del warp: ${f?.dims ? `${f.dims.w}×${f.dims.h}` : 'n/d'}\nEl OCR del texto impreso y las anclas leen esta imagen warpeada.\nFirmas, checks, presencia y manuscritos medidos sobre: ${fuenteTinta === 'bw' ? 'el B/W del filtro de Tamiz (canvasesBw)' : fuenteTinta === 'original' ? 'el original warpeado (toggle tinta bw OFF o sin B/W)' : 'n/d — corrida sin huella de normalización'}.`}
                        >
                          warp {f?.warped ? 'sí' : 'no'} · {oq === 'detector' ? 'opencv' : oq}
                        </span>
                      ) : null}
                      {fuenteTinta ? (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ring-1 ${
                            fuenteTinta === 'bw'
                              ? 'bg-teal-950/70 text-teal-300 ring-teal-600/50'
                              : 'bg-surface-high text-on-surface-variant ring-outline-variant'
                          }`}
                          title={`Imagen con la que se RECORTARON Y MIDIERON las firmas, checks, presencia y manuscritos de esta página: ${fuenteTinta === 'bw' ? 'B/W del filtro de Tamiz (unsharp + sombras + Bradley-Roth + despeckle), mismo ancho de análisis 1000 px que el original.' : 'original warpeado (comportamiento histórico: el toggle tinta bw estaba apagado o esta página no produjo B/W).'}` +
                            '\nEl texto impreso siempre se lee del original.'}
                        >
                          tinta {fuenteTinta === 'bw' ? 'bw' : 'orig'}
                        </span>
                      ) : null}
                      {tieneBw ? (
                        <button
                          type="button"
                          aria-pressed={verBw}
                          onClick={() => setVerBw((v) => !v)}
                          title={`Vista B/W (filtro de Tamiz) — el OCR del texto impreso leyó el original warpeado; ${fuenteTinta === 'bw' ? 'las firmas y manuscritos de esta corrida SÍ se midieron y recortaron sobre este B/W.' : 'en esta corrida las firmas y manuscritos se midieron sobre el original (toggle tinta bw OFF).'}`}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ring-1 transition ${
                            verBw
                              ? 'bg-slate-200 text-slate-900 ring-slate-400'
                              : 'bg-surface-lowest text-on-surface-variant ring-outline-variant hover:text-on-surface'
                          }`}
                        >
                          B/W
                        </button>
                      ) : null}
                    </>
                  );
                })()}
                <button
                  type="button"
                  aria-label="Página siguiente"
                  disabled={paginaIdx >= paginasVisibles.length - 1}
                  onClick={() => setPaginaIdx((i) => Math.min(paginasVisibles.length - 1, i + 1))}
                  className="flex h-6 w-6 items-center justify-center rounded text-on-surface-variant transition hover:bg-surface-high hover:text-on-surface disabled:opacity-30 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            ) : null}
          </div>

          {/* Aviso de versión: corrida desactualizada o molde con cambios sin guardar */}
          {moldeId && (corridaActualDesactualizada || moldeSucio) ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-amber-500/40 bg-amber-500/10 px-4 py-1.5 dark:border-amber-500/30 dark:bg-amber-500/10">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
              <p className="min-w-0 flex-1 font-mono text-[10px] font-semibold leading-snug text-amber-800 dark:text-amber-300">
                {corridaActualDesactualizada ? (
                  <>
                    Corrida desactualizada — se ejecutó antes del último guardado del molde
                    {moldeDB ? ` (${new Date(moldeDB.updatedAt).toLocaleString()})` : ''}.{' '}
                    {detalle?.fuente_url
                      ? 'Re-ejecútala para ver los cambios de zonas sin volver a subir el archivo.'
                      : 'No tiene archivo fuente guardado: vuelve a subirla con el botón + y desde entonces se re-ejecutará automáticamente al seleccionarla.'}
                  </>
                ) : (
                  <>
                    El molde tiene cambios sin guardar en el Editor — las corridas nuevas usarán esa versión.
                  </>
                )}
              </p>
              {corridaActualDesactualizada ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={procesando || !detalle}
                  onClick={() => detalle && void reejecutarCorrida(detalle)}
                  className="h-6 gap-1 rounded-md border border-amber-600/50 bg-amber-500/15 px-2 font-mono text-[10px] font-bold text-amber-800 shadow-none hover:bg-amber-500/25 dark:border-amber-500/50 dark:text-amber-300"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden /> Re-ejecutar con cambios guardados
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={guardandoBanner || procesando}
                  onClick={guardarDesdeBanner}
                  className="h-6 gap-1 rounded-md border border-amber-600/50 bg-amber-500/15 px-2 font-mono text-[10px] font-bold text-amber-800 shadow-none hover:bg-amber-500/25 dark:border-amber-500/50 dark:text-amber-300"
                >
                  {guardandoBanner ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : null}
                  Guardar molde
                </Button>
              )}
            </div>
          ) : null}

          {/* Viewport forense */}
          <div className="relative flex items-center justify-center overflow-hidden bg-surface-highest/60 p-3 dark:bg-slate-950">
            {procesando ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-surface-highest/85 backdrop-blur-sm dark:bg-slate-950/85">
                <Loader2 className="h-6 w-6 animate-spin text-brand" aria-hidden />
                <p className="px-6 text-center font-mono text-xs font-semibold text-on-surface">
                  {progresoMsg ?? 'Procesando...'}
                </p>
              </div>
            ) : null}
            {cargando || !detalle ? (
              <div className="flex items-center justify-center py-20 text-sm text-on-surface-variant">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando corrida...
              </div>
            ) : !pagina ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <Circle className="h-10 w-10 text-outline-dim" aria-hidden />
                <p className="font-medium">Sin vista previa disponible</p>
                <p className="max-w-sm text-sm text-on-surface-variant">
                  Sube una foto o PDF real para generar el overlay forense de comparación.
                </p>
                <Button size="sm" variant="outline" onClick={anadirFoto} disabled={procesando}>
                  <Upload className="mr-2 h-4 w-4" aria-hidden /> Añadir foto de comparación
                </Button>
              </div>
            ) : (
              <div className="relative w-full max-w-[460px] overflow-hidden rounded-lg bg-canvas-paper shadow-md dark:bg-[#1a1712]">
                <img
                  src={verBw ? (bwVista ?? pagina.preview) : pagina.preview}
                  alt={`Página ${pagina.pagina} procesada${verBw ? ' (B/W solo visor)' : ''}`}
                  className="block w-full"
                />
                <OverlayCampos campos={pagina.campos} resaltarPalabras={resaltarPalabras} />
                <button
                  type="button"
                  onClick={() => setHojaAmpliada(true)}
                  title="Abrir la hoja completa, ajustada a la pantalla"
                  className="absolute right-1.5 top-1.5 z-10 inline-flex h-6 items-center gap-1 rounded-md border border-slate-200 bg-surface-lowest/90 px-1.5 font-mono text-[10px] font-bold text-on-surface shadow-2xs backdrop-blur-sm transition-all hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-slate-900/90"
                >
                  <Maximize2 className="h-3 w-3" aria-hidden /> Ver completa
                </button>
                {/* Leyenda forense (overlay inferior del viewport) */}
                <div className="absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-surface-lowest/90 px-2 py-1.5 font-mono text-[10px] font-semibold text-on-surface shadow-2xs backdrop-blur-sm dark:bg-slate-900/90">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-success" aria-hidden /> GT Match Exacto
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-warning" aria-hidden /> Sello Tenue / Offset
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-danger" aria-hidden /> Campo Ausente
                  </span>
                  <span
                    className="inline-flex items-center gap-1.5 text-on-surface-variant"
                    title="Motor OCR de la corrida: el mismo de Tamiz — Tesseract modelo 4.0.0_fast, PSM 3, lado mayor 1600. La capa OCR del editor sigue en LiteRT."
                  >
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-teal-500" aria-hidden /> OCR tesseract fast · psm3
                  </span>
                  <button
                    type="button"
                    onClick={() => setResaltarPalabras((v) => !v)}
                    aria-pressed={resaltarPalabras}
                    title="Resalta las palabras declaradas del campo (ancla en azul, valor en el color del veredicto) en lugar de su caja. Sin palabras en la corrida se mantiene la caja."
                    className={`inline-flex items-center gap-1.5 rounded px-1 py-0.5 transition ${
                      resaltarPalabras
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                        : 'text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span
                      className={`h-2.5 w-2.5 rounded-[2px] border border-blue-500 ${
                        resaltarPalabras ? 'bg-blue-500/30' : 'bg-transparent'
                      }`}
                      aria-hidden
                    />
                    Palabras
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Diagnóstico de la página: «documento no identificado» (§4) y señal de
              recorte (§2). Van pegadas al visor porque explican lo que el overlay
              muestra — o que no pueda mostrar nada. */}
          {noIdentificado || recorteTxt ? (
            <div className="flex flex-col gap-1.5 border-b border-surface-container px-4 py-2 dark:border-slate-800">
              {noIdentificado ? (
                <p
                  role="alert"
                  title="Ninguna ancla del molde apareció, ni en la orientación de la foto ni girada. El verificador no puede afirmar que esta hoja sea el documento del molde: el score se conserva, pero las cajas de plantilla no se pintan."
                  className="flex items-start gap-2 text-[13px] font-bold leading-snug text-danger-text"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                  <span className="min-w-0">{noIdentificado}</span>
                </p>
              ) : null}
              {recorteTxt ? (
                <p
                  title="Papel hasta el filo del encuadre: hay tinta fuera de la foto. El arnés relaja entonces la banda de escala (bandera arnes_escala_por_recorte) y la búsqueda de rúbrica se topa en el borde visible."
                  className="flex items-start gap-2 font-mono text-[10px] font-semibold leading-snug text-warning-text"
                >
                  <Crop className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                  <span className="min-w-0">Recorte medido — {recorteTxt}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Franja inferior (aviso de revisión obligatoria) */}
          <div className="flex min-h-[34px] items-center justify-center bg-surface-container px-4 py-2 text-center dark:bg-slate-800/40">
            {detalle?.requiere_revision ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-danger-text">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Obligatorios faltantes — revisión manual obligatoria
              </span>
            ) : null}
          </div>
        </section>

        {/* ================= Panel analítico (derecha) ================= */}
        <section className="flex flex-col gap-4 lg:col-span-7">
          {/* Barra de filtros de sección */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-lowest p-2 shadow-sm">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-surface-container p-1 dark:bg-slate-800/60">
              <button type="button" onClick={() => setVista('todos')} aria-pressed={vista === 'todos'} className={filtroCls(vista === 'todos')}>
                Vista Completa
              </button>
              <button type="button" onClick={() => setVista('crops')} aria-pressed={vista === 'crops'} className={filtroCls(vista === 'crops')}>
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                Recortes: Firmas y Manuscritos ({recortes.length})
              </button>
              <button type="button" onClick={() => setVista('variables')} aria-pressed={vista === 'variables'} className={filtroCls(vista === 'variables')}>
                <Braces className="h-3.5 w-3.5" aria-hidden />
                Datos Variables (Lista)
              </button>
              <button type="button" onClick={() => setVista('anclas')} aria-pressed={vista === 'anclas'} className={filtroCls(vista === 'anclas')}>
                <Crosshair className="h-3.5 w-3.5" aria-hidden />
                Anclas OCR (Lista)
              </button>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 rounded-lg px-2 font-mono text-[11px] font-semibold text-on-surface-variant hover:text-brand"
              onClick={() => setModalReporte(true)}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden /> Reporte JSON
            </Button>
          </div>

          {/* Panel fijo: Métricas de Medición y Precisión General */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-surface-container bg-surface-lowest p-3 shadow-xs dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container px-0.5 pb-1.5 dark:border-slate-800">
              <div className="flex items-center gap-1.5">
                <ChartColumn className="h-[17px] w-[17px] text-brand" aria-hidden />
                <h3 className="text-sm font-bold text-on-surface">Métricas de Medición y Precisión General</h3>
              </div>
              {res ? chipVeredicto(false) : null}
            </div>

            {res ? (
              <>
                {/* Campos obligatorios de validación */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <ListChecks className="h-3.5 w-3.5 text-success-text" aria-hidden />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface">
                      Campos Obligatorios de Validación ({obligCumplidos}/{obligTotal} Requeridos Cumplidos)
                    </span>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                      obligTotal === 0
                        ? 'bg-surface-container text-on-surface-variant'
                        : pctCritico === 100
                          ? 'bg-success-surface text-success-text'
                          : pctCritico >= 50
                            ? 'bg-warning-surface text-warning-text'
                            : 'bg-danger-surface text-danger-text'
                    }`}
                  >
                    {obligTotal > 0 ? `${pctCritico}% CUMPLIMIENTO CRÍTICO` : 'SIN CAMPOS OBLIGATORIOS'}
                  </span>
                </div>

                {obligTotal === 0 ? (
                  <p className="py-2 text-center font-mono text-[10px] text-on-surface-variant">
                    Este molde no define campos obligatorios — verificación informativa.
                  </p>
                ) : (
                  <div className="scroll-fino grid max-h-[300px] grid-cols-1 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                    {obligatorios.map((o) => {
                      const d = detalleObligatorio(o);
                      const v: Veredicto = o.res ? veredictoDe(o.res) : 'ausente';
                      // Chip de UBICACIÓN (tabla 2026-11-30): «APROXIMADA» = el rect es
                      // plantilla con confianza topada; «RÚBRICA MEDIDA» = el bbox viene
                      // del trazo. Van SEPARADOS del veredicto de LECTURA a propósito:
                      // dónde está el campo y qué se leyó ahí son dos preguntas distintas.
                      const ubi = o.res ? insigniaUbicacion(o.res) : null;
                      const { Icono } = d;
                      return (
                        <div
                          key={o.def.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border p-2 ${
                            v === 'ausente'
                              ? 'border-danger/30 bg-danger-surface/60 dark:border-danger/40 dark:bg-danger-surface/20'
                              : 'border-surface-container bg-surface-container-low dark:border-slate-800 dark:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Icono className={`h-4 w-4 shrink-0 ${d.iconoCls}`} aria-hidden />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-on-surface">{o.def.etiqueta}</p>
                              <p className="truncate font-mono text-[9px] text-on-surface-variant">{d.sub}</p>
                            </div>
                          </div>
                          <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${d.badgeCls}`}>
                            {d.badge}
                          </span>
                          {ubi && (
                            <span
                              className="shrink-0 rounded border border-surface-variant px-1.5 py-0.5 font-mono text-[9px] font-bold text-on-surface-variant"
                              title="De dónde salió la caja de este campo"
                            >
                              {ubi}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Esquema forense crítico (regla de pase a producción) */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 ${
                    reglaSatisfecha ? 'bg-brand-surface dark:bg-slate-800/60' : 'bg-danger-surface dark:bg-danger-surface/20'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Shuffle
                      className={`h-3.5 w-3.5 shrink-0 ${reglaSatisfecha ? 'text-brand' : 'text-danger'}`}
                      aria-hidden
                    />
                    <p className="truncate text-xs text-on-surface">
                      <span className="font-semibold">Esquema Forense Crítico:</span>{' '}
                      {reglaSatisfecha
                        ? 'Todos los campos obligatorios satisfechos para pase a producción.'
                        : 'Campos obligatorios pendientes — revisión manual obligatoria.'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-bold uppercase ${
                      reglaSatisfecha ? 'text-brand dark:text-indigo-300' : 'text-danger-text'
                    }`}
                  >
                    Regla {obligCumplidos}/{obligTotal} {reglaSatisfecha ? 'Satisfecha' : 'Pendiente'}
                  </span>
                </div>

                {/* G-2: métricas separadas — el score global mezcla conceptos;
                    diligenciado (tinta) y lectura (texto válido) se reportan aparte. */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-surface-container bg-surface-container-low p-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-on-surface-variant">Diligenciado (tinta)</p>
                    <p className="font-mono text-sm font-bold text-on-surface">
                      {res.pct_diligenciado !== null && res.pct_diligenciado !== undefined ? `${res.pct_diligenciado}%` : '—'}
                    </p>
                    <p className="font-mono text-[9px] text-on-surface-variant">campos de tinta con trazo / total</p>
                  </div>
                  <div className="rounded-lg border border-surface-container bg-surface-container-low p-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-on-surface-variant">Lectura (texto válido)</p>
                    <p className="font-mono text-sm font-bold text-on-surface">
                      {res.pct_lectura !== null && res.pct_lectura !== undefined ? `${res.pct_lectura}%` : '—'}
                    </p>
                    <p className="font-mono text-[9px] text-on-surface-variant">campos de texto leídos OK / total</p>
                  </div>
                </div>

                {/* Fase 2.2: validaciones aritméticas de cierre */}
                {res.validaciones && res.validaciones.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <ListChecks className="h-3.5 w-3.5 text-brand" aria-hidden />
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface">
                        Validaciones de Cierre ({res.validaciones.filter((v) => v.ok === true).length}/{res.validaciones.length})
                      </span>
                    </div>
                    {res.validaciones.map((v) => (
                      <div
                        key={v.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                          v.ok === true
                            ? 'border-surface-container bg-surface-container-low dark:border-slate-800 dark:bg-slate-800/40'
                            : v.ok === false
                              ? 'border-danger/30 bg-danger-surface/60 dark:border-danger/40 dark:bg-danger-surface/20'
                              : 'border-warning/30 bg-warning-surface/60 dark:border-warning/40 dark:bg-warning-surface/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[10px] font-bold text-on-surface">{v.expresion}</p>
                          <p className="truncate font-mono text-[9px] text-on-surface-variant">{v.detalle}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                            v.ok === true
                              ? 'bg-success-surface text-success-text'
                              : v.ok === false
                                ? 'bg-danger/15 text-danger-text'
                                : 'bg-warning/15 text-warning-text'
                          }`}
                        >
                          {v.ok === true ? 'CIERRA' : v.ok === false ? 'NO CIERRA' : 'NO EVALUABLE'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Fase 3.1/3.3: avisos de documento incompleto o página equivocada */}
                {campos.some((c) => c.banderas.includes('pagina_faltante')) ? (
                  <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning-surface/60 px-3 py-2 dark:border-warning/40 dark:bg-warning-surface/20">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning-text" aria-hidden />
                    <p className="text-xs text-on-surface">
                      El documento parece <span className="font-semibold">incompleto</span>: hay campos de páginas que no se subieron.
                    </p>
                  </div>
                ) : null}
                {campos.some((c) => c.banderas.includes('posible_pagina_equivocada')) ? (
                  <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning-surface/60 px-3 py-2 dark:border-warning/40 dark:bg-warning-surface/20">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning-text" aria-hidden />
                    <p className="text-xs text-on-surface">
                      <span className="font-semibold">Posible página equivocada</span>: una página no coincidió con ninguna ancla de su número de página.
                    </p>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="py-3 text-center text-xs text-on-surface-variant">
                {cargando ? 'Calculando métricas de verificación...' : 'Corre una prueba para calcular las métricas.'}
              </p>
            )}
          </div>

          {/* Área de trabajo con scroll: listas + recortes */}
          {pruebas.length === 0 ? (
            <Card className="rounded-xl">
              <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
                <Circle className="h-10 w-10 text-outline-dim" aria-hidden />
                <p className="font-medium">Sin corridas todavía</p>
                <p className="max-w-md text-sm text-on-surface-variant">
                  Usa el botón + de la barra “Comparar Molde” (o suelta las imágenes aquí) para subir fotos o PDFs reales y verificar el molde contra el ground truth.
                </p>
                <Button size="sm" variant="outline" onClick={anadirFoto} disabled={procesando}>
                  <Upload className="mr-2 h-4 w-4" aria-hidden /> Subir foto o PDF
                </Button>
              </CardContent>
            </Card>
          ) : cargando || !detalle || !res ? (
            <Card className="rounded-xl">
              <CardContent className="flex items-center justify-center py-20 text-sm text-on-surface-variant">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando verificación...
              </CardContent>
            </Card>
          ) : (
            <div className="scroll-fino flex max-h-[720px] flex-col gap-4 overflow-y-auto pr-1">
              {/* Datos variables + Anclas OCR (listas planas, diseño v3) */}
              {mostrarVariables || mostrarAnclas ? (
                <div className={`grid grid-cols-1 gap-4 ${ambasListas ? 'md:grid-cols-2' : ''}`}>
                  {mostrarVariables ? (
                    <div className="flex flex-col" aria-label="Datos variables extraídos">
                      <h3 className="sr-only">Datos Variables Extraídos</h3>
                      <TablaLista
                        filas={filasDatosVariables}
                        vacio="Sin lecturas de texto en esta corrida."
                      />
                      {filasOtrosDatos.length > 0 && (
                        <details className="mt-2 rounded-lg border border-surface-container bg-surface-container-low/40 px-2 py-2 dark:border-slate-800 dark:bg-slate-800/30">
                          <summary className="cursor-pointer select-none px-1 font-mono text-[11px] font-semibold text-on-surface-variant">
                            Otros campos del molde ({filasOtrosDatos.length})
                          </summary>
                          <div className="mt-1.5">
                            <TablaLista filas={filasOtrosDatos} vacio="" />
                          </div>
                        </details>
                      )}
                    </div>
                  ) : null}

                  {mostrarAnclas ? (
                    <div className="flex flex-col" aria-label="Anclas OCR y posicionadores">
                      <h3 className="sr-only">Anclas OCR &amp; Posicionadores</h3>
                      {lineasArnes.length > 0 && (
                        <p className="mb-1.5 px-1 font-mono text-[10px] leading-relaxed text-on-surface-variant">
                          {lineasArnes.join(' · ')}
                        </p>
                      )}
                      <TablaLista
                        filas={filasAnclas}
                        vacio="Sin anclas resueltas — alinea el molde en el Editor."
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Recortes forenses */}
              {mostrarCrops ? (
                <section className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container pb-1 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pencil className="h-[18px] w-[18px] text-signature" aria-hidden />
                      <h3 className="text-sm font-bold text-on-surface">
                        Recortes Forenses: Firmas, Manuscritos &amp; Biometría
                      </h3>
                      <span className="rounded-full bg-warning/10 px-2 py-0.5 font-mono text-[10px] font-bold text-warning-text">
                        Exclusivo con Recorte (Crops)
                      </span>
                    </div>
                    <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-on-surface-variant">
                      Inspección de Píxeles &amp; Trazos Continuos
                    </span>
                  </div>
                  {recortes.length === 0 ? (
                    <p className="py-8 text-center text-xs text-on-surface-variant">
                      Sin evidencia física que inspeccionar: este molde no declara firmas, sellos ni
                      campos manuscritos. Los datos impresos se verifican como Clave : Valor en
                      «Datos variables extraídos».
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      {recortes.map((c) => (
                        <TarjetaRecorte
                          key={`${c.pagina}-${c.id}`}
                          campo={c}
                          umbral={umbrales.get(c.id) ?? null}
                          encuadre={encuadres.get(c.pagina)}
                          chipVeredicto={chipVeredicto(true)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {/* ============ Modal: hoja completa a píxel real ============ */}
      {hojaAmpliada && pagina ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
          onClick={() => setHojaAmpliada(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Página ${pagina.pagina} completa`}
            className="flex max-h-[92vh] w-fit max-w-[min(1200px,94vw)] flex-col overflow-hidden rounded-2xl bg-surface-lowest shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 bg-surface-low px-4 py-2.5 dark:bg-slate-800">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-2xs">
                  <Maximize2 className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-on-surface">
                    Hoja {pagina.pagina} completa ({verBw ? 'B/W del filtro' : 'normalizada'})
                  </h3>
                  <p className="truncate font-mono text-[9px] font-bold text-on-surface-variant">
                    {forenseVisto?.dims
                      ? `${forenseVisto.dims.w}×${forenseVisto.dims.h}px`
                      : 'dims sin registrar'}{' '}
                    · ajustada a la pantalla · las cajas al 100% de su posición
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar hoja completa"
                onClick={() => setHojaAmpliada(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-on-surface transition hover:bg-surface-high dark:bg-slate-700"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-surface-highest/60 p-4 dark:bg-slate-950">
              {/* inline-block abraza lo que mide la imagen topada en vh/vw, así que
                  el overlay porcentual se apoya en el tamaño REAL de la hoja. */}
              <div className="relative inline-block bg-canvas-paper shadow-md dark:bg-[#1a1712]">
                <img
                  src={verBw ? (bwVista ?? pagina.preview) : pagina.preview}
                  alt={`Página ${pagina.pagina} procesada completa${verBw ? ' (B/W solo visor)' : ''}`}
                  className="block"
                  style={TOPE_HOJA_AMPLIADA}
                />
                <OverlayCampos campos={pagina.campos} resaltarPalabras={resaltarPalabras} />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ============ Modal: reporte forense para agente de código ============ */}
      {modalReporte ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setModalReporte(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reporte forense para agente de código"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-surface-lowest shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 bg-surface-low px-4 py-2.5 dark:bg-slate-800">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-2xs">
                  <Terminal className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-on-surface">
                    Reporte Forense para Agente de Código
                  </h3>
                  <p className="truncate font-mono text-[9px] font-bold text-on-surface-variant">
                    GET /api/pruebas/{detalle?.id ?? ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar reporte"
                onClick={() => setModalReporte(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-on-surface transition hover:bg-surface-high dark:bg-slate-700"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto bg-surface-dark p-4">
              <pre className="select-all whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-indigo-100">
                {reporteJson}
              </pre>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container px-4 py-2.5 dark:bg-slate-800">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Formato resultados v3 (motor universal)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="h-8 gap-1.5 rounded-lg border border-slate-200 bg-surface-lowest px-3 font-medium text-brand shadow-2xs hover:bg-brand-highlight dark:border-slate-700 dark:bg-slate-900"
                  onClick={copiarReporte}
                >
                  <ClipboardCopy className="h-3.5 w-3.5" aria-hidden /> Copiar al Portapapeles
                </Button>
                <Button
                  size="sm"
                  className="h-8 rounded-lg bg-brand px-3.5 font-medium text-white hover:bg-brand-active"
                  onClick={() => setModalReporte(false)}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Input oculto: el + de Comparar Molde abre el selector de archivos aquí mismo */}
      <input
        ref={inputArchivoRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/heic,image/heif,application/pdf"
        className="hidden"
        onChange={onArchivosInput}
        aria-hidden
        tabIndex={-1}
      />
    </div>
  );
}

