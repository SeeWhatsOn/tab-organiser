import { parseDecisionSettings, type DecisionSettings } from '@tab-organiser/ai';
import { chromeSavedValue } from '../saved-values/chrome-saved-value';

/** The key in `chrome.storage.local`, for noticing changes. */
export const DECISION_KEY = 'decisionModel';

const store = chromeSavedValue('local', DECISION_KEY);

/** The saved decision model, such as Clef Flash in Ollama. Undefined if it is off or unusable. */
export async function loadDecisionModel(): Promise<DecisionSettings | undefined> {
  return parseDecisionSettings(await store.get());
}

/** Saves the decision model. Pass undefined to turn it off. */
export async function saveDecisionModel(settings: DecisionSettings | undefined): Promise<void> {
  await store.set(settings ?? null);
}
