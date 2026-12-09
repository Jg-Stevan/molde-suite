'use client';

// Tarjeta de recorte forense (diseño Stitch): chip de tipo, crop real, métricas de
// tinta y barra de presencia con el umbral marcado. Extraída de
// VerificacionTab.tsx; la decisión de veredicto sigue en verificacion-veredictos.
import { type ReactNode } from 'react';
import { Crop, PenOff } from 'lucide-react';
import type { EncuadrePagina, ResultadoCampoUniversal } from '@/lib/molde/universal-types';
import { chipEncuadre, filasMedicionBruta, recorteVisible, veredictoDe } from './verificacion-veredictos';

export function TarjetaRecorte({
  campo,
  umbral,
  encuadre,
  chipVeredicto,
}: {
  campo: ResultadoCampoUniversal;
  /** N-11: null = definición del campo no disponible en esta corrida (molde cambió). */
  umbral: number | null;
  /** CUÁNTO ocupa la hoja el encuadre (medida por el motor en ESTA página). `undefined`
   *  = corrida vieja sin señal, o hoja que llena el marco ⇒ ningún chip. */
  encuadre?: EncuadrePagina;
  chipVeredicto: ReactNode;
}) {
  const v = veredictoDe(campo);
  const ok = v === 'ok';
  const ausente = v === 'ausente';
  const esTexto = campo.tipo === 'texto';
  const esFirma = campo.tipo === 'firma';
  const ratioPct = typeof campo.ratio === 'number' ? campo.ratio * 100 : null;
  // G-3/N-9: conf null = el OCR no reportó confianza; jamás se inventa un número.
  const confTxt = typeof campo.conf === 'number' ? `${Math.round(campo.conf * 100)}%` : 'sin conf.';
  const umbralPct = umbral !== null ? Math.round(umbral * 1000) / 10 : null;
  // G-6: dimensiones REALES del crop de la corrida (antes 2480×3508 @300DPI
  // hardcodeado, falso para fotos de 785×2526 px).
  const dimsTxt = campo.crop_dims ? `${campo.crop_dims[0]}×${campo.crop_dims[1]}px` : '—';
  // ENCUADRE (ronda #33): si el motor reencuadró ESTE recorte porque la hoja ocupa otra
  // fracción del marco, la tarjeta lo dice — si no, `crop_dims` cambia sin explicación y
  // se lee como un error. Se exige `rect_muestra`, no solo la señal de página: las cajas
  // que el motor no movió (arnés, rótulo hermano) no tienen nada que justificar.
  const encuadreTxt = campo.rect_muestra ? chipEncuadre(encuadre) : null;
  // Ronda #34: las firmas en ROJO también se enseñan. El color es el veredicto, la imagen
  // es la prueba — el dueño quiere ver qué hay dentro del recorte cuando dice «no hay firma».
  const muestraRecorte = recorteVisible(campo);
  const bruto = v !== 'ok' ? filasMedicionBruta(campo) : [];
  const trazo =
    esTexto && typeof campo.valor === 'string'
      ? `${campo.valor.length} Caracteres`
      : `${campo.banderas.length} Componentes`;

  const chip = ausente && esFirma
    ? { texto: 'Firma Manuscrita', cls: 'bg-danger/20 text-danger-text' }
    : esFirma
      ? { texto: 'Firma', cls: 'bg-signature/10 text-signature' }
      : esTexto
        ? { texto: 'Manuscrito', cls: 'bg-ink-pen/10 text-ink-pen' }
        : campo.tipo === 'checkbox'
          ? { texto: 'Casilla', cls: 'bg-warning/10 text-warning-text' }
          : { texto: 'Presencia', cls: 'bg-success/10 text-success-text' };

  return (
    <article
      className={`flex flex-col justify-between gap-2 rounded-xl border p-4 shadow-sm ${
        ausente
          ? 'border-danger/30 bg-danger-surface/60 dark:border-danger/40 dark:bg-danger-surface/20'
          : 'border-surface-container bg-surface-lowest dark:border-slate-800'
      }`}
    >
      {/* Encabezado: tipo + veredicto */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span
            className={`mb-1 inline-block rounded px-1.5 py-px font-mono text-[9px] font-bold uppercase tracking-wide ${chip.cls}`}
          >
            {chip.texto}
          </span>
          <h4 className="block truncate text-sm font-bold text-on-surface">{campo.etiqueta}</h4>
        </div>
        {ausente ? (
          <span className="inline-flex shrink-0 items-center rounded-full bg-danger px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
            No Encontrado
          </span>
        ) : (
          chipVeredicto
        )}
      </div>

      {/* Recorte forense */}
      <div
        className={`relative flex h-24 items-center justify-center overflow-hidden rounded-lg border p-2 shadow-2xs ${
          ausente
            ? 'border-danger/30 bg-surface-lowest dark:bg-slate-900'
            : esTexto
              ? 'border-outline-variant bg-canvas-paper dark:bg-[#1a1712]'
              : 'border-outline-variant bg-surface-lowest dark:bg-slate-900'
        }`}
      >
        {muestraRecorte ? (
          <img
            src={campo.crop ?? ''}
            alt={`Recorte forense de ${campo.etiqueta}`}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center rounded bg-canvas-slate/80 px-2 text-center dark:bg-slate-800/60">
            <PenOff className="mb-0.5 h-6 w-6 shrink-0 text-danger" aria-hidden />
            <span className="font-mono text-[11px] font-semibold italic text-danger-text">
              Casilla física vacía (0 trazos continuos)
            </span>
            <span className="font-mono text-[9px] font-bold text-danger-text/80">Sin presión ni pigmento detectado</span>
          </div>
        )}
        {muestraRecorte && ausente ? (
          <span className="absolute bottom-1 left-1.5 inline-flex items-center gap-1 rounded bg-danger/90 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
            <PenOff className="h-3 w-3 shrink-0" aria-hidden />
            Sin trazo aquí
          </span>
        ) : null}
        <span className="absolute bottom-1 right-1.5 rounded bg-slate-900/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-200">
          {dimsTxt} · {esTexto ? 'Recorte OCR' : 'Crop Forense'}
        </span>
      </div>

      {encuadreTxt ? (
        <p
          className="-mt-1 flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-300"
          title="La franja declarada tiene el tamaño calibrado en la hoja de referencia; con la hoja más chica (o más grande) dentro del encuadre el recorte se reescala alrededor del rótulo leído. La MEDICIÓN no cambia."
        >
          <Crop className="h-3 w-3 shrink-0" aria-hidden />
          {encuadreTxt}
        </p>
      ) : null}

      {/* Métricas de tinta */}
      <div
        className={`grid grid-cols-2 gap-2 rounded-lg border p-2 font-mono text-[11px] ${
          ausente
            ? 'border-danger/20 bg-danger/10 dark:border-danger/30'
            : 'border-surface-container bg-surface-container-low dark:border-slate-800 dark:bg-slate-800/40'
        }`}
      >
        <div>
          <span className={ausente ? 'text-danger-text' : 'text-outline-dim'}>Densidad Tinta: </span>
          <strong className={ausente ? 'text-danger-text' : 'text-success-text'}>
            {ratioPct !== null ? `${ratioPct.toFixed(1)}%` : '—'}
          </strong>{' '}
          <span className="text-on-surface-variant">
            {umbralPct !== null ? (
              <>({ausente ? 'Requerido' : 'Umbral'} {umbralPct.toFixed(1)}%)</>
            ) : (
              <abbr title="La definición del campo no está disponible en esta corrida (el molde cambió o es una corrida vieja)">umbral n/d</abbr>
            )}
          </span>
        </div>
        <div>
          <span className={ausente ? 'text-danger-text' : 'text-outline-dim'}>Trazo Continuo: </span>
          <strong className={ausente ? 'text-danger-text' : esTexto ? 'text-on-surface' : 'text-success-text'}>
            {trazo}
          </strong>
        </div>
      </div>

      {/* Ronda #34 — MEDICIÓN INFORMATIVA del recuadro completo. No es veredicto: el
          número de arriba (`Densidad Tinta`) sigue siendo el que decide. Estas dos filas
          existen para poder leer CUÁNTO aporta la imprenta de la caja (la palabra
          «Firma» y sus líneas) cuánto negro hay realmente ahí dentro. */}
      {bruto.length ? (
        <div
          className={`-mt-1 flex flex-col gap-0.5 rounded-lg border px-2 py-1.5 font-mono text-[10px] ${
            ausente
              ? 'border-danger/20 bg-danger/5 text-on-surface-variant'
              : 'border-surface-container bg-surface-container-low text-on-surface-variant'
          }`}
        >
          <span className="font-bold uppercase tracking-wide text-outline-dim">
            Caja completa (diagnóstico)
          </span>
          {bruto.map((f) => (
            <span key={f.etiqueta} title={f.nota}>
              {f.etiqueta}: <strong className="text-on-surface">{f.valor}</strong>{' '}
              <span className="text-outline-dim">· {f.nota}</span>
            </span>
          ))}
        </div>
      ) : null}

      {/* Palabras declaradas (aditivo 2026-12-08): qué texto sostiene el ancla
          y cuál fue el valor leído, tal como lo resalta el overlay. */}
      {campo.palabras?.length ? (
        <p className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-on-surface-variant">
          <span className="min-w-0 truncate">
            Ancla: «{campo.palabras.filter((p) => p.rol === 'ancla').map((p) => p.texto).join(' ')}»
          </span>
          {typeof campo.valor === 'string' && campo.valor ? (
            <span className="min-w-0 truncate font-bold text-on-surface">
              Leído: «{campo.valor}»
            </span>
          ) : null}
        </p>
      ) : null}

      {/* Lectura + barra de presencia con umbral */}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          {ausente ? (
            <>
              <span className="font-bold text-danger-text">
                {esFirma ? 'Firma Ausente' : 'Campo Ausente'} (Alerta Forense)
              </span>
              <span className="text-on-surface-variant">Revisión Manual Obligatoria</span>
            </>
          ) : esTexto ? (
            <>
              <span className="font-bold text-success-text">
                Lectura HTR: &apos;{typeof campo.valor === 'string' ? campo.valor : '—'}&apos; ({confTxt})
              </span>
              <span className="text-on-surface-variant">{campo.estado === 'requiere_revision' ? 'Revisión pendiente' : 'Consistencia: OK'}</span>
            </>
          ) : (
            <>
              <span className="font-bold text-success-text">Presencia de Trazo: {confTxt}</span>
              {v !== 'ok' ? <span className="text-warning-text">Umbral al borde</span> : null}
            </>
          )}
        </div>
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-surface-highest dark:bg-slate-700">
          <div
            className={`h-full rounded-full ${ausente ? 'bg-danger' : v === 'tenue' ? 'bg-warning' : 'bg-success'}`}
            style={{
              width: `${
                ausente
                  ? Math.max(2, Math.round((campo.ratio ?? 0) * 100))
                  : Math.max(typeof campo.conf === 'number' ? Math.round(campo.conf * 100) : 4, 4)
              }%`,
            }}
          />
          {umbralPct !== null ? (
            <div
              className="absolute inset-y-0 w-0.5 bg-slate-900 dark:bg-slate-200"
              style={{ left: `${umbralPct}%` }}
              title={`Umbral mínimo ${umbralPct.toFixed(1)}%`}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}
