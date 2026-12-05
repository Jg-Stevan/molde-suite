/**
 * F5 repro — saneo de nombres en /api/upload y /api/ocr (análisis estático, SIN servidor).
 *
 * Las expresiones de validación de abajo son copias LITERALES de:
 *   - apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:72 (NOMBRE_VALIDO)
 *   - apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:34-60 (EXT_MIME / extDeTipo)
 *   - apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:63-67 (dirUploads)
 *   - apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:139-145 (containment GET)
 *   - apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:36 (IMAGEN_UPLOAD) y :39 (UUID)
 *   - apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:145,169-175 (nombreImagen + containment PUT)
 *
 * El route.ts NO se importa (depende de next/server); se ejecuta la MISMA lógica
 * de validación para demostrar el comportamiento con entradas hostiles.
 * El nombre final en disco en el POST SIEMPRE lo genera el servidor con randomUUID()
 * (route.ts upload:109-111), así que el POST no tiene superficie de traversal por diseño.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';

// === Copia literal de upload/[[...file]]/route.ts ===
const EXT_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
};
const MIME_EXT = { 'image/jpg': 'jpg' };
for (const [ext, mime] of Object.entries(EXT_MIME)) {
  if (!(mime in MIME_EXT)) MIME_EXT[mime] = ext;
}
const EXTENSIONES = new Set(Object.keys(EXT_MIME));
function extDeTipo(mime, nombre) {
  const porMime = MIME_EXT[mime.toLowerCase()];
  if (porMime) return porMime;
  const ext = nombre.toLowerCase().split('.').pop() ?? '';
  return EXTENSIONES.has(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : null;
}
const NOMBRE_VALIDO = /^[a-zA-Z0-9-]{8,}\.(png|jpe?g|webp|heic|heif|pdf)$/i;
function dirUploads() {
  return process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(process.cwd(), 'uploads');
}
// Containment del GET (route.ts:143): idéntico al de PUT de ocr (route.ts:173).
function pasaContainment(nombre) {
  const dir = dirUploads();
  const ruta = path.join(dir, nombre);
  return path.resolve(ruta).startsWith(dir + path.sep);
}

// === Copia literal de ocr/[[...file]]/route.ts ===
const IMAGEN_UPLOAD = /^\/api\/upload\/([a-zA-Z0-9-]{8,})\.(png|jpe?g|webp|heic|heif)$/i;
const UUID = /^[a-zA-Z0-9-]{8,}$/;

const DIR_DEMO = '/tmp/f5-demo-uploads'; // dirUploads() simulado (UPLOADS_DIR vacío => cwd/uploads)

console.log('--- GET /api/upload/<nombre>: NOMBRE_VALIDO + containment ---');
const casos = [
  ['../../db/custom.db', 'traversal clásico hacia la BD'],
  ['..%2F..%2Fdb%2Fcustom.db', 'traversal URL-encoded'],
  ['%2e%2e%2f%2e%2e%2fetc%2fpasswd', 'dot-dot slash encoded'],
  ['aaaaaaaaaa.png/../../db/custom.db', 'uuid válido + sufijo traversal'],
  ['aaaaaaaaaa.png', 'uuid-ish legítimo (debe pasar)'],
  ['a438696c-cccc-4eee-8eee-eeeeeeeeeeee.png', 'uuid real (debe pasar)'],
  ['..png', 'dos puntos + ext'],
  ['aaaaaaaaaaaaaaaa', 'sin extensión'],
  ['aaaaaaaaaa.pdfero', 'ext inventada'],
  ['C:\\Windows\\system32\\config\\sam', 'ruta absoluta Windows'],
  ['/etc/passwd', 'ruta absoluta POSIX'],
  ['aaaaaaaaaa.png%00.png', 'null byte encoded'],
  ['aaaaaaaaaa.eva.png', 'doble punto (dot en nombre)'],
];
for (const [nombre, desc] of casos) {
  const regexOk = NOMBRE_VALIDO.test(nombre);
  const contOk = regexOk ? pasaContainment(nombre) : false;
  console.log(
    `${regexOk && contOk ? 'ACEPTADO ' : 'BLOQUEADO'} regex=${String(regexOk).padEnd(5)} containment=${String(contOk).padEnd(5)} | "${nombre}" (${desc})`,
  );
}

console.log('\n--- POST /api/upload: extDeTipo (tipo MIME declarado por el cliente + nombre) ---');
const casosPost = [
  ['image/png', '../../../evil.png', 'MIME válido manda; el nombre hostil se descarta'],
  ['', '../../db/custom.db', 'sin MIME: extensión del nombre (db → no aceptada)'],
  ['', 'bomba.html', 'HTML plano'],
  ['', 'bomba.svg', 'SVG (XSS clásico si se sirviera)'],
  ['image/svg+xml', 'bomba.svg', 'MIME svg declarado'],
  ['text/html', 'x.html', 'MIME html declarado'],
  ['application/pdf', 'bomba.pdf', 'PDF legítimo'],
  ['', 'bomba.pdf', 'PDF solo por nombre (fallback)'],
  ['image/jpg', 'x.jpg', 'alias no estándar image/jpg'],
  ['image/PNG', 'x', 'MIME mayúscula'],
  ['', 'x.PDf', 'ext con mayúsculas'],
];
for (const [mime, nombre, desc] of casosPost) {
  const ext = extDeTipo(mime, nombre);
  console.log(
    `${ext ? 'ACEPTADO' : 'BLOQUEADO'} ext=${String(ext).padEnd(4)} | mime="${mime}" nombre="${nombre}" (${desc})`,
  );
}

console.log('\n--- PUT /api/ocr: IMAGEN_UPLOAD + uuid de sidecar ---');
const casosOcr = [
  ['/api/upload/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.png', 'upload legítimo'],
  ['/api/upload/../../db/custom.db', 'traversal directo'],
  ['/api/upload/aaaaaaaa.png/../../db/custom.db', 'traversal tras uuid'],
  ['/api/upload/aaaaaaaa.pdf', 'pdf (sidecar sí admite uuid pero la regex de imagen NO incluye pdf)'],
  ['https://evil.com/api/upload/aaaaaaaa.png', 'URL externa'],
  ['/api/upload/aaaaaaaa.png?x=1', 'query'],
  ['/api/upload/', 'sin uuid'],
];
for (const [imagen, desc] of casosOcr) {
  const m = IMAGEN_UPLOAD.exec(imagen);
  const uuid = m?.[1] ?? null;
  const sidecarOk = uuid ? UUID.test(uuid) : false;
  // nombreImagen que iría a path.join(dir, nombreImagen) (route.ts ocr:145,170)
  const nombreImagen = imagen.slice('/api/upload/'.length);
  const contOk = uuid ? pasaContainment(nombreImagen) : false;
  console.log(
    `${uuid && contOk ? 'ACEPTADO ' : 'BLOQUEADO'} uuid=${String(uuid)} | "${imagen}" (${desc})`,
  );
}

console.log('\n--- GET /api/ocr/<uuid>: UUID regex ---');
for (const s of ['aaaaaaaa-bbbb-cccc', 'aaa..bbbb', 'aa..%2fbbbb', 'aaaa.o']) {
  console.log(`${UUID.test(s) ? 'ACEPTADO ' : 'BLOQUEADO'} | "${s}" -> sidecar "${s}.ocr.json"`);
}

console.log('\n--- hash determinista de sidecar (sello sha256) ---');
console.log('sha256 de bytes demo:', createHash('sha256').update('demo').digest('hex').slice(0, 16) + '...');
