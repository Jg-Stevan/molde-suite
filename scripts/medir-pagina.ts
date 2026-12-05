// Medidor de geometría v2: decodifica PNG (8-bit RGB/RGBA), separa LÍNEAS
// largas (bordes/reglas) del TEXTO, y emite ambos en coordenadas normalizadas.
// Uso: bun medir-pagina.ts <img.png> [--json]
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const ruta = process.argv[2];
const asJson = process.argv.includes('--json');
const umbral = 128;
const b = readFileSync(ruta);

let o = 8, W = 0, H = 0, color = 0;
const idat: Buffer[] = [];
while (o < b.length) {
  const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8);
  if (type === 'IHDR') { W = b.readUInt32BE(o + 8); H = b.readUInt32BE(o + 12); color = b[o + 17]; }
  else if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
  o += 12 + len;
  if (type === 'IEND') break;
}
const bpp = color === 6 ? 4 : color === 2 ? 3 : 0;
if (!bpp) throw new Error('solo RGB(2)/RGBA(6) 8-bit; color=' + color);
const raw = inflateSync(Buffer.concat(idat));
const stride = W * bpp;
const px = Buffer.alloc(H * stride);
let prev = Buffer.alloc(stride);
for (let y = 0; y < H; y++) {
  const ft = raw[y * (stride + 1)];
  const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
  const cur = Buffer.alloc(stride);
  for (let i = 0; i < stride; i++) {
    const a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], ul = i >= bpp ? prev[i - bpp] : 0, x = line[i];
    let v: number;
    switch (ft) {
      case 0: v = x; break;
      case 1: v = x + a; break;
      case 2: v = x + up; break;
      case 3: v = x + ((a + up) >> 1); break;
      case 4: { const p = a + up - ul, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - ul); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : ul); break; }
      default: throw new Error('filtro ' + ft);
    }
    cur[i] = v & 255;
  }
  cur.copy(px, y * stride); prev = cur;
}
const ink = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * stride + x * bpp;
  if ((px[i] + px[i + 1] + px[i + 2]) / 3 < umbral) ink[y * W + x] = 1;
}
const filaInk = new Uint32Array(H), colInk = new Uint32Array(W);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ink[y * W + x]) { filaInk[y]++; colInk[x]++; }
const colsLinea = new Set<number>(), rowsLinea = new Set<number>();
for (let x = 0; x < W; x++) if (colInk[x] >= 0.5 * H) colsLinea.add(x);
for (let y = 0; y < H; y++) if (filaInk[y] >= 0.5 * W) rowsLinea.add(y);
// texto = tinta fuera de líneas
const filaTxt = new Uint32Array(H);
const colTxtPorFila: Uint32Array[] = [];
for (let y = 0; y < H; y++) {
  const c = new Uint32Array(W);
  if (!rowsLinea.has(y)) for (let x = 0; x < W; x++) if (ink[y * W + x] && !colsLinea.has(x)) c[x] = 1;
  colTxtPorFila.push(c);
  let s = 0; for (let x = 0; x < W; x++) s += c[x];
  filaTxt[y] = s;
}
const r = (v: number) => Math.round(v * 10000) / 10000;
const normX = (x: number) => r(x / W), normY = (y: number) => r(y / H);
// bandas de texto
const gapF = 5;
const bandas: { y0: number; y1: number }[] = [];
let ini = -1, ult = -1;
for (let y = 0; y < H; y++) {
  if (filaTxt[y] > 0) { if (ini < 0) ini = y; ult = y; }
  else if (ini >= 0 && y - ult > gapF) { bandas.push({ y0: ini, y1: ult }); ini = -1; }
}
if (ini >= 0) bandas.push({ y0: ini, y1: ult });
// segmentos por banda
const gapC = 14;
const salida: any[] = [];
for (const [k, bd] of bandas.entries()) {
  const col = new Uint32Array(W);
  for (let y = bd.y0; y <= bd.y1; y++) for (let x = 0; x < W; x++) col[x] += colTxtPorFila[y][x];
  const segs: { x0: number; x1: number }[] = [];
  let xi = -1;
  for (let x = 0; x < W; x++) {
    if (col[x] > 0) { if (xi < 0) xi = x; }
    else if (xi >= 0) {
      if (segs.length === 0 || xi - segs[segs.length - 1].x1 > gapC) segs.push({ x0: xi, x1: x - 1 });
      else segs[segs.length - 1].x1 = x - 1;
      xi = -1;
    }
  }
  if (xi >= 0) segs.push({ x0: xi, x1: W - 1 });
  salida.push({ banda: k, y0: normY(bd.y0), y1: normY(bd.y1 + 1), segs: segs.map((s) => ({ x0: normX(s.x0), x1: normX(s.x1 + 1) })) });
}
// líneas: agrupar filas/columnas consecutivas
function grupos(set: Set<number>) {
  const a = [...set].sort((p, q) => p - q); const g: { i0: number; i1: number }[] = [];
  for (const v of a) { if (g.length && v - g[g.length - 1].i1 <= 2) g[g.length - 1].i1 = v; else g.push({ i0: v, i1: v }); }
  return g;
}
const hLines = grupos(rowsLinea).map((g) => ({ y: normY((g.i0 + g.i1) / 2), grosor: g.i1 - g.i0 + 1 }));
const vLines = grupos(colsLinea).map((g) => ({ x: normX((g.i0 + g.i1) / 2), grosor: g.i1 - g.i0 + 1 }));
if (asJson) console.log(JSON.stringify({ W, H, hLines, vLines, bandas: salida }, null, 1));
else {
  console.log(`# ${W}x${H} texto=${bandas.length} bandas · ${hLines.length} líneas-h · ${vLines.length} líneas-v`);
  console.log('LINEAS-H:', hLines.map((l) => `y=${l.y}`).join(' '));
  console.log('LINEAS-V:', vLines.map((l) => `x=${l.x}`).join(' '));
  for (const s of salida) console.log(`b${s.banda} y=[${s.y0},${s.y1}] ` + s.segs.map((g: { x0: number; x1: number }) => `x=[${g.x0},${g.x1}]`).join(' '));
}
