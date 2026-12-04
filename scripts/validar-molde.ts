/**
 * Validar un .molde.json contra las guardas REALES del contrato (fuente de verdad)
 * y, con `--trampas`, contra las trampas MEDIDAS de la autoría (plan §3: cada check
 * nace de un fallo observado, no de una preferencia).
 *
 * Uso:
 *   bun run scripts/validar-molde.ts <molde.json> [--sobre]
 *        [--trampas --ref <sidecar.ocr.json de la hoja de referencia>
 *                 [--lote <glob|dir|a.json,b.json> de las DEMÁS hojas fotografiadas
 *                  (T4 audita todas: la cota de una banda no se decide con una hoja)
 *                 [--ref-otro <sidecar de OTRO papel> --contra <otro-molde.json>]]]
 *
 * Variables de entorno (precedencia FLAG > ENV, mismo criterio que `nuevo-molde.ts`):
 *   MOLDE_REF      → equivale a --ref (sidecar de la hoja de referencia)
 *   MOLDE_LOTE     → equivale a --lote (las demás hojas del mismo formato)
 *   MOLDE_REF_OTRO → equivale a --ref-otro (sidecar de otro papel, T6)
 * Para auditar en otra máquina sin rutas personales dentro de archivos.
 *
 * `--ref` es lo que hace auditable la autoría: los checks T2-T4 y T8 se miden sobre
 * el mismo OCR LiteRT con el que se generó el molde. Sin `--ref`, esos checks dicen
 * `N/A` (no «ok»): una guarda que no se ejecutó no puede aprobar nada.
 *
 * Salida: tabla PASS/FALLO/PARCIAL/N/A por check + salida ≠ 0 si algo falla.
 * `PARCIAL` = la guarda corrió pero no en todas sus direcciones: cuenta como probado a
 * medias y se lista aparte (no aprueba ni rompe el build).
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { erroresContrato, esMoldeUniversal } from '../packages/scanner-core/src/contract/contrato';
import { checksumDeMolde } from '../packages/scanner-core/src/contract/sobre';
import {
  lineaQueContiene,
  normTxt,
  resolverRectRelacional,
  sospechaDeDatoVariable,
  vocabDeRotulos,
  votosAnclasRef,
} from '../packages/scanner-core/molde/universal-engine';
import { evaluarIdentificacion } from '../packages/scanner-core/molde/identificacion-molde';
import type { LineaOcr } from '../packages/scanner-core/molde/ocr-tipos';
import type { CampoUniversal, MoldeUniversal, RectNorm } from '../packages/scanner-core/molde/universal-types';
import { aparicionesDeAncla, bandaDeLectura, centro, dentro } from './recetas/medir-anclas';

/** Umbral de similitud con el que dos rótulos se pisan (es el corte real del motor). */
const SIMILITUD_MAX = 0.72;

/**
 * Confianza mínima de una PALABRA para contarla como texto imprentado. Medido
 * 2026-12-03 en el sidecar de campo del comprobante (Tesseract fast, PSM3): la
 * tinta leída como palabra no pasa de 0,38 («AS» = rúbrica azul) y la raya de
 * firmar sale a 0; ninguna palabra de rótulo real del cuerpo bajó de 0,57. El
 * corte va a media distancia: 0,5 separa los dos mundos observados sin pedir
 * una perfección que el OCR de campo nunca da.
 */
const CONF_PAROLA_IMPRENTA = 0.5;
/** Fracción de ÁREA de la línea que debe ser palabra imprentada para llamarla «impresa». */
const FRACCION_IMPRENTA = 0.6;

