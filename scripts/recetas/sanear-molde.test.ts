// Gate de las actas saneadas (#58, #57). Lo que se fija aquí es la propiedad por la que
// nacieron estos fixtures: un molde versionado del repo NO puede llevar texto del papel.
// El criterio no es una lista de nombres prohibidos —eso sería memoria invertida del
// documento— sino la rotularía: todo lo que ancla tiene que ser palabra de formulario.
//
// Los sidecars OCR con los que se midieron las cotas viven en Temp (regla V6: cero píxel
// y cero dato de papel en la historia), así que este archivo corre el saneamiento SIN
// referencia: es justamente el caso «la herramienta pasa sobre su propia salida».

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { esRotulo, sanearMolde } from './sanear-molde';
import { erroresContrato } from '../../packages/scanner-core/src/contract/contrato';
import type { MoldeUniversal } from '../../packages/scanner-core/molde/universal-types';

const FIX = join(import.meta.dir, '..', '..', 'packages', 'scanner-core', 'src', 'contract', '__fixtures__');

const ACTAS: { archivo: string; familia: string }[] = [
  { archivo: 'e26_acta_parcial.molde.json', familia: 'e26_acta' },
  { archivo: 'e14_acta.molde.json', familia: 'e14_acta' },
];

function leer(archivo: string): MoldeUniversal {
  return JSON.parse(readFileSync(join(FIX, archivo), 'utf8')) as MoldeUniversal;
}

/** Todo texto del molde que puede ser contenido del papel: anclas, votos, respaldo,
 *  desambiguadores. Las notas y etiquetas se comprueban aparte (llevan prosa propia). */
function anclasDe(molde: MoldeUniversal): string[] {
  const salida: string[] = [];
  for (const c of molde.campos) {
    if (typeof c.ancla?.texto === 'string') salida.push(c.ancla.texto);
    for (const a of c.anclas ?? []) if (typeof a.texto === 'string') salida.push(a.texto);
    if (typeof c.ancla_respaldo === 'string') salida.push(c.ancla_respaldo);
    for (const d of c.desambiguadores ?? []) salida.push(d);
    for (const d of c.ancla?.desambiguadores ?? []) salida.push(d);
  }
  for (const a of molde.identificacion?.anclas ?? []) {
    salida.push(a.texto);
    for (const v of a.variantes ?? []) salida.push(v);
  }
  return salida;
}

describe('rotularía como criterio de regla 6 (esRotulo)', () => {
  test('palabra de formulario pasa, texto inventado no', () => {
    expect(esRotulo('SECRETARIO(S) DE LA COMISION ESCRUTADORA')).toBe(true);
    expect(esRotulo('ESCRUTINIO DE LOS VOTOS')).toBe(true);
    // Cadena sin relación con ningún rótulo: es lo que devolvería un nombre de candidato
    // impreso en mayúsculas, que la guarda de forma de V6 no ve precisamente por eso.
    expect(esRotulo('XQPLVKW ZTRMBN')).toBe(false);
    expect(esRotulo('')).toBe(false);
    expect(esRotulo('1234')).toBe(false); // solo dígitos es contenido, no etiqueta
  });
});

describe('los fixtures de acta versionados están saneados', () => {
  for (const { archivo, familia } of ACTAS) {
    test(`${archivo}: ninguna ancla es dato del papel`, () => {
      const molde = leer(archivo);
      const todas = anclasDe(molde);
      expect(todas.length).toBeGreaterThan(5); // si no hay anclas, el test no prueba nada
      expect(todas.filter((t) => !esRotulo(t))).toEqual([]);
    });

    test(`${archivo}: el saneador es punto fijo sobre lo que hay en el repo`, () => {
      // Prueba fuerte y barata: lo versionado es EXACTAMENTE lo que produce la receta. Si
      // alguien reintroduce un texto del papel a mano, la salida vuelve a diferir.
      const molde = leer(archivo);
      const { molde: limpio, informe } = sanearMolde(molde, familia, new Map());
      expect(informe.contrato).toEqual([]);
      expect(JSON.stringify(limpio)).toBe(JSON.stringify(molde));
    });

    test(`${archivo}: contrato válido e identificación declarada`, () => {
      const molde = leer(archivo);
      expect(erroresContrato(molde)).toEqual([]);
      expect(molde.identificacion).toBeDefined();
      expect(molde.identificacion!.anclas.length).toBeGreaterThanOrEqual(2);
      // Regla 7: identificar con DOS anclas es el piso; una sola no distingue el papel.
      expect(molde.identificacion!.minimo ?? 2).toBeGreaterThanOrEqual(2);
    });
  }
});

describe('la herramienta no deja pasar contenido del papel', () => {
  test('una ancla que no es rótulo se retira del anclaje y el patrón literal no sobrevive', () => {
    // Se contamina un campo con texto que NO es rotularía (una cadena sin significado,
    // para no escribir ni de mentira un nombre de particular) y con un patrón que es un
    // valor transcrito. Lo que se prueba es que ninguna de las dos sale en la respuesta.
    const molde = structuredClone(leer('e14_acta.molde.json'));
    const campo = molde.campos.find((c) => c.estrategia === 'ancla_relativa' && c.ancla)!;
    campo.ancla!.texto = 'XQPLVKW ZTRMBN 8837';
    campo.patron = 'NOMBRE PROPIO 45.112.333';
    const { molde: limpio, informe } = sanearMolde(molde, 'e14_acta', new Map());
    const salida = limpio.campos.find((c) => c.id === campo.id)!;
    expect(salida.estrategia).toBe('zona_fija');     // deja de anclar en texto del papel
    expect(salida.ancla).toBeUndefined();
    expect(salida.patron).toBeUndefined();
    expect(informe.aZonaFija).toContain(campo.id);
    expect(informe.patronRetirado).toContain(campo.id);
    expect(informe.contrato).toEqual([]);
    expect(JSON.stringify(limpio).includes('XQPLVKW')).toBe(false);
    expect(JSON.stringify(limpio).includes('45.112.333')).toBe(false);
  });
});
