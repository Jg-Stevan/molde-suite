// DIAGNÓSTICO DE CORRIDA (2026-12-07) — módulo PURO, sin React ni DOM.
//
// Regla del dueño: el informe solo muestra DATOS MEDIDOS del acta. Cada cifra
// dice de qué clave salió; lo ausente se imprime «sin medición» (nunca 0 ni una
// estimación). Las frases interpretadas van prefijadas «[traducción]» y las
// banderas crudas viajan completas para que cualquiera pueda auditarlas.

import type {
  Documento,
  ResumenMoldeCampo,
  ResumenMoldeDocumento,
} from '@molde-suite/scanner-core/dominio/types';
import { motivosContraOk, nuncaOk } from '@molde-suite/scanner-core/molde/veredicto-campo';
import {
  banderasLegibles,
  detalleForense,
  evidenciaLegible,
  fuenteLegible,
  lineasGeometria,
} from '../ui/forense';

type Rect = NonNullable<ResumenMoldeCampo['rect']>;

export interface Medida {
  /** Clave exacta del acta de la que sale la cifra. */
  ruta: string;
  /** Cifra formateada; 'sin medición' cuando el acta no la trae. */
  texto: string;
}

export interface DiagnosticoCampo {
  id: string;
  etiqueta: string;
  tipo: ResumenMoldeCampo['tipo'];
  obligatorio: boolean;
  estado: ResumenMoldeCampo['estado'];
  valor: string | boolean | null;
  valorTexto: string;
  conf: number | null;
  ratio: number | null;
  umbral: number | null;
  fuente: ResumenMoldeCampo['fuente'];
  fuenteLegible: string | null;
  rect: ResumenMoldeCampo['rect'];
  anclaRect: ResumenMoldeCampo['ancla_rect'];
  rectMuestra: ResumenMoldeCampo['rect_muestra'];
  banderas: string[];
  banderasLegibles: string[];
  motivos: string[];
  nuncaOk: boolean;
  causa: string | null;
  detalle: string | null;
  /** v3.7.0 (plan de autonomía): evidencia ajustada a la palabra — pasada global,
   *  segunda pasada o sin lectura, con cuántas palabras la sostienen. */
  evidencia: string | null;
  medidas: Medida[];
  crop: string | null;
  cropDims: [number, number] | null;
  cropBytes: number | null;
}

export interface IdentificacionInforme {
  identificado: boolean | null;
  ratioAnclas: number | null;
  hits: number | null;
  minimo: number | null;
  encontradas: string[];
  faltantes: string[];
  ruta: 'anclas' | 'legacy';
}

export interface CapturaInforme {
  dimensiones: [number, number] | null;
  geometria: string[];
  metricas: {
    sharpness: number | null;
    brightness: number | null;
    contrast: number | null;
  } | null;
  recorte: { recortada: boolean | null; lados: string[] } | null;
  actaRecortada: boolean | null;
  estructura: {
    ok: boolean;
    requiereRevision: boolean;
    obligatoriasFaltantes: string[];
  } | null;
}

export interface OcrInforme {
  lineas: number | null;
  conf: number | null;
  ms: number | null;
  chars: number;
  muestra: string[];
  /** De dónde salió la muestra: del resumen ya recortado o del texto del acta. */
  muestraFuente: 'resumen' | 'ocrTexto' | 'ninguna';
  /** Acta completa: pasada de página con el aire medido entre palabras. */
  textoCompleto: string;
}

export interface RecorteInforme {
  id: string;
  etiqueta: string;
  estado: ResumenMoldeCampo['estado'];
  dims: [number, number] | null;
  bytes: number | null;
  rectMuestra: ResumenMoldeCampo['rect_muestra'];
  crop: string;
}

export type NivelVerificacion = 'aviso' | 'error';

export interface Verificacion {
  codigo: string;
  nivel: NivelVerificacion;
  /** Derivada de cifras del acta; se presenta como verificación, no como hecho del motor. */
  detalle: string;
  campos?: string[];
}

export interface CausaInforme {
  id: string;
  etiqueta: string;
  estado: ResumenMoldeCampo['estado'];
  motivos: string[];
  legibles: string[];
  causa: string;
}

