// Geometría del preprocesado OCR de página — ahora en `scanner-core/molde/
// ocr-pagina` para que Tamiz corra la MISMA cadena (ronda #37, D-2). Este módulo
// queda como el acceso local del Studio a esas constantes puras.

export {
  DPI_PAGINA,
  LADO_MOTOR,
  MARGEN_FRAC,
  binarizarConMargen,
  canvasLadoMotor,
  margenPagina,
  prepararPaginaOcr,
  reescalar,
  type PreparoPagina,
  type SalidaOcr,
} from '@molde-suite/scanner-core/molde/ocr-pagina';
