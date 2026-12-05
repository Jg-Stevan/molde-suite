import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { mkdir, readFile, stat, writeFile } from 'fs/promises';
import path from 'path';

import { errorInterno, protegerEscritura } from '@/lib/api-guard';

// F2 (conversación de mejora — variante 2.1): las dos rutas que docs/API.md
// documenta desde la Fase 1 viven en un solo handler con catch-all opcional
// (compartían dirUploads() y la tabla de tipos). POST /api/upload persiste el
// documento fuente de cada corrida — sin él, «Probar Plantilla» degrada a un
// no-op silencioso porque ninguna corrida queda re-ejecutable. GET
// /api/upload/<nombre> lo devuelve: la re-ejecución descarga la fuente por ahí
// (VerificacionTab → repo.resolverUrl(fuente_url) → fetch), el segundo eslabón
// del circuito que antes estaba roto.
//
// Contrato (docs/API.md):
//   POST — multipart/form-data con `file` (y `nombre` opcional, informativo).
//   Acepta png/jpeg/webp/heic/heif/pdf hasta 25 MB. Devuelve
//   { url: "/api/upload/<uuid>.<ext>", bytes } (201). Errores: 400 sin file,
//   415 tipo no soportado, 413 demasiado grande.
//   GET — los bytes con su Content-Type y cache inmutable; 404 si no existe.
//
// Storage — decisión A (disco local): los bytes van a uploads/<uuid>.<ext>,
// directorio FUERA de public/ (no se sirven sin pasar por la ruta API que
// valida el nombre). Configurable con UPLOADS_DIR (default <cwd>/uploads).

export const runtime = 'nodejs';

/** Límite documentado del contrato: 25 MB. */
const MAX_BYTES = 25 * 1024 * 1024;

/** Extensión canónica guardada ↔ Content-Type con el que se sirve. */
const EXT_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
};

/** Inverso de EXT_MIME: gana la primera extensión de cada MIME (jpeg → jpg),
 * más el alias no registrado que algunos clientes mandan. */
const MIME_EXT: Record<string, string> = { 'image/jpg': 'jpg' };
for (const [ext, mime] of Object.entries(EXT_MIME)) {
  if (!(mime in MIME_EXT)) MIME_EXT[mime] = ext;
}

const EXTENSIONES = new Set(Object.keys(EXT_MIME));

function extDeTipo(mime: string, nombre: string): string | null {
  const porMime = MIME_EXT[mime.toLowerCase()];
  if (porMime) return porMime;
  // Browsers raros/envieles mandan type vacío: el nombre del archivo es la
  // única pista (mismo criterio de tolerancia que VerificacionTab).
  const ext = nombre.toLowerCase().split('.').pop() ?? '';
  return EXTENSIONES.has(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : null;
}

/** Directorio de storage (UPLOADS_DIR o <cwd>/uploads). Resuelto a ruta absoluta. */
function dirUploads(): string {
  return process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(process.cwd(), 'uploads');
}

/** Nombres aceptados: solo [uuid].[ext] generado por el POST — nunca una ruta
 * arbitraria (blindaje de path traversal: se valida la forma Y que la ruta
 * resuelta quede dentro del directorio de uploads). */
const NOMBRE_VALIDO = /^[a-zA-Z0-9-]{8,}\.(png|jpe?g|webp|heic|heif|pdf)$/i;

export async function POST(req: NextRequest) {
  // Fase 6.2: token opcional (X_API_TOKEN) + rate-limit por IP — igual que el
  // resto de escrituras de la API.
  const denegado = protegerEscritura(req);
  if (denegado) return denegado;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'El body debe ser multipart/form-data' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Falta el archivo (campo "file")' }, { status: 400 });
  }

  const ext = extDeTipo(file.type, file.name || '');
  if (!ext) {
    return NextResponse.json(
      {
        error: `Tipo no soportado (${file.type || 'sin tipo'}): usa PNG, JPEG, WebP, HEIC/HEIF o PDF`,
      },
      { status: 415 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `Archivo demasiado grande: ${file.size} bytes (máximo ${MAX_BYTES})` },
      { status: 413 },
    );
  }

  // Nombre opaco e impredecible (UUID): nada de user-supplied paths en disco y
  // la URL resultante es cacheable como inmutable (GET la sirve así).
  const nombre = `${randomUUID()}.${ext}`;
  const dir = dirUploads();
  const destino = path.join(dir, nombre);

  try {
    await mkdir(dir, { recursive: true });
    const bytes = Buffer.from(await file.arrayBuffer());
    await writeFile(destino, bytes);
    return NextResponse.json(
      { url: `/api/upload/${nombre}`, bytes: bytes.length },
      { status: 201 },
    );
  } catch (e) {
    return errorInterno('POST /api/upload', e);
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ file?: string[] }> }) {
  // El catch-all admite cualquier profundidad; aquí solo vive un segmento, así
  // que un resto de más cae en el 404 de la forma inválida.
  const segmentos = (await params).file;
  const nombre = segmentos?.length === 1 ? segmentos[0] : '';

  if (!NOMBRE_VALIDO.test(nombre)) {
    return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
  }

  const dir = dirUploads();
  const ruta = path.join(dir, nombre);
  // Defensa en profundidad: la ruta resuelta DEBE seguir dentro del directorio
  // de uploads (con un nombre validado por regex no debería poder salir, pero
  // el chequeo es barato y elimina la clase entera de bugs).
  if (!path.resolve(ruta).startsWith(dir + path.sep)) {
    return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
  }

  try {
    const info = await stat(ruta);
    if (!info.isFile()) {
      return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
    }
    const bytes = await readFile(ruta);
    const ext = nombre.toLowerCase().split('.').pop() ?? '';
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': EXT_MIME[ext] ?? 'application/octet-stream',
        // F5-006: contenido de usuario. nosniff: el Content-Type es lo único
        // interpretado. attachment: un <img>/<embed> de otra página no puede
        // consumir el documento inline. Cache PRIVADO (una caché compartida
        // no guarda bytes de documentos); los nombres UUID son inmutables,
        // así que el max-age largo sigue siendo correcto.
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `attachment; filename="${nombre}"`,
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
  }
}
