// Resumen «Lo importante» de una corrida del molde — misma idea que el visor
// de Tamiz (seccionLoImportante en visor-conversion.ts), ampliada al pedido
// del dueño (2026-11-29): tipo de documento, quién recibe el dinero, quién lo
// entrega (cada uno con su DNI), las fechas, el importe, la forma de pago, el
// n.º de recibo y las firmas como IMAGEN recortada del propio documento. Los
// valores salen SOLO del resultado guardado (nunca se inventan); el resto de
// campos queda en «Otros campos del molde (N)». Aquí es texto plano (no HTML):
// la vista decide el marcado y no hay interpolación de strings en atributos.

import type {
  ConfigResumen,
  ResultadoCampoUniversal,
  ResultadoUniversal,
} from '@/lib/molde/universal-types';

export interface FilaResumenCorrida {
  /** id del campo (clave React). */
  clave: string;
  etiqueta: string;
  /** Texto a mostrar ('—' si el campo no trajo valor). */
  valor: string;
  /** dataURL JPEG validada — solo firmas con recorte real. */
  imagen: string | null;
  /** Estado crudo cuando no es 'ok' (se pinta como chip de advertencia). */
  estado: 'no_encontrado' | 'requiere_revision' | 'firma_pendiente' | null;
}

export interface ResumenCorrida {
  filas: FilaResumenCorrida[];
  otros: FilaResumenCorrida[];
  totalCampos: number;
}

const RE_DATA_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

export function valorTexto(v: string | boolean | null | undefined): string {
  if (v === true) return 'sí';
  if (v === false) return 'no';
  const t = (v ?? '').toString().trim();
  return t || '—';
}

/** DNI/NIF extraído del texto de la parte, normalizado (sin puntos ni comas).
 *  Estricto: 8 cifras con separadores opcionales y letra final solo si va
 *  pegada (en «48.221.907, en calidad…» la «e» de «en» no es la letra del DNI). */
export function dniDe(texto: string): string | null {
  const m = /(?:DNI|NIF|NIE)\s*[:.]?\s*((?:\d[.,:\s-]?){7}\d)\s*([A-Za-z])?/.exec(texto);
  if (!m) return null;
  const cifras = (m[1] ?? '').replace(/\D/g, '');
  if (cifras.length !== 8) return null;
  return cifras + (m[2] ? m[2].toUpperCase() : '');
}

/** Quita los restos de línea/trazo que el OCR arrastra en los bordes
 *  («_—Tramsferencia…», «…1332 o _») sin tocar el interior del texto. */
export function limpiarRuido(t: string): string {
  return t
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[^\p{L}\p{N}\p{Sc})]+$/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nombre de la parte sin el tratamiento, sin el rótulo («Recibí de: …»), sin
 *  su DNI/CIF y sin la cola de cargo («, en calidad de …»). */
export function nombreDe(texto: string): string {
  const corte =
    texto.split(/[,;]\s*(?:con\s+)?(?:DNI|NIF|NIE|CIF)\b|,\s*en\s+calidad\b/i)[0]?.trim() ?? '';
  const sinRotulo = corte
    .replace(/^.*?\brecib[ií]\s+de\b\s*:?\s*/i, '')
    .replace(/^.*?\b(?:recibe|entrega)\b\s*:?\s+/i, '')
    .trim();
  const limpio = limpiarRuido(sinRotulo.replace(/^(D\.|Dña\.|Don|Doña)\s+/i, ''));
  return limpio || corte || texto;
}

/** Presentación de una fecha: el OCR a veces pega «de» + mes («defebrero»). */
export function fechaLegible(valor: string): string {
  return valor.replace(/\bde(?=[a-záéíóúñ]{3,})/gi, 'de ');
}

/** Dato clave de una fecha: la primera fecha numérica del texto; si no hay,
 *  el texto limpio. */
export function valorFecha(v: string | boolean | null | undefined): string {
  const t = valorTexto(v);
  const m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(t);
  if (m) return `${m[1]}/${m[2]}/${m[3]}`;
  return fechaLegible(limpiarRuido(t)) || t;
}

/** Dato clave de un importe: la cifra (con € opcional), sin el importe en
 *  letras entre paréntesis que a veces añade el papel. */
export function valorImporte(v: string | boolean | null | undefined): string {
  const t = valorTexto(v);
  const m = /\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?\s*€?/.exec(t);
  return m ? m[0].trim() : limpiarRuido(t) || t;
}

/** Dato clave de la forma de pago: el medio («Transferencia bancaria») sin el
 *  número de cuenta/IBAN que sigue ni el ruido de borde. */
