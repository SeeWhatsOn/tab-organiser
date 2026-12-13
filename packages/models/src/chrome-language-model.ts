import type { OnProgress } from './model-status';

interface DownloadProgressEvent extends Event {
  loaded: number;
  total: number;
}

interface CreateMonitor {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: DownloadProgressEvent) => void,
  ): void;
}

type TextOptions = typeof textOptions;

/** The parts of Chrome's `LanguageModel` global that we call ourselves. */
interface LanguageModelGlobal {
  availability(options: TextOptions): Promise<string>;
  params?: () => Promise<{ defaultTopK: number }>;
  create(
    options: TextOptions & { monitor: (download: CreateMonitor) => void },
  ): Promise<{ destroy(): void }>;
}

/** What we send and expect back. Chrome wants the same options for checks and for sessions. */
export const textOptions = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

/** Chrome's built-in model API, or undefined where the browser doesn't have it. */
export function chromeLanguageModel(): LanguageModelGlobal | undefined {
  return (globalThis as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
}

/** Builds the `monitor` option for a session, reporting each new whole percentage once. */
export function monitorDownload(onProgress: OnProgress): (download: CreateMonitor) => void {
  return (download) => {
    let lastPercent = -1;
    download.addEventListener('downloadprogress', (event) => {
      const percent = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
      if (percent === lastPercent) return;
      lastPercent = percent;
      onProgress(percent);
    });
  };
}
