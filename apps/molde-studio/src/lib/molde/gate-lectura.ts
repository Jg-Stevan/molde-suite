// GATE DE LECTURA (plan 2026-12-07 §4): antes de probar/publicar un molde,
// comprobar que lee BIEN la imagen de referencia y que su estructura no se
// autosabotea. Dos chequeos independientes:
//
// 1. `problemasEstructurales`: solo mira el molde. Detecta firmas que declaran
//    el MISMO ancla (texto + rect solapado) — el motor no puede separarlas y
//    marca ancla_colision — y texto obligatorio sin ancla impresa.
// 2. `gateLectura`: cruza el molde con el resultado del dry-run
//    (`resumirImagenEditor`, que corre el MISMO motor sobre el OCR ya
//    reconocido). Si un campo OBLIGATORIO de texto impreso no cierra `ok`, el
//    molde no está listo. La exención es ESCRITA en el campo:
//    `nota` con la marca `[exento]` (p. ej. «[exento] este dato solo aparece en
//    el PDF»). La marca lleva corchetes para no activarse con «importe exento
//    de IVA». Sin marca no hay silencio.
//
// Puro (sin DOM ni estado): EditorTab decide cuándo mostrarlo y qué bloquear.

import type {
  CampoUniversal,
  MoldeUniversal,
  ResultadoCampoUniversal,
} from '@/lib/molde/universal-types';

export type MotivoBloqueo =
  | 'ancla_compartida'
  | 'sin_ancla'
  | 'sin_contrato'
  | 'no_leido'
  | 'revision';

export interface BloqueoLectura {
  campoId: string;
  etiqueta: string;
  motivo: MotivoBloqueo;
  /** true = impide «Probar Plantilla»; false = advertencia visible. */
  bloqueante: boolean;
  mensaje: string;
  /** Lo leído en la referencia (solo en motivos de corrida). */
  valor?: string;
  banderas?: string[];
}

const norm = (t: string | undefined) => (t ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

const solapan = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** El dueño escribe la exención en la nota del campo. La marca es LITERAL
 *  (`[exento]` o `[exento: motivo]`): la palabra suelta activaría la exención
 *  con «importe exento de IVA», que es una nota legítima, no una exención. */
export const estaExento = (campo: CampoUniversal) => /\[exento(?:\]|:)/i.test(campo.nota ?? '');

/** Problemas que se ven SIN ejecutar el motor. Bloqueantes: ancla compartida
 *  entre firmas y texto obligatorio sin ancla impresa. */
export function problemasEstructurales(molde: MoldeUniversal): BloqueoLectura[] {
  const out: BloqueoLectura[] = [];
  const campos = molde.campos ?? [];

  for (const c of campos) {
    if (c.tipo === 'texto' && c.obligatorio && c.estrategia !== 'zona_fija' && !norm(c.ancla?.texto)) {
      out.push({
        campoId: c.id,
        etiqueta: c.etiqueta,
        motivo: 'sin_ancla',
        bloqueante: true,
        mensaje: 'Campo de texto obligatorio sin ancla impresa: no hay rótulo que localizar en la página.',
      });
    }
    if (
      c.tipo === 'texto' &&
      c.obligatorio &&
      c.estrategia !== 'zona_fija' &&
      !c.patron &&
      !c.limpiar_valor
    ) {
      out.push({
        campoId: c.id,
        etiqueta: c.etiqueta,
        motivo: 'sin_contrato',
        bloqueante: false,
        mensaje:
          'Sin regex ni limpiar_valor: un valor truncado solo se detecta por geometría (valor_cortado). Declara un patrón o una longitud mínima.',
      });
    }
  }

  // Firmas del mismo rótulo con cajas solapadas: el motor no las distingue
  // (ancla_colision). Cada firma debe fijar SU ocurrencia (rect propio).
  const firmas = campos.filter((c) => c.tipo === 'firma');
  for (let i = 0; i < firmas.length; i++) {
    for (let j = i + 1; j < firmas.length; j++) {
      const a = firmas[i];
      const b = firmas[j];
      if (a.pagina !== b.pagina) continue;
      if (norm(a.ancla?.texto) !== norm(b.ancla?.texto)) continue;
      const ra = a.ancla?.rect;
      const rb = b.ancla?.rect;
      const chocan = !ra || !rb || solapan(ra, rb);
      if (!chocan) continue;
      for (const c of [a, b]) {
        out.push({
          campoId: c.id,
          etiqueta: c.etiqueta,
          motivo: 'ancla_compartida',
          bloqueante: true,
          mensaje: `Comparte rótulo y caja de ancla con ${c === a ? b.id : a.id}: fija la ocurrencia de cada firma (texto + rect propios).`,
        });
      }
    }
  }
  return out;
}

/** Cruza el molde con el dry-run de la referencia. Bloquea cuando un campo
 *  OBLIGATORIO de texto impreso (o firma) no cierra `ok` y no está exento. */
export function gateLectura(
  molde: MoldeUniversal,
  resultados: ResultadoCampoUniversal[],
): BloqueoLectura[] {
  const porId = new Map(resultados.map((r) => [r.id, r]));
  const out: BloqueoLectura[] = [];
  for (const c of molde.campos ?? []) {
    if (!c.obligatorio || estaExento(c)) continue;
    const r = porId.get(c.id);
    if (!r) continue; // campo de otra página o no evaluado: la corrida lo dirá
    const leeTexto = c.tipo === 'texto';
    if (!leeTexto && c.tipo !== 'firma') continue;
    if (r.estado === 'ok') continue;
    const valor = typeof r.valor === 'boolean' ? (r.valor ? 'sí' : 'no') : (r.valor ?? '');
    out.push({
      campoId: c.id,
      etiqueta: c.etiqueta,
      motivo: r.estado === 'no_encontrado' ? 'no_leido' : 'revision',
      bloqueante: true,
      mensaje:
        r.estado === 'no_encontrado'
          ? 'Obligatorio y no se leyó en la imagen de referencia.'
          : 'Obligatorio con lectura dudosa en la imagen de referencia.',
      valor,
      banderas: r.banderas,
    });
  }
  return out;
}
