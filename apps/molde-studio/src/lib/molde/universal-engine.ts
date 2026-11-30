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

// Motor único (decisión del dueño, 2026-11-29): LiteRT PP-OCRv6-Small, con la
// regla de escalado compartida con Tamiz — lado mayor COMO MÁXIMO 1600, sin
// agrandar (Fase E-1, `@molde-suite/scanner-core/molde/escala-ocr`).
// ocrLinesMotor recibe el canvas de la evaluación (el render de `pdf-client`,
// 1000 px de ancho para imagen suelta) y devuelve las bboxes en las dims de ESE
// canvas, no las del que leyó el motor: así el motor sigue recortando tinta
// sobre su propio bitmap. El editor decodifica el ORIGINAL y usa canvasMotorDe.
configurarProveedorOcr({ ocrLines: ocrLinesMotor, ocrTextoUnico });

export * from '@molde-suite/scanner-core/molde/universal-engine';
