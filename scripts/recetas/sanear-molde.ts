/**
 * sanear-molde.ts — convierte un molde del corpus (que leyó papel real) en un FIXTURE
 * VERSIONABLE, y deja constancia de lo que cambió.
 *
 * Por qué existe, medido 2026-12-04: `__fixtures__/e14_acta.molde.json` está en el repo
 * desde `af6f646` (PR #19, 2026-11-27) y ancla dos campos de presencia sobre el nombre
 * impreso de dos candidatos. `scripts/verificar-dato-personal.mjs` no lo vio NUNCA porque
 * su lista negra se construye con los VALORES del GT curado (`gt-campos.mjs`) y el GT no
 * tiene actas: el nombre de un documento sin verdad curada es invisible para la guarda.
 * Contados con `git ls-files`: 10 archivos rastreados llevan nombre o municipio del papel
 * de acta (fila #56 de `docs/CAMBIOS.md`). Regla del dueño: «nada de escribir en docs
 * números de cédula o nombres de particulares (ni como ejemplo)».
 *
 * Qué hace, todo mecánico (cero memoria de documento — regla 6):
 *
 *  1. ROTULARÍA. Una ancla solo puede ser RÓTULO DEL FORMULARIO. `esRotulo` exige que
 *     cada palabra de la cadena esté en `ROTULOS`: vocabulario de etiquetas administrativas,
 *     no nombres. Lo que no pasa deja de ser ancla.
 *  2. RE-ANCLADO DE ROL. Para las firmas hay receta por familia: se vuelven a anclar al
 *     RÓTULO DE ROL medido en el sidecar de la referencia (R16) conservando la caja que el
 *     molde ya resolvía — la geometría no es dato personal, el nombre sí.
 *  3. ZONA FIJA. Lo re-anclable que no tiene rótulo de rol declarado pasa a `zona_fija`
 *     con la caja RESUELTA (composición del motor, `x_absoluto` incluido: universal-engine
 *     :663 y :1357). El fixture no cambia de comportamiento, cambia de puntero.
 *  4. PATRONES. Un `patron` que transcribe el valor del papel («115», «01 ANTIOQUIA»,
 *     «.*CONSERVADOR.*») no es una forma: se genérica (`\d{1,4}`) si solo había dígitos y
 *     se retira si había palabras.
 *  5. PROSA. `etiqueta` se deriva del `id`; `nota`, `nombre` y `descripcion` salen de la
 *     receta; `meta` se reduce a las claves que no citan el papel.
 *  6. IDENTIFICACION. Se declara `identificacion.anclas` con rótulos exclusivos y
 *     `minimo >= 2`, y cada ancla se CONTRASTA contra el sidecar de la página de
 *     referencia: un rótulo que no aparece no entra (regla 7: no se inventa).
 *
 * AUTO-CHEQUEO (lo que hace publicable la salida): ningún texto declarado «contenido del
 * papel» aparece en el JSON de salida, y toda ancla que sobrevive es rotularía. Si algo
 * falla, salida != 0 y no se escribe el archivo. El log no imprime el nombre: imprime
 * conteos y longitudes, porque una guarda que copia lo que caza replica la infracción.
 *
 * Uso:
 *   bun scripts/recetas/sanear-molde.ts --entrada <corpus.molde.json> \
 *        --salida <fixtures>/<nombre>.molde.json --familia e26_acta \
 *        --sidecars <dir con *.sidecar.json de la referencia>
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { erroresContrato } from '../../packages/scanner-core/src/contract/contrato';
import type { CampoUniversal, MoldeUniversal, RectNorm } from '../../packages/scanner-core/molde/universal-types';

/** Rótulos de formulario del español administrativo (actas, recibos, comprobantes).
 *  Sin acentos y en mayúsculas: `palabras()` normaliza antes de comparar.
 *  Añadir una palabra = certificar que es ETIQUETA IMPRESA y no dato del papel; por eso
 *  está aquí y no en un molde. La puerta de atrás sería un comodín: no hay.
 *
 *  OJO con el formato: la lista se parte por espacios, así que un comentario dentro del
 *  template se vuelve vocabulario («generan», «papel», «estudio»…) y regalaba la puerta que
 *  esta lista cierra. Las palabras de las HERRAMIENTAS que sí van (no vienen del papel): las
 *  clases de layout de ppDocLayout —«Pie 1», «Imagen 3», «Cabecera 1», «Texto 12»— y las
 *  etiquetas del mapa de tipos de Studio —«Presencia», «Casilla», «OMR»—. */
