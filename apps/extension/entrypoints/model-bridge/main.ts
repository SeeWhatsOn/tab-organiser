import type { Ai } from '@tab-organiser/advisor';
import { promptWithLanguageModel } from './prompt-model';

declare global {
  interface Window {
    __runPrompt: Ai;
  }
}

window.__runPrompt = promptWithLanguageModel;
