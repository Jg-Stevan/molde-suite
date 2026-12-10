// Guía de renglón (r16): reubicar VERTICALMENTE la caja de lectura de un campo de
// texto usando los renglones impresos del papel (vía de palabras OCR), siguiendo el
// precedente del ancla local de tinta (`ancla-local.ts`): la impresión del papel da
// testigo de la caja, se publica como PROCEDENCIA con `recorteDelta`, y NUNCA afirma
// un `ok` (regla 7) ni rechaza por coordenadas (regla 3).
//
// Dos piezas puras, compartidas por el motor (`universal-engine.ts`) y los arneses
// (`puntaje-fotos.ts`, `verificar-impresos.ts`) — K3: una sola verdad, sin deriva en
// el diff on/off del gate:
//   · `guiaRenglon` — mueve SOLO la `y` de un rect a la banda de renglón impresa más
//     próxima (x/w/h del molde se conservan). Reutiliza `renglonesDeLineas` de
//     `tabla-detect.ts`: las COLUMNAS no viajan aquí (r15 midió su fallo estructural
//     1/2/4; solo los renglones coinciden con las reglas impresas).
//   · `zonasDeGrupo` — zona del grupo («Datos del comprador») anclada por la mediana
//     del desplazamiento de sus miembros con ancla encontrada (K1: exige consistencia).

import type { LineaOcr } from './ocr-tipos';
import type { CampoUniversal, RectNorm } from './universal-types';
import { renglonesDeLineas } from './tabla-detect';
import { ANCLA_INSIGNIA, RECORTE_INCOHERENCIA } from './ancla-local';

/** Lo que la guía puede devolver. `sin_renglon` = cero líneas en la zona;
    `incoherente` = hay líneas pero no banda única, o el delta no es creíble (K2/I7). */
export type EstadoGuiaRenglon = 'confirmado' | 'guiado' | 'incoherente' | 'sin_renglon';

export interface ResultadoGuiaRenglon {
  estado: EstadoGuiaRenglon;
  /** Rect resultante: `guiado` trae la `y` movida; el resto lo devuelve intacto. */
  rect: RectNorm;
  /** |Δy| aplicado (o el delta candidato si no se movió). 0 en `sin_renglon`. */
  delta: number;
  /** Banda de renglón elegida (normalizada, x:0 w:1) — solo diagnóstico/diff. */
  banda?: RectNorm;
}

/** Mínimo solape de una segunda banda para seguir llamando «única» a la primera
    (evita empates entre filas vecinas). K2: si no se cumple, `incoherente`. */
const UNICA_RATIO = 1.5;
/** Expansión vertical de la zona del grupo (fracción de página). */
const EXPANSION_ZONA = 0.02;
/** Un grupo más alto que esto es demasiado disperso para guiar (ambigüedad). */
const ZONA_GRUPO_MAX_H = 0.4;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

function mediana(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Caja DECLARADA de un campo (huella de la plantilla): `ancla.rect` + `zona`, la
    misma composición que `aplicarOffset` de `resolverRectCampo` (universal-engine.ts).
    Duplicada a propósito acotado: `zonasDeGrupo` necesita la huella de la plantilla
    (no la medida) para poder trasladarla por el desplazamiento del ancla. */
function cajaDeclarada(c: CampoUniversal): RectNorm | null {
  if (c.estrategia === 'zona_fija') return c.zona ? { ...c.zona } : null;
  if (!c.ancla?.rect || !c.zona) return null;
  return {
    x: c.x_absoluto ? c.zona.x : c.ancla.rect.x + c.zona.x,
    y: c.ancla.rect.y + c.zona.y,
    w: c.zona.w,
    h: c.zona.h,
  };
}

/** Resultado de resolución que `zonasDeGrupo` consume (estructural, para no
    importar `universal-engine` y crear ciclo). `RectResuelto` lo satisface. */
export interface ResueltoParaZona {
  rect: RectNorm;
  fuente: string;
  ancla_encontrada: boolean;
}

/** Zona del grupo en el papel, anclada por la mediana del desplazamiento de sus
    miembros con ancla encontrada. K1: guía solo si ≥2 miembros anclados, o 1 con
    |Δ| ≤ RECORTE_INCOHERENCIA; si no, el grupo NO entra al Map (no se adivina).
    Todo en coordenadas normalizadas (0–1): no necesita `dims`. */
export function zonasDeGrupo(
  campos: CampoUniversal[],
  resolver: (c: CampoUniversal) => ResueltoParaZona | null,
): Map<string, RectNorm> {
  const map = new Map<string, RectNorm>();
  const porGrupo = new Map<string, CampoUniversal[]>();
  for (const c of campos) {
    // Solo texto impreso, no HTR, con huella de plantilla declarada.
    if (!c.grupo || c.tipo !== 'texto' || c.htr) continue;
    if (cajaDeclarada(c) === null) continue;
    const arr = porGrupo.get(c.grupo) ?? [];
    arr.push(c);
    porGrupo.set(c.grupo, arr);
  }

  for (const [grupo, miembros] of porGrupo) {
    if (miembros.length < 2) continue; // grupo declarativo: el motor no opina
    const declaradas = miembros.map(cajaDeclarada) as RectNorm[];

    // Desplazamiento de cada miembro anclado = caja medida − caja declarada.
    const desplazamientos: { dx: number; dy: number }[] = [];
    for (let i = 0; i < miembros.length; i++) {
      const res = resolver(miembros[i]);
      if (res && res.ancla_encontrada && (res.fuente === 'ancla' || res.fuente === 'respaldo')) {
        const d = declaradas[i];
        desplazamientos.push({ dx: res.rect.x - d.x, dy: res.rect.y - d.y });
      }
    }

    let medDx: number;
    let medDy: number;
    if (desplazamientos.length >= 2) {
      // K1(a): ≥2 votos → mediana (robusta a un outlier).
      medDx = mediana(desplazamientos.map((d) => d.dx));
      medDy = mediana(desplazamientos.map((d) => d.dy));
    } else if (desplazamientos.length === 1) {
      // K1(b): voto único, más débil (sin contra-testigo). Se exige que el
      // desplazamiento no sea una locura; si lo es, no se adivina la zona.
      const d = desplazamientos[0];
      if (Math.max(Math.abs(d.dx), Math.abs(d.dy)) > RECORTE_INCOHERENCIA) continue;
      medDx = d.dx;
      medDy = d.dy;
    } else {
      continue; // ningún miembro anclado: sin guía
    }

    // Unión de las cajas declaradas, trasladada por el desplazamiento del ancla.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const d of declaradas) {
      minX = Math.min(minX, d.x + medDx);
      minY = Math.min(minY, d.y + medDy);
      maxX = Math.max(maxX, d.x + medDx + d.w);
      maxY = Math.max(maxY, d.y + medDy + d.h);
    }
    const x = clamp01(minX);
    const y = clamp01(minY - EXPANSION_ZONA);
    const w = clamp01(maxX) - x;
    const h = clamp01(maxY + EXPANSION_ZONA) - y;
    if (w <= 0 || h <= 0 || h > ZONA_GRUPO_MAX_H) continue; // disperso/inválido
    map.set(grupo, { x, y, w, h });
  }
  return map;
}

