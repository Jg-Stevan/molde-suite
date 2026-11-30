// FASE E-1 (plan ref/logica-4) — LA REGLA DE ESCALADO que ve el motor, UNA sola.
//
// Medido antes de este módulo: el laboratorio y la calle no OCRueaban la misma
// imagen con el mismo número. Tamiz reducía al techo (`k = lado/mayor`, nunca
// agranda: `apps/tamiz/src/lib/documento/bridge/ocr.ts:41`); Studio llevaba el
// lado mayor a 1600 EXACTO, o sea **agrandaba** las fotos chicas
// (`apps/molde-studio/src/lib/ocr/ocr-client.ts:136`, `escala = 1600 / lado`).
// Con un papel de menos de 1600 px el laboratorio interpolaba píxeles que la
// cámara del operador no produce: los `umbral` y las confianzas calibrados ahí
// describían una imagen inexistente (regla 5c: los números se reproducen, no se
// transcriben).
//
// Decisión del dueño (2026-11-30): «los dos deberían hacer lo mismo, 1600 px», y
// el que se alinea es el laboratorio — cambiar Tamiz altera veredictos de
// documentos reales. Así que la regla del campo es la regla: TECHO, no objetivo.
//
// El módulo es MATEMÁTICA PURA (sin DOM): `document.createElement('canvas')` y
// el `drawImage` siguen siendo de cada app, porque los workers y el cache de
// canvases viven ahí. Lo compartido es el criterio.

/** Lado mayor TECHO del render que ve el motor universal (decisión §N.7). En un
 *  papel vertical 3:4 equivale a un ancho de ~1240 px. */
export const LADO_OCR_MOTOR = 1600;

/** Factor de escala de una imagen cuyo lado mayor es `ladoMayor`, para llevarla
 *  a `lado` SIN inventar píxeles: `1` significa «úsala tal cual».
 *
 *  `ladoMayor` inválido (0, NaN, negativo) devuelve 1: una dimensión imposible
 *  no debe producir `Infinity` ni `NaN` aguas abajo (el mismo criterio de las
 *  guardas de quad — un canvas 0×0 hace `drawImage` no-op silencioso). */
export function escalaSinAgrandar(ladoMayor: number, lado: number = LADO_OCR_MOTOR): number {
  if (!Number.isFinite(ladoMayor) || ladoMayor <= 0) return 1;
  return ladoMayor > lado ? lado / ladoMayor : 1;
}

/** Dimensiones de salida bajo la misma regla (redondeo a píxel entero, piso 1 —
 *  un canvas de lado 0 es el `toDataURL('')` silencioso que ya envenenó el
 *  recorte de una foto rotada). */
export function dimsSinAgrandar(
  w: number,
  h: number,
  lado: number = LADO_OCR_MOTOR,
): { w: number; h: number; escala: number } {
  const escala = escalaSinAgrandar(Math.max(w, h), lado);
  return {
    w: Math.max(1, Math.round(w * escala)),
    h: Math.max(1, Math.round(h * escala)),
    escala,
  };
}
