/**
 * generar-sidecar-campo.ts — OCR DE CAMPO headless (sin navegador) → sidecar.
 * =============================================================================
 * Produce el mismo JSON que consume `puntaje-fotos.ts`:
 *   {version, imagen, motor, idioma, conf, dims:{w,h}, lineas:[{texto,conf,bbox,
 *    palabras:[{texto,conf,bbox}]}]}
 * con las cajas en PÍXELES del espacio `dims`.
 *
 * Uso:
 *   bun run scripts/recetas/generar-sidecar-campo.ts \
 *        --foto "<ruta|glob|lista>" --salida <dir-fuera-del-repo> \
 *        [--idioma spa] [--psm 3] [--giro exif|auto|0|90|180|270] [--core <dir>] [--quiet]
 *
 * Cero dependencias nuevas: reutiliza el `tesseract.js` ya declarado en
 * `apps/molde-studio` / `apps/tamiz` y el traineddata vendorizado de Studio, así que no
 * hay red (offline-first).
 *
 * NO se le pasa el `corePath` del vendor de Studio: esos archivos son el build DE
 * NAVEGADOR (`worker.min.js` vive del `Worker` del DOM) y el worker de node se cuelga al
 * cargarlos — medido: el primer intento colgó más de 2 minutos sin escribir nada. Sin
 * `corePath`, tesseract.js resuelve su node-worker y su WASM de node_modules.
 *
 * EXIF Y GIROS — MEDIDO, no supuesto (es la parte que el navegador hace solo con
 * `imageOrientation:'from-image'` y Node/Bun no):
 *   · tesseract.js v7 en node NO devuelve `data.width/height` (llegan undefined), así que
 *     el marco sale del ENCABEZADO del archivo (parseo propio de SOF/PNG) y la orientación
 *     de la etiqueta EXIF 0x0112 (el mismo parseo a mano, sin librería nueva).
 *   · Las cajas salen en el marco DECODIFICADO sin enderezar: el sidecar real de B-01 llegó
 *     1600×1200 con las líneas ALTAS Y ESTRECHAS (el texto corriendo en vertical), o sea
 *     que Tesseract endereza PARA LEER pero no remapea las cajas al marco upright. El sidecar
 *     tiene que declarar el marco upright, si no las faros del molde caen en otro lado.
 *   · Por eso `--giro auto` elige por GEOMETRÍA y no por score del OCR: girar cajas no cambia
 *     el texto. Sondear 0/90/180/270 dio las CUATRO pasadas con el MISMO score (medido: 0.877
 *     las cuatro) — cuatro OCR pagados para cero información. Gana el giro que vuelve
 *     HORIZONTALES las líneas (área de caja con w > h); como 0/180 y 90/270 comparten
 *     geometría, el desempate del eje lo dan el EXIF y, si viene, `orientation_degrees` del OSD.
 *   · `--giro exif` (default) aplica lo que declara la etiqueta. `--giro <grados>` fuerza.
 *   · Se auditán en el propio JSON `crudos` (encabezado), `exif`, `osd_grados` y
 *     `horizontalidad` antes/después, para que el marco se pueda rebatir sin volver a correr.
 *
 * CUADRO (advertencia honesta, no un bug del script): el sidecar sale en el marco de la
 * FOTO, sin quad ni deskew. El motor de campo evalúa sobre la página NORMALIZADA, así que
 * las coordenadas de un sidecar crudo no son comparables con las que declara el molde —
 * `puntaje-fotos.ts` lo comprueba y lo reporta como `anclas texto` vs `con-rect`, más el
 * desvío de marco medido. Para el marco normalizado existe `entrada-referencia.ts`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(import.meta.dir, '../..');

// ─────────────────────────── CLI ───────────────────────────

type Giro = 'auto' | 'exif' | 0 | 90 | 180 | 270;

interface Opciones {
  fotos: string[];
  salida: string;
  idioma: string;
  psm: string;
  lado: number;
  giro: Giro;
  core?: string;
  quiet: boolean;
}

function leerArgs(argv: string[]): Opciones {
  const b = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const k = argv[i].slice(2);
    if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) b.set(k, argv[++i]);
    else b.set(k, 'si');
  }
  const raw = b.get('foto') ?? b.get('fotos');
  if (!raw) throw new Error('falta --foto "<ruta|glob|lista>"');
  if (!b.get('salida')) {
    throw new Error('falta --salida <dir>: el sidecar es salida de documento, va FUERA del repo y nunca se versiona');
  }
  const globo = (p: string): string[] => {
    if (!p.includes('*')) {
      if (!existsSync(p)) throw new Error(`no existe la foto: ${p}`);
      return [resolve(p)];
    }
    const dir = resolve(p.slice(0, p.lastIndexOf('/') + 1) || '.');
    const re = new RegExp(`^${basename(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');
    return readdirSync(dir).filter((f) => re.test(f)).map((f) => join(dir, f)).sort();
  };
  const gi = String(b.get('giro') ?? 'exif').toLowerCase();
  if (!['auto', 'exif', '0', '90', '180', '270'].includes(gi)) {
    throw new Error(`--giro debe ser exif|auto|0|90|180|270 (llegó "${gi}")`);
  }
  const giro: Giro = gi === 'auto' || gi === 'exif' ? gi : (Number(gi) as 0 | 90 | 180 | 270);
  return {
    fotos: raw.split(',').flatMap(globo),
    salida: resolve(String(b.get('salida'))),
    idioma: b.get('idioma') ?? 'spa',
    psm: b.get('psm') ?? '3',
    lado: Number(b.get('lado') ?? 1600),
    giro,
    core: b.get('core'),
    quiet: b.has('quiet'),
  };
}

// ─────────────────── cabecera del archivo, sin librería ───────────────────

interface Metadato {
  w: number;
  h: number;
  /** Orientación EXIF 1..8 (0 = sin EXIF). */
  exif: number;
}

