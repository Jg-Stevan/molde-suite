/**
 * e67 cambio B — RESCATE POST-TIMEOUT (cableado 2026-12-04). Cuando el pipeline
 * vence el presupuesto, el watchdog resuelve un acta RECHAZADA y el análisis
 * tardío llega DESPUÉS por `onRescateTardio`. Lo que se prueba aquí es el
 * RECEPTOR del store (`rescatarActaPostTimeout`), que es lo que decide si ese
 * dato se usa o se tira:
 *  · una lectura tardía VÁLIDA reemplaza al rechazo y corre el desenlace por la
 *    MISMA RUTA del flujo normal (`analisisCompletado` — §4 incluido);
 *  · una lectura tardía inválida, otra captura arriba, otro escaneo en vuelo o
 *    el operador fuera de REVISIÓN → el resultado se descarta (Regla 5);
 *  · la evidencia del timeout se SUSTITUYE, nunca se duplica, y si el rescate
 *    termina en envío queda UNA sola fila por documento (doctrina §5).
 * `analisisCompletado` se sustituye por un espía: su decisión ya la cubre
 * `auto-guardado.test.ts` (función pura) y lo de aquí es el cableado.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import type { Documento, HistorialRow } from '@molde-suite/scanner-core/dominio/types';
import { useDocumentoStore } from '../src/lib/documento/store/index';
import { archivarCaptura } from '../src/lib/documento/store/envio';
import { DETALLE_TIMEOUT } from '../src/lib/documento/bridge/protocolo';

const estadoOriginal = useDocumentoStore.getState();

/** Documento mínima: solo lo que leen el rescate y su desenlace. */
function acta(parte: Partial<Documento> & { id: string; status: Documento['status'] }): Documento {
  return {
    titulo: 'RECIBO DE PAGO',
    tipo: 'RECIBO DE PAGO',
    candidatos: [],
    firmas: [],
    score: 8,
    scoreVisual: 7,
    pagina: { index: 1, total: 1 },
    fotoOriginal: 'data:image/jpeg;base64,ORIGINAL',
    fotoProcesada: 'data:image/jpeg;base64,PROCESADA',
    ...parte,
  } as Documento;
}

/** El acta que dejó el watchdog (rechazo físico por tiempo). */
function vencida(parte: Partial<Documento> = {}): Documento {
  return acta({
    id: 'acta-vencida',
    status: 'DOCUMENTO_NO_RECONOCIDO',
    rechazo: { tipo: 'ILEGIBLE', detalle: DETALLE_TIMEOUT },
    ...parte,
  });
}

function filaResiduo(parte: Partial<HistorialRow> = {}): HistorialRow {
  return {
    id: 'fila-1',
    titulo: 'RECIBO DE PAGO',
    estado: 'DOCUMENTO_NO_RECONOCIDO',
    hora: '10:00',
    nota: `CAPTURA ARCHIVADA · DOCUMENTO NO RECONOCIDO — ${DETALLE_TIMEOUT}`,
    ...parte,
  };
}

/** Deja el store como estaba (singleton compartido entre archivos de test). */
afterEach(() => {
  useDocumentoStore.setState({
    documentoActual: null,
    vista: 'escanear',
    analisisEnVuelo: false,
    analisisResuelto: false,
    avisoVisor: null,
    historial: [],
    pdfLibro: [],
    analisisCompletado: estadoOriginal.analisisCompletado,
  } as never);
});

describe('rescate post-timeout — la lectura tardía manda', () => {
  test('acta tardía ÓPTIMA reemplaza al rechazo y corre el desenlace normal', async () => {
    let llamadas = 0;
    useDocumentoStore.setState({
      documentoActual: vencida(),
      vista: 'revision',
      analisisCompletado: async () => {
        llamadas += 1;
      },
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 190_400);

    const final = useDocumentoStore.getState();
    expect(final.documentoActual?.id).toBe('acta-tardia');
    expect(final.documentoActual?.status).toBe('ENVIADA');
    expect(final.documentoActual?.rechazo).toBeUndefined();
    expect(final.analisisResuelto).toBe(true);
    expect(final.avisoVisor).toBeNull();
    expect(llamadas).toBe(1);
  });

  test('acta tardía ADVERTENCIA también rescata (el gate ya decidió adentro)', async () => {
    let llamadas = 0;
    useDocumentoStore.setState({
      documentoActual: vencida(),
      vista: 'revision',
      analisisCompletado: async () => {
        llamadas += 1;
      },
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'DATOS_FALTANTES' }), 150_000);

    expect(useDocumentoStore.getState().documentoActual?.status).toBe('DATOS_FALTANTES');
    expect(llamadas).toBe(1);
  });

  test('acta tardía RECHAZADA no rescata nada (queda el rechazo real)', async () => {
    let llamadas = 0;
    useDocumentoStore.setState({
      documentoActual: vencida(),
      vista: 'revision',
      analisisCompletado: async () => {
        llamadas += 1;
      },
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'DOCUMENTO_NO_RECONOCIDO' }), 210_000);

    expect(useDocumentoStore.getState().documentoActual?.id).toBe('acta-vencida');
    expect(llamadas).toBe(0);
  });
});