/** Veredicto de aceptación explicable (v2.7.0). */
export interface AceptacionInforme {
  /** true = cumple los estándares del molde y el acta quedó ENVIADA. */
  apto: boolean;
  scoreMinimo: number;
  /** Por qué NO es APTO (vacío cuando apto). */
  razones: string[];
  /** Controles no superados que NO bloquean (p. ej. CIF sintéticos). */
  advertencias: string[];
}

export interface InformeCorrida {
  version: 1;
  hayMolde: boolean;
  aceptacion: AceptacionInforme | null;
  versionMolde: string | null;
  estadoActa: string;
  resumen: {
    moldeNombre: string;
    score: number;
    ok: number;
    total: number;
    requiereRevision: boolean;
    obligatoriosFaltantes: string[];
    banderas: string[];
    tiempos: ResumenMoldeDocumento['tiempos'] | null;
  } | null;
  identificacion: IdentificacionInforme | null;
  captura: CapturaInforme;
  ocr: OcrInforme;
  campos: DiagnosticoCampo[];
  recortes: RecorteInforme[];
  causas: CausaInforme[];
  verificaciones: Verificacion[];
  faltantes: string[];
  textoAgente: string;
}

export interface CajaMapa {
  id: string;
  etiqueta: string;
  estado: ResumenMoldeCampo['estado'];
  rect: Rect;
  anclaRect: NonNullable<ResumenMoldeCampo['ancla_rect']> | null;
}

export type ActaDiagnosticable = Pick<
  Documento,
  'status' | 'ocrTexto' | 'metricas' | 'estructura' | 'recortada'
> & { evaluacionMolde?: ResumenMoldeDocumento | null };

const SIN_MEDICION = 'sin medición';

function cifra(v: number | null | undefined, decimales = 3): string {
  if (typeof v !== 'number' || Number.isNaN(v)) return SIN_MEDICION;
  const f = 10 ** decimales;
  return String(Math.round(v * f) / f);
}

function rectTexto(r: Rect | null | undefined): string {
  if (!r) return SIN_MEDICION;
  return `(${cifra(r.x)}, ${cifra(r.y)}, ${cifra(r.w)}, ${cifra(r.h)})`;
}

function valorTexto(v: string | boolean | null | undefined): string {
  if (v === null || v === undefined) return SIN_MEDICION;
  if (typeof v === 'boolean') return String(v);
  return v;
}

/** Banderas legibles ya sin el prefijo; la causa se imprime con «[traducción]». */
export function causaDeCampo(c: ResumenMoldeCampo): string | null {
  const esOk = c.estado === 'ok' && !nuncaOk(c);
  if (esOk) return null;
  const motivos = motivosContraOk(c);
  if (motivos.length > 0) return banderasLegibles(motivos).join('; ');
  if (c.estado === 'no_encontrado') return 'el motor no encontró el valor en la zona';
  if (c.estado === 'firma_pendiente') return 'firma obligatoria sin tinta en un formulario válido';
  const todas = (c.banderas ?? []).filter((b) => !motivos.includes(b));
  if (todas.length > 0) return banderasLegibles(todas).join('; ');
  if (c.estado === 'requiere_revision') return 'requiere revisión sin bandera que lo explique';
  return null;
}

function bytesDeDataUrl(dataUrl: string): number {
  const coma = dataUrl.indexOf(',');
  const base64 = coma >= 0 ? dataUrl.slice(coma + 1) : dataUrl;
  return Math.round((base64.length * 3) / 4);
}

