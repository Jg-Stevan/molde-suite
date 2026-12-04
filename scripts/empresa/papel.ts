// Papel sintético: una hoja impresa por cliente de `empresa.db`, rasterizada con
// Chrome headless. Sirve para medir la extracción con verdad de terreno: el papel
// se genera DESDE la base, así que se sabe qué decía cada campo sin adivinarlo.
//
//   bun scripts/empresa/papel.ts            (html + png + manifest, todo en Temp)
//   bun scripts/empresa/papel.ts --solo-html (si Chrome falla, deja inspeccionar el HTML)
//
// Regla 6 (cero memoria de documento): los RÓTULOS son leyendas de plantilla y se leen
// del molde; los VALORES salen de `campo_esperado` en tiempo de render. No hay ni un
// valor escrito en este archivo. V6: ningún raster (html, png, manifiesto) entra al repo.
//
// La geometría NO se inventa: cada rótulo se coloca en el `ancla.rect` que declara el
// molde y el valor arranca en el inicio de su banda de lectura (`ancla.rect.x + zona.x`).
// Es la geometría del papel real, medida al calibrar; si el sintético sale mejor que la
// foto del dueño, la causa es el papel más limpio, no un molde mejor.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Database } from 'bun:sqlite';
import { RUTA_DB } from './base.ts';

const RAIZ = resolve(import.meta.dir, '../..');
const RUTA_MOLDE = join(RAIZ, 'packages/scanner-core/src/contract/__fixtures__/recibo_pago.molde.json');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Temp, no el repo: raster de documento (V6).
const TMP = join(process.env.TEMP ?? 'C:/Users/JG/AppData/Local/Temp', 'qoder-recibo-empresa');
const PAPEL = join(TMP, 'papel');
const PERFIL = join(TMP, 'chrome-perfil');

// Ventana = hoja A4 (760x1080 css). Con escala 2 el PNG sale 1520x2160: el arnés
// reduce al lado mayor a 1600 y NUNCA inventa píxeles, así que hay que renderizar
// grande o la medición es basura.
const ANCHO = 760;
const ALTO = 1080;
const ESCALA = 2;
const LADO_MINIMO = 700;

const CUERPO = 15.5; // px css: con él, un rótulo de 14 caracteres ocupa ~0,14 de ancho (calibración del molde)
const CABECERA = 21; // el título declarado mide w 0,227 / h 0,014 -> ~21px sobre 760 de ancho
const AVANCE = 0.46; // ancho medio de un carácter serif, en em (solo para que la fila quepa)

const MARGEN_D = 0.93; // borde derecho de las bandas del molde

type Rect = { x: number; y: number; w: number; h: number };
type Campo = {
  id: string;
  etiqueta: string;
  tipo: string;
  ancla?: { texto: string; rect: Rect };
  ancla_respaldo?: string;
  zona: Rect;
  x_absoluto?: boolean;
};
type Molde = { campos: Campo[]; identificacion?: { anclas: { texto: string }[] } };

/**
 * Leyenda de inicio de línea para campos cuyo ancla NO es un rótulo de margen sino una
 * frase a mitad de línea. Fuente: la propia `nota` del molde («el bloque "D. …, con DNI
 * …"»). No es un valor: es plantilla.
 */
const LENDAS_LINEA: Record<string, string> = { datos_emisor: 'D.' };

/** plegado del motor (normTxt simplificado): solo para comparar rótulos declarados. */
const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Rótulo impreso de un campo, LEÍDO del molde (no inventado). Si `identificacion`
 * declara una ancla con el mismo texto normalizado que la del campo, esa es la forma
 * tipográfica buena del rótulo («N.º Recibo:» y no la lectura de OCR «N.9 Recibo» que
 * vive en `campo.ancla`). Si no, se imprime el respaldo o el texto del ancla con dos
 * puntos, que es como el papel real escribe sus leyendas.
 */
function rotuloDe(campo: Campo, molde: Molde): string {
  const suyo = [campo.ancla_respaldo, campo.ancla?.texto].filter((t): t is string => !!t);
  const gemela = (molde.identificacion?.anclas ?? []).find((a) => suyo.some((t) => norm(t) === norm(a.texto)));
  const base = LENDAS_LINEA[campo.id] ?? gemela?.texto ?? suyo[0] ?? campo.etiqueta;
  // «D.» ya trae su punto de abreviatura: añadir dos puntos lo duplicaría en el papel.
  return /[:.]$/.test(base) ? base : `${base}:`;
}

