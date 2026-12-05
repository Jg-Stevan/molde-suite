import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'fs/promises';
import path from 'path';

import { protegerEscritura } from '@/lib/api-guard';
import { MOTOR_LITERT, nombreSidecar, slugDeMotor, slugDeQuery, slugEfectivo, urlSidecar } from '@/lib/ocr/ocr-motor';

// OCR PERSISTIDO POR DOCUMENTO (recomendación 1 del dueño, 2026-11-30).
//
// El OCR de la capa del editor vivía solo en estado de React: cada visita a la
// página volvía a pagar el Tesseract/LiteRT completo. Aquí se guarda como
// SIDECAR junto a la imagen (`uploads/<uuid>.ocr.json`), fuera del repo
// (uploads/ está gitignored) y con el sha256 de la imagen como sello: el JSON de
// autoría lleva el puntero `paginasRef[].ocrRef = "/api/ocr/<uuid>"`.
//
//   GET /api/ocr/<uuid>            → el sidecar del motor por defecto (LiteRT).
//   GET /api/ocr/<uuid>?motor=<slug> → el sidecar de OTRO motor.
//   PUT /api/ocr                   → body { imagen, motor?, idioma?, conf?, dims?,
//                          lineas?, señaladas?, excluidas? }. Deriva el uuid de
//                          `imagen` (/api/upload/<uuid>.<ext>), hashea la imagen
//                          EN DISCO (autoridad: no confía en el cliente) y
//                          sobrescribe el sidecar de ESE motor. Devuelve
//                          { url, imagenHash }. La imagen debe existir (404).
//
// UN SIDECAR POR MOTOR: el editor puede medir con LiteRT o con Tesseract fast
// psm3 y cambiar de uno a otro NO pisa la capa del otro. El motor por defecto
// conserva el nombre histórico `<uuid>.ocr.json` (sidecars y `ocrRef` ya
// escritos siguen valiendo); los demás van a `<uuid>.ocr.<slug>.json`.
//
// ANOTACIONES DEL MAPEO: `señaladas` (palabras marcadas en la capa OCR) y
// `excluidas` (líneas quitadas por ruido) viven en el MISMO sidecar: son
// parte del documento, no del molde (el texto del documento nunca se commitea).
// Al ser índices de línea/palabra, SON del motor que midió: por eso el PUT sin
// `lineas` también recibe `motor` y fusiona sobre el sidecar de ese motor.
// Un PUT sin `lineas` fusiona sobre el sidecar previo, así marcar palabras no
// obliga a reenviar todo el OCR.

export const runtime = 'nodejs';

/** Cap defensivo: un OCR de página completa ronda decenas de KB. */
const MAX_OCR_BYTES = 4 * 1024 * 1024;

/** La imagen referenciada DEBE ser un upload de esta API (uuid + extensión). */
const IMAGEN_UPLOAD = /^\/api\/upload\/([a-zA-Z0-9-]{8,})\.(png|jpe?g|webp|heic|heif)$/i;

/** El primer (y único) segmento del GET es el uuid pelado de la imagen. */
const UUID = /^[a-zA-Z0-9-]{8,}$/;

const MOTOR_DEFAULT = MOTOR_LITERT;

function dirUploads(): string {
  return process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(process.cwd(), 'uploads');
}

/** Ruta del sidecar de un motor (slug null = `<uuid>.ocr.json`, el histórico). */
function rutaSidecar(uuid: string, slug: string | null): string {
  return path.join(dirUploads(), nombreSidecar(uuid, slug));
}

