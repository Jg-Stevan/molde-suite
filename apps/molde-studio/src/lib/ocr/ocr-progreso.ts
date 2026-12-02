'use client';

// Registro ÚNICO del callback de progreso OCR de la app. Vive aparte del
// cliente concreto para que la capa del editor (LiteRT, `ocr-client.ts`) y la
// de la corrida (Tesseract, `ocr-tesseract.ts`) alimenten la MISMA barra sin
// importarse entre sí. `ocr-client.ts` lo re-exporta: ningún consumidor
// existente (`VerificacionTab`, `useCapaOcr`) cambia de import.

export type ProgresoCb = (info: { status: string; progress: number }) => void;

let progressCb: ProgresoCb | null = null;

export function setOcrProgress(cb: ProgresoCb | null): void {
  progressCb = cb;
}

export function emitirProgresoOcr(status: string, progress: number): void {
  progressCb?.({ status, progress });
}
