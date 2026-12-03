"use client";

/**
 * REVISIÓN (§7.4–§7.5) — documento + banner por estado + CTAs.
 * STITCH REDESIGN (SPEC-e14-redesign-stitch Rev. 1 §3.2, mocks 2-6): UN
 * mismo esqueleto con 6 vestidos — TopBar (en page.tsx: retro + píldora de
 * estado + nube) + banner de ubicación (mono, dot del estado; ruta con `>`
 * en óptima/enviada) + chips grid-cols-3 (activo sólido del color del
 * estado) + tarjeta bg-brand-surface rounded-2xl con ESQUINAS AR del color
 * del estado y PÍLDORA FLOTANTE con el motivo real + LA FOTO REAL del acta
 * (rounded-lg border-gray-300 — NUNCA el formulario dibujado del mock,
 * §3.5/AC7) + fila de acciones neutra grid-cols-3 + CTAs por estado (mock
 * 2-6: rojo sólido con badge azul giratorio · ámbar outline · par con
 * REVISIÓN HUMANA surface · verde SEGUIR ESCANEANDO) + bloque
 * «✓ ENVIADO AUTOMÁTICAMENTE» + nav (shell BottomNav).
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
import { estaClasificado, estaIdentificado, notaDelBanner, textoDelBanner, tituloDelAviso } from "@/lib/documento/ui/banner";
import { PanelClasificacion } from "../PanelClasificacion";
// VERIFICACIÓN DOCUMENTAL (mock del mantenedor, 2026-11-16) — P4 del plan
// PLAN-AJUSTES-VISUALES (adaptación E-14 del zip): overlay sobre la foto con
// acordeón por estado (P4) y documento sin plantilla → «NO RECONOCIDO».
import { VerificacionDocumental } from "../VerificacionDocumental";
// FitScale (P5 del plan): la FOTO es el único elemento flexible — se escala
// para caber completa sin scroll ni recortes.
import { FitScale } from "../fit-scale";
import { PrimaryBtn, ToolbarBtn } from "../primitives";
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
    return m.sharpness <= m.contrast && m.sharpness <= m.brightness
      ? "LEVE DESFOQUE"
      : m.contrast <= m.brightness
        ? "CONTRASTE"
        : "LUMINOSIDAD";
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
    chip: "bg-emerald-500/10 text-emerald-400 border-emerald-500/40",
    borde: "#10b981",
    relleno: "rgba(16,185,129,0.12)",
  },
  faltante: {
    chip: "bg-rose-500/10 text-rose-400 border-rose-500/40",
    borde: "#f43f5e",
    relleno: "rgba(244,63,94,0.14)",
  },
  baja_confianza: {
    chip: "bg-amber-500/10 text-amber-400 border-amber-500/40",
    borde: "#f59e0b",
    relleno: "rgba(245,158,11,0.14)",
  },
  sobrante: {
    chip: "bg-orange-500/10 text-orange-400 border-orange-500/40",
    borde: "#f97316",
    relleno: "rgba(249,115,22,0.14)",
  },
};

/** Tope de rects del overlay (señal visual, no auditoría — memoria/DOM). */
const MAX_CAJAS_OVERLAY = 20;

/* Overlay por campo (solo VALORES): verde=ok, ámbar=revisión, rojo=faltante.
 * Las anclas no se pintan. En MANUSCRITOS (firma, campo `htr` o etiqueta
 * huella/sello/manuscrito) el color es BINARIO: verde=hay trazo (solo la caja,
 * sin rótulo), rojo=no hay trazo (caja + etiqueta «FALTA …» en el borde). */
