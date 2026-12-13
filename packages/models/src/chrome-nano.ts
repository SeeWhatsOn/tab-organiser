// Import the chat model class, not the package's `browserAI` provider. The provider also pulls in
// an embedding feature that downloads a script at runtime, which Chrome extensions must not do.
// `patches/` removes that feature from the build. Recheck the build if you upgrade the package.
import { BrowserAIChatLanguageModel } from '@browser-ai/core';
import { generateText } from 'ai';

interface DownloadProgressEvent extends Event {
  loaded: number;
  total: number;
}

interface CreateMonitor {
  addEventListener(type: 'downloadprogress', listener: (event: DownloadProgressEvent) => void): void;
}

/** The part of Chrome's `LanguageModel` global that the AI SDK provider doesn't cover. */
interface LanguageModelGlobal {
  params?: () => Promise<{ defaultTopK: number }>;
}

const textOptions = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

/** Sends one prompt to Chrome's built-in Gemini Nano, through the AI SDK, and returns its reply. */
export async function promptChromeNano(prompt: string): Promise<string> {
  const chromeModel = (globalThis as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
  if (!chromeModel) {
    // The eval runner looks for this wording to decide whether to open a Chrome window.
    throw new Error('Prompt API is not in this page. Use Chrome 148 or newer.');
  }

  // Temperature and topK are only set where Chrome reports its defaults, and always as a pair.
  const params = chromeModel.params ? await chromeModel.params() : undefined;

  // The provider keeps one session and its chat history, so each prompt gets a new model.
  const model = new BrowserAIChatLanguageModel('text', {
    ...textOptions,
    ...(params ? { temperature: 0, topK: params.defaultTopK } : {}),
    monitor: logDownloadProgress,
  });

  const availability: string = await model.availability();
  console.log(`model availability: ${availability}`);
  if (availability === 'unavailable') {
    throw new Error('Gemini Nano is unavailable on this device.');
  }

  // The provider has no public way to close a session. Chrome closes it when this signal aborts.
  const session = new AbortController();
  try {
    const { text } = await generateText({
      model,
      prompt,
      maxRetries: 0,
      abortSignal: session.signal,
    });
    return text;
  } finally {
    session.abort();
  }
}

function logDownloadProgress(download: CreateMonitor): void {
  let lastPercent = -1;
  download.addEventListener('downloadprogress', (event) => {
    const percent = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
    if (percent === lastPercent) return;
    lastPercent = percent;
    console.log(`model download: ${percent}%`);
  });
}
