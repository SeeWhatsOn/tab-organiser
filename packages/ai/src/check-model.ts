import { chromeNanoStatus, downloadChromeNano } from './chrome-nano-status';
import { cloudStatus } from './cloud-status';
import { localServerStatus } from './local-server-status';
import type { ModelSettings } from './model-settings';
import type { ModelStatus, OnProgress } from './model-status';

/** Reports whether the chosen model can be used now. */
export function getModelStatus(settings: ModelSettings): Promise<ModelStatus> {
  switch (settings.provider) {
    case 'chrome-nano':
      return chromeNanoStatus();
    case 'local-server':
      return localServerStatus(settings, location.origin);
    case 'openai':
    case 'anthropic':
      return cloudStatus(settings);
  }
}

/** Downloads the chosen model. Call it from a click, because Chrome requires one. */
export async function downloadModel(
  settings: ModelSettings,
  onProgress: OnProgress,
): Promise<void> {
  switch (settings.provider) {
    case 'chrome-nano':
      return downloadChromeNano(onProgress);
    case 'local-server':
      throw new Error('Download the model in your local server instead.');
    case 'openai':
    case 'anthropic':
      throw new Error("Cloud models don't need a download.");
  }
}