const ROTULOS = new Set(`
ACTA ACTAS PARCIAL PARCIALES ESCRUTINIO ESCUTINIO REPUBLICA COLOMBIA ORGANIZACION UNION
ELECCIONES ELECCION AUTORIDADES TERRITORIALES TERRITORIAL DEPARTAMENTO MUNICIPIO DPTO DEPTO
MESA ZONA PUESTO PAIS LUGAR CONSULADO DIVIPOL CIRCUNSCRIPCION
TOTAL TOTALES VOTANTES VOTOS VOTO EMITIDOS NULOS NULO BLANCO EN NO MARCADOS URNA INCINERADOS
SUMA UMBRAL CIFRA REPARTIDORA CURULES CALCULO PARTIDO PARTIDOS MOVIMIENTO POLITICO POLITICOS
QUE SUPERAN DECLARATORIA ELECTOS TABLA RESUMEN VOTACION JURADO JURADOS FIRMA FIRMAS SECRETARIO
SECRETARIOS SECRETARIA MIEMBROS COMISION ESCRUTADORA ESCRUTINIOS CONSTANCIAS CONSTANCIA HUBO
RECUENTO PAG PAGINA PAGES FECHA HORA LISTA CANDIDATO CANDIDATOS NOMBRE APELLIDO APELLIDOS
TELEFONO DIRECCION ENTREGA ARTICULO PRODUCTO OPERACION DESCRIPCION COMPRADOR AUTORIZADO
DNI CIF RECIBI LA SUMA EN CONCEPTO FORMA PAGO RECIBO NUMERO NRO IMPORTE EUROS MONEDA
CONCEPTO DATOS COMPRA Y O A DE DEL AL POR ES SIN UN UNA CON PARA EL LOS LAS S D N M F
PIE IMAGEN IMAGES CABECERA ENCABEZADO TEXTO TEXTOS PRESENCIA CASILLA OMR MARKER
FOOTER HEADER IMAGE TEXT NUMBER TITLE PARAGRAPH DOC TABLE CAPTION FORMULA LIST SECTION
`.split(/\s+/).filter(Boolean));

/** Convierte «Pág. 1 de 6» → [PAG, 1, DE, 6] (palabras alfabéticas; los dígitos se ignoran:
 *  un ancla puede llevar el número de fila o de firma sin dejar de ser rótulo). */
function palabras(texto: string): string[] {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter((p) => p.length > 0);
}

/** `true` si la cadena está hecha solo de etiquetas del formulario. */
export function esRotulo(texto: string): boolean {
  const ps = palabras(texto);
  // Sin palabras alfabéticas no hay rótulo: «1234» es contenido, no etiqueta.
  if (!ps.length) return false;
  return ps.every((p) => ROTULOS.has(p));
}

/** El `rect` que el motor RESUELVE hoy para el campo, replicando su composición:
 *  `zona_fija` = zona absoluta; `ancla_relativa` = ancla.rect + offset, con `x_absoluto`
 *  fijando x en la zona (universal-engine.ts:663 y :1357). */
export function cajaResuelta(campo: CampoUniversal): RectNorm | null {
  if (campo.estrategia === 'zona_fija') return { ...campo.zona };
  const ancla = campo.ancla ?? campo.anclas?.[0];
  const z = ancla?.zona ?? campo.zona;
  if (!z) return null;
  if (!ancla?.rect) return { ...z };
  const r5 = (v: number) => Math.round(v * 1e5) / 1e5;
  return {
    x: r5(campo.x_absoluto ? z.x : ancla.rect.x + z.x),
    y: r5(ancla.rect.y + z.y),
    w: r5(z.w),
    h: r5(z.h),
  };
}

