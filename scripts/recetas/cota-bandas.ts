#!/usr/bin/env bun
/**
 * cota-bandas.ts — mide la MESETA de altura de banda (`finura.h`) de cada campo
 * relacional sobre el LOTE de sidecars, en vez de adivinarla con una hoja (R11).
 * ==========================================================================
 * La pregunta que responde, por campo: «¿qué alturas devuelven texto que NO es un
 * rótulo declarado del formato en TODAS las hojas, y cuántas lecturas conserva cada
 * una?». Sale de ahí el número que se declara en la spec; nunca el alto de la celda
 * impresa y nunca una altura medida sobre una sola hoja (el papel se corre ±0,02 y
 * eso cambia dónde cae el ancla, que es justo lo que desplaza la banda).
 *
 * Audita con la geometría del motor: `resolverRectRelacional` da el ancla MEDIDA en
 * cada sidecar y `bandaDeLectura` arma la banda con la altura candidata, igual que
 * `aplicarFinura` en la corrida real. Cero coordenadas dibujadas a mano.
 *
 * uso: bun run scripts/recetas/cota-bandas.ts --molde <molde.json> \
 *        --sidecars "<glob|dir|a.json,b.json>" [--campos calle,articulo] [--paso 0.002]
 *
 * `--sidecars` también puede venir por la variable `MOLDE_LOTE` (precedencia
 * FLAG > ENV, igual que en `validar-molde.ts` y `puntaje-fotos.ts`).
 */
import { readFileSync } from 'node:fs';
import { bandaDeLectura } from './medir-anclas';
import {
  resolverSidecars,
  rotulosDeclarados,
  valorEsRotulo,
  type PalabraSidecar,
  type Sidecar,
} from './puntaje-fotos';
import { resolverRectRelacional, textoEnRect } from '../../packages/scanner-core/molde/universal-engine';
import type { CampoUniversal, MoldeUniversal, RectNorm } from '../../packages/scanner-core/molde/universal-types';

const arg = (flag: string): string | null => {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
};
const rutaMolde = arg('--molde');
const rutaSidecars = arg('--sidecars') ?? process.env.MOLDE_LOTE ?? null;
if (!rutaMolde || !rutaSidecars) {
  console.error('Falta --molde <molde.json> y/o --sidecars "<glob|dir|a,b>" (o MOLDE_LOTE)');
  process.exit(2);
}
const molde = JSON.parse(readFileSync(rutaMolde, 'utf8')) as MoldeUniversal;
const solo = arg('--campos')?.split(',').map((s) => s.trim()).filter(Boolean);
const paso = Number(arg('--paso') ?? 0.002);
const rotulos = rotulosDeclarados(molde);
const f3 = (n: number) => Math.round(n * 1000) / 1000;

interface Hoja {
  alias: string;
  lineas: { texto: string; bbox: [number, number, number, number]; conf: number; palabras: PalabraSidecar[] }[];
  w: number;
  h: number;
}
const hojas: Hoja[] = resolverSidecars(rutaSidecars)
  .sort()
  .map((ruta) => {
    const s = JSON.parse(readFileSync(ruta, 'utf8')) as Sidecar;
    if (!s.dims || !s.lineas?.length) throw new Error(`no es un sidecar OCR (falta dims/lineas): ${ruta}`);
    const alias = (s.imagen || ruta).replace(/^.*[\\/]/, '').replace(/\.(jpg|png|jpeg)$/i, '').replace(/\.ocr\.json$/, '');
    return {
      alias,
      w: s.dims.w,
      h: s.dims.h,
      lineas: (s.lineas || []).map((l) => ({
        texto: l.texto,
        bbox: l.bbox,
        conf: l.conf ?? 1,
        palabras: l.palabras ?? [],
      })),
    };
  });
if (!hojas.length) {
  console.error('--sidecars no resolvió ningún archivo');
  process.exit(2);
}

const campos = (molde.campos ?? []).filter(
  (c) => c.estrategia === 'ancla_relacional' && c.ancla?.rect && c.zona_busqueda && (!solo || solo.includes(c.id)),
) as CampoUniversal[];

