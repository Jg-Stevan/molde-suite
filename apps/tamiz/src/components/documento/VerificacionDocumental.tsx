'use client';

/**
 * DATOS EXTRAÍDOS (antes «VERIFICACIÓN DOCUMENTAL») — fila-resumen propia del
 * layout ARRIBA de la foto (mocks del mantenedor 2026-11-25; overlay del panel
 * 2026-11-26): la fila (icono del gate + título + badge % + ojo + chevron)
 * siempre visible y clicable; el panel se despliega como ACORDEÓN suave
 * (grid-rows 0fr→1fr), scrollea por dentro y FLOTA sobre la foto (portal al
 * visor) — la imagen no se re-escala al abrir ni al cerrar.
 *  · LISTA PLANA (dueño 2026-12-03): el panel muestra LOS DATOS que pide el
 *    molde, claros y concisos («PERIODO FACTURADO: 2026-10»), TODOS juntos —
 *    sin separar obligatorios de opcionales — y con lo más importante de
 *    primero. La única señal de estado es el COLOR del valor (verde leído ·
 *    ámbar por confirmar · rojo sin lectura): fuera la confianza numérica, el
 *    glifo y la línea forense. Sin molde identificado mandan los ítems del
 *    check list de siempre, con la misma cara.
 *  · Comportamiento por estado:
 *      - OPTIMA/ENVIADA (todo OK): COLAPSADA por defecto; al abrirla muestra la
 *        lista completa.
 *      - ADVERTENCIA / RECHAZADA / EN_REVISION_HUMANA: auto-despliegue al
 *        segundo de vida del acta.
 *      - RECHAZADA sin clasificación y SIN molde identificado: mensaje
 *        «DOCUMENTO NO RECONOCIDO» + qué hacer (regla 7 de AGENTS.md).
 *
 * Lo TÉCNICO (geometría de la página, confianza por campo, diagnóstico para el
 * chat que autoró el molde) salió del panel y tenía que aterrizar en el visor
 * «VER LO LEÍDO». Decisión del dueño (2026-12-06, D1): `diagnostico-chat.ts` y
 * `conversion/chandra-bridge.ts` se RETIRAN (con sus tests); `ui/forense.ts`
 * se CONSERVA probado por tests a la espera de ese visor.
 *
 * Los datos siguen siendo los MISMOS data-driven de lib/documento/checklist.ts
 * (cero lógica nueva en el motor, solo la piel del mock).
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Documento } from '@/lib/documento/fachada';
import type { ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import {
  INSTRUCCION_NO_RECONOCIDO,
  estaIdentificado,
  mandaElMolde,
  textoDelBanner,
} from '@/lib/documento/ui/banner';
import { motivosContraOk, nuncaOk } from '@molde-suite/scanner-core/molde/veredicto-campo';
import { StitchEyeIcon } from './icons';
import { CirculoTono } from './primitives';
import {
  construirChecklist,
  tonoDeStatus,
  type EstadoChecklist,
  type ItemChecklist,
  type TonoChecklist,
} from '@/lib/documento/checklist';

/** Texto del badge de porcentaje del header, por tono del gate. */
const PALABRA_TONO: Record<TonoChecklist, string> = {
  ok: 'OK',
  warn: 'ALERTA',
  crit: 'RECHAZADO',
};

/** Paleta de la fila-resumen por tono del gate. Limpieza 2026-12-03: salió el
 *  campo `icono` — la única consumidora era `IconoGate`, que ahora toma la
 *  paleta del círculo de `CirculoTono` (primitives). */
const TONO_TARJETA: Record<TonoChecklist, { borde: string; texto: string }> = {
  ok: {
    borde: 'border-marca/40',
    texto: 'text-marca border-marca/40 bg-marca/10',
  },
  warn: {
    borde: 'border-alerta/60',
    texto: 'text-alerta border-alerta/50 bg-alerta/10',
  },
  crit: {
    borde: 'border-rechazo/60',
    texto: 'text-rechazo border-rechazo/50 bg-rechazo/10',
  },
};

/** Colores del VALOR de cada fila según el estado del item. Dueño 2026-12-03:
 *  el COLOR es la única señal que ve el usuario — la confianza numérica
 *  (`conf 87%`), el glifo ✓/•/✗ y la línea forense se fueron del panel (van al
 *  visor de «VER LO LEÍDO», pendiente). */