export function valorFormaPago(v: string | boolean | null | undefined): string {
  const t = limpiarRuido(valorTexto(v));
  if (!t) return '—';
  const corte = t.split(/\s*(?:[—–]|\bcuenta\b|\bIBAN\b)\s*/i)[0]?.replace(/[\s,;:.]+$/, '').trim();
  return corte || t;
}

/** Dato clave del n.º de recibo: el identificador impreso si aparece; si no,
 *  el texto limpio. */
export function valorNumero(v: string | boolean | null | undefined): string {
  const t = valorTexto(v);
  const m = /\b[A-Z]{2,4}-\d{4}-\d{3,5}\b/.exec(t.toUpperCase());
  return m ? m[0] : limpiarRuido(t) || t;
}

const txt = (c: ResultadoCampoUniversal) => `${c.id} ${c.etiqueta}`;
const esFirma = (c: ResultadoCampoUniversal) => c.tipo === 'firma';
const esReceptor = (c: ResultadoCampoUniversal) =>
  !esFirma(c) && !/pagador|entrega/i.test(txt(c)) && /datos_(emisor|receptor)|recibe|receptor/i.test(txt(c));
const esPagador = (c: ResultadoCampoUniversal) =>
  !esFirma(c) && /datos_pagador|pagador|entrega/i.test(txt(c));
const esFormaPago = (c: ResultadoCampoUniversal) =>
  !esFirma(c) && /forma\s*de\s*pago/i.test(txt(c));
const esNumeroRecibo = (c: ResultadoCampoUniversal) =>
  !esFirma(c) && /numero_recibo|n[.º°o]?\s*de?\s*recibo/i.test(txt(c));
const esFecha = (c: ResultadoCampoUniversal) => !esFirma(c) && /fecha/i.test(txt(c));
const esTipoDocumento = (c: ResultadoCampoUniversal) =>
  !esFirma(c) && /\bt[ií]tulo\b|\btipo\s*de\s*documento\b/i.test(txt(c));
const esImporte = (c: ResultadoCampoUniversal) =>
  !esFirma(c) && /\bimporte\b|\bmonto\b|suma\s+de/i.test(txt(c));

function etiquetaFecha(c: ResultadoCampoUniversal): string {
  const t = txt(c);
  if (/pago/i.test(t)) return 'Fecha de pago';
  if (/emisi|emisión|expedici|documento|alta/i.test(t)) return 'Fecha de emisión';
  return c.etiqueta || 'Fecha';
}

function estadoDe(c: ResultadoCampoUniversal): FilaResumenCorrida['estado'] {
  return c.estado !== 'ok' ? c.estado : null;
}

function filaDeCampo(c: ResultadoCampoUniversal): FilaResumenCorrida {
  const imagen =
    c.tipo === 'firma' && typeof c.crop === 'string' && RE_DATA_JPEG.test(c.crop)
      ? c.crop
      : null;
  if (c.tipo === 'firma') {
    return { clave: c.id, etiqueta: c.etiqueta, valor: imagen ? '' : 'sin recorte', imagen, estado: estadoDe(c) };
  }
  return { clave: c.id, etiqueta: c.etiqueta, valor: valorTexto(c.valor), imagen: null, estado: estadoDe(c) };
}

/** Fila de una parte (receptor/pagador): nombre limpio + estado. El DNI va aparte. */
function filaParte(c: ResultadoCampoUniversal, etiqueta: string): FilaResumenCorrida {
  return {
    clave: c.id,
    etiqueta,
    valor: nombreDe(valorTexto(c.valor)),
    imagen: null,
    estado: estadoDe(c),
  };
}

