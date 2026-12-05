/**
 * exportar-moldes-repo.mjs — deja los moldes OPERATIVOS en una ruta versionada,
 * para que el celular y el remoto trabajen sobre el mismo molde (dueño
 * 2026-12-05: «permite que los moldes se actualicen en el repositorio remoto
 * cuando subamos los cambios para trabajar sobre el mismo molde remotamente»).
 *
 * POR QUÉ NO COPIA Y LISTA: el molde canónico del recibo se autoría recortando la
 * banda de firmas de una foto REAL, y arrastra `geometriaRef` — los 89 votos que el
 * motor cosechó de esa hoja. Esos votos SON el documento: medido en A, contienen los
 * nombres y los documentos de las dos partes (C.C 102.446.825, DNI 79.554.312), el
 * RUT, el CIF y el monto. `apps/tamiz` es un repo PÚBLICO y la guarda V6 (regla 5b)
 * prohíbe `geometriaRef` en el índice justamente por eso. Así que viaja la AUTORÍA
 * (campos, anclas con `rect`, reglas, umbrales) y NO la cosecha: el teléfono vuelve
 * a derivar la geometría escaneando, que es exactamente como se sacó (#53).
 *
 * Uso: bun scripts/entrega/exportar-moldes-repo.mjs
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { crearSobreMolde } from "../../packages/scanner-core/src/contract/sobre.ts";

const RAIZ = resolve(import.meta.dirname, "..", "..");
const DESTINO = join(RAIZ, "apps", "tamiz", "public", "moldes");

/** Claves que NINGÚN molde versionado puede traer: son lectura del papel, no autoría. */
const PROHIBIDAS = ["geometriaRef", "paginasRef", "votosRef"];

const FUENTES = [
  {
    origen: join(RAIZ, "apps", "tamiz", "public", "dev-fixtures", "Recibo_de_pago.molde.json"),
    destino: "recibo_pago.molde.json",
    nota: "canónico del dueño (21 campos, 6 anclas con rect)",
  },
  {
    origen: join(RAIZ, "packages", "scanner-core", "src", "contract", "__fixtures__", "comprobante_entrega.molde.json"),
    destino: "comprobante_entrega.molde.json",
    nota: "plantilla de contrato (10 campos)",
  },
];

const moldeDe = (j) => (j && j.molde && typeof j.molde === "object" ? j.molde : j);

mkdirSync(DESTINO, { recursive: true });
for (const f of FUENTES) {
  if (!existsSync(f.origen)) {
    console.error(`· ${f.destino}: NO EXISTE la fuente ${f.origen}`);
    process.exitCode = 1;
    continue;
  }
  const molde = moldeDe(JSON.parse(readFileSync(f.origen, "utf8")));
  const quitadas = PROHIBIDAS.filter((k) => k in molde);
  for (const k of quitadas) delete molde[k];
  const sobre = await crearSobreMolde(molde);
  if (!sobre) {
    console.error(`· ${f.destino}: el molde no pasó el contrato v3.4.0, no se exporta`);
    process.exitCode = 1;
    continue;
  }
  writeFileSync(join(DESTINO, f.destino), JSON.stringify(sobre, null, 2) + "\n");
  const anclas = (molde.identificacion?.anclas ?? []).filter((a) => a?.rect).length;
  console.log(
    `· ${f.destino} · ${molde.nombre} v${molde.version} · ${molde.campos?.length ?? "?"} campos` +
      ` · ${anclas} anclas con rect · ${quitadas.length ? `sacado: ${quitadas.join(", ")}` : "sin cosecha"}` +
      ` · checksum ${String(sobre.checksum).slice(0, 12)}…`,
  );
}
console.log(`\ndestino: ${DESTINO} (ruta versionada; las fotos siguen gitignoreadas)`);