const VALOR_ESTADO: Record<EstadoChecklist, string> = {
  ok: 'text-marca',
  alerta: 'text-alerta',
  fallo: 'text-rechazo',
};

/** Una FILA del panel — LISTA PLANA (dueño 2026-12-03): «ETIQUETA: valor», una
 *  sola línea, claro y directo. Sin glifo, sin `conf`, sin forense: lo que el
 *  motor no leyó se ve igual de claro por el COLOR del valor (ámbar = por
 *  confirmar, rojo = sin lectura). Lectura PURA: no hay lápiz ni editor — lo que
 *  falta se resuelve REPITIENDO LA FOTO, no escribiendo encima. */
function FilaDato({ item }: { item: ItemChecklist }) {
  return (
    <li
      data-testid="checklist-item"
      className="flex w-full items-baseline justify-between gap-3 py-0.5"
    >
      <span className="text-s4 text-tinta-2 min-w-0 truncate">
        {item.etiqueta}:
      </span>
      <span
        className={`font-mono text-s4 font-bold text-right shrink-0 max-w-[55%] truncate ${VALOR_ESTADO[item.estado]}`}
      >
        {item.detalle}
      </span>
    </li>
  );
}


/** Icono circular del header por tono (mock: ✓ / ⚠ / ✗ dentro de un chip).
 *  Limpieza 2026-12-03: la paleta del círculo estaba escrita A MANO aquí y
 *  repetida en `ReviewView` y en el aviso de abajo; ahora las tres viven en
 *  `CirculoTono` (primitives). Mismo render. */
function IconoGate({ tono }: { tono: TonoChecklist }) {
  const glifo = tono === 'ok' ? '✓' : tono === 'warn' ? '!' : '✗';
  return <CirculoTono tono={tono} tamano={7} glifo={glifo} />;
}

/** Utilidad: fusiona los items de una lista de grupos en UNA lista. */
function fusionarGrupos(
  grupos: ReturnType<typeof construirChecklist>['grupos'],
  ids: string[],
): ItemChecklist[] {
  return grupos.filter((g) => ids.includes(g.id)).flatMap((g) => g.items);
}

/** ETAPA B (enrutamiento universal): una fila del motor universal → item del
 *  checklist con el MISMO semáforo. Valores legibles por tipo de campo:
 *  texto → el valor leído; presencia/firma/checkbox → diligenciado o sin
 *  marca; dudoso → CONFIRMAR (revisión humana); vacío → SIN LECTURA.
 *  La fila es la LECTURA del motor y nada más: sin lápiz (dueño 2026-11-27).
 *  La confianza numérica y la línea forense NO se calculan acá desde la lista
 *  plana (dueño 2026-12-03): lo único que ve el usuario es el COLOR del valor. */
function itemDeFilaMolde(c: ResumenMoldeCampo): ItemChecklist {
  // REGLA 2 (ref/logica-3 C2): un obligatorio declarado `ok` que el predicado del
  // paquete no admite NO se pinta verde — es LA fila que mandó el acta a
  // REVISIÓN, y el operador tiene que verla marcada con su motivo. Los
  // OPCIONALES conservan el semáforo de siempre: su bandera no cambia el
  // veredicto, y pintarlos ámbar invitaría a «corregir» un documento que ya está
  // completo (regla 5b). Tras una edición del operador la fila vuelve a verde:
  // `nuncaOk` la perdona porque la verificación la hizo un humano.
  const noVerificada = c.obligatorio === true && nuncaOk(c);
  // Dueño 2026-12-07: una FIRMA obligatoria sin validar se marca en ROJO — es
  // el hueco que el operador tiene que ver de un golpe (el espacio de firma
  // vacío). Antes una `firma_pendiente` salía ámbar «PENDIENTE DE FIRMA» y una
  // firma sin ancla localizada, ámbar «CONFIRMAR»: el faltante no se distinguía
  // de un dato por confirmar.
  const firmaSinValidar = c.tipo === 'firma' && c.obligatorio === true && c.estado !== 'ok';
  const estado: EstadoChecklist = firmaSinValidar
    ? 'fallo'
    : c.estado === 'ok' && !noVerificada
      ? 'ok'
      : c.estado === 'requiere_revision' || c.estado === 'firma_pendiente' || noVerificada
        ? 'alerta'
        : c.obligatorio
          ? 'fallo'
          : 'alerta';
  let detalle: string;
  if (firmaSinValidar) {
    detalle =
      c.estado === 'firma_pendiente' || c.estado === 'no_encontrado'
        ? 'FALTA FIRMA'
        : 'FIRMA SIN VERIFICAR';
  } else if (noVerificada && c.estado === 'ok') {
    detalle = `NO VERIFICADA (${motivosContraOk(c).join(' + ')})`;
  } else if (c.estado === 'requiere_revision') {
    detalle = 'CONFIRMAR';
  } else if (c.estado === 'firma_pendiente') {
    detalle = 'PENDIENTE DE FIRMA';
  } else if (c.estado === 'no_encontrado') {
    detalle = 'SIN LECTURA';
  } else if (typeof c.valor === 'boolean') {
    detalle = c.valor ? 'DILIGENCIADO' : 'SIN MARCA';
  } else if (typeof c.valor === 'string' && c.valor.trim()) {
    detalle = c.valor.trim();
  } else {
    detalle = 'SIN LECTURA';
  }
  return {
    id: c.id,
    etiqueta: c.etiqueta,
    detalle,
    estado,
    conf: c.conf ?? null,
  };
}

