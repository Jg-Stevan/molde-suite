/**
 * Tests por mutación del auditor de recetas (`scripts/validar-molde.ts --trampas`).
 * ============================================================================
 * No miden precisión: eso lo hacen las fotos reales (V1-V4). Miden la GUARDA: para
 * cada trampa T1-T8 hay un molde alterado que debe dar FALLO. Si algún test pasa con
 * su guarda desactivada, el test no prueba nada (fue el hallazgo de la auditoría
 * anterior, y es lo que este archivo impide repetir).
 *
 * El sidecar es SINTÉTICO y se DERIVA del propio molde: cada rótulo declarado queda
 * impreso donde el molde dice. Así el test depende del molde, no de un papel: los
 * valores de documento nunca entran (regla 6 y V6).
 *
 * CONSCIENCIA DEL LÍMITE (refutación 6 de la auditoría externa): con esa hoja derivada,
 * el PASS «base» de T2/T8 es AUTO-CONSISTENCIA — no prueba que la geometría sea la del
 * papel, prueba que el auditor no se contradice. Lo que tiene peso aquí es el FALLO del
 * mutante (la guarda se activa sola) y, para el mundo real, `--ref` con el sidecar MEDIDO
 * más `--lote` de las 10 fotos (`docs/RECETA-MOLDE.md` §5). Ningún test de este archivo
 * debe citarse como evidencia de precisión.
 */
import { test, expect, describe } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { trampas, type Sidecar } from './validar-molde';
import { bandaDeLectura, cotarColumna } from './recetas/medir-anclas';
import { detectarTrampas, rotulosDeclarados } from './recetas/puntaje-fotos';
import { esFragmentoDeRotulo } from '../packages/scanner-core/molde/valor-relacional';
import { tokensRepetidos, votosAnclasRef } from '../packages/scanner-core/molde/universal-engine';
import type { MoldeUniversal, RectNorm } from '../packages/scanner-core/molde/universal-types';

const r5 = (n: number): number => Number(n.toFixed(5));

const DIMS = { w: 1236, h: 1600 };
const HASH = 'a'.repeat(64);
const clonar = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

const rutaFixture = (n: string): string =>
  fileURLToPath(new URL(`../packages/scanner-core/src/contract/__fixtures__/${n}`, import.meta.url));

const comprobante = JSON.parse(readFileSync(rutaFixture('comprobante_entrega_v2.molde.json'), 'utf8')) as MoldeUniversal;
const recibo = JSON.parse(readFileSync(rutaFixture('recibo_pago.molde.json'), 'utf8')) as MoldeUniversal;

interface Linea {
  texto: string;
  bbox: [number, number, number, number];
  conf: number;
  palabras: { texto: string; bbox: [number, number, number, number]; conf: number }[];
}

/** Línea OCR sintética centrada en (cx,cy) con el texto dado. */
function lineaEn(texto: string, cx: number, cy: number, anchoAprox?: number): Linea {
  const w = anchoAprox ?? Math.min(0.9, Math.max(0.04, texto.length * 0.0055));
  const h = 0.014;
  const x0 = Math.max(0, cx - w / 2);
  const x1 = Math.min(1, cx + w / 2);
  const pals = texto.split(/\s+/).filter(Boolean);
  const paso = (x1 - x0) / Math.max(1, pals.length);
  return {
    texto,
    bbox: [x0 * DIMS.w, (cy - h / 2) * DIMS.h, x1 * DIMS.w, (cy + h / 2) * DIMS.h],
    conf: 1,
    palabras: pals.map((p, i) => ({
      texto: p,
      conf: 1,
      bbox: [(x0 + i * paso) * DIMS.w, (cy - h / 2) * DIMS.h, (x0 + (i + 1) * paso) * DIMS.w, (cy + h / 2) * DIMS.h],
    })),
  };
}

