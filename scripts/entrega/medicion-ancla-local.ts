/**
 * medicion-ancla-local.ts — ¿la raya impresa está donde el molde pone la caja?
 *
 * Corre el motor de ancla local (Fase 2 del plan `stoic-lake-swan`) sobre las
 * FOTOS REALES del banco sin navegador y sin teléfono: `@napi-rs/canvas` (Skia
 * real, ya presente en el store de bun) decodifica el JPEG y devuelve un
 * `HTMLCanvasElement` de verdad, que es lo único que piden `reglasHorizontales`
 * y `anclaLocal`. El lienzo se arma a 1600 px de ancho porque ese es el tamaño
 * que Tamiz reporta en sus corridas reales (`[molde] condición … "dims":
 * "1600x1419"`): el kernel de `reglasHorizontales` depende del ancho, así que
 * medir a otro tamaño no sería medir lo que ve el celular.
 *
 * No toca el pipeline de OCR: aquí se pregunta por GEOMETRÍA (dónde vive la
 * impresión), y eso no depende de qué se leyó.
 *
 * Uso:
 *   bun scripts/entrega/medicion-ancla-local.ts [--molde <ruta>] [--w 1600]
 *     [--dir <carpeta-de-imagenes>] [--fixtures a.jpg,b.jpg]
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anclaLocal, RECORTE_INCOHERENCIA } from '../../packages/scanner-core/molde/ancla-local';
import { reglasHorizontales } from '../../packages/scanner-core/molde/tabla-imagen';
import type { RectNorm } from '../../packages/scanner-core/molde/universal-types';

// (inventario P1: scripts/ entra al gate de typecheck) `import.meta.dirname`
// no está en los types del tsconfig de scripts/ — la ruta propia va por URL.
// Tres niveles: desde `scripts/entrega/medicion-ancla-local.ts` hay que salir de
// la app y de `scripts/` para aterrizar en la raíz del repo (el default de
// `--canvas` vive en `node_modules/.bun/` de la raíz).
const RAIZ = resolve(fileURLToPath(import.meta.url), '..', '..', '..');
const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : d;
};

const CANVAS = arg(
  'canvas',
  'node_modules/.bun/@napi-rs+canvas@1.1.1/node_modules/@napi-rs/canvas',
)!; // siempre hay default (linea de arriba)
// Import por path absoluto: el paquete vive en el store de bun y NO es
// dependencia del proyecto (ningún package.json se toca).
const { loadImage, createCanvas } = (await import(resolve(RAIZ, CANVAS))) as unknown as {
  loadImage: (src: string) => Promise<object>;
  createCanvas: (w: number, h: number) => HTMLCanvasElement;
};

const ANCHO = Number(arg('w', '1600'));
// `--dir` desde 2026-12-09: los papeles del banco viven en `public/_banco/`
// (gitignored); `dev-fixtures/` se retiró con los moldes viejos.
const DIR_FIX = arg('dir', 'apps/tamiz/public/dev-fixtures')!;
const RUTA_MOLDE = resolve(RAIZ, arg('molde', `${DIR_FIX}/Recibo_de_pago.molde.json`)!);
const FIXTURES = (
  arg('fixtures') ??
  [
    'recibo-limpia3.jpg',
    'recibo-orig3.jpg',
    'recibo-en-mesa.png',
    'imp-recibo-a-impreso-firmas-vacias-01.jpg',
    'comprobante-limpia4.jpg',
  ].join(',')
)
  .split(',')
  .filter(Boolean);

interface Campo {
  id: string;
  tipo: string;
  estrategia?: string;
  ancla?: { texto?: string; rect?: RectNorm };
  zona?: RectNorm | null;
}

const sobre = JSON.parse(readFileSync(RUTA_MOLDE, 'utf8'));
const molde = sobre.molde ?? sobre;
const tinta: Campo[] = (molde.campos as Campo[]).filter((c) => c.tipo !== 'texto' && c.zona);
console.log(
  `molde ${molde.nombre} v${molde.version} · ${molde.campos.length} campos · ${tinta.length} de tinta con zona: ` +
    (tinta.map((c) => c.id).join(', ') || 'NINGUNO'),
);

let moved = 0;
// 2026-12-09: `confirmada` no mueve nada (la raya cae donde ya estaba el canto), pero
// tampoco es un campo inerte — es el papel dando testigo. Contarla como «movido» o como
// «sin ancla» mentía en las dos direcciones.
let confirmado = 0;
let inert = 0;
for (const nombre of FIXTURES) {
  const ruta = resolve(RAIZ, DIR_FIX, nombre);
  if (!existsSync(ruta)) {
    console.log(`\n=== ${nombre}: NO EXISTE en ${DIR_FIX}`);
    continue;
  }
  let src: object;
  try {
    src = await loadImage(ruta);
  } catch (e) {
    console.log(`\n=== ${nombre}: NO DECODIFICA (${(e as Error).message})`);
    continue;
  }
  const dim = src as { width: number; height: number };
  const alto = Math.round((dim.height * ANCHO) / dim.width);
  const cv = createCanvas(ANCHO, alto);
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D & {
    drawImage: (i: object, x: number, y: number, w: number, h: number) => void;
  };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, ANCHO, alto);
  ctx.drawImage(src, 0, 0, ANCHO, alto);
  console.log(`\n=== ${nombre} · lienzo ${cv.width}x${cv.height}`);

  for (const campo of tinta) {
    // Un campo `ancla_relativa` declara la zona RELATIVA a su rótulo: lo que vive
    // en el lienzo y lo que compara `anclaLocal` es la caja absoluta (ancla + zona),
    // igual que en el motor. Sin este traslado la medición cae fuera de la hoja.
    const z0 = campo.zona as RectNorm;
    const ar = campo.estrategia === 'ancla_relativa' ? campo.ancla?.rect : undefined;
    const z: RectNorm = ar ? { x: ar.x + z0.x, y: ar.y + z0.y, w: z0.w, h: z0.h } : z0;
    const cx = z.x + z.w / 2;
    const ventana: RectNorm = {
      x: Math.max(0, z.x - 0.05),
      y: Math.max(0, z.y - 0.16),
      w: Math.min(1, z.x + z.w + 0.05) - Math.max(0, z.x - 0.05),
      h: Math.min(1, z.y + z.h + 0.16) - Math.max(0, z.y - 0.16),
    };
    const reglas = reglasHorizontales(cv, ventana)
      .filter((r) => r.x <= cx && r.x + r.w >= cx)
      .sort((a, b) => a.y - b.y);
    const modo = campo.tipo === 'firma' ? 'firma' : 'celda';
    const out = anclaLocal(cv, z, modo);
    console.log(
      `  ${campo.id} (${campo.tipo}/${modo}) zona y=${z.y.toFixed(3)}..${(z.y + z.h).toFixed(3)} · ` +
        `reglas cruzando el centro: ${reglas.length}`,
    );
    for (const r of reglas) {
      console.log(
        `      regla y=${r.y.toFixed(3)} h=${r.h.toFixed(3)} x=${r.x.toFixed(3)} w=${r.w.toFixed(3)}` +
          ` · al canto ${(r.y - (z.y + z.h)).toFixed(3)}`,
      );
    }
    if (!out) {
      inert++;
      console.log('      ancla: NINGUNA — el recorte queda como lo declaró el molde');
      continue;
    }
    if (out.confirmada) confirmado++;
    else moved++;
    console.log(
      `      ancla: ${out.senal}${out.confirmada ? ' CONFIRMA la caja declarada' : ''} · ` +
        `caja y=${out.caja.y.toFixed(3)} h=${out.caja.h.toFixed(3)} · ` +
        `delta ${out.delta.toFixed(4)} · ` +
        (out.delta > RECORTE_INCOHERENCIA
          ? 'INCOHERENTE → revisión'
          : out.confirmada
            ? 'queda la caja del molde'
            : 'mueve sin avisar'),
    );
  }
}
console.log(
  `\nTOTAL: ${moved} recortes movidos por ancla local · ${confirmado} confirmados por el papel · ` +
    `${inert} sin ancla (queda la zona declarada)`,
);
