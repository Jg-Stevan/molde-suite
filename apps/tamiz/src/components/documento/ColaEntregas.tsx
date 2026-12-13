'use client';

import { useEffect, useState } from 'react';
import { cancelarPendiente, consultarPendientes, procesarPendientes, verCapturaPendiente, type FilaPendiente } from '@/lib/documento/destino/cola';

function VerFoto({ id }: { id: string }) {
  const [abierta, abrir] = useState(false);
  const [url, mostrar] = useState<string | null>(null);
  useEffect(() => {
    if (!abierta) return;
    let vivo = true;
    let local = '';
    void verCapturaPendiente(id).then(blob => {
      if (!vivo) return;
      if (!blob) { mostrar(''); return; }
      local = URL.createObjectURL(blob);
      mostrar(local);
    }).catch(() => { if (vivo) mostrar(''); });
    return () => {
      vivo = false;
      if (local) URL.revokeObjectURL(local);
    };
  }, [abierta, id]);
  return <>
    <button type="button" className="underline" onClick={() => abrir(true)}>Ver foto</button>
    {abierta && <dialog ref={el => { if (el && !el.open) el.showModal(); }}
      className="m-auto max-w-[95vw] p-3" onClose={() => { abrir(false); mostrar(null); }}>
      {url ? (
        <img src={url} alt="Captura pendiente de envío" className="max-h-[75dvh] object-contain" />
      ) : <p>{url === null ? 'Abriendo foto…' : 'Vista previa no disponible'}</p>}
      <form method="dialog"><button className="w-full py-3" type="submit">Volver a la cola</button></form>
    </dialog>}
  </>;
}

export function ColaEntregas() {
  const [preparado, setPreparado] = useState(false);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let vivo = true;
    let puerto: MessagePort | undefined;
    const comprobar = () => {
      puerto?.close();
      const canal = new MessageChannel();
      puerto = canal.port1;
      puerto.onmessage = evento => { if (vivo) setPreparado(evento.data === true); };
      navigator.serviceWorker.controller?.postMessage('ESTADO_OFFLINE', [canal.port2]);
    };
    navigator.serviceWorker.addEventListener('controllerchange', comprobar);
    window.addEventListener('focus', comprobar);
    comprobar();
    return () => {
      vivo = false;
      puerto?.close();
      navigator.serviceWorker.removeEventListener('controllerchange', comprobar);
      window.removeEventListener('focus', comprobar);
    };
  }, []);
  const [filas, setFilas] = useState<FilaPendiente[]>([]);
  const [confirmados, setConfirmados] = useState<number[]>([]);
  const [aviso, setAviso] = useState('');
  const [errorDurable, setErrorDurable] = useState(false);

  useEffect(() => {
    let vivo = true;
    let ocupado = false;
    let espera = 5000;
    let reloj: ReturnType<typeof setTimeout>;
    async function ciclo() {
      if (!vivo || ocupado) return;
      ocupado = true;
      clearTimeout(reloj);
      try {
        const actual = await consultarPendientes();
        if (!vivo) return;
        setFilas(actual);
        if (actual.some((p) => !p.retencion && !p.repetida)) {
          if (!navigator.locks) throw new Error('El navegador no permite bloquear entregas simultáneas');
          await procesarPendientes((id, pendienteId) => {
            if (!vivo) return;
            setFilas((prev) => prev.filter((fila) => fila.id !== pendienteId));
            setConfirmados((prev) => [...new Set([...prev, id])]);
          });
        }
        if (vivo) setAviso('');
        espera = 5000;
      } catch {
        if (vivo) setAviso('GLPI aún no confirma la entrega. Tamiz volverá a intentarlo.');
        espera = Math.min(60_000, espera * 2);
      } finally {
        try {
          const actuales = await consultarPendientes();
          if (vivo) setFilas(actuales);
        } catch {
          if (vivo) setAviso('No se pudo abrir la cola local.');
        }
        ocupado = false;
        if (vivo) reloj = setTimeout(() => void ciclo(), espera);
      }
    }
    const despertar = () => void ciclo();
    const error = () => setErrorDurable(true);
    window.addEventListener('online', despertar);
    window.addEventListener('focus', despertar);
    window.addEventListener('tamiz-cola-cambio', despertar);
    window.addEventListener('tamiz-cola-error', error);
    despertar();
    return () => {
      vivo = false;
      clearTimeout(reloj);
      window.removeEventListener('online', despertar);
      window.removeEventListener('focus', despertar);
      window.removeEventListener('tamiz-cola-cambio', despertar);
      window.removeEventListener('tamiz-cola-error', error);
    };
  }, []);

  return (
    <details className="shrink-0 bg-ink-1 px-4 py-2 text-sm" open={errorDurable || undefined}>
      <summary className="cursor-pointer" aria-live="polite">GLPI · {filas.length} pendientes · {confirmados.length} confirmados
        <span className="block text-xs">{preparado ? 'Motor disponible sin conexión' : 'Recursos sin conexión por verificar'}</span>
      </summary>
      {errorDurable && <p role="alert">No se pudo conservar una captura. Comprueba el almacenamiento y repite la captura.</p>}
      {aviso && <p role="status">{aviso}</p>}
      {filas.some(f => f.repetida) && <p role="alert">Hay varias fotos para el mismo número. Revisa las fotos y cancela las repetidas. La que quede se enviará automáticamente si está validada.</p>}
      <ul className="max-h-36 overflow-auto">
        {filas.map((fila) => (
          <li key={fila.id} className="flex justify-between gap-3 py-1">
            <span>{fila.molde} · {fila.repetida && <>…{fila.repetida.terminacion} · Foto {fila.repetida.orden} de {fila.repetida.total} · </>}
              {fila.retencion ?? (fila.repetida ? 'En pausa' : 'Pendiente de envío')}</span>
            {fila.repetida && <VerFoto id={fila.id} />}
            <button type="button" onClick={() => {
              if (fila.repetida && !window.confirm(`¿Cancelar la foto ${fila.repetida.orden} de ${fila.repetida.total} de ${fila.molde}? Se borrará del teléfono.`)) return;
              void cancelarPendiente(fila.id).catch(() => setAviso('No se pudo cancelar el pendiente.'));
            }}>Cancelar</button>
          </li>
        ))}
      </ul>
      {confirmados.length > 0 && <p>Tickets cerrados: {confirmados.join(', ')}</p>}
    </details>
  );
}
