import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../out/', import.meta.url));
if (!(await Bun.file(resolve(raiz, 'index.html')).exists())) {
  throw new Error('Falta el export estático. Ejecuta el build de Tamiz con BUILD_STATIC=1.');
}

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.TAMIZ_PUERTO_DEMO ?? 3100),
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    const ruta = decodeURIComponent(new URL(request.url).pathname);
    const archivo = resolve(raiz, `.${ruta.endsWith('/') ? `${ruta}index.html` : ruta}`);
    const desdeRaiz = relative(raiz, archivo);
    if (!desdeRaiz || desdeRaiz === '..' || desdeRaiz.startsWith(`..${sep}`) || resolve(raiz, desdeRaiz) !== archivo) {
      return new Response(null, { status: 404 });
    }
    const contenido = Bun.file(archivo);
    if (!(await contenido.exists())) return new Response(null, { status: 404 });
    return new Response(request.method === 'HEAD' ? null : contenido, {
      headers: { 'Content-Type': contenido.type, 'Cache-Control': ruta === '/sw.js' ? 'no-cache' : 'public, max-age=60' },
    });
  },
});
console.log(`Tamiz demo · ${server.url.href}`);