function mapearCampo(c: ResumenMoldeCampo, indice: number): DiagnosticoCampo {
  const ruta = `evaluacionMolde.campos[${indice}]`;
  const medidas: Medida[] = [];
  if (c.rect) medidas.push({ ruta: `${ruta}.rect`, texto: rectTexto(c.rect) });
  if (c.ancla_rect) medidas.push({ ruta: `${ruta}.ancla_rect`, texto: rectTexto(c.ancla_rect) });
  if (c.rect_muestra) medidas.push({ ruta: `${ruta}.rect_muestra`, texto: rectTexto(c.rect_muestra) });
  if (typeof c.conf === 'number') medidas.push({ ruta: `${ruta}.conf`, texto: cifra(c.conf, 2) });
  if (typeof c.ratio === 'number') medidas.push({ ruta: `${ruta}.ratio`, texto: cifra(c.ratio) });
  if (typeof c.umbral === 'number') medidas.push({ ruta: `${ruta}.umbral`, texto: cifra(c.umbral) });
  if (typeof c.ratio_rect === 'number') medidas.push({ ruta: `${ruta}.ratio_rect`, texto: cifra(c.ratio_rect) });
  if (typeof c.negro_rect === 'number') medidas.push({ ruta: `${ruta}.negro_rect`, texto: cifra(c.negro_rect) });
  if (typeof c.negro_banda === 'number') medidas.push({ ruta: `${ruta}.negro_banda`, texto: cifra(c.negro_banda) });
  if (typeof c.recorteEscala === 'number') medidas.push({ ruta: `${ruta}.recorteEscala`, texto: cifra(c.recorteEscala) });
  if (typeof c.recorteDelta === 'number') medidas.push({ ruta: `${ruta}.recorteDelta`, texto: cifra(c.recorteDelta) });
  if (c.crop && c.crop_dims) {
    medidas.push({ ruta: `${ruta}.crop_dims`, texto: `${c.crop_dims[0]}×${c.crop_dims[1]} px` });
  }

  return {
    id: c.id,
    etiqueta: c.etiqueta,
    tipo: c.tipo,
    obligatorio: c.obligatorio === true,
    estado: c.estado,
    valor: c.valor ?? null,
    valorTexto: valorTexto(c.valor),
    conf: typeof c.conf === 'number' ? c.conf : null,
    ratio: typeof c.ratio === 'number' ? c.ratio : null,
    umbral: typeof c.umbral === 'number' ? c.umbral : null,
    fuente: c.fuente ?? null,
    fuenteLegible: fuenteLegible(c.fuente),
    rect: c.rect ?? null,
    anclaRect: c.ancla_rect ?? null,
    rectMuestra: c.rect_muestra ?? null,
    banderas: [...(c.banderas ?? [])],
    banderasLegibles: banderasLegibles(c.banderas),
    motivos: motivosContraOk(c),
    nuncaOk: nuncaOk(c),
    causa: causaDeCampo(c),
    detalle: detalleForense(c),
    // Solo la EXCEPCIÓN entra al informe (segunda pasada / sin lectura): la
    // decisión es por la fuente TIPADA del acta, no por substring del texto.
    evidencia:
      c.evidencia && c.evidencia.fuenteEvidencia !== 'ocr_global' ? evidenciaLegible(c) : null,
    medidas,
    crop: c.crop ?? null,
    cropDims: c.crop_dims ?? null,
    cropBytes: c.crop ? bytesDeDataUrl(c.crop) : null,
  };
}

