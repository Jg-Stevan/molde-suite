'use client';

// FASE 0 (blueprint DLA): shim de compatibilidad del motor universal v3.
// El motor vive en packages/scanner-core/molde/universal-engine y es
// COMPARTIDO con Tamiz; su OCR llega por PROVEEDOR INYECTABLE
// (configurarProveedorOcr), así que este módulo:
//   1. Registra el proveedor OCR del Studio (LiteRT PP-OCRv6-Small en un
//      Web Worker de la pestaña; la imagen nunca sale del equipo).
//   2. Re-exporta TODO el motor (evaluarDocumentoUniversal, buscarAncla,
//      alinearAnclas, sugerirUmbral, sugerirUmbralClustering, …) para que
//      las rutas `@/lib/molde/universal-engine` sigan funcionando sin cambios.
import { ocrLinesMotor, ocrTextoUnico } from '@/lib/ocr/ocr-client';
import { configurarProveedorOcr } from '@molde-suite/scanner-core/molde/ocr-tipos';

// Motor único (decisión del dueño, 2026-11-29): LiteRT PP-OCRv6-Small a lado
// mayor EXACTAMENTE 1600 en TODA evaluación del Studio. ocrLinesMotor escala
// el canvas recibido (render de 1000 px del pipeline) a 1600 y devuelve las
// bboxes en las dims originales, así el motor sigue recortando tinta sobre su
// propio canvas.
configurarProveedorOcr({ ocrLines: ocrLinesMotor, ocrTextoUnico });

export * from '@molde-suite/scanner-core/molde/universal-engine';