/**
 * ¿Esta línea del sidecar es texto IMPRESO de la plantilla, o es tinta del papel
 * (rúbrica, raya de firmar, palos del cuadro) que el OCR de campo leyó como texto?
 *
 * El POR QUÉ: la auditoría de T5 sobre la referencia de campo (sidecar-campo.json)
 * midió tres líneas que no son etiquetas pero T5 denunciaba como tales:
 *   - «AS Fecha de entrega» (conf de LÍNEA 0,82 — alta: PSM3 fusiona en una sola
 *     línea la rúbrica y el rótulo vecino de la misma base). La palabra «AS» es
 *     la rúbrica manuscrita: conf 0,38 y caja 237×40 px para DOS LETRAS — la
 *     mancha de tinta desborda con creces lo que escribe una imprenta.
 *   - «——E——  —— 18 de noviembre de 2026»: la raya impresa de firmar leída con
 *     conf 0 sobre una caja de 363×37 px.
 *   - «| DATOS DE LA COMPRA ]»: los verticales son bordes del cuadro (conf 0,63
 *     y 0,79 en cajas de 2 px de ancho), no glifos de letra.
 * Filtrar por conf de LÍNEA no las separa (la primera viene en 0,82); lo que sí
 * las separa es la evidencia por PALABRA: la tinta se lee con conf baja y ocupa
 * un área enorme en proporción a sus caracteres, el texto impreso ocupa el
 * ancho normal de sus letras con conf alta. Por eso el predicado pesa la
 * confianza POR ÁREA de cada palabra: un token sin ≥2 alfanuméricos («|», «]»,
 * «——») o con conf < 0,5 nunca cuenta como imprenta, y la línea solo es
 * etiqueta si ≥60 % de su área son palabras imprentadas. Las etiquetas reales
 * («Firma del comprador o autorizado», la frase declaratoria…) pasan holgadas;
 * los fantasmas de tinta quedan fuera. Sin palabras en el sidecar no hay
 * evidencia para distinguir: se asume IMPRESA — T5 prefiere un falso positivo a
 * regalarse la trampa R2 (la caja tragándose un rótulo).
 */
export function pareceTextoImpreso(l: LineaOcr): boolean {
  const pals = (l.palabras ?? []) as { texto?: string; conf?: number; bbox?: [number, number, number, number] }[];
  if (!pals.length) return true;
  let areaTotal = 0;
  let areaImprenta = 0;
  for (const w of pals) {
    const b = w.bbox;
    if (!b) continue;
    const area = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
    if (area <= 0) continue;
    areaTotal += area;
    // «Alfanumérico» incluye letras acentuadas (\p{L}) y dígitos; un token sin
    // dos de ellos («|», «]», «—», «y», «4») es trazo o ruido, no rótulo.
    const alnum = ((w.texto ?? '').match(/[\p{L}\p{N}]/gu) ?? []).length;
    if (alnum >= 2 && (w.conf ?? 1) >= CONF_PAROLA_IMPRENTA) areaImprenta += area;
  }
  if (areaTotal <= 0) return true;
  return areaImprenta / areaTotal >= FRACCION_IMPRENTA;
}

export interface Sidecar {
  /** Opcional: los sidecars que vuelca `verificar-impresos.ts --volcar` no llevan nombre
   *  de raster (son líneas de su propio OCR, no la lectura de la app). Sin el `?` el tipo
   *  mentía y la leyenda de T4 reventaba con `s.imagen.replace` sobre `undefined`. */
  imagen?: string;
  imagenHash?: string;
  dims: { w: number; h: number };
  lineas: { texto: string; bbox: [number, number, number, number]; palabras?: unknown[]; conf?: number }[];
}

export interface Chequeo {
  id: string;
  titulo: string;
  estado: 'PASS' | 'FALLO' | 'PARCIAL' | 'N/A';
  detalle: string[];
}

const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

/** Similitud sobre texto normalizado (el motor compara así: minúsculas, sin acentos). */
export function similitud(a: string, b: string): number {
  const na = normTxt(a);
  const nb = normTxt(b);
  if (!na || !nb) return 0;
  return 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
}

const lineasDe = (s: Sidecar): (LineaOcr & { conf: number })[] =>
  (s.lineas || []).map(
    (l) => ({ texto: l.texto, bbox: l.bbox, conf: l.conf ?? 1, palabras: l.palabras || [] }) as LineaOcr & { conf: number },
  );

const rect = (x: number, y: number, w: number, h: number): RectNorm => ({ x, y, w, h });

/**
 * Trampas T1-T8. `ref` = sidecar de la hoja de referencia usada para autorar;
 * `refOtro`/`contra` = el papel con el que no se puede confundir (exclusividad);
 * `lote` = las DEMÁS hojas fotografiadas del mismo formato. Con `lote`, T2/T4 se corren
 * sobre cada hoja y el veredicto es el PEOR caso: una sola referencia no puede acotar
 * una banda, porque lo que desplaza el ancla es el corrimiento del papel entre hojas.
 */
