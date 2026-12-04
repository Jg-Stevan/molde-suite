// Entrada del arnés de MEDICIÓN DE REFERENCIAS (browser). Por qué existe: la
// referencia de autoría tiene que estar en el MISMO marco que ve el motor de
// campo — la página normalizada (eje + quad + deskew, 1000 px de ancho) — y no en
// el marco de la foto cruda. En una foto donde el pliego ocupa ~0,58 del ancho,
// las coordenadas normalizadas del marco no son comparables con las del motor.
//
// Se empaqueta y se sirve fuera del repo:
//   bun build scripts/recetas/entrada-referencia.ts --target=browser --format=esm \
//     --outfile "C:/Users/JG/.qoder/.playwright-mcp/v1-fotos/arnes.js"
//
// Ningún dato de documento hay aquí: solo la cadena de preprocesado.

export { normalizarPagina, type PaginaNormalizada } from '../../apps/molde-studio/src/lib/molde/normalizar';
export {
  DPI_PAGINA,
  LADO_MOTOR,
  MARGEN_FRAC,
  canvasLadoMotor,
  margenPagina,
  prepararPaginaOcr,
  reescalar,
} from '@molde-suite/scanner-core/molde/ocr-pagina';
export { lineasDesdeBlocksTesseract } from '@molde-suite/scanner-core/molde/ocr-mapeo';
export { adaptiveThresholdInv, canvasGrayscale, canvasRealce, fraccionNegro, grayFromImageData, inkRatio, medidaCelda, otsuThreshold } from '@molde-suite/scanner-core/molde/imageproc';
// Detector de trazo del motor: sirve para medir el falsador (¿la caja de tinta
// declara firma donde el papel está vacío?) sin levantar la app.
export { buscarRubrica, RUBRICA_DEFECTO, RUBRICA_FIRMA_MIN_TRAZOS, ventanaDeRastreo } from '@molde-suite/scanner-core/molde/rubrica';
