'use client';

// Editor Visual WYSIWYG — diseño Stitch tri-panel oscuro:
// izquierda: árbol de campos agrupados por tipo; centro: lienzo con zoom,
// toggles de anclas/etiquetas/grid y barra de estado; derecha: propiedades
// con recorte 300 DPI + JSON en vivo. La lógica del motor universal intacta.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  startTransition,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Copy,
  Cpu,
  Crosshair,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Link2,
  ListPlus,
  Loader2,
  Magnet,
  Maximize2,
  Minus,
  MoreVertical,
  MousePointer2,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Save,
  ScanLine,
  ScanSearch,
  ScanText,
  SquareDashedMousePointer,
  Table,
  Trash2,
} from 'lucide-react';

import ResumenCorridaPanel from '@/components/studio/ResumenCorridaPanel';
import OcrCrudoDialog from '@/components/studio/OcrCrudoDialog';
import CrearCampoDesdeSeleccion from '@/components/studio/CrearCampoDesdeSeleccion';
import DeclararDatoResumen from '@/components/studio/DeclararDatoResumen';
import SearchIcon from '@/components/studio/SearchIcon';
import TabDiag from '@/components/studio/TabDiag';
import TabJson from '@/components/studio/TabJson';
import TabLayout from '@/components/studio/TabLayout';
import TabOcr from '@/components/studio/TabOcr';
import TabPropiedades from '@/components/studio/TabPropiedades';
import ZonaCampo from '@/components/studio/ZonaCampo';
import { useCapaOcr } from '@/components/studio/hooks/useCapaOcr';
import { useOcrCrudo } from '@/components/studio/hooks/useOcrCrudo';
import { useArrastreZonas } from '@/components/studio/hooks/useArrastreZonas';
import { useDiagnostico } from '@/components/studio/hooks/useDiagnostico';
import { useRecorteCampo } from '@/components/studio/hooks/useRecorteCampo';
import { useRectRelacional } from '@/components/studio/hooks/useRectRelacional';
import { useReferenciaImagen } from '@/components/studio/hooks/useReferenciaImagen';
import { useUmbralSugerido } from '@/components/studio/hooks/useUmbralSugerido';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  editDistancePonderada,
  lineasEnFaro,
  normTxt,
  rectEditor,
  vocabDeRotulos,
} from '@/lib/molde/universal-engine';
import { ETIQUETA_OCR_MAX, TIPOS } from '@/lib/molde/tipos-campo';
import { CLAMP, rectDeLineaOcr } from '@/lib/molde/geometria-editor';
import {
  agregarDeclaracion,
  campoDeclaradoDesdePalabras,
  type ModoLectura,
} from '@/lib/molde/declaracion-resumen';
import {
  propuestaCampoDesdeSeleccion,
  type ModoLecturaCampo,
  type PropuestaCampo,
  type RecorteDelimitadores,
} from '@/lib/molde/campo-desde-palabras';
import type { LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
import { detectarTablaCompleta, type TablaDetectada } from '@/lib/molde/tabla-detect';
import { canvasMotorDe } from '@/lib/molde/canvas-url';
import {
  erroresMolde,
  hexTipo,
  nuevoIdCampo,
  type CampoUniversal,
  type EstrategiaCampo,
  type RectNorm,
  type RelacionAncla,
  type TipoCampo,
} from '@/lib/molde/universal-types';
import { resumirImagenEditor } from '@/lib/molde/resumen-editor';
import type { ResumenCorrida } from '@/lib/molde/resumen-corrida';
import {
  gateLectura,
  problemasEstructurales,
  type BloqueoLectura,
} from '@/lib/molde/gate-lectura';
import { useStudio } from '@/lib/studio-store';


// TIPOS / NOMBRE_TIPO / ETIQUETA_OCR_MAX → lib/molde/tipos-campo.ts
// rectDeLineaOcr / faroDesdeRect / CLAMP → lib/molde/geometria-editor.ts

// P2 (diagnóstico 2026-11-21 §3): las zonas del lienzo son componentes
// MEMOIZADOS con props primitivas — ver components/studio/ZonaCampo.tsx.

export default function EditorTab() {
  const {
    moldes,
    moldeId,
    molde,
    setPestana,
    setMoldeActual,
    guardarMoldeActual,
    cargarPruebas,
    setPruebaId,
    campoSeleccionadoId,
    setCampoSeleccionado,
    solicitarReejecucion,
  } = useStudio();
  const { toast } = useToast();
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'todos' | TipoCampo>('todos');
  const [pagina, setPagina] = useState(1);
  const [guardando, setGuardando] = useState(false);
  const [probando, setProbando] = useState(false);
  // ---- Resumen del documento (vista previa con la imagen de referencia) ----
  // Plan §7: el panel se arma con el escaneo del editor y las anclas del
  // molde, usando el OCR ya reconocido (sidecar) — sin esperar una corrida.
  // «Abierto» se guarda POR MOLDE; el recálculo es SOLO con «Leer documento».
  const [resumenAbiertoPara, setResumenAbiertoPara] = useState<string | null>(null);
  const [resumenLeyendo, setResumenLeyendo] = useState(false);
  const [resumenError, setResumenError] = useState<string | null>(null);
  const [resumenEstado, setResumenEstado] = useState<string | null>(null);
  // §8: declarar un dato del resumen marcando su rótulo en la capa OCR.
  const [dialogoDeclarar, setDialogoDeclarar] = useState(false);
  // 2026-12-08: alta de campos de texto desde palabras marcadas del OCR.
  const [propuesta, setPropuesta] = useState<PropuestaCampo | null>(null);
  const [resumenEditor, setResumenEditor] = useState<{
    moldeId: string;
    /** JSON de `molde.campos` al leer: si cambia, la vista quedó vieja. */
    huella: string;
    imagen: string;
    fecha: string;
    data: ResumenCorrida;
  } | null>(null);
  const [zoom, setZoom] = useState(78);
  const [verAnclas, setVerAnclas] = useState(true);
  const [verEtiquetas, setVerEtiquetas] = useState(true);
  const [verGrid, setVerGrid] = useState(false);
  // ---- Menú contextual y lista del modo mapeo (la capa vive en hooks/useCapaOcr.ts) ----
  const [ocrMenu, setOcrMenu] = useState<{ idx: number; leftPct: number; topPct: number } | null>(null);
  const [ocrDestacada, setOcrDestacada] = useState<number | null>(null);
  const [busquedaOcr, setBusquedaOcr] = useState('');
  // ---- Detectar tabla (generador de campos desde la capa OCR) ----
  // modoTabla: el usuario arrastra un rect sobre el lienzo; detectarTabla()
  // agrupa líneas en renglones e infiere columnas; el diálogo muestra la
  // grilla con textos EDITABLES (por si el OCR se equivocó) y genera un
  // campo por celda — campos normales, 100% editables después.
  const [modoTabla, setModoTabla] = useState(false);
  const [arrastreTabla, setArrastreTabla] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [tablaDetectada, setTablaDetectada] = useState<TablaDetectada | null>(null);
  const [tablaDialog, setTablaDialog] = useState<{ textos: string[][]; filasOn: boolean[]; colsOn: boolean[] } | null>(null);
  const [tablaOpts, setTablaOpts] = useState<{
    encabezado: boolean;
    anclar: boolean;
    tipoCelda: TipoCampo;
    digitos: boolean;
    prefijo: string;
  }>({ encabezado: true, anclar: true, tipoCelda: 'texto', digitos: true, prefijo: 'Tabla' });
  const [pestanaDerecha, setPestanaDerecha] = useState<'propiedades' | 'diag' | 'ocr' | 'layout' | 'json'>('propiedades');
  const [ocultos, setOcultos] = useState<Set<string>>(new Set());
  const [coordenadas, setCoordenadas] = useState<{ x: number; y: number } | null>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);

  const moldeDB = moldes.find((m) => m.id === moldeId);
  const sucio = useMemo(
    () => Boolean(molde && moldeDB && JSON.stringify(molde) !== moldeDB.json),
    [molde, moldeDB],
  );
  const resumenAbierto = Boolean(moldeId) && resumenAbiertoPara === moldeId;

  /** Páginas navegables del molde: donde hay campos, donde hay escaneo de
      referencia (aunque aún no tenga campos) y la página actual. */
  const paginas = useMemo(() => {
    if (!molde) return [1];
    const set = new Set(molde.campos.map((c) => c.pagina));
    for (const p of molde.paginasRef ?? []) set.add(p.pagina);
    set.add(pagina);
    return [...set].sort((a, b) => a - b);
  }, [molde, pagina]);

  // ---- Referencia de imagen de la página ---- → hooks/useReferenciaImagen.ts
  const { subiendo, inputImagenRef, imagenRef, imagenRefVisual, refRota, setRefRota, subirImagen } =
    useReferenciaImagen(molde, pagina, setMoldeActual);

  const campoSel = molde?.campos.find((c) => c.id === campoSeleccionadoId) ?? null;

  const camposPagina = useMemo(() => {
    if (!molde) return [];
    return molde.campos
      .filter((c) => c.pagina === pagina)
      .filter((c) => filtroTipo === 'todos' || c.tipo === filtroTipo)
      .filter(
        (c) =>
          !busqueda.trim() ||
          c.etiqueta.toLowerCase().includes(busqueda.toLowerCase()) ||
          (c.ancla?.texto ?? '').toLowerCase().includes(busqueda.toLowerCase()) ||
          c.id.toLowerCase().includes(busqueda.toLowerCase()),
      );
  }, [molde, pagina, busqueda, filtroTipo]);

  const grupos = useMemo(() => {
    return TIPOS.map((t) => ({
      ...t,
      items: camposPagina.filter((c) => c.tipo === t.id),
    })).filter((g) => g.items.length > 0);
  }, [camposPagina]);

  // ---- Recorte 300 DPI del campo activo ---- → hooks/useRecorteCampo.ts
  const { cropPreview, cropDims } = useRecorteCampo(campoSel, imagenRef, pagina);

  // P2: la selección es una actualización NO urgente — el pointerdown no debe
  // bloquearse re-renderizando el árbol completo (INP de 640 ms medido).
  const seleccionarCampo = useCallback(
    (id: string | null) => {
      startTransition(() => setCampoSeleccionado(id));
    },
    [setCampoSeleccionado],
  );

  // ---- Arrastre de zonas del lienzo ---- → hooks/useArrastreZonas.ts
  const { onArrastreZona, onPointerMoveZona, onPointerUpZona } = useArrastreZonas(
    molde, contenedorRef, seleccionarCampo, setMoldeActual,
  );

  // P2: rects resueltos UNA vez por render (antes rectEditor se llamaba 2-3
  // veces por campo por render y creaba objetos nuevos que impedían memoizar).
  const rectsPorId = useMemo(() => {
    const map = new Map<string, RectNorm>();
    if (!molde) return map;
    for (const c of molde.campos) {
      if (c.pagina !== pagina) continue;
      const r = rectEditor(c);
      if (r) map.set(c.id, r);
    }
    return map;
  }, [molde, pagina]);

  // P2: el zoom dispara re-layout del lienzo — transición no urgente.
  const cambiarZoom = useCallback((v: number | ((z: number) => number)) => {
    startTransition(() => setZoom(v));
  }, []);

  // P2: mousemove alimentaba la barra de estado con un setState por evento
  // (re-render completo por cada píxel). Ahora: 1 actualización por frame
  // (rAF) y como transición no urgente.
  const coordsRafRef = useRef<number | null>(null);
  const onPointerMoveCoords = useCallback((e: React.MouseEvent) => {
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (coordsRafRef.current !== null) return;
    coordsRafRef.current = requestAnimationFrame(() => {
      coordsRafRef.current = null;
      const cont = contenedorRef.current;
      if (!cont) return;
      const r = cont.getBoundingClientRect();
      const x = CLAMP((clientX - r.left) / r.width);
      const y = CLAMP((clientY - r.top) / r.height);
      startTransition(() => setCoordenadas({ x, y }));
    });
  }, []);

  useEffect(() => {
    return () => {
      if (coordsRafRef.current !== null) cancelAnimationFrame(coordsRafRef.current);
    };
  }, []);

  // ---- Capa OCR (motor conmutable + overlay + líneas/palabras) → hooks/useCapaOcr.ts
  const {
    verOcr, setVerOcr, motorOcr, setMotorOcr, motores,
    ocrEstado, ocrProgreso, ocrError, ocrCapaKey, ocrCapa, ocrCapaVigente,
    ocrExcluidasVigentes, setOcrExcluidas, setPalabrasMarcadas, ejecutarOcrCapa, motorEnPrueba,
    senalarTexto, setSenalarTexto, mapearOcr, setMapearOcr,
    palabrasMarcadasLista, palabrasMarcadasVigentes, confMarcadas, nVaciasPendientes,
    textoMarcado, alternarPalabra, reconocerTexto,
  } = useCapaOcr(imagenRef, pagina, moldeId);

  // ---- OCR CRUDO del motor de campo (Tesseract fast · PSM 3) ---- → hooks/useOcrCrudo.ts
  // Lectura independiente de la misma imagen: no alimenta el overlay ni el
  // sidecar, solo enseña qué leyó el OCR para calibrar la receta (R8).
  const crudo = useOcrCrudo(imagenRef, pagina);

  // FASE F3a: vocabulario de rótulos DECLARADOS de la página (regla 6 — lo que el
  // dueño escribió, nunca texto del papel). Es la cota derecha de las bandas
  // `linea_del_rotulo`; se recalcula al editar un rótulo, no en cada render.
  const rotulosVivos = useMemo(
    () => (molde ? vocabDeRotulos(molde, pagina) : undefined),
    [molde, pagina],
  );

  // ---- FASE 2 (v3.2.0 — faro): previsualización del rect relacional ---- → hooks/useRectRelacional.ts
  const { pruebaRelacional, probarFaroRelacional } = useRectRelacional(
    campoSel,
    ocrCapaVigente,
    ocrExcluidasVigentes,
    imagenRef,
    campoSeleccionadoId,
    rotulosVivos,
  );

  // ---- Fase 2.1 + Fase 8: sugerir umbral desde TODAS las corridas ---- → hooks/useUmbralSugerido.ts
  const { sugerirUmbralClick } = useUmbralSugerido(campoSel, moldeId, actualizarCampo);

  // Escape cierra el menú contextual de mapeo y cancela el modo tabla.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOcrMenu(null);
      if (modoTabla) {
        setModoTabla(false);
        setArrastreTabla(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modoTabla]);

  // Líneas OCR filtradas para el tab «OCR» (búsqueda normalizada, incluye palabras).
  const lineasOcrFiltradas = useMemo(() => {
    if (!ocrCapaVigente) return [];
    const q = normTxt(busquedaOcr);
    const todas = ocrCapaVigente.lines
      .map((l, i) => ({ l, i }))
      // Líneas eliminadas por el usuario: fuera del listado (recuperables).
      .filter(({ i }) => !ocrExcluidasVigentes.has(i));
    if (!q) return todas;
    return todas.filter(
      ({ l }) => normTxt(l.texto).includes(q) || l.palabras.some((w) => normTxt(w.texto).includes(q)),
    );
  }, [ocrCapaVigente, busquedaOcr, ocrExcluidasVigentes]);

  // Sugerencias de ancla para el campo activo (ancla_relativa / ancla_relacional):
  // top-3 líneas por similitud difusa con el texto del ancla — o por cercanía
  // espacial al rect esperado cuando el texto está vacío. Un clic fija texto + rect.
  // FASE 2: en relacional las sugerencias SOLO salen del FARO (lineasEnFaro,
  // la misma regla que corre el motor) — sugerir un ancla fuera del faro sería
  // sugerir una zona que el motor jamás buscará.
  const sugerenciasAncla = useMemo(() => {
    if (
      !campoSel ||
      (campoSel.estrategia !== 'ancla_relativa' && campoSel.estrategia !== 'ancla_relacional') ||
      !ocrCapaVigente
    ) {
      return [];
    }
    const dims = ocrCapaVigente.dims;
    const objetivo = normTxt(campoSel.ancla?.texto ?? '');
    const objetivoOrden = normTxt(
      objetivo.split(' ').sort((a, b) => a.localeCompare(b)).join(' '),
    );
    const base = campoSel.ancla?.rect ?? rectEditor(campoSel);
    const centro = base ? { x: base.x + base.w / 2, y: base.y + base.h / 2 } : null;
    // Las líneas eliminadas (ruido) nunca se sugieren como ancla.
    const todas = ocrCapaVigente.lines
      .map((l, i) => ({ l, i }))
      .filter(({ i }) => !ocrExcluidasVigentes.has(i));
    // FASE 2: el faro acota las sugerencias al contexto declarado.
    const candidatas =
      campoSel.estrategia === 'ancla_relacional' && campoSel.zona_busqueda
        ? (() => {
            const enFaro = new Set(
              lineasEnFaro(todas.map(({ l }) => l), dims.w, dims.h, campoSel.zona_busqueda!),
            );
            return todas.filter(({ l }) => enFaro.has(l));
          })()
        : todas;
    const puntuadas = candidatas.map(({ l, i }) => {
      const t = normTxt(l.texto);
      let score: number;
      if (objetivo && t) {
        const d1 = editDistancePonderada(objetivo, t);
        const tOrden = normTxt(t.split(' ').sort((a, b) => a.localeCompare(b)).join(' '));
        const d2 = editDistancePonderada(objetivoOrden, tOrden);
        score = 1 - Math.min(d1, d2) / Math.max(objetivo.length, t.length, 1);
      } else if (centro) {
        const cx = (l.bbox[0] + l.bbox[2]) / 2 / dims.w;
        const cy = (l.bbox[1] + l.bbox[3]) / 2 / dims.h;
        score = Math.max(0, 1 - Math.hypot(cx - centro.x, cy - centro.y));
      } else {
        score = 0;
      }
      return { l, i, score };
    });
    const corte = objetivo ? 0.3 : 0.55;
    return puntuadas.filter((s) => s.score >= corte).sort((a, b) => b.score - a.score).slice(0, 3);
  }, [campoSel, ocrCapaVigente, ocrExcluidasVigentes]);

  // ---- Diagnóstico de robustez (auditoría contra el OCR de la página) ---- → hooks/useDiagnostico.ts
  const informeDiagnostico = useDiagnostico(molde, ocrCapaVigente, ocrExcluidasVigentes, pagina);

  if (!molde || !moldeId) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6">
        <Card className="rounded-xl">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <SquareDashedMousePointer className="h-10 w-10 text-outline-dim" aria-hidden />
            <p className="font-medium">Sin molde abierto</p>
            <p className="max-w-md text-sm text-on-surface-variant">
              Ve a la Biblioteca y abre un molde en el Editor (botón &quot;Abrir en Editor Visual&quot; en la
              tarjeta).
            </p>
            <Button onClick={() => setPestana('moldes')} variant="outline" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" /> Volver a Biblioteca
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  function actualizarCampo(id: string, cambios: Partial<CampoUniversal>) {
    if (!molde) return;
    setMoldeActual({
      ...molde,
      campos: molde.campos.map((c) => (c.id === id ? { ...c, ...cambios } : c)),
    });
  }

  // Diagnóstico: fija la ancla de respaldo sugerida en UN campo.
  function fortalecerCampo(id: string, respaldo: string) {
    actualizarCampo(id, { ancla_respaldo: respaldo });
    toast({
      title: 'Ancla de respaldo agregada',
      description: `Respaldado con "${respaldo}". Si mañana el OCR no lee la ancla principal, el motor cae a esta línea en vez de degradar. Guarda el molde para persistir.`,
    });
  }

  // Diagnóstico: aplica TODAS las sugerencias de respaldo en una sola edición.
  function fortalecerTodo() {
    if (!molde || !informeDiagnostico) return;
    const sugeridas = informeDiagnostico.campos.filter((i) => i.respaldoSugerido && !i.tieneRespaldo);
    if (sugeridas.length === 0) return;
    const porId = new Map(
      sugeridas.map((i) => [i.id, i.respaldoSugerido ? i.respaldoSugerido.texto : ''] as const),
    );
    setMoldeActual({
      ...molde,
      campos: molde.campos.map((c) => {
        const t = porId.get(c.id);
        return t ? { ...c, ancla_respaldo: t } : c;
      }),
    });
    toast({
      title: `${sugeridas.length} campo${sugeridas.length === 1 ? '' : 's'} fortalecido${sugeridas.length === 1 ? '' : 's'}`,
      description:
        'Anclas de respaldo agregadas con la línea única y de alta confianza más cercana sobre cada ancla. Guarda el molde para persistir.',
    });
  }

  function nuevoCampo(estrategia: EstrategiaCampo) {
    if (!molde) return;
    const c: CampoUniversal = {
      id: nuevoIdCampo(),
      etiqueta: `Nuevo campo ${molde.campos.length + 1}`,
      pagina,
      tipo: 'presencia',
      estrategia,
      zona:
        estrategia === 'zona_fija'
          ? { x: 0.35, y: 0.4, w: 0.25, h: 0.04 }
          : estrategia === 'ancla_relacional'
            ? { x: 0, y: -0.045, w: 0.2, h: 0.045 } // finura: banda ARRIBA de la etiqueta (caso firma)
            : { x: 0.1, y: 0.02, w: 0.2, h: 0.04 },
      ancla:
        estrategia === 'zona_fija'
          ? undefined
          : { texto: '' },
      // FASE 2: el relacional nace CON faro (sin faro el validador rechaza el
      // molde — no hay búsqueda global) y con relación de banda adyacente.
      ...(estrategia === 'ancla_relacional'
        ? {
            zona_busqueda: { x: 0.08, y: 0.72, w: 0.55, h: 0.14 },
            relacion: { direccion: 'arriba', que: 'zona', orden: 'mas_cercano' } as RelacionAncla,
          }
        : {}),
      umbral: 0.03,
      obligatorio: false,
    };
    setMoldeActual({ ...molde, campos: [...molde.campos, c] });
    setCampoSeleccionado(c.id);
  }

  function eliminarCampo(id: string) {
    if (!molde) return;
    setMoldeActual({ ...molde, campos: molde.campos.filter((c) => c.id !== id) });
    if (campoSeleccionadoId === id) setCampoSeleccionado(null);
  }


  function duplicarCampo(id: string) {
    if (!molde) return;
    const c = molde.campos.find((x) => x.id === id);
    if (!c) return;
    const copia: CampoUniversal = { ...c, id: nuevoIdCampo(), etiqueta: `${c.etiqueta} (copia)` };
    setMoldeActual({ ...molde, campos: [...molde.campos, copia] });
    setCampoSeleccionado(copia.id);
  }

  // ---- Capa OCR editable (mapear estructura desde lo reconocido) ----
  function cerrarMenuOcr() {
    setOcrMenu(null);
  }

  /** Abre el menú de mapeo sobre el resaltado OCR idx (posición en % de la página). */
  function abrirMenuOcr(idx: number) {
    const capa = ocrCapaVigente;
    const l = capa?.lines[idx];
    if (!capa || !l) return;
    setOcrDestacada(idx);
    setOcrMenu({
      idx,
      leftPct: (l.bbox[0] / capa.dims.w) * 100,
      topPct: (l.bbox[1] / capa.dims.h) * 100,
    });
  }

  /** Activa el modo de selección de palabras para crear un campo de texto. */
  function iniciarAltaPorPalabras() {
    setVerOcr(true);
    setSenalarTexto(true);
    setMapearOcr(false);
    if (!ocrCapaVigente && ocrEstado !== 'cargando') reconocerTexto();
    toast({
      title: 'Marca las palabras del dato',
      description:
        'Haz clic en las palabras del texto reconocido (el rótulo o el valor); después pulsa «Crear campo».',
    });
  }

  /** Abre el diálogo de alta con la propuesta derivada de la selección. */
  function abrirDialogoCampoSeleccion() {
    if (!ocrCapaVigente) {
      toast({
        title: 'Reconocimiento pendiente',
        description: 'Pulsa «Reconocer texto» para que la app detecte las palabras del documento.',
        variant: 'destructive',
      });
      return;
    }
    if (!palabrasMarcadasLista.length) {
      toast({
        title: 'Marca palabras primero',
        description: 'Haz clic sobre las palabras que forman el dato (rótulo o valor) en el lienzo.',
      });
      return;
    }
    const p = propuestaCampoDesdeSeleccion({
      lineas: ocrCapaVigente.lines,
      palabras: palabrasMarcadasLista,
      dims: ocrCapaVigente.dims,
      pagina,
    });
    if (!p) {
      toast({
        title: 'No se pudo derivar el campo',
        description: 'Las palabras marcadas no pertenecen a la capa OCR vigente. Vuelve a marcarlas.',
        variant: 'destructive',
      });
      return;
    }
    setPropuesta(p);
  }

  /** Confirma el alta: la app vuelve a derivar ancla/zona con los ajustes del diálogo. */
  function confirmarCampoDesdeSeleccion(
    etiqueta: string,
    modo: ModoLecturaCampo,
    obligatorio: boolean,
    recorte: RecorteDelimitadores,
  ) {
    if (!molde || !ocrCapaVigente) return;
    const r = propuestaCampoDesdeSeleccion({
      lineas: ocrCapaVigente.lines,
      palabras: palabrasMarcadasLista,
      dims: ocrCapaVigente.dims,
      pagina,
      etiqueta,
      modo,
      obligatorio,
      recorte,
    });
    if (!r) {
      toast({
        title: 'No se pudo crear el campo',
        description: 'La selección dejó de coincidir con el OCR. Vuelve a marcarla.',
        variant: 'destructive',
      });
      return;
    }
    setMoldeActual({ ...molde, campos: [...molde.campos, r.campo] });
    setCampoSeleccionado(r.campo.id);
    setPalabrasMarcadas(null);
    setPestanaDerecha('propiedades');
    setPropuesta(null);
    toast({
      title: `Campo creado: ${r.campo.etiqueta}`,
      description: r.campo.limpiar_valor
        ? `El valor se recorta por delimitadores antes de validar (${r.modoLectura === 'resto_linea' ? 'resto de la línea del ancla' : 'línea completa del ancla'}).`
        : r.modoLectura === 'resto_linea'
          ? `Ancla «${r.anclaTexto}»: el valor se lee del resto de esa línea del documento.`
          : `El valor se lee de la línea completa donde caiga «${r.anclaTexto}».`,
    });
  }

  /** Atajo de la pestaña OCR: marca/desmarca todas las palabras de una línea. */
  function seleccionarPalabrasDeLinea(l: LineaOcr) {
    if (!ocrCapaVigente || !ocrCapaKey) return;
    const idx = ocrCapaVigente.lines.indexOf(l);
    if (idx < 0) return;
    setSenalarTexto(true);
    setPalabrasMarcadas((prev) => {
      const base = prev && prev.key === ocrCapaKey ? new Set(prev.set) : new Set<string>();
      const ids = l.palabras.map((_, j) => `${idx}:${j}`);
      const todas = ids.length > 0 && ids.every((id) => base.has(id));
      for (const id of ids) {
        if (todas) base.delete(id);
        else base.add(id);
      }
      return { key: ocrCapaKey, set: base };
    });
  }

  /** Usa la línea OCR como ancla del campo activo (lo convierte si era zona_fija). */
  function usarLineaComoAncla(l: LineaOcr) {
    if (!molde || !ocrCapaVigente) return;
    if (!campoSel) {
      toast({
        title: 'Sin campo activo',
        description: 'Selecciona primero el campo al que quieres asignar esta ancla.',
        variant: 'destructive',
      });
      return;
    }
    if (campoSel.pagina !== pagina) {
      toast({
        title: 'El campo activo es de otra página',
        description: `La ancla pertenece a la página ${pagina}; el campo ${campoSel.etiqueta} a la ${campoSel.pagina}.`,
        variant: 'destructive',
      });
      return;
    }
    const rect = rectDeLineaOcr(l, ocrCapaVigente.dims);
    if (campoSel.estrategia === 'zona_fija') {
      // Conversión preservando la posición visual: offset = zona actual − rect del ancla.
      actualizarCampo(campoSel.id, {
        estrategia: 'ancla_relativa',
        ancla: { texto: l.texto, rect },
        zona: {
          x: campoSel.zona.x - rect.x,
          y: campoSel.zona.y - rect.y,
          w: campoSel.zona.w,
          h: campoSel.zona.h,
        },
      });
    } else {
      actualizarCampo(campoSel.id, { ancla: { texto: l.texto, rect } });
    }
    setPestanaDerecha('propiedades');
    cerrarMenuOcr();
    toast({
      title: 'Ancla aplicada desde la capa OCR',
      description: `«${l.texto.slice(0, 40)}» es ahora el ancla de ${campoSel.etiqueta}.`,
    });
  }

  /** Ajusta (snap) la zona del campo activo al rect de la línea OCR. */
  function ajustarZonaActivaAOcr(l: LineaOcr) {
    if (!molde || !ocrCapaVigente) return;
    if (!campoSel) {
      toast({
        title: 'Sin campo activo',
        description: 'Selecciona el campo cuya zona quieres ajustar a esta línea.',
        variant: 'destructive',
      });
      return;
    }
    if (campoSel.pagina !== pagina) {
      toast({
        title: 'El campo activo es de otra página',
        description: `Cambia a la página ${campoSel.pagina} para ajustar su zona.`,
        variant: 'destructive',
      });
      return;
    }
    const rect = rectDeLineaOcr(l, ocrCapaVigente.dims);
    if (campoSel.estrategia === 'zona_fija') {
      actualizarCampo(campoSel.id, { zona: rect });
    } else {
      const ax = campoSel.ancla?.rect?.x ?? 0;
      const ay = campoSel.ancla?.rect?.y ?? 0;
      actualizarCampo(campoSel.id, {
        zona: {
          x: campoSel.x_absoluto ? rect.x : rect.x - ax,
          y: rect.y - ay,
          w: rect.w,
          h: rect.h,
        },
      });
    }
    cerrarMenuOcr();
    toast({
      title: 'Zona ajustada a la línea OCR',
      description: `La zona de ${campoSel.etiqueta} coincide ahora con el rect reconocido.`,
    });
  }

  /** Aplica una sugerencia difusa como ancla del campo activo (texto + rect). */
  function aplicarSugerenciaAncla(s: { l: LineaOcr }) {
    if (!campoSel || !ocrCapaVigente) return;
    const rect = rectDeLineaOcr(s.l, ocrCapaVigente.dims);
    actualizarCampo(campoSel.id, { ancla: { texto: s.l.texto, rect } });
    toast({
      title: 'Ancla corregida desde la capa OCR',
      description: `«${s.l.texto.slice(0, 40)}» con el rect de la línea reconocida.`,
    });
  }

  // ---- Eliminar líneas de la capa OCR (ruido: mal ubicadas o sin texto) ----
  /** Quita una línea de la capa OCR vigente; recuperable desde el tab OCR. */
  function eliminarLineaOcr(idx: number) {
    if (!ocrCapaKey) return;
    setOcrExcluidas((prev) => {
      const base = prev && prev.key === ocrCapaKey ? prev.set : new Set<number>();
      const next = new Set(base);
      next.add(idx);
      return { key: ocrCapaKey, set: next };
    });
    if (ocrMenu?.idx === idx) setOcrMenu(null);
    if (ocrDestacada === idx) setOcrDestacada(null);
    toast({
      title: 'Línea OCR eliminada de la capa',
      description: 'Ya no se resalta ni entra en las sugerencias de ancla. Restáurala con el botón «Restaurar» del tab OCR.',
    });
  }

  /** Restaura TODAS las líneas eliminadas de la capa vigente. */
  function restaurarLineasOcr() {
    setOcrExcluidas(null);
    toast({ title: 'Capa OCR restaurada', description: 'Las líneas eliminadas vuelven a resaltarse en el lienzo.' });
  }

  /** Elimina en bloque las líneas de la capa vigente sin texto reconocido. */
  function eliminarVaciasOcr() {
    if (!ocrCapaVigente || !ocrCapaKey) return;
    const next = new Set<number>(ocrExcluidasVigentes);
    ocrCapaVigente.lines.forEach((l, i) => {
      if (l.texto.trim() === '') next.add(i);
    });
    const n = next.size - ocrExcluidasVigentes.size;
    if (n === 0) {
      toast({ title: 'No quedan líneas vacías por eliminar' });
      return;
    }
    setOcrExcluidas({ key: ocrCapaKey, set: next });
    toast({
      title: `${n} línea${n === 1 ? '' : 's'} vacía${n === 1 ? '' : 's'} eliminada${n === 1 ? '' : 's'}`,
      description: 'Las líneas sin texto reconocido salieron de la capa. Recuperables con «Restaurar».',
    });
  }

  // ---- Detectar tabla: generador de campos por celda desde la capa OCR ----
  /** Activa/desactiva el modo arrastre de zona para detectar una tabla. */
  function alternarModoTabla() {
    setModoTabla((v) => !v);
    setArrastreTabla(null);
    setOcrMenu(null);
    setOcrDestacada(null);
  }

  /** Coordenada normalizada (0–1) del puntero respecto a la página en el lienzo. */
  function coordTabla(e: React.PointerEvent): { x: number; y: number } | null {
    const cont = contenedorRef.current;
    if (!cont) return null;
    const r = cont.getBoundingClientRect();
    return { x: CLAMP((e.clientX - r.left) / r.width), y: CLAMP((e.clientY - r.top) / r.height) };
  }

  function onPointerDownTabla(e: React.PointerEvent) {
    if (!modoTabla || !ocrCapaVigente) return;
    const p = coordTabla(e);
    if (!p) return;
    e.preventDefault();
    try {
      contenedorRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* el capture es best-effort; el arrastre funciona igual dentro del lienzo */
    }
    setArrastreTabla({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  }

  function onPointerMoveTabla(e: React.PointerEvent) {
    if (!arrastreTabla) return;
    const p = coordTabla(e);
    if (!p) return;
    setArrastreTabla((a) => (a ? { ...a, x1: p.x, y1: p.y } : a));
  }

  async function onPointerUpTabla() {
    if (!arrastreTabla || !ocrCapaVigente) return;
    const { x0, y0, x1, y1 } = arrastreTabla;
    setArrastreTabla(null);
    const zona = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    if (zona.w < 0.02 || zona.h < 0.02) return;
    // FASE A1 (blueprint DLA): vía IMAGEN primero (port SPARTAN — retícula
    // desde reglas impresas con las aperturas H/V del motor); las columnas
    // OMR vacías ahora se detectan. Sin señal de bordes, cae a la vía por
    // palabras OCR (columnasPorOcupacion/Voto), intacta. El canvas llega del
    // caché del MOTOR (mismas dims que la capa OCR).
    const canvasZona = imagenRef ? await canvasMotorDe(imagenRef).catch(() => undefined) : undefined;
    const t = detectarTablaCompleta(
      ocrCapaVigente.lines,
      zona,
      ocrCapaVigente.dims,
      canvasZona,
    );
    if (!t || t.filas.length < 1) {
      toast({
        title: 'No se detectó una tabla',
        description: 'Arrastra una zona que contenga al menos 2 renglones de texto reconocido (Capa OCR activa).',
        variant: 'destructive',
      });
      return;
    }
    const primera = t.filas[0].filter((c) => c.texto.trim() !== '').length;
    setTablaDetectada(t);
    setTablaOpts((o) => ({ ...o, encabezado: primera >= 2 }));
    setTablaDialog({
      textos: t.filas.map((f) => f.map((c) => c.texto)),
      filasOn: t.filas.map(() => true),
      colsOn: t.filas[0].map(() => true),
    });
  }

  /** Genera un campo por celda activa de la tabla detectada (anclados a su
      etiqueta de fila cuando es posible). Campos normales y editables. */
  function generarCamposTabla() {
    if (!tablaDetectada || !tablaDialog || !molde) return;
    const { textos, filasOn, colsOn } = tablaDialog;
    const { filas } = tablaDetectada;
    const headerTexts = tablaOpts.encabezado ? (textos[0] ?? []) : [];
    const nuevos: CampoUniversal[] = [];
    for (let f = 0; f < filas.length; f++) {
      if (!filasOn[f]) continue;
      if (tablaOpts.encabezado && f === 0) continue; // fila de encabezado: solo etiquetas
      const fila = filas[f];
      // Celdas activas del renglón (texto vacío no genera campo de tipo texto).
      const activas: number[] = [];
      for (let c = 0; c < fila.length; c++) {
        if (!colsOn[c]) continue;
        if (tablaOpts.tipoCelda === 'texto' && (textos[f][c] ?? '').trim() === '') continue;
        activas.push(c);
      }
      if (activas.length === 0) continue;
      // Ancla de la fila: primera celda activa con texto (preferencia columna 0).
      let cAncla = -1;
      for (const c of activas) {
        if ((textos[f][c] ?? '').trim() !== '') {
          cAncla = c;
          break;
        }
      }
      // El ancla solo tiene sentido si quedan MÁS celdas además de ella; si la
      // fila tiene una única celda activa (lista de renglones), se genera como
      // zona fija y el ancla no aplica.
      const usarAncla = tablaOpts.anclar && cAncla >= 0 && activas.length > 1;
      const anclaTexto = usarAncla && cAncla >= 0 ? textos[f][cAncla].trim() : '';
      const anclaRect = usarAncla && cAncla >= 0 ? fila[cAncla].rect : undefined;
      const etiquetaFila = anclaTexto || `fila ${f + 1}`;
      for (const c of activas) {
        if (usarAncla && c === cAncla) continue; // la celda del ancla es la etiqueta, no genera campo
        const cel = fila[c];
        const texto = (textos[f][c] ?? '').trim();
        const esTexto = tablaOpts.tipoCelda === 'texto';
        const anclada = usarAncla && Boolean(anclaTexto && anclaRect);
        const header = (headerTexts[c] ?? '').trim().slice(0, 18);
        const etiqueta = [header, etiquetaFila].filter(Boolean).join(' · ') || `${tablaOpts.prefijo} ${f + 1}-${c + 1}`;
        nuevos.push({
          id: nuevoIdCampo(),
          etiqueta: etiqueta.slice(0, ETIQUETA_OCR_MAX),
          pagina,
          tipo: tablaOpts.tipoCelda,
          estrategia: anclada ? 'ancla_relativa' : 'zona_fija',
          zona: anclada
            ? { x: cel.rect.x, y: cel.rect.y - anclaRect!.y, w: cel.rect.w, h: cel.rect.h }
            : cel.rect,
          ...(anclada ? { ancla: { texto: anclaTexto, rect: anclaRect! }, x_absoluto: true } : {}),
          umbral: 0.03,
          obligatorio: false,
          ...(esTexto && tablaOpts.digitos ? { patron: '\\d+' } : {}),
          nota: 'Celda generada por «Detectar tabla» — ajusta tipo, tamaño o ancla si hace falta.',
        });
      }
    }
    if (nuevos.length === 0) {
      toast({ title: 'Nada por generar', description: 'Todas las celdas activas están vacías o excluidas.', variant: 'destructive' });
      return;
    }
    setMoldeActual({ ...molde, campos: [...molde.campos, ...nuevos] });
    setTablaDialog(null);
    setTablaDetectada(null);
    setModoTabla(false);
    toast({
      title: `${nuevos.length} campos de tabla generados`,
      description: 'Son campos normales: se leen en Verificación igual que el resto, y puedes moverlos, redimensionarlos o eliminarlos.',
    });
  }

  function alternarOculto(id: string) {
    setOcultos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }




  async function guardar() {
    // G-10 se cumple en UNA sola capa: `guardarMoldeActual` (studio-store)
    // valida con `erroresMolde` y avisa con el mismo toast — validar aquí
    // también duplicaba el cálculo y el aviso (N2: una sola ruta de guardado).
    const estructura = molde ? problemasEstructurales(molde).filter((b) => b.bloqueante) : [];
    setGuardando(true);
    try {
      const ok = await guardarMoldeActual();
      // El borrador SE GUARDA (el dueño está a mitad de mapeo), pero un molde
      // con firmas que comparten ancla o texto obligatorio sin rótulo no puede
      // salir de aquí en silencio: «Probar Plantilla» lo bloqueará igual.
      if (ok && estructura.length) {
        toast({
          title: `Guardado, pero hay ${estructura.length} problema(s) bloqueante(s)`,
          description: estructura
            .slice(0, 3)
            .map((b) => `${b.etiqueta}: ${b.mensaje}`)
            .join('\n'),
          variant: 'destructive',
        });
      }
    } finally {
      setGuardando(false);
    }
  }

  function alternarResumen() {
    setResumenAbiertoPara((prev) => (prev === moldeId ? null : moldeId));
  }

  /** «Leer documento»: arma el resumen con el OCR del editor + las anclas
   *  actuales del molde. Única vía de recálculo (nunca automático al mover
   *  anclas): el dueño pidió control explícito. */
  async function leerResumen() {
    if (!molde || !moldeId || !imagenRef || resumenLeyendo || probando) return;
    setResumenLeyendo(true);
    setResumenError(null);
    setResumenEstado(null);
    try {
      const data = await resumirImagenEditor(molde, imagenRef, { onEstado: setResumenEstado });
      setResumenEditor({
        moldeId,
        huella: JSON.stringify(molde.campos),
        imagen: imagenRef,
        fecha: new Date().toISOString(),
        data,
      });
    } catch (e) {
      setResumenError((e as Error)?.message ?? String(e));
    } finally {
      setResumenLeyendo(false);
      setResumenEstado(null);
    }
  }

  // La vista es una foto de LO QUE SE LEYÓ: si los campos del molde o la
  // imagen de referencia cambian, queda vieja hasta «Leer documento» (o
  // «Volver a leer») — el aviso lo pinta el propio panel.
  const resumenDesactualizado = Boolean(
    resumenEditor &&
      (resumenEditor.moldeId !== moldeId ||
        resumenEditor.imagen !== imagenRef ||
        resumenEditor.huella !== JSON.stringify(molde?.campos ?? [])),
  );

  /** Gate de lectura (plan 2026-12-07 §4): estructura del molde + dry-run
   *  contra el OCR de la referencia. Usa el resumen vigente o lo calcula; si
   *  no hay OCR de referencia, solo quedan los problemas estructurales. */
  async function comprobarLecturaReferencia(): Promise<BloqueoLectura[]> {
    if (!molde) return [];
    const estructurales = problemasEstructurales(molde);
    if (!moldeId || !imagenRef) return estructurales;
    const vigente =
      resumenEditor?.moldeId === moldeId &&
      resumenEditor.imagen === imagenRef &&
      resumenEditor.huella === JSON.stringify(molde.campos);
    let data: ResumenCorrida | null = vigente ? resumenEditor!.data : null;
    if (!data) {
      setResumenLeyendo(true);
      setResumenEstado('Comprobando la lectura de la imagen de referencia…');
      try {
        data = await resumirImagenEditor(molde, imagenRef, { onEstado: setResumenEstado });
        setResumenEditor({
          moldeId,
          huella: JSON.stringify(molde.campos),
          imagen: imagenRef,
          fecha: new Date().toISOString(),
          data,
        });
        setResumenError(null);
      } catch (e) {
        // Sin OCR de referencia el molde no se puede juzgar por lectura; el
        // gate estructural sigue valiendo y la corrida real dirá el resto.
        setResumenError((e as Error)?.message ?? String(e));
      } finally {
        setResumenLeyendo(false);
        setResumenEstado(null);
      }
    }
    const corrida = data?.campos ? gateLectura(molde, data.campos) : [];
    return [...estructurales, ...corrida];
  }

  const campoSelOtraPagina = Boolean(campoSel && campoSel.pagina !== pagina);
  const textoAnclaDeclaracion = palabrasMarcadasLista.map((p) => p.texto).join(' ');

  /** §8: convierte las palabras marcadas (el rótulo impreso) en un campo
   *  `ancla_relacional` y lo declara en `meta.resumen.campos` del molde. */
  function declararDatoDelResumen(rotulo: string, modo: ModoLectura) {
    if (!molde || !ocrCapaVigente) return;
    const r = campoDeclaradoDesdePalabras({
      lineas: ocrCapaVigente.lines,
      palabras: palabrasMarcadasLista,
      dims: ocrCapaVigente.dims,
      pagina,
      rotulo,
      modo,
    });
    if (!r) {
      toast({
        title: 'No se pudo declarar el dato',
        description: 'Las palabras marcadas no pertenecen a la capa OCR vigente. Vuelve a marcarlas.',
        variant: 'destructive',
      });
      return;
    }
    const meta = { ...(molde.meta ?? {}) };
    meta.resumen = agregarDeclaracion(meta.resumen, r.campo.id, r.rotulo);
    setMoldeActual({ ...molde, campos: [...molde.campos, r.campo], meta });
    setCampoSeleccionado(r.campo.id);
    setPestanaDerecha('propiedades');
    setDialogoDeclarar(false);
    toast({
      title: `Dato declarado: ${r.rotulo}`,
      description: 'Aparecerá en el resumen del Editor y de Verificación. Pulsa «Leer documento» para verlo.',
    });
  }

  // "Probar Plantilla": si hay cambios sin guardar los guarda AHORA y dispara
  // una re-ejecución en Verificación contra esta versión del molde — sin pedir
  // volver a subir ninguna foto/PDF.
  async function probarPlantilla() {
    setProbando(true);
    try {
      // GATE DE LECTURA (plan 2026-12-07 §4): probar un molde que no lee ni la
      // propia referencia es engañoso. Se bloquea nombrando campo, valor leído
      // y banderas; el panel del resumen queda abierto para ver el detalle.
      const bloqueos = (await comprobarLecturaReferencia()).filter((b) => b.bloqueante);
      if (bloqueos.length) {
        if (moldeId) setResumenAbiertoPara(moldeId);
        toast({
          title: `Sin probar: ${bloqueos.length} campo(s) obligatorio(s) no cierran en la referencia`,
          description: bloqueos
            .slice(0, 4)
            .map(
              (b) =>
                `${b.etiqueta}: ${b.mensaje}${
                  b.valor ? ` — leído «${b.valor}»` : ''
                }${b.banderas?.length ? ` (${b.banderas.join(', ')})` : ''}`,
            )
            .join('\n'),
          variant: 'destructive',
        });
        return;
      }
      // N2 (conversación de mejora): si el guardado implícito FALLA
      // (ahora valida con erroresMolde), no se prueba nada — correr
      // contra la versión vieja del molde sería engañoso.
      if (sucio) {
        const guardado = await guardarMoldeActual();
        if (!guardado) return;
      }
      await cargarPruebas();
      // D1: una corrida multi-página es re-ejecutable con el set
      // completo de páginas (fuente_urls), no solo con fuenteUrl.
      const reejecutable = useStudio
        .getState()
        .pruebas.find((p) => Boolean(p.fuenteUrl) || Boolean(p.fuente_urls && p.fuente_urls.length >= 2));
      setPruebaId(reejecutable?.id ?? null);
      setPestana('verificacion');
      if (reejecutable) {
        solicitarReejecucion();
      } else {
        // N1 (conversación de mejora): antes este caso era un no-op
        // SILENTE — se navegaba a Verificación mostrando resultados
        // viejos y el usuario creía haber probado sus cambios. Ahora
        // se le dice exactamente qué falta para poder re-ejecutar.
        toast({
          title: 'No hay ninguna corrida con archivo fuente guardado',
          description:
            'Sube un documento en Verificación (botón +) al menos una vez: desde entonces "Probar Plantilla" re-ejecutará automáticamente esa corrida con los cambios del molde.',
          variant: 'destructive',
        });
      }
    } finally {
      setProbando(false);
    }
  }
  const dimsPx =
    campoSel && imagenRef && !campoSelOtraPagina
      ? cropDims
        ? `${cropDims.w} × ${cropDims.h} px · 300 DPI`
        : 'Sube un escaneo para ver el recorte'
      : 'Sube un escaneo para ver el recorte';

  return (
    <div className="flex flex-col bg-slate-950 text-slate-100">
      {/* ============ Sub-header del editor ============ */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPestana('moldes')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Volver a Biblioteca
          </button>
          <span className="h-4 w-px bg-slate-700" aria-hidden />
          <div className="flex items-center gap-2">
            <span className="max-w-[420px] truncate text-sm font-bold text-white">{molde.nombre}</span>
            <span
              title={sucio ? 'Cambios sin guardar' : 'Todo guardado'}
              className={`h-2 w-2 rounded-full ${sucio ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'}`}
              aria-hidden
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-1 font-mono text-xs text-slate-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${sucio ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'}`}
              aria-hidden
            />
            <span>{sucio ? 'Sin guardar' : 'Guardado'}</span>
          </div>
          <Button
            type="button"
            onClick={alternarResumen}
            disabled={!imagenRef}
            aria-expanded={resumenAbierto}
            title={
              imagenRef
                ? 'Resumen armado con la imagen de referencia del editor y las anclas del molde'
                : 'Sube el escaneo de referencia de esta página para poder leer el documento'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-2xs ${
              resumenAbierto
                ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-300'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700/80'
            }`}
            variant="outline"
          >
            <FileText className="h-4 w-4 text-indigo-400" aria-hidden />
            Resumen del documento
          </Button>
          <Button
            type="button"
            disabled={probando || resumenLeyendo}
            onClick={() => {
              void probarPlantilla();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 shadow-2xs hover:bg-slate-700/80"
            variant="outline"
          >
            {probando ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Play className="h-4 w-4 text-indigo-400" aria-hidden />
            )}
            Probar Plantilla
          </Button>
          <Button
            type="button"
            onClick={guardar}
            disabled={guardando}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
            Guardar Plantilla
          </Button>
        </div>
      </div>

      {resumenAbierto && (
        <ResumenCorridaPanel
          modo="editor"
          cargando={resumenLeyendo}
          estado={resumenEstado}
          error={resumenError}
          leyendo={resumenLeyendo}
          onLeer={() => {
            void leerResumen();
          }}
          resumen={
            resumenEditor?.moldeId === moldeId && resumenEditor.imagen === imagenRef
              ? resumenEditor.data
              : null
          }
          archivo={null}
          fecha={resumenEditor?.moldeId === moldeId ? resumenEditor.fecha : null}
          desactualizado={resumenDesactualizado}
          onReejecutar={() => {
            void leerResumen();
          }}
          onCerrar={() => setResumenAbiertoPara(null)}
          config={molde?.meta?.resumen ?? null}
          onGuardarConfig={(c) => {
            if (!molde) return;
            const meta = { ...(molde.meta ?? {}) };
            if (c.etiquetas || c.ocultos || c.campos !== undefined) meta.resumen = c;
            else delete meta.resumen;
            setMoldeActual({ ...molde, meta });
            toast({
              title: 'Resumen actualizado',
              description: 'Se guardará con «Guardar Plantilla». Los valores siguen saliendo del OCR.',
            });
          }}
        />
      )}

      {dialogoDeclarar && (
        <DeclararDatoResumen
          abierto
          textoAncla={textoAnclaDeclaracion}
          onCerrar={() => setDialogoDeclarar(false)}
          onConfirmar={declararDatoDelResumen}
        />
      )}

      {propuesta && (
        <CrearCampoDesdeSeleccion
          abierto
          propuesta={propuesta}
          lineas={ocrCapaVigente?.lines ?? []}
          onCorrerOcr={motorEnPrueba}
          onCerrar={() => setPropuesta(null)}
          onConfirmar={confirmarCampoDesdeSeleccion}
        />
      )}

      {/* ============ Leyenda de colores ============ */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 border-b border-slate-800 bg-slate-900/80 px-4 py-1.5 font-mono text-[11px] text-slate-300">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
          <span className="font-medium">Dato Variable</span>
          <span className="text-slate-500">(Presencia / Totales)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" aria-hidden />
          <span className="font-medium">Manuscrito</span>
          <span className="text-slate-500">(Texto OCR)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-violet-500" aria-hidden />
          <span className="font-medium">Firma</span>
          <span className="text-slate-500">(Firmas y sellos)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
          <span className="font-medium">Checkbox OMR</span>
        </span>
        <span className="hidden items-center gap-1.5 border-l border-slate-700 pl-4 text-amber-400 md:flex">
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 ring-2 ring-amber-400/40" aria-hidden />
          <span>Punto Ancla OCR</span>
        </span>
        <span className="hidden items-center gap-1.5 text-amber-400/80 md:flex">
          <span className="h-0 w-4 shrink-0 border-t border-dashed border-amber-500/70" aria-hidden />
          <span>Enlace ancla → zona</span>
        </span>
      </div>

      {/* ============ Tri-panel ============ */}
      <div className="grid grid-cols-1 items-start gap-3 px-3 py-3 sm:px-4 lg:grid-cols-12">
        {/* -------- Izquierda: campos del molde -------- */}
        <aside className="flex max-h-[780px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 lg:col-span-3">
          <div className="flex flex-col gap-2 border-b border-slate-800 bg-slate-900 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SquareDashedMousePointer className="h-4 w-4 text-indigo-400" aria-hidden />
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-slate-200">
                  Campos del molde
                </span>
              </div>
              <Badge variant="secondary" className="rounded-md bg-slate-800 font-mono text-[10px] text-slate-300">
                {camposPagina.length}
              </Badge>
            </div>
            <div className="relative">
              <SearchIcon />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Filtrar campo o ancla..."
                aria-label="Filtrar campos"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-1">
              {(
                [
                  { id: 'todos', nombre: 'Todos', dot: null },
                  ...TIPOS.map((t) => ({ id: t.id, nombre: t.nombre, dot: t.dot })),
                ] as { id: 'todos' | TipoCampo; nombre: string; dot: string | null }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroTipo(f.id)}
                  aria-pressed={filtroTipo === f.id}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 font-mono text-[10px] font-semibold transition ${
                    filtroTipo === f.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {f.dot ? <span className={`h-1.5 w-1.5 rounded-full ${f.dot}`} aria-hidden /> : null}
                  {f.nombre}
                </button>
              ))}
            </div>
          </div>

          <div className="scroll-fino flex-1 space-y-1 overflow-y-auto p-2">
            {grupos.length === 0 ? (
              <p className="px-2 py-8 text-center text-xs text-slate-500">
                Sin campos en esta página. Crea zonas con &quot;+ Añadir campo&quot;.
              </p>
            ) : (
              grupos.map((g) => (
                <div key={g.id} className="rounded-lg border border-slate-800 bg-slate-950/60">
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {g.grupo}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                      {g.items.length}
                      <ChevronRight className="h-3 w-3 rotate-90" aria-hidden />
                    </span>
                  </div>
                  <div className="space-y-0.5 px-1 pb-1">
                    {g.items.map((c) => {
                      const activo = c.id === campoSeleccionadoId;
                      const oculto = ocultos.has(c.id);
                      const sinAncla = c.estrategia === 'ancla_relativa' && !rectEditor(c);
                      return (
                        <div
                          key={c.id}
                          className={`group flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors ${
                            activo ? 'bg-indigo-600/20 ring-1 ring-indigo-500/60' : 'hover:bg-slate-800/70'
                          }`}
                        >
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            onClick={() => setCampoSeleccionado(c.id)}
                          >
                            <span className={`h-2 w-2 shrink-0 rounded-full ${g.dot}`} aria-hidden />
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-xs font-medium text-slate-100">{c.etiqueta}</span>
                              <span className="truncate font-mono text-[9px] text-slate-500">{c.id}</span>
                            </span>
                            {sinAncla ? (
                              <span className="shrink-0 rounded border border-amber-600/60 px-1 font-mono text-[8px] text-amber-400">
                                sin ancla
                              </span>
                            ) : null}
                            {c.obligatorio ? <span className="text-[10px] text-rose-400">*</span> : null}
                          </button>
                          <button
                            type="button"
                            aria-label={oculto ? 'Mostrar zona' : 'Ocultar zona'}
                            title={oculto ? 'Mostrar zona' : 'Ocultar zona'}
                            className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-slate-700 hover:text-slate-200 group-hover:opacity-100"
                            onClick={() => alternarOculto(c.id)}
                          >
                            {oculto ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Opciones del campo"
                                className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-slate-700 hover:text-slate-200 group-hover:opacity-100"
                              >
                                <MoreVertical className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                              <DropdownMenuItem onClick={() => setCampoSeleccionado(c.id)}>
                                <Pencil className="mr-2 h-3.5 w-3.5 text-indigo-400" /> Editar
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => duplicarCampo(c.id)}>
                                <Copy className="mr-2 h-3.5 w-3.5 text-slate-400" /> Duplicar
                              </DropdownMenuItem>
                              <DropdownMenuItem className="text-rose-400 focus:text-rose-300" onClick={() => eliminarCampo(c.id)}>
                                <Trash2 className="mr-2 h-3.5 w-3.5" /> Eliminar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-800 p-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 py-2.5 text-xs font-medium text-slate-300 transition hover:border-indigo-500 hover:bg-slate-800/60 hover:text-indigo-300"
                >
                  <Plus className="h-4 w-4" aria-hidden /> Añadir campo
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuItem onClick={iniciarAltaPorPalabras}>
                  <ScanText className="mr-2 h-3.5 w-3.5 text-emerald-400" /> Texto: desde palabras del OCR
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => nuevoCampo('zona_fija')}>
                  <SquareDashedMousePointer className="mr-2 h-3.5 w-3.5 text-slate-400" /> Firma/marca: zona fija
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => nuevoCampo('ancla_relativa')}>
                  <Crosshair className="mr-2 h-3.5 w-3.5 text-amber-400" /> Firma/marca: anclada
                </DropdownMenuItem>
                {/* FASE 2 (v3.2.0): ancla relacional — el molde es el faro. */}
                <DropdownMenuItem onClick={() => nuevoCampo('ancla_relacional')}>
                  <ScanSearch className="mr-2 h-3.5 w-3.5 text-cyan-400" /> Relacional (faro)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </aside>

        {/* -------- Centro: lienzo -------- */}
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 lg:col-span-6">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
            <div className="flex items-center gap-1">
              <span className="mr-1 flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white" title="Seleccionar / mover">
                <MousePointer2 className="h-4 w-4" aria-hidden />
              </span>
              <button
                type="button"
                title="Ajustar al 100%"
                aria-label="Ajustar zoom al 100%"
                onClick={() => cambiarZoom(100)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
              >
                <Maximize2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Alejar"
                onClick={() => cambiarZoom((z) => Math.max(30, z - 10))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 text-slate-300 transition hover:bg-slate-800"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden />
              </button>
              <span className="w-12 text-center font-mono text-xs text-slate-300">{zoom}%</span>
              <button
                type="button"
                aria-label="Acercar"
                onClick={() => cambiarZoom((z) => Math.min(220, z + 10))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 text-slate-300 transition hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {/* Reconoce la página con el MOTOR ACTIVO (PP-OCRv6 o Tesseract
                  fast psm3, ambos a lado EXACTAMENTE 1600) y señala las palabras
                  sobre la imagen. Segundo clic: salir. */}
              <button
                type="button"
                title={`Reconocer texto con ${motorOcr} y señalar palabras sobre la imagen`}
                aria-pressed={senalarTexto}
                disabled={!imagenRef}
                onClick={reconocerTexto}
                className={`inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition disabled:opacity-40 ${
                  senalarTexto ? 'bg-emerald-600 text-white' : 'text-emerald-300 hover:bg-slate-800'
                }`}
              >
                {ocrEstado === 'cargando' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <ScanText className="h-3.5 w-3.5" aria-hidden />
                )}
                Reconocer texto
              </button>
              <button
                type="button"
                title={
                  motores
                    .map((m) => `${m.etiqueta}: ${m.detalle}`)
                    .join('\n') + '\n\nCada motor guarda SU capa OCR y sus anotaciones: cambiar de uno no pisa la calibración del otro.'
                }
                aria-label="Cambiar motor OCR de la capa"
                disabled={!imagenRef || ocrEstado === 'cargando'}
                onClick={() => {
                  const i = motores.findIndex((m) => m.id === motorOcr);
                  setMotorOcr(motores[(i + 1) % motores.length].id);
                }}
                className="inline-flex h-6 items-center gap-1 rounded-md border border-slate-700 px-1.5 font-mono text-[10px] text-slate-300 transition hover:bg-slate-800 disabled:opacity-40"
              >
                <Cpu className="h-3.5 w-3.5" aria-hidden />
                {motores.find((m) => m.id === motorOcr)?.etiqueta ?? motorOcr}
              </button>
              {/* OCR CRUDO del motor de campo (Tesseract fast · PSM 3): otro motor
                  que la capa de arriba (LiteRT). Se ve la fila tal como la fusiona
                  el OCR, que es lo que hay que declarar en `fila`/`limpiar_valor`. */}
              <button
                type="button"
                title="ver tesseract fast psm3 crudo: OCR de la página completa con el motor del verificador, sin el molde de por medio"
                aria-label="ver tesseract fast psm3 crudo"
                disabled={!imagenRef || crudo.estado === 'cargando'}
                onClick={crudo.verCrudo}
                className={`inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition disabled:opacity-40 ${
                  crudo.crudo && crudo.abierto ? 'bg-teal-600 text-white' : 'text-teal-300 hover:bg-slate-800'
                }`}
              >
                {crudo.estado === 'cargando' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <ScanSearch className="h-3.5 w-3.5" aria-hidden />
                )}
                Tesseract fast psm3 crudo
              </button>
              <label className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                <Checkbox checked={verAnclas} onCheckedChange={(v) => setVerAnclas(Boolean(v))} aria-label="Ver anclas" className="border-slate-600" />
                Anclas
              </label>
              <label className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                <Checkbox checked={verEtiquetas} onCheckedChange={(v) => setVerEtiquetas(Boolean(v))} aria-label="Ver etiquetas" className="border-slate-600" />
                Etiquetas
              </label>
              <label className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                <Checkbox checked={verGrid} onCheckedChange={(v) => setVerGrid(Boolean(v))} aria-label="Ver grid" className="border-slate-600" />
                Grid
              </label>
              <label
                className={`flex items-center gap-1.5 font-mono text-[11px] transition ${verOcr ? 'text-teal-300' : 'text-slate-300'}`}
                title="Resalta sobre el escaneo el texto que el OCR reconoce (color según confianza), sin cajas ni etiquetas"
              >
                <Checkbox
                  checked={verOcr}
                  onCheckedChange={(v) => {
                    setVerOcr(Boolean(v));
                    // Ocultar la capa también sale del modo señalar (no hay
                    // cajas de palabra visibles sin capa).
                    if (!v) setSenalarTexto(false);
                  }}
                  aria-label="Ver capa OCR"
                  className="border-slate-600 data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-500"
                />
                Capa OCR
              </label>
              <label
                className={`flex items-center gap-1.5 font-mono text-[11px] transition ${
                  mapearOcr && ocrCapaVigente ? 'text-teal-200' : ocrCapaVigente ? 'text-slate-300' : 'text-slate-600'
                }`}
                title={
                  ocrCapaVigente
                    ? 'Modo mapeo: clic sobre un resaltado OCR para crear campos, fijar el ancla del campo activo o ajustar su zona'
                    : 'Activa la Capa OCR para habilitar el modo mapeo'
                }
              >
                <Checkbox
                  checked={mapearOcr}
                  disabled={!ocrCapaVigente}
                  onCheckedChange={(v) => {
                    setMapearOcr(Boolean(v));
                    if (v) setSenalarTexto(false);
                    if (!v) {
                      setOcrMenu(null);
                      setOcrDestacada(null);
                    }
                  }}
                  aria-label="Modo mapeo de la capa OCR"
                  className="border-slate-600 data-[state=checked]:bg-teal-500 data-[state=checked]:border-teal-400"
                />
                Mapear
              </label>
              {/* Detectar tabla: modo de arrastre sobre la capa OCR que genera
                  un campo por celda (revisable y editable antes de crear). */}
              {verOcr ? (
                <button
                  type="button"
                  title="Detectar tabla: arrastra un rectángulo sobre la tabla en el lienzo; se agrupan renglones y columnas y se generan campos por celda (revisables antes de crear)"
                  aria-pressed={modoTabla}
                  disabled={!ocrCapaVigente || ocrEstado === 'cargando'}
                  onClick={alternarModoTabla}
                  className={`inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition disabled:opacity-40 ${
                    modoTabla ? 'bg-teal-600 text-white' : 'text-teal-300 hover:bg-slate-800'
                  }`}
                >
                  <Table className="h-3.5 w-3.5" aria-hidden /> Tabla
                </button>
              ) : null}
              {verOcr ? (
                <button
                  type="button"
                  title="Recalcular capa OCR para esta página"
                  aria-label="Recalcular capa OCR"
                  disabled={ocrEstado === 'cargando' || !imagenRef}
                  onClick={ejecutarOcrCapa}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-teal-400 transition hover:bg-slate-800 disabled:opacity-40"
                >
                  {ocrEstado === 'cargando' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <RotateCw className="h-3.5 w-3.5" aria-hidden />
                  )}
                </button>
              ) : null}
              <Select
                value={String(pagina)}
                onValueChange={(v) => {
                  setPagina(Number(v));
                  setOcrMenu(null);
                  setOcrDestacada(null);
                }}
              >
                <SelectTrigger className="h-8 w-28 border-slate-700 bg-slate-950 text-xs text-slate-200" aria-label="Página del molde">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {paginas.map((p) => (
                    <SelectItem key={p} value={String(p)}>
                      Página {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* Agregar página: navega a la primera página sin uso para
                  subirle su escaneo de referencia (y luego mapearla). */}
              <button
                type="button"
                title={`Agregar página ${paginas[paginas.length - 1] + 1}`}
                aria-label={`Agregar página ${paginas[paginas.length - 1] + 1}`}
                disabled={subiendo}
                onClick={() => {
                  setPagina(paginas[paginas.length - 1] + 1);
                  setOcrMenu(null);
                  setOcrDestacada(null);
                }}
                className="flex h-8 w-7 items-center justify-center rounded-md border border-slate-700 bg-slate-950 text-slate-400 transition hover:border-slate-500 hover:text-slate-200 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </div>

          {/* Viewport */}
          <div
            className="dot-grid scroll-fino relative flex justify-center overflow-auto bg-slate-950 p-6"
            style={{ minHeight: 560, maxHeight: 720 }}
            onPointerMove={onPointerMoveZona}
            onPointerUp={onPointerUpZona}
            onMouseMove={onPointerMoveCoords}
            onMouseLeave={() => setCoordenadas(null)}
            onClick={() => {
              seleccionarCampo(null);
              setOcrMenu(null);
              setOcrDestacada(null);
            }}
          >
            <div
              ref={contenedorRef}
              className={`relative select-none self-start shadow-[0_8px_30px_rgba(0,0,0,0.5)] ${
                modoTabla ? 'cursor-crosshair' : ''
              }`}
              style={{ width: `${zoom}%`, maxWidth: 680 }}
              onPointerDown={onPointerDownTabla}
              onPointerMove={onPointerMoveTabla}
              onPointerUp={onPointerUpTabla}
            >
              {imagenRef && imagenRefVisual && !refRota ? (
                <img
                  src={imagenRefVisual}
                  alt={`Escaneo de referencia página ${pagina}`}
                  className="block w-full bg-white"
                  draggable={false}
                  onError={() => setRefRota(true)}
                />
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-700 bg-slate-900 py-20 text-center">
                  <FileUp className="h-10 w-10 text-slate-500" aria-hidden />
                  <p className="text-sm text-slate-400">Sube el escaneo de referencia de la página {pagina}</p>
                  <Button
                    size="sm"
                    onClick={() => inputImagenRef.current?.click()}
                    disabled={subiendo}
                    className="bg-indigo-600 hover:bg-indigo-700"
                  >
                    {subiendo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
                    Subir escaneo
                  </Button>
                </div>
              )}

              {/* Grid de calibración */}
              {verGrid && imagenRef ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(99,102,241,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.18) 1px, transparent 1px)',
                    backgroundSize: '10% 10%',
                  }}
                />
              ) : null}

              {/* Rect de arrastre del modo Detectar tabla */}
              {arrastreTabla ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute z-[30] border-2 border-dashed border-teal-400 bg-teal-400/10"
                  style={{
                    left: `${Math.min(arrastreTabla.x0, arrastreTabla.x1) * 100}%`,
                    top: `${Math.min(arrastreTabla.y0, arrastreTabla.y1) * 100}%`,
                    width: `${Math.abs(arrastreTabla.x1 - arrastreTabla.x0) * 100}%`,
                    height: `${Math.abs(arrastreTabla.y1 - arrastreTabla.y0) * 100}%`,
                  }}
                />
              ) : null}

              {/* Capa OCR — resaltado suave de lo que el OCR reconoció en ESTA
                  página. SIN cajas ni etiquetas flotantes: solo un velo de color
                  redondeado sobre el texto reconocido (tipo marcador). Colores
                  por confianza: ≥85% teal · 60–85% ámbar · <60% rosa. En modo
                  Mapear, el hover muestra el texto reconocido vía tooltip y el
                  clic abre el menú para que el usuario ELIJA qué hacer con esa
                  línea. Solo se pinta cuando el resultado cacheado corresponde
                  a la página/referencia actual. */}
              {verOcr && imagenRef && ocrEstado === 'listo' && ocrCapa && ocrCapa.key === ocrCapaKey
                ? ocrCapa.lines.map((l, i) => {
                    // Línea eliminada por el usuario (ruido): no se resalta.
                    if (ocrExcluidasVigentes.has(i)) return null;
                    const [lx0, ly0, lx1, ly1] = l.bbox;
                    const confMedia =
                      l.palabras.length > 0
                        ? l.palabras.reduce((acc, w) => acc + (w.conf >= 0 ? w.conf : 0), 0) / l.palabras.length
                        : null;
                    const colorL = confMedia === null ? '#2dd4bf' : confMedia >= 0.85 ? '#2dd4bf' : confMedia >= 0.6 ? '#fbbf24' : '#fb7185';
                    const destacada = ocrDestacada === i;
                    return (
                      <div
                        key={`ocr-l-${i}`}
                        aria-hidden={!mapearOcr}
                        className={`absolute z-[2] rounded-[3px] transition ${
                          mapearOcr
                            ? 'cursor-pointer hover:z-[8] hover:brightness-110 hover:ring-2 hover:ring-white/70'
                            : 'pointer-events-none'
                        } ${destacada ? 'z-[8] ring-2 ring-white shadow-[0_0_14px_rgba(255,255,255,0.45)]' : ''}`}
                        style={{
                          left: `${(lx0 / ocrCapa.dims.w) * 100}%`,
                          top: `${(ly0 / ocrCapa.dims.h) * 100}%`,
                          width: `${((lx1 - lx0) / ocrCapa.dims.w) * 100}%`,
                          height: `${((ly1 - ly0) / ocrCapa.dims.h) * 100}%`,
                          backgroundColor: `${colorL}${destacada ? '59' : '24'}`,
                        }}
                        title={
                          mapearOcr
                            ? `${l.texto.trim() || '(sin texto)'}${confMedia !== null ? ` · ${Math.round(confMedia * 100)}%` : ''}`
                            : undefined
                        }
                        onClick={(e) => {
                          if (!mapearOcr) return;
                          e.stopPropagation();
                          abrirMenuOcr(i);
                        }}
                        role={mapearOcr ? 'button' : undefined}
                        aria-label={mapearOcr ? `Línea OCR ${i + 1}: ${l.texto.slice(0, 60)} — acciones de mapeo` : undefined}
                      />
                    );
                  })
                : null}

              {/* Modo señalar texto — una caja por PALABRA reconocida (bbox del
                  motor), clic para marcar/desmarcar. Verde = señalada. Va por
                  encima de zonas y anclas para que el clic siempre la alcance. */}
              {verOcr && senalarTexto && imagenRef && ocrEstado === 'listo' && ocrCapa && ocrCapa.key === ocrCapaKey
                ? ocrCapa.lines.flatMap((l, i) => {
                    if (ocrExcluidasVigentes.has(i)) return [];
                    return l.palabras.map((w, j) => {
                      const texto = w.texto.trim();
                      if (!texto) return null;
                      const id = `${i}:${j}`;
                      const marcada = palabrasMarcadasVigentes.has(id);
                      const [wx0, wy0, wx1, wy1] = w.bbox;
                      return (
                        <button
                          key={`ocr-w-${id}`}
                          type="button"
                          title={`${texto}${w.conf >= 0 ? ` · ${Math.round(w.conf * 100)}%` : ''}`}
                          aria-pressed={marcada}
                          aria-label={`Palabra ${texto}${marcada ? ' (señalada)' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            alternarPalabra(id);
                          }}
                          className={`absolute z-[12] rounded-[2px] border transition ${
                            marcada
                              ? 'border-emerald-300 bg-emerald-400/40'
                              : 'border-transparent hover:border-teal-300/80 hover:bg-teal-400/20'
                          }`}
                          style={{
                            left: `${(wx0 / ocrCapa.dims.w) * 100}%`,
                            top: `${(wy0 / ocrCapa.dims.h) * 100}%`,
                            width: `${Math.max(2, ((wx1 - wx0) / ocrCapa.dims.w) * 100)}%`,
                            height: `${Math.max(1.5, ((wy1 - wy0) / ocrCapa.dims.h) * 100)}%`,
                          }}
                        />
                      );
                    });
                  })
                : null}

              {/* Menú contextual de mapeo sobre un resaltado OCR — acciones para
                  convertir lo reconocido en estructura del molde. */}
              {ocrMenu && mapearOcr && ocrCapaVigente && ocrCapaVigente.lines[ocrMenu.idx]
                ? (() => {
                    const l = ocrCapaVigente.lines[ocrMenu.idx];
                    const abajo = ocrMenu.topPct > 50;
                    return (
                      <div
                        className="absolute z-[40] w-56 rounded-lg border border-teal-500/60 bg-slate-950/95 p-1.5 shadow-2xl backdrop-blur"
                        style={{
                          left: `${Math.min(ocrMenu.leftPct, 60)}%`,
                          top: `${ocrMenu.topPct}%`,
                          transform: abajo ? 'translateY(calc(-100% - 10px))' : 'translateY(10px)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                        role="menu"
                        aria-label="Acciones de mapeo para la línea OCR"
                      >
                        <p className="truncate rounded bg-slate-900 px-1.5 py-1 font-mono text-[9px] text-teal-300">
                          «{l.texto.slice(0, 44)}»
                        </p>
                        <div className="mt-1 space-y-0.5">
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 transition hover:bg-slate-800"
                            onClick={() => seleccionarPalabrasDeLinea(l)}
                          >
                            <ScanText className="h-3.5 w-3.5 text-emerald-400" aria-hidden /> Seleccionar palabras de la línea
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 transition hover:bg-slate-800"
                            onClick={() => usarLineaComoAncla(l)}
                          >
                            <Crosshair className="h-3.5 w-3.5 text-amber-400" aria-hidden /> Ancla del campo activo
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 transition hover:bg-slate-800"
                            onClick={() => ajustarZonaActivaAOcr(l)}
                          >
                            <Magnet className="h-3.5 w-3.5 text-violet-400" aria-hidden /> Ajustar zona del activo
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-slate-200 transition hover:bg-slate-800"
                            onClick={() => {
                              navigator.clipboard.writeText(l.texto).then(() => toast({ title: 'Texto OCR copiado' }));
                              cerrarMenuOcr();
                            }}
                          >
                            <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden /> Copiar texto
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-rose-300 transition hover:bg-rose-950/60"
                            onClick={() => eliminarLineaOcr(ocrMenu.idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Eliminar línea OCR
                          </button>
                        </div>
                        <p className="px-1.5 pt-1 font-mono text-[8px] text-slate-500">Esc o clic fuera para cerrar</p>
                      </div>
                    );
                  })()
                : null}

              {verOcr && ocrEstado === 'cargando' && imagenRef ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-[2] flex items-start justify-center"
                >
                  <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-slate-950/90 px-3 py-1 font-mono text-[10px] text-teal-300 ring-1 ring-teal-500/40">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Reconociendo texto… {ocrProgreso}%
                  </span>
                </div>
              ) : null}

              {verOcr && ocrEstado === 'error' && ocrError ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-[2] flex items-start justify-center"
                >
                  <span className="mt-3 inline-flex max-w-[90%] items-center gap-2 rounded-full bg-slate-950/90 px-3 py-1 font-mono text-[10px] text-rose-300 ring-1 ring-rose-500/40">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    OCR falló: {ocrError.slice(0, 80)}
                  </span>
                </div>
              ) : null}

              {/* Puntos ancla OCR — el del campo activo se agranda para revelar
                  cuál es su ancla y de dónde nace el enlace. */}
              {verAnclas &&
                imagenRef &&
                camposPagina.map((c) =>
                  c.ancla?.rect ? (
                    <span
                      key={`ancla-${c.id}`}
                      className={`pointer-events-none absolute z-[5] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-amber-500 ring-2 ring-amber-400/50 ${
                        c.id === campoSeleccionadoId ? 'h-3.5 w-3.5 ring-4 ring-amber-300/70' : 'h-2.5 w-2.5'
                      }`}
                      style={{ left: `${c.ancla.rect.x * 100}%`, top: `${c.ancla.rect.y * 100}%` }}
                      title={`Ancla: ${c.ancla.texto || c.id}`}
                    />
                  ) : null,
                )}

              {/* Enlace diminuto ancla → zona: línea punteada que revela cómo se
                  enlazan el punto ancla (origen) y la esquina de su zona (offset).
                  Activa = ámbar brillante + icono de eslabón en el punto medio. */}
              {verAnclas && imagenRef ? (
                <svg
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {camposPagina.map((c) => {
                    const ar = c.ancla?.rect;
                    if (!ar || ocultos.has(c.id)) return null;
                    const rect = rectsPorId.get(c.id);
                    if (!rect) return null;
                    const activo = c.id === campoSeleccionadoId;
                    return (
                      <line
                        key={`enlace-${c.id}`}
                        x1={ar.x * 100}
                        y1={ar.y * 100}
                        x2={rect.x * 100}
                        y2={rect.y * 100}
                        stroke={activo ? '#fbbf24' : 'rgba(245,158,11,0.9)'}
                        strokeWidth={activo ? 2.2 : 1.5}
                        strokeDasharray="4 3"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </svg>
              ) : null}

              {/* Icono de eslabón en el punto medio del enlace ACTIVO */}
              {verAnclas && imagenRef && campoSel && campoSel.ancla?.rect ? (
                (() => {
                  const ar = campoSel.ancla?.rect;
                  const rect = rectEditor(campoSel);
                  if (!ar || !rect || ocultos.has(campoSel.id)) return null;
                  return (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute z-[6] flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow"
                      style={{
                        left: `${(ar.x + (rect.x - ar.x) / 2) * 100}%`,
                        top: `${(ar.y + (rect.y - ar.y) / 2) * 100}%`,
                      }}
                    >
                      <Link2 className="h-2.5 w-2.5" />
                    </span>
                  );
                })()
              ) : null}

              {/* FASE 2 (v3.2.0 — faro): zona de búsqueda del campo relacional ACTIVO.
                  Cian punteado = «aquí SOLO busca el motor» (el mapa del humano). */}
              {verAnclas && campoSel && campoSel.estrategia === 'ancla_relacional' && campoSel.zona_busqueda ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute z-[5] border-2 border-dashed border-cyan-400/90"
                  style={{
                    left: `${CLAMP(campoSel.zona_busqueda.x) * 100}%`,
                    top: `${CLAMP(campoSel.zona_busqueda.y) * 100}%`,
                    width: `${campoSel.zona_busqueda.w * 100}%`,
                    height: `${campoSel.zona_busqueda.h * 100}%`,
                  }}
                >
                  <span className="absolute -top-5 left-0 max-w-full truncate rounded bg-cyan-600 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                    FARO · zona_busqueda
                  </span>
                </div>
              ) : null}

              {/* FASE 2: rect RESUELTO por la previsualización del faro (resolverRectRelacional
                  contra la capa OCR de referencia) — dashed sólido cian con fuente/banderas. */}
              {pruebaRelacional && campoSel && campoSel.estrategia === 'ancla_relacional' ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute z-[7] border-2 border-cyan-300 bg-cyan-400/10"
                  style={{
                    left: `${CLAMP(pruebaRelacional.rect.x) * 100}%`,
                    top: `${CLAMP(pruebaRelacional.rect.y) * 100}%`,
                    width: `${pruebaRelacional.rect.w * 100}%`,
                    height: `${pruebaRelacional.rect.h * 100}%`,
                  }}
                >
                  <span className="absolute -bottom-5 left-0 max-w-full truncate rounded bg-cyan-500 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                    RESUELTO · {pruebaRelacional.fuente}
                    {pruebaRelacional.banderas.length ? ` · ${pruebaRelacional.banderas.join(',')}` : ''}
                  </span>
                </div>
              ) : null}

              {/* Zonas del molde — memoizadas (P2): solo re-renderiza la zona
                  cuyo rect o estado activo cambió */}
              {imagenRef &&
                camposPagina.map((c) => {
                  if (ocultos.has(c.id)) return null;
                  const rect = rectsPorId.get(c.id);
                  // G-10: ancla_relativa sin rect resoluble (ancla vacía o sin
                  // capturar) se pinta como NO EVALUABLE con hatch rojo — nunca
                  // como una zona válida donde el motor nunca medirá.
                  if (!rect) {
                    if (c.estrategia !== 'ancla_relativa') return null;
                    return (
                      <div
                        key={c.id}
                        className="pointer-events-none absolute border-2 border-dashed border-rose-500/80"
                        style={{
                          left: `${CLAMP(c.zona.x, -0.2, 0.98) * 100}%`,
                          top: `${CLAMP(c.zona.y, -0.2, 0.98) * 100}%`,
                          width: `${c.zona.w * 100}%`,
                          height: `${c.zona.h * 100}%`,
                          backgroundImage:
                            'repeating-linear-gradient(45deg, rgba(244,63,94,0.25) 0 6px, transparent 6px 12px)',
                        }}
                      >
                        {verEtiquetas ? (
                          <span className="absolute -top-5 left-0 max-w-full truncate rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                            NO EVALUABLE · falta ancla
                          </span>
                        ) : null}
                      </div>
                    );
                  }
                  return (
                    <ZonaCampo
                      key={c.id}
                      campoId={c.id}
                      etiqueta={c.etiqueta}
                      color={hexTipo(c.tipo)}
                      activo={c.id === campoSeleccionadoId}
                      verEtiquetas={verEtiquetas}
                      inerte={modoTabla}
                      rx={rect.x}
                      ry={rect.y}
                      rw={rect.w}
                      rh={rect.h}
                      onArrastreZona={onArrastreZona}
                      onSeleccion={seleccionarCampo}
                    />
                  );
                })}
            </div>
          </div>

          {/* Selección de texto: lo señalado vive pegado al lienzo (contador,
              confianza media, chips para quitar, copiar, limpiar). */}
          {verOcr && senalarTexto && ocrCapaVigente ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-emerald-700/40 bg-emerald-950/25 px-3 py-1.5 font-mono text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <ScanText className="h-3.5 w-3.5" aria-hidden />
                {palabrasMarcadasLista.length} palabra{palabrasMarcadasLista.length === 1 ? '' : 's'} señalada
                {palabrasMarcadasLista.length === 1 ? '' : 's'}
              </span>
              {palabrasMarcadasLista.length > 0 ? (
                <>
                  {confMarcadas !== null ? (
                    <span className="text-slate-400">conf media {(confMarcadas * 100).toFixed(0)}%</span>
                  ) : null}
                  <div className="flex max-w-[55%] items-center gap-1 overflow-x-auto scroll-fino">
                    {palabrasMarcadasLista.map((p) => (
                      <button
                        key={`chip-${p.id}`}
                        type="button"
                        title={`Quitar «${p.texto}» de la selección`}
                        onClick={() => alternarPalabra(p.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-900/70 px-2 py-0.5 text-[10px] text-emerald-200 ring-1 ring-emerald-600/50 transition hover:bg-emerald-800"
                      >
                        {p.texto} <span aria-hidden className="text-emerald-400">×</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        .writeText(textoMarcado())
                        .then(() => toast({ title: 'Texto señalado copiado' }));
                    }}
                    className="inline-flex items-center gap-1 text-emerald-300 transition hover:text-emerald-200"
                  >
                    <Copy className="h-3 w-3" aria-hidden /> Copiar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPalabrasMarcadas(null)}
                    className="inline-flex items-center gap-1 text-slate-400 transition hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden /> Limpiar
                  </button>
                  <button
                    type="button"
                    onClick={abrirDialogoCampoSeleccion}
                    title="Crea un campo de texto con estas palabras: la app deriva el ancla y la lectura"
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/60 bg-emerald-500/15 px-2 py-0.5 font-bold uppercase tracking-wide text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3 w-3" aria-hidden /> Crear campo
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialogoDeclarar(true)}
                    title="Declarar estas palabras como dato del resumen (marca el rótulo, no el valor)"
                    className="inline-flex items-center gap-1 rounded border border-indigo-500/50 bg-indigo-500/10 px-2 py-0.5 font-bold uppercase tracking-wide text-indigo-200 transition hover:bg-indigo-500/20"
                  >
                    <ListPlus className="h-3 w-3" aria-hidden /> Declarar dato del resumen
                  </button>
                </>
              ) : (
                <span className="text-slate-500">Clic sobre una palabra del lienzo para señalarla.</span>
              )}
              <button
                type="button"
                onClick={() => setSenalarTexto(false)}
                className="ml-auto text-slate-400 transition hover:text-slate-200"
              >
                Cerrar
              </button>
            </div>
          ) : null}

          {/* Barra de estado */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-[11px] text-slate-400">
            <div className="flex items-center gap-4">
              <span>
                X: {(coordenadas?.x ?? 0).toFixed(3)} Y: {(coordenadas?.y ?? 0).toFixed(3)}
              </span>
              <span>Zoom: {zoom}%</span>
              {verOcr ? (
                ocrEstado === 'cargando' ? (
                  <span className="inline-flex items-center gap-1.5 text-teal-300">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> OCR: {ocrProgreso}%
                  </span>
                ) : ocrEstado === 'listo' && ocrCapa && ocrCapa.key === ocrCapaKey ? (
                  <span className="inline-flex items-center gap-1.5 text-teal-300" title="Resultado de la capa OCR para esta página">
                    <ScanLine className="h-3 w-3" aria-hidden />
                    OCR: {ocrCapa.lines.length} líneas
                    {ocrExcluidasVigentes.size > 0 ? ` · ${ocrExcluidasVigentes.size} eliminadas` : ''}
                    {ocrCapa.conf !== null ? ` · conf ${(ocrCapa.conf * 100).toFixed(0)}%` : ''}
                    {` · ${ocrCapa.ms} ms`}
                  </span>
                ) : ocrEstado === 'error' ? (
                  <span className="inline-flex items-center gap-1.5 text-rose-400">
                    <AlertTriangle className="h-3 w-3" aria-hidden /> OCR: error
                  </span>
                ) : null
              ) : null}
              {mapearOcr && ocrCapaVigente ? (
                <span
                  className="inline-flex items-center gap-1 rounded bg-teal-950 px-1.5 py-0.5 font-mono text-[10px] text-teal-300 ring-1 ring-teal-600/50"
                  title="Modo mapeo: clic sobre los resaltados OCR del lienzo para mapear la estructura"
                >
                  MAPEO
                </span>
              ) : null}
              {senalarTexto && ocrCapaVigente ? (
                <span
                  className="inline-flex items-center gap-1 rounded bg-emerald-950 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 ring-1 ring-emerald-600/50"
                  title="Modo señalar: clic sobre una palabra del lienzo para marcarla"
                >
                  SEÑALAR · {palabrasMarcadasLista.length}
                </span>
              ) : null}
              {campoSel ? (
                <span>
                  Campo: <span className="text-indigo-400">{campoSel.id}</span>
                </span>
              ) : (
                <span className="text-slate-600">Sin campo activo</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {imagenRef ? (
                <button
                  type="button"
                  onClick={() => inputImagenRef.current?.click()}
                  disabled={subiendo}
                  className="inline-flex items-center gap-1 text-slate-400 transition hover:text-slate-200"
                >
                  {subiendo ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileUp className="h-3 w-3" />}
                  Reemplazar escaneo
                </button>
              ) : null}
              {sucio ? (
                <span className="inline-flex items-center gap-1.5 text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> Cambios sin guardar
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Sincronizado
                </span>
              )}
            </div>
          </div>
          <input ref={inputImagenRef} type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif,application/pdf" className="hidden" onChange={subirImagen} aria-hidden />
        </section>

        {/* -------- Derecha: propiedades / JSON -------- */}
        <aside className="flex max-h-[780px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 lg:col-span-3">
          <Tabs
            value={pestanaDerecha}
            onValueChange={(v) => setPestanaDerecha(v as 'propiedades' | 'diag' | 'ocr' | 'layout' | 'json')}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <div className="border-b border-slate-800 p-2">
              <TabsList className="grid w-full grid-cols-5 bg-slate-950">
                <TabsTrigger value="propiedades" className="font-mono text-[11px] data-[state=active]:bg-indigo-600 data-[state=active]:text-white">
                  Propiedades
                </TabsTrigger>
                <TabsTrigger value="diag" className="font-mono text-[11px] data-[state=active]:bg-emerald-700 data-[state=active]:text-white">
                  Diagnóstico
                </TabsTrigger>
                <TabsTrigger value="ocr" className="font-mono text-[11px] data-[state=active]:bg-teal-700 data-[state=active]:text-white">
                  OCR
                </TabsTrigger>
                <TabsTrigger value="layout" className="font-mono text-[11px] data-[state=active]:bg-indigo-600 data-[state=active]:text-white">
                  Layout
                </TabsTrigger>
                <TabsTrigger value="json" className="font-mono text-[11px] data-[state=active]:bg-indigo-600 data-[state=active]:text-white">
                  JSON
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="propiedades" className="mt-0 min-h-0 flex-1 overflow-y-auto scroll-fino">
              <TabPropiedades
                campoSel={campoSel}
                campoSelOtraPagina={campoSelOtraPagina}
                dimsPx={dimsPx}
                cropPreview={cropPreview}
                ocrEstado={ocrEstado}
                hayCapaOcr={Boolean(ocrCapaVigente)}
                pruebaRelacional={pruebaRelacional}
                sugerenciasAncla={sugerenciasAncla}
                lineasOcr={ocrCapaVigente?.lines ?? []}
                onUpdate={actualizarCampo}
                onEliminar={eliminarCampo}
                onAplicarSugerencia={aplicarSugerenciaAncla}
                onProbarFaro={probarFaroRelacional}
                onSugerirUmbral={sugerirUmbralClick}
              />
            </TabsContent>

            <TabsContent value="diag" className="mt-0 min-h-0 flex-1 overflow-y-auto scroll-fino p-3">
              <TabDiag
                pagina={pagina}
                hayCapaOcr={Boolean(ocrCapaVigente)}
                informe={informeDiagnostico}
                ocrEstado={ocrEstado}
                ocrProgreso={ocrProgreso}
                puedeAnalizar={Boolean(imagenRef) && ocrEstado !== 'cargando'}
                onAnalizar={() => {
                  setVerOcr(true);
                  void Promise.resolve().then(ejecutarOcrCapa);
                }}
                onFortalecerTodo={fortalecerTodo}
                onFortalecerRespaldo={fortalecerCampo}
                bloqueos={molde ? problemasEstructurales(molde) : []}
              />
            </TabsContent>

            <TabsContent value="ocr" className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
              <TabOcr
                pagina={pagina}
                capa={ocrCapaVigente}
                lineasFiltradas={lineasOcrFiltradas}
                busqueda={busquedaOcr}
                onBusqueda={setBusquedaOcr}
                nExcluidas={ocrExcluidasVigentes.size}
                nVaciasPendientes={nVaciasPendientes}
                destacada={ocrDestacada}
                onDestacar={(i) => {
                  setOcrDestacada(i);
                  setVerOcr(true);
                }}
                ocrEstado={ocrEstado}
                ocrProgreso={ocrProgreso}
                ocrError={ocrError}
                puedeAnalizar={Boolean(imagenRef) && ocrEstado !== 'cargando'}
                onAnalizar={() => {
                  setVerOcr(true);
                  setMapearOcr(true);
                  void Promise.resolve().then(ejecutarOcrCapa);
                }}
                onRestaurar={restaurarLineasOcr}
                onQuitarVacias={eliminarVaciasOcr}
                onSeleccionarPalabras={seleccionarPalabrasDeLinea}
                onUsarComoAncla={usarLineaComoAncla}
                onAjustarZona={ajustarZonaActivaAOcr}
              />
            </TabsContent>

            <TabsContent value="layout" className="mt-0 min-h-0 flex-1 overflow-y-auto scroll-fino">
              <TabLayout imagenUrl={imagenRefVisual} pagina={pagina} />
            </TabsContent>

            <TabsContent value="json" className="mt-0 min-h-0 flex-1 space-y-2 overflow-y-auto scroll-fino p-3">
              <TabJson />
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      {/* Diálogo: revisión de la tabla detectada antes de generar campos.
          Textos editables (anclas/etiquetas), renglones y columnas
          excluibles con checkbox; opciones de generación arriba. */}
      <Dialog
        open={tablaDialog !== null}
        onOpenChange={(v) => {
          if (!v) {
            setTablaDialog(null);
            setTablaDetectada(null);
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Tabla detectada — revisa antes de generar</DialogTitle>
            <DialogDescription>
              {tablaDetectada
                ? `${tablaDetectada.filas.length} renglón(es) × ${tablaDetectada.filas[0]?.length ?? 0} columna(s) · ${tablaDetectada.nLineas} líneas OCR${tablaDetectada.truncada ? ' · RENGLONES RECORTADOS (límite 40)' : ''}. `
                : ''}
              Los textos son editables: corrige lo que el OCR haya leído mal — se usan para anclas y etiquetas.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 py-1 text-xs">
            <div className="flex items-center gap-2">
              <Switch
                id="tabla-encabezado"
                checked={tablaOpts.encabezado}
                onCheckedChange={(v) => setTablaOpts((o) => ({ ...o, encabezado: Boolean(v) }))}
              />
              <Label htmlFor="tabla-encabezado" className="text-[11px] text-slate-300">
                Fila 1 = encabezado
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="tabla-anclar"
                checked={tablaOpts.anclar}
                onCheckedChange={(v) => setTablaOpts((o) => ({ ...o, anclar: Boolean(v) }))}
              />
              <Label htmlFor="tabla-anclar" className="text-[11px] text-slate-300">
                Anclar cada fila a su etiqueta
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="tabla-digitos"
                checked={tablaOpts.digitos}
                disabled={tablaOpts.tipoCelda !== 'texto'}
                onCheckedChange={(v) => setTablaOpts((o) => ({ ...o, digitos: Boolean(v) }))}
              />
              <Label htmlFor="tabla-digitos" className="text-[11px] text-slate-300">
                Solo dígitos
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">Tipo de celda:</span>
              <Select
                value={tablaOpts.tipoCelda}
                onValueChange={(v) => setTablaOpts((o) => ({ ...o, tipoCelda: v as TipoCampo }))}
              >
                <SelectTrigger
                  className="h-7 w-32 border-slate-700 bg-slate-950 text-[11px] text-slate-200"
                  aria-label="Tipo de celda de la tabla"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="texto">Texto / dígitos</SelectItem>
                  <SelectItem value="checkbox">Checkbox OMR</SelectItem>
                  <SelectItem value="presencia">Presencia / sello</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="tabla-prefijo" className="text-[11px] text-slate-400">
                Prefijo:
              </Label>
              <Input
                id="tabla-prefijo"
                value={tablaOpts.prefijo}
                onChange={(e) => setTablaOpts((o) => ({ ...o, prefijo: e.target.value }))}
                className="h-7 w-24 border-slate-700 bg-slate-950 text-[11px] text-slate-200"
              />
            </div>
          </div>
          <div className="scroll-fino max-h-72 overflow-auto rounded-lg border border-slate-800">
            {tablaDialog && tablaDetectada ? (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="sticky top-0 z-10 bg-slate-900">
                    <th className="w-8 border-b border-slate-800 px-1 py-1">
                      <span className="sr-only">Incluir renglón</span>
                    </th>
                    {tablaDialog.colsOn.map((on, c) => (
                      <th key={`tc-${c}`} className="border-b border-slate-800 px-1 py-1 text-left">
                        <label className="flex items-center gap-1 font-mono text-[9px] font-semibold text-slate-400">
                          <Checkbox
                            checked={on}
                            onCheckedChange={(v) =>
                              setTablaDialog((d) =>
                                d ? { ...d, colsOn: d.colsOn.map((x, i) => (i === c ? Boolean(v) : x)) } : d,
                              )
                            }
                            aria-label={`Incluir columna ${c + 1}`}
                            className="h-3 w-3"
                          />
                          C{c + 1}
                        </label>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tablaDetectada.filas.map((_, f) => {
                    const esHeader = tablaOpts.encabezado && f === 0;
                    return (
                      <tr key={`tf-${f}`} className={esHeader ? 'bg-amber-950/30' : 'odd:bg-slate-950/60'}>
                        <td className="border-b border-slate-900 px-1 py-0.5 align-middle">
                          <Checkbox
                            checked={tablaDialog.filasOn[f]}
                            disabled={esHeader}
                            onCheckedChange={(v) =>
                              setTablaDialog((d) =>
                                d ? { ...d, filasOn: d.filasOn.map((x, i) => (i === f ? Boolean(v) : x)) } : d,
                              )
                            }
                            aria-label={`Incluir renglón ${f + 1}`}
                            className="h-3 w-3"
                          />
                        </td>
                        {tablaDialog.textos[f].map((tx, c) => (
                          <td key={`tf-${f}c-${c}`} className="border-b border-slate-900 px-0.5 py-0.5">
                            <Input
                              value={tx}
                              onChange={(e) =>
                                setTablaDialog((d) =>
                                  d
                                    ? {
                                        ...d,
                                        textos: d.textos.map((rf, i) =>
                                          i === f ? rf.map((xc, j) => (j === c ? e.target.value : xc)) : rf,
                                        ),
                                      }
                                    : d,
                                )
                              }
                              aria-label={`Celda renglón ${f + 1} columna ${c + 1}`}
                              className={`h-6 border-slate-800 bg-slate-950 px-1.5 font-mono text-[10px] text-slate-200 ${
                                esHeader ? 'font-semibold text-amber-300' : ''
                              }`}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setTablaDialog(null);
                setTablaDetectada(null);
              }}
            >
              Cancelar
            </Button>
            <Button onClick={generarCamposTabla} disabled={!tablaDetectada} className="bg-teal-600 text-white hover:bg-teal-500">
              <Table className="mr-1.5 h-4 w-4" aria-hidden /> Generar campos de tabla
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <OcrCrudoDialog
        abierto={crudo.abierto}
        onAbierto={crudo.setAbierto}
        estado={crudo.estado}
        error={crudo.error}
        crudo={crudo.crudo}
        onReintentar={crudo.verCrudo}
      />
    </div>
  );
}