function constructorVerificaciones(
  campos: DiagnosticoCampo[],
  ev: ResumenMoldeDocumento | null,
  identificacion: IdentificacionInforme | null,
): Verificacion[] {
  const out: Verificacion[] = [];

  const porRect = new Map<string, DiagnosticoCampo[]>();
  for (const c of campos) {
    if (!c.rect) continue;
    const clave = [c.rect.x, c.rect.y, c.rect.w, c.rect.h].map((n) => n.toFixed(3)).join(',');
    const grupo = porRect.get(clave) ?? [];
    grupo.push(c);
    porRect.set(clave, grupo);
  }
  for (const [clave, grupo] of porRect) {
    if (grupo.length < 2) continue;
    out.push({
      codigo: 'RECT_DUPLICADO',
      nivel: 'aviso',
      detalle: `${grupo.map((c) => c.etiqueta).join(', ')} comparten el rect ${clave}`,
      campos: grupo.map((c) => c.id),
    });
  }

  if (ev) {
    for (const falta of ev.obligatoriosFaltantes) {
      const fila = campos.find((c) => c.etiqueta.trim() === falta.trim());
      if (!fila) {
        out.push({
          codigo: 'FALTANTE_SIN_FILA',
          nivel: 'aviso',
          detalle: `«${falta}» está en obligatoriosFaltantes y ninguna fila del molde lo explica`,
        });
      }
    }
  }

  for (const c of campos) {
    if (c.estado === 'ok' && c.nuncaOk) {
      out.push({
        codigo: 'OK_CON_NO_LECTURA',
        nivel: 'error',
        detalle: `${c.etiqueta} figura OK pero tiene banderas de no-lectura: ${c.motivos.join('|')}`,
        campos: [c.id],
      });
    }
    if (c.tipo !== 'texto' && !c.crop) {
      out.push({
        codigo: 'TINTA_SIN_RECORTE',
        nivel: 'aviso',
        detalle: `${c.etiqueta} no trae recorte en el acta: no hay prueba visual de la zona`,
        campos: [c.id],
      });
    }
  }

  if (identificacion) {
    if (
      identificacion.hits !== null &&
      identificacion.minimo !== null &&
      identificacion.hits < identificacion.minimo
    ) {
      out.push({
        codigo: 'IDENTIFICACION_INCOMPLETA',
        nivel: 'error',
        detalle: `anclas ${identificacion.hits}/${identificacion.minimo}: el papel no alcanza el mínimo`,
      });
    } else if (identificacion.identificado === false) {
      out.push({
        codigo: 'NO_IDENTIFICADO',
        nivel: 'aviso',
        detalle: 'el router no identificó el papel por anclas (se usó el molde activo)',
      });
    }
  }

  return out;
}

