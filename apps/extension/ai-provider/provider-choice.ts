import { parseServerAddress, type ModelSettings } from '@tab-organiser/models';

const DEFAULT_CHOICE: ModelSettings = { provider: 'chrome-nano' };

/** Where the choice is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ProviderStore = {
  get(): Promise<unknown>;
  set(settings: ModelSettings): Promise<void>;
};

/** The saved choice of AI provider and model. */
export type ProviderChoice = {
  load(): Promise<ModelSettings>;
  save(settings: ModelSettings): Promise<void>;
};

/** Creates the provider choice on top of a store. */
export function createProviderChoice(store: ProviderStore): ProviderChoice {
  return {
    load: async () => parseChoice(await store.get()),
    save: (settings) => store.set(settings),
  };
}

// Damaged data goes back to the built-in model, which never sends tabs anywhere.
function parseChoice(stored: unknown): ModelSettings {
  if (typeof stored !== 'object' || stored === null) return DEFAULT_CHOICE;
  if (!('provider' in stored && 'baseUrl' in stored && 'model' in stored)) return DEFAULT_CHOICE;
  const { provider, baseUrl, model } = stored;
  if (provider !== 'local-server') return DEFAULT_CHOICE;
  if (typeof baseUrl !== 'string' || typeof model !== 'string' || !model) return DEFAULT_CHOICE;
  const address = parseServerAddress(baseUrl);
  return address ? { provider, baseUrl: address, model } : DEFAULT_CHOICE;
}
