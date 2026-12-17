import { parseModelSettings, type ModelSettings } from '@tab-organiser/ai';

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
    load: async () => parseModelSettings(await store.get()),
    save: (settings) => store.set(settings),
  };
}
