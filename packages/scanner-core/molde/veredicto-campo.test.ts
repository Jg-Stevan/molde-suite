// Fase A: la regla 2 deja de ser prosa. Estos tests cubren tres cosas distintas:
// (1) el predicado se comporta como la regla dice, campo por campo;
// (2) ninguna bandera del motor puede existir sin estar clasificada aquí — la
//     guarda que `banderas: string[]` no podía dar;
// (3) dónde queda el agujero real medido: `dictaminarCampo` por sí solo NO aplica
//     la regla (la cumplen aguas arriba `endurecerFallbackNoVerificado`
//     :2153-2187 y los retornos temprano de :1738), y ese hecho va escrito, no
//     inferido, porque la fase D se decide con este conteo.

import { test, expect, describe } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BANDERAS_DE_EVIDENCIA,
  BANDERAS_DE_PROCEDENCIA,
  BANDERAS_DE_VALOR,
  BANDERAS_NO_LECTURA,
  BANDERA_EDICION,
  CONF_MIN,
  corregidoPorOperador,
  lecturaVerificada,
  motivosContraOk,
  nuncaOk,
  sinConfianza,
  validacionBloquea,
} from './veredicto-campo';
import { dictaminarCampo } from './universal-engine';

test('solo un fallo bloqueante o una regla aplicable sin evaluar detienen el veredicto', () => {
  expect(validacionBloquea({ ok: false, severidad: 'advertencia' })).toBe(false);
  expect(validacionBloquea({ ok: null, aplicable: false })).toBe(false);
  expect(validacionBloquea({ ok: true })).toBe(false);
  expect(validacionBloquea({ ok: false })).toBe(true);
  expect(validacionBloquea({ ok: null, aplicable: true })).toBe(true);
});

describe('motivosContraOk — regla 2 sobre campo ok', () => {
  for (const bandera of BANDERAS_NO_LECTURA) {
    test(`"${bandera}" anula el ok y queda nombrada (regla 4: explicable)`, () => {
      const c = { estado: 'ok', banderas: [bandera], conf: 0.9 };
      expect(motivosContraOk(c)).toEqual([bandera]);
      expect(nuncaOk(c)).toBe(true);
      expect(lecturaVerificada(c)).toBe(false);
    });
  }

  test('sin banderas: ok verificable', () => {
    const c = { estado: 'ok', banderas: [], conf: 0.9 };
    expect(motivosContraOk(c)).toEqual([]);
    expect(nuncaOk(c)).toBe(false);
    expect(lecturaVerificada(c)).toBe(true);
  });

  test('banderas informativas no ensucian: umbral_al_borde, marca_forma, htr_conf_alta', () => {
    // Son de BANDERAS_DE_EVIDENCIA / DE_VALOR, no de la regla 2. Si alguien las
    // sube a NO_LECTURA, los tres contadores del banco se mueven: es decisión,
    // no refactor.
    for (const b of ['umbral_al_borde', 'marca_forma', 'htr_conf_alta', 'valor_limpiado']) {
      expect(nuncaOk({ estado: 'ok', banderas: [b], conf: 0.9 })).toBe(false);
    }
  });

  test('los motivos salen en el orden de la lista, con varias a la vez', () => {
    const c = { estado: 'ok', banderas: ['conf_baja', 'ocr_vacio', 'marca_forma'] };
    expect(motivosContraOk(c)).toEqual(['ocr_vacio', 'conf_baja']);
  });
});

describe('corrección del operador — regla 5b (no reabrir lo ya verificado)', () => {
  test('la bandera de edición perdona las banderas de lectura', () => {
    const c = { estado: 'ok', banderas: ['ancla_no_encontrada', 'conf_baja', BANDERA_EDICION] };
    expect(corregidoPorOperador(c)).toBe(true);
    expect(motivosContraOk(c)).toEqual(['ancla_no_encontrada', 'conf_baja']);
    expect(nuncaOk(c)).toBe(false);
    expect(lecturaVerificada(c)).toBe(true);
  });

  test('origen === "operador" basta (v3.4.0, sin depender de la bandera)', () => {
    expect(corregidoPorOperador({ estado: 'ok', banderas: ['ocr_vacio'], origen: 'operador' })).toBe(true);
  });

  test('un estado no-afirmativo nunca es lectura verificada, edite quien edite', () => {
    expect(lecturaVerificada({ estado: 'no_encontrado', origen: 'operador' })).toBe(false);
    expect(lecturaVerificada({ estado: 'requiere_revision' })).toBe(false);
    expect(lecturaVerificada({ estado: 'firma_pendiente' })).toBe(false);
  });
});

