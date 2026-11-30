// TEMPORAL-DEV-CONVERSION — visor de diagnóstico de la conversión datalab-convert.
//
// Qué es: UI TEMPORAL de desarrollador. Convierte el documento en curso con el
// MISMO puente que cerró el Benchmark OCR V3 (`convertirActaAChandra`) y arma un
// documento HTML autocontenido que el botón de la píldora abre en una pestaña
// nueva — resumen «lo importante» (fecha, receptor, DNI y firmas como imagen),
// imagen capturada con cajas por palabra seleccionables (texto, confianza y
// bbox del OCR), HTML renderizado, y .md / .json / html-fuente en texto plano
// abajo. NO descarga nada (por eso `BotonExportarConversion` se retiró).
//
// Dos restricciones duras que explican cada decisión de abajo:
//
//  · CSP heredado. `public/_headers` fija `default-src 'self'; style-src 'self'
//    'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'` y el blob
//    hereda el CSP del documento creador en Chromium. En `next start`/dev NO hay
//    CSP, así que romper esto solo se vería en el deploy: por eso el documento
//    tiene CERO recursos externos, CERO <script> y todo el CSS inline. Requisito
//    permanente del builder: jamás emitir una URL ajena.
//  · El OCR re-corrre al convertir (~1-3 s/página, ver chandra-bridge.ts:24-26)
//    y abrir una pestaña de fondo STRANGULA la CPU en Android (medido
//    2026-11-26 en scripts/entrega/a56-comun.mjs:133-137). Por eso este módulo
//    prepara la URL y NO abre la ventana: `abrirUrlVisor` se llama después del
//    await, con la app al frente.

import { escapar } from "@molde-suite/scanner-core/conversion";
import type { Acta } from "@molde-suite/scanner-core/dominio/types";
import type { DocumentoEnCurso } from "@/lib/documento/store/tipos";
import {
  convertirActaAChandra,
  type CampoResumenVisor,
  type ResultadoConversionChandra,
} from "./chandra-bridge";

export const TITULO_VISOR = "Conversión datalab (Chandra) · vista dev";

const CODIFICADOR = new TextEncoder();

/** KB legibles para el banner y los <summary> (bytes UTF-8 reales). */
function kb(texto: string): string {
  return `${(CODIFICADOR.encode(texto).length / 1024).toFixed(1)} KB`;
}

/**
 * Páginas a convertir: el documento en curso (1..N) o la foto del acta.
 * Regla intacta del bloque retirado — SOLO `fotoProcesada`, sin fallback a
 * `fotoOriginal` (mezclar ese cambio aquí ensuciaría la regresión visual).
 */
export function fotosAConvertir(
  acta: Acta | null,
  enCurso: DocumentoEnCurso | null,
): string[] {
  if (enCurso && enCurso.paginas.length > 0) {
    return enCurso.paginas
      .map((p) => p.fotoProcesada)
      .filter((f): f is string => Boolean(f));
  }
  return acta?.fotoProcesada ? [acta.fotoProcesada] : [];
}

export interface MetaVisorConversion {
  actaId: string;
  estado: string;
  score: number;
  /** Páginas que declara el molde (`documentoEnCurso.esperadas`), si aplica. */
  esperadas: number | null;
  /** false → el puente cayó a la vía M2-estructural (solo bandas de OCR). */
  conMolde: boolean;
  /** Fecha ya formateada para mostrar (texto, no objeto). */
  generado: string;
}

/**
 * CSS del visor. Tema oscuro propio (no hereda de la app: es otro documento).
 * `pre-wrap` es obligatorio — las tablas del .md miden max(largo)+2 chars y sin
 * eso fuerzan scroll horizontal en los 412 px del A56. Los bordes de `th/td`
 * existen porque el GT emite celdas vacías que sin borde son invisibles, y
 * `[data-bbox]` se puntea para ver la geometría heredada: eso ES el diagnóstico.
 */
