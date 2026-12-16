import type { ModelSettings } from './model-settings';
import { parseServerAddress } from './server-address';

const DEFAULT_SETTINGS: ModelSettings = { provider: 'chrome-nano' };

/** Reads saved settings. Damaged ones become the built-in model, which never sends tabs anywhere. */
export function parseModelSettings(stored: unknown): ModelSettings {
  if (typeof stored !== 'object' || stored === null) return DEFAULT_SETTINGS;
  if (!('provider' in stored && 'baseUrl' in stored && 'model' in stored)) return DEFAULT_SETTINGS;
  const { provider, baseUrl, model } = stored;
  if (provider !== 'local-server') return DEFAULT_SETTINGS;
  if (typeof baseUrl !== 'string' || typeof model !== 'string' || !model) return DEFAULT_SETTINGS;
  const address = parseServerAddress(baseUrl);
  return address ? { provider, baseUrl: address, model } : DEFAULT_SETTINGS;
}
