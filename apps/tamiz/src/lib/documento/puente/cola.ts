// Cola de envíos pendientes del puente (cuenta desde el store local).

export async function contarPendientes(): Promise<number> {
  const { useDocumentoStore } = await import('../store');
  return useDocumentoStore.getState().colaOffline;
}
