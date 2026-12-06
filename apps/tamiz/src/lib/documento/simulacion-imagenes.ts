// Catálogo de imágenes simuladas (KIT simulacion-imagenes-v1): documentos
// sintéticos dibujados en canvas para probar el flujo sin cámara. El generador
// pinta papel genérico de oficina (recibo público) según el caso, de modo que
// el pipeline real (detección + OCR + gate) corre igual que con una foto.
//
// Inventario P2 (decisión del dueño): la hoja electoral E-14 (con Divipol y
// manuscritos) salió del catálogo junto con sus variantes de calidad — el
// dominio electoral ya no es parte de la suite. Quedan los dos documentos
// genéricos: «recibo» (legible, se enruta al molde de la biblioteca) y
// «no-identificado» (ilegible, produce DOCUMENTO NO RECONOCIDO).

export type ImagenSimuladaId = 'recibo' | 'no-identificado';

export interface ImagenSimulada {
  id: ImagenSimuladaId;
  titulo: string;
  descripcion: string;
}

/** Catálogo del selector SIMULACIÓN (la primera es el default).
 *  «no-identificado» es un documento SIN PLANTILLA CONOCIDA que produce la
 *  tarjeta «DOCUMENTO NO RECONOCIDO». «recibo» es un documento legible que
 *  SÍ coincide con el molde demo «RECIBO DE LUZ» de la biblioteca → el
 *  banner muestra su nombre y el score/semáforo salen del resultado del
 *  MOLDE. */
export const IMAGENES_SIMULADAS: ImagenSimulada[] = [
  { id: 'recibo', titulo: 'Recibo de luz', descripcion: 'Documento legible — se enruta al molde de la biblioteca' },
  { id: 'no-identificado', titulo: 'No reconocido', descripcion: 'Documento sin plantilla conocida (ilegible)' },
];

/** Dibuja el documento sintético del caso y devuelve dataURL JPEG. */
export function dibujarImagenSimulada(id: ImagenSimuladaId): string {
  if (id === 'no-identificado') return dibujarDocumentoNoIdentificado();
  return dibujarReciboLuz();
}

/* ------------------------------------------------------------------
 * DOCUMENTO NO RECONOCIDO (5.º estado del ciclo, plan v2):
 * un documento REAL pero sin plantilla conocida (recibo público)
 * con CALIDAD INSUFICIENTE (texto desenfocado + tinta
 * débil): el gate real lo rechaza sin clasificación y la REVISIÓN
 * muestra la tarjeta «DOCUMENTO NO RECONOCIDO». El desenfoque es deliberado: el score de calidad
 * (nitidez 0.55 · contraste 0.25 · brillo 0.2) debe caer bajo el
 * umbral de rechazo (6.5) para producir el estado completo.
 * ------------------------------------------------------------------ */
