/**
 * C1 (plan ref/logica-3) — el LOTE NUNCA EVALUADO jamás se auto-registra.
 *
 * Medido antes del arreglo: si `evaluarMoldeMultipagina` lanzaba (worker caído,
 * motor sin memoria, OCR que revienta), `analisisCompletado` dejaba
 * `actaFinal = actaActual` — el veredicto de la ÚLTIMA PÁGINA — y
 * `decidirAutoGuardado` lo tomaba por veredicto del documento: un lote de 2
 * páginas evaluado como 1 se archivaba solo, con su fila de historial.
 *
 * El arreglo es en el `catch` del store, así que este test necesita el store
 * real: se mock-ean SUS DOS seams (el evaluador multipágina y `store/envio`,
 * que es quien escribe el historial) y se corre la acción de punta a punta.
 * No se prueba `decidirAutoGuardado` (eso vive en auto-guardado.test.ts): se
 * prueba que el store LE PASA un estado que la política rechaza.
 */
import { beforeEach, describe, expect, mock, test } from 'bun:test';

import type { Acta, ResumenMoldeActa } from '@molde-suite/scanner-core/dominio/types';
import type { DocumentoEnCurso } from '../src/lib/documento/store/tipos';

// ── seams ────────────────────────────────────────────────────────────────────

// Se SPLICEA sobre el módulo real: `store/index.ts` y los componentes consumen
// más exports de los que este test sustituye, y un mock que los borra rompe la
// carga del grafo (medido: `evaluarMoldeEnActa not found`).
const envioReal = await import('../src/lib/documento/store/envio');
const evaluacionReal = await import('../src/lib/documento/molde/evaluacion');

const registrarEnvio = mock(async () => ({ hora: '10:00' }));
const archivarCaptura = mock(async () => {});
mock.module('../src/lib/documento/store/envio', () => ({
  ...envioReal,
  registrarEnvio,
  archivarCaptura,
  tituloPaginaActual: () => 'PÁGINA 1',
}));

/** El evaluador se cambia por test: `mock.module` se resuelve UNA vez, así que
 *  el delegador lee la variable mutable. */
let evaluar: () => Promise<ResumenMoldeActa> = async () => {
  throw new Error('motor caído (fixture)');
};
mock.module('../src/lib/documento/molde/evaluacion', () => ({
  ...evaluacionReal,
  evaluarMoldeMultipagina: () => evaluar(),
}));

const { useE14Store } = await import('../src/lib/documento/store');

// ── fixtures ─────────────────────────────────────────────────────────────────

const FOTO = 'data:image/jpeg;base64,/9j/fixture';

/** Acta de la SEGUNDA página de un lote de 2: `evaluacionMolde` es la de la
 *  página (no del lote) y su status ÓPTIMO — el señuelo que C1 bloquea. */
function actaPagina(parte: Partial<Acta> = {}): Acta {
  return {
    titulo: 'RECIBO DE LUZ',
    status: 'OPTIMA',
    score: 9,
    rechazo: null,
    fotoProcesada: FOTO,
    fotoOriginal: FOTO,
    procesadaVacia: false,
    quadDetectado: null,
    rotation: 0,
    capturaArchivada: true,
    evaluacionMolde: {
      paginasDelMolde: 2,
      total: 2,
      ok: 2,
      score: 100,
      requiereRevision: false,
      obligatoriosFaltantes: [],
      banderas: [],
      tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
      enrutado: true,
    } as ResumenMoldeActa,
    ...parte,
  } as unknown as Acta;
}

function sesionConPagina1(): DocumentoEnCurso {
  return {
    moldeNombre: 'RECIBO DE LUZ',
    esperadas: 2,
    paginas: [{ pagina: 1, fotoProcesada: FOTO, fotoOriginal: FOTO, quad: null, rotation: 0 }],
  } as unknown as DocumentoEnCurso;
}

/** Resumen del LOTE cuyo veredicto es RECHAZADA: obligatorio ausente con
 *  ancla real y tinta cero (desenlaces → `ausentes`). */
