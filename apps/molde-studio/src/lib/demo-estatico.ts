'use client';

// Biblioteca DEMO del modo estático (GitHub Pages), 2026-12-13 (dueño: «que los
// dos moldes reducidos queden predeterminados y aparezcan predeterminados en
// Pages, solo esos dos»). `repoIdb` arrancaba VACÍO a propósito (2026-11-29);
// este módulo la siembra UNA vez por versión solo cuando `repo.esEstatico`
// (NEXT_PUBLIC_STATIC=1), con los dos moldes empaquetados en
// `public/moldes/` — los mismos JSON reducidos del catálogo de Tamiz
// (recibo `2.8.0`, comprobante `1.5.3`; fuente: scripts/gestor/preparar-moldes-demo.ts --destino).
//
// v2 (2026-12-14): los navegadores que abrieron Pages antes del 2026-11-29
// guardan el seed viejo (`id` `semilla-*`: E-14/E-22/E-24/E-26 y los moldes
// completos CON imágenes de referencia incrustadas). Esas filas son máquina, no
// usuario: se barre el lote `semilla-` y se re-puta solo los dos reducidos. Una
// fila creada por el humano (id uuid) jamás se toca ni se pisa.
//
// Reglas: sin red o sin IndexedDB, silencio — la biblioteca queda como estaba.
// El modo servidor (SQLite) no se toca jamás.

import { repo } from '@/lib/repo';
import type { MoldeDeAutoria } from '@/lib/molde/autoría';

const MARCA = 'studio.demoMoldes.v1';
const VERSION = 2;
const DEMOS = ['recibo_pago', 'comprobante_entrega'] as const;

export async function sembrarDemoEstatico(): Promise<void> {
  if (typeof window === 'undefined' || !repo.esEstatico) return;
  try {
    if (localStorage.getItem(MARCA) === String(VERSION)) return;
    const actuales = await repo.listarMoldes();
    const filas = actuales.ok ? actuales.data : [];
    for (const f of filas) {
      if (f.id.startsWith('semilla-')) await repo.eliminarMolde(f.id);
    }
    const despues = await repo.listarMoldes();
    const existentes = new Set(
      despues.ok ? despues.data.map((m) => m.documento ?? m.nombre) : [],
    );
    let errored = false;
    for (const nombre of DEMOS) {
      try {
        const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
        const res = await fetch(`${base}/moldes/${nombre}.molde.json?v=${VERSION}`);
        if (!res.ok) continue;
        const json = (await res.json()) as MoldeDeAutoria & { documento?: string };
        const clave = json.documento ?? json.nombre;
        if (existentes.has(clave)) continue;
        const creado = await repo.crearMolde({
          json,
          nombre: json.nombre,
          descripcion: (json.descripcion as string | undefined) ?? null,
          documento: json.documento ?? null,
        });
        if (creado.ok) existentes.add(clave);
      } catch {
        errored = true;
      }
    }
    if (!errored) localStorage.setItem(MARCA, String(VERSION));
  } catch {
    /* sin IndexedDB ni localStorage: la biblioteca queda como está */
  }
}
