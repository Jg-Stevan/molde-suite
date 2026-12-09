// Presentación forense del resultado del motor (ronda #37): las reglas de CÓMO se
// muestra una corrida —qué veredicto le toca, qué caja se pinta, qué dicen los chips—
// vivían solo en Molde Studio, así que Tamiz no podía decir lo mismo sobre la misma
// hoja. Se trasladan aquí SIN tocar una aserción: son puras de módulo y no dependen de
// React ni de iconos, así que las dos apps las comparten. Lo que sí queda por app es lo
// estético: `COLOR_VEREDICTO`, `PruebaDetalle` y `detalleObligatorio` (clases CSS e
// iconos de lucide) siguen en cada `verificacion-veredictos.ts`.
import { PISO_NO_PAPEL } from './imageproc';
import { nuncaOk } from './veredicto-campo';
import {
  type EncuadrePagina,
  type MotivoDocumento,
  type RectNorm,
  type ResultadoCampoUniversal,
  type ResultadoUniversal,
} from './universal-types';

export type Veredicto = 'ok' | 'tenue' | 'ausente';

/**
 * LO MÍNIMO que la presentación necesita saber de un campo. Es un subconjunto
 * estructural de `ResultadoCampoUniversal` (lo que devuelve el motor) y a la vez lo
 * que publica el acta (`ResumenMoldeCampo`): así la MISMA regla del dueño se aplica
 * en Studio sobre la corrida viva y en Tamiz sobre el acta persistida, SIN cast.
 *
 * Existe precisamente porque el cast era el agujero: `fuente:'tinta'` se perdió en la
 * proyección del puente (ronda #36, defecto 2) y nadie se dio cuenta hasta medir por
 * CDP. Aquí el tipo de entrada dice qué se lee, y lo que no está en la lista no
 * puede sustentar ni una caja ni un color.
 */
export type CampoPintable = {
  tipo: ResultadoCampoUniversal['tipo'];
  estado: ResultadoCampoUniversal['estado'];
  /** Banderas del motor; ausentes = corrida anterior a la salida diagnosticable. */
  banderas?: readonly string[] | null;
  fuente?: ResultadoCampoUniversal['fuente'];
  rect?: RectNorm | null;
  rect_muestra?: RectNorm | null;
  aproximada?: boolean;
  ratio?: number | null;
  ratio_rect?: number | null;
  negro_rect?: number | null;
  /** Ronda #35 — negro crudo de la banda medida: la cifra de la guarda de fondo. */
  negro_banda?: number | null;
  crop?: string | null;
};

/** Banderas siempre legibles: el acta puede venir de una corrida vieja. */
const sinBanderas: readonly string[] = [];

export function veredictoDe(c: CampoPintable): Veredicto {
  // G-5: criterio ÚNICO en todas las vistas — ok_count del motor = estado 'ok'.
  // 'requiere_revision' (umbral al borde, conf baja en obligatorio, HTR o
  // validación aritmética fallida) se muestra como Tenue: hay lectura pero
  // un humano debe confirmarla.
  if (c.estado === 'no_encontrado') return 'ausente';
  // Regla del dueño (2026-11-30): «si un campo de firma no tiene trazo se marca en
  // ROJO (indicando que falta la firma)». `firma_pendiente` es justo eso: ancla
  // ubicada, caja dibujada, CERO tinta. Sin esta línea caía en la rama verde de
  // `tipo:'firma'` y la tarjeta decía «TRAZO VÁLIDO» sobre un papel en blanco.
  if (c.estado === 'firma_pendiente') return 'ausente';
  if (c.estado === 'requiere_revision') return 'tenue';
  const banderas = c.banderas ?? sinBanderas;
  // Regla 2 desde el paquete (rama de limpieza, H-1): ningún `ok` con bandera de
  // no-lectura puede pintarse verde. Antes esta vista miraba solo dos banderas
  // (`umbral_al_borde`, `zona_vacia`), así que la tarjeta prometía lo que el
  // predicado ya negaba.
  if (nuncaOk(c)) return 'tenue';
  if (banderas.includes('umbral_al_borde') || banderas.includes('zona_vacia')) return 'tenue';
  return 'ok';
}

