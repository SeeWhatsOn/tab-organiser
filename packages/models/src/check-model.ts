import { chromeNanoStatus, downloadChromeNano } from './chrome-nano-status';
import type { ModelSettings } from './model-settings';
import type { ModelStatus, OnProgress } from './model-status';

/** Reports whether the chosen model can be used now. */
export function getModelStatus(settings: ModelSettings): Promise<ModelStatus> {
  switch (settings.provider) {
    case 'chrome-nano':
      return chromeNanoStatus();
  }
}

/** Downloads the chosen model. Call it from a click, because Chrome requires one. */
export function downloadModel(settings: ModelSettings, onProgress: OnProgress): Promise<void> {
  switch (settings.provider) {
    case 'chrome-nano':
      return downloadChromeNano(onProgress);
  }
}