/** Tamaño CRUDO del archivo y orientación EXIF, leídos del encabezado PNG/JPEG. */
function leerMetadato(ruta: string): Metadato {
  const buf = readFileSync(ruta);
  if (buf.length > 20 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), exif: 0 };
  }
  let i = 2;
  let w = 0;
  let h = 0;
  let exif = 0;
  while (i + 4 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const m = buf[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    }
    const largo = buf.readUInt16BE(i + 2);
    if (largo < 2) break;
    // SOFn: precision (1 B) en i+4, height (2 B) en i+5, width (2 B) en i+7.
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
      h = buf.readUInt16BE(i + 5);
      w = buf.readUInt16BE(i + 7);
    } else if (m === 0xe1 && !exif) {
      exif = leerOrientacionExif(buf, i + 4, largo - 2);
    }
    i += 2 + largo;
  }
  if (!w || !h) throw new Error(`${basename(ruta)}: no se pudo leer el tamaño (formato no soportado)`);
  return { w, h, exif };
}

/** IFD0 tag 0x0112 dentro del bloque Exif, con endian según la cabecera TIFF. */
function leerOrientacionExif(buf: Buffer, desde: number, largo: number): number {
  if (largo < 14 || buf.toString('ascii', desde, desde + 4) !== 'Exif') return 0;
  const t = desde + 6;
  if (t + 8 > buf.length) return 0;
  const li = buf.toString('ascii', t, t + 2);
  const be = li === 'MM';
  if (!be && li !== 'II') return 0;
  const u16 = (p: number): number => (be ? buf.readUInt16BE(p) : buf.readUInt16LE(p));
  const u32 = (p: number): number => (be ? buf.readUInt32BE(p) : buf.readUInt32LE(p));
  if (u16(t + 2) !== 0x002a) return 0;
  const ifd = t + u32(t + 4);
  if (ifd + 2 > buf.length) return 0;
  const n = u16(ifd);
  for (let k = 0; k < n; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > buf.length) break;
    if (u16(e) === 0x0112) return u16(e + 8);
  }
  return 0;
}

/** EXIF 1..8 → grados horarios para dejar la imagen derecha. */
const GRADOS_EXIF: Record<number, number> = { 1: 0, 2: 0, 3: 180, 4: 180, 5: 90, 6: 90, 7: 270, 8: 270 };

// ─────────────────────── tesseract.js del workspace ───────────────────────