export function resumenDeCorrida(r: ResultadoUniversal | null | undefined): ResumenCorrida {
  const campos = (r?.paginas ?? []).flatMap((p) => p.campos);
  const usados = new Set<string>();
  const filas: FilaResumenCorrida[] = [];

  // 0) Tipo de documento: el título leído del propio papel («RECIBO DE PAGO»).
  const tipoDoc = campos.find(esTipoDocumento);
  if (tipoDoc) {
    usados.add(tipoDoc.id);
    filas.push({ ...filaDeCampo(tipoDoc), etiqueta: 'Tipo de documento' });
  }

  // 1-2) Emisor (quien emite y cobra: el bloque «recibe») y Receptor (quien
  // entrega el dinero), cada uno con su DNI. Rótulos decididos por el dueño
  // (2026-11-30); siguen siendo editables por molde en `meta.resumen`.
  const receptor = campos.find(esReceptor);
  const pagador = campos.find(esPagador);
  const ambasPartes = Boolean(receptor && pagador);
  for (const [c, etiqueta, sufijo] of [
    [receptor, 'Emisor', 'emisor'],
    [pagador, 'Receptor', 'receptor'],
  ] as const) {
    if (!c) continue;
    usados.add(c.id);
    filas.push(filaParte(c, etiqueta));
    const dni = dniDe(String(c.valor ?? ''));
    if (dni) {
      filas.push({
        clave: `${c.id}:dni`,
        etiqueta: ambasPartes ? `DNI ${sufijo}` : 'DNI',
        valor: dni,
        imagen: null,
        estado: null,
      });
    }
  }

  // 3) Fechas (emisión y pago, en ese orden si existen ambas).
  const fechas = campos.filter((c) => esFecha(c) && !usados.has(c.id));
  fechas.sort((a, b) => Number(/pago/i.test(txt(a))) - Number(/pago/i.test(txt(b))));
  for (const c of fechas) {
    usados.add(c.id);
    filas.push({
      ...filaDeCampo(c),
      etiqueta: etiquetaFecha(c),
      valor: valorFecha(c.valor),
    });
  }

  // 4) Importe, antes de la forma de pago.
  const importe = campos.find((c) => esImporte(c) && !usados.has(c.id));
  if (importe) {
    usados.add(importe.id);
    filas.push({ ...filaDeCampo(importe), etiqueta: 'Importe', valor: valorImporte(importe.valor) });
  }

  // 5) Forma de pago y 6) n.º de recibo.
  const formaPago = campos.find((c) => esFormaPago(c) && !usados.has(c.id));
  if (formaPago) {
    usados.add(formaPago.id);
    filas.push({ ...filaDeCampo(formaPago), etiqueta: 'Forma de pago', valor: valorFormaPago(formaPago.valor) });
  }
  const numero = campos.find((c) => esNumeroRecibo(c) && !usados.has(c.id));
  if (numero) {
    usados.add(numero.id);
    filas.push({ ...filaDeCampo(numero), etiqueta: 'N.º de recibo', valor: valorNumero(numero.valor) });
  }

  // 7) Firmas como imagen recortada (receptor y pagador primero).
  const firmas = campos.filter(esFirma);
  for (const c of firmas) {
    usados.add(c.id);
    const t = txt(c);
    const etiqueta = /pagador/i.test(t)
      ? 'Firma pagador'
      : /receptor|emisor/i.test(t)
        ? 'Firma receptor'
        : c.etiqueta;
    filas.push({ ...filaDeCampo(c), etiqueta });
  }

  const otros = campos.filter((c) => !usados.has(c.id)).map(filaDeCampo);
  return { filas, otros, totalCampos: campos.length };
}

/** Aplica la config del molde (`meta.resumen`) al resumen: DECLARACIÓN de
 *  filas (`campos`, en orden), rótulos por fila y filas ocultas. Oculta por
 *  ID DE CAMPO (`id` o `id:dni`), no por fila, para que esconder una parte
 *  esconda también su DNI. No toca valores ni estados.
 *
 *  Con `campos` presente la lista es EXPLÍCITA: solo salen esos campos (los
 *  declarados que la heurística mandó a «Otros» se PROMUEVEN y su DNI viaja
 *  con su parte); `otros` queda vacío. Sin `campos` se mantiene la heurística. */
export function aplicarConfigResumen(
  r: ResumenCorrida,
  config?: ConfigResumen | null,
): ResumenCorrida {
  if (!config) return r;
  const ocultos = new Set((config.ocultos ?? []).filter(Boolean));
  const etiquetas = config.etiquetas ?? {};
  const aplica = (f: FilaResumenCorrida): FilaResumenCorrida | null => {
    if (ocultos.has(f.clave) || ocultos.has(f.clave.split(':')[0])) return null;
    const etiqueta = etiquetas[f.clave]?.trim();
    return etiqueta ? { ...f, etiqueta } : f;
  };

  if (Array.isArray(config.campos)) {
    const porBase = new Map<string, FilaResumenCorrida[]>();
    for (const f of [...r.filas, ...r.otros]) {
      const base = f.clave.split(':')[0];
      const lista = porBase.get(base);
      if (lista) lista.push(f);
      else porBase.set(base, [f]);
    }
    const filas: FilaResumenCorrida[] = [];
    for (const id of config.campos) {
      for (const f of porBase.get(id) ?? []) {
        const aplicada = aplica(f);
        if (aplicada) filas.push(aplicada);
      }
    }
    return { ...r, filas, otros: [] };
  }

  return {
    ...r,
    filas: r.filas.map(aplica).filter((f): f is FilaResumenCorrida => Boolean(f)),
    otros: r.otros.map(aplica).filter((f): f is FilaResumenCorrida => Boolean(f)),
  };
}