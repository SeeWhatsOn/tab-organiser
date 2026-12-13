import type { Ai } from '@tab-organiser/advisor';
import { createAi } from '@tab-organiser/models';

declare global {
  interface Window {
    __runPrompt: Ai;
  }
}

window.__runPrompt = createAi({ provider: 'chrome-nano' });
