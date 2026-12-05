// REPRO F3-2 — evaluarEstructura SIEMPRE reporta modelo:'s' (hardcodeado),
// aunque las detecciones vengan de plus-L; el llamador debe "recordar" llamar
// a conModelo() para corregir la etiqueta.
//
// Citas: packages/layout-core/src/evaluar.ts:247-248 (return { modelo: 's' ... })
// y :257-261 (conModelo como parche). El test dorado del propio paquete usa el
// parche (tests/evaluar.test.ts:74: conModelo(evaluarEstructura(...), 'plusL')).
import { evaluarEstructura, conModelo } from '../../packages/layout-core/src/evaluar';
import type { CajaLayout } from '../../packages/layout-core/src/tipos';

const W = 676;
const H = 2048;
const dets: CajaLayout[] = [{ clase: 'doc_title', score: 0.95, x1: 60, y1: 80, x2: 620, y2: 180 }];
const regla = {
  id: 'titulo', etiqueta: 'Título', zona: { x: 0, y: 0, w: 1, h: 0.2 },
  clases: ['doc_title'], obligatorio: true,
} as const;

const crudo = evaluarEstructura(dets, [regla], W, H);
const corregido = conModelo(crudo, 'plusL');
console.log('modelo reportado SIN conModelo (detecciones de plus-L):', JSON.stringify(crudo.modelo));
console.log('modelo tras conModelo(res, "plusL"):', JSON.stringify(corregido.modelo));
console.log('Veredicto del repro:', crudo.modelo === 's' ? 'CONFIRMADO: etiqueta "s" hardcodeada en el return' : 'NO reproducido');

// Borde adicional: W=0 (página degenerada) → nx = x/0 = Infinity → nada entra
// en zona y TODAS las reglas quedan faltante (fallo silencioso, sin error).
const resW0 = evaluarEstructura(dets, [regla], 0, H);
console.log('W=0 → estado de la regla:', resW0.reglas[0].estado, '| ok =', resW0.ok, '(degradación silenciosa, sin throw)');
