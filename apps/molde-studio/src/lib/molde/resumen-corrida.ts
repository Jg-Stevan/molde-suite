// Resumen «Lo importante» de una corrida del molde — misma idea que el visor
// de Tamiz (seccionLoImportante en visor-conversion.ts), ampliada al pedido
// del dueño (2026-11-29): tipo de documento, quién recibe el dinero, quién lo
// entrega (cada uno con su DNI), las fechas, el importe, la forma de pago, el
// n.º de recibo y las firmas como IMAGEN recortada del propio documento. Los
// valores salen SOLO del resultado guardado (nunca se inventan); el resto de
// campos queda en «Otros campos del molde (N)». Aquí es texto plano (no HTML):
// la vista decide el marcado y no hay interpolación de strings en atributos.

import type {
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

/** Nombre de la parte sin el tratamiento, sin el rótulo («Recibí de: …») ni la
 *  cola «, con DNI …». */
export function nombreDe(texto: string): string {
  const corte = texto.split(/,\s*con\s+DNI\b/i)[0]?.trim() ?? '';
  const sinRotulo = corte
    .replace(/^.*?\brecib[ií]\s+de\b\s*:?\s*/i, '')
    .replace(/^.*?\b(?:recibe|entrega)\b\s*:?\s+/i, '')
    .trim();
  const limpio = sinRotulo.replace(/^(D\.|Dña\.|Don|Doña)\s+/i, '');
  return limpio || corte || texto;
}

/** Presentación de una fecha: el OCR a veces pega «de» + mes («defebrero»). */
export function fechaLegible(valor: string): string {
  return valor.replace(/\bde(?=[a-záéíóúñ]{3,})/gi, 'de ');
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

  // 1-2) Quién recibe y quién entrega, cada uno con su DNI.
  const receptor = campos.find(esReceptor);
  const pagador = campos.find(esPagador);
  const ambasPartes = Boolean(receptor && pagador);
  for (const [c, etiqueta, sufijo] of [
    [receptor, 'Recibe', 'receptor'],
    [pagador, 'Entrega', 'pagador'],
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
      valor: fechaLegible(valorTexto(c.valor)),
    });
  }

  // 4) Importe, antes de la forma de pago.
  const importe = campos.find((c) => esImporte(c) && !usados.has(c.id));
  if (importe) {
    usados.add(importe.id);
    filas.push({ ...filaDeCampo(importe), etiqueta: 'Importe' });
  }

  // 5) Forma de pago y 6) n.º de recibo.
  const formaPago = campos.find((c) => esFormaPago(c) && !usados.has(c.id));
  if (formaPago) {
    usados.add(formaPago.id);
    filas.push({ ...filaDeCampo(formaPago), etiqueta: 'Forma de pago' });
  }
  const numero = campos.find((c) => esNumeroRecibo(c) && !usados.has(c.id));
  if (numero) {
    usados.add(numero.id);
    filas.push({ ...filaDeCampo(numero), etiqueta: 'N.º de recibo' });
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