import { createAi, type Ai } from '@tab-organiser/ai';

declare global {
  interface Window {
    __runPrompt: Ai;
  }
}

window.__runPrompt = createAi({ provider: 'chrome-nano' });
