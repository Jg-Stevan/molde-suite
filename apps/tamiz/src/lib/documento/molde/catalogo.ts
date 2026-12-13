'use client';

// AUTO (2026-11-27) — Catálogo de moldes EMPAQUETADOS que se siembra solo.
//
// El producto promete reconocer cualquier documento (`AGENTS.md`: «recibe
// documentos de cualquier tipo… reconoce automáticamente a qué molde
// pertenece»), pero la biblioteca IndexedDB empezaba VACÍA: los 8
// `.molde.json` de `public/moldes/` (hoy VACÍO, 2026-11-29) solo entraban si un humano los importaba a
// mano desde el Panel MOLDES. En el dispositivo de campo había 2 candidatos,
// así que un recibo real no tenía con qué identificarse.
//
// Este módulo siembra el catálogo una vez por versión:
//   · `tamiz.catalogoMoldes.v1` en localStorage = `CATALOGO_VERSION` sembrada.
//   · Un nombre YA presente en la biblioteca NUNCA se pisa: el molde que el
//     operador calibró e importó gana sobre el empaquetado.
//   · `variantes/` y `prueba_2paginas` quedan FUERA a propósito: las variantes
//     A/B/C empatan en ratio de anclas (mismo papel impreso) y el router
//     elegiría a ciegas (lo documentaba `public/moldes/LEEME.md`, retirado con los moldes).
//
// Cero dependencias nuevas: fetch + la API cruda de IndexedDB de `almacen.ts`.

import {
  esMoldeUniversal,
  erroresMolde,
} from '@molde-suite/scanner-core/molde/universal-types';
import type { MoldeUniversal } from '@molde-suite/scanner-core/molde/universal-types';
import { sha256HexDeTexto } from '@molde-suite/scanner-core/core/hash';
import { BASE_PATH } from '../../rutas';
import { logger } from '../../logger';
import { borrarMolde, guardarMolde, listarMoldes, mismoPapel } from './almacen';

/**
 * BUMP MANUAL: súbelo cuando cambie un `.molde.json` de `public/moldes/` para
 * que los dispositivos vuelvan a sembrar. No se siembra por fecha ni por hash
 * de build — el costo de un bump olvidado es bajo (un fetch por molde), el de
 * sembrar en cada escaneo es red y latencia en el flujo de campo.
 *
 * v2 (plan §O fase 4, 2026-11-28): la política de ACTUALIZACIÓN cambia — un
 * molde con marca `meta.origen='catalogo'` (o heredado sin marca) se
 * re-siembra al subir versión, para que las correcciones de los moldes
 * empaquetados lleguen al dispositivo. Uno importado por el OPERADOR
 * (`meta.origen='operador'`) nunca se pisa.
 *
 * v7 (2026-12-09): `recibo_pago_copia` recalibrado — anclas «con RUT»/«con CIF»
 * con respaldo (el «con» suelto tenía 6 ocurrencias por hoja) y `limpiar_valor`
 * de Forma de pago con los terminadores de línea de puntos y cuenta.
 *
 * v8 (2026-12-09, medido en el A56): el mismo campo declara suelo de 3 caracteres
 * y el tramo de puntos corta también con cola detrás. En el teléfono el `ok` se
 * publicaba con el leader («Tarjeta de crédito OO», 6/13 hojas) y en A-07 con el
 * fragmento «de» — dos falsos `ok` que el patrón de letras de 2 permitía.
 * v9 (2026-12-09): el recibo empaquetado trae `firma_emisor` (obligatorio, `min_trazos` 1)
 * y `geometriaRef`. La firma la ubica el motor contra la raya impresa del papel; sin `geometriaRef`
 * el arnés del teléfono votaba con cero rótulos (medido: 7 en Studio / 0 aquí) y el pie de página
 * no se reubicaba.
 * v10 (2026-12-09, `3.10.0-dos-firmas`): entra `firma_receptor`. El papel imprime UNA sola raya
 * continua (0,088..0,912) y DOS rótulos «Firma», así que los separa el reparto entre sus centros
 * (0,312 / 0,688): cada campo ancla en el suyo y su caja mide 0,376 de ancho sin pisar la vecina.
 * Medido con el motor de campo sobre las tres hojas del banco: anclas 0,2917/0,6673 y 0,2240/0,6424
 * en el recorte desplazado, 0 colisiones.
 *
 * v11 (2026-12-13): el catálogo demo pasa a los MOLDES REDUCIDOS de destino GLPI
 * (generados por `scripts/gestor/preparar-moldes-demo.ts --destino`): el recibo
 * `2.8.0` reemplaza al `3.10.0-dos-firmas` y entra el comprobante `1.5.3` como
 * segundo molde, disponible también sin conexión (`sw.js` clasifica `/moldes/`
 * como estático cache-first). Ninguno trae imágenes de referencia ni datos del
 * banco de prueba — la guarda `verificar-dato-personal.mjs` lo comprueba.
 */
