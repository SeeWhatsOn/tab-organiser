import type { Ai } from './ai-function';
import { promptChromeNano } from './chrome-nano';
import { promptCloudModel } from './cloud-model';
import { promptLocalServer } from './local-server';
import type { ModelSettings } from './model-settings';
import { withTimeLimit, type SendPrompt } from './time-limit';

/**
 * Turns the user's model settings into a function that sends it one prompt. Every prompt has a time
 * limit, and is cancelled when that runs out.
 */
export function createAi(settings: ModelSettings): Ai {
  return withTimeLimit(chooseProvider(settings), settings.provider);
}

function chooseProvider(settings: ModelSettings): SendPrompt {
  switch (settings.provider) {
    case 'chrome-nano':
      return promptChromeNano;
    case 'local-server':
      return (prompt, { signal }) => promptLocalServer(settings, prompt, signal);
    case 'openai':
    case 'anthropic':
      return (prompt, { signal }) => promptCloudModel(settings, prompt, undefined, signal);
  }
}