export function construirInforme(
  acta: ActaDiagnosticable,
  opts?: { versionMolde?: string | null; maxLineasOcr?: number },
): InformeCorrida {
  const ev = acta.evaluacionMolde ?? null;
  const maxLineas = Math.max(1, opts?.maxLineasOcr ?? 12);
  const campos = (ev?.campos ?? []).map(mapearCampo);

  const identificacion: IdentificacionInforme | null = ev
    ? {
        identificado: typeof ev.identificado === 'boolean' ? ev.identificado : null,
        ratioAnclas: typeof ev.ratioAnclas === 'number' ? ev.ratioAnclas : null,
        hits: ev.identificacionAnclas?.hits ?? null,
        minimo: ev.identificacionAnclas?.minimo ?? null,
        encontradas: [...(ev.identificacionAnclas?.encontradas ?? [])],
        faltantes: [...(ev.identificacionAnclas?.faltantes ?? [])],
        ruta: ev.identificacionAnclas ? 'anclas' : 'legacy',
      }
    : null;

  const g = ev?.geometria;
  const geometria = g ? lineasGeometria(g) : [];
  if (g?.motivo) {
    geometria.push(
      `anclas lectoras ${g.motivo.anclas_lectoras.encontradas}/${g.motivo.anclas_lectoras.declaradas}`,
    );
  }

  const textoOcr = (acta.ocrTexto ?? '').trim();
  const muestraResumen = ev?.ocrMuestra ? ev.ocrMuestra.slice(0, maxLineas) : null;
  const muestraTexto = textoOcr
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, maxLineas);
  const muestra = muestraResumen ?? muestraTexto;
  const muestraFuente: OcrInforme['muestraFuente'] = muestraResumen
    ? 'resumen'
    : muestra.length > 0
      ? 'ocrTexto'
      : 'ninguna';

  const faltantes: string[] = [];
  if (ev) {
    if (ev.ocrLineas === undefined) faltantes.push('evaluacionMolde.ocrLineas');
    if (ev.ocrConf === undefined) faltantes.push('evaluacionMolde.ocrConf');
    if (!ev.dimensiones) faltantes.push('evaluacionMolde.dimensiones');
    if (!ev.identificacionAnclas) faltantes.push('evaluacionMolde.identificacionAnclas');
    if (!ev.campos) faltantes.push('evaluacionMolde.campos');
  }
  if (!acta.metricas) faltantes.push('metricas');

  const recortes: RecorteInforme[] = campos
    .filter((c): c is DiagnosticoCampo & { crop: string } => Boolean(c.crop))
    .map((c) => ({
      id: c.id,
      etiqueta: c.etiqueta,
      estado: c.estado,
      dims: c.cropDims,
      bytes: c.cropBytes,
      rectMuestra: c.rectMuestra,
      crop: c.crop,
    }));

  const causas: CausaInforme[] = campos
    .filter((c) => c.estado !== 'ok' || c.nuncaOk)
    .map((c) => ({
      id: c.id,
      etiqueta: c.etiqueta,
      estado: c.estado,
      motivos: c.motivos,
      legibles: c.banderasLegibles,
      causa: c.causa ?? 'sin causa derivada (revisar banderas crudas)',
    }));

  // v2.7.0 — veredicto APTO/REVISAR derivado SOLO de datos medidos.
  const scoreMinimo = ev?.politica?.scoreMinimo ?? 85;
  const razones: string[] = [];
  if (ev) {
    if (acta.status !== 'ENVIADA') razones.push(`estado del acta: ${acta.status}`);
    if (ev.obligatoriosFaltantes.length > 0)
      razones.push(`obligatorios sin verificar: ${ev.obligatoriosFaltantes.join(', ')}`);
    const fallos = campos.filter((c) => c.banderas.includes('validacion_fallida'));
    if (fallos.length > 0)
      razones.push(`validación bloqueante no cuadra: ${fallos.map((c) => c.etiqueta).join(', ')}`);
    if (ev.score < scoreMinimo) razones.push(`score ${ev.score}% < mínimo declarado ${scoreMinimo}%`);
    if (ev.requiereRevision) razones.push('el motor pide revisión');
  }
  const aceptacion: AceptacionInforme | null = ev
    ? {
        apto: acta.status === 'ENVIADA' && razones.length === 0,
        scoreMinimo,
        razones,
        advertencias: campos
          .filter((c) => c.banderas.includes('validacion_advertencia'))
          .map((c) => `${c.etiqueta}: ${c.causa ?? 'control adicional no superado'}`),
      }
    : null;

  const informe: InformeCorrida = {
    version: 1,
    hayMolde: ev !== null,
    aceptacion,
    versionMolde: opts?.versionMolde ?? null,
    estadoActa: acta.status,
    resumen: ev
      ? {
          moldeNombre: ev.moldeNombre,
          score: ev.score,
          ok: ev.ok,
          total: ev.total,
          requiereRevision: ev.requiereRevision,
          obligatoriosFaltantes: [...ev.obligatoriosFaltantes],
          banderas: [...ev.banderas],
          tiempos: ev.tiempos ?? null,
        }
      : null,
    identificacion,
    captura: {
      dimensiones: ev?.dimensiones ?? null,
      geometria,
      metricas: acta.metricas
        ? {
            sharpness: typeof acta.metricas.sharpness === 'number' ? acta.metricas.sharpness : null,
            brightness: typeof acta.metricas.brightness === 'number' ? acta.metricas.brightness : null,
            contrast: typeof acta.metricas.contrast === 'number' ? acta.metricas.contrast : null,
          }
        : null,
      recorte: g?.recorte
        ? { recortada: g.recorte.recortada, lados: [...(g.recorte.lados ?? [])] }
        : null,
      actaRecortada: typeof acta.recortada === 'boolean' ? acta.recortada : null,
      estructura: acta.estructura
        ? {
            ok: acta.estructura.ok,
            requiereRevision: acta.estructura.requiere_revision,
            obligatoriasFaltantes: [...acta.estructura.obligatorias_faltantes],
          }
        : null,
    },
    ocr: {
      lineas: ev?.ocrLineas ?? null,
      conf: ev?.ocrConf ?? null,
      ms: ev?.tiempos?.ocr_ms ?? null,
      chars: textoOcr.length,
      muestra,
      muestraFuente,
      textoCompleto: textoOcr,
    },
    campos,
    recortes,
    causas,
    verificaciones: [],
    faltantes,
    textoAgente: '',
  };

  informe.verificaciones = constructorVerificaciones(campos, ev, identificacion);
  informe.textoAgente = textoParaAgente(informe);
  return informe;
}