export const CATALOGO_VERSION = 11;

const CLAVE_MARCA = 'tamiz.catalogoMoldes.v1';

// Retirados el 2026-11-29 porque se rehacían desde cero; desde el 2026-12-13 el
// catálogo demo son los dos moldes REDUCIDOS de destino GLPI (recibo `2.8.0`,
// comprobante `1.5.3`) generados por `scripts/gestor/preparar-moldes-demo.ts
// --destino`. El archivo NO puede traer `paginasRef.imagen/imagenHash/ocrRef`:
// eso es autoría de Studio y `traeAutoria` la rechaza en la importación.
export const CATALOGO_NOMBRES = ['recibo_pago_copia', 'comprobante_entrega'] as const;

 interface DecisionSiembra {
  /** ¿Hace falta tocar la red? (falso = catálogo ya aplicado en el dispositivo) */
  falta: boolean;
  /** Nombres del catálogo a (re)sembrar. */
  nombres: string[];
  /** Nombres presentes con `meta.origen='operador'` — el humano manda. */
  bloqueados: string[];
}

/** Fila existente para la decisión (nombre + origen declarado en el molde). */
 interface ExistenteCatalogo {
  nombre: string;
  origen?: 'catalogo' | 'operador';
}

/**
 * Decisión PURA (sin `window`, sin IndexedDB, sin fetch) — el criterio de
 * siembra se prueba aquí y la capa de I/O de abajo no tiene lógica.
 *
 * v2: un nombre del catálogo presente en la biblioteca se RE-SIEMBRA salvo
 * que su fila declare `origen:'operador'` (importada/editada por el humano).
 * Las filas heredadas (sin marca, sembradas con el catálogo v1) cuentan como
 * del catálogo: la corrección de los moldes empaquetados debe llegar al
 * dispositivo (fallos E14/E17 medidos en campo).
 *
 * @param marcaGuardada valor de `tamiz.catalogoMoldes.v1` (null si nunca se sembró)
 * @param nombres lista del catálogo (`CATALOGO_NOMBRES`)
 * @param existentes filas ya presentes en la biblioteca IndexedDB
 */
export function decidirSiembra(
  marcaGuardada: string | null,
  nombres: readonly string[],
  existentes: readonly (string | ExistenteCatalogo)[],
): DecisionSiembra {
  if (marcaGuardada === String(CATALOGO_VERSION)) return { falta: false, nombres: [], bloqueados: [] };
  const filas: ExistenteCatalogo[] = existentes.map((e) =>
    typeof e === 'string' ? { nombre: e } : e,
  );
  const operador = new Set(filas.filter((f) => f.origen === 'operador').map((f) => f.nombre));
  return {
    falta: true,
    nombres: nombres.filter((n) => !operador.has(n)),
    bloqueados: nombres.filter((n) => operador.has(n)),
  };
}

 interface ResultadoSiembra {
  sembrados: string[];
  /** Nombres ya presentes (el molde del operador manda) o sin cambios. */
  omitidos: string[];
  errores: string[];
  /** Catálogo ya aplicado en el dispositivo (no se tocó la red). */
  intocada: boolean;
}

async function leerMarca(): Promise<string | null> {
  try {
    return window.localStorage.getItem(CLAVE_MARCA);
  } catch {
    return null;
  }
}