async function importarTesseract(): Promise<{
  createWorker: (lang: string, oem: number, opts: Record<string, unknown>) => Promise<any>;
}> {
  const candidatos = [
    join(RAIZ, 'apps/molde-studio/node_modules/tesseract.js/src/index.js'),
    join(RAIZ, 'apps/tamiz/node_modules/tesseract.js/src/index.js'),
    join(RAIZ, 'node_modules/tesseract.js/src/index.js'),
  ];
  const ruta = candidatos.find((c) => existsSync(c));
  if (!ruta) {
    throw new Error(`tesseract.js no esta instalado (corre \`bun install\` desde la raiz). Buscado en: ${candidatos.join(' | ')}`);
  }
  return import(pathToFileURL(ruta).href);
}

/** traineddata de Studio: sin esto el worker intentaría bajarlo de CDN. Ya no está
 *  versionado (2026-12-05): lo materializa `bun apps/molde-studio/scripts/preparar-ocr.mjs`. */
function langVendor(): string {
  const lang = join(RAIZ, 'apps/molde-studio/public/tesseract/lang-data');
  if (!existsSync(join(lang, 'spa.traineddata.gz'))) {
    throw new Error(`falta el traineddata en ${lang} — corre \`bun apps/molde-studio/scripts/preparar-ocr.mjs\` (se genera, no se versiona)`);
  }
  return lang;
}

// ───────────────────────── giro de cajas ─────────────────────────

type Caja = [number, number, number, number];

/** Mismo convenio que `rotarCanvas` del motor (universal-engine.ts:2451): el número de
 *  grados coincide con `motivo.rotaciones_probadas` que reporta el campo. */
function girarCaja(c: Caja, w: number, h: number, g: number): Caja {
  if (g === 90) return [h - c[3], c[0], h - c[1], c[2]];
  if (g === 180) return [w - c[2], h - c[3], w - c[0], h - c[1]];
  if (g === 270) return [c[1], w - c[2], c[3], w - c[0]];
  return [c[0], c[1], c[2], c[3]];
}

const dimsGiradas = (w: number, h: number, g: number): { w: number; h: number } =>
  g === 90 || g === 270 ? { w: h, h: w } : { w, h };

interface Palabra {
  texto: string;
  conf: number;
  bbox: Caja;
}
interface Linea {
  texto: string;
  conf: number;
  bbox: Caja;
  palabras: Palabra[];
}

/** Cuanto de HORIZONTAL tiene el mapa de líneas: 1 = todas las cajas son más anchas que
 *  altas (marco derecho), 0 = todas verticales (marco girado 90/270). Pesada por área para
 *  que una caja de cuatro píxeles no decida. Es el ÚNICO criterio que distingue orientación
 *  cuando lo que se gira son las CAJAS de un OCR que ya leyó la hoja: el texto no cambia. */
function horizontalidad(lineas: Linea[]): number {
  let area = 0;
  let ancha = 0;
  for (const l of lineas) {
    const w = Math.abs(l.bbox[2] - l.bbox[0]);
    const h = Math.abs(l.bbox[3] - l.bbox[1]);
    const a = Math.max(1, w * h);
    area += a;
    if (w > h) ancha += a;
  }
  return area ? Math.round((ancha / area) * 1000) / 1000 : 0;
}

function aplicarGiro(bruto: Linea[], w: number, h: number, g: number): Linea[] {
  if (g === 0) return bruto;
  return bruto.map((l) => ({
    ...l,
    bbox: girarCaja(l.bbox, w, h, g),
    palabras: l.palabras.map((p) => ({ ...p, bbox: girarCaja(p.bbox, w, h, g) })),
  }));
}

// ───────────────────────── corrida por foto ─────────────────────────

interface Bruto {
  lineas: Linea[];
  conf: number;
  osd: number | null;
}

