// Tres desenlaces honestos para documentos regidos por un molde (plan §5).
//
// La pregunta que responde este módulo es SOLO una: cuando un obligatorio no
// quedó `ok`, ¿el motor puede AFIRMAR que el documento no lo trae, o solo no
// pudo localizarlo/leerlo con certeza? La diferencia manda el semáforo:
//   · ausencia comprobada o regla incumplida → RECHAZADA
//   · ubicación o lectura incierta          → EN_REVISION_HUMANA
//   · obligatorios verificados              → ADVERTENCIA u ÓPTIMA
//
// Criterio de AUSENCIA COMPROBADA (estricto, plan §5): el molde tiene que
// haber ENCONTRADO su ancla en este documento (`fuente='ancla'` con
// `ancla_rect`) Y la tinta medida de la zona tiene que ser CERO. Sin lectura
// con tinta presente —o con la zona puesta por layout sin hit de ancla— es un
// fallo del OCR/ubicación: eso es INCERTIDUMBRE, no «falta» («no afirmar que
// algo falta cuando no se localizó con certeza su zona»). Una página
// declarada por el molde que no se capturó sí es ausencia comprobada
// (`pagina_faltante`).
//
// Módulo PURO (tipos + strings): sin DOM, sin IndexedDB — lo consumen el
// veredicto (`enrutamiento`) y el banner (`ui/banner`).

import type { ResumenMoldeDocumento, ResumenMoldeCampo } from '@molde-suite/scanner-core/dominio/types';
import { nuncaOk } from '@molde-suite/scanner-core/molde/veredicto-campo';

 interface DesenlaceMolde {
  /** Obligatorios sin `ok` cuya AUSENCIA quedó comprobada. */
  ausentes: ResumenMoldeCampo[];
  /** Obligatorios sin `ok` y sin evidencia para afirmar ausencia (zona sin
   *  resolver, lectura dudosa). */
  inciertos: ResumenMoldeCampo[];
  /** Etiquetas sin fila propia que el motor declaró faltantes. */
  sinFila: string[];
  /** Etiquetas afectadas por una regla del molde que NO se cumple. */
  regla: string[];
  /** v3.4.0: firmas obligatorias EN BLANCO de un formulario válido —
   *  archivables con advertencia (no son ausencia ni incertidumbre de OCR). */
  firmasPendientes: ResumenMoldeCampo[];
  /** Plan 2026-12-04 §C: campos de tinta cuya caja proyectada pide HOJA QUE LA
   *  FOTO NO CONTIENE (`recorte_fuera_de_encuadre`). El papel está cortado por
   *  donde van las firmas: no se puede afirmar ni que están ni que no están, y
   *  el documento no es aceptable así — se rechaza con ese motivo. */
  fueraDeEncuadre: ResumenMoldeCampo[];
  /** Regla 2: obligatorios declarados `ok` que el predicado del paquete no
   *  admite como lectura (bandera de no-lectura sin corrección humana). El
   *  documento PUEDE traer el dato; lo que falló fue la lectura — va a revisión
   *  humana, nunca a rechazo. */
  contradictorios: ResumenMoldeCampo[];
  /** El acta no tiene una sola fila pero el molde declaró campos (`total > 0`):
   *  no hay evidencia de nada. `true` prohíbe el verde automático. */
  sinEvidencia: boolean;
}

/** ¿La zona quedó localizada por un hit REAL del ancla (no por layout)? */
function anclaUbicada(c: ResumenMoldeCampo): boolean {
  return c.fuente === 'ancla' && c.ancla_rect != null;
}

export function ausenciaComprobada(c: ResumenMoldeCampo): boolean {
  if (c.estado !== 'no_encontrado') return false;
  if (c.banderas?.includes('pagina_faltante')) return true;
  // El OPERADOR vació el campo: su corrección es evidencia autoritativa
  // (conf=1) — el documento, tal como quedó, no lo trae.
  if (c.banderas?.includes('valor_editado_operador')) return true;
  // Ancla real + tinta medida cero: el papel no trae nada donde el molde dice
  // que debe estar. Cualquier otra combinación es incertidumbre.
  return anclaUbicada(c) && c.tinta === false;
}

/** Clasifica el resumen en los tres desenlaces. `null` = el host NO llenó
 *  `campos` (resumen mínimo, camino viejo): el veredicto conserva el
 *  comportamiento histórico.
 *
 *  `campos: []` con `total > 0` NO es `null`: son cero filas de evidencia
 *  sobre un molde que declaró campos, y se dice (`sinEvidencia`). Devolver
 *  `null` aquí manda el acta al camino histórico de `veredictoDeResumen`, que
 *  puede dictar RECHAZADA por score — rechazar un papel legible sin haber leído
 *  nada (regla 1). El desenlace honesto es la revisión humana. */
export function clasificarDesenlace(r: ResumenMoldeDocumento | null | undefined): DesenlaceMolde | null {
  const filas = r?.campos;
  if (!filas) return null;
  const obligatoriosSinOk = filas.filter((c) => c.obligatorio === true && c.estado !== 'ok');
  // v3.4.0: firma obligatoria en blanco = pendiente de firma (archivable con
  // advertencia); NO es ausencia ni incertidumbre.
  const firmasPendientes = obligatoriosSinOk.filter((c) => c.estado === 'firma_pendiente');
  // §C: la caja de tinta que se salió del encuadre tiene su propia categoría — el
  // documento se rechaza POR EL CORTE, no por la calidad de la lectura. Fuera de
  // `faltan` para no contar dos veces el mismo motivo.
  const fueraDeEncuadre = obligatoriosSinOk.filter((c) =>
    c.banderas?.includes('recorte_fuera_de_encuadre'),
  );
  const fueraIds = new Set(fueraDeEncuadre.map((c) => c.id));
  const faltan = obligatoriosSinOk.filter(
    (c) => c.estado !== 'firma_pendiente' && !fueraIds.has(c.id),
  );
  // El resumen declara los faltantes por id O por etiqueta (ambos vistos en el
  // motor): una entrada que ya tiene fila propia no es «sin fila».
  const presentes = new Set(filas.flatMap((c) => [c.etiqueta, c.id]));
  return {
    ausentes: faltan.filter(ausenciaComprobada),
    inciertos: faltan.filter((c) => !ausenciaComprobada(c)),
    sinFila: (r?.obligatoriosFaltantes ?? []).filter((e) => !presentes.has(e)),
    regla: filas.filter((c) => c.banderas?.includes('validacion_fallida')).map((c) => c.etiqueta),
    firmasPendientes,
    fueraDeEncuadre,
    // Regla 2: un obligatorio `ok` con bandera de no-lectura y sin corrección
    // del operador se contradice a sí mismo. No se afirma que falte (está leído)
    // ni que esté bien (no verificable): lo decide un humano.
    contradictorios: filas.filter((c) => c.obligatorio === true && c.estado === 'ok' && nuncaOk(c)),
    sinEvidencia: filas.length === 0 && (r?.total ?? 0) > 0,
  };
}

/** Etiquetas únicas de los obligatorios sin verificar de forma segura
 *  (inciertos + sin fila + contradictorios), para el aviso al operador. `tope`
 *  para no reventar una línea de 412 px. */
export function etiquetasInseguras(d: DesenlaceMolde, tope = 3): string[] {
  const nombres = [
    ...d.inciertos.map((c) => c.etiqueta),
    ...d.contradictorios.map((c) => c.etiqueta),
    ...d.sinFila,
  ];
  return [...new Set(nombres)].slice(0, tope);
}