/**
 * URL de un molde empaquetado (respeta el prefijo de despliegue). El `?v=` es
 * la clave del cache-first del service worker (`/moldes/` en `esEstatico`):
 * el nombre de archivo es estable, así que sin versión un dispositivo que
 * sembró una plantilla vieja no vería nunca la recalibrada.
 */
export function urlDelMolde(nombre: string): string {
  return `${BASE_PATH}/moldes/${nombre}.molde.json?v=${CATALOGO_VERSION}`;
}

/**
 * Identidad de una fila de la biblioteca: `almacen.ts` guarda `nombre` DEL MOLDE
 * («Recibo de pago»), que NO es la clave de archivo del catálogo (`recibo_pago`).
 * Comparar las dos cosas nunca coincide, así que la protección del operador y la
 * limpieza de versiones viejas quedan en esta función, no en `CATALOGO_NOMBRES`.
 */
 interface FilaCatalogo {
  id: string;
  nombre: string;
  origen?: 'catalogo' | 'operador';
}

/** Nombres visibles que pertenecen al operador: el catálogo no los pisa. */
export function nombresDeOperador(filas: readonly FilaCatalogo[]): Set<string> {
  return new Set(filas.filter((f) => f.origen === 'operador').map((f) => f.nombre));
}

/**
 * IDs duplicados a borrar, esta vez por PAPEL: la decisión la toma `mismoPapel`
 * (almacen.ts), la MISMA regla con la que `guardarMolde` absorbe, para que el
 * barrido del catálogo y un re-import no puedan contradecirse. Gana la fila del
 * operador y, si no la hay, la primera (así llegan, más reciente primero).
 * Pura por lo mismo: se prueba sin IndexedDB.
 */
export function absorberDuplicados(
  filas: readonly { id: string; molde: MoldeUniversal; origen?: 'catalogo' | 'operador' }[],
): string[] {
  const grupos: { gana: string; origen?: 'catalogo' | 'operador'; miembros: MoldeUniversal[] }[] = [];
  for (const f of filas) {
    const g = grupos.find((x) => x.miembros.some((m) => mismoPapel(m, f.molde)));
    if (!g) {
      grupos.push({ gana: f.id, origen: f.origen, miembros: [f.molde] });
      continue;
    }
    g.miembros.push(f.molde);
    // El operador manda sobre el catálogo, pero NO sobre otro del operador:
    // `listarMoldes` llega ordenado por `guardadoEn` descendente (almacen.ts:138),
    // así que la primera de su clase ya es la vigente. Robar el puesto en cada
    // coincidencia lo entregaba a la ÚLTIMA — medido en el A56 el 2026-12-05: dos
    // filas de operador para `recibo_pago` (el canónico del dueño, 21 campos y 6
    // anclas con `rect`, y una rig de 9 campos sin anclas) y el barrido borró el
    // bueno porque el rig caía después en el listado.
    if (f.origen === 'operador' && g.origen !== 'operador') {
      g.gana = f.id;
      g.origen = 'operador';
    }
  }
  return filas.filter((f) => !grupos.some((g) => g.gana === f.id)).map((f) => f.id);
}

/** Siembra el catálogo empaquetado en la biblioteca. NUNCA lanza: si la red
 * falla, IndexedDB no está disponible o un JSON viene malformado, se registra
 * el error y el escaneo sigue con lo que haya (comportamiento de siempre).
 */
