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
// Fase F (dedupe): `valorTexto`, `dniDe`, `nombreDe` y la guarda del data URL de
// firma son UNA sola vez en el monorepo — Tamiz exporta el documento con los mismos
// criterios. Aquí se pide `quitarRotulo` (la cabeza «Recibí de:», «recibe» o
// «entrega»); el documento de Tamiz conserva el rótulo porque forma parte del HTML que
// el operador ve hoy. El corte de cola que usa esa función es el ancho que vivía
// en esta copia (DNI/NIF/NIE/CIF + «, en calidad de») y subió al paquete con la
// salida de Tamiz intacta — ver `valores-leidos.ts`. Lo que NO subió es
// `limpiarRuido`: solo lo consume el resumen del laboratorio.
import {
  dniDe,
  nombreDe,
  RE_DATA_JPEG,
  valorTexto,
} from '@molde-suite/scanner-core/molde/valores-leidos';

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
  /** Resultados crudos (estado, banderas, valor) — los consume el gate de
   *  lectura del Editor; no se pintan en las filas. */
  campos?: ResultadoCampoUniversal[];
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
    valor: nombreDe(valorTexto(c.valor), { quitarRotulo: true }),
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
  return { filas, otros, totalCampos: campos.length, campos };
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
