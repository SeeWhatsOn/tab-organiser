import { modelServerAddress, staysOnThisComputer, type ModelSettings } from '@tab-organiser/ai';
import type { SavedValue } from '../saved-values/saved-value';

/**
 * Whether tabs may be sent to the chosen AI while the user isn't looking. Only a model that isn't on
 * this computer needs a yes, and a yes covers only the one it was given for.
 */
export type BackgroundConsent = {
  isGiven(settings: ModelSettings): Promise<boolean>;
  give(settings: ModelSettings): Promise<void>;
  withdraw(): Promise<void>;
};

/** Creates the consent on top of a store. */
export function createBackgroundConsent(store: SavedValue): BackgroundConsent {
  return {
    isGiven: async (settings) =>
      staysOnThisComputer(settings) || (await store.get()) === consentKeyOf(settings),
    give: (settings) => store.set(consentKeyOf(settings)),
    withdraw: () => store.set(null),
  };
}

/** Who gets the tabs. A local server's model counts, as Ollama passes some on to its cloud. */
function consentKeyOf(settings: ModelSettings): string {
  const model = settings.provider === 'local-server' ? settings.model : '';
  return [settings.provider, modelServerAddress(settings), model].join(' ');
}
