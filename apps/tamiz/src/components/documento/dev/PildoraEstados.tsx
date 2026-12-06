'use client';

// TEMPORAL-DEV-PILDORA-ESTADOS — vestidor de estados para revisar layouts.
// Dos niveles: (1) el BANCO real (las 3 fotos del corpus entran por el MISMO
// input de archivo de la app, ~9-13 s) y (2) el VESTIDOR, que toma el acta real
// ya producida y cambia solo los ejes que la UI lee para pintarse. El veredicto
// lo fabricó el motor una vez; acá se le da vuelta a la presentación.
//
// MENTIRAS QUE HAY QUE SABER: un acta vestida no es un resultado del motor. No
// se pulsa ENVIAR ni GUARDAR con un vestido puesto — el historial es del
// operador y aquí solo se mira layout. Cada botón dice qué eje toca.
// Retirable borrando este archivo y el bloque JSX en `src/app/page.tsx`.

import { useRef, useState } from 'react';
import { useDocumentoStore } from '@/lib/documento/store';
import type {
  Documento,
  EtapaAnalisis,
  ResumenMoldeCampo,
} from '@molde-suite/scanner-core/dominio/types';
import type { Vista } from '@/lib/documento/store/tipos';
import { notaDelBanner, textoDelBanner, tituloDelAviso } from '@/lib/documento/ui/banner';
import { conRampa } from '@/lib/documento/bridge/progreso';
import { useModoDev } from './puente';

/** Fotos reales del banco servidas por `/dev-fixtures/` (gitignored, locales).
 *  Lista VIVA: los nombres se comprueban contra el disco, porque un botón que
 *  apunta a un 404 se traga el `fetch` en silencio (`importarReal` hace `return`)
 *  y parece que «no hace nada». Es la única ruta para probar en el teléfono sin
 *  conectar un cable. */
const BANCO = [
  { archivo: 'recibo-limpia3.jpg', etiqueta: 'RECIBO · limpia 3 (firmas)' },
  { archivo: 'recibo-orig3.jpg', etiqueta: 'RECIBO · orig 3 (foto real)' },
  { archivo: 'recibo-en-mesa.png', etiqueta: 'RECIBO · en mesa' },
  { archivo: 'imp-recibo-a-impreso-firmas-vacias-01.jpg', etiqueta: 'RECIBO · impreso SIN firmar' },
  { archivo: 'comprobante-limpia4.jpg', etiqueta: 'COMPROBANTE · limpia 4' },
  { archivo: 'acta-e14-pag1.png', etiqueta: 'ACTA E-14 · pág 1' },
];

const VISTAS: Vista[] = ['escanear', 'analizando', 'revision', 'historial', 'resumen'];

const AVISOS = [
  { motivo: 'ESCANEO_FALLIDO', accion: 'reintentar' },
  { motivo: 'MEMORIA_AGOTADA', accion: 'recargar' },
  { motivo: 'HEIC_NO_SOPORTADO', accion: 'entendido' },
] as const;

/** Cortes reales de la rampa (`bridge/progreso.ts`, PESOS 1/1.5/1/0.5/0.5/3).
 *  No es un vestido del acta: pinta la vista ANALIZANDO con el progreso que el
 *  pipeline entrega en cada etapa, para revisar el layout sin escanear. `f` es
 *  la fracción dentro de la etapa. */
const RAMPA: { etiqueta: string; etapa: EtapaAnalisis; f: number }[] = [
  { etiqueta: 'DETECTANDO · arranque', etapa: 'DETECTANDO', f: 0 },
  { etiqueta: 'RECORTANDO · 20 %', etapa: 'RECORTANDO', f: 0.5 },
  { etiqueta: 'REALZANDO · 40 %', etapa: 'REALZANDO', f: 0.5 },
  { etiqueta: 'CALIDAD · 50 %', etapa: 'CALIDAD', f: 0.7 },
  { etiqueta: 'LAYOUT · 57 %', etapa: 'LAYOUT', f: 0.5 },
  { etiqueta: 'OCR · 74 %', etapa: 'OCR', f: 0.35 },
  { etiqueta: 'OCR · 96 % (piso escénico)', etapa: 'OCR', f: 0.95 },
  { etiqueta: 'OCR · 100 %', etapa: 'OCR', f: 1 },
];

/** Mapa de campos del acta: `mut` decide el `estado`/banderas por posición. */
function remapear(acta: Documento, mut: (c: ResumenMoldeCampo, i: number) => ResumenMoldeCampo): Documento {
  const ev = acta.evaluacionMolde;
  if (!ev?.campos) return acta;
  return { ...acta, evaluacionMolde: { ...ev, campos: ev.campos.map(mut) } };
}

/** Poner UN campo obligatorio en un estado, el resto `ok`. */
function uno(
  acta: Documento,
  indice: number,
  estado: ResumenMoldeCampo['estado'],
  banderas?: string[],
): Documento {
  return remapear(acta, (c, i) =>
    i === indice
      ? { ...c, estado, ...(banderas ? { banderas } : {}) }
      : { ...c, estado: 'ok' as const, banderas: [] },
  );
}

