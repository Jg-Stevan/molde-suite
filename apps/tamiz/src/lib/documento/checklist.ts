/**
 * CHECK LIST VERIFICACIÓN — capa data-driven del panel desplegable de
 * REVISIÓN.
 *
 * PRIMER LADRILLO DEL APP UNIVERSAL: los grupos del checklist y sus reglas
 * viven en el MOLDE (campos obligatorios/opcionales y su veredicto), NO en la
 * UI. Agregar un documento nuevo (recibo de agua, forma, certificado) = crear
 * un molde; el panel de REVISIÓN no cambia una línea.
 *
 * Los grupos se construyen SOLO desde señales REALES que el motor ya produjo
 * (misma doctrina honesta del repo — nada inventado):
 *  · HUELLAS / FIRMAS      → acta.firmas (estado OK/TENUE/NO_DETECTADO).
 *  · CAMPOS OBLIGATORIOS   → evaluacionMolde.campos con obligatorio=true.
 *  · INTEGRIDAD DE IMAGEN  → diagnostico.gate (completa/fondo/votos/
 *                            procesadaVacia) + recortada/recorteLado.
 *  · CAMPOS VARIABLES      → campos NO obligatorios del molde.
 *
 * ESTADOS por item: ok (verde) · alerta (ámbar — lectura parcial o señal
 * que no bloquea) · fallo (rojo — dato obligatorio ausente o corte).
 * El CONTADOR global [pasados/total] se pinta con el TONO DEL GATE
 * (RECHAZADA→crit · ADVERTENCIA/EN_RH→warn · resto→ok), como el mock.
 */

import type { Documento, ResumenMoldeCampo } from "@molde-suite/scanner-core/dominio/types";

/** Estado de UN item del checklist (semáforo del mock). */
export type EstadoChecklist = "ok" | "alerta" | "fallo";

/** Tono de color (mismo vocabulario de primitives.tsx: ok/warn/crit). */
export type TonoChecklist = "ok" | "warn" | "crit";

export interface ItemChecklist {
  id: string;
  etiqueta: string;
  /** Texto mono del detalle (p. ej. «Margen inferior izquierdo: corte detectado»). */
  detalle: string | null;
  estado: EstadoChecklist;
  /** §5 (plan cierre 2 agentes) — confianza de lectura 0-1 del motor
   *  (null = el OCR no reportó). Presente SOLO en filas del motor universal;
   *  el panel la muestra junto al valor («conf 87%»). */
  conf?: number | null;
  /** RONDA #37 (F1.4): línea FORENSE de la fila — qué posición se usó, con qué
   *  evidencia y qué midió el motor (`fuente`, `tinta/umbral`, `caja`, `negro`).
   *  Presente SOLO en filas del molde: es lo que el dueño leía en Studio y en
   *  Tamiz estaba ciego (el informe de auditoría tuvo que reconstruirlo por
   *  CDP). `null` = no hay nada que decir, la fila se ve como siempre. */
  forense?: string | null;
}

export interface GrupoChecklist {
  id: string;
  titulo: string;
  items: ItemChecklist[];
}

export interface PlantillaChecklist {
  id: string;
  nombre: string;
  grupos: GrupoChecklist[];
}

/** Definición de PLANTILLA — el punto de extensión del app universal. */
export interface DefinicionPlantilla {
  id: string;
  nombre: string;
  construir: (acta: Documento) => PlantillaChecklist;
}

/** recorteLado/ladoEsquina → nombre legible (kit identificacion-codigo-v1). */
const NOMBRE_LADO: Record<string, string> = {
  "sup-izq": "superior izquierdo",
  "sup-der": "superior derecho",
  "inf-izq": "inferior izquierdo",
  "inf-der": "inferior derecho",
  // Lados que nombra la GEOMETRÍA del arnés (plan 2026-12-04 §C).
  superior: "superior",
  inferior: "inferior",
  izquierdo: "izquierdo",
  derecho: "derecho",
};

function itemOk(id: string, etiqueta: string, detalle: string): ItemChecklist {
  return { id, etiqueta, detalle, estado: "ok" };
}
function itemAlerta(id: string, etiqueta: string, detalle: string): ItemChecklist {
  return { id, etiqueta, detalle, estado: "alerta" };
}
function itemFallo(id: string, etiqueta: string, detalle: string): ItemChecklist {
  return { id, etiqueta, detalle, estado: "fallo" };
}

