import { chromeLanguageModel, monitorDownload, textOptions } from './chrome-language-model';
import type { ModelStatus, OnProgress } from './model-status';

const REQUIREMENTS_URL = 'https://developer.chrome.com/docs/ai/prompt-api#hardware-requirements';

/** Asks Chrome whether Gemini Nano is ready, without starting a download. */
export async function chromeNanoStatus(): Promise<ModelStatus> {
  const chromeModel = chromeLanguageModel();
  if (!chromeModel) {
    return {
      state: 'unavailable',
      message: "This browser doesn't have built-in AI. Update to Chrome 148 or newer.",
    };
  }

  const availability = await chromeModel.availability(textOptions);
  switch (availability) {
    case 'available':
      return { state: 'ready' };
    case 'downloadable':
    case 'downloading':
      return { state: availability };
    default:
      return {
        state: 'unavailable',
        message:
          "Chrome's built-in AI can't run on this computer. It needs at least 22 GB of free disk space, and either more than 4 GB of graphics memory or 16 GB of RAM.",
        help: { label: 'See what Chrome needs', url: REQUIREMENTS_URL },
      };
  }
}

/** Downloads Gemini Nano, or follows a download already running. Must start from a user click. */
export async function downloadChromeNano(onProgress: OnProgress): Promise<void> {
  const chromeModel = chromeLanguageModel();
  if (!chromeModel) throw new Error('Prompt API is not in this page. Use Chrome 148 or newer.');
  const session = await chromeModel.create({
    ...textOptions,
    monitor: monitorDownload(onProgress),
  });
  session.destroy();
}
