/**
 * votos-por-hoja.ts — cuántos votos emite el arnés POR HOJA del lote (regla 6 en números).
 *
 * `votosAnclasRef` es la función del motor: devuelve los rótulos declarados que el OCR de
 * esa hoja efectivamente votó. Se espera que el NÚMERO sea estable entre hojas con contenido
 * distinto (mismo formato, datos distintos) y que ningún voto sea un dato variable.
 *
 * Uso: bun run scripts/recetas/votos-por-hoja.ts --molde <x.molde.json> --sidecars <glob>
 * Imprime solo conteos y rótulos de FORMATO (nunca valores del papel).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { normTxt, vocabDeRotulos, votosAnclasRef } from '../../packages/scanner-core/molde/universal-engine';

const arg = (k: string): string => {
  const i = process.argv.indexOf(`--${k}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (!v) throw new Error(`falta --${k}`);
  return v;
};

const molde = JSON.parse(readFileSync(arg('molde'), 'utf8'));
const glob = arg('sidecars');
const dir = glob.slice(0, glob.lastIndexOf('/') + 1);
const patron = glob.slice(dir.length).replace(/\*/g, '.*');
const rutas = readdirSync(dir)
  .filter((f) => new RegExp('^' + patron + '$').test(f))
  .filter((f) => statSync(dir + f).isFile())
  .sort();

const vocab = new Set(vocabDeRotulos(molde, 1).map((t) => normTxt(t)));
const conteos: number[] = [];
for (const f of rutas) {
  const j = JSON.parse(readFileSync(dir + f, 'utf8'));
  const dims = j.dims ?? { w: 1000, h: 1288 };
  const votos = votosAnclasRef(molde, 1, { lineas: j.lineas, dims });
  conteos.push(votos.length);
  // Grifo de regla 6: ningún voto puede ser dato variable (todos salen del vocabulario).
  const fuera = votos.filter((v) => !vocab.has(normTxt(String(v.texto))));
  console.log(
    `${f.replace(/^campo-/, '').replace(/\.jpg\.ocr\.json$/, '').padEnd(34)} votos=${String(votos.length).padStart(2)}` +
      (fuera.length ? `  ⚠ FUERA DEL VOCABULARIO: ${fuera.map((x) => x.texto).join(', ')}` : ''),
  );
}
const min = Math.min(...conteos);
const max = Math.max(...conteos);
console.log(`\nhorquilla de votos por hoja: ${min}..${max} (dispersión ${max - min})`);
console.log(`⚠ el dato de la columna vecina NO es voto: un voto es rótulo IMPRESO del vocabulario del molde.`);
