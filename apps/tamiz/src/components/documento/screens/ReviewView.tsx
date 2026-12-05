"use client";

/**
 * REVISIÓN (§7.4–§7.5) — documento + banner por estado + CTAs.
 * STITCH REDESIGN (SPEC-e14-redesign-stitch Rev. 1 §3.2, mocks 2-6): UN
 * mismo esqueleto con 6 vestidos — TopBar (en page.tsx: retro + píldora de
 * estado + nube) + banner de ubicación (mono, dot del estado; ruta con `>`
 * en óptima/enviada) + chips grid-cols-3 (activo sólido del color del
 * estado) + tarjeta bg-ink-2 rounded-2xl con ESQUINAS AR del color
 * del estado y PÍLDORA FLOTANTE con el motivo real + LA FOTO REAL del acta
 * (rounded-lg border-tinta-1 — NUNCA el formulario dibujado del mock,
 * §3.5/AC7) + fila de acciones neutra grid-cols-3 + CTAs por estado (mock
 * 2-6: rojo sólido con badge azul giratorio · ámbar outline · par con
 * REVISIÓN HUMANA surface · verde SEGUIR ESCANEANDO) + bloque
 * «✓ GUARDADO AUTOMÁTICAMENTE» + nav (shell BottomNav).
 * LA LÓGICA SIGUE INTACTA (Rev. 5 del score-ocr + todas las specs
 * previas): datos data-driven, gate, escalación, candado RH, parciales,
 * fallback de foto D4, visor F-ZOOM (SERIE 1).
 * C-26 — los sheets Filtros/Texto se retiraron: su ÚNICO punto de entrada
 * era la rama OPTIMA muerta (OPTIMA jamás se renderiza en REVISIÓN —
 * auto-envío D4 al capturar y tras el recorte) → Muerto = fuera (AGENTS.md).
 * D2 (redesign-stitch §4): SIN notificaciones — el feedback vive en la UI
 * persistente (píldoras, banner, píldora flotante, feedback en botón).
 */
import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { cajaPintada, insigniaUbicacion } from "@molde-suite/scanner-core/molde/presentacion";
import type { Acta } from "@/lib/documento/fachada";
import { useE14Store } from "@/lib/documento/store";
import type { DocumentoEnCurso } from "@/lib/documento/store/tipos";
import { defaultQuad } from "@/lib/documento/fachada";
// G4 (KIT camara-visor-v1): descarga de la foto PROCESADA. downloadBlob y
// sanitizeFileName YA están publicados en el core (pdf-export 0.1.0) —
// dataUrlToBlob NO existe en el tarball (la instrucción la citaba; se porta
// como helper local de 5 líneas con fetch → blob, cero dependencias nuevas).
import { downloadBlob } from "@/lib/documento/core/pdf-export";
import { nombreExportacion } from "@/lib/documento/fachada";
import { QuadEditor } from "../QuadEditor";
import { ZoomableVisor } from "@/lib/documento/ui/ZoomableVisor";
import { DOCUMENTO_NO_RECONOCIDO, clasificacionAuto, notaDelBanner, tituloDelAviso } from "@/lib/documento/ui/banner";
import { tonoDeStatus } from "@/lib/documento/checklist";
import { PanelClasificacion } from "../PanelClasificacion";
// VERIFICACIÓN DOCUMENTAL (mock del mantenedor, 2026-11-16) — P4 del plan
// PLAN-AJUSTES-VISUALES (adaptación E-14 del zip): overlay sobre la foto con
// acordeón por estado (P4) y documento sin plantilla → «NO RECONOCIDO».
import { VerificacionDocumental } from "../VerificacionDocumental";
// FitScale (P5 del plan): la FOTO es el único elemento flexible — se escala
// para caber completa sin scroll ni recortes.
import { FitScale } from "../fit-scale";
import { CirculoTono, PrimaryBtn, ToolbarBtn } from "../primitives";
import {
  DownloadIcon,
  WarnTriangleIcon,
  StitchCropIcon,
  StitchRotateIcon,
  StitchEyeIcon,
  StitchSpinIcon,
} from "../icons";

// G4 (KIT camara-visor-v1) — dataUrlToBlob LOCAL: el lab la tiene en su
// EditorView (L1144-1195 la usa para su F-IMG); el tarball 0.1.0 del core no
// la exporta → helper de módulo con fetch(dataUrl).blob() (data URLs son
// fetch-ables). Cero dependencias nuevas.
async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

// KIT aviso-calidad-real-v1 — el motivo del banner ADVERTENCIA se deriva de
// las MISMAS señales que fijaron el score (diagnóstico: escudo de fondo,
// level y métricas v2), no del mínimo de las 3 métricas CRUDAS: esa
// comparación etiquetaba «LUMINOSIDAD» toda acta cuyo brillo era el menor
// (p. ej. sharpness 100 / brightness 68 / contrast 83) aunque el techo lo
// hubiera puesto el escudo de fondo o la nitidez hi-res (sharpnessHi). Sin
// diagnóstico (SIM / actas previas) se conserva el heurístico histórico.
// Se muestra el número REAL de la señal culpable (operador accionable).
function razonDeAdvertencia(acta: Acta): string | null {
  const d = acta.diagnostico;
  if (!d) {
    const m = acta.metricas;
    if (!m) return null;
    // Mismo decisión de siempre (el heurístico histórico), pero con el
    // VOCABULARIO y la FORMA de la rama con diagnóstico. Antes devolvía la
    // palabra suelta del medidor — en el A56 el frente de un acta SIM decía
    // «CONTRASTE» a secas: un rótulo de gráfico, no un aviso accionable.
    const culpable =
      m.sharpness <= m.contrast && m.sharpness <= m.brightness
        ? { texto: "LEVE DESFOQUE", valor: m.sharpness }
        : m.contrast <= m.brightness
          ? { texto: "CONTRASTE BAJO", valor: m.contrast }
          : { texto: "LUZ BAJA", valor: m.brightness };
    return `${culpable.texto} · ${Math.round(culpable.valor)}/100`;
  }
  // El escudo anti-fondo D10 capa a 7.9 sin importar las métricas: el
  // defecto es el BORDE (sombra/fondo en el warp), no la luz del acta.
  if (d.gate.fondo) return "FONDO CON SOMBRA";
  // MISMO fallback que la fórmula del score (calidad.ts): sharpnessHi=0
  // significa «señal hi-res no medida» → manda la nitidez del core.
  const nitidez = d.metricas.sharpnessHi || d.metricas.sharpness;
  const peor = [
    { texto: "LEVE DESFOQUE", valor: nitidez },
    { texto: "LUZ BAJA", valor: d.metricas.brightness },
    { texto: "CONTRASTE BAJO", valor: d.metricas.contrasteEfectivo },
  ].sort((a, b) => a.valor - b.valor)[0];
  return peor.valor < 70
    ? `${peor.texto} · ${Math.round(peor.valor)}/100`
    : "REVISAR CALIDAD";
}

// ── PLAN-AGENTE-LAYOUT F4 (ADITIVO) — tarjeta «Estructura del documento» ──
// Diagnóstico compacto del gate estructural (etapa LAYOUT). El overlay de las
// cajas detectadas vive ahora en la FOTO del acta, controlado por el ojo
// (apagado por defecto) — esta tarjeta conserva el diagnóstico y las reglas.
// Solo se monta con `acta.estructura` (molde con layout + modelo
// configurado): sin estructura el render es byte a byte el de siempre.

type EstructuraActaVista = NonNullable<Acta["estructura"]>;
type EstadoReglaEstructura = EstructuraActaVista["reglas"][number]["estado"];

/** Paleta por estado (ok=emerald · faltante=rose · baja_confianza=amber ·
 *  sobrante=orange) — clases de chip + colores inline del overlay (Tailwind
 *  no compone nombres dinámicos: mapa estático). */
const ESTADO_ESTRUCTURA_TONO: Record<
  EstadoReglaEstructura,
  { chip: string; borde: string; relleno: string }
> = {
  ok: {
    chip: "bg-marca/10 text-marca border-marca/40",
    borde: "var(--color-marca)",
    relleno: "color-mix(in srgb, var(--color-marca) 12%, transparent)",
  },
  faltante: {
    chip: "bg-rechazo/10 text-rechazo border-rechazo/40",
    borde: "var(--color-rechazo)",
    relleno: "color-mix(in srgb, var(--color-rechazo) 14%, transparent)",
  },
  baja_confianza: {
    chip: "bg-alerta/10 text-alerta border-alerta/40",
    borde: "var(--color-alerta)",
    relleno: "color-mix(in srgb, var(--color-alerta) 14%, transparent)",
  },
  sobrante: {
    chip: "bg-alerta/10 text-alerta border-alerta/40",
    borde: "var(--color-alerta)",
    relleno: "color-mix(in srgb, var(--color-alerta) 14%, transparent)",
  },
};

/** Tope de rects del overlay (señal visual, no auditoría — memoria/DOM). */
const MAX_CAJAS_OVERLAY = 20;

/* Overlay por campo (solo VALORES): verde=ok, ámbar=revisión, rojo=faltante.
 * Las anclas no se pintan. En MANUSCRITOS (firma, campo `htr` o etiqueta
 * huella/sello/manuscrito) el color es BINARIO: verde=hay trazo (solo la caja,
 * sin rótulo), rojo=no hay trazo (caja + etiqueta «FALTA …» en el borde). */
const TONO_CAMPO: Record<"ok" | "revision" | "faltante", string> = {
  ok: "var(--color-marca)",
  revision: "var(--color-alerta)",
  faltante: "var(--color-rechazo)",
};