/** Sidecar de la hoja de referencia: los anclas de campo en su rect + lo que vota el arnés. */
function sidecarDe(molde: MoldeUniversal, extra: Linea[] = [], hash = HASH): Sidecar {
  const líneas: Linea[] = [];
  const vistos = new Set<string>();
  for (const c of molde.campos ?? []) {
    const a = (c as { ancla?: { texto?: string; rect?: { x: number; y: number; w: number; h: number } } }).ancla;
    if (!a?.texto || !a.rect) continue;
    const key = a.texto.toLowerCase();
    if (vistos.has(key)) continue;
    vistos.add(key);
    líneas.push(lineaEn(a.texto, a.rect.x + a.rect.w / 2, a.rect.y + a.rect.h / 2, a.rect.w));
  }
  const ref = (molde.paginasRef as { pagina: number; votosRef?: { texto: string; x: number; y: number }[] }[] | undefined)?.find(
    (p) => p.pagina === 1,
  );
  for (const v of ref?.votosRef ?? []) {
    if (vistos.has(v.texto.toLowerCase())) continue;
    vistos.add(v.texto.toLowerCase());
    líneas.push(lineaEn(v.texto, v.x, v.y));
  }
  return {
    imagen: '/api/upload/00000000-0000-4000-8000-000000000000.png',
    imagenHash: hash,
    dims: DIMS,
    lineas: [...líneas, ...extra],
  } as unknown as Sidecar;
}

/** Molde con los votos que REALMENTE produce el sidecar dado (lo que hace T8 reproducible). */
function conVotos(molde: MoldeUniversal, sidecar: Sidecar): MoldeUniversal {
  const m = clonar(molde);
  const votos = votosAnclasRef(m, 1, {
    lineas: sidecar.lineas as never,
    dims: sidecar.dims,
  });
  const pag = (m.paginasRef as Record<string, unknown>[]).find((p) => p.pagina === 1);
  if (!pag) throw new Error('el fixture no declara paginasRef[1]');
  pag.votosRef = votos;
  pag.imagen = sidecar.imagen;
  pag.imagenHash = sidecar.imagenHash;
  pag.ocrRef = '/api/ocr/00000000-0000-4000-8000-000000000000';
  return m;
}

const base = conVotos(comprobante, sidecarDe(comprobante));
/** La hoja de referencia NO cambia cuando se edita la receta: todas las mutaciones se
 *  auditan contra el mismo sidecar (si se regenerara desde el molde mutado, el error
 *  se autojustificaría y la guarda quedaría ciega). */
const sidecarBase = sidecarDe(base);
type Cheque = { estado: 'PASS' | 'FALLO' | 'N/A'; detalle: string[] };
const ok = (molde: MoldeUniversal, opts: Record<string, unknown> = {}): Record<string, Cheque> => {
  const res = trampas(molde, { ref: sidecarBase, ...opts });
  return Object.fromEntries(res.map((c) => [c.id, c]));
};

