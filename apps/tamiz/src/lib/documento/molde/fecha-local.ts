import { rutaPublica } from '../../rutas';
import { consensoFecha, type LecturaFecha } from './consenso-fecha';

async function cargar() {
  const ort = await import('onnxruntime-web/wasm');
  const ruta = (path: string) => new URL(rutaPublica('/models/htr/' + path), location.href).href;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL(rutaPublica('/vendor/onnxruntime/'), location.href).href;
  const [sesion, dic] = await Promise.all([
    ort.InferenceSession.create(ruta('614ffc2d/rec.onnx'), { executionProviders: ['wasm'] }),
    fetch(ruta('614ffc2d/dict.txt')).then(r => {
      if (!r.ok) throw Error('Diccionario HTR no disponible');
      return r.text();
    }),
  ]);
  return { ort, sesion, letras: ['', ...dic.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' '] };
}

let motor: ReturnType<typeof cargar> | undefined;

// Solo se reutiliza el modelo. Cada hipótesis sale de los píxeles de esta captura.
export async function leerFechaLocal(canvas: HTMLCanvasElement, rect: {x:number;y:number;w:number;h:number}) {
  try {
    const w = Math.round(canvas.width * rect.w);
    const h = Math.round(canvas.height * rect.h);
    const x = Math.round(canvas.width * rect.x);
    const y = Math.round(canvas.height * rect.y);
    if (h < 15 || w < h * 2 || w > h * 15 || x < 0 || y < 0 || x+w > canvas.width || y+h > canvas.height) return null;
    motor ??= cargar().catch(error => { motor = undefined; throw error; });
    const { ort, sesion, letras } = await motor;
    const zona = document.createElement('canvas');
    const ctx = zona.getContext('2d', { willReadFrequently: true })!;
    const lecturas: LecturaFecha[] = [];
    // Variar el margen superior conserva la línea base del manuscrito.
    for (const margen of [0, 0.08, -0.08, 0.16, -0.16]) {
      const dy = Math.round(margen*h);
      if (y+dy < 0) continue;
      zona.height = 48;
      zona.width = Math.round(w*48/(h-dy));
      ctx.drawImage(canvas, x, y+dy, w, h-dy, 0, 0, zona.width, 48);
      const pix = ctx.getImageData(0, 0, zona.width, 48).data;
      const n = pix.length / 4;
      const datos = new Float32Array(n*3);
      for (let i=0;i<n;i++) for (let c=0;c<3;c++) datos[c*n+i] = pix[4*i+2-c]/127.5-1;
      const entrada = new ort.Tensor('float32', datos, [1,3,48,zona.width]);
      const salida = (await sesion.run({[sesion.inputNames[0]]:entrada}))[sesion.outputNames[0]];
      const probs = salida.data;
      if (!(probs instanceof Float32Array) || salida.dims[2] !== letras.length) return null;
      let texto = '', anterior = 0, suma = 0, minimo = 1, cantidad = 0;
      for (let i=0;i<probs.length;i+=letras.length) {
        let k = 0;
        for (let j=1;j<letras.length;j++) if (probs[i+j]>probs[i+k]) k=j;
        if (k && k!==anterior) {
          texto += letras[k];
          suma += probs[i+k];
          minimo = Math.min(minimo, probs[i+k]);
          cantidad++;
        }
        anterior = k;
      }
      if (cantidad) lecturas.push({texto, conf:suma/cantidad, minimo});
    }
    return consensoFecha(lecturas);
  } catch {
    // Ausencia del modelo o de WASM: el dictamen normal de revisión sigue vigente.
    return null;
  }
}