export function trampas(
  molde: MoldeUniversal,
  opts: { ref?: Sidecar; refOtro?: Sidecar; contra?: MoldeUniversal; lote?: Sidecar[] } = {},
): Chequeo[] {
  const out: Chequeo[] = [];
  const push = (id: string, titulo: string, estado: Chequeo['estado'], detalle: string[] = []): void => {
    out.push({ id, titulo, estado, detalle });
  };
  const pag = 1;
  const vocab = vocabDeRotulos(molde, pag);
  const ref = molde.paginasRef?.find((p: { pagina: number }) => p.pagina === pag) as
    | { imagen?: string; ocrRef?: string; imagenHash?: string; votosRef?: { texto: string; x: number; y: number }[] }
    | undefined;
  const votos = ref?.votosRef ?? [];
  const campos = (molde.campos ?? []) as CampoUniversal[];
  const lineas = opts.ref ? lineasDe(opts.ref) : [];
  const dims = opts.ref?.dims ?? { w: 1, h: 1 };

  // ── T1 · los votos son rótulos DECLARADOS, no palabras del papel ──────────────
  {
    const noDeclarados = votos.filter((v) => !vocab.includes(v.texto)).map((v) => `"${v.texto}"`);
    const variables = vocab
      .map((t) => [t, sospechaDeDatoVariable(t)] as const)
      .filter(([, r]) => r)
      .map(([t, r]) => `"${t}" parece dato variable (${r})`);
    push(
      'T1',
      'votos ⊆ rótulos declarados y cero dato-variable en el vocabulario',
      noDeclarados.length || variables.length ? 'FALLO' : 'PASS',
      [
        `${votos.length} votos, ${vocab.length} rótulos declarados`,
        ...noDeclarados.slice(0, 8).map((t) => `voto NO declarado: ${t}`),
        ...variables.slice(0, 8),
      ],
    );
  }

  // ── T2 · cada ancla resuelve DONDE el molde dice y ninguna roba la etiqueta de otra ──
  {
    if (!opts.ref) push('T2', 'anclas que resuelven en su propia etiqueta', 'N/A', ['sin --ref']);
    else {
      const fallos: string[] = [];
      const resueltas = new Map<string, [number, number]>();
      for (const c of campos) {
        const a = c.ancla;
        if (!a?.texto) continue;
        if (!a.rect) {
          if (c.estrategia === 'ancla_relativa') fallos.push(`${c.id}: ancla sin rect medido (no se puede proyectar)`);
          continue;
        }
        const aps = aparicionesDeAncla(a.texto, lineas, dims, a.rect);
        if (!aps.length) {
          fallos.push(`${c.id}: "${a.texto}" no aparece donde el molde lo sitúa`);
          continue;
        }
        const [cx, cy] = centro(aps[0].rect);
        const [dx, dy] = centro(a.rect);
        if (Math.abs(cx - dx) > 0.02 || Math.abs(cy - dy) > 0.02) {
          fallos.push(`${c.id}: el rótulo se lee en ${r4(cx)},${r4(cy)} pero el molde dice ${r4(dx)},${r4(dy)} (rect copiado de otro campo)`);
        }
        for (const [otro, p] of resueltas) {
          if (Math.abs(p[0] - cx) < 0.01 && Math.abs(p[1] - cy) < 0.01) {
            fallos.push(`${c.id} y ${otro} anclan a la MISMA etiqueta física`);
          }
        }
        resueltas.set(c.id, [cx, cy]);
      }
      push('T2', 'anclas que resuelven en su propia etiqueta', fallos.length ? 'FALLO' : 'PASS', [
        `${resueltas.size} anclas comprobadas contra la referencia`,
        ...fallos.slice(0, 8),
      ]);
    }
  }

  // ── T3 · un rótulo duplicado en la hoja NO vota: hay que partirlo ─────────────
  {
    if (!opts.ref) push('T3', 'rótulos con >1 aparición desambiguados', 'N/A', ['sin --ref']);
    else {
      const duplicados: string[] = [];
      const sinRemedio: string[] = [];
      for (const c of campos) {
        const propio = c.ancla?.texto;
        if (!propio) continue;
        const aps = aparicionesDeAncla(propio, lineas, dims);
        if (aps.length < 2) continue;
        duplicados.push(`${c.id}: "${propio}" × ${aps.length} @ ${aps.map((a) => centro(a.rect).map(r4).join(','))}`);
        const enFaro = c.zona_busqueda ? aps.filter((a) => dentro(a.rect, c.zona_busqueda as RectNorm, 0.004)) : aps;
        const remedio =
          enFaro.length === 1 || (c.desambiguadores?.length ?? 0) + (c.ancla?.desambiguadores?.length ?? 0) > 0;
        if (!remedio) sinRemedio.push(`${c.id}: ni el faro ni los desambiguadores dejan UNA sola aparición`);
      }
      push(
        'T3',
        'rótulos con >1 aparición desambiguados',
        sinRemedio.length ? 'FALLO' : 'PASS',
        [`${duplicados.length} rótulos duplicados en la referencia`, ...duplicados.slice(0, 6), ...sinRemedio],
      );
    }
  }

  // ── T4 · la banda lee hondo, no se come su rótulo ni el del vecino ─────────────
  //
  // Se corre contra TODAS las hojas (`--ref` + `--lote`), no solo la referencia. Motivo
  // medido 2026-12-03: con `--ref` = a-04 el mismo molde daba T4 PASS y la trampa R11
  // estaba viva en a-02 (`calle = "“DATOS"`) y en a-04/b-01 (`articulo = "Descripción:"`);
  // lo que cambia no es el formato sino DÓNDE cae el ancla cuando el papel se corre.
  {
    const hojas: Sidecar[] = [opts.ref, ...(opts.lote ?? [])].filter((s): s is Sidecar => !!s);
    if (!hojas.length) push('T4', 'banda de lectura limpia y con tamaño', 'N/A', ['sin --ref']);
    else {
      const fallos: string[] = [];
      const banderas: string[] = [];
      const notas: string[] = [];
      let revisados = 0;
      const rel = (i: number) => (hojas.length === 1 ? '' : `${i === 0 ? 'REF' : `H${i}`} · `);
      hojas.forEach((s, i) => {
        const ls = lineasDe(s);
        const dm = s.dims ?? { w: 1, h: 1 };
        for (const c of campos.filter((x) => x.estrategia === 'ancla_relacional'
          // `linea_del_rotulo` NO necesita `ancla.rect` para resolver (la banda la cota la
          // línea leída). Ex incluirla aquí es dejar sin auditar la estrategia nueva.
          && (x.ancla?.rect || x.relacion?.que === 'linea_del_rotulo') && x.zona_busqueda)) {
          if (i === 0) revisados++;
          const res = resolverRectRelacional(c, ls, dm.w, dm.h, undefined, vocabDeRotulos(molde, c.pagina));
          if (i === 0) {
            for (const b of res?.banderasRelacionales ?? []) {
              // `banda_recortada_a_la_fila` es el CONTRATO de `linea_del_rotulo` cumplido
              // (la holgura declarada no puede cruzar el corte ni bajar de la fila), no un
              // defecto de autoría: se reporta, no decide el veredicto.
              if (b === 'banda_recortada_a_la_fila') notas.push(`${c.id}: ${b}`);
              else if (b !== 'ancla_respaldo') banderas.push(`${c.id}: ${b}`);
            }
            if (res?.ambiguo) banderas.push(`${c.id}: relacion_ambigua`);
          }
          if (!res) continue;
          // `res.rect` ES la banda que el motor va a leer: `bandaAdyacente(ancla de ESTA
          // hoja, faro) + aplicarFinura(zona) + clampRect`. No se redrawaja aquí — se audita
          // la geometría real de la corrida, ancla medida incluida.
          const banda = res.rect as RectNorm;
          // `linea_del_rotulo` cotiza contra la LÍNEA LEÍDA: su alto ES el alto del cuerpo
          // de letra impreso (medido: 0,008 en a-02 para «N.º Recibo»). Exigirle el mínimo
          // absoluto de las bandas por faro castiga al molde por el tamaño de la fuente del
          // papel, así que aquí la comparación es contra la fila que la originó: la banda
          // tiene que cubrirla, no superar una cota inventada.
          const esCotaDeLinea = c.relacion?.que === 'linea_del_rotulo';
          const idxFila = esCotaDeLinea ? lineaQueContiene(res.ancla_rect ?? banda, ls, dm.h) : -1;
          const fila = idxFila >= 0 ? ls[idxFila] : undefined;
          const altoFila = fila ? (fila.bbox[3] - fila.bbox[1]) / dm.h : 0;
          // Solo tiene sentido comparar contra la fila cuando la banda SALIÓ de la fila:
          // si el ancla no está en esta hoja (`fuente:'referencia'`), la banda es la holgura
          // declarada y se juzga con la cota absoluta de siempre.
          const cotaDeLinea = esCotaDeLinea && res.fuente === 'ancla' && altoFila > 0;
          const altoSuficiente = cotaDeLinea ? banda.h >= altoFila * 0.8 : banda.h > 0.008;
          if (!(banda.w > 0.01) || !altoSuficiente) {
            fallos.push(
              `${rel(i)}${c.id}: banda ${r4(banda.w)}×${r4(banda.h)}${
                cotaDeLinea ? ` (fila impresa ${r4(altoFila)})` : ''
              } — el faro no deja hueco donde leer`,
            );
          }
          for (const l of ls) {
            const c2 = rect(l.bbox[0] / dm.w, l.bbox[1] / dm.h, (l.bbox[2] - l.bbox[0]) / dm.w, (l.bbox[3] - l.bbox[1]) / dm.h);
            if (!dentro(c2, banda, 0)) continue;
            if (similitud(l.texto, c.ancla!.texto) >= SIMILITUD_MAX) {
              fallos.push(`${rel(i)}${c.id}: la banda de lectura contiene "${l.texto}" que casa con su propio rótulo`);
            }
            // Segunda mitad de la trampa: con la banda ancla-relativa (`finura.h`) el alto
            // ya no lo limita el faro, así que puede estirarse hasta la etiqueta de abajo y
            // leer el rótulo AJENO como si fuera valor. La referencia es papel impreso, así
            // que esta comprobación se hace con la geometría real de la hoja, no dibujada.
            for (const otro of campos) {
              if (otro.id === c.id || !otro.ancla?.texto) continue;
              if (similitud(l.texto, otro.ancla.texto) < SIMILITUD_MAX) continue;
              fallos.push(
                `${rel(i)}${c.id}: su banda (${r4(banda.y)}..${r4(banda.y + banda.h)}) se traga el rótulo "${l.texto}" del campo ${otro.id}`,
              );
            }
          }
        }
      });
      const leyenda = fallos.length
        ? hojas
            .map((s, i) => `${i === 0 ? 'REF' : `H${i}`}=${(s.imagen ?? 'sin raster').replace(/^.*[\\/]/, '')}`)
            .filter((x) => fallos.some((f) => f.startsWith(`${x.split('=')[0]} · `)))
        : [];
      push('T4', 'banda de lectura limpia y con tamaño', fallos.length || banderas.length ? 'FALLO' : 'PASS', [
        `${revisados} campos relacionales × ${hojas.length} hoja(s)`,
        ...fallos.slice(0, 8),
        ...banderas.slice(0, 8),
        ...(notas.length ? [`notas: ${notas.slice(0, 6).join(', ')}`] : []),
        ...leyenda,
      ]);
    }
  }

  // ── T5 · el faro contiene el ancla y no se sale de la hoja ────────────────────
  {
    const fallos: string[] = [];
    const fantasmas: string[] = [];
    for (const c of campos) {
      const a = c.ancla?.rect as RectNorm | undefined;
      const faro = c.zona_busqueda as RectNorm | undefined;
      if (faro) {
        if (faro.x < 0 || faro.y < 0 || faro.x + faro.w > 1.0001 || faro.y + faro.h > 1.0001) {
          fallos.push(`${c.id}: zona_busqueda fuera de la hoja`);
        }
        if (a && !dentro(a, faro, 0.005)) fallos.push(`${c.id}: el ancla medida (${centro(a).map(r4)}) queda fuera del faro`);
      }
      if (c.estrategia === 'ancla_relativa' && a && c.zona) {
        const caja = rect(a.x + c.zona.x, a.y + c.zona.y, c.zona.w, c.zona.h);
        if (caja.x < 0 || caja.y < 0 || caja.x + caja.w > 1.0001 || caja.y + caja.h > 1.0001) {
          fallos.push(`${c.id}: la caja de tinta (${caja.x.toFixed(3)},${caja.y.toFixed(3)}) se sale de la hoja`);
        }
        // La caja de un campo de tinta no puede tragarse texto impreso: el motor
        // mide densidad de tinta y leería el rótulo como trazo (fallo medido en el
        // recibo). `rectTintaEfectivo` descuenta la franja del rótulo, pero la
        // receta no debe depender de ese rescate.
        if (opts.ref && !(caja.w > 0 && caja.h > 0)) fallos.push(`${c.id}: caja de tinta degenerada`);
        if (opts.ref) {
          for (const l of lineas) {
            const lr = rect(l.bbox[0] / dims.w, l.bbox[1] / dims.h, (l.bbox[2] - l.bbox[0]) / dims.w, (l.bbox[3] - l.bbox[1]) / dims.h);
            const solape = Math.max(0, Math.min(caja.x + caja.w, lr.x + lr.w) - Math.max(caja.x, lr.x)) *
              Math.max(0, Math.min(caja.y + caja.h, lr.y + lr.h) - Math.max(caja.y, lr.y));
            if (lr.w * lr.h > 0 && solape / (lr.w * lr.h) > 0.5) {
              // La caja pisa la línea, pero eso SOLO es la trampa R2 si la línea es
              // texto IMPRESO: con el OCR de campo, la rúbrica y la raya de firmar
              // llegan como «líneas» fusionadas con el rótulo vecino (ver el POR QUÉ
              // en `pareceTextoImpreso`). Descartar el fantasma aquí no debilita la
              // guarda: una etiqueta real sobre la caja sigue cayendo igual que antes.
              if (!pareceTextoImpreso(l)) {
                fantasmas.push(`${c.id}: línea fantasma descartada "${l.texto}" (conf ${l.conf}, tinta leída como texto)`);
                continue;
              }
              fallos.push(`${c.id}: la caja de tinta cubre "${l.texto}" (texto impreso medido como firma)`);
            }
          }
        }
      }
    }
    push('T5', 'faro contiene el ancla y nada se sale de la hoja', fallos.length ? 'FALLO' : 'PASS', (fallos.length ? fallos : fantasmas).slice(0, 10) as string[]);
  }

  // ── T6 · exclusividad: este papel no es el otro ───────────────────────────────
  {
    const detalle: string[] = [];
    let ok = true;
    if (!opts.ref) push('T6', 'exclusividad entre formatos', 'N/A', ['sin --ref']);
    else {
      const propio = evaluarIdentificacion(molde, lineas);
      if (!propio) {
        // Sin anclas propias no hay exclusividad que probar: FALLO (y T7 dice por qué).
        // Salir aquí con `return` se comería T7 y T8, que son guardas independientes.
        push('T6', 'exclusividad entre formatos', 'FALLO', [
          'el molde no declara identificacion.anclas: no se puede probar que sea ESTE papel y no otro',
        ]);
      } else {
        detalle.push(`en su propia referencia: ${propio.hits}/${propio.minimo} anclas → ${propio.identificado ? 'identificado' : 'NO'}`);
        if (!propio.identificado) ok = false;
        let probadas = 0;
        let sinProbar = 0;
        if (opts.refOtro) {
          const ajeno = evaluarIdentificacion(molde, lineasDe(opts.refOtro));
          probadas++;
          detalle.push(`en la referencia del OTRO papel: ${ajeno?.hits}/${ajeno?.minimo} anclas → ${ajeno?.identificado ? 'COLISIONA' : 'no se identifica'}`);
          if (ajeno?.identificado) ok = false;
        }
        if (opts.contra) {
          const vuelta = evaluarIdentificacion(opts.contra, lineas);
          // `null` = el otro molde es legacy y no opina: esa dirección queda SIN probar;
          // contarla como «no colisiona» aprobaría la exclusividad por ignorancia.
          if (!vuelta) {
            sinProbar++;
            detalle.push('el molde contra no declara identificacion.anclas: la vuelta NO se probó');
          } else {
            probadas++;
            detalle.push(`el molde contra (--contra) en ESTA referencia: ${vuelta.hits}/${vuelta.minimo} → ${vuelta.identificado ? 'COLISIONA' : 'no se identifica'}`);
            if (vuelta.identificado) ok = false;
          }
        }
        // La guarda se llama EXCLUSIVIDAD: sin el otro papel no hay nada probado, y una
        // guarda no ejecutada no puede aprobar (por eso es N/A y no PASS).
        if (!probadas) {
          detalle.push('sin --ref-otro ni --contra: no se probó que este papel no sea el otro');
          ok = false;
        }
        // Y si se probó UNA dirección pero la otra no, tampoco es PASS: es PARCIAL
        // (refutación externa 2026-12-03: con solo `--ref-otro`, y `--contra` mudo, la tabla
        // decía PASS con media guarda ejecutada).
        push(
          'T6',
          'exclusividad entre formatos',
          !probadas ? 'N/A' : !ok ? 'FALLO' : sinProbar ? 'PARCIAL' : 'PASS',
          detalle,
        );
      }
    }
  }

  // ── T7 · contrato y coherencia de metadatos ──────────────────────────────────
  {
    const errores = erroresContrato(molde);
    const huella = (molde.huella ?? {}) as { frasesClave?: string[] };
    const frases = huella.frasesClave ?? [];
    const ids = new Set(campos.map((c) => c.id));
    const resumen = ((molde.meta as { resumen?: { campos?: string[] } } | undefined)?.resumen?.campos ?? []) as string[];
    const faltanUmbrales = campos
      .filter((c) => {
        const heredado = (molde.herencia as Record<string, { umbral?: number }> | undefined)?.[c.tipo]?.umbral;
        return c.umbral === undefined && heredado === undefined;
      })
      .map((c) => c.id);
    const fallos = [
      ...(errores.length ? errores : []),
      ...(esMoldeUniversal(molde) ? [] : ['esMoldeUniversal = false']),
      ...(frases.length >= 3 && frases.length <= 5 ? [] : [`huella.frasesClave = ${frases.length} (se piden 3-5)`]),
      ...((molde.identificacion?.anclas?.length ?? 0) >= 2 ? [] : ['identificacion.anclas < 2']),
      ...(faltanUmbrales.length ? [`sin umbral propio ni heredado: ${faltanUmbrales.join(', ')}`] : []),
      ...resumen.filter((r) => !ids.has(r)).map((r) => `meta.resumen.campos menciona "${r}", que no existe`),
    ];
    push('T7', 'contrato, huella e identificación coherentes', fallos.length ? 'FALLO' : 'PASS', [
      `campos ${campos.length} · huella ${frases.length} frases · anclas ${molde.identificacion?.anclas?.length ?? 0}`,
      ...fallos.slice(0, 10),
    ]);
  }

  // ── T8 · los votos son DE esta hoja, no copiados de otra ──────────────────────
  {
    if (!opts.ref) push('T8', 'paginasRef corresponde al sidecar auditado', 'N/A', ['sin --ref']);
    else {
      const uuid = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(ref?.imagen ?? '')?.[1];
      const fallos: string[] = [];
      if (opts.ref.imagenHash && ref?.imagenHash !== opts.ref.imagenHash) {
        fallos.push(`imagenHash del molde (${(ref?.imagenHash ?? 'ausente').slice(0, 12)}…) ≠ sidecar (${opts.ref.imagenHash.slice(0, 12)}…)`);
      }
      if (uuid && ref?.ocrRef && !ref.ocrRef.endsWith(uuid)) fallos.push(`ocrRef no apunta al uuid de la imagen (${uuid})`);
      const recalculados = votosAnclasRef(molde, pag, { lineas, dims });
      const faltan = recalculados.filter((v) => !votos.some((w) => w.texto === v.texto)).map((v) => v.texto);
      const sobran = votos.filter((w) => !recalculados.some((v) => v.texto === w.texto)).map((w) => w.texto);
      if (faltan.length) fallos.push(`votos que la hoja produce y el molde no guarda: ${faltan.slice(0, 5).join(', ')}`);
      if (sobran.length) fallos.push(`votos guardados que esta hoja NO produce: ${sobran.slice(0, 5).join(', ')}`);
      for (const v of recalculados) {
        const w = votos.find((x) => x.texto === v.texto);
        if (w && (Math.abs(w.x - v.x) > 0.002 || Math.abs(w.y - v.y) > 0.002)) {
          fallos.push(`"${v.texto}" desplazado: guardado ${r4(w.x)},${r4(w.y)} vs medido ${r4(v.x)},${r4(v.y)}`);
        }
      }
      push('T8', 'paginasRef corresponde al sidecar auditado', fallos.length ? 'FALLO' : 'PASS', [
        `${recalculados.length} votos recalculados sobre el sidecar`,
        ...fallos.slice(0, 8),
      ]);
    }
  }

  return out;
}