describe('auditor de recetas: el molde autorado pasa las ocho trampas', () => {
  test('T1..T8 en PASS sobre la hoja derivada del propio molde', () => {
    const c = ok(base);
    for (const id of ['T1', 'T2', 'T3', 'T4', 'T5', 'T7', 'T8']) {
      expect(c, `el auditor no devolvió el chequeo ${id}`).toHaveProperty(id);
      expect(c[id]?.estado, `${id}: ${c[id]?.detalle.join(' · ')}`).toBe('PASS');
    }
  });

  test('T6 exclusividad contra el recibo del repo (solo la dirección que ese molde permite probar)', () => {
    const sidecarRecibo = sidecarDe(recibo);
    const c = ok(base, { refOtro: sidecarRecibo, contra: recibo });
    // PARCIAL, no PASS: solo se midió una de las dos direcciones que define la exclusividad.
    // Antes esta aserción pedía PASS y el auditor lo daba —la trampa #31: una guarda a medias
    // que se reportaba como entera. La vuelta se prueba en el test siguiente.
    expect(c.T6.estado, c.T6.detalle.join(' · ')).toBe('PARCIAL');
    // Asimetría MEDIDA, no olvido: `recibo_pago.molde.json` no declara `identificacion.anclas`
    // (es anterior a esa clave), así que la VUELTA —que el recibo no se identifique en ESTE
    // papel— no se puede ejecutar contra él. T6 aprueba por la dirección avanzada (el
    // comprobante NO se identifica en el papel del recibo) y lo dice en el detalle.
    expect(c.T6.detalle.join(' · ')).toContain('la vuelta NO se probó');
  });

  test('T6 sí prueba la vuelta cuando el otro molde declara anclas', () => {
    const conAnclas = clonar(recibo);
    conAnclas.identificacion = {
      ...(conAnclas.identificacion ?? {}),
      pagina: 1,
      anclas: [
        { texto: 'RECIBO DE PAGO' },
        { texto: 'Forma de pago' },
      ],
      minimo: 2,
    } as MoldeUniversal['identificacion'];
    const c = ok(base, { refOtro: sidecarDe(recibo), contra: conAnclas });
    expect(c.T6.detalle.join(' · ')).toContain('el molde contra (--contra) en ESTA referencia');
    expect(c.T6.detalle.join(' · ')).not.toContain('la vuelta NO se probó');
    expect(c.T6.estado).toBe('PASS');
  });

  test('T6 dice N/A si no se le da el otro papel (una guarda no ejecutada no aprueba)', () => {
    const c = ok(base);
    expect(c.T6.estado).toBe('N/A');
  });
});

