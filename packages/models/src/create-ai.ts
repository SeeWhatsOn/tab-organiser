import type { Ai } from '@tab-organiser/advisor';
import { promptChromeNano } from './chrome-nano';

/** Which model to use. Local (#13) and cloud (#14) providers add their own variants. */
export type ModelSettings = { provider: 'chrome-nano' };

/** Turns the user's model settings into the prompt function the advisor calls. */
export function createAi(settings: ModelSettings): Ai {
  switch (settings.provider) {
    case 'chrome-nano':
      return promptChromeNano;
  }
}
