// Tests del visor dev de conversión. PUREZA: `armarDocumentoVisorConv` es
// string → string (cero `window`), así que se puede exigir aquí lo que solo se
// rompe en el deploy — el documento blob: HEREDA el CSP de `public/_headers`
// (default-src 'self'), por lo que no puede referenciar NADA externo ni llevar
// script. La apertura de la pestaña (blob + window.open) se verifica en
// navegador, no acá.

import { describe, expect, test } from "bun:test";
import {
  TITULO_VISOR,
  armarDocumentoVisorConv,
  fotosAConvertir,
  type MetaVisorConversion,
} from "../src/lib/documento/conversion/visor-conversion";
import type { ResultadoConversionChandra } from "../src/lib/documento/conversion/chandra-bridge";

const META: MetaVisorConversion = {
  actaId: "acta-7",
  estado: "RECHAZADA",
  score: 8.3,
  esperadas: 1,
  conMolde: false,
  generado: "27/11/2026 10:15:04",
};

function resultado(
  parcial: Partial<ResultadoConversionChandra> = {},
): ResultadoConversionChandra {
  return {
    jsonTexto: JSON.stringify({ schema: "datalab-convert", children: [] }, null, 2),
    md: "# RECIBO DE PAGO\n\nFecha: 02 de febrero de 2026\n",
    html: '\n  <table data-bbox="10 20 300 40"><tr><td>Lucía Torres</td><td></td></tr></table>',
    ok: true,
    avisos: [],
    paginas: 1,
    ...parcial,
  };
}