/** Regla del dueño (2026-11-30): una caja SOLO se pinta si su posición salió de
 *  evidencia REAL de esta imagen — el ancla leída por OCR, un hermano del rótulo
 *  proyectado con soporte geométrico, la zona que el molde declara fija a
 *  propósito, o el TRAZO MEDIDO por el detector de rúbrica (`fuente:'tinta'`). Lo
 *  que NO se pinta nunca es la posición de PLANTILLA de un campo cuyo ancla no
 *  apareció (`fuente: 'referencia'`) ni una proyección del arnés que no llegó a
 *  reubicar: tapa datos erróneos y finge una verificación que no existe. El campo
 *  sigue en la lista, con su estado y su motivo. */
export function ubicacionVerificada(c: CampoPintable): boolean {
  if (c.fuente === 'ancla' || c.fuente === 'respaldo' || c.fuente === 'fija') return true;
  // Rúbrica por tinta: la caja es el bbox del clúster de trazo, medido sobre el
  // B/W de ESTA página. Plan §3: `ubicacionVerificada` acepta `fuente:'tinta'`.
  if (c.fuente === 'tinta') return true;
  const banderas = c.banderas ?? sinBanderas;
  return (
    c.fuente === 'arnes' &&
    (banderas.includes('zona_proyectada') ||
      banderas.includes('rotulo_hermanado') ||
      // 2026-12-09: el recuadro impreso del papel CAE sobre la caja resuelta por el
      // arnés. La posición tiene testigo de ESTA foto, así que se pinta — y es lo que
      // permite sentenciar «falta la firma» en vez de dejar el campo sin medir.
      banderas.includes('recorte_confirmado_por_papel') ||
      banderas.includes('recorte_guiado_por_regla') ||
      banderas.includes('recorte_guiado_por_caja'))
  );
}

/** Insignia de la UBICACIÓN (tabla de 2026-11-30): `aproximada` = el rect viene de la
 *  plantilla (ni ancla localizada ni trazo medido) y su confianza está topada a 0,6.
 *  NO es una caja pintada — `ubicacionVerificada` sigue diciendo que no — es la
 *  etiqueta honesta de la tarjeta. `null` = la posición es verificada o no hay rect. */
export function insigniaUbicacion(c: CampoPintable): string | null {
  if (c.aproximada) return 'UBICACIÓN APROXIMADA';
  if (c.fuente === 'tinta') return 'UBICACIÓN: RÚBRICA MEDIDA';
  return null;
}

/**
 * CAJA que se dibuja en el visor forense. Es `rect_muestra` cuando el motor reencuadró el
 * recorte por el encuadre de la hoja (ronda #33) — así la caja coincide con el crop que se
 * enseña en la tarjeta — y `rect` en cualquier otro caso. `null` = NO se pinta nada: la
 * regla del dueño sigue mandando (la plantilla de un campo sin ancla localizada jamás se
 * dibuja; el texto conserva su caja porque es la fila que hay que ir a mirar).
 */
export function cajaPintada(c: CampoPintable): RectNorm | null {
  const base = c.rect_muestra ?? c.rect ?? null;
  if (!base) return null;
  return c.tipo === 'texto' || ubicacionVerificada(c) ? base : null;
}

/** Mismo tope que el motor para MOVER el recorte (`ENCUADRE_INSIGNIA_MIN`): lo que el
 *  chip explica es exactamente lo que cambió, ni más ni menos. */
export const ENCUADRE_CHIP_MIN = 0.08;