console.log(`cota de banda (R11) · ${campos.length} campos relacionales × ${hojas.length} hoja(s)`);
console.log('campo                 anclas  h_pub  pub(valór/vacío/trampa)  meseta limpia      lectura máx  veredicto');
let gritan = 0;
for (const c of campos) {
  const direccion = (c.relacion?.direccion ?? 'abajo') as 'abajo' | 'arriba';
  const propios = [c.etiqueta, c.ancla?.texto, (c as { ancla_respaldo?: string }).ancla_respaldo].filter(
    (x): x is string => typeof x === 'string' && !!x,
  );
  // El ancla MEDIDA por hoja, una sola vez (es lo caro).
  const anclas = hojas.map((s) => resolverRectRelacional(c, s.lineas as never, s.w, s.h)?.ancla_rect ?? null);
  const conAncla = anclas.filter(Boolean).length;
  const hp = c.zona?.h ?? 0;
  const topes = [Math.max(0.06, hp + 0.03), 0.004];
  const grid: number[] = [0];
  for (let h = topes[1]; h <= topes[0] + 1e-9; h += paso) grid.push(Math.round(h * 1000) / 1000);
  if (!grid.includes(hp)) grid.push(hp);
  grid.sort((a, b) => a - b);
  const medir = (h: number) => {
    let val = 0, vac = 0;
    const trampas: string[] = [];
    const textos: string[] = [];
    hojas.forEach((s, i) => {
      const a = anclas[i];
      if (!a) return;
      const zona = { ...(c.zona ?? { x: 0, y: 0, w: 0, h: 0 }), h } as RectNorm;
      const texto = textoEnRect(s.lineas as never, bandaDeLectura(a, c.zona_busqueda as RectNorm, direccion, zona), s.w, s.h).texto.trim();
      if (!texto) vac++;
      else {
        const why = valorEsRotulo(texto, rotulos, propios);
        if (why) trampas.push(`${s.alias}: "${texto.slice(0, 24)}" — ${why}`);
        else val++;
      }
      if (texto) textos.push(`${s.alias.replace(/^comprobante-/, '').replace(/\.(jpg|png)$/, '')}="${texto.slice(0, 20)}"`);
    });
    return { val, vac, trampas, textos };
  };
  const lect = new Map(grid.map((h) => [h, medir(h)]));
  const mejorVal = Math.max(...grid.filter((h) => lect.get(h)!.trampas.length === 0).map((h) => lect.get(h)!.val), 0);
  // Meseta = tramo continuo de alturas que a la vez están LIMPIAS (cero rótulos) y
  // conservan el MÁXIMO de lecturas del lote. Por debajo se pierden valores; por
  // encima la banda se traga un rótulo declarado y el «valor» pasa por bueno sin serlo.
  const buena = (h: number) => {
    const m = lect.get(h)!;
    return m.trampas.length === 0 && m.val === mejorVal;
  };
  const ancho = (desde: number) => {
    let i = grid.indexOf(desde);
    while (i + 1 < grid.length && buena(grid[i + 1])) i++;
    let j = Math.max(0, grid.indexOf(desde));
    while (j > 0 && buena(grid[j - 1])) j--;
    return [grid[j], grid[i]] as const;
  };
  const enMeseta = buena(hp) ? ancho(hp) : ancho(grid.find(buena) ?? hp);
  const pub = lect.get(hp)!;
  const descalza = pub.trampas.length > 0;
  if (descalza) gritan++;
  const etiqueta =
    direccion === 'arriba' && hp === 0
      ? 'heredada (techo del faro → techo del rótulo)'
      : descalza
        ? `FUERA: publicar ${f3(enMeseta[0])}..${f3(enMeseta[1])}`
        : buena(hp)
          ? 'dentro de la meseta'
          : `sin trampa pero pierde lecturas (${pub.val} < ${mejorVal})`;
  const meseta = `${f3(enMeseta[0])}..${f3(enMeseta[1])}`.padEnd(17);
  console.log(
    `${c.id.padEnd(20)} ${`${conAncla}/${hojas.length}`.padEnd(7)} ${String(hp).padEnd(6)} ${pub.val}/${pub.vac}/${pub.trampas.length}${' '.repeat(13)}${meseta} ${mejorVal}           ${etiqueta}`,
  );
  for (const t of pub.trampas) console.log(`   ⚠ ${t}`);
  // La meseta se mide contra los rótulos DECLARADOS: una etiqueta impresa que el OCR
  // devuelve corrupta («oOPTO.» por «DPTO.») no la reconoce y cuenta como lectura.
  // Por eso, cuando la altura publicada no está en la meseta, se muestran las dos
  // lecturas reales: hay que mirarlas antes de mover el número.
  if (!buena(hp) && !descalza) {
    const hMeseta = grid.find(buena) ?? hp;
    console.log(`   pub ${f3(hp)}: ${pub.textos.join('  ')}`);
    console.log(`   meseta ${f3(hMeseta)}: ${lect.get(hMeseta)!.textos.join('  ')}`);
  }
}
console.log(gritan ? `\n⚠ ${gritan} campo(s) con la altura publicada FUERA de la meseta limpia` : '\n✓ todas las alturas publicadas caen dentro de su meseta');
process.exit(gritan ? 1 : 0);