/** G1 del mock — las marcas físicas que el molde exige en el papel.
 *  `acta.firmas` (ActaFirma — OK/TENUE/NO_DETECTADO). */
function grupoFirmas(acta: Documento): GrupoChecklist | null {
  // Guarda defensiva: fixtures/actas parciales pueden venir sin `firmas`.
  if (!acta.firmas?.length) return null;
  const items = acta.firmas.map((f, i) => {
    const bruto = f.nombre && f.nombre !== "—" ? f.nombre : null;
    const etiqueta = bruto ?? `Firma ${i + 1}`;
    if (f.estado === "OK") return itemOk(`firma-${i}`, etiqueta, "Presente");
    if (f.estado === "TENUE") return itemAlerta(`firma-${i}`, etiqueta, "Tenue / baja nitidez");
    return itemFallo(`firma-${i}`, etiqueta, "No detectado");
  });
  return { id: "huellas", titulo: "Huellas / Firmas", items };
}

/** Estado del checklist para una fila del molde. El motor ya clasificó:
 *  `ok` → verde; `requiere_revision`/`firma_pendiente` → ámbar (lectura
 *  parcial, no concluyente); `no_encontrado` → rojo. */
function estadoDeCampo(c: ResumenMoldeCampo): EstadoChecklist {
  if (c.estado === "ok") return "ok";
  if (c.estado === "no_encontrado") return "fallo";
  return "alerta";
}

function itemDeCampo(c: ResumenMoldeCampo): ItemChecklist {
  const estado = estadoDeCampo(c);
  const detalle =
    typeof c.valor === "string" && c.valor.trim() !== ""
      ? c.valor
      : c.valor === true
        ? "Presente"
        : estado === "fallo"
          ? "No encontrado"
          : "Sin lectura segura";
  return {
    id: c.id,
    etiqueta: c.etiqueta,
    detalle,
    estado,
    conf: c.conf,
    forense: c.banderas?.length ? c.banderas.join(" · ") : null,
  };
}

/** G2 del mock — datos que el molde EXIGE leer (su ausencia bloquea). */
function grupoObligatorios(acta: Documento): GrupoChecklist | null {
  const campos = (acta.evaluacionMolde?.campos ?? []).filter((c) => c.obligatorio);
  if (!campos.length) return null;
  return { id: "obligatorios", titulo: "Campos Obligatorios", items: campos.map(itemDeCampo) };
}

/** G3 del mock — integridad FÍSICA del papel y de la foto procesada. */
function grupoIntegridad(acta: Documento): GrupoChecklist {
  const d = acta.diagnostico;
  const items: ItemChecklist[] = [];

  // Recorte DEMOSTRADO POR LA GEOMETRÍA (plan 2026-12-04 §C): la caja de una firma,
  // proyectada con las anclas leídas en ESTA foto, pide hoja que la foto no
  // contiene. Manda sobre el «bordes dentro del cuadro» del gate porque ese detector
  // mira tinta en el filo; acá lo que falta es papel donde debía estar la tinta.
  const cortadaPorArn = (acta.evaluacionMolde?.campos ?? []).filter((c) =>
    c.banderas?.includes("recorte_fuera_de_encuadre"),
  );
  if (cortadaPorArn.length) {
    const lados = acta.evaluacionMolde?.geometria?.recorte?.lados ?? [];
    const nombres = [...new Set(lados.map((l) => NOMBRE_LADO[l] ?? l))];
    items.push(
      itemFallo(
        "papel",
        "Papel completo",
        nombres.length
          ? `Hoja cortada · ${nombres.join(" · ")} fuera del encuadre`
          : "Hoja cortada · la zona de firma no cabe en el encuadre",
      ),
    );
  } else if (d) {
    items.push(
      d.gate.completa
        ? itemOk("papel", "Papel completo", "Bordes dentro del cuadro")
        : itemFallo("papel", "Papel completo", "Papel cortado por el encuadre"),
    );
  } else if (acta.rechazo?.tipo === "INCOMPLETA") {
    items.push(itemFallo("papel", "Papel completo", "Papel cortado por el encuadre"));
  } else {
    items.push(itemOk("papel", "Papel completo", "Sin sospecha de corte"));
  }

  // Corte de contenido (kit actas-vivas-paginas-v1 / esquinas fiduciales).
  if (acta.recortada) {
    const lado = acta.recorteLado ?? d?.gate.ladoEsquina ?? null;
    const nombre = lado ? (NOMBRE_LADO[lado] ?? lado) : null;
    items.push(
      itemFallo(
        "corte",
        "Margen sin corte",
        nombre ? `Margen ${nombre}: corte detectado` : "Corte de contenido detectado",
      ),
    );
  } else {
    items.push(itemOk("corte", "Margen sin corte", "Sin corte detectado"));
  }

  // Señales que SOLO el diagnóstico real trae (SIM no lo lleva — §9.2).
  if (d) {
    items.push(
      d.gate.fondo
        ? itemAlerta("fondo", "Fondo / sombra", "Fondo incluido en el recorte")
        : itemOk("fondo", "Fondo / sombra", "Limpio"),
    );

    if (!d.gate.votos.skipPag2) {
      items.push(
        d.gate.votos.ok
          ? itemOk(
              "votos",
              "Zona de contenido",
              d.gate.votos.densidadPct != null
                ? `Tinta ${Math.round(d.gate.votos.densidadPct)}%`
                : "Tinta presente",
            )
          : itemFallo("votos", "Zona de contenido", "Sin tinta en la zona de contenido"),
      );
    }

    if (acta.procesadaVacia === true) {
      items.push(itemFallo("tinta-foto", "Tinta de la foto", "Procesada sin tinta suficiente"));
    } else {
      items.push(itemOk("tinta-foto", "Tinta de la foto", "Tinta suficiente"));
    }
  } else if (acta.procesadaVacia === true) {
    items.push(itemFallo("tinta-foto", "Tinta de la foto", "Procesada sin tinta suficiente"));
  }

  return { id: "integridad", titulo: "Integridad de Imagen", items };
}

