/**
 * REGLA DE ORO §4 TRAS UNA EDICIÓN DEL OPERADOR (decisión del dueño 2026-12-04:
 * «que nada quede manual»). El envío manual (`enviarActa`) se borró del store,
 * así que la única ruta de guardado es la automática — y tiene que cubrir la
 * edición: el recorte a mano y el upgrade de la foto re-evalúan el documento y,
 * si quedó legible, SE GUARDA SOLO (`reevaluarTrasEdicionDeCaptura`). Se prueba
 * contra el store real (sin espías): `registrarEnvio` corre entero en bun.
 *
 * La decisión en sí (`decidirAutoGuardado`) es pura y la cubre
 * `auto-guardado.test.ts`; aquí se prueba el CABLEADO de la edición y la
 * doctrina de UNA sola fila de historial por documento.
 */
import { beforeEach, describe, expect, test } from 'bun:test';
import type { Acta, HistorialRow } from '@molde-suite/scanner-core/dominio/types';
import {
  reevaluarTrasEdicionDeCaptura,
  useE14Store,
} from '../src/lib/documento/store/index';

const set = useE14Store.setState as unknown as Parameters<typeof reevaluarTrasEdicionDeCaptura>[0];
const get = useE14Store.getState as unknown as Parameters<typeof reevaluarTrasEdicionDeCaptura>[1];

function campoObligatorio(ok: boolean) {
  return {
    id: 'valor',
    etiqueta: 'VALOR A PAGAR',
    tipo: 'texto',
    estado: ok ? 'ok' : 'no_encontrado',
    valor: ok ? '45000' : null,
    conf: ok ? 0.93 : null,
    obligatorio: true,
    banderas: [],
    rect: null,
    ancla_rect: null,
    fuente: 'ancla',
    tinta: ok,
  };
}

function resumen(ok: boolean) {
  const campos = [campoObligatorio(ok)];
  return {
    moldeNombre: 'RECIBO DE PAGO',
    total: 1,
    ok: ok ? 1 : 0,
    score: ok ? 10 : 4,
    requiereRevision: false,
    obligatoriosFaltantes: ok ? [] : ['VALOR A PAGAR'],
    banderas: [],
    tiempos: { render_ms: 1, ocr_ms: 1, motor_ms: 1 },
    campos,
    enrutado: true,
    paginasDelMolde: 1,
  };
}

/** Acta como la que devuelve `bridge.recortar`: spread de la anterior. */
function actaRecortada(parte: Partial<Acta> = {}): Acta {
  return {
    id: 'acta-recorte',
    titulo: 'RECIBO DE PAGO',
    tipo: 'RECIBO DE PAGO',
    ubicacion: { departamento: '—', municipio: '—', zona: '—', puesto: '—', mesa: '001' },
    candidatos: [],
    firmas: [],
    status: 'OPTIMA',
    score: 9,
    scoreVisual: 8,
    pagina: { index: 1, total: 1 },
    fotoOriginal: 'data:image/jpeg;base64,AAAA',
    fotoProcesada: 'data:image/jpeg;base64,AAAA',
    evaluacionMolde: resumen(true) as unknown as Acta['evaluacionMolde'],
    ...parte,
  } as Acta;
}

function filaEvidencia(parte: Partial<HistorialRow> = {}): HistorialRow {
  return {
    id: 'fila-evidencia',
    titulo: 'RECIBO DE PAGO',
    estado: 'RECHAZADA',
    hora: '08:10',
    nota: 'CAPTURA ARCHIVADA · RECHAZADA — ILEGIBLE',
    ...parte,
  };
}

beforeEach(() => {
  useE14Store.setState({
    actaActual: null,
    vista: 'revision',
    historial: [],
    pdfLibro: [],
    completadas: 0,
    archivadas: {},
    puestoActual: null,
    documentoEnCurso: null,
    paginaObjetivo: null,
  });
});

describe('§4 tras el recorte manual / mejora de la foto', () => {
  test('documento que quedó legible → SE GUARDA SOLO (no hay botón de envío)', async () => {
    useE14Store.setState({ actaActual: actaRecortada() });
    await reevaluarTrasEdicionDeCaptura(set, get, 'RECORTE MANUAL');

    const s = useE14Store.getState();
    expect(s.actaActual?.status).toBe('ENVIADA');
    expect(typeof s.actaActual?.enviadoAutomaticamente).toBe('string');
    expect(s.completadas).toBe(1);
    expect(s.historial).toHaveLength(1);
  });

  test('el acta ya ENVIADA no se vuelve a registrar', async () => {
    useE14Store.setState({
      actaActual: actaRecortada({ status: 'ENVIADA', enviadoAutomaticamente: '08:11' }),
      completadas: 1,
    });
    await reevaluarTrasEdicionDeCaptura(set, get, 'RECORTE MANUAL');

    const s = useE14Store.getState();
    expect(s.completadas).toBe(1);
    expect(s.historial).toHaveLength(0);
  });

  test('sin lectura completa NO guarda (0 falsos ok), pero la fila deja de mentir', async () => {
    useE14Store.setState({
      actaActual: actaRecortada({
        status: 'ADVERTENCIA',
        capturaArchivada: true,
        historialFilaId: 'fila-evidencia',
        evaluacionMolde: resumen(false) as unknown as Acta['evaluacionMolde'],
      }),
      historial: [filaEvidencia()],
      pdfLibro: [{ id: 'fila-evidencia', titulo: 'RECIBO DE PAGO', estado: 'RECHAZADA', score: 0, hora: '08:10', foto: null, qr: null }],
    });
    await reevaluarTrasEdicionDeCaptura(set, get, 'RECORTE MANUAL');

    const s = useE14Store.getState();
    expect(s.actaActual?.status).toBe('ADVERTENCIA');
    expect(s.completadas).toBe(0);
    // La fila de la captura previa describe ahora el veredicto RE-EVALUADO.
    expect(s.historial).toHaveLength(1);
    expect(s.historial[0].estado).toBe('ADVERTENCIA');
    expect(s.historial[0].nota).toBe('RECORTE MANUAL · VEREDICTO ADVERTENCIA — NO GUARDADO');
    expect(s.pdfLibro[0].estado).toBe('ADVERTENCIA');
  });

  test('si la edición termina en envío, queda UNA sola fila (la previa se retira)', async () => {
    useE14Store.setState({
      actaActual: actaRecortada({ capturaArchivada: true, historialFilaId: 'fila-evidencia' }),
      historial: [filaEvidencia()],
      pdfLibro: [{ id: 'fila-evidencia', titulo: 'RECIBO DE PAGO', estado: 'RECHAZADA', score: 0, hora: '08:10', foto: null, qr: null }],
    });
    await reevaluarTrasEdicionDeCaptura(set, get, 'RECORTE MANUAL');

    const s = useE14Store.getState();
    expect(s.actaActual?.status).toBe('ENVIADA');
    expect(s.historial.map((h) => h.id)).toEqual([s.actaActual?.historialFilaId]);
    expect(s.historial[0].estado).toBe('GUARDADO_LOCAL');
    expect(s.pdfLibro.some((p) => p.id === 'fila-evidencia')).toBe(false);
  });
});
