'use client';

// Estado global del Molde Studio (zustand): molde en uso, biblioteca,
// historial de pruebas y navegación entre pestañas.

import { create } from 'zustand';
import {
  MOLDE_UNIVERSAL_VERSION,
  erroresMolde,
  avisosGeometricosDe,
} from '@/lib/molde/universal-types';
import { repo } from '@/lib/repo';
import { empaquetarVotosRef, empaquetarRectsIdentificacion } from '@/lib/molde/votos-referencia';
import type { MoldeDeAutoria } from '@/lib/molde/autoría';
import { sospechaDeDatoVariable } from '@/lib/molde/universal-engine';
import type { MoldeDB, PruebaDB } from '@/lib/repo-types';
import { toast } from '@/hooks/use-toast';

// Re-exporta los tipos de la capa de datos (viven en repo-types para evitar
// el ciclo repo ↔ repo-idb).
export type { MoldeDB, PruebaDB } from '@/lib/repo-types';

export type Pestana = 'moldes' | 'editor' | 'verificacion';

interface StudioState {
  pestana: Pestana;
  moldes: MoldeDB[];
  cargandoMoldes: boolean;
  moldeId: string | null;
  molde: MoldeDeAutoria | null;
  pruebas: PruebaDB[];
  pruebaId: string | null;
  campoSeleccionadoId: string | null;
  /**
   * Bandera one-shot: "Probar Plantilla" la activa tras navegar a Verificación
   * para que la corrida visible se RE-EJECUTE automáticamente con el molde
   * recién guardado (sin volver a subir el archivo). VerificacionTab la
   * consume al cargar la corrida y la apaga.
   */
  pendienteReejecutar: boolean;

  setPestana: (p: Pestana) => void;
  cargarMoldes: () => Promise<void>;
  abrirMolde: (id: string) => void;
  setMoldeActual: (m: MoldeDeAutoria | null) => void;
  guardarMoldeActual: () => Promise<boolean>;
  cargarPruebas: (moldeId?: string) => Promise<void>;
  setPruebaId: (id: string | null) => void;
  setCampoSeleccionado: (id: string | null) => void;
  irAEditorCampo: (campoId: string) => void;
  irAVerificacion: (pruebaId: string) => void;
  solicitarReejecucion: () => void;
  consumirReejecucion: () => void;
  eliminarMolde: (id: string) => Promise<void>;
}