describe('auditor de recetas: cada trampa se rompe con su mutación', () => {
  test('T1 cae si un voto no es un rótulo declarado', () => {
    const m = clonar(base);
    (m.paginasRef as { votosRef: { texto: string; x: number; y: number }[] }[])[0].votosRef.push({
      texto: 'VALOR DEL PAPEL 12345678',
      x: 0.4,
      y: 0.6,
    });
    expect(ok(m).T1.estado).toBe('FALLO');
  });

  test('T1 cae si una ancla declara un dato variable (fecha, documento, importe)', () => {
    const m = clonar(base);
    m.campos[0].etiqueta = 'Fecha 12/03/2026';
    m.campos[0].ancla = { ...m.campos[0].ancla!, texto: 'Importe 1.234,56' };
    expect(ok(m).T1.estado).toBe('FALLO');
  });

  test('T2 cae si un ancla declara el rect de otro campo', () => {
    const m = clonar(base);
    const tel = m.campos.find((c) => c.id === 'telefono')!;
    const doc = m.campos.find((c) => c.id === 'documento_comprador')!;
    tel.ancla = { ...tel.ancla!, rect: clonar(doc.ancla!.rect!) }; // «Teléfono» con la posición de «Documento»
    expect(ok(m).T2.estado).toBe('FALLO');
  });

  test('T2 cae si dos campos anclan a la MISMA etiqueta física', () => {
    const m = clonar(base);
    // Par genérico: qué mini-rótulos lee la referencia cambia con la hoja (NRO. no
    // siempre sale), y la mutación no depende de qué campo concreto se elija.
    const [donante, victim] = m.campos.filter((c) => c.ancla?.rect);
    victim.ancla = { texto: donante.ancla!.texto, rect: clonar(donante.ancla!.rect!) };
    expect(ok(m).T2.estado).toBe('FALLO');
  });

  test('T2 cae si un campo de tinta pierde el rect medido', () => {
    const m = clonar(base);
    const firma = m.campos.find((c) => c.id === 'firma_comprador')!;
    firma.ancla = { texto: firma.ancla!.texto }; // ancla_relativa sin rect: la caja no se puede proyectar
    expect(ok(m).T2.estado).toBe('FALLO');
  });

  test('T3 cae si el rótulo se imprime dos veces dentro del mismo faro', () => {
    const calle = base.campos.find((c) => c.id === 'calle')!;
    const faro = calle.zona_busqueda!;
    const duplicada = lineaEn('CALLE', faro.x + faro.w * 0.7, faro.y + faro.h * 0.5, 0.05);
    const sidecar = { ...sidecarDe(base), lineas: [...sidecarDe(base).lineas, duplicada] as never };
    const res = trampas(base, { ref: sidecar as Sidecar });
    expect(res.find((c) => c.id === 'T3')!.estado).toBe('FALLO');
  });

  test('T4 cae si el campo pierde su `finura` y el faro no deja banda debajo del rótulo', () => {
    const m = clonar(base);
    const calle = m.campos.find((c) => c.id === 'calle')!;
    // Sin altura propia la banda vuelve a ser «ancla medido → borde ABSOLUTO del faro»:
    // con la celda = rótulo, el hueco es 0 y no hay donde leer.
    calle.zona = { x: 0, y: 0, w: 0, h: 0 };
    calle.zona_busqueda = { ...calle.ancla!.rect! };
    const c = ok(m).T4;
    expect(c.estado).toBe('FALLO');
    expect(c.detalle.join(' · ')).toContain('no deja hueco');
  });

  test('T4 cae si la banda ancla-relativa se estira y se traga el rótulo de la fila de abajo', () => {
    const m = clonar(base);
    const nombre = m.campos.find((c) => c.id === 'nombre_comprador')!;
    // 0,019 es el hueco impreso hasta «Número de Documento:»; con 0,06 la banda lo cubre
    // por completo y un campo vacío leería el rótulo ajeno como si fuera el valor.
    // (0,06, no 0,05: T4 exige `dentro` de la línea ENTERA en la banda, y `lineaEn`
    // dibuja la línea sintética con alto 0,014 — con 0,05 la banda se cortaba en
    // 0,19625 y el borde inferior de la rótulo quedaba 0,00075 fuera: el test fallaba
    // por geometría del fixture, no por la guarda.)
    nombre.zona = { x: 0, y: 0, w: 0, h: 0.06 };
    const c = ok(m).T4;
    expect(c.estado).toBe('FALLO');
    expect(c.detalle.join(' · ')).toContain('se traga el rótulo');
  });

  test('T4 con --lote caza la cota que la referencia sola deja verde (R11)', () => {
    // Hallazgo del auditor externo 2026-12-03: `articulo` con h 0,03 pasaba T4 contra la
    // hoja de referencia y devolvía `"Descripción:"` en `ok` en OTRAS hojas. La cota de una
    // banda no se puede auditar con una sola hoja: el ancla se corre con el papel y la
    // etiqueta impresa de abajo se queda donde está.
    const mover = (l: Linea, dy: number): Linea => ({
      ...l,
      bbox: [l.bbox[0], l.bbox[1] + dy * DIMS.h, l.bbox[2], l.bbox[3] + dy * DIMS.h],
      palabras: l.palabras.map((p) => ({ ...p, bbox: [p.bbox[0], p.bbox[1] + dy * DIMS.h, p.bbox[2], p.bbox[3] + dy * DIMS.h] })),
    });
    const m = clonar(base);
    const art = m.campos.find((c) => c.id === 'articulo')!;
    art.zona = { x: 0, y: 0, w: 0, h: 0.03 };
    expect(ok(m).T4.estado, 'con UNA sola hoja la mutación quedó verde: no es lo que se prueba').toBe('PASS');
    // Segunda hoja: el ancla de Artículo cayó 0,018 más abajo (papel corrido), las demás
    // etiquetas siguen en su sitio → la banda alcanza la línea impresa de «Descripción:».
    const anclaArt = (sidecarBase.lineas as Linea[]).find((l) => /art[ií]culo/i.test(l.texto))!;
    const desplazada = {
      ...sidecarBase,
      lineas: (sidecarBase.lineas as Linea[]).map((l) => (l === anclaArt ? mover(l, 0.018) : l)) as never,
    };
    const c = ok(m, { lote: [desplazada] }).T4;
    expect(c.estado).toBe('FALLO');
    expect(c.detalle.join(' · ')).toContain('se traga el rótulo');
    expect(c.detalle.join(' · ')).toContain('H1=');
  });

  test('T4 cae si la banda de lectura contiene un texto que casa con su propio rótulo', () => {    const calle = base.campos.find((c) => c.id === 'calle')!;
    const faro = calle.zona_busqueda!;
    // Mini-rótulo corto: el valor escrito debajo empieza con la misma palabra («CALLE» vs
    // «Calle N…», dirección anonimizada). Se coloca DENTRO de la banda que produce `finura.h` — el hueco real de
    // lectura — para que la mutación pruebe la guarda de contenido de la banda y no la
    // bandera de desambiguación (que es lo que hacía PASSAR este test antes de T4-vecinos).
    const banda = bandaDeLectura(calle.ancla!.rect!, faro, 'abajo', calle.zona as RectNorm);
    const clon = lineaEn('CALLE', faro.x + faro.w * 0.45, banda.y + banda.h / 2, 0.05);
    const sidecar = { ...sidecarBase, lineas: [...sidecarBase.lineas, clon] as never };
    const res = Object.fromEntries(trampas(base, { ref: sidecar as Sidecar }).map((c) => [c.id, c]));
    expect(res.T4.estado, res.T4.detalle.join(' · ')).toBe('FALLO');
    expect(res.T4.detalle.join(' · ')).toContain('su propio rótulo');
  });

  test('T5 cae si el faro deja fuera el rótulo medido', () => {
    const m = clonar(base);
    const doc = m.campos.find((c) => c.id === 'documento_comprador')!;
    doc.zona_busqueda = { x: 0.09446, y: 0.3, w: 0.40554, h: 0.0372 };
    expect(ok(m).T5.estado).toBe('FALLO');
  });

  test('T5 cae si la caja de tinta de la firma se come su rótulo impreso', () => {
    const m = clonar(base);
    const firma = m.campos.find((c) => c.id === 'firma_comprador')!;
    firma.zona = { x: firma.zona.x, y: 0, w: firma.zona.w, h: 0.05 };
    expect(ok(m).T5.estado).toBe('FALLO');
  });

  test('T5 no cae por fantasmas de tinta: rúbrica y trazos sobre la caja no son rótulo impreso', () => {
    // Réplica geométrica de lo MEDIDO en el sidecar de campo (2026-12-03): la rúbrica
    // manuscrita llega fusionada con el rótulo vecino y la raya de firmar se lee como
    // trazos. Si T5 mirara solo la caja de la línea, esto sería un falso positivo.
    const firma = base.campos.find((c) => c.id === 'firma_comprador')!;
    const caja = {
      x: firma.ancla!.rect!.x + firma.zona.x,
      y: firma.ancla!.rect!.y + firma.zona.y,
      w: firma.zona.w,
      h: firma.zona.h,
    };
    const bboxCaja: [number, number, number, number] = [
      caja.x * DIMS.w,
      caja.y * DIMS.h,
      (caja.x + caja.w) * DIMS.w,
      (caja.y + caja.h) * DIMS.h,
    ];
    const cubreLaCaja = bboxCaja[2] > bboxCaja[0] && bboxCaja[3] > bboxCaja[1];
    expect(cubreLaCaja).toBe(true); // si la caja no existiera, el test no probaría nada
    const fantasmaRúbrica: Linea = {
      texto: 'AS',
      bbox: bboxCaja,
      conf: 0.82, // conf de LÍNEA alta: lo que delata la tinta es la palabra, no la línea
      palabras: [{ texto: 'AS', conf: 0.38, bbox: bboxCaja }], // 2 letras ocupando toda la caja
    };
    const fantasmaTrazos: Linea = {
      texto: '——|——',
      bbox: bboxCaja,
      conf: 0.63,
      palabras: [{ texto: '——|——', conf: 0, bbox: bboxCaja }], // raya de firmar + palo del cuadro
    };
    const sidecar = {
      ...sidecarBase,
      lineas: [...sidecarBase.lineas, fantasmaRúbrica, fantasmaTrazos] as never,
    };
    const res = Object.fromEntries(trampas(base, { ref: sidecar as Sidecar }).map((c) => [c.id, c]));
    expect(res.T5.estado, res.T5.detalle.join(' · ')).toBe('PASS');
    expect(res.T5.detalle.join(' · ')).toContain('fantasma');
  });

  test('T5 sigue cazando R2: una etiqueta impresa real sobre la caja falla aunque no sea ancla declarada', () => {
    // El lado duro del predicado: la frase legal del pie del comprobante es texto de
    // la plantilla; si la caja de tinta la pisa >50 %, el motor puede leerla como
    // «firma» y aprobar una firma vacía. Los fantasmas se filtran, ESTO no.
    const firma = base.campos.find((c) => c.id === 'firma_comprador')!;
    const caja = {
      x: firma.ancla!.rect!.x + firma.zona.x,
      y: firma.ancla!.rect!.y + firma.zona.y,
      w: firma.zona.w,
      h: firma.zona.h,
    };
    const etiqueta = lineaEn(
      'Al firmar el comprobante declaro haber recibido conforme el producto.',
      caja.x + caja.w / 2,
      caja.y + caja.h / 2,
      caja.w * 0.9,
    );
    const sidecar = { ...sidecarBase, lineas: [...sidecarBase.lineas, etiqueta] as never };
    const res = Object.fromEntries(trampas(base, { ref: sidecar as Sidecar }).map((c) => [c.id, c]));
    expect(res.T5.estado, res.T5.detalle.join(' · ')).toBe('FALLO');
    expect(res.T5.detalle.join(' · ')).toContain('texto impreso medido como firma');
  });

  test('T6 cae si el "otro papel" es en realidad el mismo papel', () => {
    const c = ok(base, { refOtro: sidecarDe(base), contra: clonar(base) });
    expect(c.T6.estado).toBe('FALLO');
  });

  test('T6 prueba la vuelta: cae solo con --contra (sin --ref-otro)', () => {
    // Aísla la dirección inversa: si el otro molde se traga esta hoja, la exclusividad
    // está rota aunque el avance (este molde sobre la hoja del otro) no se haya dado.
    const c = ok(base, { contra: clonar(base) });
    expect(c.T6.estado).toBe('FALLO');
  });

  test('T6 dice FALLO si el molde auditado no declara anclas de identificación', () => {
    const m = clonar(base);
    delete (m as { identificacion?: unknown }).identificacion;
    const c = ok(m, { refOtro: sidecarDe(recibo) });
    expect(c.T6.estado).toBe('FALLO');
  });

  test('T7 cae si la huella pierde frases o si el contrato se rompe', () => {
    const m = clonar(base);
    (m.huella as { frasesClave: string[] }).frasesClave = ['COMPROBANTE DE ENTREGA DEL PRODUCTO', 'DATOS DE LA COMPRA'];
    expect(ok(m).T7.estado).toBe('FALLO');

    const roto = clonar(base);
    (roto as { tipo?: string }).tipo = 'no_universal';
    expect(ok(roto).T7.estado).toBe('FALLO');
  });

  test('T7 cae si meta.resumen.campos menciona un campo inexistente', () => {
    const m = clonar(base);
    (m.meta as { resumen: { campos: string[] } }).resumen.campos.push('campo_fantasma');
    expect(ok(m).T7.estado).toBe('FALLO');
  });

  test('T8 cae si los votos vinieron de otra hoja (hash o contenido)', () => {
    expect(ok(base, { ref: sidecarDe(base, [], 'b'.repeat(64)) }).T8.estado).toBe('FALLO');

    const m = clonar(base);
    (m.paginasRef as { votosRef: unknown[] }[])[0].votosRef.pop();
    expect(ok(m).T8.estado).toBe('FALLO');
  });
});