function resumenRechazado(): ResumenMoldeActa {
  const rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };
  return {
    moldeNombre: 'RECIBO DE LUZ',
    paginasDelMolde: 2,
    total: 1,
    ok: 0,
    score: 0,
    requiereRevision: true,
    obligatoriosFaltantes: ['IMPORTE'],
    banderas: [],
    tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
    enrutado: true,
    identificado: true,
    campos: [
      {
        id: 'importe',
        etiqueta: 'IMPORTE',
        tipo: 'texto',
        estado: 'no_encontrado',
        valor: null,
        conf: null,
        obligatorio: true,
        banderas: [],
        rect,
        ancla_rect: rect,
        fuente: 'ancla',
        tinta: false,
        pagina: 2,
      },
    ],
  } as unknown as ResumenMoldeActa;
}

beforeEach(() => {
  registrarEnvio.mockClear();
  archivarCaptura.mockClear();
  evaluar = async () => {
    throw new Error('motor caído (fixture)');
  };
  useE14Store.setState({
    analisisEnVuelo: null,
    actaActual: actaPagina(),
    documentoEnCurso: sesionConPagina1(),
    rechazosConsecutivos: 0,
  } as Partial<never> as never);
});

describe('C1 — lote cuya evaluación falló', () => {
  test('no se llama registrarEnvio (antes: veredicto de la última página ⇒ auto-guardado)', async () => {
    await useE14Store.getState().analisisCompletado();
    expect(registrarEnvio).not.toHaveBeenCalled();
  });

  test('el acta queda EN_REVISION_HUMANA y SIN evaluación de lote', async () => {
    await useE14Store.getState().analisisCompletado();
    const acta = useE14Store.getState().actaActual!;
    expect(acta.status).toBe('EN_REVISION_HUMANA');
    // `evaluacionMolde: null` es la afirmación honesta: no hay evidencia de lote.
    expect(acta.evaluacionMolde).toBeNull();
  });

  test('tampoco se archiva la evidencia en automático (EN_REVISION_HUMANA requiere humano)', async () => {
    useE14Store.setState({ actaActual: actaPagina({ capturaArchivada: false }) } as never);
    await useE14Store.getState().analisisCompletado();
    expect(archivarCaptura).not.toHaveBeenCalled();
  });

  test('las páginas de la sesión se conservan (el fallo no descarta capturas)', async () => {
    await useE14Store.getState().analisisCompletado();
    expect(useE14Store.getState().documentoEnCurso?.paginas.length).toBe(2);
  });
});

describe('C1 — cuando el lote SÍ se evalúa, la política decide igual que antes', () => {
  test('lote RECHAZADO por el molde → registrarEnvio no se llama y el acta trae el veredicto del lote', async () => {
    evaluar = async () => resumenRechazado();
    await useE14Store.getState().analisisCompletado();
    const acta = useE14Store.getState().actaActual!;
    expect(acta.status).toBe('RECHAZADA');
    expect(acta.evaluacionMolde?.moldeNombre).toBe('RECIBO DE LUZ');
    expect(registrarEnvio).not.toHaveBeenCalled();
  });

  test('rechazosConsecutivos se lee al escribir, no al entrar (regla 1 de Studio, en Tamiz)', async () => {
    // El valor se destruía en la FIRMA del handler y entre medias hay tres
    // `await`. Aquí el contador cambia DURANTE la evaluación (otra captura
    // rechazada, p. ej.): con el valor viejo daba 2 + 1 = 3; con la lectura
    // fresca al escribir, 5 + 1 = 6.
    useE14Store.setState({ rechazosConsecutivos: 2 } as never);
    evaluar = async () => {
      useE14Store.setState({ rechazosConsecutivos: 5 } as never);
      return resumenRechazado();
    };
    await useE14Store.getState().analisisCompletado();
    expect(useE14Store.getState().rechazosConsecutivos).toBe(6);
  });

  test('lote sin rechazo NO toca el contador (queda en 0)', async () => {
    useE14Store.setState({ rechazosConsecutivos: 2 } as never);
    await useE14Store.getState().analisisCompletado();
    // EN_REVISION_HUMANA (evaluación fallida) no es RECHAZADA → se reinicia.
    expect(useE14Store.getState().rechazosConsecutivos).toBe(0);
  });
});