// ───────────────────────────────────────────────────────────────────────────── CLI
if (import.meta.main) {
const ruta = process.argv[2];
if (!ruta) {
  console.error(
    'uso: bun run scripts/validar-molde.ts <molde.json> [--sobre] [--trampas --ref <sidecar.json> [--lote <glob|dir|a.json,b.json>] [--ref-otro <sidecar> --contra <molde>]]',
  );
  process.exit(2);
}
const molde = JSON.parse(readFileSync(ruta, 'utf8'));
const errores = erroresContrato(molde);
console.log(`archivo: ${ruta}`);
console.log(`esMoldeUniversal: ${esMoldeUniversal(molde)}`);
console.log(`campos: ${Array.isArray(molde.campos) ? molde.campos.length : 0}`);
console.log(`erroresContrato: ${errores.length}`);
for (const e of errores) console.log(`  - ${e}`);
if (process.argv.includes('--sobre')) {
  console.log(`checksum: ${await checksumDeMolde(molde)}`);
}

let fallan = errores.length > 0;
if (process.argv.includes('--trampas')) {
  // Ruta de una opción: flag > env (documentado en el bloque de uso). El env permite
  // auditar desde otra máquina sin quemar rutas personales en ningún archivo.
  const rutaFlag = (flag: string, env?: string): string | null => {
    const i = process.argv.indexOf(flag);
    if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
    return (env ? process.env[env] : undefined) ?? null;
  };
  const lee = (flag: string, env?: string): Sidecar | undefined => {
    const ruta = rutaFlag(flag, env);
    if (!ruta) return undefined;
    return JSON.parse(readFileSync(ruta, 'utf8')) as Sidecar;
  };
  // `--lote <glob|dir|a.json,b.json>` (o `MOLDE_LOTE`): las demás hojas fotografiadas
  // del mismo formato.
  // T4 las audita todas; sin esto, el veredicto de la banda depende de qué hoja se
  // eligió para autorar (refutado 2026-12-03: con a-04 T4 PASS, con a-02 T4 FALLO).
  const leeLote = (): Sidecar[] => {
    const val = rutaFlag('--lote', 'MOLDE_LOTE');
    if (!val) return [];
    let rutas: string[] = [];
    if (val.includes('*')) {
      const base = val.slice(0, val.lastIndexOf('/') + 1) || '.';
      const pat = val.slice(base.length);
      rutas = readdirSync(base)
        .filter((f) => new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(f))
        .map((f) => `${base}/${f}`);
    } else if (existsSync(val) && statSync(val).isDirectory()) {
      rutas = readdirSync(val)
        .filter((f) => f.endsWith('.ocr.json'))
        .map((f) => `${val}/${f}`);
    } else rutas = val.split(',').map((s) => s.trim()).filter(Boolean);
    return rutas.map((r) => JSON.parse(readFileSync(r, 'utf8')) as Sidecar);
  };
  const contraRuta = (() => {
    const i = process.argv.indexOf('--contra');
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
  })();
  const chequeos = trampas(molde as MoldeUniversal, {
    ref: lee('--ref', 'MOLDE_REF'),
    refOtro: lee('--ref-otro', 'MOLDE_REF_OTRO'),
    lote: leeLote(),
    contra: contraRuta ? (JSON.parse(readFileSync(contraRuta, 'utf8')) as MoldeUniversal) : undefined,
  });
  console.log('');
  console.log('| # | check | estado | detalle |');
  console.log('|---|---|---|---|');
  for (const c of chequeos) {
    console.log(`| ${c.id} | ${c.titulo} | ${c.estado} | ${c.detalle.join(' · ') || '—'} |`);
    if (c.estado === 'FALLO') fallan = true;
  }
  const na = chequeos.filter((c) => c.estado === 'N/A').map((c) => c.id);
  if (na.length) console.log(`\nchecks sin ejecutar (falta opción): ${na.join(', ')}`);
  const par = chequeos.filter((c) => c.estado === 'PARCIAL').map((c) => c.id);
  if (par.length) console.log(`checks a medias (una dirección sin medir): ${par.join(', ')}`);
}
process.exit(fallan ? 1 : 0);
}
