// AUTO (2026-11-27) — textos de la tarjeta de REVISIÓN. Módulo PURO: tipos del
// dominio y strings, cero `window`, cero React. Así se prueba sin DOM y el
// banner deja de ser una cadena pegada dentro del componente.
//
// Regla que fija estos textos: la IDENTIFICACIÓN (¿qué documento es?) y el
// VEREDICTO (¿se acepta?) son cosas distintas. El banner nombra el documento
// que la biblioteca reconoció; si no hay nada, lo dice: NUNCA inventa un
// título para una hoja que no se leyó.

import type { Documento, ResumenMoldeDocumento } from '@molde-suite/scanner-core/dominio/types';
import { clasificarDesenlace, etiquetasInseguras } from '../molde/desenlaces';

/** ÚNICA salida honesta cuando la hoja no se leyó (regla 7 de AGENTS.md, decisión
 *  del dueño 2026-12-02: reemplaza al antiguo «DOCUMENTO NO IDENTIFICADO»). No hay
 *  segunda etiqueta ni sinónimos: si no hay lectura, esto es lo que se ve. */
export const DOCUMENTO_NO_RECONOCIDO = 'DOCUMENTO NO RECONOCIDO';

/** Qué hacer con esa frase en pantalla: la tarjeta no puede dejar al operador sin
 *  siguiente paso. Va debajo del rótulo, no sustituye al rótulo. */
export const INSTRUCCION_NO_RECONOCIDO =
  'Ninguna etiqueta de la biblioteca se leyó en esta hoja · acerca el papel, enderezalo y repite la foto';

/** ¿La biblioteca identificó el documento por sus anclas? AUTO usa
 *  `identificado`; se acepta `enrutado` como sinónimo histórico (toda acta
 *  enrutada está identificada). */
export function estaIdentificado(ev?: ResumenMoldeDocumento | null): boolean {
  return Boolean(ev && (ev.identificado || ev.enrutado));
}

/** ¿Mandan las FILAS DEL MOLDE en la VERIFICACIÓN DOCUMENTAL? */
export function mandaElMolde(acta: Documento): boolean {
  return estaIdentificado(acta.evaluacionMolde);
}

/** Etiquetas de los obligatorios cuya AUSENCIA quedó comprobada (el resumen
 *  trae ids o etiquetas; las legibles van en las filas). `tope` para no
 *  reventar una línea de 412 px. Sin filas → faltantes declarados por el
 *  motor (comportamiento histórico). */
export function faltantesDelMolde(ev: ResumenMoldeDocumento | null | undefined, tope = 3): string[] {
  if (!ev) return [];
  const desenlace = clasificarDesenlace(ev);
  if (desenlace) {
    return [...new Set(desenlace.ausentes.map((c) => c.etiqueta))].slice(0, tope);
  }
  const ids = new Set(ev.obligatoriosFaltantes);
  const etiquetas = (ev.campos ?? [])
    .filter((c) => ids.has(c.id) || ids.has(c.etiqueta))
    .map((c) => c.etiqueta);
  const unicas = [...new Set(etiquetas.length > 0 ? etiquetas : ev.obligatoriosFaltantes)];
  return unicas.slice(0, tope);
}

/** Título de la tarjeta: nombre del molde identificado TAL CUAL (el banner no
 *  recorta ni concatena sufijos: quien autoró el nombre decide lo que se
 *  imprime) → `DOCUMENTO_NO_RECONOCIDO`. No hay tercer caso. */
export function textoDelBanner(acta: Documento): string {
  const ev = acta.evaluacionMolde;
  if (estaIdentificado(ev) && ev!.moldeNombre) return ev!.moldeNombre;
  return DOCUMENTO_NO_RECONOCIDO;
}

/** Título del bloque ámbar de REVISIÓN: tres estados y uno solo verdadero.
 *  Un obligatorio SIN LECTURA SEGURA no se anuncia como «datos incompletos»:
 *  no se puede afirmar que falte lo que no se localizó (plan §5). */
export function tituloDelAviso(acta: Documento): string {
  if (mandaElMolde(acta)) {
    return acta.status === 'DOCUMENTO_NO_RECONOCIDO' ? 'NO SE PUDO VERIFICAR' : 'DATOS INCOMPLETOS';
  }
  return DOCUMENTO_NO_RECONOCIDO;
}

/** Línea secundaria del bloque de aviso. `null` = no hay nada que decir. Sin
 *  contadores de intentos: repetir la foto no cambia una biblioteca que no
 *  tiene plantilla para este papel. */
export function notaDelBanner(acta: Documento): string | null {
  const ev = acta.evaluacionMolde;
  if (mandaElMolde(acta)) {
    const desenlace = clasificarDesenlace(ev);
    if (desenlace && desenlace.regla.length > 0) {
      const nombres = [...new Set(desenlace.regla)].slice(0, 3).map((n) => n.toUpperCase());
      // Dueño 2026-12-07: la regla bloqueante NO puede tapar las firmas sin
      // verificar — el operador veía «REGLA … FORMA DE PAGO» y creía que era
      // el único faltante aunque las dos zonas de firma estuvieran vacías.
      const firmas = [
        ...new Set(
          (ev!.campos ?? [])
            .filter((c) => c.tipo === 'firma' && c.obligatorio === true && c.estado !== 'ok')
            .map((c) => c.etiqueta.toUpperCase()),
        ),
      ].slice(0, 3);
      const lineaFirmas = firmas.length > 0 ? ` · FIRMAS · ${firmas.join(' · ')}` : '';
      return `REGLA DEL MOLDE INCUMPLIDA · ${nombres.join(' · ')}${lineaFirmas}`;
    }
    if (desenlace && desenlace.firmasPendientes.length > 0) {
      const nombres = [...new Set(desenlace.firmasPendientes.map((c) => c.etiqueta))]
        .slice(0, 3)
        .map((n) => n.toUpperCase());
      return `FIRMAS PENDIENTES · ${nombres.join(' · ')}`;
    }
    if (
      desenlace &&
      (desenlace.inciertos.length > 0 || desenlace.sinFila.length > 0 || desenlace.sinEvidencia)
    ) {
      const nombres = etiquetasInseguras(desenlace).map((n) => n.toUpperCase());
      return nombres.length > 0
        ? `SIN LECTURA O UBICACIÓN SEGURA · ${nombres.join(' · ')}`
        : 'La captura no resolvió todos los obligatorios · revisa el check list';
    }
    const faltan = desenlace ? desenlace.ausentes.length : ev!.obligatoriosFaltantes.length;
    if (faltan === 0) {
      return ev!.requiereRevision
        ? 'Datos completos · revisa las lecturas marcadas en el check list'
        : null;
    }
    const totalObligatorios = (ev!.campos ?? []).filter((c) => c.obligatorio).length;
    const nombres = faltantesDelMolde(ev).join(' · ');
    return `FALTAN ${faltan}${totalObligatorios ? ` DE ${totalObligatorios}` : ''} DATOS OBLIGATORIOS${nombres ? ` · ${nombres.toUpperCase()}` : ''}`;
  }
  return 'Ninguna plantilla de la biblioteca coincide con esta foto.';
}