describe('sinConfianza — el contador aparte del banco', () => {
  test('null y undefined cuentan como sin confianza; 0.5 es el borde inclusivo', () => {
    expect(sinConfianza({ estado: 'ok', conf: null })).toBe(true);
    expect(sinConfianza({ estado: 'ok' })).toBe(true);
    expect(sinConfianza({ estado: 'ok', conf: CONF_MIN })).toBe(false);
    expect(sinConfianza({ estado: 'ok', conf: CONF_MIN - 0.01 })).toBe(true);
    expect(sinConfianza({ estado: 'ok', conf: 1 })).toBe(false);
  });
});

describe('coherencia de las listas', () => {
  test('toda bandera que anula el ok está clasificada en valor o en evidencia', () => {
    // Fase C necesita esta propiedad: al editar, cada bandera de la regla tiene que
    // saber si se retira (era sobre la lectura) o se conserva (es sobre la caja).
    const clasificadas = new Set([...BANDERAS_DE_VALOR, ...BANDERAS_DE_EVIDENCIA]);
    const huerfanas = BANDERAS_NO_LECTURA.filter((b) => !clasificadas.has(b));
    expect(huerfanas).toEqual([]);
  });

  test('ninguna lista tiene duplicados', () => {
    for (const l of [BANDERAS_NO_LECTURA, BANDERAS_DE_VALOR, BANDERAS_DE_EVIDENCIA, BANDERAS_DE_PROCEDENCIA]) {
      expect(new Set(l).size).toBe(l.length);
    }
  });

  test('procedencia no se confunde con anulación: las listas no se solapan', () => {
    // Una bandera de PROCEDENCIA informa de dónde salió el valor; la que lo anula
    // está en BANDERAS_NO_LECTURA. Si una vive en las dos, el censo miente sobre lo
    // que el predicado va a castigar.
    const anulan = new Set(BANDERAS_NO_LECTURA);
    expect(BANDERAS_DE_PROCEDENCIA.filter((b) => anulan.has(b))).toEqual([]);
  });
});

// ── Guarda anti-deriva ────────────────────────────────────────────────────────
// Escanea el código de producción del paquete y exige que toda cadena que se
// empuja/consulta como bandera esté declarada en veredicto-campo. Antes de este
// test, añadir una bandera nueva era invisible: `string[]` no protesta, la prosa
// del AGENTS no se entera y el harness de medir no la cuenta.

const DIRECTORIO = import.meta.dir;
const ARCHIVOS = readdirSync(DIRECTORIO)
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
  .map((f) => join(DIRECTORIO, f));

function esComentario(linea: string): boolean {
  return /^\s*(\*|\/\/)/.test(linea);
}
function recortarInline(linea: string): string {
  const c = linea.indexOf('//');
  return c < 0 ? linea : linea.slice(0, c);
}

/** Literales del argumento de `banderas*.push(...)` / `.includes(...)` y de los
 *  inicializadores `banderas = [...]`. Ventana multicopiable a propósito: el
 *  endurecedor emite tres banderas en un `push(...)` partido en dos líneas
 *  (universal-engine.ts:2181-2182) y un escáner línea a línea las perdía. */
