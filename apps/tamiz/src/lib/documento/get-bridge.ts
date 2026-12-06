// Singleton del bridge de escaneo (la UI siempre habla con ESTE).

import type { BridgeAnalisis } from '@molde-suite/scanner-core/dominio/bridge';
import { RealCoreBridge } from './bridge/real-core-bridge';

let bridge: BridgeAnalisis | null = null;

export function getBridge(): BridgeAnalisis {
  if (!bridge) bridge = new RealCoreBridge();
  return bridge;
}