type LineaSidecar = { texto: string; bbox: [number, number, number, number] };
type Sidecar = { imagen?: string; dims?: { w: number; h: number }; lineas?: LineaSidecar[] };

/** Página que nombra el sidecar: primer número del nombre de archivo (pag-01, p2…). */
function paginaDe(s: Sidecar, archivo: string): number {
  const m = /(\d+)/.exec(basename(archivo).replace(/\.sidecar\.json$/, ''));
  return m ? Number(m[1]) : 1;
}

export function cargarSidecars(dir: string): Map<number, Sidecar> {
  const salida = new Map<number, Sidecar>();
  if (!existsSync(dir)) return salida;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sidecar.json')).sort()) {
    const s = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Sidecar;
    const p = paginaDe(s, f);
    // Si hay dos sidecars de la misma página gana el que trae más líneas: la referencia.
    const previo = salida.get(p);
    if (!previo || (s.lineas?.length ?? 0) > (previo.lineas?.length ?? 0)) salida.set(p, s);
  }
  return salida;
}

/** Rect normalizado de la línea del sidecar que lleva la frase (null si no aparece:
 *  sin medición no se escribe geometría). */
function rectDeFrase(s: Sidecar | undefined, frase: string): RectNorm | null {
  if (!s?.lineas || !s.dims) return null;
  const buscar = palabras(frase).join(' ');
  for (const l of s.lineas) {
    if (!palabras(l.texto).join(' ').includes(buscar)) continue;
    const [x0, y0, x1, y1] = l.bbox;
    const r5 = (v: number) => Math.round(v * 1e5) / 1e5;
    return {
      x: r5(x0 / s.dims.w),
      y: r5(y0 / s.dims.h),
      w: r5((x1 - x0) / s.dims.w),
      h: r5((y1 - y0) / s.dims.h),
    };
  }
  return null;
}

/** `patron` que transcribe el VALOR del papel en vez de su forma. */
function patronEsValor(patron: string): boolean {
  const sinClases = patron.replace(/\\d\{[^}]*\}|\\w\{[^}]*\}|\[[^\]]*\]/g, '');
  if (/\d{2,}/.test(sinClases)) return true; // «115», «1\.?383», «175[.,]5» → «1755»
  const ps = palabras(sinClases);
  return ps.some((p) => !ROTULOS.has(p)); // «ANTIOQUIA», «CONSERVADOR»
}

function soloDigitos(patron: string): boolean {
  return palabras(patron).length === 0;
}

/** Etiqueta derivada del id: «firma_1_pag_3» → «Firma 1 · pág 3». Ninguna palabra del
 *  papel participa. */
function etiquetaDelId(id: string): string {
  const partes = id.split('_');
  const ult = partes[partes.length - 1];
  const pag = /^(\d+)$/.test(ult) && partes.includes('pag') ? Number(ult) : null;
  const cuerpo = (pag !== null ? partes.slice(0, -2) : partes).join(' ');
  const base = cuerpo.replace(/_/g, ' ').replace(/\b[a-záéíóúñ]/g, (c) => c.toUpperCase()).trim();
  return pag !== null ? `${base} · pág ${pag}` : base;
}

type Familia = {
  /** Archivo del fixture de salida (para poder re-ejercerlo sin rutas personales). */
  documento: string;
  nombre: string;
  descripcion: string;
  version: string;
  /** Re-anclado de rol: campos cuyo ancla es contenido variable y el formulario SÍ tiene
   *  rótulo de rol. `x` es la columna absoluta de la caja (se conserva la resuelta). */
  rol: { id: RegExp; frase: string }[];
  identificacion: { texto: string; variantes?: string[] }[];
  minimo: number;
};

