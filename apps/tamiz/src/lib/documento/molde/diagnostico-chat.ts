import type { ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';

/**
 * Segunda ronda del ciclo «molde autorizado por chat»: la persona le pega a su
 * chat de IA lo que Tamiz dejó sin leer, y el chat corrige anclas y faros. Para
 * que quepa en un mensaje, el texto trae solo lo accionable: el estado, la
 * confianza, las banderas del motor y el valor que Tamiz efectivamente mostró.
 *
 * PRIVACIDAD: el texto contiene los VALORES leídos. Se queda en el portapapeles
 * del dispositivo; lo que la persona decida pegar en un chat externo es su
 * decisión, así que el botón lo advierte en su propio título.
 */
const MAX_VALOR = 72;

export interface CabezaDiagnostico {
  moldeNombre: string;
  ok: number;
  total: number;
  /** De dónde salió el quad que recortó la foto (`'identidad'` = NO se rectificó
   *  la perspectiva). Ronda #37: sin esta línea el chat no podía saber que el
   *  documento llegó al motor torcido y entero — ver informe de auditoría, #1. */
  origenQuad?: string | null;
}

function valorCorto(v: string | boolean | null): string | null {
  if (v === null || v === '') return null;
  const s = typeof v === 'boolean' ? (v ? 'con marca' : 'sin marca') : v.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > MAX_VALOR ? `${s.slice(0, MAX_VALOR - 1)}…` : s;
}

function confTextual(conf: number | null): string {
  return conf === null ? 'conf —' : `conf ${Math.round(conf * 100)}%`;
}

/** Dónde se ubicó la fila y qué midió el motor, en la FORMA CRUDA que sirve para
 *  corregir un molde: el enum literal (`fuente: tinta`), el rect normalizado y la
 *  densidad contra su umbral efectivo. Ronda #37 (F1.5): sin esto el chat recibía
 *  «ancla_no_encontrada» y debía adivinar si la caja salió de la plantilla, del
 *  arnés o de un trazo medido — que es justo lo que decide la corrección.
 *  Se omite lo que el motor no dio: ningún cero inventado. */
function forenseCrudo(f: ResumenMoldeCampo): string {
  const partes: string[] = [];
  if (f.fuente) partes.push(`fuente: ${f.fuente}`);
  if (f.rect) {
    partes.push(
      `rect: ${f.rect.x.toFixed(2)},${f.rect.y.toFixed(2)} · ${f.rect.w.toFixed(2)}×${f.rect.h.toFixed(2)}`,
    );
  }
  if (typeof f.ratio === 'number') {
    // `umbral` es el de FIRMAS (densidad mínima de trazo); en texto solo estorba.
    partes.push(
      f.tipo === 'firma' && typeof f.umbral === 'number'
        ? `tinta: ${f.ratio.toFixed(3)} / umbral ${f.umbral.toFixed(3)}`
        : `tinta: ${f.ratio.toFixed(3)}`,
    );
  }
  if (f.aproximada) partes.push('ubicación: aproximada (plantilla)');
  return partes.join(' · ');
}

export function textoDiagnosticoChat(
  molde: CabezaDiagnostico,
  filas: readonly ResumenMoldeCampo[],
): string {
  const conProblema = filas.filter((f) => f.estado !== 'ok');
  const lineas: string[] = [
    `MOLDE: ${molde.moldeNombre} · ${molde.ok}/${molde.total} campos ok`,
    // Una línea por señal geométrica medida; ausencia = la línea no existe.
    ...(molde.origenQuad
      ? [
          `CUADRO: ${molde.origenQuad}` +
            (molde.origenQuad === 'identidad'
              ? ' — la foto entró SIN rectificar la perspectiva'
              : ''),
        ]
      : []),
    'Corrige SOLO lo de abajo. Para cada `ancla_no_encontrada` dime la línea literal',
    'del OCR donde está el rótulo y ciñe el faro a esa banda; para cada',
    '`patron_no_cumple` dime qué valor mostraste y ajusta el patron/limpiar_valor.',
    '',
  ];
  for (const f of conProblema) {
    const valor = valorCorto(f.valor);
    const banderas = f.banderas?.length ? f.banderas.join(',') : '—';
    const forense = forenseCrudo(f);
    lineas.push(
      `- ${f.id} (${f.etiqueta}) · ${f.estado}${f.obligatorio ? ' · OBLIGATORIO' : ''} · ${confTextual(f.conf)}` +
        ` · banderas: ${banderas}` +
        (forense ? ` · ${forense}` : '') +
        (valor ? ` · mostraste: "${valor}"` : ' · sin valor'),
    );
  }
  const ok = filas.filter((f) => f.estado === 'ok').map((f) => f.id);
  if (ok.length) lineas.push('', `Sin problemas: ${ok.join(', ')}`);
  return lineas.join('\n');
}