const ESTILO = `
:root{color-scheme:dark}
body{margin:0 auto;padding:16px;max-width:52rem;background:#090d12;color:#e2e8f0;font:14px/1.55 system-ui,sans-serif}
h1{font:700 15px/1.3 ui-monospace,monospace;margin:10px 0 4px}
h2{font:700 11px/1.3 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;margin:26px 0 8px;border-bottom:1px solid #1e293b;padding-bottom:6px}
.temp{border:1px solid #b45309;background:#451a03;color:#fbbf24;padding:8px 10px;border-radius:8px;font:600 11px/1.55 ui-monospace,monospace}
dl.meta{display:flex;flex-wrap:wrap;gap:4px 18px;margin:10px 0 0}
dl.meta>div{display:flex;gap:6px;align-items:baseline}
dt{font:700 9px/1.5 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;color:#64748b}
dd{margin:0;font:600 12px/1.5 ui-monospace,monospace;color:#cbd5e1}
.ok{color:#10b981}
.no{color:#f59e0b}
.avisos{margin-top:10px}
.avisos ul{margin:6px 0 0;padding-left:18px;font:11px/1.6 ui-monospace,monospace;color:#94a3b8}
summary{cursor:pointer;font:700 11px/1.7 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8}
#render{background:#0b1017;border:1px solid #1e293b;border-radius:10px;padding:12px}
[data-bbox]{outline:1px dashed #475569;outline-offset:1px}
table{border-collapse:collapse;width:100%;margin:12px 0}
th,td{border:1px solid #334155;padding:4px 6px;font:12px/1.4 ui-monospace,monospace;text-align:left;vertical-align:top}
img{max-width:100%;height:auto;background:#fff}
pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:70vh;overflow:auto;background:#0b1017;border:1px solid #1e293b;border-radius:8px;padding:10px;margin:8px 0;font:11px/1.5 ui-monospace,monospace;color:#cbd5e1}
.capturas figure{margin:0 0 18px}
.capturas figcaption{font:11px/1.5 ui-monospace,monospace;color:#94a3b8;margin:0 0 6px}
.capturas .scroll{overflow-x:auto;border:1px solid #1e293b;border-radius:10px;background:#0b1017}
.capturas .lienzo{position:relative;min-width:900px}
.capturas .lienzo>img{display:block;width:100%;height:auto}
.zoom-cb{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.zoom{display:inline-block;margin:0 0 8px;font:700 10px/1.6 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;border:1px solid #1e293b;border-radius:6px;padding:3px 8px;cursor:pointer;color:#94a3b8}
.zoom-cb:checked+.zoom{border-color:#10b981;color:#10b981}
.zoom-cb:checked~.capturas .lienzo{min-width:1500px}
.wc{position:absolute;display:block;border-radius:2px;cursor:pointer}
.wc:hover{background:rgba(148,163,184,.28);box-shadow:0 0 0 1px #94a3b8}
.wc:has(input:checked){background:rgba(16,185,129,.35);box-shadow:0 0 0 2px #10b981}
.wc input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.capturas .sel{margin:6px 0 0;font:11px/1.7 ui-monospace,monospace;color:#94a3b8}
.capturas .sel b{color:#10b981;margin-right:6px}
.sel-item{display:none;margin-right:12px;color:#cbd5e1;white-space:nowrap}
body:has(.wc input:checked) .sel-vacio{display:none}
.resumen{border:1px solid #1e293b;border-radius:10px;padding:10px 12px;background:#0b1017}
.resumen dl{margin:0}
.resumen .fila{display:grid;grid-template-columns:minmax(96px,max-content) 1fr;gap:6px 14px;padding:7px 0;border-bottom:1px solid #14202f}
.resumen .fila:last-child{border-bottom:0}
.resumen dt{font:700 10px/1.6 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em;color:#64748b;padding-top:2px}
.resumen dd{margin:0;font:600 13px/1.5 system-ui,sans-serif;color:#e2e8f0;overflow-wrap:anywhere;white-space:pre-wrap}
.resumen .firma{display:block;max-width:min(320px,100%);margin:2px 0;border-radius:6px;background:#fff}
.resumen .estado{margin-left:8px;font:700 9px/1.4 ui-monospace,monospace;color:#f59e0b;text-transform:uppercase;letter-spacing:.06em}
.resumen-vacio{font:11px/1.6 ui-monospace,monospace;color:#94a3b8;margin:6px 0 0}
.resumen .otros{margin-top:8px}
`.trim();

/**
 * Sección «Lo importante»: el resumen que el dueño pidió al inicio (2026-11-29)
 * — fecha, receptor con su DNI, y firmas receptor/pagador como IMAGEN recortada
 * del propio documento. Los valores salen SOLO del resumen del molde (nunca se
 * inventan) y el resto de campos queda en un `<details>` colapsado. Sin JS:
 * las firmas son `img` con data URL JPEG local (CSP `img-src data:`), y la
 * regex de la URL impide emitir cualquier otra cosa en el `src`.
 */
function valorTexto(v: string | boolean | null): string {
  if (v === true) return "sí";
  if (v === false) return "no";
  const t = (v ?? "").toString().trim();
  return t || "—";
}

/** DNI/NIF extraído del texto del receptor, normalizado (sin puntos ni comas).
 *  Estricto: 8 cifras con separadores opcionales y letra final solo si va
 *  pegada (en «48.221.907, en calidad…» la «e» de «en» no es la letra del DNI). */