function banderasDelCodigo(codigo: string): Set<string> {
  const out = new Set<string>();
  let i = -1;
  while ((i = codigo.indexOf('bandera', i + 1)) !== -1) {
    const inicioLinea = codigo.lastIndexOf('\n', i) + 1;
    if (esComentario(codigo.slice(inicioLinea, i))) continue;
    // Ventana acotada al final de la sentencia: sin el corte, un `banderas[...]`
    // mal balanceado se comía los literales de las tres líneas siguientes (detectado
    // como falso positivo `'linea'` en universal-engine.ts).
    const hastaPuntoYComa = codigo.indexOf(';', i);
    const limite = hastaPuntoYComa < 0 ? i + 400 : Math.min(hastaPuntoYComa + 1, i + 400);
    const resto = codigo.slice(i, limite);
    const apertura = resto.search(/[([=]/);
    if (apertura < 0 || apertura > 60) continue;
    const abre = resto[apertura];
    if (abre === '=') continue; // `banderas = [...]` no aparece en el paquete
    const cierra = abre === '(' ? ')' : ']';
    let depth = 0;
    let fin = -1;
    for (let j = apertura; j < resto.length; j++) {
      const ch = resto[j];
      if (ch === abre) depth++;
      else if (ch === cierra) {
        depth--;
        if (depth === 0) {
          fin = j;
          break;
        }
      }
    }
    if (fin < 0) continue;
    const adentro = resto
      .slice(apertura, fin + 1)
      .split('\n')
      .filter((l) => !esComentario(l)) // los comentarios citan banderas sin emitirlas
      .map(recortarInline)
      .join('\n');
    if (adentro.includes('${')) continue; // familias dinámicas: no son enumerables
    for (const m of adentro.matchAll(/['"]([a-z][a-z0-9_]{3,})['"]/g)) out.add(m[1]);
  }
  return out;
}

const declaradas = new Set<string>([
  ...BANDERAS_NO_LECTURA,
  ...BANDERAS_DE_VALOR,
  ...BANDERAS_DE_EVIDENCIA,
  ...BANDERAS_DE_PROCEDENCIA,
  BANDERA_EDICION,
  'region_manuscrita_', // familia dinámica: el interpolado la excluye arriba
]);

describe('cobertura: no hay bandera del paquete sin declarar', () => {
  const encontradas = new Map<string, string>();
  for (const archivo of ARCHIVOS) {
    for (const b of banderasDelCodigo(readFileSync(archivo, 'utf8'))) {
      if (!encontradas.has(b)) encontradas.set(b, archivo.slice(DIRECTORIO.length + 1));
    }
  }

  test('toda bandera emitida o consultada está en veredicto-campo', () => {
    const sinDeclarar = [...encontradas].filter(([b]) => !declaradas.has(b));
    expect(sinDeclarar).toEqual([]);
  });

  test('el escáner no es vacuo: ve las 9 de la regla saliendo del motor', () => {
    // Sin esta aserción, un regex roto dejaría el test de arriba en verde
    // para siempre. Se exige que el escáner encuentre lo que sabemos que está.
    const vistas = [...encontradas.keys()];
    const noVistas = BANDERAS_NO_LECTURA.filter((b) => !vistas.includes(b));
    expect(noVistas).toEqual([]);
    // Hoy ve 52 literales distintos dentro del paquete (inventario del repo: 62
    // estáticos; el resto se emite en apps y scripts). Un umbral bajo dejaría
    // pasar un escáner medio roto; 45 es holgado pero imposible con un regex ido.
    expect(vistas.length).toBeGreaterThan(45);
  });
});

describe('dictaminarCampo — dónde está el agujero que mide la Fase A', () => {
  test('el dictamen no aplica la regla 2 por sí solo: opcional con conf_baja dice ok', () => {
    // Hecho, no deseo. `extraccion-relacional.test.ts:256` exige que una lectura
    // corta pero anclada NO se toque, y :1346 solo frena cuando `obligatorio`.
    // Aguas arriba, `endurecerFallbackNoVerificado` y los retornos de :1738 son
    // quienes impiden que esto llegue a producción con estas banderas.
    const d = dictaminarCampo(false, false, 0.2, ['conf_baja']);
    expect(d.estado).toBe('ok');
    expect(nuncaOk({ estado: d.estado, banderas: ['conf_baja'] })).toBe(true);
  });

  test('un ok del dictamen HTR es consistente con el predicado', () => {
    const d = dictaminarCampo(true, true, 0.93, ['htr_manual'], 0.8);
    expect(d.estado).toBe('ok');
    expect(nuncaOk({ estado: d.estado, banderas: [...(d.banderas ?? []), d.bandera ?? 'htr_conf_alta'] })).toBe(false);
  });

  test('lo que el dictamen rechaza también lo rechaza el predicado (por otras vías)', () => {
    // `relacion_ambigua` no está en la regla 2: lo tumba el dictamen (:1349) y la
    // capa de edición la filtra como bandera de valor. Escribimos la divergencia
    // para que nadie la "unifique" creyendo que es un descuido.
    const d = dictaminarCampo(true, true, 0.98, ['relacion_ambigua'], 0.8);
    expect(d.estado).toBe('requiere_revision');
    expect(nuncaOk({ estado: 'ok', banderas: ['relacion_ambigua'] })).toBe(false);
  });
});