async function ocrBruto(worker: any, foto: string): Promise<Bruto> {
  const r = await worker.recognize(foto, {}, { text: true, blocks: true });
  const lineas: Linea[] = [];
  for (const bl of r.data.blocks ?? []) {
    for (const pa of bl.paragraphs ?? []) {
      for (const li of pa.lines ?? []) {
        const texto = String(li.text ?? '').trim();
        if (!texto) continue;
        lineas.push({
          texto,
          conf: Number(((li.confidence ?? r.data.confidence ?? 0) / 100).toFixed(3)),
          // Cajas en el marco decodificado (ver cabecera del archivo).
          bbox: [li.bbox.x0, li.bbox.y0, li.bbox.x1, li.bbox.y1] as Caja,
          palabras: (li.words ?? [])
            .filter((p: any) => String(p.text ?? '').trim())
            .map((p: any) => ({
              texto: String(p.text).trim(),
              conf: Number(((p.confidence ?? 0) / 100).toFixed(3)),
              bbox: [p.bbox.x0, p.bbox.y0, p.bbox.x1, p.bbox.y1] as Caja,
            })),
        });
      }
    }
  }
  const pals = lineas.flatMap((l) => l.palabras);
  const media = pals.length ? pals.reduce((a, p) => a + p.conf, 0) / pals.length : 0;
  return {
    lineas,
    conf: Math.round(media * 100) / 100,
    osd: r.data.orientation_degrees ?? r.data.page?.orientation_degrees ?? null,
  };
}

/** Eje geométrico de un giro: 0 agrupa {0,180}, 90 agrupa {90,270}. */
const eje = (g: number): number => g % 180;

/** Decide el marco y el giro con una sola pasada de OCR. MEDIDO sobre A-01 (ver cabecera):
 *  el decode de tesseract.js YA aplica el EXIF, así que las cajas viven en el marco
 *  `crudo girado por la etiqueta` y llegan UPRIGHT de fábrica (hw = 1.00). Rotarlas además por
 *  el EXIF sería girar dos veces. Lo que sí puede faltar es que la hoja esté tumbada DE
 *  VERDAD en la foto (B-01: hw = 0.03): ahí el eje lo dice la geometría, no la etiqueta. El
 *  desempate de sentido dentro del eje (0/180 y 90/270 dan la misma geometría) lo dan el EXIF
 *  y, si viene, el OSD. `giro` se devuelve RELATIVO al marco decodificado. */
function elegirGiro(
  bruto: Bruto,
  meta: Metadato,
  op: Giro,
  decode: { w: number; h: number },
): { giro: number; porque: string; hw: number } {
  const porExif = meta.exif ? GRADOS_EXIF[meta.exif] ?? 0 : 0;
  const hw = horizontalidad(bruto.lineas);
  if (op !== 'auto') {
    return {
      giro: op === 'exif' ? 0 : (op as number),
      porque:
        op === 'exif'
          ? `decode-aplico-exif-${meta.exif}: cajas sin girar (hw ${hw})`
          : `forzado-${op} sobre el marco decodificado`,
      hw,
    };
  }
  const ejeGeometrico = hw >= 0.5 ? 0 : 90;
  const candidatos = ejeGeometrico === 0 ? [0, 180] : [90, 270];
  const osd = typeof bruto.osd === 'number' && [0, 90, 180, 270].includes(bruto.osd) ? bruto.osd : null;
  // El EXIF habla del archivo CRUDO; dentro del marco ya decodificado su eje se pierde, así
  // que sirve de desempate de SENTIDO solo cuando la geometría ya eligió el eje.
  const sentido = candidatos.find((g) => g === osd) ?? candidatos[0];
  return {
    giro: sentido,
    porque: `geometria hw=${hw} → eje ${ejeGeometrico}° (marco decodificado ${decode.w}x${decode.h}${
      porExif ? `, exif ${meta.exif}` : ''
    }) · sentido por ${sentido === osd ? `osd-${osd}` : `asume ${candidatos[0]}`}`,
    hw,
  };
}

/** La unión de las cajas debe caber en el marco declarado; si no cabe, el marco está mal y el
 *  sidecar es veneno para el motor. Se audita en el propio JSON en vez de confiar. */
function union(lineas: Linea[]): { w: number; h: number } {
  let w = 0;
  let h = 0;
  for (const l of lineas) {
    for (const c of [l.bbox, ...l.palabras.map((p) => p.bbox)]) {
      w = Math.max(w, Math.round(c[2]));
      h = Math.max(h, Math.round(c[3]));
    }
  }
  return { w, h };
}