function dniDe(texto: string): string | null {
  const m = /(?:DNI|NIF|NIE)\s*[:.]?\s*((?:\d[.,:\s-]?){7}\d)\s*([A-Za-z])?/.exec(texto);
  if (!m) return null;
  const cifras = m[1]!.replace(/\D/g, "");
  if (cifras.length !== 8) return null;
  return cifras + (m[2] ? m[2].toUpperCase() : "");
}

/** Nombre del receptor sin el tratamiento ni la cola «, con DNI …». */
function nombreDe(texto: string): string {
  const corte = texto.split(/,\s*con\s+DNI\b/i)[0]?.trim() ?? "";
  const limpio = corte.replace(/^(D\.|Dña\.|Don|Doña)\s+/i, "");
  return limpio || texto;
}

/** Fecha de emisión desde el texto OCR cuando el molde no la resolvió
 *  (p. ej. la zona del molde cayó sobre el sello «PAGO REQUIERE REVISIÓN»). */
function fechaDeTexto(md: string): string | null {
  const m = /Fecha:\s*(\d{1,2})\s+de\s+([a-záéíóúñ]+)\s+de\s+(\d{4})/i.exec(md);
  if (!m) return null;
  const mes = m[2]!.charAt(0).toUpperCase() + m[2]!.slice(1).toLowerCase();
  return `${m[1]} ${mes} ${m[3]}`;
}

const RE_FECHA = /fecha_emision|fecha de emisi/i;
const RE_RECEPTOR = /datos_(emisor|receptor)|recibe/i;
const RE_FIRMA_RECEPTOR = /receptor/i;
const RE_FIRMA_PAGADOR = /pagador/i;
const RE_DATA_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

function firmaHtml(c: CampoResumenVisor): string {
  if (c.imagen && RE_DATA_JPEG.test(c.imagen)) {
    return `<img class="firma" src="${c.imagen}" alt="Firma">`;
  }
  return `<span class="no">sin recorte</span>`;
}

function estadoHtml(c: CampoResumenVisor): string {
  return c.estado && c.estado !== "ok"
    ? `<span class="estado">${escapar(c.estado)}</span>`
    : "";
}

function filaResumen(et: string, dd: string): string {
  return `<div class="fila"><dt>${et}</dt><dd>${dd}</dd></div>`;
}

function seccionLoImportante(r: ResultadoConversionChandra): string {
  const campos = r.campos ?? [];
  if (campos.length === 0) {
    return `<h2>Lo importante · resumen de lo leído</h2><p class="resumen-vacio">Este acta no trajo campos de molde: no hay resumen que mostrar. Abajo está todo lo que leyó el motor.</p>`;
  }
  const fecha = campos.find((c) => RE_FECHA.test(`${c.id} ${c.etiqueta}`));
  const receptor = campos.find(
    (c) => c.tipo !== "firma" && RE_RECEPTOR.test(`${c.id} ${c.etiqueta}`),
  );
  const firmaReceptor = campos.find(
    (c) => c.tipo === "firma" && RE_FIRMA_RECEPTOR.test(`${c.id} ${c.etiqueta}`),
  );
  const firmaPagador = campos.find(
    (c) => c.tipo === "firma" && RE_FIRMA_PAGADOR.test(`${c.id} ${c.etiqueta}`),
  );

  const filas: string[] = [];
  const usados = new Set<CampoResumenVisor>();
  const fechaTexto = fechaDeTexto(r.md);
  if (fecha) {
    usados.add(fecha);
    const valor = valorTexto(fecha.valor);
    if (fecha.estado === "ok" && valor !== "—") {
      filas.push(filaResumen("Fecha", `${escapar(valor)}${estadoHtml(fecha)}`));
    } else if (fechaTexto) {
      filas.push(
        filaResumen("Fecha", `${escapar(fechaTexto)}<span class="estado">del texto OCR</span>`),
      );
    } else {
      filas.push(filaResumen("Fecha", `${escapar(valor)}${estadoHtml(fecha)}`));
    }
  } else if (fechaTexto) {
    filas.push(
      filaResumen("Fecha", `${escapar(fechaTexto)}<span class="estado">del texto OCR</span>`),
    );
  }
  if (receptor) {
    usados.add(receptor);
    filas.push(
      filaResumen("Recibe", `${escapar(nombreDe(valorTexto(receptor.valor)))}${estadoHtml(receptor)}`),
    );
    const dni = dniDe(String(receptor.valor ?? ""));
    if (dni) filas.push(filaResumen("DNI", escapar(dni)));
  }
  for (const [et, c] of [
    ["Firma receptor", firmaReceptor],
    ["Firma pagador", firmaPagador],
  ] as const) {
    if (!c) continue;
    usados.add(c);
    filas.push(filaResumen(et, `${firmaHtml(c)}${estadoHtml(c)}`));
  }

  const otros = campos.filter((c) => !usados.has(c));
  const cuerpo =
    filas.length > 0
      ? `<dl>${filas.join("")}</dl>`
      : `<p class="resumen-vacio">El molde no declara fecha, receptor ni firmas legibles.</p>`;
  const detalle = otros.length
    ? `<details class="otros"><summary>Otros campos del molde (${otros.length})</summary><dl>${otros
        .map((c) =>
          filaResumen(
            escapar(c.etiqueta),
            c.tipo === "firma"
              ? `${firmaHtml(c)}${estadoHtml(c)}`
              : `${escapar(valorTexto(c.valor))}${estadoHtml(c)}`,
          ),
        )
        .join("")}</dl></details>`
    : "";
  return `<h2>Lo importante · resumen de lo leído</h2><section class="resumen">${cuerpo}${detalle}</section>`;
}