function dibujarDocumentoNoIdentificado(): string {
  const W = 850;
  const H = 1100;
  const papel = document.createElement('canvas');
  papel.width = W;
  papel.height = H;
  const p = papel.getContext('2d')!;
  // Hoja del recibo — MISMO estilo de fondo/borde que los casos que el
  // detector encuentra (claro + borde oscuro nítido); solo el CONTENIDO
  // sale borroso y débil (calidad insuficiente → rechazo por score).
  const mx = 110;
  const my = 120;
  const dw = W - mx * 2;
  const dh = H - my * 2;
  p.fillStyle = '#fdfdf8';
  p.strokeStyle = '#3a3a3a';
  p.lineWidth = 3;
  p.fillRect(mx, my, dw, dh);
  p.strokeRect(mx, my, dw, dh);
  // Contenido ILEGIBLE: bloques de tinta oscura abstracta (sin letras
  // reales) — tinta suficiente para el realce (bloques gruesos que
  // conservan oscuridad tras el blur) pero ilegible para el OCR
  // (< 8 caracteres alfanuméricos → rechazo ILEGIBLE → «no
  // identificado») y con nitidez bajo el umbral de rechazo (6.5).
  p.filter = 'blur(4px)';
  p.fillStyle = '#1a1b1f';
  // "Cabecera" — bloque grueso tipo título.
  p.fillRect(mx + 40, my + 80, 430, 38);
  p.fillRect(mx + 40, my + 138, 330, 24);
  // "Datos" — barras gruesas de distinta longitud (simulan texto ilegible).
  const barras = [520, 470, 540, 430, 380, 500, 340, 450, 300];
  barras.forEach((largo, i) => {
    p.fillRect(mx + 40, my + 210 + i * 62, largo, 24);
  });
  // "Marca manuscrita" — óvalo grueso a la derecha (firma/timbre borroso).
  p.beginPath();
  p.ellipse(mx + dw - 130, my + 420, 55, 34, -0.5, 0, Math.PI * 2);
  p.fill();
  p.filter = 'none';
  // Composición final: fondo CLARO (igual que los casos detectables) — el
  // papel destaca por su borde oscuro; sin sombras duras (evitan el falso
  // «INCOMPLETA» al filo del recorte).
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f0ede6';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(papel, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

/* ------------------------------------------------------------------
 * RECIBO DE LUZ legible (enrutamiento universal).
 * Un documento REAL sin palabras electorales: el enrutamiento
 * universal entra limpio y SÍ coincide con el molde demo «RECIBO DE
 * LUZ» que el router siembra en la biblioteca (molde/enrutamiento.ts).
 * Coordenadas calibradas UNO A UNO con las anclas/zonas de ese molde —
 * el pipeline corre REAL (detección + OCR + gate + motor universal) y
 * la REVISIÓN muestra el nombre del documento en el banner con el
 * veredicto del molde. */
function dibujarReciboLuz(): string {
  const W = 850;
  const H = 1100;
  const papel = document.createElement('canvas');
  papel.width = W;
  papel.height = H;
  const p = papel.getContext('2d')!;
  const mx = 110;
  const my = 120;
  const dw = W - mx * 2;
  const dh = H - my * 2;
  // Papel claro + borde oscuro nítido (mismo estilo detectable del ciclo).
  p.fillStyle = '#fdfdf8';
  p.strokeStyle = '#3a3a3a';
  p.lineWidth = 3;
  p.fillRect(mx, my, dw, dh);
  p.strokeRect(mx, my, dw, dh);
  p.fillStyle = '#1a1b1f';
  // Cabecera (el enrutamiento universal entra limpio).
  p.font = 'bold 36px Arial, sans-serif';
  p.fillText('RECIBO DE LUZ', mx + 40, my + 78);
  p.font = '15px Arial, sans-serif';
  p.fillText('SERVICIO DE ENERGIA ELECTRICA', mx + 40, my + 106);
  // Campos impresos: cada línea alimenta un campo del molde demo.
  p.font = '20px monospace';
  p.fillText('SUSCRIPTOR No: 448221', mx + 40, my + 150);
  p.fillText('PERIODO: 2026-10', mx + 40, my + 184);
  p.fillText('CONSUMO kWh: 245', mx + 40, my + 218);
  p.font = 'bold 26px Arial, sans-serif';
  // Sin '$': el glifo no está en la whitelist del molde y hunde la
  // confianza del OCR del recorte (conf 0.00 observado en calibración).
  p.fillText('VALOR A PAGAR: 187450', mx + 40, my + 290);
  p.font = '16px Arial, sans-serif';
  p.fillText('VENCE: 05-11-2026', mx + 40, my + 322);
  // Timbre ovalado (presencia de sello — RELLENO: tinta densa que el
  // clasificador de marca del motor lee como «marcada» sin ambigüedad).
  p.beginPath();
  p.ellipse(mx + dw - 130, my + 430, 58, 36, -0.15, 0, Math.PI * 2);
  p.fillStyle = '#7a1f2b';
  p.fill();
  p.font = '14px Arial, sans-serif';
  p.fillStyle = '#1a1b1f';
  p.fillText('PAGUESE EN OFICINAS PRINCIPALES', mx + 40, my + 520);
  p.font = '12px Arial, sans-serif';
  p.fillText('OFICINA PRINCIPAL - LUN A VIE 8:00 A 17:00', mx + 40, my + 548);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f0ede6';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(papel, 0, 0);
  return c.toDataURL('image/jpeg', 0.9);
}