describe("armarDocumentoVisorConv", () => {
  test("documento completo, listo para abrir en una pestaña", () => {
    const doc = armarDocumentoVisorConv(resultado(), META);
    expect(doc.startsWith("<!doctype html>")).toBe(true);
    expect(doc).toContain("</html>");
    expect(doc).toContain(TITULO_VISOR);
    expect(doc).toContain("VISTA DE DESARROLLO TEMPORAL");
  });

  // La aserción anti-CSP: el documento vive en una URL blob: que hereda
  // `default-src 'self'`. Un recurso externo se rompería SOLO en el deploy.
  test("cero <script> y cero URLs externas (CSP heredado del blob)", () => {
    const doc = armarDocumentoVisorConv(resultado(), META);
    expect(doc).not.toContain("<script");
    expect(doc).not.toContain("http://");
    expect(doc).not.toContain("https://");
    expect(doc).not.toContain("<link");
    expect(doc).not.toContain("<base");
  });

  test("las tres fuentes van como texto plano", () => {
    const doc = armarDocumentoVisorConv(resultado(), META);
    expect(doc).toContain("HTML renderizado");
    expect(doc).toContain("Markdown");
    expect(doc).toContain("JSON datalab-convert");
    expect(doc).toContain("HTML fuente");
  });

  test("el HTML del serializador entra crudo; el MD y el JSON van como texto", () => {
    const r = resultado();
    const doc = armarDocumentoVisorConv(r, META);
    // Verbatim: hay que ver la geometría real (data-bbox), no una caricatura.
    expect(doc).toContain('<table data-bbox="10 20 300 40">');
    // Los tres <pre> en orden: markdown, json, html-fuente.
    const pres = [...doc.matchAll(/<pre>([\s\S]*?)<\/pre>/g)].map((m) => m[1]);
    expect(pres).toHaveLength(3);
    expect(pres[0]).toContain("# RECIBO DE PAGO");
    // El JSON no se redacta ni se embellece: es parseable tal cual lo recibe
    // importar-chandra (escapar solo toca & < >, y aquí no hay ninguno).
    expect(JSON.parse(pres[1]).schema).toBe("datalab-convert");
    // El html-fuente es el MISMO fragmento, pero neutralizado como texto.
    expect(pres[2]).toContain("&lt;table");
  });

  test("contenido OCR adverso no puede escapar de su <pre>", () => {
    const r = resultado({
      md: "</pre><img src=x onerror=alert(1)>",
      jsonTexto: '{"x":"</textarea><script>bad</script>"}',
      avisos: ["<b>aviso</b> con & sinos"],
    });
    const doc = armarDocumentoVisorConv(r, META);
    expect(doc).not.toContain("</pre><img");
    expect(doc).not.toContain("<b>aviso</b>");
    expect(doc).toContain("&lt;/pre&gt;&lt;img src=x onerror=alert(1)&gt;");
    expect(doc).toContain("&lt;b&gt;aviso&lt;/b&gt; con &amp; sinos");
    // y ni a palos un script, escapado o no
    expect(doc).not.toContain("<script");
  });

  test("imagen capturada: cajas por palabra seleccionables sin script ni red", () => {
    const r = resultado({
      capturas: [
        {
          foto: "data:image/jpeg;base64,AAA",
          ancho: 1000,
          alto: 2000,
          palabras: [
            { texto: "RECIBO", conf: 0.96, bbox: [100, 200, 300, 240] },
            { texto: "<b>mal</b>", conf: 0.4, bbox: [0, 0, 50, 10] },
          ],
        },
      ],
    });
    const doc = armarDocumentoVisorConv(r, META);
    expect(doc).toContain("Imagen capturada");
    expect(doc).toContain("2 palabras selectables");
    expect(doc).toContain("data:image/jpeg;base64,AAA");
    // Caja posicionada en % del tamaño real de la foto (10 %/10 % …).
    expect(doc).toContain("left:10.00%;top:10.00%;width:20.00%;height:2.00%");
    // Todas las cajas iguales (sin distinción por confianza); la confianza se ve
    // en el listado de selección.
    expect([...doc.matchAll(/class="wc"/g)]).toHaveLength(2);
    expect(doc).not.toContain('class="wc low"');
    // El texto OCR va escapado en el listado; el bbox va tal cual.
    expect(doc).toContain("«&lt;b&gt;mal&lt;/b&gt;»");
    expect(doc).toContain("[0, 0, 50, 10]");
    // La selección es CSS puro: checkbox + :has (sin <script>).
    expect(doc).toContain("body:has(#p1w0:checked) #s-p1w0{display:inline-block}");
    expect(doc).not.toContain("<script");
    expect(doc).not.toContain("http://");
  });

  test("autochequeo y avisos se muestran; el lote sin molde se declara", () => {
    const doc = armarDocumentoVisorConv(
      resultado({ ok: false, avisos: ["1 recorte de firma no se pudo extraer"] }),
      { ...META, esperadas: 3 },
    );
    expect(doc).toContain("autochequeo con avisos");
    expect(doc).toContain("1 aviso(s)");
    expect(doc).toContain("1 recorte de firma no se pudo extraer");
    // páginas convertidas / esperadas, para no leer un lote parcial como pleno
    expect(doc).toContain("1 / 3");
    expect(doc).toContain("solo bandas OCR");
  });

  test("con molde lo dice explícitamente", () => {
    const doc = armarDocumentoVisorConv(
      resultado(),
      { ...META, conMolde: true, esperadas: null },
    );
    expect(doc).toContain("geometría de campos");
    expect(doc).not.toContain("solo bandas OCR");
    expect(doc).toContain("8.3/10");
  });
});

describe("fotosAConvertir", () => {
  const foto = "data:image/jpeg;base64,AAA";

  test("el documento en curso manda sobre el acta de la página", () => {
    const acta = { id: "a", fotoProcesada: "otra" } as never;
    const enCurso = { paginas: [{ fotoProcesada: foto }, { fotoProcesada: foto }] } as never;
    expect(fotosAConvertir(acta, enCurso)).toEqual([foto, foto]);
  });

  test("sin lote → la foto del acta; sin foto → vacío (botón deshabilitado)", () => {
    expect(fotosAConvertir({ fotoProcesada: foto } as never, null)).toEqual([foto]);
    expect(fotosAConvertir({ id: "a" } as never, null)).toEqual([]);
    expect(fotosAConvertir(null, null)).toEqual([]);
  });
});