/**
 * Texto del chip de ENCUADRE (ronda #33): «×0.86 · la hoja ocupa 86 % del encuadre».
 * El factor es la media geométrica de los dos ejes — lo que el dueño percibe es cuánto
 * papel hay en el marco, no dos números. `null` = señal ausente o diferencia ≤ 8 %:
 * sin encuadre que justificar, la tarjeta no dice nada (silencio, no un «×1.00»).
 */
export function chipEncuadre(e: EncuadrePagina | null | undefined): string | null {
  if (!e || !Number.isFinite(e.ex) || !Number.isFinite(e.ey)) return null;
  if (e.ex <= 0 || e.ey <= 0) return null;
  if (Math.abs(e.ex - 1) <= ENCUADRE_CHIP_MIN && Math.abs(e.ey - 1) <= ENCUADRE_CHIP_MIN) {
    return null;
  }
  // El afín del arnés puede escalar distinto por eje; entonces un solo número mentiría.
  if (Math.abs(e.ex - e.ey) > ENCUADRE_CHIP_MIN) {
    return `×${e.ex.toFixed(2)}/×${e.ey.toFixed(2)} · el recorte se escaló distinto por eje`;
  }
  const k = Math.sqrt(e.ex * e.ey);
  return `×${k.toFixed(2)} · la hoja ocupa ${Math.round(k * 100)} % del encuadre`;
}

/** La FRASE del motivo, separada del envoltorio para que Tamiz pueda armarla
 *  desde el acta (`geometria.motivo`), que es la MISMA forma y no el
 *  `ResultadoUniversal` vivo. Una sola redacción para las dos apps. */
export function rotuloDesdeMotivo(m: MotivoDocumento | null | undefined): string | null {
  if (!m || !m.paginas.length) return null;
  const buscadas = m.buscadas.slice(0, 6).join(' · ') || 'ningún rótulo declarado';
  const mas = m.buscadas.length > 6 ? ` (+${m.buscadas.length - 6})` : '';
  return (
    `DOCUMENTO NO RECONOCIDO — ninguna ancla del molde apareció en la ` +
    `página ${m.paginas.join(', ')} · buscaba: ${buscadas}${mas} · ` +
    `anclas leídas: ${m.anclas_lectoras.encontradas}/${m.anclas_lectoras.declaradas}`
  );
}

/** Frande de Verificación (plan §4): convierte un «score 0 · 9 campos sin lectura»
 *  mudo en la frase que el dueño quiere leer, con QUÉ se buscaba y cuántas anclas
 *  se leyeron. `null` = el documento sí se identificó (no hay que decir nada). */
export function rotuloDocumentoNoIdentificado(res: ResultadoUniversal): string | null {
  return rotuloDesdeMotivo(res.motivo);
}

/** Porcentaje legible de una densidad: `—` cuando no hay número (jamás NaN). */
export function pct(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—';
}

/**
 * Diferencia caja-completa menos recorte-descontado, CON SIGNO. `inkRatio` es densidad,
 * no suma: cuando la caja ya está trazada, ensancharla diluye y el delta es NEGATIVO.
 * Mostrar `0.0%` en ese caso (como hacía el `Math.max(0, …)` de la ronda #34) borraba
 * justo la señal que hay que leer: un delta negativo dice que la tinta es real.
 */
export function deltaMedicion(
  caja: number | null | undefined,
  recorte: number | null | undefined,
): string {
  if (typeof caja !== 'number' || typeof recorte !== 'number') return '—';
  if (!Number.isFinite(caja) || !Number.isFinite(recorte)) return '—';
  const d = caja - recorte;
  return `${d < 0 ? '−' : '+'}${(Math.abs(d) * 100).toFixed(1)}%`;
}

/**
 * ¿Se enseña el recorte B/W en la tarjeta? (ronda #34, decisión del dueño: «dejemos que
 * se muestre en rojo cuando no se identifica una firma PERO que muestre el recorte con el
 * filtro, para validar y ver que no hay firma donde está recortando»).
 *
 * ROJO + RECORTE no es una contradicción: el color es el VEREDICTO y la imagen es la
 * PRUEBA. La ventana nueva son las firmas ausentes (`firma_pendiente` / `no_encontrado`
 * / `requiere_revision` con `firma_dudosa`); todo lo demás conserva la regla histórica.
 */
