// Tipos del molde e14.schema.v2 (docs/esquema-molde-e14-v2.json, el que autorea Studio).
// Port del motor de referencia verify-e14/simular_molde_v2.py a TypeScript (navegador).
//
// Los tipos de RESULTADOS del motor ya no viven aquí: son los del paquete
// (`@molde-suite/scanner-core/molde/universal-types`) y los consumen las dos apps.

export interface AnclaLinea {
  patron: string;
  filas_abajo?: number;
}

export interface ZonaFila {
  tipo: 'fila';
  columna_x0: number;
  columna_x1: number;
  y0_rel: number;
  y1_rel: number;
}

export interface ZonaBanda {
  tipo: 'banda';
  x0: number;
  x1: number;
  y0_rel: number;
  y1_rel: number;
}

export interface ZonaCasillaFirma {
  tipo: 'casilla_firma';
  col_izq: [number, number];
  col_der: [number, number];
  desde: 'etiqueta_y0' | 'etiqueta_y1';
  dy0: number;
  dy1: number;
}

export type Zona = ZonaFila | ZonaBanda | ZonaCasillaFirma | { tipo: string; [k: string]: unknown };

export interface ZonaFija {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CampoMolde {
  nombre: string;
  etiqueta: string;
  pagina: number;
  tipo: 'texto' | 'presencia' | 'firma';
  estrategia: 'regex' | 'ancla_zona' | 'recuento_si_no';
  patron?: string;
  grupo?: number;
  anclas?: AnclaLinea[];
  ancla_nivel?: 'palabra';
  ancla_palabra?: string;
  jurado_num?: number;
  zona?: Zona;
  zona_fija?: ZonaFija;
  umbral_tinta?: number;
  medida?: 'componentes';
  lado?: 'SI' | 'NO';
  obligatorio: boolean;
  nota?: string;
}

export interface MotorConfig {
  binarizacion?: string;
  kernel_linea_frac?: number;
  paso_fila?: number;
  paso_rejilla_firmas?: number;
  umbral_tinta_default?: number;
  filtro_linea_zona?: { fraccion_ancho: number; grosor_max: number };
  medida_componentes?: { area_min: number; min_comps: number; dens_alta: number };
  [k: string]: unknown;
}

export interface Molde {
  tipo: string;
  version: string;
  descripcion: string;
  motor: MotorConfig;
  clasificacion: { anclas: string[]; min_anclas: number; regex: string };
  paginas: {
    requeridas: number;
    marcador: string;
    marcador_obligatorio: boolean;
    inferencia: { pagina_1: string[]; pagina_2: string[] };
  };
  identificacion: {
    patron: string;
    fallback: string;
    raiz: { inicio: number; fin: number };
    digito_pagina: number;
    relectura?: { factor_escala?: number; psm?: number };
    consenso: { tolerancia_edicion: number };
  };
  campos: CampoMolde[];
  validaciones: { regla: string; param?: unknown; descripcion: string }[];
  limitaciones?: string[];
}

// ---- OCR ----

// Fase 3 (migración scanner-core): los tipos OCR viven en el paquete (D4);
// re-exportados aquí para conservar la ruta histórica '@ /lib/molde/types'.
export type { PalabraOcr, LineaOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';
