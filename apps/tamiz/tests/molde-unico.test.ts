import { describe, expect, it } from "bun:test";
import {
  claveDocumentoDe,
  planDeAbsorcion,
  type GuardadoMolde,
} from "../src/lib/documento/molde/almacen";
import { absorberDuplicados } from "../src/lib/documento/molde/catalogo";
import { dedupPapel } from "../src/lib/documento/molde/enrutamiento";
import type { MoldeUniversal } from "@molde-suite/scanner-core/molde/universal-types";

// Un PAPEL, un molde. Dueño 2026-12-05: «solo deberia existir solo un molde de recibo
// de pago … unir lo mejor de uno y otro». Medido en el A56: competían el molde bueno
// (21 campos, `geometriaRef` de 89 votos) y una copia de Studio (`campo_*`, sin
// geometría) que además GANABA el acta — porque la fila se claveaba por checksum y
// `candidatosDeSesion` solo excluía el duplicado si el `nombre` era idéntico.

function molde(parcial: Partial<MoldeUniversal> & { nombre: string }): MoldeUniversal {
  return {
    tipo: "universal",
    version: "3.4.0",
    campos: [],
    ...parcial,
  } as MoldeUniversal;
}

function fila(id: string, m: MoldeUniversal): GuardadoMolde {
  return { id, nombre: m.nombre, guardadoEn: "2026-12-05T00:00:00.000Z", version: m.version, json: m };
}

describe("claveDocumentoDe — la identidad es el papel, no los bytes", () => {
  it("prioriza `documento` sobre `nombre`", () => {
    expect(claveDocumentoDe(molde({ nombre: "Recibo de pago", documento: "recibo_pago" }))).toBe("recibo-pago");
    // Dos nombres distintos del mismo papel ⇒ la MISMA clave (esto es lo que faltaba).
    expect(
      claveDocumentoDe(molde({ nombre: "Recibo de pago (REC A · impreso, firmas vacías)", documento: "recibo_pago" })),
    ).toBe("recibo-pago");
  });

  it("cae al nombre cuando el molde no declara documento", () => {
    expect(claveDocumentoDe(molde({ nombre: "Documento E-14 Exterior" }))).toBe("documento-e-14-exterior");
  });

  it("ignora el prefijo de familia: el catálogo siembra `generico/recibo_pago`", () => {
    // Medido en el escritorio el 2026-12-05: A declara `recibo_pago` y las filas
    // sembradas del catálogo `generico/recibo_pago`. Con la cadena completa el
    // prefijo partía el papel en dos y seguían tres candidatos por hoja.
    expect(
      claveDocumentoDe(molde({ nombre: "Recibo C", documento: "generico/recibo_pago" })),
    ).toBe(claveDocumentoDe(molde({ nombre: "Recibo de pago", documento: "recibo_pago" })));
  });

  it("es tolerante a tildes, mayúsculas, barras y espacios de sobra", () => {
    expect(claveDocumentoDe(molde({ nombre: "x", documento: "Genérico / Recibo Pago " }))).toBe("recibo-pago");
    expect(claveDocumentoDe(molde({ nombre: "RECIBO DE PAGO" }))).toBe("recibo-de-pago");
    expect(claveDocumentoDe(molde({ nombre: "Comprobante de Entrega" }))).toBe(
      claveDocumentoDe(molde({ nombre: "comprobante  de   entrega" })),
    );
  });

  it("un `documento` vacío o solo barras no rompe la clave", () => {
    expect(claveDocumentoDe(molde({ nombre: "Documento E-14", documento: "" }))).toBe("documento-e-14");
    expect(claveDocumentoDe(molde({ nombre: "Documento E-14", documento: "/" }))).toBe("documento-e-14");
  });
});