export const useStudio = create<StudioState>((set, get) => ({
  pestana: 'moldes',
  moldes: [],
  cargandoMoldes: false,
  moldeId: null,
  molde: null,
  pruebas: [],
  pruebaId: null,
  campoSeleccionadoId: null,
  pendienteReejecutar: false,

  setPestana: (p) => set({ pestana: p }),

  cargarMoldes: async () => {
    set({ cargandoMoldes: true });
    try {
      const r = await repo.listarMoldes();
      if (r.ok) set({ moldes: r.data });
      else {
        // N-8: un fallo de red/backend nunca se muestra como «Aún no hay
        // moldes» (mentira): se avisa y se conserva lo ya cargado.
        toast({
          title: 'No se pudo cargar la biblioteca',
          description: `${r.error}. Se muestra lo que ya estaba cargado.`,
          variant: 'destructive',
        });
      }
    } finally {
      set({ cargandoMoldes: false });
    }
  },

  abrirMolde: (id) => {
    const m = get().moldes.find((x) => x.id === id);
    if (!m) return;
    let parsed: MoldeDeAutoria | null = null;
    try {
      parsed = JSON.parse(m.json) as MoldeDeAutoria;
    } catch {
      parsed = null;
    }
    if (!parsed) {
      // N-8: JSON corrupto guardado → aviso explícito, no un editor vacío.
      toast({
        title: 'Molde ilegible',
        description: `El JSON guardado de «${m.nombre}» está corrupto. Elimínalo o reemplázalo.`,
        variant: 'destructive',
      });
      return;
    }
    // Backlog P2 (6.4): un molde de una versión futura puede traer campos que
    // este motor ignora — se avisa en vez de degradar en silencio.
    if (parsed.version && parsed.version > MOLDE_UNIVERSAL_VERSION) {
      toast({
        title: 'Molde de una versión más nueva',
        description: `El molde es v${parsed.version} y el motor entiende v${MOLDE_UNIVERSAL_VERSION}: las características nuevas se ignoran.`,
      });
    }
    set({ moldeId: id, molde: parsed, campoSeleccionadoId: null, pruebaId: null });
    get().cargarPruebas(id);
  },

  setMoldeActual: (m) => set({ molde: m }),

  guardarMoldeActual: async () => {
    const { moldeId, molde } = get();
    if (!moldeId || !molde) return false;
    // N2 (conversación de mejora): UNA sola ruta de guardado. Antes el botón
    // «Guardar Plantilla» validaba con erroresMolde() pero «Probar Plantilla»
    // guardaba directo (sin semántica) — el mismo molde podía guardarse por
    // una ruta laxa y ser rechazado por la otra. Ahora TODO guardado pasa por
    // aquí y todos los moldes persistidos cumplen la misma validación.
    const problemas = erroresMolde(molde);
    if (problemas.length) {
      toast({
        title: 'El molde tiene problemas',
        description:
          problemas.slice(0, 3).join(' · ') +
          (problemas.length > 3 ? ` … (+${problemas.length - 3})` : ''),
        variant: 'destructive',
      });
      return false;
    }
    // #75 (ronda #37): el JSON que se persiste LLEVA DENTRO los votos de su hoja
    // de referencia. El puntero `ocrRef` es una ruta local de Studio y Tamiz no
    // puede abrirla — su arnés votaba con 0 votos frente a los 46-48 de acá.
    // Es dato DERIVADO: se recalcula en cada guardado, nunca se edita a mano.
    const conVotos = await empaquetarVotosRef(molde);
    // §A del plan 2026-12-04: los rótulos que identifican el papel llevan además su
    // POSICIÓN declarada, medida en la hoja de referencia. Es lo único que puede
    // sostener la geometría del pie de página en Tamiz (sin `paginasRef`), y por lo
    // tanto el recorte de las firmas.
    const rects = await empaquetarRectsIdentificacion(conVotos);
    // El arnés solo vota rótulos declarados, pero la autoría puede declarar un DATO
    // como ancla (entonces vota, y eso es memoria de documento). Se avisa aquí, en
    // el único momento en que aún se puede corregir: el guardado. No corta.
    const sospechosos = (conVotos.paginasRef ?? [])
      .flatMap((e) => e.votosRef ?? [])
      .map((v) => [v.texto, sospechaDeDatoVariable(v.texto)] as const)
      .filter((x): x is readonly [string, string] => typeof x[1] === 'string');
    if (sospechosos.length) {
      toast({
        title: 'Anclas con pinta de dato del papel',
        description:
          sospechosos.slice(0, 3).map(([t, m]) => `«${t}» (${m})`).join(' · ') +
          (sospechosos.length > 3 ? ` … (+${sospechosos.length - 3})` : ''),
      });
    }
    const r = await repo.actualizarMolde(moldeId, { json: rects.molde, nombre: molde.nombre });
    if (r.ok) {
      await get().cargarMoldes();
      // §E del plan 2026-12-04: el molde ya es válido, pero puede no tener un solo
      // rótulo cerca de su franja de tinta — eso no bloquea el guardado, se AVISA.
      const avisos = avisosGeometricosDe(rects.molde);
      const partes = [molde.nombre];
      if (rects.sin_posicion.length) partes.push(`sin posición medida: ${rects.sin_posicion.join(', ')}`);
      if (avisos.length) partes.push(avisos.join(' · '));
      toast({ title: 'Molde guardado', description: partes.join(' · ') });
      return true;
    }
    toast({ title: 'Error al guardar', description: r.error, variant: 'destructive' });
    return false;
  },

  cargarPruebas: async (moldeId) => {
    const id = moldeId ?? get().moldeId ?? undefined;
    const r = await repo.listarPruebas(id);
    if (r.ok) {
      set({ pruebas: r.data });
      // N-7a: el aviso de truncado es decisión de la UI — el `total` viaja
      // desde la capa de datos (X-Total en la API; longitud exacta en IDB).
      if (r.total && r.total > r.data.length) {
        toast({
          title: 'Historial truncado',
          description: `Se muestran las ${r.data.length} corridas más recientes de ${r.total}. Elimina corridas viejas para ver el resto.`,
        });
      }
    } else {
      // N-8: el historial también avisa sus fallos.
      toast({ title: 'No se pudo cargar el historial', description: r.error, variant: 'destructive' });
    }
  },

  setPruebaId: (id) => set({ pruebaId: id }),
  setCampoSeleccionado: (id) => set({ campoSeleccionadoId: id }),

  irAEditorCampo: (campoId) => {
    set({ pestana: 'editor', campoSeleccionadoId: campoId });
  },

  irAVerificacion: (pruebaId) => {
    set({ pestana: 'verificacion', pruebaId });
  },

  solicitarReejecucion: () => set({ pendienteReejecutar: true }),

  consumirReejecucion: () => set({ pendienteReejecutar: false }),

  eliminarMolde: async (id) => {
    const r = await repo.eliminarMolde(id);
    if (r.ok) {
      if (get().moldeId === id) set({ moldeId: null, molde: null, pruebas: [] });
      await get().cargarMoldes();
      toast({ title: 'Molde eliminado' });
    } else {
      toast({ title: 'No se pudo eliminar el molde', description: r.error, variant: 'destructive' });
    }
  },
}));
