import type { Ai } from './ai-function';
import { promptChromeNano } from './chrome-nano';
import { promptCloudModel } from './cloud-model';
import { promptLocalServer } from './local-server';
import type { ModelSettings } from './model-settings';

/** Turns the user's model settings into a function that sends it one prompt. */
export function createAi(settings: ModelSettings): Ai {
  switch (settings.provider) {
    case 'chrome-nano':
      return promptChromeNano;
    case 'local-server':
      return (prompt) => promptLocalServer(settings, prompt);
    case 'openai':
    case 'anthropic':
      return (prompt) => promptCloudModel(settings, prompt);
  }
}