type CajaCampo = {
  x: number;
  y: number;
  w: number;
  h: number;
  clase: "ok" | "revision" | "faltante";
  etiqueta: string;
  /** Palabra pintada sobre la foto: el texto reconocido (los manuscritos no
   *  pintan palabra — su transcription a mano no es fiable). */
  palabra: string;
  /** Manuscrito: firma, campo `htr` o etiqueta huella/sello/manuscrito. */
  esManuscrito: boolean;
  /** Tinta medida en la zona (ratio del motor ≥ 0.001). */
  tinta: boolean;
  /** Rect que el motor REALMENTE midió (`rect`), cuando el recorte visible se movió
   *  por el encuadre de la hoja (`rect_muestra`). Se dibuja PUNTEADO debajo de la
   *  caja sólida: la diferencia entre las dos es exactamente lo que el encuadre
   *  cambió, y sin verla no se puede juzgar un mal recorte (ronda #37, F1.4). */
  medida?: { x: number; y: number; w: number; h: number } | null;
  /** Insignia de la UBICACIÓN compartida con Studio: «RÚBRICA MEDIDA» cuando la caja
   *  salió del trazo y no del rótulo (era invisible hasta medir por CDP). */
  insignia?: string | null;
};

/** ¿El recorte visible se movió respecto de lo medido? Comparación por claves: los
 *  rects son fracciones y un `!==` sobre floats confunde un reencuadre con ruido. */
function mismoRect(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4 &&
    Math.abs(a.w - b.w) < 1e-4 && Math.abs(a.h - b.h) < 1e-4;
}

/** Cajas del overlay por campo (%). Las usan la tarjeta y el visor ampliado:
 *  mismo contrato de coordenadas normalizadas sobre la foto PROCESADA. Los
 *  campos de texto muestran solo la palabra; los manuscritos resaltan la
 *  zona — verde si hay tinta, roja con rótulo «FALTA …» si no la hay. */
function CajasCampos({ cajas }: { cajas: CajaCampo[] }) {
  return cajas.map((c, i) => {
    const tono = TONO_CAMPO[c.clase];
    if (c.esManuscrito) {
      // Rótulo SOLO cuando falta tinta, montado sobre el borde superior de la
      // caja (mock rechazada). Si la caja toca el filo superior, va dentro.
      const etiquetaDentro = c.y < 0.04;
      const rotulo = c.tinta ? c.insignia : `FALTA ${c.etiqueta}`;
      return (
        <Fragment key={`campo-${i}`}>
          {c.medida && (
            <span
              aria-hidden
              data-testid="campo-medido"
              className="absolute rounded-[4px]"
              style={{
                left: `${c.medida.x * 100}%`,
                top: `${c.medida.y * 100}%`,
                width: `${c.medida.w * 100}%`,
                height: `${c.medida.h * 100}%`,
                border: `1px dashed ${tono}`,
              }}
            />
          )}
          <span
            aria-hidden
            data-testid="campo-manuscrito"
            className="absolute rounded-[4px]"
            style={{
              left: `${c.x * 100}%`,
              top: `${c.y * 100}%`,
              width: `${c.w * 100}%`,
              height: `${c.h * 100}%`,
              border: `2px solid ${tono}`,
              backgroundColor: `color-mix(in srgb, ${tono} 15%, transparent)`,
              boxShadow: `0 0 8px color-mix(in srgb, ${tono} 45%, transparent)`,
            }}
          >
            {rotulo && (
              <span
                data-testid="campo-manuscrito-etiqueta"
                className="absolute left-0 max-w-[240px] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] px-1 py-[1px] font-mono text-s1 font-bold leading-tight"
                style={{
                  top: 0,
                  transform: `scale(var(--fit-k, 1))${etiquetaDentro ? '' : ' translateY(-50%)'}`,
                  transformOrigin: 'left top',
                  color: tono,
                  backgroundColor: "color-mix(in srgb, var(--color-ink-0) 85%, transparent)",
                  border: `1px solid ${tono}`,
                }}
              >
                {rotulo}
              </span>
            )}
          </span>
        </Fragment>
      );
    }
    return (
      <span
        key={`campo-${i}`}
        aria-hidden
        data-testid="campo-palabra"
        className="absolute max-w-[70%] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] px-1 py-[1px] font-mono text-s1 font-bold leading-tight"
        style={{
          left: `${c.x * 100}%`,
          top: `${c.y * 100}%`,
          /* FitScale encoge la HOJA (la foto es evidencia: su escala es la
           * verdad geométrica del OCR). La etiqueta es cromo: se compensa con
           * el inverso para medirse en px de CSS, anclada a la esquina de la
           * palabra para no moverla un píxel de donde se leyó. */
          transform: 'scale(var(--fit-k, 1))',
          transformOrigin: 'left top',
          color: tono,
          backgroundColor: "color-mix(in srgb, var(--color-ink-0) 78%, transparent)",
          border: `1px solid ${tono}`,
        }}
      >
        {c.palabra}
      </span>
    );
  });
}

