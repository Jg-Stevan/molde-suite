// Contrato del bridge de análisis (D8 opción B): lo que la UI de Tamiz puede
// pedirle al núcleo de escaneo. La implementación real vive en
// apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts.

import type {
  Documento,
  FuenteCaptura,
  ProgresoAnalisis,
} from './types';
import type { PageFilter, Quad } from '../core/types';

/** Página que el operador debe escanear (guion de la jornada). */
export interface PaginaObjetivo {
  /** Identificador del documento en curso, p. ej. "DOC 01". */
  mesaId: string;
  pagina: 1 | 2;
}

/** Opciones de una pasada de escaneo. */
export interface OpcionesEscaneo {
  archivo?: File;
  /** El `archivo` salió de la cámara (obturador, input capture o foto del
   *  sensor) en lugar de un IMPORTAR. Cambiar de documento = cambiar de molde,
   *  no de motor; pero la detección de bordes sí necesita saber si hay mesa y
   *  dedos alrededor: con eso decide buscar el papel o tomar la foto entera. */
  desdeCamara?: boolean;
  fuente: FuenteCaptura;
  frameActual?: HTMLVideoElement;
  onProgreso?: (p: ProgresoAnalisis) => void;
  intento?: number;
  maxIntentos?: number;
  objetivo?: PaginaObjetivo | null;
}

/** Opciones extendidas con el watchdog y el rescate post-timeout (e67). */
export type OpcionesEscaneoExtendidas = OpcionesEscaneo & {
  timeoutMs?: number;
  onRescateTardio?: (acta: Documento, tiempoRealMs: number) => void;
  imagenSimulada?: string;
};

/** API pública del núcleo de escaneo. */
export interface BridgeAnalisis {
  escanearActa(opciones: OpcionesEscaneoExtendidas): Promise<Documento>;
  recortar(
    acta: Documento,
    quad: Quad,
    onProgreso?: (p: ProgresoAnalisis) => void,
    rotacionOverride?: number,
    quadOrigen?: unknown,
    manual?: boolean,
  ): Promise<Documento>;
  mejorarResolucion(acta: Documento, fotoNueva: string, onProgreso?: (p: ProgresoAnalisis) => void): Promise<Documento>;
  revelar(acta: Documento, filtro: PageFilter): Promise<Documento>;
  reconocerTexto(acta: Documento): Promise<string>;
  horaEnvio(): string;
  horaHistorial(): string;
}

/** Alias retrocompatible (renombre Acta→Documento, inventario P1): el nombre
 *  histórico sigue exportado para consumidores externos; dentro del monorepo
 *  ya nadie lo usa. Retirable cuando no queden terceros con el nombre viejo. */
export type E14Bridge = BridgeAnalisis;