export function recorteVisible(c: CampoPintable | null | undefined): boolean {
  if (!c?.crop) return false;
  if (c.tipo === 'firma' && veredictoDe(c) === 'ausente') return true;
  return veredictoDe(c) !== 'ausente';
}

/**
 * Filas de la MEDICIÓN INFORMATIVA del recuadro completo (ronda #34): `ratio_rect` = la
 * misma cadena de filtros de `Densidad Tinta` pero sin descontar la franja del rótulo, y
 * `negro_rect` = fracción de píxeles oscuros crudos. Son DIAGNÓSTICO — el veredicto sigue
 * mirando `ratio` contra el umbral. `[]` = corrida anterior a la ronda (claves ausentes)
 * o campo que no es firma: la tarjeta no inventa números.
 */
export function filasMedicionBruta(
  c: CampoPintable | null | undefined,
): { etiqueta: string; valor: string; nota: string }[] {
  if (!c || c.tipo !== 'firma') return [];
  const filas: { etiqueta: string; valor: string; nota: string }[] = [];
  if (typeof c.ratio_rect === 'number') {
    filas.push({
      etiqueta: 'Caja completa',
      valor: pct(c.ratio_rect),
      nota: `Mismos filtros, sin descontar el rótulo · delta ${deltaMedicion(c.ratio_rect, c.ratio)}`,
    });
  }
  if (typeof c.negro_rect === 'number') {
    filas.push({
      etiqueta: 'Negro crudo',
      valor: pct(c.negro_rect),
      nota: 'Píxeles < 128, sin umbral adaptativo ni filtro de líneas',
    });
  }
  if (typeof c.negro_banda === 'number') {
    filas.push({
      etiqueta: 'Fondo de la banda',
      valor: pct(c.negro_banda),
      nota:
        c.negro_banda > PISO_NO_PAPEL
          ? `Píxeles < 128 de la zona medida · sobre ${pct(PISO_NO_PAPEL)} el fondo no es papel: la caja no afirma firma`
          : `Píxeles < 128 de la zona medida · bajo ${pct(PISO_NO_PAPEL)}, fondo papelero`,
    });
  }
  return filas;
}

/** Nombre legible de cada lado declarado por la señal de recorte (plan §2). Las dos
 *  fuentes son distintas y complementarias: `esquinasDeActa` (tinta tocando la
 *  esquina) y `papelPorLado` (papel hasta el filo del encuadre). */
export const LADO_LEIBLE: Record<string, string> = {
  'cuadro-superior': 'cabeza',
  'cuadro-inferior': 'pie',
  'cuadro-izquierdo': 'margen izquierdo',
  'cuadro-derecho': 'margen derecho',
  'sup-izq': 'esquina superior izquierda',
  'sup-der': 'esquina superior derecha',
  'inf-izq': 'esquina inferior izquierda',
  'inf-der': 'esquina inferior derecha',
  // Lados nombrados por la GEOMETRÍA del arnés (plan 2026-12-04 §C): la caja de una
  // firma pide hoja que la foto no contiene.
  superior: 'cabeza',
  inferior: 'pie',
  izquierdo: 'margen izquierdo',
  derecho: 'margen derecho',
};

/** Línea de diagnóstico del RECORTE (plan §2): «pie fuera de encuadre · …». `null` =
 *  señal ausente (corrida sin huella) u hoja completa: no se dice nada. */
export function rotuloRecorte(lados: readonly string[] | null | undefined): string | null {
  if (!lados || !lados.length) return null;
  const unicos = [...new Set(lados.map((l) => LADO_LEIBLE[l] ?? l))];
  return `${unicos.join(' · ')} fuera de encuadre`;
}
