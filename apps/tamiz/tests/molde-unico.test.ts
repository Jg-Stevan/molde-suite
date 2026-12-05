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
    expect(claveDocumentoDe(molde({ nombre: "Acta E-14 Exterior" }))).toBe("acta-e-14-exterior");
  });

  it("es tolerante a tildes, mayúsculas, barras y espacios de sobra", () => {
    expect(claveDocumentoDe(molde({ nombre: "x", documento: "Genérico / Recibo Pago " }))).toBe("generico-recibo-pago");
    expect(claveDocumentoDe(molde({ nombre: "RECIBO DE PAGO" }))).toBe("recibo-de-pago");
    expect(claveDocumentoDe(molde({ nombre: "Comprobante de Entrega" }))).toBe(
      claveDocumentoDe(molde({ nombre: "comprobante  de   entrega" })),
    );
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

  it("no toca los demás papeles", () => {
    const acta = fila("molde_acta-e-14", molde({ nombre: "Acta E-14 Exterior", documento: "acta_e14" }));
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
      { id: "e", molde: molde({ nombre: "Acta E-14 Exterior", documento: "acta_e14" }) },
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

  it("sin `documento` decide el nombre (comportamiento histórico)", () => {
    expect(
      absorberDuplicados([
        { id: "v1", molde: molde({ nombre: "Recibo de pago" }) },
        { id: "v2", molde: molde({ nombre: "Recibo de pago" }) },
        { id: "otro", molde: molde({ nombre: "Otro papel" }) },
      ]),
    ).toEqual(["v2"]);
  });

  it("`documento` distinto con el MISMO nombre sigue siendo un duplicado", () => {
    // Medido: el molde C declaraba `generico/recibo_pago` y el canónico `recibo_pago`,
    // y los dos se llamaban «Recibo de pago». Clavar solo por `documento` los dejaba
    // convivir y competir al OCR; la regla compartida con `guardarMolde` es nombre O
    // documento.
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
        { id: "a", molde: molde({ nombre: "Recibo de pago", documento: "recibo_pago" }) },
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
  const acta = molde({ nombre: "Acta E-14 Exterior", documento: "acta_e14" });

  it("descarta la copia del mismo papel y conserva los demás", () => {
    expect(dedupPapel([copia, can, acta])).toEqual([copia, acta]);
  });

  it("el orden de entrada manda: dos nombres del mismo papel = un candidato", () => {
    expect(dedupPapel([can, copia])).toEqual([can]);
    expect(dedupPapel([copia, can])).toEqual([copia]);
  });
});