/** Mueve SOLO la `y` de `rect` a la banda de renglón impresa más próxima.
    x/w/h se conservan. La geometría no afirma un `ok`: el motor decide seguir con
    `ancla_no_encontrada` (regla 7) y el valor sigue sujeto a patrón/confianza. */
export function guiaRenglon(e: {
  lineas: LineaOcr[];
  zona: RectNorm;
  dims: { w: number; h: number };
  rect: RectNorm;
  maxDesplazamiento?: number;
}): ResultadoGuiaRenglon {
  const { lineas, zona, dims, rect } = e;

  // 1) Líneas cuyo centro cae dentro de la zona (mismo criterio que detectarTabla).
  const dentro = lineas.filter((l) => {
    const cx = (l.bbox[0] + l.bbox[2]) / 2;
    const cy = (l.bbox[1] + l.bbox[3]) / 2;
    return (
      cx >= zona.x * dims.w &&
      cx <= (zona.x + zona.w) * dims.w &&
      cy >= zona.y * dims.h &&
      cy <= (zona.y + zona.h) * dims.h
    );
  });
  if (dentro.length < 1) return { estado: 'sin_renglon', rect, delta: 0 };

  // 2) Bandas de renglón (px → normalizado) con el mismo margen ±15 % del alto
  //    que la celda de `tabla-detect` (D2): la banda cubre ascendentes/descendentes.
  const { grupos } = renglonesDeLineas(dentro);
  const bandas = grupos.map((g) => {
    const y0 = Math.min(...g.map((x) => x.bbox[1]));
    const y1 = Math.max(...g.map((x) => x.bbox[3]));
    const margen = 0.15 * (y1 - y0);
    return {
      y0: (y0 - margen) / dims.h,
      h: (y1 - y0 + 2 * margen) / dims.h,
      cy: (y0 + y1) / 2 / dims.h,
    };
  });

  // 3) Banda más próxima al centro-y del rect; única (segunda ≥1,5× más lejos).
  const centroRect = rect.y + rect.h / 2;
  const ordenadas = bandas
    .map((b) => ({ b, d: Math.abs(b.cy - centroRect) }))
    .sort((a, z) => a.d - z.d);
  const mejor = ordenadas[0];
  const segunda = ordenadas[1];

  // K2: hay líneas pero no banda única → incoherente (no se mueve).
  if (segunda && segunda.d < UNICA_RATIO * mejor.d) {
    return { estado: 'incoherente', rect, delta: 0, banda: norm(mejor.b) };
  }

  // Tope de desplazamiento: 1,2× el alto de la banda, acotado [0,02 · 0,08].
  const maxDesp = e.maxDesplazamiento ?? Math.min(0.08, Math.max(0.02, 1.2 * mejor.b.h));
  if (mejor.d > maxDesp) return { estado: 'incoherente', rect, delta: 0, banda: norm(mejor.b) };

  // Movimiento: centro de la banda − h/2, acotado a [0, 1−h] para que la caja
  // entera quede dentro de la página; x/w/h intactos.
  const yMax = Math.max(0, 1 - rect.h);
  const y = Math.min(yMax, Math.max(0, mejor.b.cy - rect.h / 2));
  const delta = Math.abs(y - rect.y);
  const banda = norm(mejor.b);

  if (delta < ANCLA_INSIGNIA) return { estado: 'confirmado', rect, delta, banda };
  if (delta > RECORTE_INCOHERENCIA) return { estado: 'incoherente', rect, delta, banda };
  return { estado: 'guiado', rect: { x: rect.x, y, w: rect.w, h: rect.h }, delta, banda };
}

function norm(b: { y0: number; h: number }): RectNorm {
  return { x: 0, y: clamp01(b.y0), w: 1, h: clamp01(b.h) };
}