/**
 * Sección «imagen capturada»: la foto procesada con una CAJA por palabra del
 * OCR, seleccionables para ver qué leyó el motor y con qué geometría.
 *
 * Sin JS a propósito: el blob hereda el CSP del deploy (sin script-src
 * inline), así que la interacción es HTML/CSS puro — cada caja es un <label>
 * con su checkbox oculto y `:has()` refleja el estado en el listado de abajo.
 * Regla de escape intacta: el texto OCR va SOLO en nodos de texto (escapar);
 * los atributos (title, style, src) solo llevan números o el data URL propio.
 */
function seccionCapturas(r: ResultadoConversionChandra): { html: string; css: string } {
  const caps = r.capturas ?? [];
  if (caps.length === 0) return { html: "", css: "" };
  const reglas: string[] = [];
  const figuras = caps.map((c, p) => {
    const cajas: string[] = [];
    const lista: string[] = [];
    const utiles = c.palabras.filter((w) => w.texto.trim());
    utiles.forEach((w, i) => {
      const id = `p${p + 1}w${i}`;
      const [x0, y0, x1, y1] = w.bbox;
      const conf = w.conf >= 0 ? `${Math.round(w.conf * 100)} %` : "—";
      const estilo =
        `left:${((x0 / c.ancho) * 100).toFixed(2)}%;` +
        `top:${((y0 / c.alto) * 100).toFixed(2)}%;` +
        `width:${(((x1 - x0) / c.ancho) * 100).toFixed(2)}%;` +
        `height:${(((y1 - y0) / c.alto) * 100).toFixed(2)}%`;
      cajas.push(
        `<label class="wc" style="${estilo}" title="conf ${conf} · caja ${x0}, ${y0} → ${x1}, ${y1}"><input type="checkbox" id="${id}"></label>`,
      );
      lista.push(
        `<span class="sel-item" id="s-${id}">«${escapar(w.texto)}» · ${conf} · [${x0}, ${y0}, ${x1}, ${y1}]</span>`,
      );
      reglas.push(`body:has(#${id}:checked) #s-${id}{display:inline-block}`);
    });
    return `<figure>
<figcaption>Página ${p + 1} · ${c.ancho}×${c.alto} px · ${utiles.length} palabras · toca una caja para marcarla (Ampliar ×2 o pellizco si están pequeñas)</figcaption>
<div class="scroll"><div class="lienzo"><img src="${c.foto}" alt="Foto procesada de la página ${p + 1}">${cajas.join("")}</div></div>
<p class="sel"><b>Selección</b><span class="sel-vacio">ninguna palabra marcada</span>${lista.join("")}</p>
</figure>`;
  });
  const total = caps.reduce((s, c) => s + c.palabras.filter((w) => w.texto.trim()).length, 0);
  return {
    html:
      `<h2>Imagen capturada · ${total} palabras selectables</h2>` +
      `<input type="checkbox" id="zoom-capturas" class="zoom-cb">` +
      `<label for="zoom-capturas" class="zoom">Ampliar ×2</label>` +
      `<section class="capturas">${figuras.join("")}</section>`,
    css: reglas.join("\n"),
  };
}

/**
 * PURA (string → string, cero `window`): documento HTML completo y autocontenido.
 *
 * Escape: TODO el contenido OCR/JSON va en nodos de texto con `escapar()` — que
 * cubre `& < >` pero NO comillas, así que está prohibido poner contenido del
 * documento en un atributo. `r.html` se inserta crudo: ya viene escapado por los
 * emisores del paquete (`conversion/html.ts`) y trae `data-bbox` + imágenes
 * `data:` inline.
 */
