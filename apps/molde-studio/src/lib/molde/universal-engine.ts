'use client';

// FASE 0 (blueprint DLA): shim de compatibilidad del motor universal v3.
// El motor vive en packages/scanner-core/molde/universal-engine y es
// COMPARTIDO con Tamiz; su OCR llega por PROVEEDOR INYECTABLE
// (configurarProveedorOcr), así que este módulo:
//   1. Registra el proveedor OCR de la CORRIDA del verificador: Tesseract.js
//      con el modelo `4.0.0_fast` en PSM 3 — el mismo motor y modelo del
//      pipeline de campo de Tamiz (ver `ocr-tesseract.ts`). La capa OCR del
//      EDITOR (y su sidecar `/api/ocr`) sigue en LiteRT: `useCapaOcr` importa
//      `ocrLines` directamente de `ocr-client.ts`.
//   2. Re-exporta TODO el motor (evaluarDocumentoUniversal, buscarAncla,
//      alinearAnclas, sugerirUmbral, sugerirUmbralClustering, …) para que
//      las rutas `@/lib/molde/universal-engine` sigan funcionando sin cambios.
import { proveedorOcrVerificador } from '@/lib/ocr/ocr-tesseract';
import { configurarProveedorOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

configurarProveedorOcr(proveedorOcrVerificador);

export * from '@molde-suite/scanner-core/molde/universal-engine';