interface Fila {
  campos: Campo[];
  ancla: Rect;
  rotulo: string;
  valor: string;
  /** El rótulo ES el valor: el título del papel es la identidad del documento. */
  esTitulo: boolean;
  esFirma: boolean;
  xRotulo: number;
  xValor: number;
  top: number;
}

function htmlEscapa(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Fecha ISO -> escritura del papel (dd/mm/aaaa). Cambia la forma, no el dato. */
function fechaDePapel(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

const anchoRotuloPx = (s: string, px: number): number => s.length * AVANCE * px;

/**
 * Una fila por ANCLA declarada: los campos que cuelgan del mismo rótulo y la misma
 * posición (`importe` + `importe_texto` comparten «La suma de») se imprimen en la MISMA
 * línea del papel, cifra y letras entre paréntesis, como en la hoja real.
 */
function construirFilas(molde: Molde, valores: Map<string, string | null>, avisos: string[]): Fila[] {
  const porAncla = new Map<string, Campo[]>();
  for (const c of molde.campos) {
    const r = c.ancla?.rect;
    if (!r) continue;
    const clave = `${norm(c.ancla?.texto ?? '')}@${r.x.toFixed(3)},${r.y.toFixed(3)}`;
    porAncla.set(clave, [...(porAncla.get(clave) ?? []), c]);
  }
  const filas: Fila[] = [];
  for (const grupo of porAncla.values()) {
    const cabecera = grupo[0];
    const ancla = cabecera.ancla!.rect;
    // El `zona.y` del molde es un desplazamiento de la BANDA, no del texto: rótulo y
    // valor comparten la línea del papel (misma `top`) para que el centro de las
    // palabras del valor caiga dentro de esa banda.
    const top = ancla.y;
    if (cabecera.tipo === 'firma') {
      // `firma_emisor`/`firma_pagador` traen valor NULL: solo la leyenda. La firma
      // ausente tiene que seguir siendo verdad en el papel (hoja incompleta).
      filas.push({
        campos: grupo, ancla, rotulo: rotuloDe(cabecera, molde), valor: '',
        esTitulo: false, esFirma: true, xRotulo: ancla.x, xValor: ancla.x, top,
      });
      continue;
    }
    const piezas: string[] = [];
    for (const c of grupo) {
      const crudo = valores.get(c.id);
      // `null` es un campo declarado a propósito sin valor (el papel debe salir en
      // blanco ahí para poder medir el `vacio`); `undefined` es que la base no lo lista.
      if (crudo == null) {
        avisos.push(`${c.id}: la base no declara valor, la fila no se imprime`);
        continue;
      }
      piezas.push(c.id === 'fecha_pago' ? fechaDePapel(crudo) : crudo);
    }
    if (!piezas.length) continue;
    // El papel real escribe la cifra y luego las letras ENTRE PARÉNTESIS (nota del campo
    // `importe_texto`): es puntuación de plantilla, el valor sigue viniendo de la base.
    const valor = piezas.length > 1 ? `${piezas[0]} (${piezas.slice(1).join(' ')})` : piezas[0];
    // `x_absoluto`: la banda es la línea completa del papel y el ancla es una frase a
    // mitad de línea, así que la leyenda va al margen izquierdo de la banda.
    const xRotulo = cabecera.x_absoluto ? cabecera.zona.x : ancla.x;
    const bandaX = cabecera.x_absoluto ? cabecera.zona.x : ancla.x + cabecera.zona.x;
    const rotulo = rotuloDe(cabecera, molde);
    if (cabecera.id === 'titulo' && norm(valor) === norm(cabecera.ancla?.texto ?? '')) {
      filas.push({ campos: grupo, ancla, rotulo: valor, valor, esTitulo: true, esFirma: false, xRotulo: ancla.x, xValor: bandaX, top });
      continue;
    }
    // El valor no puede caer ENCIMA del rótulo: si la banda empieza antes de que la
    // leyenda termine, el valor se corre a la derecha (sigue dentro de la banda, que
    // es ancha; lo que corta es la x de arranque, no el hueco).
    const despuesRotulo = xRotulo + anchoRotuloPx(rotulo, CUERPO) / ANCHO + 0.008;
    filas.push({ campos: grupo, ancla, rotulo, valor, esTitulo: false, esFirma: false, xRotulo, xValor: Math.max(bandaX, despuesRotulo), top });
    if (LENDAS_LINEA[cabecera.id]) {
      avisos.push(`${cabecera.id}: el molde ancla en «${cabecera.ancla?.texto}» (frase a mitad de línea del papel real); la fila se imprime con la leyenda «${LENDAS_LINEA[cabecera.id]}»`);
    }
  }
  return filas;
}

function htmlHoja(nombre: string, filas: Fila[]): string {
  const partes: string[] = [];
  for (const f of filas) {
    const top = (f.top * ALTO).toFixed(1);
    if (f.esFirma || f.esTitulo) {
      const px = f.esTitulo ? CABECERA : CUERPO;
      // Las dos firmas comparten texto de ancla y se distinguen SOLO por su rect
      // declarado (x 0,268 y 0,689): cada leyenda va a su x, no centrada.
      const left = (f.xRotulo * ANCHO).toFixed(1);
      const regla = f.esFirma
        ? `<div class="regla" style="left:${left}px;top:${(f.top * ALTO - 9).toFixed(1)}px;width:${(0.19 * ANCHO).toFixed(0)}px"></div>`
        : '';
      partes.push(`${regla}<div class="fila${f.esTitulo ? ' titulo' : ''}" style="left:${left}px;top:${top}px;font-size:${px}px">${htmlEscapa(f.rotulo)}</div>`);
      continue;
    }
    // Cuerpo reducido solo si el valor no cabe entre su x y el margen derecho: así las
    // líneas largas (nombre + documento + cargo + empresa + CIF) no se salen de la hoja.
    const disponible = (MARGEN_D - f.xValor) * ANCHO;
    const px = Math.max(11, Math.min(CUERPO, disponible / (f.valor.length * AVANCE)));
    partes.push(
      `<div class="fila" style="left:${(f.xRotulo * ANCHO).toFixed(1)}px;top:${(f.ancla.y * ALTO).toFixed(1)}px;font-size:${CUERPO}px">${htmlEscapa(f.rotulo)}</div>`,
      `<div class="fila" style="left:${(f.xValor * ANCHO).toFixed(1)}px;top:${top}px;font-size:${px.toFixed(1)}px">${htmlEscapa(f.valor)}</div>`,
    );
  }
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>${htmlEscapa(nombre)}</title>
<style>
  /* Serif de cuerpo y márgenes amplios: el molde se calibró sobre papel impreso así. */
  html,body{margin:0;padding:0;background:#fff}
  .hoja{position:relative;width:${ANCHO}px;height:${ALTO}px;background:#fff;overflow:hidden;
        font-family:"Times New Roman",Georgia,serif;color:#111}
  .fila{position:absolute;line-height:1;white-space:nowrap}
  .titulo{font-weight:700;text-transform:uppercase;letter-spacing:0.5px}
  /* La regla de firma cae ENTRE la banda de tinta (ancla.y-0,074 .. -0,014) y la leyenda:
     si invadiera la banda inflaría el ratio y fabricaría un «firmado» que no existe. */
  .regla{position:absolute;height:2px;background:#111}
  .pie{position:absolute;left:0;right:0;text-align:center;font-size:11px;color:#777}
</style></head>
<body><div class="hoja">
${partes.join('\n')}
<div class="pie" style="top:${(0.78 * ALTO).toFixed(0)}px">Documento de muestra — empresa simulada, datos ficticios</div>
</div></body></html>
`;
}

/** Dimensiones del PNG leídas del IHDR (sin librería nueva). */
function pxPng(ruta: string): { w: number; h: number } | null {
  const b = readFileSync(ruta);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function rasterizar(html: string, png: string): { ok: boolean; salida: string } {
  // Una hoja cada vez y el proceso sale solo al capturar: nada de dejar Chrome colgado.
  // `--user-data-dir` aparte para no pisar el perfil del dueño (con Chrome abierto,
  // compartir perfil cuelga el modo headless).
  const r = spawnSync(
    CHROME,
    [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--no-crash-upload',
      `--user-data-dir=${PERFIL}`,
      `--force-device-scale-factor=${ESCALA}`, `--window-size=${ANCHO},${ALTO}`,
      '--virtual-time-budget=1500',
      `--screenshot=${png}`, `file:///${html.replace(/\\/g, '/')}`,
    ],
    { encoding: 'utf8', timeout: 90_000 },
  );
  const texto = [r.status === null ? 'sin codigo de salida' : `exit ${r.status}`, r.stdout, r.stderr, r.error?.message].filter(Boolean).join('\n');
  return { ok: r.status === 0 && existsSync(png), salida: texto.trim() };
}

function principal(soloHtml: boolean): void {
  if (!existsSync(RUTA_DB)) throw new Error(`falta la base: ${RUTA_DB} (corre \`bun scripts/empresa/base.ts --crear\`)`);
  if (!existsSync(RUTA_MOLDE)) throw new Error(`falta el molde: ${RUTA_MOLDE}`);
  const molde = JSON.parse(readFileSync(RUTA_MOLDE, 'utf8')) as Molde;
  mkdirSync(PAPEL, { recursive: true });
  if (!soloHtml) mkdirSync(PERFIL, { recursive: true });

  const db = new Database(RUTA_DB, { readonly: true });
  const docs = db
    .query("SELECT d.id, d.archivo, c.nombre FROM documento d JOIN cliente c ON c.id = d.cliente_id WHERE d.id LIKE 'DEMO-%' ORDER BY d.id")
    .all() as { id: string; archivo: string; nombre: string }[];
  if (docs.length === 0) throw new Error('la base no tiene documentos DEMO-*');
  const prep = db.prepare('SELECT campo_id, valor FROM campo_esperado WHERE documento_id = ?');

  const avisos: string[] = [];
  const manifiesto: { documento_id: string; png: string; html: string; px: string; bytes: number | null }[] = [];
  for (const d of docs) {
    const valores = new Map<string, string | null>();
    for (const f of prep.all(d.id) as { campo_id: string; valor: string | null }[]) valores.set(f.campo_id, f.valor);
    const filas = construirFilas(molde, valores, avisos);
    const sinFirma = filas.filter((f) => f.esFirma).flatMap((f) => f.campos.map((c) => c.id));
    const base = d.archivo.replace(/\.png$/i, '');
    const rutaHtml = join(PAPEL, `${base}.html`);
    const rutaPng = join(PAPEL, `${base}.png`);
    // Idempotente: el nombre sale del `documento.archivo` de la base, así que regenerar
    // sobreescribe la misma hoja en vez de acumular versiones.
    writeFileSync(rutaHtml, htmlHoja(`${d.id} · ${d.nombre}`, filas), 'utf8');
    let px = '—';
    let bytes: number | null = null;
    if (!soloHtml) {
      if (existsSync(rutaPng)) rmSync(rutaPng);
      const r = rasterizar(rutaHtml, rutaPng);
      if (!r.ok) {
        console.error(`Chrome NO produjo ${rutaPng}\n${r.salida || '(sin salida)'}`);
        throw new Error('rasterizacion fallida (se reporta la salida literal de Chrome)');
      }
      const dims = pxPng(rutaPng);
      if (!dims) throw new Error(`${rutaPng} no es un PNG legible`);
      const mayor = Math.max(dims.w, dims.h);
      if (mayor < LADO_MINIMO) throw new Error(`${rutaPng}: lado mayor ${mayor}px < ${LADO_MINIMO}px — el arnes no inventa pixeles`);
      px = `${dims.w}x${dims.h}`;
      bytes = statSync(rutaPng).size;
    }
    manifiesto.push({ documento_id: d.id, png: rutaPng, html: rutaHtml, px, bytes });
    console.log(`${d.id}: ${filas.length} filas (${filas.filter((f) => !f.esFirma).length} con valor, ${sinFirma.length} firmas en blanco) · ${px}${bytes ? ` · ${(bytes / 1024).toFixed(0)} KB` : ''}`);
  }
  writeFileSync(join(PAPEL, 'manifest.json'), `${JSON.stringify(manifiesto, null, 2)}\n`, 'utf8');

  // Barrido de restos: si la base cambia de tamaño no quedan hojas huérfanas en Temp.
  const vigentes = new Set(manifiesto.flatMap((m) => [m.png, m.html]));
  for (const f of readdirSync(PAPEL)) {
    const abs = join(PAPEL, f);
    if (/\.(png|html)$/.test(f) && !vigentes.has(abs)) rmSync(abs);
  }
  for (const a of [...new Set(avisos)]) console.log(`aviso: ${a}`);
  console.log(`\n${manifiesto.length} hojas en ${PAPEL}`);
  console.log(`manifiesto: ${join(PAPEL, 'manifest.json')}`);
  if (!soloHtml) {
    try { rmSync(PERFIL, { recursive: true, force: true }); } catch { /* Chrome aún lo tiene: no es un fallo del papel */ }
  }
}

principal(process.argv.includes('--solo-html'));