async function main(): Promise<void> {
  const op = leerArgs(process.argv.slice(2));
  mkdirSync(op.salida, { recursive: true });
  const { createWorker } = await importarTesseract();
  const lang = langVendor();
  if (!op.quiet) {
    console.log(
      `tesseract.js del workspace · lang ${rel(lang)} · giro ${op.giro} · psm ${op.psm} · idioma ${op.idioma} · fotos ${op.fotos.length}`,
    );
  }
  const worker = await createWorker(op.idioma, 1, {
    ...(op.core ? { corePath: op.core } : {}),
    langPath: lang,
    gzip: true,
    cachePath: join(op.salida, '.tess-cache'),
    cacheMethod: 'read-write',
    logger: () => {},
  });
  await worker.setParameters({ tessedit_pageseg_mode: op.psm, preserve_interword_spaces: '1' });

  const filas: string[] = [];
  for (const foto of op.fotos) {
    const meta = leerMetadato(foto);
    const bruto = await ocrBruto(worker, foto);
    // Marco en el que el decode entregó las cajas: crudo girado por el EXIF (medido, ver
    // cabecera). `--giro` se aplica DESPUÉS, relativo a este marco.
    const decode = dimsGiradas(meta.w, meta.h, meta.exif ? GRADOS_EXIF[meta.exif] ?? 0 : 0);
    const { giro, porque, hw } = elegirGiro(bruto, meta, op.giro, decode);
    const lineas = aplicarGiro(bruto.lineas, decode.w, decode.h, giro);
    const dims = dimsGiradas(decode.w, decode.h, giro);
    const un = union(lineas);
    if (un.w > dims.w + 2 || un.h > dims.h + 2) {
      throw new Error(`${basename(foto)}: las cajas (${un.w}x${un.h}) no caben en el marco ${dims.w}x${dims.h} — el modelo del decode está mal para esta foto`);
    }
    const nombre = basename(foto).replace(/\.[a-z0-9]+$/i, '');
    const destino = join(op.salida, `${nombre}.sidecar.json`);
    writeFileSync(
      destino,
      `${JSON.stringify(
        {
          version: 1,
          imagen: basename(foto),
          motor: `tesseract-4.0.0-lstm-psm${op.psm}-${op.idioma}@${op.lado}`,
          idioma: op.idioma,
          conf: bruto.conf,
          dims,
          origen_dims:
            'cabecera + EXIF (tesseract.js v7 en node no reporta data.width/height; medido que el decode ya aplico la etiqueta 0x0112)',
          cuadro: 'marco de la foto (sin quad ni deskew): NO es el marco normalizado del motor de campo',
          orientacion: porque,
          giro_aplicado: giro,
          exif: meta.exif,
          crudos: { w: meta.w, h: meta.h },
          decode,
          union_cajas: un,
          osd_grados: bruto.osd,
          horizontalidad: { decodificado: hw, upright: horizontalidad(lineas) },
          lineas,
        },
        null,
        1,
      )}\n`,
      'utf8',
    );
    if (!op.quiet) console.log(`  ${basename(foto)}: ${porque}`);
    filas.push(
      [
        basename(foto).slice(0, 43).padEnd(44),
        `${giro}°`.padEnd(6),
        String(meta.exif || '-').padEnd(6),
        `${meta.w}x${meta.h}`.padEnd(12),
        `${dims.w}x${dims.h}`.padEnd(12),
        `${un.w}x${un.h}`.padEnd(11),
        `${hw.toFixed(2)}→${horizontalidad(lineas).toFixed(2)}`.padEnd(12),
        String(lineas.length).padStart(4),
        ` ${bruto.conf.toFixed(2)}`,
      ].join(''),
    );
  }
  await worker.terminate();

  console.log('');
  console.log(
    `${'foto'.padEnd(44)}${'giro'.padEnd(6)}${'exif'.padEnd(6)}${'cabecera'.padEnd(12)}${'sidecar'.padEnd(12)}${'union cajas'.padEnd(11)}${'hw dec→up'.padEnd(12)} line conf`,
  );
  console.log(filas.join('\n'));
  console.log(`\nsalidas en ${op.salida}`);
}

function rel(p: string): string {
  return p.startsWith(RAIZ) ? `.${p.slice(RAIZ.length).replace(/\\/g, '/')}` : p;
}

await main();
