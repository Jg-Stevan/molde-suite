/** Promisorizador de IDBRequest compartido por las bases del host. NO unificar
 *  los `DB_NOMBRE` de cada módulo (`e14-jornada-v1` vs `tamiz-moldes-v1`): son
 *  bases distintas a propósito, y cada llamador aporta su texto de fallback
 *  para que el error siga identificando de qué base viene. */
export function pedir<T>(
  req: IDBRequest<T>,
  contexto = "IndexedDB: error desconocido",
): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error(contexto));
  });
}