function esNumero(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

function esBbox(b: unknown): b is [number, number, number, number] {
  return Array.isArray(b) && b.length === 4 && b.every(esNumero);
}

/** Forma mínima de LineaOcr (texto, bbox, palabras) — validación de frontera. */
function esLineaValida(l: unknown): boolean {
  if (typeof l !== 'object' || l === null) return false;
  const lin = l as Record<string, unknown>;
  if (typeof lin.texto !== 'string' || lin.texto.length > 4000) return false;
  if (!esBbox(lin.bbox)) return false;
  if (!Array.isArray(lin.palabras) || lin.palabras.length > 200) return false;
  return lin.palabras.every((p) => {
    if (typeof p !== 'object' || p === null) return false;
    const w = p as Record<string, unknown>;
    return typeof w.texto === 'string' && w.texto.length <= 200 && esNumero(w.conf) && esBbox(w.bbox);
  });
}

/** Palabra señalada: id `línea:palabra` + texto de control (detecta re-OCR). */
function esSeñaladaValida(s: unknown): boolean {
  if (typeof s !== 'object' || s === null) return false;
  const x = s as Record<string, unknown>;
  return typeof x.id === 'string' && /^[a-zA-Z0-9:_.-]{1,64}$/.test(x.id) && typeof x.texto === 'string' && x.texto.length <= 200;
}

function normalizaSeñaladas(v: unknown): { id: string; texto: string }[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 5000 || !v.every(esSeñaladaValida)) {
    throw new Error('señaladas debe ser un array (≤5000) de {id, texto}');
  }
  return v.map((s) => ({ id: (s as { id: string }).id, texto: (s as { texto: string }).texto }));
}

function normalizaExcluidas(v: unknown): number[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 5000 || !v.every(esNumero)) {
    throw new Error('excluidas debe ser un array (≤5000) de índices numéricos');
  }
  return v as number[];
}