interface Vestido {
  id: string;
  etiqueta: string;
  /** Eje que se toca, para que el dueño sepa qué está viendo cambiar. */
  eje: string;
  aplicar: (base: Documento) => Documento;
}

/** Los únicos tres estados que el dueño quiere ver y editar; los demás salen del
 *  vestidor (y del modelo, en el lote siguiente). */
const VESTIDOS: Vestido[] = [
  {
    id: 'revision',
    etiqueta: 'DATOS FALTANTES · revisión humana',
    eje: 'requiereRevision + inciertos',
    aplicar: (a) => {
      const v = uno(a, 2, 'requiere_revision');
      return {
        ...v,
        status: 'DATOS_FALTANTES',
        score: 6.4,
        legible: true,
        requiereRevision: true,
        rechazo: null,
        evaluacionMolde: v.evaluacionMolde
          ? { ...v.evaluacionMolde, requiereRevision: true }
          : v.evaluacionMolde,
      };
    },
  },
  {
    id: 'enviada',
    etiqueta: 'ENVIADA',
    eje: 'status + enviadoAutomaticamente',
    aplicar: (a) => ({
      ...uno(a, -1, 'ok'),
      status: 'ENVIADA',
      score: 9.2,
      legible: true,
      requiereRevision: false,
      rechazo: null,
      enviadoAutomaticamente: new Date().toTimeString().slice(0, 5),
    }),
  },
  {
    id: 'no-reconocido',
    etiqueta: 'DOCUMENTO NO RECONOCIDO',
    eje: 'evaluacionMolde null',
    aplicar: (a) => ({
      ...a,
      status: 'DOCUMENTO_NO_RECONOCIDO',
      score: 0,
      legible: false,
      requiereRevision: true,
      evaluacionMolde: null,
      estructura: null,
      rechazo: { tipo: 'SIN_VOTOS', detalle: null },
    }),
  },
];

