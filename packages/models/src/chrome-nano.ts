interface DownloadProgressEvent extends Event {
  loaded: number;
  total: number;
}

interface CreateMonitor {
  addEventListener(type: 'downloadprogress', listener: (event: DownloadProgressEvent) => void): void;
}

interface LanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy(): void;
}

interface LanguageModelParams {
  defaultTopK: number;
}

interface PromptOptions {
  expectedInputs: { type: 'text'; languages: ['en'] }[];
  expectedOutputs: { type: 'text'; languages: ['en'] }[];
}

interface LanguageModelNamespace {
  availability(options: PromptOptions): Promise<string>;
  params?: () => Promise<LanguageModelParams>;
  create(options: PromptOptions & {
    temperature?: number;
    topK?: number;
    monitor?: (monitor: CreateMonitor) => void;
  }): Promise<LanguageModelSession>;
}

const promptOptions: PromptOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

function languageModel(): LanguageModelNamespace | undefined {
  return (globalThis as { LanguageModel?: LanguageModelNamespace }).LanguageModel;
}

/**
 * Sends one prompt to Chrome's on-device Gemini Nano and returns its text reply.
 *
 * Calls the Prompt API directly instead of going through the AI SDK. The SDK provider for it,
 * `@browser-ai/core`, puts CDN script URLs in the build, and extensions must not load remote code.
 */
export async function promptChromeNano(prompt: string): Promise<string> {
  const model = languageModel();
  if (!model) {
    throw new Error('Prompt API is not in this page. Use Chrome 148 or newer.');
  }

  const availability = await model.availability(promptOptions);
  console.log(`model availability: ${availability}`);
  if (availability === 'unavailable') {
    throw new Error('Gemini Nano is unavailable on this device.');
  }

  const params = model.params ? await model.params() : undefined;
  const session = await model.create({
    ...promptOptions,
    ...(params ? { temperature: 0, topK: params.defaultTopK } : {}),
    monitor(download) {
      let lastPercent = -1;
      download.addEventListener('downloadprogress', (event) => {
        const pct = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
        if (pct === lastPercent) return;
        lastPercent = pct;
        console.log(`model download: ${pct}%`);
      });
    },
  });

  try {
    return await session.prompt(prompt);
  } finally {
    session.destroy();
  }
}
