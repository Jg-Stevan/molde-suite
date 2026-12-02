// Valida un .molde.json contra las guardas reales del contrato (fuente de verdad).
// Uso: bun run scripts/validar-molde.ts <molde.json> [--sobre]
import { readFileSync } from 'node:fs';
import { erroresContrato, esMoldeUniversal } from '../packages/scanner-core/src/contract/contrato';
import { checksumDeMolde } from '../packages/scanner-core/src/contract/sobre';

const ruta = process.argv[2];
const molde = JSON.parse(readFileSync(ruta, 'utf8'));
const errores = erroresContrato(molde);
console.log(`archivo: ${ruta}`);
console.log(`esMoldeUniversal: ${esMoldeUniversal(molde)}`);
console.log(`campos: ${Array.isArray(molde.campos) ? molde.campos.length : 0}`);
console.log(`erroresContrato: ${errores.length}`);
for (const e of errores) console.log(`  - ${e}`);
if (process.argv.includes('--sobre')) {
  console.log(`checksum: ${await checksumDeMolde(molde)}`);
}
process.exit(errores.length ? 1 : 0);
