import type { Ai } from '@tab-organiser/advisor';
import { promptChromeNano } from './chrome-nano';
import { promptLocalServer } from './local-server';
import type { ModelSettings } from './model-settings';

/** Turns the user's model settings into the prompt function the advisor calls. */
export function createAi(settings: ModelSettings): Ai {
  switch (settings.provider) {
    case 'chrome-nano':
      return promptChromeNano;
    case 'local-server':
      return (prompt) => promptLocalServer(settings, prompt);
  }
}