function TarjetaEstructura({ estructura }: { estructura: EstructuraActaVista }) {
  const nOk = estructura.reglas.filter((r) => r.estado === "ok").length;
  const nProblemas = estructura.reglas.length - nOk;
  // Línea 2 (solo !ok): la PRIMERA regla con problema — faltante/baja_
  // confianza primero; si el veredicto vino por sobrante, esa.
  const primeraProblema =
    estructura.reglas.find(
      (r) => r.estado === "faltante" || r.estado === "baja_confianza",
    ) ?? estructura.reglas.find((r) => r.estado !== "ok");

  return (
    <section
      aria-label="Estructura del documento"
      className="rounded-xl bg-ink-2 border border-linea p-3 flex flex-col gap-2"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-s2 font-bold uppercase tracking-widest text-tinta-1 shrink-0">
          Estructura del documento
        </span>
        <span className="font-mono text-s2 text-tinta-2 tabular-nums text-right">
          Modelo {estructura.modelo} · {estructura.ms} ms · {nOk} reglas ok /{" "}
          {nProblemas} con problemas
        </span>
      </div>
      {!estructura.ok && primeraProblema && (
        <p
          role="status"
          className="text-s2 font-bold uppercase tracking-wider text-rechazo"
        >
          Rechazada por: {primeraProblema.etiqueta}
        </p>
      )}
      {estructura.ok && estructura.requiere_revision && (
        <p className="text-s2 font-bold uppercase tracking-wider text-alerta">
          Reglas opcionales con problemas — continúa a revisión
        </p>
      )}
      <ul className="flex flex-wrap gap-1.5">
        {estructura.reglas.map((r) => {
          const tono = ESTADO_ESTRUCTURA_TONO[r.estado];
          return (
            <li key={r.reglaId}>
              <span
                title={r.motivo ?? r.estado}
                className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-s1 uppercase tracking-wide ${tono.chip}`}
              >
                <span className="max-w-[180px] truncate">{r.etiqueta}</span>
                <span className="opacity-80">
                  {r.estado.replace("_", " ")}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Fase 3 (multipágina REAL): bloque ámbar de PROGRESO DE DIGITALIZACIÓN
 *  (N/M) con chips PÁG 1..M (mock «paginas faltantes») — solo mientras el
 *  documento está INCOMPLETO. Las páginas capturadas van en verde ✓. */
function ProgresoDocumento({ doc }: { doc: DocumentoEnCurso }) {
  const capturadas = doc.paginas.length;
  return (
    <section
      aria-label="Progreso de digitalización"
      data-testid="progreso-documento"
      className="shrink-0 rounded-lg border border-alerta/60 bg-alerta/10 px-2.5 py-2 flex flex-col gap-1.5"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="flex items-center gap-1.5 min-w-0">
          <CirculoTono tono="warn" tamano={5} glifo="!" />
          <span
            className="text-s2 font-bold tracking-widest text-alerta uppercase truncate"
          >
            Progreso de digitalización ({capturadas}/{doc.esperadas})
          </span>
        </span>
        <span className="shrink-0 font-mono text-s1 font-bold text-tinta-2">
          MOLDE: {doc.moldeNombre.toUpperCase()}
        </span>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        {Array.from({ length: doc.esperadas }, (_, i) => {
          const n = i + 1;
          const ok = n <= capturadas;
          return (
            <span
              key={n}
              data-testid={`progreso-pagina-${n}`}
              className={`px-2 py-0.5 rounded-md border font-mono text-s1 font-bold ${
                ok
                  ? "border-marca/50 bg-marca/10 text-marca"
                  : "border-linea-dim bg-ink-1 text-tinta-3"
              }`}
            >
              PÁG {n}
              {ok ? " ✓" : ""}
            </span>
          );
        })}
      </div>
      <p className="text-s1 text-tinta-2 truncate">
        Falta la página {capturadas + 1} de {doc.esperadas} — el veredicto llega al completar el documento
      </p>
    </section>
  );
}

export function ReviewView() {
  const acta = useE14Store((s) => s.actaActual);
  // Fase 3 (multipágina): sesión del documento en curso (null = una página).
  const documentoEnCurso = useE14Store((s) => s.documentoEnCurso);
  const docIncompleto =
    documentoEnCurso != null && documentoEnCurso.paginas.length < documentoEnCurso.esperadas;
  // KIT consenso-frankfurt-v1 (FASE 5, §6.1): el selector paginaObjetivo fue
  // RETIRADO de esta pantalla — PROHIBIDO paginaObjetivo?.tipo (era el tipo
  // del HUECO donde cayó archivada la acta, no el del acta: el «DELEGADOS»
  // falso del mantenedor con Frankfurt 746). El chip muestra solo señales REALES
  // del acta (clasifAuto → tipoDeBanda → «---»). El store no se toca: otras
  // pantallas siguen usando su propio selector.
  const recortando = useE14Store((s) => s.recortando);
  const aplicarRecorte = useE14Store((s) => s.aplicarRecorte);
  // KIT e14-recorte-manual-v1 (T2): fallo del recorte VISIBLE — píldora sobre
  // el editor (que NO se cierra en error duro).
  const errorRecorte = useE14Store((s) => s.errorRecorte);
  const rotarFoto = useE14Store((s) => s.rotarFoto);
  // L5 §7.5: editor de recorte y visor a pantalla completa (estado local —
  // el acta solo cambia por store.aplicarRecorte al APLICAR).
  const [editando, setEditando] = useState(false);
  const [visorAbierto, setVisorAbierto] = useState(false);
  // Mantenedor 2026-11-22: el ojo de ZONAS arranca APAGADO (no se muestran
  // las cajas) y se resetea al cambiar de acta.
  const [zonasVisibles, setZonasVisibles] = useState(false);
  // Overlay de verificación por campo: azul = ancla encontrada, verde = valor
  // reconocido (ok), rojo = no reconocido / firma faltante. Default ON: es la
  // señal que le dice al operador QUÉ vio el motor y DÓNDE.
  const [camposVisibles, setCamposVisibles] = useState(true);
  // G4 (KIT camara-visor-v1): mismo patrón de feedback — 1.5 s en el botón
  // «Imagen» («DESCARGADA ✓» / «NO SE PUDO»), sin toast flotante.
  const [imagenDesc, setImagenDesc] = useState<"ok" | "err" | null>(null);

  // FIX C3 (auditoría 2-b): quadInicial del editor MEMOIZADO — defaultQuad()
  // es una factory (array NUEVO por render) y el effect de aterrizaje del
  // QuadEditor depende de [quadInicial]: cualquier re-render de REVISIÓN
  // mientras el editor está abierto (errorRecorte al fallar APLICAR,
  // recortando, revelando del upgrade silencioso) re-tweeneaba el quad al
  // marco completo y BORRABA el recorte del usuario (contrato T2 roto:
  // «reintenta SIN perder su quad»).
  // El editor parte SIEMPRE del quad DETECTADO (la misma detección OpenCV que
  // pinta las marcas en vivo): si la detección real falló, `quadDetectado`
  // llega identidad y el operador ve el marco completo igual que antes —
  // descartarlo solo por el status RECHAZADA borraba un quad válido (recorte
  // cortado/incompleto) que el operador acababa de ver en el visor.
  const quadInicialEditor = useMemo(
    () => acta?.quadDetectado ?? defaultQuad(),
    [acta?.quadDetectado],
  );

  // Overlay de ZONAS (mantenedor 2026-11-22): cajas aplanadas del gate
  // estructural con el estado de su regla (máx 20) — se dibujan SOBRE la foto
  // procesada SOLO cuando el ojo está activo.
  const cajasZonas = useMemo(
    () =>
      (acta?.estructura?.reglas ?? [])
        .flatMap((r) => r.cajas.map((c) => ({ ...c, estado: r.estado })))
        .slice(0, MAX_CAJAS_OVERLAY),
    [acta?.estructura],
  );
  useEffect(() => {
    setZonasVisibles(false);
  }, [acta?.id]);
  useEffect(() => {
    setCamposVisibles(true);
  }, [acta?.id]);

  // Palabras del overlay por campo (sobre la foto PROCESADA, coordenadas 0-1):
  // SOLO los valores reconocidos (mantenedor 2026-11-25d — las anclas no se
  // pintan). `requiere_revision` y `no_encontrado` van en rojo/ámbar (no es un
  // reconocimiento confiable); `ok` en verde. Excepción: un manuscrito se pinta
  // en verde cuando hay trazo y en rojo cuando no (mantenedor 2026-11-25h) —
  // ahí "leyó mal" no es información, "hay o no hay tinta" sí lo es.
  const cajasCampos = useMemo<CajaCampo[]>(() => {
    const campos = acta?.evaluacionMolde?.campos ?? [];
    const recorte = (s: string) => (s.length > 28 ? `${s.slice(0, 27)}…` : s);
    const out: CajaCampo[] = [];
    for (const c of campos) {
      // RONDA #37 (F1.4): la caja la decide la REGLA COMPARTIDA con Studio, no la
      // presencia de un rect. `cajaPintada` responde `null` para la PLANTILLA de un
      // campo cuyo rótulo nunca apareció — y dibujarla era justo lo que mentía: en la
      // corrida D/F las dos firmas salieron con caja sólida (una de ellas de 0,800 de
      // ancho, tragándose la columna vecina) sobre posiciones que el motor no verificó.
      // El campo NO desaparece: sigue en la lista con su estado y su insignia.
      const caja = cajaPintada(c);
      if (!caja) continue;
      const esFirma = c.tipo === "firma";
      const esHtr = !esFirma && c.htr === true;
      // Huella/sello/manuscrito declarados por ETIQUETA también son manuscritos
      // (el contrato no tiene tipo 'huella' — presencia con rótulo de sello).
      const esManuscrito =
        esFirma || esHtr || /huella|sello|manuscrito/i.test(c.etiqueta);
      // Manuscrito DETECTADO = la zona tiene algo medido. No se exige que el
      // OCR haya acertado el patrón: un trazo a mano ilegible sigue siendo
      // trazo. El veredicto del motor no cambia (sigue pidiendo humano).
      // v1.5.1: manda la TINTA medida (`c.tinta`, ratio del motor ≥ 0.001);
      // el heurístico por estado queda solo para resúmenes sin ratio.
      const tinta =
        typeof c.tinta === "boolean"
          ? c.tinta
          : c.estado !== "no_encontrado" &&
            !(c.banderas ?? []).includes("firma_ausente") &&
            !(c.banderas ?? []).includes("zona_vacia");
      const texto =
        typeof c.valor === "string" && c.valor.trim() && !esManuscrito && c.tipo !== "checkbox"
          ? c.valor.trim()
          : c.etiqueta;
      out.push({
        ...caja,
        clase: esManuscrito
          ? tinta
            ? "ok"
            : "faltante"
          : c.estado === "ok"
            ? "ok"
            : c.estado === "requiere_revision"
              ? "revision"
              : "faltante",
        etiqueta: c.etiqueta,
        palabra: recorte(texto),
        esManuscrito,
        tinta,
        medida: c.rect && !mismoRect(caja, c.rect) ? c.rect : null,
        insignia: insigniaUbicacion(c),
      });
    }
    return out.slice(0, MAX_CAJAS_OVERLAY);
  }, [acta?.evaluacionMolde?.campos]);

  // L5: Esc cierra el visor (el cierre por toque lo resuelve el
  // ZoomableVisor dentro del modal — ver §4 del sync-visor).
  useEffect(() => {
    if (!visorAbierto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVisorAbierto(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [visorAbierto]);

  // G4 (KIT camara-visor-v1) — botón «Imagen»: descarga la foto PROCESADA
  // (la evidencia que ve el visor — D3 del kit; e14 NO reprocesa a 4032:
  // el pipeline ya produce fotoProcesada definitiva). Nombre de archivo:
  // nombreExportacion(clasificacion) + .jpg; sin clasificación →
  // E14_CAPTURA_<hora>. Feedback en el propio botón (estilo e14, D2).
  const descargarImagen = async (): Promise<void> => {
    const foto = acta?.fotoProcesada;
    if (!foto) return;
    try {
      const claveAuto = clasificacionAuto(acta.clasificacion);
      const clave = claveAuto ? nombreExportacion(claveAuto) : null;
      const hora = new Date()
        .toTimeString()
        .slice(0, 8)
        .replace(/:/g, "");
      const nombre = `${clave ?? `DOCUMENTO_CAPTURA_${hora}`}.jpg`;
      downloadBlob(await dataUrlToBlob(foto), nombre);
      setImagenDesc("ok");
    } catch {
      // el fallo ya sube al botón como estado «err» (feedback local, la revisión sigue)
      setImagenDesc("err");
    } finally {
      window.setTimeout(() => setImagenDesc(null), 1500);
    }
  };

  if (!acta) return null;

  // Fase B (§6 — coherencia de display): clasificación AUTO resuelta → la
  // REVISIÓN muestra la ubicación REAL (banner del puesto + mesa del acta).
  // Mantenedor (2026-11-17): las etiquetas TRANSMISIÓN / MESA / PÁG se
  // RETIRARON de esta pantalla — esa info vive DENTRO del CHECK LIST
  // (grupo «Campos Obligatorios»: QR, cabecera, tipo, mesa, página) y
  // duplicarla sobre la tarjeta robaba una fila al acta. Del banner de
  // ubicación queda solo el nombre, y ese se fue a la TopBar (ver abajo).
  const clasifAuto = clasificacionAuto(acta.clasificacion);
  const status = acta.status;
  // Dueño 2026-12-03: el BANNER DE UBICACIÓN salió de esta columna. El nombre
  // del documento lo muestra ahora la píldora de la TopBar (la MISMA
  // `textoDelBanner`, llevada allá) y esa fila se cedió a la foto. Con el
  // banner se fueron `hayClasificacion`, `identificado`, `bordeBanner` y
  // `dotUbicacion`, que no alimentaban otra cosa.
  const notaBanner = notaDelBanner(acta);

  // §D2 (SPEC-e14-score-ocr): lectura PARCIAL de MESA (display-only) —
  // sobrevive a la retirada de los chips: el banner de advertencia la usa.
  const mesaParcial =
    !clasifAuto && acta.clasificacion?.parciales?.mesa != null
      ? acta.clasificacion.parciales.mesa
      : null;
  // §D4 (SPEC-e14-score-ocr): el visor NUNCA queda vacío — sin
  // fotoProcesada (detección con excepción/timeout) o procesada SIN tinta
  // (warp degenerado sobre superficie lisa → blanco puro) se muestra la
  // ORIGINAL con nota tenue. Con tinta (aunque poca, p. ej. la borrosa
  // B/N) se muestra la procesada como hoy — sin regresión.
  // Regla del mantenedor (2026-11-25): RECHAZADA → foto CRUDA (original del
  // disparo, sin recorte); ÓPTIMA/ADVERTENCIA/REVISIÓN HUMANA → la PROCESADA
  // (recorte enderezado). Es SOLO lo que el visor pinta, el veredicto no
  // cambia.
  const esRechazo = status === "RECHAZADA";
  const fotoSinTinta = !acta.fotoProcesada || acta.procesadaVacia === true;
  // Overlay de CAMPOS (mantenedor 2026-11-25b): sus rects están medidos sobre
  // la foto PROCESADA (filtro BW/binarizada). Para poder pintarlos en la
  // imagen hay que mostrar ESA foto — también cuando el acta salió RECHAZADA
  // por el veredicto del molde: la cruda tiene otra geometría (sin recorte) y
  // verificaría una posición falsa.
  // Dueño 2026-12-03: la cruda deja de mandar POR SER RECHAZO. Antes
  // `esRechazo` solo bastaba para tirar la foto cruda, así que un acta NO
  // RECONOCIDA mostraba el papel entero, oscuro y torcido, cuando el core SÍ
  // había producido recorte. La cruda queda solo para lo que no tiene
  // alternativa: `fotoSinTinta` (el procesado salió vacío o no existe).
  const hayCamposOverlay = cajasCampos.length > 0 && !fotoSinTinta;
  const mostrarCruda = Boolean(acta.fotoOriginal) && fotoSinTinta && !hayCamposOverlay;
  const fotoVisible = mostrarCruda ? acta.fotoOriginal : acta.fotoProcesada;
  const mostrandoOriginal = mostrarCruda;
  // §D8.4/AC4/AC14 (SPEC-e14-score-ocr Rev. 3) + SERIE 1 (sync-visor
  // §3): contain UNIVERSAL (REV. 2 — visor invariante por score; el
  // precedente as-is ya lo estrenó). El warp real produce un acta ALTA
  // (aspecto de página ~0.46–0.7) y la tarjeta flex-1 tiene otro aspecto →
  // object-cover escalaba a llenar y RECORTABA arriba/abajo (bug «la imagen
  // se ve GRANDE y CORTADA»). Con contain aparece letterboxing vertical:
  // la carta de papel blanca COMPLETA dentro del contenedor oscuro.
  const hayFoto = Boolean(fotoVisible);
  const altFoto = !mostrandoOriginal
    ? "Foto real del documento procesado por el core"
    : esRechazo
      ? "Foto cruda del documento rechazado (sin recortar)"
      : "Foto original del documento (la procesada salió vacía)";
  // D35: SIMULACIÓN produce fotos reales (pipeline real) — el gate es la foto, no la fuente.
  // §D4: cualquier foto (procesada u original de respaldo) = acta real.
  const esReal = Boolean(fotoVisible);

  // ── Foto del acta + OJO de zonas (mantenedor 2026-11-22) ──
  // Por defecto se ve el visor normal (sin zonas). Al activar el ojo se
  // sustituye por la imagen plana con las cajas normalizadas del gate
  // estructural (alineación exacta con la foto PROCESADA; con la original
  // de respaldo las coordenadas no aplican → el ojo no se ofrece).
  const puedeVerZonas = cajasZonas.length > 0 && !mostrandoOriginal;
  const puedeVerCampos = cajasCampos.length > 0 && !mostrandoOriginal;
  const contenidoFoto = fotoVisible ? (
    // La FOTO DEL DOCUMENTO es el ÚNICO elemento flexible (FitScale la
    // escala para caber completa). La VERIFICACIÓN DOCUMENTAL vive FUERA de
    // la imagen (su fila arriba) y SOLO el panel desplegado se superpone
    // sobre la foto (portal al visor): abrir/cerrar no la re-escala.
    <div className="w-full flex-1 min-h-0 relative flex flex-col mt-2">
      <div className="flex items-center justify-end gap-2 shrink-0">
        {puedeVerZonas && (
          <button
            type="button"
            aria-pressed={zonasVisibles}
            aria-label={
              zonasVisibles ? "Ocultar zonas detectadas" : "Mostrar zonas detectadas"
            }
            title={zonasVisibles ? "Ocultar zonas detectadas" : "Mostrar zonas detectadas"}
            data-testid="toggle-zonas"
            onClick={(e) => {
              e.stopPropagation();
              setZonasVisibles((v) => !v);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 transition-colors ${
              zonasVisibles
                ? "border-marca/60 bg-marca/15 text-marca"
                : "border-linea-dim bg-ink-1 text-tinta-1 hover:text-white"
            }`}
          >
            <StitchEyeIcon className="h-4 w-4" />
            <span className="text-s1 font-bold uppercase tracking-wide">
              Zonas
            </span>
          </button>
        )}
        {/* El botón CAMPOS se fue de esta fila: ahora es el OJO que acompaña a
            la píldora del score, en el borde superior de la tarjeta. */}
      </div>
      {/* Área del documento: foto ESCALADA (FitScale) + overlays de cajas.
          El piso era `min-h-[56vh]` (medido el 2026-12-02 para que la tarjeta
          no colapsara a 107 px). En vh ese piso NO pregunta cuánto espacio queda
          después del banner, la verificación y la barra fija: en el A56 pedía
          530 px habiendo 522, así que la hoja se salía de la columna y se cortaba
          por abajo («SUMA TOTAL»). Dueño 2026-12-03: sin scroll → el visor toma
          `flex-1 min-h-0` (el resto real) y FitScale encaja la hoja entera. El
          suelo que evita el colapso vuelve a estar en la tarjeta (`min-h-[120px]`,
          línea ~1025), no en una fracción del alto de pantalla. */}
      <div className="relative flex-1 min-h-0 w-full mt-1.5" data-purpose="visor-documento">
        <FitScale className="absolute inset-0">
          <div className="relative w-fit max-w-full overflow-hidden rounded-lg border border-linea bg-black/40">
            <img
              src={fotoVisible}
              alt={altFoto}
              /* `max-w-none`: sin el tope de preflight el <img> mide su tamaño
                 NATURAL y FitScale puede calcular el fit-contain de verdad. Con
                 el tope puesto, el inner ya llega achicado al ancho y el `min`
                 de FitScale sale siempre 1 → la hoja se recorta por abajo. */
              className="block h-auto w-auto max-w-none"
              draggable={false}
            />
            {zonasVisibles &&
              puedeVerZonas &&
              cajasZonas.map((c, i) => {
                const tono = ESTADO_ESTRUCTURA_TONO[c.estado];
                return (
                  <div
                    key={i}
                    aria-hidden
                    data-testid="zona-box"
                    className="absolute border-2 rounded-[2px]"
                    style={{
                      left: `${c.x * 100}%`,
                      top: `${c.y * 100}%`,
                      width: `${c.w * 100}%`,
                      height: `${c.h * 100}%`,
                      borderColor: tono.borde,
                      backgroundColor: tono.relleno,
                    }}
                  />
                );
              })}
            {camposVisibles && puedeVerCampos && <CajasCampos cajas={cajasCampos} />}
          </div>
        </FitScale>
      </div>
    </div>
  ) : (
    <div className="mt-2 rounded-xl border border-linea bg-ink-1 h-48 flex items-center justify-center">
      <span className="text-s2 tracking-widest text-tinta-2 uppercase">
        FOTO NO DISPONIBLE
      </span>
    </div>
  );

  // ── CAPA 0 QR (C-10): el indicador «QR ✓ capa 0 qr» de REVISIÓN se
  // RETIRÓ a pedido del mantenedor (2026-11-17) — el estado del QR vive
  // en el CHECK LIST («Código QR (capa 0)» en Campos Obligatorios).
  // Doctrina intacta: SOLO presencia del payload, jamás su contenido
  // (llave opaca — red line 10).

  // ── Esquinas AR (mock §3.3): verdes (óptima/enviada) · rojas (rechazada)
  // · ámbar (advertencia/EN_RH). Limpieza 2026-12-03: el ternario a mano hacía
  // LITERALMENTE lo mismo que `tonoDeStatus` (el predicado canónico del gate,
  // checklist.ts:322), así que se deriva de él — si el status canónico cambia
  // de grupo, la esquina AR se mueve sola y no puede discrepar del chip.
  const CORNER_TONO = {
    crit: "var(--color-rechazo)",
    warn: "var(--color-alerta)",
    ok: undefined as string | undefined, // verde (default del CSS del ZIP)
  } as const;
  const cornerColor = CORNER_TONO[tonoDeStatus(status)];

  // ── PÍLDORA FLOTANTE de la tarjeta (mock §3.2.4/§3.3): el MOTIVO REAL
  // (rechazo D1/PR #33 · parcial de Rev. 2 · razón de advertencia).
  // Fix del mantenedor (14-oct) #2: ÓPTIMA/ENVIADA también llevan píldora —
  // la tarjeta del óptimo tiene el mismo tratamiento que medio/bajo.
  const pillFlotante = (() => {
    if (status === "RECHAZADA") {
      // Mock rechazada: bandera con el score REAL + motivo accionable.
      const scoreTxt = `✗ ${acta.score.toFixed(1)}/10`;
      if (acta.rechazo?.tipo === "INCOMPLETA")
        return { texto: `${scoreTxt} · DOCUMENTO INCOMPLETO${acta.rechazo.detalle ? ` · ${acta.rechazo.detalle}` : ""}`, tono: "crit" as const };
      if (acta.rechazo?.tipo === "BAJO")
        return { texto: `${scoreTxt} · SCORE BAJO${acta.rechazo.detalle ? ` · ${acta.rechazo.detalle}` : ""}`, tono: "crit" as const };
      // KIT e14-gate-v2 (G2): marcador obligatorio de votos fallido — copy
      // CORTO y descriptivo (decisión del mantenedor: SIN guía de cámara).
      // Dueño 2026-12-03: `DOCUMENTO SIN DATOS` fuera — era un SINÓNIMO de la
      // píldora de arriba y la regla 7 no admite sinónimos.
      if (acta.rechazo?.tipo === "SIN_VOTOS")
        return { texto: `${scoreTxt} · ${DOCUMENTO_NO_RECONOCIDO}`, tono: "crit" as const };
      if (acta.rechazo?.tipo === "MOLDE") {
        // El recorte GEOMÉTRICO (§C plan 2026-12-04) NO llega acá: sale como
        // `INCOMPLETA`, que es el rechazo físico ya resuelto arriba con «pedir otra
        // foto». Repetirlo aquí sería un sinónimo (regla 7).
        const faltan = acta.evaluacionMolde?.obligatoriosFaltantes ?? [];
        return {
          texto: `${scoreTxt} RECHAZADA${faltan.length > 0 ? ` · FALTA ${faltan.join(" / ").toUpperCase()}` : ""}`,
          tono: "crit" as const,
        };
      }
      return { texto: `${scoreTxt} · DOCUMENTO RECHAZADO`, tono: "crit" as const };
    }
    if (status === "ADVERTENCIA") {
      // KIT actas-vivas-paginas-v1 (FASE C): el RECORTE del papel (OCR de
      // secciones) manda sobre las razones genéricas del medidor — el
      // operador debe ver que FALTA PAPEL (decisión: también sobre
      // LECTURA PARCIAL — el defecto físico es lo urgente de comunicar).
      if (acta.recortada)
        return {
          // KIT identificacion-codigo-v1 (FASE F): cuando la señal de esquinas
          // detectó el recorte, el aviso lleva el LADO («ACTA RECORTADA ·
          // SUP-IZQ») — pill/pill-texto existente GANA (§5 del kit).
          texto: acta.recorteLado
            ? `DOCUMENTO RECORTADO · ${acta.recorteLado.toUpperCase()}`
            : "DOCUMENTO RECORTADO",
          tono: "warn" as const,
        };
      if (mesaParcial != null) return { texto: "LECTURA PARCIAL", tono: "warn" as const };
      const razon = razonDeAdvertencia(acta);
      if (razon) return { texto: razon, tono: "warn" as const };
      return null;
    }
    // Fix del mantenedor (14-oct) #2: píldora verde para ÓPTIMA/ENVIADA.
    // Dueño 2026-12-03: acá solo `score/10 · ESTADO`. El `bruto` (scoreVisual,
    // el valor ANTES de los caps del sitio) salió de la pantalla, y el nombre
    // del documento se fue a la TopBar.
    if (status === "OPTIMA" || status === "ENVIADA") {
      return { texto: `${acta.score.toFixed(1)}/10 ÓPTIMA`, tono: "ok" as const };
    }
    return null;
  })();
  // El marcador del veredicto flota SOBRE la imagen en los tres estados que
  // quedan (dueño 2026-12-03): `RECHAZADA` ya no duplica su texto en una barra
  // de la zona fija — la barra y la píldora imprimían literalmente la misma
  // cadena, y la de abajo decía además el sinónimo prohibido por la regla 7.
  const mostrarPillEnTarjeta =
    status === "OPTIMA" || status === "ENVIADA" || status === "RECHAZADA";
  const pillEnTarjeta = mostrarPillEnTarjeta ? pillFlotante : null;
  const pillEnZonaFija = status === "ADVERTENCIA" ? pillFlotante : null;
  // La píldora flotante estaba pintada con `bg-marca` literal: si RECHAZADA
  // empieza a usarla, un acta NO RECONOCIDO habría salido en VERDE (regla 8,
  // 0 falsos `ok`). El fondo ahora sigue el tono del veredicto.
  const PILDORA_TONO = {
    ok: { clases: "bg-marca text-ink-1", halo: "--color-marca" },
    warn: { clases: "bg-alerta text-ink-1", halo: "--color-alerta" },
    crit: { clases: "bg-rechazo text-white", halo: "--color-rechazo" },
  } as const;
  // El aviso ámbar de la zona fija: `ADVERTENCIA` aporta una sola línea (la
  // señal culpable del medidor) y `EN_REVISION_HUMANA` título + detalle de los
  // obligatorios sin lectura. Es la MISMA pieza para los dos: antes había dos
  // bloques con dos paletas distintas y el de ADVERTENCIA se pintaba sólido
  // sobre el CTA sólido, fundiéndose.
  const avisoAmbar =
    status === "ADVERTENCIA" && pillEnZonaFija?.tono === "warn"
      ? { titulo: pillEnZonaFija.texto, nota: null as string | null }
      : status === "EN_REVISION_HUMANA"
        ? { titulo: tituloDelAviso(acta), nota: notaBanner }
        : null;

  // KIT visor-accion-score-v1 (FASE A+B) — fila de acciones calculada FUERA
  // del flujo: vive en la ZONA FIJA de abajo (nunca scrollea; pegada a los
  // CTAs/BottomNav del shell — page.tsx intocable). FASE A: el botón
  // «Pantalla completa» sale (redundante — tocar la tarjeta/foto abre el
  // visor y la tarjeta ENVIADA es táctil); el modal fullscreen SIGUE
  // existiendo con el mismo punto de entrada.
  // ENVIADA → el aviso de envío ocupa la zona fija: queda pegado ENCIMA de
  // «SEGUIR ESCANEANDO» (los CTAs del shell viven debajo), siempre visible
  // sin scrollear ni tapar la foto.
  const filaAcciones =
    status !== "ENVIADA" ? (
      // Resto de estados: Recortar · Rotar 90° · Imagen — UNA sola fila de 3
      // fija (KIT e14-fuera-informes-v1 R-3: fuera la 4ª celda «DIAGNÓSTICO ↓»
      // y el grid-cols-4 condicional — el botón manual del paquete ZIP muere
      // con el sistema de informes; grid-cols-3 como toda la barra).
      <div className="w-full flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-2 lg:gap-3 w-full select-none">
        <ToolbarBtn
          icon={<StitchCropIcon />}
          label="Recortar"
          onClick={esReal && acta.fotoOriginal ? () => setEditando(true) : undefined}
        />
        <ToolbarBtn
          icon={<StitchRotateIcon />}
          label="Rotar 90°"
          onClick={acta.fotoProcesada ? () => void rotarFoto() : undefined}
        />
        <ToolbarBtn
          icon={<DownloadIcon />}
          label={imagenDesc === "ok" ? "Descargada ✓" : imagenDesc === "err" ? "No se pudo" : "Imagen"}
          aria-label="Descargar imagen en alta calidad"
          onClick={
            acta.fotoProcesada
              ? () => void descargarImagen()
              : undefined
          }
        />
        </div>
        {/* Motivo del estado, último bulto de la zona fija: queda pegado
            ENCIMA del CTA que lo resuelve (REPETIR CAPTURA / REPETIR FOTO), no
            arriba del todo peleando con «Datos extraídos». Solo vive acá el
            bloque ámbar de ADVERTENCIA y EN_REVISION_HUMANA —con `bg-alerta/60`
            + tinta clara las palabras medían 1.98:1 y eran invisibles—. El
            marcador de `RECHAZADA` ya no se repite acá: flota sobre la imagen
            como el de ENVIADA (dueño 2026-12-03). */}
        {avisoAmbar && (
          <div
            role="status"
            data-testid="banner-revision"
            className="rounded-xl bg-alerta/12 border border-alerta/45 px-3.5 py-2.5 flex items-center gap-2.5"
          >
            <WarnTriangleIcon className="w-4 h-4 text-alerta shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-s3 font-black tracking-wide uppercase text-alerta">
                {avisoAmbar.titulo}
              </span>
              {avisoAmbar.nota && (
                <span className="text-s2 text-tinta-1">{avisoAmbar.nota}</span>
              )}
            </div>
          </div>
        )}
      </div>
    ) : (
      <div
        role="status"
        className="bg-marca/15 border border-marca/40 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-marca font-bold text-s5 shrink-0">✓</span>
          <span className="text-marca font-bold text-s4 uppercase tracking-wider truncate">
            {acta.enviadoAutomaticamente ? "GUARDADO AUTOMÁTICAMENTE" : "ENVIADO CORRECTAMENTE"}
          </span>
        </div>
        <span className="font-mono text-s4 text-white font-bold bg-ink-1 px-2.5 py-1 rounded-md border border-linea shrink-0">
          {acta.enviadoAutomaticamente ?? "--:--"}
        </span>
      </div>
    );

  return (
    // KIT visor-accion-score-v1 (FASE B): root en 2 ZONAS — scroll + barra
    // de acciones FIJA abajo. Shell (page.tsx: h-dvh + main flex-1 min-h-0)
    // INTOCABLE; único overflow-y-auto (sin scroll duplicado).
    <div className="flex-1 min-h-0 flex flex-col">
      {/* ZONA SCROLL — banner + verificación + tarjeta + nota + panel. La
          foto es el único elemento flexible (FitScale) y la VERIFICACIÓN
          DOCUMENTAL ocupa su propia fila ARRIBA de la foto; solo su panel
          desplegado se superpone sobre la imagen (portal al visor), de modo
          que abrir/cerrar no la re-escala. SIN SCROLL por decisión del dueño
          (2026-12-03): la revisión se mira completa de un vistazo; el alto que
          sobra se lo lleva la foto y el detalle se ve en el visor a pantalla
          completa (ZoomableVisor, hasta 6×).
          max-w-md centrado aquí y en la zona fija. */}
      <div className="flex-1 min-h-0 overflow-hidden max-w-md lg:max-w-2xl xl:max-w-3xl mx-auto w-full px-4 lg:px-6 py-3 space-y-3 lg:space-y-4 flex flex-col">
        {/* Banner de ubicación RETIRADO (dueño 2026-12-03): el nombre del
            documento pasó a la píldora de la TopBar y estos ~48 px (fila 36 +
            gap 12) se los llevó la foto. */}

        {/* Mantenedor (2026-11-17): los chips TRANSMISIÓN / MESA / PÁG y la
            línea «QR ✓ capa 0 qr» se RETIRARON — duplicaban datos que ahora
            lista el CHECK LIST (grupo «Campos Obligatorios»: QR, cabecera,
            tipo, mesa, página). Solo quedó el banner de ubicación (nombre
            del puesto) arriba de la tarjeta. */}

        {/* LÍNEA DE ID («KIT --- · --- · -/-» + «MESA · POR KIT») — ELIMINADA
            a pedido del mantenedor. La identidad del acta sigue VIVA en el resto de
            la app: check list (Campos Obligatorios), clasificación
            (dedup, infoTitulo) e informe ZIP. Cero cambios de
            lógica: solo se retiró el bloque visual del KIT consenso-frankfurt
            (Task 122, FASE 5 §6.2). */}

        {/* G4 (KIT e14-gate-v2): el banner informativo del envío manual
            fue ELIMINADO — el recorte es un flujo NORMAL: re-evalúa y si
            da OPTIMA se auto-envía (aplicarRecorte → mismo camino de
            analisisCompletado). OPTIMA es un estado TRANSITORIO: nunca se
            renderiza en REVISIÓN. */}

        {/* EN_RH (no cubierto por mocks — §2) — AUTO (2026-11-27): el bloque
            habla del DOCUMENTO, no de la clasificación electoral. «CLASIFICACIÓN
            PENDIENTE · INTENTO x DE y» salió: para un recibo era ruido, y
            repetir la foto no cambia una biblioteca sin plantilla para ese papel.
            El aviso en sí se fue a la ZONA FIJA, pegado encima del CTA (dueño
            2026-12-04): arriba del todo competía con «Datos extraídos» y dejaba
            el motivo lejos del botón que lo resuelve. */}

        {/* Fase 3 (multipágina): documento en curso con páginas PENDIENTES —
            bloque de progreso (mock «paginas faltantes») ARRIBA de todo. */}
        {documentoEnCurso && docIncompleto && <ProgresoDocumento doc={documentoEnCurso} />}

        {/* VERIFICACIÓN DOCUMENTAL — FUERA de la imagen, como elemento propio
            del layout (a pedido del dueño 2026-11-26): la barra ocupa su fila
            arriba de la tarjeta y SOLO el panel desplegado se superpone sobre
            la foto (portal al visor, `modo='overlay'`), así que la imagen no
            cambia de tamaño al abrir/cerrar. Sin foto no hay visor donde
            montarlo → vuelve a la columna (`modo='flujo'`).
            Fase 3: en documento multipágina incompleto se filtra a la página
            capturada (la verificación del LOTE llega al completar). */}
        <VerificacionDocumental
          acta={acta}
          modo={fotoVisible ? 'overlay' : 'flujo'}
          filtroPagina={documentoEnCurso && docIncompleto ? documentoEnCurso.paginas.length : null}
          ojoCampos={
            fotoVisible && puedeVerCampos
              ? { visibles: camposVisibles, alternar: () => setCamposVisibles((v) => !v) }
              : null
          }
        />

        {/* PLAN-AGENTE-LAYOUT F4 (ADITIVO): diagnóstico del gate estructural
            — SOLO se monta con acta.estructura (molde con layout + modelo
            configurado). Cajas normalizadas sobre la foto PROCESADA. */}
        {acta.estructura && <TarjetaEstructura estructura={acta.estructura} />}

        {/* Wrapper RELATIVO de la tarjeta del documento: la foto vive aquí
            con sus esquinas AR del color del estado (mock). */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            role="button"
            aria-label="Ver documento a pantalla completa"
            tabIndex={hayFoto ? 0 : -1}
            onClick={hayFoto ? () => setVisorAbierto(true) : undefined}
            onKeyDown={
              hayFoto
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setVisorAbierto(true);
                    }
                  }
                : undefined
            }
            className="relative bg-ink-2 rounded-2xl p-3 border border-linea shadow-2xl w-full text-left flex flex-col flex-1 min-h-[120px] lg:min-h-[180px] focus:outline-none focus-visible:ring-2 focus-visible:ring-marca/60"
          >
            {/* Banda del borde superior de la tarjeta: SOLO la PÍLDORA DEL
                SCORE, centrada. El OJO se fue a la fila «Datos extraídos»
                (dueño 2026-12-03), a la derecha del badge de %. */}
            {pillEnTarjeta && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 max-w-[96%]">
                <span
                  data-testid="banner-revision"
                  className={`font-bold text-s3 px-3.5 py-1.5 rounded-full uppercase tracking-wider whitespace-nowrap truncate min-w-0 font-extrabold ${PILDORA_TONO[pillEnTarjeta.tono].clases}`}
                  style={{
                    boxShadow: `0 4px 18px color-mix(in srgb, var(${PILDORA_TONO[pillEnTarjeta.tono].halo}) 50%, transparent)`,
                  }}
                >
                  {pillEnTarjeta.texto}
                </span>
              </div>
            )}
            <div className="scanner-corner-tl" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            <div className="scanner-corner-tr" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            <div className="scanner-corner-bl" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            <div className="scanner-corner-br" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            {contenidoFoto}
          </div>
        </div>

        {/* Dueño 2026-12-03: «SE MUESTRA LA FOTO ORIGINAL» fuera. En un acta no
            reconocida el operador ya no tiene ninguna comparación que hacer (no
            hay recorte que contrastar con la cruda), así que la línea era ruido
            debajo del aviso. Se conserva solo el aviso del RECORTE MANUAL del
            operador, que sí le avisa de algo que él provocó. */}
        {mostrandoOriginal && acta.recorteManualSinTinta && (
          <p className="text-center text-s1 font-bold tracking-[0.18em] text-tinta-2 uppercase">
            TU RECORTE SE APLICÓ — LA FOTO SALIÓ SIN TINTA SUFICIENTE; SE MUESTRA LA ORIGINAL
          </p>
        )}

        {/* ── PANEL DE CORRECCIÓN §5 (SPEC-cabecera-clasificacion): SOLO
            EN_REVISION_HUMANA con clasificación PENDIENTE al AGOTAR
            intentos. Lógica intacta. */}
        {status === "EN_REVISION_HUMANA" &&
          acta.intento >= acta.maxIntentos &&
          acta.clasificacion &&
          acta.clasificacion.nivel !== "AUTO" && <PanelClasificacion />}
      </div>

      {/* ZONA FIJA (FASE B) — fila de acciones SIEMPRE pegada abajo (encima
          de los CTAs/BottomNav del shell), NUNCA hace scroll. ENVIADA →
          filaAcciones=null → la zona no se monta: la tarjeta hereda el
          espacio (sin toolbar fantasma). */}
      {filaAcciones && (
        <div className="shrink-0 max-w-md lg:max-w-2xl xl:max-w-3xl mx-auto w-full px-4 lg:px-6 pb-1 pt-2">
          {filaAcciones}
        </div>
      )}

      {/* L5 §7.5 — EDITOR DE RECORTE (overlay a pantalla completa).
          Puro por props (D19). INTACTO — solo re-vestido por QuadEditor.
          PORTAL AL BODY (dueño 2026-12-03, mismo motivo que el visor de
          abajo): colgado dentro del envoltorio `animate-view-enter` de
          page.tsx, su `transform` ≠ none lo convertía en bloque de
          contención del `fixed inset-0` → el editor medía 0,67 491x733
          sobre un viewport de 491x946 y dejaban ver el CTA rojo y el
          BottomNav. Con el portal el editor ocupa la ventana real y la
          foto gana ~160 px de alto. */}
      {editando && acta.fotoOriginal
        ? createPortal(
            <QuadEditor
              fotoOriginal={acta.fotoOriginal}
              // El punto de partida es el quad DETECTADO (heurística memoizada
              // arriba): RECHAZADA ya no fuerza el marco completo — el operador
              // corrige sobre lo que vio en el visor. Detección fallida llega
              // identidad por sí sola.
              quadInicial={quadInicialEditor}
              rotation={acta.rotation ?? 0}
              aplicando={recortando}
              onCancelar={() => setEditando(false)}
              onAplicar={(quad, rotacion) => {
                // KIT e14-recorte-manual-v1 (T2): el editor SOLO se cierra si el
                // recorte resolvió (éxito o timeout-controlado → `true`). En
                // error duro queda ABIERTO — la píldora avisa y el mantenedor
                // reintenta SIN perder su quad (antes el .then cerraba SIEMPRE).
                void aplicarRecorte(quad, rotacion).then((ok) => {
                  if (ok) setEditando(false);
                });
              }}
            />,
            document.body,
          )
        : null}

      {/* KIT e14-recorte-manual-v1 (T2): el fallo del recorte DEJA DE SER
          SILENCIOSO — píldora del estilo existente (tono crit), fija SOBRE
          el overlay del editor (z-[60] > z-50 del QuadEditor) porque el
          editor NO se cierra en error duro. Se limpia sola (~6 s) o al
          reintentar. role=alert para screen readers. Va en el MISMO portal
          que el editor: colgada del envoltorio animado quedaría pintada
          DEBAJO del editor. */}
      {errorRecorte
        ? createPortal(
            <div
              role="alert"
              data-testid="error-recorte"
              className="fixed top-24 left-1/2 z-[60] -translate-x-1/2 animate-editor-enter font-extrabold text-s1 uppercase tracking-wider px-2.5 py-1.5 rounded bg-rechazo text-white shadow-xl whitespace-nowrap max-w-[92%] truncate"
            >
              {errorRecorte}
            </div>,
            document.body,
          )
        : null}

      {/* L5 §7 — PANTALLA COMPLETA: visor modal con F-ZOOM (SERIE 1
          e14-sync-visor §4 — COPIA del stage del lab): pinza 1×–6×
          anclada · pan con clamps · doble toque 2,5× · rueda · F-COMPARE
          manteniendo pulsado (si hay original) · chip % + RESTABLECER ·
          hint 6 s. Se conservan el role=dialog, el fondo bg-black/90 y
          Esc (efecto de arriba); el cierre por toque lo decide el
          ZoomableVisor (tap-fuera inmediato · tap sobre la imagen a 1×
          diferido 320 ms para no matar el doble toque). */}
      {/* PORTAL AL BODY: el envoltorio `animate-view-enter` de page.tsx se
          queda con transform ≠ none, así que se convierte en bloque de
          contención del fixed y `inset-0` solo tapaba el área de contenido —
          CTAs y BottomNav seguían brillando debajo. Colgando del body, el
          modal ocupa la ventana real. */}
      {visorAbierto && fotoVisible
        ? createPortal(
            <div
              role="dialog"
              aria-label="Foto del documento a pantalla completa"
              className="fixed inset-0 z-50 bg-black/90 animate-editor-enter"
            >
              {/* SALIDA EXPLÍCITA (dueño 2026-12-03): la X arriba-izquierda — el
                  mismo círculo de 40 px de la barra superior. Va en el modal, no
                  dentro del ZoomableVisor: el visor cierra por toque en el stage y
                  por su propio toque a 1×, y un botón interno tendría que pelear
                  con esa lógica (`downOnBtnRef`). Acá es un hermano encima (z-40 >
                  z-30 del chip de zoom) y el toque nunca llega al stage. */}
              <button
                type="button"
                onClick={() => setVisorAbierto(false)}
                aria-label="Cerrar la pantalla completa"
                data-testid="cerrar-visor"
                className="absolute left-3 top-3 z-40 flex w-10 h-10 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white text-s5 leading-none backdrop-blur-md tap-action transition-transform active:scale-95"
              >
                ✕
              </button>
              {/* OJO ESPEJO (dueño 2026-12-03): arriba-derecha, mismo círculo de
                  40 px. Comparte el estado `camposVisibles` del ojo de la fila
                  «Datos extraídos», así que ocultar acá también deja libre la
                  foto en la tarjeta. z-40 > z-30 del chip de zoom. */}
              {puedeVerCampos ? (
                <button
                  type="button"
                  onClick={() => setCamposVisibles((v) => !v)}
                  aria-pressed={camposVisibles}
                  aria-label={
                    camposVisibles
                      ? "Ocultar los datos del documento"
                      : "Mostrar los datos del documento"
                  }
                  title={
                    camposVisibles
                      ? "Ocultar los datos del documento"
                      : "Mostrar los datos del documento"
                  }
                  data-testid="ojo-visor"
                  className={`absolute right-3 top-3 z-40 flex w-10 h-10 items-center justify-center rounded-full border backdrop-blur-md tap-action transition-colors active:scale-95 ${
                    camposVisibles
                      ? "border-info/60 bg-info/20 text-info"
                      : "border-white/25 bg-black/55 text-tinta-2"
                  }`}
                >
                  <StitchEyeIcon className="h-5 w-5" />
                </button>
              ) : null}
              <ZoomableVisor
                src={fotoVisible}
                alt={altFoto}
                compareSrc={
                  acta.fotoOriginal != null && acta.fotoOriginal !== fotoVisible
                    ? acta.fotoOriginal
                    : undefined
                }
                onClose={() => setVisorAbierto(false)}
                /* Overlay por campo también en pantalla completa: la capa vive
                   dentro del wrapper de zoom (escala/panea con la foto) y se
                   oculta sola al comparar el original. */
                overlay={
                  camposVisibles && puedeVerCampos ? (
                    <CajasCampos cajas={cajasCampos} />
                  ) : undefined
                }
              />
              <span className="pointer-events-none absolute top-3 inset-x-0 text-center text-s1 tracking-[0.2em] text-tinta-2 uppercase">
                Toca o ESC para cerrar
              </span>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** CTAs del footer por estado (anclan sobre el BottomNav, §7.4/§7.5). */

// Candado del botón manual (D6-bis Rev. 4): «repetidamente» ≈ 3 capturas
// rechazadas del ciclo. Con maxIntentos = 4, la ventana es la pantalla
// «INTENTO 3 DE 4». Tunable: un solo número.
const UMBRAL_REVISION_HUMANA = 3;

/** D6-bis (Rev. 4, DEV-2): escalación manual — SOLO se monta con el candado
 *  abierto (puedeEscalar). STITCH (§3.2.6): surface/border + icono lupa-ojo
 *  del mock rechazada_2 (en ADVERTENCIA también surface — consolidación del
 *  spec sobre el mock 5 ámbar; decisión documentada). */
function BtnRevisionHumana({ onClick }: { onClick: () => void }) {
  return (
    <PrimaryBtn
      variant="outline"
      onClick={onClick}
      icon={<StitchEyeIcon className="w-4 h-4" />}
      ariaLabel="Enviar este documento a revisión humana"
    >
      <span>REVISIÓN HUMANA</span>
    </PrimaryBtn>
  );
}

/** Badge azul de refresco de los CTAs de REPETIR (mock §3.2.6 — ZIP
 *  literal: w-5/6 h-5/6 rounded-md bg-info/80 border-info + SVG
 *  rotate animate-spin). */
function BadgeRefresco({ size = 6 }: { size?: 5 | 6 }) {
  return (
    <span
      className={`${
        size === 6 ? "w-6 h-6" : "w-5 h-5"
      } rounded-md bg-info/80 border border-info flex items-center justify-center shrink-0`}
      aria-hidden
    >
      <StitchSpinIcon className={size === 6 ? "w-3.5 h-3.5" : "w-3 h-3"} />
    </span>
  );
}

/** Fase 2 (guardar cruda, decisión del dueño): archiva la foto ORIGINAL sin
 *  verificación cuando el auto-recorte salió mal (≥ 2 rechazos consecutivos).
 *  DESHABILITADO sin tinta: con molde, algún manuscrito/firma/huella debe
 *  tener trazo (`tinta === true`); sin molde, el acta no puede ser «vacía» —
 *  una hoja en blanco NO es evidencia (fiabilidad: todo documento VÁLIDO se
 *  guarda). Tras archivar queda «CRUDA GUARDADA ✓» (idempotente). */
function BtnGuardarCruda({ acta }: { acta: Acta }) {
  const guardarCruda = useE14Store((s) => s.guardarCruda);
  const [enVuelo, setEnVuelo] = useState(false);
  const campos = acta.evaluacionMolde?.campos;
  const hasTinta = campos
    ? campos.some(
        (c) =>
          (c.htr === true || c.tipo === "firma" || /huella|sello|firma|manuscrito/i.test(c.etiqueta)) &&
          c.tinta === true,
      )
    : !acta.procesadaVacia;
  const guardada = acta.guardadaCruda === true;
  const disabled = guardada || enVuelo || !hasTinta;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={async () => {
        setEnVuelo(true);
        try {
          await guardarCruda();
        } finally {
          setEnVuelo(false);
        }
      }}
      aria-label="Guardar la foto original sin verificación"
      className={`w-full py-2.5 px-2 rounded-xl border font-bold text-s2 leading-tight uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm tap-action transition-all text-center min-h-[36px] ${
        guardada
          ? "border-marca/80 text-marca bg-marca/10"
          : disabled
            ? "border-linea-dim bg-ink-2 text-tinta-3 cursor-not-allowed"
            : "border-alerta/80 bg-ink-2 text-alerta hover:bg-ink-3"
      }`}
    >
      <span>
        {guardada
          ? "CRUDA GUARDADA ✓"
          : enVuelo
            ? "GUARDANDO…"
            : disabled
              ? "GUARDAR CRUDA — SIN TINTA DETECTADA"
              : "GUARDAR CRUDA (SIN VERIFICAR)"}
      </span>
    </button>
  );
}

export function ReviewCtas() {
  const acta = useE14Store((s) => s.actaActual);
  const navegar = useE14Store((s) => s.navegar);
  // G4 (KIT e14-gate-v2) + decisión del dueño 2026-12-04: NO hay envío manual.
  // `enviarActa` se borró del store — lo que es legible se auto-guarda solo
  // (analisisCompletado §4, también tras el recorte y tras el rescate
  // post-timeout) y lo que no es legible sale por REPETIR / GUARDAR CRUDA /
  // REVISIÓN HUMANA. Ningún documento depende de un botón para quedar guardado.
  const repetirFoto = useE14Store((s) => s.repetirFoto);
  // Fase 3 (multipágina): CTAs del documento EN CURSO tienen prioridad —
  // ESCANEAR PÁGINA N+1 / REPETIR PÁGINA N / DESCARTAR documento.
  const documentoEnCurso = useE14Store((s) => s.documentoEnCurso);
  const siguientePagina = useE14Store((s) => s.siguientePagina);
  const cancelarDocumento = useE14Store((s) => s.cancelarDocumento);
  // Selector extra + candado (una sola fuente de verdad):
  const escalarRevisionHumana = useE14Store((s) => s.escalarRevisionHumana);
  // Fase 2 (guardar cruda): el botón aparece tras 2 rechazos CONSECUTIVOS.
  const rechazosConsecutivos = useE14Store((s) => s.rechazosConsecutivos);

  if (!acta) return null;

  // Fase 3 (multipágina): mientras falten páginas, la acción es CAPTURAR LA
  // SIGUIENTE (verde, mock «paginas faltantes»); el veredicto no es final.
  if (documentoEnCurso && documentoEnCurso.paginas.length < documentoEnCurso.esperadas) {
    const capturadas = documentoEnCurso.paginas.length;
    return (
      <div className="flex flex-col gap-2 w-full">
        <button
          type="button"
          data-testid="btn-escanear-siguiente-pagina"
          onClick={siguientePagina}
          className="w-full bg-marca hover:bg-marca text-black font-extrabold text-s4 py-3.5 px-6 rounded-2xl shadow-[0_2px_12px_color-mix(in srgb, var(--color-ok) 25%, transparent)] flex items-center justify-center gap-2 tap-action transition-all select-none"
        >
          <span className="tracking-wide uppercase font-bold">
            ESCANEAR PÁGINA {capturadas + 1} (DE {documentoEnCurso.esperadas})
          </span>
        </button>
        <div className="flex gap-2.5 w-full">
          <button
            type="button"
            onClick={repetirFoto}
            className="flex-1 min-w-0 py-2.5 px-2 rounded-xl bg-ink-2 border border-alerta/80 hover:bg-ink-3 text-alerta font-bold text-s2 leading-tight uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm tap-action transition-all text-center"
          >
            <StitchRotateIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">REPETIR PÁGINA {capturadas}</span>
          </button>
          <button
            type="button"
            onClick={cancelarDocumento}
            className="flex-1 min-w-0 py-2.5 px-2 rounded-xl border border-linea-dim bg-ink-1 font-bold text-s2 leading-tight text-tinta-1 hover:border-rechazo/50 hover:text-rechazo uppercase tracking-wider flex items-center justify-center shadow-sm tap-action transition-colors text-center"
          >
            <span className="truncate">DESCARTAR DOCUMENTO</span>
          </button>
        </div>
      </div>
    );
  }

  const status = acta.status;
  const puedeEscalar = acta.intento >= UMBRAL_REVISION_HUMANA;

  if (status === "OPTIMA") {
    // Guard (D4/G4): la ÓPTIMA se auto-guarda en analisisCompletado y llega
    // aquí como ENVIADA; este botón solo cubre el fallo excepcional del
    // registro (sin él la pantalla quedaría sin salida).
    return (
      <button
        type="button"
        onClick={() => navegar("escanear")}
        className="w-full bg-marca hover:bg-marca text-black font-extrabold text-s4 py-3.5 px-6 rounded-2xl shadow-[0_2px_12px_color-mix(in srgb, var(--color-ok) 25%, transparent)] flex items-center justify-center gap-2 tap-action transition-all select-none"
      >
        <span className="tracking-wide uppercase font-bold">
          SEGUIR ESCANEANDO
        </span>
      </button>
    );
  }

  if (status === "ENVIADA") {
    // Mock 6 §3.2.7: CTA verde «SEGUIR ESCANEANDO» (bg-marca,
    // texto NEGRO, glow verde, mono bold uppercase). El flujo es el
    // mismo de siempre: navega a escanear. Task 2-b (crítica VLM #2):
    // el CTA se calma VISUALMENTE (glow/padding/texto menores) — la
    // píldora de score ÓPTIMA pasa a ser lo primero que se lee; sigue
    // siendo la acción primaria funcional (mismo handler/primacía).
    return (
      <button
        type="button"
        onClick={() => navegar("escanear")}
        className="w-full bg-marca hover:bg-marca text-black font-extrabold text-s4 py-3.5 px-6 rounded-2xl shadow-[0_2px_12px_color-mix(in srgb, var(--color-ok) 25%, transparent)] flex items-center justify-center gap-2 tap-action transition-all select-none"
      >
        <span className="tracking-wide uppercase font-bold">
          SEGUIR ESCANEANDO
        </span>
      </button>
    );
  }

  if (status === "ADVERTENCIA") {
    // Dueño (2026-12-04): el CTA de ADVERTENCIA se viste igual que el de
    // REVISIÓN — ámbar sólido, centrado, una talla arriba. Antes era outline
    // sobre `ink-2` a 10 px: se leía como un botón desactivado y competía con
    // el aviso de al lado. Con candado abierto sigue el par [REPETIR] +
    // [REVISIÓN HUMANA], pero el primario manda por relleno, no por borde.
    const ctaRepetir =
      "flex-1 min-w-0 bg-alerta text-ink-1 hover:brightness-110 font-black uppercase tracking-wider leading-tight text-center py-3.5 px-3 rounded-2xl shadow-[0_4px_20px_color-mix(in_srgb,var(--color-alerta)_40%,_transparent)] flex items-center justify-center gap-2 tap-action transition active:scale-[0.98]";
    return puedeEscalar ? (
      <div className="flex gap-2.5 w-full">
        <button type="button" onClick={repetirFoto} className={ctaRepetir}>
          <StitchRotateIcon className="w-4 h-4 shrink-0" />
          <span className="truncate text-s4">REPETIR FOTO</span>
        </button>
        <BtnRevisionHumana onClick={escalarRevisionHumana} />
      </div>
    ) : (
      <button type="button" onClick={repetirFoto} className={`${ctaRepetir} w-full`}>
        <StitchRotateIcon className="w-4 h-4 shrink-0" />
        <span className="text-s5">REPETIR FOTO</span>
      </button>
    );
  }

  if (status === "RECHAZADA") {
    // Mock 2/3 (§2): CTA único rojo «OBLIGATORIO REPETIR FOTO (INTENTO X DE
    // 4)» con badge azul giratorio; con candado → par [REPETIR] +
    // [REVISIÓN HUMANA surface]. «DE 4» = política real (mock dice 3 — §6.2).
    // Fase 2: con ≥ 2 rechazos consecutivos, GUARDAR CRUDA encima (foto
    // ORIGINAL sin verificar — el auto-recorte mal no pierde el papel).
    const mostrarCruda = rechazosConsecutivos >= 2;
    // AUTO (2026-11-27): rechazo DICTADO POR EL MOLDE (identificado, faltan
    // datos) → el CTA dice QUÉ falta, no cuántos intentos quedan: los intentos
    // son la política del gate electoral y no aplican a un recibo.
    const faltanDelMolde =
      acta.rechazo?.tipo === "MOLDE" ? (acta.evaluacionMolde?.obligatoriosFaltantes.length ?? 0) : 0;
    return (
      <div className="flex flex-col gap-2 w-full">
        {mostrarCruda ? <BtnGuardarCruda acta={acta} /> : null}
        {puedeEscalar ? (
          <div className="flex gap-2.5 w-full">
            <button
              type="button"
              onClick={repetirFoto}
              className="flex-1 min-w-0 bg-rechazo hover:bg-rechazo text-white font-black text-s4 py-3.5 px-3 rounded-2xl shadow-[0_4px_20px_color-mix(in srgb, var(--color-rechazo) 40%, transparent)] flex items-center justify-center gap-2 tap-action transition-all uppercase tracking-wider leading-tight text-center"
            >
              <BadgeRefresco size={5} />
              <span>REPETIR</span>
            </button>
            <BtnRevisionHumana onClick={escalarRevisionHumana} />
          </div>
        ) : (
          <div className="flex w-full">
            <button
              type="button"
              id="btn-repeat-scan"
              onClick={repetirFoto}
              className="w-full bg-rechazo hover:bg-rechazo text-white font-black text-s4 sm:text-s5 py-4 px-4 rounded-2xl shadow-[0_4px_20px_color-mix(in srgb, var(--color-rechazo) 40%, transparent)] flex items-center justify-center gap-2.5 tap-action transition-all uppercase tracking-wider leading-tight text-center"
            >
              <BadgeRefresco size={6} />
              <span>
                {faltanDelMolde > 0
                  ? `REPETIR FOTO · FALTAN ${faltanDelMolde} DATOS`
                  : `OBLIGATORIO REPETIR FOTO (INTENTO ${acta.intento} DE ${acta.maxIntentos})`}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  }

  if (status === "EN_REVISION_HUMANA") {
    // §7.3: «repetir-primero» (intento < max): REPETIR CAPTURA;
    // contingencia (intento ≥ max): VOLVER AL ESCÁNER.
    // Dueño (2026-12-04): los dos son el MISMO bulto de la zona fija y se
    // visten igual que el banner ámbar que tienen encima — naranja sólido,
    // ancho completo, texto centrado y un punto más grande. El `outline` de
    // `PrimaryBtn` los dejaba flotando a la izquierda, con el aspecto de una
    // opción más y no del remedio del aviso.
    const repetir = acta.intento < acta.maxIntentos;
    return (
      <button
        type="button"
        onClick={repetir ? repetirFoto : () => navegar("escanear")}
        className="w-full bg-alerta text-ink-1 hover:brightness-110 font-black text-s5 py-3.5 px-4 rounded-2xl shadow-[0_4px_20px_color-mix(in_srgb,var(--color-alerta)_40%,_transparent)] flex items-center justify-center gap-2.5 tap-action transition active:scale-[0.98] uppercase tracking-wider leading-tight text-center"
      >
        <StitchRotateIcon className="w-4 h-4" />
        <span>{repetir ? "REPETIR CAPTURA (FOTO MÁS NÍTIDA)" : "VOLVER AL ESCÁNER"}</span>
      </button>
    );
  }

  return null;
}