export function PildoraEstados() {
  const modoDev = useModoDev();
  const [abierto, setAbierto] = useState(false);
  const [vestido, setVestido] = useState<string | null>(null);
  const [rampa, setRampa] = useState<string | null>(null);
  const baseRef = useRef<{ id: string; acta: Documento } | null>(null);
  const acta = useDocumentoStore((s) => s.documentoActual);
  const vista = useDocumentoStore((s) => s.vista);

  // El acta sin vestir es la que produjo el motor: se guarda la primera vez que
  // aparece un id nuevo, y desde ahí TODOS los vestidos derivan de ella.
  if (acta && baseRef.current?.id !== acta.id) baseRef.current = { id: acta.id, acta };
  const base = acta && baseRef.current?.id === acta.id ? baseRef.current.acta : null;

  const vestir = (v: Vestido) => {
    if (!base) return;
    useDocumentoStore.setState({ documentoActual: v.aplicar(base), vista: 'revision', analisisResuelto: true });
    setVestido(v.id);
    setRampa(null);
  };

  /** Rampa de ANALIZANDO: la vista solo lee `progresoAnalisis` (no pinta foto),
   *  así que alcanza con haber corrido un escaneo para tener store consistente.
   *  `analisisResuelto` se queda en false para que no navegue a REVISIÓN sola. */
  const pintarRampa = (r: (typeof RAMPA)[number]) => {
    if (!acta) return;
    useDocumentoStore.setState({
      vista: 'analizando',
      progresoAnalisis: conRampa(r.etapa, r.f),
      analisisResuelto: false,
    });
    setRampa(r.etiqueta);
    setVestido(null);
  };

  const limpiar = () => {
    if (!base) return;
    useDocumentoStore.setState({
      documentoActual: base,
      avisoVisor: null,
      progresoAnalisis: conRampa('DETECTANDO', 0),
    });
    setVestido(null);
    setRampa(null);
  };

  const importarReal = async (archivo: string) => {
    const resp = await fetch(`/dev-fixtures/${archivo}`);
    if (!resp.ok) {
      // Silencioso era peor que inútil: el botón existía y no pasaba nada.
      console.warn(`[dev] fixture ausente en disco: /dev-fixtures/${archivo} (${resp.status})`);
      return;
    }
    const blob = await resp.blob();
    const dt = new DataTransfer();
    dt.items.add(new File([blob], archivo, { type: blob.type || 'image/jpeg' }));
    const input = document.querySelector<HTMLInputElement>('input[type=file]:not([capture])');
    if (!input) return;
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    setVestido(null);
  };

  if (!modoDev) return null;

  const banners = acta
    ? [textoDelBanner(acta), tituloDelAviso(acta), notaDelBanner(acta) ?? '—']
    : null;

  return (
    <div
      data-testid="pildora-estados"
      className="fixed bottom-20 right-2 z-[998] flex flex-col items-end gap-1"
    >
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex items-center gap-1.5 rounded-full border border-marca/60 bg-ink-1/90 px-2.5 py-1 font-mono text-s1 font-black uppercase tracking-widest text-marca backdrop-blur tap-action"
      >
        <span>ESTADOS</span>
        <span className="text-white/45">{vista}</span>
        <span>{abierto ? '▴' : '▾'}</span>
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-label="Vestidor de estados"
          className="max-h-[62vh] w-64 overflow-y-auto rounded-xl border border-linea bg-ink-1/95 p-2 backdrop-blur"
        >
          <p className="px-1 pb-1 font-mono text-s1 uppercase tracking-widest text-white/40">
            {base ? `base: ${base.status} ${base.score.toFixed(1)}` : 'sin acta · corre el banco'}
          </p>

          <div className="mb-2">
            <p className="font-mono text-s1 uppercase tracking-widest text-marca/70">banco real</p>
            {BANCO.map((b) => (
              <button
                key={b.archivo}
                type="button"
                onClick={() => void importarReal(b.archivo)}
                className="mt-1 w-full rounded-lg border border-linea px-2 py-1 text-left font-mono text-s1 uppercase tracking-wide text-white/85 hover:border-marca"
              >
                {b.etiqueta}
              </button>
            ))}
          </div>

          {banners && (
            <div className="mb-2 rounded-lg border border-linea/60 px-1.5 py-1">
              <p className="font-mono text-s1 uppercase tracking-widest text-white/35">pinta ahora</p>
              {banners.map((t, i) => (
                <p key={i} className="font-mono text-s1 leading-snug text-white/60">
                  {t.length}· {t.slice(0, 42)}
                </p>
              ))}
            </div>
          )}

          <div className="mb-2">
            <p className="font-mono text-s1 uppercase tracking-widest text-marca/70">
              rampa · analizando
            </p>
            <div className="flex flex-wrap gap-1">
              {RAMPA.map((r) => (
                <button
                  key={r.etiqueta}
                  type="button"
                  disabled={!acta}
                  onClick={() => pintarRampa(r)}
                  className={`rounded border px-1.5 py-0.5 font-mono text-s1 uppercase text-white/80 ${
                    rampa === r.etiqueta ? 'border-marca bg-marca/10' : 'border-linea hover:border-marca'
                  } ${acta ? '' : 'opacity-40'}`}
                >
                  {r.etiqueta}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-2">
            <p className="font-mono text-s1 uppercase tracking-widest text-marca/70">vestir</p>
            {VESTIDOS.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={!base}
                onClick={() => vestir(v)}
                className={`mb-1 w-full rounded-lg border px-2 py-1.5 text-left ${
                  vestido === v.id ? 'border-marca bg-marca/10' : 'border-linea hover:border-marca'
                } ${base ? '' : 'opacity-40'}`}
              >
                <span className="block font-mono text-s1 font-bold uppercase tracking-wide text-white/85">
                  {v.etiqueta}
                </span>
                <span className="block font-mono text-s1 text-marca/70">{v.eje}</span>
              </button>
            ))}
          </div>

          <div className="mb-2">
            <p className="font-mono text-s1 uppercase tracking-widest text-marca/70">vistas</p>
            <div className="flex flex-wrap gap-1">
              {VISTAS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => useDocumentoStore.setState({ vista: v })}
                  className="rounded border border-linea px-1.5 py-0.5 font-mono text-s1 uppercase text-white/75 hover:border-marca"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-2">
            <p className="font-mono text-s1 uppercase tracking-widest text-marca/70">avisos</p>
            {AVISOS.map((a) => (
              <button
                key={a.motivo}
                type="button"
                onClick={() =>
                  useDocumentoStore.setState({
                    documentoActual: null,
                    avisoVisor: { tipo: 'error', motivo: a.motivo, accion: a.accion },
                    // La franja de avisos del store vive en SCANVIEW
                    // (`ScanView.tsx:1167`); forzar 'revision' la deja sin
                    // sitio donde pintarse y el vestido sale vacío.
                    vista: 'escanear',
                  })
                }
                className="mb-1 w-full rounded-lg border border-linea px-2 py-1 text-left font-mono text-s1 uppercase tracking-wide text-white/85 hover:border-marca"
              >
                {a.motivo}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                useDocumentoStore.setState({
                  online: false,
                  documentoActual: base,
                  vista: 'revision',
                })
              }
              className="mb-1 w-full rounded-lg border border-linea px-2 py-1 text-left font-mono text-s1 uppercase tracking-wide text-white/85 hover:border-marca"
            >
              offline · nube de transmisión
            </button>
          </div>

          <button
            type="button"
            disabled={!base}
            onClick={limpiar}
            className="w-full rounded-lg border border-rechazo/50 px-2 py-1.5 font-mono text-s1 font-bold uppercase tracking-widest text-rechazo disabled:opacity-40"
          >
            limpiar vestido
          </button>
        </div>
      )}
    </div>
  );
}