describe("planDeAbsorcion — guardar reemplaza, no acumula", () => {
  const can = molde({ nombre: "Recibo de pago", documento: "recibo_pago" });
  const copia = molde({
    nombre: "Recibo de pago (REC A · impreso, firmas vacías)",
    documento: "recibo_pago",
  });

  it("la misma fila para dos guardados del mismo papel (checksum distinto)", () => {
    const primero = planDeAbsorcion([], can);
    const despues = planDeAbsorcion([fila(primero.id, can)], molde({ ...can, version: "3.4.1" }));
    expect(despues.id).toBe(primero.id);
    expect(despues.absorbidos).toEqual([]);
    expect(despues.intactaPorOperador).toBe(false);
  });

  it("absorbe la copia del mismo documento aunque se llame distinto", () => {
    const viejo = fila("molde_recibo-de-pago-rec-a", copia);
    const r = planDeAbsorcion([viejo], can);
    expect(r.absorbidos).toEqual([viejo.id]);
  });

  it("absorbe también por nombre idéntico (molde sin `documento` declarado)", () => {
    const viejo = fila("molde_recibo-de-pago-viejo", molde({ nombre: "Recibo de pago" }));
    const r = planDeAbsorcion([viejo], can);
    expect(r.absorbidos).toEqual([viejo.id]);
  });

  it("JAMÁS absorbe la fila del operador con un molde que no lo es", () => {
    const delOperador = fila(
      planDeAbsorcion([], molde({ ...copia, meta: { origen: "operador" } })).id,
      { ...copia, meta: { origen: "operador" } } as MoldeUniversal,
    );
    const r = planDeAbsorcion([delOperador], can);
    expect(r.intactaPorOperador).toBe(true);
    expect(r.absorbidos).toEqual([]);
  });

  it("un molde del operador SÍ absorbe a otra fila del operador del mismo papel", () => {
    // Regresión del A56 (2026-12-05): `molde_recibo-pago` y `molde_rig_a56` eran
    // ambas `origen:'operador'`, así que ninguna absorbía a la otra y el papel
    // seguía con dos candidatos. La protección es contra el CATÁLOGO; entre dos
    // decisiones del humano manda la que llega.
    const delOperador = { ...copia, meta: { origen: "operador" } } as MoldeUniversal;
    const rig = fila("molde_rig_a56", delOperador);
    const r = planDeAbsorcion([rig], molde({ ...can, meta: { origen: "operador" } }));
    expect(r.intactaPorOperador).toBe(false);
    expect(r.absorbidos).toEqual(["molde_rig_a56"]);
  });

  it("no toca los demás papeles", () => {
    const acta = fila("molde_acta-e-14", molde({ nombre: "Documento E-14 Exterior", documento: "acta_e14" }));
    expect(planDeAbsorcion([acta], can).absorbidos).toEqual([]);
  });
});