const FAMILIAS: Record<string, Familia> = {
  e26_acta: {
    documento: 'acta/e26_parcial',
    nombre: 'Documento de escrutinio parcial (formulario electoral)',
    descripcion:
      'Molde saneado del acta de escrutinio parcial de 6 páginas: las anclas son rótulos ' +
      'impresos del formulario y las cajas de las firmas cuelgan del rótulo de ROL (R16). ' +
      'No declara nombres de firmantes ni de partidos: esos datos son variables del papel ' +
      '(regla 6) y quedarían escritos en la historia del repo (regla V6).',
    version: '2.0.0',
    rol: [
      { id: /^firma_1_pag_\d+$/, frase: 'MIEMBROS DE LA COMISION ESCRUTADORA' },
      { id: /^firma_2_pag_\d+$/, frase: 'MIEMBROS DE LA COMISION ESCRUTADORA' },
      { id: /^firma_3_pag_\d+$/, frase: 'SECRETARIO(S) DE LA COMISION ESCRUTADORA' },
    ],
    identificacion: [
      { texto: 'ACTA PARCIAL', variantes: ['ACTA PARCIAL DEL'] },
      { texto: 'ESCRUTINIO' },
      { texto: 'REPUBLICA DE', variantes: ['REPÚBLICA DE'] },
      { texto: 'ELECCIONES' },
      { texto: 'DEPARTAMENTO' },
      { texto: 'MUNICIPIO' },
      { texto: 'SECRETARIO(S) DE LA COMISION', variantes: ['SECRETARIO S DE LA COMISION'] },
    ],
    minimo: 3,
  },
  e14_acta: {
    documento: 'acta/e14_transmision',
    nombre: 'Documento E-14 de transmisión de resultados (formulario electoral)',
    descripcion:
      'Molde saneado del acta de transmisión de 2 páginas: anclas de divisorias y de rol ' +
      '(«FIRMA JURADO n»). Las filas de candidatos quedaron en zona fija porque el ' +
      'formulario imprime ahí el nombre de cada candidato, que es dato del papel.',
    version: '4.0.0',
    rol: [],
    identificacion: [
      { texto: 'ESCRUTINIO DE LOS', variantes: ['ESCRUTINIO DE LOS JURADOS'] },
      { texto: 'JURADOS DE', variantes: ['JURADOS DE MESA'] },
      { texto: 'REPUBLICA', variantes: ['REPÚBLICA'] },
      { texto: 'CONSULADO' },
      { texto: 'MESA' },
      { texto: 'ZONA' },
      { texto: 'LUGAR' },
    ],
    minimo: 3,
  },
};

export interface InformeSanear {
  archivo: string;
  familia: string;
  campos: number;
  reancladas: { id: string; frase: string }[];
  aZonaFija: string[];
  anclasRetiradas: string[];
  patronGenerico: string[];
  patronRetirado: string[];
  identificacion: { declaradas: number; medidas: number; ausentes: string[] };
  contrato: string[];
}

/** Firma que dejan en la `nota` las decisiones de este script: es lo que permite volver a
 *  correrlo sobre su propia salida sin que se borre la trazabilidad de lo convertido. */
const NOTA_TOOL = 'sanear-molde';

/** Cadenas del PROPIO contrato, no del papel: un molde dice `zona_fija` o `validando` tanto
 *  si es acta como si es recibo. Sin esta lista el auto-chequeo se queja de la palabra
 *  «validando» porque el molde de entrada también la tenía. */
const ESQUEMA = new Set([
  'universal', 'zona_fija', 'ancla_relativa', 'ancla_relacional',
  'texto', 'presencia', 'firma', 'checkbox', 'activo', 'validando', 'ninguno', 'es',
  'fila', 'columna', 'repetidor', 'seccion',
]);

/** Cadena «prohibida»: texto del molde de entrada que sale de un hueco donde puede haber
 *  dato del papel (anclas, notas, etiquetas, prosa de meta/layout). NO se camina el JSON
 *  entero: «universal», «ancla_relativa», «zona_fija» o la whitelist «0123456789» tampoco
 *  son rotularía y el primer ensayo devolvió 50 falsos positivos comparando contra ellos.
 *  Los `patron` tampoco entran: son formas, y la que transcribe un valor ya la retira
 *  `patronEsValor`. Se usa solo para el auto-chequeo, nunca se imprime. */
