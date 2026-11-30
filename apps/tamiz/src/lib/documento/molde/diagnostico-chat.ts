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

export function textoDiagnosticoChat(
  molde: CabezaDiagnostico,
  filas: readonly ResumenMoldeCampo[],
): string {
  const conProblema = filas.filter((f) => f.estado !== 'ok');
  const lineas: string[] = [
    `MOLDE: ${molde.moldeNombre} · ${molde.ok}/${molde.total} campos ok`,
    'Corrige SOLO lo de abajo. Para cada `ancla_no_encontrada` dime la línea literal',
    'del OCR donde está el rótulo y ciñe el faro a esa banda; para cada',
    '`patron_no_cumple` dime qué valor mostraste y ajusta el patron/limpiar_valor.',
    '',
  ];
  for (const f of conProblema) {
    const valor = valorCorto(f.valor);
    const banderas = f.banderas?.length ? f.banderas.join(',') : '—';
    lineas.push(
      `- ${f.id} (${f.etiqueta}) · ${f.estado}${f.obligatorio ? ' · OBLIGATORIO' : ''} · ${confTextual(f.conf)}` +
        ` · banderas: ${banderas}` +
        (valor ? ` · mostraste: "${valor}"` : ' · sin valor'),
    );
  }
  const ok = filas.filter((f) => f.estado === 'ok').map((f) => f.id);
  if (ok.length) lineas.push('', `Sin problemas: ${ok.join(', ')}`);
  return lineas.join('\n');
}