describe("resumen «Lo importante» al inicio", () => {
  const campos = [
    { id: "fecha_emision", etiqueta: "Fecha de emisión", tipo: "texto", estado: "ok", valor: "02 Febrero 2026" },
    {
      id: "datos_emisor",
      etiqueta: "Datos del receptor/emisor (nombre, DNI, cargo, empresa, CIF)",
      tipo: "texto",
      estado: "ok",
      valor: "D. Lucía Torres Medina, con DNI 48.221.907, en calidad de Administradora",
    },
    { id: "firma_emisor", etiqueta: "Firma emisor (receptor)", tipo: "firma", estado: "ok", valor: true, imagen: "data:image/jpeg;base64,AAA" },
    { id: "firma_pagador", etiqueta: "Firma pagador", tipo: "firma", estado: "firma_pendiente", valor: false },
    { id: "importe", etiqueta: "Importe numérico", tipo: "texto", estado: "ok", valor: "1.250,00" },
  ];

  test("fecha, receptor, DNI y firmas como imagen, ANTES de la imagen capturada", () => {
    const doc = armarDocumentoVisorConv(resultado({ campos }), { ...META, conMolde: true });
    const inicio = doc.indexOf('<section class="resumen">');
    expect(inicio).toBeGreaterThan(-1);
    expect(inicio).toBeLessThan(doc.indexOf("HTML renderizado"));
    const bloque = doc.slice(inicio, doc.indexOf("Otros campos"));
    expect(bloque).toContain("Fecha");
    expect(bloque).toContain("02 Febrero 2026");
    expect(bloque).toContain("Recibe");
    expect(bloque).toContain("<dd>Lucía Torres Medina</dd>");
    expect(bloque).toContain("DNI");
    expect(bloque).toContain("<dd>48221907</dd>"); // normalizado: ni puntos ni la «e» de «en»
    expect(bloque).not.toContain("48221907E");
    expect(bloque).toContain('<img class="firma" src="data:image/jpeg;base64,AAA" alt="Firma">');
    expect(bloque).toContain("Firma pagador");
    expect(bloque).toContain("sin recorte"); // la firma del pagador no trajo recorte
    expect(bloque).toContain("firma_pendiente");
    // El resto de campos queda colapsado, no arriba.
    expect(doc.indexOf("Otros campos")).toBeGreaterThan(-1);
    expect(doc.indexOf("1.250,00")).toBeGreaterThan(doc.indexOf("Otros campos"));
    expect(doc).not.toContain("<script");
    expect(doc).not.toContain("http://");
  });

  test("valores del molde se escapan; sin campos se declara honestamente", () => {
    const doc = armarDocumentoVisorConv(
      resultado({
        campos: [
          { id: "datos_emisor", etiqueta: "Datos", tipo: "texto", estado: "ok", valor: "<b>Lucía</b> & Cía" },
        ],
      }),
      { ...META, conMolde: true },
    );
    expect(doc).toContain("&lt;b&gt;Lucía&lt;/b&gt; &amp; Cía");
    expect(doc).not.toContain("<b>Lucía</b>");
    const vacio = armarDocumentoVisorConv(resultado(), META);
    expect(vacio).toContain("no trajo campos de molde");
  });

  test("si el molde no resuelve la fecha, se usa la del texto OCR con su nota", () => {
    const doc = armarDocumentoVisorConv(
      resultado({
        md: "# RECIBO\n\nFecha: 02 de febrero de 2026\n",
        campos: [
          {
            id: "fecha_emision",
            etiqueta: "Fecha de emisión",
            tipo: "texto",
            estado: "requiere_revision",
            valor: "PAGOREQUIERE_REVISION",
          },
        ],
      }),
      { ...META, conMolde: true },
    );
    expect(doc).toContain("02 Febrero 2026");
    expect(doc).toContain("del texto OCR");
    expect(doc).not.toContain("PAGOREQUIERE_REVISION");
  });

  test("una firma con data URL inválida no se pinta", () => {
    const doc = armarDocumentoVisorConv(
      resultado({
        campos: [
          { id: "firma_pagador", etiqueta: "Firma pagador", tipo: "firma", estado: "ok", valor: true, imagen: 'data:image/jpeg;base64,A<A"' },
        ],
      }),
      { ...META, conMolde: true },
    );
    expect(doc).not.toContain('<img class="firma"');
    expect(doc).toContain("sin recorte");
  });
});