/** G4 del mock — lectura OCR display de los campos VARIABLES del molde
 *  (informativa: no bloquean el gate — ausencia = ámbar, jamás rojo). */
function grupoVariables(acta: Documento): GrupoChecklist | null {
  const campos = (acta.evaluacionMolde?.campos ?? []).filter((c) => !c.obligatorio);
  if (!campos.length) return null;
  const items = campos.map((c) => {
    const item = itemDeCampo(c);
    return { ...item, estado: item.estado === "fallo" ? ("alerta" as const) : item.estado };
  });
  return { id: "variables", titulo: "Campos Variables", items };
}

/** PLANTILLA ACTIVA — cualquier documento cuyo molde esté identificado. */
export const PLANTILLA_DOCUMENTO: DefinicionPlantilla = {
  id: "documento",
  nombre: "DOCUMENTO",
  construir: (acta) => ({
    id: "documento",
    nombre: "DOCUMENTO",
    grupos: [
      grupoFirmas(acta),
      grupoObligatorios(acta),
      grupoIntegridad(acta),
      grupoVariables(acta),
    ].filter((g): g is GrupoChecklist => g != null && g.items.length > 0),
  }),
};

/** Construye el checklist del acta según la plantilla (default: DOCUMENTO). */
export function construirChecklist(
  acta: Documento,
  plantilla: DefinicionPlantilla = PLANTILLA_DOCUMENTO,
): PlantillaChecklist {
  return plantilla.construir(acta);
}

/** Contador [pasados/total] de un grupo (header del grupo en el mock). */
export function conteoDeGrupo(g: GrupoChecklist): { pasados: number; total: number } {
  const total = g.items.length;
  const pasados = g.items.filter((it) => it.estado === "ok").length;
  return { pasados, total };
}

/** Contador global [pasados/total] (header del panel en el mock). */
export function resumenDe(pl: PlantillaChecklist): { pasados: number; total: number } {
  const total = pl.grupos.reduce((acc, g) => acc + g.items.length, 0);
  const pasados = pl.grupos.reduce(
    (acc, g) => acc + g.items.filter((it) => it.estado === "ok").length,
    0,
  );
  return { pasados, total };
}

/** Tono de color del GRUPO: fallo→crit · alerta→warn · todo ok→ok. */
export function tonoDeGrupo(g: GrupoChecklist): TonoChecklist {
  if (g.items.some((it) => it.estado === "fallo")) return "crit";
  if (g.items.some((it) => it.estado === "alerta")) return "warn";
  return "ok";
}

/** Tono del contador GLOBAL — el del GATE (mock: el semáforo del desenlace). */
export function tonoDeStatus(status: Documento["status"]): TonoChecklist {
  if (status === "DOCUMENTO_NO_RECONOCIDO") return "crit";
  if (status === "DATOS_FALTANTES") return "warn";
  return "ok";
}