describe('rescate post-timeout — guardas de pantalla', () => {
  test('nunca pisa una captura más nueva', async () => {
    let llamadas = 0;
    const vieja = vencida();
    useDocumentoStore.setState({
      documentoActual: acta({ id: 'acta-nueva', status: 'ENVIADA' }),
      vista: 'revision',
      analisisCompletado: async () => {
        llamadas += 1;
      },
    });
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(vieja, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 130_000);

    expect(useDocumentoStore.getState().documentoActual?.id).toBe('acta-nueva');
    expect(llamadas).toBe(0);
  });

  test('con otro escaneo en vuelo se descarta el resultado tardío', async () => {
    let llamadas = 0;
    useDocumentoStore.setState({
      documentoActual: vencida(),
      vista: 'revision',
      analisisEnVuelo: true,
      analisisCompletado: async () => {
        llamadas += 1;
      },
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 130_000);

    expect(useDocumentoStore.getState().documentoActual?.id).toBe('acta-vencida');
    expect(llamadas).toBe(0);
  });

  test('el operador ya salió de REVISIÓN → no se lo interrumpe', async () => {
    let llamadas = 0;
    useDocumentoStore.setState({
      documentoActual: vencida(),
      vista: 'escanear',
      analisisCompletado: async () => {
        llamadas += 1;
      },
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 130_000);

    expect(useDocumentoStore.getState().documentoActual?.id).toBe('acta-vencida');
    expect(llamadas).toBe(0);
  });
});

describe('rescate post-timeout — una sola fila por documento', () => {
  test('la evidencia del timeout se SUSTITUYE con el veredicto real (sin duplicar)', async () => {
    useDocumentoStore.setState({
      documentoActual: vencida({ capturaArchivada: true, historialFilaId: 'fila-1', hashSha256: 'hash-foto' }),
      vista: 'revision',
      historial: [filaResiduo()],
      pdfLibro: [{ id: 'fila-1', titulo: 'RECIBO DE PAGO', estado: 'DOCUMENTO_NO_RECONOCIDO', score: 0, hora: '10:00', foto: null }],
      // El desenlace real NO volvería a archivar justamente por la marca heredada.
      analisisCompletado: async () => {},
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'DATOS_FALTANTES' }), 190_400);

    const s = useDocumentoStore.getState();
    expect(s.historial).toHaveLength(1);
    expect(s.historial[0].estado).toBe('DATOS_FALTANTES');
    expect(s.historial[0].nota).toBe('LECTURA TARDÍA · DATOS_FALTANTES — llegó en 190.4 s');
    expect(s.pdfLibro[0].estado).toBe('DATOS_FALTANTES');
    // Marcas heredadas: la MISMA foto, no una segunda fila de evidencia.
    expect(s.documentoActual?.capturaArchivada).toBe(true);
    expect(s.documentoActual?.historialFilaId).toBe('fila-1');
    expect(s.documentoActual?.hashSha256).toBe('hash-foto');
  });

  test('si el rescate termina en envío, la fila del timeout se retira', async () => {
    useDocumentoStore.setState({
      documentoActual: vencida({ capturaArchivada: true, historialFilaId: 'fila-1' }),
      vista: 'revision',
      historial: [filaResiduo()],
      pdfLibro: [{ id: 'fila-1', titulo: 'RECIBO DE PAGO', estado: 'DOCUMENTO_NO_RECONOCIDO', score: 0, hora: '10:00', foto: null }],
      // Espejo del §4 auto-guardado: registrarEnvio estampa SU fila (historial
      // y libro de PDF) además de la marca en el acta.
      analisisCompletado: async () => {
        const s = useDocumentoStore.getState();
        useDocumentoStore.setState({
          documentoActual: { ...s.documentoActual!, status: 'ENVIADA', historialFilaId: 'fila-envio' },
          historial: [
            { id: 'fila-envio', titulo: 'RECIBO DE PAGO', estado: 'ENVIADO', hora: '10:04' },
            ...s.historial,
          ],
          pdfLibro: [
            { id: 'fila-envio', titulo: 'RECIBO DE PAGO', estado: 'ENVIADO', score: 8, hora: '10:04', foto: null },
            ...s.pdfLibro,
          ],
        });
      },
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 175_000);

    const s = useDocumentoStore.getState();
    expect(s.documentoActual?.status).toBe('ENVIADA');
    expect(s.historial.map((h) => h.id)).toEqual(['fila-envio']);
    expect(s.pdfLibro.map((p) => p.id)).toEqual(['fila-envio']);
  });

  test('sin fila de evidencia previa no se inventa ninguna', async () => {
    useDocumentoStore.setState({
      documentoActual: vencida(),
      vista: 'revision',
      historial: [],
      analisisCompletado: async () => {},
    });
    const v = useDocumentoStore.getState().documentoActual!;
    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(v, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 122_000);

    const s = useDocumentoStore.getState();
    expect(s.historial).toHaveLength(0);
    expect(s.documentoActual?.capturaArchivada).toBeUndefined();
  });
});

/** EL ORDEN REAL DEL TELÉFONO. Los casos de arriba inyectan un `vencida` que
 *  YA trae las marcas de archivado, pero en el dispositivo eso nunca pasa:
 *  `dispararEscaneo` guarda en su cierre el acta que resolvió el watchdog
 *  (sin marcas) y el archivado de la evidencia llega DESPUÉS, por
 *  `analisisCompletado` → `archivarCaptura`, que estampa `historialFilaId` y
 *  `hashSha256` sobre una COPIA nueva del mismo `id` (envio.ts:292). Cuando el
 *  resultado tardío aparece, el puente entrega el objeto viejo. Estos casos
 *  usan `archivarCaptura` de verdad para que el orden no se pueda fingir. */
describe('rescate post-timeout — orden real: archivar antes del resultado tardío', () => {
  const set = useDocumentoStore.setState as unknown as Parameters<typeof archivarCaptura>[0];
  const get = useDocumentoStore.getState as unknown as Parameters<typeof archivarCaptura>[1];

  /** Documento vencida con foto base64 REAL: `archivarCaptura` le calcula su hash. */
  function vencidaArchivable(): Documento {
    return vencida({ fotoProcesada: `data:image/jpeg;base64,${btoa('FOTO-TIMEOUT-A56')}` });
  }

  test('las marcas viven solo en la copia en pantalla: UNA sola fila sustituida', async () => {
    const vencidaDelCierre = vencidaArchivable();
    useDocumentoStore.setState({
      documentoActual: vencidaDelCierre,
      vista: 'revision',
      analisisCompletado: async () => {},
    });

    await archivarCaptura(set, get, 'RECIBO DE PAGO');
    const enPantalla = useDocumentoStore.getState().documentoActual!;
    // La premisa que los otros casos fingían: dos objetos, el mismo id, y las
    // marcas únicamente en el de la pantalla.
    expect(enPantalla.id).toBe(vencidaDelCierre.id);
    expect(vencidaDelCierre.historialFilaId).toBeUndefined();
    expect(vencidaDelCierre.hashSha256).toBeUndefined();
    expect(enPantalla.historialFilaId).toBeDefined();
    expect(enPantalla.hashSha256).toBeTruthy();
    expect(useDocumentoStore.getState().historial).toHaveLength(1);
    expect(useDocumentoStore.getState().historial[0].estado).toBe('DOCUMENTO_NO_RECONOCIDO');

    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(vencidaDelCierre, acta({ id: 'acta-tardia', status: 'DATOS_FALTANTES' }), 190_400);

    const s = useDocumentoStore.getState();
    expect(s.historial).toHaveLength(1);
    expect(s.historial[0].estado).toBe('DATOS_FALTANTES');
    expect(s.historial[0].nota).toBe('LECTURA TARDÍA · DATOS_FALTANTES — llegó en 190.4 s');
    expect(s.pdfLibro).toHaveLength(1);
    expect(s.pdfLibro[0].estado).toBe('DATOS_FALTANTES');
    // Hereda las marcas de la pantalla: la MISMA evidencia, no una segunda.
    expect(s.documentoActual?.historialFilaId).toBe(enPantalla.historialFilaId);
    expect(s.documentoActual?.hashSha256).toBe(enPantalla.hashSha256);
    expect(s.documentoActual?.capturaArchivada).toBe(true);
  });

  test('rescate que termina en envío deja UNA fila (la del timeout se retira)', async () => {
    const vencidaDelCierre = vencidaArchivable();
    useDocumentoStore.setState({
      documentoActual: vencidaDelCierre,
      vista: 'revision',
      // Espejo del §4: el desenlace envía y estampa SU fila.
      analisisCompletado: async () => {
        const s = useDocumentoStore.getState();
        useDocumentoStore.setState({
          documentoActual: { ...s.documentoActual!, status: 'ENVIADA', historialFilaId: 'fila-envio' },
          historial: [
            { id: 'fila-envio', titulo: 'RECIBO DE PAGO', estado: 'ENVIADO', hora: '10:04' },
            ...s.historial,
          ],
          pdfLibro: [
            { id: 'fila-envio', titulo: 'RECIBO DE PAGO', estado: 'ENVIADO', score: 8, hora: '10:04', foto: null },
            ...s.pdfLibro,
          ],
        });
      },
    });

    await archivarCaptura(set, get, 'RECIBO DE PAGO');

    await useDocumentoStore
      .getState()
      .rescatarActaPostTimeout(vencidaDelCierre, acta({ id: 'acta-tardia', status: 'ENVIADA' }), 175_000);

    const s = useDocumentoStore.getState();
    expect(s.documentoActual?.status).toBe('ENVIADA');
    expect(s.historial.map((h) => h.id)).toEqual(['fila-envio']);
    expect(s.pdfLibro.map((p) => p.id)).toEqual(['fila-envio']);
  });
});