describe('R11 — la cota de banda: un `ok` que es rótulo declarado jamás es lectura', () => {
  const rot = rotulosDeclarados(comprobante);
  const ok = (id: string, valor: string, propios: string[]) => ({ id, estado: 'ok', valor, propios });

  test('caza la etiqueta con minúsculas que el motor NO ve («Descripción:»)', () => {
    // La ceguera es el hallazgo del auditor 2026-12-03: esFragmentoDeRotulo exige
    // valor y línea SIN minúsculas, así que «Descripción:» pasaba como dato en `ok`.
    expect(esFragmentoDeRotulo('Descripción:', { texto: 'Descripción:', bbox: [0, 0, 0, 0], conf: 1, palabras: [] } as never)).toBe(false);
    const t = detectarTrampas(rot, [ok('articulo', 'Descripción:', ['Artículo:'])]);
    expect(t).toHaveLength(1);
    expect(t[0]).toContain('es trozo del rótulo');
  });

  test('caza la banda pasada: el valor TERMINA en el rótulo de otro campo', () => {
    // Valor deliberadamente sin relación con el papel (refutado 2026-12-03): la versión
    // anterior era un modelo comercial verosímil que quedaba a UN CARÁCTER del artículo
    // impreso en 3 de las 10 hojas del lote. Lo que prueba el test es la TERMINACIÓN en
    // rótulo vecino, no la forma del cuerpo.
    const t = detectarTrampas(rot, [ok('articulo', 'relleno-sintico-alpha bravo Descripción:', ['Artículo:'])]);
    expect(t[0]).toContain('banda pasada');
  });

  test('no caza el valor legítimo que repite SU propia palabra', () => {
    expect(detectarTrampas(rot, [ok('calle', 'Calle 12 A 34-56 34-56', ['CALLE'])])).toEqual([]);
  });

  test('la trampa HORIZONTAL se cierra con GEOMETRÍA, no cortando texto (R12)', () => {
    // V1 de Studio (2026-12-03) la mostró y el barrido headless no la veía: con píxeles la
    // LÍNEA DE RÓTULOS entra en la banda, así que `calle` devolvía «… NRO. 21-43». En el
    // sidecar de página esa etiqueta vive por encima de la ventana y, por eso
    // `detectarTrampas` (que mira texto) no la puede ver.
    //
    // Hubo un remedio por texto (`limpiar_valor` cortando en NRO./PISO/DPTO.) y se RETIRÓ
    // en la auditoría externa del mismo día: buscaba la PALABRA, y en una dirección de
    // verdad esas palabras son parte del nombre de la calle. Con la cota geométrica
    // cerrada, el barrido de las 10 hojas sale idéntico con y sin recorte.
    const calle = comprobante.campos.find((c) => c.id === 'calle')!;
    expect(calle.limpiar_valor, 'el corte por rótulo vecino ya no está: la guarda es la cota').toBeUndefined();

    // Lo que aquel recorte mataba — tres direcciones honestas que contienen esas palabras:
    const re = new RegExp(calle.patron!, 'i');
    for (const legitima of ['Calle Piso Alto 123', 'Calle Nro. 15', 'Calle El PISO 4']) {
      expect(re.test(legitima), `«${legitima}» tiene que seguir siendo valor válido`).toBe(true);
    }

    // Y la guarda que sí cierra la fuga: la banda publicada no pasa del techo de la celda
    // declarada (0,56366), que está 0,009 antes del centro del rótulo vecino (0,573).
    const banda = bandaDeLectura(calle.ancla!.rect!, calle.zona_busqueda!, 'abajo', calle.zona as RectNorm);
    expect(banda.x + banda.w).toBeLessThanOrEqual(r5(0.56366));
    expect(banda.x + banda.w).toBeLessThan(0.573);
  });

  test('solo audita lo afirmado: un valor en revisión no es trampa', () => {
    expect(detectarTrampas(rot, [{ id: 'articulo', estado: 'requiere_revision', valor: 'Descripción:', propios: ['Artículo:'] }])).toEqual([]);
  });

  test('PIN DE COTAS del fixture publicado: cada altura dentro de su meseta barrida en las 10 hojas', () => {
    const h = (id: string) => (comprobante.campos.find((c) => c.id === id) as { zona?: { h?: number } }).zona?.h ?? 0;
    // Mesetas medidas con scripts/recetas/cota-bandas.ts: calle 0,012..0,028 · articulo 0,012..0,026.
    expect(h('calle')).toBeGreaterThanOrEqual(0.012);
    expect(h('calle')).toBeLessThanOrEqual(0.028);
    expect(h('articulo')).toBeGreaterThanOrEqual(0.012);
    expect(h('articulo')).toBeLessThanOrEqual(0.026);
  });
});