function textosProhibidos(molde: MoldeUniversal): Set<string> {
  const salida = new Set<string>();
  const ver = (t: unknown) => {
    if (typeof t !== 'string') return;
    const s = t.trim();
    if (s.length < 3 || ESQUEMA.has(s.toLowerCase()) || esRotulo(s)) return;
    salida.add(s);
  };
  for (const c of molde.campos) {
    ver(c.ancla?.texto);
    for (const d of c.ancla?.desambiguadores ?? []) ver(d);
    for (const a of c.anclas ?? []) {
      ver(a.texto);
      for (const d of a.desambiguadores ?? []) ver(d);
    }
    for (const d of c.desambiguadores ?? []) ver(d);
    ver(c.ancla_respaldo);
    ver(c.nota);
    ver(c.etiqueta);
  }
  ver(molde.nombre);
  ver(molde.descripcion);
  for (const v of Object.values(molde.meta ?? {})) {
    if (typeof v === 'string') ver(v);
  }
  for (const r of molde.layout?.reglas ?? []) ver(r.etiqueta);
  return salida;
}

export function sanearMolde(
  molde: MoldeUniversal,
  familiaClave: string,
  sidecars: Map<number, Sidecar>,
): { molde: MoldeUniversal; informe: InformeSanear } {
  const fam = FAMILIAS[familiaClave];
  if (!fam) throw new Error(`familia desconocida: ${familiaClave} (hay: ${Object.keys(FAMILIAS).join(', ')})`);
  const prohibidos = textosProhibidos(molde);

  const informe: InformeSanear = {
    archivo: '',
    familia: familiaClave,
    campos: molde.campos.length,
    reancladas: [],
    aZonaFija: [],
    anclasRetiradas: [],
    patronGenerico: [],
    patronRetirado: [],
    identificacion: { declaradas: fam.identificacion.length, medidas: 0, ausentes: [] },
    contrato: [],
  };

  const campos: CampoUniversal[] = molde.campos.map((origen) => {
    const c: CampoUniversal = JSON.parse(JSON.stringify(origen));
    // La `nota` del corpus es prosa escrita a mano sobre ESE papel («acepta CC …/importe
    // 1.250,00» medido en la ronda #53): no se versiona. Las notas de salida las escribe
    // este script y llevan su marca, que es lo que permite volver a correrlo sobre su
    // propia salida sin borrarse a sí mismo (el test de idempotencia).
    if (!c.nota?.includes(NOTA_TOOL)) delete c.nota;
    const anclaTexto = c.ancla?.texto ?? c.anclas?.[0]?.texto ?? c.ancla_respaldo;

    // — re-anclado de rol (R16): solo tiene sentido donde el formulario imprime el rol.
    const rol = fam.rol.find((r) => r.id.test(c.id));
    if (rol) {
      const caja = cajaResuelta(c);
      const rect = rectDeFrase(sidecars.get(c.pagina), rol.frase);
      if (caja && rect) {
        c.estrategia = 'ancla_relativa';
        c.x_absoluto = true;
        c.ancla = {
          texto: rol.frase,
          rect,
          ...(c.ancla?.desambiguadores?.length ? { desambiguadores: c.ancla.desambiguadores } : {}),
        };
        // La caja se conserva: x absoluta (columna del firmante dentro del bloque de rol)
        // e y relativa al rótulo, que es lo que persigue el arnés cuando la hoja baila.
        c.zona = { x: caja.x, y: Math.round((caja.y - rect.y) * 1e5) / 1e5, w: caja.w, h: caja.h };
        c.nota = `ancla re-ubicada al rótulo de rol del formulario: columna absoluta y altura colgando del rol (R16 · ${NOTA_TOOL})`;
        delete c.anclas;
        delete c.ancla_respaldo;
        informe.reancladas.push({ id: c.id, frase: rol.frase });
        return c;
      }
      informe.anclasRetiradas.push(`${c.id} (sin rótulo de rol medido en la página ${c.pagina})`);
    }

    // — ancla sobre contenido del papel → zona fija con la caja ya resuelta.
    if (anclaTexto !== undefined && !esRotulo(String(anclaTexto))) {
      const caja = cajaResuelta(c);
      if (!caja) {
        informe.anclasRetiradas.push(`${c.id} (sin caja resoluble: se conserva como estaba)`);
        return c;
      }
      c.estrategia = 'zona_fija';
      c.zona = caja;
      delete c.ancla;
      delete c.anclas;
      delete c.ancla_respaldo;
      delete c.desambiguadores;
      delete c.x_absoluto;
      c.nota = `ancla del corpus declarada sobre contenido variable del papel: la caja queda fija (regla 6 · ${NOTA_TOOL})`;
      informe.aZonaFija.push(c.id);
      return c;
    }

    // — ancla de rótulo: se queda, pero sin respaldo ni desambiguadores de contenido.
    if (c.ancla_respaldo && !esRotulo(c.ancla_respaldo)) delete c.ancla_respaldo;
    if (c.desambiguadores) c.desambiguadores = c.desambiguadores.filter((d) => esRotulo(d));
    if (c.anclas) {
      const buenas = c.anclas.filter((a) => esRotulo(a.texto));
      if (buenas.length === 0) delete c.anclas;
      else if (buenas.length !== c.anclas.length) c.anclas = buenas;
    }
    return c;
  });

  // — patrones que eran el valor del papel.
  for (const c of campos) {
    if (!c.patron) continue;
    if (!patronEsValor(c.patron)) continue;
    if (soloDigitos(c.patron)) {
      c.patron = '\\d{1,4}';
      informe.patronGenerico.push(c.id);
    } else {
      delete c.patron;
      informe.patronRetirado.push(c.id);
    }
  }

  // — identificación medida contra la referencia de la página 1.
  // Sin sidecars no hay referencia que medir (es el caso de correr la herramienta sobre su
  // propia salida): la lista declarada se acepta y la rotularía del auto-chequeo sigue
  // siendo la que no deja pasar un nombre.
  const ref = sidecars.get(1);
  const anclasId = fam.identificacion.filter((a) => {
    if (sidecars.size === 0) return true;
    if (!ref) return false;
    const hay = palabras((ref.lineas ?? []).map((l) => l.texto).join('  ')).join(' ').includes(palabras(a.texto).join(' '));
    if (!hay) informe.identificacion.ausentes.push(a.texto);
    return hay;
  });
  informe.identificacion.medidas = anclasId.length;

  const salida = {
    tipo: 'universal',
    version: fam.version,
    nombre: fam.nombre,
    descripcion: fam.descripcion,
    documento: fam.documento,
    idioma: molde.idioma ?? 'es',
    ...(anclasId.length >= 2 ? { identificacion: { anclas: anclasId, minimo: fam.minimo, pagina: 1 } } : {}),
    ...(molde.huella ? { huella: molde.huella } : {}),
    validaciones: molde.validaciones ?? [],
    campos: campos.map((c) => ({ ...c, etiqueta: etiquetaDelId(c.id) })),
    ...(molde.layout ? { layout: molde.layout } : {}),
    meta: {
      ...(typeof molde.meta?.docs === 'number' ? { docs: molde.meta.docs } : {}),
      ...(molde.meta?.etiquetas ? { etiquetas: molde.meta.etiquetas } : {}),
      estado: 'validando' as const,
      ...(molde.meta?.orden !== undefined ? { orden: String(molde.meta.orden) } : {}),
    },
  } as unknown as MoldeUniversal;

  // — AUTO-CHEQUEO. Dos reglas por camino del JSON de salida, no un substringsobre todo el
  // archivo (medido en el primer ensayo: la prosa propia del fixture y las etiquetas de
  // layout «Pie 1» hacían saltar 118 falsos). Donde vive un puntero tiene que ser rotularía;
  // en cualquier otro sitio no puede aparecer un texto que el corpus declaraba como
  // contenido del papel. El informe nombra el CAMINO y la longitud, jamás el valor: una
  // guarda que imprime lo que caza replica la infracción.
  const ANCLA = /(^|\.)((anclas\.\d+\.)|ancla\.)?texto$|ancla_respaldo$|(^|\.)desambiguadores\.\d+$|identificacion\.anclas\.\d+\.variantes\.\d+$/;
  const recorridos: [string, string][] = [];
  const caminar = (v: unknown, p: string): void => {
    if (typeof v === 'string') { recorridos.push([p, v]); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => caminar(x, `${p}.${i}`)); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) caminar(x, p ? `${p}.${k}` : k);
  };
  caminar(salida, '');
  // Las cadenas que PRODUCE este script no pueden ser prueba contra sí mismo: la `nota` que
  // escribe, la `etiqueta` que deriva del id, su `nombre`/`descripcion` de receta y sus
  // rótulos declarados. Se retiran por igualdad exacta — un nombre del papel no coincide con
  // ninguna de ellas, y lo que ancla sigue juzgándose por `esRotulo`, que es la regla dura.
  const emitidas = new Set<string>([fam.nombre, fam.descripcion, ...fam.rol.map((r) => r.frase)]);
  for (const c of salida.campos) {
    emitidas.add(c.etiqueta);
    if (c.nota) emitidas.add(c.nota);
  }
  for (const a of fam.identificacion) {
    emitidas.add(a.texto);
    for (const v of a.variantes ?? []) emitidas.add(v);
  }
  for (const s of emitidas) prohibidos.delete(s);
  for (const [p, v] of recorridos) {
    if (ANCLA.test(p)) {
      if (!esRotulo(v)) informe.contrato.push(`ancla no rotularía en ${p} (${v.length} caracteres)`);
      continue;
    }
    for (const t of prohibidos) {
      if (v.includes(t)) informe.contrato.push(`${p} contiene un texto del corpus declarado como contenido del papel (${t.length} caracteres)`);
    }
  }
  informe.contrato.push(...erroresContrato(salida));

  return { molde: salida, informe };
}