export function armarDocumentoVisorConv(
  r: ResultadoConversionChandra,
  meta: MetaVisorConversion,
): string {
  const paginas =
    meta.esperadas && meta.esperadas !== r.paginas
      ? `${r.paginas} / ${meta.esperadas}`
      : `${r.paginas}`;
  const avisos = r.avisos.slice(0, 40);
  const imp = seccionLoImportante(r);
  const cap = seccionCapturas(r);
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${escapar(TITULO_VISOR)} · ${paginas} pág.</title>
<style>${ESTILO}${cap.css ? `\n${cap.css}` : ""}</style>
</head>
<body>
<header>
<p class="temp">VISTA DE DESARROLLO TEMPORAL — no es parte del flujo de producto. No se descarga nada: esta dirección vive mientras la pestaña de Tamiz esté abierta. Contiene el texto OCR completo del documento (nombres, cédulas, montos); no sale del dispositivo.</p>
<h1>${escapar(TITULO_VISOR)}</h1>
<dl class="meta">
<div><dt>acta</dt><dd>${escapar(meta.actaId)}</dd></div>
<div><dt>estado</dt><dd>${escapar(meta.estado)}</dd></div>
<div><dt>score</dt><dd>${meta.score.toFixed(1)}/10</dd></div>
<div><dt>páginas</dt><dd>${paginas}</dd></div>
<div><dt>molde</dt><dd>${meta.conMolde ? "sí — geometría de campos" : "no — solo bandas OCR (vía M2-estructural)"}</dd></div>
<div><dt>autochequeo</dt><dd><b class="${r.ok ? "ok" : "no"}">${r.ok ? "✓ esquema datalab verificado" : "⚠ autochequeo con avisos"}</b></dd></div>
<div><dt>tamaño</dt><dd>${kb(r.html)} html · ${kb(r.md)} md · ${kb(r.jsonTexto)} json</dd></div>
<div><dt>generado</dt><dd>${escapar(meta.generado)}</dd></div>
</dl>
${
  avisos.length
    ? `<details class="avisos"><summary>${r.avisos.length} aviso(s)</summary><ul>${avisos
        .map((a) => `<li>${escapar(a)}</li>`)
        .join("")}</ul></details>`
    : ""
}
</header>
<main>
${imp}
${cap.html}
<h2>HTML renderizado</h2>
<section id="render">${r.html}</section>
<h2>Fuentes · texto plano</h2>
<section id="fuente">
<details open><summary>Markdown · ${kb(r.md)}</summary><pre>${escapar(r.md)}</pre></details>
<details><summary>JSON datalab-convert (idéntico al que consume Molde Studio) · ${kb(r.jsonTexto)}</summary><pre>${escapar(r.jsonTexto)}</pre></details>
<details><summary>HTML fuente (fragmento sin envolver) · ${kb(r.html)}</summary><pre>${escapar(r.html)}</pre></details>
</section>
</main>
</body>
</html>
`;
}

export interface PreparadoVisor {
  url: string;
  bytes: number;
  paginas: number;
  ok: boolean;
}

/** Convierte (OCR incluido) y deja el documento listo como URL blob. NO abre nada. */
export async function prepararVisorConversionDev(
  acta: Acta,
  enCurso: DocumentoEnCurso | null,
): Promise<PreparadoVisor> {
  const fotos = fotosAConvertir(acta, enCurso);
  const r = await convertirActaAChandra(fotos, acta.evaluacionMolde ?? null);
  const doc = armarDocumentoVisorConv(r, {
    actaId: acta.id,
    estado: acta.status,
    score: acta.score,
    esperadas: enCurso?.esperadas ?? null,
    conMolde: Boolean(acta.evaluacionMolde),
    generado: new Date().toLocaleString(),
  });
  // `charset=utf-8` explícito: el deploy sirve X-Content-Type-Options: nosniff.
  const url = URL.createObjectURL(
    new Blob([doc], { type: "text/html;charset=utf-8" }),
  );
  return {
    url,
    bytes: CODIFICADOR.encode(doc).length,
    paginas: r.paginas,
    ok: r.ok,
  };
}

/** Devuelve false si el navegador bloqueó la ventana (sin transient activation). */
export function abrirUrlVisor(url: string): boolean {
  // COOP same-origin: `window.open` devuelve un proxy opaco → SOLO se lee si es
  // null; tocar `win.document`/`win.focus()` está prohibido.
  return window.open(url, "_blank") !== null;
}