describe('R12 — cota de la columna y guarda de forma (aceptada de la auditoría externa 2026-12-03)', () => {
  const celda = { x: 0.10216, y: 0.22635, w: 0.4615, h: 0.03666 } as RectNorm;
  const ANCLA_X = 0.124;

  test('un vecino NO medido no abre la columna hasta el rótulo más lejano', () => {
    // «NRO.» lo pierde el OCR de campo; lo medido es «PISO» en x 0,670. Sin cota, la
    // banda llegaba hasta ahí y se tragaba el número de la columna vecina.
    const vecinos = [{ x: 0.124, y: 0, w: 0.04, h: 0.01 }, { x: 0.67, y: 0, w: 0.04, h: 0.01 }] as RectNorm[];
    expect(cotarColumna(celda, vecinos, ANCLA_X, r5)).toBe(0.56366);
    expect(cotarColumna(celda, vecinos, ANCLA_X, r5)).toBeLessThan(0.573);
  });

  test('la cota CIERRA, no abre: un vecino medido más acá del techo sigue mandando', () => {
    expect(cotarColumna(celda, [{ x: 0.42, y: 0, w: 0.04, h: 0.01 }] as RectNorm[], ANCLA_X, r5)).toBe(0.42);
  });

  test('un rótulo a la IZQUIERDA del ancla nunca es «el siguiente»', () => {
    expect(cotarColumna(celda, [{ x: 0.02, y: 0, w: 0.04, h: 0.01 }] as RectNorm[], ANCLA_X, r5)).toBe(0.56366);
  });

  test('guarda de forma: el patrón de `calle` rechaza la línea duplicada del OCR', () => {
    const patron = (comprobante.campos.find((c) => c.id === 'calle') as { patron?: string }).patron!;
    // El motor envuelve con `^(?:…)$` y flag i salvo que ya esté anclado (`compilarPatron`,
    // privado). Aquí el patrón publicado ya viene anclado, así que se compila tal cual.
    const re = new RegExp(patron, 'i');
    expect(re.test('Calle 7 B # 21-43')).toBe(true);
    expect(re.test('Avenida El Dorado # 32-15')).toBe(true);
    expect(re.test('Calle 12 A 34-56')).toBe(true);
    // Medido en Studio con el OCR del navegador: en una hoja la línea de valor salió
    // duplicada token a token (pares de largo 7,7,2,2,1,1,5,5) y el campo cerraba `ok` con
    // la dirección escrita dos veces. La dirección de abajo es INVENTADA; lo que se copia
    // del caso real es solo la forma (un token de rótulo + uno numerado + el par hifado).
    expect(re.test('Carrera Carrera 99 99 40-51 40-51')).toBe(false);
    expect(re.test('Calle calle 7 B # 21-43')).toBe(false); // backreference con flag i
    // LIMITE MEDIDO de la guarda: es tropiezo ADYACENTE, no copia de línea entera — una
    // dirección repetida en bloques de cuatro tokens sigue siendo valor válido. No se
    // estrechó más porque «Calle Piso Alto 123» y «Calle El PISO 4» son direcciones reales.
    expect(re.test('Carrera 99 # 40-51 Carrera 99 # 40-51')).toBe(true);
    // `tokensRepetidos` es la misma idea en el barrido de durezas del motor.
    expect(tokensRepetidos('Carrera Carrera 99 99 40-51 40-51')).toBeGreaterThan(0);
    expect(tokensRepetidos('Avenida El Dorado # 32-15')).toBe(0);
  });
});
