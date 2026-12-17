import type { ModelSettings } from './model-settings';
import { parseServerAddress } from './server-address';

const DEFAULT_SETTINGS: ModelSettings = { provider: 'chrome-nano' };

/** Reads saved settings. Damaged ones become the built-in model, which never sends tabs anywhere. */
export function parseModelSettings(stored: unknown): ModelSettings {
  if (typeof stored !== 'object' || stored === null) return DEFAULT_SETTINGS;
  if (!('provider' in stored && 'model' in stored)) return DEFAULT_SETTINGS;
  const { provider, model } = stored;
  if (typeof model !== 'string' || !model) return DEFAULT_SETTINGS;
  if (provider === 'local-server' && 'baseUrl' in stored && typeof stored.baseUrl === 'string') {
    const baseUrl = parseServerAddress(stored.baseUrl);
    return baseUrl ? { provider, baseUrl, model } : DEFAULT_SETTINGS;
  }
  if (
    (provider === 'openai' || provider === 'anthropic') &&
    'apiKey' in stored &&
    typeof stored.apiKey === 'string'
  ) {
    return { provider, apiKey: stored.apiKey, model };
  }
  return DEFAULT_SETTINGS;
}
