// Veredictos de la pestana de verificacion: tipos compartidos y las tres funciones
// puras del modulo (G-5 criterio unico, G-15 deteccion de version, G-3/N-9 jamais
// inventar un numero). Extraidas de VerificacionTab.tsx sin tocar una asercion:
// siguen siendo puras de modulo, asi que son exercitables desde un test.
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { type CampoUniversal, type EncuadrePagina, type RectNorm, type ResultadoCampoUniversal, type ResultadoUniversal } from '@/lib/molde/universal-types';

export interface PruebaDetalle {
  id: string;
  moldeId: string;
  archivo: string;
  /** Documento fuente persistido (/uploads/...): habilita la re-ejecución automática. */
  fuente_url: string | null;
  /** D1: páginas fuente ordenadas de una corrida multi-página (set completo). */
  fuente_urls?: string[] | null;
  score: number | null;
  requiere_revision: boolean;
  createdAt: string;
  /** Momento de la última ejecución/re-ejecución (detección de versión). */
  updated_at: string;
  resultados: ResultadoUniversal | null;
}

export type Veredicto = 'ok' | 'tenue' | 'ausente';
export type SeccionVista = 'todos' | 'crops' | 'variables' | 'anclas';

export const COLOR_VEREDICTO: Record<Veredicto, string> = {
  ok: '#10b981',
  tenue: '#f59e0b',
  ausente: '#e11d48',
};

/** G-15: comparación de instantáneas persistidas (registro del molde vs
 * registro de la corrida) — nada de reloj del navegador. Función pura de
 * módulo (F5.3: sin useCallback manual que el compiler no puede preservar). */
export function corridaDesactualizada(tMolde: number, ejecutadaEn: string | null | undefined): boolean {
  if (tMolde <= 0 || !ejecutadaEn) return false;
  const t = new Date(ejecutadaEn).getTime();
  return Number.isFinite(t) && t < tMolde;
}