// ── CLI ─────────────────────────────────────────────────────────────────────
if (import.meta.main) {
  const argv = process.argv.slice(2);
  const opt = (nombre: string): string | undefined => {
    const i = argv.indexOf(`--${nombre}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const entrada = opt('entrada');
  const salida = opt('salida');
  const familia = opt('familia');
  const dirSidecars = opt('sidecars');
  if (!entrada || !salida || !familia) {
    console.error('uso: bun scripts/recetas/sanear-molde.ts --entrada <molde.json> --salida <fixture.json> --familia <e26_acta|e14_acta> [--sidecars <dir>]');
    process.exit(2);
  }
  const molde = JSON.parse(readFileSync(entrada, 'utf8')) as MoldeUniversal;
  const { molde: limpio, informe: inf } = sanearMolde(molde, familia, dirSidecars ? cargarSidecars(dirSidecars) : new Map());
  inf.archivo = basename(salida);

  const ok = inf.contrato.length === 0;
  console.log(`\n${inf.archivo} · familia ${inf.familia} · ${inf.campos} campos → v${(limpio as unknown as { version: string }).version}`);
  console.log(`  re-ancladas a rol: ${inf.reancladas.length} · a zona fija: ${inf.aZonaFija.length}`);
  console.log(`  patrones genéricos: ${inf.patronGenerico.length} · retirados: ${inf.patronRetirado.length}`);
  console.log(`  identificación: ${inf.identificacion.medidas}/${inf.identificacion.declaradas} medidas en la referencia` +
    `${inf.identificacion.ausentes.length ? ` · ausentes: ${inf.identificacion.ausentes.map((a) => a.length).join(',')} caracteres` : ''}`);
  if (inf.anclasRetiradas.length) console.log(`  anclas no convertidas: ${inf.anclasRetiradas.join('; ')}`);
  if (!ok) {
    console.error(`\nSANEAR FALLÓ (${inf.contrato.length}):`);
    for (const e of inf.contrato.slice(0, 12)) console.error(`  - ${e}`);
    process.exit(1);
  }
  writeFileSync(salida, `${JSON.stringify(limpio, null, 2)}\n`, 'utf8');
  console.log(`  escrito: ${salida}`);
}