async function leerSidecar(uuid: string, slug: string | null): Promise<Record<string, unknown> | null> {
  try {
    return JSON.parse(await readFile(rutaSidecar(uuid, slug), 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ file?: string[] }> }) {
  const segmentos = (await params).file;
  const uuid = segmentos?.length === 1 && UUID.test(segmentos[0]) ? segmentos[0] : '';
  if (!uuid) {
    return NextResponse.json({ error: 'OCR no encontrado' }, { status: 404 });
  }
  // `?motor=` pide la capa de otro motor. Un slug inválido NO degrada al
  // histórico: sería una capa de otro motor servida como si fuera esta.
  const q = req.nextUrl.searchParams.get('motor');
  if (q !== null && q !== '' && !slugDeQuery(q)) {
    return NextResponse.json({ error: 'OCR no encontrado' }, { status: 404 });
  }
  const slug = slugDeQuery(q);
  try {
    const raw = await readFile(rutaSidecar(uuid, slug), 'utf8');
    return NextResponse.json(JSON.parse(raw), {
      status: 200,
      // Texto de un documento: no debe quedar en cachés compartidas.
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'OCR no encontrado' }, { status: 404 });
  }
}

export async function PUT(req: NextRequest) {
  // Mismo régimen que el resto de escrituras (token opcional + rate-limit IP).
  const denegado = protegerEscritura(req);
  if (denegado) return denegado;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'El body debe ser JSON' }, { status: 400 });
  }

  const imagen = typeof body.imagen === 'string' ? body.imagen : '';
  const m = IMAGEN_UPLOAD.exec(imagen);
  if (!m) {
    return NextResponse.json(
      { error: 'imagen debe ser una URL /api/upload/<uuid>.<ext> de esta API' },
      { status: 400 },
    );
  }
  const uuid = m[1];
  const nombreImagen = imagen.slice('/api/upload/'.length);

  let señaladas: { id: string; texto: string }[] | undefined;
  let excluidas: number[] | undefined;
  try {
    señaladas = normalizaSeñaladas(body.señaladas);
    excluidas = normalizaExcluidas(body.excluidas);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  // DOS formas de PUT: OCR completo (llegan `lineas`) o SOLO anotaciones (se
  // fusionan sobre el sidecar previo — marcar palabras no reenvía el OCR).
  const hayLineas = body.lineas !== undefined;
  if (hayLineas) {
    const l = body.lineas;
    if (!Array.isArray(l) || l.length === 0 || l.length > 5000 || !l.every(esLineaValida)) {
      return NextResponse.json(
        { error: 'lineas debe ser un array no vacío (≤5000) de {texto, bbox, palabras[]}' },
        { status: 400 },
      );
    }
  }

  const dir = dirUploads();
  const rutaImagen = path.join(dir, nombreImagen);
  // Defensa en profundidad: el nombre viene de un regex estricto y además la
  // ruta resuelta debe seguir DENTRO de uploads (mismo criterio que la GET).
  if (!path.resolve(rutaImagen).startsWith(path.resolve(dir) + path.sep)) {
    return NextResponse.json({ error: 'La imagen de referencia no existe' }, { status: 404 });
  }

  let bytesImagen: Buffer;
  try {
    const info = await stat(rutaImagen);
    if (!info.isFile()) throw new Error('no es un archivo');
    bytesImagen = await readFile(rutaImagen);
  } catch {
    return NextResponse.json({ error: 'La imagen de referencia no existe' }, { status: 404 });
  }

  // El sidecar se elige por motor YA antes de leer el previo: las anotaciones
  // (índices de línea/palabra) son del motor que midió esa capa.
  const motorBody = typeof body.motor === 'string' && body.motor ? body.motor.slice(0, 80) : '';
  // Un motor que no da nombre de archivo NO puede escribir: si se ignorara, un
  // `motor` hostil caería al sidecar del motor por defecto y lo sobreescribiría.
  if (motorBody && motorBody !== MOTOR_DEFAULT && !slugDeMotor(motorBody)) {
    return NextResponse.json({ error: 'El `motor` indicado no admite sidecar propio' }, { status: 400 });
  }
  const slug = slugEfectivo(motorBody || null);
  const previo = await leerSidecar(uuid, slug);
  if (!hayLineas && !previo) {
    return NextResponse.json(
      { error: 'Sin OCR guardado para este documento: `lineas` es obligatorio en el primer PUT' },
      { status: 400 },
    );
  }

  let conf: number | null;
  let dims: { w: number; h: number };
  let motor: string;
  let idioma: string;
  let lineas: unknown[];
  if (hayLineas) {
    const dimsRaw = body.dims as Record<string, unknown> | undefined;
    if (!dimsRaw || !esNumero(dimsRaw.w) || !esNumero(dimsRaw.h) || dimsRaw.w <= 0 || dimsRaw.h <= 0) {
      return NextResponse.json({ error: 'dims debe ser {w, h} con números positivos' }, { status: 400 });
    }
    const c = body.conf === null || body.conf === undefined ? null : body.conf;
    if (c !== null && (!esNumero(c) || c < 0 || c > 1)) {
      return NextResponse.json({ error: 'conf debe ser un número 0-1 o null' }, { status: 400 });
    }
    dims = { w: dimsRaw.w, h: dimsRaw.h };
    conf = c;
    motor = motorBody || MOTOR_DEFAULT;
    idioma = typeof body.idioma === 'string' && body.idioma ? body.idioma.slice(0, 20) : 'es';
    lineas = body.lineas as unknown[];
  } else {
    // OCR ya persistido: se conserva tal cual (mismas dims → mismos índices de
    // línea/palabra, que es como el editor referencja sus anotaciones).
    const p = previo as Record<string, unknown>;
    dims = p.dims as { w: number; h: number };
    conf = (p.conf as number | null) ?? null;
    motor = String(p.motor ?? MOTOR_DEFAULT);
    idioma = String(p.idioma ?? 'es');
    lineas = p.lineas as unknown[];
  }
  // Sin `señaladas`/`excluidas` en el body se conservan las del sidecar previo.
  const anotaciones = {
    señaladas: señaladas ?? (previo as Record<string, unknown> | null)?.señaladas ?? [],
    excluidas: excluidas ?? (previo as Record<string, unknown> | null)?.excluidas ?? [],
  };

  const imagenHash = createHash('sha256').update(bytesImagen).digest('hex');
  const sidecar = {
    version: 1,
    imagen,
    imagenHash,
    motor,
    idioma,
    conf,
    dims,
    lineas,
    ...anotaciones,
    creado: typeof previo?.creado === 'string' ? previo.creado : new Date().toISOString(),
    actualizado: new Date().toISOString(),
  };
  const json = JSON.stringify(sidecar);
  if (Buffer.byteLength(json) > MAX_OCR_BYTES) {
    return NextResponse.json(
      { error: `OCR demasiado grande (máximo ${MAX_OCR_BYTES} bytes)` },
      { status: 413 },
    );
  }

  const destino = rutaSidecar(uuid, slug);
  const temporal = `${destino}.${process.pid}.tmp`;
  try {
    await mkdir(dir, { recursive: true });
    // Escritura atómica: nunca queda un sidecar a medias si el proceso muere.
    await writeFile(temporal, json);
    await rename(temporal, destino);
    return NextResponse.json({ url: urlSidecar(uuid, motor), imagenHash }, { status: 200 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
