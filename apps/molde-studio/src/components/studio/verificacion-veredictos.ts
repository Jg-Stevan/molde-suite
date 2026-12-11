// Veredictos de la pestana de verificacion: lo QUE SE AFIRMA sobre una corrida
// (veredicto, caja pintable, chips, rotulos) vivo aqui hasta la ronda #37, donde subio
// a `packages/scanner-core/molde/presentacion.ts` para que Tamiz pueda decir lo mismo
// sobre la misma hoja. Este modulo conserva lo ESTETICO del Studio —clases CSS, iconos
// de lucide, el registro de persistencia— y reexporta lo compartido SIN cambiar su ruta
// de importacion: las llamadas `./verificacion-veredictos` y los tests existentes siguen
// verdes sin editar.
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import {
  type CampoUniversal,
  type ResultadoCampoUniversal,
  type ResultadoUniversal,
} from '@/lib/molde/universal-types';
import { filasMedicionBruta, veredictoDe, type Veredicto } from '@molde-suite/scanner-core/molde/presentacion';
import { motivosContraOk } from '@molde-suite/scanner-core/molde/veredicto-campo';
import { umbralTinta } from '@molde-suite/scanner-core/molde/universal-engine';

export {
  cajaPintada,
  chipEncuadre,
  filasMedicionBruta,
  insigniaUbicacion,
  pct,
  recorteVisible,
  rotuloDocumentoNoIdentificado,
  rotuloRecorte,
  ubicacionVerificada,
  veredictoDe,
  type Veredicto,
} from '@molde-suite/scanner-core/molde/presentacion';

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

/** Tarjeta de campo obligatorio: subtítulo + insignia según tipo/estado (diseño Stitch). */
export function detalleObligatorio(o: { def: CampoUniversal; res: ResultadoCampoUniversal | null }) {
  const res = o.res;
  const tipo = o.def.tipo;
  const estado = res?.estado ?? 'no_encontrado';
  const v: Veredicto = res ? veredictoDe(res) : 'ausente';
  // v3.3.0 (F9): `umbral` es OPCIONAL — puede venir de `herencia[tipo]`; sin
  // valor propio ni heredado aquí, la tarjeta muestra «—» (jamás NaN).
  // r23: en firma la tarjeta muestra el PISO que decide, no el umbral escrito a mano.
  const umbralDecisor =
    o.def.tipo === 'firma' || o.def.firma_esperada === true ? umbralTinta(o.def) : o.def.umbral;
  const umbralPct = typeof umbralDecisor === 'number' ? Math.round(umbralDecisor * 1000) / 10 : null;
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
    // Regla 4 (toda revisión explicable): con el predicado nuevo hay más causas de
    // ámbar que «confianza al borde». Decir cuál es cuesta tres líneas y evita que
    // la tarjeta mienta sobre un campo anclado que perdió su ancla.
    //
    // No hay rama de firma aquí: `firma_pendiente` ya devolvió rojo por arriba (la
    // regla del dueño 2026-11-30 — sin trazo no es «revisar», es «falta»), y
    // `veredictoDe` lo devuelve como `ausente`, nunca como `tenue`.
    const motivos = res ? motivosContraOk(res) : [];
    return {
      Icono: AlertTriangle,
      iconoCls: 'text-warning',
      sub: motivos.length
        ? `Obligatorio · Lectura no verificable (${motivos.join(' + ')})`
        : tipo === 'texto'
          ? `Obligatorio · Confianza al borde (${confTxt})`
          : `Obligatorio · Densidad ${ratioPct !== null ? ratioPct.toFixed(1) : '—'}% ≈ Umbral ${umbralTxt}`,
      badge: motivos.length ? 'A REVISAR' : 'AL BORDE',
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
