// El export estático ya conoce los nombres de todos los chunks, incluidos
// los de importación diferida que en la primera visita aún no se pidieron.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.BUILD_STATIC !== '1') process.exit(0);
const out = fileURLToPath(new URL('../out/', import.meta.url));
const leer = ruta => readFileSync(join(out, ruta));
const fijos = [
  'index.html', 'offline.html', 'scanner/detection-worker.js', 'scanner/fallback-canvas.worker.js',
  'vendor/opencv-4.12.0-core.js', 'vendor/opencv-4.5.5.js',
  'vendor/onnxruntime/ort-wasm-simd-threaded.mjs', 'vendor/onnxruntime/ort-wasm-simd-threaded.wasm',
  'vendor/tesseract/worker.min.js', 'models/tess/4.0.0_fast/spa.traineddata.gz',
  'models/htr/614ffc2d/rec.onnx', 'models/htr/614ffc2d/dict.txt',
];
const nucleos = readdirSync(join(out,'vendor/tesseract'))
  .filter(f => /^tesseract-core(?:-.*)?-lstm\.wasm\.js$/.test(f))
  .map(f => 'vendor/tesseract/' + f);
const chunks = readdirSync(join(out, '_next/static'), { recursive: true })
  .filter(f => /\.(m?js|css|woff2?)$/.test(f))
  .map(f => '_next/static/' + f.replaceAll('\\', '/'));
if (!chunks.length || !nucleos.length) throw Error('Export incompleto para funcionar sin red');
const recursos = [...fijos, ...chunks, ...nucleos].sort().map(archivo => [
  archivo === 'index.html' ? '/' : '/' + archivo,
  'sha256-' + createHash('sha256').update(leer(archivo)).digest('base64'),
]);
const lista = JSON.stringify(recursos);
const version = createHash('sha256').update(lista).digest('hex').slice(0, 16);
const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
if (!sw.includes('/* PRECARGA */ []')) throw Error('No se pudo incluir la precarga offline');
writeFileSync(join(out,'sw.js'), sw.replace('/* PRECARGA */ []', lista).replace('tamiz-shell-v2', 'tamiz-shell-' + version));
console.log('Tamiz sin red · ' + version + ' · ' + recursos.length + ' recursos');