export function cajasDelMapa(informe: InformeCorrida): CajaMapa[] {
  const out: CajaMapa[] = [];
  for (const c of informe.campos) {
    if (!c.rect) continue;
    out.push({
      id: c.id,
      etiqueta: c.etiqueta,
      estado: c.estado,
      rect: c.rect,
      anclaRect: c.anclaRect ?? null,
    });
  }
  return out;
}

export function textoParaAgente(informe: InformeCorrida): string {
  const l: string[] = [];
  l.push('DIAGNÓSTICO DE CORRIDA');
  l.push(`estadoActa=${informe.estadoActa}`);
  if (informe.versionMolde) l.push(`versionMoldeActiva=${informe.versionMolde}`);
  l.push('formato=tamiz.diagnostico.v1');

  if (!informe.hayMolde || !informe.resumen) {
    l.push('');
    l.push('SIN CORRIDA DE MOLDE');
    l.push('esta acta no trae evaluacionMolde: no hay cifras que mostrar');
    return l.join('\n');
  }

  const r = informe.resumen;
  l.push('');
  l.push('RESUMEN');
  l.push(`molde=${r.moldeNombre}`);
  l.push(`score=${cifra(r.score, 1)} ok=${r.ok} total=${r.total} requiereRevision=${r.requiereRevision}`);
  l.push(
    `obligatoriosFaltantes=${r.obligatoriosFaltantes.length ? r.obligatoriosFaltantes.join('; ') : '(ninguno)'}`,
  );
  l.push(`banderas=${r.banderas.length ? r.banderas.join('|') : '(ninguna)'}`);
  if (informe.aceptacion) {
    l.push('');
    l.push('ACEPTACIÓN (estándares del molde)');
    l.push(
      `veredicto=${informe.aceptacion.apto ? 'APTO' : 'REVISAR'} scoreMinimo=${informe.aceptacion.scoreMinimo}`,
    );
    l.push(
      `razones=${informe.aceptacion.razones.length ? informe.aceptacion.razones.join('; ') : '(ninguna)'}`,
    );
    l.push(
      `advertencias=${informe.aceptacion.advertencias.length ? informe.aceptacion.advertencias.join('; ') : '(ninguna)'}`,
    );
  }
  if (r.tiempos) {
    l.push(
      `tiempos_ms=render:${cifra(r.tiempos.render_ms, 0)} ocr:${cifra(r.tiempos.ocr_ms, 0)} motor:${cifra(r.tiempos.motor_ms, 0)}`,
    );
  }

  const id = informe.identificacion;
  l.push('');
  l.push('IDENTIFICACIÓN (procedencia: evaluacionMolde.identificacionAnclas)');
  if (!id) {
    l.push('sin medición');
  } else {
    l.push(
      `identificado=${id.identificado ?? SIN_MEDICION} ratioAnclas=${cifra(id.ratioAnclas)} hits=${id.hits ?? SIN_MEDICION} minimo=${id.minimo ?? SIN_MEDICION} ruta=${id.ruta}`,
    );
    l.push(`encontradas=${id.encontradas.length ? id.encontradas.join('; ') : '(ninguna)'}`);
    l.push(`faltantes=${id.faltantes.length ? id.faltantes.join('; ') : '(ninguna)'}`);
  }

  const cap = informe.captura;
  l.push('');
  l.push('CAPTURA');
  l.push(`dimensiones=${cap.dimensiones ? `${cap.dimensiones[0]}x${cap.dimensiones[1]}` : SIN_MEDICION}`);
  if (cap.metricas) {
    // Medido 2026-12-07 en el A56: brillo 247 y nitidez 3552 son valores CRUDOS
    // del acta, no una escala 0-100. Nombrarlos «/100» sería inventar la unidad.
    l.push(
      `metricas_crudas=contraste:${cifra(cap.metricas.contrast, 0)} nitidez:${cifra(cap.metricas.sharpness, 0)} brillo:${cifra(cap.metricas.brightness, 0)}`,
    );
  } else {
    l.push(`metricas_crudas=${SIN_MEDICION}`);
  }
  l.push(`geometria=${cap.geometria.length ? cap.geometria.join(' · ') : SIN_MEDICION}`);
  l.push(
    `recorte=${cap.recorte ? `${cap.recorte.recortada ? 'sí' : 'no'}${cap.recorte.lados.length ? ` (${cap.recorte.lados.join(', ')})` : ''}` : SIN_MEDICION}`,
  );
  if (cap.estructura) {
    l.push(
      `estructura=ok:${cap.estructura.ok} requiereRevision:${cap.estructura.requiereRevision} faltantes:${cap.estructura.obligatoriasFaltantes.length ? cap.estructura.obligatoriasFaltantes.join('; ') : '(ninguna)'}`,
    );
  }

  const o = informe.ocr;
  l.push('');
  l.push('OCR');
  l.push(
    `lineas=${o.lineas ?? SIN_MEDICION} conf=${cifra(o.conf, 2)} ms=${o.ms ?? SIN_MEDICION} chars=${o.chars}`,
  );
  l.push(`muestra=${o.muestra.length} líneas (fuente: ${o.muestraFuente}; no es el papel entero)`);
  if (o.muestra.length) {
    l.push('--- muestra ---');
    for (const linea of o.muestra) l.push(linea);
    l.push('--- fin de muestra ---');
  }

  l.push('');
  l.push(`CAMPOS (${informe.campos.length})`);
  informe.campos.forEach((c, i) => {
    l.push(`#${i + 1} ${c.etiqueta} | id=${c.id} | tipo=${c.tipo} | obligatorio=${c.obligatorio} | estado=${c.estado}`);
    l.push(`   valor=${c.valor === null ? 'null' : JSON.stringify(c.valorTexto)}`);
    l.push(`   conf=${cifra(c.conf, 2)} ratio=${cifra(c.ratio)} umbral=${cifra(c.umbral)}`);
    l.push(
      `   fuente=${c.fuente ?? SIN_MEDICION}${c.fuenteLegible ? ` (${c.fuenteLegible})` : ''}`,
    );
    l.push(`   rect=${rectTexto(c.rect)} ancla_rect=${rectTexto(c.anclaRect)}`);
    l.push(`   banderas=${c.banderas.length ? c.banderas.join('|') : '(ninguna)'}`);
    if (c.causa) l.push(`   [traducción] ${c.causa}`);
    if (c.detalle) l.push(`   detalle=${c.detalle}`);
    if (c.crop && c.cropDims) {
      l.push(
        `   crop=presente ${c.cropDims[0]}×${c.cropDims[1]} px (~${Math.max(1, Math.round((c.cropBytes ?? 0) / 1024))} KB)`,
      );
    } else if (c.tipo !== 'texto') {
      l.push('   crop=sin recorte');
    }
  });

  l.push('');
  l.push('RECORTES');
  if (informe.recortes.length === 0) l.push('(ninguno en el acta)');
  for (const rec of informe.recortes) {
    l.push(
      `- ${rec.etiqueta}: ${rec.dims ? `${rec.dims[0]}×${rec.dims[1]} px` : 'dims sin medición'} (~${Math.max(1, Math.round((rec.bytes ?? 0) / 1024))} KB) · estado=${rec.estado}`,
    );
  }

  l.push('');
  l.push('CAUSAS (solo fallos)');
  if (informe.causas.length === 0) l.push('(ningún campo falló)');
  for (const c of informe.causas) {
    l.push(`- ${c.etiqueta}: estado=${c.estado} motivos=${c.motivos.length ? c.motivos.join('|') : '(ninguna bandera de no-lectura)'}`);
    l.push(`  [traducción] ${c.causa}`);
  }

  l.push('');
  l.push('VERIFICACIONES AUTOMÁTICAS (derivadas de los datos medidos)');
  if (informe.verificaciones.length === 0) l.push('(sin incoherencias detectadas)');
  for (const v of informe.verificaciones) l.push(`- [${v.nivel}] ${v.codigo}: ${v.detalle}`);

  if (informe.faltantes.length) {
    l.push('');
    l.push('SIN MEDICIÓN (procedencia ausente en esta acta)');
    for (const f of informe.faltantes) l.push(`- ${f}`);
  }

  return l.join('\n');
}