/** Mueve su contenido al nodo `host` (el visor de la foto) cuando existe; sin
 *  host se queda en el flujo. El wrapper intermedio solo existe en el portal:
 *  así el panel absoluto no hereda el ancho de la columna. */
function EnVisor({
  host,
  className,
  children,
}: {
  host: HTMLElement | null;
  className: string;
  children: ReactNode;
}) {
  if (!host) return <>{children}</>;
  return createPortal(<div className={className}>{children}</div>, host);
}

/** Tarjeta VERIFICACIÓN DOCUMENTAL. `modo='overlay'`: la FILA-RESUMEN sigue
 *  siendo un elemento del layout (arriba de la foto, le cede su propia fila)
 *  pero el PANEL desplegado se portaliza DENTRO del visor, así que flota
 *  sobre la imagen sin re-escalarla nunca — abrir y cerrar no mueve la foto.
 *  `modo='flujo'`: todo en la columna (fallback sin foto), panel con tope. */
export function VerificacionDocumental({
  acta,
  modo = 'flujo',
  filtroPagina,
  ojoCampos,
}: {
  acta: Documento;
  modo?: 'overlay' | 'flujo';
  /** Fase 3 (multipágina): muestra SOLO los campos de esta página (1-indexada;
   *  `c.pagina ?? 1`); el % del badge es el de la página. `null/undefined` =
   *  documento completo / molde de una página (sin filtro). */
  filtroPagina?: number | null;
  /** OJO que enciende/apaga las cajas del molde sobre la foto (dueño
   *  2026-12-03: vive en esta fila, a la derecha del badge de %). El estado es
   *  de `ReviewView` — acá solo se pinta el control. `null` = no hay cajas del
   *  molde (o no hay foto): sin ojo. */
  ojoCampos?: { visibles: boolean; alternar: () => void } | null;
}) {
  const checklist = useMemo(() => construirChecklist(acta), [acta]);
  const tono = tonoDeStatus(acta.status);
  const piel = TONO_TARJETA[tono];

  // ── P4 — NADA QUE LISTAR: la biblioteca no reconoció el papel y la
  // clasificación no trae ni un dato real. Se decide con los MISMOS predicados
  // que eligen el nombre de la píldora (`textoDelBanner`), así el rótulo y el
  // cuerpo de la tarjeta no pueden contradecirse (regla 7 de AGENTS.md).
  // Dueño 2026-12-03: *«en el desplegable de datos extraídos no debería mostrar
  // datos que aparezcan vacíos en documento no reconocido»*. Antes la condición
  // pedía `molde == null` y rechazo `ILEGIBLE`, así que con la plantilla de
  // recibo cargada la tarjeta escupía 11 filas «Sin lectura» debajo de un rótulo
  // que ya decía «DOCUMENTO NO RECONOCIDO» — y el chip sumaba un `18% RECHAZADO`
  // imposible de cuadrar con el `0.0/10` de la píldora (regla 5, un solo cuadro).
  const sinPlantilla = !estaIdentificado(acta.evaluacionMolde);

  // ── AUTO (2026-11-27): el despliegue de los campos los manda la IDENTIFICACIÓN
  // (`evaluacionMolde.identificado`: la biblioteca reconoció el papel por sus
  // anclas), no el veredicto. Antes la puerta era `enrutado` — que exigía score
  // ≥ umbral — así que un recibo reconocido al 42 % NO mostraba los datos que
  // su propia plantilla pide. El checklist se construye de las FILAS del motor
  // universal con el semáforo de siempre (B.3); el nombre del documento vive en
  // el banner.
  const molde = (mandaElMolde(acta) ? acta.evaluacionMolde : null) ?? null;
  // Plan primera ola (Fase 4): molde evaluado que NO manda (acta documento con
  // clasificación real → el check list curado conserva la autoridad) → pista de
  // una línea (el % y las filas del checklist NO cambian).
  // Dueño 2026-12-04: la pista se quita cuando NO HAY identificación. Nombrar
  // «MOLDE: RECIBO DE PAGO · 0% · 0/9» sobre una hoja sin documento afirmaba una
  // plantilla que la biblioteca no había reconocido, y cambiaba el diseño de la
  // tarjeta sin autorización. Sin lectura no hay nombre que mostrar (regla 7).
  const moldeAditivo =
    !sinPlantilla && acta.evaluacionMolde && !molde ? acta.evaluacionMolde : null;
  // Filas del motor universal → items del checklist (derivación barata; el
  // compilador de React memoiza automáticamente). Fase 3 (multipágina):
  // `filtroPagina` restringe la verificación a la página capturada.
  const filasMolde = useMemo(() => {
    const filas = molde?.campos ?? [];
    if (filtroPagina == null) return filas;
    return filas.filter((c) => (c.pagina ?? 1) === filtroPagina);
  }, [molde, filtroPagina]);

  // Dos listas del mock: bloqueantes (huellas + obligatorios) e informativos
  // (integridad + variables). Los grupos ausentes no aportan items.
  const obligatorios = useMemo(
    () => fusionarGrupos(checklist.grupos, ['huellas', 'obligatorios']),
    [checklist],
  );
  const opcionales = useMemo(
    () => fusionarGrupos(checklist.grupos, ['integridad', 'variables']),
    [checklist],
  );

  // LISTA PLANA (dueño 2026-12-03): el panel despliega LOS DATOS que pide el
  // molde, claros y concisos, TODOS juntos — sin separar obligatorios de
  // opcionales — y con lo más importante de primero: obligatorios, luego el
  // `orden` de lectura que declara la plantilla, finalmente el rótulo. Es el
  // mismo orden que ya usaban los grupos tácticos, aplicado a la lista entera;
  // cero lógica de negocio. Sin molde mandan los ítems del checklist de siempre
  // (bloqueantes primero) con la misma cara, para no tener dos versiones de la
  // misma fila.
  const filasPlanas = useMemo(() => {
    if (!molde) return [...obligatorios, ...opcionales];
    return [...filasMolde]
      .sort((a, b) => {
        if (Boolean(a.obligatorio) !== Boolean(b.obligatorio)) return a.obligatorio ? -1 : 1;
        const oa = a.orden ?? Number.MAX_SAFE_INTEGER;
        const ob = b.orden ?? Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return a.etiqueta.localeCompare(b.etiqueta);
      })
      .map((c) => itemDeFilaMolde(c));
  }, [molde, filasMolde, obligatorios, opcionales]);

  // P4 — tarjeta completa: colapsada por defecto cuando el gate está OK;
  // desplegada en advertencia/rechazo (y siempre en sin plantilla). El toque
  // del header fija el override. Reset al cambiar el acta.
  const hayZonasFaltantes = (acta.estructura?.reglas ?? []).some(
    (r) => r.estado === 'faltante',
  );
  const abiertaPorDefecto = sinPlantilla || tono !== 'ok' || hayZonasFaltantes;
  const [overrideAbierta, setOverrideAbierta] = useState<boolean | null>(null);
  // Auto-despliegue al segundo (mocks 2026-11-25): en no-OK la tarjeta nace
  // colapsada y se abre sola con el acordeón suave; el toque del operador
  // siempre gana (override). Reset al cambiar el acta.
  const [autoAbierta, setAutoAbierta] = useState(false);
  const actaId = acta.id ?? null;
  useEffect(() => {
    setOverrideAbierta(null);
    setAutoAbierta(false);
  }, [actaId]);
  useEffect(() => {
    if (!abiertaPorDefecto) {
      setAutoAbierta(false);
      return;
    }
    const t = window.setTimeout(() => setAutoAbierta(true), 1000);
    return () => window.clearTimeout(t);
  }, [actaId, abiertaPorDefecto]);
  const abierta = overrideAbierta ?? autoAbierta;

  // Porcentaje del badge de la fila = la MISMA lista plana que se despliega
  // (con molde son sus campos, sin molde los ítems del checklist).
  const totalItems = filasPlanas.length;
  const pasadosItems = filasPlanas.filter((it) => it.estado === 'ok').length;
  const pct = totalItems > 0 ? Math.round((pasadosItems / totalItems) * 100) : 0;

  const esOverlay = modo === 'overlay';
  // OVERLAY (dueño 2026-11-26): el panel desplegado se monta dentro del visor
  // de la foto, no en la columna — abrir/cerrar NO re-escala la imagen. Se
  // resuelve tras el commit (el visor se renderiza después que esta barra);
  // mientras está colapsado (0fr) da igual, y el auto-open llega al segundo.
  const [visor, setVisor] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!esOverlay) {
      setVisor(null);
      return;
    }
    setVisor(document.querySelector<HTMLElement>('[data-purpose="visor-documento"]'));
  }, [esOverlay, actaId]);

  return (
    <div
      aria-label="Datos extraídos"
      data-testid="verificacion-documental"
      className="flex flex-col gap-1.5 shrink-0"
    >
      {/* Fila-resumen: SIEMPRE visible y clicable, en su propia fila del
          layout (fuera de la imagen). Dueño 2026-12-03: se llama «DATOS
          EXTRAÍDOS» (es lo que muestra: lo que el molde pidió y el motor leyó),
          se agrandó — título 11→13 px, chip 9→10.5 px, glifo 24→28 px, fila
          38→48 px— y el OJO de las cajas del molde vive acá, a la derecha del
          badge de %. La fila es un `div` con el `verificacion-toggle` adentro:
          el ojo es HERMANO del botón (un botón dentro de otro botón no es HTML
          válido) y por eso el toque en el ojo no abre ni cierra el panel.
          Los `data-testid` NO se tocan: los scripts de entrega
          (`auto-molde-a56.mjs`, `impresos-a56.mjs`) leen `checklist-counter` y
          tocan `verificacion-toggle`. */}
      <div
        className={`flex items-center gap-2 px-3 py-2 rounded-lg bg-ink-2 border ${piel.borde} transition-colors hover:border-linea shrink-0`}
      >
        <button
          type="button"
          onClick={() => setOverrideAbierta(!abierta)}
          aria-expanded={abierta}
          aria-controls="verificacion-detalle"
          data-testid="verificacion-toggle"
          className="flex flex-1 items-center justify-between gap-2 min-w-0 text-left cursor-pointer select-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <IconoGate tono={tono} />
            <h2 className="text-s4 font-bold text-white uppercase tracking-wider truncate">
              Datos extraídos
            </h2>
          </div>
          <span className="flex items-center gap-2 shrink-0">
            <span
              data-testid="checklist-counter"
              aria-label={
                sinPlantilla
                  ? 'Documento no reconocido'
                  : `${pct} por ciento · ${PALABRA_TONO[tono]}`
              }
              className={`font-mono text-s2 font-bold px-2 py-1 rounded-md border ${piel.texto}`}
            >
              {sinPlantilla ? 'NO RECONOCIDO' : `${pct}% ${PALABRA_TONO[tono]}`}
            </span>
            <span
              aria-hidden
              className={`font-mono text-s2 text-tinta-2 transition-transform duration-150 ${abierta ? 'rotate-180' : ''}`}
            >
              ▼
            </span>
          </span>
        </button>
        {ojoCampos && (
          <button
            type="button"
            aria-pressed={ojoCampos.visibles}
            aria-label={ojoCampos.visibles ? 'Ocultar datos extraídos' : 'Mostrar datos extraídos'}
            title="Datos que pidió el molde: verde leído · ámbar por confirmar · rojo no leído"
            data-testid="toggle-campos"
            onClick={ojoCampos.alternar}
            className={`shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors ${
              ojoCampos.visibles
                ? 'border-info/60 bg-info/20 text-info'
                : 'border-linea-dim bg-ink-1 text-tinta-2 hover:text-white'
            }`}
          >
            <StitchEyeIcon className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Pista ADITIVA del molde (solo si evaluó pero no enrutó): hace visible
          la identificación sin tocar el % ni las filas del checklist. */}
      {moldeAditivo && (
        <p
          data-testid="molde-pista"
          className="px-2.5 -mt-0.5 font-mono text-s2 text-tinta-2/90 truncate shrink-0"
        >
          MOLDE: {moldeAditivo.moldeNombre.toUpperCase()} · {Math.round(moldeAditivo.score)}% ·{' '}
          {moldeAditivo.ok}/{moldeAditivo.total}
        </p>
      )}

      {/* Panel desplegable — ACORDEÓN suave (grid-rows 0fr→1fr, CSS puro):
          siempre montado para animar apertura Y cierre; el contenido scrollea
          por dentro. En overlay se portaliza dentro del visor (`flex-1`, sin
          tope de altura): abierto cubre la foto entera y la pantalla NUNCA
          scrollea, porque el panel absoluto no le quita un píxel de alto. */}
      <EnVisor
        host={esOverlay ? visor : null}
        className="absolute inset-1.5 z-20 flex flex-col min-h-0 pointer-events-none"
      >
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          abierta ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        } ${esOverlay ? 'flex-1 min-h-0' : ''}`}
      >
        <div className="overflow-hidden min-h-0" inert={!abierta}>
        <div
          id="verificacion-detalle"
          role="region"
          aria-label="Datos extraídos del documento"
          data-testid="verificacion-detalle"
          className={`rounded-lg border border-linea/80 p-2.5 flex flex-col gap-2.5 overflow-y-auto thin-scroll ${
            esOverlay
              ? `h-full bg-ink-2/95 backdrop-blur-[2px] ${abierta ? 'pointer-events-auto' : ''}`
              : 'bg-ink-2 max-h-[60vh]'
          }`}
        >
          {sinPlantilla ? (
            /* Sin molde identificado y sin clasificación no hay datos que
               listar: el panel dice qué pasó y qué hacer (regla 7 de AGENTS.md). */
            <div className="min-h-[110px] flex flex-col items-center justify-center gap-1.5 text-center py-3">
              <CirculoTono tono="crit" tamano={9} glifo="⚠" />
              <p className="text-s3 font-extrabold tracking-widest text-rechazo uppercase">
                Documento no reconocido
              </p>
              <p className="max-w-[95%] text-s1 leading-tight text-tinta-2 tracking-tight">
                {INSTRUCCION_NO_RECONOCIDO}
              </p>
            </div>
          ) : (
            /* LISTA PLANA: los datos que pidió la plantilla (molde) — o los del
               check list de siempre cuando no manda el molde — en «ETIQUETA:
               valor», obligatorios primero. Fuera del panel quedaron la caption
               «MOLDE: …», la geometría de la página, el toggle «solo campos con
               problemas» y «COPIAR DIAGNÓSTICO PARA EL CHAT»: es detalle
               técnico y va al visor «VER LO LEÍDO» (pendiente, dueño
               2026-12-03). */
            <>
              {/* Título del documento ARRIBA Y CENTRADO, siempre en mayúsculas
                  (dueño 2026-12-03): el desplegable encabeza con «qué es» y
                  debajo sigue «qué dice». Es el mismo nombre que ya nombra la
                  píldora de la barra superior (clasificación → título; molde →
                  nombre de la plantilla). */}
              <p
                data-testid="titulo-documento"
                className="shrink-0 pb-2 border-b border-linea/70 font-mono text-s4 font-black uppercase tracking-widest text-white text-center break-words"
              >
                {textoDelBanner(acta)}
              </p>
              <ul className="flex flex-col gap-0.5">
                {filasPlanas.map((item) => (
                  <FilaDato key={item.id} item={item} />
                ))}
              </ul>
            </>
          )}
        </div>
        </div>
      </div>
      </EnVisor>
    </div>
  );
}
