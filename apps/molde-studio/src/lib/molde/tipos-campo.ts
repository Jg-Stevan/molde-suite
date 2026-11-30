// Catálogo de tipos de campo que muestra el Editor Visual (extraído de
// EditorTab.tsx sin cambiar el comportamiento: literales que solo consume la UI
// del editor — desglose por grupo y nombre largo del tipo).

import type { TipoCampo } from '@/lib/molde/universal-types';

export const TIPOS: { id: TipoCampo; nombre: string; dot: string; grupo: string }[] = [
  { id: 'presencia', nombre: 'Cifras', dot: 'bg-emerald-500', grupo: 'Dato Variable (Presencia)' },
  { id: 'texto', nombre: 'Texto', dot: 'bg-sky-500', grupo: 'Manuscrito (Texto OCR)' },
  { id: 'firma', nombre: 'Firma', dot: 'bg-violet-500', grupo: 'Firma (Firmas y sellos)' },
  { id: 'checkbox', nombre: 'OMR', dot: 'bg-amber-500', grupo: 'Checkbox (OMR)' },
];

export const NOMBRE_TIPO: Record<TipoCampo, string> = {
  presencia: 'Cifras / Presencia',
  texto: 'Manuscrito / Texto',
  firma: 'Firma / Sello',
  checkbox: 'Checkbox OMR',
};

/** Longitud máxima de la etiqueta de un campo creado desde una caja OCR. */
export const ETIQUETA_OCR_MAX = 48;