const TONO_CAMPO: Record<"ok" | "revision" | "faltante", string> = {
  ok: "#10b981",
  revision: "#f59e0b",
  faltante: "#ef4444",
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
              backgroundColor: `${tono}26`,
              boxShadow: `0 0 8px ${tono}73`,
            }}
          >
            {rotulo && (
              <span
                data-testid="campo-manuscrito-etiqueta"
                className="absolute left-0 max-w-[240px] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] px-1 py-[1px] font-mono text-[9px] font-bold leading-tight"
                style={{
                  top: 0,
                  transform: etiquetaDentro ? undefined : "translateY(-50%)",
                  color: tono,
                  backgroundColor: "rgba(2,6,12,0.85)",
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
        className="absolute max-w-[70%] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] px-1 py-[1px] font-mono text-[9px] font-bold leading-tight"
        style={{
          left: `${c.x * 100}%`,
          top: `${c.y * 100}%`,
          color: tono,
          backgroundColor: "rgba(2,6,12,0.78)",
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
      className="rounded-xl bg-[#10161f] border border-slate-800 p-3 flex flex-col gap-2"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300 shrink-0">
          Estructura del documento
        </span>
        <span className="font-mono text-[10px] text-slate-400 tabular-nums text-right">
          Modelo {estructura.modelo} · {estructura.ms} ms · {nOk} reglas ok /{" "}
          {nProblemas} con problemas
        </span>
      </div>
      {!estructura.ok && primeraProblema && (
        <p
          role="status"
          className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-400"
        >
          Rechazada por: {primeraProblema.etiqueta}
        </p>
      )}
      {estructura.ok && estructura.requiere_revision && (
        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-400">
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
                className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide ${tono.chip}`}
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
      className="shrink-0 rounded-lg border border-amber-500/60 bg-amber-500/10 px-2.5 py-2 flex flex-col gap-1.5"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            aria-hidden
            className="shrink-0 w-5 h-5 rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-400 flex items-center justify-center font-mono text-[10px] font-black"
          >
            !
          </span>
          <span
            className="font-mono text-[10px] font-bold tracking-widest text-amber-400 uppercase truncate"
          >
            Progreso de digitalización ({capturadas}/{doc.esperadas})
          </span>
        </span>
        <span className="shrink-0 font-mono text-[9px] font-bold text-slate-400">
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
              className={`px-2 py-0.5 rounded-md border font-mono text-[9.5px] font-bold ${
                ok
                  ? "border-[#10b981]/50 bg-[#10b981]/10 text-[#10b981]"
                  : "border-slate-700 bg-[#090d12] text-slate-500"
              }`}
            >
              PÁG {n}
              {ok ? " ✓" : ""}
            </span>
          );
        })}
      </div>
      <p className="font-mono text-[9.5px] text-slate-400 truncate">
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
      const clave =
        acta.clasificacion && acta.clasificacion.nivel === "AUTO"
          ? nombreExportacion(acta.clasificacion)
          : null;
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
  // duplicarla sobre la tarjeta robaba una fila al acta. Solo quedó el
  // banner de ubicación (nombre del puesto).
  const clasifAuto = acta.clasificacion?.nivel === "AUTO" ? acta.clasificacion : null;
  const status = acta.status;
  // D2/D3 Rev. 2: UN solo predicado compartido por banner + fallbacks.
  // AUTO (2026-11-27): ya no basta con «hay clasificación» — `pipeline` inyecta
  // una SUGERIDA aunque el OCR no lea nada, y el título salía con huecos
  // («— · DOC — — DOC»). `estaClasificado` exige un componente real.
  const hayClasificacion = estaClasificado(acta.clasificacion);
  // ETAPA B (enrutamiento universal) + AUTO (2026-11-27): la biblioteca reconoció
  // el documento por sus anclas → el banner lleva el NOMBRE DEL DOCUMENTO
  // (p. ej. «RECIBO DE PAGO») con el semáforo del veredicto. Identificado no es
  // lo mismo que enrutado: un acta E-14 reconocida contra su molde queda
  // aditiva pero SIGUE siendo un documento identificado.
  const identificado = estaIdentificado(acta.evaluacionMolde);
  // ── Banner de ubicación (mock del mantenedor): borde + glow del color del
  // estado, dot a cada lado del nombre. Fix del mantenedor (14-oct) #1: el
  // banner es el NOMBRE DEL PUESTO (acta.titulo) — nunca la ruta con «>».
  const bordeBanner =
    status === "RECHAZADA"
      ? "border-red-500/60 shadow-[0_0_14px_rgba(239,68,68,0.12)]"
      : status === "ADVERTENCIA" || status === "EN_REVISION_HUMANA"
        ? "border-amber-500/70 shadow-[0_0_14px_rgba(245,158,11,0.14)]"
        : "border-[#10b981]/40 shadow-[0_0_14px_rgba(16,185,129,0.10)]";
  const dotUbicacion = identificado
    ? status === "RECHAZADA"
      ? "bg-red-500"
      : status === "ADVERTENCIA"
        ? "bg-amber-400"
        : "bg-brand-green"
    : hayClasificacion
      ? "bg-brand-green"
      : status === "EN_REVISION_HUMANA"
        ? "bg-amber-400"
        : "bg-red-500";
  // AUTO (2026-11-27): el texto sale del helper puro (`ui/banner.ts`) — nombre
  // del documento identificado por la biblioteca, puesto electoral SOLO si la
  // clasificación trae datos reales, y «DOCUMENTO NO RECONOCIDO» en otro
  // caso. Adentro estaba «CLASIFICACIÓN PENDIENTE», que ya no se muestra.
  const textoBanner = textoDelBanner(acta);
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
  // verificaría una posición falsa. La cruda solo manda sin overlay que pintar.
  const hayCamposOverlay = cajasCampos.length > 0 && !fotoSinTinta;
  const mostrarCruda =
    Boolean(acta.fotoOriginal) && (esRechazo || fotoSinTinta) && !hayCamposOverlay;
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
      <div className="flex items-center justify-between gap-2 shrink-0">
        <span className="font-mono text-[9px] font-bold tracking-[0.18em] uppercase text-slate-400 truncate">
          {zonasVisibles ? "Zonas detectadas" : "Foto procesada"}
        </span>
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
                ? "border-[#10b981]/60 bg-[#10b981]/15 text-[#10b981]"
                : "border-slate-700 bg-[#090d12] text-slate-300 hover:text-white"
            }`}
          >
            <StitchEyeIcon className="h-4 w-4" />
            <span className="font-mono text-[9px] font-bold uppercase tracking-wide">
              Zonas
            </span>
          </button>
        )}
        {puedeVerCampos && (
          <button
            type="button"
            aria-pressed={camposVisibles}
            aria-label={camposVisibles ? "Ocultar campos" : "Mostrar campos"}
            title="Palabras: reconocidos (verde) · por confirmar (ámbar) · no leídos (rojo)"
            data-testid="toggle-campos"
            onClick={(e) => {
              e.stopPropagation();
              setCamposVisibles((v) => !v);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 transition-colors ${
              camposVisibles
                ? "border-sky-500/60 bg-sky-500/15 text-sky-300"
                : "border-slate-700 bg-[#090d12] text-slate-300 hover:text-white"
            }`}
          >
            <span aria-hidden className="inline-flex gap-0.5">
              <span className="h-3 w-1 rounded-sm bg-[#10b981]" />
              <span className="h-3 w-1 rounded-sm bg-[#f59e0b]" />
              <span className="h-3 w-1 rounded-sm bg-[#ef4444]" />
            </span>
            <span className="font-mono text-[9px] font-bold uppercase tracking-wide">
              Campos
            </span>
          </button>
        )}
      </div>
      {/* Área del documento: foto ESCALADA (FitScale) + overlays de cajas.
          El piso de altura es MEDIDO (banco real, 2026-12-02): con `min-h-0` la
          tarjeta se quedaba en 107 px y FitScale entregaba la hoja a 70 px de
          ancho — la foto que había que mirar para confirmar una revisión no se
          veía. Un recibo (aspecto 0,8) solo llena los ~386 px de anchura si el
          visor tiene altura suficiente; 56vh es lo que hace falta para que la
          hoja se vea entera sin scroll en un teléfono corriente. El `flex-1`
          sigue cediendo el resto y el scroll de la zona es la válvula. */}
      <div className="relative flex-1 min-h-[56vh] w-full mt-1.5" data-purpose="visor-documento">
        <FitScale className="absolute inset-0">
          <div className="relative w-fit max-w-full overflow-hidden rounded-lg border border-slate-800 bg-black/40">
            <img
              src={fotoVisible}
              alt={altFoto}
              className="block h-auto w-auto"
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
    <div className="mt-2 rounded-xl border border-slate-800 bg-[#090d12] h-48 flex items-center justify-center">
      <span className="font-mono text-[10px] tracking-widest text-slate-400 uppercase">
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
  // · ámbar (advertencia/EN_RH) — mismo predicado del tono de estado.
  const cornerColor =
    status === "RECHAZADA"
      ? "#E52222"
      : status === "ADVERTENCIA" || status === "EN_REVISION_HUMANA"
        ? "#F59E0B"
        : undefined; // verde (default del CSS del ZIP)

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
      if (acta.rechazo?.tipo === "SIN_VOTOS")
        return { texto: `${scoreTxt} · DOCUMENTO SIN DATOS`, tono: "crit" as const };
      if (acta.rechazo?.tipo === "MOLDE") {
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
    // Score visual = bruto del scoreDeCalidad ANTES de los caps del sitio.
    if (status === "OPTIMA" || status === "ENVIADA") {
      const sv = acta.scoreVisual != null ? acta.scoreVisual.toFixed(1) : "—";
      return { texto: `✓ ${acta.score.toFixed(1)}/10 ÓPTIMA · bruto ${sv}/10`, tono: "ok" as const };
    }
    return null;
  })();
  // RECHAZADA/ADVERTENCIA → el motivo vive en la ZONA FIJA (banner completo,
  // sin truncar, encima de Recortar/Rotar/Imagen). OPTIMA/ENVIADA conservan
  // el chip de score flotando sobre la tarjeta.
  const mostrarPillEnTarjeta = status === "OPTIMA" || status === "ENVIADA";
  const pillEnTarjeta = mostrarPillEnTarjeta ? pillFlotante : null;
  const pillEnZonaFija =
    status === "RECHAZADA" || status === "ADVERTENCIA" ? pillFlotante : null;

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
        {/* Motivo del estado SIEMPRE visible y completo: banner en la zona
            fija, encima de la fila de acciones (antes flotaba sobre la foto y
            se truncaba; con el acta recortada el motivo es largo). */}
        {pillEnZonaFija && (
          <div
            role="status"
            data-testid={status === "RECHAZADA" ? "barra-rechazo" : "banner-revision"}
            className={`font-mono font-bold text-[11px] px-3 py-1.5 rounded-lg uppercase tracking-wider text-center leading-snug break-words shadow-md ${
              pillEnZonaFija.tono === "crit"
                ? "bg-[#ef4444] text-white shadow-[0_4px_18px_rgba(239,68,68,0.45)]"
                : pillEnZonaFija.tono === "ok"
                  ? "bg-[#10b981] text-[#090d12]"
                  : "bg-[#f59e0b] text-[#090d12] shadow-[0_4px_18px_rgba(245,158,11,0.4)]"
            }`}
          >
            {pillEnZonaFija.texto}
          </div>
        )}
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
      </div>
    ) : (
      <div
        role="status"
        className="bg-[#10b981]/15 border border-[#10b981]/40 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#10b981] font-bold text-sm shrink-0">✓</span>
          <span className="text-[#10b981] font-bold text-[13px] uppercase tracking-wider font-mono truncate">
            {acta.enviadoAutomaticamente ? "ENVIADO AUTOMÁTICAMENTE" : "ENVIADO CORRECTAMENTE"}
          </span>
        </div>
        <span className="font-mono text-xs text-white font-bold bg-[#090d12] px-2.5 py-1 rounded-md border border-slate-800 shrink-0">
          {acta.enviadoAutomaticamente ?? "--:--:--"}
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
          que abrir/cerrar no la re-escala. El contenido CABE por diseño; el
          scroll queda como válvula de seguridad para casos de contingencia
          (panel de clasificación RH, pantallas muy bajas).
          max-w-md centrado aquí y en la zona fija. */}
      <div className="flex-1 min-h-0 overflow-y-auto thin-scroll max-w-md lg:max-w-2xl xl:max-w-3xl mx-auto w-full px-4 lg:px-6 py-3 space-y-3 lg:space-y-4 flex flex-col">
        {/* Banner de ubicación (mock del mantenedor): borde + glow del estado,
            dot a cada lado del nombre del documento/puesto. */}
        <div
          className={`flex items-center justify-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#10161f] text-xs font-mono border ${bordeBanner}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotUbicacion}`} aria-hidden />
          <span className="text-[11px] font-bold tracking-wider text-white uppercase truncate">
            {textoBanner}
          </span>
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotUbicacion}`} aria-hidden />
        </div>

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
            repetir la foto no cambia una biblioteca sin plantilla para ese papel. */}
        {status === "EN_REVISION_HUMANA" && (
          <div
            role="status"
            data-testid="banner-revision"
            className="rounded-xl bg-amber-950/60 border border-amber-500 px-3.5 py-2.5 flex items-center gap-2.5"
          >
            <WarnTriangleIcon className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-mono text-[11px] font-bold tracking-wide uppercase text-white">
                {tituloDelAviso(acta)}
              </span>
              {notaBanner && (
                <span className="text-[10px] text-gray-400 font-mono">
                  {notaBanner}
                </span>
              )}
            </div>
          </div>
        )}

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
            className="relative bg-[#10161f] rounded-2xl p-3 border border-slate-800 shadow-2xl w-full text-left flex flex-col flex-1 min-h-[120px] lg:min-h-[180px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10b981]/60"
          >
            {pillEnTarjeta && (
              <span
                data-testid="banner-revision"
                className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 font-mono font-bold text-[11px] px-3.5 py-1.5 rounded-full uppercase tracking-wider whitespace-nowrap max-w-[92%] truncate shadow-md bg-[#10b981] text-[#090d12] shadow-[0_4px_18px_rgba(16,185,129,0.5)] font-extrabold"
              >
                {pillEnTarjeta.texto}
              </span>
            )}
            <div className="scanner-corner-tl" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            <div className="scanner-corner-tr" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            <div className="scanner-corner-bl" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            <div className="scanner-corner-br" style={cornerColor ? { borderColor: cornerColor } : undefined} />
            {contenidoFoto}
          </div>
        </div>

        {mostrandoOriginal && (
          <p className="text-center font-mono text-[9px] font-bold tracking-[0.18em] text-slate-400 uppercase">
            {acta.recorteManualSinTinta
              ? "TU RECORTE SE APLICÓ — LA FOTO SALIÓ SIN TINTA SUFICIENTE; SE MUESTRA LA ORIGINAL"
              : "SE MUESTRA LA FOTO ORIGINAL"}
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
          Puro por props (D19). INTACTO — solo re-vestido por QuadEditor. */}
      {editando && acta.fotoOriginal ? (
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
        />
      ) : null}

      {/* KIT e14-recorte-manual-v1 (T2): el fallo del recorte DEJA DE SER
          SILENCIOSO — píldora del estilo existente (tono crit), fija SOBRE
          el overlay del editor (z-[60] > z-50 del QuadEditor) porque el
          editor NO se cierra en error duro. Se limpia sola (~6 s) o al
          reintentar. role=alert para screen readers. */}
      {errorRecorte && (
        <div
          role="alert"
          data-testid="error-recorte"
          className="fixed top-24 left-1/2 z-[60] -translate-x-1/2 animate-editor-enter font-mono font-extrabold text-[9px] uppercase tracking-wider px-2.5 py-1.5 rounded bg-[#E52222] text-white shadow-xl whitespace-nowrap max-w-[92%] truncate"
        >
          {errorRecorte}
        </div>
      )}

      {/* L5 §7 — PANTALLA COMPLETA: visor modal con F-ZOOM (SERIE 1
          e14-sync-visor §4 — COPIA del stage del lab): pinza 1×–6×
          anclada · pan con clamps · doble toque 2,5× · rueda · F-COMPARE
          manteniendo pulsado (si hay original) · chip % + RESTABLECER ·
          hint 6 s. Se conservan el role=dialog, el fondo bg-black/90 y
          Esc (efecto de arriba); el cierre por toque lo decide el
          ZoomableVisor (tap-fuera inmediato · tap sobre la imagen a 1×
          diferido 320 ms para no matar el doble toque). */}
      {visorAbierto && fotoVisible ? (
        <div
          role="dialog"
          aria-label="Foto del documento a pantalla completa"
          className="fixed inset-0 z-50 bg-black/90 animate-editor-enter"
        >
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
          <span className="pointer-events-none absolute top-3 inset-x-0 text-center font-mono text-[9px] tracking-[0.2em] text-gray-400 uppercase">
            Toca o ESC para cerrar
          </span>
        </div>
      ) : null}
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
 *  literal: w-5/6 h-5/6 rounded-md bg-blue-600/80 border-blue-400 + SVG
 *  rotate animate-spin). */
function BadgeRefresco({ size = 6 }: { size?: 5 | 6 }) {
  return (
    <span
      className={`${
        size === 6 ? "w-6 h-6" : "w-5 h-5"
      } rounded-md bg-blue-600/80 border border-blue-400 flex items-center justify-center shrink-0`}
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
      className={`w-full py-2.5 px-2 rounded-xl border font-mono font-bold text-[10px] leading-tight uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm tap-action transition-all text-center min-h-[36px] ${
        guardada
          ? "border-emerald-500/80 text-emerald-400 bg-emerald-500/10"
          : disabled
            ? "border-slate-700 bg-brand-surface text-slate-500 cursor-not-allowed"
            : "border-amber-500/80 bg-brand-surface text-amber-400 hover:bg-brand-surfacelight"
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
  // G4 (KIT e14-gate-v2): el selector enviarActa se retiró — la ÓPTIMA ya
  // no llega a REVISIÓN (se auto-envía al capturar y tras el recorte), y
  // el envío MANUAL solo existe para ADVERTENCIA vía REVISIÓN HUMANA.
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
          className="w-full bg-brand-green hover:bg-emerald-400 text-black font-extrabold text-[13px] py-3.5 px-6 rounded-2xl shadow-[0_2px_12px_rgba(0,230,118,0.25)] flex items-center justify-center gap-2 tap-action transition-all select-none"
        >
          <span className="tracking-wide uppercase font-mono font-bold">
            ESCANEAR PÁGINA {capturadas + 1} (DE {documentoEnCurso.esperadas})
          </span>
        </button>
        <div className="flex gap-2.5 w-full">
          <button
            type="button"
            onClick={repetirFoto}
            className="flex-1 min-w-0 py-2.5 px-2 rounded-xl bg-brand-surface border border-amber-500/80 hover:bg-brand-surfacelight text-amber-400 font-mono font-bold text-[10px] leading-tight uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm tap-action transition-all text-center"
          >
            <StitchRotateIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">REPETIR PÁGINA {capturadas}</span>
          </button>
          <button
            type="button"
            onClick={cancelarDocumento}
            className="flex-1 min-w-0 py-2.5 px-2 rounded-xl border border-slate-700 bg-[#090d12] font-mono font-bold text-[10px] leading-tight text-slate-300 hover:border-red-500/50 hover:text-[#E52222] uppercase tracking-wider flex items-center justify-center shadow-sm tap-action transition-colors text-center"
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
        className="w-full bg-brand-green hover:bg-emerald-400 text-black font-extrabold text-[13px] py-3.5 px-6 rounded-2xl shadow-[0_2px_12px_rgba(0,230,118,0.25)] flex items-center justify-center gap-2 tap-action transition-all select-none"
      >
        <span className="tracking-wide uppercase font-mono font-bold">
          SEGUIR ESCANEANDO
        </span>
      </button>
    );
  }

  if (status === "ENVIADA") {
    // Mock 6 §3.2.7: CTA verde «SEGUIR ESCANEANDO» (bg-brand-green,
    // texto NEGRO, glow verde, mono bold uppercase). El flujo es el
    // mismo de siempre: navega a escanear. Task 2-b (crítica VLM #2):
    // el CTA se calma VISUALMENTE (glow/padding/texto menores) — la
    // píldora de score ÓPTIMA pasa a ser lo primero que se lee; sigue
    // siendo la acción primaria funcional (mismo handler/primacía).
    return (
      <button
        type="button"
        onClick={() => navegar("escanear")}
        className="w-full bg-brand-green hover:bg-emerald-400 text-black font-extrabold text-[13px] py-3.5 px-6 rounded-2xl shadow-[0_2px_12px_rgba(0,230,118,0.25)] flex items-center justify-center gap-2 tap-action transition-all select-none"
      >
        <span className="tracking-wide uppercase font-mono font-bold">
          SEGUIR ESCANEANDO
        </span>
      </button>
    );
  }

  if (status === "ADVERTENCIA") {
    // Mock 4/5 (§2): CTA único ámbar «REPETIR FOTO» (outline ámbar mono);
    // con candado → par [REPETIR FOTO] + [REVISIÓN HUMANA surface].
    return puedeEscalar ? (
      <div className="flex gap-2.5 w-full">
        <button
          type="button"
          onClick={repetirFoto}
          className="flex-1 min-w-0 w-full py-2.5 px-2 rounded-xl bg-brand-surface border border-amber-500/80 hover:bg-brand-surfacelight text-amber-400 font-mono font-bold text-[10px] leading-tight uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm tap-action transition-all text-center"
        >
          <StitchRotateIcon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">REPETIR FOTO</span>
        </button>
        <BtnRevisionHumana onClick={escalarRevisionHumana} />
      </div>
    ) : (
      <div className="flex w-full">
        <button
          type="button"
          onClick={repetirFoto}
          className="w-full py-2.5 px-2 rounded-xl bg-brand-surface border border-amber-500/80 hover:bg-brand-surfacelight text-amber-400 font-mono font-bold text-[10px] leading-tight uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm tap-action transition-all text-center"
        >
          <StitchRotateIcon className="w-3.5 h-3.5 shrink-0" />
          <span>REPETIR FOTO</span>
        </button>
      </div>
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
              className="flex-1 min-w-0 bg-[#E52222] hover:bg-red-600 text-white font-black text-xs py-3.5 px-3 rounded-2xl shadow-[0_4px_20px_rgba(229,34,34,0.4)] flex items-center justify-center gap-2 tap-action transition-all uppercase tracking-wider leading-tight text-center"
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
              className="w-full bg-[#E52222] hover:bg-red-600 text-white font-black text-xs sm:text-sm py-4 px-4 rounded-2xl shadow-[0_4px_20px_rgba(229,34,34,0.4)] flex items-center justify-center gap-2.5 tap-action transition-all uppercase tracking-wider leading-tight text-center"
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
    // contingencia (intento ≥ max): VOLVER AL ESCÁNER. Re-vestidos
    // (surface/border — mismo orden/ancho, §2 última fila).
    if (acta.intento < acta.maxIntentos) {
      return (
        <div className="flex w-full">
          <PrimaryBtn
            variant="outline"
            onClick={repetirFoto}
            icon={<StitchRotateIcon className="w-3.5 h-3.5" />}
          >
            <span>REPETIR CAPTURA (FOTO MÁS NÍTIDA)</span>
          </PrimaryBtn>
        </div>
      );
    }
    return (
      <div className="flex w-full">
        <PrimaryBtn variant="outline" onClick={() => navegar("escanear")}>
          <span>VOLVER AL ESCÁNER</span>
        </PrimaryBtn>
      </div>
    );
  }

  return null;
}
