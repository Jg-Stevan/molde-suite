'use client';

// Pestaña «Layout» del Editor Visual, extraída de EditorTab.tsx sin cambiar el
// comportamiento: los tres callbacks se componen contra `useStudio.getState()`
// (no contra un closure) y `molde`/`pagina`/`setMoldeActual` vienen del store,
// así que la hoja solo recibe por props lo que en EditorTab es estado local:
// la página activa y la URL ya resuelta de la imagen de referencia (resolverla
// aquí duplicaría el object URL contra IndexedDB).

import LayoutAssistant from '@/components/studio/LayoutAssistant';
import { useToast } from '@/hooks/use-toast';
import { useStudio } from '@/lib/studio-store';

export default function TabLayout({ imagenUrl, pagina }: { imagenUrl: string | null; pagina: number }) {
  const { molde, setMoldeActual } = useStudio();
  const { toast } = useToast();

  if (!molde) {
    return <p className="p-3 text-xs text-slate-400">Abre o crea un molde para configurar su layout estructural.</p>;
  }

  return (
    <LayoutAssistant
      /* Re-sincronización del borrador POR CLAVE: la key es la firma
         del layout persistido — si el layout cambia afuera (guardar,
         quitar, aplicar JSON) el asistente se remonta y adopta el
         nuevo estado; un push de campos nuevos NO cambia la key y NO
         borra el borrador en curso (prohibido setState en efectos). */
      key={molde.layout ? JSON.stringify(molde.layout) : 'sin-layout'}
      molde={molde}
      imagenUrl={imagenUrl}
      pagina={pagina}
      onGuardarLayout={(layout) => {
        // getState(): componer con el molde MÁS reciente — el asistente
        // puede llamar onCamposNuevos + onGuardarLayout en el mismo
        // evento y el closure `molde` quedaría desactualizado.
        const actual = useStudio.getState().molde;
        if (!actual) return;
        setMoldeActual({ ...actual, layout });
        toast({
          title: 'Layout guardado en el molde',
          description: `${layout.reglas.length} reglas estructurales (versión ${layout.version}). Recuerda guardar la plantilla.`,
        });
      }}
      onQuitarLayout={() => {
        const actual = useStudio.getState().molde;
        if (!actual) return;
        const resto = { ...actual };
        delete resto.layout;
        setMoldeActual(resto);
        toast({ title: 'Layout eliminado del molde' });
      }}
      onCamposNuevos={(nuevos) => {
        const actual = useStudio.getState().molde;
        if (!actual) return;
        setMoldeActual({ ...actual, campos: [...actual.campos, ...nuevos] });
      }}
    />
  );
}
