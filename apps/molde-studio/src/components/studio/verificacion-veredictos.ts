// Veredictos de la pestana de verificacion: tipos compartidos y las tres funciones
// puras del modulo (G-5 criterio unico, G-15 deteccion de version, G-3/N-9 jamais
// inventar un numero). Extraidas de VerificacionTab.tsx sin tocar una asercion:
// siguen siendo puras de modulo, asi que son exercitables desde un test.
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { motivosContraOk, nuncaOk } from '@molde-suite/scanner-core/molde/veredicto-campo';
import { type CampoUniversal, type ResultadoCampoUniversal, type ResultadoUniversal } from '@/lib/molde/universal-types';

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
  if (c.estado === 'requiere_revision') return 'tenue';
  // v3.4.0: firma obligatoria en blanco. No es una lectura ni una ausencia: es
  // pendiente. Antes caía en el último return y se pintaba VERDE (descubierto al
  // pasar el predicado de la regla 2 a esta vista).
  if (c.estado === 'firma_pendiente') return 'tenue';
  // Regla 2, ahora desde el paquete: cualquier `ok` con bandera de no-lectura
  // (ancla_no_encontrada, ocr_vacia, conf_baja, sin_confianza_ocr, …) no puede
  // mostrarse como verde. Hasta aquí esta función miraba solo 2 banderas
  // (`umbral_al_borde`, `zona_vacia`), así que la pestaña pinta AMBAR casos que
  // pintaba verdes: eso es el arreglo, no una regresión.
  if (nuncaOk(c)) return 'tenue';
  // `umbral_al_borde` NO es de la regla 2 (es densidad de tinta rozando el umbral,
  // señal de EVIDENCIA) pero esta vista ya lo pintaba ámbar desde G-5: se conserva
  // tal cual, no se funda con el predicado.
  if (c.banderas.includes('umbral_al_borde')) return 'tenue';
  return 'ok';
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
    // Regla 4 (toda revisión explicable): con el predicado nuevo hay más causas de
    // ámbar que «confianza al borde». Decir cuál es cuesta tres líneas y evita que
    // la tarjeta mienta sobre un campo anclado que perdió su ancla.
    const motivos = res ? motivosContraOk(res) : [];
    return {
      Icono: AlertTriangle,
      iconoCls: 'text-warning',
      sub: motivos.length
        ? `Obligatorio · Lectura no verificable (${motivos.join(' + ')})`
        : estado === 'firma_pendiente'
          ? 'Obligatorio · Firma en blanco'
          : tipo === 'texto'
            ? `Obligatorio · Confianza al borde (${confTxt})`
            : `Obligatorio · Densidad ${ratioPct !== null ? ratioPct.toFixed(1) : '—'}% ≈ Umbral ${umbralTxt}`,
      badge: motivos.length ? 'A REVISAR' : estado === 'firma_pendiente' ? 'SIN FIRMA' : 'AL BORDE',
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
