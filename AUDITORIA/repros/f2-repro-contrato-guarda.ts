// F2 repro 1 — guarda del contrato vs consumidor real (Tamiz importar.ts).
// Pregunta del plan: ¿puede pasar la guarda un molde con version no-semver o
// campos vacíos? erroresContrato los rechaza, pero Tamiz NO llama erroresContrato
// (solo esMoldeUniversal/erroresMolde). Además: el checksum del sobre NO cubre
// sobre.version ni sobre.nombre.
// Ejecutar: bun AUDITORIA/repros/f2-repro-contrato-guarda.ts (desde la raíz del repo)
import { importarMoldeDesdeTexto } from '../../apps/tamiz/src/lib/documento/molde/importar';
import { esMoldeUniversal, erroresContrato } from '../../packages/scanner-core/src/contract/contrato';
import { crearSobreMolde, verificarSobreMolde } from '../../packages/scanner-core/src/contract/sobre';

function moldeBase(): Record<string, unknown> {
  return {
    tipo: 'universal',
    version: '3.6.0',
    nombre: 'Molde de prueba auditoría',
    campos: [
      {
        id: 'campo_1',
        etiqueta: 'Campo 1',
        pagina: 1,
        tipo: 'texto',
        estrategia: 'zona_fija',
        zona: { x: 0.1, y: 0.1, w: 0.5, h: 0.1 },
        umbral: 0.5,
      },
    ],
  };
}

const casos: { nombre: string; molde: Record<string, unknown> }[] = [
  { nombre: 'version NO-semver ("tres")', molde: { ...moldeBase(), version: 'tres' } },
  { nombre: 'version NUMÉRICA (42)', molde: { ...moldeBase(), version: 42 as unknown as string } },
  { nombre: 'campos: [] (vacío)', molde: { ...moldeBase(), campos: [] } },
];

console.log('--- A. Guardas del contrato (scanner-core) sobre cada molde ---');
for (const c of casos) {
  console.log(
    `${c.nombre}: esMoldeUniversal=${esMoldeUniversal(c.molde)} erroresContrato=${JSON.stringify(erroresContrato(c.molde))}`,
  );
}

console.log('\n--- B. Importación REAL de Tamiz (importarMoldeDesdeTexto) ---');
for (const c of casos) {
  const r = await importarMoldeDesdeTexto(JSON.stringify(c.molde));
  console.log(
    `${c.nombre}: ok=${r.ok}${r.ok ? ' (IMPORTADO SIN AVISO)' : ' errores=' + JSON.stringify(r.errores)}`,
  );
}

console.log('\n--- C. Sobre con version/nombre ALTERADOS (checksum intacto) ---');
const sobre = (await crearSobreMolde(moldeBase() as never))!;
const alterado = {
  ...sobre,
  version: '9.9.9',
  nombre: 'NOMBRE FALSIFICADO',
  molde: sobre.molde,
};
const v = await verificarSobreMolde(alterado);
console.log(`verificarSobreMolde(sobre con version/nombre alterados): ${JSON.stringify(v)}`);
console.log('(los campos version/nombre del SOBE no están cubiertos por el checksum)');