describe("absorberDuplicados — limpieza por papel en el barrido del catálogo", () => {
  it("deja una fila por documento aunque los nombres difieran (gana la más reciente)", () => {
    // `listarMoldes` entrega ordenado por `guardadoEn` descendente, así que la
    // primera del grupo es la vigente: el barrido no puede elegir otra.
    const ids = absorberDuplicados([
      { id: "b", molde: molde({ nombre: "Recibo de pago (REC A)", documento: "recibo_pago" }) },
      { id: "a", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }) },
      { id: "e", molde: molde({ nombre: "Documento E-14 Exterior", documento: "acta_e14" }) },
    ]);
    expect(ids).toEqual(["a"]);
  });

  it("gana la fila del operador, venga antes o después", () => {
    const ids = absorberDuplicados([
      { id: "cat", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }), origen: "catalogo" },
      { id: "ope", molde: molde({ nombre: "Recibo de pago (REC A)", documento: "recibo_pago" }), origen: "operador" },
    ]);
    expect(ids).toEqual(["cat"]);
  });

  it("entre dos filas del operador gana la VIGENTE, no la última listada", () => {
    // Regresión medida en el A56 (2026-12-05): `molde_recibo-pago` (el canónico del
    // dueño) y `molde_rig_a56` eran ambas `origen:'operador'`, y el barrido borró la
    // buena porque robaba el puesto en cada coincidencia de operador.
    // `listarMoldes` ordena por `guardadoEn` descendente ⇒ lo recibido primero ES lo
    // más nuevo, y eso es lo que debe sobrevivir.
    expect(
      absorberDuplicados([
        { id: "recibo-pago", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }), origen: "operador" },
        { id: "rig_a56", molde: molde({ nombre: "Recibo (REC A)", documento: "generico/recibo_pago" }), origen: "operador" },
      ]),
    ).toEqual(["rig_a56"]);
    // Y no importa cómo lleguen: al revés, sobrevive la otra.
    expect(
      absorberDuplicados([
        { id: "rig_a56", molde: molde({ nombre: "Recibo (REC A)", documento: "generico/recibo_pago" }), origen: "operador" },
        { id: "recibo-pago", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }), origen: "operador" },
      ]),
    ).toEqual(["recibo-pago"]);
  });

  it("el catálogo no desplaza a un molde del operador por aparecer después", () => {
    // Tres filas del mismo papel: la vigente del operador manda sobre la vieja del
    // operador Y sobre el catálogo, venga el catálogo donde venga.
    expect(
      absorberDuplicados([
        { id: "ope-nueva", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }), origen: "operador" },
        { id: "cat", molde: molde({ nombre: "Recibo de pago", documento: "generico/recibo_pago" }), origen: "catalogo" },
        { id: "ope-vieja", molde: molde({ nombre: "Recibo (REC A)", documento: "recibo_pago" }), origen: "operador" },
      ]),
    ).toEqual(["cat", "ope-vieja"]);
  });

  it("sin `documento` decide el nombre (comportamiento histórico)", () => {
    expect(
      absorberDuplicados([
        { id: "v1", molde: molde({ nombre: "Recibo de pago" }) },
        { id: "v2", molde: molde({ nombre: "Recibo de pago" }) },
        { id: "otro", molde: molde({ nombre: "Otro papel" }) },
      ]),
    ).toEqual(["v2"]);
  });

  it("`documento` con prefijo de catálogo y sin él son el MISMO papel", () => {
    // Medido: el molde C declaraba `generico/recibo_pago` y el canónico
    // `recibo_pago`, y los dos se llamaban «Recibo de pago». La clave toma el
    // último segmento, así que colapsan por documento; el nombre sigue siendo la
    // segunda puerta para los moldes que no declaran ninguno.
    expect(
      absorberDuplicados([
        { id: "c", molde: molde({ nombre: "Recibo de pago", documento: "generico/recibo_pago" }) },
        { id: "a", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }) },
      ]),
    ).toEqual(["a"]);
  });

  it("papeles distintos se conservan los dos", () => {
    expect(
      absorberDuplicados([
        { id: "c", molde: molde({ nombre: "Recibo C", documento: "generico/recibo_pago" }) },
        { id: "a", molde: molde({ nombre: "Recibo de pago", documento: "recibo_transferencia" }) },
      ]),
    ).toEqual([]);
  });
});

describe("dedupPapel — el router no ve lo que la biblioteca ya no guarda", () => {
  const can = molde({ nombre: "Recibo de pago", documento: "recibo_pago" });
  const copia = molde({
    nombre: "Recibo de pago (REC A · impreso, firmas vacías)",
    documento: "recibo_pago",
  });
  const acta = molde({ nombre: "Documento E-14 Exterior", documento: "acta_e14" });

  it("descarta la copia del mismo papel y conserva los demás", () => {
    expect(dedupPapel([copia, can, acta])).toEqual([copia, acta]);
  });

  it("el orden de entrada manda: dos nombres del mismo papel = un candidato", () => {
    expect(dedupPapel([can, copia])).toEqual([can]);
    expect(dedupPapel([copia, can])).toEqual([copia]);
  });
});