export async function sembrarCatalogo(): Promise<ResultadoSiembra> {
  const resultado: ResultadoSiembra = { sembrados: [], omitidos: [], errores: [], intocada: false };
  if (typeof window === 'undefined') return resultado;
  let decision: DecisionSiembra;
  let filas: Awaited<ReturnType<typeof listarMoldes>>;
  let duplicados = 0;
  const origen = (f: (typeof filas)[number]) => f.json.meta?.origen;
  try {
    filas = await listarMoldes();
    decision = decidirSiembra(
      await leerMarca(),
      CATALOGO_NOMBRES,
      filas.map((f) => ({ nombre: f.nombre, origen: origen(f) })),
    );
    resultado.omitidos = decision.bloqueados;
    // Barrido de duplicados heredados: las versiones anteriores a la política de
    // actualización dejaron varias filas del mismo molde conviviendo (medido en el
    // A56, 2026-12-05: NUEVE filas, TRES del mismo recibo y DOS del mismo
    // comprobante, todas con id `molde_<hash16>` porque la fila se claveaba por
    // `checksum`). Se barre con `mismoPapel` — documento declarado O nombre
    // normalizado —, la MISMA regla del almacén.
    const aBorrar = absorberDuplicados(
      filas.map((f) => ({ id: f.id, molde: f.json, origen: origen(f) })),
    );
    duplicados = aBorrar.length;
    for (const id of aBorrar) {
      try {
        await borrarMolde(id);
      } catch {
        /* best-effort: una fila vieja no bloquea el escaneo */
      }
    }
  } catch (e) {
    logger.warn('[catalogo] biblioteca legible no disponible', { mensaje: (e as Error).message });
    return resultado;
  }
  const delOperador = nombresDeOperador(filas.map((f) => ({ id: f.id, nombre: f.nombre, origen: origen(f) })));
  if (!decision.falta) {
    resultado.intocada = true;
    return resultado;
  }
  if (decision.nombres.length === 0) {
    // Todo el catálogo ya está (el operador lo importó o se sembró y luego se
    // borró alguno): basta con sellar la marca para no volver a la red.
    await sellar();
    return resultado;
  }

  for (const nombre of decision.nombres) {
    try {
      const respuesta = await fetch(urlDelMolde(nombre));
      if (!respuesta.ok) {
        resultado.errores.push(`${nombre}: HTTP ${respuesta.status}`);
        continue;
      }
      const texto = await respuesta.text();
      const crudo: unknown = JSON.parse(texto);
      // Marca de procedencia ANTES de guardar: es la que decide en el próximo
      // bump si esta fila se puede re-sembrar (operador nunca).
      const molde: unknown =
        crudo && typeof crudo === 'object'
          ? { ...(crudo as Record<string, unknown>), meta: { ...((crudo as { meta?: object }).meta ?? {}), origen: 'catalogo' } }
          : crudo;
      if (!esMoldeUniversal(molde)) {
        resultado.errores.push(`${nombre}: ${erroresMolde(molde).join('; ')}`);
        continue;
      }
      // Protección real del operador: por nombre visible, que es la identidad
      // que usa la biblioteca (la clave de archivo no coincide con `fila.nombre`).
      if (delOperador.has(molde.nombre)) {
        resultado.omitidos.push(nombre);
        continue;
      }
      // `idDe` (almacen.ts) clavea por PAPEL, así que re-sembrar la versión nueva
      // del mismo `documento` ACTUALIZA la fila en vez de abrir otra; las filas
      // viejas del mismo papel las absorbe `guardarMolde` y las del operador no
      // se tocan (`intactaPorOperador`). Con `sha256HexDeTexto` como checksum se
      // conserva la trazabilidad del.bytes sembrados.
      const checksum = (await sha256HexDeTexto(texto)) ?? `cat-v${CATALOGO_VERSION}-${nombre}-${molde.version}`;
      const { fila, absorbidos, intactaPorOperador } = await guardarMolde(molde, checksum);
      if (intactaPorOperador) {
        resultado.omitidos.push(nombre);
        continue;
      }
      resultado.sembrados.push(nombre);
      for (const id of absorbidos) logger.info('[catalogo] fila duplicada absorbida', { id, nombre: fila.nombre });
    } catch (e) {
      resultado.errores.push(`${nombre}: ${(e as Error).message}`);
    }
  }

  logger.info('[catalogo] siembra de moldes empaquetados', {
    version: CATALOGO_VERSION,
    sembrados: resultado.sembrados,
    omitidos: resultado.omitidos,
    duplicados,
    errores: resultado.errores,
  });
  // La marca SOLO se sella si no quedó ningún hueco: con errores se reintenta
  // en el siguiente escaneo (offline: `public/sw.js` responde 504 y acá se
  // registra el error — la biblioteca queda con lo que ya hubiera).
  if (resultado.errores.length === 0) await sellar();
  return resultado;
}

async function sellar(): Promise<void> {
  try {
    window.localStorage.setItem(CLAVE_MARCA, String(CATALOGO_VERSION));
  } catch {
    /* sin localStorage: la siembra se repite, best-effort */
  }
}
