import type { DecisionSettings } from './decide';
import { parseServerAddress, staysOnThisComputer } from './server-address';

/**
 * Reads the saved decision model. Undefined, so nothing is sorted by it, if none is saved, the
 * data is damaged, or it would send tabs off this computer.
 */
export function parseDecisionSettings(stored: unknown): DecisionSettings | undefined {
  if (typeof stored !== 'object' || stored === null) return undefined;
  if (!('baseUrl' in stored && 'model' in stored)) return undefined;
  const { model } = stored;
  if (typeof model !== 'string' || !model || typeof stored.baseUrl !== 'string') return undefined;
  const baseUrl = parseServerAddress(stored.baseUrl);
  if (!baseUrl) return undefined;
  const isLocal = staysOnThisComputer({ provider: 'local-server', baseUrl, model });
  return isLocal ? { baseUrl, model } : undefined;
}