export function veredictoDe(c: ResultadoCampoUniversal): Veredicto {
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
  if (c.banderas.includes('umbral_al_borde') || c.banderas.includes('zona_vacia')) return 'tenue';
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
export function ubicacionVerificada(c: ResultadoCampoUniversal): boolean {
  if (c.fuente === 'ancla' || c.fuente === 'respaldo' || c.fuente === 'fija') return true;
  // Rúbrica por tinta: la caja es el bbox del clúster de trazo, medido sobre el
  // B/W de ESTA página. Plan §3: `ubicacionVerificada` acepta `fuente:'tinta'`.
  if (c.fuente === 'tinta') return true;
  return (
    c.fuente === 'arnes' &&
    (c.banderas.includes('zona_proyectada') || c.banderas.includes('rotulo_hermanado'))
  );
}

/** Insignia de la UBICACIÓN (tabla de 2026-11-30): `aproximada` = el rect viene de la
 *  plantilla (ni ancla localizada ni trazo medido) y su confianza está topada a 0,6.
 *  NO es una caja pintada — `ubicacionVerificada` sigue diciendo que no — es la
 *  etiqueta honesta de la tarjeta. `null` = la posición es verificada o no hay rect. */
export function insigniaUbicacion(c: ResultadoCampoUniversal): string | null {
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
export function cajaPintada(c: ResultadoCampoUniversal): RectNorm | null {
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

/** Frande de Verificación (plan §4): convierte un «score 0 · 9 campos sin lectura»
 *  mudo en la frase que el dueño quiere leer, con QUÉ se buscaba y en QUÉ
 *  orientaciones. `null` = el documento sí se identificó (no hay que decir nada). */
export function rotuloDocumentoNoIdentificado(res: ResultadoUniversal): string | null {
  const m = res.motivo;
  if (!m || !m.paginas.length) return null;
  const buscadas = m.buscadas.slice(0, 6).join(' · ') || 'ningún rótulo declarado';
  const mas = m.buscadas.length > 6 ? ` (+${m.buscadas.length - 6})` : '';
  const giradas = m.rotaciones_probadas.filter((g) => g !== 0);
  return (
    `DOCUMENTO NO IDENTIFICADO — ninguna ancla del molde apareció en la ` +
    `página ${m.paginas.join(', ')} · buscaba: ${buscadas}${mas} · ` +
    `orientación probada: ${m.rotaciones_probadas.join('/')}°` +
    (giradas.length ? ' (el verificador intentó enderezar)' : '') +
    ` · anclas leídas: ${m.anclas_lectoras.encontradas}/${m.anclas_lectoras.declaradas}`
  );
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
export function recorteVisible(c: ResultadoCampoUniversal | null | undefined): boolean {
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
  c: ResultadoCampoUniversal | null | undefined,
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
  return filas;
}

/** Nombre legible de cada lado declarado por la señal de recorte (plan §2). Las dos
 *  fuentes son distintas y complementarias: `esquinasDeActa` (tinta tocando la
 *  esquina) y `papelPorLado` (papel hasta el filo del encuadre). */
const LADO_LEIBLE: Record<string, string> = {
  'cuadro-superior': 'cabeza',
  'cuadro-inferior': 'pie',
  'cuadro-izquierdo': 'margen izquierdo',
  'cuadro-derecho': 'margen derecho',
  'sup-izq': 'esquina superior izquierda',
  'sup-der': 'esquina superior derecha',
  'inf-izq': 'esquina inferior izquierda',
  'inf-der': 'esquina inferior derecha',
};

/** Línea de diagnóstico del RECORTE (plan §2): «pie fuera de encuadre · …». `null` =
 *  señal ausente (corrida sin huella) u hoja completa: no se dice nada. */
export function rotuloRecorte(lados: readonly string[] | null | undefined): string | null {
  if (!lados || !lados.length) return null;
  const unicos = [...new Set(lados.map((l) => LADO_LEIBLE[l] ?? l))];
  return `${unicos.join(' · ')} fuera de encuadre`;
}

/** Tarjeta de campo obligatorio: subtítulo + insignia según tipo/estado (diseño Stitch). */
export function detalleObligatorio(o: { def: CampoUniversal; res: ResultadoCampoUniversal | null }) {
  const res = o.res;
  const tipo = o.def.tipo;
  const estado = res?.estado ?? 'no_encontrado';
  const v: Veredicto = res ? veredictoDe(res) : 'ausente';
  // v3.3.0 (F9): `umbral` es OPCIONAL — puede venir de `herencia[tipo]`; sin
  // valor propio ni heredado aquí, la tarjeta muestra «—» (jamás NaN).
  const umbralPct = typeof o.def.umbral === 'number' ? Math.round(o.def.umbral * 1000) / 10 : null;
  const umbralTxt = umbralPct !== null ? `${umbralPct.toFixed(1)}%` : '—';
  const ratioPct = typeof res?.ratio === 'number' ? res.ratio * 100 : null;
  // G-3/N-9: la confianza puede ser null (el OCR no reportó) — se muestra
  // "sin confianza" en vez de un número inventado.
  const confTxt = typeof res?.conf === 'number' ? `${Math.round(res.conf * 100)}%` : 'sin confianza';

  if (estado === 'no_encontrado') {
    return {
      Icono: XCircle,
      iconoCls: 'text-danger',
      sub: 'Obligatorio · Sin Lectura Válida',
      badge: 'AUSENTE',
      badgeCls: 'bg-danger/15 text-danger-text',
    };
  }
  if (estado === 'firma_pendiente') {
    // El dueño (2026-11-30): firma obligatoria SIN trazo = ROJO, «falta la firma».
    // No es un «revisar»: no hay nada que confirmar, hay una firma que falta.
    // Ronda #34: la tarjeta roja ENSEÑA el recorte y la cifra del fondo impreso
    // (caja completa / negro crudo) para poder validar que ahí no hay nada firmado.
    const bruto = filasMedicionBruta(res);
    const fondo = bruto.length
      ? ` · caja ${bruto[0].valor}${bruto[1] ? ` · negro ${bruto[1].valor}` : ''}`
      : '';
    return {
      Icono: XCircle,
      iconoCls: 'text-danger',
      sub: `Obligatorio · Sin trazo de firma${fondo}`,
      badge: 'FALTA FIRMA',
      badgeCls: 'bg-danger/15 text-danger-text',
    };
  }
  if (estado === 'requiere_revision') {
    const motivo = res?.banderas.includes('validacion_fallida')
      ? 'Cierre aritmético no cuadra'
      : res?.banderas.includes('htr_manual')
        ? 'Manuscrito — confirmar lectura'
        : res?.banderas.includes('conf_baja') || res?.banderas.includes('sin_confianza_ocr')
          ? `Confianza insuficiente (${confTxt})`
          : tipo === 'texto'
            ? `Lectura dudosa (${confTxt})`
            : `Densidad ${ratioPct !== null ? ratioPct.toFixed(1) : '—'}% ≈ Umbral ${umbralTxt}`;
    return {
      Icono: AlertTriangle,
      iconoCls: 'text-warning',
      sub: `Obligatorio · ${motivo}`,
      badge: 'REVISAR',
      badgeCls: 'bg-warning/15 text-warning-text',
    };
  }
  if (v === 'tenue') {
    return {
      Icono: AlertTriangle,
      iconoCls: 'text-warning',
      sub:
        tipo === 'texto'
          ? `Obligatorio · Confianza al borde (${confTxt})`
          : `Obligatorio · Densidad ${ratioPct !== null ? ratioPct.toFixed(1) : '—'}% ≈ Umbral ${umbralTxt}`,
      badge: 'AL BORDE',
      badgeCls: 'bg-warning/15 text-warning-text',
    };
  }
  switch (tipo) {
    case 'texto':
      return {
        Icono: CheckCircle2,
        iconoCls: 'text-success',
        sub: `Obligatorio · Lectura «${typeof res?.valor === 'string' ? res.valor : '—'}» (${confTxt})`,
        badge: 'LEÍDO OK',
        badgeCls: 'bg-success-surface text-success-text',
      };
    case 'firma':
      return {
        Icono: CheckCircle2,
        iconoCls: 'text-success',
        sub: `Obligatorio · Densidad > ${umbralTxt} (Real: ${ratioPct !== null ? ratioPct.toFixed(1) : '—'}%)`,
        badge: 'TRAZO VÁLIDO',
        badgeCls: 'bg-success-surface text-success-text',
      };
    case 'checkbox':
      return {
        Icono: CheckCircle2,
        iconoCls: 'text-success',
        sub: `Obligatorio · Casilla Marcada (${confTxt})`,
        badge: 'OMR OK',
        badgeCls: 'bg-success-surface text-success-text',
      };
    default:
      return {
        Icono: CheckCircle2,
        iconoCls: 'text-success',
        sub: `Obligatorio · Presencia Confirmada (${confTxt})`,
        badge: 'PRESENTE',
        badgeCls: 'bg-success-surface text-success-text',
      };
  }
}
