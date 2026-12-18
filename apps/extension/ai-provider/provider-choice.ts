import type { SavedValue } from '../saved-values/saved-value';
import { parseModelSettings, type ModelSettings } from '@tab-organiser/ai';

/** The saved choice of AI provider and model. */
export type ProviderChoice = {
  load(): Promise<ModelSettings>;
  save(settings: ModelSettings): Promise<void>;
};

/** Creates the provider choice on top of a store. */
export function createProviderChoice(store: SavedValue<ModelSettings>): ProviderChoice {
  return {
    load: async () => parseModelSettings(await store.get()),
    save: (settings) => store.set(settings),
  };
}
