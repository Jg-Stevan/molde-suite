'use client';

// Biblioteca DEMO del modo estático (GitHub Pages), 2026-12-13 (dueño: «que los
// dos moldes reducidos queden predeterminados y aparezcan predeterminados en
// Pages, solo esos dos»). `repoIdb` arrancaba VACÍO a propósito (2026-11-29);
// este módulo la siembra UNA vez por versión solo cuando `repo.esEstatico`
// (NEXT_PUBLIC_STATIC=1), con los dos moldes empaquetados en
// `public/moldes/` — los mismos JSON reducidos del catálogo de Tamiz
// (recibo `2.8.0`, comprobante `1.5.3`; fuente: scripts/gestor/preparar-moldes-demo.ts --destino).
//
// Reglas: un molde cuyo `documento` ya existe en la biblioteca NUNCA se pisa
// (el trabajo del usuario manda); sin red o sin IndexedDB, silencio — la
// biblioteca queda como estaba. El modo servidor (SQLite) no se toca jamás.

import { repo } from '@/lib/repo';
import type { MoldeDeAutoria } from '@/lib/molde/autoría';

const MARCA = 'studio.demoMoldes.v1';
const VERSION = 1;
const DEMOS = ['recibo_pago', 'comprobante_entrega'] as const;

export async function sembrarDemoEstatico(): Promise<void> {
  if (typeof window === 'undefined' || !repo.esEstatico) return;
  try {
    if (localStorage.getItem(MARCA) === String(VERSION)) return;
    const actuales = await repo.listarMoldes();
    const existentes = new Set(
      actuales.ok ? actuales.data.map((m) => m.documento ?? m.nombre) : [],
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
