// Seed de la Biblioteca — VACÍA por decisión del dueño (2026-11-29).
//
// Los moldes se rehacen desde cero, así que este script ya no fabrica tarjetas
// de diseño ni corridas de ejemplo: deja la biblioteca limpia para empezar.
//
// Uso: bun scripts/seed-moldes.ts   (borra PRUEBAS y MOLDES de la BD local)

import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  const pruebas = await db.prueba.deleteMany({});
  const moldes = await db.molde.deleteMany({});
  console.log(`Biblioteca limpia: ${moldes.count} moldes y ${pruebas.count} pruebas eliminados.`);
  console.log('Sin semillas: los moldes se crean en el Editor y se verifican en Tamiz.');
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
